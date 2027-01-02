// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// R266 coherent-journeys probe (EvoForge-private #33 comment
// 8059304187 — owner design direction — and the Mosaic/visual
// completion findings, #33 comment 8059852463):
//   A  launcher coherence (V-01): on WebGL2-only browsers the check
//      result, the Arena card requirement and the detail line present
//      the lite path as the answer; no "not implemented" contradiction
//      is co-present with the lite door. WebGPU row unchanged.
//   B  toasts: ALife verdicts (family applied, fertilize refusal,
//      meteor cancelled, pause-save, resume) raise meteor-chip-model
//      toasts while #tool-status keeps the state line and #event-log
//      keeps the detail; arming messages do NOT toast. Mosaic Favorite
//      fills its star (aria-pressed) and toasts (R271: the overlay
//      toggle; the Pick segment became the funnel oracle — see Row B2).
//   C  Mosaic transport clarity: Play shows a progress surface within
//      1s and it advances; the step/pause verbs and the two speed
//      systems carry point-of-use explanations (titles).
//   D  render-then-swap: during a generation advance no card is ever
//      a bare unlabelled grey box — ready, previous image, or a
//      labelled rendering state.
//   E  focus restore by candidate id: Escape from the focus modal
//      returns focus to the candidate's marker element.
//   F  modal caption: the focus modal title is the card's human
//      caption; the candidate id is secondary text.
//   G  chrome vs content: phone grid start <= 40% of 844px on all
//      five Mosaic variants (was 72% / 608px in the audit), with the
//      secondary controls one disclosure away; ALife right-dock
//      secondary sections start collapsed, Arena families open.
//   H  Legacy captions: generation + state on every card; generation
//      0 labelled as the random seed generation.
//   I  lite start-dialog legend spacing (computed style).
//   Jitter regression: Mosaic transport neighbours move 0.0px across
//      generation changes (the audit's method, Atelier, desktop).
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {createServer} from 'node:http';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,sep,extname} from 'node:path';
const root=process.cwd(),out=resolve('coherent-journeys-r266-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'9099ff40404d5ac378391ea904812da18a22e2be11b5bad84d16129027a71018','patched ALife hash');
for(const frag of ['id="toast-stack"','function showToast(','World setup saved on this device','#scene-lab legend{padding:0 8px'])assert.ok(html.includes(frag),'missing fragment: '+frag);
async function serveRoot(dir){
 const base=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.wasm':'application/wasm'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');let rel=u.pathname.slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const p=resolve(base,decodeURIComponent(rel));if(!p.startsWith(base+sep))throw Error('path');const bytes=await readFile(p);if(res.destroyed)return;res.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});res.end(bytes);}catch{if(res.destroyed)return;if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(r=>server.close(r))};
}
const site=await serveRoot('composed/site');
const paired=await serveRoot('paired/r197/dist');
const receipt={source:process.env.GITHUB_SHA,scope:'R266 coherent journeys: launcher coherence, verdict toasts (ALife + Mosaic), transport progress + verb/speed legibility, render-then-swap, focus restore by id, modal caption, phone chrome compaction, Legacy captions, lite legend spacing, transport jitter regression; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const launch=async(viewport)=>{const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const ctx=await browser.newContext({viewport,serviceWorkers:'block'});return {browser,ctx};};
const startDesktop=async page=>{
 await page.goto(paired.base+'experiences/alife/index.html?mode=play&backend=webgl2');
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const s=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(s.phase,'error','world failed to start');
};
const toastTexts=page=>page.evaluate(()=>[...document.querySelectorAll('#toast-stack .toast')].map(t=>t.textContent));
const waitToast=async(page,frag,timeout=30000)=>{await page.waitForFunction(f=>[...document.querySelectorAll('#toast-stack .toast')].some(t=>t.textContent.includes(f)),frag,{timeout});};

// ---------- Row A1: launcher coherence, WebGL2-only ----------
const rowA1={id:'launcher-coherence-webgl2',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await ctx.newPage();page.on('pageerror',e=>rowA1.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForFunction(()=>{const r=window.__EVOFORGE_RUNTIME__?.getCapabilities();return r&&r.webgl2.state==='eligible'&&r.webgpu.state==='unavailable';},null,{timeout:60000});
 const status=await page.locator('.launcher-compatibility').first().textContent();
 rowA1.checks.statusLine=status;
 assert.ok(status.includes('Observe (lite) runs on this browser'),'status line must present the lite path as the answer, got: '+status);
 assert.ok(!/not implemented/i.test(status),'status line still carries the unscoped "not implemented" contradiction: '+status);
 assert.ok(!status.includes('No eligible WebGPU adapter (Arena requires eight storage buffers'),'engineering run-on still leads the result line: '+status);
 const cardReq=await page.locator('[data-demo="arena"] .launcher-requirement').first().textContent();
 rowA1.checks.cardRequirement=cardReq;
 assert.equal(cardReq,'Full experience needs WebGPU · Observe (lite) runs in this browser','card requirement must tell the lite story, got: '+cardReq);
 assert.ok(!cardReq.includes('Needs a WebGPU browser'),'card still contradicts its own door');
 const detail=await page.locator('.launcher-detail').textContent();
 rowA1.checks.detailHasLiteStory=detail.includes('Observe (lite) runs on this browser');
 assert.ok(detail.includes('Observe (lite) runs on this browser'),'detail panel must tell the same story: '+detail.slice(0,300));
 const hrefs=await page.evaluate(()=>[...document.querySelectorAll('[data-runtime-demo="arena"] a')].map(a=>a.getAttribute('href')));
 assert.deepEqual(hrefs,['./experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en'],'lite door changed: '+JSON.stringify(hrefs));
 assert.deepEqual(rowA1.errors,[],'page errors: '+rowA1.errors.join(' | '));
 rowA1.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowA1.status='FAIL';rowA1.error=String(e);}
receipt.rows.push(rowA1);

// ---------- Row A2: launcher WebGPU row unchanged ----------
const rowA2={id:'launcher-webgpu-unchanged',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:async()=>({limits:{maxStorageBuffersPerShaderStage:16},info:{isFallbackAdapter:false}})}});});
 const page=await ctx.newPage();page.on('pageerror',e=>rowA2.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base);
 await page.waitForFunction(()=>window.__EVOFORGE_RUNTIME__?.getCapabilities().webgpu.state==='eligible',null,{timeout:60000});
 const actions=await page.evaluate(()=>window.__EVOFORGE_RUNTIME__.getDemos().find(x=>x.id==='arena').actions);
 assert.deepEqual(actions.map(a=>a.label),['Observe','Play'],'full entries must be unchanged when a WebGPU adapter qualifies');
 const cardReq=await page.locator('[data-demo="arena"] .launcher-requirement').first().textContent();
 rowA2.checks.cardRequirement=cardReq;
 assert.equal(cardReq,'Needs a WebGPU browser','WebGPU row requirement changed: '+cardReq);
 const status=await page.locator('.launcher-compatibility').first().textContent();
 assert.ok(!status.includes('Observe (lite) runs on this browser'),'lite story leaked into the WebGPU row: '+status);
 assert.deepEqual(rowA2.errors,[],'page errors: '+rowA2.errors.join(' | '));
 rowA2.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowA2.status='FAIL';rowA2.error=String(e);}
