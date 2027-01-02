// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// R270 card-activation probe (EvoForge-private #33 comment 8066785983 —
// the owner, checking the r269 preview: the launcher cards "look like
// and act like buttons but don't do anything"):
//   Row 1 (source pins): the dead title button (.launcher-select) is
//     gone from source and styles; the card anchor, its target rule
//     (cardHref) and the reconcile sync (syncCardLinks) are present;
//     the paired ALife bytes stay at the r272 output 9099ff40… (re-pointed at r272: the demo-nav patch is chained after the r267 patch; the r270 card content is unchanged).
//   Row 2 (Mosaic variant cards): for each of the five variant cards,
//     a real click on the cover image centre and a real click on the
//     title each navigate to that variant's own experience; every
//     card also carries an in-card launch link to the same variant
//     (four of the five had none before r270).
//   Row 3 (Arena, touch, pre-check): on a touch device the graphics
//     check does NOT auto-run; tapping the Arena cover runs the check
//     in place (no navigation), selects the Arena in the detail pane,
//     and once the check resolves (headless Chromium: no WebGPU API,
//     WebGL2 eligible) the card anchor's href is the observe-lite
//     door; tapping the title then follows it. The toolbar Check
//     button still runs the check independently on a fresh page.
//   Row 4 (Arena, WebGPU stub): with an eligible adapter the card
//     anchor follows the full Observe entry; a cover click navigates
//     there (and not to observe-lite).
//   Row 5 (keyboard + affordances): no .launcher-select anywhere;
//     exactly one card anchor per card; the science button and the
//     in-card launch links are NOT inside the card anchor (no nested
//     interactives); cover and title compute cursor:pointer while
//     the summary does not; the card anchor is a native focusable
//     anchor (tabIndex 0), focusing it moves the detail-pane
//     selection to its card, and Enter on it activates the variant.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium,devices} from '@playwright/test';import {createServer} from 'node:http';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,sep,extname} from 'node:path';
const root=process.cwd(),out=resolve('card-activation-r270-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});
async function serveRoot(dir){
 const base=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');let rel=u.pathname.slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const p=resolve(base,decodeURIComponent(rel));if(!p.startsWith(base+sep))throw Error('path');const bytes=await readFile(p);if(res.destroyed)return;res.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});res.end(bytes);}catch{if(res.destroyed)return;if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(r=>server.close(r))};
}
const site=await serveRoot('composed/site');
const receipt={source:process.env.GITHUB_SHA,scope:'R270: launcher whole-card activation — one real anchor per card (cover + title) activating the card primary action; Arena pre-check activation runs the graphics check; detail selection follows focus/activation; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const LITE_HREF='./experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en';
const card=async(page,id)=>page.locator('[data-demo="'+id+'"]');
const cardLinkHref=async(page,id)=>page.evaluate(i=>document.querySelector('[data-card-link="'+i+'"]')?.getAttribute('href')??null,id);
const expParam=page=>new URL(page.url()).searchParams.get('experience');

// ---------- Row 1: source pins ----------
const row1={id:'source-pins',status:'NOT_RUN',errors:[],checks:{}};
try{
 const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
 assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash must stay at the r267 output');
 const launcher=await readFile('src/ui/launcher.ts','utf8');
 const styles=await readFile('src/ui/styles.css','utf8');
 const release=JSON.parse(await readFile('public/release.json','utf8'));
 // Re-pointed at r278 (exact-string pin, reason: the integrated
 // candidate's qualification advances one batch; the r270 card
 // activation content this probe guards is unchanged).
 assert.equal(release.qualification,'r283-integrated-loading-progress-research-not-release','release.json qualification must be the r278 string');
 for(const frag of ['launcher-card-link','launcher-card-title','const cardHref=','function syncCardLinks()','void checkGraphics()'])assert.ok(launcher.includes(frag),'launcher missing r270 fragment: '+frag);
 assert.ok(!launcher.includes('launcher-select'),'the dead title button must be gone from the launcher source');
 assert.ok(!styles.includes('.launcher-select'),'the dead title button styles must be gone');
 assert.ok(styles.includes('.launcher-card-link'),'styles must carry the card anchor');
 row1.checks={qualification:release.qualification};
 row1.status='PASS_MEASUREMENT_ONLY';
}catch(e){row1.status='FAIL';row1.error=String(e);}
receipt.rows.push(row1);

// ---------- Row 2: Mosaic variant cards — cover + title clicks ----------
const row2={id:'mosaic-card-activation',status:'NOT_RUN',errors:[],checks:{cards:{}}};
const VARIANTS=[['craft','mosaic-craft'],['motif','mosaic-motifs'],['emblem','mosaic-emblems'],['mosaic','mosaic'],['legacy','mosaic-legacy']];
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>row2.errors.push(String(e)));page.setDefaultTimeout(30000);
 for(const [id,param] of VARIANTS){
   const rec={};
   await page.goto(site.base);
   const c=await card(page,id);
   // The card itself now carries a launch link to its own variant.
   const inCard=await c.locator('[data-testid="launcher-action"]').evaluateAll(as=>as.map(a=>a.getAttribute('href')));
   assert.ok(inCard.includes('./?experience='+param),id+': in-card launch link to its own variant missing, got '+JSON.stringify(inCard));
   rec.inCard=inCard;
   assert.equal(await cardLinkHref(page,id),'./?experience='+param,id+': card anchor href must be its variant entry');
   // Cover click.
   await c.locator('.launcher-cover img').click();
   await page.waitForURL(u=>new URL(u).searchParams.get('experience')===param,{timeout:30000});
   rec.coverLanded=page.url();
   // Title click.
   await page.goto(site.base);
   const c2=await card(page,id);
   await c2.locator('.launcher-card-title').click();
   await page.waitForURL(u=>new URL(u).searchParams.get('experience')===param,{timeout:30000});
   rec.titleLanded=page.url();
   row2.checks.cards[id]=rec;
 }
 assert.deepEqual(row2.errors,[],'page errors: '+row2.errors.join(' | '));
 row2.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){row2.status='FAIL';row2.error=String(e);}
