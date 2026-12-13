import {describe,it,expect} from "vitest";
import {FITNESS_ORACLE_INTENT,FITNESS_ORACLE_VERSION,collectFitnessOracle,FitnessOracleFailure,FitnessOracleStale} from "../src/core/fitness-oracle";
import type {FitnessOracleCandidate,FitnessOraclePixels} from "../src/core/fitness-oracle";
import type {RasterMetrics} from "../src/core/fitness-objectives";
const candidates:FitnessOracleCandidate[]=[
  {id:"a",genomeQ16:new Uint16Array([102,300])},
  {id:"b",genomeQ16:new Uint16Array([900,600])}
];
const metrics=(r:FitnessOraclePixels):RasterMetrics=>({
  brightness:r.rgba[0]/255,contrast:0,saturation:0,edge:0
});
const renderer=async(g:Uint16Array, intent:typeof FITNESS_ORACLE_INTENT):Promise<FitnessOraclePixels>=>{
  expect(intent).toEqual({kind:"thumb",width:256,height:144,lod:2});
  const rgba=new Uint8ClampedArray(intent.width*intent.height*4);
  rgba[0]=g[0]%256;
  g[0]=0; // hostile renderer cannot mutate original genome.
  return {width:intent.width,height:intent.height,rgba};
};
describe("R276 fixed-fidelity GA fitness oracle",()=>{
  it("uses the same immutable sampling contract irrespective of preview quality",async()=>{
    const slow=await collectFitnessOracle(candidates,renderer,metrics,()=>true);
    const ultra=await collectFitnessOracle(candidates,renderer,metrics,()=>true);
    expect(slow).toEqual(ultra);
    expect(slow[0].intent).toBe(FITNESS_ORACLE_INTENT);
    expect(slow[0].version).toBe(FITNESS_ORACLE_VERSION);
    expect([...candidates[0].genomeQ16]).toEqual([102,300]);
  });
  it("fails closed for missing, corrupt and wrong-sized rasters",async()=>{
    await expect(collectFitnessOracle(candidates,async()=>({width:10,height:10,rgba:new Uint8ClampedArray(400)}),metrics,()=>true)).rejects.toBeInstanceOf(FitnessOracleFailure);
    await expect(collectFitnessOracle(candidates,async(g,i)=>({width:i.width,height:i.height,rgba:new Uint8ClampedArray(2)}),metrics,()=>true)).rejects.toBeInstanceOf(FitnessOracleFailure);
    await expect(collectFitnessOracle(candidates,renderer,()=>null,()=>true)).rejects.toBeInstanceOf(FitnessOracleFailure);
  });
  it("refuses a stale generation after a pending render settles",async()=>{
    let current=true;
    const promise=collectFitnessOracle(candidates,async(g,i)=>{current=false;return renderer(g,i);},metrics,()=>current);
    await expect(promise).rejects.toBeInstanceOf(FitnessOracleStale);
  });
  it("rejects duplicate IDs, empty populations and malformed metrics",async()=>{
    await expect(collectFitnessOracle([],renderer,metrics,()=>true)).rejects.toBeInstanceOf(FitnessOracleFailure);
    await expect(collectFitnessOracle([candidates[0],candidates[0]],renderer,metrics,()=>true)).rejects.toBeInstanceOf(FitnessOracleFailure);
    await expect(collectFitnessOracle(candidates,renderer,()=>({brightness:NaN,contrast:0,saturation:0,edge:0}),()=>true)).rejects.toBeInstanceOf(FitnessOracleFailure);
  });
});
