// R145 diagnosis only. Mutates the exact frozen R140 distribution locally
// AFTER artifact verification to isolate iOS Simulator terrain fragment cost.
// No changes to numerical WASM, terrain mesh, published pages, or canonical WGSL.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const file='dist/experiences/alife/render-shaders.js';
const original=await readFile(file,'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(original),'247487e547f79d93f24f1ad89727a5b94531e7ea18e82e8a4be73e8fa804b1dc','Exact tested render GLSL not matched');
const prefix='export const programs=';
assert.equal(original.split(prefix).length,2);
const json=original.split(prefix)[1].trim().replace(/;\s*$/,'');
const programs=JSON.parse(json);
assert.deepEqual(Object.keys(programs),['terrain','link','node','foundation','rim','turtle']);
const orig=programs.terrain.frag;
const main='fragColor=fsTerrain(VSOut(gl_FragCoord,uvOut,worldOut,colorOut,speciesOut,partOut));';
const flora='float flora = float(gridWord(floraData,gIdx)) / 1000.0;';
const scent='float scorch = float(gridWord(scentData,65536u+gIdx))/1000.0;uint fireTicks = gridWord(scentData,16384u+gIdx);';
for(const mark of [main,flora,scent])assert.equal(orig.split(mark).length,2,'Shader diagnostic anchor mismatch '+mark);
const replacements={
 full:orig,
 flat:orig.replace(main,'fragColor=vec4(.40,.45,.50,1.0);'),
 noScent:orig.replace(scent,'float scorch=0.0;uint fireTicks=0u;'),
 noFloraScent:orig.replace(flora,'float flora=.35;').replace(scent,'float scorch=0.0;uint fireTicks=0u;')
};
const names=Object.keys(replacements);
const append=[
 '\nconst r145=new URLSearchParams(location.search).get("terrainVariant")||"full";',
 'if(!'+JSON.stringify(names)+'.includes(r145))throw Error("R145 diagnostic variant rejected");',
 'programs.terrain.frag='+JSON.stringify(replacements)+ '[r145];',
 'window.__R145_VARIANT__=r145;',
 'window.__R145_DIAGNOSTIC__={kind:"TEST-ONLY",variant:r145,originalRendererSHA256:"'+sha(original)+'"};'
].join('\n');
const modified=original+append+'\n';
await writeFile(file,modified);
const report={
 scope:'test-only alternate fragment shader in disposable downloaded R140 artifact; NOT released, NOT common-source fix',
 originalSha256:sha(original),modifiedSha256:sha(modified),variantNames:names,
 exactNumericalWasm:(await readFile('dist/experiences/alife/compiled.wasm')).byteLength,
 originalTerrainFragmentSha256:sha(orig),
 variantFragmentSHA256:Object.fromEntries(Object.entries(replacements).map(([k,v])=>[k,sha(v)])),
 technicalCaveat:'Shader optimizer may remove unused uniforms/samplers; a passing flat case only localizes a suspect stage and is not a functional fidelity solution'
};
await writeFile('r145-variant-provenance.json',JSON.stringify(report,null,2)+'\n');
console.log('R145_SHADER_DIAGNOSTIC '+JSON.stringify(report));
