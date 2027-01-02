// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// INTEGRATION RE-POINT + D-02 ADAPTATION (r264, 2026-12-22): the D-02 chip structure is superseded by r264 (owner direction, #33 comment 7945854305): the chip is now itself the cancel <button id="meteor-chip"> and the inner #meteor-cancel element is retired, so the D-02 row's two #meteor-cancel references now target #meteor-chip and the source-fragment list asserts data-testid="meteor-chip" + the 'tap to cancel' label. All other assertions unchanged.
// R263 coverage-fixes probe (EvoForge-private #33 D-01..D-04 + CR-1):
// proves the audit fixes observably against the patched paired-dist
// ALife, on the real journeys the audit exercised —
//   Row A (desktop Play, WebGL2/CPU backend): D-01 spawn species named
//     at the point of use and following select changes; spawn panel
//     flow unregressed; D-04 family press two-part visible feedback +
//     crater/pending refusal mirrored to #tool-status; CR-1 Fertilize
//     relabel/arm, honest WebGL2-backend refusal via the panel Place
//     path (cooldown not consumed by a refusal), canvas-tap route
//     never silent; D-02 meteor chip countdown + Cancel functional
//     with the strike panel closed.
//   Row B (desktop Play): D-03 — reload auto-starts fresh (no dialog),
//     the resume offer is present in the Session section with the
//     honest label, and clicking it restores the saved setup.
//   Row C (WebGPU): gated — if a WebGPU adapter is available the
//     fertilize effect assertions are mandatory (flora total rises);
//     with no adapter the row records NOT_RUN, never a pass.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const root=process.cwd(),out=resolve('coverage-fixes-r263-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash');
// Source assertions for the carriers.
for(const frag of ['id="meteor-chip"','data-testid="meteor-chip"','tap to cancel','Fertilize · tap terrain to feed flora','function fertilizeAt(','min(1000u,flora[i]+p.amount)','offerCheckpointResumePanel','Arena family ','pillar layout and terrain rebuild at the next world reset','Not applied · Reset world before changing arena family.','Spawn · '])assert.ok(html.includes(frag),'missing fragment: '+frag);
assert.ok(!html.includes('title="Place species spawn"'),'stale plant label present');
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,scope:'R263 coverage fixes D-01..D-04 + CR-1: visible/honest feedback for spawn species, meteor cancel chip, desktop-Play resume, arena families; Fertilize tool with WebGPU effect (gated) and honest WebGL2 refusal; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const toolStatus=page=>page.locator('#tool-status').textContent();
const startDesktop=async page=>{
 await page.goto(server.base+'experiences/alife/index.html?mode=play&backend=webgl2');
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const s=await page.evaluate(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(s.phase,'error','world failed to start');
 assert.equal(await page.locator('#mobile-start').isVisible().catch(()=>false),false,'desktop Play must not present the start dialog');
};

// ---------- Row A ----------
const rowA={id:'coverage-fixes-desktop-webgl2',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowA.errors.push(String(e)));page.setDefaultTimeout(30000);
 const rpc=expr=>page.evaluate(expr);
 await startDesktop(page);
 // D-01: arm spawn from the panel; the status names the species.
 await page.locator('#cam-interact').click();
 await page.evaluate(()=>{for(const id of ['world-control-panel','spawn-settings']){const d=document.getElementById(id);if(d&&d.tagName==='DETAILS')d.open=true;}});
 await page.locator('#spawn-aim').click();
 let st=await toolStatus(page);rowA.checks.armNamesDefaultSpecies=st;
 assert.ok(st.includes('Spawn · Swarm Worms'),'#tool-status must name the default species, got: '+st);
 // D-01 (handler level): a select change while armed re-states it.
 await page.evaluate(()=>{const sel=document.getElementById('spawn-species');sel.value='2';sel.dispatchEvent(new Event('change'));});
 st=await toolStatus(page);rowA.checks.armFollowsSelectChange=st;
 assert.ok(st.includes('Spawn · Wall Centipedes'),'status must follow the select, got: '+st);
 // D-01 (journey level): choose the species in the panel, then arm —
 // the arm status names the chosen species. (Reopening the panel
 // disarms by design, so the choice is made before arming.)
 await page.evaluate(()=>{const sel=document.getElementById('spawn-species');sel.value='0';sel.dispatchEvent(new Event('change'));});
 await page.locator('#cam-interact').click();
 await page.selectOption('#spawn-species','2');
 await page.locator('#spawn-aim').click();
 st=await toolStatus(page);rowA.checks.armNamesChosenSpecies=st;
 assert.ok(st.includes('Spawn · Wall Centipedes'),'arm status must name the chosen species, got: '+st);
 // Spawn panel flow unregressed (CR-1 leaves spawning in the panel).
 await page.locator('#cam-interact').click();
 await page.locator('#spawn-enabled').check();
 await page.locator('#spawn-x').fill('5');await page.locator('#spawn-z').fill('3.6');
 await page.locator('#spawn-apply').click();
 const wc=await rpc(()=>window.__ARENA_RPC__.getWorldControls());
 assert.equal(wc.settings.spawns[2].enabled,true,'spawn anchor not applied from panel');
 rowA.checks.spawnPanelFlow=true;
 // By design the HUD panels are visibility:hidden while the strike
 // panel is open (CSS body:has(#strike-panel:not([hidden]))), so
 // close it before using the World panel.
 await page.locator('#cam-interact').click();
 // D-04 success path: two-part visible feedback, params live.
 await page.locator('#fam-3').click();
 st=await toolStatus(page);rowA.checks.familySuccess=st;
 assert.ok(st.includes('Arena family 4 set')&&st.includes('apply now')&&st.includes('next world reset'),'family feedback must state the split, got: '+st);
 assert.equal((await rpc(()=>window.__ARENA_RPC__.getState())).knobs.state.arenaFamily,3);
 rowA.checks.familyAppliedLive=true;
 // CR-1: relabel + arm text.
 const plant=page.locator('#direct-spawn');
 assert.equal(await plant.getAttribute('title'),'Fertilize · tap terrain to feed flora');
 assert.equal(await plant.getAttribute('aria-label'),'Fertilize · tap terrain to feed flora');
 await plant.click();
 st=await toolStatus(page);rowA.checks.fertilizeArm=st;
 assert.ok(st.startsWith('Fertilize · tap terrain to feed flora'),'arm status wrong: '+st);
 // CR-1: canvas-tap route is never silent (honest refusal or the
 // terrain refusal — raycast-dependent, both are spoken outcomes).
 await page.locator('#canvas').click({position:{x:640,y:400}});
 st=await toolStatus(page);rowA.checks.fertilizeCanvasTap=st;
 assert.ok(st.includes('unavailable on the WebGL2 compatibility backend')||st.includes('select visible terrain'),'canvas tap was silent or wrong: '+st);
 // CR-1: deterministic Place path — honest backend refusal, and the
 // refusal does not consume the cooldown (second attempt identical).
 // Programmatic .click() on the panel controls, the same pattern the
 // R258 interventions probe uses (the panel auto-hides on arm, and
 // reopening it disarms by design — a pre-existing quirk for all
 // tools; the canvas tap above is the primary route).
 const placeFertilize=()=>rpc(()=>{document.getElementById('strike-x').value='2';document.getElementById('strike-z').value='0';document.getElementById('strike-place').click();});
 await placeFertilize();
 st=await toolStatus(page);rowA.checks.fertilizePlaceRefusal=st;
 assert.ok(st.includes('Not applied · Fertilize is unavailable on the WebGL2 compatibility backend'),'expected honest backend refusal, got: '+st);
 await placeFertilize();
 st=await toolStatus(page);
 assert.ok(st.includes('unavailable on the WebGL2 compatibility backend'),'refusal consumed the cooldown: '+st);
 rowA.checks.fertilizeCooldownNotConsumedByRefusal=true;
 // D-02: close the panel, arm a meteor via RPC, chip must carry the
 // countdown + a working Cancel in the always-visible dock.
 if(await page.locator('#strike-panel').isVisible())await page.locator('#cam-interact').click();
 assert.equal(await page.locator('#strike-panel').isHidden(),true,'panel must be closed for the D-02 check');
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 await page.waitForFunction(()=>{const c=document.getElementById('meteor-chip');return c&&!c.hidden;},null,{timeout:30000});
 const chipText=await page.locator('#meteor-chip-text').textContent();rowA.checks.chipCountdown=chipText;
 assert.ok(/Meteor · \d+ ticks to descent/.test(chipText),'chip countdown wrong: '+chipText);
 assert.equal(await page.locator('#meteor-chip').isEnabled(),true,'chip Cancel must be enabled in countdown');
 await page.locator('#meteor-chip').click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().interventions.pending===null,null,{timeout:30000});
 assert.equal(await page.evaluate(()=>document.getElementById('meteor-chip').hidden),true,'chip must hide after cancel');
 st=await toolStatus(page);rowA.checks.afterChipCancel=st;
 assert.ok(st.includes('Meteor cancelled'),'cancel feedback wrong: '+st);
 rowA.checks.chipCancelFunctional=true;
 // D-04 refusal path: with a crater present the press is refused —
 // and the refusal is visible in #tool-status, not only #strike-status.
 await rpc(()=>window.__ARENA_RPC__.armMeteor(3,0));
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().interventions.craters.length>=1,null,{timeout:120000,polling:500});
 await page.locator('#fam-1').click();
 st=await toolStatus(page);rowA.checks.familyRefusal=st;
 assert.ok(st.includes('Not applied · Reset world before changing arena family.'),'family refusal not mirrored to #tool-status: '+st);
 assert.equal((await rpc(()=>window.__ARENA_RPC__.getState())).knobs.state.arenaFamily,3,'refused press changed the family');
 rowA.checks.familyRefusalVisible=true;
 assert.deepEqual(rowA.errors,[],'page errors: '+rowA.errors.join(' | '));
 rowA.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowA.status='FAIL';rowA.error=String(e);}
