// Preview-only static payload verification. Does not modify the tested bytes.
import assert from 'node:assert/strict';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(process.argv[2]||'dist');
const base=['LICENSE','release.json','index.html','experiences.json','experiences/alife/index.html','experiences/alife/manifest.webmanifest','experiences/alife/sw.js','experiences/alife/webgpu-backend.js','experiences/alife/arena-cpu-backend.js','experiences/alife/arena-wasm-worker.js','experiences/alife/arena-host-contract.js','experiences/alife/webgl-renderer.js','experiences/alife/render-shaders.js','experiences/alife/compiled-contract.js','experiences/alife/compiled.js','experiences/alife/compiled.wasm'];
const names=['registry','catalog','swarm-worm','bramble-urchin','wall-centipede','slime-amoeba','mimic-angler','lantern-jelly','flora-rich','flora-lean'];
const required=new Set([...base,...names.map(n=>'experiences/alife/organisms/'+n+'.js')]);
const seen=new Set(),manifest=[];
const sha=b=>createHash('sha256').update(b).digest('hex');
async function walk(dir,prefix=''){
 for(const name of await readdir(dir)){
  const rel=prefix+name,p=join(dir,name),st=await lstat(p);
  assert.ok(!st.isSymbolicLink(),'No symlinks '+rel);
  if(st.isDirectory()){assert.ok(['assets','experiences','experiences/alife','experiences/alife/organisms'].includes(rel),'Directory '+rel);await walk(p,rel+'/');continue;}
  assert.ok(st.isFile()&&(required.has(rel)||/^assets\/[A-Za-z0-9_.-]+\.(js|css|wasm|png|svg|webp|woff2?)$/.test(rel)),'Unexpected file '+rel);
  const bytes=await readFile(p);assert.ok(bytes.length>0&&bytes.length<=2*1024*1024,'Size '+rel);
  if(/\.(?:js|html|json|css|webmanifest)$/.test(rel))assert.ok(!/github\.com\/SemperSupra\/EvoForge-private|BEGIN (?:RSA |OPENSSH )?PRIVATE KEY|sourceMappingURL=/.test(bytes.toString('utf8')),'Disclosure '+rel);
  seen.add(rel);manifest.push([rel,sha(bytes)]);
 }
}
await walk(root);for(const rel of required)assert.ok(seen.has(rel),'Missing '+rel);
assert.equal(seen.size,32,'Exact 22-file dual site plus 10 selected-definition modules');
const read=p=>readFile(join(root,p),'utf8');
const release=JSON.parse(await read('release.json')),catalog=JSON.parse(await read('experiences.json')),shell=await read('experiences/alife/index.html');
assert.equal(release.version,'0.2.0-rc.13');assert.equal(release.arenaVersion,'0.1.0-rdte.22');
assert.equal(release.channel,'research-only');assert.equal(release.qualification,'guardian-biomes-tiered-render-evaluation-not-release');
assert.deepEqual(catalog.experiences.map(x=>x.id),['mosaic','alife']);
assert.deepEqual(catalog.experiences[1].backends,['webgpu','cpu-wasm-webgl2']);
assert.ok(shell.includes("const sceneLab=observeLite||launchQuery.get('sceneLab')==='1'")&&shell.includes("import('./organisms/registry.js')"));
assert.ok(shell.includes("if (false && 'serviceWorker' in navigator && isSecureContext)"));
assert.ok(shell.includes('ResizeObserver loop completed with undelivered notifications.')&&shell.includes('getRuntimeWarnings')&&shell.includes("const mode = !observeLite")&&shell.includes('id="lite-toolbar"'));
assert.ok(shell.includes('id="lite-cycle"')&&shell.includes('id="lite-day-progress"')&&shell.includes('id="lite-docks"')&&shell.includes("toggle.textContent=open?tr('hide'):tr('controls')")&&shell.includes('body.observe-lite #lite-docks #lite-pad-solo{grid-template-columns:repeat(3,44px)'))
assert.ok(shell.includes('const observeWords={')&&shell.includes('"th":{')&&shell.includes('"de":{')&&shell.includes('document.documentElement.lang=observeLang')&&shell.includes("const observeLang=['en','de','th']"),'Locale bundle and whitelisted language contract');
assert.ok(!shell.includes('const WGSL_COMPUTE')&&shell.includes("import('./webgpu-backend.js')")&&shell.includes("import('./arena-cpu-backend.js')"));
const cameraFloor="cf32[21] = Math.max(state.deviceProfile === 'observe-lite' ? 0.58 : 0, currentLight().light);";
for(const cameraFile of ['experiences/alife/webgpu-backend.js','experiences/alife/arena-host-contract.js']){
 const camera=await read(cameraFile);assert.ok(camera.includes(cameraFloor),'Camera-only readable night on '+cameraFile);
 assert.ok(!camera.includes('cf32[21] = currentLight().light;'),'Old camera light floor on '+cameraFile);
}
// Shared shader/adapter and scene diversity invariants; no independent forks.
assert.ok(shell.includes("getPresentationProfile: () =>")&&shell.includes("renderDetail:{terrainGrid:state.deviceProfile==='observe-lite'?32:64"),'Typed visual quality metadata');
assert.ok(shell.includes("const shortlist=['coastal/aquatic/lean','tropical/balanced/rich','cold/land/rich','temperate/balanced/rich','desert/land/rich']"),'Five screened diverse communities');
const gpu=await read('experiences/alife/webgpu-backend.js');
const gl=await read('experiences/alife/webgl-renderer.js');
const cpu=await read('experiences/alife/arena-cpu-backend.js');
const shaders=await read('experiences/alife/render-shaders.js');
assert.ok(gpu.includes("state.deviceProfile==='observe-lite'?32:64"),'WebGPU 32/64 terrain vertex tier');
assert.ok(gl.includes("cameraDetailLow?32:64"),'WebGL2 identical terrain vertex tier');
assert.ok(cpu.includes("cameraDetailLow:state.deviceProfile==='observe-lite'"),'Same renderer quality admission');
assert.ok(shaders.includes('cam.targetPos.z')&&shaders.includes('cam.multi.ambientTemp'),'Single source WGSL derived GLSL climate and detail');
assert.ok(!shell.includes('new WebGL2RenderingContext')&&!shell.includes('new GPUDevice'),'No target-specific separate app');
const wasm=await readFile(join(root,'experiences/alife/compiled.wasm'));assert.ok(WebAssembly.validate(wasm));
assert.equal(sha(wasm),'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4');
const registry=await read('experiences/alife/organisms/registry.js');assert.equal((registry.match(/=>import\("\.\//g)||[]).length,8);
for(const [path,digest] of manifest.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0))console.log(digest+'  ./'+path);
