import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { mujocoModule, type AssetManifest } from '../assets';
import { deposit, type BrushSettings, type Stroke } from './brush';
import { InkPhysics, brushGeometry } from './physics';

export type StudioStats = { ready: boolean; running: boolean; done: boolean; progress: number; force: number; contacts: number; speed: number; error: number; ink: number; stroke: number; total: number; torque: number; warning: string };
export const initialStats: StudioStats = { ready: false, running: false, done: false, progress: 0, force: 0, contacts: 0, speed: 0, error: 0, ink: 1, stroke: 0, total: 0, torque: 0, warning: '' };
export class InkStudio {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, .003, 10);
  private orbit: OrbitControls;
  private resize: ResizeObserver;
  private abort = new AbortController();
  private disposed = false;
  private frame = 0;
  private previous = 0;
  private accumulator = 0;
  private reportAt = 0;
  private physics!: InkPhysics;
  private visuals: { mesh: THREE.Mesh; body: number; p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  private inkCanvas = document.createElement('canvas');
  private inkContext: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private hairGeometry = new THREE.BufferGeometry();
  private hairPositions = new Float32Array(61 * 6 * 2 * 3);
  private get paper(){ return this.physics?.paper ?? {x:.15,y:.24,z:.04,size:.135}; }
  private get data(){return this.physics.data;}
  private get brush(){return this.physics.brush;}

  constructor(private host: HTMLElement, private output: HTMLCanvasElement, public settings: BrushSettings, private onStats: (stats: StudioStats) => void, private onError: (error: string) => void) {
    this.inkCanvas.width = this.inkCanvas.height = 1200;
    this.inkContext = this.inkCanvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.inkCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    this.renderer.setClearColor('#eeece6');
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.setAttribute('aria-label', 'Jumper pintando en una simulación 3D. Arrastra para girar la cámara.');
    host.append(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true; this.orbit.minDistance = .09; this.orbit.maxDistance = 1.7;
    this.orbit.maxPolarAngle = Math.PI * .49;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    this.scene.environmentIntensity = .6; pmrem.dispose();
    const fill = new THREE.HemisphereLight('#ffffff', '#b7aaa0', 2.3); fill.position.set(0, 0, 1); this.scene.add(fill);
    const sun = new THREE.DirectionalLight('#fff4dd', 3.4); sun.position.set(-.3, .5, 1.2); sun.up.set(0,0,1);
    sun.castShadow = true; sun.shadow.mapSize.set(2048,2048); sun.shadow.camera.left = sun.shadow.camera.bottom = -.6;
    sun.shadow.camera.right = sun.shadow.camera.top = .6; sun.shadow.camera.near = .1; sun.shadow.camera.far = 3;
    sun.shadow.bias = -.00015; sun.shadow.normalBias = .0007; sun.shadow.radius = 3; this.scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#e9e5db',roughness:.95}));
    floor.position.z = -.001; floor.receiveShadow = true; this.scene.add(floor);
    this.hairGeometry.setAttribute('position',new THREE.BufferAttribute(this.hairPositions,3));
    const hairs = new THREE.LineSegments(this.hairGeometry,new THREE.LineBasicMaterial({color:'#30241c',transparent:true,opacity:.82}));
    hairs.frustumCulled=false; this.scene.add(hairs);
    this.resize = new ResizeObserver(() => {
      const {width,height} = host.getBoundingClientRect();
      this.renderer.setSize(width,height); this.camera.aspect = width/Math.max(height,1); this.camera.updateProjectionMatrix();
    });
    this.resize.observe(host); this.view('studio'); this.clear();
  }

  async load() {
    const signal = this.abort.signal;
    const read = async (path: string) => { const response=await fetch(`/jumper/${path}`,{signal}); if(!response.ok)throw new Error(`No se pudo cargar ${path}`); return response; };
    const [mj,manifest,contract,physical] = await Promise.all([mujocoModule(),read('manifest.json').then(r=>r.json()) as Promise<AssetManifest>,read('app/locomotion.json').then(r=>r.json()),read('physics.json').then(r=>r.json())]);
    if(this.disposed)return;
    const [xml,binary] = await Promise.all([read(manifest.runtime.model).then(r=>r.text()),read(manifest.runtime.geometry).then(async r=>{
      const bytes=await r.arrayBuffer();const head=new Uint8Array(bytes,0,2);
      return head[0]===31&&head[1]===139?new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes;
    })]);
    if(!mj.FS.analyzePath('/jumper',false).exists)mj.FS.mkdir('/jumper');
    const queue=[...manifest.runtime.meshes];
    await Promise.all(Array.from({length:6},async()=>{while(queue.length){const path=queue.shift()!;const bytes=new Uint8Array(await (await read(path)).arrayBuffer());if(this.disposed)return;let dir='/jumper';for(const part of path.split('/').slice(0,-1)){dir+=`/${part}`;if(!mj.FS.analyzePath(dir,false).exists)mj.FS.mkdir(dir);}mj.FS.writeFile(`/jumper/${path}`,bytes);}}));
    if(this.disposed)return;
    this.physics=new InkPhysics(mj,xml,contract,physical,this.settings);
    this.buildVisuals(manifest,binary,mj);
    this.view('studio');this.frame=requestAnimationFrame(this.tick);
    this.report();
  }

  private buildVisuals(manifest:AssetManifest,binary:ArrayBuffer,mj:Awaited<ReturnType<typeof mujocoModule>>){
    const geometries=manifest.runtime.geometries.map(g=>{const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(binary,g.vertices,g.vertexCount),3));geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(binary,g.normals,g.vertexCount),3));geo.setIndex(new THREE.BufferAttribute(new Uint32Array(binary,g.faces,g.faceCount),1));return geo;});
    for(const v of manifest.runtime.visuals){const material=new THREE.MeshStandardMaterial({color:new THREE.Color().setRGB(v.color[0],v.color[1],v.color[2],THREE.SRGBColorSpace),roughness:.42,metalness:.17});const mesh=new THREE.Mesh(geometries[v.geometry],material);mesh.castShadow=mesh.receiveShadow=true;this.scene.add(mesh);this.visuals.push({mesh,body:mj.mj_name2id(this.physics.model,1,v.body),p:new THREE.Vector3(...v.position),q:new THREE.Quaternion(v.quaternion[1],v.quaternion[2],v.quaternion[3],v.quaternion[0])});}
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(.003,.0037,brushGeometry.shaftLength,18),new THREE.MeshStandardMaterial({color:'#70411f',roughness:.5}));handle.rotation.x=Math.PI/2;handle.updateMatrix();handle.geometry.applyMatrix4(handle.matrix);handle.rotation.set(0,0,0);handle.castShadow=true;this.scene.add(handle);this.visuals.push({mesh:handle,body:this.physics.toolBody,p:new THREE.Vector3(0,0,brushGeometry.shaftCenter),q:new THREE.Quaternion()});
    const ring=new THREE.Mesh(new THREE.CylinderGeometry(.0042,.004,.014,18),new THREE.MeshStandardMaterial({color:'#b7a27c',metalness:.75,roughness:.3}));ring.geometry.rotateX(Math.PI/2);this.scene.add(ring);this.visuals.push({mesh:ring,body:this.physics.toolBody,p:new THREE.Vector3(0,0,brushGeometry.ferrule),q:new THREE.Quaternion()});
    const board=new THREE.Mesh(new THREE.BoxGeometry(this.paper.size+.012,this.paper.size+.012,this.paper.z),new THREE.MeshStandardMaterial({color:'#c3a77d',roughness:.85}));board.position.set(this.paper.x,this.paper.y,this.paper.z/2-.0003);board.castShadow=board.receiveShadow=true;this.scene.add(board);
    const sheet=new THREE.Mesh(new THREE.PlaneGeometry(this.paper.size,this.paper.size),new THREE.MeshStandardMaterial({map:this.texture,roughness:1}));sheet.position.set(this.paper.x,this.paper.y,this.paper.z+.00004);sheet.receiveShadow=true;this.scene.add(sheet);
    const rest=new THREE.Mesh(new THREE.BoxGeometry(.05,.014,.012),new THREE.MeshStandardMaterial({color:'#554f45',roughness:.9}));rest.position.set(this.paper.x+.1,this.paper.y-.06,.006);rest.castShadow=true;this.scene.add(rest);
    const well=new THREE.Mesh(new THREE.CylinderGeometry(.019,.022,.009,32),new THREE.MeshStandardMaterial({color:'#262725',roughness:.52}));well.geometry.rotateX(Math.PI/2);well.position.set(this.paper.x+.105,this.paper.y+.015,.0045);well.castShadow=true;this.scene.add(well);
    const pool=new THREE.Mesh(new THREE.CircleGeometry(.014,32),new THREE.MeshStandardMaterial({color:'#121916',roughness:.16,metalness:.1}));pool.position.set(well.position.x,well.position.y,.0091);this.scene.add(pool);
  }

  clear(){this.inkContext.fillStyle='#f7f3e9';this.inkContext.fillRect(0,0,1200,1200);const ctx=this.inkContext;for(let i=0;i<14000;i++){const x=(i*173.137)%1200,y=(i*317.731)%1200;ctx.fillStyle=i%2?'rgba(110,95,66,.035)':'rgba(255,255,255,.15)';ctx.fillRect(x,y,.6+(i%3)*.4,.5);}this.texture.needsUpdate=true;this.drawOutput();}
  private drawOutput(){const ctx=this.output.getContext('2d')!;ctx.clearRect(0,0,this.output.width,this.output.height);ctx.drawImage(this.inkCanvas,0,0,this.output.width,this.output.height);}
  refill(){this.brush.refill();this.report();}
  copy(strokes:Stroke[]){if(!this.physics)return;this.clear();this.physics.settings=this.settings;this.physics.copy(strokes);this.report();}
  toggle(){this.physics?.toggle();this.report();}
  stop(){this.physics?.stop();this.report();}
  view(view:'studio'|'paper'|'brush'){
    const p=this.paper;
    if(view==='paper'){this.camera.position.set(p.x,p.y-.001,p.z+.34);this.orbit.target.set(p.x,p.y,p.z);}
    else if(view==='brush'){this.camera.position.set(p.x+.15,p.y+.18,p.z+.15);this.orbit.target.set(p.x,p.y,p.z+.035);}
    else {this.camera.position.set(.57,.68,.57);this.orbit.target.set(.035,.09,.055);}
    this.orbit.update();
  }
  export(){const a=document.createElement('a');a.download='jumper-tinta.png';a.href=this.inkCanvas.toDataURL('image/png');a.click();}

  private tick=(now:number)=>{
    if(this.disposed)return;
    this.frame=requestAnimationFrame(this.tick);
    const elapsed=this.previous?Math.min(.04,(now-this.previous)/1000):0;this.previous=now;
    if(!document.hidden){
      this.accumulator+=elapsed;const start=performance.now();
      try{while(this.accumulator>=.002&&performance.now()-start<14){this.physics.settings=this.settings;this.physics.step(.002,(brush,dt)=>deposit(this.inkContext,brush,this.paper,this.settings,dt));this.accumulator-=.002;}}catch(error){this.physics.running=false;this.physics.warning=error instanceof Error?error.message:'Error de simulación';this.onError(this.physics.warning);cancelAnimationFrame(this.frame);}
      this.accumulator=Math.min(this.accumulator,.05);
    }else this.accumulator=0;
    this.draw();
    if(now-this.reportAt>100){this.reportAt=now;this.drawOutput();this.report();}
  };

  private draw(){
    const d=this.data;
    for(const v of this.visuals){const b=v.body,q=new THREE.Quaternion(d.xquat[b*4+1],d.xquat[b*4+2],d.xquat[b*4+3],d.xquat[b*4]);v.mesh.position.copy(v.p).applyQuaternion(q).add(new THREE.Vector3(d.xpos[b*3],d.xpos[b*3+1],d.xpos[b*3+2]));v.mesh.quaternion.copy(q).multiply(v.q);}
    const root=this.physics.root(),r=this.physics.basis();let index=0;
    for(const h of this.brush.hairs){const start=new THREE.Vector3(root[0]+.0032*(r[0]*h.u+r[1]*h.v),root[1]+.0032*(r[3]*h.u+r[4]*h.v),root[2]+.0032*(r[6]*h.u+r[7]*h.v));const tip=new THREE.Vector3(h.x,h.y,h.z);
      const axis=new THREE.Vector3(r[2],r[5],r[8]);
      const c1=start.clone().addScaledVector(axis,-h.length*.48);
      const c2=tip.clone().addScaledVector(axis,h.length*.18);
      for(let k=0;k<6;k++)for(const t of [k/6,(k+1)/6]){
        const u=1-t,p=start.clone().multiplyScalar(u*u*u).addScaledVector(c1,3*u*u*t).addScaledVector(c2,3*u*t*t).addScaledVector(tip,t*t*t);
        if(h.contact)p.z=Math.max(this.paper.z+.00012,p.z);
        this.hairPositions[index++]=p.x;this.hairPositions[index++]=p.y;this.hairPositions[index++]=p.z;
      }
    }
    this.hairGeometry.attributes.position.needsUpdate=true;
    if(this.physics.painted){this.texture.needsUpdate=true;this.physics.painted=false;}
    this.orbit.update();this.renderer.render(this.scene,this.camera);
  }
  private report(){
    const p=this.physics;if(!p)return;
    this.host.dataset.physics=JSON.stringify(p.snapshot());
    this.onStats({ready:true,running:p.running,done:p.done,progress:p.progress,force:p.brush.force[2],contacts:p.brush.contacts,speed:p.brush.speed*1000,error:p.error,ink:p.brush.hairs.reduce((sum,h)=>sum+h.wet,0)/61,stroke:Math.min(p.total,p.stroke+1),total:p.total,torque:p.peakTorque,warning:p.warning});
  }
  dispose(){this.disposed=true;this.abort.abort();cancelAnimationFrame(this.frame);this.resize.disconnect();this.orbit.dispose();this.scene.environment?.dispose();this.scene.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.LineSegments){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});this.texture.dispose();this.renderer.dispose();this.renderer.domElement.remove();this.physics?.dispose();}
}
