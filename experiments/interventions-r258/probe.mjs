// R258 interventions probe (EvoForge-private #32): exercises each interactive
// element's arm -> apply -> refuse paths in headless Chromium against the
// patched paired-dist ALife and asserts the VISIBLE feedback for each, plus a
// node-vm unit pass over the extracted interventionModel (guard alignment,
// cooldown wording, cancel semantics) and source assertions for the
// clock-drift hardening. Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';import vm from 'node:vm';
const root=process.cwd(),out=resolve('interventions-r258-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'7705a0bac02007a0d0a38eab01bffed7cbe407e88dbb3f31198ee1bd12a16192','patched ALife hash');
// Part 1 — model unit checks (extracted verbatim from the patched bytes).
const modelSrc=html.split('const interventionModel=')[1].split('let strikeWorld=')[0];
const model=vm.runInNewContext('const interventionModel='+modelSrc+'\n;interventionModel');
let unit=0;
{const w=model.createWorld({mode:'play',radius:10});
 // Guard alignment (#32 D4): a footprint ending at radius-.1 must now refuse in
 // the model exactly as admitStrike refuses it; radius-.3 must arm.
 assert.throws(()=>model.armMeteor(w,7.6,0,{}),/Target footprint must fit/);unit++;
 model.armMeteor(w,7.4,0,{});assert.equal(w.pending.phase,'countdown');unit++;
 // Retarget during countdown keeps the id and restarts the countdown.
 const id=w.pending.id;model.armMeteor(w,5,0,{});assert.equal(w.pending.id,id);unit++;
 // Cancel in countdown works; after descent it does not.
 assert.equal(model.cancelMeteor(w),true);unit++;
 model.armMeteor(w,5,0,{});model.advance(w,90);assert.equal(w.pending.phase,'descent');
 assert.equal(model.cancelMeteor(w),false);unit++;
 model.advance(w,24);assert.equal(w.pending,null);assert.equal(w.craters.length,1);unit++;
 // Lightning cooldown refusal names the remaining ticks (#32 D5).
 model.lightning(w,0,0);assert.throws(()=>model.lightning(w,0,0),/Lightning cooling down · 12 ticks remaining/);unit++;
 model.advance(w,5);assert.throws(()=>model.lightning(w,0,0),/7 ticks remaining/);unit++;
 model.advance(w,7);model.lightning(w,0,0);unit++;}
// Part 1b — source assertions for the drift hardening + new UI carriers.
assert.ok(!html.includes("throw Error('Intervention clock drift')"),'drift throw still present');
assert.ok(html.includes('interventionDrift=true'),'drift flag set missing');
assert.ok(html.includes('INTERVENTIONS PAUSED: clock drift'),'drift log missing');
assert.ok(html.includes('id="direct-worms"'),'worms button missing');
assert.ok(html.includes('id="surprise-status"'),'surprise status missing');
assert.ok(html.includes('Swarm Worms · species fixed'),'worms arming feedback missing');
// Part 2 — browser behaviour (play mode, full surface).
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,scope:'R258 interventions: worms button, visible refusals, surprise legibility, cooldown wording, cancel-after-descent, drift-hardening source assertions; synthetic only',unit,rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const row={id:'play-interventions',status:'NOT_RUN',errors:[],checks:{}};
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(server.base+'experiences/alife/index.html?mode=play&sceneLab=1&backend=webgl2');
 await page.locator('#mobile-start').waitFor({state:'visible'});
 const checkBtn=page.locator('#mobile-check-graphics');if(await checkBtn.isVisible().catch(()=>false)){await checkBtn.click();}
 await page.waitForFunction(()=>!document.getElementById('mobile-start-button').disabled,null,{timeout:90000});
 await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const rpc=expr=>page.evaluate(expr);
 const toolStatus=()=>page.locator('#tool-status').textContent();
 const interventions=()=>rpc(()=>window.__ARENA_RPC__.getState().interventions);
 // Worms: dedicate button arms with species fixed, even if the panel select says otherwise.
 await rpc(()=>{document.getElementById('spawn-species').value='3';});
 await page.locator('#direct-worms').click();
 row.checks.wormsArm=await toolStatus();assert.ok(row.checks.wormsArm.includes('Swarm Worms')&&row.checks.wormsArm.includes('species fixed'),row.checks.wormsArm);
 assert.equal(await page.locator('#direct-worms').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#direct-spawn').getAttribute('aria-pressed'),'false');
 await rpc(()=>{document.getElementById('strike-x').value='5';document.getElementById('strike-z').value='3.6';document.getElementById('strike-place').click();});
 const spawns=await rpc(()=>window.__ARENA_RPC__.getWorldControls().settings.spawns);
 assert.equal(spawns[0].enabled,true,'worms anchor not enabled');assert.equal(spawns[3].enabled,false,'species leaked from panel select');row.checks.wormsFixedSpecies=true;
 // Generic spawn unchanged: plant button follows the panel select.
 await rpc(()=>{document.getElementById('spawn-species').value='2';});
 await page.locator('#direct-spawn').click();
 await rpc(()=>{document.getElementById('strike-x').value='-1.9';document.getElementById('strike-z').value='-5.9';document.getElementById('strike-place').click();});
 const spawns2=await rpc(()=>window.__ARENA_RPC__.getWorldControls().settings.spawns);
 assert.equal(spawns2[2].enabled,true,'generic spawn anchor not enabled');row.checks.genericSpawn=true;
 // Meteor arm + coordinate apply: confirmation lands in the visible tool status.
 await page.locator('#direct-meteor').click();assert.ok((await toolStatus()).includes('Meteor armed'));
 await rpc(()=>{document.getElementById('strike-x').value='3';document.getElementById('strike-z').value='0';document.getElementById('strike-place').click();});
 let inv=await interventions();assert.equal(inv.pending?.phase,'countdown');
 row.checks.meteorConfirm=await toolStatus();assert.ok(row.checks.meteorConfirm.includes('Cancel or retarget'),row.checks.meteorConfirm);
 // Cancel during countdown: visible confirmation.
 await rpc(()=>document.getElementById('strike-cancel').click());inv=await interventions();assert.equal(inv.pending,null);
 row.checks.cancelConfirm=await toolStatus();assert.ok(row.checks.cancelConfirm.includes('Meteor cancelled'),row.checks.cancelConfirm);
 // Surprise-meteor honesty (#32 D1): pending -> ok:false; clear -> ok:true.
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 const refused=await rpc(()=>window.__ARENA_RPC__.triggerSurprise('meteor'));
 assert.deepEqual([refused.ok,refused.reason],[false,'meteor-pending'],JSON.stringify(refused));row.checks.surpriseMeteorRefused=true;
 await rpc(()=>window.__ARENA_RPC__.cancelMeteor());
 const fired=await rpc(()=>window.__ARENA_RPC__.triggerSurprise('meteor'));
 assert.equal(fired.ok,true);inv=await interventions();assert.equal(inv.pending?.phase,'countdown');row.checks.surpriseMeteorFired=true;
 // Cancel after descent: refused with the too-late reason, visible in tool status.
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().interventions.pending?.phase==='descent',null,{timeout:120000,polling:250});
 const cancelResult=await rpc(()=>window.__ARENA_RPC__.cancelMeteor());assert.equal(cancelResult,false);
 row.checks.cancelDescent=await toolStatus();assert.ok(row.checks.cancelDescent.includes('too late to cancel'),row.checks.cancelDescent);
 inv=await interventions();assert.equal(inv.pending?.phase,'descent');
 // Lightning cooldown: refusal names remaining ticks; panel status counts down.
 await rpc(()=>window.__ARENA_RPC__.lightning(2,2));
 const coolMsg=await rpc(()=>{try{window.__ARENA_RPC__.lightning(2,2);return 'NO-THROW';}catch(e){return String(e.message||e);}});
 assert.match(coolMsg,/Lightning cooling down · \d+ ticks remaining/,coolMsg);row.checks.cooldownMessage=coolMsg;
 const strikeStatusText=await page.locator('#strike-status').textContent();
 assert.match(strikeStatusText,/Lightning ready in \d+ ticks/,strikeStatusText);row.checks.cooldownStatus=strikeStatusText;
 // Surprise legibility: active named, pressed state follows, supersede replaces.
 await rpc(()=>{document.getElementById('world-interventions').open=true;document.getElementById('surp-bloom').click();});
 let sStatus=await page.locator('#surprise-status').textContent();
 assert.ok(sStatus.includes('Solar Flora Bloom')&&sStatus.includes('persists'),sStatus);
 assert.equal(await page.locator('#surp-bloom').getAttribute('aria-pressed'),'true');
 await rpc(()=>document.getElementById('surp-drought').click());
 sStatus=await page.locator('#surprise-status').textContent();
 assert.ok(sStatus.includes('Drought & Low Tide'),sStatus);
 assert.equal(await page.locator('#surp-bloom').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#surp-drought').getAttribute('aria-pressed'),'true');
 row.checks.surpriseLegibility=true;
 assert.deepEqual(row.errors,[]);row.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();
}catch(e){row.status='FAIL';row.error=String(e);}
finally{receipt.rows.push(row);receipt.status=row.status==='PASS_MEASUREMENT_ONLY'?'PASS_DIAGNOSTIC':'FAIL';await save();await browser.close();await server.close();}
console.log(JSON.stringify({unit,row:{status:row.status,error:row.error,checks:row.checks,errors:row.errors}},null,2));
assert.equal(receipt.status,'PASS_DIAGNOSTIC');
