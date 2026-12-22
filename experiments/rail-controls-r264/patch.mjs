// R264 rail controls (EvoForge-private #33 comment 7945854305; owner
// directions recorded 2026-12-22). Chained AFTER experiments/
// coverage-fixes-r263/patch.mjs in the integrated package; input is
// the exact r263 output (sha256 19b8b7df…). UI layer only — no
// simulation, RPC schema, or wasm change (hash-asserted in the
// workflow).
//
// Change 1 — spawn split button (supersedes D-01's "go to the panel"
// wording as the point-of-use fix). The spawn tool's point of use is
// the panel's Aim button (#spawn-aim, per the r263 receipt: CR-1
// turned the old plant rail slot into Fertilize, so spawn is armed
// here). #spawn-aim gains an attached caret button that opens a
// species menu AT the button. The menu items are built from the
// #spawn-species select's own options, so rail and panel can never
// hold different species lists. Choosing an item sets the select's
// value and dispatches its change event, so the existing handlers
// (syncSpawnTools, the D-01 arm-status restatement) run unchanged;
// panel-side changes reflect back on the control via syncSpawnMenu()
// (checked item + the caret's aria-label naming the current species),
// which is also called from syncSpawnTools so programmatic paths
// (the Swarm Worms button) stay in sync. Menu behaviour: aria-
// haspopup/expanded on the caret, role=menu/menuitemradio items,
// Escape closes and returns focus to the caret, ArrowUp/Down/Home/
// End move, Tab closes, click-outside closes. Caret and menu items
// are >=44px targets. The panel spawn flow, the spawn anchors and
// the dedicated Swarm Worms button are untouched.
//
// Change 2 — the meteor countdown chip IS the cancel (owner design
// intent, recorded on #33: the easy, visible ability to spare the
// creatures is itself the engagement mechanism). R263's chip was a
// status span carrying a small Cancel button; it is now a single
// <button id="meteor-chip"> — the whole chip is one obvious tap
// target (>=44px tall) wired to the same cancelStrike() as the
// strike panel's Cancel button, which remains as a second path.
// During countdown its label reads "Meteor · N ticks to descent ·
// tap to cancel"; in descent it is disabled and reads "Meteor
// descending · too late to cancel", as before. The retired inner
// #meteor-cancel element is gone (its data-testid is superseded by
// data-testid="meteor-chip" on the chip itself).
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '19b8b7df41f23b6f6c0b2e77282197fb5f86ef86a392c8a851964168ec638028'); // exact r263 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }

// --- Change 2: the chip becomes one button (the whole chip is the
// cancel target); the inner #meteor-cancel button is retired. ---
rep('<span id="meteor-chip" role="status" hidden><span id="meteor-chip-text"></span> <button id="meteor-cancel" data-testid="meteor-cancel" type="button">Cancel meteor</button></span>',
    '<button id="meteor-chip" data-testid="meteor-chip" type="button" hidden style="min-height:44px;padding:8px 14px;font-size:11px"><span id="meteor-chip-text"></span></button>');

// --- Change 2: strikeStatus() drives the button-chip — countdown
// label names the tap-to-cancel affordance; descent disables it. ---
rep(` const chip=strikeEl('meteor-chip');
 if(chip){const chipCancel=strikeEl('meteor-cancel');
  if(p&&p.phase==='countdown'){chip.hidden=false;strikeEl('meteor-chip-text').textContent='Meteor · '+(p.launchAt-strikeWorld.tick)+' ticks to descent ·';if(chipCancel)chipCancel.disabled=mode!=='play';}
  else if(p){chip.hidden=false;strikeEl('meteor-chip-text').textContent='Meteor descending · too late to cancel';if(chipCancel)chipCancel.disabled=true;}
  else chip.hidden=true;}`,
` const chip=strikeEl('meteor-chip');
 if(chip){
  if(p&&p.phase==='countdown'){chip.hidden=false;strikeEl('meteor-chip-text').textContent='Meteor · '+(p.launchAt-strikeWorld.tick)+' ticks to descent · tap to cancel';chip.disabled=mode!=='play';}
  else if(p){chip.hidden=false;strikeEl('meteor-chip-text').textContent='Meteor descending · too late to cancel';chip.disabled=true;}
  else chip.hidden=true;}`);

