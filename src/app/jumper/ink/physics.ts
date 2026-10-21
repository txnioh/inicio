import * as THREE from 'three';
import type { MainModule, MjModel, MjData, DoubleBuffer } from '@mujoco/mujoco';
import { Brush, clamp, resample, type BrushSettings, type Paper, type Stroke, type Vec } from './brush.ts';

export type Phase = 'travel' | 'land' | 'draw' | 'lift';
type Node = { x:number; y:number; z:number; duration:number; stroke:number; phase:Phase; pressure:number; last:boolean };
type Joint = { q:number; v:number; motor:number; min:number; max:number; home:number; arm:boolean; reach:number };
export type StrokeCheck = { samples:number; touching:number; maxError:number; maxForce:number; landed:boolean; lifted:boolean };
export type Contract = { default_joint_pos:Record<string,number>; wire_joint_order:string[]; joint_limits:Record<string,[number,number]> };
export type Physical = { standHeight:number; servo:{plateau_torque_nm:number;corner_speed_rpm:number;decay_speed_rpm:number;cutoff_speed_rpm:number} };
// The handle is clamped in the pocket between the palm and finger grip inserts
// (palm frame y 65–110 mm, 16.8 mm high with the finger closed), across the jaw.
export const brushGeometry={shaftLength:.155,shaftCenter:.0235,shaftRadius:.0079,ferrule:-.061,root:-.069,tip:-.095};
const gripPocket=new THREE.Vector3(0,.0875,-.0052);

