// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// R267 polish probe (EvoForge-private #31 comment 8062212360 — Paco's
// delegated checklist run on the r266 preview; owner disposition
// 2026-12-25 10:43 CET: fix all three CONCERNs, then the owner's
// check runs on r267):
//   FIX 1  spawn species menu: while open it portals to <body> with
//          viewport-fit fixed geometry, so at 1280x800 and 1280x700
//          the menu is fully inside the viewport and every one of
//          the six items is the top element at its own centre
//          (elementFromPoint) and really clickable — no panel
//          scrolling, no camera-dock coverage. Closing restores the
//          menu into #spawn-split.
//   FIX 2  pause-save toast: with an in-page recorder sampling the
//          toast stack every 100ms of page time (the checklist's
//          round-trip sampling could not see a correctly-fired toast
//          under SwiftShader load — measured during this batch), a
//          real #btn-pause click lands the phase flip WITH the save
//          toast already present, the toast persists for seconds of
//          page time and auto-dismisses, exactly one save toast
//          fires, the checkpoint is
//          written, and resume raises no save toast. Source asserts
//          pin that the page-hide checkpoint writes stay toast-free.
//   FIX 3  launcher graphics-check button at 390px: after the check
//          runs, the button's label (text range rect) lies fully
//          inside the button's border in EN and in DE — the longest
//          label — with no horizontal page overflow.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {createServer} from 'node:http';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,sep,extname} from 'node:path';
const root=process.cwd(),out=resolve('polish-r267-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
// INTEGRATION RE-POINT (r272, 2026-12-25): hash assert re-pointed exact-hash to the r272 output 9099ff40… (demo-nav-r272 patch chained after this batch's patch; the r267 polish content this probe guards is unchanged, EvoForge-private #35).
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash');
for(const frag of ['document.body.appendChild(menu)',"if(pauseSaved)showToast('World setup saved on this device')",'requestAnimationFrame(()=>{setTimeout(()=>{t.remove();},5000);});',"menu.style.bottom=up?(window.innerHeight-r.top+4)+'px':'auto'"])assert.ok(html.includes(frag),'missing fragment: '+frag);
// Page-hide checkpoint writes stay toast-free by design (checked in
// this batch): both handlers call saveCheckpoint('page-hide')
// directly, and neither handler body mentions showToast.
for(const handler of ["document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveCheckpoint('page-hide');});","window.addEventListener('pagehide',()=>{saveCheckpoint('page-hide');});"]){
 assert.ok(html.includes(handler),'page-hide handler changed: '+handler);
 assert.ok(!handler.includes('showToast'),'page-hide handler must not toast');
}
async function serveRoot(dir){
 const base=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.wasm':'application/wasm'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');let rel=u.pathname.slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const p=resolve(base,decodeURIComponent(rel));if(!p.startsWith(base+sep))throw Error('path');const bytes=await readFile(p);if(res.destroyed)return;res.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});res.end(bytes);}catch{if(res.destroyed)return;if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(r=>server.close(r))};
}
const site=await serveRoot('composed/site');
const paired=await serveRoot('paired/r197/dist');
const receipt={source:process.env.GITHUB_SHA,scope:'R267 polish: spawn-menu portal + viewport fit at 700/800px, pause-save toast observability (in-page recorder), launcher graphics-check button label containment at 390px EN+DE; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const launch=async(viewport,extra={})=>{const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const ctx=await browser.newContext({viewport,serviceWorkers:'block',...extra});return {browser,ctx};};
const startDesktop=async page=>{
 await page.goto(paired.base+'experiences/alife/index.html?mode=play&backend=webgl2');
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const s=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(s.phase,'error','world failed to start');
};

// ---------- Row 1: spawn menu viewport fit (700px + 800px) ----------
const row1={id:'spawn-menu-viewport-fit',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const height of [800,700]){
  const row={height,direction:null,menuRect:null,items:[]};
  const ctx=await browser.newContext({viewport:{width:1280,height},serviceWorkers:'block'});
  const page=await ctx.newPage();page.on('pageerror',e=>row1.errors.push('h'+height+': '+String(e)));page.setDefaultTimeout(30000);
  await startDesktop(page);
  await page.locator('#cam-interact').click();
  await page.evaluate(()=>{for(const id of ['world-control-panel','spawn-settings']){const d=document.getElementById(id);if(d&&d.tagName==='DETAILS')d.open=true;}});
  const ev=(expr,arg)=>page.evaluate(expr,arg);
  assert.equal(await ev(()=>document.getElementById('spawn-species-menu').children.length),6,'menu must list six species');
  assert.equal(await ev(()=>document.getElementById('spawn-species-menu').parentElement.id),'spawn-split','menu must start inside the split button');
  for(let i=0;i<6;i++){
   if(await ev(()=>document.getElementById('spawn-species-menu').hidden))await page.locator('#spawn-species-caret').click();
   assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),false,'menu did not open for item '+i);
   assert.equal(await ev(()=>document.getElementById('spawn-species-menu').parentElement.tagName),'BODY','menu must portal to <body> while open');
   if(row.direction===null){row.direction=await ev(()=>document.getElementById('spawn-species-menu').dataset.direction||null);row.menuRect=await ev(()=>{const r=document.getElementById('spawn-species-menu').getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};});}
   const probe=await ev(idx=>{const item=document.getElementById('spawn-species-menu').children[idx];const r=item.getBoundingClientRect();const cx=r.left+r.width/2,cy=r.top+r.height/2;const hit=document.elementFromPoint(cx,cy);return {value:item.dataset.value,name:item.dataset.name,h:r.height,cx,cy,hit:item===hit||item.contains(hit)};},i);
   assert.ok(probe.h>=44,'item '+i+' must be >=44px tall at height '+height+', got '+probe.h);
   assert.ok(probe.cy>=0&&probe.cy<=height,'item '+i+' centre outside the viewport at height '+height+': cy='+probe.cy);
   assert.ok(probe.hit,'item '+i+' ('+probe.name+') is not the top element at its centre at height '+height+' — still clipped/covered');
   await page.mouse.click(probe.cx,probe.cy);
   assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),true,'menu must close after choosing item '+i);
   assert.equal(await ev(()=>document.getElementById('spawn-species').value),probe.value,'clicking item '+i+' must select its species');
   assert.equal(await ev(()=>document.getElementById('spawn-species-menu').parentElement.id),'spawn-split','menu must be restored into the split button after choosing item '+i);
   row.items.push({value:probe.value,name:probe.name,h:probe.h});
  }
  assert.ok(row.menuRect.top>=0&&row.menuRect.bottom<=height,'menu must be fully inside the '+height+'px viewport: '+JSON.stringify(row.menuRect));
  if(height===700)assert.equal(row.direction,'up','menu must open upward at 700px viewport height, got: '+row.direction);
  row1.checks['h'+height]=row;
  await ctx.close();
 }
 assert.deepEqual(row1.errors,[],'page errors: '+row1.errors.join(' | '));
 row1.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row1.status='FAIL';row1.error=String(e);}