// --- Change 2: clicking the chip runs the same cancel path as the
// strike panel's Cancel button. ---
rep("strikeEl('strike-cancel').onclick=()=>cancelStrike();strikeEl('meteor-cancel').onclick=()=>cancelStrike();",
    "strikeEl('strike-cancel').onclick=()=>cancelStrike();strikeEl('meteor-chip').onclick=()=>cancelStrike();");

// --- Change 1: split-button markup at the spawn tool's point of
// use — #spawn-aim keeps its id/behaviour; the caret and the (JS-
// populated) menu are attached beside it. ---
rep('<button id="spawn-aim" aria-pressed="false">Place spawn on terrain</button>',
    '<span id="spawn-split" style="position:relative;display:inline-flex;flex:1;min-width:52px"><button id="spawn-aim" data-testid="spawn-aim" aria-pressed="false">Place spawn on terrain</button><button id="spawn-species-caret" data-testid="spawn-species-caret" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="spawn-species-menu" aria-label="Choose spawn species" style="flex:none;min-width:44px;min-height:44px;padding:4px 10px">▾</button><span id="spawn-species-menu" data-testid="spawn-species-menu" role="menu" aria-label="Spawn species" hidden style="position:absolute;top:calc(100% + 4px);right:0;z-index:80;min-width:200px;background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:4px;box-shadow:0 10px 28px rgba(0,0,0,.55)"></span></span>');

// --- Change 1: the D-01 arm status now points at the dropdown
// beside the button instead of sending the user to the panel. ---
rep("directToolFeedback((tool==='spawn'?('Spawn · '+spawnSpeciesName()+' · change species in the spawn panel'):('Attraction beacon · '+worldEl('laser-scope').value+' · no heat'))+' · select terrain or Escape');",
    "directToolFeedback((tool==='spawn'?('Spawn · '+spawnSpeciesName()+' · change species with the ▾ beside Place spawn'):('Attraction beacon · '+worldEl('laser-scope').value+' · no heat'))+' · select terrain or Escape');");

// --- Change 1: two-way sync anchor — syncSpawnTools also refreshes
// the split-button menu, so every selection path (panel select,
// Swarm Worms button, checkpoint apply) reflects on the control. ---
rep('function syncSpawnTools(){',
    'function syncSpawnTools(){if(typeof syncSpawnMenu===\'function\')syncSpawnMenu();');

