// Actual serial WASM execution of the frozen R122 kernels, not a surrogate ODE.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {cases,design} from './scenes.mjs';
import {createRegistry} from '../../meta-build/organisms/registry.mjs';
import {packSim,passSequence,makeBuffers} from '../../meta-build/arena-host-contract.mjs';
import {entries,compiledMetadata} from '../../meta-build/compiled-contract.mjs';
const stage=process.argv[2],world=process.argv[3],selectedPath=process.argv[4];
assert.ok(['screen','holdout'].includes(stage));
const selected=stage==='holdout'?JSON.parse(await readFile(selectedPath,'utf8')).selected.filter(x=>x.world===world).map(x=>x.id):null;
assert.ok(stage!=='holdout'||selected.length>0,'No finalist selection');
const trials=cases(world,stage,selected),out='meta-results/'+stage+'/'+world;
assert.ok(trials.length>0);await mkdir(out,{recursive:true});
const source='public/experiences/alife/index.html',blob=execFileSync('git',['hash-object',source],{encoding:'utf8'}).trim();
assert.equal(blob,'594406d43b93610fd4e5f626e5f01f0ded71d176');
const html=await readFile(source,'utf8'),script=html.split('<script>')[1].split('</script>')[0],boot='// ARENA_STARTUP_BOUNDARY';
assert.equal(script.split(boot).length,2);
const getHost=new Function('document','window','navigator','location','isSecureContext','URLSearchParams','structuredClone',
 script.split(boot)[0]+'\nreturn {state,experience,buildEcosystem,resetInterventions,stepInterventions,packCraters,packImpacts,packWorldControls,CELL_SIZE,NODE_RADIUS,SENSE_RADIUS,speciesConfig,get fireUntil(){return fireUntil},api:window.__ARENA_RPC__};');
