// R140 actual browser dual-renderer mobile visual/LOD/lazy-load qualification.
// Chromium and Linux WebKit touch viewport != physical iPhone Safari.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';

const lane=process.argv[2],native=lane==='metal',out='guardian-biomes-r140-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(out,{recursive:true});
const {base,close}=await serve();
let browser;
const rows=[],scenes=[
  {id:'cold/land/rich',climate:'cold',temp:2},
  {id:'desert/land/rich',climate:'desert',temp:40},
  {id:'tropical/balanced/rich',climate:'tropical',temp:30},
  {id:'coastal/aquatic/lean',climate:'coastal',temp:19},
  {id:'temperate/balanced/rich',climate:'temperate',temp:22}
];
const heavy=r=>/webgpu-backend\.js|arena-cpu-backend\.js|compiled\.wasm|arena-wasm-worker\.js|render-shaders\.js|\/organisms\//.test(new URL(r.url()).pathname);
const state=page=>page.evaluate(()=>{
 const a=window.__ARENA_RPC__,s=a.getState(),q=a.getPresentationProfile();
 return {phase:s.phase,tick:s.telemetry.tick,mode:s.mode,backend:a.getCapabilities().activeBackend,
  profile:q,scene:a.getSceneRecipe(),environment:{temp:s.knobs.state.ambientTemp,water:s.knobs.state.waterLevel},
  errors:a.getRuntimeWarnings()};
});
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(
  native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:
  lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined
 );
 for(const scene of scenes){
  const viewport=scene.climate==='cold'?{width:730,height:245}:{width:390,height:844};
  const ctx=await browser.newContext({viewport,deviceScaleFactor:3,hasTouch:true,serviceWorkers:'block'});
  let page;const errors=[],requests=[],row={scene:scene.id,climate:scene.climate,viewport,lane,status:'NOT_RUN'};
  try{
   page=await ctx.newPage();
   if(native)await configureNativeInput(ctx,page,true,'r140-biome');
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>requests.push(r));
   await page.goto(base+'experiences/alife/index.html?sceneLab=1&mode=observe&profile=observe-lite&backend='+(native?'webgpu':'webgl2')+'&lang=en');
   await page.locator('#mobile-start').waitFor({state:'visible'});
   assert.equal(await page.locator('#scene-starter option').count(),5);
   assert.deepEqual(await page.locator('#scene-starter option').evaluateAll(es=>es.map(e=>e.value)),['coastal/aquatic/lean','tropical/balanced/rich','cold/land/rich','temperate/balanced/rich','desert/land/rich']);
   const preHeavy=requests.filter(heavy);
   assert.deepEqual(preHeavy.map(x=>x.url()),[],'Simulation/organism/backend eagerly loaded before Watch');
   await page.locator('#scene-starter').selectOption(scene.id);
   await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=45;},null,{timeout:120000});
   const snap=await state(page);
   assert.equal(snap.phase,'running',JSON.stringify(snap));
   assert.equal(snap.mode,'observe');
   assert.equal(snap.backend,native?'webgpu':'cpu-wasm-webgl2');
   assert.equal(snap.scene.starter,scene.id);
   assert.equal(snap.environment.temp,scene.temp);
   assert.equal(snap.profile.id,'observe-lite');
   assert.equal(snap.profile.sceneWorld,scene.climate);
   assert.equal(snap.profile.renderDetail.terrainGrid,32);
   assert.equal(snap.profile.renderDetail.sharedRenderShader,'WGSL-to-GLSL');
   assert.equal(snap.profile.renderDetail.newTextures,0);
   assert.equal(snap.profile.renderDetail.newPasses,0);
   assert.equal(await page.locator('#lite-docks').isVisible(),false);
   assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'false');
   const used=requests.filter(heavy).map(r=>new URL(r.url()).pathname);
   if(native){
    assert.ok(used.some(x=>x.endsWith('/webgpu-backend.js')),'WebGPU module did not load');
    assert.ok(!used.some(x=>x.endsWith('/compiled.wasm')||x.endsWith('/arena-cpu-backend.js')),'Unused WASM backend was downloaded');
   }else{
    assert.ok(used.some(x=>x.endsWith('/compiled.wasm')),'Selected CPU/WASM backend did not load');
    assert.ok(used.some(x=>x.endsWith('/arena-cpu-backend.js')),'Selected WebGL backend did not load');
    assert.ok(!used.some(x=>x.endsWith('/webgpu-backend.js')),'Unused WebGPU backend was downloaded');
   }
   const bytes=await page.screenshot({path:out+'/'+scene.climate+'-world.png'});
   row.screenshotSha256=createHash('sha256').update(bytes).digest('hex');
   // Exercise existing hidden camera view ONLY for a visual guardian screenshot.
   // Do not mutate the world or enable Play-only interventions.
   if(scene.climate==='cold'||scene.climate==='desert'){
    await page.evaluate(()=>document.getElementById('cam-under').click());
    await page.waitForFunction(()=>window.__ARENA_RPC__.getState().knobs.state.camPitch<0);
    await page.waitForTimeout(400);
    const turtle=await page.screenshot({path:out+'/'+scene.climate+'-guardian.png'});
    row.guardianSha256=createHash('sha256').update(turtle).digest('hex');
   }
   await page.locator('#lite-controls-toggle').click();
   assert.equal(await page.locator('#lite-pad-left').isVisible(),true);
   await page.locator('#lite-controls-toggle').click();
   assert.equal(await page.locator('#lite-docks').isVisible(),false);
   assert.deepEqual(errors,[]);
   row.status='PASS';row.snapshot=snap;row.lazyRequests=used;row.pageErrors=errors;
  }catch(e){
   row.status='FAIL';row.error=String(e);row.pageErrors=errors;
   row.snapshot=await page?.evaluate(()=>window.__ARENA_RPC__?.getState()).catch(()=>null);
   await page?.screenshot({path:out+'/fail-'+scene.climate+'.png'}).catch(()=>{});
   throw e;
  }finally{
   rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows},null,2));await ctx.close();
  }
 }
 console.log('R140_BIOMES '+JSON.stringify({lane,passed:rows.filter(r=>r.status==='PASS').length,scenes:rows.map(r=>r.climate),siteRendered:true,physicalIPhone:false}));
}finally{await browser?.close();await close();}
