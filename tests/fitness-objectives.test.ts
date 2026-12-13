import { describe,it,expect } from "vitest";
import {normalizeFitnessObjectives,scoreFitness,evaluateFitnessRings,summarizeFitnessFilters,rankedFitnessPool,type FitnessObjective,type RasterMetrics} from "../src/core/fitness-objectives";

const a:FitnessObjective={id:"ring-a",metric:"brightness",goal:"higher",target:.5,weight:1};
const b:FitnessObjective={id:"ring-b",metric:"contrast",goal:"lower",target:.8,weight:3};
const m:RasterMetrics={brightness:.75,contrast:.2,saturation:.5,edge:.3};

describe("R275 deterministic, opt-in fitness-objective rings",()=>{
 it("has no fitness score without objective rings",()=>{
   expect(scoreFitness(m,[])).toBeNull();
   expect(scoreFitness(null,[a])).toBeNull();
 });
 it("evaluates actual weighted normalized objective achievements",()=>{
   const value=scoreFitness(m,[a,b])!;
   expect(value.contributions[0].achievement).toBe(.5);
   expect(value.contributions[1].achievement).toBeCloseTo(.75);
   expect(value.total).toBeCloseTo((.5+3*.75)/4);
 });
 it("takes direction and threshold seriously",()=>{
   expect(scoreFitness({...m,brightness:.3},[a])!.total).toBe(0);
   expect(scoreFitness({...m,brightness:1},[a])!.total).toBe(1);
   expect(scoreFitness({...m,contrast:1},[b])!.total).toBe(0);
   expect(scoreFitness({...m,contrast:0},[b])!.total).toBe(1);
 });
 it("defines fitness rings as strict AND eligibility gates, not just weighted score increases",()=>{
   const rules=[a,b];
   expect(evaluateFitnessRings(m,rules)?.passes).toBe(true);
   const failsBrightness={...m,brightness:.4};
   expect(evaluateFitnessRings(failsBrightness,rules)?.passes).toBe(false);
   const failsContrast={...m,contrast:.9};
   expect(evaluateFitnessRings(failsContrast,rules)?.gates.map(g=>g.passes)).toEqual([true,false]);
   expect(evaluateFitnessRings(m,[]) ).toBeNull();
 });
 it("each added fitness ring removes actual candidates from the breeder set",()=>{
   const inputs=[{id:"passes",metrics:m},
     {id:"fails-bright",metrics:{...m,brightness:.2}},
     {id:"fails-contrast",metrics:{...m,contrast:.95}},
     {id:"unmeasured",metrics:null}];
   const first=summarizeFitnessFilters(inputs,[a]);
   const second=summarizeFitnessFilters(inputs,[a,b]);
   expect(first.measured).toBe(3);
   expect(first.passingIds).toEqual(["passes","fails-contrast"]);
   expect(second.passingIds).toEqual(["passes"]);
   expect(second.excludedIds).toEqual(["fails-bright","fails-contrast"]);
   expect(second.perRing).toEqual([
     {id:"ring-a",before:3,passed:2,removed:1},
     {id:"ring-b",before:2,passed:1,removed:1}
   ]);
   expect(summarizeFitnessFilters(inputs,[b]).passingIds).toEqual(["passes","fails-bright"]);
 });
 it("produces deterministic ranking and ID tie-breaking",()=>{
   const ranked=rankedFitnessPool([{id:"z"},{id:"b"},{id:"a"},{id:"m"}],{z:.2,b:.9,a:.9,m:.1},2);
   expect(ranked.map(x=>x.id)).toEqual(["a","b"]);
 });
 it("strictly validates persisted rings, caps count, deduplicates IDs",()=>{
   expect(normalizeFitnessObjectives([a,a,{...a,id:"bad"}])).toEqual([a]);
   expect(normalizeFitnessObjectives([ {...a,id:"ring-q",weight:50,target:-5}])).toEqual([
     {...a,id:"ring-q",weight:5,target:0}
   ]);
   expect(normalizeFitnessObjectives([{},null,"garbage"])).toEqual([]);
 });
 it("never evaluates NaN as a valid score",()=>{
   expect(scoreFitness({...m,brightness:NaN},[a])).toBeNull();
 });
});
