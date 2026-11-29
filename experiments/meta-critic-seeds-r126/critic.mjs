// R126 prospective critic. Fixed seed groups, no terminal data in features.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {worlds,cases,design} from './scenes.mjs';
const root=process.argv[2]||'critic-input',out=process.argv[3]||'critic-report';
async function find(d){const a=[];for(const e of await readdir(d,{withFileTypes:true})){const f=join(d,e.name);if(e.isDirectory())a.push(...await find(f));else if(e.name==='trials.json')a.push(f);}return a;}
const rows=[],identities=new Set(),commits=new Set();
for(const f of await find(root)){const r=JSON.parse(await readFile(f,'utf8'));assert.equal(r.design.version,design.version);identities.add(r.wasmSHA256);commits.add(r.sourceCommit);rows.push(...r.rows);}
assert.equal(identities.size,1);assert.equal(commits.size,1);
assert.deepEqual(rows.map(r=>r.key).sort(),worlds.flatMap(w=>cases(w.id).map(t=>t.key)).sort());
assert.ok(rows.every(r=>r.status==='executed'));
const sum=a=>a.reduce((x,y)=>x+y,0),mean=a=>sum(a)/a.length,clip=x=>Math.max(0,Math.min(1,x)),sd=a=>Math.sqrt(mean(a.map(x=>(x-mean(a))**2))),ratio=(a,b)=>a/Math.max(1,b);
const slope=a=>(a.at(-1)-a[0])/Math.max(1,Math.abs(a[0]));
const calm=new Map(rows.filter(r=>r.event==='calm').map(r=>[r.recipe.id+':'+r.seed,r]));
for(const r of rows)assert.deepEqual(r.samples.filter(s=>s.tick<=300),calm.get(r.recipe.id+':'+r.seed).samples.filter(s=>s.tick<=300),'Prechallenge state mismatch '+r.key);
function outcome(r){
 const a=r.samples[0],end=r.samples.at(-1),pre=r.samples.find(s=>s.tick===300);
 const flags=[];if(end.alive<a.alive*.5)flags.push('low-fauna');
 if(end.richness<Math.max(2,Math.ceil(a.richness/2)))flags.push('richness-loss');
 if(r.samples.slice(-3).every(s=>s.flora<pre.flora*.1))flags.push('resource-depletion');
 if(r.samples.slice(-3).every(s=>s.alive===0))flags.push('extinction');
 return {bad:flags.length>0?1:0,flags,alive:end.alive,richness:end.richness,flora:end.flora};
}
const names=['abundance','richness','faunaEnergy','flora','populationTrend','energyTrend','floraTrend','populationCV','netBirths','dominance','recentLoss'];
function feature(r,tick){
 const p=r.samples.filter(s=>s.tick<=tick),a=p[0],last=p.at(-1),w=p.slice(-9);
 assert.equal(last.tick,tick);assert.ok(w.length>=5);
 const x=[ratio(last.alive,a.alive),ratio(last.richness,a.richness),ratio(last.faunaEnergy,a.faunaEnergy),ratio(last.flora,a.flora),
 slope(w.map(s=>s.alive)),slope(w.map(s=>s.faunaEnergy)),slope(w.map(s=>s.flora)),ratio(sd(w.map(s=>s.alive)),mean(w.map(s=>s.alive))),
 ratio(last.births-last.deaths,a.alive),ratio(Math.max(...last.pop),last.alive),ratio(last.deaths-w[0].deaths,a.alive)];
 assert.ok(x.every(Number.isFinite));return {key:r.key,seed:r.seed,world:r.recipe.world,recipe:r.recipe.id,event:r.event,x,y:outcome(r).bad,
 persistence:Number(last.alive<a.alive*.5||last.richness<Math.max(2,Math.ceil(a.richness/2))||last.flora<a.flora*.1),lastTick:last.tick};
}
const sigmoid=x=>1/(1+Math.exp(-Math.max(-40,Math.min(40,x))));
function fit(train){
 const mu=names.map((_,i)=>mean(train.map(r=>r.x[i]))),scale=names.map((_,i)=>Math.max(1e-6,sd(train.map(r=>r.x[i]))));
 const z=r=>[1,...r.x.map((v,i)=>(v-mu[i])/scale[i])],points=train.map(r=>({z:z(r),y:r.y}));
 let w=Array(names.length+1).fill(0);
 for(let epoch=0;epoch<500;epoch++){const g=w.map(()=>0);for(const p of points){const e=sigmoid(sum(w.map((v,i)=>v*p.z[i])))-p.y;for(let i=0;i<w.length;i++)g[i]+=e*p.z[i];}w=w.map((v,i)=>v-.05*(g[i]/points.length+(i?.02*v:0)));}
 return {mu,scale,w,score:r=>sigmoid(sum(w.map((v,i)=>v*z(r)[i])))};
}
function metrics(xs,score){
 let tp=0,tn=0,fp=0,fn=0,brier=0;
 for(const r of xs){const p=score(r);brier+=(p-r.y)**2;if(p>=.5){if(r.y)tp++;else fp++;}else if(r.y)fn++;else tn++;}
 const sensitivity=tp+fn?tp/(tp+fn):null,specificity=tn+fp?tn/(tn+fp):null;
 return {n:xs.length,positives:tp+fn,tp,tn,fp,fn,brier:brier/xs.length,sensitivity,specificity,balancedAccuracy:sensitivity===null||specificity===null?null:(sensitivity+specificity)/2};
}
const critics=[];
for(const tick of design.prefixes){
 const xs=rows.map(r=>feature(r,tick)),train=xs.filter(r=>design.screenSeeds.includes(r.seed)),test=xs.filter(r=>design.holdoutSeeds.includes(r.seed));
 assert.ok(train.length&&test.length&&train.every(r=>r.lastTick===tick)&&test.every(r=>r.lastTick===tick));
 const prevalence=mean(train.map(r=>r.y)),m=fit(train);
 critics.push({tick,horizon:900-tick,trainSeeds:design.screenSeeds,testSeeds:design.holdoutSeeds,features:names,model:{mean:m.mu,scale:m.scale,weights:m.w},train:metrics(train,m.score),heldout:metrics(test,m.score),persistence:metrics(test,r=>r.persistence),baseRate:metrics(test,()=>prevalence),predictions:test.map(r=>({key:r.key,probability:m.score(r),actual:r.y}))});
}
const seedRanks=[];
for(const r of rows){
 const y=outcome(r),key=r.recipe.id+':'+r.seed;
 let x=seedRanks.find(x=>x.key===key);
 if(!x){x={key,recipe:r.recipe.id,world:r.recipe.world,seed:r.seed,group:design.screenSeeds.includes(r.seed)?'search':'critic-holdout',events:[],minAlive:999,minRichness:6,declines:0};seedRanks.push(x);}
 x.events.push({event:r.event,...y});x.minAlive=Math.min(x.minAlive,y.alive);x.minRichness=Math.min(x.minRichness,y.richness);x.declines+=y.bad;
}
assert.ok(seedRanks.every(r=>r.events.length===4));
seedRanks.sort((a,b)=>a.declines-b.declines||b.minRichness-a.minRichness||b.minAlive-a.minAlive||a.seed-b.seed||a.recipe.localeCompare(b.recipe));
const selected=worlds.map(w=>seedRanks.find(r=>r.world===w.id&&r.group==='search'&&!r.recipe.includes('/predator-heavy/')&&r.declines===0)).filter(Boolean);
const report={schema:1,design,sourceCommit:[...commits][0],wasmSHA256:[...identities][0],trials:rows.length,critics,seedRanks,selected,scope:'Operational decline forecast from prefixes; within known recipes, held-out seeds only, no novel-world or unannounced-shock guarantee. Seed picks require longer independent confirmation and are not released.'};
await mkdir(out,{recursive:true});await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
console.log('CRITIC_RECEIPT '+JSON.stringify({trials:rows.length,critics:critics.map(({predictions,model,...x})=>x),selected:selected.map(({events,...x})=>x),declines:rows.filter(r=>outcome(r).bad).length,scope:report.scope}));
