import assert from 'node:assert/strict';
import { Brush, defaults, example, resample } from '../src/app/jumper/ink/brush.ts';
const brush=new Brush(),basis=[1,0,0,0,1,0,0,0,1],paper={x:0,y:0,z:0,size:.2,angle:0};
brush.step([0,0,.04],basis,paper,.002,defaults);
assert.equal(brush.contacts,0,'a lifted brush must not touch the paper');
for(let i=0;i<200;i++)brush.step([0,0,.021],basis,paper,.002,defaults);
assert(brush.contacts>0);assert(brush.force[2]>0);
const light=brush.force[2];
brush.step([0,0,.018],basis,paper,.002,defaults);
assert(brush.force[2]>light,'more compression must cause more normal force');
let maxLag=0;
for(let i=0;i<400;i++){const x=i*.00004;brush.step([x,0,.021],basis,paper,.002,defaults);maxLag=Math.max(maxLag,Math.abs(x-brush.hairs[0].x));}
assert(maxLag>0.0001,'bristles must lag the handle rather than stamp an ideal path');
assert(brush.hairs.every(h=>[h.x,h.y,h.z,h.vx,h.vy,h.wet].every(Number.isFinite)));
assert(brush.hairs.some(h=>h.wet<1),'moving contacts consume ink');
brush.refill();assert(brush.hairs.every(h=>h.wet===1));
brush.step([0,0,.05],basis,paper,.002,defaults);assert.equal(brush.contacts,0);
// Tilted hairs must remain on the same physical plane and load their true footprint.
const angle=Math.PI/6,c=Math.cos(angle),s=Math.sin(angle),tilted=[c,0,s,0,1,0,-s,0,c];
for(let i=0;i<200;i++)brush.step([.02,0,.018],tilted,paper,.002,defaults);
assert(brush.contacts>0);assert(brush.force[2]>0);
assert(brush.hairs.filter(h=>h.contact).every(h=>h.z===paper.z),'contact tips cannot pass through the paper');
assert(brush.center.every(Number.isFinite)&&brush.moment.every(Number.isFinite),'contact wrench must be finite');
assert.equal(brush.center[2],paper.z);
let previousContacts=0,previousForce=0;
const vertical=new Brush();
for(const height of [.0255,.024,.022,.02]){
 for(let i=0;i<100;i++)vertical.step([0,0,height],basis,paper,.002,defaults);
 assert(vertical.contacts>=previousContacts);assert(vertical.force[2]>previousForce);
 previousContacts=vertical.contacts;previousForce=vertical.force[2];
}
for(const name of ['enso','mountain','bamboo'])for(const s of example(name)){
 const result=resample(s);assert.deepEqual(result[0],s[0]);assert.deepEqual(result.at(-1),s.at(-1));
 assert(result.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&p.p>=0&&p.p<=1));
}
assert.deepEqual(resample([]),[]);
console.log(`Brush checks passed: free/contact, pressure-force, lag (${(maxLag*1000).toFixed(2)} mm), stability, ink, lift, stroke order.`);