receipt.rows.push(row2);

// ---------- Row 3: Arena on touch — cover tap runs the check, title tap follows the door ----------
const row3={id:'arena-touch-precheck',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({...devices['iPhone 12'],serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>row3.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForSelector('[data-card-link="arena"]');
 await page.waitForTimeout(1500);
 const before=await page.evaluate(()=>window.__EVOFORGE_RUNTIME__.getCapabilities());
 assert.equal(before.webgpu.state,'not-checked','touch mount must not auto-run the graphics check, got '+before.webgpu.state);
 row3.checks.preCheckState=before.webgpu.state;
 // Tap the cover: the check runs in place, no navigation.
 await (await card(page,'arena')).locator('.launcher-cover img').tap();
 await page.waitForFunction(()=>{const r=window.__EVOFORGE_RUNTIME__.getCapabilities();return r.webgpu.state==='unavailable'&&r.webgl2.state==='eligible';},null,{timeout:60000});
 assert.equal(new URL(page.url()).pathname,new URL(site.base).pathname,'cover tap must not navigate before the check resolves: '+page.url());
 assert.equal(expParam(page),null,'cover tap must not open an experience');
 row3.checks.afterTap=await page.evaluate(()=>{const r=window.__EVOFORGE_RUNTIME__.getCapabilities();return {webgpu:r.webgpu.state,webgl2:r.webgl2.state};});
 // The activation selected the Arena in the detail pane.
 assert.equal(await page.locator('.launcher-detail h2').textContent(),'ALife Creature Arena','detail pane must follow the activated card');
 assert.equal(await page.evaluate(()=>document.querySelector('[data-card-link="arena"]').getAttribute('aria-current')),'true','activated card must carry aria-current');
 // The anchor now follows the offered entry: the lite door.
 assert.equal(await cardLinkHref(page,'arena'),LITE_HREF,'arena card anchor must follow the lite door after the check');
 // Title tap follows the door.
 await (await card(page,'arena')).locator('.launcher-card-title').tap();
 await page.waitForURL(/profile=observe-lite/,{timeout:30000});
 row3.checks.titleLanded=page.url();
 assert.ok(page.url().includes('backend=webgl2'),'title tap landed off the lite profile: '+page.url());
 // The toolbar Check button remains an independent control.
 const p2=await ctx.newPage();p2.on('pageerror',e=>row3.errors.push('check-button page: '+String(e)));
 await p2.goto(site.base);
 await p2.waitForTimeout(500);
 await p2.locator('.launcher-graphics-check').tap();
 await p2.waitForFunction(()=>window.__EVOFORGE_RUNTIME__.getCapabilities().webgpu.state==='unavailable',null,{timeout:60000});
 row3.checks.checkButtonIndependent=true;
 await p2.close();
 assert.deepEqual(row3.errors,[],'page errors: '+row3.errors.join(' | '));
 row3.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){row3.status='FAIL';row3.error=String(e);}
receipt.rows.push(row3);

// ---------- Row 4: Arena with an eligible WebGPU adapter ----------
const row4={id:'arena-webgpu-card',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:async()=>({limits:{maxStorageBuffersPerShaderStage:16},info:{isFallbackAdapter:false}})}});});
 const page=await ctx.newPage();page.on('pageerror',e=>row4.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForFunction(()=>window.__EVOFORGE_RUNTIME__?.getCapabilities().webgpu.state==='eligible',null,{timeout:60000});
 assert.equal(await cardLinkHref(page,'arena'),'./experiences/alife/index.html?mode=observe','arena card anchor must follow the full Observe entry when WebGPU qualifies');
 await (await card(page,'arena')).locator('.launcher-cover img').click();
 await page.waitForURL(/mode=observe/,{timeout:30000});
 row4.checks.coverLanded=page.url();
 assert.ok(!page.url().includes('observe-lite'),'cover click must land on the full entry, not the lite door: '+page.url());
 assert.deepEqual(row4.errors,[],'page errors: '+row4.errors.join(' | '));
 row4.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){row4.status='FAIL';row4.error=String(e);}
