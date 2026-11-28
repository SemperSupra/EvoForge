import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { serve } from '../human-ux-r58/server.mjs';
const engine=process.argv[2]||'chromium';
const out='gpu-recovery-'+engine;
await mkdir(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const {base,close}=await serve();
const rows=[];
let browser;
try{
 browser=await ({chromium,webkit}[engine]).launch();
 for(const scenario of ['compute-rejection','render-rejection','shader-error','allocation-error','device-lost','no-webgpu']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
  await ctx.addInitScript(scenario=>{
   const marker='SYNTHETIC-COMPILER-START\n'+('0123456789'.repeat(15000))+'\nSYNTHETIC-COMPILER-END';
   const probe=window.recoveryProbe={requests:0,destroyed:0,scopes:[],pipelines:[]};
   if(scenario==='no-webgpu'){Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true});return;}
   const limits={maxStorageBuffersPerShaderStage:8,maxStorageBufferBindingSize:1<<27,maxBufferSize:1<<28,maxComputeInvocationsPerWorkgroup:256,maxComputeWorkgroupStorageSize:16384,maxTextureDimension2D:8192};
   let lose;
   const lost=new Promise(resolve=>{lose=resolve});
   const fail=()=>{const error=new Error(marker);error.reason='internal';throw error;};
   const device={
    limits,lost,addEventListener(){},
    destroy(){probe.destroyed++;lose({reason:'destroyed',message:''});},
    pushErrorScope(kind){probe.scopes.push(kind);},
    async popErrorScope(){const kind=probe.scopes.pop();if(scenario==='allocation-error'&&kind==='out-of-memory')return new Error(marker);return null;},
    createBuffer(){return {};},
    createShaderModule(){return {async getCompilationInfo(){return {messages:scenario==='shader-error'?[{type:'error',lineNum:1,message:marker}]:[]}}};},
    createBindGroupLayout(){return {};},createBindGroup(){return {};},createPipelineLayout(){return {};},
    async createComputePipelineAsync(desc){
     probe.pipelines.push(desc.compute.entryPoint);
     if(scenario==='compute-rejection'&&desc.compute.entryPoint==='integrateVerlet')fail();
     if(scenario==='device-lost'&&desc.compute.entryPoint==='clearGrid'){lose({reason:'unknown',message:marker});return new Promise(()=>{});}
     return {};
    },
    async createRenderPipelineAsync(desc){probe.pipelines.push(desc.vertex.entryPoint);if(scenario==='render-rejection')fail();return {};}
   };
   Object.defineProperty(navigator,'gpu',{value:{getPreferredCanvasFormat:()=> 'bgra8unorm',async requestAdapter(){probe.requests++;return {limits,async requestDevice(){return device;}};}},configurable:true});
   for(const [key,value] of Object.entries({GPUBufferUsage:{STORAGE:128,COPY_DST:8,COPY_SRC:4,MAP_READ:1,UNIFORM:64},GPUShaderStage:{COMPUTE:4,VERTEX:1,FRAGMENT:2}})){
    if(!window[key])Object.defineProperty(window,key,{value,configurable:true});
   }
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgpu'?{configure(){}}:original.call(this,kind,...args)};
  },scenario);
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+'experiences/alife/index.html?profile=mobile&mode=observe');
   await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().phase==='awaiting-start');
   const start=page.locator('#mobile-start-button');
   assert.equal(await page.locator('#mobile-start').evaluate(e=>e.matches(':modal')),true);
   assert.equal(await page.evaluate(()=>window.recoveryProbe.requests),0);
   if(scenario==='no-webgpu'){
    assert.equal(await start.isDisabled(),true);
    assert.match(await page.locator('#mobile-start-status').textContent(),/WebGPU is not available/);
    assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getState().telemetry.sampled),false);
    await page.screenshot({path:out+'/'+scenario+'.png'});
    await page.locator('#mobile-start a').click();
    assert.equal(new URL(page.url()).pathname,'/');
    rows.push({scenario,pass:true,scope:'mocked GPU unavailable'});
    continue;
   }
   await start.click();
   await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().phase==='error');
   const observed=await page.evaluate(()=>{
    const dialog=document.getElementById('arena-message'),box=dialog.getBoundingClientRect();
    const state=window.__ARENA_RPC__.getState(),report=window.__ARENA_RPC__.getDiagnostics();
    return {state:{phase:state.phase,tick:state.tick,sampled:state.telemetry.sampled},report,modal:dialog.matches(':modal'),focus:document.activeElement?.id,visibleText:dialog.innerText,box:{top:box.top,bottom:box.bottom,left:box.left,right:box.right},viewport:{width:innerWidth,height:innerHeight},probe:window.recoveryProbe};
   });
   assert.equal(observed.modal,true);
   assert.equal(observed.focus,'arena-error-title');
   assert.ok(observed.box.top>=-1&&observed.box.left>=-1&&observed.box.bottom<=observed.viewport.height+1&&observed.box.right<=observed.viewport.width+1);
   assert.ok(observed.visibleText.length<500);
   assert.ok(!observed.visibleText.includes('SYNTHETIC-COMPILER'));
   assert.equal(observed.state.tick,0);
   assert.equal(observed.state.sampled,false);
   assert.equal(observed.report.truncated,true);
   assert.ok(observed.report.message.includes('SYNTHETIC-COMPILER-START'));
   assert.ok(observed.report.message.includes('SYNTHETIC-COMPILER-END'));
   assert.ok(observed.report.message.length<66000);
   assert.equal(observed.probe.destroyed,1);
   const expected={'compute-rejection':['compute pipeline','integrateVerlet'],'render-rejection':['render pipeline','vsTerrain/fsTerrain'],'shader-error':['shader compilation','compute'],'allocation-error':['resource setup',null],'device-lost':['compute pipeline','clearGrid']}[scenario];
   assert.deepEqual([observed.report.stage,observed.report.entryPoint],expected);
   if(scenario==='device-lost')assert.equal(observed.report.kind,'device-lost:unknown');
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#arena-message').evaluate(e=>e.matches(':modal')),true);
   await page.screenshot({path:out+'/'+scenario+'.png'});
   const pending=page.waitForEvent('download');
   await page.locator('#arena-diagnostics').click();
   const download=await pending;
   const file=out+'/'+scenario+'.json';
   await download.saveAs(file);
   assert.deepEqual(JSON.parse(await readFile(file,'utf8')),observed.report);
   if(scenario==='compute-rejection'){
    await page.locator('#arena-retry').click();
    await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().phase==='awaiting-start');
    assert.equal(await page.evaluate(()=>window.recoveryProbe.requests),0);
   }else{
    await page.locator('#arena-message a').click();
    assert.equal(new URL(page.url()).pathname,'/');
   }
   assert.deepEqual(errors,[]);
   rows.push({scenario,pass:true,stage:observed.report.stage,entryPoint:observed.report.entryPoint,kind:observed.report.kind,viewport:observed.viewport});
  }catch(error){await page.screenshot({path:out+'/'+scenario+'-failure.png'}).catch(()=>{});rows.push({scenario,pass:false,error:String(error),pageErrors:errors});throw error;}
  finally{await ctx.close();}
 }
}finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({source,engine,scope:'synthetic fault injection in actual browser; not native GPU compatibility',rows},null,2));}