receipt.rows.push(rowA2);

// ---------- Row B1: ALife verdict toasts ----------
const rowB1={id:'alife-verdict-toasts',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await ctx.newPage();page.on('pageerror',e=>rowB1.errors.push(String(e)));page.setDefaultTimeout(30000);
 const rpc=expr=>page.evaluate(expr);
 await startDesktop(page);
 const toolStatus=()=>page.locator('#tool-status').textContent();
 // Negative control: arming a tool is state, not a verdict — no toast.
 await page.locator('#direct-worms').click();
 await page.waitForFunction(()=>document.getElementById('tool-status').textContent.includes('Swarm Worms · species fixed'),null,{timeout:15000});
 await page.waitForTimeout(900);
 assert.deepEqual(await toastTexts(page),[],'arming message must not toast');
 rowB1.checks.armingDoesNotToast=true;
 await page.keyboard.press('Escape');
 // Family applied verdict toasts; the state line keeps the same text;
 // the event log keeps the detail record.
 await page.locator('#fam-3').click();
 await waitToast(page,'Arena family 4 set');
 rowB1.checks.familyToast=(await toastTexts(page)).join(' | ');
 assert.ok((await toolStatus()).includes('Arena family 4 set'),'tool-status lost the family verdict');
 assert.equal(await page.locator('#event-log').count(),1,'event log must remain the detail record');
 rowB1.checks.familyAppliedToast=true;
 // Fertilize refusal on the WebGL2 backend toasts the honest refusal.
 await page.locator('#direct-spawn').click();
 await rpc(()=>{document.getElementById('strike-x').value='2';document.getElementById('strike-z').value='0';document.getElementById('strike-place').click();});
 await waitToast(page,'Not applied · Fertilize is unavailable on the WebGL2 compatibility backend');
 rowB1.checks.fertilizeRefusalToast=true;
 // Meteor cancelled verdict toasts (the chip stays the actionable surface).
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 await page.waitForFunction(()=>{const c=document.getElementById('meteor-chip');return c&&!c.hidden;},null,{timeout:30000});
 await page.locator('#meteor-chip').click();
 await waitToast(page,'Meteor cancelled · no impact');
 rowB1.checks.meteorCancelToast=true;
 // Pause-save outcome toasts.
 await rpc(()=>window.__ARENA_RPC__.setPaused(true));
 await waitToast(page,'World setup saved on this device');
 rowB1.checks.saveToast=true;
 // Toasts auto-dismiss.
 await page.waitForFunction(()=>document.querySelectorAll('#toast-stack .toast').length===0,null,{timeout:15000});
 rowB1.checks.autoDismiss=true;
 // Resume outcome toasts, via the Session-section offer after reload.
 await page.reload();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 await page.locator('#world-session summary').click();
 await page.locator('#world-session #checkpoint-resume').click();
 await waitToast(page,'World setup resumed',120000);
 rowB1.checks.resumeToast=true;
 assert.deepEqual(rowB1.errors,[],'page errors: '+rowB1.errors.join(' | '));
 rowB1.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowB1.status='FAIL';rowB1.error=String(e);}
