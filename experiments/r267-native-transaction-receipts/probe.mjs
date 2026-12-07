import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
const root=process.cwd(),out=resolve('r267-evidence'),rows=[];await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']});
const result={source:process.env.GITHUB_SHA,scope:'native WebGPU only, sampled ticks, no deterministic trajectory equivalence claim',rows,status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(result,null,2));
const tally={};let records=0,overflow=0,actualFood=0,actualContact=0;
try{
 for(const world of ['coastal/aquatic/lean','tropical/balanced/rich'])for(const enabled of [false,true]){
  const row={world,enabled,samples:[],errors:[],status:'NOT_RUN'};rows.push(row);
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(String(e)));row.console=[];page.on('console',m=>{if(['warning','error'].includes(m.type()))row.console.push(m.text().slice(0,2000));});page.setDefaultTimeout(25000);
  try{
   await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgpu&lang=en&starter='+world+'&studyGeometry=distinct&studyFraming=close&studyWater=baseline&studyReceipts='+(enabled?'on':'off'));
   await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(world);await page.locator('#scene-seed').evaluate(e=>{e.value='42';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});await page.locator('#mobile-start-button').click();
   if(!result.keywordCheck){result.keywordCheck=await page.evaluate(async()=>{const adapter=await navigator.gpu?.requestAdapter();if(!adapter)return {status:'NO_ADAPTER'};const d=await adapter.requestDevice();try{const compile=async name=>{const m=d.createShaderModule({code:'fn probe('+name+':u32)->u32{return '+name+';}'});return (await m.getCompilationInfo()).messages.map(x=>({type:x.type,message:x.message}));};return {old:await compile('target'),corrected:await compile('targetSlot')};}finally{d.destroy();}});console.log('WGSL_KEYWORD_CHECK',JSON.stringify(result.keywordCheck));assert.ok(result.keywordCheck.old?.some(x=>x.type==='error'));assert.ok(result.keywordCheck.corrected&&!result.keywordCheck.corrected.some(x=>x.type==='error'));}
   let last=0;
   while(last<180){
    await page.waitForFunction(t=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>t;},last,{timeout:180000,polling:50});
    const v=await page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState();return {phase:s.phase,backend:a.getCapabilities().activeBackend,scene:a.getSceneRecipe(),tick:s.telemetry.tick,data:s.telemetry.transactionReceipts};});
    if(v.phase!=='running'){row.startup=await page.evaluate(()=>({state:window.__ARENA_RPC__?.getState(),capabilities:window.__ARENA_RPC__?.getCapabilities(),visibleText:document.body.innerText.slice(0,6000)}));console.log('STARTUP_DIAGNOSTIC',JSON.stringify({world,enabled,state:row.startup.state,capabilities:row.startup.capabilities,visibleText:row.startup.visibleText,console:row.console}).slice(0,24000));}assert.equal(v.phase,'running');assert.equal(v.backend,'webgpu');assert.equal(v.scene.starter,world);assert.equal(v.scene.seed,42);
    const d=v.data;assert.ok(d);assert.equal(d.enabled,enabled);assert.equal(d.sampleTick,v.tick);assert.equal(d.capacity,512);assert.equal(d.attempted,d.events.length+d.overflow);
    if(!enabled){assert.equal(d.attempted,0);assert.equal(d.overflow,0);}
    for(const ev of d.events){
     assert.equal(ev.length,8);const [kind,actor,birth,target,targetBirth,request,debit,credit]=ev;
     assert.ok(ev.every(n=>Number.isSafeInteger(n)&&n>=0));assert.ok(kind>=1&&kind<=7);assert.ok(birth<=v.tick);assert.ok(debit<=request);
     if(kind===1){assert.ok(target<16384&&targetBirth===0xffffffff&&credit<=debit);actualFood+=credit;}
     if(kind===2){assert.notEqual(actor,target);assert.ok(targetBirth<=v.tick&&credit<=Math.floor(Math.fround(Math.fround(debit)*Math.fround(.78))));actualContact+=credit;}
     if(kind===3){assert.notEqual(actor,target);assert.equal(targetBirth,v.tick);assert.equal(debit,credit);assert.equal(debit,request);}
     if(kind===4||kind===6){assert.equal(debit,0);assert.ok(credit<=request);}
     if(kind===5||kind===7){assert.equal(credit,0);}
     tally[kind]=(tally[kind]||0)+1;records++;
    }
    overflow+=d.overflow;row.samples.push(v);last=v.tick;
   }
   assert.deepEqual(row.errors,[]);await page.screenshot({path:out+'/'+world.split('/')[0]+'-'+enabled+'.png'});row.status='PASS_MEASUREMENT_ONLY';
  }catch(e){row.status='FAIL';row.error=String(e);await page.screenshot({path:out+'/'+world.split('/')[0]+'-'+enabled+'-failure.png'}).catch(()=>{});}finally{await ctx.close();await save();}
 }
 result.totals={records,overflow,actualFood,actualContact,tally};result.status=rows.length===4&&rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')&&actualFood>0&&records>0?'PASS_DIAGNOSTIC':'FAIL';
 console.log(JSON.stringify({status:result.status,totals:result.totals,rows:rows.map(r=>({world:r.world,enabled:r.enabled,status:r.status,error:r.error,samples:r.samples.length}))},null,2));assert.equal(result.status,'PASS_DIAGNOSTIC');
}finally{await browser.close();await server.close();await save();}
