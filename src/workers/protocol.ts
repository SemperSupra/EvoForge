import type { RenderIntent } from "../core/types";
import type { IndexedRenderResult } from "../engines/types";

export type RenderSlot = "thumb" | "focus" | "aux";

// R278 (EvoForge-private #36): when a job asks for the indexed form
// and the engine provides one, the result also carries the palette
// index/delta/LUT triple the UI needs to animate color cycling
// without re-rendering the scene.
export type IndexedPayload = Omit<IndexedRenderResult, "rgba" | "meta">;

export type RenderJob = {
  type: "render";
  jobId: string;
  generationId: number;
  renderIntentId: number;
  candidateId: string;
  slot: RenderSlot;
  engineId: string;
  engineVersion: string;
  genomeQ16: Uint16Array;
  engineConfig: Record<string, unknown>;
  intent: RenderIntent;
  indexed?: boolean;
};

export type RenderResult = {
  type: "result";
  jobId: string;
  generationId: number;
  renderIntentId: number;
  candidateId: string;
  slot: RenderSlot;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  meta: { paletteId?: string; tags?: string[]; titleHint?: string };
  indexed?: IndexedPayload;
};

export type RenderError = {
  type: "error";
  jobId: string;
  generationId: number;
  renderIntentId: number;
  candidateId: string;
  slot: RenderSlot;
  message: string;
};

export type WorkerMessage = RenderJob;
export type MainMessage = RenderResult | RenderError;
