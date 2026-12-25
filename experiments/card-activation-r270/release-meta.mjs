// R270 integrated candidate (r269 + whole-card activation,
// EvoForge-private #33 comment 8066785983; owner direction
// 2026-12-25: the launcher cards "look like and act like buttons
// but don't do anything" — build the fix): the R256 patch writes
// the paired-dist release.json with its batch-local wording. This
// step rewrites qualification + notes to this candidate's canonical
// status — the exact values the source tree ships in
// public/release.json — and asserts the two manifests then agree
// field-for-field. Version, channel and arenaVersion are asserted
// (they come from the R256 patch), never changed here. No claim is
// upgraded: channel stays research-only. This candidate does not
// touch the patch chain: the paired ALife bytes stay at the r267
// output db0b0709…, asserted in the workflow.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const distPath = 'paired/r197/dist/release.json';
const dist = JSON.parse(await readFile(distPath, 'utf8'));
const tree = JSON.parse(await readFile('public/release.json', 'utf8'));

assert.equal(dist.version, '0.2.0-rdte.256');
assert.equal(dist.channel, 'research-only');
assert.equal(dist.arenaVersion, '0.1.0-rdte.56');
assert.equal(tree.version, dist.version);
assert.equal(tree.channel, dist.channel);
assert.equal(tree.arenaVersion, dist.arenaVersion);

dist.qualification = tree.qualification;
dist.notes = tree.notes;
assert.deepEqual(dist, tree);

await writeFile(distPath, JSON.stringify(dist, null, 2) + '\n');
console.log('r270 release.json:', dist.version, dist.qualification);
