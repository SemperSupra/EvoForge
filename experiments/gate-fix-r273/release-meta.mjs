// R273 release metadata (EvoForge-private #31).
//
// Integrated candidate: scripts/verify-dist.mjs modernized to the current
// product (r268 examples/ directory + exact example artifacts, the package
// arena identity 0.1.0-rdte.56 asserted separately from the source-shell
// identity, provenance expectations updated to this candidate line) so the
// policy-route public-qualification gate can pass on the product it exists
// to check. No product file changes: the composed site is byte-identical
// to the r272 candidate except this manifest's qualification + notes.
//
// This writer OWNS the candidate's canonical qualification + notes (the
// r271/r272 generator pattern): it sets the r273 values on BOTH the tree
// manifest and the paired-dist manifest and asserts the two then agree
// field-for-field. Version, channel and arenaVersion are asserted (they
// come from the R256 patch), never changed here. No claim is upgraded:
// channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r273-integrated-gate-fix-research-not-release';
const NOTES = "R273 integrated candidate: the dist gate (scripts/verify-dist.mjs) is modernized to the current product — the r268 examples/ directory and its seven artifacts are allowlisted exactly, the package arena identity 0.1.0-rdte.56 is asserted separately from the source-shell identity (0.1.0-rdte.16, dual 0.1.0-rdte.17), and the provenance expectations name this candidate line (0.2.0-rdte.256 / research-only) instead of the retired R107-era candidate. No check was dropped: the gate still rejects unexpected directories, unexpected artifacts, missing artifacts and any identity mismatch, proven in this batch's probe against the clean build and deliberately corrupted copies. Product bytes are unchanged from the r272 candidate; the composed site differs only in this manifest's qualification and notes. Research preview only; not a release.";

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
console.log('r273 release.json:', dist.version, dist.qualification);
