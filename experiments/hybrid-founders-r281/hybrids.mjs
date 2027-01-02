// R281 Hybrid Founders — cross-archetype genome operators for the ALife
// seed layer (EvoForge-private #41, owner-approved 2027-01-02).
//
// This module is the single source of truth for hybrid founder genomes.
// It is pure and dependency-free: the Node harness and probe import it as
// an ES module, and experiments/hybrid-founders-r281/patch.mjs injects it
// verbatim (minus the trailing export line) into the paired ALife shell,
// where it lands in shell scope as `HybridFounders`.
//
// Layer honesty (from the #41 spike, binding): crosses live at the JS seed
// layer only. A hybrid child squats in its HOST species' slot and wears
// the host's body plan and telemetry identity — there is no seventh
// species slot in the frozen ABI. Per-hybrid fertility/vigor cannot be
// expressed inside the sim; at this layer "sterile" honestly means
// specimen-only (previewed, never seeded). Flora has no genome and is
// never a parent here.
const HybridFounders = (() => {
  'use strict';
  const VERSION = 'r281.1';
  // Genome layout: 16 f32 genes in four semantic vec4 blocks, in the exact
  // order buildEcosystem()/initCreature() writes them (shell order).
  const BLOCKS = Object.freeze([
    { id: 'affinity', offset: 0 },
    { id: 'diet', offset: 4 },
    { id: 'traits', offset: 8 },
    { id: 'physio', offset: 12 }
  ]);
  const BLOCK_IDS = BLOCKS.map(b => b.id);
  // Canonical archetypes, verbatim from the paired shell's base arrays
  // (baseAffinities/baseDiets/baseTraits/basePhysio in buildEcosystem)
  // in the r124 registry definition shape. The r281 harness proves these
  // values equal the paired shell's arrays gene-for-gene.
  const ARCHETYPES = Object.freeze([
    { schema: 1, id: 'swarm-worm', kind: 'fauna', engine: 'arena-r122', slot: 0, title: 'Swarm Worms', nodes: 10,
      genome: { affinity: [-0.1, -0.7, -0.7, 0.4], diet: [1.30, 0.15, 0.10, 0.05], traits: [10.0, 0.65, 0.20, 0.70], physio: [22.0, 0.65, 0.85, 0.75] } },
    { schema: 1, id: 'bramble-urchin', kind: 'fauna', engine: 'arena-r122', slot: 1, title: 'Bramble Urchins', nodes: 13,
      genome: { affinity: [0.9, -0.3, 0.4, -0.4], diet: [0.05, 0.15, 0.85, 0.55], traits: [8.0, 0.85, 0.90, 2.20], physio: [26.0, 0.15, 0.35, 0.00] } },
    { schema: 1, id: 'wall-centipede', kind: 'fauna', engine: 'arena-r122', slot: 2, title: 'Wall Centipedes', nodes: 14,
      genome: { affinity: [0.8, 0.6, -0.2, -0.4], diet: [0.05, 0.20, 0.90, 0.45], traits: [14.0, 0.95, 0.80, 1.30], physio: [24.0, 0.20, 0.55, 0.65] } },
    { schema: 1, id: 'slime-amoeba', kind: 'fauna', engine: 'arena-r122', slot: 3, title: 'Slime Amoebas', nodes: 14,
      genome: { affinity: [0.3, -0.5, -0.5, 0.3], diet: [0.45, 0.85, 0.20, 0.10], traits: [5.0, 0.55, 0.50, 0.90], physio: [18.0, 0.95, 0.98, 0.10] } },
    { schema: 1, id: 'mimic-angler', kind: 'fauna', engine: 'arena-r122', slot: 4, title: 'Mimic Anglers', nodes: 9,
      genome: { affinity: [0.8, 0.4, -0.2, -0.2], diet: [0.05, 0.25, 1.00, 0.30], traits: [6.0, 1.15, 0.40, 2.40], physio: [28.0, 0.85, 0.45, 0.00] } },
    { schema: 1, id: 'lantern-jelly', kind: 'fauna', engine: 'arena-r122', slot: 5, title: 'Lantern-Jellies', nodes: 12,
      genome: { affinity: [0.4, -0.8, -0.8, 0.2], diet: [0.95, 0.35, 0.20, 0.10], traits: [4.0, 0.40, 0.30, 1.10], physio: [20.0, 0.80, 1.15, 0.00] } }
  ]);
  const MODES = Object.freeze(['splice', 'directional', 'blend', 'backcross']);
  const archetypeById = id => ARCHETYPES.find(a => a.id === id) || null;
  // 16-gene array in shell order: affinity, diet, traits, physio.
  function genomeOf(def) {
    const out = [];
    for (const b of BLOCKS) out.push(...def.genome[b.id]);
    return out;
  }
  function blockMapFor(mode, opts = {}) {
    if (mode === 'splice') {
      const map = { affinity: 'A', diet: 'B', traits: 'A', physio: 'B' };
      if (opts.blockMap) for (const id of BLOCK_IDS) if (opts.blockMap[id] === 'A' || opts.blockMap[id] === 'B') map[id] = opts.blockMap[id];
      return map;
    }
    if (mode === 'directional') {
      // Structure donor gives traits+physio (body-environment fit); the
      // surface donor gives affinity+diet (feeding/sensing surface).
      const s = opts.structure === 'B' ? 'B' : 'A', o = s === 'A' ? 'B' : 'A';
      return { affinity: o, diet: o, traits: s, physio: s };
    }
    if (mode === 'backcross') {
      const target = opts.target === 'B' ? 'B' : 'A', donor = target === 'A' ? 'B' : 'A';
      const keep = Array.isArray(opts.keepBlocks) && opts.keepBlocks.length ? opts.keepBlocks : ['diet'];
      const map = {};
      for (const id of BLOCK_IDS) map[id] = keep.includes(id) ? donor : target;
      return map;
    }
    if (mode === 'blend') {
      const map = {};
      for (const id of BLOCK_IDS) map[id] = 'blend';
      return map;
    }
    throw Error('Unknown hybrid mode ' + mode);
  }
  // Cross two archetype definitions. Returns the child genome as a
  // 16-array plus the exact per-block and per-gene provenance.
  function crossGenomes(aDef, bDef, mode, opts = {}) {
    if (!aDef || !bDef) throw Error('Both parents are required');
    if (aDef.id === bDef.id) throw Error('Parents must be different archetypes');
    const map = blockMapFor(mode, opts);
    const genome = new Array(16);
    const provenance = new Array(16);
    for (const b of BLOCKS) {
      const src = map[b.id];
      for (let k = 0; k < 4; k++) {
        const i = b.offset + k;
        genome[i] = src === 'blend'
          ? Math.fround((aDef.genome[b.id][k] + bDef.genome[b.id][k]) / 2)
          : (src === 'A' ? aDef : bDef).genome[b.id][k];
        provenance[i] = src;
      }
    }
    return { genome, blockSource: map, provenance };
  }
  // Build a data-only hybrid organism definition in the r124 registry
  // pattern, with its own provenance record. `host` is an archetype id;
  // the child occupies the host's slot and wears its body (nodes).
  function makeHybridDefinition({ parentA, parentB, mode, host, seed = 0, suffix = '', ...opts }) {
    const a = archetypeById(parentA), b = archetypeById(parentB), h = archetypeById(host);
    if (!a || !b) throw Error('Unknown parent archetype');
    if (!h) throw Error('Unknown host archetype');
    const { genome, blockSource } = crossGenomes(a, b, mode, opts);
    const g = {};
    for (const blk of BLOCKS) g[blk.id] = genome.slice(blk.offset, blk.offset + 4);
    const modeParams = {};
    if (mode === 'splice' && opts.blockMap) modeParams.blockMap = { ...opts.blockMap };
    if (mode === 'directional') modeParams.structure = opts.structure === 'B' ? 'B' : 'A';
    if (mode === 'backcross') {
      modeParams.target = opts.target === 'B' ? 'B' : 'A';
      modeParams.keepBlocks = Array.isArray(opts.keepBlocks) && opts.keepBlocks.length ? [...opts.keepBlocks] : ['diet'];
    }
    return {
      schema: 1,
      id: 'hybrid-' + a.id + '-x-' + b.id + '-' + mode + '-in-' + h.id + (suffix ? '-' + suffix : ''),
      kind: 'fauna', hybrid: true, engine: 'arena-r122',
      slot: h.slot, host: h.id, title: a.title + ' × ' + b.title + ' (in ' + h.title + ')',
      nodes: h.nodes, genome: g,
      provenance: {
        parents: [a.id, b.id], mode, modeParams, host: h.id, seed,
        blocks: blockSource, composition: 'hybrid composition',
        note: 'Seed-layer cross (JS): the child occupies the host species slot and wears its body plan and telemetry identity. Parentage is recorded JS-side; the in-wasm lineageId cannot carry it.'
      }
    };
  }
  // The r125 canonical-genome check, EXTENDED to hybrid definitions: a
  // hybrid genome is canonical iff it is EXACTLY the recorded cross of
  // its recorded parents under its recorded mode and parameters, in a
  // valid host slot. Anything else is a mismatch, same as before.
  function validateHybridDefinition(def) {
    const errors = [];
    if (!def || typeof def !== 'object') return { ok: false, errors: ['definition is not an object'] };
    if (def.schema !== 1) errors.push('schema must be 1');
    if (def.kind !== 'fauna' || def.hybrid !== true) errors.push('kind must be fauna with hybrid:true');
    if (def.engine !== 'arena-r122') errors.push('engine must be arena-r122');
    const host = archetypeById(def.host);
    if (!host) errors.push('unknown host ' + def.host);
    else {
      if (def.slot !== host.slot) errors.push('slot must equal the host slot');
      if (def.nodes !== host.nodes) errors.push('nodes must equal the host node count');
    }
    const p = def.provenance || {};
    const a = archetypeById(p.parents?.[0]), b = archetypeById(p.parents?.[1]);
    if (!a || !b) errors.push('unknown parent archetype');
    if (a && b && a.id === b.id) errors.push('parents must differ');
    if (!MODES.includes(p.mode)) errors.push('unknown mode ' + p.mode);
    if (p.composition !== 'hybrid composition') errors.push('composition label must be "hybrid composition"');
    if (a && b && MODES.includes(p.mode)) {
      let expected = null;
      try { expected = crossGenomes(a, b, p.mode, p.modeParams || {}); } catch (e) { errors.push(String(e.message || e)); }
      if (expected) {
        const actual = genomeOf(def);
        if (actual.length !== 16 || actual.some(v => !Number.isFinite(v))) errors.push('genome must be 16 finite genes');
        else {
          for (let i = 0; i < 16; i++) if (Math.fround(actual[i]) !== Math.fround(expected.genome[i])) { errors.push('gene ' + i + ' does not match the recorded cross'); break; }
          for (const blk of BLOCKS) if (p.blocks?.[blk.id] !== expected.blockSource[blk.id]) { errors.push('provenance block ' + blk.id + ' does not match the recorded cross'); break; }
        }
      }
    }
    return { ok: errors.length === 0, errors };
  }
  // The hybrids' own admission path (r124 prepare-pattern budgets):
  // validates the definition and the founder/node budget it would add.
  function admitHybrid(def, { count = 1, usedCreatures = 0, usedNodes = 0, maxCreatures = 28, maxNodes = 400 } = {}) {
    const v = validateHybridDefinition(def);
    if (!v.ok) throw Error('Hybrid admission refused: ' + v.errors.join('; '));
    if (!Number.isSafeInteger(count) || count < 1 || count > 16) throw Error('Hybrid admission refused: founder count must be 1..16');
    if (usedCreatures + count > maxCreatures) throw Error('Hybrid admission refused: creature budget exceeded');
    if (usedNodes + def.nodes * count > maxNodes) throw Error('Hybrid admission refused: node budget exceeded');
    return Object.freeze({ definition: def, count, creatures: usedCreatures + count, nodes: usedNodes + def.nodes * count });
  }
  return Object.freeze({ VERSION, BLOCKS, BLOCK_IDS, ARCHETYPES, MODES, archetypeById, genomeOf, blockMapFor, crossGenomes, makeHybridDefinition, validateHybridDefinition, admitHybrid });
})();
export default HybridFounders;
