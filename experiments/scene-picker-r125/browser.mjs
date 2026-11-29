import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='scene-picker-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser;const rows=[];
try{
 browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const blocked of [false,true]){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  const errors=[],requests=[];let page;
  try{
   if(blocked)await ctx.addInitScript(()=>{Object.defineProperty(navigator,'gpu',{configurable:true,value:undefined});const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:orig.call(this,kind,...args);};});
   page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'scene-picker');
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
   const backend=native?'webgpu':'webgl2',url=base+'experiences/alife/index.html?sceneLab=1&mode=play&seed=42&backend='+backend;
   await page.goto(url);await page.locator('#mobile-start').waitFor({state:'visible'});
   const heavy=()=>requests.filter(p=>/\/organisms\/|webgpu-backend\.js|arena-cpu-backend\.js|compiled\.wasm/.test(p));
   assert.deepEqual(heavy(),[]);assert.equal(await page.locator('#scene-world').isDisabled(),true);assert.equal(await page.locator('#mobile-start-button').isDisabled(),true);
   await page.locator('#mobile-check-graphics').click();
   await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
   assert.deepEqual(heavy(),[]);
   if(blocked){
    assert.equal(await page.locator('#scene-world').isDisabled(),true);assert.equal(await page.locator('#mobile-start-button').isDisabled(),true);rows.push({blocked,pass:true,requests});continue;
   }
   assert.equal(await page.locator('#scene-world').isEnabled(),true);
   assert.equal(await page.locator('#scene-starter option').count(),11);
   await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
   assert.equal(await page.locator('#scene-world').inputValue(),'coastal');assert.equal(await page.locator('#scene-flora').inputValue(),'lean');
   await page.locator('#scene-count-0').fill('16');assert.equal(await page.locator('#mobile-start-button').isDisabled(),true);
   await page.locator('#scene-count-0').fill('3');assert.equal(await page.locator('#mobile-start-button').isEnabled(),true);
   assert.deepEqual(heavy(),[]);
   await page.screenshot({path:out+'/selection.png',fullPage:true});
   await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=30;},null,{timeout:120000});
   const r=await page.evaluate(()=>({scene:window.__ARENA_RPC__.getSceneRecipe(),state:window.__ARENA_RPC__.getState(),graphics:window.__ARENA_RPC__.getCapabilities()}));
   assert.equal(r.state.phase,'running',r.state.error);assert.equal(r.graphics.activeBackend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(r.scene.starter,'coastal/aquatic/lean');
   assert.deepEqual(r.scene.counts,[3,0,0,6,3,4]);assert.equal(r.scene.initialDensity,300);assert.equal(r.scene.evidence,'R124-tested-composition-not-release');
   const modules=heavy().filter(p=>p.includes('/organisms/')).map(p=>p.split('/').at(-1)).sort();
   assert.deepEqual(modules,['registry.js','catalog.js','swarm-worm.js','slime-amoeba.js','mimic-angler.js','lantern-jelly.js','flora-lean.js'].sort());
   assert.equal(r.state.knobs.state.waterLevel,1.4);assert.equal(r.state.telemetry.populations.urchins,0);assert.equal(r.state.telemetry.populations.centipedes,0);
   assert.ok(r.state.telemetry.sampled);assert.deepEqual(errors,[]);
   await page.screenshot({path:out+'/running.png'});
   rows.push({blocked,pass:true,scene:r.scene,backend:r.graphics.activeBackend,telemetry:r.state.telemetry,requests});
  }catch(e){rows.push({blocked,pass:false,error:String(e),errors,requests,diagnostic:await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics()).catch(()=>null)});await page?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }
 console.log('SCENE_PICKER_RECEIPT '+JSON.stringify({lane,rows}));
}finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({lane,rows},null,2));}
