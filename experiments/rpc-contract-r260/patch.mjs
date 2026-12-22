// R260 RPC contract (WP-E, EvoForge-private #30, finding F-10).
// Chained AFTER experiments/interventions-r258/patch.mjs AND
// experiments/alife-save-r259/patch.mjs in the integrated r261 package.
// INTEGRATION RE-POINT (2026-12-22, r261): WP-D and WP-E were built in
// parallel on the same r258 base, each asserting input 7705a0ba…. Per the
// WP-E receipt integration rule, the second to integrate re-points its
// input hash exact-hash, never weakened. Order fixed as WP-D then WP-E so
// the WP-E wrapper also enriches WP-D's checkpoint RPC methods; input is
// therefore the exact WP-D output (sha256 22b15f5b…). Additive only —
// no RPC method signature, return shape, or existing schema string changes;
// simulation untouched.
//   1. Structured errors: every error escaping window.__ARENA_RPC__ gains a
//      stable `code` and a `remediation` hint, derived from the message the
//      arena already produces (one shared enrichment table — so the
//      intervention admissions surfaced via armMeteor/lightning carry codes
//      from the same reason strings the UI shows). Errors that already
//      carry a code are left alone.
//   2. Contract version: getCapabilities() gains an additive `rpcContract`
//      field {schema:'evoforge.arena-rpc.v1', version:1}.
//   3. Stable data-testid hooks on the primary journey controls (world
//      start, pause, night toggle, creature focus, tool rail, strike panel).
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '22b15f5b840d680ecbec20e237459723a6f6c38fb543a57f90262ff3f3560557'); // re-pointed at r261 integration, see header

const rep = (s, from, to, n = 1) => {
  assert.equal(s.split(from).length - 1, n, 'expected exactly ' + n + ' occurrence(s) of: ' + from.slice(0, 90));
  return s.split(from).join(to);
};

let s = original;

// --- 1+2: wrap the frozen RPC with error enrichment + contract version. ----
const rpcTail =
  "  resetEcosystem: () => { assertPlay(); if (!resetFnRef || stopped) throw new Error('Arena not ready'); resetFnRef(); return window.__ARENA_RPC__.getState(); }\n});";
const wrapper = rpcTail + `
// R260 (WP-E, #30 F-10): structured RPC errors + contract version. The raw
// object above is left untouched; this wrapper enriches any error escaping
// an RPC method with a stable code + remediation, and adds the additive
// rpcContract field to getCapabilities. Existing shapes are preserved.
const RPC_CONTRACT=Object.freeze({schema:'evoforge.arena-rpc.v1',version:1});
const RPC_ERROR_TABLE=[
 [/Creature not observed/,'CREATURE_NOT_OBSERVED','Pick a creature from the current sampled roster (getCreatureFocus reports availability and the sampled identities), or clear the focus with setCreatureFocus(null).'],
 [/Invalid focus identity/,'INVALID_FOCUS_IDENTITY','Use the exact {epoch, slot, birthTick} identity from the current focus state; identities go stale on world reset or when the creature dies.'],
 [/Focus unavailable/,'FOCUS_UNAVAILABLE','Creature focus requires the observe-lite surface in Observe mode while the arena is running or paused.'],
 [/Choose a living creature|Select a currently living creature/,'CREATURE_NOT_LIVING','Choose a creature incarnation that is currently living in the sampled roster.'],
 [/interventions are disabled|interventions disabled/,'MODE_FORBIDS_INTERVENTION','Interventions require Play mode; relaunch the experience with mode=play.'],
 [/Resume a running arena first|Resume before/,'WORLD_NOT_RUNNING','Resume the arena (setPaused(false)) and wait for the running phase, then retry.'],
 [/Arena not ready|No eligible Arena backend/,'ARENA_NOT_READY','Start a world and wait until getState().phase reports the arena running, then retry.'],
 [/Lightning cooling down/,'LIGHTNING_COOLDOWN','Wait the number of ticks named in the message, then retry; getState().interventions reports the strike state.'],
 [/Meteor already descending/,'METEOR_DESCENDING','Wait for the impact; a descending meteor can no longer be cancelled or replaced.'],
 [/Crater capacity reached/,'CRATER_CAPACITY','Reset the world to clear craters before arming new meteors.'],
 [/Interventions paused after clock drift/,'INTERVENTIONS_PAUSED','Reset the world (resetEcosystem) to resume interventions after clock drift.'],
 [/Target footprint|Target radius|Target intersects|non-overlapping crater|footprint outside|footprint must clear/,'TARGET_REFUSED','Choose a target whose footprint fits inside the arena and clears existing craters and structures; getState() reports the arena radius and interventions.'],
 [/Stale world-control revision/,'STALE_REVISION','Re-read getWorldControls() and retry the patch against the current revision.'],
 [/Night view unavailable|Invalid night view/,'NIGHT_VIEW_REFUSED','Check getNightView() for the available night modes on this surface, then retry.'],
 [/Invalid|Unknown|Expected boolean|Choose 1-16 founders/,'INVALID_ARGUMENT','Validate the argument against getCapabilities() and the method contract, then retry.']
];
function rpcEnrich(e){if(e&&typeof e==='object'&&!('code' in e)){const m=String(e.message||e);const hit=RPC_ERROR_TABLE.find(([re])=>re.test(m));try{e.code=hit?hit[1]:'ARENA_ERROR';e.remediation=hit?hit[2]:'Inspect getState() and getDiagnostics() for the current arena state, then retry.';}catch(_){/* frozen error objects keep their original shape */}}return e;}
const rpcRaw=window.__ARENA_RPC__;const rpcWrapped={};
for(const [k,fn] of Object.entries(rpcRaw)){rpcWrapped[k]=(...a)=>{try{const r=fn(...a);return r&&typeof r.catch==='function'?r.catch(e=>{throw rpcEnrich(e)}):r;}catch(e){throw rpcEnrich(e)}};}
rpcWrapped.getCapabilities=()=>({...rpcRaw.getCapabilities(),rpcContract:{...RPC_CONTRACT}});
window.__ARENA_RPC__=Object.freeze(rpcWrapped);`;
s = rep(s, rpcTail, wrapper);

