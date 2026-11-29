import test from 'node:test';
import assert from 'node:assert/strict';
import {CONTRACT,catalog,validateSelection,packageSelection,verifyPack,digestPack,negotiate} from './contract.mjs';
import {PRE_REGISTERED,experimentalWorlds,experimentProtocol} from './world-experiments.mjs';
import {evolve} from './ea.mjs';
import {manifest,admission,loadSlice} from './slices.mjs';
const kinds=catalog(),results={fauna:[],flora:[],worldPairs:0,workspaces:[],negative:0,ea:null};
const ctx=(tier='lite',backend='cpu-wasm-webgl2')=>({tier,backend,verified:true,maxNodes:7200,maxCreatures:512,allowWorldEditor:tier==='high'});
const definition=async id=>(await import('../../meta-build/organisms/'+id+'.mjs')).default;
const packFauna=def=>packageSelection({
 schema:CONTRACT.schema,engine:CONTRACT.engine,kind:'fauna',id:def.id,
 genotype:{encoding:'archetype-r122-v1',slot:def.slot,diet:[...def.genome.diet],affinity:[...def.genome.affinity],traits:[...def.genome.traits],physio:[...def.genome.physio]},
 appearance:{palette:'original',morphologyTier:'lite'},
 origin:{seed:42,operator:'r146-smoke',candidate:0,provenanceTag:'reviewed-r140-archetype'},
 constraints:{maxNodes:def.nodes,minTier:'lite',capabilities:['arena-r122.fauna-archetype']}
});
test('six source-grounded fauna portable in all three presentation tiers',async()=>{
 assert.equal(kinds.fauna.length,6);
 for(const {id}of kinds.fauna){
  const def=await definition(id),p=packFauna(def),sha=await digestPack(p);
  const parsed=await verifyPack(JSON.parse(JSON.stringify(p)),sha);
  assert.equal(parsed.id,id);assert.ok(parsed.genotype.diet.length===4);
  for(const tier of ['lite','standard','high']){
   const receipt=negotiate(p,ctx(tier,tier==='high'?'webgpu':'cpu-wasm-webgl2'));
   assert.equal(receipt.biology,'arena-r122');assert.equal(receipt.accepted,true);
   assert.ok(receipt.caveat.includes('NOT IMPLEMENTED'));
  }
  const tampered=structuredClone(p);tampered.payload.genotype.traits[0]+=0.01;
  await assert.rejects(verifyPack(tampered,sha),/byte count/);results.negative++;
  const reboxed=packageSelection(tampered.payload);
  await assert.rejects(verifyPack(reboxed,sha),/checksum mismatch/);results.negative++;
  const unknown=structuredClone(parsed);unknown.genotype.executable='https://host.invalid/unsafe.mjs';
  assert.throws(()=>validateSelection(unknown),/Unknown fauna genotype field/);results.negative++;
  results.fauna.push({id,bytes:p.byteLength,sha});
 }
});
test('legacy flora are resource densities, never living plant genotypes',async()=>{
 for(const id of kinds.flora.map(x=>x.id)){
  const def=await definition(id);
  const p=packageSelection({
   schema:CONTRACT.schema,engine:CONTRACT.engine,kind:'flora-resource',id,
   genotype:{encoding:'legacy-single-plane',initialDensity:def.initialDensity,heritable:false},
   appearance:{palette:'original',morphologyTier:'lite'},origin:{seed:42,operator:'r146-smoke'},
   constraints:{maxNodes:0,minTier:'lite',capabilities:['arena-r122.flora-resource']}
  });
  const sha=await digestPack(p);await verifyPack(p,sha);
  assert.equal(negotiate(p,ctx()).render,'procedural-lite');
  const bad=structuredClone(p.payload);bad.genotype.heritable=true;
  assert.throws(()=>validateSelection(bad),/No plant heredity/);results.negative++;
  results.flora.push({id,sha,heritable:false,bytes:p.byteLength});
 }
 assert.throws(()=>validateSelection({
  schema:CONTRACT.schema,engine:CONTRACT.engine,kind:'flora',id:'evolving-plant',
  genotype:{encoding:'plant-genome-v1'},appearance:{palette:'green',morphologyTier:'lite'},
  origin:{seed:42},constraints:{maxNodes:3,minTier:'lite',capabilities:['arena.plant.dna']}
 }),/Unsupported organism kind/);results.negative++;
});
test('five preregistered matched-seed world hypotheses, without fabricated outcomes',async()=>{
 assert.equal(PRE_REGISTERED.length,5);
 const p=experimentProtocol(),trials=experimentalWorlds();
 assert.equal(p.status,'DESIGNED_UNTESTED');assert.equal(trials.length,25);
 for(const t of trials){
  assert.equal(t.seed,t.control.payload.seed);assert.equal(t.seed,t.trial.payload.seed);
  assert.equal(t.trial.payload.hypothesis.status,'unproven');
  assert.equal(t.trial.payload.hypothesis.controlWorldId,t.control.payload.id);
  const a=await digestPack(t.trial),b=await digestPack(t.control);
  assert.notEqual(a,b);await verifyPack(t.trial,a);await verifyPack(t.control,b);
  assert.equal(negotiate(t.trial,ctx()).editor,false);
  assert.equal(negotiate(t.trial,ctx('high','webgpu')).editor,true);
  results.worldPairs++;
 }
 assert.deepEqual(p.untouchedHoldoutSeeds,[271828,8675309,123456789]);
});
test('four lazy workspace slices honor feature tier; Arena never imported',async()=>{
 const m=manifest();
 assert.deepEqual(Object.keys(m).sort(),['arena','creature-evolver','flora-evolver','world-editor']);
 assert.equal(admission('world-editor','lite').enabled,false);
 assert.equal(admission('flora-evolver','lite').enabled,false);
 await assert.rejects(loadSlice('world-editor','lite'),/Unavailable/);
 assert.equal(typeof (await loadSlice('creature-evolver','lite')).api.evolve,'function');
 assert.equal((await loadSlice('world-editor','high')).api.PRE_REGISTERED.length,5);
 assert.ok((await loadSlice('arena','lite')).api.status.includes('NOT_LOADED'));
 assert.ok((await loadSlice('flora-evolver','high')).api.status.includes('NOT_IMPLEMENTED'));
 results.workspaces=Object.entries(m).map(([slice,x])=>({slice,tiers:x.tiers}));
});
test('bounded EA replay with explicit toy surrogate only, not Arena ecology',async()=>{
 const evaluate=async v=>1-Math.abs(v[0]-.62)-Math.abs(v[1]+.31);
 const args={seed:42,initial:[0,0],evaluate,generations:8,population:8,range:2,mutationRate:.7};
 const a=await evolve(args),b=await evolve(args);
 assert.deepEqual(a,b);assert.equal(a.evaluations,64);
 assert.ok(a.bestScore>=await evaluate(args.initial));
 assert.ok(a.history.every((x,i)=>i===0||x.champion>=a.history[i-1].champion));
 await assert.rejects(evolve({...args,evaluate:null}),/evaluator/);results.negative++;
 results.ea={generations:a.generations,evaluations:a.evaluations,bestScore:a.bestScore,label:'TOY SURROGATE ONLY'};
});
test.after(()=>{
 assert.equal(results.fauna.length,6);assert.equal(results.flora.length,2);
 assert.equal(results.worldPairs,25);assert.equal(results.workspaces.length,4);
 console.log('R146_COMPAT '+JSON.stringify({
  status:'REFERENCE_ONLY_NOT_ARENA_INTEGRATION',fauna:results.fauna,flora:results.flora,
  preregisteredWorldPairs:results.worldPairs,lazyWorkspaces:results.workspaces,
  negativeRejections:results.negative,ea:results.ea,
  limits:['Actual Arena genotype injection not tested','No heritable plant genomes yet','Curated-world emergence not yet observed','No package-supplied executable code']
 }));
});
