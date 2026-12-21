// R258 interventions state-machine fixes (EvoForge-private #32, Part 2).
// Chained AFTER experiments/ux-css-quickfixes-r256/patch.mjs in the integrated
// package: input is the exact R257 integrated ALife (sha256 9dad4056…).
// Interaction layer only: no simulation semantics change — profiles, the
// 90/24/12 tick timings, effect values and the compiled wasm are untouched.
//   1. Dedicated Swarm Worms direct-rail button (worm SVG in the rail stroke
//      style); the plant/spawn button keeps its generic meaning.
//   2. No silent drops: refusals are mirrored to the always-visible
//      #tool-status; the RPC surprise-meteor reports honestly; lightning
//      cooldown shows ticks remaining; cancel-after-descent says why.
//   3. One guard set: the model's target-fit margin is aligned with the
//      admission layer (.25) so the answer no longer depends on the layer.
//   4. Surprise state legibility: the active surprise is named in
//      #surprise-status and on the buttons (aria-pressed), supersede is
//      logged and shown. Visibility only — no duration model.
//   5. Clock-drift hardening: stepInterventions no longer throws; drift
//      pauses interventions cleanly, surfaces, and reset recovers.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '9dad405692ee24fcf280ab0f406024661623249007daa52c050666527155aef8');

const rep = (s, from, to, n = 1) => {
  assert.equal(s.split(from).length - 1, n, 'expected exactly ' + n + ' occurrence(s) of: ' + from.slice(0, 90));
  return s.split(from).join(to);
};

let s = original;

// --- Shared delta state, declared before every runtime use (source order). --
s = rep(s,
  "let strikeWorld=interventionModel.createWorld({mode,radius:state.arenaRadius}),strikeTool='meteor'",
  "let activeSurprise=null,interventionDrift=false,wormsFixed=false;\nlet strikeWorld=interventionModel.createWorld({mode,radius:state.arenaRadius}),strikeTool='meteor'");

// --- Part 2.3: align the model target-fit margin with the admission layer. --
s = rep(s,
  "function target(w,x,z,r){if(!finite(x)||!finite(z)||Math.hypot(x,z)+r>w.radius)throw Error('Target footprint must fit within world');}",
  "function target(w,x,z,r){if(!finite(x)||!finite(z)||Math.hypot(x,z)+r>w.radius-.25)throw Error('Target footprint must fit within world');} // R258: margin aligned with admitStrike (.25) — one guard set (#32 D4)");

// --- Part 2.2: lightning cooldown refusal names the remaining ticks. --------
s = rep(s,
  "if(w.tick-w.lastLightning<12)throw Error('Lightning cooling down');",
  "if(w.tick-w.lastLightning<12)throw Error('Lightning cooling down · '+(12-(w.tick-w.lastLightning))+' ticks remaining');");

// --- Part 2.2: the panel status shows the cooldown countdown too. -----------
s = rep(s,
  "const capacity=strikeWorld.craters.length>=8?' · Crater capacity reached; reset world for new craters':'';",
  "const capacity=strikeWorld.craters.length>=8?' · Crater capacity reached; reset world for new craters':'';\n const cooldown=strikeWorld.tick-strikeWorld.lastLightning<12?' · Lightning ready in '+(12-(strikeWorld.tick-strikeWorld.lastLightning))+' ticks':'';");
s = rep(s,
  "strikeEl('strike-status').textContent=phase+' · '+strikeWorld.craters.length+'/8 craters'+capacity+",
  "strikeEl('strike-status').textContent=phase+' · '+strikeWorld.craters.length+'/8 craters'+capacity+cooldown+");

