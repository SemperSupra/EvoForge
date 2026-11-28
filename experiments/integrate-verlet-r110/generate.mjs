import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const path='public/experiences/alife/index.html';
const expected='7f39561b7ae36426efe8462562f5359c0e60acbb';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const actual=execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim();
assert.equal(actual,expected);
const html=await readFile(path,'utf8');
function extract(name){
 const prefix='const WGSL_'+name+' = /* wgsl */'+String.fromCharCode(96);
 const start=html.indexOf(prefix);assert.ok(start>=0);
 const end=html.indexOf(String.fromCharCode(96)+';',start+prefix.length);assert.ok(end>start);
 return html.slice(start+prefix.length,end);
}
const crater=extract('CRATERS'), compute=extract('COMPUTE').replace('$'+'{WGSL_CRATERS}',crater);
assert.ok(!compute.includes('$'+'{'));
const signature='fn integrateVerlet(@builtin(global_invocation_id) gid: vec3<u32>) {';
const start=compute.indexOf(signature)+signature.length;
assert.ok(start>=signature.length);
const end=compute.indexOf('\n@compute @workgroup_size(64)\nfn clearGrid',start);
assert.ok(end>start);
const body=compute.slice(start,end);
const sha=value=>createHash('sha256').update(value).digest('hex');
const variants=[];
const add=(id,entry,code,scope)=>variants.push({id,entry,code,sha256:sha(code),scope});
const entries=[...compute.matchAll(/@compute\s+@workgroup_size\([^)]+\)\s*fn\s+(\w+)/g)].map(m=>m[1]);
assert.equal(entries.length,12);
for(const entry of entries)add('exact-'+entry,entry,compute,'original complete module and entry point');
function bodyVariant(id,prefix,sink){
 const replacement=compute.slice(0,start)+prefix+'\n'+sink+'\n}\n'+compute.slice(end);
 add(id,'integrateVerlet',replacement,'compile only: truncated body with observable storage sink; not simulation-equivalent');
}
bodyVariant('control-stub','\n  let idx=gid.x; if(idx>=params.totalNodes){return;}','  nodes[idx].pos.w=1.0;');
for(const [id,marker,sink] of [
 ['prefix-carcass','  if (cEnergy == 0u) { return; }','  nodes[idx].pos.w=f32(cEnergy)/1000.0;'],
 ['prefix-ecology','  // Multiphase Media Physics: Land, Water, Air + Variable Gravity + Temperature','  nodes[idx].pos=vec4<f32>(p+prev*0.0001,f32(fVal)*0.001+genome.diet.x+tuning.senseGain);'],
 ['prefix-forces','  // Read the same immutable pre-integration head snapshot','  nodes[idx].pos=vec4<f32>(p+vel,thermalPerf);'],
 ['prefix-sensing','  var drive = floraGrad + scentGrad;','  nodes[idx].pos=vec4<f32>(p+vel+floraGrad+scentGrad+lgpOut.xyz,thermalPerf+lgpOut.w);'],
 ['prefix-locomotion','  // Each admitted impact is applied on one simulation step','  nodes[idx].pos=vec4<f32>(p+vel,effSpeed);'],
 ['prefix-impacts','  if (params.arena.lavaRadius > 0.05','  nodes[idx].pos=vec4<f32>(p+vel,effSpeed);'],
]){
 const pos=body.indexOf(marker);assert.ok(pos>=0,id);assert.equal(body.indexOf(marker,pos+1),-1,id);
 bodyVariant(id,body.slice(0,pos),sink);
}
const metadata={source,arenaBlob:actual,exactComputeSHA256:sha(compute),scope:'compile-only diagnostic; no simulation execution or compatibility claim'};
const payload=JSON.stringify({metadata,variants}).replaceAll('<','\\u003c');
const template=await readFile('experiments/integrate-verlet-r110/probe.html','utf8');
assert.equal(template.split('<!--FIXTURE-->').length,2);
await mkdir('shader-isolation-evidence',{recursive:true});
await writeFile('shader-isolation-evidence/compile-probe.html',template.replace('<!--FIXTURE-->',()=>payload));
await writeFile('shader-isolation-evidence/manifest.json',JSON.stringify({...metadata,variants:variants.map(({code,...v})=>v)},null,2));
console.log(JSON.stringify({...metadata,variantCount:variants.length,entries}));