receipt.rows.push(rowB1);

// ---------- Row G2: ALife right-dock defaults + Row I: lite legend ----------
const rowG2={id:'alife-right-dock-defaults-and-lite-legend',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await ctx.newPage();page.on('pageerror',e=>rowG2.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(paired.base+'experiences/alife/index.html?mode=play&backend=webgl2');
 await page.waitForSelector('#hud-right',{timeout:30000});
 rowG2.checks.sections=await page.evaluate(()=>{const r={};for(const d of document.querySelectorAll('#hud-right details.hud-section'))r[d.id]=d.open;return r;});
 assert.equal(rowG2.checks.sections['world-families'],true,'Arena families (World) must start open');
 for(const [id,open] of Object.entries(rowG2.checks.sections))if(id!=='world-families')assert.equal(open,false,'secondary right-dock section must start collapsed: '+id);
 // Lite legend spacing (V-11), computed style on the start dialog.
 await page.goto(paired.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en');
 await page.waitForSelector('#scene-lab legend',{timeout:30000});
 rowG2.checks.legend=await page.evaluate(()=>{const l=document.querySelector('#scene-lab legend'),f=document.getElementById('scene-lab');const cs=getComputedStyle(l),fs=getComputedStyle(f);return {legendPaddingLeft:cs.paddingLeft,legendPaddingRight:cs.paddingRight,fieldsetPaddingTop:fs.paddingTop};});
 assert.equal(rowG2.checks.legend.legendPaddingLeft,'8px','legend inline padding missing');
 // In observe-lite the governing rule is body.observe-lite #scene-lab
 // (padding …!important), raised from 8px to 14px top by the patch.
 assert.equal(rowG2.checks.legend.fieldsetPaddingTop,'14px','fieldset top padding missing');
 assert.deepEqual(rowG2.errors,[],'page errors: '+rowG2.errors.join(' | '));
 rowG2.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowG2.status='FAIL';rowG2.error=String(e);}
receipt.rows.push(rowG2);
await save();

// ---------- Mosaic helpers ----------
const mosaicPage=async(ctx,variant)=>{
 const page=await ctx.newPage();page.setDefaultTimeout(30000);
 await page.goto(site.base+'?experience='+variant);
 await page.waitForSelector('.grid .card',{timeout:60000});
 await page.waitForTimeout(600);
 return page;
};
const mosaicToasts=page=>page.evaluate(()=>[...document.querySelectorAll('.toast-stack .toast')].map(t=>t.textContent));

// ---------- Row B2: Mosaic Favorite overlay, star state, funnel ----------
// R271 re-point (EvoForge-private #34; assertions not weakened): the
// Favorite control moved from the deleted .candidate-actions footer
// onto the artwork as .fav-overlay — same locator target by aria-label,
// same pressed/glyph/toast/Library assertions. The Pick segment's
// subject was deleted by the owner's model change (Pick/Skip no longer
// exist); it is replaced by (a) asserting the button row and its verbs
// are absent, (b) the funnel oracle — the favorited candidate is the
// sole member of the final "Human picks" stage, the pool semantics the
// Pick verb used to express — and (c) the toggle-off toast.
const rowB2={id:'mosaic-favorite-overlay',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await mosaicPage(ctx,'mosaic');page.on('pageerror',e=>rowB2.errors.push(String(e)));
 const favBtn=page.locator('.grid .card').first().locator('.fav-overlay');
 assert.equal(await favBtn.getAttribute('aria-pressed'),'false','star must start unpressed');
 assert.equal((await favBtn.textContent()).trim(),'☆','star must start hollow');
 await favBtn.click();
 await page.waitForFunction(()=>{const b=document.querySelector('.grid .card .fav-overlay');return b&&b.getAttribute('aria-pressed')==='true';},null,{timeout:15000});
 rowB2.checks.starPressedAfterFavorite=true;
 assert.equal((await page.locator('.grid .card').first().locator('.fav-overlay').textContent()).trim(),'★','star must fill at the point of use');
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast-stack .toast')].some(t=>t.textContent.includes('Saved to Library')),null,{timeout:15000});
 rowB2.checks.favoriteToast=true;
 const libBadge=await page.evaluate(()=>document.querySelector('.lib-count')?.textContent??null);
 rowB2.checks.libraryBadge=libBadge;
 assert.equal(libBadge,'1','Library must carry the favorites count after a save');
 // R279 re-point (EvoForge-private #36; assertions not weakened):
 // the default lens state now carries the saturation filter ring
 // (diagnostic 8313088597) and the funnel's Human picks stage sits
 // downstream of filter rings, so a favorite below the threshold is
 // filtered out of the stage this oracle reads. Remove the default
 // ring through the UI's own control — restoring the no-filter
 // funnel this oracle was written against — then assert as before.
 await page.getByRole('button',{name:'Remove Saturation ring 1'}).click();
 await page.waitForFunction(()=>![...document.querySelectorAll('.lens-stage-list button')].some(b=>/^Saturation/.test(b.textContent||'')),null,{timeout:15000});
 const rowState=await page.evaluate(()=>({actions:document.querySelectorAll('.candidate-actions').length,verbs:[...document.querySelectorAll('.grid .card button')].filter(b=>/^(Pick|Unpick|Skip|Unskip)$/.test(b.getAttribute('aria-label')||'')).length,funnel:[...document.querySelectorAll('.lens-stage-list button')].map(b=>b.textContent||'')}));
 assert.equal(rowState.actions,0,'the candidate-actions row must not exist');
 assert.equal(rowState.verbs,0,'Pick/Skip verbs must not exist on cards');
 rowB2.checks.noPickSkipRow=true;
 assert.ok(rowState.funnel.some(t=>/^Human picks · 1 ·/.test(t)),'the favorited candidate must be the sole Human picks member: '+JSON.stringify(rowState.funnel));
 rowB2.checks.funnelHumanPicks=true;
 await favBtn.click();
 await page.waitForFunction(()=>[...document.querySelectorAll('.toast-stack .toast')].some(t=>t.textContent.includes('Favorite removed')),null,{timeout:15000});
 rowB2.checks.unfavoriteToast=true;
 assert.equal(await favBtn.getAttribute('aria-pressed'),'false','star must release on toggle off');
 // Toasts auto-dismiss without any further interaction.
 await page.waitForFunction(()=>document.querySelectorAll('.toast-stack .toast').length===0,null,{timeout:15000});
 rowB2.checks.autoDismiss=true;
 assert.deepEqual(rowB2.errors,[],'page errors: '+rowB2.errors.join(' | '));
 rowB2.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowB2.status='FAIL';rowB2.error=String(e);}
receipt.rows.push(rowB2);

// ---------- Row C: transport progress + verb/speed legibility ----------
const rowC={id:'mosaic-transport-clarity',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await mosaicPage(ctx,'mosaic');page.on('pageerror',e=>rowC.errors.push(String(e)));
 // Point-of-use explanations for the two step verbs, Hold vs Pause,
 // and the two speed systems.
 rowC.checks.titles=await page.evaluate(()=>{
   const q=s=>document.querySelector(s);
   return {
     next:q('.transport-next')?.title??null,
     hold:[...document.querySelectorAll('.advance-strip button')].find(b=>b.textContent==='Hold')?.title??null,
     advance:[...document.querySelectorAll('.advance-strip button')].find(b=>b.textContent==='Advance now')?.title??null,
     reviewSpeed:q('.review-speed')?.title??null,
     stageInterval:q('.stage-interval')?.title??null,
     pace:q('.controls select[aria-label="Preview quality"]')?.title??null
   };
 });
 assert.ok(rowC.checks.titles.next?.includes('available while paused'),'Next must explain its state: '+rowC.checks.titles.next);
 assert.ok(rowC.checks.titles.hold?.includes('same as Pause'),'Hold must name its relationship to Pause: '+rowC.checks.titles.hold);
 assert.ok(rowC.checks.titles.advance?.includes('while playing'),'Advance now must name its state: '+rowC.checks.titles.advance);
 assert.ok(rowC.checks.titles.reviewSpeed?.includes('each generation stays'),'Review speed must say what it governs: '+rowC.checks.titles.reviewSpeed);
 assert.ok(rowC.checks.titles.stageInterval?.includes('does not change the generation review speed'),'Stage interval must say what it is not: '+rowC.checks.titles.stageInterval);
 assert.ok(rowC.checks.titles.pace?.includes('does not change the review speed'),'Preview quality must be separated from review speed: '+rowC.checks.titles.pace);
 // Progress: visible within 1s of pressing Play; once the countdown
 // phase arms (status carries the countdown hook) the value advances.
 const gen0=await page.evaluate(()=>document.querySelector('.gallery-title .small')?.textContent);
 await page.locator('.playback-toggle').click();
 await page.waitForSelector('.advance-progress',{timeout:1000});
 rowC.checks.progressWithin1s=true;
 await page.waitForSelector('.advance-status[data-countdown="true"]',{timeout:30000});
 const v0=await page.evaluate(()=>Number(document.querySelector('.advance-progress').getAttribute('aria-valuenow')));
 await page.waitForTimeout(1600);
 const v1=await page.evaluate(()=>Number(document.querySelector('.advance-progress').getAttribute('aria-valuenow')));
 rowC.checks.progressValues=[v0,v1];
 assert.ok(v1>v0,'countdown progress must advance, got '+v0+' -> '+v1);
 // At the fastest review speed the generation actually advances and
 // the countdown state is reached (status carries the countdown hook).
 await page.evaluate(()=>{const s=document.querySelector('.review-speed input[type=range]');s.value='59';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.waitForFunction(g=>document.querySelector('.gallery-title .small')?.textContent!==g,gen0,{timeout:60000});
 rowC.checks.generationAdvanced=true;
 assert.deepEqual(rowC.errors,[],'page errors: '+rowC.errors.join(' | '));
 rowC.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowC.status='FAIL';rowC.error=String(e);}
receipt.rows.push(rowC);

// ---------- Row D: render-then-swap (no bare grey grid) ----------
const rowD={id:'mosaic-render-then-swap',status:'NOT_RUN',errors:[],checks:{samples:0,unlabelled:0,withPrev:0,withNote:0}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await mosaicPage(ctx,'mosaic');page.on('pageerror',e=>rowD.errors.push(String(e)));
 await page.evaluate(()=>{const s=document.querySelector('.review-speed input[type=range]');s.value='59';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('.playback-toggle').click();
 const deadline=Date.now()+30000;
 while(Date.now()<deadline){
   const sample=await page.evaluate(()=>[...document.querySelectorAll('.grid .card')].map(card=>({
     state:card.dataset.renderState,
     note:!!card.querySelector('.rendering-note'),
     prev:card.dataset.prevShown==='true'
   })));
   rowD.checks.samples++;
   for(const c of sample){
     if(c.state!=='ready'){
       if(c.prev)rowD.checks.withPrev++;
       else if(c.note)rowD.checks.withNote++;
       else rowD.checks.unlabelled++;
     }
   }
   if(rowD.checks.withPrev>0&&rowD.checks.samples>6)break;
   await page.waitForTimeout(150);
 }
 assert.ok(rowD.checks.samples>6,'too few samples: '+rowD.checks.samples);
 assert.equal(rowD.checks.unlabelled,0,'cards appeared as bare unlabelled grey boxes');
 assert.ok(rowD.checks.withPrev>0,'render-then-swap never observed (previous image under the label)');
 assert.deepEqual(rowD.errors,[],'page errors: '+rowD.errors.join(' | '));
 rowD.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowD.status='FAIL';rowD.error=String(e);}
receipt.rows.push(rowD);

// ---------- Rows E+F+H: focus restore, modal caption, Legacy captions ----------
const rowEFH={id:'mosaic-focus-caption-legacy',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await mosaicPage(ctx,'mosaic');page.on('pageerror',e=>rowEFH.errors.push(String(e)));
 // F: modal caption equals the card caption; id is secondary.
 const cardCaption=await page.locator('.grid .card .atelier-caption').first().textContent();
 await page.locator('.grid .card canvas').first().click();
 await page.waitForSelector('.modal',{timeout:15000});
 await page.waitForTimeout(300);
 const modalCaption=await page.locator('.modal .focus-caption').textContent();
 rowEFH.checks.captions={card:cardCaption,modal:modalCaption};
 assert.equal(modalCaption,cardCaption,'modal title must be the human caption from the card');
 const modalId=await page.locator('.modal .modalHead .small').textContent();
 assert.ok(/^g\d+-c\d+$/.test(modalId.trim()),'candidate id must remain as secondary text, got: '+modalId);
 rowEFH.checks.modalCaption=true;
 await page.keyboard.press('Escape');
 await page.waitForTimeout(500);
 // E: focus returns to the candidate marker, by candidate id.
 const marker=page.locator('.evolution-lenses svg [data-candidate-id][role="button"]').first();
 const cid=await marker.getAttribute('data-candidate-id');
 await marker.focus();
 await page.keyboard.press('Enter');
 await page.waitForSelector('.modal',{timeout:15000});
 await page.waitForTimeout(300);
 await page.keyboard.press('Escape');
 await page.waitForTimeout(800);
 const active=await page.evaluate(()=>{const a=document.activeElement;return {tag:a?.tagName,cid:a?.getAttribute?.('data-candidate-id')};});
 rowEFH.checks.focusAfterEscape=active;
 assert.equal(active.cid,cid,'focus must restore to the candidate marker by id, got: '+JSON.stringify(active));
 rowEFH.checks.focusRestore=true;
 await page.close();
 // H: Legacy captions — generation + state; gen 0 = random seed generation.
 const legacy=await mosaicPage(ctx,'mosaic-legacy');
 const legacyCaptions=await legacy.evaluate(()=>[...document.querySelectorAll('.grid .card .atelier-caption')].map(n=>n.textContent));
 rowEFH.checks.legacyCaptionSample=legacyCaptions.slice(0,3);
 assert.ok(legacyCaptions.length>=16,'legacy cards must all carry captions, got '+legacyCaptions.length);
 assert.ok(legacyCaptions.every(t=>t.includes('Generation 0 · random seed generation')),'gen 0 must be labelled as the random seed generation: '+legacyCaptions[0]);
 assert.deepEqual(rowEFH.errors,[],'page errors: '+rowEFH.errors.join(' | '));
 rowEFH.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowEFH.status='FAIL';rowEFH.error=String(e);}
receipt.rows.push(rowEFH);

// ---------- Row G1: phone chrome compaction, all variants ----------
const rowG1={id:'mosaic-phone-chrome',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:390,height:844});
 for(const v of ['mosaic-craft','mosaic-motifs','mosaic-emblems','mosaic','mosaic-legacy']){
   const page=await mosaicPage(ctx,v);page.on('pageerror',e=>rowG1.errors.push(v+': '+String(e)));
   const m=await page.evaluate(()=>{const g=document.querySelector('.grid');const top=g.getBoundingClientRect().top;return {top:Math.round(top),pct:+(top/innerHeight*100).toFixed(1)};});
   rowG1.checks[v]=m;
   assert.ok(m.top<=338,'grid must start at or above 40% of 844px on '+v+', got '+m.top+'px ('+m.pct+'%)');
   // The secondary controls are one disclosure away, not removed.
   const paceVisibleBefore=await page.locator('.controls select[aria-label="Preview quality"]').isVisible();
   assert.equal(paceVisibleBefore,false,'secondary controls must start collapsed on phone ('+v+')');
   await page.locator('.session-more-toggle').click();
   await page.waitForTimeout(300);
   assert.equal(await page.locator('.controls select[aria-label="Preview quality"]').isVisible(),true,'More controls must reveal the secondary set on '+v);
   await page.close();
 }
 assert.deepEqual(rowG1.errors,[],'page errors: '+rowG1.errors.join(' | '));
 rowG1.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowG1.status='FAIL';rowG1.error=String(e);}
receipt.rows.push(rowG1);

// ---------- Row J: transport jitter regression (audit method) ----------
const rowJ={id:'mosaic-transport-jitter',status:'NOT_RUN',errors:[],checks:{}};
try{
 const {browser,ctx}=await launch({width:1280,height:800});
 const page=await mosaicPage(ctx,'mosaic');page.on('pageerror',e=>rowJ.errors.push(String(e)));
 await page.evaluate(()=>{const s=document.querySelector('.review-speed input[type=range]');s.value='59';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('.playback-toggle').click();
 const xs={next:new Set(),more:new Set(),hold:new Set()};
 const deadline=Date.now()+9000;
 while(Date.now()<deadline){
   const pos=await page.evaluate(()=>{
     const x=s=>{const e=document.querySelector(s);return e?Math.round(e.getBoundingClientRect().x*10)/10:null;};
     const hold=[...document.querySelectorAll('.advance-strip button')].find(b=>b.textContent==='Hold');
     return {next:x('.transport-next'),more:x('.session-more-toggle'),hold:hold?Math.round(hold.getBoundingClientRect().x*10)/10:null};
   });
   if(pos.next!==null)xs.next.add(pos.next);
   if(pos.more!==null)xs.more.add(pos.more);
   if(pos.hold!==null)xs.hold.add(pos.hold);
   await page.waitForTimeout(200);
 }
 rowJ.checks.spread={next:[...xs.next],more:[...xs.more],hold:[...xs.hold]};
 assert.equal(xs.next.size,1,'Next button moved during play: '+[...xs.next].join(','));
 assert.equal(xs.more.size,1,'More-controls toggle moved during play: '+[...xs.more].join(','));
 assert.equal(xs.hold.size,1,'Hold button moved during play: '+[...xs.hold].join(','));
 assert.deepEqual(rowJ.errors,[],'page errors: '+rowJ.errors.join(' | '));
 rowJ.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowJ.status='FAIL';rowJ.error=String(e);}
receipt.rows.push(rowJ);

receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,error:r.error??undefined})),null,2));
// The two static servers keep the event loop alive; exit explicitly.
process.exit(receipt.status==='PASS_MEASUREMENT_ONLY'?0:1);
