// R281 hybrid-founders harness (node, no browser): proves the operator
// layer of experiments/hybrid-founders-r281/hybrids.mjs against the
// paired ALife shell itself —
//  (a) the module's archetype genomes equal the shell's base arrays
//      gene-for-gene (the shell is the canonical source);
//  (b) for every ordered parent pair and every mode, the child's genes
//      match the recorded block provenance exactly (blend = exact
//      fround mean of the parents);
//  (c) hybrid definitions round-trip through the extended canonical
//      check (validateHybridDefinition), and tampered genomes or
//      provenance are refused;
//  (d) the admission path enforces creature/node budgets.
// The in-shell seeding proof (seeded buffers, canonical-prefix identity,
// specimen absence) is the r281 browser probe's job; this harness is the
// operator-level half of the evidence bar (EvoForge-private #41).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import HybridFounders from './hybrids.mjs';

const { ARCHETYPES, BLOCKS, MODES, archetypeById, genomeOf, crossGenomes, makeHybridDefinition, validateHybridDefinition, admitHybrid } = HybridFounders;
const rows = [];
const check = (id, fn) => { fn(); rows.push(id); console.log('PASS', id); };

// (a) Archetype fidelity vs the paired shell's own base arrays.
const html = await readFile('paired/r197/dist/experiences/alife/index.html', 'utf8');
const readArray = name => {
  const i = html.indexOf('const ' + name + ' = [');
  assert.ok(i >= 0, name + ' not found in paired shell');
  const end = html.indexOf('];', i);
  return Function('return ' + html.slice(i + ('const ' + name + ' = ').length, end + 1))();
};
const shellBlocks = {
  affinity: readArray('baseAffinities'),
  diet: readArray('baseDiets'),
  traits: readArray('baseTraits'),
  physio: readArray('basePhysio')
};
check('archetypes/equal-shell-base-arrays', () => {
  assert.equal(ARCHETYPES.length, 6);
  for (const a of ARCHETYPES) for (const b of BLOCKS) {
    assert.deepEqual(a.genome[b.id].map(Math.fround), shellBlocks[b.id][a.slot].map(Math.fround), a.id + ' ' + b.id);
  }
});

// (b) Provenance exactness across the full cross matrix.
check('cross/full-matrix-provenance', () => {
  const variants = [
    ['splice', {}], ['splice', { blockMap: { affinity: 'B', diet: 'B', traits: 'A', physio: 'A' } }],
    ['directional', { structure: 'A' }], ['directional', { structure: 'B' }],
    ['blend', {}],
    ['backcross', { target: 'A', keepBlocks: ['diet'] }],
    ['backcross', { target: 'B', keepBlocks: ['traits', 'physio'] }]
  ];
  let crosses = 0;
  for (const a of ARCHETYPES) for (const b of ARCHETYPES) {
    if (a.id === b.id) continue;
    for (const [mode, opts] of variants) {
      const { genome, blockSource, provenance } = crossGenomes(a, b, mode, opts);
      assert.equal(genome.length, 16);
      for (const blk of BLOCKS) for (let k = 0; k < 4; k++) {
        const i = blk.offset + k, src = blockSource[blk.id];
        const expected = src === 'blend'
          ? Math.fround((a.genome[blk.id][k] + b.genome[blk.id][k]) / 2)
          : (src === 'A' ? a : b).genome[blk.id][k];
        assert.equal(Math.fround(genome[i]), Math.fround(expected), `${a.id}x${b.id} ${mode} gene ${i}`);
        assert.equal(provenance[i], src);
      }
      crosses++;
    }
  }
  assert.equal(crosses, 6 * 5 * variants.length);
});

// (c) Definition round-trip + tamper refusal (the extended canonical check).
check('definitions/validate-and-tamper', () => {
  const cases = [
    { parentA: 'swarm-worm', parentB: 'bramble-urchin', mode: 'splice', host: 'swarm-worm' },
    { parentA: 'mimic-angler', parentB: 'lantern-jelly', mode: 'directional', structure: 'B', host: 'lantern-jelly' },
    { parentA: 'wall-centipede', parentB: 'slime-amoeba', mode: 'blend', host: 'slime-amoeba' },
    { parentA: 'slime-amoeba', parentB: 'swarm-worm', mode: 'backcross', target: 'B', keepBlocks: ['physio'], host: 'swarm-worm' }
  ];
  for (const c of cases) {
    const def = makeHybridDefinition({ ...c, seed: 42 });
    assert.deepEqual(validateHybridDefinition(def), { ok: true, errors: [] }, def.id);
    const tampered = structuredClone(def);
    tampered.genome.traits[0] += 1;
    assert.equal(validateHybridDefinition(tampered).ok, false, 'tampered genome accepted');
    const lied = structuredClone(def);
    lied.provenance.blocks.affinity = lied.provenance.blocks.affinity === 'A' ? 'B' : 'A';
    if (c.mode !== 'blend') assert.equal(validateHybridDefinition(lied).ok, false, 'tampered provenance accepted');
    const wrongHost = structuredClone(def);
    wrongHost.slot = (wrongHost.slot + 1) % 6;
    assert.equal(validateHybridDefinition(wrongHost).ok, false, 'wrong host slot accepted');
  }
});

// (d) Admission budgets + determinism.
check('admission/budgets-and-determinism', () => {
  const def = makeHybridDefinition({ parentA: 'swarm-worm', parentB: 'bramble-urchin', mode: 'splice', host: 'bramble-urchin', seed: 7 });
  const admitted = admitHybrid(def, { count: 2, usedCreatures: 20, usedNodes: 300, maxCreatures: 28, maxNodes: 400 });
  assert.equal(admitted.creatures, 22);
  assert.equal(admitted.nodes, 300 + 13 * 2);
  assert.throws(() => admitHybrid(def, { count: 9, usedCreatures: 20, usedNodes: 0 }), /creature budget/);
  assert.throws(() => admitHybrid(def, { count: 2, usedCreatures: 0, usedNodes: 390 }), /node budget/);
  assert.throws(() => admitHybrid({ ...def, genome: { ...def.genome, diet: [0, 0, 0, 0] } }, { count: 1 }), /admission refused/);
  const again = makeHybridDefinition({ parentA: 'swarm-worm', parentB: 'bramble-urchin', mode: 'splice', host: 'bramble-urchin', seed: 7 });
  assert.deepEqual(again, def, 'same inputs must produce the identical definition');
  assert.equal(genomeOf(def).length, 16);
  assert.ok(archetypeById(def.host));
});

console.log(JSON.stringify({ status: 'PASS', rows, modes: MODES, archetypes: ARCHETYPES.map(a => a.id) }, null, 2));
