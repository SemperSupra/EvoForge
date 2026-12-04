// R215 controlled movement/exposure reference using R97 act/step and R213 fields.
// Prospective factorial experiment, not an evolutionary selection engine.
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {column} from '../stratified-arena-r91/strata.mjs';
import {system,totals,act,step} from '../coupled-niche-r97/coupled.mjs';
import {exposure,applyExposure} from '../r213-habitat-exposure/fields.mjs';
const seedList=[42,314159,271828,8675309];
const strata=['basal','soil','deep-water','surface-water','near-air','upper-air'];
const terrain=()=>column([
 {id:'basal',bottom:-4,top:-2,matrix:110,water:20,oxygenGas:120,oxygenWater:40,solute:40,organic:24,hardness:55,permeability:20,poreSize:12,heat:3000,opacity:100},
 {id:'soil',bottom:-2,top:0,matrix:90,water:30,oxygenGas:180,oxygenWater:30,solute:40,organic:24,hardness:25,permeability:60,poreSize:12,heat:3000,opacity:100},
 {id:'deep-water',bottom:0,top:2,water:200,oxygenWater:100,solute:20,organic:24,heat:2400,opacity:70,permeability:80},
 {id:'surface-water',bottom:2,top:3,water:100,oxygenWater:70,solute:10,organic:24,heat:2000,opacity:25,permeability:90},
 {id:'near-air',bottom:3,top:4,oxygenGas:180,organic:24,heat:2500,opacity:10},
 {id:'upper-air',bottom:4,top:6,oxygenGas:160,organic:24,heat:2600,opacity:0}
]);
const traits={size:8,dig:75,gasResp:80,waterResp:80,root:0};
const medium=id=>id.includes('water')?'liquid':id==='soil'||id==='basal'?'burrow':'gas';
const body=(id,layer)=>({id,energy:1000,traits,parts:[{id:'body',layer,medium:medium(layer)}]});
const fields=(layers,{shield,uv,basal,incident})=>({radius:10,height:3,datum:3,strength:shield,transition:.6,chargedIncident:incident,uvIncident:uv,strata:Object.fromEntries(layers.map(l=>[l.id,{chargedAttenuation:l.matrix?.95:l.water?.8:.1,uvAttenuation:l.matrix?1:l.water?.65:.2,localRadiation:l.id==='basal'?basal:0,toxicStress:l.id==='basal'?basal:0,thermalStress:l.id==='basal'?basal:0}]))});
function random(seed){let s=seed>>>0;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};}
// Frozen policy: agents alternate between two adjacent layers based solely on
// same seeded random action schedule. It does NOT evolve or optimize behavior.
// Supplying identical actions to both arms isolates the environmental costs.
const creatures=[{id:'burrower',home:'soil',other:'basal'},{id:'swimmer',home:'surface-water',other:'deep-water'},{id:'flyer',home:'near-air',other:'upper-air'}];
function makeSchedule(seed){
 const rng=random(seed);return Array.from({length:24},()=>creatures.map(c=>({id:c.id,target:rng()<.5?c.home:c.other,requested:1+Math.floor(rng()*2)})));
}
function run(seed,arm){
 const layers=terrain(),s0=system({width:3,depth:1,columns:[layers,layers,layers],locals:creatures.map(c=>({organisms:[body(c.id,c.home)]}))});
 let s=s0;const before=totals(s),f=fields(layers,arm),radials=[0,0,9.8],schedule=makeSchedule(seed),observations=[];
 const costs=Object.fromEntries(creatures.map(c=>[c.id,{exposure:0,movement:0,feeding:0,breathing:0,visits:{}}]));
 for(let i=0;i<schedule.length;i++){
  // No transport in this factorial: static matched inventories, finite food/O2
  // are consumed, no replenishment. R97 movement/feeding/breathing are real.
  for(const a of schedule[i]){
   const o=s.locals.flatMap(l=>l.organisms).find(x=>x.id===a.id),p=o.parts[0],c=costs[a.id];
   if(p.layer!==a.target){s=act(s,a.id,'move',{part:'body',target:a.target,medium:medium(a.target)});c.movement+=s.receipt.cost;}
   s=act(s,a.id,'breathe',{part:'body',requested:1});c.breathing+=s.receipt.used;
   s=act(s,a.id,'feed',{part:'body',requested:a.requested});c.feeding+=s.receipt.taken;
   c.visits[a.target]=(c.visits[a.target]||0)+1;
  }
  s=applyExposure(s,f,radials);
  for(const e of s.receipt.exposures)costs[e.actor].exposure+=e.debit;
  assert.deepEqual(totals(s),before);
  observations.push({tick:i+1,energy:Object.fromEntries(s.locals.flatMap(l=>l.organisms.map(o=>[o.id,o.energy]))),exposure:s.receipt.exposures.map(e=>({actor:e.actor,debit:e.debit,dose:e.parts[0].dose}))});
 }
 assert.deepEqual(totals(s),before);
 return {seed,arm,initial:before,final:totals(s),schedule,costs,observations,endEnergy:observations.at(-1).energy};
}
const rows=[];
for(const seed of seedList)for(const shield of [0,1])for(const uv of [0,100])for(const basal of [0,30])for(const incident of [0,100])rows.push(run(seed,{shield,uv,basal,incident}));
assert.equal(rows.length,64);
const paired=[];
for(const a of rows.filter(r=>r.arm.shield===0)){
 const b=rows.find(r=>r.seed===a.seed&&r.arm.shield===1&&['uv','basal','incident'].every(k=>r.arm[k]===a.arm[k]));
 assert.ok(b);assert.deepEqual(a.schedule,b.schedule);
 for(const id of creatures.map(c=>c.id)){
  const x=a.costs[id],y=b.costs[id];assert.equal(x.movement,y.movement);assert.equal(x.feeding,y.feeding);assert.deepEqual(x.visits,y.visits);assert.ok(y.exposure<=x.exposure);
  if(a.arm.incident===0)assert.equal(x.exposure,y.exposure);
  paired.push({seed:a.seed,uv:a.arm.uv,basal:a.arm.basal,incident:a.arm.incident,actor:id,unshielded:x.exposure,shielded:y.exposure});
 }
}
const basalPairs=[];
for(const a of rows.filter(r=>r.arm.basal===0)){
 const b=rows.find(r=>r.seed===a.seed&&r.arm.basal===30&&['uv','shield','incident'].every(k=>r.arm[k]===a.arm[k]));
 assert.ok(b);for(const id of ['swimmer','flyer'])assert.equal(a.costs[id].exposure,b.costs[id].exposure);
 assert.ok(b.costs.burrower.exposure>a.costs.burrower.exposure);
 basalPairs.push({seed:a.seed,uv:a.arm.uv,shield:a.arm.shield,incident:a.arm.incident,baseline:a.costs.burrower.exposure,basal:b.costs.burrower.exposure});
}
const summary={schema:'evoforge.habitat-doe.v1',scope:'R97/R213 reference; fixed matched action policy; no native kinematics, dynamic transport, radiation calibration, heritability or evolution',seeds:seedList,armsPerSeed:16,ticksPerArm:24,rows:rows.length,pairedCount:paired.length,basalPairCount:basalPairs.length,conservationChecks:rows.length*24,shieldEffect:paired.filter(p=>p.incident===100).reduce((a,p)=>{a[p.actor]??={n:0,saved:0};a[p.actor].n++;a[p.actor].saved+=p.unshielded-p.shielded;return a;},{}),basalEffect:{n:basalPairs.length,totalAdded:basalPairs.reduce((a,p)=>a+p.basal-p.baseline,0)}};
await mkdir('r215-evidence',{recursive:true});await writeFile('r215-evidence/doe.json',JSON.stringify({summary,paired,basalPairs,rows},null,2)+'\n');console.log(JSON.stringify(summary,null,2));
