import {FITNESS_METRICS,type FitnessMetric,type RasterMetrics} from "./fitness-objectives";

/** Pure, measured distributions from actual candidate image raster metrics.
 * The radar is an outcome observer, never an evolutionary fitness function. */
export type PopulationMeasurement = {
  generation:number;total:number;measured:number;
  metrics:Record<FitnessMetric,{mean:number;min:number;max:number;spread:number}>;
};
export type PopulationDelta = {
  fromGeneration:number;toGeneration:number;
  changes:Record<FitnessMetric,{before:number;after:number;delta:number}>;
};

export function summarizePopulationMeasurements(
  generation:number,entries:readonly (RasterMetrics|null)[]
):PopulationMeasurement|null{
  const valid=entries.filter((m):m is RasterMetrics=>m!==null&&
    FITNESS_METRICS.every(k=>Number.isFinite(m[k])&&m[k]>=0&&m[k]<=1));
  if(!valid.length)return null;
  const metrics={} as PopulationMeasurement["metrics"];
  for(const name of FITNESS_METRICS){
    const values=valid.map(m=>m[name]);
    const sum=values.reduce((a,b)=>a+b,0),min=Math.min(...values),max=Math.max(...values);
    metrics[name]={mean:sum/values.length,min,max,spread:max-min};
  }
  return {generation,total:entries.length,measured:valid.length,metrics};
}
export function comparePopulationMeasurements(
  before:PopulationMeasurement|null,after:PopulationMeasurement|null
):PopulationDelta|null{
  if(!before||!after||before.generation===after.generation)return null;
  const changes={} as PopulationDelta["changes"];
  for(const name of FITNESS_METRICS){
    const x=before.metrics[name].mean,y=after.metrics[name].mean;
    changes[name]={before:x,after:y,delta:y-x};
  }
  return {fromGeneration:before.generation,toGeneration:after.generation,changes};
}
