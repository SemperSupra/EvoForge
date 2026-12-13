import type { Candidate, GASettingsSnapshot } from "./types";
import { XorShift32, mixU32 } from "./prng";
import type { CandidateEngine } from "../engines/types";
import {rankedFitnessPool} from "./fitness-objectives";

export type AdvanceInput = {
  sessionSeed: number;
  generationIndex: number;
  candidates: Candidate[];
  settings: GASettingsSnapshot;
  engine?: Pick<CandidateEngine, "mutate" | "crossover" | "repair">;
  noveltyKey?: (genome:Uint16Array)=>string;
  /** Absent = exact historical parent selection. Present = scored top-N parent pool. */
  fitnessScores?:Readonly<Record<string,number>>;
  /** Explicit pass list; an empty list means no individual satisfies the configured rings. */
  fitnessPassingIds?:readonly string[];
  /** 0 (default) does not capture traces; >0 captures bounded actual operations. */
  traceLimit?:number;
};
// Observed lineage counts from this exact deterministic generation; not estimated UI heuristics.
export type SelectionImpact = {
  starredParents: number;
  retainedFavorites: number;
  retiredFavorites: number;
  descendantsFromFavorites: number;
  newBlood: number;
};
export type GeneticTraceStep = {phase:"parent-a"|"parent-b"|"crossover"|"mutation"|"repair"|"novelty"|"new-blood"|"retained"|"retired"|"final";genome:number[]};
export type GeneticTrace = {
  childId:string;
  kind:"offspring"|"new-blood"|"retained"|"retired";
  parentAId?:string;
  parentBId?:string;
  crossed?:boolean;
  newBloodReason?:"configured-immigrant"|"no-eligible-parents"|"novelty-fallback";
  steps:GeneticTraceStep[];
};
export type FitnessSelection = {
  eligible:number;
  passingIds:string[];
  filteredOutIds:string[];
  starredExcludedIds:string[];
  selectedParentIds:string[];
  scored: {id:string;score:number}[];
};
export type AdvanceOutput = {
  nextCandidates:Candidate[];
  selectionImpact:SelectionImpact;
  fitnessSelection?:FitnessSelection;
  traces?:GeneticTrace[];
};

function clamp01(x: number) { return x < 0 ? 0 : x > 1 ? 1 : x; }

export function randomGenome(rng: XorShift32, len: number): Uint16Array {
  const g = new Uint16Array(len);
  for (let i = 0; i < len; i++) g[i] = (rng.nextU32() & 0xffff) >>> 0;
  return g;
}

