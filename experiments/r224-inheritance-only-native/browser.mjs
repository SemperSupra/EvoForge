// R224: bounded, matched native pilot, not release or human acceptance.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r224-evidence'),rows=[],servers={};
await mkdir(out,{recursive:true});
for(const [variant,path] of [['baseline','paired/baseline'],['candidate','paired/edge']]){
 process.chdir(resolve(root,path));servers[variant]=await serve();process.chdir(root);
}
const H=b=>createHash('sha256').update(b).digest('hex');
const receipt={source:process.env.GITHUB_SHA,lane,scope:'inheritance-only matched native controls: exact committed zero-rate inheritance; positive-rate source block unchanged; no motion-improvement or experience claim',physicalDevice:false,rows,design:{seeds:[42],rates:[.12,0],horizon:360,sampleInterval:15,stationaryDistancePer15:.001,zeroRateExactClone:true}};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),k=s.knobs.state;
 return {tick:s.tick,phase:s.phase,sampledTick:s.telemetry.tick,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,ledger:a.getEvolutionHistory(),roster:a.getWorldControls().roster,energy:s.telemetry.energy,config:{mutationRate:k.mutationRate,autoDirector:k.autoDirector,autoSurprises:k.autoSurprises,arenaRadius:k.arenaRadius,waterLevel:k.waterLevel,floraRegrow:k.floraRegrow,floraPatchiness:k.floraPatchiness},camera:s.visual?.submittedCamera??null};});
