import {describe,it,expect} from "vitest";
import {advanceGeneration} from "../src/core/ga";
import type {Candidate,GASettingsSnapshot} from "../src/core/types";

const settings:GASettingsSnapshot={
 pickN:2,mutationRate:0,crossoverRate:0,newBloodRate:0,longevityMin:3,longevityMax:5
};
const candidate=(id:string,v:number,status:Candidate["status"]="normal"):Candidate=>({
 id,genomeQ16:new Uint16Array([v,v,v,v]),status,age:0,maxAge:5
});

describe("R277 genetic provenance assurance",()=>{
 it("a visible but disqualified favorite is retained, not falsely reported as offspring parent",()=>{
   const entries=[candidate("favorite",10,"picked"),candidate("eligible",20)];
   const result=advanceGeneration({
     sessionSeed:59,generationIndex:0,candidates:entries,settings,
     fitnessPassingIds:["eligible"],fitnessScores:{eligible:.8},traceLimit:2
   });
   expect(result.selectionImpact.starredParents).toBe(0);
   expect(result.selectionImpact.retainedFavorites).toBe(1);
   expect(result.selectionImpact.descendantsFromFavorites).toBe(0);
   expect(result.fitnessSelection?.starredExcludedIds).toEqual(["favorite"]);
   const offspring=result.traces?.find(t=>t.kind==="offspring");
   expect(offspring?.parentAId).toBe("eligible");
   expect(offspring?.parentBId).toBe("eligible");
   expect(offspring?.steps.at(-1)?.genome).toEqual([20,20,20,20]);
 });
 it("counts admitted favorite breeders, not every retained favorite",()=>{
   const entries=[candidate("a",10,"picked"),candidate("b",20,"picked"),
     candidate("c",30,"picked"),candidate("d",40)];
   const result=advanceGeneration({
     sessionSeed:59,generationIndex:0,candidates:entries,
     settings:{...settings,pickN:1},
     fitnessPassingIds:["a","b","c","d"],
     fitnessScores:{a:.9,b:.8,c:.7,d:.6},traceLimit:4
   });
   expect(result.selectionImpact.retainedFavorites).toBe(3);
   expect(result.selectionImpact.starredParents).toBe(1);
   expect(result.selectionImpact.descendantsFromFavorites).toBe(1);
   expect(result.fitnessSelection?.selectedParentIds).toEqual(["a"]);
 });
 it("fails closed on missing, nonfinite or out of range parent scoring",()=>{
   const entries=[candidate("a",10),candidate("b",20)];
   const cases:Record<string,number>[]=[{a:.5},{a:.5,b:NaN},{a:.5,b:Infinity},{a:.5,b:-.1},{a:.5,b:1.2}];
   for(const scores of cases){
     expect(()=>advanceGeneration({sessionSeed:1,generationIndex:0,candidates:entries,
       settings,fitnessPassingIds:["a","b"],fitnessScores:scores})).toThrow(/finite 0..1/);
   }
 });
 it("records a real novelty-fallback immigrant instead of claiming rejected parents bred",()=>{
   const entries=[candidate("a",10),candidate("b",20)];
   const result=advanceGeneration({
     sessionSeed:19,generationIndex:0,candidates:entries,settings,traceLimit:2,
     noveltyKey:()=> "deliberately-colliding-phenotype"
   });
   expect(result.traces?.[1].kind).toBe("new-blood");
   expect(result.traces?.[1].newBloodReason).toBe("novelty-fallback");
   expect(result.traces?.[1].parentAId).toBeUndefined();
   expect(result.traces?.[1].steps.some(s=>s.phase==="new-blood")).toBe(true);
   expect(result.traces?.[1].steps.at(-1)?.genome).toEqual(
     Array.from(result.nextCandidates[1].genomeQ16));
 });
 it("reports configured immigration and no-eligible-parent immigration distinctly",()=>{
   const entries=[candidate("a",10),candidate("b",20)];
   const immigrant=advanceGeneration({sessionSeed:5,generationIndex:0,candidates:entries,
     settings:{...settings,newBloodRate:1},traceLimit:2});
   expect(immigrant.traces?.every(t=>t.newBloodReason==="configured-immigrant")).toBe(true);
   const zeroPass=advanceGeneration({sessionSeed:5,generationIndex:0,candidates:entries,
     settings:{...settings,newBloodRate:0},fitnessPassingIds:[],
     fitnessScores:{a:.9,b:.8},traceLimit:2});
   expect(zeroPass.traces?.every(t=>t.newBloodReason==="no-eligible-parents")).toBe(true);
 });
 it("trace-enabled and trace-disabled GA outputs remain bit-identical",()=>{
   const entries=[candidate("a",10,"picked"),candidate("b",20),candidate("c",30)];
   const base={sessionSeed:9,generationIndex:7,candidates:entries,settings,
     fitnessPassingIds:["a","c"],fitnessScores:{a:.9,c:.8}};
   const normal=advanceGeneration(base),traced=advanceGeneration({...base,traceLimit:8});
   expect(traced.nextCandidates).toEqual(normal.nextCandidates);
   expect(traced.selectionImpact).toEqual(normal.selectionImpact);
   expect(traced.fitnessSelection).toEqual(normal.fitnessSelection);
 });
});
