import test from 'node:test';
import assert from 'node:assert/strict';
import {simulate,SEEDS,REGIMES,LIMITS,SPECIES} from './model.mjs';
import {simulate as previous} from '../r265-neural-range-control-sensitivity/model.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const regime=process.env.REGIME||'steady';
assert.ok(REGIMES.includes(regime));
const arms=[...[54,76].flatMap(ruleRest=>[0,1].map(ruleBrainCost=>({controller:'rule',ruleRest,ruleBrainCost}))),{controller:'select'},...[2,4,8].map(gain=>({controller:'modulate',gain})),{controller:'permuted'}];
const comparable=({neuralEvaluations,neuralAttempts,...rest})=>rest;
test('R265 behavior retained, full fee before inference, conservation and negative controls',()=>{
 const summary=[];
 for(const seed of SEEDS)for(const arm of arms){
  const cfg={seed,regime,scope:'mixed',...arm};
  const r=simulate(cfg),old=previous({...cfg,observe:false});
  assert.deepEqual(comparable(r.final),comparable(old.final),'behavior regression');
  assert.equal(r.final.neuralEvaluations,r.final.neuralCalls);
  assert.equal(r.final.neuralAttempts,arm.controller==='rule'?0:r.final.aliveTicks);
  let attempts=0,paid=0,denied=0,actions=0,previousDissipated=0;
  for(const tick of r.receipts){
   let debit=0;
   for(const e of tick.events){
    if(e.kind!=='action')continue;
    actions++;debit+=e.base+e.brain+e.move;
    assert.equal(e.before-e.base-e.brain-e.move+e.eat,e.after);
    assert.equal(e.base,Math.min(e.before,SPECIES[e.species].basal));
    if(arm.controller!=='rule')attempts++;
    if(e.decision==='evaluated'){
     assert.equal(e.brain,e.fee);assert.ok(e.before-e.base>=e.fee);
     assert.equal(e.effective.bite,SPECIES[e.species].bite);
     if(arm.controller!=='rule'){assert.equal(e.fee,LIMITS.networkCost);paid++;}
    }else{
     assert.ok(['basal-exhausted','insufficient-fee'].includes(e.decision));
     assert.equal(e.requested,null);assert.equal(e.effective,null);assert.equal(e.brain,0);
     assert.equal(e.move,0);assert.equal(e.eat,0);assert.equal(e.x,e.x0);
     if(e.decision==='basal-exhausted')assert.equal(e.before,e.base);
     else assert.ok(e.before-e.base<e.fee);
     if(arm.controller!=='rule')denied++;
    }
   }
   assert.equal(tick.dissipated-previousDissipated,debit);previousDissipated=tick.dissipated;
   assert.equal(r.final.initial+tick.external,tick.stored+tick.dissipated);
  }
  assert.equal(paid,r.final.neuralEvaluations);assert.equal(attempts,paid+denied);
  assert.equal(actions,r.final.aliveTicks);
  summary.push({seed,arm,attempts,paid,denied,actions,ledgers:r.receipts.length,oldEvaluations:old.final.neuralEvaluations,finalAlive:r.final.alive,births:r.final.births});
 }
 assert.ok(summary.some(x=>x.denied>0),'exercise denied inference');
 mkdirSync('r266-evidence',{recursive:true});writeFileSync('r266-evidence/summary.json',JSON.stringify({regime,source:process.env.GITHUB_SHA||null,summary},null,2));
 console.log(JSON.stringify({regime,trials:summary.length,attempts:summary.reduce((s,x)=>s+x.attempts,0),paid:summary.reduce((s,x)=>s+x.paid,0),denied:summary.reduce((s,x)=>s+x.denied,0),ledgers:summary.reduce((s,x)=>s+x.ledgers,0)}));
});
test('observer parity and zero gain placebo',()=>{
 const c={seed:SEEDS[0],scope:'mixed',regime,controller:'select'};
 assert.deepEqual(simulate(c).final,simulate({...c,observe:false}).final);
 assert.deepEqual(simulate(c).final,simulate({...c,controller:'modulate',gain:0}).final);
});
