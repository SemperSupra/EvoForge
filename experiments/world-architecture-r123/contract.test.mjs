import test from 'node:test';
import assert from 'node:assert/strict';
import {worlds} from './catalog.mjs';
import {worldAdmission,projectWorlds,createRegistry} from './registry.mjs';
import {estimate,createGovernor,paretoArchive} from './governor.mjs';
import {landscape,stepLandscape,totalMineral,surface} from './landscape.mjs';
const caps={backend:'webgpu',verified:true,models:['arena.v1','terrain.surface','medium.water-air','biology.legacy'],maxFields:5};
test('only implemented compatible worlds are executable; research is separately discoverable',()=>{
 assert.equal(worlds.length,14);assert.equal(projectWorlds(caps).length,5);assert.equal(projectWorlds(caps,{research:true}).length,14);
 assert.equal(projectWorlds({...caps,verified:false}).length,0);assert.equal(projectWorlds({...caps,maxFields:4}).length,0);
 for(const backend of ['webgpu','cpu-wasm-webgl2'])assert.equal(worldAdmission('desert',{...caps,backend}).state,'eligible');
 for(const id of ['moon','mars','europa','trappist-1e','unknown','https://evil.invalid/'])assert.equal(worldAdmission(id,caps).state,'unavailable');
});
test('lazy reviewed module is single flight, blocked worlds never load; returned state detached',async()=>{
 let loads=0;const registry=createRegistry(caps,{load:{'earth-basic':async()=>{loads++;return import('./earth-basic.mjs');}}});
 assert.equal(loads,0);await assert.rejects(registry.prepare('europa'),/not implemented/);assert.equal(loads,0);
 const [a,b]=await Promise.all([registry.prepare('desert'),registry.prepare('coastal')]);
 assert.equal(loads,1);assert.equal(a.configuration.knobs.waterLevel,-1.15);assert.equal(b.configuration.knobs.waterLevel,1.4);
 a.configuration.knobs.waterLevel=99;assert.equal((await registry.prepare('desert')).configuration.knobs.waterLevel,-1.15);
});
test('module contract rejection is not cached as success',async()=>{
 let calls=0;const r=createRegistry(caps,{load:{'earth-basic':async()=>++calls===1?{id:'wrong',version:1}:import('./earth-basic.mjs')}});
 await assert.rejects(r.prepare('cold'),/contract/);assert.equal((await r.prepare('cold')).configuration.id,'cold');assert.equal(calls,2);
});
test('source-derived population and transfer model matches measured R121 fixtures',()=>{
 const a=estimate({counts:[75,75,75,75,74,74],reserve:64,radius:20});
 assert.equal(a.slots,512);assert.equal(a.nodes,6150);assert.equal(a.workerBytesPerTick,770500);assert.ok(a.admittedLegacy);
 const b=estimate({counts:[0,0,512,0,0,0],radius:20});assert.equal(b.nodes,7168);assert.equal(b.slots,512);assert.ok(b.admittedLegacy);
 const c=estimate({counts:[0,0,512,0,0,0],reserve:12,radius:80});assert.equal(c.admittedLegacy,false);assert.equal(c.cellWidth,161/128);
});
test('render-first budget hysteresis never changes population or laws',()=>{
 const g=createGovernor({targetHz:24,initialDpr:1});let row;
 for(let i=0;i<3;i++)row=g.observe({sequence:i,ticksPerSecond:12,p95RenderMs:80,computeMs:9});
 assert.equal(row.action,'reduce-render-resolution');assert.equal(row.dpr,.75);assert.equal(row.changePhysics,false);assert.equal(row.changePopulation,false);
 for(let i=3;i<11;i++)row=g.observe({sequence:i,ticksPerSecond:24,p95RenderMs:10,computeMs:8});
 assert.equal(row.action,'increase-render-resolution');assert.equal(row.dpr,1);
 for(let i=11;i<14;i++)row=g.observe({sequence:i,ticksPerSecond:8,p95RenderMs:8,computeMs:100});
 assert.equal(row.action,'recommend-smaller-next-world-or-slower-wall-clock');
 assert.throws(()=>g.observe({sequence:13,ticksPerSecond:8,p95RenderMs:8,computeMs:100}),/Stale/);
});
test('Pareto comparison preserves ecological fitness vs measured computational cost',()=>{
 const base=[{id:'a',ecologicalFitness:10,cost:6,valid:true},{id:'b',ecologicalFitness:8,cost:2,valid:true},{id:'c',ecologicalFitness:8,cost:5,valid:true},{id:'d',ecologicalFitness:11,cost:9,valid:true}];
 assert.deepEqual(paretoArchive(base).map(r=>r.id),['b','a','d']);assert.throws(()=>paretoArchive([{...base[0],valid:false}]),/validated/);
});
const initial=()=>landscape({width:3,height:2,rock:[300,200,50,300,200,50],sediment:[100,50,10,100,50,10]});
const rain=Array(6).fill(1000);
test('weather, wear and sediment transfer conserve mass over 300 steps',()=>{
 let s=initial(),m=totalMineral(s),moved=0;const start=structuredClone(s);
 for(let i=0;i<300;i++){const v=stepLandscape(s,{rain,freezeThaw:rain,traffic:[500,0,0,500,0,0],burrowing:[0,200,0,0,200,0]});s=v.state;moved+=v.receipt.moved;assert.equal(totalMineral(s),m);assert.equal(s.exported,0);}
 assert.ok(moved>0);assert.notDeepEqual(s.rock,start.rock);assert.notDeepEqual(s.compaction,start.compaction);assert.notDeepEqual(s.sediment,start.sediment);
 assert.deepEqual(initial(),start);
});
test('vegetation stabilizes terrain, open edge accounts exported material, compaction changes height not stock',()=>{
 const s=initial();const bare=stepLandscape(s,{rain});const rooted=stepLandscape(s,{rain,roots:rain});assert.ok(bare.receipt.moved>rooted.receipt.moved);
 const open=stepLandscape(s,{rain,edge:'open'});assert.ok(open.receipt.exported>0);assert.equal(totalMineral(open.state),totalMineral(s));
 const compact=stepLandscape(s,{traffic:rain});assert.ok(surface(compact.state,0)<surface(s,0));assert.equal(totalMineral(compact.state),totalMineral(s));
});
test('deterministic terrain repeat; reject invalid field values',()=>{
 const s=initial(),f={rain,wind:rain};assert.deepEqual(stepLandscape(s,f),stepLandscape(s,f));assert.throws(()=>stepLandscape(s,{rain:[NaN]}),/Invalid/);
});
