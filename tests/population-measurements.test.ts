import {describe,it,expect} from "vitest";
import {summarizePopulationMeasurements,comparePopulationMeasurements} from "../src/core/population-measurements";
const a={brightness:.3,contrast:.5,saturation:.9,edge:.2};
const b={brightness:.7,contrast:.1,saturation:.5,edge:.6};
describe("radar is measurable outcomes, not selection gates",()=>{
 it("summarizes actual observed raster metrics and measured coverage",()=>{
  const x=summarizePopulationMeasurements(2,[a,b,null]);
  expect(x?.measured).toBe(2);expect(x?.total).toBe(3);
  expect(x?.metrics.brightness.mean).toBe(.5);
  expect(x?.metrics.brightness.spread).toBeCloseTo(.4);
 });
 it("shows before/after deltas with real source generations",()=>{
  const before=summarizePopulationMeasurements(0,[a,b]);
  const after=summarizePopulationMeasurements(1,[b,b]);
  const delta=comparePopulationMeasurements(before,after);
  expect(delta?.changes.brightness.delta).toBeCloseTo(.2);
  expect(delta?.fromGeneration).toBe(0);
  expect(delta?.toGeneration).toBe(1);
 });
 it("does not imply an outcome where no image metrics are available or the same generation is compared",()=>{
  expect(summarizePopulationMeasurements(0,[null])).toBeNull();
  const x=summarizePopulationMeasurements(1,[a]);
  expect(comparePopulationMeasurements(x,x)).toBeNull();
 });
});
