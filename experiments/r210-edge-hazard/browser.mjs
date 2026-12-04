// R210 actual derived dual-backend product. Diagnostic DOE, not ecological acceptance.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r210-evidence'),rows=[];
await mkdir(out,{recursive:true});
process.chdir(resolve(root,'paired/edge'));const server=await serve();process.chdir(root);
const H=b=>createHash('sha256').update(b).digest('hex');
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls();return {tick:s.tick,phase:s.phase,sampleTick:s.telemetry.tick,scene:a.getSceneRecipe(),profile:a.getPresentationProfile().id,mode:s.mode,backend:a.getCapabilities().activeBackend,settings:w.settings.environment,effective:w.effective.environment,environmentalEffects:s.telemetry.environmentalEffects,energy:s.telemetry.energy,populations:s.telemetry.populations,roster:w.roster.map(c=>({slot:c.slot,birthTick:c.birthTick,species:c.species,lineage:c.lineage,generation:c.generation,position:c.position,energy:c.energy}))};});
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,scope:'graded outer edge stress derived research candidate; no long-term ecology acceptance',rows};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
let browser;
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 // Matched seed and scene within each pair. The two seeds are separate ecological
 // starts, and backend repetitions are correlated, not independent samples.
 for(const seed of [42,314159])for(const hazard of (lane==='webkit'?[100,0]:[0,100])){
  const id='cold-'+seed+'-hazard-'+hazard,row={id,seed,hazard,band:25,status:'NOT_RUN',screens:{},samples:[],errors:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block',recordVideo:{dir:out+'/video',size:{width:960,height:600}}});page=await ctx.newPage();const video=page.video();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();
   await page.goto(server.base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed='+seed);
   await page.locator('#mobile-start').waitFor({state:'visible'});await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
   await page.locator('#scene-starter').selectOption('cold/land/rich');await page.locator('#scene-seed').fill(String(seed));assert.equal(await page.locator('#scene-starter').inputValue(),'cold/land/rich');await click('mobile-start-button');
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   await page.evaluate(()=>window.__ARENA_RPC__.setPaused(true));await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
   const original=await read(page);assert.equal(original.settings.edgeHazard,0);assert.equal(original.settings.edgeBand,10);assert.equal(original.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(original.scene.starter,'cold/land/rich');assert.equal(original.scene.seed,seed);
   const invalid=await page.evaluate(()=>{const a=window.__ARENA_RPC__,before=a.getWorldControls().settings,checks=[{environment:{edgeHazard:101}},{environment:{edgeHazard:-1}},{environment:{edgeBand:4}},{environment:{edgeBand:26}},{environment:{edgeHazard:.5}},{expectedRevision:before.revision+1,environment:{edgeHazard:10}}];return {rejected:checks.map(p=>{try{a.setWorldControls(p);return false;}catch{return true;}}),unchanged:JSON.stringify(before)===JSON.stringify(a.getWorldControls().settings)};});
   assert.ok(invalid.rejected.every(Boolean)&&invalid.unchanged);row.invalid=invalid;
   // Human UI path. The current right-hand settings uses the environment disclosure.
   if(!await page.locator('#strike-panel').isVisible())await click('cam-interact');
   const d=page.locator('#environment-panel');if(!await d.evaluate(e=>e.open))await d.locator(':scope > summary').click();
   await page.locator('#edge-band').fill('25');await page.locator('#edge-hazard').fill(String(hazard));
   const actual=await read(page);assert.equal(actual.settings.edgeBand,25);assert.equal(actual.settings.edgeHazard,hazard);
   assert.equal(actual.settings.edge,'closed');
   // Verify topology independent of graded cost, restore before experiment.
   await page.locator('#edge-open').setChecked(true);assert.equal((await read(page)).settings.edgeHazard,hazard);assert.equal((await read(page)).settings.edge,'open');
   await page.locator('#edge-open').setChecked(false);assert.equal((await read(page)).settings.edge,'closed');
   const shot=async label=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const f=id+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+f});row.screens[label]={file:f,sha256:H(bytes),state:await read(page)};};
   await shot('controls');
   await page.evaluate(()=>{const a=window.__ARENA_RPC__;a.resetEcosystem();});
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='paused'&&s.tick===0;},null,{timeout:30000});await page.waitForTimeout(600);
   const reset=await read(page);assert.equal(reset.settings.edgeHazard,hazard);assert.equal(reset.settings.edgeBand,25);row.reset=reset;
   await page.evaluate(()=>window.__ARENA_RPC__.setPaused(false));
   let last=-1;const deadline=Date.now()+150000;
   while(Date.now()<deadline){
    await page.waitForTimeout(300);const s=await read(page);assert.equal(s.phase,'running');
    if(s.sampleTick!==last&&s.environmentalEffects?.edgeExposureTicks!==undefined){const t=s.environmentalEffects;assert.ok(Number.isInteger(t.edgeEnergyDebited)&&Number.isInteger(t.edgeExposureTicks)&&t.edgeEnergyDebited>=0&&t.edgeExposureTicks>=0&&t.edgeEnergyDebited<=8*t.edgeExposureTicks);
      if(hazard===0)assert.equal(t.edgeEnergyDebited,0);
      if(row.samples.length){const prior=row.samples.at(-1).environmentalEffects;assert.ok(t.edgeEnergyDebited>=prior.edgeEnergyDebited&&t.edgeExposureTicks>=prior.edgeExposureTicks);}
      row.samples.push(s);last=s.sampleTick;await save();
    }
    if(s.sampleTick>=360)break;
   }
   assert.ok(row.samples.at(-1).sampleTick>=360,'bounded tick gate not reached');
   await page.evaluate(()=>window.__ARENA_RPC__.setPaused(true));await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(500);await shot('end');
   const f=row.samples.at(-1).environmentalEffects;row.final=f;
   assert.ok(f.edgeExposureTicks>0,'no measured outer band exposure in this case');
   if(hazard===100)assert.ok(f.edgeEnergyDebited>0,'no actual edge debit at max stress');
   assert.deepEqual(row.errors,[]);row.status='PASS_MEASUREMENT_NOT_BALANCE_ACCEPTANCE';
   await ctx.close();ctx=null;const file=id+'.webm';await video.saveAs(out+'/'+file);row.video={file,sha256:H(await readFile(out+'/'+file))};
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 // Observe mode must reject a biological control mutation, not just hide UI.
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});try{
 const page=await ctx.newPage();await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang=en');await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#mobile-start-button').click();await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().telemetry.tick>=30,null,{timeout:120000});
 receipt.observeBoundary=await page.evaluate(()=>{const a=window.__ARENA_RPC__,before=a.getWorldControls().settings;let rejected=false;try{a.setWorldControls({environment:{edgeHazard:100}});}catch{rejected=true;}return {rejected,unchanged:JSON.stringify(before)===JSON.stringify(a.getWorldControls().settings),disabled:document.getElementById('edge-hazard').disabled&&document.getElementById('edge-band').disabled};});
 assert.ok(Object.values(receipt.observeBoundary).every(Boolean));}finally{await ctx.close();}
 assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT_NOT_BALANCE_ACCEPTANCE'&&r.video).length,4);receipt.status='PASS_DIAGNOSTIC_EXECUTION';
}finally{await browser?.close();await server.close();await save();}