// --- 3: stable data-testid hooks on the primary journey controls. ----------
const hooks = [
  ['<button id="mobile-start-button"', '<button id="mobile-start-button" data-testid="world-start"'],
  ['<button id="mobile-check-graphics"', '<button id="mobile-check-graphics" data-testid="check-graphics"'],
  ['<button id="btn-pause"', '<button id="btn-pause" data-testid="pause"'],
  ['<button id="lite-pause"', '<button id="lite-pause" data-testid="lite-pause"'],
  ['<button id="lite-night-quick"', '<button id="lite-night-quick" data-testid="night-toggle"'],
  ['<select id="lite-focus-select"', '<select id="lite-focus-select" data-testid="creature-focus-select"'],
  ['<button id="lite-focus-home"', '<button id="lite-focus-home" data-testid="creature-focus-home"'],
  ['<button id="tool-navigate"', '<button id="tool-navigate" data-testid="tool-navigate"'],
  ['<button id="direct-beacon"', '<button id="direct-beacon" data-testid="tool-beacon"'],
  ['<button id="direct-spawn"', '<button id="direct-spawn" data-testid="tool-spawn"'],
  ['<button id="direct-worms"', '<button id="direct-worms" data-testid="tool-worms"'],
  ['<button id="direct-lightning"', '<button id="direct-lightning" data-testid="tool-lightning"'],
  ['<button id="direct-meteor"', '<button id="direct-meteor" data-testid="tool-meteor"'],
  ['<button id="direct-stop"', '<button id="direct-stop" data-testid="tool-stop"'],
  ['<button id="strike-meteor"', '<button id="strike-meteor" data-testid="strike-meteor"'],
  ['<button id="strike-lightning"', '<button id="strike-lightning" data-testid="strike-lightning"'],
  ['<button id="strike-cancel"', '<button id="strike-cancel" data-testid="strike-cancel"'],
  ['<button id="strike-place"', '<button id="strike-place" data-testid="strike-place"']
];
for (const [from, to] of hooks) s = rep(s, from, to);

// Structural assertions: script balanced, wrapper + hooks present once each.
assert.equal((s.match(/evoforge\.arena-rpc\.v1/g) || []).length, 1);
assert.equal((s.match(/rpcEnrich/g) || []).length, 3); // definition + sync catch + async catch
assert.equal((s.match(/data-testid=/g) || []).length, hooks.length);
assert.ok(s.includes("schema:'evoforge.creature-focus.v1'"), 'focus schema string must be preserved');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('rpc-contract-r260-evidence', { recursive: true });
await writeFile('rpc-contract-r260-evidence/patch.json', JSON.stringify({
  scope: 'R260 RPC contract (WP-E, EvoForge-private #30 F-10): structured RPC error codes + remediation via one shared enrichment table, additive rpcContract field on getCapabilities, stable data-testid hooks on primary journey controls. Additive only; no method signature, return shape, schema string, or simulation change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R260 patch applied:', H(original), '->', H(s));
