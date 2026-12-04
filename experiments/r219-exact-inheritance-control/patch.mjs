// R219: after exact R214 preparation; retain original nonzero mutation branch.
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
const start='            let pG = genomes[i];\n';
const end='      let a=f32(c)*2.39996+f32(params.simTick)*0.016;';
const a=old.indexOf(start),b=old.indexOf(end);
assert.ok(a>=0&&b>a);assert.equal(old.split(start).length,2);assert.equal(old.split(end).length,2);
const originalBlock=old.slice(a+start.length,b);
assert.ok(originalBlock.includes('genomes[c].diet = (rawDiet /')&&originalBlock.includes('genomes[c].brain = genomes[i].brain;'));
const candidate=replace(old,start+originalBlock+end,start+
'            if (mutR == 0.0) {\n'+
'              genomes[c] = pG;\n'+
'            } else {\n'+originalBlock+'            }\n\n'+end);
const g=replace(gpu,old,candidate),r=replace(raw,old,candidate),nextHash=H(shader(g));
assert.equal(shader(r),shader(g));assert.notEqual(nextHash,oldHash);
await writeFile(rawPath,r);await writeFile(gpuPath,g);
await writeFile(lower,replace(await readFile(lower,'utf8'),oldHash,nextHash));
await writeFile('r219-evidence/patch.json',JSON.stringify({scope:'R214 derived shader only; no release or ABI change',baselineShaderSHA256:oldHash,candidateShaderSHA256:nextHash,nonzeroMutationBlockSHA256:H(originalBlock),fix:'exact full genome clone at mutationRate==0; original nonzero block retained'},null,2));
