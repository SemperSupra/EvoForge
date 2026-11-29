import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='mobile-observe-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser;const rows=[];
try{
 browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const viewport of [{width:390,height:844},{width:730,height:245}]){
  const ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'});
  let page;const requests=[],errors=[];
  const row={viewport,lane,status:'NOT_RUN'};
  try{
   await ctx.addInitScript(()=>{
    window.layoutObserverCount=0;const original=window.ResizeObserver;
    if(original)window.ResizeObserver=new Proxy(original,{construct(target,args){window.layoutObserverCount++;return Reflect.construct(target,args);}});
   });
   page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'mobile-observe');
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
   await page.goto(base);await page.waitForFunction(()=>!!window.__EVOFORGE_RUNTIME__);
   const actions=await page.locator('[data-demo="arena"] .launcher-launch').allTextContents();
   assert.deepEqual(actions,['Watch worlds']);
   const backend=native?'webgpu':'webgl2';
   requests.length=0;
   await page.goto(base+'experiences/alife/index.html?sceneLab=1&mode=play&backend='+backend+'&seed=99');
   await page.locator('#mobile-start').waitFor({state:'visible'});
   assert.equal(await page.locator('#mobile-start-title').textContent(),'Watch an ecosystem');
   assert.equal(await page.locator('#scene-starter option').count(),5);
   assert.equal(await page.locator('#scene-world').isVisible(),false);
   assert.equal(await page.locator('#scene-seed').isVisible(),false);
   assert.equal(await page.locator('#mobile-check-graphics').isVisible(),false);
   assert.equal(await page.locator('#mobile-start-button').isEnabled(),true);
   const heavy=()=>requests.filter(x=>/organisms\/|webgpu-backend|arena-cpu-backend|compiled\.wasm/.test(x));
   assert.deepEqual(heavy(),[]);
   await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
   const startBox=await page.locator('#mobile-start-button').boundingBox();assert.ok(startBox.height>=44&&startBox.y+startBox.height<=viewport.height+1);
   await page.screenshot({path:out+'/select-'+viewport.width+'.png'});
   await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=30;},null,{timeout:120000});
   const state=()=>page.evaluate(()=>({s:window.__ARENA_RPC__.getState(),g:window.__ARENA_RPC__.getCapabilities(),profile:window.__ARENA_RPC__.getPresentationProfile(),scene:window.__ARENA_RPC__.getSceneRecipe(),warnings:window.__ARENA_RPC__.getRuntimeWarnings(),observers:window.layoutObserverCount,canvas:{width:document.getElementById('canvas').width,height:document.getElementById('canvas').height}}));
   const before=await state();assert.equal(before.s.phase,'running',JSON.stringify(before.s.error));assert.equal(before.g.activeBackend,native?'webgpu':'cpu-wasm-webgl2');
   assert.equal(before.s.mode,'observe');assert.equal(before.profile.id,'observe-lite');assert.equal(before.observers,0);
   assert.equal(before.scene.seed,42);assert.equal(before.scene.starter,'coastal/aquatic/lean');assert.equal(before.s.knobs.state.targetHz,12);assert.equal(before.s.knobs.state.renderDpr,.75);
   assert.ok(before.canvas.width<=Math.floor(viewport.width*.75)+1&&before.canvas.height<=Math.floor(viewport.height*.75)+1);
   for(const selector of ['#experience-toolbar','#panel-controls','#viewport-tool-stack','#hud-left','#hud-right','#strike-overlay'])assert.equal(await page.locator(selector).isVisible(),false,selector);
   assert.equal(await page.locator('#lite-toolbar').isVisible(),true);
   const buttons=await page.locator('#lite-toolbar button,#lite-toolbar a').evaluateAll(els=>els.map(e=>{const b=e.getBoundingClientRect();return {w:b.width,h:b.height,x:b.x,y:b.y,right:b.right,bottom:b.bottom}}));
   assert.equal(buttons.length,4);
   assert.ok(buttons.every(b=>b.h>=44&&b.w>=44&&b.x>=0&&b.right<=viewport.width+1&&b.y>=0&&b.bottom<=viewport.height+1),JSON.stringify(buttons));
   await assert.rejects(page.evaluate(()=>window.__ARENA_RPC__.setKnobs({waterLevel:1})),/Observation mode/);
   await assert.rejects(page.evaluate(()=>window.__ARENA_RPC__.setWorldControls({laser:{scope:'all'}})),/Observation mode/);
   await assert.rejects(page.evaluate(()=>window.__ARENA_RPC__.resetEcosystem()),/Observation mode/);
   // Reproduce the exact message from physical Safari. It must not stop the engine.
   await page.evaluate(()=>{for(const message of ['ResizeObserver loop completed with undelivered notifications.','ResizeObserver loop limit exceeded'])window.dispatchEvent(new ErrorEvent('error',{message,cancelable:true}));});
   await page.waitForFunction(t=>window.__ARENA_RPC__.getState().phase==='error'||window.__ARENA_RPC__.getState().telemetry.tick>=t+15,before.s.telemetry.tick,{timeout:60000});
   let after=await state();assert.equal(after.s.phase,'running');assert.equal(after.warnings.count,2);assert.ok(after.s.telemetry.tick>before.s.telemetry.tick);
   assert.equal(await page.locator('#arena-message').isVisible(),false);
   await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
   await page.waitForTimeout(400);const pause=(await state()).s.tick;await page.waitForTimeout(300);assert.equal((await state()).s.tick,pause);
   await page.locator('#lite-home').click();await page.locator('#lite-pause').click();
   await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running');
   await page.screenshot({path:out+'/watch-'+viewport.width+'.png'});
   const other=viewport.width===390?{width:730,height:245}:{width:390,height:844};
   await page.setViewportSize(other);await page.waitForTimeout(500);
   after=await state();assert.equal(after.s.phase,'running');assert.equal(after.profile.id,'observe-lite');assert.equal(after.observers,0);
   await page.screenshot({path:out+'/rotated-'+viewport.width+'.png'});
   // A genuine unexpected runtime error must still fail closed and retain diagnostics.
   await page.evaluate(()=>window.dispatchEvent(new ErrorEvent('error',{message:'R130 injected unexpected runtime fault',cancelable:true})));
   await page.locator('#arena-message').waitFor({state:'visible'});
   const diagnostic=await page.evaluate(()=>window.__ARENA_RPC__.getDiagnostics());
   assert.equal(diagnostic.message,'R130 injected unexpected runtime fault');assert.equal(diagnostic.layoutWarnings.count,2);
   assert.equal(diagnostic.mode,'observe');assert.deepEqual(errors,[]);
   row.status='PASS';row.before={tick:before.s.telemetry.tick,backend:before.g.activeBackend,scene:before.scene,canvas:before.canvas,observers:before.observers};row.after={tick:after.s.telemetry.tick,warnings:after.warnings,canvas:after.canvas};row.diagnostic=diagnostic;row.buttons=buttons;row.requests=requests;
  }catch(e){row.error=String(e);row.requests=requests;row.errors=errors;row.diagnostic=await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics()).catch(()=>null);await page?.screenshot({path:out+'/failure-'+viewport.width+'.png'}).catch(()=>{});throw e;}
  finally{rows.push(row);await ctx.close();await writeFile(out+'/receipt.json',JSON.stringify({lane,rows},null,2));}
 }
 console.log('MOBILE_OBSERVE_RECEIPT '+JSON.stringify({lane,rows}));
}finally{await browser?.close();await close();}
