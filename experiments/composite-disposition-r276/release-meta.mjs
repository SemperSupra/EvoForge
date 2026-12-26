// R276 release metadata (EvoForge-private #31).
//
// Integrated candidate: the owner's composite Trivy disposition
// (2026-12-26, #31 comment 8079735237) is implemented, completing the
// policy-regime repair. (1) Base refresh: the Alpine base image digest
// pin in scripts/build-alpine-candidate.sh was verified already-current
// (alpine:3.24 = 3.24.4, the newest 3.24 point release; registry
// evidence in the batch record) — no 3.24 point release carries the
// fixed busybox/OpenSSL in its minirootfs, so the refresh is realized
// as exact-version pins in containers/alpine/Dockerfile.compiler for
// the five base-inherited packages at the Alpine v3.24 index's current
// versions (busybox/busybox-binsh/ssl_client 1.37.0-r35,
// libcrypto3/libssl3 3.5.10-r0, plus zlib 1.4-r0 for the one os-pkg
// MEDIUM), clearing all 13 OS-package HIGHs and the OS MEDIUM/LOW tail.
// (2) Scoped exception: the 23 HIGHs inside npm 12.2.3's bundled
// dependencies (tar 7.5.22 ×22, promzard 4.0.0 ×1 — no clearing npm
// release exists; enumeration #31 comment 8078943602) are excepted
// per-CVE in policy/tooling-vuln-exceptions.json, enforced by
// scripts/scan-gate.py in public-qualification.yml: zero CRITICAL
// unconditional, zero HIGH outside the list, stale entries fail.
// No product file changes: the composed site is byte-identical to the
// r275 candidate except this manifest's qualification + notes.
//
// This writer OWNS the candidate's canonical qualification + notes (the
// r271/r272 generator pattern): it sets the r276 values on BOTH the tree
// manifest and the paired-dist manifest and asserts the two then agree
// field-for-field. Version, channel and arenaVersion are asserted (they
// come from the R256 patch), never changed here. No claim is upgraded:
// channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r276-integrated-composite-disposition-research-not-release';
const NOTES = "R276 integrated candidate: the composite Trivy disposition (owner decision, EvoForge-private #31) completes the regime repair. The 13 fixable OS-package HIGHs are cleared by exact-version pins in the Alpine compiler Dockerfile at the v3.24 index's current versions (busybox 1.37.0-r35, OpenSSL 3.5.10-r0, zlib 1.4-r0; the base image digest was verified already-current at Alpine 3.24.4, whose minirootfs predates the fixes). The 23 HIGHs bundled inside npm 12.2.3 (tar, promzard — no clearing npm release exists) are excepted per-CVE in policy/tooling-vuln-exceptions.json and enforced by scripts/scan-gate.py: zero CRITICAL unconditional, zero HIGH outside the list, stale entries fail the gate. Qualification machinery only: product bytes are unchanged from the r275 candidate; the composed site differs only in this manifest's qualification and notes. Research preview only; not a release.";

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
console.log('r276 release.json:', dist.version, dist.qualification);
