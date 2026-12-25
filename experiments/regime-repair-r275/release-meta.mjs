// R275 release metadata (EvoForge-private #31).
//
// Integrated candidate: the regime repair is completed. The lockfile's
// single CRITICAL audit finding (cross-spawn command injection on
// Windows, GHSA-ghv9-86vm-4v8m; the same bump clears the high-severity
// GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f) is remediated by updating
// cross-spawn 7.0.6 -> 7.1.2 — the only package-lock entry changed by
// npm audit fix (run 51858932696 diagnostic evidence: 1 entry moved,
// package.json untouched, re-audit clean) — and
// scripts/build-alpine-candidate.sh's lockfile_sha is re-pinned to the
// remediated lockfile. Public-qualification's isolated-browser Chromium
// pin is refreshed to the Alpine v3.24 index's current exact version
// (158.0.8127.36-r0 -> 158.0.8127.107-r0; index tarball sha256
// 6125e364…, unchanged since the r274 capture). No product file
// changes: the composed site is byte-identical to the r274 candidate
// except this manifest's qualification + notes.
//
// This writer OWNS the candidate's canonical qualification + notes (the
// r271/r272 generator pattern): it sets the r275 values on BOTH the tree
// manifest and the paired-dist manifest and asserts the two then agree
// field-for-field. Version, channel and arenaVersion are asserted (they
// come from the R256 patch), never changed here. No claim is upgraded:
// channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r275-integrated-regime-repair-research-not-release';
const NOTES = "R275 integrated candidate: the regime repair is completed. The lockfile's single CRITICAL audit finding (cross-spawn command injection on Windows, GHSA-ghv9-86vm-4v8m; the same bump also clears the high-severity GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f advisories) is remediated by updating cross-spawn 7.0.6 to 7.1.2 — the only package-lock entry changed by npm audit fix, package.json untouched; npm audit --audit-level=low now reports zero vulnerabilities — and scripts/build-alpine-candidate.sh's lockfile_sha is re-pinned to the remediated lockfile. Public-qualification's isolated-browser Chromium pin is refreshed to the Alpine v3.24 index's current exact version (158.0.8127.107-r0). Qualification machinery and dependency pins only: product bytes are unchanged from the r274 candidate; the composed site differs only in this manifest's qualification and notes. Research preview only; not a release.";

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
console.log('r275 release.json:', dist.version, dist.qualification);
