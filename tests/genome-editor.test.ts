import {describe,it,expect} from "vitest";
import {editQ16Genome,decodedDeltas,geneName,geneLockReason} from "../src/core/genome-editor";
describe("R275 candidate-specific Q16 editing",()=>{
 it("copies only the requested gene and preserves the parent genome",()=>{
  const base=new Uint16Array([0,100,65535]);
  const next=editQ16Genome(base,1,4096);
  expect(Array.from(next)).toEqual([0,4096,65535]);
  expect(Array.from(base)).toEqual([0,100,65535]);
 });
 it("rejects fractional, out-of-range and non-finite writes",()=>{
  const g=new Uint16Array([42]);
  for(const n of [-1,65536,1.5,NaN,Infinity])expect(()=>editQ16Genome(g,0,n)).toThrow();
  expect(()=>editQ16Genome(g,1,4)).toThrow();
 });
 it("uses repair only on copied values and checks resulting shape",()=>{
  const g=new Uint16Array([5,12]);
  const next=editQ16Genome(g,0,9,x=>{x[1]=7;return x;});
  expect(Array.from(next)).toEqual([9,7]);
  expect(Array.from(g)).toEqual([5,12]);
  expect(()=>editQ16Genome(g,0,9,()=>new Uint16Array(3))).toThrow();
 });
 it("names known engine genes and warns when overridden by session config",()=>{
  expect(geneName("mosaic","3.0.0",0)).toBe("Design family");
  expect(geneName("other","1",2)).toBe("Gene 3");
  expect(geneLockReason("mosaic","3.0.0",0,{familyId:2})).toContain("overrides");
  expect(geneLockReason("mosaic","3.0.0",0,{familyId:"evolved"})).toBeNull();
 });
 it("reports actual decoded phenotype changes without inventing causal effects",()=>{
  expect(decodedDeltas({cell:20,grout:1},{cell:25,grout:1})).toEqual([{name:"cell",before:"20",after:"25"}]);
 });
});
