import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { serve } from '../human-ux-r58/server.mjs';
const engine=process.argv[2]||'chromium',out='graphics-capability-'+engine;
await mkdir(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const {base,close}=await serve();
const rows=[];
let browser;
const scenarios=[
 {id:'both',gpu:'default',gl:'verified',eligible:true,attempts:['default']},
 {id:'webgl-only',gpu:'absent',gl:'verified',eligible:false,attempts:[]},
 {id:'api-without-adapter',gpu:'none',gl:'verified',eligible:false,attempts:['default','low-power','high-performance','fallback']},
 {id:'webgpu-only',gpu:'default',gl:'unavailable',eligible:true,attempts:['default']},
 {id:'alternate-adapter',gpu:'low-power',gl:'failed',eligible:true,attempts:['default','low-power']},
 {id:'fallback-only',gpu:'fallback',gl:'verified',eligible:false,attempts:['default','low-power','high-performance','fallback']},
 {id:'neither',gpu:'absent',gl:'unavailable',eligible:false,attempts:[]}
];
try{
 browser=await ({chromium,webkit}[engine]).launch();
 for(const fixture of scenarios){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block'});
  await ctx.addInitScript(f=>{
   const probe=window.capabilityProbe={requests:[],glRequests:0,deviceRequests:0,released:0};
   const gpu=f.gpu==='absent'?undefined:{async requestAdapter(options){
    const name=options?.forceFallbackAdapter?'fallback':options?.powerPreference||'default';probe.requests.push(name);
    if(f.gpu==='low-power'&&name==='default')return {limits:{maxStorageBuffersPerShaderStage:4},info:{isFallbackAdapter:false}};
    if(name!==f.gpu)return null;
    return {limits:{maxStorageBuffersPerShaderStage:8},info:{isFallbackAdapter:name==='fallback'},async requestDevice(){probe.deviceRequests++;throw Error('Synthetic device rejection');}};
   }};
   Object.defineProperty(navigator,'gpu',{value:gpu,configurable:true});
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(kind,...args){
    if(kind!=='webgl2')return original.call(this,kind,...args);
    probe.glRequests++;
    if(f.gl==='unavailable')return null;
    return {MAX_TEXTURE_SIZE:1,MAX_DRAW_BUFFERS:2,COLOR_BUFFER_BIT:4,RGBA:5,UNSIGNED_BYTE:6,NO_ERROR:0,
     getParameter(key){return key===1?4096:4;},viewport(){},clearColor(){},clear(){},
     readPixels(x,y,w,h,format,type,pixel){pixel.set(f.gl==='verified'?[255,0,255,255]:[0,0,0,255]);},
     getError(){return 0;},isContextLost(){return false;},getExtension(){return {loseContext(){probe.released++;}};}
    };
   };
  },fixture);
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+'experiences/alife/index.html?profile=mobile&mode=observe');
   await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().phase==='awaiting-start');
   const before=await page.evaluate(()=>({cap:window.__ARENA_RPC__.getCapabilities(),probe:window.capabilityProbe}));
   assert.equal(before.cap.activeBackend,null);assert.equal(before.cap.webgpu.adapterStatus,'not-checked');
   assert.equal(before.cap.webgl2.contextStatus,'not-checked');assert.equal(before.probe.glRequests,0);assert.equal(before.probe.requests.length,0);
   if(fixture.id==='api-without-adapter')await page.evaluate(()=>window.__ARENA_RPC__.checkGraphics());
   else await page.locator('#mobile-check-graphics').click();
   await page.waitForFunction(()=>['available','unavailable','no qualified adapter','error'].includes(window.__ARENA_RPC__.getCapabilities().webgpu.adapterStatus));
   const after=await page.evaluate(()=>({cap:window.__ARENA_RPC__.getCapabilities(),probe:window.capabilityProbe,state:window.__ARENA_RPC__.getState(),message:document.getElementById('mobile-start-status').textContent}));
   assert.deepEqual(after.probe.requests,fixture.attempts);
   assert.equal(after.probe.glRequests,1);
   assert.equal(after.probe.deviceRequests,0);
   assert.equal(after.cap.activeBackend,null);
   assert.equal(after.cap.webgl2.backendImplemented,false);
   assert.equal(after.cap.webgpu.backendImplemented,true);
   assert.equal(after.cap.webgl2.contextStatus,fixture.gl==='unavailable'?'unavailable':'available');
   assert.equal(after.cap.webgl2.renderStatus,fixture.gl==='unavailable'?'not-checked':fixture.gl);
   assert.equal(after.probe.released,fixture.gl==='unavailable'?0:1);
   assert.equal(after.cap.webgpu.adapterStatus==='available',fixture.eligible);
   assert.equal(await page.locator('#mobile-start-button').isDisabled(),!fixture.eligible);
   assert.equal(after.state.phase,'awaiting-start');assert.equal(after.state.tick,0);assert.equal(after.state.telemetry.sampled,false);
   assert.match(after.message,/WebGL2:.*backend not implemented/);
   assert.equal(await page.evaluate(()=>{let c=window.__ARENA_RPC__.getCapabilities();c.webgpu.adapterStatus='tampered';return window.__ARENA_RPC__.getCapabilities().webgpu.adapterStatus==='tampered';}),false);
   await page.screenshot({path:out+'/'+fixture.id+'.png'});
   if(fixture.eligible){
    await page.locator('#mobile-start-button').click();
    await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().phase==='error');
    const result=await page.evaluate(()=>({cap:window.__ARENA_RPC__.getCapabilities(),probe:window.capabilityProbe,report:window.__ARENA_RPC__.getDiagnostics()}));
    assert.deepEqual(result.probe.requests,fixture.attempts);assert.equal(result.probe.deviceRequests,1);assert.equal(result.cap.activeBackend,null);assert.equal(result.cap.webgpu.deviceStatus,'failed');assert.deepEqual(result.report.graphics,result.cap);
   }
   assert.deepEqual(errors,[]);rows.push({fixture:fixture.id,pass:true,capabilities:after.cap});
  }catch(e){rows.push({fixture:fixture.id,pass:false,error:String(e),pageErrors:errors});await page.screenshot({path:out+'/'+fixture.id+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }
 // Observe real browser WebGL2 readback separately; no mocks or GPU-presence override.
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage();await page.goto(base+'experiences/alife/index.html?profile=mobile&mode=observe');
 await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().phase==='awaiting-start');
 const real=await page.evaluate(()=>window.__ARENA_RPC__.checkGraphics());
 rows.push({fixture:'actual-browser-capabilities',scope:'observation, not GPU compatibility qualification',capabilities:real});
 await page.screenshot({path:out+'/actual-browser.png'});await ctx.close();
 console.log('GRAPHICS_CAPABILITY_RECEIPT '+JSON.stringify({source,engine,rows}));
}finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({source,engine,rows},null,2));}
