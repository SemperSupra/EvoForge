import { XorShift32, mixU32 } from "../../core/prng";
import type { EngineConfig } from "../types";
import { mosaicEngine_v3, PALETTE_NAMES, SUBJECTS, TECHNIQUES } from "./v3";

// R279 (EvoForge-private #38): hybrid cross-breeding for the Craft Lab
// (mosaic@3.0.0). Same-type parents already breed through the engine's
// GA crossover inside advanceGeneration; this module is the CROSS-TYPE
// path only, invoked from the Hybrid Lab panel — never from the GA.
// Every cross is a deterministic function of the two parent genomes
// (plus a mode salt) through a PRIVATE content-seeded stream, the
// r278 animStream precedent: hybrid machinery consumes zero draws from
// the shared GA stream, so recorded lineages and the regeneration
// regime are untouched by construction. Hybrids found NEW lineages
// (their provenance carries a lineage id and an F-generation); they
// live in the Library, never in the GA population.
//
// A candidate's TYPE is its Craft Lab type identity as the engine
// carries it: palette family x subject (motif) family x construction
// technique, read from decode(). Material is a surface trait, not a
// type axis (decode ties it to technique: technique 3 forces
// material 2), so it travels with the surface group in crosses.

export type CraftType = { subject: number; palette: number; technique: number };
type Decoded = { family: number; palette: number; technique: number };

export function craftTypeOf(genome: Uint16Array, config: EngineConfig): CraftType {
  const d = mosaicEngine_v3.decode(genome, config) as Decoded;
  return { subject: d.family, palette: d.palette, technique: d.technique };
}
export function craftTypeLabel(t: CraftType): string {
  return SUBJECTS[t.subject] + " · " + PALETTE_NAMES[t.palette] + " · " + TECHNIQUES[t.technique];
}
export function sameType(a: CraftType, b: CraftType): boolean {
  return a.subject === b.subject && a.palette === b.palette && a.technique === b.technique;
}
// Type distance: how many of the three type axes differ (0..3).
export function typeDistance(a: CraftType, b: CraftType): number {
  return (a.subject !== b.subject ? 1 : 0) + (a.palette !== b.palette ? 1 : 0) + (a.technique !== b.technique ? 1 : 0);
}
export type CompatibilityClass = "same" | "close" | "kin" | "alien";
export const MAX_CROSS_DISTANCE = 2;
export function compatibility(a: CraftType, b: CraftType): { distance: number; klass: CompatibilityClass; allowed: boolean; reason: string } {
  const distance = typeDistance(a, b);
  if (distance === 0) return { distance, klass: "same", allowed: false, reason: "Same type — the ordinary GA crossover already covers this pair; hybrids are the cross-type path." };
  if (distance === 1) return { distance, klass: "close", allowed: true, reason: "Close cross: the types differ on one axis." };
  if (distance === 2) return { distance, klass: "kin", allowed: true, reason: "Kin cross: the types differ on two axes." };
  return { distance, klass: "alien", allowed: false, reason: "Alien cross refused: the types differ on all three axes (subject, palette, technique) — distance 3 exceeds the compatibility limit of " + MAX_CROSS_DISTANCE + " (the horse x jellyfish rule)." };
}

// Trait groups partition the 28 genes exactly once. STRUCTURE is form
// and layout; PATTERN is the stochastic layout identity (phase, warp,
// the pattern seed, detail grain); SURFACE is color and material;
// ANIMATION is the r278 motion genes.
export const STRUCTURE_GENES: readonly number[] = [0, 2, 6, 7, 11, 16, 19, 20];
export const PATTERN_GENES: readonly number[] = [8, 12, 14, 15, 18, 22];
export const SURFACE_GENES: readonly number[] = [1, 3, 4, 5, 9, 10, 13, 17, 21, 23];
export const ANIMATION_GENES: readonly number[] = [24, 25, 26, 27];
export const TRAIT_GROUPS = { structure: STRUCTURE_GENES, pattern: PATTERN_GENES, surface: SURFACE_GENES, animation: ANIMATION_GENES } as const;
export type TraitGroup = keyof typeof TRAIT_GROUPS;

// Private stream for hybrid crosses: seeded from both parent genomes'
// content plus a mode salt. Deterministic per (parents, mode), and
// disjoint from every other stream in the product.
export function hybridStream(a: Uint16Array, b: Uint16Array, salt: string): () => number {
  let h = 0x27d279;
  for (const ch of salt) h = mixU32(h, ch.charCodeAt(0));
  for (let i = 0; i < a.length; i++) h = mixU32(h, a[i]);
  for (let i = 0; i < b.length; i++) h = mixU32(h, (b[i] ^ 0x85ebca6b) >>> 0);
  const s = new XorShift32(h);
  return () => s.nextFloat01();
}
export function genomeKey(g: Uint16Array): string {
  return Array.from(g, n => n.toString(16).padStart(4, "0")).join("");
}
export function lineageIdFor(keyA: string, keyB: string, mode: string, seed: number): string {
  let h = mixU32(seed >>> 0, 0x1eaf);
  for (const ch of keyA + "|" + mode + "|" + keyB) h = mixU32(h, ch.charCodeAt(0));
  return "hyb-" + h.toString(36);
}

