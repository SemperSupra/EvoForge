// R259 ALife save/checkpoint (EvoForge-private #30 WP-D, finding F-09).
// Chained AFTER experiments/interventions-r258/patch.mjs in the integrated
// package: input is the exact R258 candidate ALife (sha256 7705a0ba…).
//
// Feasibility (established from the code, recorded in the #30 receipt):
// the creature population and its evolution live only in backend (WASM/GPU)
// buffers — there is no JS-side creature store and no setState/restore entry
// point in the RPC (29 methods, read-mostly). Full world-state restore is
// therefore NOT possible in this architecture. What CAN be restored exactly:
// the world seed (founders are written deterministically from state.seed),
// the knob set (applyKnobPatch), species morphology (species patch), world
// controls (the settings object), intervention terrain (craters in the
// plain-JS interventionModel), and the camera. So this ships an honest
// PARTIAL restore, labelled "Resume last world setup" — never "Resume last
// world" — with the limit stated in the offer itself: creatures restart
// from the seed; evolution does not carry over.
//
// Persistence: localStorage (not IndexedDB) because the save must complete
// synchronously on pagehide; the snapshot is a few KB. Schema versioned.
// Simulation semantics and the compiled wasm are untouched.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '7705a0bac02007a0d0a38eab01bffed7cbe407e88dbb3f31198ee1bd12a16192');

const rep = (s, from, to, n = 1) => {
  assert.equal(s.split(from).length - 1, n, 'expected exactly ' + n + ' occurrence(s) of: ' + from.slice(0, 90));
  return s.split(from).join(to);
};

let s = original;

