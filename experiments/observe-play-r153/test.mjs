import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {basinFromHeightfield,volumeFor} from '../observe-play-r139/water.mjs';
import {domain,initial,step,SECTORS} from './boundary.mjs';
import {LIMITS} from '../observe-play-r152/bowl.mjs';
const flat=()=>0, bowl=(x,z)=>.035*(x*x+z*z),base=basinFromHeightfield(flat),bowlBase=basinFromHeightfield(bowl);
const scenarios=[
 {name:'sealed-bowl',d:domain(bowlBase,bowl),level:.25,cmd:[1,0],tracers:[{id:'a',x:0,z:0,mass:1}],water:false,matter:false},
 {name:'open-plateau',d:domain(base,flat,{outer:'open'}),level:.40,cmd:[1,0],tracers:[{id:'a',x:9.2,z:0,mass:2}],water:true,matter:true},
 {name:'finite-lip',d:domain(base,flat,{outer:'spillway',lip:.30}),level:.18,cmd:[1,0],tracers:[{id:'a',x:9.2,z:0,mass:2}],water:true,matter:false},
 {name:'below-lip-neutral',d:domain(base,flat,{outer:'spillway',lip:.30}),level:.18,cmd:[0,0],tracers:[{id:'a',x:0,z:0,mass:1}],water:false,matter:false},
 {name:'mixed-drain',d:domain(base,flat,{outer:i=>i<4||i>=60?'open':'sealed'}),level:.35,cmd:[1,0],tracers:[{id:'a',x:9.2,z:0,mass:2}],water:true,matter:true},
 {name:'annular-inner-open',d:domain(base,flat,{outer:'sealed',inner:'open',innerRadius:2.5}),level:.4,cmd:[-1,0],tracers:[{id:'a',x:2.8,z:0,mass:2}],water:true,matter:true},
 {name:'annular-inner-sealed',d:domain(base,flat,{outer:'sealed',inner:'sealed',innerRadius:2.5}),level:.4,cmd:[-1,0],tracers:[{id:'a',x:2.8,z:0,mass:2}],water:false,matter:false}
];
const rows=[];
for(const c of scenarios){
 const s0=initial(c.d,c.level,c.tracers);
 const run=()=>{let s=s0,waterResidual=0,massResidual=0,planeResidual=0;
  for(let t=0;t<360;t++){
   const old=s;s=step(c.d,s,...(t<180?c.cmd:[0,0]));
   const water=s.waterOut.reduce((a,v)=>a+v,0);
   const mass=s.tracers.reduce((a,p)=>a+p.mass,0)+s.matterOut.reduce((a,p)=>a+p.mass,0);
   waterResidual=Math.max(waterResidual,Math.abs(s.initialVolume-s.volume-water));
   massResidual=Math.max(massResidual,Math.abs(s.initialMass-mass));
   planeResidual=Math.max(planeResidual,Math.abs(volumeFor(c.d.basin,s.base,...s.slope)-s.volume));
   assert.ok(s.volume>=0&&s.volume<=old.volume+1e-9);
   assert.ok(waterResidual<1e-7&&massResidual<1e-9&&planeResidual<1e-7);
   assert.ok(Math.hypot(...s.attitude)<=LIMITS.maxAngle+1e-10);
   assert.equal(new Set([...s.tracers,...s.matterOut].map(p=>p.id)).size,c.tracers.length);
   for(const p of s.tracers){const r=Math.hypot(p.x,p.z);assert.ok(r<=c.d.basin.radius+1e-7&&r>=c.d.basin.innerRadius-1e-7);}
   for(let i=0;i<s.waterOut.length;i++){assert.ok(s.waterOut[i]>=old.waterOut[i]-1e-10);if(c.d.ports[i].kind==='sealed')assert.equal(s.waterOut[i],0);}
   for(const p of s.matterOut)assert.equal(c.d.ports.find(q=>q.id===p.port).kind,'open');
  }
  const loss=s.initialVolume-s.volume;
  assert.equal(loss>1e-7,c.water,c.name+' water');assert.equal(s.matterOut.length>0,c.matter,c.name+' matter');
  if(c.name==='annular-inner-open'){assert.ok(s.matterOut.every(p=>p.port.startsWith('inner:')));assert.equal(s.waterOut.slice(0,SECTORS).reduce((a,v)=>a+v,0),0);}
  assert.ok(Math.hypot(...s.attitude)<1e-9);
  return {s,loss,waterResidual,massResidual,planeResidual};
 };
 const a=run(),b=run();assert.deepEqual(a,b);
 rows.push({name:c.name,initialVolume:s0.volume,remainingVolume:a.s.volume,waterRunoff:a.loss,escaped:a.s.matterOut,waterResidual:a.waterResidual,massResidual:a.massResidual,planeResidual:a.planeResidual,digest:createHash('sha256').update(JSON.stringify(a)).digest('hex')});
}
assert.throws(()=>domain(base,flat,{outer:'teleport'}),/boundary kind/);
assert.throws(()=>initial(scenarios[1].d,.4,[{id:'x',x:0,z:0,mass:1},{id:'x',x:0,z:0,mass:1}]),/identity/);
console.log('R153_BOUNDARY '+JSON.stringify({pass:true,scope:'closed/finite lip/open/mixed/inner annular boundary CPU reference; no full hydrodynamics, erosion, creature exits or live integration',rows}));
