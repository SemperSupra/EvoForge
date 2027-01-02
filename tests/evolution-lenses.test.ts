import {describe,it,expect} from "vitest";
import {lensStages,previewMetrics,ringMembership,populationProjection,DEFAULT_LENS_FILTER,defaultLensFilters} from "../src/ui/evolution-lenses";
import type {Candidate,GASettingsSnapshot} from "../src/core/types";
import {XorShift32,mixU32} from "../src/core/prng";
import {randomGenome,advanceGeneration} from "../src/core/ga";
import {mosaicEngine_v3,mosaicNoveltyKey} from "../src/engines/mosaic/v3";
// R271 (EvoForge-private #34): fixtures migrated to the single-favorite
 // model — "favorite" is the marked state; "retired" is the state the
 // Eligible stage excludes (the deleted "skipped" state filled that
 // role pre-r271). Stage/ring expectations below are unchanged.
 const candidate=(id:string,status:Candidate["status"]):Candidate=>({id,status,age:0,maxAge:5,genomeQ16:new Uint16Array([1])});
const p=(v:number)=>({w:2,h:2,rgba:new Uint8ClampedArray([v,v,v,255,v,v,v,255,v,v,v,255,v,v,v,255]),status:"ready" as const});
describe("live raster lenses",()=>{
 it("uses observed ready images and bounded descriptive measures",()=>{
  const black=previewMetrics(p(0))!,white=previewMetrics(p(255))!;
  expect(black.brightness).toBe(0);expect(white.brightness).toBeCloseTo(1);expect(white.saturation).toBe(0);expect(white.contrast).toBeCloseTo(0);
  expect(previewMetrics({...p(0),status:"gen"})).toBeNull();
 });
 it("records each actual retained and removed identity without changing candidates",()=>{
  const cs=[candidate("a","normal"),candidate("b","favorite"),candidate("c","retired"),candidate("d","normal")];
  const before=cs.map(c=>c.status);const m=new Map([["a",p(0)],["b",p(255)],["c",p(255)]]);
  const s=lensStages(cs,m,[{metric:"brightness",minimum:.5}]);
  expect(s.map(x=>x.ids)).toEqual([["a","b","c","d"],["a","b","c"],["a","b"],["b"],["b"]]);
  expect(s.map(x=>x.removed)).toEqual([[],["d"],["c"],["a"],[]]);expect(cs.map(c=>c.status)).toEqual(before);
 });
});

it("assigns each candidate exactly once to its deepest passed ring",()=>{const cs=[candidate("a","normal"),candidate("b","favorite"),candidate("c","retired"),candidate("d","normal")];const m=new Map([["a",p(0)],["b",p(255)],["c",p(255)]]);const r=ringMembership(lensStages(cs,m,[{metric:"brightness",minimum:.5}]));expect(r).toEqual([{id:"d",ring:0},{id:"c",ring:1},{id:"a",ring:2},{id:"b",ring:4}]);expect(new Set(r.map(x=>x.id)).size).toBe(cs.length);});
it("projects measured dimensions without implying fitness",()=>{
 // R279 (#36 diagnostic 8313088597): the default angle axis is
 // saturation (widest spread); radius stays contrast. Saturation 0
 // sits at the -135 degree end of the sweep.
 const q=populationProjection({brightness:.5,contrast:1,saturation:0,edge:0});
 expect(q.x).toBeCloseTo(-Math.SQRT1_2,12);expect(q.y).toBeCloseTo(-Math.SQRT1_2,12);
 // The pre-r279 default is unchanged when selected explicitly.
 expect(populationProjection({brightness:.5,contrast:1,saturation:0,edge:0},"brightness","contrast")).toEqual({x:1,y:0});
 expect(populationProjection({brightness:.5,contrast:0,saturation:.5,edge:0})).toEqual({x:0,y:0});
});
describe("r279 default lens filter (EvoForge-private #36)",()=>{
 it("pins the default filter shape",()=>{
  expect(DEFAULT_LENS_FILTER).toEqual({metric:"saturation",minimum:.4});
  const f=defaultLensFilters();expect(f).toEqual([DEFAULT_LENS_FILTER]);expect(f[0]).not.toBe(DEFAULT_LENS_FILTER);
  const cs=[candidate("a","normal"),candidate("b","favorite")];
  const s=lensStages(cs,new Map([["a",p(255)],["b",p(255)]]),f);
  expect(s.map(x=>x.label)).toEqual(["Exploration","Rendered","Eligible","Saturation ≥ 40%","Human picks"]);
 });
 it("keeps the default-filter ring distribution non-degenerate on the default session seed",async()=>{
  // Measured for the diagnostic follow-up: with NO filter the ring
  // distribution is [0,0,16,0] in every generation (the funnel passes
  // everyone); under the default saturation >= 40% filter both sides
  // of the filter stage stay populated. Gen 0 is pinned exactly;
  // gens 1..3 are pinned non-degenerate (both counts > 0).
  const settings:GASettingsSnapshot={pickN:4,mutationRate:.22,crossoverRate:.7,newBloodRate:.2,longevityMin:3,longevityMax:7};
  const config=mosaicEngine_v3.defaultConfig();
  const rng=new XorShift32(mixU32(123456789,0));
  let cands:Candidate[]=[];
  for(let i=0;i<16;i++){const r=rng.fork(i);const g=randomGenome(r,28);g[16]=Math.floor(((i%4)+.5)*65536/4);cands.push({id:`g0-c${i}`,genomeQ16:g,status:"normal",age:0,maxAge:5+(r.nextU32()%4)});}
  const expected0=[0,0,11,5,0];
  for(let gen=0;gen<4;gen++){
   const previews=new Map<string,{w:number;h:number;rgba:Uint8ClampedArray;status:"ready"}>();
   for(const c of cands){const {rgba}=await mosaicEngine_v3.renderRGBA(c.genomeQ16,config,{kind:"thumb",width:384,height:216,lod:2});previews.set(c.id,{w:384,h:216,rgba,status:"ready"});}
   const stages=lensStages(cands,previews as never,defaultLensFilters());
   expect(stages).toHaveLength(5);
   const rings=new Array(stages.length).fill(0);for(const m of ringMembership(stages))rings[m.ring]++;
   if(gen===0)expect(rings).toEqual(expected0);
   expect(rings[2]).toBeGreaterThan(0);expect(rings[3]).toBeGreaterThan(0);expect(rings[2]+rings[3]).toBe(16);
   cands=advanceGeneration({sessionSeed:123456789,generationIndex:gen,candidates:cands,settings,engine:mosaicEngine_v3,noveltyKey:g=>mosaicNoveltyKey(g,config)}).nextCandidates;
  }
 },300_000);
});
