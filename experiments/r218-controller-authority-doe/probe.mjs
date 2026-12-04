// R218 prospective diagnostic: isolated unchanged R197 evalLGP WGSL.
// Not an Arena, reproduction trial, native phenotype or evolution proof.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {chromium} from '@playwright/test';
const out='r218-evidence',lane=process.argv[2];await mkdir(out,{recursive:true});
const H=x=>createHash('sha256').update(x).digest('hex');
const source=await readFile('public/experiences/alife/index.html','utf8');
const gitBlob=bytes=>createHash('sha1').update('blob '+Buffer.byteLength(bytes)+'\0').update(bytes).digest('hex');
assert.equal(gitBlob(source),'535420a4b8c925f059088bce92576f212c0fd155');
const pick=(pattern)=>{const a=source.match(pattern);assert.ok(a);return a[0];};
const genome=pick(/struct CreatureGenome \{[\s\S]*?\n\}/);
const interpreter=pick(/fn evalLGP\([\s\S]*?\n\}/);
const consumed=['x','y','z'];
const uses=[...new Set([...source.matchAll(/lgpOut\.([xyzw])/g)].map(m=>m[1]))].sort();
assert.deepEqual(uses,consumed);
const shader=genome+'\n'+
'struct Params { kinBias:f32 }\n'+
'struct Probe { a:vec4<f32>, b:vec4<f32> }\n'+
'@group(0) @binding(0) var<uniform> params:Params;\n'+
'@group(0) @binding(1) var<storage,read> genomes:array<CreatureGenome>;\n'+
'@group(0) @binding(2) var<storage,read> probes:array<Probe>;\n'+
'@group(0) @binding(3) var<storage,read_write> results:array<vec4<f32>>;\n'+interpreter+'\n'+
'@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3<u32>){let i=id.x;if(i>=arrayLength(&probes)){return;}let p=probes[i];results[i]=evalLGP(u32(p.b.z),p.a.x,p.a.y,p.a.z,p.a.w,p.b.x,p.b.y);}\n';
const seeds=[42,314159,271828,8675309,104729,424242,20261204,1618033],levels=[[.05,.95],[.05,.95],[0,1],[.2,1.2],[.15,1.3],[-.8,.8]];
const contexts=Array.from({length:64},(_,i)=>levels.map((a,j)=>a[(i>>j)&1]));
const variants=['parent','clone','neutralHighBit','forcedInstructionMutation'];
const programs=[],cases=[],words=[],probes=[],groups=[];
function pcg(x){let s=(Math.imul(x,747796405)+2891336453)>>>0;let w=Math.imul(((s>>>((s>>>28)+4))^s)>>>0,277803737)>>>0;return ((w>>>22)^w)>>>0;}
function program(brain,meta){assert.equal(brain.length,16);const id=programs.length;programs.push({...meta,id,brain});words.push(...new Array(16).fill(0),...brain);return id;}
function addCase(pid,context,meta){const i=cases.length;cases.push({i,pid,context,...meta});probes.push(...context,pid,0);return i;}
for(const seed of seeds)for(let species=0;species<6;species++){
 const cid=species,childSlot=species+6,tick=15;
 // Same founder formula and replacement-word computation, but mutation branch is forced for an intervention.
 const parent=Array.from({length:16},(_,k)=>(seed+cid*7919+species*104729+k*2654435761)>>>0);
 const salt=(tick^Math.imul(childSlot,7919)^seed)>>>0,slot=pcg((salt^0x9e3779b9)>>>0)&15;
 const neutral=parent.slice();neutral[slot]=(neutral[slot]^0x80000000)>>>0;
 const mutant=parent.slice();mutant[slot]=pcg((salt^Math.imul(slot,2654435761))>>>0);
 const ids=[parent,parent.slice(),neutral,mutant].map((brain,j)=>program(brain,{seed,species,variant:variants[j],slot}));
 const first=cases.length;
 for(let c=0;c<contexts.length;c++)for(let v=0;v<ids.length;v++)addCase(ids[v],contexts[c],{seed,species,contextId:c,variant:variants[v]});
 groups.push({seed,species,first,slot,ids});
}
const nop=4|(7<<3)|(7<<6)|(7<<9),controlId=program(new Array(16).fill(nop),{variant:'oracle'});
const controlFirst=cases.length;
for(const c of contexts)addCase(controlId,c,{variant:'oracle'});
assert.equal(cases.length,12352);
const receipt={schema:'evoforge.controller-authority.v1',source:process.env.GITHUB_SHA,lane,scope:'Exact isolated R197 WGSL interpreter; factorial sensor vectors not population replicates; no closed-loop movement, fitness, reproduction or evolutionary inference',sourceBlob:gitBlob(source),shaderSha256:H(shader),interpreterSha256:H(interpreter),kinBias:.4,levels,variants,seeds,consumedOutputs:consumed,deltaThreshold:.001,controls:{oracleTolerance:1e-5,clone:'bit exact',neutral:'bit exact'},groups,programs,cases};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');
await writeFile(out+'/probe.wgsl',shader);
const server=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><meta charset=utf-8><title>Controller authority probe</title>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch(lane==='metal'?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:{headless:true,args:['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const got=await page.evaluate(async({shader,words,probes})=>{
  if(!navigator.gpu)return {status:'BLOCKED_NO_WEBGPU'};
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter)return {status:'BLOCKED_NO_ADAPTER'};
  const info=adapter.info,details={vendor:info?.vendor,architecture:info?.architecture,device:info?.device,description:info?.description,isFallbackAdapter:info?.isFallbackAdapter??adapter.isFallbackAdapter??null};
  const device=await adapter.requestDevice();
  const shaderModule=device.createShaderModule({code:shader});const compilation=await shaderModule.getCompilationInfo();
  const messages=compilation.messages.map(m=>({type:m.type,message:m.message,lineNum:m.lineNum}));
  if(messages.some(x=>x.type==='error'))return {status:'FAIL_SHADER',details,messages};
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:shaderModule,entryPoint:'main'}});
  const mk=(array,usage)=>{const b=device.createBuffer({size:array.byteLength,usage:usage|GPUBufferUsage.COPY_DST});device.queue.writeBuffer(b,0,array);return b;};
  const params=mk(new Float32Array([.4,0,0,0]),GPUBufferUsage.UNIFORM),genomes=mk(new Uint32Array(words),GPUBufferUsage.STORAGE),input=mk(new Float32Array(probes),GPUBufferUsage.STORAGE);
  const n=probes.length/8,bytes=n*16,output=device.createBuffer({size:bytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),read=device.createBuffer({size:bytes,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[params,genomes,input,output].map((buffer,binding)=>({binding,resource:{buffer}}))});
  const cmd=device.createCommandEncoder(),pass=cmd.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(Math.ceil(n/64));pass.end();cmd.copyBufferToBuffer(output,0,read,0,bytes);device.queue.submit([cmd.finish()]);await read.mapAsync(GPUMapMode.READ);const mapped=read.getMappedRange();const result=Array.from(new Float32Array(mapped));const bits=Array.from(new Uint32Array(mapped));read.unmap();device.destroy();return {status:'OK',details,messages,result,bits};
 },{shader,words,probes});
 receipt.adapter=got.details;receipt.compilation=got.messages;receipt.executionStatus=got.status;await save();assert.equal(got.status,'OK');
 if(lane==='metal')assert.notEqual(got.details.isFallbackAdapter,true,'native lane must not report fallback');
 const {result,bits}=got;assert.equal(result.length,cases.length*4);assert.ok(result.every(Number.isFinite));
 receipt.outputs=result;receipt.outputBits=bits;
 const vec=i=>result.slice(i*4,i*4+4),raw=i=>bits.slice(i*4,i*4+4);
 const delta=(a,b,k)=>Math.abs(a[k]-b[k])>.001;
 let clones=0,neutral=0,oracle=0;
 const sums=groups.map(g=>{const counts={seed:g.seed,species:g.species,changedAnyConsumed:0,changedOnlyUnused:0,changedByOutput:[0,0,0,0],sensorEffects:Array(6).fill(0)};
  for(let c=0;c<64;c++){const i=g.first+c*4,a=vec(i),m=vec(i+3);assert.deepEqual(raw(i),raw(i+1));clones++;assert.deepEqual(raw(i),raw(i+2));neutral++;const changed=[0,1,2,3].map(k=>delta(a,m,k));changed.forEach((v,k)=>{if(v)counts.changedByOutput[k]++;});if(changed.slice(0,3).some(Boolean))counts.changedAnyConsumed++;else if(changed[3])counts.changedOnlyUnused++;
   for(let factor=0;factor<6;factor++)if(!(c&(1<<factor))){const b=vec(g.first+(c|(1<<factor))*4);if([0,1,2].some(k=>delta(a,b,k)))counts.sensorEffects[factor]++;}
  }return counts;});
 for(let c=0;c<64;c++){const [f,s,sub,t]=contexts[c],v=vec(controlFirst+c),expected=[Math.min(1.5,Math.max(.1,.6+.5*f)),s*.85,sub,Math.min(1.5,Math.max(0,.5+.5*t))];for(let k=0;k<4;k++){assert.ok(Math.abs(v[k]-expected[k])<=1e-5);oracle++;}}
 const add=(a,b)=>a+b;
 receipt.summary={seeds:seeds.length,founderPrograms:groups.length,contexts:contexts.length,cloneControls:clones,neutralControls:neutral,oracleScalars:oracle,forcedMutationComparisons:groups.length*64,changedAnyConsumed:sums.map(g=>g.changedAnyConsumed).reduce(add,0),changedOnlyUnused:sums.map(g=>g.changedOnlyUnused).reduce(add,0),changedByOutput:[0,1,2,3].map(k=>sums.map(g=>g.changedByOutput[k]).reduce(add,0)),sensorEffects:levels.map((_,k)=>sums.map(g=>g.sensorEffects[k]).reduce(add,0)),sensorPairsPerFactor:groups.length*32,groups:sums};
 receipt.status='PASS_ISOLATED_DIAGNOSTIC';console.log(JSON.stringify({lane,adapter:receipt.adapter,summary:{...receipt.summary,groups:undefined}},null,2));
} catch(e){receipt.status='FAIL_OR_BLOCKED';receipt.error=String(e);throw e;}finally{await save();await browser?.close();await new Promise(r=>server.close(r));}
