import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='living-portrait-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser,receipt={lane,status:'NOT_RUN'};
try{
 browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 const context=await browser.newContext({viewport:{width:960,height:720},hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 if(native)await configureNativeInput(context,page,true,'living-portrait');
 await page.goto(base+'experiences/alife/index.html?mode=play&profile=smoke&seed=42&backend='+(native?'webgpu':'webgl2'));
 await page.locator('#mobile-start').waitFor({state:'visible'});
 await page.locator('#mobile-check-graphics').click();
 await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
 await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=60;},null,{timeout:120000});
 assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getState().phase),'running');
 await page.evaluate(()=>{window.__ARENA_RPC__.setPaused(true);document.getElementById('cam-under').click();});
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='paused'&&s.knobs.state.camPitch<0;});
 await page.waitForTimeout(400);
 const api=()=>window.__ARENA_RPC__;
 const data=await page.evaluate(()=>({s:window.__ARENA_RPC__.getState(),portrait:window.__ARENA_RPC__.getLivingPortrait(),backend:window.__ARENA_RPC__.getCapabilities().activeBackend}));
 assert.equal(data.backend,native?'webgpu':'cpu-wasm-webgl2');
 assert.ok(data.portrait.sampled&&data.portrait.packed>=65536&&data.portrait.packed<=131071);
 assert.equal(data.portrait.count,Object.values(data.s.telemetry.populations).reduce((a,b)=>a+b,0));
 assert.equal(data.portrait.ageTicks,data.s.tick);
 const capture=async(on,label)=>{
  await page.evaluate(on=>window.__ARENA_RPC__.setPortraitEnabled(on),on);
  await page.waitForTimeout(350);
  const png=await page.locator('#canvas').screenshot({path:out+'/'+label+'.png'});
  return createHash('sha256').update(png).digest('hex');
 };
 const off=await capture(false,'legacy'),on=await capture(true,'portrait'),offAgain=await capture(false,'legacy-repeat');
 assert.notEqual(on,off,'portrait must change actual rendered canvas');
 // Paused command-to-view-update timing, not physical input latency or full GPU completion.
 const timing=await page.evaluate(async()=>{
  const a=window.__ARENA_RPC__,rows={off:[],on:[]};
  for(let i=0;i<24;i++){
   const on=i%2===1,rev=a.getState().knobs.state.viewRevision,start=performance.now();a.setPortraitEnabled(on);
   await new Promise((resolve,reject)=>{function step(){if(a.getState().knobs.state.viewRevision>rev){resolve();return;}if(performance.now()-start>3000){reject(Error('view update deadline'));return;}requestAnimationFrame(step);}requestAnimationFrame(step);});
   rows[on?'on':'off'].push(performance.now()-start);
  }
  const stats=xs=>{const s=xs.slice().sort((a,b)=>a-b);return {count:s.length,p50:s[Math.floor((s.length-1)*.5)],p95:s[Math.floor((s.length-1)*.95)]};};
  return {off:stats(rows.off),on:stats(rows.on),scope:'paused command to view-revision observed via RAF; includes scheduling; not end-to-end display latency'};
 });
 const end=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.equal(end.tick,data.s.tick);assert.deepEqual(end.telemetry.populations,data.s.telemetry.populations);
 assert.deepEqual(end.telemetry.energy,data.s.telemetry.energy);assert.deepEqual(errors,[]);
 receipt={lane,status:'PASS',backend:data.backend,portrait:data.portrait,images:{off,on,offAgain,legacyRepeatExact:offAgain===off},timing,computeUnchanged:true,scope:'isolated shader research candidate; no physical device or human study'};
 await context.close();
}finally{console.log('PORTRAIT_RECEIPT '+JSON.stringify(receipt));await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));await browser?.close();await close();}
