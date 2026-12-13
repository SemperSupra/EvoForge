import {describe,it,expect} from "vitest";
import {advanceGeneration} from "../src/core/ga";
import type {Candidate,GASettingsSnapshot} from "../src/core/types";
const base:GASettingsSnapshot={pickN:2,mutationRate:0,crossoverRate:0,newBloodRate:0,longevityMin:4,longevityMax:4};
const c=(id:string,v:number,status:Candidate["status"]="normal"):Candidate=>
 ({id,genomeQ16:new Uint16Array([v,v,v,v]),status,age:0,maxAge:4});

describe("R275 real selection and genome trace",()=>{
 it("no-ring and no-trace execution remains bit-identical to instrumented execution",()=>{
  const input={sessionSeed:808,generationIndex:2,candidates:[c("a",10),c("b",30),c("c",50)],settings:base};
  const normal=advanceGeneration(input),traced=advanceGeneration({...input,traceLimit:3});
  expect(traced.nextCandidates).toEqual(normal.nextCandidates);
  expect(traced.selectionImpact).toEqual(normal.selectionImpact);
  expect(normal.traces).toBeUndefined();
  expect(normal.fitnessSelection).toBeUndefined();
 });
 it("actual high fitness candidate displaces low candidate from parent pool",()=>{
  const input={sessionSeed:808,generationIndex:2,candidates:[c("a",10),c("b",30),c("c",50)],settings:base};
  const out=advanceGeneration({...input,fitnessScores:{a:.05,b:.9,c:.8},traceLimit:3});
  expect(out.fitnessSelection?.selectedParentIds).toEqual(["b","c"]);
  expect(out.fitnessSelection?.eligible).toBe(3);
  for(const cand of out.nextCandidates)expect(Array.from(cand.genomeQ16).every(v=>v!==10)).toBe(true);
 });
 it("starred parents still take precedence over a fitter unstarred candidate",()=>{
  const input={sessionSeed:808,generationIndex:2,candidates:[c("a",10,"picked"),c("b",30)],settings:base};
  const out=advanceGeneration({...input,fitnessScores:{a:0,b:1},traceLimit:2});
  expect(out.fitnessSelection?.selectedParentIds).toEqual(["a"]);
  expect(out.selectionImpact.retainedFavorites).toBe(1);
 });
 it("recorded child events correspond to the final Q16 genome and actual parent choice",()=>{
  const input={sessionSeed:808,generationIndex:2,candidates:[c("a",10),c("b",30)],settings:base};
  const out=advanceGeneration({...input,traceLimit:2});
  expect(out.traces).toHaveLength(2);
  for(const trace of out.traces??[]){
   const child=out.nextCandidates.find(c=>c.id===trace.childId)!;
   expect(trace.steps.at(-1)?.phase).toBe("final");
   expect(trace.steps.at(-1)?.genome).toEqual(Array.from(child.genomeQ16));
   if(trace.kind==="offspring")expect(["a","b"]).toContain(trace.parentAId);
  }
 });
 it("new blood is labeled as an actual event, not fake crossover",()=>{
  const out=advanceGeneration({sessionSeed:1,generationIndex:0,candidates:[c("a",10),c("b",30)],
    settings:{...base,newBloodRate:1},traceLimit:2});
  expect(out.traces?.every(t=>t.kind==="new-blood"&&t.steps[0].phase==="new-blood")).toBe(true);
 });
});