receipt.rows.push(row1);

// ---------- Row 2: pause-save toast (in-page recorder) ----------
const row2={id:'pause-save-toast',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await ctx.newPage();page.on('pageerror',e=>row2.errors.push(String(e)));page.setDefaultTimeout(30000);
 await startDesktop(page);
 await page.evaluate(()=>{window.__rec=[];window.__iv=setInterval(()=>{window.__rec.push([Math.round(performance.now()),window.__ARENA_RPC__.getState().phase,[...document.querySelectorAll('#toast-stack .toast')].map(x=>x.textContent)]);if(window.__rec.length>600)clearInterval(window.__iv);},100);});
 await page.locator('#btn-pause').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused',null,{timeout:60000});
 await page.waitForTimeout(6000);
 const rec=await page.evaluate(()=>window.__rec);
 const firstPaused=rec.find(r=>r[1]==='paused');
 assert.ok(firstPaused,'recorder never saw the paused phase');
 assert.ok(firstPaused[2].some(t=>t.includes('World setup saved on this device')),'the save toast must already be present when the pause lands; first paused sample: '+JSON.stringify(firstPaused));
 const saveSamples=rec.filter(r=>r[1]==='paused'&&r[2].some(t=>t.includes('World setup saved on this device')));
 assert.equal(new Set(saveSamples.map(r=>r[2].filter(t=>t.includes('World setup saved')).join())).size,1,'exactly one save toast text expected');
 const lastSave=saveSamples[saveSamples.length-1];
 // Persistence is sampled under SwiftShader load: the recorder's own
 // ticks lag the handler, so observed persistence understates the
 // true lifetime (nominal 5s from first paint — the constant and the
 // rAF start are source-pinned above). Assert multi-second observed
 // persistence plus eventual auto-dismissal.
 assert.ok(lastSave[0]-firstPaused[0]>=2500,'save toast must persist for seconds of page time after the pause lands; observed '+(lastSave[0]-firstPaused[0])+'ms');
 row2.checks.observedPersistedMs=lastSave[0]-firstPaused[0];
 assert.ok(rec.some(r=>r[0]>lastSave[0]&&!r[2].some(t=>t.includes('World setup saved on this device'))),'save toast must auto-dismiss after its lifetime');
 row2.checks.autoDismiss=true;
 assert.equal(await page.evaluate(()=>!!localStorage.getItem('evoforge.alife.checkpoint.v1')),true,'checkpoint must be written on pause');
 // Resume raises no save toast (no double-toast on the way back).
 await page.evaluate(()=>{window.__rec=[];});
 await page.locator('#btn-pause').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running',null,{timeout:60000});
 await page.waitForTimeout(2500);
 const rec2=await page.evaluate(()=>window.__rec);
 assert.ok(!rec2.some(r=>r[2].some(t=>t.includes('World setup saved on this device'))),'resume must not raise a save toast');
 row2.checks.noSaveToastOnResume=true;
 assert.deepEqual(row2.errors,[],'page errors: '+row2.errors.join(' | '));
 row2.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){row2.status='FAIL';row2.error=String(e);}
