// R277 release metadata (EvoForge-private #31).
//
// Integrated candidate: the production smoke's Arena section is
// adapted to the environment's projection (owner decision (a),
// 2026-12-26, #31 comment 8080766329). The pre-r277 smoke waited 30 s
// for the launcher's full Observe/Play links, which project only with
// an eligible WebGPU adapter; SwiftShader-class headless Chromium —
// the isolated qualification container — never offers one, so that
// step could only fail there. The smoke now probes the adapter with
// the launcher's own eligibility rule, asserts the full entries when
// an adapter is present and exactly the observe-lite door (r265/r272)
// when it is not, and cross-checks the launcher's settled runtime
// receipt against the probe. Harness only: no product file changes.
//
// This writer OWNS the candidate's canonical qualification + notes
// (the r271/r272 generator pattern): it sets the r277 values on BOTH
// the tree manifest and the paired-dist manifest and asserts the two
// then agree field-for-field. Version, channel and arenaVersion are
// asserted (they come from the R256 patch), never changed here. No
// claim is upgraded: channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r277-integrated-adaptive-smoke-research-not-release';
const NOTES = "R277 integrated candidate: the production smoke's Arena section now asserts the projection the environment offers (owner decision (a), EvoForge-private #31 comment 8080766329). The launcher projects the full Observe/Play entries only with an eligible WebGPU adapter; SwiftShader-class headless Chromium — the isolated qualification container — never offers one, so the pre-r277 smoke waited 30 s for links that cannot exist there. The smoke probes the adapter with the launcher's own eligibility rule (non-fallback adapter, maxStorageBuffersPerShaderStage >= 8, default/low-power/high-performance attempts), asserts the full entries when an adapter is present and exactly the observe-lite door (r265/r272 label and href) when it is not, and cross-checks the launcher's settled runtime receipt against the probe; negative controls in the batch evidence show a corrupted lite-door href fails and a forced-present probe against a lite-only projection fails. Harness only: product bytes are unchanged from the r276 candidate; the composed site differs only in this manifest's qualification and notes. Research preview only; not a release.";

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
console.log('r277 release.json:', dist.version, dist.qualification);
