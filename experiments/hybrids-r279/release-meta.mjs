// R279 release metadata (EvoForge-private #38, plus the bundled
// lens-defaults change set receipted on #36).
//
// Integrated candidate: hybrid cross-breeding for the Craft Lab
// (mosaic@3.0.0) — a Hybrid Lab panel crosses two parents of
// different types (subject x palette x technique) in every mode on
// one fixed pair (block splice, both directional crosses, per-gene
// blend, three spatial chimeras, two backcrosses), with fertility
// (the mule rule) and hybrid-vigor toggles and type-distance
// compatibility classes; children found new Library lineages and
// never enter the GA population. Bundled defaults change (rings /
// radar, #36 diagnostic 8313088597): one default metric filter ring
// (saturation >= 40%), radar defaults to individual points, cluster
// merge distance 32 -> 14, default angle axis saturation.
//
// This writer follows the r272/r278 pattern: it sets the r279 values
// on BOTH the tree manifest and the paired-dist manifest and asserts
// the two then agree field-for-field. Version, channel and
// arenaVersion are asserted (they come from the R256 patch), never
// changed here. No claim is upgraded: channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r279-integrated-hybrids-research-not-release';
const NOTES = "R279 integrated candidate: hybrid cross-breeding for the Craft Lab (mosaic@3.0.0) only, plus lens default fixes. The Hybrid Lab (below the rings and radar) takes two parents of different types — a type is subject x palette family x construction technique as decode() carries them — and shows the child of every cross mode side by side on the same pair under the same per-mode seeds: block splice over the engine's crossover segments; directional crosses both ways (structure+pattern genes from the structure donor, surface+animation genes from the surface donor; liger is not tigon); per-gene blend on a private stream; chimeras that partition the artwork itself (horizontal bands, quadrants, Voronoi ownership cells) over a directional-cross genome; and backcrosses that breed the directional child back toward one parent while keeping a chosen trait group from the other. Compatibility is type distance: one differing axis is a close cross, two is kin, three (alien) is refused in the UI with the reason shown. Toggles: fertility — sterile children are saved to the Library but can never be selected as parents (the mule rule, enforced in parent eligibility, not just labelled); hybrid vigor — F1 continuous trait ranges expand x5/4, F2 narrows x3/4, categorical genes never move. Hybrids found NEW lineages in the Library (provenance carries mode, lineage id and F-generation); they never enter the GA population, and every cross runs on a private content-seeded stream consuming zero shared GA draws, so recorded lineages and the r268 regeneration regime are untouched. Bundled, separately receipted on EvoForge-private #36: the Reality Rings gain one default view-filter ring (saturation >= 40% — the only metric whose 40% split stays non-degenerate in every measured generation; the unfiltered funnel was [0,0,16,0] throughout) and the population radar defaults to individual points with saturation as the angle axis and a 14-unit cluster merge distance (was 32, which merged the whole population into one glyph in 31 of 32 measured generations). Defaults only: every metric computation, ring geometry and user-selectable alternative is unchanged. Cross-engine hybrids are NOT_RUN (the alife-field engine is design-stage, #37). ALife bytes and wasm are unchanged; Arena untouched. Research preview only; not a release.";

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
console.log('r279 release.json:', dist.version, dist.qualification);
