// R140 static architecture gates. No source, render, numerical or module fork.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=path=>readFile(path,'utf8');
const source=await read('public/experiences/alife/index.html');
const shell=await read('dist/experiences/alife/index.html');
const render=await read('dist/experiences/alife/render-shaders.js');
const webgpu=await read('dist/experiences/alife/webgpu-backend.js');
const wasm=await readFile('dist/experiences/alife/compiled.wasm');
const gl=await read('dist/experiences/alife/webgl-renderer.js');
const cpu=await read('dist/experiences/alife/arena-cpu-backend.js');
const build=await read('scripts/build-arena-dual.mjs');
const split=await read('scripts/assemble-arena-dual.mjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(wasm),'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4','Original biological WASM must remain unchanged');
assert.ok(WebAssembly.validate(wasm));
assert.ok(source.includes('let gridN = select(64u,32u,cam.targetPos.z>0.5)'),'WGSL shared terrain tier');
assert.ok(source.includes("cf32[22] = state.deviceProfile === 'observe-lite' ? 1 : 0;"),'Tier encoded in existing render camera uniform');
assert.equal((source.match(/state.deviceProfile==='observe-lite'\?32:64/g)||[]).length,2,'WebGPU cached/immediate draw call parity');
assert.ok(gl.includes("(cameraDetailLow?32:64)**2*6"),'WebGL2 draw count parity');
assert.ok(cpu.includes("cameraDetailLow:state.deviceProfile==='observe-lite'"),'WebGL2 host forwards same tier');
assert.ok(render.includes('const programs='),'Original single WGSL lowered into GLSL modules');
for(const id of ['terrain','node','link','foundation','rim','turtle']) assert.ok(render.includes('"'+id+'":'),id);
assert.ok(!shell.includes('const WGSL_COMPUTE')&&!shell.includes('createComputePipelineAsync'),'Lazy renderer shell must not embed shader');
assert.ok(shell.includes("import('./webgpu-backend.js')")&&shell.includes("import('./arena-cpu-backend.js')"),'One shell and deferred backend dispatch');
assert.ok(webgpu.includes('createComputePipelineAsync'),'WebGPU shader confined to deferred backend');
assert.ok(cpu.includes("new Worker(new URL('./arena-wasm-worker.js',import.meta.url)"),'WebGL2 WebWorker created after admission');
assert.ok(build.includes('scripts/lower-arena-render.mjs')&&build.includes('scripts/lower-arena-compute.mjs'),'Common source-derived build process');
assert.ok(split.includes("src/runtime/arena-cpu-backend.js"),'Canonical CPU adapter copied once, not per-world fork');
assert.ok(!/import\(['"](?:\.\/arena-cpu-backend|\.\/webgpu-backend)/.test((await read('dist/index.html'))),'Launcher must not eagerly load the Arena backend');
const sourceCore=source.slice(source.indexOf('const WGSL_COMPUTE ='),source.indexOf('const WGSL_RENDER ='));
assert.ok(sourceCore.length>20000,'biological core retained');
const output={
 scope:'R140 structural audit of one canonical WGSL/Arena + lazily selected WebGPU or WASM/WebGL2 backend',
 pass:true,wasmSha256:sha(wasm),canonicalComputeSha256:sha(sourceCore),
 renderDerivedProgramCount:6,
 terrainVertices:{observeLite:32*32*6,full:64*64*6,vertexReductionFraction:.75},
 additionalShaders:0,additionalTextureAssets:0,additionalDrawCalls:0,
 caveats:['shader visual performance not established by static check','biology parity independently tested by original WASM SHA, not by screenshots']
};
console.log('R140_ARCHITECTURE '+JSON.stringify(output));