receipt.rows.push(rowA);

// ---------- Row B: D-03 desktop resume journey ----------
const rowB={id:'desktop-play-resume',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>rowB.errors.push(String(e)));page.setDefaultTimeout(30000);
 const rpc=expr=>page.evaluate(expr);
 await startDesktop(page);
 await rpc(()=>window.__ARENA_RPC__.setKnobs({ambientTemp:33}));
 await rpc(()=>window.__ARENA_RPC__.setPaused(true));
 const stored=await rpc(()=>{const raw=localStorage.getItem('evoforge.alife.checkpoint.v1');return raw?JSON.parse(raw):null;});
 assert.ok(stored&&stored.knobs.ambientTemp===33,'checkpoint not written on pause');
 await page.reload();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
 const fresh=await rpc(()=>window.__ARENA_RPC__.getState());
 assert.notEqual(fresh.knobs.state.ambientTemp,33,'reload should auto-start fresh (the D-03 problem)');
 rowB.checks.reloadAutoStartedFresh=true;
 // The offer lives in the Session section on this journey.
 const resumeBtn=page.locator('#world-session #checkpoint-resume');
 assert.equal(await resumeBtn.count(),1,'resume offer missing from the Session section');
 assert.equal(await resumeBtn.textContent(),'Resume last world setup');
 await page.locator('#world-session summary').click();
 const note=await page.locator('#world-session #checkpoint-note').textContent();
 assert.ok(note.includes('evolution does not carry over'),note);
 rowB.checks.offerInSessionSection=true;
 await rpc(()=>window.__ARENA_RPC__.setKnobs({ambientTemp:25}));
 await resumeBtn.click();
 await page.waitForFunction(()=>window.__ARENA_RPC__.getState().knobs.state.ambientTemp===33,null,{timeout:120000,polling:250});
 const after=await rpc(()=>window.__ARENA_RPC__.getState());
 assert.equal(after.knobs.state.seed,fresh.knobs.state.seed,'seed mismatch after resume');
 rowB.checks.after={ambientTemp:after.knobs.state.ambientTemp,tick:after.tick};
 const noteAfter=await page.locator('#world-session #checkpoint-note').textContent();
 assert.ok(noteAfter.includes('World setup resumed'),noteAfter);
 assert.deepEqual(rowB.errors,[],'page errors: '+rowB.errors.join(' | '));
 rowB.status='PASS_MEASUREMENT_ONLY';
 await ctx.close();await browser.close();
}catch(e){rowB.status='FAIL';rowB.error=String(e);}
receipt.rows.push(rowB);