// --- Change 1: the select's change handler also syncs the menu
// directly (covers the early-return path in syncSpawnTools), its
// restatement points at the dropdown, and the menu machinery is
// wired here, where the spawn controls are initialised. ---
rep("worldEl('spawn-species').onchange=()=>{syncSpawnTools();if(state.worldTool==='spawn'&&!wormsFixed)directToolFeedback('Spawn · '+spawnSpeciesName()+' · select terrain or Escape · change species in the spawn panel');};",
`worldEl('spawn-species').onchange=()=>{syncSpawnTools();syncSpawnMenu();if(state.worldTool==='spawn'&&!wormsFixed)directToolFeedback('Spawn · '+spawnSpeciesName()+' · select terrain or Escape · change species with the ▾ beside Place spawn');};
// R264_RAIL_CONTROLS_BEGIN
// Spawn split-button species menu (EvoForge-private #33, owner
// direction 2026-12-22). Items are built from the #spawn-species
// options themselves — one source of truth for the species list.
// All element lookups are lazy so early syncSpawnTools() calls
// (initialisation, the worms path) are safe before this block runs.
function spawnMenuEl(){return worldEl('spawn-species-menu');}
function spawnCaretEl(){return worldEl('spawn-species-caret');}
function syncSpawnMenu(){const menu=spawnMenuEl(),caret=spawnCaretEl(),sel=worldEl('spawn-species');if(!sel)return;if(caret)caret.setAttribute('aria-label','Choose spawn species · current: '+spawnSpeciesName());if(!menu)return;const cur=String(sel.value);for(const item of menu.children){const on=item.dataset.value===cur;item.setAttribute('aria-checked',String(on));item.textContent=(on?'✓ ':'')+item.dataset.name;}}
function buildSpawnMenu(){const menu=spawnMenuEl(),sel=worldEl('spawn-species');if(!menu||!sel)return;menu.textContent='';for(const opt of sel.options){const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked','false');b.dataset.value=opt.value;b.dataset.name=opt.textContent.trim();b.setAttribute('data-testid','spawn-species-option');b.style.cssText='display:block;width:100%;min-height:44px;padding:10px 12px;text-align:left;font-size:11px';b.addEventListener('click',()=>chooseSpawnSpecies(opt.value));menu.appendChild(b);}syncSpawnMenu();}
function spawnMenuOpen(){const menu=spawnMenuEl();return !!menu&&!menu.hidden;}
function openSpawnMenu(){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;syncSpawnMenu();menu.hidden=false;caret.setAttribute('aria-expanded','true');const items=[...menu.children];const cur=items.find(i=>i.getAttribute('aria-checked')==='true')||items[0];if(cur)cur.focus();}
function closeSpawnMenu(refocus){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;menu.hidden=true;caret.setAttribute('aria-expanded','false');if(refocus)caret.focus();}
function chooseSpawnSpecies(value){const sel=worldEl('spawn-species');if(sel&&String(sel.value)!==String(value)){sel.value=String(value);sel.dispatchEvent(new Event('change'));}syncSpawnMenu();closeSpawnMenu(true);}
buildSpawnMenu();
{const caret=spawnCaretEl(),menu=spawnMenuEl();
 if(caret&&menu){
  caret.addEventListener('click',()=>{spawnMenuOpen()?closeSpawnMenu(false):openSpawnMenu();});
  caret.addEventListener('keydown',e=>{if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!spawnMenuOpen()){e.preventDefault();openSpawnMenu();}});
  menu.addEventListener('keydown',e=>{
   const items=[...menu.children];const idx=items.indexOf(document.activeElement);
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSpawnMenu(true);}
   else if(e.key==='ArrowDown'){e.preventDefault();(items[idx+1]||items[0]).focus();}
   else if(e.key==='ArrowUp'){e.preventDefault();(items[idx-1]||items[items.length-1]).focus();}
   else if(e.key==='Home'){e.preventDefault();items[0].focus();}
   else if(e.key==='End'){e.preventDefault();items[items.length-1].focus();}
   else if(e.key==='Tab'){closeSpawnMenu(false);}
  });
  document.addEventListener('pointerdown',e=>{const wrap=worldEl('spawn-split');if(spawnMenuOpen()&&wrap&&!wrap.contains(e.target))closeSpawnMenu(false);});
 }}
// R264_RAIL_CONTROLS_END`);

assert.ok(s.includes('id="spawn-species-menu"'), 'spawn species menu missing');
assert.ok(s.includes('id="spawn-species-caret"'), 'spawn species caret missing');
assert.ok(s.includes('function chooseSpawnSpecies('), 'chooseSpawnSpecies missing');
assert.ok(s.includes('tap to cancel'), 'chip tap-to-cancel label missing');
assert.ok(s.includes("strikeEl('meteor-chip').onclick=()=>cancelStrike();"), 'chip cancel wiring missing');
assert.ok(!s.includes('meteor-cancel'), 'retired meteor-cancel element still referenced');
assert.ok(!s.includes('change species in the spawn panel'), 'stale D-01 panel wording present');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('rail-controls-r264-evidence', { recursive: true });
await writeFile('rail-controls-r264-evidence/patch.json', JSON.stringify({
  scope: 'R264 rail controls (EvoForge-private #33 comment 7945854305, owner directions 2026-12-22): (1) spawn split button — the panel Aim button #spawn-aim gains an attached caret opening a species menu at the point of use; items are built from the #spawn-species options (single source of truth), choosing one sets the select and dispatches its change event so syncSpawnTools and the D-01 arm-status restatement run unchanged, and panel/worms/programmatic selection changes reflect back on the menu (checked item) and the caret aria-label via syncSpawnMenu; menu has aria-haspopup/expanded, menuitemradio items, Escape/arrow/Home/End/Tab and click-outside behaviour, >=44px caret and items; panel spawn flow, anchors and the Swarm Worms button untouched. (2) The D-02 meteor countdown chip is now itself a single <button id="meteor-chip"> tap target wired to the same cancelStrike() as the panel Cancel button (kept as second path): countdown label "Meteor · N ticks to descent · tap to cancel", descent label "Meteor descending · too late to cancel" with the chip disabled; the inner #meteor-cancel element is retired, superseded by data-testid="meteor-chip". UI layer only; no simulation, RPC schema, or wasm change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R264 patch applied:', H(original), '->', H(s));
