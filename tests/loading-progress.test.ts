import { test, expect } from "vitest";
// R283 (EvoForge-private #42): the shared loading indicator's honesty
// contract, pinned at the pure-function level — progress is a function
// of stage state only. Identical stage state always yields identical
// percent (no timer creep is possible), an unfinished active stage
// contributes only its measured sub-progress, and a stage list with no
// stages is indeterminate (null), never a fabricated number.
import { efLoadingPercent } from "../src/ui/chrome.mjs";

const stages = (done: boolean[], frac = 0, active = 1) => [
  { id: "graphics", weight: 10, done: done[0], frac: 0 },
  { id: "world", weight: 20, done: done[1], frac: active === 1 ? frac : 0 },
  { id: "ecosystem", weight: 20, done: done[2], frac: 0 },
  { id: "engine", weight: 40, done: done[3], frac: active === 3 ? frac : 0 },
  { id: "frame", weight: 10, done: done[4], frac: 0 },
];

test("no stages is indeterminate, never a number", () => {
  expect(efLoadingPercent([], null)).toBeNull();
  expect(efLoadingPercent(undefined as never, null)).toBeNull();
});

test("percent is completed stage weight only; the active stage adds nothing unmeasured", () => {
  expect(efLoadingPercent(stages([false, false, false, false, false]), "graphics")).toBe(0);
  expect(efLoadingPercent(stages([true, false, false, false, false]), "world")).toBe(10);
  expect(efLoadingPercent(stages([true, true, true, false, false]), "engine")).toBe(50);
  expect(efLoadingPercent(stages([true, true, true, true, true]), null)).toBe(100);
});

test("measured sub-progress counts toward the active stage only, clamped to its weight", () => {
  expect(efLoadingPercent(stages([true, false, false, false, false], 0.5, 1), "world")).toBe(20);
  expect(efLoadingPercent(stages([true, false, false, false, false], 7, 1), "world")).toBe(30);
  expect(efLoadingPercent(stages([true, false, false, false, false], -2, 1), "world")).toBe(10);
  // Sub-progress recorded on a non-active stage moves nothing.
  expect(efLoadingPercent(stages([true, false, false, false, false], 0.9, 3), "world")).toBe(10);
});

test("percent is a pure function of stage state — same state, same value, always", () => {
  const s = stages([true, true, false, false, false], 0.25, 3);
  const first = efLoadingPercent(s, "engine");
  for (let i = 0; i < 50; i++) expect(efLoadingPercent(s, "engine")).toBe(first);
  expect(first).toBe(40);
});

test("a completed load is exactly 100 and never above", () => {
  const s = stages([true, true, true, true, true]);
  expect(efLoadingPercent(s, null)).toBe(100);
  expect(efLoadingPercent([{ id: "a", weight: 1, done: true, frac: 5 }], null)).toBe(100);
});
