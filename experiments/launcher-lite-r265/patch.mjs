// R265 species-menu placement (EvoForge-private #31 comment
// 8058320832 — Paco's delegated review of the r264 preview, CONCERN 2).
// Chained AFTER experiments/rail-controls-r264/patch.mjs in the
// integrated package; input is the exact r264 output (sha256
// 82819f6a…). UI layer only — no simulation, RPC schema, or wasm
// change (hash-asserted in the workflow).
//
// The r264 spawn species menu opens downward from the caret in the
// right-hand dock; at ordinary viewport heights its lower items run
// under the camera-control dock at the bottom of the screen (only
// ~2.5 of 6 items visible as opened at 800px; the rest needed panel
// scrolling). Fix, two parts:
//   1. openSpawnMenu() now measures before it commits: after
//      unhiding, it compares the space below the caret with the
//      menu's own height. When the space below is insufficient and
//      the space above is larger, the menu opens UPWARD (anchored
//      to the caret's top edge) instead of downward; the chosen
//      direction is recorded on the menu as data-direction for
//      probes and future debugging.
//   2. As a fallback for very short viewports the menu's height is
//      capped (min(288px, 60vh)) with its OWN vertical scroll, so
//      items are never dependent on scrolling the surrounding
//      panel. Six 44px items plus padding total 272px, under the
//      cap, so in practice no internal scroll appears either.
// Item size (>=44px), Escape/arrow/Home/End/Tab behaviour,
// click-outside close, the checked-item sync and the WP-E
// data-testid hooks are all unchanged.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '82819f6a7451400bd9055f131ebdd0e084dddf299bde681406308c4e0b292e5e'); // exact r264 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }

// --- Part 2 (markup): cap the menu height with its own scroll. ---
rep('top:calc(100% + 4px);right:0;z-index:80;min-width:200px;',
    'top:calc(100% + 4px);right:0;z-index:80;min-width:200px;max-height:min(288px,60vh);overflow-y:auto;');

// --- Part 1 (behaviour): open upward when the space below the
// caret cannot hold the menu and the space above is larger. ---
rep("function openSpawnMenu(){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;syncSpawnMenu();menu.hidden=false;caret.setAttribute('aria-expanded','true');const items=[...menu.children];const cur=items.find(i=>i.getAttribute('aria-checked')==='true')||items[0];if(cur)cur.focus();}",
`function openSpawnMenu(){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;syncSpawnMenu();menu.hidden=false;const r=caret.getBoundingClientRect();const below=window.innerHeight-r.bottom,above=r.top,need=menu.offsetHeight+8;const up=below<need&&above>below;menu.style.top=up?'auto':'calc(100% + 4px)';menu.style.bottom=up?'calc(100% + 4px)':'auto';menu.dataset.direction=up?'up':'down';caret.setAttribute('aria-expanded','true');const items=[...menu.children];const cur=items.find(i=>i.getAttribute('aria-checked')==='true')||items[0];if(cur)cur.focus();}`);

assert.ok(s.includes("menu.dataset.direction=up?'up':'down'"), 'menu direction logic missing');
assert.ok(s.includes('max-height:min(288px,60vh);overflow-y:auto;'), 'menu height cap missing');
assert.ok(s.includes('id="spawn-species-menu"'), 'spawn species menu missing');
assert.ok(s.includes('function chooseSpawnSpecies('), 'chooseSpawnSpecies missing');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('launcher-lite-r265-evidence', { recursive: true });
await writeFile('launcher-lite-r265-evidence/patch.json', JSON.stringify({
  scope: 'R265 species-menu placement (EvoForge-private #31 comment 8058320832, delegated-review CONCERN 2): the r264 spawn species menu opened downward in the right dock and its lower items ran under the camera-control dock (~2.5 of 6 items visible at 800px viewport height; panel scroll revealed the rest). The menu now opens upward when the space below the caret is insufficient and the space above is larger (direction measured at open time from the caret rect and the menu height, recorded as data-direction), and its height is capped at min(288px,60vh) with its own vertical scroll as a fallback for very short viewports, so all six species are reachable without scrolling the panel. Item size, keyboard behaviour, checked-item sync and data-testid hooks unchanged. UI layer only; no simulation, RPC schema, or wasm change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R265 patch applied:', H(original), '->', H(s));