// --- Part 2.1: rail pressed-state understands the worms tool. ---------------
s = rep(s,
  "function syncDirectRail(){for(const [id,tool] of [['direct-beacon','laser'],['direct-spawn','spawn'],['direct-lightning','lightning'],['direct-meteor','meteor']]){const b=strikeEl(id);b.setAttribute('aria-pressed',String(state.worldTool===tool));b.disabled=mode!=='play';}strikeEl('direct-stop').disabled=mode!=='play';}",
  "function syncDirectRail(){for(const [id,tool] of [['direct-beacon','laser'],['direct-spawn','spawn'],['direct-lightning','lightning'],['direct-meteor','meteor']]){const b=strikeEl(id);b.setAttribute('aria-pressed',String(state.worldTool===tool));b.disabled=mode!=='play';}const wormsBtn=strikeEl('direct-worms');if(wormsBtn){wormsBtn.setAttribute('aria-pressed',String(state.worldTool==='spawn'&&wormsFixed));wormsBtn.disabled=mode!=='play';if(state.worldTool==='spawn')strikeEl('direct-spawn').setAttribute('aria-pressed',String(!wormsFixed));}strikeEl('direct-stop').disabled=mode!=='play';}");
s = rep(s,
  "function disarmTool(){state.worldTool=null;strikeHover=null;",
  "function disarmTool(){state.worldTool=null;wormsFixed=false;strikeHover=null;");

// --- Part 2.2/D10: arming while paused says the apply will refuse, up front. -
s = rep(s,
  "strikeEl('tool-status').textContent=(tool==='meteor'?'Meteor':'Lightning')+' armed · tap terrain once';",
  "strikeEl('tool-status').textContent=(tool==='meteor'?'Meteor':'Lightning')+' armed · tap terrain once'+(paused?' · resume to apply':'');");

// --- Part 2.2/D6: cancel distinguishes too-late from nothing-to-cancel, -----
// --- and the outcome is mirrored to the always-visible tool status. ---------
s = rep(s,
  "function cancelStrike(){assertPlay();const cancelled=interventionModel.cancelMeteor(strikeWorld);strikeMessage=cancelled?'Cancelled without impact.':'No cancelable meteor.';viewDirty=true;strikeStatus();return cancelled}",
  "function cancelStrike(){assertPlay();const descending=strikeWorld.pending?.phase==='descent';const cancelled=interventionModel.cancelMeteor(strikeWorld);strikeMessage=cancelled?'Cancelled without impact.':(descending?'Meteor is descending · too late to cancel.':'No cancelable meteor.');viewDirty=true;strikeStatus();directToolFeedback(cancelled?'Meteor cancelled · no impact':'Not applied · '+strikeMessage);return cancelled}");

// --- Part 2.5/D2: clock-drift hardening in the frame step. ------------------
s = rep(s,
  "function stepInterventions(){\n strikeWorld.paused=false;interventionModel.advance(strikeWorld);\n if(strikeWorld.tick!==state.simTick)throw Error('Intervention clock drift');",
  "function stepInterventions(){\n // R258 (#32 D2): clock drift must not throw inside the frame step. On divergence the\n // intervention clock pauses cleanly, the divergence is surfaced in the status lines\n // and the event log, and a world reset (resetInterventions clears the flag) recovers.\n // When the clocks agree this branch is not taken and behaviour is unchanged.\n if(interventionDrift){strikeStatus();return;}\n strikeWorld.paused=false;interventionModel.advance(strikeWorld);\n if(strikeWorld.tick!==state.simTick){interventionDrift=true;strikeWorld.paused=true;strikeMessage='Intervention clock drift · interventions paused; reset the world to resume interventions.';logEvent('INTERVENTIONS PAUSED: clock drift');strikeStatus();return;}");
s = rep(s,
  "assertPlay();if(stopped||experience.phase!=='running'||paused)throw Error('Resume a running arena first');",
  "assertPlay();if(interventionDrift)throw Error('Interventions paused after clock drift · reset the world to resume');if(stopped||experience.phase!=='running'||paused)throw Error('Resume a running arena first');");
s = rep(s,
  "function resetInterventions(){strikeWorld=interventionModel.createWorld({mode,radius:state.arenaRadius});strikeWorld.epoch=resetEpoch;strikeHover=null;impactTickEvents=[];fireUntil=0;strikeMessage='World reset';resetWorldControls();strikeStatus();}",
  "function resetInterventions(){strikeWorld=interventionModel.createWorld({mode,radius:state.arenaRadius});strikeWorld.epoch=resetEpoch;strikeHover=null;impactTickEvents=[];fireUntil=0;interventionDrift=false;activeSurprise=null;surpriseStatus();strikeMessage='World reset';resetWorldControls();strikeStatus();}");

