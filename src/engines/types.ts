import type { GASettingsSnapshot, RenderIntent } from "../core/types";

export type EngineId = string;

export type EngineSpec = {
  id: EngineId;
  displayName: string;
  version: string;
  genomeLength: number;
  supports: { palettes: boolean; palettePhysics: boolean; longevityVisual: boolean };
};

export type CandidateMetadata = { paletteId?: string; tags?: string[]; titleHint?: string };

// R278 (EvoForge-private #36): an indexed render of the same frame the
// static renderer produces — per-pixel palette slot (index), per-pixel
// brightness delta, and the candidate's static palette LUT (8 RGB
// entries: slots 0..6 plus the grout slot 7). LUT[index] + delta
// recomposes the static RGBA byte-exactly; color cycling animates by
// rewriting LUT entries along the authored track, never the pixels'
// indices. `track` is null when the candidate's palette has no
// authored cycle track (the candidate never animates).
export type IndexedRenderResult = {
  rgba: Uint8ClampedArray;
  meta: CandidateMetadata;
  index: Uint8Array;
  delta: Int16Array;
  lut: Uint8Array;
  track: readonly number[] | null;
  anim: { range: number; rate: number; direction: number; pingpong: number };
};
export type EngineConfig = Record<string, unknown>;

export interface CandidateEngine {
  spec(): EngineSpec;
  defaultConfig(): EngineConfig;
  decode(genomeQ16: Uint16Array, config: EngineConfig): unknown;

  renderRGBA(
    genomeQ16: Uint16Array,
    config: EngineConfig,
    intent: RenderIntent
  ): Promise<{ rgba: Uint8ClampedArray; meta: CandidateMetadata }>;

  renderIndexed?(
    genomeQ16: Uint16Array,
    config: EngineConfig,
    intent: RenderIntent
  ): Promise<IndexedRenderResult>;

  mutate(genomeQ16: Uint16Array, rngFloat01: () => number, ga: GASettingsSnapshot): Uint16Array;
  crossover(a: Uint16Array, b: Uint16Array, rngFloat01: () => number, ga: GASettingsSnapshot): Uint16Array;
  repair?(genomeQ16: Uint16Array): Uint16Array;
}
