import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {simulate,SCOPES,CONTROLLERS,REGIMES,SEEDS,HOLDOUT,LIMITS} from './model.mjs';
const regime=process.env.REGIME;assert.ok(REGIMES.includes(regime));const out='r264-evidence/'+regime;await mkdir(out,{recursive:true});
const rows=[];const H=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
for(const seed of SEEDS)for(const scope of SCOPES)for(const controller of CONTROLLERS){
 const r=simulate({seed,regime,scope,controller});assert.equal(r.final.maxResidual,0);assert.equal(r.final.external,LIMITS.ticks*LIMITS.input);
 const {terminalAgents,food,...metrics}=r.final;
 const file=seed+'-'+scope+'-'+controller+'.json';await writeFile(out+'/'+file,JSON.stringify(r));
 rows.push({seed,scope,controller,...metrics,stateDigest:H(r.final),receiptDigest:H(r),file});
}
assert.equal(rows.length,64);assert.ok(!SEEDS.some(x=>HOLDOUT.includes(x)));
const comparisons=SEEDS.map(seed=>{const pick=(scope,c)=>rows.find(r=>r.seed===seed&&r.scope===scope&&r.controller===c),a=pick('mixed','select'),b=pick('mixed','modulate'),p=pick('mixed','permuted'),sa=pick('shared','select'),sb=pick('shared','modulate');assert.equal(sa.stateDigest,sb.stateDigest);return {seed,modMinusSelect:{alive:b.alive-a.alive,births:b.births-a.births,consumed:b.consumed-a.consumed,aliveTicks:b.aliveTicks-a.aliveTicks,moved:b.moved-a.moved},modMinusPermuted:{alive:b.alive-p.alive,births:b.births-p.births,consumed:b.consumed-p.consumed,aliveTicks:b.aliveTicks-p.aliveTicks},sharedPlaceboEqual:true};});
await writeFile(out+'/summary.json',JSON.stringify({schema:'evoforge.r264.screen.v1',source:process.env.GITHUB_SHA,regime,seeds:SEEDS,reservedHoldout:HOLDOUT,scope:'normalized 1D reference; hand-seeded neural weights and local mutation; no trained repertoire or Arena claim',limits:LIMITS,rows,comparisons},null,2));
console.log(JSON.stringify({regime,rows:rows.length,comparisons},null,2));
