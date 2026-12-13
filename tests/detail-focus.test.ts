import { describe, expect, it } from "vitest";
import { restoreEvolutionAfterDetail, suspendEvolutionForDetail } from "../src/core/detail-focus";

describe("candidate inspection suspends evolution and restores the former state", () => {
  it.each(["playing","paused"] as const)("returns to %s when detail closes", playback => {
    const {paused,resume}=suspendEvolutionForDetail(playback,7,3,8300);
    expect(paused).toBe("paused");
    expect(resume.playback).toBe(playback);
    expect(restoreEvolutionAfterDetail(resume,7,3)).toEqual({playback,remainingReviewMs:8300});
  });

  it("preserves a paused review delay instead of advancing during inspection", () => {
    const {resume}=suspendEvolutionForDetail("playing",4,2,1850);
    expect(restoreEvolutionAfterDetail(resume,4,2)).toEqual({playback:"playing",remainingReviewMs:1850});
  });

  it("discards a stale countdown after a preview/engine refinement intent changes", () => {
    const {resume}=suspendEvolutionForDetail("playing",4,2,1850);
    expect(restoreEvolutionAfterDetail(resume,4,3)).toEqual({playback:"playing",remainingReviewMs:null});
    expect(restoreEvolutionAfterDetail(resume,5,0)).toEqual({playback:"playing",remainingReviewMs:null});
  });

  it("keeps a review delay absent when the source was not yet ready", () => {
    const {resume}=suspendEvolutionForDetail("paused",4,2,null);
    expect(restoreEvolutionAfterDetail(resume,4,2)).toEqual({playback:"paused",remainingReviewMs:null});
  });

  it("clamps late nonnegative countdown values at inspection start", () => {
    expect(suspendEvolutionForDetail("playing",7,1,-20).resume.remainingReviewMs).toBe(0);
  });
});
