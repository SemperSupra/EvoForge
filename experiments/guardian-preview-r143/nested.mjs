// Real nested project route, isolated preview storage, no new preview service worker.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve('dist'),prefix='/EvoForge/preview/r140/',out='preview-r143-evidence';
await mkdir(out,{recursive:true});let browser;
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;
 if(p==='/EvoForge/'||p==='/EvoForge/preview/'){res.writeHead(200,{'content-type':'text/html'}).end('<html><body>Preserved site fixture</body></html>');return;}
 if(p.endsWith('/favicon.ico')){res.writeHead(204).end();return;}
 assert.ok(p.startsWith(prefix));const rel=decodeURIComponent(p.slice(prefix.length))||'index.html',file=resolve(root,rel.endsWith('/')?rel+'index.html':rel);assert.ok(file.startsWith(root+sep));
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.svg':'image/svg+xml'};
 res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'}).end(await readFile(file));
 }catch{res.writeHead(404).end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port,preview=base+prefix;
try{
 browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'allow'});
 const page=await ctx.newPage(),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
 await page.goto(base+'/EvoForge/');
 await page.evaluate(async()=>{
  localStorage.setItem('evoforge.appearance.v1',JSON.stringify({theme:'light',labels:'shown'}));
  localStorage.setItem('evoforge:mosaic-lens-layout-v1','{"leftWidth":333}');
  for(const name of ['evoforge-alife-0.1.0-rdte.5','evoforge-preview-alife-0.1.0-rdte.10'])await(await caches.open(name)).put(location.origin+'/sentinel',new Response('preserve '+name));
 });
 await page.goto(preview);await page.locator('#preview-notice').waitFor();
 assert.deepEqual(await page.locator('[data-demo="arena"] .launcher-launch').allTextContents(),['Watch worlds']);
 await page.goto(preview+'?experience=mosaic-craft');await page.waitForFunction(()=>document.querySelectorAll('.grid .card[data-render-state="ready"]').length===16,null,{timeout:120000});
 const urls=await page.evaluate(async()=>({databases:(await indexedDB.databases()).map(d=>d.name),theme:localStorage.getItem('evoforge.appearance.v1'),lens:localStorage.getItem('evoforge:mosaic-lens-layout-v1')}));
 assert.ok(urls.databases.includes('evoforge-preview-db'));assert.equal(urls.theme,'{"theme":"light","labels":"shown"}');assert.equal(urls.lens,'{"leftWidth":333}');
 await page.goto(preview+'experiences/alife/index.html?sceneLab=1&mode=play&backend=webgl2&seed=42&lang=th');
 await page.locator('#mobile-start').waitFor({state:'visible'});assert.equal(await page.locator('html').getAttribute('lang'),'th');assert.equal(await page.locator('#mobile-start-title').textContent(),'ชมระบบนิเวศ');assert.equal(await page.locator('#mobile-start-button').textContent(),'ชมโลก');assert.equal(await page.locator('#mobile-check-graphics').isVisible(),false);
 await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=30},null,{timeout:120000});
 const result=await page.evaluate(async()=>{
  const a=window.__ARENA_RPC__;const cache={};
  for(const name of ['evoforge-alife-0.1.0-rdte.5','evoforge-preview-alife-0.1.0-rdte.10'])cache[name]=await(await(await caches.open(name)).match(location.origin+'/sentinel')).text();
  return {state:a.getState(),scene:a.getSceneRecipe(),graphics:a.getCapabilities(),cache,serviceWorker:!!await navigator.serviceWorker.getRegistration()};
 });
 assert.equal(result.state.phase,'running',result.state.error);assert.equal(result.state.mode,'observe');assert.equal(await page.locator('#lite-toolbar').isVisible(),true);assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'false');assert.ok((await page.locator('#lite-day-phase').textContent()).startsWith('กลางวัน'));assert.equal(result.graphics.activeBackend,'cpu-wasm-webgl2');assert.equal(result.scene.starter,'coastal/aquatic/lean');
 const visual=await page.evaluate(()=>window.__ARENA_RPC__.getPresentationProfile().renderDetail);
 assert.equal(visual.terrainGrid,32);
 assert.equal(visual.sharedRenderShader,'WGSL-to-GLSL');
 assert.equal(visual.newTextures,0);assert.equal(visual.newPasses,0);
 for(const [name,value] of Object.entries(result.cache))assert.equal(value,'preserve '+name);
 assert.equal(result.serviceWorker,false);assert.deepEqual(errors,[]);assert.ok(requests.every(x=>x.startsWith(prefix)||['/EvoForge/','/favicon.ico'].includes(x)),JSON.stringify(requests));
 await page.locator('#lite-controls-toggle').click();await page.locator('#lite-hand').selectOption('left');
 assert.equal(await page.locator('#lite-pad-solo').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
 const box=await page.locator('#lite-pad-solo').boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.y+box.height<=844);
 await page.locator('#lite-controls-toggle').click();assert.equal(await page.locator('#lite-docks').isVisible(),false);
 await page.screenshot({path:out+'/nested-preview.png'});
 const receipt={scope:'actual nested online-only R140 shared climate/guardian preview, Thai localized runtime and Mosaic, stable and old preview storage sentinels preserved; not physical iOS or offline support',pass:true,tick:result.state.telemetry.tick,scene:result.scene,backend:result.graphics.activeBackend,cache:result.cache,requests};
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));console.log('PREVIEW_NESTED_RECEIPT '+JSON.stringify(receipt));
 await ctx.close();
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
