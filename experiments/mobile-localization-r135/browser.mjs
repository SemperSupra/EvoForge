// R135: real browser EN/DE/TH mobile Observe checks across WebGL2/WebGPU.
// Interface localization, accessible names, layout and biological read-only parity.
// Not an iPhone 12 / VoiceOver / human translation-quality certification.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';

const lane=process.argv[2],native=lane==='metal',out='mobile-locale-r135-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
const locales=[
 {tag:'en',browser:'en-US',start:'Watch an ecosystem',watch:'Watch world',controls:'Controls',pause:'Pause',resume:'Resume',day:'Daylight',night:'Night',sim:'simulated time',ready:'Ready to watch',layout:'Control layout',both:'Two thumbs',left:'Left thumb',right:'Right thumb',stop:'Arena stopped'},
 {tag:'de',browser:'de-DE',start:'Ökosystem beobachten',watch:'Welt ansehen',controls:'Menü',pause:'Pause',resume:'Weiter',day:'Tag',night:'Nacht',sim:'simulierte Uhrzeit',ready:'Bereit zur Beobachtung',layout:'Anordnung',both:'Beide',left:'Links',right:'Rechts',stop:'Arena angehalten'},
 {tag:'th',browser:'th-TH',start:'ชมระบบนิเวศ',watch:'ชมโลก',controls:'ควบคุม',pause:'หยุด',resume:'ต่อ',day:'กลางวัน',night:'กลางคืน',sim:'เวลาในโลกจำลอง',ready:'พร้อมรับชม',layout:'รูปแบบ',both:'สองมือ',left:'มือซ้าย',right:'มือขวา',stop:'อารีนาหยุดทำงาน'}
];
const contexts=[{width:390,height:844},{width:730,height:245}];
const inside=(r,w,h)=>r&&r.width>=44&&r.height>=44&&r.x>=-1&&r.y>=-1&&r.x+r.width<=w+1&&r.y+r.height<=h+1;
const {base,close}=await serve();
await mkdir(out,{recursive:true});
let browser;
const results=[];
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(
  native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:
  lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined
 );
 for(const locale of locales){
  for(const viewport of contexts){
   const ctx=await browser.newContext({locale:locale.browser,viewport,hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'});
   let page;
   const row={lane,lang:locale.tag,viewport,status:'NOT_RUN',errors:[]};
   try{
    page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'r135-locale');
    page.on('pageerror',e=>row.errors.push(e.message));
    const backend=native?'webgpu':'webgl2';
    await page.goto(base+'experiences/alife/index.html?profile=observe-lite&mode=play&backend='+backend+'&lang='+locale.tag);
    await page.locator('#mobile-start').waitFor({state:'visible'});
    assert.equal(await page.locator('html').getAttribute('lang'),locale.tag);
    assert.equal(await page.locator('#mobile-start-title').textContent(),locale.start);
    assert.equal(await page.locator('#mobile-start-button').textContent(),locale.watch);
    assert.equal(await page.locator('#scene-starter option').count(),5);
    assert.ok((await page.locator('#scene-status').textContent()).startsWith(locale.ready));
    assert.equal(await page.locator('#arena-error-title').textContent(),locale.stop);
    assert.equal(await page.locator('#lite-controls-toggle').textContent(),locale.controls);
    assert.equal(await page.locator('#lite-docks').isVisible(),false);
    await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
    const start=await page.locator('#mobile-start-button').boundingBox();
    assert.ok(inside(start,viewport.width,viewport.height),JSON.stringify(start));
    await page.locator('#mobile-start-button').click();
    await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30},null,{timeout:120000});
    const status=await page.evaluate(()=>{
     const a=window.__ARENA_RPC__,s=a.getState();
     return {phase:s.phase,mode:s.mode,backend:a.getCapabilities().activeBackend,scene:a.getSceneRecipe(),profile:a.getPresentationProfile(),cycle:a.getWorldControls().effective.cycle,
      tick:s.telemetry.tick,version:s.version,warnings:a.getRuntimeWarnings()};
    });
    assert.equal(status.phase,'running',JSON.stringify(status));
    assert.equal(status.mode,'observe');assert.equal(status.backend,native?'webgpu':'cpu-wasm-webgl2');
    assert.equal(status.scene.starter,'coastal/aquatic/lean');
    assert.equal(status.profile.id,'observe-lite');
    assert.equal(await page.locator('#lite-pause').textContent(),locale.pause);
    const daylight=await page.locator('#lite-day-phase').textContent();
    assert.ok(daylight.startsWith(locale.day),JSON.stringify({locale:locale.tag,daylight,status}));
    const phaseWidth=await page.locator('#lite-day-phase').evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth,content:e.textContent}));
    assert.ok(phaseWidth.scroll<=phaseWidth.client+1,'Daylight phase/time visibly clipped: '+JSON.stringify({locale:locale.tag,viewport,phaseWidth}));
    const accessibleClock=await page.locator('#lite-day-progress').getAttribute('aria-valuetext');
    assert.ok(accessibleClock.includes(locale.sim),accessibleClock);
    assert.equal(await page.locator('html').getAttribute('lang'),locale.tag);
    const top=await page.locator('#lite-toolbar a,#lite-toolbar button').evaluateAll(es=>es.map(e=>{
     const r=e.getBoundingClientRect();
     return {name:e.getAttribute('aria-label')||e.textContent.trim(),x:r.x,y:r.y,width:r.width,height:r.height};
    }));
    assert.equal(top.length,4);assert.ok(top.every(b=>b.name&&inside(b,viewport.width,viewport.height)),JSON.stringify(top));
    const over=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth}));
    assert.ok(over.scrollWidth<=over.viewport+1,JSON.stringify(over));
    await page.screenshot({path:out+'/observe-'+locale.tag+'-'+viewport.width+'.png'});
    await page.locator('#lite-controls-toggle').focus();await page.keyboard.press('Enter');
    assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'true');
    const handOpts=await page.locator('#lite-hand option').allTextContents();
    assert.deepEqual(handOpts,[locale.both,locale.left,locale.right]);
    await page.locator('#lite-hand').selectOption('right');
    assert.equal(await page.locator('#lite-pad-solo').isVisible(),true);
    const pad=await page.locator('#lite-pad-solo').boundingBox();
    assert.ok(pad&&pad.y>=0&&pad.y+pad.height<=viewport.height+1&&pad.x+pad.width<=viewport.width+1,JSON.stringify(pad));
    const allNamed=await page.locator('#lite-pad-solo button').evaluateAll(es=>es.every(e=>e.getAttribute('aria-label')&&e.getBoundingClientRect().height>=44));
    assert.ok(allNamed);
    await page.locator('#lite-controls-toggle').focus();await page.keyboard.press('Enter');
    assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'false');
    await page.locator('#lite-pause').click();
    await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
    assert.equal(await page.locator('#lite-pause').textContent(),locale.resume);
    await page.locator('#lite-pause').click();
    await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running');
    assert.equal(await page.locator('#lite-pause').textContent(),locale.pause);
    if(viewport.width===390){
     await page.waitForFunction(n=>document.querySelector('#lite-day-phase')?.textContent?.startsWith(n),locale.night,{timeout:120000});
     const nocturnal=await page.evaluate(()=>({phase:window.__ARENA_RPC__.getWorldControls().effective.cycle.phase,solar:window.__ARENA_RPC__.getWorldControls().effective.cycle.irradiance}));
     assert.equal(nocturnal.solar,0,'Real solar input must remain zero at night');
     const nightWidth=await page.locator('#lite-day-phase').evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth,content:e.textContent}));
     assert.ok(nightWidth.scroll<=nightWidth.client+1,'Night phase/time visibly clipped: '+JSON.stringify({locale:locale.tag,viewport,nightWidth}));
     await page.screenshot({path:out+'/night-'+locale.tag+'.png'});
    }
    assert.deepEqual(row.errors,[]);
    row.status='PASS';row.tick=status.tick;row.backend=status.backend;row.clock=daylight;row.hand=handOpts;row.solar=status.cycle.irradiance;
   }catch(e){
    row.status='FAIL';row.error=String(e);row.diagnostics=await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics()).catch(()=>null);
    await page?.screenshot({path:out+'/failure-'+locale.tag+'-'+viewport.width+'.png'}).catch(()=>{});
    throw e;
   }finally{
    results.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,results},null,2));await ctx.close();
   }
  }
 }
 // Invalid lang request must not become an arbitrary HTML language or network import.
 const ctx=await browser.newContext({locale:'de-DE',viewport:{width:390,height:844},hasTouch:true});
 try{
  const page=await ctx.newPage();
  await page.goto(base+'experiences/alife/index.html?profile=observe-lite&backend='+(native?'webgpu':'webgl2')+'&lang=xx');
  await page.locator('#mobile-start').waitFor({state:'visible'});
  assert.equal(await page.locator('html').getAttribute('lang'),'de');
  assert.equal(await page.locator('#mobile-start-title').textContent(),locales[1].start);
 }finally{await ctx.close();}
 console.log('R135_LANG '+JSON.stringify({lane,scenarios:results.length,pass:results.every(r=>r.status==='PASS'),locales:locales.map(x=>x.tag)}));
}finally{await browser?.close();await close();}
