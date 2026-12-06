import {init,step,summarize} from './model.mjs';import {mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const arms=[
 {name:'original',harvest:5,plantFood:3,creatureMaintenance:2,plantCap:96,creatureCap:96},
 {name:'capacity-partition',harvest:5,plantFood:3,creatureMaintenance:2,plantCap:48,creatureCap:48},
 {name:'resource-8-5',harvest:8,plantFood:5,creatureMaintenance:2,plantCap:96,creatureCap:96},
 {name:'resource-12-8',harvest:12,plantFood:8,creatureMaintenance:2,plantCap:96,creatureCap:96},
 {name:'resource-8-5-partition',harvest:8,plantFood:5,creatureMaintenance:2,plantCap:48,creatureCap:48},
 {name:'resource-12-8-partition',harvest:12,plantFood:8,creatureMaintenance:2,plantCap:48,creatureCap:48},
 {name:'resource-8-5-partition-low-maintenance',harvest:8,plantFood:5,creatureMaintenance:1,plantCap:48,creatureCap:48},
 {name:'resource-12-8-partition-low-maintenance',harvest:12,plantFood:8,creatureMaintenance:1,plantCap:48,creatureCap:48}
],seeds=Array.from({length:12},(_,i)=>201+i),holdoutSeeds=Array.from({length:12},(_,i)=>301+i),ticks=480,rows=[];
function run(seed,env,stage){const w=init(seed),timeline=[];for(let t=0;t<ticks;t++){step(w,{emission:'off',perception:'off',env});if((t+1)%24===0)timeline.push(summarize(w));}const summary=summarize(w);assert.equal(summary.stats.emissions,0);assert.equal(summary.stats.responses,0);return {stage,seed,arm:env.name,summary,timeline,viable:summary.groups.plant.count>=5&&summary.groups.creature.count>=5,sha256:createHash('sha256').update(JSON.stringify(w)).digest('hex')};}
for(const arm of arms)for(const seed of seeds)rows.push(run(seed,arm,'selection'));
const ranking=arms.map((a,i)=>{const r=rows.filter(x=>x.arm===a.name);return {name:a.name,order:i,viable:r.filter(x=>x.viable).length,meanExternalInput:r.reduce((s,x)=>s+x.summary.ledger.input,0)/r.length};}).sort((a,b)=>b.viable-a.viable||a.meanExternalInput-b.meanExternalInput||a.order-b.order);
const selected=ranking.find(r=>r.viable>=10)??null;let holdout=null;
if(selected){const arm=arms.find(a=>a.name===selected.name),r=holdoutSeeds.map(seed=>run(seed,arm,'holdout'));rows.push(...r);holdout={viable:r.filter(x=>x.viable).length,total:r.length,passed:r.filter(x=>x.viable).length>=10};}
await mkdir('r244-evidence',{recursive:true});const result={source:process.env.GITHUB_SHA,design:{arms,seeds,holdoutSeeds,ticks,gate:'at least 10 of 12 seeds with >=5 living plants and >=5 creatures at tick480; select by viable count then minimum mean external input; holdout without retuning; no light or perception in any arm'},ranking,selected,holdout,rows,status:holdout?.passed?'BASELINE_VIABILITY_DIAGNOSTIC_PASS':'NO_ADMITTED_VIABLE_BASELINE'};await writeFile('r244-evidence/receipt.json',JSON.stringify(result,null,2));console.log(JSON.stringify({ranking,selected,holdout,status:result.status},null,2));
// A scientific negative is retained as a real non-pass rather than a passing viability claim.
assert.ok(holdout?.passed,'No prospectively admitted viable baseline');
