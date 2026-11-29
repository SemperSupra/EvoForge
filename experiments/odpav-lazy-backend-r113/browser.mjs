import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {serve} from '../human-ux-r58/server.mjs';
const name=process.argv[2]||'chromium',out='lazy-backend-'+name;
await mkdir(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const {base,close}=await serve();
const shell=await readFile('dist/experiences/alife/index.html'),backend=await readFile('dist/experiences/alife/webgpu-backend.js');
assert.ok(!shell.toString().includes('const WGSL_COMPUTE'));
assert.ok(backend.toString().includes('const WGSL_COMPUTE'));
const rows=[];let browser;
try{
 browser=await ({chromium,webkit}[name]).launch();
 for(const scenario of ['no-api','no-adapter','eligible-device-rejected']){
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  await context.addInitScript(scenario=>{
   window.probe={requests:0,devices:0};
   Object.defineProperty(navigator,'gpu',{configurable:true,value:scenario==='no-api'?undefined:{async requestAdapter(){window.probe.requests++;return scenario==='no-adapter'?null:{limits:{maxStorageBuffersPerShaderStage:8},info:{isFallbackAdapter:false},async requestDevice(){window.probe.devices++;throw Error('Expected synthetic device rejection');}};}}});
  },scenario);
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
  const backendRequests=()=>requests.filter(p=>p.endsWith('/webgpu-backend.js')).length;
  try{
   await page.goto(base+'experiences/alife/index.html?mode=observe&profile=mobile');
   await page.locator('#mobile-start').waitFor({state:'visible'});
   assert.equal(backendRequests(),0);
   assert.equal(await page.evaluate(()=>window.probe.requests),0);
   assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getState().phase),'awaiting-start');
   await page.locator('#mobile-check-graphics').click();
   await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
   assert.equal(backendRequests(),0);
   assert.equal(await page.evaluate(()=>window.probe.devices),0);
   if(scenario==='eligible-device-rejected'){
    assert.equal(await page.locator('#mobile-start-button').isEnabled(),true);
    await page.locator('#mobile-start-button').click();
    await page.locator('#arena-message').waitFor({state:'visible'});
    assert.equal(backendRequests(),1);
    const result=await page.evaluate(()=>({report:window.__ARENA_RPC__.getDiagnostics(),probe:window.probe}));
    assert.equal(result.probe.devices,1);assert.equal(result.report.stage,'device');assert.match(result.report.message,/Expected synthetic device rejection/);
   }else{
    assert.equal(await page.locator('#mobile-start-button').isDisabled(),true);
    assert.equal(backendRequests(),0);
   }
   assert.deepEqual(errors,[]);
   rows.push({scenario,pass:true,backendRequests:backendRequests(),requests,probe:await page.evaluate(()=>window.probe)});
   await page.screenshot({path:out+'/'+scenario+'.png'});
  }catch(error){rows.push({scenario,pass:false,error:String(error),errors,requests});await page.screenshot({path:out+'/'+scenario+'-failure.png'}).catch(()=>{});throw error;}finally{await context.close();}
 }
 console.log('LAZY_BACKEND_RECEIPT '+JSON.stringify({source,name,shellBytes:shell.length,backendBytes:backend.length,rows}));
}finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({source,name,shellBytes:shell.length,backendBytes:backend.length,rows},null,2));}
