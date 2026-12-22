// R262 follow-centroid (EvoForge-private #29 follow-up; owner report at the
// r261 iPhone check, receipt #31 comment 7941964610).
// Chained AFTER experiments/rpc-contract-r260/patch.mjs in the integrated
// r261 package; input is the exact r261 output (sha256 5a47c128…).
//
// What the sampled anchor actually was (code evidence, r261 bytes):
// publishRoster builds each row's `position` from nodeData at
// arr[o+4]*12 — i.e. the position of the creature's FIRST node only (the
// head segment). The roster record (stride 8) also carries the node count
// at arr[o+5], and nodes are contiguous at 12 floats per node with the
// position at floats 0..2 — the same layout the spawn-raise pass reads
// (first=cu32[o+4], count=cu32[o+5], iterating first..first+count).
// The R256 follow camera eased toward that head point, so a creature
// swimming in a circle dragged the camera around the circle with it and
// sat off-centre in frame — Mark's hypothesis at the r261 check.
//
// Fix: publishRoster also computes `centroid`, the mean of the creature's
// node positions (geometric centre of the body; per-node mass is not
// exposed in the sampled buffers, so this is not a mass-weighted
// integral), and the lite follow target anchors to the centroid instead
// of the head node. Roster `position` itself is unchanged (head point;
// other consumers — energy overlay, laser roster — keep their semantics).
// focusTarget.position becomes the centroid anchor, so the focus marker
// and the guardian-peek base height use it too, consistently.
//
// Preserved from #29/R256: per-frame easing (tau 0.35 s) and dead zone,
// pitch/dist set only on acquisition, sampled incarnation identity
// (slot+birthTick), NOT_OBSERVED / manual-release semantics, simulation
// semantics and the wasm (untouched, hash-asserted in the workflow).
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '5a47c1284666d71bb7a9a80280cf17af07c84c8e52ecd029d0dfc105bc5de42c'); // exact r261 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }

// 1. Centroid helper, inserted immediately before publishRoster.
rep('function publishRoster(arr,count,nodeData=null,genomeData=null,sampleTick=null){',
`// R262_FOLLOW_CENTROID_BEGIN
// Body centroid of a sampled creature: mean of its node positions (nodes
// first..first+count-1, 12 floats per node, position at floats 0..2).
// Per-node mass is not exposed in the sampled buffers, so this is the
// geometric centre of the body, not a mass-weighted integral. Falls back
// to the sampled first-node (head) position when node data is missing or
// degenerate, preserving the pre-R262 anchor in that case.
function rosterCentroid(nodeData,firstFloat,count,fallback){if(!nodeData||!fallback)return fallback;const n=count|0;if(!(n>1)||n>4096)return fallback;let sx=0,sy=0,sz=0;for(let j=0;j<n;j++){const k=firstFloat+j*12;if(k+2>=nodeData.length)return fallback;sx+=nodeData[k];sy+=nodeData[k+1];sz+=nodeData[k+2];}const c=[sx/n,sy/n,sz/n];return c.every(Number.isFinite)?c:fallback;}
// R262_FOLLOW_CENTROID_END
function publishRoster(arr,count,nodeData=null,genomeData=null,sampleTick=null){`);

// 2. Compute the centroid alongside the head position in the roster row.
rep('const first=arr[o+4]*12,position=nodeData&&first+2<nodeData.length?Array.from(nodeData.subarray(first,first+3)):null;',
    'const first=arr[o+4]*12,position=nodeData&&first+2<nodeData.length?Array.from(nodeData.subarray(first,first+3)):null,centroid=rosterCentroid(nodeData,first,arr[o+5],position);');

// 3. Carry the centroid on the roster row (additive field).
rep('birthTick:arr[o+6],energy:arr[o],fallState:arr[o+7],position,diet,',
    'birthTick:arr[o+6],energy:arr[o],fallState:arr[o+7],position,centroid,diet,');

// 4. Follow acquisition anchors to the centroid, not the head node.
rep('position:r.position.slice(),sampleTick:rosterSampleTick}',
    'position:(r.centroid||r.position).slice(),sampleTick:rosterSampleTick}');

// 5. Per-sample follow updates re-anchor to the latest centroid.
rep('else{focusTarget={...focusTarget,position:r.position.slice(),sampleTick};',
    'else{focusTarget={...focusTarget,position:(r.centroid||r.position).slice(),sampleTick};');

// 6. Focus scope text states the anchor honestly.
rep("scope:'document-scoped sampled camera only; marker is sampled position, not continuous head tracking; no simulation action'",
    "scope:'document-scoped sampled camera only; camera anchor and marker use the sampled body centroid (mean of node positions), not the head node or continuous tracking; no simulation action'");

assert.ok(s.includes('function rosterCentroid('), 'centroid helper missing');
assert.equal((s.match(/rosterCentroid\(nodeData,first,arr\[o\+5\],position\)/g) || []).length, 1);
assert.equal((s.match(/\(r\.centroid\|\|r\.position\)\.slice\(\)/g) || []).length, 2, 'both follow anchor sites must use the centroid');
assert.ok(s.includes("schema:'evoforge.creature-focus.v1'"), 'focus schema string must be preserved');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('follow-centroid-r262-evidence', { recursive: true });
await writeFile('follow-centroid-r262-evidence/patch.json', JSON.stringify({
  scope: 'R262 follow-centroid (EvoForge-private #29 follow-up): roster rows gain an additive centroid field (mean of the creature node positions from the sampled node buffer); the observe-lite follow target and focus marker anchor to the centroid instead of the first-node (head) position. R256 easing/dead-zone/acquisition/identity/release semantics unchanged; no simulation or schema change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R262 patch applied:', H(original), '->', H(s));
