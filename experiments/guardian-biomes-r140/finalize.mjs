// R140 post-build: version and expose truthful shared render-quality ABI.
// Operates on the same dual-backend product after frozen R135 projection.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import ts from 'typescript';
const site='dist/experiences/alife',path=site+'/index.html';
let html=await readFile(path,'utf8');
assert.ok(html.includes("version: '0.1.0-rdte.21'"));
const replace=(a,b)=>{
 const n=html.split(a).length-1;assert.equal(n,1,'Ambiguous R140 artifact anchor: '+a.slice(0,100));
 html=html.replace(a,()=>b);
};
const profile="getPresentationProfile: () => ({id:observeLite?'observe-lite':'studio',mode,layoutWarningCount:layoutWarnings.count}),";
replace(profile,
"getPresentationProfile: () => ({id:observeLite?'observe-lite':'studio',mode,layoutWarningCount:layoutWarnings.count,renderDetail:{terrainGrid:state.deviceProfile==='observe-lite'?32:64,guardianMaterial:'procedural-scute-v1',climatePalette:'temperature-water-source-derived',sharedRenderShader:'WGSL-to-GLSL',newTextures:0,newPasses:0},sceneWorld:scenePlan?.world??'custom'}),");
const names=[
 ['"tropical":"Tropical life"','"tropical":"Tropical mixed life"'],
 ['"cold":"Cold-world life"','"cold":"Cold land survivors"'],
 ['"temperate":"Temperate life"','"temperate":"Temperate mixed life"'],
 ['"desert":"Desert life"','"desert":"Desert land survivors"'],
 ['"tropical":"Tropenleben"','"tropical":"Tropischer Lebensmix"'],
 ['"cold":"Kalte Welt"','"cold":"Kalte Landbewohner"'],
 ['"temperate":"Gemäßigte Welt"','"temperate":"Gemäßigter Lebensmix"'],
 ['"desert":"Wüstenleben"','"desert":"Wüstenbewohner"'],
 ['"tropical":"โลกเขตร้อน"','"tropical":"ชีวิตผสมในเขตร้อน"'],
 ['"cold":"โลกหนาว"','"cold":"สิ่งมีชีวิตบนบกในโลกหนาว"'],
 ['"temperate":"โลกอบอุ่น"','"temperate":"ชีวิตผสมในเขตอบอุ่น"'],
 ['"desert":"โลกทะเลทราย"','"desert":"สิ่งมีชีวิตในทะเลทราย"']
];
for(const [a,b] of names)replace(a,b);
replace("version: '0.1.0-rdte.21'","version: '0.1.0-rdte.22'");
replace("revision:'r135-mobile-localization'","revision:'r140-climate-guardian-lod'");
const code=html.split('<script>')[1]?.split('</script>')[0];
assert.ok(code);
const parsed=ts.createSourceFile('arena-r140.js',code,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS);
assert.deepEqual(parsed.parseDiagnostics.map(d=>String(d.messageText)),[],'Syntax after R140');
await writeFile(path,html);
const mpath='dist/release.json',m=JSON.parse(await readFile(mpath,'utf8'));
assert.equal(m.version,'0.2.0-rc.12');assert.equal(m.arenaVersion,'0.1.0-rdte.21');
Object.assign(m,{version:'0.2.0-rc.13',arenaVersion:'0.1.0-rdte.22',
 qualification:'guardian-biomes-tiered-render-evaluation-not-release',channel:'research-only',
 notes:'R140 one shared WGSL climate and guardian material source lowered to WebGL2 with 32x32 mobile and 64x64 desktop terrain draw cardinality; 5 previously screened species-diverse scenes, same 16 founders; no new textures or draw passes. Cold ground snow coverage/heat-warm desert palettes are material presentation only, not true falling precipitation. Frozen R122 compute/WASM untouched; physical iPhone acceptance pending.'});
await writeFile(mpath,JSON.stringify(m,null,2)+'\n');
const swpath=site+'/sw.js',sw=await readFile(swpath,'utf8');
assert.equal(sw.split("'0.1.0-rdte.21'").length,2,'R135 cache identity');
await writeFile(swpath,sw.replace("'0.1.0-rdte.21'","'0.1.0-rdte.22'"));
const wasm=await readFile(site+'/compiled.wasm');
assert.equal(createHash('sha256').update(wasm).digest('hex'),'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4');
for(const name of ['webgpu-backend.js','arena-host-contract.js']){
 const source=await readFile(site+'/'+name,'utf8');
 assert.ok(source.includes("cf32[22] = state.deviceProfile === 'observe-lite' ? 1 : 0;"),'Visual tier uniform same across adapters: '+name);
 assert.ok(source.includes("cf32[21] = Math.max(state.deviceProfile === 'observe-lite' ? 0.58 : 0, currentLight().light);"),'Original R132 night floor preserved');
}
const webgpu=await readFile(site+'/webgpu-backend.js','utf8');
assert.equal(webgpu.split("state.deviceProfile==='observe-lite'?32:64").length,3,'Matching terrain draw counts in WebGPU bundle/direct');
const webgl=await readFile(site+'/webgl-renderer.js','utf8');
assert.ok(webgl.includes("cameraDetailLow?32:64"),'CPU-webgl has identical grid choice');
const shader=await readFile(site+'/render-shaders.js','utf8');
assert.ok(shader.includes('cam.targetPos.z')&&shader.includes('cam.multi.ambientTemp'),'Shared WGSL lowered GLSL material');
console.log('R140_FINALIZED '+JSON.stringify({arenaVersion:m.arenaVersion,terrainLite:32,terrainFull:64,biologyWasmUnchanged:true,siteFilesTarget:32,screenedSceneCount:5,renderAdapters:['webgpu','cpu-wasm-webgl2'],separateTierBuild:false,newDrawPasses:0,newTextures:0}));
