import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const shots=process.env.EVOFORGE_SCREENSHOT_DIR;
if(shots)await mkdir(shots,{recursive:true});
const capture=async(page,name)=>{if(shots)await page.screenshot({path:join(shots,name+'.png'),fullPage:true});};
import { chromium } from '@playwright/test';
const base='http://127.0.0.1:5174/';
const browser=await chromium.launch();
try {
  const context=await browser.newContext({viewport:{width:960,height:640},serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'#golden');
  await page.getByRole('heading',{name:'EvoForge',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>typeof window.__evoforgeGoldenRender),'undefined','Development-only hook must not be exposed');
  await capture(page,'launcher');
  for(const [label,href] of [
    ['Craft Lab 3.0','./?experience=mosaic-craft'],
    ['Motif & Heraldry Lab','./?experience=mosaic-motifs'],
    ['Emblems & flags','./?experience=mosaic-emblems'],
    ['Mosaic Atelier 2.0','./?experience=mosaic'],
    ['Legacy Mosaic 1.0.0','./?experience=mosaic-legacy']
  ]) {
    // R272 (EvoForge-private #35): the variant's canonical launcher link is its demo-nav tab (the catalog's More-versions link carries the same label and href).
    const link=page.locator('.demo-nav').getByRole('link',{name:label,exact:true});
    assert.equal(await link.getAttribute('href'),href);
    await link.click();
    await page.waitForFunction(()=>{
      const cards=[...document.querySelectorAll('.grid .card')];
      return cards.some(c=>c.getAttribute('data-render-state')==='err')||cards.length===16&&cards.every(c=>c.getAttribute('data-render-state')==='ready');
    },null,{timeout:60000});
    assert.equal(await page.locator('.grid .card[data-render-state="err"]').count(),0,label);
    assert.equal(await page.locator('.grid .card[data-render-state="ready"]').count(),16,label);
    assert.equal(await page.evaluate(()=>typeof window.__evoforgeGoldenRender),'undefined');
    await capture(page,href.split('=')[1]);
    // R272: the Mosaic surfaces' return route is the strip's Home tab (the 'All EvoForge experiences' link was replaced by the demo-nav strip).
    await page.locator('.demo-nav').getByRole('link',{name:'Home',exact:true}).click();
    await page.getByRole('heading',{name:'EvoForge',exact:true}).waitFor();
  }
  // R277 (EvoForge-private #31, owner decision (a), comment 8080766329):
  // the Arena section asserts the projection THIS environment offers.
  // The launcher projects the full Observe/Play entries only when its
  // graphics check finds an eligible WebGPU adapter
  // (src/runtime/admission.ts observeGraphics: a non-fallback adapter
  // with maxStorageBuffersPerShaderStage >= 8 on the default, low-power
  // or high-performance attempt); with no eligible adapter but WebGL2
  // eligible it projects exactly one entry, the observe-lite door
  // (r265/r272). SwiftShader-class headless Chromium — the isolated
  // qualification container — never offers an adapter, so the full links
  // cannot exist there at any timeout; the pre-r277 smoke waited 30 s
  // for them and could only fail. The adaptation changes WHICH
  // projection is asserted, never WHETHER one is: probe the adapter
  // with the launcher's own eligibility rule, assert the matching
  // projection exactly (the launcher's projected action set AND the
  // rendered links AND their static routes), then cross-check the
  // launcher's settled receipt against the probe — a divergence fails.
  const probeWebGpu=()=>page.evaluate(async()=>{
    const gpu=navigator.gpu;
    if(!gpu||typeof gpu.requestAdapter!=='function')return false;
    const bounded=p=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(new Error('capability check timed out')),2500))]);
    for(const options of [undefined,{powerPreference:'low-power'},{powerPreference:'high-performance'}]){
      try{
        const adapter=await bounded(options===undefined?gpu.requestAdapter():gpu.requestAdapter(options));
        const storageBuffers=adapter?.limits?.maxStorageBuffersPerShaderStage??null;
        const fallback=adapter?.info?.isFallbackAdapter??adapter?.isFallbackAdapter??null;
        if(adapter&&storageBuffers!==null&&storageBuffers>=8&&fallback!==true)return true;
      }catch{/* attempt unavailable */}
    }
    return false;
  });
  // The launcher auto-runs its graphics check on non-touch devices;
  // wait for its receipt to settle before reading the projection.
  await page.waitForFunction(()=>{
    const rt=window.__EVOFORGE_RUNTIME__?.getCapabilities();
    return !!rt&&rt.webgpu.state!=='checking'&&rt.webgpu.state!=='not-checked'&&rt.webgl2.state!=='checking'&&rt.webgl2.state!=='not-checked';
  },null,{timeout:30000});
  const gpuPresent=await probeWebGpu();
  const arenaActions=await page.evaluate(()=>window.__EVOFORGE_RUNTIME__.getDemos().find(d=>d.id==='arena').actions);
  let arenaBranch,arenaStaticRoutes=0;
  if(gpuPresent){
    arenaBranch='full';
    assert.deepEqual(arenaActions.map(a=>({label:a.label,href:a.href})),[
      {label:'Observe',href:'./experiences/alife/index.html?mode=observe'},
      {label:'Play',href:'./experiences/alife/index.html?mode=play'}
    ],'WebGPU adapter present but the launcher did not project the full Arena entries');
    for(const label of ['Observe','Play']){
      const link=page.getByRole('link',{name:label,exact:true});
      const href=await link.getAttribute('href');
      assert.ok(href);
      const url=new URL(href,base);
      assert.equal(url.origin,new URL(base).origin);
      assert.equal(url.pathname,'/experiences/alife/index.html');
      assert.equal(url.searchParams.get('mode'),label.toLowerCase());
      const result=await context.request.get(url.href);
      assert.ok(result.ok(),label+' static route missing');
      arenaStaticRoutes++;
    }
  } else {
    arenaBranch='lite';
    // No eligible adapter: exactly the observe-lite door (r265/r272) —
    // label and href asserted exactly, in the page's own lite language
    // (the launcher's liteLang rule: ?lang= wins, then the browser
    // language, then en; labels as carried in src/ui/launcher.ts).
    const lang=await page.evaluate(()=>{
      const q=new URLSearchParams(location.search).get('lang');
      if(q==='en'||q==='de'||q==='th')return q;
      const n=(navigator.languages?.[0]||navigator.language||'en').toLowerCase();
      return n.startsWith('de')?'de':n.startsWith('th')?'th':'en';
    });
    const liteLabel={en:'Observe (lite) — runs on this browser',de:'Beobachten (Lite) — läuft in diesem Browser',th:'ชมโลกจำลอง (ไลต์) — เปิดได้ในเบราว์เซอร์นี้'}[lang];
    const liteHref='./experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang='+lang;
    assert.deepEqual(arenaActions.map(a=>({label:a.label,href:a.href})),[{label:liteLabel,href:liteHref}],'No WebGPU adapter, but the launcher did not project exactly the observe-lite door');
    const link=page.getByRole('link',{name:liteLabel,exact:true});
    const href=await link.getAttribute('href');
    assert.equal(href,liteHref);
    const url=new URL(href,base);
    assert.equal(url.origin,new URL(base).origin);
    assert.equal(url.pathname,'/experiences/alife/index.html');
    assert.equal(url.searchParams.get('profile'),'observe-lite');
    assert.equal(url.searchParams.get('mode'),'observe');
    assert.equal(url.searchParams.get('backend'),'webgl2');
    assert.equal(url.searchParams.get('lang'),lang);
    const result=await context.request.get(url.href);
    assert.ok(result.ok(),'observe-lite static route missing');
    arenaStaticRoutes=1;
  }
  const receipt=await page.evaluate(()=>window.__EVOFORGE_RUNTIME__.getCapabilities());
  assert.equal(receipt.webgpu.state,gpuPresent?'eligible':'unavailable','launcher WebGPU receipt disagrees with the smoke probe');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({gate:'production-smoke',mosaicRoutes:5,readyCards:80,arenaBranch,arenaStaticRoutes,devHookAbsent:true,gpuQualification:false}));
} finally {await browser.close();}
