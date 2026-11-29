// Deterministic screening/holdout analysis. Negative outcomes are retained.
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {worlds,cases,design} from './scenes.mjs';
const stage=process.argv[2],input=process.argv[3],out=process.argv[4],selectionFile=process.argv[5];
assert.ok(['screen','holdout'].includes(stage));assert.ok(input&&out);
const previous=stage==='holdout'?JSON.parse(await readFile(selectionFile,'utf8')):null;
async function find(dir){const arr=[];for(const e of await readdir(dir,{withFileTypes:true})){const f=join(dir,e.name);if(e.isDirectory())arr.push(...await find(f));else if(e.name==='trials.json')arr.push(f);}return arr;}
const files=await find(input),rows=[],identities=new Set(),sources=new Set();
assert.equal(files.length,worlds.length,'one receipt per world');
for(const f of files){const data=JSON.parse(await readFile(f,'utf8'));assert.equal(data.stage,stage);assert.equal(data.design.version,design.version);identities.add(data.wasmSHA256);sources.add(data.sourceCommit);rows.push(...data.rows);}
assert.equal(identities.size,1);assert.equal(sources.size,1);
const expected=worlds.flatMap(w=>cases(w.id,stage,previous?.selected.filter(x=>x.world===w.id).map(x=>x.id)??null).map(t=>t.key)).sort();
assert.deepEqual(rows.map(r=>r.key).sort(),expected,'missing or duplicate trials');
assert.ok(rows.every(r=>r.status==='executed'),'engine-invalid results must be repaired, never classified as ecological collapse');
const sum=a=>a.reduce((v,x)=>v+x,0),mean=a=>sum(a)/Math.max(1,a.length),clamp=x=>Math.max(0,Math.min(1,x));
const ratio=(x,y)=>y>0?x/y:(x>0?1:0);
const calm=new Map(rows.filter(r=>r.event==='calm').map(r=>[r.recipe.id+':'+r.seed,r]));
const results=[];
for(const row of rows){
 const control=calm.get(row.recipe.id+':'+row.seed);assert.ok(control);
 const cut=row.protocol.challengeAfter;
 // These are sampled states/metrics, not a claim of bit-identical GPU execution.
 assert.deepEqual(row.samples.filter(s=>s.tick<=cut),control.samples.filter(s=>s.tick<=cut),'matched prechallenge state mismatch '+row.key);
 const start=row.samples[0],pre=row.samples.find(s=>s.tick===cut),end=row.samples.at(-1),ce=control.samples.at(-1);
 const tail=row.samples.slice(-3),during=row.samples.filter(s=>s.tick>=cut&&s.tick<=cut+120);
 assert.ok(pre&&during.length>0&&end.tick===row.protocol.ticks);
 const faunaRetention=ratio(end.alive,start.alive),richnessRetention=ratio(end.richness,start.richness);
 const floraRetention=ratio(end.flora,pre.flora),recoverFauna=ratio(end.alive,ce.alive),recoverFlora=ratio(end.flora,ce.flora);
 const resistanceFauna=ratio(Math.min(...during.map(s=>s.alive)),Math.max(1,pre.alive));
 const flags=[];
 if(tail.every(s=>s.alive===0))flags.push('persistent-fauna-extinction');
 if(tail.every(s=>s.flora<pre.flora*.1))flags.push('persistent-resource-depletion');
 if(end.richness<Math.max(2,Math.ceil(start.richness/2)))flags.push('major-species-loss');
 if(end.alive<start.alive*.5)flags.push('low-fauna-abundance');
 if(row.event!=='calm'&&ce.alive>0&&end.alive===0)flags.push('extinction-observed-only-under-challenge');
 if(row.event!=='calm'&&ce.alive===0)flags.push('matched-calm-also-extinct');
 const dominant=end.alive?Math.max(...end.pop)/end.alive:0;
 if(end.richness>=2&&dominant>.8)flags.push('dominance');
 const recovery=Math.min(clamp(recoverFauna),clamp(recoverFlora));
 const screenPass=flags.every(f=>!['persistent-fauna-extinction','persistent-resource-depletion','major-species-loss','low-fauna-abundance'].includes(f))&&recovery>=.5&&ce.alive>0;
 // Operational ranking, explicitly not a measure of player enjoyment or a
 // scientific threshold for real-world ecosystem stability.
 const score=.40*clamp(faunaRetention)+.25*clamp(richnessRetention)+.20*recovery+.10*clamp(floraRetention)+.05*clamp(end.births/Math.max(1,start.alive));
 results.push({key:row.key,recipeId:row.recipe.id,world:row.recipe.world,composition:row.recipe.composition,flora:row.recipe.flora,seed:row.seed,event:row.event,screenPass,score,flags,initial:{alive:start.alive,richness:start.richness},pre:{alive:pre.alive,richness:pre.richness,flora:pre.flora},final:{alive:end.alive,richness:end.richness,flora:end.flora,pop:end.pop,births:end.births,deaths:end.deaths,generations:end.generations},faunaRetention,richnessRetention,floraRetention,recoverFauna,recoverFlora,resistanceFauna,dominant,maxTruncations:Math.max(...row.samples.map(s=>s.neighborTruncations)),maxContention:Math.max(...row.samples.map(s=>s.contention))});
}
const groups=new Map();for(const r of results){if(!groups.has(r.recipeId))groups.set(r.recipeId,[]);groups.get(r.recipeId).push(r);}
const rankings=[...groups.entries()].map(([id,x])=>{
 const r=rows.find(r=>r.recipe.id===id).recipe;
 return {id,world:r.world,composition:r.composition,flora:r.flora,recipe:r,cases:x.length,passing:x.filter(a=>a.screenPass).length,allPassed:x.every(a=>a.screenPass),worstScore:Math.min(...x.map(a=>a.score)),meanScore:mean(x.map(a=>a.score)),worstRecovery:Math.min(...x.map(a=>Math.min(clamp(a.recoverFauna),clamp(a.recoverFlora)))),worstFinalAlive:Math.min(...x.map(a=>a.final.alive)),worstFinalRichness:Math.min(...x.map(a=>a.final.richness)),totalBirths:sum(x.map(a=>a.final.births)),extinctions:x.filter(a=>a.flags.includes('persistent-fauna-extinction')).length};
}).sort((a,b)=>Number(b.allPassed)-Number(a.allPassed)||b.passing/b.cases-a.passing/a.cases||b.worstScore-a.worstScore||b.meanScore-a.meanScore||a.id.localeCompare(b.id));
const selected=[];
if(stage==='screen')for(const w of worlds){
 const ranked=rankings.filter(r=>r.world===w.id),top=ranked[0];assert.ok(top);
 const second=ranked.find(r=>r.composition!==top.composition)??ranked[1];assert.ok(second);
 for(const r of [top,second])selected.push({id:r.id,world:r.world,composition:r.composition,screenPass:r.allPassed,reason:r.allPassed?'all screening cases passed':'research finalist; screening failures retained',recipe:r.recipe});
}
const starterCandidates=stage==='holdout'?rankings.filter(r=>r.allPassed&&previous.selected.some(s=>s.id===r.id&&s.screenPass)):[];

