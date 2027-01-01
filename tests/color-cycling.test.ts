import { expect, test } from "vitest";
import { getEngine } from "../src/engines/registry";
import { ANIM_DEFAULT_GENES, CYCLE_TRACKS, PALETTE_NAMES } from "../src/engines/mosaic/v3";
import { cycledLut, cycleOffset, phaseForIndex, redrawIndexed } from "../src/ui/color-cycle";
import { XorShift32 } from "../src/core/prng";
import { randomGenome } from "../src/core/ga";
import type { IndexedRenderResult } from "../src/engines/types";

const engine = getEngine("mosaic", "3.0.0");
const cfg = (paletteId: string, materialId = 0, techniqueId = 0): Record<string, unknown> => ({ familyId: 0, techniqueId, materialId, paletteId });
type Decoded = { animRange: number; animRate: number; animDir: number; animPingpong: number; palette: number };
const decode = (g: Uint16Array, c: Record<string, unknown>) => engine.decode(g, c) as Decoded;

test("cycle tracks are authored for exactly ravenna, andalusian and marine, on the cool slots [1,3,6]", () => {
  const byName = Object.fromEntries(PALETTE_NAMES.map((n, i) => [n, CYCLE_TRACKS[i]]));
  expect(byName).toEqual({
    ravenna: [1, 3, 6],
    pompeii: null,
    andalusian: [1, 3, 6],
    celadon: null,
    marine: [1, 3, 6],
    jewel: null,
  });
});

test("spec genome length is 28 and legacy 24-gene genomes decode with the hand-set defaults", () => {
  expect(engine.spec().genomeLength).toBe(28);
  const legacy = randomGenome(new XorShift32(42), 24);
  const d = decode(legacy, cfg("marine"));
  expect([d.animRange, d.animRate, d.animDir, d.animPingpong]).toEqual([3, 0.5, 0, 0]);
  expect(() => decode(new Uint16Array(20), cfg("marine"))).toThrow();
  expect(() => decode(new Uint16Array(29), cfg("marine"))).toThrow();
});

test("animation genes decode to range, rate, direction and ping-pong", () => {
  const g = randomGenome(new XorShift32(7), 28);
  g[24] = 0; g[25] = 65535; g[26] = 65535; g[27] = 65535;
  const d = decode(g, cfg("ravenna"));
  expect([d.animRange, d.animRate, d.animDir, d.animPingpong]).toEqual([0, 2, 1, 1]);
  const g2 = randomGenome(new XorShift32(7), 28);
  g2[24] = 65535; g2[25] = 0; g2[26] = 0; g2[27] = 0;
  const d2 = decode(g2, cfg("ravenna"));
  expect([d2.animRange, d2.animRate, d2.animDir, d2.animPingpong]).toEqual([3, 0.125, 0, 0]);
});

test("repair pads legacy genomes with the default animation genes and preserves the static render", async () => {
  const legacy = randomGenome(new XorShift32(99), 24);
  const repaired = engine.repair!(legacy);
  expect(repaired.length).toBe(28);
  expect([...repaired.slice(0, 24)]).toEqual([...legacy]);
  expect([...repaired.slice(24)]).toEqual([...ANIM_DEFAULT_GENES]);
  const intent = { kind: "thumb" as const, width: 96, height: 54, lod: 2 };
  const a = await engine.renderRGBA(legacy, cfg("andalusian", 2, 1), intent);
  const b = await engine.renderRGBA(repaired, cfg("andalusian", 2, 1), intent);
  expect(Buffer.from(b.rgba).equals(Buffer.from(a.rgba))).toBe(true);
  const again = engine.repair!(repaired);
  expect([...again]).toEqual([...repaired]);
  expect(again).not.toBe(repaired);
});

test("indexed render recomposes the static frame byte-exactly across palettes, materials, techniques and LODs", async () => {
  const rng = new XorShift32(2027);
  for (const palette of PALETTE_NAMES) {
    for (const material of [0, 1, 2]) {
      for (const technique of [0, 1, 2, 3]) {
        const g = randomGenome(rng, 28);
        const config = cfg(palette, material, technique);
        for (const lod of [0, 2]) {
          const intent = { kind: "thumb" as const, width: 96, height: 54, lod };
          const stat = await engine.renderRGBA(g, config, intent);
          const ix = (await engine.renderIndexed!(g, config, intent)) as IndexedRenderResult;
          expect(Buffer.from(ix.rgba).equals(Buffer.from(stat.rgba))).toBe(true);
          expect(ix.index.length).toBe(96 * 54);
          expect(Math.max(...ix.index)).toBeLessThanOrEqual(7);
          const out = new Uint8ClampedArray(96 * 54 * 4);
          redrawIndexed(out, ix.index, ix.delta, cycledLut(ix.lut, ix.track, 0));
          expect(Buffer.from(out).equals(Buffer.from(stat.rgba)), `${palette}/${material}/${technique}/lod${lod}`).toBe(true);
          // Grout pixels never carry a delta.
          for (let p = 0; p < ix.index.length; p++) if (ix.index[p] === 7) expect(ix.delta[p]).toBe(0);
        }
      }
    }
  }
}, 120000);