// --- The checkpoint module, injected immediately before the RPC freeze. ----
// Function declarations hoist across the one inline script, so the setPaused
// hook below can call saveCheckpoint even though it sits earlier in source
// order; every call happens after full script evaluation.
const MODULE = `// --- WP-D checkpoint (EvoForge-private #30): save on pause / page hide, ---
// --- honest partial resume (world setup, not evolved creatures).        ---
const CHECKPOINT_KEY='evoforge.alife.checkpoint.v1';
function checkpointKnobs(){const out={};for(const k of Object.keys(knobLimits)){if(typeof state[k]==='number'&&Number.isFinite(state[k]))out[k]=state[k];}return out;}
function checkpointSpecies(){const out={};for(const [idx,cfg] of Object.entries(speciesConfig)){const sub={};for(const k of Object.keys(speciesLimits)){if(typeof cfg[k]==='number'&&Number.isFinite(cfg[k]))sub[k]=cfg[k];}out[idx]=sub;}return out;}
function saveCheckpoint(reason){try{
 if(mode!=='play')return null;
 if(!['running','paused'].includes(experience.phase))return null;
 let plan=null;try{plan=scenePlan?structuredClone(scenePlan):null;}catch(e){plan=null;}
 const cp={schema:'evoforge.alife.checkpoint.v1',reason:reason||'manual',savedAt:new Date().toISOString(),mode,tick:state.simTick,seed:state.seed,scenePlan:plan,knobs:checkpointKnobs(),species:checkpointSpecies(),worldControls:structuredClone(worldControls),interventions:interventionModel.snapshot(strikeWorld),camera:{camCenterX:state.camCenterX,camCenterZ:state.camCenterZ,camPitch:state.camPitch,camDist:state.camDist}};
 localStorage.setItem(CHECKPOINT_KEY,JSON.stringify(cp));return checkpointInfo();
}catch(e){return null;}}
function readCheckpoint(){try{const raw=localStorage.getItem(CHECKPOINT_KEY);if(!raw)return null;const cp=JSON.parse(raw);if(!cp||cp.schema!=='evoforge.alife.checkpoint.v1'||typeof cp.seed!=='number')return null;return cp;}catch(e){return null;}}
function checkpointInfo(){const cp=readCheckpoint();if(!cp)return null;return {schema:cp.schema,savedAt:cp.savedAt,tick:cp.tick,seed:cp.seed,craters:Array.isArray(cp.interventions&&cp.interventions.craters)?cp.interventions.craters.length:0};}
function restoreCheckpointRemainder(cp){try{if(cp.worldControls&&Array.isArray(cp.worldControls.spawns)&&cp.worldControls.spawns.length===6){worldControls=structuredClone(cp.worldControls);syncWorldTools();}}catch(e){}
 try{if(cp.interventions&&Array.isArray(cp.interventions.craters)){strikeWorld.craters=cp.interventions.craters.map(c=>({...c}));strikeWorld.effects=[];strikeWorld.pending=null;strikeWorld.lastLightning=-Infinity;strikeWorld.receipts=[];}}catch(e){}
 try{if(cp.camera){state.camCenterX=cp.camera.camCenterX;state.camCenterZ=cp.camera.camCenterZ;state.camPitch=cp.camera.camPitch;state.camDist=cp.camera.camDist;updateCamera();}}catch(e){}
 viewDirty=true;try{strikeStatus();}catch(e){}}
function applyCheckpointSetup(cp){try{if(cp.knobs)applyKnobPatch(cp.knobs);}catch(e){}
 try{if(cp.species)applyKnobPatch({species:cp.species});}catch(e){}
 restoreCheckpointRemainder(cp);}
function applyCheckpoint(){const cp=readCheckpoint();if(!cp)return {ok:false,reason:'no-checkpoint'};
 if(mode!=='play')return {ok:false,reason:'play-mode-only'};
 if(stopped||!['running','paused'].includes(experience.phase)||!resetFnRef)return {ok:false,reason:'arena-not-ready'};
 const applied=[];
 try{if(typeof cp.seed==='number'&&cp.seed!==state.seed){state.seed=cp.seed;applied.push('seed');}}catch(e){}
 try{resetFnRef();applied.push('ecosystem-reset');}catch(e){}
 applyCheckpointSetup(cp);
 setTimeout(()=>applyCheckpointSetup(cp),1500);
 applied.push('knobs','species','world-controls','interventions','camera');
 logEvent('CHECKPOINT: world setup resumed - seed '+state.seed+' - ecosystem restarted from seed (creatures and evolution do not carry over)');
 return {ok:true,applied,tick:state.simTick};}
function offerCheckpointResume(){const cp=readCheckpoint();if(!cp||mode!=='play')return;const anchor=document.getElementById('mobile-start-button');if(!anchor||!anchor.parentNode||document.getElementById('checkpoint-resume'))return;
 const note=document.createElement('p');note.id='checkpoint-note';note.style.cssText='line-height:1.5;margin-bottom:12px';
 note.textContent='A saved world setup is available (tick '+cp.tick+', saved '+String(cp.savedAt).slice(0,19).replace('T',' ')+'). Resuming restores the world seed, settings, controls, terrain and camera. Creatures restart from the seed - evolution does not carry over.';
 const btn=document.createElement('button');btn.id='checkpoint-resume';btn.type='button';btn.textContent='Resume last world setup';btn.style.cssText='min-height:48px;font-size:16px;padding:12px;width:100%;margin-bottom:12px';
 btn.addEventListener('click',()=>{btn.disabled=true;btn.textContent='Resuming...';let started=false,checked=false;const iv=setInterval(()=>{if(['running','paused'].includes(experience.phase)&&resetFnRef){clearInterval(iv);const r=applyCheckpoint();note.textContent=r&&r.ok?'World setup resumed. Creatures restarted from the seed.':'Resume failed: '+((r&&r.reason)||'unknown');return;}const start=document.getElementById('mobile-start-button');if(start&&start.disabled&&!checked){const chk=document.getElementById('mobile-check-graphics');if(chk&&!chk.disabled){checked=true;chk.click();}return;}if(start&&!start.disabled&&!started){started=true;start.click();}},500);setTimeout(()=>clearInterval(iv),180000);});
 anchor.parentNode.insertBefore(note,anchor);anchor.parentNode.insertBefore(btn,anchor);}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveCheckpoint('page-hide');});
window.addEventListener('pagehide',()=>{saveCheckpoint('page-hide');});
offerCheckpointResume();
`;
s = rep(s,
  'window.__ARENA_RPC__ = Object.freeze({',
  MODULE + 'window.__ARENA_RPC__ = Object.freeze({');

// --- Save hook: pausing a running world checkpoints it. ---------------------
s = rep(s,
  'if(value)stopThermal();',
  "if(value){stopThermal();saveCheckpoint('pause');}");

// --- RPC surface: checkpoint info / save / apply (additive only). -----------
s = rep(s,
  'resetEcosystem: () => {',
  'getCheckpoint: () => checkpointInfo(),\n  saveCheckpoint: () => saveCheckpoint(\'rpc\'),\n  applyCheckpoint: () => applyCheckpoint(),\n  resetEcosystem: () => {');

// --- Disclosure: the start dialog now tells the truth about resuming. -------
s = rep(s,
  'Start a reduced-load session only when ready. If your browser reloads or closes, return here instead of restarting automatically.',
  'Start a reduced-load session only when ready. Your world setup is checkpointed on this device when you pause or leave, and can be resumed from here after a reload; creatures restart from the world seed.');

// Structural assertions: script still balanced, every delta present once.
assert.equal((s.match(/evoforge\.alife\.checkpoint\.v1/g) || []).length, 3); // key, schema write, schema check
assert.equal((s.match(/id='checkpoint-resume'/g) || []).length, 1);
assert.equal((s.match(/Resume last world setup/g) || []).length, 1);
assert.equal((s.match(/saveCheckpoint\('pause'\)/g) || []).length, 1);
assert.equal((s.match(/getCheckpoint: \(\) => checkpointInfo\(\)/g) || []).length, 1);
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
console.log('R259 patch applied:', H(original), '->', H(s));
