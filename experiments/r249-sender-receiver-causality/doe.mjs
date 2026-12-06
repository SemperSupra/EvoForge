// R249 paired single-step intervention from the exact same pre-step state.
// No new biology, no fitness reward, no independence claim for repeated snapshots.
import {init,step,summarize,checkLedger,chooseDirection,photonsAt} from '../r244-light-ecology-viability/model.mjs';
import {mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const env={harvest:12,plantFood:8,creatureMaintenance:1,plantCap:48,creatureCap:48};
const seeds=Array.from({length:12},(_,i)=>501+i),checkpoints=Array.from({length:16},(_,i)=>11+48*i),rows=[];
const H=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const cfg=p=>({emission:'on',perception:p,env});
const count=(w,k)=>w.organisms.filter(a=>a.kind===k).length;
for(const seed of seeds){
 const base=init(seed);
 for(const target of checkpoints){
  while(base.tick<target)step(base,cfg('off'));
  const prior=structuredClone(base),priorHash=H(prior),outputs={};
  for(const p of ['off','on','permuted']){
   const w=structuredClone(prior),receipt=step(w,cfg(p)),summary=summarize(w);
   assert.equal(H(base),priorHash);assert.equal(receipt.tick,target+1);assert.equal(receipt.night,true);checkLedger(w);
   if(p==='off')assert.equal(receipt.actions.length,0);
   for(const action of receipt.actions){
    const pre=prior.organisms.find(a=>a.id===action.id);assert.ok(pre);assert.notEqual(action.baseline,action.direction);
    const oracle=chooseDirection(pre,receipt.events,action.baseline,p);assert.equal(oracle.direction,action.direction);assert.equal(oracle.left,action.left);assert.equal(oracle.right,action.right);assert.equal(oracle.channel,action.channel);
    assert.ok(photonsAt(receipt.events,(pre.cell+31)%32,action.channel,pre.id)+photonsAt(receipt.events,(pre.cell+1)%32,action.channel,pre.id)>0);
   }
   outputs[p]={events:receipt.events,actions:receipt.actions,births:receipt.births,summary,finalStateHash:H(w),deltaFood:summary.ledger.food-checkLedger(prior).food,deltaStored:summary.ledger.stored-checkLedger(prior).stored,creatures:count(w,'creature'),plants:count(w,'plant')};
  }
  assert.deepEqual(outputs.off.events,outputs.on.events);assert.deepEqual(outputs.off.events,outputs.permuted.events);
  const a=outputs.on,b=outputs.off,n=outputs.permuted;const delta=(x,y)=>({stored:x.deltaStored-y.deltaStored,food:x.deltaFood-y.deltaFood,creatures:x.creatures-y.creatures,plants:x.plants-y.plants,births:x.births.length-y.births.length});
  rows.push({seed,tick:target+1,priorHash,priorPopulation:{plants:count(prior,'plant'),creatures:count(prior,'creature')},outputs,matchedMinusOff:delta(a,b),matchedMinusPermuted:delta(a,n)});
 }
}
assert.equal(rows.length,192);
const active=rows.filter(r=>r.outputs.off.events.length>0),responsive=rows.filter(r=>r.outputs.on.actions.length>0);
assert.ok(active.length>=96,'insufficient real emission contexts');assert.ok(responsive.length>=24,'insufficient real receiver interventions');
const result={source:process.env.GITHUB_SHA,scope:'same-state causal mechanism only; paired seed clusters, not 192 independent evolutionary trials or communication fitness',design:{seeds,checkpoints,env,arms:['off','on','permuted'],gate:'identical pre-action emissions; no off-arm responses; every observed action independently predicted by receptor oracle; >=96 emitting contexts and >=24 responsive contexts'},rows,activeContexts:active.length,responsiveContexts:responsive.length,status:'PASS_CAUSAL_MECHANISM_MEASUREMENT_ONLY'};
await mkdir('r249-evidence',{recursive:true});await writeFile('r249-evidence/receipt.json',JSON.stringify(result,null,2));const sum=(f)=>rows.reduce((s,r)=>s+f(r),0);
console.log(JSON.stringify({contexts:rows.length,active:active.length,responsive:responsive.length,emissions:sum(r=>r.outputs.off.events.length),matchedActions:sum(r=>r.outputs.on.actions.length),permutedActions:sum(r=>r.outputs.permuted.actions.length),matchedMinusOffStored:sum(r=>r.matchedMinusOff.stored),matchedMinusPermutedStored:sum(r=>r.matchedMinusPermuted.stored)},null,2));
