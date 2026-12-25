// R274 release metadata (EvoForge-private #31).
//
// Integrated candidate: the Alpine compiler pins are refreshed to the
// Alpine v3.24 index's current exact versions (containers/alpine/
// Dockerfile.compiler: nodejs 24.22.3-r0 -> 24.24.0-r0, sqlite-libs
// 3.53.4-r0 -> 3.54.1-r1; every other pin verified unchanged against the
// index) and scripts/build-alpine-candidate.sh's stale pins are refreshed
// from recomputed evidence (package_sha = sha256 of the current
// package.json; lockfile_sha re-verified unchanged; the script's node
// version assertion follows the nodejs pin; manifest_sha refreshed from
// the observed-manifest run of this exact candidate). Pins stay exact —
// this is a refresh to today's index, not a loosening. No product file
// changes: the composed site is byte-identical to the r273 candidate
// except this manifest's qualification + notes.
//
// This writer OWNS the candidate's canonical qualification + notes (the
// r271/r272 generator pattern): it sets the r274 values on BOTH the tree
// manifest and the paired-dist manifest and asserts the two then agree
// field-for-field. Version, channel and arenaVersion are asserted (they
// come from the R256 patch), never changed here. No claim is upgraded:
// channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r274-integrated-alpine-pins-research-not-release';
const NOTES = "R274 integrated candidate: the Alpine compiler image pins are refreshed to the Alpine v3.24 index's current exact versions (nodejs 24.24.0-r0, sqlite-libs 3.54.1-r1; all other Dockerfile.compiler pins verified unchanged against the index) and scripts/build-alpine-candidate.sh's stale sha pins are refreshed from recomputed evidence (package_sha recomputed from the current package.json, lockfile_sha re-verified, manifest_sha refreshed from this candidate's observed-manifest run). Qualification machinery only: product bytes are unchanged from the r273 candidate; the composed site differs only in this manifest's qualification and notes. Research preview only; not a release.";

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
console.log('r274 release.json:', dist.version, dist.qualification);
