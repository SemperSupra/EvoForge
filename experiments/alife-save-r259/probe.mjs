// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r263, 2026-12-22): probe hash assert re-pointed exact-hash to the r263 output 19b8b7df… (chain …follow-centroid then coverage-fixes D-01..D-04 + CR-1, EvoForge-private #33); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r261, 2026-12-22): probe hash assert re-pointed exact-hash to the integrated r258+r259+r260 ALife output 5a47c128… (chain WP-D then WP-E); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r262, 2026-12-22): probe hash assert re-pointed exact-hash to the r262 output 086d065c… (chain …WP-E then follow-centroid); assertions otherwise unchanged.
// R259 ALife save/checkpoint probe (EvoForge-private #30 WP-D): proves the
// honest partial-restore contract against the patched paired-dist ALife —
// a checkpoint is persisted on pause and on page hide; after a reload the
// start dialog offers "Resume last world setup" (with the evolution limit
// stated in the offer); resuming restores seed, knobs, species, world
// controls, intervention terrain and camera, while the ecosystem tick
// restarts (creatures/evolution do NOT carry over — the label's promise).
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const root=process.cwd(),out=resolve('alife-save-r259-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash');
// Source assertions for the checkpoint carriers.
assert.ok(html.includes("evoforge.alife.checkpoint.v1"),'checkpoint key missing');
assert.ok(html.includes('Resume last world setup'),'resume offer missing');
assert.ok(!html.includes('Resume last world\''),'overclaiming label present');
assert.ok(html.includes('evolution does not carry over'),'honest limit missing from offer');
assert.ok(html.includes("saveCheckpoint('pause')"),'pause hook missing');
assert.ok(html.includes("saveCheckpoint('page-hide')"),'page-hide hook missing');
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,scope:'R259 ALife checkpoint: pause/page-hide persistence, resume offer presence/absence, partial-restore fidelity (seed/knobs/controls/craters/camera), ecosystem-restart evidence; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const startWorld=async page=>{
 await page.goto(server.base+'experiences/alife/index.html?mode=play&sceneLab=1&backend=webgl2');
 await page.locator('#mobile-start').waitFor({state:'visible'});
 const checkBtn=page.locator('#mobile-check-graphics');if(await checkBtn.isVisible().catch(()=>false)){await checkBtn.click();}
 await page.waitForFunction(()=>!document.getElementById('mobile-start-button').disabled,null,{timeout:90000});
 await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const s=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(s.phase,'error','world failed to start');
};
const row={id:'alife-checkpoint',status:'NOT_RUN',errors:[],checks:{}};
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.setDefaultTimeout(30000);
 const rpc=expr=>page.evaluate(expr);
 await startWorld(page);
 // Distinctive world setup: a knob, a spawn anchor, a meteor crater.
 await rpc(()=>window.__ARENA_RPC__.setKnobs({ambientTemp:33}));
 await rpc(()=>{const rev=window.__ARENA_RPC__.getWorldControls().settings.revision;return window.__ARENA_RPC__.setWorldControls({expectedRevision:rev,spawn:{species:2,enabled:true,x:5,z:3.6,spread:.5}});});
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().interventions.craters.length>=1,null,{timeout:120000,polling:500});
 const before=await rpc(()=>window.__ARENA_RPC__.getState());
 row.checks.before={tick:before.tick,seed:before.knobs.state.seed,ambientTemp:before.knobs.state.ambientTemp,craters:before.interventions.craters.length,camDist:before.knobs.state.camDist};
 assert.equal(before.knobs.state.ambientTemp,33);
 assert.ok(before.interventions.craters.length>=1,'no crater before save');
 // Pause persists the checkpoint.
 await rpc(()=>window.__ARENA_RPC__.setPaused(true));
 const stored1=await rpc(()=>{const raw=localStorage.getItem('evoforge.alife.checkpoint.v1');return raw?JSON.parse(raw):null;});
 assert.ok(stored1,'checkpoint not written on pause');
 assert.equal(stored1.schema,'evoforge.alife.checkpoint.v1');
 assert.equal(stored1.knobs.ambientTemp,33);
 assert.ok(stored1.interventions.craters.length>=1,'checkpoint lost the crater');
 assert.equal(stored1.seed,before.knobs.state.seed);
 const info=await rpc(()=>window.__ARENA_RPC__.getCheckpoint());
 assert.equal(info.seed,before.knobs.state.seed);assert.ok(info.craters>=1);
 row.checks.savedOnPause={tick:stored1.tick,craters:stored1.interventions.craters.length};
 // Page-hide persists too (synthetic visibility event; handler is the same
 // one pagehide uses).
 await rpc(()=>window.__ARENA_RPC__.setPaused(false));
 await rpc(()=>window.__ARENA_RPC__.setKnobs({ambientTemp:31}));
 await rpc(()=>{Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
 const stored2=await rpc(()=>JSON.parse(localStorage.getItem('evoforge.alife.checkpoint.v1')));
 assert.equal(stored2.knobs.ambientTemp,31,'page-hide checkpoint did not update');
 row.checks.savedOnPageHide=true;
 await rpc(()=>window.__ARENA_RPC__.setKnobs({ambientTemp:33}));
 await rpc(()=>window.__ARENA_RPC__.saveCheckpoint());
 // Reload: the offer appears, honestly labelled.
 await page.reload();
 await page.locator('#mobile-start').waitFor({state:'visible'});
 const resumeBtn=page.locator('#checkpoint-resume');
 await resumeBtn.waitFor({state:'visible',timeout:30000});
 assert.equal(await resumeBtn.textContent(),'Resume last world setup');
 const note=await page.locator('#checkpoint-note').textContent();
 assert.ok(note.includes('evolution does not carry over'),note);
 row.checks.offerAfterReload=true;
 // Resume and verify the partial-restore contract.
 await resumeBtn.click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s&&s.interventions.craters.length>=1&&s.knobs.state.ambientTemp===33;},null,{timeout:180000,polling:250});
 const after=await rpc(()=>window.__ARENA_RPC__.getState());
 row.checks.after={tick:after.tick,seed:after.knobs.state.seed,ambientTemp:after.knobs.state.ambientTemp,craters:after.interventions.craters.length,camDist:after.knobs.state.camDist};
 assert.equal(after.knobs.state.seed,before.knobs.state.seed,'seed not restored');
 assert.equal(after.knobs.state.ambientTemp,33,'knob not restored');
 assert.ok(after.interventions.craters.length>=1,'crater not restored');
 assert.ok(Math.abs(after.knobs.state.camDist-before.knobs.state.camDist)<0.01,'camera not restored');
 assert.ok(after.tick<stored1.tick,'ecosystem did not restart: resumed tick '+after.tick+' vs saved '+stored1.tick);
 const wc=await rpc(()=>window.__ARENA_RPC__.getWorldControls());
 assert.equal(wc.settings.spawns[2].enabled,true,'spawn anchor not restored');
 row.checks.controlsRestored=true;
 assert.deepEqual(row.errors,[],'page errors: '+row.errors.join(' | '));
 row.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();
 // Negative: a fresh profile has no checkpoint and sees no offer.
 const ctx2=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page2=await ctx2.newPage();page2.setDefaultTimeout(30000);
 await page2.goto(server.base+'experiences/alife/index.html?mode=play&sceneLab=1&backend=webgl2');
 await page2.locator('#mobile-start').waitFor({state:'visible'});
 assert.equal(await page2.locator('#checkpoint-resume').count(),0,'offer shown without a checkpoint');
 row.checks.noOfferWithoutCheckpoint=true;
 await ctx2.close();
}catch(e){row.status='FAIL';row.error=String(e);}
receipt.rows.push(row);receipt.status=row.status;await save();
console.log(JSON.stringify(row,null,2));
await browser.close();await server.close();
if(row.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
