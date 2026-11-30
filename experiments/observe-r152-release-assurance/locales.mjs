// R150 RC1 independent real-browser smoke from an already frozen R140 artifact.
// Mobile viewports are NOT physical phones. Do not promote stable based on this.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',browserType=lane==='webkit'?webkit:chromium;
assert.ok(['chromium','webkit','metal'].includes(lane));
const localeLabels={
 en:{start:'Watch an ecosystem',watch:'Watch world',pause:'Pause',resume:'Resume'},
 de:{start:'Ökosystem beobachten',watch:'Welt ansehen',pause:'Pause',resume:'Weiter'},
 th:{start:'ชมระบบนิเวศ',watch:'ชมโลก',pause:'หยุด',resume:'ต่อ'}
};
const out='observe-r152-locales-'+lane,receipts=[];
await mkdir(out,{recursive:true});
const {base,close}=await serve();
let browser;
try{
 browser=await browserType.launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const locale of ['en','de','th']){
  for(const viewport of [{width:390,height:844},{width:730,height:245}]){
   const ctx=await browser.newContext({locale:locale==='en'?'en-US':locale==='de'?'de-DE':'th-TH',viewport,hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'});
   const scene=({'en-390':'coastal/aquatic/lean','en-730':'cold/land/rich','de-390':'tropical/balanced/rich','de-730':'desert/land/rich','th-390':'temperate/balanced/rich','th-730':'coastal/aquatic/lean'})[locale+'-'+viewport.width];
   const row={locale,viewport,lane,scene,state:'NOT_RUN',physicalPhone:false};
   let page;
   try{
    page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'r150-release');
    const scriptErrors=[];page.on('pageerror',e=>scriptErrors.push(e.message));
    await page.goto(base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang='+locale);
    await page.locator('#mobile-start').waitFor({state:'visible',timeout:30000});
    assert.equal(await page.locator('html').getAttribute('lang'),locale);
    assert.equal(await page.locator('#mobile-start-title').textContent(),localeLabels[locale].start);
    assert.equal(await page.locator('#mobile-start-button').textContent(),localeLabels[locale].watch);
    assert.equal(await page.locator('#scene-starter option').count(),5);
    const before=await page.evaluate(()=>window.__ARENA_RPC__?.getState()?.telemetry?.tick??0);
    assert.equal(before,0,'Unexpected simulation before Watch');
    const startBounds=await page.locator('#mobile-start-button').boundingBox();
    assert.ok(startBounds&&startBounds.width>=44&&startBounds.height>=44,'Watch hit target');
    await page.locator('#scene-starter').selectOption(scene);
    await page.locator('#mobile-start-button').click();
    await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
    const state=()=>page.evaluate(()=>{
     const a=window.__ARENA_RPC__,s=a.getState(),p=a.getPresentationProfile();
     return {phase:s.phase,tick:s.telemetry.tick,profile:p.id,terrain:p.renderDetail.terrainTopology,topVertices:p.renderDetail.topVertices,
       backend:a.getCapabilities().activeBackend,mode:s.mode,scene:a.getSceneRecipe().starter,
       warnings:a.getRuntimeWarnings()};
    });
    const active=await state();
    assert.equal(active.phase,'running',JSON.stringify(active));
    assert.equal(active.terrain,'polar-64x16-closed-shell');assert.equal(active.topVertices,6144);assert.equal(active.mode,'observe');
    assert.equal(active.profile,'observe-lite');
    assert.equal(active.backend,native?'webgpu':'cpu-wasm-webgl2');
    assert.equal(active.scene,scene);
    assert.equal(await page.locator('#lite-pause').textContent(),localeLabels[locale].pause);
    const controls=await page.locator('#lite-toolbar a,#lite-toolbar button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {label:e.getAttribute('aria-label')||e.textContent.trim(),x:r.x,y:r.y,w:r.width,h:r.height}}));
    assert.equal(controls.length,4);assert.ok(controls.every(x=>x.label&&x.w>=44&&x.h>=44&&x.x>=-1&&x.y>=-1&&x.x+x.w<=innerWidthFrom(x,viewport)+1&&x.y+x.h<=viewport.height+1),JSON.stringify(controls));
    const overflow=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,width:innerWidth}));
    assert.ok(overflow.scrollWidth<=overflow.width+1,JSON.stringify(overflow));
    const phase=await page.locator('#lite-day-phase').evaluate(e=>({scroll:e.scrollWidth,client:e.clientWidth}));
    assert.ok(phase.scroll<=phase.client+1,'Truncated daylight label');
    await page.locator('#lite-controls-toggle').click();
    assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'true');
    await page.locator('#lite-controls-toggle').click();
    assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'false');
    await page.locator('#lite-pause').click();
    await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
    const tPause=(await state()).tick;
    await page.waitForTimeout(1200);
    assert.equal((await state()).tick,tPause,'Physics advanced while paused');
    assert.equal(await page.locator('#lite-pause').textContent(),localeLabels[locale].resume);
    await page.locator('#lite-pause').click();
    await page.waitForFunction(n=>window.__ARENA_RPC__?.getState()?.telemetry?.tick>n,tPause,{timeout:30000});
    assert.equal((await state()).phase,'running');
    assert.deepEqual(scriptErrors,[],'JS runtime errors');
    row.state='PASS';row.active=active;row.controls=controls;row.pauseTick=tPause;row.overflow=overflow;
    await page.screenshot({path:out+'/'+locale+'-'+viewport.width+'.png'});
    // 90s actual browser execution for each lane, but only one setup per OS.
    if(locale==='en'&&viewport.width===390){
      const start=Date.now(),t0=(await state()).tick;
      await page.waitForTimeout(90000);
      const end=Date.now(),t1=(await state()).tick;
      row.endurance={seconds:(end-start)/1000,ticks:t1-t0,ticksPerSecond:(t1-t0)/((end-start)/1000),healthy:(await state()).phase==='running'};
      assert.ok(row.endurance.healthy&&row.endurance.ticksPerSecond>=10.8,'Observe fell below bounded 9Hz cloud performance floor');
    }
   }catch(e){
    row.state='FAIL';row.error=String(e);
    row.diagnostics=await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics?.()).catch(()=>null);
    await page?.screenshot({path:out+'/fail-'+locale+'-'+viewport.width+'.png'}).catch(()=>{});
    throw e;
   }finally{
    receipts.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,receipts,notes:'Browser viewport only, not physical iOS/Safari, human translation or native VoiceOver qualification'},null,2));
    await ctx.close();
   }
  }
 }
 console.log('R152_LOCALE_BROWSER '+JSON.stringify({lane,cases:receipts.length,passed:receipts.filter(x=>x.state==='PASS').length,endurance:receipts[0].endurance,physicalDevice:false}));
}finally{await browser?.close();await close();}
function innerWidthFrom(_x,viewport){return viewport.width}
