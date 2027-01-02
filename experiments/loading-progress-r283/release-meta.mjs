// R283 release metadata (EvoForge-private #42).
//
// Integrated candidate: ONE shared loading-progress component
// (createEfLoading in src/ui/chrome.mjs) wired into every surface's
// real load path. In the ALife shell the component is injected
// verbatim from chrome.mjs and driven by the load path's real events —
// graphics probe, world-data preparation, ecosystem build, backend
// init (where the wasm fetch/compile happens, inside the backend
// worker), first frame — plus the respawn/reset path watched on
// resetEpoch and phase. Progress is stage completion only: no timer
// ever advances the bar, and 100% is reached only at the first frame.
// The launcher and the Mosaic app carry the same component in its
// threshold-gated indeterminate boot form (shown only if boot exceeds
// ~300ms), ended at each surface's real completion point. The frozen
// compiled.wasm and simulation semantics are unchanged.
//
// This writer follows the r278/r281 pattern: it sets the r283 values
// on BOTH the tree manifest and the paired-dist manifest and asserts
// the two then agree field-for-field. Version, channel and
// arenaVersion are asserted (they come from the R256 patch), never
// changed here. No claim is upgraded: channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r283-integrated-loading-progress-research-not-release';
const NOTES = "R283 integrated candidate: a shared loading-progress indicator for the whole EvoForge surface set (EvoForge-private #42, an early-landed piece of the board-wide corrective programme). One component — createEfLoading in src/ui/chrome.mjs — three honest treatments. ALife (the felt need): the component is injected verbatim into the shell and driven by weighted stages that complete only on the load path's real events (graphics probe resolves; world data prepared; ecosystem built; simulation backend initialised, which is where the compiled.wasm fetch and compile happen inside the backend worker; first frame rendered), so the bar never creeps on a timer and reaches 100% only when the first frame is on screen; world resets show it again, watched on the shell's own reset epoch and phase. Launcher and Mosaic (Craft Lab and the other variants): the same component in a threshold-gated indeterminate boot form — it appears only if boot takes longer than about 300ms and is dismissed at each surface's real completion point (the launcher's initial graphics check settling; the Mosaic session bootstrap's first population render) — fast loads show nothing, and no surface invents stages it cannot measure. The indicator is a native progressbar (aria-valuenow only when determinate, the current stage as its value text), theme-aware, and stills under prefers-reduced-motion. compiled.wasm and simulation semantics are unchanged. Research preview only; not a release.";

const distPath = 'paired/r197/dist/release.json';
const dist = JSON.parse(await readFile(distPath, 'utf8'));
const tree = JSON.parse(await readFile('public/release.json', 'utf8'));

assert.equal(dist.version, '0.2.0-rdte.256');
assert.equal(dist.channel, 'research-only');
assert.equal(dist.arenaVersion, '0.1.0-rdte.56');
assert.equal(tree.version, dist.version);
assert.equal(tree.channel, dist.channel);
assert.equal(tree.arenaVersion, dist.arenaVersion);

tree.qualification = QUALIFICATION;
tree.notes = NOTES;
dist.qualification = tree.qualification;
dist.notes = tree.notes;
assert.deepEqual(dist, tree);

await writeFile('public/release.json', JSON.stringify(tree, null, 2) + '\n');
await writeFile(distPath, JSON.stringify(dist, null, 2) + '\n');
console.log('r283 release.json:', dist.version, dist.qualification);
