// R278 release metadata (EvoForge-private #36).
//
// Integrated candidate: color cycling for the Craft Lab
// (mosaic@3.0.0) — candidates on palettes with an authored cycle
// track (ravenna, andalusian, marine; the cool slots [1,3,6]) animate
// by palette-LUT rotation over their immutable index map, with motion
// parameters (range, rate, direction, ping-pong) carried as genome
// genes 24..27 (genome 24 -> 28; legacy genomes decode with hand-set
// defaults and are repaired to 28 at load). The favorites star now
// also selects for motion; the selection model is unchanged.
//
// This writer follows the r272 pattern: it sets the r278 values on
// BOTH the tree manifest and the paired-dist manifest and asserts the
// two then agree field-for-field. Version, channel and arenaVersion
// are asserted (they come from the R256 patch), never changed here.
// No claim is upgraded: channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r278-integrated-color-cycling-research-not-release';
const NOTES = "R278 integrated candidate: color cycling for the Craft Lab (mosaic@3.0.0) only — a candidate whose palette carries an authored cycle track (ravenna, andalusian, marine: the lightness-ordered cool slots 1/3/6) animates within its generation by rotating the track colors through a palette LUT over the candidate's immutable index map (BlendShift interpolation, prime-ring 12/13/17 phase offsets so grid neighbours never pulse in sync); all other slots and palettes stay static, and the static frame is byte-identical to the pre-cycling render. Motion is a genome trait: genes 24..27 carry range, rate, direction and ping-pong (genome grew 24 -> 28; legacy 24-gene genomes decode with hand-set defaults — full range, 0.5 steps/s, forward, wrap — and are repaired to 28 genes at load), so the r271 favorites star selects for pleasing motion with no change to the selection model. Focus view animates first; the grid animates under the same loop within the measured frame budget (see the r278 probe). Animation respects prefers-reduced-motion. ALife bytes and wasm are unchanged; Arena untouched. Research preview only; not a release.";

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
console.log('r278 release.json:', dist.version, dist.qualification);
