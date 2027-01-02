// R281 release metadata (EvoForge-private #41).
//
// Integrated candidate: Hybrid Founders for ALife — cross-archetype
// genome crosses at the JS seed layer only (the frozen compiled.wasm
// and sim semantics are untouched). A Hybrid Founders panel beside the
// r125 scene lab composes a founder genome from two of the six
// archetypes (block splice / directional / per-gene blend / backcross
// over the 16-gene, four-block genome), previews it block-coloured by
// donor, and seeds hybrid founders alongside both parents' canonical
// founders. The child occupies its host species' slot and wears the
// host's body and telemetry identity; compositions are labelled
// "hybrid composition" in the scene recipe, and the r125 canonical
// check is extended to registered hybrid definitions, not bypassed.
//
// This writer follows the r278 pattern: it sets the r281 values on
// BOTH the tree manifest and the paired-dist manifest and asserts the
// two then agree field-for-field. Version, channel and arenaVersion
// are asserted (they come from the R256 patch), never changed here.
// No claim is upgraded: channel stays research-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const QUALIFICATION = 'r281-integrated-hybrid-founders-research-not-release';
const NOTES = "R281 integrated candidate: Hybrid Founders for ALife (seed layer only; compiled.wasm and simulation semantics unchanged). Beside the scene lab, a Hybrid Founders panel crosses two of the six creature archetypes at the genome level — block splice, directional (traits+physio donor vs affinity/diet donor, both orders), per-gene blend, and backcross over the 16-gene four-block genome — previews the child's genes block-coloured by donor parent, and seeds hybrid founders into a world alongside both parents' canonical founders, where the frozen sim's own fission and mutation propagate the crossed genome. Honesty limits, stated in the panel itself: the child lives in its host species' slot and wears the host's body plan and telemetry identity (there is no seventh species slot); parentage is recorded JS-side and compositions are labelled 'hybrid composition' in the scene recipe; per-creature sterility inside the sim cannot be expressed at this layer, so a sterile cross honestly means specimen-only — registered and previewed, never seeded. The scene lab's canonical-genome check is extended to registered hybrid definitions (a hybrid genome is admitted only if it is exactly the recorded cross of its recorded parents), never bypassed. Flora remains a resource field with no genome and is never a hybrid parent. Research preview only; not a release.";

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
console.log('r281 release.json:', dist.version, dist.qualification);