function hostFor(seed){
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const elements=Object.fromEntries(ids.map(id=>[id,{id,disabled:false,value:'',style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){}},addEventListener(){},setAttribute(){},getContext(){return {clearRect(){}}}}]));
 const document={getElementById(id){if(!elements[id])throw Error('Missing host id '+id);return elements[id]},querySelectorAll(){return Object.values(elements).filter(e=>e.id.startsWith('sl-')||e.id.startsWith('surp-')||e.id.startsWith('fam-')||['btn-apply-rec','btn-auto-director','btn-auto-chaos','btn-respawn'].includes(e.id))}};
 const window={addEventListener(){}};
 const h=getHost(document,window,{}, {search:'?profile=smoke&mode=play&seed='+seed},false,URLSearchParams,structuredClone);
 h.experience.phase='running';return h;
}
const registry=createRegistry({verified:true,backend:'headless-wasm',engine:'arena-r122',maxCreatures:512,maxNodes:7200});
const require=createRequire(import.meta.url);
const wasm=await readFile('meta-build/kernel.wasm'),wasmHash=createHash('sha256').update(wasm).digest('hex');
const manifest=JSON.parse(await readFile('meta-build/manifest.json','utf8'));
assert.equal(manifest.wasmSHA256,wasmHash);assert.equal(compiledMetadata.sourceShaderSHA256,'f671fb5a3926fc5e12ff993935d02d5ac7cd63e1893aafad1fc3f129147744bb');
const mod=await require(resolve('meta-build/kernel.cjs'))({wasmBinary:wasm});
assert.equal(mod._arena_control(),1);
const sizes=[752,7200*48*3,16384*4,7200*8,512*128,512*32,16384*4,16384*4*5,184];
const raw=v=>v instanceof ArrayBuffer?new Uint8Array(v):new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
function put(id,v){const a=raw(v),ptr=mod._arena_buffer(id);assert.equal(mod._arena_size(id),sizes[id]);assert.equal(a.byteLength,sizes[id]);assert.ok(ptr>0&&ptr+a.length<=mod.HEAPU8.length);mod.HEAPU8.set(a,ptr);}
function uint(id,n=sizes[id]/4){return new Uint32Array(mod.HEAPU8.buffer,mod._arena_buffer(id),n);}
function float(id,n=sizes[id]/4){return new Float32Array(mod.HEAPU8.buffer,mod._arena_buffer(id),n);}
const kernels=new Map(entries.map((x,i)=>[x.entry,i]));
function dispatch(sequence){for(const [entry,groups] of sequence){const id=kernels.get(entry);assert.ok(id!==undefined&&Number.isInteger(groups)&&groups>=1&&groups<=256);assert.equal(mod._arena_dispatch(id,groups),1,entry);}}
const sha=v=>createHash('sha256').update(v).digest('hex');
const weights=[10,13,14,14,9,12],ids=['swarm-worm','bramble-urchin','wall-centipede','slime-amoeba','mimic-angler','lantern-jelly'];
const sum=a=>a.reduce((x,y)=>x+y,0);
function measure(eco,tick,births,deaths,verify=true){
 const stats=uint(8),c=uint(5,eco.totalCreatures*8),n=float(1,eco.activeNodes*12),f=uint(6),pop=Array(6).fill(0),generations=Array(6).fill(0);
 let energy=0,carcass=0;
 for(let i=0;i<c.length;i+=8){assert.ok(c[i]<=100000&&c[i+1]<6);if(c[i]>0){pop[c[i+1]]++;generations[c[i+1]]=Math.max(generations[c[i+1]],c[i+2]);energy+=c[i];}}
 for(let i=0;i<n.length;i+=12){assert.ok([n[i],n[i+1],n[i+2],n[i+3],n[i+7]].every(Number.isFinite),'nonfinite node');if(n[i+7]===6)carcass+=Math.trunc(Math.fround(Math.max(0,n[i+3])*650));}
 let plant=0;for(const v of f){assert.ok(v<=1000,'flora bounds');plant+=v;}
 if(verify){assert.deepEqual(pop,Array.from(stats.slice(0,6)),'population reduction');assert.equal(energy,stats[13],'energy reduction');assert.equal(plant,stats[12],'flora reduction');assert.equal(carcass,stats[14],'carcass reduction');}
 return {tick,pop,alive:sum(pop),richness:pop.filter(x=>x>0).length,flora:plant,faunaEnergy:energy,carcass,generations,births,deaths,neighborTruncations:stats[22],contention:stats[21],effects:{fallen:stats[41],exportedEnergy:stats[42],toxicFauna:stats[43],toxicFlora:stats[44],eruptionMineral:stats[45],fireFlora:stats[31],fireFauna:stats[32]},stateHash:sha(mod.HEAPU8.subarray(mod._arena_buffer(5),mod._arena_buffer(5)+eco.totalCreatures*32))};
}
async function run(t){
 const start=performance.now(),r=t.recipe;
 const selection=await registry.prepare({fauna:r.counts.flatMap((count,i)=>count?[{id:ids[i],count}]:[]),flora:'flora-'+r.flora});
 const h=hostFor(t.seed);h.api.setKnobs({...r.knobs,arenaRadius:r.radius});h.state.arenaFamily=r.geometry;h.state.popCounts=r.counts.slice();h.resetInterventions();
 // One standardized virtual daylight schedule, no permanent central lure and
 // no exogenous replenishment. Never adjust physics based on hardware.
 h.api.setWorldControls({laser:{scope:'off'},cycle:{enabled:true,frozen:false,phase:.5,periodTicks:360}});
 const eco=h.buildEcosystem(),buffers=makeBuffers(eco),creatures=new Uint32Array(eco.creatureBuf),genes=new Float32Array(eco.genomeBuf);
 assert.equal(selection.count,sum(r.counts));assert.equal(selection.nodes,r.counts.reduce((v,n,i)=>v+n*weights[i],0));
 assert.equal(eco.activeNodes,selection.nodes+Array.from({length:12},(_,i)=>r.counts[i%6]?weights[i%6]:0).reduce((a,b)=>a+b,0));
 assert.equal(eco.totalCreatures,selection.count+Array.from({length:12},(_,i)=>r.counts[i%6]?1:0).reduce((a,b)=>a+b,0));
 for(let i=0;i<eco.totalCreatures;i++){
  const def=selection.fauna.find(x=>x.definition.slot===creatures[i*8+1]).definition;
  const g=[...def.genome.affinity,...def.genome.diet,...def.genome.traits,...def.genome.physio].map(Math.fround);
  assert.deepEqual(Array.from(genes.slice(i*16,i*16+16)),g,'selected canonical organism definition mismatch');
 }
 eco.initialFlora.fill(selection.flora.initialDensity);
 for(let i=0;i<9;i++)put(i,buffers[i]);
 const initial=measure(eco,0,0,0,false),samples=[initial];let births=0,deaths=0,previous=Array.from({length:eco.totalCreatures},(_,i)=>[creatures[i*8]>0,creatures[i*8+6]]);
 const {ticks,challengeAfter,sampleEvery}=t.protocol;
 for(let tick=1;tick<=ticks;tick++){
  if(tick===challengeAfter+1&&t.event.patch)h.api.setWorldControls(t.event.patch);
  if(tick===challengeAfter+121&&t.event.clear)h.api.setWorldControls(t.event.clear);
  h.state.simTick=tick;h.state.blastPower=0;h.stepInterventions();
  put(0,packSim(h,eco));dispatch(passSequence(h,eco));
  const c=uint(5,eco.totalCreatures*8);
  for(let i=0;i<eco.totalCreatures;i++){const alive=c[i*8]>0,bt=c[i*8+6];if(bt>0&&bt!==previous[i][1])births++;if(previous[i][0]&&!alive)deaths++;previous[i]=[alive,bt];}
  if(tick%sampleEvery===0||tick===ticks)samples.push(measure(eco,tick,births,deaths));
 }
 return {key:t.key,stage,recipe:r,seed:t.seed,event:t.event.id,eventSchedule:t.event,protocol:t.protocol,status:'executed',backend:'serial-wasm-node',compiled:{...compiledMetadata,wasmSHA256:wasmHash},sourceBlob:blob,slots:eco.totalCreatures,nodes:eco.activeNodes,elapsedMs:Math.round(performance.now()-start),samples};
}
const rows=[];
for(const t of trials){
 try{const r=await run(t);rows.push(r);const final=r.samples.at(-1);console.log('META_TRIAL '+JSON.stringify({key:r.key,status:r.status,alive:final.alive,richness:final.richness,flora:final.flora,births:final.births,deaths:final.deaths,ms:r.elapsedMs,extinct:final.alive===0}));}
 catch(e){rows.push({key:t.key,stage,recipe:t.recipe,seed:t.seed,event:t.event.id,eventSchedule:t.event,protocol:t.protocol,status:'engine-invalid',error:String(e.stack||e).slice(0,2500)});console.log('META_INVALID '+JSON.stringify({key:t.key,error:String(e.message||e)}));}
 await writeFile(out+'/trials.json',JSON.stringify({schema:1,design,world,stage,sourceBlob:blob,wasmSHA256:wasmHash,sourceCommit:manifest.sourceCommit,rows},null,2));
}
assert.equal(rows.length,trials.length);
assert.ok(rows.every(r=>r.status==='executed'),'Engine-invalid trials are not ecological collapse');
