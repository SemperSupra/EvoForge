import { describe, it, expect } from "vitest";
import {
  craftTypeOf, craftTypeLabel, typeDistance, compatibility, MAX_CROSS_DISTANCE,
  TRAIT_GROUPS, STRUCTURE_GENES, PATTERN_GENES, SURFACE_GENES, ANIMATION_GENES,
  hybridStream, genomeKey, lineageIdFor, spliceCross, directionalCross, blendCross,
  backcrossCross, chimeraPlan, chimeraOwner, compositeChimera, VIGOR_GENES, applyVigor,
  parentEligibility, hybridGenerationOf, type CraftType,
} from "../src/engines/mosaic/hybrids";
import { mosaicEngine_v3 } from "../src/engines/mosaic/v3";

// R279 (EvoForge-private #38): hybrid cross-breeding. The crosses are
// pure functions of the two parent genomes through a private
// content-seeded stream; they never receive the shared GA stream, so
// the draw-compatibility regime (r278 remedy b) holds by construction
// — the tests below pin the mode semantics, the compatibility rule,
// the vigor math and the mule-rule enforcement.

const config = mosaicEngine_v3.defaultConfig();
const q = (v: number, n: number) => Math.floor((v + .5) * 65536 / n);
function typedGenome(subject: number, palette: number, technique: number, fill = 20000): Uint16Array {
  const g = new Uint16Array(28).fill(fill);
  g[0] = q(subject, 6); g[1] = q(palette, 6); g[16] = q(technique, 4);
  return g;
}
const filled = (v: number) => new Uint16Array(28).fill(v);

describe("type identity and compatibility", () => {
  it("reads type from decode: subject x palette x technique", () => {
    const g = typedGenome(2, 4, 3);
    expect(craftTypeOf(g, config)).toEqual({ subject: 2, palette: 4, technique: 3 });
    expect(craftTypeLabel({ subject: 2, palette: 4, technique: 3 })).toBe("Botanical · marine · Byzantine courses");
  });
  it("partitions all 28 genes exactly once across the trait groups", () => {
    const all = [...STRUCTURE_GENES, ...PATTERN_GENES, ...SURFACE_GENES, ...ANIMATION_GENES].slice().sort((x, y) => x - y);
    expect(all).toEqual(Array.from({ length: 28 }, (_, i) => i));
    expect(Object.keys(TRAIT_GROUPS).sort()).toEqual(["animation", "pattern", "structure", "surface"]);
  });
  it("classes crosses by axis distance and refuses alien crosses", () => {
    const a: CraftType = { subject: 0, palette: 0, technique: 0 };
    expect(typeDistance(a, a)).toBe(0);
    expect(compatibility(a, a)).toMatchObject({ klass: "same", allowed: false });
    expect(compatibility(a, { subject: 1, palette: 0, technique: 0 })).toMatchObject({ distance: 1, klass: "close", allowed: true });
    expect(compatibility(a, { subject: 1, palette: 2, technique: 0 })).toMatchObject({ distance: 2, klass: "kin", allowed: true });
    const alien = compatibility(a, { subject: 1, palette: 2, technique: 3 });
    expect(alien).toMatchObject({ distance: 3, klass: "alien", allowed: false });
    expect(alien.reason).toContain(String(MAX_CROSS_DISTANCE));
  });
});

describe("cross modes", () => {
  it("block splice alternates the engine's segments between the parents", () => {
    const a = filled(1000), b = filled(2000);
    const child = spliceCross(a, b);
    const expectFromB = (i: number) => [2, 3, 4, 5, 12, 13, 14, 15, 18, 19, 20, 21, 22, 23].includes(i);
    for (let i = 0; i < 28; i++) expect(child[i]).toBe(expectFromB(i) ? 2000 : 1000);
    expect(a[2]).toBe(1000); expect(b[2]).toBe(2000); // inputs untouched
  });
  it("directional cross takes structure+pattern from one donor, surface+animation from the other — and order matters", () => {
    const a = filled(1111), b = filled(2222);
    const ab = directionalCross(a, b), ba = directionalCross(b, a);
    const surfaceAnim = new Set([...SURFACE_GENES, ...ANIMATION_GENES]);
    for (let i = 0; i < 28; i++) {
      expect(ab[i]).toBe(surfaceAnim.has(i) ? 2222 : 1111);
      expect(ba[i]).toBe(surfaceAnim.has(i) ? 1111 : 2222);
    }
    expect(genomeKey(ab)).not.toBe(genomeKey(ba)); // liger != tigon
  });
  it("per-gene blend takes every gene from one parent or the other, deterministically", () => {
    const a = filled(1000), b = filled(2000);
    const c1 = blendCross(a, b, hybridStream(a, b, "blend"));
    const c2 = blendCross(a, b, hybridStream(a, b, "blend"));
    expect(genomeKey(c1)).toBe(genomeKey(c2));
    for (let i = 0; i < 28; i++) expect([1000, 2000]).toContain(c1[i]);
    expect(new Set(c1).size).toBe(2); // a real mix, not a copy of one parent
  });
  it("backcross keeps exactly the chosen trait group from the hybrid", () => {
    const hybrid = filled(3000), target = filled(4000);
    const child = backcrossCross(hybrid, target, "surface");
    for (let i = 0; i < 28; i++) expect(child[i]).toBe(SURFACE_GENES.includes(i) ? 3000 : 4000);
    const child2 = backcrossCross(hybrid, target, "structure");
    for (let i = 0; i < 28; i++) expect(child2[i]).toBe(STRUCTURE_GENES.includes(i) ? 3000 : 4000);
  });
  it("lineage ids are stable per cross and distinct per mode", () => {
    const a = filled(1000), b = filled(2000);
    expect(lineageIdFor(genomeKey(a), genomeKey(b), "splice", 7)).toBe(lineageIdFor(genomeKey(a), genomeKey(b), "splice", 7));
    expect(lineageIdFor(genomeKey(a), genomeKey(b), "splice", 7)).not.toBe(lineageIdFor(genomeKey(a), genomeKey(b), "blend", 7));
  });
});

