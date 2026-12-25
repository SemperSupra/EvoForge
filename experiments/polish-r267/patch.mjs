// R267 ALife layer (EvoForge-private #31 comment 8062212360 — Paco's
// delegated checklist run on the r266 preview; owner disposition
// 2026-12-25 10:43 CET: fix all three CONCERNs, then the owner's
// check runs on r267). Chained AFTER
// experiments/coherent-journeys-r266/patch.mjs in the integrated
// package; input is the exact r266 output (sha256 ff1487c7…).
// UI/presentation layer only — no simulation, RPC schema, or wasm
// change (hash-asserted in the workflow).
//
//   FIX 1 — Spawn species menu vs the camera dock at short heights.
//       Root cause, established by DOM measurement on the r266
//       bytes: the menu lives inside the tool stack — #spawn-split →
//       #strike-panel → #world-tool-dock → #viewport-tool-stack —
//       and the strike panel / tool dock clip their overflow, so the
//       part of the absolutely-positioned menu extending past the
//       dock's box is neither painted nor hit-testable there; the
//       camera controls (later siblings in the same stack) win the
//       hit test at those points (checklist: items 5–6 centres hit
//       #cam-up / #camera-controls at 800px; at 700px the menu also
//       ran past the viewport bottom, edge at 723px). No z-index
//       inside that subtree can fix clipping. The menu therefore
//       becomes a portal while open: openSpawnMenu measures the
//       caret, picks the direction with the fit, caps the height to
//       the space actually available in that direction (its own
//       scroll inside the cap, as before), moves the menu to
//       document.body with position:fixed coordinates clamped to
//       the viewport, and closeSpawnMenu — the funnel for every
//       close path — restores it to #spawn-split and clears the
//       positioning. The pointerdown outside-close handler now also
//       treats the portaled menu as inside, so a press on an item
//       cannot close the menu before the click lands. Item size,
//       keyboard behaviour, checked-item sync and data-testid hooks
//       unchanged; data-direction still recorded.
//   FIX 2 — Pause-save toast observability. The r266 batch wired the
//       save toast into setPaused, but it fired at the START of the
//       pause handler — before the phase flip — and showToast
//       started its 5s auto-dismiss immediately. On a loaded main
//       thread the pause can land (and the toast's lifetime elapse)
//       before the toast is ever painted; the checklist run sampled
//       a written checkpoint with no toast observable. The toast now
//       fires as the LAST step of setPaused, after the phase has
//       flipped, still exactly once and only when the checkpoint
//       write succeeded; and showToast starts the dismiss countdown
//       on the next animation frame, so every verdict toast's 5s is
//       5s of painted time. Checked and deliberately unchanged: the
//       page-hide paths (visibilitychange/pagehide call
//       saveCheckpoint('page-hide') directly with no toast — a toast
//       raised while the page is going away can never be seen, and
//       the persisted-bfcache pagehide path goes through setPaused,
//       which toasts once via the same wiring) and the RPC
//       saveCheckpoint (programmatic surface, no UI toast by design).
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), 'ff1487c72a7f2272eeee46321d2c2663b8702cccf596ae2d1ec1758566f01226'); // exact r266 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }

// --- FIX 1a: the menu portals to <body> with viewport-fit fixed geometry.
rep("function openSpawnMenu(){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;syncSpawnMenu();menu.hidden=false;const r=caret.getBoundingClientRect();const below=window.innerHeight-r.bottom,above=r.top,need=menu.offsetHeight+8;const up=below<need&&above>below;menu.style.top=up?'auto':'calc(100% + 4px)';menu.style.bottom=up?'calc(100% + 4px)':'auto';menu.dataset.direction=up?'up':'down';caret.setAttribute('aria-expanded','true');const items=[...menu.children];const cur=items.find(i=>i.getAttribute('aria-checked')==='true')||items[0];if(cur)cur.focus();}",
    "function openSpawnMenu(){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;syncSpawnMenu();menu.hidden=false;menu.style.maxHeight='none';const need=menu.scrollHeight+8,w=menu.offsetWidth;const r=caret.getBoundingClientRect();const below=window.innerHeight-r.bottom-8,above=r.top-8;const up=below<need&&above>below;menu.dataset.direction=up?'up':'down';document.body.appendChild(menu);menu.style.position='fixed';menu.style.zIndex='96';menu.style.width=w+'px';menu.style.maxHeight=Math.max(132,Math.min(288,up?above:below))+'px';menu.style.left=Math.min(Math.max(8,r.right-w),window.innerWidth-w-8)+'px';menu.style.top=up?'auto':(r.bottom+4)+'px';menu.style.bottom=up?(window.innerHeight-r.top+4)+'px':'auto';caret.setAttribute('aria-expanded','true');const items=[...menu.children];const cur=items.find(i=>i.getAttribute('aria-checked')==='true')||items[0];if(cur)cur.focus();}");

// --- FIX 1b: closing restores the menu to the split button, unpositioned.
rep("function closeSpawnMenu(refocus){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;menu.hidden=true;caret.setAttribute('aria-expanded','false');if(refocus)caret.focus();}",
    "function closeSpawnMenu(refocus){const menu=spawnMenuEl(),caret=spawnCaretEl();if(!menu||!caret)return;menu.hidden=true;const split=document.getElementById('spawn-split');if(split&&menu.parentElement!==split)split.appendChild(menu);menu.style.position='';menu.style.zIndex='';menu.style.width='';menu.style.maxHeight='';menu.style.left='';menu.style.top='';menu.style.bottom='';caret.setAttribute('aria-expanded','false');if(refocus)caret.focus();}");

// --- FIX 1c: the portaled menu counts as inside for outside-close.
rep("document.addEventListener('pointerdown',e=>{const wrap=worldEl('spawn-split');if(spawnMenuOpen()&&wrap&&!wrap.contains(e.target))closeSpawnMenu(false);});",
    "document.addEventListener('pointerdown',e=>{const wrap=worldEl('spawn-split'),menu=spawnMenuEl();if(spawnMenuOpen()&&wrap&&!wrap.contains(e.target)&&!(menu&&menu.contains(e.target)))closeSpawnMenu(false);});");

// --- FIX 2a: capture the pause-save outcome; toast after the flip.
rep("  paused = value; viewDirty = true; if(value){stopThermal();if(saveCheckpoint('pause'))showToast('World setup saved on this device');}",
    "  paused = value; viewDirty = true; let pauseSaved=false; if(value){stopThermal();pauseSaved=!!saveCheckpoint('pause');}");
rep("  if (experience.phase === 'running' || experience.phase === 'paused') experience.phase = paused ? 'paused' : 'running';\n}",
    "  if (experience.phase === 'running' || experience.phase === 'paused') experience.phase = paused ? 'paused' : 'running';\n  if(pauseSaved)showToast('World setup saved on this device');\n}");

// --- FIX 2b: the dismiss countdown starts at first paint.
rep("t.onclick=()=>t.remove();stack.appendChild(t);setTimeout(()=>{t.remove();},5000);}",
    "t.onclick=()=>t.remove();stack.appendChild(t);requestAnimationFrame(()=>{setTimeout(()=>{t.remove();},5000);});}");

await mkdir('polish-r267-evidence', { recursive: true });
await writeFile(path, s);
console.log(JSON.stringify({ batch: 'R267 polish (spawn-menu portal + viewport fit; pause-save toast lands with the pause; toast countdown from first paint)', input: H(original), output: H(s) }));