function check(s,variant,rate){
 const l=s.ledger;assert.equal(l.schema,'evoforge.birth-ledger.v1');assert.equal(l.founders.length,16);assert.equal(l.dropped,0);assert.equal(l.status,'RECORDED_PREFIX');assert.ok(l.throughTick<=s.tick);assert.equal(l.throughTick,s.sampledTick??0);
 const map=new Map(l.founders.map(f=>[f.slot+':'+f.birthTick,f]));assert.equal(map.size,16);
 for(const f of l.founders){assert.equal(f.genomeWords.length,32);assert.equal(f.birthTick,0);}
 for(const [i,r] of l.births.entries()){
  assert.equal(r.sequence,i);assert.equal(r.tick,r.childBirthTick);assert.ok(r.tick<=l.throughTick);
  const a=map.get(r.parentSlot+':'+r.parentBirthTick),k=r.childSlot+':'+r.childBirthTick;assert.ok(a&&!map.has(k));assert.equal(r.generation,a.generation+1);assert.equal(r.species,a.species);assert.equal(r.lineage,a.lineage&65535);
  assert.deepEqual(r.parentGenomeWords,a.genomeWords);assert.equal(r.childGenomeWords.length,32);assert.equal(r.parentEnergyBefore,r.parentEnergyAfter+r.childEnergy);assert.ok(r.childEnergy>0);
  assert.equal(r.mutationRateWord,new Uint32Array(new Float32Array([rate]).buffer)[0]);
  if(variant==='candidate'&&rate===0)assert.deepEqual(r.childGenomeWords,r.parentGenomeWords,'zero mutation exact clone');
  map.set(k,{species:r.species,generation:r.generation,lineage:r.lineage,genomeWords:r.childGenomeWords});
 }
 for(const r of s.roster){const a=map.get(r.slot+':'+r.birthTick);assert.ok(a);assert.equal(r.generation,a.generation);assert.equal(r.lineage,a.lineage);assert.equal(r.species,a.species);assert.ok(r.position?.length===3&&r.position.every(Number.isFinite));}
}
function motion(samples,ticks){
 const by=new Map(samples.map(s=>[s.tick,s])),dist=[];let stationary=0;
 for(let i=1;i<ticks.length;i++){
  const t=ticks[i],prev=ticks[i-1];if(t-prev!==15)continue;
  const a=new Map(by.get(prev).roster.filter(r=>r.species===0&&r.birthTick===0).map(r=>[r.slot,r]));
  for(const b of by.get(t).roster.filter(r=>r.species===0&&r.birthTick===0)){
   const r=a.get(b.slot);if(!r)continue;
   const d=Math.hypot(b.position[0]-r.position[0],b.position[2]-r.position[2]);dist.push(d);if(d<=.001)stationary++;
  }
 }
 return {intervals:dist.length,mean:dist.length?dist.reduce((a,b)=>a+b,0)/dist.length:null,stationary:dist.length?stationary/dist.length:null};
}
let browser;
try{
 browser=await chromium.launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Paired order reversed by seed to reduce order confounding. One zero-rate seed is a distinct control.
 for(const [seed,rate] of [[42,.12],[42,0]])for(const variant of (seed===314159?['candidate','baseline']:['baseline','candidate'])){
  const id=variant+'-'+seed+'-'+rate,row={id,variant,seed,rate,status:'NOT_RUN',screens:{},samples:[],errors:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block',recordVideo:{dir:out+'/video',size:{width:960,height:600}}});page=await ctx.newPage();const video=page.video();page.setDefaultTimeout(25000);page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();await page.goto(servers[variant].base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed='+seed);
   await page.locator('#mobile-start').waitFor({state:'visible'});await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
   await page.locator('#scene-starter').selectOption('cold/land/rich');await page.locator('#scene-seed').fill(String(seed));await click('mobile-start-button');
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   await page.evaluate(rate=>{const a=window.__ARENA_RPC__;a.setPaused(true);a.setKnobs({mutationRate:rate});a.resetEcosystem();},rate);
   await page.waitForFunction(()=>{const a=window.__ARENA_RPC__,s=a.getState(),l=a.getEvolutionHistory();return s.phase==='paused'&&s.tick===0&&l.throughTick===0;},null,{timeout:30000});
   const start=await read(page);assert.equal(start.scene.seed,seed);assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(start.config.mutationRate,rate);assert.equal(start.config.autoDirector,false);assert.equal(start.config.autoSurprises,false);check(start,variant,rate);row.initial=start;await save();
   const shot=async label=>{const file=id+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+file});row.screens[label]={file,sha256:H(bytes),state:await read(page)};};
   await shot('start');await page.evaluate(()=>window.__ARENA_RPC__.setPaused(false));const begin=Date.now();let last=start;
   while(last.ledger.throughTick<360){
    await page.waitForFunction(prev=>{const a=window.__ARENA_RPC__,s=a.getState();return s.phase==='error'||a.getEvolutionHistory().throughTick>prev;},last.ledger.throughTick,{timeout:120000,polling:50});
    const s=await read(page);assert.equal(s.phase,'running');check(s,variant,rate);
    assert.deepEqual(s.ledger.births.slice(0,last.ledger.births.length),last.ledger.births);assert.deepEqual(s.config,start.config);
    assert.ok(s.ledger.throughTick>last.ledger.throughTick);
    row.samples.push({tick:s.ledger.throughTick,roster:s.roster,energy:s.energy,births:s.ledger.births.length,wallMs:Date.now()-begin,camera:s.camera});
    last=s;assert.ok(Date.now()-begin<240000,'pilot time budget');await save();
   }
   await page.evaluate(()=>window.__ARENA_RPC__.setPaused(true));await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');row.history=last.ledger;row.finalRoster=last.roster;await shot('end');
   assert.ok(last.ledger.births.length>=1,'birth control must exercise actual reproduction');assert.deepEqual(row.errors,[]);await ctx.close();ctx=null;
   const file=id+'.webm';await video.saveAs(out+'/'+file);row.video={file,sha256:H(await readFile(out+'/'+file))};row.status='PASS_MEASUREMENT';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT').length,4);
 const pairs=[];
 for(const [seed,rate] of [[42,.12],[42,0]]){
  const a=rows.find(r=>r.variant==='baseline'&&r.seed===seed&&r.rate===rate),b=rows.find(r=>r.variant==='candidate'&&r.seed===seed&&r.rate===rate);
  assert.deepEqual(a.initial.ledger.founders,b.initial.ledger.founders);assert.deepEqual(a.initial.config,b.initial.config);
  const ticks=a.samples.map(s=>s.tick).filter(t=>t<=360&&b.samples.some(s=>s.tick===t));
  const am=motion(a.samples,ticks),bm=motion(b.samples,ticks),endpoint=ticks.at(-1),endA=a.samples.find(s=>s.tick===endpoint),endB=b.samples.find(s=>s.tick===endpoint);
  const aliveRatio=endA?.roster.length?endB.roster.length/endA.roster.length:null,energyA=endA?.roster.reduce((n,r)=>n+r.energy,0),energyB=endB?.roster.reduce((n,r)=>n+r.energy,0),energyRatio=energyA?energyB/energyA:null;
  const measurable=ticks.length>=12&&endpoint===360&&am.intervals>=12&&bm.intervals>=12;
  const useful=measurable;
  const countChanges=r=>r.history.births.filter(x=>x.parentGenomeWords.some((w,i)=>w!==x.childGenomeWords[i])).length;
  pairs.push({seed,rate,ticks,endpoint,baseline:am,candidate:bm,aliveRatio,energyRatio,baselineBirths:a.history.births.length,candidateBirths:b.history.births.length,baselineChangedBirths:countChanges(a),candidateChangedBirths:countChanges(b),status:!measurable?'INCONCLUSIVE_SAMPLING':'MEASURED_NO_MOVEMENT_GATE'});
 }
 const z=pairs.find(x=>x.rate===0);assert.ok(z.candidateBirths>0);assert.equal(z.candidateChangedBirths,0);assert.ok(z.baselineChangedBirths>0,'baseline must exercise defect');receipt.pairs=pairs;receipt.status='PASS_NATIVE_INHERITANCE_ONLY';console.log(JSON.stringify({lane,pairs},null,2));
}finally{await browser?.close();await Promise.all(Object.values(servers).map(s=>s.close()));await save();}
