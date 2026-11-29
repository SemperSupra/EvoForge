import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {rng,simulate,controller} from './metabolism.mjs';
import {compile,evaluate,randomTree,mutate} from './wasm-ir.mjs';
const rows=[];for(const seed of [7,42,2027,65537,99991,20261129])for(const mutable of [false,true]){const r=simulate(seed,{mutable});assert.ok(r.conserved);rows.push(r);}
assert.deepEqual(simulate(42),simulate(42));
const next=rng(42),training=Array.from({length:64},()=>[next(255)-127,next(255)-127,next(255)-127]),holdout=Array.from({length:64},()=>[next(255)-127,next(255)-127,next(255)-127]);
const target=x=>(x[0]-x[1]+x[2])|0;
const error=(fn,inputs)=>inputs.reduce((a,x)=>a+Math.min(1e8,Math.abs(fn(...x)-target(x))),0)/inputs.length;
let population=Array.from({length:48},()=>randomTree(next)),first=null,best=null;
for(let g=0;g<40;g++){const ranked=population.map(tree=>{const m=compile(tree);return {tree,loss:error(m.call,training),cost:m.cost,bytes:m.bytes.length};}).sort((a,b)=>a.loss-b.loss||a.cost-b.cost);if(!first)first=ranked[0];best=ranked[0];population=[...ranked.slice(0,8).map(r=>r.tree),...Array.from({length:40},()=>mutate(ranked[next(8)].tree,next))];}
assert.ok(best.loss<=first.loss);
for(let i=0;i<128;i++){const t=randomTree(next),m=compile(t);for(const x of holdout.slice(0,8))assert.equal(m.call(...x),evaluate(t,x));}
const m=compile(best.tree);assert.equal(WebAssembly.Module.imports(new WebAssembly.Module(m.bytes)).length,0);
assert.deepEqual(WebAssembly.Module.exports(new WebAssembly.Module(m.bytes)),[{name:'move',kind:'function'}]);
assert.throws(()=>compile({op:'loop',a:{input:0},b:{const:1}}));
const testInput=Int16Array.from([42,91,-18]),weights=Int8Array.from({length:47},()=>next(65)-32);
let hidden=new Int16Array(4),checksum=0,start=performance.now();
for(let i=0;i<512*1000;i++){const r=controller(weights,testInput,hidden);hidden=r.state;checksum+=r.choice;}
const neuralMs=performance.now()-start;let value=0;start=performance.now();for(let i=0;i<512*1000;i++)value=(value+m.call(i&127,34,77))|0;const wasmMs=performance.now()-start;
const report={scope:'independent reference; no Arena kernel integration, no physical mobile, no biological fidelity claim',rows,wasm:{initialTrainingLoss:first.loss,finalTrainingLoss:best.loss,heldoutLoss:error(m.call,holdout),initialHeldoutLoss:error(compile(first.tree).call,holdout),bytes:m.bytes.length,cost:m.cost,tree:best.tree,crossCheckPrograms:128,checksum:value,msPer512:wasmMs/1000},neural:{weights:47,hidden:4,msPer512:neuralMs/1000,checksum}};
await mkdir('metabolic-brains-evidence',{recursive:true});await writeFile('metabolic-brains-evidence/report.json',JSON.stringify(report,null,2));
console.log('METABOLIC_BRAINS_RECEIPT '+JSON.stringify({...report,rows:rows.map(r=>({seed:r.seed,mutable:r.mutable,conserved:r.conserved,final:r.final}))}));
