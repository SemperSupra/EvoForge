import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { serve } from '../human-ux-r58/server.mjs';
const engine=process.argv[2]||'chromium',out='odpav-admission-'+engine;
await mkdir(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const {base,close}=await serve();
const fixtures=[
 {id:'both',gpu:'default',gl:true,cpu:true,eligible:true},
 {id:'webgl-only',gpu:'absent',gl:true,cpu:true,eligible:false},
 {id:'gpu-api-no-adapter',gpu:'none',gl:true,cpu:true,eligible:false},
 {id:'webgpu-only',gpu:'default',gl:false,cpu:true,eligible:true},
 {id:'alternate-adapter',gpu:'low-power',gl:true,cpu:true,eligible:true},
 {id:'unqualified-fallback',gpu:'fallback',gl:true,cpu:true,eligible:false},
 {id:'neither',gpu:'absent',gl:false,cpu:true,eligible:false},
 {id:'no-cpu-render',gpu:'default',gl:true,cpu:false,eligible:true}
];
const rows=[];let browser;
try{
 browser=await ({chromium,webkit}[engine]).launch();
 for(const f of fixtures){
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(f=>{
   window.__admissionTest={gpu:[],gl:0,workers:0};
   const t=window.__admissionTest;
   Object.defineProperty(navigator,'gpu',{configurable:true,value:f.gpu==='absent'?undefined:{async requestAdapter(opts){
    const name=opts?.forceFallbackAdapter?'fallback':opts?.powerPreference||'default';t.gpu.push(name);
    await new Promise(r=>setTimeout(r,100));
    if(name!==f.gpu)return null;
    return {limits:{maxStorageBuffersPerShaderStage:8},info:{isFallbackAdapter:name==='fallback'}};
   }}});
   const get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(kind,...args){
    if(kind==='2d'&&!f.cpu)return null;
    if(kind!=='webgl2')return get.call(this,kind,...args);
    t.gl++;
    if(!f.gl)return null;
    return {COLOR_BUFFER_BIT:1,RGBA:2,UNSIGNED_BYTE:3,NO_ERROR:0,clearColor(){},clear(){},readPixels(x,y,w,h,format,type,p){p.set([255,0,255,255]);},getError(){return 0;},isContextLost(){return false;},getExtension(){return null;}};
   };
   if(window.Worker)window.Worker=new Proxy(window.Worker,{construct(target,args){t.workers++;return Reflect.construct(target,args);}});
  },f);
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
  try{
   await page.goto(base);
   await page.waitForFunction(()=>!!window.__EVOFORGE_RUNTIME__);
   const before=await page.evaluate(()=>({r:window.__EVOFORGE_RUNTIME__.getCapabilities(),d:window.__EVOFORGE_RUNTIME__.getDemos(),t:window.__admissionTest}));
   assert.equal(before.t.gpu.length,0);assert.equal(before.t.gl,0);assert.equal(before.t.workers,0);
   const arena=page.locator('[data-demo="arena"]');
   assert.equal(await arena.locator('.launcher-launch').count(),0);
   assert.equal(await page.locator('[data-demo]:not([data-demo="arena"]) .launcher-launch').count(),f.cpu?5:0);
   assert.equal(requests.some(p=>/\/experiences\/alife\/index\.html|\/assets\/(?:app|worker)-[^/]+\.js/.test(p)),false);
   // Research content remains accessible independently of runtime admission.
   await arena.getByRole('button',{name:'Explore the science'}).click();
   assert.equal(await page.locator('.launcher-research .launcher-launch').count(),0);
   await page.getByRole('button',{name:'Back to demos'}).click();
   // The same single-flight admission is exposed to automation and humans.
   const observed=await page.evaluate(async()=>{
    const api=window.__EVOFORGE_RUNTIME__;
    const a=api.checkGraphics(),b=api.checkGraphics();
    const during=api.getDemos().find(d=>d.id==='arena');
    const [one,two]=await Promise.all([a,b]);
    return {during,one,two,d:api.getDemos(),t:window.__admissionTest};
   });
   assert.deepEqual(observed.one,observed.two);
   assert.equal(observed.during.selectedBackend,null);assert.equal(observed.during.actions.length,0);
   assert.equal(observed.t.gl,1);assert.equal(observed.t.workers,0);
   assert.equal(observed.one.webgpu.state==='eligible',f.eligible);
   assert.equal(observed.one.webgl2.state==='eligible',f.gl);
   assert.equal(observed.d.find(d=>d.id==='arena').selectedBackend,f.eligible?'webgpu':null);
   assert.equal(await arena.locator('.launcher-launch').count(),f.eligible?2:0);
   assert.equal(await page.locator('[data-demo]:not([data-demo="arena"]) .launcher-launch').count(),f.cpu?5:0);
   await arena.getByRole('button',{name:'Explore the science'}).click();
   assert.equal(await page.locator('.launcher-research .launcher-launch').count(),f.eligible?2:0);
   await page.getByRole('button',{name:'Back to demos'}).click();
   await page.screenshot({path:out+'/'+f.id+'.png'});
   assert.equal(requests.some(p=>/\/experiences\/alife\/index\.html|\/assets\/(?:app|worker)-[^/]+\.js/.test(p)),false);
   if(f.id==='no-cpu-render'){
    await page.goto(base+'?experience=mosaic-craft');
    await page.getByText(/This demo cannot start:/).waitFor();
    assert.equal(await page.locator('.grid .card').count(),0);
    assert.equal(await page.evaluate(()=>window.__admissionTest.workers),0);
   }
   if(f.id==='webgl-only'){
    await page.locator('[data-demo="craft"] .launcher-launch').click();
    await page.waitForFunction(()=>document.querySelectorAll('.grid .card[data-render-state="ready"]').length===16,null,{timeout:120000});
    assert.equal(await page.evaluate(()=>window.__admissionTest.gpu.length),0);
    assert.ok(await page.evaluate(()=>window.__admissionTest.workers>0));
    await page.screenshot({path:out+'/actual-cpu-craft.png'});
   }
   assert.deepEqual(errors,[]);rows.push({fixture:f.id,pass:true,receipt:observed.one,probes:observed.t,requests});
  }catch(error){rows.push({fixture:f.id,pass:false,error:String(error),pageErrors:errors,requests});await page.screenshot({path:out+'/'+f.id+'-failure.png'}).catch(()=>{});throw error;}
  finally{await context.close();}
 }
 console.log('ODPAV_RECEIPT '+JSON.stringify({source,engine,rows:rows.map(({requests,...r})=>r)}));
}finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({source,engine,rows},null,2));}
