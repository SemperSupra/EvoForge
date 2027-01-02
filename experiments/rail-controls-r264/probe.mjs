// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// R264 rail-controls probe (EvoForge-private #33 comment 7945854305;
// owner directions 2026-12-22): proves the two rail-controls changes
// observably against the patched paired-dist ALife —
//   Row A (desktop Play, WebGL2/CPU backend): the spawn split button.
//     The caret beside #spawn-aim opens a species menu at the point
//     of use; items mirror the #spawn-species options exactly;
//     Escape/arrows/Home/End behave; choosing an item sets the panel
//     select (and vice versa — two-way sync, incl. the Swarm Worms
//     programmatic path); the arm status names the species, and the
//     while-armed restatement runs on the same change event a menu
//     choice dispatches (arming hides the panel by design, for every
//     tool, so the menu is a pre-arm control); click-outside closes.
//   Row B (desktop Play): the meteor chip is the cancel. Armed via
//     RPC with the strike panel closed, the whole chip is one
//     enabled button labelled "… ticks to descent · tap to cancel";
//     clicking it cancels (pending cleared, chip hides, status
//     confirms). The strike panel's Cancel remains a second working
//     path. The descent state (chip disabled, "too late to cancel")
//     is source-asserted — the 24-tick descent window is not
//     captured live, as in the R263 probe.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const root=process.cwd(),out=resolve('rail-controls-r264-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash');
// Source assertions for the carriers.
for(const frag of ['id="spawn-split"','id="spawn-species-caret"','id="spawn-species-menu"','spawn-species-option','menuitemradio','function chooseSpawnSpecies(','data-testid="meteor-chip"','tap to cancel',"Meteor descending · too late to cancel';chip.disabled=true","strikeEl('meteor-chip').onclick=()=>cancelStrike();"])assert.ok(html.includes(frag),'missing fragment: '+frag);
assert.ok(!html.includes('id="meteor-cancel"'),'retired meteor-cancel element present');
assert.ok(!html.includes("strikeEl('meteor-cancel')"),'retired meteor-cancel wiring present');
assert.ok(!html.includes('change species in the spawn panel'),'stale D-01 panel wording present');
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,scope:'R264 rail controls: spawn split button (species menu at the point of use, two-way sync with the panel select) + meteor countdown chip as the single tap-to-cancel target (panel Cancel kept as second path); synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const toolStatus=page=>page.locator('#tool-status').textContent();
const startDesktop=async page=>{
 await page.goto(server.base+'experiences/alife/index.html?mode=play&backend=webgl2');
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const s=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(s.phase,'error','world failed to start');
};
const openSpawnPanel=async page=>{
 await page.locator('#cam-interact').click();
 await page.evaluate(()=>{for(const id of ['world-control-panel','spawn-settings']){const d=document.getElementById(id);if(d&&d.tagName==='DETAILS')d.open=true;}});
};