// ---------- Row C: CR-1 WebGPU effect (gated) ----------
const rowC={id:'fertilize-webgpu-effect',status:'NOT_RUN',checks:{}};
try{
 const browser=await chromium.launch({args:['--enable-unsafe-webgpu','--use-angle=swiftshader-webgpu','--enable-unsafe-swiftshader']});
 const page=await browser.newPage();
 const adapter=await page.evaluate(async()=>{if(!navigator.gpu)return null;try{const a=await navigator.gpu.requestAdapter();return a?true:null;}catch{return null;}});
 if(!adapter){rowC.checks.adapterAvailable=false;rowC.note='No WebGPU adapter in this environment; effect assertions not run. The WebGPU kernel path is source-asserted above and the tool wiring is proven on the WebGL2 row.';}
 else{
  rowC.checks.adapterAvailable=true;
  const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
  const gpu=await ctx.newPage();gpu.setDefaultTimeout(30000);
  await gpu.goto(server.base+'experiences/alife/index.html?mode=play&backend=webgpu');
  await gpu.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:180000});
  const s0=await gpu.evaluate(()=>window.__ARENA_RPC__.getState());
  assert.equal(s0.phase,'running','WebGPU world not running');
  const floraBefore=await gpu.evaluate(()=>window.__ARENA_RPC__.getState().telemetry.energy.flora);
  await gpu.locator('#direct-spawn').click();
  const placeGpu=()=>gpu.evaluate(()=>{document.getElementById('strike-x').value='2';document.getElementById('strike-z').value='0';document.getElementById('strike-place').click();});
  await placeGpu();
  const st=await gpu.locator('#tool-status').textContent();
  assert.ok(st.startsWith('Fertilized · flora +450'),'expected fertilize success, got: '+st);
  await gpu.waitForFunction(b=>window.__ARENA_RPC__.getState().telemetry.energy.flora>b+10000,floraBefore,{timeout:60000,polling:250});
  const floraAfter=await gpu.evaluate(()=>window.__ARENA_RPC__.getState().telemetry.energy.flora);
  rowC.checks.flora={before:floraBefore,after:floraAfter};
  // Cooldown honesty: an immediate second attempt names the wait.
  await placeGpu();
  const st2=await gpu.locator('#tool-status').textContent();
  assert.ok(/Fertilize ready in \d+ ticks/.test(st2),'cooldown refusal wrong: '+st2);
  rowC.checks.cooldownRefusal=st2;
  rowC.status='PASS_MEASUREMENT_ONLY';
  await ctx.close();
 }
 await browser.close();
}catch(e){rowC.status='FAIL';rowC.error=String(e);}
receipt.rows.push(rowC);

receipt.status=(rowA.status==='PASS_MEASUREMENT_ONLY'&&rowB.status==='PASS_MEASUREMENT_ONLY'&&rowC.status!=='FAIL')?'PASS_MEASUREMENT_ONLY':'FAIL';
if(rowC.status==='NOT_RUN')receipt.webgpuRow='NOT_RUN';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,checks:r.checks,error:r.error||undefined})),null,2));
await server.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