// A bounded next-round proposal ledger. Keep mutations separate from evaluated
// results, inherit provenance, and do not claim unexecuted variants survived.
const proposals=[];
if(stage==='holdout')for(const w of worlds){
 const top=rankings.find(r=>r.world===w.id),parent=top.recipe,seen=new Set();
 const donors=parent.counts.map((n,i)=>({n,i})).filter(x=>x.n>1).sort((a,b)=>b.n-a.n||a.i-b.i);
 for(const donor of donors.slice(0,2))for(const recipient of [0,3,5]){
  if(donor.i===recipient)continue;const counts=parent.counts.slice();counts[donor.i]--;counts[recipient]++;
  const key=counts.join(',');if(seen.has(key)||counts.filter(n=>n>0).length<2)continue;seen.add(key);
  proposals.push({id:w.id+'/mutation-'+proposals.length,parent:top.id,recipe:{...parent,counts},mutation:{from:donor.i,to:recipient,count:1},status:'proposed-not-executed',reason:'Explore community ratio and transfer between niches'});
 }
}
const failures=Object.fromEntries([...new Set(results.flatMap(r=>r.flags))].sort().map(f=>[f,results.filter(r=>r.flags.includes(f)).length]));
const summary={schema:1,stage,design,sourceCommit:[...sources][0],wasmSHA256:[...identities][0],trialCount:results.length,recipeCount:rankings.length,passingTrials:results.filter(r=>r.screenPass).length,failures,rankings,selected,starterCandidates,proposals,results,limitations:['normalized ALife model; single flora field; fixed geometry; short simulated horizons; selected initial densities are not plant species','serial WASM screening, not native GPU or human gameplay validation','thresholds are preregistered operational screen gates, not universal ecological laws','no production admission from this report']};
await mkdir(out,{recursive:true});await writeFile(join(out,'analysis.json'),JSON.stringify(summary,null,2));
if(stage==='screen')await writeFile(join(out,'selection.json'),JSON.stringify({schema:1,design:design.version,sourceCommit:summary.sourceCommit,selected},null,2));
const fmt=r=>r.id+' | '+r.passing+'/'+r.cases+' | '+r.worstFinalAlive+' | '+r.worstFinalRichness+' | '+r.worstScore.toFixed(3)+' | '+r.extinctions;
const md=['# EvoForge R124 '+stage+' results','',summary.trialCount+' actual executed trials; '+summary.recipeCount+' recipes; '+summary.passingTrials+' passed operational gates.','', '## Failure observations','',...Object.entries(failures).map(([k,v])=>'- '+k+': '+v),'','## Ranked recipes','','Recipe | Passing | Worst final fauna | Worst richness | Worst score | Extinctions','---|---:|---:|---:|---:|---:',...rankings.map(fmt),'','## Starter candidates (screen + independent holdout only)','',...(starterCandidates.length?starterCandidates.map(r=>'- '+r.id):['None admitted at this stage.']),'','## Limitations','',...summary.limitations.map(s=>'- '+s)].join('\n');
await writeFile(join(out,'report.md'),md+'\n');
console.log('META_SUMMARY '+JSON.stringify({stage,trials:summary.trialCount,recipes:summary.recipeCount,passing:summary.passingTrials,failures,rankings:rankings.map(r=>({id:r.id,passing:r.passing,cases:r.cases,worstAlive:r.worstFinalAlive,worstRichness:r.worstFinalRichness,worstScore:r.worstScore,extinctions:r.extinctions})),selected:selected.map(r=>({id:r.id,screenPass:r.screenPass})),starterCandidates:starterCandidates.map(r=>r.id),proposals:proposals.length}));
