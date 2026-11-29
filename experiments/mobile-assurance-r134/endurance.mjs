// R134: real-browser 90-second sustained Observe and lifecycle receipt.
// Synthetic visibilitychange is NOT actual iOS app suspension or hardware thermal testing.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';

const lane=process.argv[2],native=lane==='metal',out='mobile-endurance-r134-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(out,{recursive:true});
const {base,close}=await serve();
let browser,page,ctx;
const receipt={lane,context:'real headless browser + simulated low-end touchscreen viewport; not real iPhone / not physical battery-thermal / no actual OS app suspension',status:'NOT_RUN',samples:[],errors:[]};
const sample=async()=>page.evaluate(()=>{
 const api=window.__ARENA_RPC__,s=api.getState(),c=s.knobs.state,day=api.getWorldControls().effective.cycle;
 const canvas=document.getElementById('canvas');
 return {wallMs:performance.now(),tick:s.tick,phase:s.phase,backend:api.getCapabilities().activeBackend,
  mode:s.mode,scene:api.getSceneRecipe()?.starter,simDay:day.phase,solar:day.irradiance,
  displayedClock:document.getElementById('lite-day-phase').textContent,
  targetHz:c.targetHz,renderDpr:c.renderDpr,viewRevision:c.viewRevision,
  canvas:{width:canvas.width,height:canvas.height},viewport:{width:innerWidth,height:innerHeight},
  warnings:api.getRuntimeWarnings().count,
  heapBytes:typeof performance.memory?.usedJSHeapSize==='number'?performance.memory.usedJSHeapSize:null};
});
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'});
 page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'r134-endurance');
 page.on('pageerror',e=>receipt.errors.push(e.message));
 page.on('crash',()=>receipt.errors.push('browser page crashed'));
 await page.goto(base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2'));
 await page.locator('#mobile-start').waitFor({state:'visible'});
 await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
 const begin=await sample();assert.equal(begin.phase,'running',JSON.stringify(begin));
 assert.equal(begin.mode,'observe');assert.equal(begin.scene,'coastal/aquatic/lean');assert.equal(begin.targetHz,12);
 assert.equal(begin.backend,native?'webgpu':'cpu-wasm-webgl2');
 receipt.samples.push(begin);
 // 90 seconds true wall-clock endurance; report actual goodput (not requested/assumed FPS).
 for(let i=0;i<6;i++){
  await page.waitForTimeout(15000);
  const s=await sample();receipt.samples.push(s);
  assert.equal(s.phase,'running','Arena stopped during 90s endurance, interval '+i+' '+JSON.stringify(s));
  assert.equal(s.backend,begin.backend,'Backend unexpectedly changed after admission');
  assert.ok(s.tick>=receipt.samples[receipt.samples.length-2].tick,'Simulation tick regressed');
 }
 const last=receipt.samples[receipt.samples.length-1];
 const hz=(last.tick-begin.tick)*1000/(last.wallMs-begin.wallMs);
 receipt.goodput={wallSeconds:(last.wallMs-begin.wallMs)/1000,tickDelta:last.tick-begin.tick,meanTicksPerSecond:hz,targetHz:begin.targetHz,ratioToTarget:hz/begin.targetHz};
 assert.ok(hz>=2,'Sustained progress below 2 ticks/second; investigate, not just run success');
 const errorsBeforePause=receipt.errors.length;assert.equal(errorsBeforePause,0);
 await page.locator('#lite-pause').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
 await page.waitForTimeout(550);
 const paused=await sample();await page.waitForTimeout(1350);
 const pausedAfter=await sample();assert.equal(pausedAfter.tick,paused.tick,'Paused world advanced');
 await page.locator('#lite-pause').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running');
 await page.waitForFunction(t=>window.__ARENA_RPC__.getState().tick>=t+8,paused.tick,{timeout:60000});
 const resumed=await sample();assert.equal(resumed.backend,begin.backend);
 receipt.pause={before:paused,after:pausedAfter,resumed};
 // Simulate page visibility in a browser controlled document property. Do not
 // confuse this with WebKit/iOS multitask, screen lock or Safari backgrounding.
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 await page.waitForTimeout(700);const hiddenStart=await sample();await page.waitForTimeout(1850);const hiddenEnd=await sample();
 assert.equal(hiddenEnd.tick,hiddenStart.tick,'Simulated hidden-tab frame loop still advancing');
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});
 await page.waitForFunction(t=>window.__ARENA_RPC__.getState().tick>=t+8,hiddenEnd.tick,{timeout:60000});
 const shown=await sample();assert.equal(shown.phase,'running');
 receipt.syntheticVisibility={method:'overridden document.hidden getter + synthetic visibilitychange; browser-only',hiddenStart,hiddenEnd,shown};
 await page.setViewportSize({width:730,height:245});await page.waitForTimeout(600);
 const rotated=await sample();assert.equal(rotated.phase,'running');assert.equal(rotated.backend,begin.backend);
 assert.ok(rotated.canvas.width>0&&rotated.canvas.width<=548&&rotated.canvas.height>0&&rotated.canvas.height<=184,JSON.stringify(rotated));
 receipt.rotated=rotated;
 // Verify the simulation continues after rotation and UI still has four touch-sized top controls.
 const top=await page.locator('#lite-toolbar button,#lite-toolbar a').evaluateAll(es=>es.map(e=>{
  const r=e.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom};
 }));
 assert.equal(top.length,4);
 assert.ok(top.every(r=>r.width>=44&&r.height>=44&&r.left>=-1&&r.right<=731&&r.top>=-1&&r.bottom<=246),JSON.stringify(top));
 await page.waitForFunction(t=>window.__ARENA_RPC__.getState().tick>=t+8,rotated.tick,{timeout:60000});
 const end=await sample();assert.equal(end.phase,'running');
 assert.deepEqual(receipt.errors,[],'Uncaught browser exception or page crash');
 receipt.status='PASS';receipt.end=end;receipt.top=top;
 await page.screenshot({path:out+'/endurance-landscape.png'});
 console.log('R134_ENDURANCE '+JSON.stringify({lane,status:receipt.status,goodput:receipt.goodput,hiddenTickDelta:hiddenEnd.tick-hiddenStart.tick,rotatedCanvas:rotated.canvas,errors:receipt.errors}));
}catch(e){
 receipt.status='FAIL';receipt.error=String(e);
 receipt.failure=await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics()).catch(()=>null);
 await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});
 throw e;
}finally{
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
 await ctx?.close();await browser?.close();await close();
}
