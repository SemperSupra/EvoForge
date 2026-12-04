// Real browser qualification, exact source; no inferred deaths or adaptation.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r214-evidence'),rows=[];
await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/edge'));const server=await serve();process.chdir(root);
const H=b=>createHash('sha256').update(b).digest('hex');
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,rows,scope:'actual exact committed birth records, not complete life history or experience acceptance'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState();return {tick:s.tick,phase:s.phase,sampledTick:s.telemetry.tick,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,ledger:a.getEvolutionHistory(),roster:a.getWorldControls().roster,energy:s.telemetry.energy};});
function check(s){
 const l=s.ledger;assert.equal(l.schema,'evoforge.birth-ledger.v1');assert.equal(l.founders.length,16);
 assert.equal(l.dropped,0);assert.equal(l.status,'RECORDED_PREFIX');assert.ok(l.throughTick<=s.tick);assert.equal(l.throughTick,s.sampledTick??0);
 const map=new Map(l.founders.map(f=>[f.slot+':'+f.birthTick,f]));assert.equal(map.size,16);
 for(const f of l.founders){assert.equal(f.genomeWords.length,32);assert.equal(f.birthTick,0);}
 for(const [i,r] of l.births.entries()){
  assert.equal(r.sequence,i);assert.equal(r.tick,r.childBirthTick);assert.ok(r.tick<=l.throughTick);
  const a=map.get(r.parentSlot+':'+r.parentBirthTick),k=r.childSlot+':'+r.childBirthTick;
  assert.ok(a&&!map.has(k));assert.equal(r.generation,a.generation+1);assert.equal(r.species,a.species);assert.equal(r.lineage,a.lineage&65535);
  assert.deepEqual(r.parentGenomeWords,a.genomeWords);assert.equal(r.childGenomeWords.length,32);
  assert.equal(r.parentEnergyBefore,r.parentEnergyAfter+r.childEnergy);assert.ok(r.childEnergy>0);
  map.set(k,{species:r.species,generation:r.generation,lineage:r.lineage,genomeWords:r.childGenomeWords});
 }
 for(const r of s.roster){const a=map.get(r.slot+':'+r.birthTick);assert.ok(a);assert.equal(r.generation,a.generation);assert.equal(r.lineage,a.lineage);assert.equal(r.species,a.species);}
}
let browser;
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const seed of [42,314159]){
  const row={seed,status:'NOT_RUN',screens:{},samples:[],errors:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block',recordVideo:{dir:out+'/video',size:{width:960,height:600}}});page=await ctx.newPage();const video=page.video();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();
   await page.goto(server.base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed='+seed);
   await page.locator('#mobile-start').waitFor({state:'visible'});await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
   await page.locator('#scene-starter').selectOption('cold/land/rich');await page.locator('#scene-seed').fill(String(seed));await click('mobile-start-button');
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   const start=await read(page);assert.equal(start.phase,'running');assert.equal(start.scene.seed,seed);assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');check(start);
   const shot=async label=>{const f=seed+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+f});row.screens[label]={file:f,sha256:H(bytes),state:await read(page)};};
   await shot('start');let prior=start;
   const deadline=Date.now()+150000;
   while(prior.ledger.throughTick<360&&Date.now()<deadline){
    await page.waitForTimeout(300);const s=await read(page);assert.equal(s.phase,'running');
    if(s.ledger.throughTick>prior.ledger.throughTick){check(s);assert.deepEqual(s.ledger.births.slice(0,prior.ledger.births.length),prior.ledger.births);row.samples.push({tick:s.ledger.throughTick,count:s.ledger.births.length,alive:s.roster.length});prior=s;await save();}
   }
   assert.ok(prior.ledger.throughTick>=360&&prior.ledger.births.length>=1);
   row.history=prior.ledger;row.finalRoster=prior.roster;await page.evaluate(()=>window.__ARENA_RPC__.setPaused(true));await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(600);await shot('end');
   await page.evaluate(()=>window.__ARENA_RPC__.resetEcosystem());await page.waitForFunction(()=>{const a=window.__ARENA_RPC__,s=a.getState(),l=a.getEvolutionHistory();return s.phase==='paused'&&s.tick===0&&l.throughTick===0;},null,{timeout:30000});
   const reset=await read(page);check(reset);assert.equal(reset.ledger.epoch,prior.ledger.epoch+1);assert.equal(reset.ledger.runId,prior.ledger.runId);assert.equal(reset.ledger.births.length,0);assert.deepEqual(reset.ledger.founders,prior.ledger.founders);row.reset=reset.ledger;
   await shot('reset');assert.deepEqual(row.errors,[]);await ctx.close();ctx=null;
   const f=seed+'.webm';await video.saveAs(out+'/'+f);row.video={file:f,sha256:H(await readFile(out+'/'+f))};row.status='PASS_MEASUREMENT';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+seed+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT'&&r.video).length,2);receipt.status='PASS_BIRTH_LEDGER_ONLY';
}finally{await browser?.close();await server.close();await save();}
