/**
 * R275 fitness objectives. Values come from the same deterministic raster
 * sample used by Population Radar. Fitness is an opt-in *selection policy*,
 * never a hidden aesthetic score or a change to canonical artwork pixels.
 */
export const FITNESS_METRICS = ["brightness","contrast","saturation","edge"] as const;
export type FitnessMetric = typeof FITNESS_METRICS[number];
export type FitnessGoal = "higher"|"lower";
export type RasterMetrics = Record<FitnessMetric,number>;
export type FitnessObjective = {
  id:string;
  metric:FitnessMetric;
  goal:FitnessGoal;
  target:number; // 0..1: score is zero beyond the objective's target boundary
  weight:number; // positive influence: 0.25..5
};
export type FitnessContribution = {
  id:string;
  metric:FitnessMetric;
  goal:FitnessGoal;
  actual:number;
  target:number;
  weight:number;
  achievement:number;
  weighted:number;
};
export type FitnessResult = {
  total:number; // normalized sum, 0..1 (scores are never estimated from raw genes)
  contributions:FitnessContribution[];
};

const bounded=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));
const allowed=new Set<string>(FITNESS_METRICS);

export function normalizeFitnessObjectives(raw:unknown):FitnessObjective[]{
  if(!Array.isArray(raw))return [];
  const out:FitnessObjective[]=[],seen=new Set<string>();
  for(const entry of raw){
    if(out.length>=6)break;
    if(!entry||typeof entry!=="object")continue;
    const o=entry as Partial<FitnessObjective>;
    if(typeof o.id!=="string"||!/^ring-[a-zA-Z0-9_-]{1,32}$/.test(o.id)||seen.has(o.id))continue;
    if(typeof o.metric!=="string"||!allowed.has(o.metric))continue;
    if(o.goal!=="higher"&&o.goal!=="lower")continue;
    if(typeof o.target!=="number"||!Number.isFinite(o.target))continue;
    if(typeof o.weight!=="number"||!Number.isFinite(o.weight))continue;
    seen.add(o.id);
    out.push({id:o.id,metric:o.metric,goal:o.goal,
      target:bounded(o.target,0,1),weight:bounded(o.weight,.25,5)});
  }
  return out;
}

export function scoreFitness(metrics:RasterMetrics|null,objectives:readonly FitnessObjective[]):FitnessResult|null{
  if(!metrics||!objectives.length)return null;
  let weighted=0,totalWeight=0;
  const contributions:FitnessContribution[]=[];
  for(const o of objectives){
    const value=metrics[o.metric];
    if(!Number.isFinite(value))return null;
    const actual=bounded(value,0,1);
    const achievement=o.goal==="higher"
      ? o.target>=1?(actual===1?1:0):bounded((actual-o.target)/(1-o.target),0,1)
      : o.target<=0?(actual===0?1:0):bounded((o.target-actual)/o.target,0,1);
    const part=achievement*o.weight;
    contributions.push({id:o.id,metric:o.metric,goal:o.goal,actual,
      target:o.target,weight:o.weight,achievement,weighted:part});
    weighted+=part;totalWeight+=o.weight;
  }
  if(!(totalWeight>0))return null;
  return {total:weighted/totalWeight,contributions};
}

/** Fitness rings are actual sequential eligibility filters; score is a separate ranking
 * value used ONLY among passing genomes. All rings must pass (AND semantics). */
export type FitnessGate = {
  id:string;metric:FitnessMetric;actual:number;goal:FitnessGoal;target:number;passes:boolean;
};
export type FitnessEvaluation = {passes:boolean;score:number;gates:FitnessGate[]};
export function evaluateFitnessRings(
  metrics:RasterMetrics|null,objectives:readonly FitnessObjective[]
):FitnessEvaluation|null{
  if(!metrics||!objectives.length)return null;
  const score=scoreFitness(metrics,objectives);
  if(!score)return null;
  const gates:FitnessGate[]=[];
  for(const o of objectives){
    const value=metrics[o.metric];
    if(!Number.isFinite(value))return null;
    const actual=bounded(value,0,1);
    const passes=o.goal==="higher"?actual>=o.target:actual<=o.target;
    gates.push({id:o.id,metric:o.metric,actual,goal:o.goal,target:o.target,passes});
  }
  return {passes:gates.every(g=>g.passes),score:score.total,gates};
}

export type FitnessPopulationEntry = {id:string;metrics:RasterMetrics|null};
export type FitnessFilterSummary = {
  measured:number;
  passingIds:string[];
  excludedIds:string[];
  perRing:{id:string;before:number;passed:number;removed:number}[];
};
export function summarizeFitnessFilters(
  entries:readonly FitnessPopulationEntry[],objectives:readonly FitnessObjective[]
):FitnessFilterSummary{
  const measured=entries.filter(e=>e.metrics!==null);
  const perRing:FitnessFilterSummary["perRing"]=[];
  let admitted=measured.slice();
  for(const objective of objectives){
    const next=admitted.filter(c=>evaluateFitnessRings(c.metrics,[objective])?.passes===true);
    perRing.push({id:objective.id,before:admitted.length,passed:next.length,removed:admitted.length-next.length});
    admitted=next;
  }
  const pass=new Set(admitted.map(e=>e.id));
  return {measured:measured.length,passingIds:admitted.map(e=>e.id),
    excludedIds:measured.filter(e=>!pass.has(e.id)).map(e=>e.id),perRing};
}

export function rankedFitnessPool<T extends {id:string}>(
  candidates:readonly T[],scores:Readonly<Record<string,number>>,
  maxParents:number
):T[]{
  const limit=Math.max(1,Math.min(candidates.length,Math.floor(maxParents)||1));
  return candidates.slice().sort((a,b)=>{
    const sa=scores[a.id],sb=scores[b.id];
    const va=typeof sa==="number"&&Number.isFinite(sa)?sa:-Infinity;
    const vb=typeof sb==="number"&&Number.isFinite(sb)?sb:-Infinity;
    return vb-va|| (a.id<b.id?-1:a.id>b.id?1:0);
  }).slice(0,limit);
}

export const fitnessFormula="Σ [weightᵢ × objective achievementᵢ] / Σ weightᵢ";
