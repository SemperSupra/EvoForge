// R272 release metadata (EvoForge-private #35).
//
// Integrated candidate: one slim inter-demo tab strip on every
// surface (launcher, all five Mosaic variants, both ALife shells),
// replacing the per-surface navigation dialects; docs/USAGE.md
// describes the r271 favorites-overlay model.
//
// This writer OWNS the candidate's canonical qualification + notes
// (the r271 generator pattern): the r271 release-meta earlier in the
// chain rewrites public/release.json with its own batch's values, so
// a copy-from-tree step here would propagate the wrong batch's
// wording. This step sets the r272 values on BOTH the tree manifest
// and the paired-dist manifest and asserts the two then agree
// field-for-field. Version, channel and arenaVersion are asserted
// (they come from the R256 patch), never changed here. No claim is
// upgraded: channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r272-integrated-demo-nav-research-not-release';
const NOTES = "R272 integrated candidate: one slim inter-demo tab strip (Home + one tab per experience, current tab aria-current and inert, relative links that resolve identically at the root and under any preview subpath) now sits on every surface — launcher, all five Mosaic variants, and both ALife shells — replacing the per-surface navigation dialects (the Mosaic 'All EvoForge experiences' link and the ALife toolbars' home/Exit anchors are removed; the bars' other controls are untouched). Content start moves by no more than the strip's own height on every surface (same-harness before/after on the composed candidate: launcher grid 327px -> 367px of 800 desktop, exactly the 40px strip; Mosaic grid 207px -> 191px, the replaced nav bar was taller than the strip; ALife full toolbar 8px -> 46px and lite toolbar 0px -> 38px, exactly the 38px strip). The ALife change is shell-only (patch carrier chained after r267): simulation and wasm are unchanged. docs/USAGE.md now describes the r271 favorites-overlay model. Research preview only; not a release.";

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
console.log('r272 release.json:', dist.version, dist.qualification);
