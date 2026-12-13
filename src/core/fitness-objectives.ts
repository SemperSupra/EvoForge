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