receipt.rows.push(row2);

// ---------- Row 3: launcher graphics-check button at 390px (EN + DE) ----------
const row3={id:'launcher-graphics-button-390',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const lang of ['en','de']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',locale:lang==='de'?'de-DE':'en-US'});
  const page=await ctx.newPage();page.on('pageerror',e=>row3.errors.push(lang+': '+String(e)));page.setDefaultTimeout(30000);
  await page.goto(site.base+'?lang='+lang);
  await page.waitForSelector('.launcher-graphics-check',{timeout:30000});
  const label=await page.locator('.launcher-graphics-check').textContent();
  if(lang==='de')assert.equal(label,'Grafikunterstützung prüfen','DE button label must be the longest carried label, got: '+label);
  await page.locator('.launcher-graphics-check').click();
  await page.waitForFunction(()=>{const r=window.__EVOFORGE_RUNTIME__?.getCapabilities();return r&&r.webgl2.state==='eligible'&&r.webgpu.state==='unavailable';},null,{timeout:60000});
  await page.waitForTimeout(800);
  const m=await page.evaluate(()=>{const b=document.querySelector('.launcher-graphics-check');const r=b.getBoundingClientRect();const range=document.createRange();range.selectNodeContents(b);const tr=range.getBoundingClientRect();return {btn:{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom},text:{x:tr.x,y:tr.y,w:tr.width,h:tr.height,right:tr.right,bottom:tr.bottom},scrollW:document.documentElement.scrollWidth};});
  row3.checks[lang]=m;
  assert.ok(m.text.x>=m.btn.x-0.5&&m.text.y>=m.btn.y-0.5&&m.text.right<=m.btn.right+0.5&&m.text.bottom<=m.btn.bottom+0.5,'label must lie fully inside the button border at 390px ('+lang+'): '+JSON.stringify(m));
  assert.ok(m.btn.right<=390.5,'button must stay inside the 390px viewport ('+lang+'): '+JSON.stringify(m.btn));
  assert.equal(m.scrollW,390,'no horizontal page overflow at 390px ('+lang+')');
  await ctx.close();
 }
 assert.deepEqual(row3.errors,[],'page errors: '+row3.errors.join(' | '));
 row3.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row3.status='FAIL';row3.error=String(e);}
receipt.rows.push(row3);

receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,checks:r.checks,error:r.error||undefined})),null,2));
await site.close();await paired.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
