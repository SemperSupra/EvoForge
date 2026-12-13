import { describe, expect, it } from "vitest";
import { describeEvolutionCycle, type EvolutionCycleInput } from "../src/core/evolution-cycle-view";

const sample: EvolutionCycleInput = {
  generation: 7, total: 16, ready: 16, failed: 0, selectedParents: 2,
  playback: "playing", inspecting: false, reviewingHistory: false, renderingHeld: false,
  reviewDurationMs: 12000, remainingReviewMs: 8000
};

describe("truthful evolution cycle display", () => {
  it("shows a real timed review window, not a percent-complete GA claim", () => {
    const view=describeEvolutionCycle(sample);
    expect(view.phase).toBe("review");
    expect(view.step).toBe(2);
    expect(view.progressValue).toBe(4000);
    expect(view.progressMax).toBe(12000);
    expect(view.heading).toContain("8s");
    expect(view.detail).toContain("2 favorite parents");
  });
  it("counts completed artwork jobs, never estimates render time", () => {
    const view=describeEvolutionCycle({...sample,total:16,ready:5,remainingReviewMs:null});
    expect(view.phase).toBe("render");
    expect(view.progressValue).toBe(5);
    expect(view.progressMax).toBe(16);
    expect(view.progressLabel).toContain("not a time estimate");
  });
  it("distinguishes initial seeding from actual breeding", () => {
    const view=describeEvolutionCycle({...sample,total:0,ready:0,remainingReviewMs:null});
    expect(view.phase).toBe("build");
    expect(view.progressValue).toBeNull();
    expect(view.detail).toContain("first generation");
  });
  it("reports failed renders instead of implying all work is complete", () => {
    const view=describeEvolutionCycle({...sample,ready:15,failed:1});
    expect(view.phase).toBe("error");
    expect(view.detail).toContain("advancement is blocked");
  });
  it("pauses review progress without throwing away the saved time", () => {
    const view=describeEvolutionCycle({...sample,playback:"paused",inspecting:true});
    expect(view.phase).toBe("review");
    expect(view.progressValue).toBe(4000);
    expect(view.heading).toContain("paused for inspection");
    expect(view.progressLabel).toContain("paused");
  });
  it("communicates review waiting rather than fabricating a time percentage", () => {
    const view=describeEvolutionCycle({...sample,playback:"paused",remainingReviewMs:null,selectedParents:0});
    expect(view.progressValue).toBeNull();
    expect(view.detail).toContain("all eligible candidates");
  });
  it("clamps malformed counts and countdowns", () => {
    const v=describeEvolutionCycle({...sample,ready:100,failed:999,remainingReviewMs:-1000});
    expect(v.phase).toBe("review");
    expect(v.progressValue).toBe(12000);
    expect(v.heading).toContain("0s");
  });
});
