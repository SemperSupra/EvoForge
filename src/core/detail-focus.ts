import type { Playback } from "./types";

/** Keep the pre-inspection evolution state, even while navigating between candidates. */
export type DetailResume = {
  playback: Playback;
  generationId: number;
  renderIntentId: number;
  remainingReviewMs: number | null;
};

export function suspendEvolutionForDetail(
  playback: Playback,
  generationId: number,
  renderIntentId: number,
  remainingReviewMs: number | null
): { paused: Playback; resume: DetailResume } {
  return {
    paused: "paused",
    resume: {
      playback,
      generationId,
      renderIntentId,
      remainingReviewMs: remainingReviewMs === null ? null : Math.max(0, remainingReviewMs)
    }
  };
}

export function restoreEvolutionAfterDetail(
  saved: DetailResume,
  generationId: number,
  renderIntentId: number
): { playback: Playback; remainingReviewMs: number | null } {
  const unchangedGeneration = saved.generationId === generationId && saved.renderIntentId === renderIntentId;
  return {
    playback: saved.playback,
    // Preserve remaining review time only if no settings edit invalidated the previews.
    remainingReviewMs: unchangedGeneration ? saved.remainingReviewMs : null
  };
}
