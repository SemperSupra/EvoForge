// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r263, 2026-12-22): probe hash assert re-pointed exact-hash to the r263 output 19b8b7df… (chain …follow-centroid then coverage-fixes D-01..D-04 + CR-1, EvoForge-private #33); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r261, 2026-12-22): probe hash assert re-pointed exact-hash to the integrated r258+r259+r260 ALife output 5a47c128… (chain WP-D then WP-E); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r262, 2026-12-22): probe hash assert re-pointed exact-hash to the r262 output 086d065c… (chain …WP-E then follow-centroid); assertions otherwise unchanged.
// R260 RPC contract probe (WP-E, EvoForge-private #30, F-10): asserts the
// additive DX contract against the patched paired-dist ALife in headless
// Chromium — (1) failing RPC calls surface errors carrying a stable `code`
// and a `remediation`; (2) getCapabilities exposes the rpcContract version
// alongside the pre-existing graphics fields; (3) the stable data-testid
// hooks exist on the primary journey controls; (4) regression: previously
// working RPC calls still succeed with unchanged shapes (incl. the
// evoforge.creature-focus.v1 schema string) and R258 surface spot-checks
// (worms button, surprise-meteor honesty). Synthetic evidence only.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const root=process.cwd(),out=resolve('rpc-contract-r260-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash');
// Part 1 — source assertions on the patched bytes.
const HOOKS=['world-start','check-graphics','pause','lite-pause','night-toggle','creature-focus-select','creature-focus-home','tool-navigate','tool-beacon','tool-spawn','tool-worms','tool-lightning','tool-meteor','tool-stop','strike-meteor','strike-lightning','strike-cancel','strike-place'];
for(const h of HOOKS)assert.ok(html.includes('data-testid="'+h+'"'),'hook missing: '+h);
assert.ok(html.includes("schema:'evoforge.arena-rpc.v1',version:1"),'rpcContract literal missing');
assert.ok(html.includes("schema:'evoforge.creature-focus.v1'"),'focus schema string changed');
assert.ok(html.includes('RPC_ERROR_TABLE'),'error table missing');
assert.ok(html.includes("rpcWrapped.getCapabilities"),'getCapabilities wrapper missing');
// Part 2 — browser behaviour.
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,scope:'R260 RPC contract: structured error codes + remediation, rpcContract in getCapabilities, data-testid hooks, regression shapes; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const grab=async(page,expr)=>page.evaluate(expr);
const errOf=async(page,expr)=>page.evaluate(`(()=>{try{${expr};return {threw:false};}catch(e){return {threw:true,code:e.code||null,remediation:e.remediation||null,message:String(e.message||e)};}})()`);
// --- Row A: play mode (full surface) ---
const rowA={id:'play-rpc-contract',status:'NOT_RUN',errors:[],checks:{}};
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowA.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(server.base+'experiences/alife/index.html?mode=play&sceneLab=1&backend=webgl2');
 await page.locator('#mobile-start').waitFor({state:'visible'});
 // Hooks present in the DOM before start (start dialog + rail + strike panel).
 for(const h of ['world-start','tool-meteor','tool-worms','tool-spawn','strike-meteor','strike-cancel','pause'])assert.ok(await page.locator('[data-testid="'+h+'"]').count()===1,'hook not in DOM: '+h);
 rowA.checks.hooksPlay=true;
 const checkBtn=page.locator('#mobile-check-graphics');if(await checkBtn.isVisible().catch(()=>false)){await checkBtn.click();}
 await page.waitForFunction(()=>!document.getElementById('mobile-start-button').disabled,null,{timeout:90000});
 await page.locator('[data-testid="world-start"]').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 // Contract version + pre-existing capability fields preserved.
 const caps=await grab(page,()=>window.__ARENA_RPC__.getCapabilities());
 assert.deepEqual(caps.rpcContract,{schema:'evoforge.arena-rpc.v1',version:1});assert.equal(caps.schema,1);assert.ok(caps.webgpu&&caps.webgl2,'graphics fields lost');
 rowA.checks.rpcContract=true;
 // Regression shapes.
 const st=await grab(page,()=>window.__ARENA_RPC__.getState());assert.ok('tick' in st&&'interventions' in st,'getState shape changed');
 const wc=await grab(page,()=>window.__ARENA_RPC__.getWorldControls());assert.ok(wc&&typeof wc==='object');
 const bloom=await grab(page,()=>window.__ARENA_RPC__.triggerSurprise('bloom'));assert.deepEqual([bloom.ok,bloom.surprise],[true,'bloom']);
 rowA.checks.regressionShapes=true;
 // Failing calls carry code + remediation.
 const target=await errOf(page,`window.__ARENA_RPC__.armMeteor(100,100)`);assert.equal(target.code,'TARGET_REFUSED',JSON.stringify(target));assert.ok(target.remediation.length>10);
 rowA.checks.targetRefused=target;
 const focus=await errOf(page,`window.__ARENA_RPC__.setCreatureFocus({epoch:0,slot:0,birthTick:0})`);assert.equal(focus.code,'FOCUS_UNAVAILABLE',JSON.stringify(focus));
 rowA.checks.focusUnavailable=focus;
 const bogus=await errOf(page,`window.__ARENA_RPC__.triggerSurprise('bogus')`);assert.equal(bogus.code,'INVALID_ARGUMENT',JSON.stringify(bogus));
 rowA.checks.invalidArgument=bogus;
 await grab(page,()=>window.__ARENA_RPC__.lightning(2,2));
 const cool=await errOf(page,`window.__ARENA_RPC__.lightning(2,2)`);assert.equal(cool.code,'LIGHTNING_COOLDOWN',JSON.stringify(cool));assert.match(cool.message,/ticks remaining/);
 rowA.checks.cooldown=cool;
 // R258 regression spot-checks at the new head.
 assert.equal(await page.locator('[data-testid="tool-worms"]').count(),1);
 await grab(page,()=>window.__ARENA_RPC__.armMeteor(3,0));
 const pending=await grab(page,()=>window.__ARENA_RPC__.triggerSurprise('meteor'));assert.deepEqual([pending.ok,pending.reason],[false,'meteor-pending']);
 await grab(page,()=>window.__ARENA_RPC__.cancelMeteor());
 rowA.checks.r258SpotChecks=true;
 assert.deepEqual(rowA.errors,[]);rowA.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();
}catch(e){rowA.status='FAIL';rowA.error=String(e);}
receipt.rows.push(rowA);
// --- Row B: observe-lite (focus contract) ---
const rowB={id:'observe-lite-focus-contract',status:'NOT_RUN',errors:[],checks:{}};
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowB.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en&starter=temperate/balanced/rich');
 await page.locator('#mobile-start').waitFor({state:'visible'});
 await page.locator('#scene-starter').selectOption('temperate/balanced/rich');
 await page.locator('[data-testid="world-start"]').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 await page.waitForFunction(()=>{const f=window.__ARENA_RPC__?.getCreatureFocus?.();return f&&f.available===true;},null,{timeout:60000});
 for(const h of ['night-toggle','creature-focus-select','lite-pause'])assert.ok(await page.locator('[data-testid="'+h+'"]').count()===1,'hook not in DOM: '+h);
 rowB.checks.hooksLite=true;
 const focus0=await grab(page,()=>window.__ARENA_RPC__.getCreatureFocus());
 assert.equal(focus0.schema,'evoforge.creature-focus.v1','focus schema changed');
 const stale=await errOf(page,`window.__ARENA_RPC__.setCreatureFocus({epoch:999999,slot:0,birthTick:1})`);assert.equal(stale.code,'INVALID_FOCUS_IDENTITY',JSON.stringify(stale));assert.ok(stale.remediation.length>10);
 rowB.checks.staleIdentity=stale;
 const ghost=await errOf(page,'window.__ARENA_RPC__.setCreatureFocus({epoch:'+focus0.epoch+',slot:999,birthTick:1})');assert.equal(ghost.code,'CREATURE_NOT_OBSERVED',JSON.stringify(ghost));
 rowB.checks.notObserved=ghost;
 const clear=await grab(page,()=>window.__ARENA_RPC__.setCreatureFocus(null));assert.equal(clear.schema,'evoforge.creature-focus.v1');
 rowB.checks.regressionFocus=true;
 assert.deepEqual(rowB.errors,[]);rowB.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();
}catch(e){rowB.status='FAIL';rowB.error=String(e);}
receipt.rows.push(rowB);
receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_DIAGNOSTIC':'FAIL';await save();await browser.close();await server.close();
console.log(JSON.stringify({rows:receipt.rows.map(r=>({id:r.id,status:r.status,error:r.error,checks:r.checks,errors:r.errors}))},null,2));
assert.equal(receipt.status,'PASS_DIAGNOSTIC');
