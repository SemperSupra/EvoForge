// R221 isolated R214 derivative: existing worm drive, not new anatomy or physics.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const H=s=>createHash('sha256').update(s).digest('hex');
const rawPath='public/experiences/alife/index.html',gpuPath='paired/edge/dist/experiences/alife/webgpu-backend.js',lower='scripts/lower-arena-compute.mjs';
function extract(s,n){const a='const WGSL_'+n+' = /* wgsl */'+String.fromCharCode(96);assert.equal(s.split(a).length,2);return s.split(a)[1].split(String.fromCharCode(96)+';')[0];}
function shader(s){return extract(s,'COMPUTE').replace('$'+'{WGSL_CRATERS}',extract(s,'CRATERS'));}
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'anchor '+a);return s.replace(a,()=>b);};
const raw=await readFile(rawPath,'utf8'),gpu=await readFile(gpuPath,'utf8'),old=extract(gpu,'COMPUTE'),oldHash=H(shader(gpu));
assert.equal(shader(raw),shader(gpu));
const anchor='  let swimBoost = mix(1.0, 0.55 + 0.85 * genome.physio.y, submersion);';
const insertion='  var searchScale = 1.0;\n'+
'  // Bounded weak search only for an undirected, non-ambushing worm with no directional cue.\n'+
'  // Reuse existing hereditary LGP output w, no new genome word or reward.\n'+
'  if (sp == 0u && !directed && !legacyBeacon && !ambushHold && length(drive) <= 0.0001) {\n'+
'    searchScale = clamp(lgpOut.w, 0.0, 1.0) * 0.25;\n'+
'    if (searchScale > 0.0) {\n'+
'      let heading = randFloat(params.seed, cid) * 6.2831853 + simT * 0.4;\n'+
'      drive = vec3<f32>(cos(heading), 0.0, sin(heading)) * 0.001;\n'+
'    }\n'+
'  }\n';
const movement='      vel += clamp(dir * (effSpeed * dt * 0.4) + side * sin(phase) * 0.004, vec3<f32>(-maxStep), vec3<f32>(maxStep));';
let candidate=replace(old,anchor,insertion+anchor);
candidate=replace(candidate,movement,'      vel += clamp((dir * (effSpeed * dt * 0.4) + side * sin(phase) * 0.004) * searchScale, vec3<f32>(-maxStep), vec3<f32>(maxStep));');
const g=replace(gpu,old,candidate),r=replace(raw,old,candidate),nextHash=H(shader(g));
assert.equal(shader(r),shader(g));assert.notEqual(nextHash,oldHash);
await writeFile(rawPath,r);await writeFile(gpuPath,g);
await writeFile(lower,replace(await readFile(lower,'utf8'),oldHash,nextHash));
await writeFile('r221-evidence/patch.json',JSON.stringify({scope:'R214 derived shader only; no release or ABI change',baselineShaderSHA256:oldHash,candidateShaderSHA256:nextHash,scopeLimit:'worm no-cue local search, max25% existing gait, LGP w; preserve ambush/direction; no energy-work model or full locomotion claim'},null,2));