receipt.rows.push(row4);

// ---------- Row 5: keyboard + affordances ----------
const row5={id:'keyboard-and-affordances',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>row5.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForSelector('[data-card-link="craft"]');
 const structure=await page.evaluate(()=>{
   const cards=[...document.querySelectorAll('.launcher-card')].map(c=>({
     id:c.dataset.demo,
     links:c.querySelectorAll('a.launcher-card-link').length,
     deadSelects:c.querySelectorAll('.launcher-select').length,
     scienceInsideLink:!!c.querySelector('a.launcher-card-link .launcher-research-link'),
     launchInsideLink:!!c.querySelector('a.launcher-card-link [data-testid="launcher-action"]'),
     coverCursor:getComputedStyle(c.querySelector('.launcher-cover img')).cursor,
     titleCursor:getComputedStyle(c.querySelector('.launcher-card-title')).cursor,
     summaryCursor:getComputedStyle(c.querySelector('.launcher-summary')).cursor,
     linkTabIndex:c.querySelector('a.launcher-card-link').tabIndex
   }));
   return cards;
 });
 assert.equal(structure.length,6,'six cards expected');
 for(const c of structure){
   assert.equal(c.links,1,c.id+': exactly one card anchor expected, got '+c.links);
   assert.equal(c.deadSelects,0,c.id+': the dead title button must be gone');
   assert.equal(c.scienceInsideLink,false,c.id+': science button must stay outside the card anchor');
   assert.equal(c.launchInsideLink,false,c.id+': launch links must stay outside the card anchor');
   assert.equal(c.coverCursor,'pointer',c.id+': cover must compute cursor:pointer');
   assert.equal(c.titleCursor,'pointer',c.id+': title must compute cursor:pointer');
   assert.notEqual(c.summaryCursor,'pointer',c.id+': summary does nothing and must not wear a pointer');
   assert.equal(c.linkTabIndex,0,c.id+': card anchor must be keyboard-focusable (tabIndex 0)');
 }
 row5.checks.structure=structure;
 // Focus moves the detail selection to the focused card.
 await page.locator('[data-card-link="craft"]').focus();
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.cardLink),'craft','focus must land on the craft card anchor');
 assert.equal(await page.locator('.launcher-detail h2').textContent(),'Craft Lab','detail pane must follow the focused card');
 await page.locator('[data-card-link="legacy"]').focus();
 assert.equal(await page.locator('.launcher-detail h2').textContent(),'Legacy Mosaic 1.0.0','detail pane must follow focus to the legacy card');
 // Enter on the focused card anchor activates its variant.
 await page.locator('[data-card-link="craft"]').focus();
 await page.keyboard.press('Enter');
 await page.waitForURL(u=>new URL(u).searchParams.get('experience')==='mosaic-craft',{timeout:30000});
 row5.checks.enterLanded=page.url();
 assert.deepEqual(row5.errors,[],'page errors: '+row5.errors.join(' | '));
 row5.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){row5.status='FAIL';row5.error=String(e);}
receipt.rows.push(row5);

receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,error:r.error||undefined})),null,2));
await site.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