// ---------- Row A: spawn split button ----------
const rowA={id:'spawn-split-button',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowA.errors.push(String(e)));page.setDefaultTimeout(30000);
 await startDesktop(page);
 await openSpawnPanel(page);
 const ev=expr=>page.evaluate(expr);
 // Menu is built from the select's own options (single source).
 const parity=await ev(()=>{const sel=document.getElementById('spawn-species');const items=[...document.getElementById('spawn-species-menu').children];return items.length===sel.options.length&&items.every((b,i)=>b.dataset.name===sel.options[i].textContent.trim()&&String(b.dataset.value)===String(sel.options[i].value));});
 assert.equal(parity,true,'menu items do not mirror the #spawn-species options');
 rowA.checks.menuMirrorsSelectOptions=true;
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').children.length),6,'menu must list six species');
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),true,'menu must start hidden');
 assert.equal(await page.locator('#spawn-species-caret').getAttribute('aria-expanded'),'false');
 assert.ok((await page.locator('#spawn-species-caret').getAttribute('aria-label')).includes('Swarm Worms'),'caret label must name the current species');
 const caretBox=await ev(()=>{const r=document.getElementById('spawn-species-caret').getBoundingClientRect();return {w:r.width,h:r.height};});
 assert.ok(caretBox.w>=44&&caretBox.h>=44,'caret target must be >=44px, got '+JSON.stringify(caretBox));
 rowA.checks.caretTarget=caretBox;
 // Open: focus lands on the checked item; arrows/Home/End move.
 await page.locator('#spawn-species-caret').click();
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),false,'menu did not open');
 assert.equal(await page.locator('#spawn-species-caret').getAttribute('aria-expanded'),'true');
 const focusName=()=>ev(()=>document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.name:null);
 assert.equal(await focusName(),'Swarm Worms','focus must start on the current species');
 const itemBox=await ev(()=>{const r=document.getElementById('spawn-species-menu').children[0].getBoundingClientRect();return {h:r.height};});
 assert.ok(itemBox.h>=44,'menu items must be >=44px tall, got '+itemBox.h);
 rowA.checks.itemTarget=itemBox;
 await page.keyboard.press('ArrowDown');assert.equal(await focusName(),'Bramble Urchins');
 await page.keyboard.press('ArrowDown');assert.equal(await focusName(),'Wall Centipedes');
 await page.keyboard.press('ArrowUp');assert.equal(await focusName(),'Bramble Urchins');
 await page.keyboard.press('End');assert.equal(await focusName(),'Lantern-Jellies');
 await page.keyboard.press('Home');assert.equal(await focusName(),'Swarm Worms');
 rowA.checks.keyboardNavigation=true;
 // Escape closes and returns focus to the caret.
 await page.keyboard.press('Escape');
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),true,'Escape must close the menu');
 assert.equal(await ev(()=>document.activeElement.id),'spawn-species-caret','Escape must return focus to the caret');
 assert.equal(await page.locator('#spawn-species-caret').getAttribute('aria-expanded'),'false');
 rowA.checks.escapeClosesAndRefocuses=true;
 // Choose from the menu: the panel select, the checked item and the
 // caret label all follow.
 await page.locator('#spawn-species-caret').click();
 await page.locator('#spawn-species-menu [data-value="2"]').click();
 assert.equal(await ev(()=>document.getElementById('spawn-species').value),'2','menu choice must set the panel select');
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),true,'menu must close after choosing');
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').children[2].getAttribute('aria-checked')),'true');
 assert.ok((await page.locator('#spawn-species-caret').getAttribute('aria-label')).includes('Wall Centipedes'),'caret label must follow the menu choice');
 assert.equal(await ev(()=>document.activeElement.id),'spawn-species-caret','choosing must return focus to the caret');
 rowA.checks.menuChoiceSetsSelect=true;
 // Panel -> control sync: changing the select reflects on the menu.
 await page.selectOption('#spawn-species','0');
 assert.ok((await page.locator('#spawn-species-caret').getAttribute('aria-label')).includes('Swarm Worms'),'caret label must follow the panel select');
 await page.locator('#spawn-species-caret').click();
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').children[0].getAttribute('aria-checked')),'true','checked item must follow the panel select');
 rowA.checks.panelSelectReflectsOnControl=true;
 // Click-outside closes: a mouse click far from the panel (the open
 // menu legitimately overlays the sections below the button, so the
 // outside point is chosen clear of it).
 await page.mouse.click(120,700);
 assert.equal(await ev(()=>document.getElementById('spawn-species-menu').hidden),true,'click-outside must close the menu');
 rowA.checks.clickOutsideCloses=true;
 // Arm from the main button: status names the species and points at
 // the dropdown. Arming hides the panel by design (every tool does —
 // the terrain must be visible), so the while-armed restatement is
 // exercised at handler level via the select's change event, the
 // same path a menu choice takes (menu choices dispatch exactly
 // this event; the menu itself is a pre-arm control).
 await page.locator('#spawn-aim').click();
 let st=await toolStatus(page);rowA.checks.armStatus=st;
 assert.ok(st.includes('Spawn · Swarm Worms')&&st.includes('▾ beside Place spawn'),'arm status wrong: '+st);
 await ev(()=>{const sel=document.getElementById('spawn-species');sel.value='3';sel.dispatchEvent(new Event('change'));});
 st=await toolStatus(page);rowA.checks.armRestatesOnChange=st;
 assert.ok(st.includes('Spawn · Slime Amoebas'),'arm status must follow the selection change, got: '+st);
 rowA.checks.armFollowsSelectionChange=true;
 // Programmatic path (Swarm Worms rail button) reflects too.
 await ev(()=>{const sel=document.getElementById('spawn-species');sel.value='4';sel.dispatchEvent(new Event('change'));});
 await page.locator('#direct-worms').click();
 assert.equal(await ev(()=>document.getElementById('spawn-species').value),'0','worms button must fix species 0');
 assert.ok((await page.locator('#spawn-species-caret').getAttribute('aria-label')).includes('Swarm Worms'),'caret label must follow the worms path');
 st=await toolStatus(page);
 assert.ok(st.includes('Swarm Worms · species fixed'),'worms status regressed: '+st);
 rowA.checks.wormsPathSyncs=true;
 assert.deepEqual(rowA.errors,[],'page errors: '+rowA.errors.join(' | '));
 rowA.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowA.status='FAIL';rowA.error=String(e);}