// Mode 1 — block splice (the liger): contiguous gene blocks alternate
// between the parents over the engine's own crossover segmentation
// (the v3 legacy segments plus the animation block). Even segments
// come from the first parent, odd from the second.
export const SPLICE_SEGMENTS: readonly (readonly [number, number])[] = [[0, 2], [2, 6], [6, 12], [12, 16], [16, 18], [18, 24], [24, 28]];
export function spliceCross(a: Uint16Array, b: Uint16Array): Uint16Array {
  const out = a.slice();
  SPLICE_SEGMENTS.forEach(([lo, hi], i) => { if (i % 2 === 1) out.set(b.subarray(lo, hi), lo); });
  return out;
}
// Mode 2 — directional cross (liger != tigon): the structure donor
// gives STRUCTURE + PATTERN genes (form, layout, layout identity); the
// surface donor gives SURFACE + ANIMATION genes (color, material,
// motion). Swapping the donors produces the reciprocal cross.
export function directionalCross(structure: Uint16Array, surface: Uint16Array): Uint16Array {
  const out = structure.slice();
  for (const i of [...SURFACE_GENES, ...ANIMATION_GENES]) out[i] = surface[i];
  return out;
}
// Mode 4 — per-gene blend: each gene is taken from one parent or the
// other on a private-stream coin. (Averaging was rejected for the
// categorical genes — subject, palette, technique — where a midpoint
// value decodes to a third, unrelated category: the classic mud.)
export function blendCross(a: Uint16Array, b: Uint16Array, rng: () => number): Uint16Array {
  const out = a.slice();
  for (let i = 0; i < out.length; i++) if (rng() < .5) out[i] = b[i];
  return out;
}
// Mode 5 — backcross / introgression: breed a hybrid back toward a
// target parent, keeping one chosen trait group from the hybrid (the
// group the breeder wants to introgress into the target's type).
export function backcrossCross(hybrid: Uint16Array, target: Uint16Array, keepGroup: TraitGroup): Uint16Array {
  const out = target.slice();
  for (const i of TRAIT_GROUPS[keepGroup]) out[i] = hybrid[i];
  return out;
}
// Mode 3 — chimera: the artwork itself is spatially partitioned
// between the two parents. The child's heritable genome is the
// directional cross (structure from the first parent, surface from
// the second); the partition plan below is what the panel renders and
// what the Library record stores, so a saved chimera re-renders as
// the same composite.
export type ChimeraPartition = "bands" | "quadrants" | "voronoi";
export type ChimeraPlan = { partition: ChimeraPartition; sites: { x: number; y: number; fromB: boolean }[] };
export function chimeraPlan(partition: ChimeraPartition, rng: () => number): ChimeraPlan {
  if (partition !== "voronoi") return { partition, sites: [] };
  // Seven ownership cells; the first two sites are pinned to opposite
  // parents so both always own territory, the rest are stream coins.
  const sites: ChimeraPlan["sites"] = [];
  for (let i = 0; i < 7; i++) sites.push({ x: rng(), y: rng(), fromB: i === 0 ? false : i === 1 ? true : rng() < .5 });
  return { partition, sites };
}
export function chimeraOwner(plan: ChimeraPlan, x: number, y: number, w: number, h: number): boolean {
  if (plan.partition === "bands") return Math.floor(x / Math.max(1, w / 6)) % 2 === 1;
  if (plan.partition === "quadrants") return (x >= w / 2) !== (y >= h / 2);
  let best = 0, bd = Infinity;
  plan.sites.forEach((s, i) => { const dx = x - s.x * w, dy = y - s.y * h, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } });
  return plan.sites[best]?.fromB ?? false;
}
export function compositeChimera(rgbaA: Uint8ClampedArray, rgbaB: Uint8ClampedArray, w: number, h: number, plan: ChimeraPlan): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgbaA.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const src = chimeraOwner(plan, x, y, w, h) ? rgbaB : rgbaA, i = (y * w + x) * 4;
    out[i] = src[i]; out[i + 1] = src[i + 1]; out[i + 2] = src[i + 2]; out[i + 3] = 255;
  }
  return out;
}

// Hybrid vigor: F1 children get their continuous trait ranges
// expanded (heterosis); F2 children (a hybrid bred on) narrow. Only
// continuous genes move — categorical genes (subject, palette,
// technique, material, switches) are never pushed across a decode
// bucket boundary by vigor.
export const VIGOR_GENES: readonly number[] = [2, 4, 6, 7, 8, 9, 12, 13, 14, 15, 18, 19, 22, 25];
export function applyVigor(genome: Uint16Array, generation: number, on: boolean): Uint16Array {
  const out = genome.slice();
  if (!on || (generation !== 1 && generation !== 2)) return out;
  const num = generation === 1 ? 5 : 3, den = 4;
  for (const i of VIGOR_GENES) out[i] = Math.max(0, Math.min(65535, 32768 + Math.round((out[i] - 32768) * num / den)));
  return out;
}

// Provenance carried in a hybrid's Library recipe (recipe provenance
// is free-form). generation: 1 = F1, 2 = F2 / first backcross, ...
export type HybridProvenance = {
  mode: string;
  lineageId: string;
  generation: number;
  sterile: boolean;
  vigor: boolean;
  parents: { type: CraftType; genomeKey: string }[];
  partition?: ChimeraPartition;
  keptGroup?: TraitGroup;
};
// The mule rule, enforced at the parent-eligibility layer (not just a
// label): a sterile hybrid may live in the Library and be exported,
// but it can never be selected as a parent.
export function parentEligibility(provenance: unknown): { eligible: boolean; reason: string | null } {
  const h = (provenance as { hybrid?: HybridProvenance } | null | undefined)?.hybrid;
  if (h && h.sterile === true) return { eligible: false, reason: "Sterile hybrid — Library only, never a parent (the mule rule)" };
  return { eligible: true, reason: null };
}
export function hybridGenerationOf(provenance: unknown): number {
  const h = (provenance as { hybrid?: HybridProvenance } | null | undefined)?.hybrid;
  return h && Number.isInteger(h.generation) && h.generation > 0 ? h.generation : 0;
}