// --- Part 2.1: worms-fixed spawn patch + the chooseWorms arming path. -------
s = rep(s,
  "function spawnPatch(x=Number(worldEl('spawn-x').value),z=Number(worldEl('spawn-z').value)){return {spawn:{species:Number(worldEl('spawn-species').value)",
  "function spawnPatch(x=Number(worldEl('spawn-x').value),z=Number(worldEl('spawn-z').value)){return {spawn:{species:wormsFixed?0:Number(worldEl('spawn-species').value)");
s = rep(s,
  "let lastWorldAction=null;",
  "function chooseWorms(){assertPlay();if(state.camPitch<0)throw Error('Return to the surface');worldEl('spawn-species').value='0';syncSpawnTools();chooseWorldControl('spawn');wormsFixed=true;worldEl('spawn-aim').setAttribute('aria-pressed','false');syncDirectRail();directToolFeedback('Swarm Worms · species fixed · select terrain or Escape');}\nlet lastWorldAction=null;");
s = rep(s,
  "strikeEl('direct-spawn').onclick=()=>worldAction(()=>chooseWorldControl('spawn'));",
  "strikeEl('direct-spawn').onclick=()=>worldAction(()=>chooseWorldControl('spawn'));\nstrikeEl('direct-worms').onclick=()=>worldAction(()=>chooseWorms());");

// --- Part 2.2/D3: canvas-tap refusals are visible outside the panel. --------
s = rep(s,
  "const tool=state.worldTool;if(applyWorldTarget(tool,strikeHover.x,strikeHover.z)&&tool!=='laser'){disarmTool();directToolFeedback(tool+' applied');}",
  "const tool=state.worldTool;const applied=applyWorldTarget(tool,strikeHover.x,strikeHover.z);if(applied&&tool!=='laser'){const label=tool==='spawn'&&wormsFixed?'Swarm Worms spawn':tool;disarmTool();directToolFeedback(label+' applied');}else if(!applied&&(tool==='meteor'||tool==='lightning')){directToolFeedback('Not applied · '+(strikeMessage||'target refused'));}");

// --- Part 2.2/D3: the coordinate-apply path confirms and refuses visibly. ---
s = rep(s,
  "strikeEl('strike-place').onclick=()=>{if(!state.worldTool){strikeMessage='Select a world tool first.';strikeStatus();return;}const tool=state.worldTool;if(applyWorldTarget(tool,Number(strikeEl('strike-x').value),Number(strikeEl('strike-z').value))&&tool!=='laser')disarmTool();};",
  "strikeEl('strike-place').onclick=()=>{if(!state.worldTool){strikeMessage='Select a world tool first.';strikeStatus();directToolFeedback('Not applied · Select a world tool first.');return;}const tool=state.worldTool;const applied=applyWorldTarget(tool,Number(strikeEl('strike-x').value),Number(strikeEl('strike-z').value));if(applied&&tool!=='laser'){const note=(tool==='meteor'||tool==='lightning')?strikeMessage:'';disarmTool();if(note)directToolFeedback(note);}else if(!applied&&(tool==='meteor'||tool==='lightning')){directToolFeedback('Not applied · '+(strikeMessage||'target refused'));}};");

// --- Part 2.4/D7 + 2.2/D1: surprise state legibility + honest meteor. -------
s = rep(s,
  "function triggerSurprise(type) {",
  "const SURPRISE_LABELS={bloom:'Solar Flora Bloom',drought:'Drought & Low Tide',heatwave:'Geothermal Heatwave',lowg:'Low-Gravity Orbital Tide'};\nfunction surpriseStatus(){const el=document.getElementById('surprise-status');if(el)el.textContent=activeSurprise?('Active surprise · '+SURPRISE_LABELS[activeSurprise]+' · persists until another surprise or a world reset'):'No active surprise';for(const t of Object.keys(SURPRISE_LABELS)){const b=document.getElementById('surp-'+t);if(b)b.setAttribute('aria-pressed',String(activeSurprise===t));}}\nfunction triggerSurprise(type) {");