receipt.rows.push(rowA);

// ---------- Row B: the chip is the cancel ----------
const rowB={id:'meteor-chip-cancel',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowB.errors.push(String(e)));page.setDefaultTimeout(30000);
 const rpc=expr=>page.evaluate(expr);
 await startDesktop(page);
 if(await page.locator('#strike-panel').isVisible())await page.locator('#cam-interact').click();
 assert.equal(await page.locator('#strike-panel').isHidden(),true,'panel must be closed for the chip check');
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 await page.waitForFunction(()=>{const c=document.getElementById('meteor-chip');return c&&!c.hidden;},null,{timeout:30000});
 const chipText=await page.locator('#meteor-chip-text').textContent();rowB.checks.chipCountdown=chipText;
 assert.ok(/Meteor · \d+ ticks to descent · tap to cancel/.test(chipText),'chip label must name the tap-to-cancel affordance: '+chipText);
 assert.equal(await rpc(()=>document.getElementById('meteor-chip').tagName),'BUTTON','the chip itself must be the button');
 assert.equal(await page.locator('#meteor-chip').isEnabled(),true,'chip must be enabled in countdown');
 const chipBox=await rpc(()=>{const r=document.getElementById('meteor-chip').getBoundingClientRect();return {w:r.width,h:r.height};});
 assert.ok(chipBox.h>=44,'chip target must be >=44px tall, got '+JSON.stringify(chipBox));
 rowB.checks.chipTarget=chipBox;
 // One tap anywhere on the chip cancels.
 await page.locator('#meteor-chip').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().interventions.pending===null,null,{timeout:30000});
 assert.equal(await rpc(()=>document.getElementById('meteor-chip').hidden),true,'chip must hide after cancel');
 const st=await toolStatus(page);rowB.checks.afterChipCancel=st;
 assert.ok(st.includes('Meteor cancelled'),'cancel feedback wrong: '+st);
 rowB.checks.chipClickCancels=true;
 // The panel Cancel remains a second working path.
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 await page.waitForFunction(()=>{const c=document.getElementById('meteor-chip');return c&&!c.hidden;},null,{timeout:30000});
 await page.locator('#cam-interact').click();
 assert.equal(await page.locator('#strike-panel').isVisible(),true,'panel must open for the second-path check');
 await page.locator('#strike-cancel').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().interventions.pending===null,null,{timeout:30000});
 rowB.checks.panelCancelStillWorks=true;
 assert.deepEqual(rowB.errors,[],'page errors: '+rowB.errors.join(' | '));
 rowB.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowB.status='FAIL';rowB.error=String(e);}
receipt.rows.push(rowB);

receipt.status=(rowA.status==='PASS_MEASUREMENT_ONLY'&&rowB.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,checks:r.checks,error:r.error||undefined})),null,2));
await server.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
