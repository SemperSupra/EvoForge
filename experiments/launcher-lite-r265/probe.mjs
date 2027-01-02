// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// R265 launcher-lite probe (EvoForge-private #31 comment 8058320832;
// Paco's delegated review of the r264 preview, CONCERNs 1 and 2):
//   Row A (launcher, WebGPU adapter present — simulated by a
//     navigator.gpu stub whose adapter satisfies the admission rule:
//     >=8 storage buffers, not a fallback adapter): the Arena card
//     offers the full WebGPU Observe/Play entries, unchanged, and no
//     lite entry. Regression row for Fix 1.
//   Row B (launcher, WebGL2-only — the default headless Chromium,
//     which has no WebGPU API at all): after the graphics check the
//     Arena card offers exactly the observe-lite door with the
//     established URL profile (profile=observe-lite, mode=observe,
//     backend=webgl2, lang carried), labelled honestly; ?lang=de and
//     ?lang=th produce the DE/TH labels and lang params. Following
//     the EN link loads the observe-lite experience.
//   Row C (desktop Play, paired-dist ALife): the spawn species menu
//     at 800px and 700px viewport heights — every one of the six
//     items is the top element at its own centre (elementFromPoint)
//     and a real mouse click at that centre chooses it, with no
//     panel scrolling. The open direction is recorded; at 700px it
//     must be 'up' (the space below the caret there is strictly
//     smaller than at 800px, where the r264 menu already clipped).
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {createServer} from 'node:http';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,sep,extname} from 'node:path';
const root=process.cwd(),out=resolve('launcher-lite-r265-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash');
// Source assertions for the menu carrier.
for(const frag of ["menu.dataset.direction=up?'up':'down'",'max-height:min(288px,60vh);overflow-y:auto;',"menu.style.bottom=up?(window.innerHeight-r.top+4)+'px':'auto'"])assert.ok(html.includes(frag),'missing fragment: '+frag);
async function serveRoot(dir){
 const base=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.wasm':'application/wasm'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');let rel=u.pathname.slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const p=resolve(base,decodeURIComponent(rel));if(!p.startsWith(base+sep))throw Error('path');const bytes=await readFile(p);if(res.destroyed)return;res.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});res.end(bytes);}catch{if(res.destroyed)return;if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(r=>server.close(r))};
}
const site=await serveRoot('composed/site');
const paired=await serveRoot('paired/r197/dist');
const receipt={source:process.env.GITHUB_SHA,scope:'R265: launcher observe-lite door on WebGL2-only browsers (full WebGPU entries unchanged when an adapter qualifies) + spawn species menu opens upward / self-capped so all six items are clickable without panel scroll; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const LITE_HREF='./experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=';
const arenaActions=page=>page.evaluate(()=>{const d=window.__EVOFORGE_RUNTIME__.getDemos().find(x=>x.id==='arena');return d.actions;});
const runtimeState=page=>page.evaluate(()=>{const r=window.__EVOFORGE_RUNTIME__.getCapabilities();return {webgpu:r.webgpu.state,webgl2:r.webgl2.state};});

// ---------- Row A: WebGPU adapter present -> full entries ----------
const rowA={id:'launcher-webgpu-full-entries',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:async()=>({limits:{maxStorageBuffersPerShaderStage:16},info:{isFallbackAdapter:false}})}});});
 const page=await ctx.newPage();page.on('pageerror',e=>rowA.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForFunction(()=>window.__EVOFORGE_RUNTIME__?.getCapabilities().webgpu.state==='eligible',null,{timeout:60000});
 rowA.checks.runtime=await runtimeState(page);
 const actions=await arenaActions(page);rowA.checks.actions=actions;
 assert.deepEqual(actions.map(a=>a.label),['Observe','Play'],'full entries must be offered unchanged when a WebGPU adapter qualifies');
 assert.deepEqual(actions.map(a=>a.href),['./experiences/alife/index.html?mode=observe','./experiences/alife/index.html?mode=play'],'full entry hrefs changed');
 const domHrefs=await page.evaluate(()=>[...document.querySelectorAll('[data-runtime-demo="arena"] a')].map(a=>a.getAttribute('href')));
 assert.deepEqual(domHrefs,['./experiences/alife/index.html?mode=observe','./experiences/alife/index.html?mode=play'],'arena card DOM links wrong: '+JSON.stringify(domHrefs));
 assert.ok(!domHrefs.some(h=>h.includes('observe-lite')),'lite entry must not appear when the full entries qualify');
 rowA.checks.domHrefs=domHrefs;
 assert.deepEqual(rowA.errors,[],'page errors: '+rowA.errors.join(' | '));
 rowA.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowA.status='FAIL';rowA.error=String(e);}
receipt.rows.push(rowA);