s = rep(s,
  "else if (type === 'meteor') { const a=seededRandom()*Math.PI*2,r=state.arenaRadius*.48; if(!strikeWorld.pending)attemptStrike('meteor',Math.cos(a)*r,Math.sin(a)*r,true); }",
  "else if (type === 'meteor') { const a=seededRandom()*Math.PI*2,r=state.arenaRadius*.48; if(strikeWorld.pending){logEvent('SURPRISE: Meteor already pending · not fired');return { ok: false, surprise: type, reason: 'meteor-pending', tick: state.simTick };} if(!attemptStrike('meteor',Math.cos(a)*r,Math.sin(a)*r,true)){logEvent('SURPRISE: Meteor refused · '+strikeMessage);return { ok: false, surprise: type, reason: strikeMessage, tick: state.simTick };} logEvent('SURPRISE: Meteor fired'); }");
s = rep(s,
  "  syncSliders();\n  return { ok: true, surprise: type, tick: state.simTick };\n}",
  "  if (type !== 'meteor') { if(activeSurprise&&activeSurprise!==type)logEvent('SURPRISE: '+SURPRISE_LABELS[type]+' replaces '+SURPRISE_LABELS[activeSurprise]); activeSurprise=type; surpriseStatus(); }\n  syncSliders();\n  return { ok: true, surprise: type, tick: state.simTick };\n}");

// --- Part 2.1: the dedicated Swarm Worms rail button (rail stroke style). ----
s = rep(s,
  '<path d="M12 21v-9m0 2c-7 0-9-4-9-9 6 0 9 3 9 9Zm0 0c0-6 3-9 9-9 0 5-2 9-9 9"/></svg></button>',
  '<path d="M12 21v-9m0 2c-7 0-9-4-9-9 6 0 9 3 9 9Zm0 0c0-6 3-9 9-9 0 5-2 9-9 9"/></svg></button><button id="direct-worms" type="button" title="Swarm Worms" aria-label="Swarm Worms" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 14c2.5-3.5 5-3.5 7.5 0s5 3.5 7.5 0 3.5-2.5 5-.5"/><path d="M6.8 11.2l1.2 3M12.2 11.4l1 3M17.4 11.2l1.2 3"/></svg></button>');

// --- Part 2.4: surprise buttons carry pressed state + a visible status line. -
for (const [id, label] of [['surp-bloom', 'Bloom'], ['surp-drought', 'Drought'], ['surp-heatwave', 'Heatwave']]) {
  s = rep(s,
    '<button class="surprise" id="' + id + '">' + label + '</button>',
    '<button class="surprise" id="' + id + '" aria-pressed="false">' + label + '</button>');
}
s = rep(s,
  '<button class="surprise" id="surp-lowg">Low-G Tide</button>\n      </div>',
  '<button class="surprise" id="surp-lowg" aria-pressed="false">Low-G Tide</button>\n      </div><div id="surprise-status" role="status" style="font-size:11px;line-height:1.4;margin-top:5px">No active surprise</div>');

// Structural assertions: script still balanced, every delta present once.
assert.equal((s.match(/direct-worms/g) || []).length, 3); // button, syncDirectRail, onclick binding
assert.equal((s.match(/surprise-status/g) || []).length, 2); // div id + getElementById in surpriseStatus
assert.equal((s.match(/interventionDrift/g) || []).length, 5); // decl, step guard, set-on-drift, admitStrike guard, reset clear
assert.ok(!s.includes("throw Error('Intervention clock drift')"), 'drift throw must be gone');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('interventions-r258-evidence', { recursive: true });
await writeFile('interventions-r258-evidence/patch.json', JSON.stringify({
  scope: 'R258 interventions state-machine fixes (EvoForge-private #32 Part 2): worms button, no silent drops, one guard set, surprise legibility, clock-drift hardening. Interaction layer only; no simulation change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R258 patch applied:', H(original), '->', H(s));
