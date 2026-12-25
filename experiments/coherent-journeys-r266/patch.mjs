// R266 ALife layer (EvoForge-private #33 comment 8059304187 — owner
// design direction: coherent journeys, toasts for messages, logs for
// details, clear chrome but keep content; and the Mosaic/visual
// completion findings, #33 comment 8059852463). Chained AFTER
// experiments/launcher-lite-r265/patch.mjs in the integrated package;
// input is the exact r265 output (sha256 884d75fd…). UI/presentation
// layer only — no simulation, RPC schema, or wasm change
// (hash-asserted in the workflow).
//
//   B — Toasts for verdicts, log for details. A toast stack modelled
//       on the meteor chip (transient, visible with panels closed,
//       auto-dismissing, aria-live polite, click to dismiss) is added
//       beside the tool stack. directToolFeedback — the single funnel
//       every intervention verdict already passes through — keeps
//       writing the persistent #tool-status state line AND raises a
//       toast for verdict-shaped messages (refusals "Not applied · …",
//       "Fertilized · …", "Meteor cancelled …", "Arena family N set …",
//       beacon verdicts, "Impact applied …", "… applied"). Arming/state
//       messages ("… select terrain or Escape", "… tap terrain …") do
//       NOT toast — they are state, and the state line carries them.
//       #event-log keeps the detailed record, untouched. Save/resume
//       outcomes toast too: a successful pause-save and both resume
//       handlers (Session section + start dialog) report through the
//       same surface instead of only inside a possibly closed panel.
//   I — Lite start dialog (V-11): the #scene-lab legend crowded its
//       fieldset border and the first label. The legend gains inline
//       padding and the fieldset real top padding; the intro paragraph
//       gains air below the legend. In observe-lite a stylesheet rule
//       (body.observe-lite #scene-lab, padding:8px !important) overrides
//       the inline style, so that rule's padding is raised too — it is
//       the rule that actually governs the photographed dialog.
//   G — Right-dock section defaults were verified ALREADY CONFORMANT
//       in the r265 bytes (only Arena families open; every secondary
//       World section starts collapsed) by live browser measurement
//       in this batch's probe development, so this patch changes
//       nothing there; the r266 probe pins the behaviour.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '884d75fd8330d8eff0f565b3b1dcdc54c9e8f73fe59b56c43332d6603350ad23'); // exact r265 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }
function repAll(a, b, n) { assert.equal(s.split(a).length, n + 1, a); s = s.split(a).join(b); }

// --- B1 (markup): the toast stack, next to the meteor chip in the
// always-visible viewport tool stack. ---
rep('<button id="meteor-chip" data-testid="meteor-chip" type="button" hidden style="min-height:44px;padding:8px 14px;font-size:11px"><span id="meteor-chip-text"></span></button>',
    '<button id="meteor-chip" data-testid="meteor-chip" type="button" hidden style="min-height:44px;padding:8px 14px;font-size:11px"><span id="meteor-chip-text"></span></button><div id="toast-stack" aria-live="polite" aria-label="World messages"></div>');

// --- B2 (style): chip-modelled pill stack, fixed above the tool
// stack at bottom-centre so both docks stay clear; theme variables
// follow the product's own ef theme tokens. ---
rep('#tool-status{font-size:12px;flex:1;min-width:100px}',
    '#tool-status{font-size:12px;flex:1;min-width:100px}#toast-stack{position:fixed;left:50%;transform:translateX(-50%);bottom:88px;z-index:90;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none}.toast{pointer-events:auto;background:var(--ef-surface,#202832);color:var(--ef-ink,#f0f4f8);border:1px solid var(--ef-border,#677888);border-radius:999px;padding:10px 16px;font-size:13px;box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:pointer;max-width:min(92vw,440px);text-align:center}');

// --- B3 (behaviour): showToast + the verdict hook in the funnel. ---
rep("function directToolFeedback(message){strikeEl('tool-status').textContent=message;viewDirty=true;}",
`function showToast(message){const stack=document.getElementById('toast-stack');if(!stack)return;while(stack.children.length>=3)stack.firstElementChild.remove();const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=message;t.title='Dismiss';t.onclick=()=>t.remove();stack.appendChild(t);setTimeout(()=>{t.remove();},5000);}
function directToolFeedback(message){strikeEl('tool-status').textContent=message;if(/^(Not applied · |Fertilized · |Meteor cancelled|Arena family \\d+ set|Beacon |Impact applied)/.test(message)||/ applied$/.test(message))showToast(message);viewDirty=true;}`);

// --- B4: resume outcomes toast in BOTH resume handlers (Session
// section + start dialog), which share this exact outcome line. ---
repAll("note.textContent=r&&r.ok?'World setup resumed. Creatures restarted from the seed.':'Resume failed: '+((r&&r.reason)||'unknown');",
       "note.textContent=r&&r.ok?'World setup resumed. Creatures restarted from the seed.':'Resume failed: '+((r&&r.reason)||'unknown');showToast(note.textContent);", 2);

// --- B5: a successful pause-save toasts its outcome (the save itself
// stays silent on page-hide, where a toast could not be seen). ---
rep("if(value){stopThermal();saveCheckpoint('pause');}",
    "if(value){stopThermal();if(saveCheckpoint('pause'))showToast('World setup saved on this device');}");

// --- I (V-11): legend breathing room in the lite start dialog. ---
rep('<fieldset id="scene-lab" hidden disabled style="margin:16px 0;padding:12px;border:1px solid #637c92;max-width:42rem">',
    '<fieldset id="scene-lab" hidden disabled style="margin:16px 0;padding:20px 14px 14px;border:1px solid #637c92;max-width:42rem">');
rep('body.observe-lite #scene-lab{margin:6px 0!important;padding:8px!important;max-width:none!important}',
    'body.observe-lite #scene-lab{margin:6px 0!important;padding:14px 10px 10px!important;max-width:none!important}');
rep('#lite-guild-legend{display:grid;',
    '#scene-lab legend{padding:0 8px;font-weight:600}#scene-lab>p{margin-top:10px}#lite-guild-legend{display:grid;');

assert.ok(s.includes('id="toast-stack"'), 'toast stack missing');
assert.ok(s.includes('function showToast('), 'showToast missing');
assert.ok(s.includes("showToast(note.textContent);"), 'resume toast hook missing');
assert.ok(s.includes("showToast('World setup saved on this device')"), 'save toast hook missing');
assert.ok(s.includes('#scene-lab legend{padding:0 8px'), 'legend spacing missing');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('coherent-journeys-r266-evidence', { recursive: true });
await writeFile('coherent-journeys-r266-evidence/patch.json', JSON.stringify({
  scope: 'R266 ALife layer (EvoForge-private #33 comments 8059304187 + 8059852463): B — a meteor-chip-modelled toast stack (transient, visible with panels closed, auto-dismiss 5s, click to dismiss, aria-live polite); directToolFeedback keeps writing the persistent #tool-status state line and additionally toasts verdict-shaped messages only (refusals, fertilize, meteor-cancelled, arena-family, beacon, impact, "… applied"); arming/state messages do not toast; #event-log detail record untouched; resume outcomes toast in both handlers and a successful pause-save toasts. I — #scene-lab legend gains inline padding, the fieldset real top padding, and air under the legend (V-11); the observe-lite stylesheet rule that overrides the fieldset padding with !important is raised 8px to 14px top as well. G — right-dock section defaults verified already conformant in the r265 bytes by live measurement (only Arena families open); no change taken, behaviour pinned by the r266 probe. UI/presentation layer only; no simulation, RPC schema, or wasm change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R266 patch applied:', H(original), '->', H(s));
