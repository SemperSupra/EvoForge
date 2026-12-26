import { readdir, readFile, lstat } from 'node:fs/promises';
import { resolve, relative, join, sep } from 'node:path';
const root=resolve(process.argv[2]||'dist');
const required=new Set(['LICENSE','release.json','index.html','experiences.json','experiences/alife/index.html','experiences/alife/manifest.webmanifest','experiences/alife/sw.js','experiences/alife/webgpu-backend.js']);
// R273 (EvoForge-private #31): the r268 example captures are part of the
// shipped product — public/examples/ is copied into every dist and the
// launcher references all six tiles. The gate's picture of the product
// predated r268, so it rejected the directory outright (public-qualification
// run 51828913638, "Unexpected directory examples"). The seven example
// artifacts are required exactly, by name, like every other product file:
// an eighth file under examples/ still fails the artifact rule below.
for(const name of ['examples/manifest.json','examples/arena.webp','examples/craft.webp','examples/emblem.webp','examples/legacy.webp','examples/mosaic.webp','examples/motif.webp'])required.add(name);
const dual=process.argv.includes('--dual');
if(dual)for(const name of ['arena-cpu-backend.js','arena-wasm-worker.js','arena-host-contract.js','webgl-renderer.js','render-shaders.js','compiled-contract.js','compiled.js','compiled.wasm'])required.add('experiences/alife/'+name);
const seen=new Set();
async function walk(dir){
  for(const name of await readdir(dir)){
    const p=join(dir,name), rel=relative(root,p).split(sep).join('/'), st=await lstat(p);
    if(st.isSymbolicLink())throw Error('Symlink forbidden: '+rel);
    if(st.isDirectory()){if(!['assets','examples','experiences','experiences/alife'].includes(rel))throw Error('Unexpected directory '+rel);await walk(p);continue;}
    if(!st.isFile()||(!required.has(rel)&&!/^assets\/[A-Za-z0-9_.-]+\.(js|css|wasm|png|svg|webp|woff2?)$/.test(rel)))throw Error('Unexpected artifact '+rel);
    seen.add(rel);
  }
}
await walk(root);
for(const p of required)if(!seen.has(p))throw Error('Missing artifact '+p);
if(![...seen].some(x=>/^assets\/.*\.js$/.test(x)))throw Error('Missing compiled launcher');
const catalog=JSON.parse(await readFile(join(root,'experiences.json'),'utf8'));
if(catalog.schemaVersion!==1||catalog.experiences.map(x=>x.id).join(',')!=='mosaic,alife')throw Error('Catalog mismatch');
const html=await readFile(join(root,'experiences/alife/index.html'),'utf8');
// Candidate-specific exact identities, not arbitrary accepted version ranges.
// R273: the gate previously conflated two distinct exact identities of the
// product into one constant. The SOURCE shell (public/experiences/alife) and
// its service worker declare the shell identity — 0.1.0-rdte.16, re-stamped
// to 0.1.0-rdte.17 by scripts/assemble-arena-dual.mjs in the dual build —
// while release.json carries the PACKAGE arena identity assigned by the
// patch-chain discipline (0.1.0-rdte.56 since the R256 patch; the dual build
// overwrites it with its own 0.1.0-rdte.17). Each is still asserted exactly,
// against its own value; a mismatch in either still fails the gate.
const expectedArena=dual?'0.1.0-rdte.17':'0.1.0-rdte.16';
const expectedReleaseArena=dual?'0.1.0-rdte.17':'0.1.0-rdte.56';
if(dual){if(!html.includes("import('./arena-cpu-backend.js')")||!WebAssembly.validate(await readFile(join(root,'experiences/alife/compiled.wasm')))||catalog.experiences[1].backends.join(',')!=='webgpu,cpu-wasm-webgl2')throw Error('Dual backend build contract incomplete');}
const declarations=[...html.matchAll(/const experience = \{ id: 'alife', version: '([^']+)'/g)];
if(declarations.length!==1||declarations[0][1]!==expectedArena)throw Error('Unexpected arena version: '+(declarations[0]?.[1]??'missing'));
const backend=await readFile(join(root,'experiences/alife/webgpu-backend.js'),'utf8');
if(html.includes('const WGSL_COMPUTE')||html.includes('createComputePipelineAsync')||!html.includes("import('./webgpu-backend.js')")||!backend.includes('export async function initWebGPU')||!backend.includes('const WGSL_COMPUTE'))throw Error('Lazy Arena backend boundary missing');
const sw=await readFile(join(root,'experiences/alife/sw.js'),'utf8');
const caches=[...sw.matchAll(/const CACHE = PREFIX \+ '([^']+)'/g)];
if(caches.length!==1||caches[0][1]!==expectedArena)throw Error('Arena cache version mismatch');
const release=JSON.parse(await readFile(join(root,'release.json'),'utf8'));
// R273: provenance expectations updated to the current candidate's exact
// identity (package version 0.2.0-rdte.256, channel research-only, this
// batch's qualification string). The R107-era constants (0.2.0-rc.8,
// release-candidate, pending) described a retired candidate line; the
// beta.2 promotion carries the research candidate's manifest verbatim
// (owner decision, EvoForge-private #31 comment 8073249787), so the gate
// asserts that manifest — exactly, as before. The dual build still
// re-stamps the version to 0.2.0-rc.9 in assemble-arena-dual.mjs.
// R277: the qualification literal below is re-pointed to the
// adaptive-smoke candidate (the same one-batch re-point pattern as
// r274–r276); no expectation is weakened.
if(release.version!==(dual?'0.2.0-rc.9':'0.2.0-rdte.256')||release.arenaVersion!==expectedReleaseArena||release.channel!=='research-only'||release.qualification!=='r277-integrated-adaptive-smoke-research-not-release')throw Error('Arena candidate provenance mismatch');
console.log('PASS: '+seen.size+' allowlisted static artifacts; no upstream, tests, DLE or source maps');
