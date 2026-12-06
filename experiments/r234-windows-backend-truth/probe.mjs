// R234: actual Windows browsers; no forced software or unsafe WebGPU flags.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const lane=process.argv[2];assert.ok(['edge','chromium'].includes(lane));
const root=process.cwd(),out=resolve('r234-evidence'),rows=[],H=x=>createHash('sha256').update(x).digest('hex');
await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,baseline:'d7921292749802f470f2c4452b3c24690e3ed08b',artifact:15586726591,lane,platform:process.platform,physicalDevice:false,flags:[],rows,status:'NOT_RUN',scope:'hosted Windows browser/backend truth only; no physical GPU or release acceptance'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
let browser;
const read=p=>p.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls();return {tick:s.tick,sampleTick:s.telemetry?.tick??null,phase:s.phase,scene:a.getSceneRecipe(),profile:a.getPresentationProfile().id,capabilities:a.getCapabilities(),graphicsText:document.getElementById('graphics-status')?.textContent??null,backendBadge:document.getElementById('backend-badge')?.textContent??null,startStatus:document.getElementById('mobile-start-status')?.textContent??null,roster:w?.roster?.length??null,diagnostics:a.getDiagnostics?.()??null};});
async function direct(page){
 return page.evaluate(async()=>{
  const bounded=async(p)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(Error('direct GPU probe timeout')),15000))]);
  const result={secureContext:isSecureContext,api:typeof navigator.gpu?.requestAdapter==='function',ua:navigator.userAgent,adapter:null,compute:null};
  try{
   if(!result.api)return result;
   const a=await bounded(navigator.gpu.requestAdapter({forceFallbackAdapter:false}));if(!a)return result;
   const i=a.info;result.adapter={vendor:i?.vendor??null,architecture:i?.architecture??null,device:i?.device??null,description:i?.description??null,isFallbackAdapter:i?.isFallbackAdapter??a.isFallbackAdapter??null,maxStorageBuffersPerShaderStage:a.limits.maxStorageBuffersPerShaderStage};
   const d=await bounded(a.requestDevice());try{
    const b=d.createBuffer({size:4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),r=d.createBuffer({size:4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const mod=d.createShaderModule({code:'@group(0) @binding(0) var<storage,read_write> out: array<u32>; @compute @workgroup_size(1) fn main(){ out[0]=12648430u; }'});
    const pipeline=await bounded(d.createComputePipelineAsync({layout:'auto',compute:{module:mod,entryPoint:'main'}}));
    const bind=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:b}}]});
    const enc=d.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(1);pass.end();enc.copyBufferToBuffer(b,0,r,0,4);d.queue.submit([enc.finish()]);
    await bounded(r.mapAsync(GPUMapMode.READ));result.compute=new Uint32Array(r.getMappedRange())[0];r.unmap();b.destroy();r.destroy();
   }finally{d.destroy();}
  }catch(e){result.error=String(e);}
  return result;
 });
}
try{
 browser=await chromium.launch(lane==='edge'?{channel:'msedge',headless:true}:{headless:true});receipt.browserVersion=browser.version();await save();
 for(const requested of ['auto','webgpu','webgl2']){
  const row={requested,status:'NOT_RUN',errors:[],screens:{}};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(String(e)));
   await page.goto(server.base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+requested+'&lang=en&seed=42');await page.locator('#mobile-start').waitFor({state:'visible'});
   const probePage=await ctx.newPage();try{await probePage.goto(server.base+'release.json');row.direct=await direct(probePage);}finally{await probePage.close();}
   if(row.direct.compute!==null)assert.equal(row.direct.compute,12648430);
   await page.locator('#mobile-check-graphics').click();await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
   row.preflight=await read(page);row.startEnabled=await page.locator('#mobile-start-button').isEnabled();
   const shot=async label=>{const file=requested+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+file});row.screens[label]={file,sha256:H(bytes)};};
   await shot('preflight');
   if(!row.startEnabled){
    assert.equal(requested,'webgpu','auto/compatibility backend did not admit');assert.equal(row.preflight.capabilities.activeBackend,null);
    row.status='BLOCKED_STRICT_WEBGPU_PREFLIGHT';row.final=row.preflight;
   }else{
    await page.locator('#mobile-start-button').click();
    await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=30;},null,{timeout:120000});
    row.final=await read(page);await shot('result');
    if(row.final.phase==='error'){
     assert.equal(requested,'webgpu','non-strict backend failed runtime');assert.notEqual(row.final.capabilities.activeBackend,'cpu-wasm-webgl2','strict WebGPU silently fell back');
     row.status='BLOCKED_STRICT_WEBGPU_RUNTIME';
    }else{
     assert.equal(row.final.phase,'running');const active=row.final.capabilities.activeBackend;assert.ok(['webgpu','cpu-wasm-webgl2'].includes(active));
     if(requested==='webgpu')assert.equal(active,'webgpu');if(requested==='webgl2')assert.equal(active,'cpu-wasm-webgl2');
     const t=row.final.sampleTick;await page.waitForFunction(t=>window.__ARENA_RPC__.getState().telemetry.tick>t,t,{timeout:60000});
     row.progress=await read(page);assert.equal(row.progress.capabilities.activeBackend,active);assert.ok(row.progress.sampleTick>t);assert.deepEqual(row.errors,[]);
     row.status='PASS_BACKEND_MEASUREMENT';
    }
   }
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+requested+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 assert.equal(rows.length,3);assert.ok(rows.every(r=>r.status==='PASS_BACKEND_MEASUREMENT'||r.requested==='webgpu'&&r.status.startsWith('BLOCKED_STRICT_WEBGPU_')),JSON.stringify(rows.map(r=>({requested:r.requested,status:r.status,error:r.error}))));
 receipt.status='PASS_DIAGNOSTIC_EXECUTION_ONLY';console.log(JSON.stringify({lane,browserVersion:receipt.browserVersion,rows:rows.map(r=>({requested:r.requested,status:r.status,active:r.final?.capabilities?.activeBackend,adapter:r.direct?.adapter,compute:r.direct?.compute,errors:r.errors}))},null,2));
}finally{await browser?.close();await server.close();await save();}
