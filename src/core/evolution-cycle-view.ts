import type { Playback } from "./types";

/**
 * Render facts and review deadlines, not an estimated percentage of GA work.
 * Building a generation is synchronous; rendering is a bounded set of jobs;
 * review is an actual configured wait with a known deadline when running.
 */
export type CyclePhase = "build" | "render" | "review" | "error";
export type EvolutionCycleInput = {
  generation: number;
  total: number;
  ready: number;
  failed: number;
  selectedParents: number;
  playback: Playback;
  inspecting: boolean;
  reviewingHistory: boolean;
  renderingHeld: boolean;
  reviewDurationMs: number;
  remainingReviewMs: number | null;
};
export type EvolutionCycleView = {
  phase: CyclePhase;
  step: 0 | 1 | 2;
  heading: string;
  detail: string;
  progressValue: number | null;
  progressMax: number;
  progressLabel: string;
};

const count = (value: number, upper: number): number =>
  Math.min(upper, Math.max(0, Number.isFinite(value) ? Math.floor(value) : 0));
const seconds = (ms: number): number => Math.max(0, Math.ceil(ms / 1000));

export function describeEvolutionCycle(input: EvolutionCycleInput): EvolutionCycleView {
  const total = count(input.total, Number.MAX_SAFE_INTEGER);
  const ready = count(input.ready, total);
  const failed = count(input.failed, Math.max(0, total - ready));
  const held = input.inspecting || input.reviewingHistory;
  const parents = count(input.selectedParents, total);

  if (total === 0) {
    return {
      phase: "build", step: 0,
      heading: `Generation ${input.generation} · Preparing population`,
      detail: "Seeding genomes; the first generation is not produced by breeding.",
      progressValue: null, progressMax: 1,
      progressLabel: "Preparing initial population, completion time not yet known"
    };
  }
  if (failed > 0) {
    return {
      phase: "error", step: 1,
      heading: `Generation ${input.generation} · Rendering needs attention`,
      detail: `${ready}/${total} images ready; ${failed} failed. Automatic advancement is blocked.`,
      progressValue: ready, progressMax: total,
      progressLabel: `${ready} of ${total} images ready, ${failed} failed`
    };
  }
  if (ready !== total) {
    return {
      phase: "render", step: 1,
      heading: `Generation ${input.generation} · Rendering artwork`,
      detail: `${ready}/${total} images ready.${held ? " Evolution paused for inspection." : input.playback === "paused" ? " Automatic evolution paused; rendering continues." : input.renderingHeld ? " Waiting for preview refinement." : ""}`,
      progressValue: ready, progressMax: total,
      progressLabel: `${ready} of ${total} images rendered; not a time estimate`
    };
  }

  const totalMs = Math.max(1, Number.isFinite(input.reviewDurationMs) ? input.reviewDurationMs : 1);
  const remaining = input.remainingReviewMs === null ? null
    : Math.min(totalMs, Math.max(0, input.remainingReviewMs));
  const waiting = remaining !== null;
  const note = parents
    ? `${parents} favorite parent${parents === 1 ? "" : "s"} will guide the next generation.`
    : "No favorites selected: all eligible candidates may breed.";
  const heading = held
    ? `Generation ${input.generation} · Review paused for inspection`
    : input.playback === "paused"
      ? `Generation ${input.generation} · Review paused`
      : waiting
        ? `Generation ${input.generation} · Next generation in ${seconds(remaining!)}s`
        : `Generation ${input.generation} · Ready for review`;
  return {
    phase: "review", step: 2, heading,
    detail: `${waiting ? `Review time: ${seconds(remaining!)}s remaining. ` : "Review and star candidate mosaics. "}${note}`,
    progressValue: waiting ? totalMs - remaining! : null,
    progressMax: totalMs,
    progressLabel: waiting
      ? `${seconds(remaining!)} seconds left in the review window${held || input.playback === "paused" ? ", paused" : ""}`
      : "Review window not running; no countdown currently active"
  };
}
