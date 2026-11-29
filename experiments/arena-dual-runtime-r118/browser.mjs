import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {configureNativeInput} from '../native-input-r107.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {serve} from '../human-ux-r58/server.mjs';
const lane=process.argv[2],native=lane==='metal',out='arena-dual-evidence-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser;
const rows=[],source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
try{
 browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 const scenarios=native?['forced-webgpu']:['auto-webgl2','forced-webgl2','gpu-init-fallback','neither'];
 for(const scenario of scenarios){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  const requests=[],errors=[];
  await ctx.addInitScript(scenario=>{
   window.__testGPUCalls=0;
   if(scenario==='forced-webgpu')return;
   if(scenario==='gpu-init-fallback'||scenario==='forced-webgl2'){
    Object.defineProperty(navigator,'gpu',{configurable:true,value:{async requestAdapter(){window.__testGPUCalls++;return{limits:{maxStorageBuffersPerShaderStage:8},info:{isFallbackAdapter:false},async requestDevice(){throw Error('Synthetic device initialization rejection');}};}}});
   }else Object.defineProperty(navigator,'gpu',{configurable:true,value:undefined});
   if(scenario==='neither'){
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:original.call(this,kind,...args);};
   }
  },scenario);
  const page=await ctx.newPage();
  const input=native?await configureNativeInput(ctx,page,true,'dual-runtime'):null;page.on('request',r=>requests.push(new URL(r.url()).pathname));page.on('pageerror',e=>errors.push(e.message));
  const read=()=>page.evaluate(()=>({state:window.__ARENA_RPC__.getState(),graphics:window.__ARENA_RPC__.getCapabilities(),gpuCalls:window.__testGPUCalls}));
  const wait=async pred=>{await page.waitForFunction(pred,null,{timeout:120000});return read();};
  try{
   if(scenario==='auto-webgl2'||scenario==='neither'){
    await page.goto(base);await page.waitForFunction(()=>!!window.__EVOFORGE_RUNTIME__);
    assert.equal(await page.locator('[data-demo="arena"] .launcher-launch').count(),0);
    await page.getByRole('button',{name:'Check graphics support'}).click();
    await page.waitForFunction(()=>window.__EVOFORGE_RUNTIME__.getCapabilities().webgl2.state!=='checking');
    const demos=await page.evaluate(()=>window.__EVOFORGE_RUNTIME__.getDemos());
    assert.equal(demos.find(d=>d.id==='arena').selectedBackend,scenario==='neither'?null:'cpu-wasm-webgl2');
    assert.equal(await page.locator('[data-demo="arena"] .launcher-launch').count(),scenario==='neither'?0:2);
    assert.equal(await page.locator('[data-demo]:not([data-demo="arena"]) .launcher-launch').count(),5);
   }
   const url=base+'experiences/alife/index.html?mode=play&profile=smoke&seed=42'+(scenario==='forced-webgpu'?'&backend=webgpu':scenario==='forced-webgl2'?'&backend=webgl2':'');
   requests.length=0;await page.goto(url);
  if(native){const observed=await page.evaluate(()=>({touch:navigator.maxTouchPoints,coarse:matchMedia('(pointer: coarse)').matches}));assert.equal(observed.touch,1);assert.equal(observed.coarse,true);}await page.locator('#mobile-start').waitFor({state:'visible'});
   assert.equal(requests.some(p=>/arena-cpu-backend|compiled\.wasm|webgpu-backend/.test(p)),false);
   await page.locator('#mobile-check-graphics').click();
   await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
   if(scenario==='neither'){assert.equal(await page.locator('#mobile-start-button').isDisabled(),true);assert.equal(requests.some(p=>/arena-cpu-backend|compiled\.wasm|webgpu-backend/.test(p)),false);rows.push({scenario,pass:true,requests});continue;}
   assert.equal(await page.locator('#mobile-start-button').isEnabled(),true);
   assert.equal(requests.some(p=>/arena-cpu-backend|compiled\.wasm|webgpu-backend/.test(p)),false);
   await page.locator('#mobile-start-button').click();
   if(scenario==='gpu-init-fallback'){
    await page.waitForURL(/backend=webgl2.*fallback=webgpu-initialization/,{timeout:60000});
    await page.locator('#mobile-start').waitFor({state:'visible'});
    await page.locator('#mobile-check-graphics').click();
    await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
    await page.locator('#mobile-start-button').click();
   }
   let state=await wait(()=>{const s=window.__ARENA_RPC__?.getState();return s&&(s.phase==='error'||s.telemetry.tick>=30);});
   assert.equal(state.state.phase,'running',JSON.stringify(state.state.error));
   const backend=native?'webgpu':'cpu-wasm-webgl2';
   assert.equal(state.graphics.activeBackend,backend);
   assert.equal(state.state.telemetry.sampled,true);
   assert.ok(Object.values(state.state.telemetry.populations).every(n=>Number.isInteger(n)&&n>=0));
   assert.ok(Object.values(state.state.telemetry.energy).every(n=>Number.isFinite(n)&&n>=0));
   if(native)assert.equal(requests.some(p=>/arena-cpu-backend|compiled\.wasm/.test(p)),false);
   else{assert.ok(requests.some(p=>p.endsWith('/compiled.wasm')));if(scenario!=='gpu-init-fallback')assert.equal(requests.some(p=>p.endsWith('/webgpu-backend.js')),false);if(scenario==='forced-webgl2')assert.equal(state.gpuCalls,0);}
   await page.evaluate(()=>window.__ARENA_RPC__.setPaused(true));await page.waitForTimeout(400);const paused=await read();await page.waitForTimeout(400);assert.equal((await read()).state.tick,paused.state.tick);
   await page.evaluate(()=>{window.__ARENA_RPC__.setKnobs({waterLevel:.15});window.__ARENA_RPC__.setPaused(false);window.__ARENA_RPC__.lightning(3,0);});
   state=await wait(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.aftermath?.impactFloraDebited>0;});
   assert.equal(state.state.phase,'running',JSON.stringify(state.state.error));
   assert.ok(state.state.telemetry.aftermath.impactFloraDebited>0);
   await page.evaluate(()=>window.__ARENA_RPC__.armMeteor(-3,0,true));
   state=await wait(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.terrainProbe?.craters===1;});
   assert.equal(state.state.phase,'running',JSON.stringify(state.state.error));assert.equal(state.state.telemetry.terrainProbe.craters,1);
   await page.screenshot({path:out+'/'+scenario+'-running.png'});
   const before=state.state.tick;
   await page.evaluate(()=>window.__ARENA_RPC__.resetEcosystem());
   await wait(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.phase==='running'&&s.telemetry.sampled&&s.telemetry.tick>=15&&s.telemetry.terrainProbe?.craters===0;});
   state=await read();assert.equal(state.state.phase,'running');assert.equal(state.graphics.activeBackend,backend);assert.ok(state.state.tick<before);
   assert.deepEqual(errors,[]);
   rows.push({scenario,pass:true,backend,requests,tickBeforeReset:before,postReset:state.state.telemetry});
  }catch(e){rows.push({scenario,pass:false,error:String(e),errors,requests,state:await read().catch(()=>null)});await page.screenshot({path:out+'/'+scenario+'-failure.png'}).catch(()=>{});throw e;}
  finally{await ctx.close();}
 }
 console.log('DUAL_RUNTIME_RECEIPT '+JSON.stringify({source,lane,rows}));
}finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({source,lane,rows},null,2));}