export function advanceGeneration(input: AdvanceInput): AdvanceOutput {
  const { sessionSeed, generationIndex, candidates, settings, engine, noveltyKey } = input;
  const traceLimit=Number.isFinite(input.traceLimit)?Math.max(0,Math.min(64,Math.floor(input.traceLimit!))):0;
  const traces:GeneticTrace[]=[];
  const shouldTrace=()=>traceLimit>0&&traces.length<traceLimit;
  const snap=(phase:GeneticTraceStep["phase"],genome:Uint16Array):GeneticTraceStep=>
    ({phase,genome:Array.from(genome)});
  const compare = (a: Candidate,b: Candidate) => engine ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.id.localeCompare(b.id);
  const rng = new XorShift32(mixU32(sessionSeed >>> 0, generationIndex >>> 0));

  const popSize = candidates.length;
  const genomeLen = candidates[0]?.genomeQ16?.length ?? 64;
  const next: Candidate[] = [];
  const selectionImpact: SelectionImpact = {starredParents:0,retainedFavorites:0,retiredFavorites:0,descendantsFromFavorites:0,newBlood:0};

  const alive = candidates.filter(c => c.status !== "retired");
  const picked = alive.filter(c => c.status === "picked").slice().sort(compare);
  selectionImpact.starredParents=picked.length;
  const normals=alive.filter(c=>c.status==="normal");
  const hasFitnessGates=input.fitnessPassingIds!==undefined;
  const allowed=new Set(input.fitnessPassingIds??[]);
  const unfiltered=alive.filter(c=>c.status==="normal"||c.status==="picked").sort(compare);
  const feasible=hasFitnessGates?unfiltered.filter(c=>allowed.has(c.id)):unfiltered;
  const favored=feasible.filter(c=>c.status==="picked");
  const eligiblePool=hasFitnessGates
    ? (favored.length?favored:feasible)
    : (picked.length?picked:(normals.length?normals:alive))
        .filter(c=>c.status!=="skipped").slice().sort(compare);
  if(input.fitnessScores&&eligiblePool.some(c=>{
    const v=input.fitnessScores![c.id];return !Number.isFinite(v)||v<0||v>1;
  }))throw Error("Fitness selection requires finite 0..1 scores for every admitted parent");
  const fitnessActive=input.fitnessScores!==undefined&&eligiblePool.length>0;
  const pool=fitnessActive
    ? rankedFitnessPool(eligiblePool,input.fitnessScores!,settings.pickN)
    : eligiblePool;
  const fitnessSelection:FitnessSelection|undefined=(fitnessActive||hasFitnessGates)?
    {eligible:eligiblePool.length,passingIds:feasible.map(c=>c.id),
      filteredOutIds:hasFitnessGates?unfiltered.filter(c=>!allowed.has(c.id)).map(c=>c.id):[],
      starredExcludedIds:hasFitnessGates?picked.filter(c=>!allowed.has(c.id)).map(c=>c.id):[],
      selectedParentIds:pool.map(c=>c.id),
      scored:eligiblePool.map(c=>({id:c.id,score:input.fitnessScores?.[c.id]??0}))
        .sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0))}:undefined;
  // This counts favorite candidates actually ADMITTED to the breeding pool,
  // not every retained/visible star or only those with a winning score.
  selectionImpact.starredParents=pool.filter(c=>c.status==="picked").length;

  // A favorite remains a visible selected parent while it is alive; longevity still applies.
  for (const c of picked) {
    const age2 = (c.age | 0) + 1;
    if (age2 >= (c.maxAge | 0)) {
      next.push({ ...c, status: "retired", age: age2 });
      selectionImpact.retiredFavorites++;
    } else {
      next.push({ ...c, status: "picked", age: age2 });
      selectionImpact.retainedFavorites++;
    }
    if(shouldTrace())traces.push({childId:c.id,kind:age2>=(c.maxAge|0)?"retired":"retained",
      parentAId:c.id,steps:[snap(age2>=(c.maxAge|0)?"retired":"retained",c.genomeQ16)]});
    if (next.length >= popSize) break;
  }

  const seen=new Set(noveltyKey?next.map(c=>noveltyKey(c.genomeQ16)):[]);
  for (let i = next.length; i < popSize; i++) {
    const r = rng.fork(i);
    const immigrant = r.nextFloat01() < clamp01(settings.newBloodRate);
    let genome: Uint16Array;
    let newBlood=immigrant||pool.length===0;
    const record=shouldTrace();
    const steps:GeneticTraceStep[]=[];
    let parentAId:string|undefined,parentBId:string|undefined,crossed=false;
    let parentWasFavorite=false;
    let newBloodReason:GeneticTrace["newBloodReason"]=newBlood?
      immigrant?"configured-immigrant":"no-eligible-parents":undefined;
    if(newBlood){
      genome=randomGenome(r,genomeLen);
      if(record)steps.push(snap("new-blood",genome));
    }else{
      const a=pool[(r.nextU32()%pool.length)|0];
      const b=pool[(r.nextU32()%pool.length)|0];
      parentAId=a.id;parentBId=b.id;
      parentWasFavorite=a.status==="picked"||b.status==="picked";
      crossed=r.nextFloat01()<clamp01(settings.crossoverRate);
      if(record){steps.push(snap("parent-a",a.genomeQ16));steps.push(snap("parent-b",b.genomeQ16));}
      const nextFloat=()=>r.nextFloat01();
      genome=crossed?(engine?engine.crossover(a.genomeQ16,b.genomeQ16,nextFloat,settings):crossover(r,a.genomeQ16,b.genomeQ16)):a.genomeQ16.slice();
      if(record)steps.push(snap("crossover",genome));
      genome=engine?engine.mutate(genome,nextFloat,settings):mutate(r,genome,clamp01(settings.mutationRate));
      if(record)steps.push(snap("mutation",genome));
      if(engine?.repair){genome=engine.repair(genome);if(record)steps.push(snap("repair",genome));}
    }

    if(noveltyKey){
      let key=noveltyKey(genome),attempts=0;
      for(let attempt=0;attempt<8&&seen.has(key);attempt++){
        attempts++;
        if(attempt===7){newBlood=true;newBloodReason="novelty-fallback";}
        genome=attempt===7?randomGenome(r,genomeLen):engine?engine.mutate(genome,()=>r.nextFloat01(),settings):mutate(r,genome,clamp01(settings.mutationRate));
        if(record&&attempt===7)steps.push(snap("new-blood",genome));
        if(engine?.repair)genome=engine.repair(genome);
        key=noveltyKey(genome);
      }
      if(record&&attempts)steps.push(snap("novelty",genome));
      seen.add(key);
    }
    if(newBlood)selectionImpact.newBlood++;
    else if(parentWasFavorite)selectionImpact.descendantsFromFavorites++;
    const childId=`g${generationIndex+1}-c${i}`;
    next.push({
      id:childId,
      genomeQ16:genome,
      status:"normal",
      age:0,
      maxAge:sampleLongevity(r,settings.longevityMin,settings.longevityMax)
    });
    if(record){
      steps.push(snap("final",genome));
      traces.push({childId,kind:newBlood?"new-blood":"offspring",
        ...(newBlood?{newBloodReason}:{parentAId,parentBId,crossed}),steps});
    }
  }

  return {nextCandidates:next,selectionImpact,
    ...(fitnessSelection?{fitnessSelection}:{}),
    ...(traceLimit>0?{traces}:{})};
}

export function crossover(r: XorShift32, a: Uint16Array, b: Uint16Array): Uint16Array {
  const len = Math.min(a.length, b.length);
  const out = new Uint16Array(len);
  const cut = (r.nextFloat01() * len) | 0;
  for (let i = 0; i < len; i++) out[i] = (i < cut) ? a[i] : b[i];
  return out;
}
export function mutate(r: XorShift32, g: Uint16Array, rate01: number): Uint16Array {
  const out = g.slice();
  for (let i = 0; i < out.length; i++) {
    if (r.nextFloat01() < rate01) {
      const delta = (r.nextU32() & 0x3ff) - 0x200;
      out[i] = (out[i] + delta) & 0xffff;
    }
  }
  return out;
}
export function sampleLongevity(r: XorShift32, min: number, max: number): number {
  const lo = Math.max(1, min|0);
  const hi = Math.max(lo, max|0);
  const t = r.nextFloat01();
  return lo + ((t * (hi - lo + 1)) | 0);
}