// ---------- Row B: WebGL2-only -> the lite door ----------
const rowB={id:'launcher-webgl2-lite-door',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowB.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForFunction(()=>{const r=window.__EVOFORGE_RUNTIME__?.getCapabilities();return r&&r.webgl2.state==='eligible'&&r.webgpu.state==='unavailable';},null,{timeout:60000});
 rowB.checks.runtime=await runtimeState(page);
 const actions=await arenaActions(page);rowB.checks.actions=actions;
 assert.equal(actions.length,1,'exactly the lite entry must be offered, got: '+JSON.stringify(actions));
 assert.equal(actions[0].label,'Observe (lite) — runs on this browser','lite label wrong');
 assert.equal(actions[0].href,LITE_HREF+'en','lite href wrong');
 const domHrefs=await page.evaluate(()=>[...document.querySelectorAll('[data-runtime-demo="arena"] a')].map(a=>a.getAttribute('href')));
 assert.deepEqual(domHrefs,[LITE_HREF+'en'],'arena card DOM links wrong: '+JSON.stringify(domHrefs));
 rowB.checks.domHrefs=domHrefs;
 // Language variants: ?lang= carries through, with the localised label.
 for(const [lang,label] of [['de','Beobachten (Lite) — läuft in diesem Browser'],['th','ชมโลกจำลอง (ไลต์) — เปิดได้ในเบราว์เซอร์นี้']]){
   const p2=await ctx.newPage();p2.on('pageerror',e=>rowB.errors.push('lang '+lang+': '+String(e)));
   await p2.goto(site.base+'?lang='+lang);
   await p2.waitForFunction(()=>{const r=window.__EVOFORGE_RUNTIME__?.getCapabilities();return r&&r.webgl2.state==='eligible'&&r.webgpu.state==='unavailable';},null,{timeout:60000});
   const a2=await arenaActions(p2);
   assert.equal(a2.length,1,'lang '+lang+': exactly the lite entry expected');
   assert.equal(a2[0].href,LITE_HREF+lang,'lang '+lang+': lite href must carry the language');
   assert.equal(a2[0].label,label,'lang '+lang+': lite label wrong: '+a2[0].label);
   rowB.checks['lang_'+lang]={href:a2[0].href,label:a2[0].label};
   await p2.close();
 }
 // Following the door loads the observe-lite experience.
 await page.locator('[data-runtime-demo="arena"] a').click();
 await page.waitForURL(/profile=observe-lite/,{timeout:30000});
 rowB.checks.landedUrl=page.url();
 assert.ok(page.url().includes('mode=observe')&&page.url().includes('backend=webgl2')&&page.url().includes('lang=en'),'landed URL lost the lite profile params: '+page.url());
 await page.waitForFunction(()=>typeof window.__ARENA_RPC__?.getState==='function',null,{timeout:180000});
 rowB.checks.liteTitle=await page.title();
 assert.ok((await page.title()).includes('Observe a world'),'lite page title wrong: '+await page.title());
 const liteState=await page.evaluate(()=>{try{const s=window.__ARENA_RPC__.getState();return {phase:s.phase,error:s.error??null};}catch(e){return {error:String(e)};}});
 rowB.checks.liteState=liteState;
 assert.notEqual(liteState.phase,'error','lite world failed to start: '+JSON.stringify(liteState));
 assert.deepEqual(rowB.errors,[],'page errors: '+rowB.errors.join(' | '));
 rowB.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowB.status='FAIL';rowB.error=String(e);}
receipt.rows.push(rowB);

// ---------- Row C: species menu — all six items clickable ----------
const rowC={id:'species-menu-placement',status:'NOT_RUN',errors:[],checks:{}};
const startDesktop=async page=>{
 await page.goto(paired.base+'experiences/alife/index.html?mode=play&backend=webgl2');
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const s=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(s.phase,'error','world failed to start');
};
const openSpawnPanel=async page=>{
 await page.locator('#cam-interact').click();
 await page.evaluate(()=>{for(const id of ['world-control-panel','spawn-settings']){const d=document.getElementById(id);if(d&&d.tagName==='DETAILS')d.open=true;}});
};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const height of [800,700]){
   const row={height,direction:null,items:[]};
   const ctx=await browser.newContext({viewport:{width:1280,height},serviceWorkers:'block'});
   const page=await ctx.newPage();page.on('pageerror',e=>rowC.errors.push('h'+height+': '+String(e)));page.setDefaultTimeout(30000);
   await startDesktop(page);
   await openSpawnPanel(page);
   const ev=(expr,arg)=>page.evaluate(expr,arg);
   assert.equal(await ev(()=>document.getElementById('spawn-species-menu').children.length),6,'menu must list six species');
   for(let i=0;i<6;i++){
     if(await ev(()=>document.getElementById('spawn-species-menu').hidden))await page.locator('#spawn-species-caret').click();
     assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),false,'menu did not open for item '+i);
     if(row.direction===null)row.direction=await ev(()=>document.getElementById('spawn-species-menu').dataset.direction||null);
     const probe=await ev(idx=>{const item=document.getElementById('spawn-species-menu').children[idx];const r=item.getBoundingClientRect();const cx=r.left+r.width/2,cy=r.top+r.height/2;const hit=document.elementFromPoint(cx,cy);return {value:item.dataset.value,name:item.dataset.name,h:r.height,cx,cy,hit:item===hit||item.contains(hit)};},i);
     assert.ok(probe.h>=44,'item '+i+' must be >=44px tall at height '+height+', got '+probe.h);
     assert.ok(probe.cy>=0&&probe.cy<=height,'item '+i+' centre outside the viewport at height '+height+': cy='+probe.cy);
     assert.ok(probe.hit,'item '+i+' ('+probe.name+') is not the top element at its centre at height '+height+' — still clipped/covered');
     await page.mouse.click(probe.cx,probe.cy);
     assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),true,'menu must close after choosing item '+i);
     assert.equal(await ev(()=>document.getElementById('spawn-species').value),probe.value,'clicking item '+i+' must select its species');
     row.items.push({value:probe.value,name:probe.name,h:probe.h});
   }
   if(height===700)assert.equal(row.direction,'up','menu must open upward at 700px viewport height, got: '+row.direction);
   rowC.checks['h'+height]=row;
   await ctx.close();
 }
 assert.deepEqual(rowC.errors,[],'page errors: '+rowC.errors.join(' | '));
 rowC.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){rowC.status='FAIL';rowC.error=String(e);}
receipt.rows.push(rowC);

receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,checks:r.checks,error:r.error||undefined})),null,2));
await site.close();await paired.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