describe("chimera composite", () => {
  const px = (v: number) => [v, v, v, 255];
  function raster(w: number, h: number, v: number) { const out = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) out.set(px(v), i * 4); return out; }
  it("bands alternate ownership across the width", () => {
    const plan = chimeraPlan("bands", hybridStream(filled(1), filled(2), "chimera"));
    const out = compositeChimera(raster(12, 1, 10), raster(12, 1, 20), 12, 1, plan);
    expect([...out.filter((_, i) => i % 4 === 0)]).toEqual([10, 10, 20, 20, 10, 10, 20, 20, 10, 10, 20, 20]);
  });
  it("quadrants checker the four corners", () => {
    const plan = chimeraPlan("quadrants", hybridStream(filled(1), filled(2), "chimera"));
    expect(chimeraOwner(plan, 0, 0, 4, 4)).toBe(false);
    expect(chimeraOwner(plan, 3, 0, 4, 4)).toBe(true);
    expect(chimeraOwner(plan, 0, 3, 4, 4)).toBe(true);
    expect(chimeraOwner(plan, 3, 3, 4, 4)).toBe(false);
  });
  it("voronoi cells take the nearest site's owner, with both parents guaranteed territory", () => {
    const plan = chimeraPlan("voronoi", hybridStream(filled(1), filled(2), "chimera"));
    expect(plan.sites).toHaveLength(7);
    expect(plan.sites[0].fromB).toBe(false); expect(plan.sites[1].fromB).toBe(true);
    const manual = { partition: "voronoi" as const, sites: [{ x: .1, y: .5, fromB: false }, { x: .9, y: .5, fromB: true }] };
    expect(chimeraOwner(manual, 1, 2, 10, 4)).toBe(false);
    expect(chimeraOwner(manual, 8, 2, 10, 4)).toBe(true);
    const out = compositeChimera(raster(10, 4, 10), raster(10, 4, 20), 10, 4, manual);
    expect(out[0]).toBe(10); expect(out[(2 * 10 + 8) * 4]).toBe(20);
  });
});

describe("hybrid vigor and the mule rule", () => {
  it("expands continuous genes for F1 and narrows them for F2, only when on, never categorical genes", () => {
    const g = filled(32768 + 4000); g[0] = 65535; g[2] = 32768 + 4000;
    const off = applyVigor(g, 1, false); expect(off[2]).toBe(32768 + 4000); expect(off).not.toBe(g);
    const f1 = applyVigor(g, 1, true);
    expect(f1[2]).toBe(32768 + 5000); // x5/4 around the midpoint
    expect(f1[0]).toBe(65535); // categorical gene untouched
    for (const i of VIGOR_GENES) expect(f1[i]).toBe(32768 + 5000);
    const f2 = applyVigor(g, 2, true); expect(f2[2]).toBe(32768 + 3000); // x3/4
    const f3 = applyVigor(g, 3, true); expect(f3[2]).toBe(32768 + 4000); // beyond F2: no adjustment
    const clamped = applyVigor(filled(65535), 1, true); expect(clamped[2]).toBe(65535);
  });
  it("sterile hybrids are refused as parents at the eligibility layer", () => {
    const sterile = { hybrid: { mode: "splice", lineageId: "hyb-x", generation: 1, sterile: true, vigor: true, parents: [] } };
    const fertile = { hybrid: { mode: "splice", lineageId: "hyb-x", generation: 1, sterile: false, vigor: true, parents: [] } };
    expect(parentEligibility(sterile)).toMatchObject({ eligible: false });
    expect(parentEligibility(sterile).reason).toContain("mule rule");
    expect(parentEligibility(fertile)).toMatchObject({ eligible: true });
    expect(parentEligibility(undefined)).toMatchObject({ eligible: true });
    expect(parentEligibility({})).toMatchObject({ eligible: true });
    expect(hybridGenerationOf(fertile)).toBe(1);
    expect(hybridGenerationOf(undefined)).toBe(0);
  });
});