/** Shared by the browser and headless MuJoCo checks. No rendering or ideal-path ink. */
export class InkPhysics {
  model:MjModel; data:MjData; private ik:MjData; private jac:DoubleBuffer; private jacr:DoubleBuffer; private wrench:DoubleBuffer;
  private mj:MainModule; private physical:Physical; settings:BrushSettings;
  brush=new Brush(); paper:Paper={x:0,y:0,z:.025,size:.105,angle:-Math.PI/4}; drawingSize=.054;
  goal:Vec=[0,0,0]; running=false; done=false; progress=0; warning=''; error=0; peakTorque=0; total=0;
  checks:StrokeCheck[]=[]; phase:Phase='travel'; stroke=0; painted=false;
  private joints:Joint[]=[]; private arm:Joint[]=[]; private targets:number[]=[];
  private tipSite:number; private rootSite:number; toolBody:number;
  private nodes:Node[]=[]; private cursor=0; private elapsed=0; private wait=0; private steps=0;
  private from:Vec=[0,0,0]; private contactOffset=0;
  constructor(mj:MainModule,xml:string,contract:Contract,physical:Physical,settings:BrushSettings){
    this.mj=mj;this.physical=physical;this.settings=settings;
    // Calibrated so the pads' plane is vertical: the brush hangs plumb while it
    // lies flat between the jaws, and the finger is fully closed on the handle.
    const initial:Record<string,number>={...contract.default_joint_pos,LF_J0_joint:-.113,LF_J1_joint:-1.988,LF_J2_joint:-.196,LF_J3_joint:-1.376,LF_J4_joint:0};
    mj.FS.writeFile('/jumper/ink-calibration.xml',xml);
    const calibration=mj.MjModel.mj_loadXML('/jumper/ink-calibration.xml'),pose=new mj.MjData(calibration);
    pose.qpos[2]=physical.standHeight;pose.qpos[3]=1;
    for(const[name,value]of Object.entries(initial)){const id=mj.mj_name2id(calibration,3,name);pose.qpos[calibration.jnt_qposadr[id]]=value;}
    mj.mj_forward(calibration,pose);
    const palm=mj.mj_name2id(calibration,1,'LF_palm_link');
    const palmQ=new THREE.Quaternion(pose.xquat[palm*4+1],pose.xquat[palm*4+2],pose.xquat[palm*4+3],pose.xquat[palm*4]);
    const grip=gripPocket.clone().applyQuaternion(palmQ).add(new THREE.Vector3(...pose.xpos.slice(palm*3,palm*3+3)));
    // The sheet is turned towards the hand, along the arm's low-tilt band, as a person angles a page.
    const c=Math.cos(this.paper.angle),sn=Math.sin(this.paper.angle),[du,dv]=[.025,-.01];
    this.paper.x=grip.x+c*du-sn*dv;this.paper.y=grip.y+sn*du+c*dv;this.paper.z=Math.max(.025,grip.z+brushGeometry.tip-.004);
    // Brush axis: plumb line projected into the pads' plane, so the jaws clamp it flat.
    const down=new THREE.Vector3(0,0,-1).applyQuaternion(palmQ.clone().invert());down.z=0;down.normalize();
    const axis=down.negate(),normal=new THREE.Vector3(0,0,1);
    const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(normal,axis.clone().cross(normal),axis));
    pose.delete();calibration.delete();
    const tool=`<body name="ink_brush" pos="${gripPocket.x} ${gripPocket.y} ${gripPocket.z}" quat="${q.w} ${q.x} ${q.y} ${q.z}">
      <inertial pos="0 0 .025" mass=".008" diaginertia=".000015 .000015 .0000001"/>
      <geom name="ink_handle" type="cylinder" pos="0 0 ${brushGeometry.shaftCenter}" size="${brushGeometry.shaftRadius} ${brushGeometry.shaftLength/2}" contype="1" conaffinity="1"/>
      <geom name="ink_ferrule" type="cylinder" pos="0 0 ${brushGeometry.ferrule}" size=".0055 .007" contype="1" conaffinity="1"/>
      <site name="ink_root" pos="0 0 ${brushGeometry.root}" size=".001"/><site name="ink_tip" pos="0 0 ${brushGeometry.tip}" size=".001"/>
    </body>`;
    const paper=`<geom name="ink_paper" type="box" pos="${this.paper.x} ${this.paper.y} ${this.paper.z/2}" euler="0 0 ${this.paper.angle}" size="${this.paper.size/2} ${this.paper.size/2} ${this.paper.z/2}" friction=".7 .01 .001" contype="1" conaffinity="1"/>`;
    // The jaws hold the handle; their meshes approximate the pocket, so contact between them is excluded.
    const jaws=['LF_palm_grip_insert_link','LF_finger_link','LF_finger_grip_insert_link','LF_finger_tip_link','LF_palm_pad_f_link','LF_palm_pad_b_link'].map(b=>`<exclude body1="ink_brush" body2="${b}"/>`).join('');
    const source=xml.replace(/(<body\s+name="LF_palm_link"[^>]*>)/,`$1${tool}`).replace('</worldbody>',`</worldbody><contact>${jaws}</contact>`).replace(/<geom\s+name="box_[^"]*"[^>]*\/>/g,'').replace('</worldbody>',`${paper}</worldbody>`).replace(/timestep="[^"]*"/,'timestep="0.002"');
    mj.FS.writeFile('/jumper/ink.xml',source);
    this.model=mj.MjModel.mj_loadXML('/jumper/ink.xml');this.data=new mj.MjData(this.model);this.ik=new mj.MjData(this.model);
    this.jac=new mj.DoubleBuffer(this.model.nv*3);this.jacr=new mj.DoubleBuffer(this.model.nv*3);this.wrench=new mj.DoubleBuffer(this.model.nv);
    for(const name of contract.wire_joint_order){const id=mj.mj_name2id(this.model,3,name);this.joints.push({q:this.model.jnt_qposadr[id],v:this.model.jnt_dofadr[id],motor:mj.mj_name2id(this.model,19,`${name}_motor`),min:contract.joint_limits[name][0],max:contract.joint_limits[name][1],home:initial[name],arm:name.startsWith('LF_')&&!name.includes('J4'),reach:name==='LF_J0_joint'?.3:9});}
    this.arm=this.joints.filter(j=>j.arm);this.targets=this.joints.map(j=>j.home);
    this.tipSite=mj.mj_name2id(this.model,6,'ink_tip');this.rootSite=mj.mj_name2id(this.model,6,'ink_root');this.toolBody=mj.mj_name2id(this.model,1,'ink_brush');
    this.data.qpos[2]=physical.standHeight;this.data.qpos[3]=1;this.joints.forEach((j,i)=>this.data.qpos[j.q]=this.targets[i]);mj.mj_forward(this.model,this.data);
    this.goal=this.tip();this.goal[2]=this.paper.z+.014;this.from=[...this.goal];
    // Assemble the initial lifted pose before starting dynamics; a longer brush
    // must not spawn through the page. Subsequent motion is entirely motor-driven.
    for(let i=0;i<4;i++){this.solveIK();this.joints.forEach((j,n)=>{if(j.arm)this.data.qpos[j.q]=this.targets[n];});mj.mj_forward(this.model,this.data);}
  }
  tip():Vec{return Array.from(this.data.site_xpos.slice(this.tipSite*3,this.tipSite*3+3)) as Vec;}
  root():Vec{return Array.from(this.data.site_xpos.slice(this.rootSite*3,this.rootSite*3+3)) as Vec;}
  basis():number[]{return Array.from(this.data.site_xmat.slice(this.rootSite*9,this.rootSite*9+9)) as number[];}
  copy(strokes:Stroke[]){
    this.stop();this.brush.refill();this.checks=[];this.total=strokes.filter(s=>s.length).length;this.contactOffset=0;
    let prev=this.tip();this.from=[...prev];
    const append=(point:Vec,stroke:number,phase:Phase,pressure=0,dwell=0,last=false)=>{
      const distance=Math.hypot(...point.map((v,i)=>v-prev[i]));
      this.nodes.push({x:point[0],y:point[1],z:point[2],duration:Math.max(dwell,distance/(.022*this.settings.speed),.012),stroke,phase,pressure,last});prev=[...point];
    };
    let s=0;
    for(const stroke of strokes){
      const points=resample(stroke,.008);if(!points.length)continue;
      this.checks.push({samples:0,touching:0,maxError:0,maxForce:0,landed:false,lifted:false});
      const c=Math.cos(this.paper.angle),sn=Math.sin(this.paper.angle);
      const world=(p:typeof points[number]):Vec=>{const u=(p.x-.5)*this.drawingSize,v=-(p.y-.5)*this.drawingSize;return[this.paper.x+c*u-sn*v,this.paper.y+sn*u+c*v,this.paper.z-(.0007+p.p*this.settings.pressure*.0055)];};
      const first=world(points[0]),up=this.paper.z+.014;
      append([prev[0],prev[1],up],s,'lift');append([first[0],first[1],up],s,'travel');
      append(first,s,'land',points[0].p,.18);
      if(points.length===1)append(first,s,'draw',points[0].p,.15,true);
      for(let i=1;i<points.length;i++)append(world(points[i]),s,'draw',points[i].p,0,i===points.length-1);
      append([prev[0],prev[1],up],s,'lift',0,0,true);s++;
    }
    this.goal=[...this.from];this.running=this.nodes.length>0;
  }
  toggle(){if(this.nodes.length&&!this.done)this.running=!this.running;}
  stop(){this.running=false;this.nodes=[];this.done=false;this.cursor=this.elapsed=this.wait=this.progress=0;this.warning='';const p=this.tip();this.goal=[p[0],p[1],this.paper.z+.014];}
  private solveIK(){
    const {mj,model,ik}=this;
    ik.qpos.set(this.data.qpos);this.joints.forEach((j,i)=>{if(j.arm)ik.qpos[j.q]=this.targets[i];});
    for(let n=0;n<12;n++){
      mj.mj_forward(model,ik);const p=ik.site_xpos,r=ik.site_xmat,o=this.rootSite*9;const error=new THREE.Vector3(this.goal[0]-p[this.tipSite*3],this.goal[1]-p[this.tipSite*3+1],this.goal[2]-p[this.tipSite*3+2]);
      const axis=new THREE.Vector3(r[o+2],r[o+5],r[o+8]);const miss=error.length();if(miss<.0001&&(n>=8||Math.hypot(axis.x,axis.y)<.02))break;
      // The posture task yields to the tip: it fades with tracking error and the last passes are position-only.
      const posture=n<8?.35*clamp(1-miss/.003):0;
      mj.mj_jacSite(model,ik,this.jac,this.jacr,this.tipSite);const jac=this.jac.GetView() as Float64Array,jacr=this.jacr.GetView() as Float64Array;
      const cols=this.arm.map(j=>new THREE.Vector3(jac[j.v],jac[model.nv+j.v],jac[model.nv*2+j.v]));
      const a=new Array<number>(9).fill(0);for(const c of cols){const v=c.toArray();for(let r=0;r<3;r++)for(let k=0;k<3;k++)a[r*3+k]+=v[r]*v[k];}a[0]+=.000015;a[4]+=.000015;a[8]+=.000015;
      const inverse=new THREE.Matrix3().set(...a as [number,number,number,number,number,number,number,number,number]).invert();
      error.applyMatrix3(inverse);
      // Secondary task in the tip's null space: keep the brush plumb, as a calligrapher's upright brush.
      // A weak pull towards the calibrated posture keeps the null space from folding the
      // upper arm into the middle leg.
      const tilt=this.arm.map(j=>{const turn=new THREE.Vector3(jacr[j.v],jacr[model.nv+j.v],jacr[model.nv*2+j.v]).cross(axis);return axis.x*turn.x+axis.y*turn.y+.08*(ik.qpos[j.q]-j.home);});
      const mapped=cols.map(c=>c.clone().applyMatrix3(inverse));
      this.arm.forEach((j,i)=>{
        const upright=tilt.reduce((sum,g,k)=>sum+((i===k?1:0)-cols[i].dot(mapped[k]))*g,0);
        ik.qpos[j.q]=clamp(ik.qpos[j.q]+clamp(cols[i].dot(error)-posture*upright,-.05,.05),j.min+.02,Math.min(j.max-.02,j.home+j.reach));
      });
    }
    this.joints.forEach((j,i)=>{if(j.arm)this.targets[i]=ik.qpos[j.q];});
  }
  step(dt:number,onInk?:(brush:Brush,dt:number)=>void){
    const {mj,model,data}=this;
    const node=this.running?this.nodes[this.cursor]:undefined;
    if(node){
      this.phase=node.phase;this.stroke=node.stroke;
      const tip=this.tip(),tracking=Math.hypot(tip[0]-this.goal[0],tip[1]-this.goal[1]);
      const inContact=this.brush.contacts>0;
      // A stroke cannot advance in mid-air, and a transfer cannot begin while hairs still touch.
      const canAdvance=node.phase!=='draw'||inContact;
      this.elapsed+=canAdvance?dt*clamp(1-(tracking-.0015)/.005,.1,1):0;
      const t=clamp(this.elapsed/node.duration),e=node.phase==='draw'?t:t*t*(3-2*t);
      this.goal=[this.from[0]+(node.x-this.from[0])*e,this.from[1]+(node.y-this.from[1])*e,this.from[2]+(node.z-this.from[2])*e];
      const touching=node.phase==='land'||node.phase==='draw';
      if(touching){
        const targetForce=(.006+.11*(node.pressure*this.settings.pressure)**1.4)*this.settings.stiffness;
        this.contactOffset=clamp(this.contactOffset+clamp(targetForce-this.brush.force[2],-.2,.2)*dt*.018,-.002,.004);
        this.goal[2]-=this.contactOffset*(node.phase==='land'?e:1);
        if(node.phase==='draw')this.goal[2]=Math.min(this.goal[2],this.paper.z-.0004);
      }
      const distance=Math.hypot(tip[0]-node.x,tip[1]-node.y);
      const ready=node.phase==='land'?inContact&&distance<.0015:
        node.phase==='lift'?this.brush.contacts===0&&tip[2]>this.paper.z+.008:
        node.phase==='travel'?distance<.0015:!node.last||distance<.0012;
      if((t>=1&&!ready)||(node.phase==='draw'&&!inContact))this.wait+=dt;else this.wait=0;
      if(this.wait>3){this.running=false;this.warning='El pincel no puede apoyar o alcanzar este trazo. Reinicia el taller.';}
      if(t>=1&&ready){
        if(node.phase==='land')this.checks[node.stroke].landed=true;
        if(node.phase==='lift'&&node.last)this.checks[node.stroke].lifted=true;
        this.from=[...this.goal];this.cursor++;this.elapsed=this.wait=0;
        // Store a nominal height between drawing samples: the force correction
        // is applied once, never accumulated at every resampled waypoint.
        if(this.nodes[this.cursor]?.phase==='draw'&&touching)this.from[2]=node.z;
      }
      this.progress=this.cursor/this.nodes.length;
      if(this.cursor>=this.nodes.length){this.running=false;this.done=true;this.progress=1;}
    }
    if(this.steps++%5===0)this.solveIK();
    this.brush.step(this.root(),this.basis(),this.paper,dt,this.settings);
    data.qfrc_applied.fill(0);
    if(this.brush.contacts){
      const f=this.wrench.GetView() as Float64Array;f.fill(0);
      // Apply the actual contact centroid and moment, not a force at the handle's XY position.
      mj.mj_applyFT(model,data,this.brush.force,this.brush.moment,this.brush.center,this.toolBody,this.wrench);data.qfrc_applied.set(f);
      if(this.running&&node&&node.phase!=='travel'&&(node.phase!=='lift'||node.last)){onInk?.(this.brush,dt);this.painted=true;}
    }
    this.peakTorque=0;
    for(let i=0;i<this.joints.length;i++){
      const j=this.joints[i],v=data.qvel[j.v],rpm=Math.abs(v)*60/(2*Math.PI),s=this.physical.servo;
      const limit=rpm>=s.cutoff_speed_rpm?0:s.plateau_torque_nm*Math.exp(-Math.max(0,rpm-s.corner_speed_rpm)/s.decay_speed_rpm);
      const torque=clamp((j.arm?20:19)*(this.targets[i]-data.qpos[j.q])-.6*v+data.qfrc_bias[j.v],-limit,limit);data.ctrl[j.motor]=torque;this.peakTorque=Math.max(this.peakTorque,Math.abs(torque));
    }
    mj.mj_step(model,data);mj.mj_forward(model,data);
    if(!Number.isFinite(data.qpos[2])||data.qpos[2]<.045)throw new Error('Jumper ha perdido el apoyo. Reinicia el taller.');
    const p=this.tip();this.error=Math.hypot(p[0]-this.goal[0],p[1]-this.goal[1],p[2]-this.goal[2])*1000;
    if(node?.phase==='draw'){
      const check=this.checks[node.stroke];check.samples++;if(this.brush.contacts)check.touching++;
      check.maxError=Math.max(check.maxError,this.error);check.maxForce=Math.max(check.maxForce,this.brush.force[2]);
    }
  }
  snapshot(){return{tip:this.tip(),goal:this.goal,paper:this.paper,base:Array.from(this.data.qpos.slice(0,7)),force:this.brush.force,contacts:this.brush.contacts,error:this.error,progress:this.progress,torque:this.peakTorque,phase:this.phase,stroke:this.stroke,checks:this.checks,warning:this.warning};}
  dispose(){this.jac.delete();this.jacr.delete();this.wrench.delete();this.ik.delete();this.data.delete();this.model.delete();}
}
