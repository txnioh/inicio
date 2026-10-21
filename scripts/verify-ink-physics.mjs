import fs from 'node:fs';
import assert from 'node:assert/strict';
import loadMujoco from '@mujoco/mujoco';
import { InkPhysics } from '../src/app/jumper/ink/physics.ts';
import { defaults,example } from '../src/app/jumper/ink/brush.ts';

const root=new URL('../public/jumper/',import.meta.url);
const json=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
const mj=await loadMujoco();mj.FS.mkdir('/jumper');
for(const path of json('manifest.json').runtime.meshes){let directory='/jumper';for(const part of path.split('/').slice(0,-1)){directory+='/'+part;if(!mj.FS.analyzePath(directory,false).exists)mj.FS.mkdir(directory);}mj.FS.writeFile('/jumper/'+path,fs.readFileSync(new URL(path,root)));}
const xml=fs.readFileSync(new URL('scene.xml',root),'utf8');
const reports=[];
const names=process.argv.slice(2);const cases=names.length?names:['bamboo','mountain','enso','corners','edges','dots','spiral','heart','star','zigzag','bamboo-light','bamboo-heavy'];
for(const name of cases){
 const settings={...defaults,...(name==='bamboo-light'?{pressure:.15,stiffness:.4,speed:1.8}:name==='bamboo-heavy'?{pressure:1,stiffness:2,speed:1.8}:{})};
 const physics=new InkPhysics(mj,xml,json('app/locomotion.json'),json('physics.json'),settings);
 for(let i=0;i<1200;i++)physics.step(.002);
 assert.equal(physics.brush.contacts,0,'idle brush must clear the paper');
 const point=(x,y,p=.6)=>({x,y,p,t:0});
 const curve=(f,n=140)=>Array.from({length:n},(_,i)=>{const t=i/(n-1);return point(...f(t),.15+.75*Math.sin(Math.PI*t)**.7);});
 const square=(lo,hi)=>[[point(lo,lo),point(hi,lo),point(hi,hi),point(lo,hi),point(lo,lo)]];
 const strokes=name==='corners'?square(.15,.85):name==='edges'?square(.025,.975):
 name==='dots'?[[point(.3,.3)],[point(.7,.3,.2)],[point(.5,.7,.9)]]:
 name==='spiral'?[curve(t=>{const a=t*5*Math.PI,r=.04+t*.29;return[.5+Math.cos(a)*r,.5+Math.sin(a)*r];})]:
 name==='heart'?[curve(t=>{const a=t*2*Math.PI;return[.5+.018*16*Math.sin(a)**3,.5-.018*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))];})]:
 name==='star'?[Array.from({length:11},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,r=i%2?.14:.34;return point(.5+Math.cos(a)*r,.5+Math.sin(a)*r);})]:
 name==='zigzag'?[Array.from({length:8},(_,i)=>point(i%2?.85:.15,.15+i*.1,i%2?.2:.9))]:example(name.startsWith('bamboo')?'bamboo':name);

 physics.copy(strokes);
 let steps=0,marks=0,transferContacts=0,gripperContacts=0,bodyContacts=0;
 while(physics.running&&steps++<45000){
  physics.step(.002,()=>marks++);
  if(physics.phase==='travel'&&physics.brush.contacts)transferContacts++;
  if(steps%5===0){
   const contacts=physics.data.contact;
   for(let i=0;i<physics.data.ncon;i++){
    const contact=contacts.get(i);if(!contact)continue;
    const a=mj.mj_id2name(physics.model,5,contact.geom1),b=mj.mj_id2name(physics.model,5,contact.geom2);
    if((a==='ink_paper'&&b?.startsWith('LF_'))||(b==='ink_paper'&&a?.startsWith('LF_')))gripperContacts++;
    // The painting arm and brush must never brush against Jumper's own legs or body.
    const arm=n=>n?.startsWith('LF_')||n?.startsWith('ink_h')||n?.startsWith('ink_f');
    if(arm(a)!==arm(b)&&a!=='ink_paper'&&b!=='ink_paper'&&!a?.startsWith('playground')&&!b?.startsWith('playground'))bodyContacts++;
    contact.delete();
   }
   contacts.delete();
  }
 }
 const report={name,done:physics.done,time:steps*.002,marks,transferContacts,gripperContacts,bodyContacts,...physics.snapshot()};reports.push(report);
 console.log(JSON.stringify({name,done:report.done,time:report.time,warning:report.warning,checks:report.checks,final:report.tip,goal:report.goal}));
 physics.dispose();
}
fs.mkdirSync('output',{recursive:true});fs.writeFileSync('output/jumper-ink-physics.json',JSON.stringify(reports,null,2));
for(const report of reports){
 assert.equal(report.transferContacts,0,`${report.name}: brush dragged between strokes`);
 assert.equal(report.gripperContacts,0,`${report.name}: gripper hit the paper`);
 assert.equal(report.bodyContacts,0,`${report.name}: painting arm hit Jumper's body`);
 assert(report.done,`${report.name}: ${report.warning||'timed out'}`);
 assert(report.checks.every(c=>c.landed&&c.lifted),'every stroke must land and lift');
 assert(report.checks.every(c=>c.samples>0&&c.touching/c.samples>.98),`${report.name}: missing paper contact`);
 assert(report.checks.every(c=>c.maxError<5),`${report.name}: tracking error exceeded 5 mm`);
 assert.equal(report.contacts,0,'completed brush must be lifted');
}
console.log(`${reports.length} full MuJoCo drawings passed.`);