test("cycled LUT rotates track colors by whole steps and never touches static slots", async () => {
  const g = randomGenome(new XorShift32(5), 28);
  const ix = (await engine.renderIndexed!(g, cfg("marine", 0, 0), { kind: "thumb", width: 32, height: 18, lod: 0 })) as IndexedRenderResult;
  expect(ix.track).toEqual([1, 3, 6]);
  const base = ix.lut;
  const at0 = cycledLut(base, ix.track, 0);
  expect([...at0]).toEqual([...base]);
  const at1 = cycledLut(base, ix.track, 1);
  // Slot track[0] now holds the color that sat at track[1], etc.
  for (let k = 0; k < 3; k++) {
    const dst = ix.track![k] * 3, src = ix.track![(k + 1) % 3] * 3;
    expect([at1[dst], at1[dst + 1], at1[dst + 2]]).toEqual([base[src], base[src + 1], base[src + 2]]);
  }
  const atNeg = cycledLut(base, ix.track, -1);
  for (let k = 0; k < 3; k++) {
    const dst = ix.track![k] * 3, src = ix.track![(k + 2) % 3] * 3;
    expect([atNeg[dst], atNeg[dst + 1], atNeg[dst + 2]]).toEqual([base[src], base[src + 1], base[src + 2]]);
  }
  // Static slots (incl. grout 7 and gold-entangled 0/2) are untouched at any offset.
  for (const off of [0.5, 1.3, -0.7, 2.9]) {
    const l = cycledLut(base, ix.track, off);
    for (const slot of [0, 2, 4, 5, 7]) {
      expect([l[slot * 3], l[slot * 3 + 1], l[slot * 3 + 2]], `slot ${slot} @ ${off}`).toEqual([base[slot * 3], base[slot * 3 + 1], base[slot * 3 + 2]]);
    }
  }
  // A palette without a track never cycles.
  const jx = (await engine.renderIndexed!(g, cfg("jewel", 0, 0), { kind: "thumb", width: 32, height: 18, lod: 0 })) as IndexedRenderResult;
  expect(jx.track).toBeNull();
  expect([...cycledLut(jx.lut, jx.track, 1.7)]).toEqual([...jx.lut]);
});

test("cycle offset wraps, ping-pongs, reverses and respects range 0", () => {
  const wrap = { range: 3, rate: 1, direction: 0, pingpong: 0 };
  expect(cycleOffset(wrap, 0, 0)).toBe(0);
  expect(cycleOffset(wrap, 1.5, 0)).toBeCloseTo(1.5);
  expect(cycleOffset(wrap, 3, 0)).toBe(0);
  expect(cycleOffset(wrap, 4, 0)).toBeCloseTo(1);
  const pp = { range: 2, rate: 1, direction: 0, pingpong: 1 };
  expect(cycleOffset(pp, 1, 0)).toBeCloseTo(1);
  expect(cycleOffset(pp, 2, 0)).toBeCloseTo(2);
  expect(cycleOffset(pp, 3, 0)).toBeCloseTo(1);
  expect(cycleOffset(pp, 4, 0)).toBeCloseTo(0);
  expect(cycleOffset({ ...wrap, direction: 1 }, 1, 0)).toBeCloseTo(-1);
  expect(cycleOffset({ ...wrap, range: 0 }, 5, 0)).toBe(0);
  // Phase shifts the origin by whole fractions of the range.
  expect(cycleOffset(wrap, 0, 0.75)).toBeCloseTo(0.75);
});

test("prime-ring phase offsets keep grid neighbours out of sync", () => {
  const phases = Array.from({ length: 16 }, (_, i) => phaseForIndex(i));
  for (let i = 0; i < 15; i++) expect(phases[i]).not.toBe(phases[i + 1]);
  for (const p of phases) { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThan(3); }
});

test("GA operations preserve the 28-gene length and tolerate legacy parents", () => {
  const ga = { pickN: 4, mutationRate: 0.5, crossoverRate: 0.7, newBloodRate: 0.2, longevityMin: 3, longevityMax: 7 };
  const rng = new XorShift32(1234);
  const a = randomGenome(rng, 28), b = randomGenome(rng, 28);
  const m = engine.mutate(a, () => rng.nextFloat01(), ga);
  expect(m.length).toBe(28);
  const x = engine.crossover(a, b, () => rng.nextFloat01(), ga);
  expect(x.length).toBe(28);
  expect(() => decode(x, cfg("marine"))).not.toThrow();
  const legacy = randomGenome(rng, 24);
  const mixed = engine.crossover(legacy, a, () => rng.nextFloat01(), ga);
  expect(mixed.length).toBe(24);
  expect(engine.repair!(mixed).length).toBe(28);
});
