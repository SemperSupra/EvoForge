// R214 derived R210 candidate: exact birth provenance, no new biological behavior.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const site='paired/edge/dist/experiences/alife/',H=b=>createHash('sha256').update(b).digest('hex');
const capacity=128,words=50+capacity*76,bytes=words*4;
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'anchor '+a.slice(0,120));return s.replace(a,()=>b);};
const patch=async(path,edits)=>{let s=await readFile(path,'utf8');for(const [a,b] of edits)s=replace(s,a,b);await writeFile(path,s);};
const oldHash='6b0fddaff57b26cc6e32fbc902a2cbc7f606fc19e9dd74a0bdb863bff82adb25';
const rawPath='public/experiences/alife/index.html',gpuPath=site+'webgpu-backend.js',lower='scripts/lower-arena-compute.mjs';
function extract(s,n){const a='const WGSL_'+n+' = /* wgsl */'+String.fromCharCode(96);assert.equal(s.split(a).length,2);return s.split(a)[1].split(String.fromCharCode(96)+';')[0];}
function shader(s){return extract(s,'COMPUTE').replace('$'+'{WGSL_CRATERS}',extract(s,'CRATERS'));}
let gpu=await readFile(gpuPath,'utf8'),raw=await readFile(rawPath,'utf8');
assert.equal(H(shader(gpu)),oldHash);
assert.equal(H(shader(raw)),'f671fb5a3926fc5e12ff993935d02d5ac7cd63e1893aafad1fc3f129147744bb');
assert.equal(extract(raw,'CRATERS'),extract(gpu,'CRATERS'));
const anchor='      atomicStore(&creatures[c].energy,childEnergy);\n      break;';
let instrument='      atomicStore(&creatures[c].energy,childEnergy);\n';
instrument+='      // Single writer: append exact birth receipt after committed energy/genome/body update.\n      let record=atomicLoad(&stats[48u]);\n      if(record<128u){\n        let base=50u+record*76u;\n';
const header=['params.simTick','i','creatures[i].birthTick','c','creatures[c].birthTick','sp','creatures[c].generation','creatures[c].lineageId','newE','newE-childEnergy','childEnergy','bitcast<u32>(mutR)'];
header.forEach((v,i)=>{instrument+='        atomicStore(&stats[base+'+i+'u],'+v+');\n';});
instrument+='        for(var j=0u;j<4u;j++){\n';
for(const [i,name] of ['affinity','diet','traits','physio'].entries()){
 instrument+='          atomicStore(&stats[base+'+(12+4*i)+'u+j],bitcast<u32>(pG.'+name+'[j]));\n';
 instrument+='          atomicStore(&stats[base+'+(44+4*i)+'u+j],bitcast<u32>(genomes[c].'+name+'[j]));\n';
}
instrument+='        }\n        for(var j=0u;j<16u;j++){atomicStore(&stats[base+28u+j],pG.brain[j]);atomicStore(&stats[base+60u+j],genomes[c].brain[j]);}\n        atomicStore(&stats[48u],record+1u);\n      }else{atomicAdd(&stats[49u],1u);}\n      break;';
const original=extract(gpu,'COMPUTE'),modified=replace(original,anchor,instrument);
gpu=replace(gpu,original,modified);raw=replace(raw,extract(raw,'COMPUTE'),modified);
const newHash=H(shader(gpu));assert.equal(H(shader(raw)),newHash);assert.notEqual(newHash,oldHash);
await writeFile(rawPath,raw);await writeFile(gpuPath,gpu);
await patch(lower,[['f671fb5a3926fc5e12ff993935d02d5ac7cd63e1893aafad1fc3f129147744bb',newHash],["stats:'46'","stats:'"+words+"'"]]);
await patch(gpuPath,[
 ['size: 192, usage: GPUBufferUsage.STORAGE','size: '+bytes+', usage: GPUBufferUsage.STORAGE'],
 ['size: 192, usage: GPUBufferUsage.MAP_READ','size: '+bytes+', usage: GPUBufferUsage.MAP_READ'],
 ['new Uint32Array(48)','new Uint32Array('+words+')'],
 ['statsReadBuffer, 0, 192','statsReadBuffer, 0, '+bytes],
 ['const arr = new Uint32Array(statsReadBuffer.getMappedRange());','const arr = new Uint32Array(statsReadBuffer.getMappedRange());\n        host.publishBirthLedger(arr,sampleTick);']
]);
await patch(site+'arena-host-contract.js',[['8:new Uint32Array(48)','8:new Uint32Array('+words+')'],['export function publishSample(host,arr,sampleTick,smoothDt){','export function publishSample(host,arr,sampleTick,smoothDt){host.publishBirthLedger(arr,sampleTick);']]);
await patch(site+'arena-wasm-worker.js',[['16384*4*5,192]','16384*4*5,'+bytes+']']]);
// Keep worker per-step transfer bounded: only header on non-telemetry ticks.
// The whole authoritative ledger remains in WASM; normal 15-tick samples
// include the entire buffer, independent of how many births occurred.
await patch(site+'arena-wasm-worker.js',[['stats:take(8)}','stats:take(8,tick%15===0?byteSizes[8]:192)}']]);
const hostCode=String.raw`
const evolutionRunId=crypto.randomUUID();
let evolutionLedger={schema:'evoforge.birth-ledger.v1',runId:evolutionRunId,epoch:0,founders:[],births:[],dropped:0,throughTick:null,status:'AWAITING_RESET',scope:'births only; no death, feeding or full replay record'};
function resetEvolutionLedger(){evolutionLedger={...evolutionLedger,epoch:resetEpoch,founders:[],births:[],dropped:0,throughTick:null,status:'AWAITING_FOUNDERS'};}
function captureFounderLedger(arr,count,genomeData){
 if(!genomeData||evolutionLedger.epoch!==resetEpoch)throw Error('founder capture unavailable');
 const g=new Uint32Array(genomeData.buffer,genomeData.byteOffset,genomeData.length);
 const founders=[];
 for(let i=0;i<count;i++){const o=i*8;if(arr[o]>0){if(g.length<(i+1)*32)throw Error('founder genome truncated');founders.push({slot:i,birthTick:arr[o+6],species:arr[o+1],generation:arr[o+2],lineage:arr[o+3],energy:arr[o],genomeWords:Array.from(g.subarray(i*32,i*32+32))});}}
 evolutionLedger={...evolutionLedger,founders,births:[],dropped:0,throughTick:0,status:'RECORDED_PREFIX'};
}
function publishBirthLedger(arr,tick){
 if(arr.length!==9778||evolutionLedger.epoch!==resetEpoch||evolutionLedger.throughTick===null)throw Error('birth ledger ABI/epoch');
 const count=arr[48],dropped=arr[49],old=evolutionLedger;
 if(count>128||count<old.births.length||dropped<old.dropped||tick<old.throughTick||(dropped&&count!==128))throw Error('birth ledger monotonicity');
 const births=[],known=new Map(old.founders.map(f=>[f.slot+':'+f.birthTick,f]));
 let previousTick=0;
 for(let i=0;i<count;i++){const a=50+i*76,v=arr.subarray(a,a+76),r={sequence:i,tick:v[0],parentSlot:v[1],parentBirthTick:v[2],childSlot:v[3],childBirthTick:v[4],species:v[5],generation:v[6],lineage:v[7],parentEnergyBefore:v[8],parentEnergyAfter:v[9],childEnergy:v[10],mutationRateWord:v[11],parentGenomeWords:Array.from(v.subarray(12,44)),childGenomeWords:Array.from(v.subarray(44,76))};
  const parent=known.get(r.parentSlot+':'+r.parentBirthTick),key=r.childSlot+':'+r.childBirthTick;
  if(!parent||known.has(key)||r.tick<previousTick||r.tick>tick||r.childBirthTick!==r.tick||r.parentBirthTick>=r.tick||r.parentSlot===r.childSlot||r.species!==parent.species||r.lineage!==(parent.lineage&65535)||r.generation!==parent.generation+1||r.parentEnergyBefore!==r.parentEnergyAfter+r.childEnergy||JSON.stringify(r.parentGenomeWords)!==JSON.stringify(parent.genomeWords))throw Error('invalid birth provenance '+i);
  if(i<old.births.length&&JSON.stringify(r)!==JSON.stringify(old.births[i]))throw Error('birth ledger prefix changed');
  known.set(key,{species:r.species,generation:r.generation,lineage:r.lineage,genomeWords:r.childGenomeWords});births.push(r);previousTick=r.tick;
 }
 evolutionLedger={...old,births,dropped,throughTick:tick,status:dropped?'TRUNCATED_PREFIX':'RECORDED_PREFIX'};
}
`;
await patch(site+'index.html',[
 ['function publishRoster(arr,count,nodeData=null,genomeData=null,sampleTick=null){',hostCode+'\nfunction publishRoster(arr,count,nodeData=null,genomeData=null,sampleTick=null){\n if(sampleTick===null)captureFounderLedger(arr,count,genomeData);'],
 ['function resetWorldControls(){creatureRoster=[];','function resetWorldControls(){resetEvolutionLedger();creatureRoster=[];'],
 ['  publishRoster,\n','  publishRoster,\n  publishBirthLedger,\n'],
 ['  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getEvolutionHistory: () => structuredClone(evolutionLedger),'],
 ["version: '0.1.0-rdte.42'","version: '0.1.0-rdte.44'"],
 ['r210-edge-hazard-research','r214-birth-ledger-research']
]);
await patch(site+'sw.js',[["'0.1.0-rdte.42'","'0.1.0-rdte.44'"]]);
const mpath='paired/edge/dist/release.json',m=JSON.parse(await readFile(mpath,'utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.42');Object.assign(m,{arenaVersion:'0.1.0-rdte.44',version:'0.2.0-rc.35',qualification:'r214-birth-ledger-research-not-release',notes:'Bounded append-only birth prefix and exact 128-byte parent/child genome words; reset scope; explicit truncation, no whole-world replay or death/feeding events. Derived R210 research.'});await writeFile(mpath,JSON.stringify(m,null,2)+'\n');
await mkdir('r214-evidence',{recursive:true});await writeFile('r214-evidence/patch.json',JSON.stringify({scope:'derived research',computeBefore:oldHash,computeAfter:newHash,statsWords:words,statsBytes:bytes,capacity,recordWords:76,recordHeader:header,genomeWords:32,reset:'epoch scoped; export before reset',biologyChanged:false,limits:'bounded birth prefix only, no full event/replay claim'},null,2));
