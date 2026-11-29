// R138 test-only WebGL2 frame-stage diagnostic. The frozen R132 artifact is
// verified BEFORE this script mutates its local, disposable runner copy.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const filename='dist/experiences/alife/webgl-renderer.js';
const original=await readFile(filename,'utf8');
const canonical=await readFile('experiments/arena-webgl-render-r117/renderer.js','utf8');
assert.equal(original,canonical,'Only source-derived frozen WebGL renderer may be instrumented');
const before=" const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:true,preserveDrawingBuffer:readback});\n if(!gl)throw Error('No usable WebGL2 rendering context');";
const after=before+'\n'+[
 " const r138Trace={schema:1,scope:'test-only renderer instrumentation; no product/source admission', limits:{",
 "  maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),maxRenderbufferSize:gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),",
 "  maxVertexTextureImageUnits:gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS),",
 "  maxTextureImageUnits:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),",
 "  maxCombinedTextureImageUnits:gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)",
 " },stages:[],lastError:null};",
 " window.__R138_WEBGL_TRACE__=r138Trace;",
 " function r138Log(stage,vertices=0,instances=0){",
 "  const error=gl.getError();",
 "  r138Trace.stages.push({stage,vertices,instances,error,contextLost:gl.isContextLost()});",
 "  if(r138Trace.stages.length>32)r138Trace.stages.shift();",
 "  if(error!==gl.NO_ERROR){r138Trace.lastError={stage,error};throw Error('R138 WebGL2 '+stage+' error '+error);}",
 " }"
].join('\n');
if(original.split(before).length!==2)throw Error('WebGL context source anchor not unique');
let changed=original.replace(before,after);
const beforeFrame="  gl.clearColor(.028,.035,.047,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);\n  const draws=[];\n  function render(id,vertices,instances=1){gl.useProgram(resources.programs[id]);gl.drawArraysInstanced(gl.TRIANGLES,0,vertices,instances);draws.push([id,vertices,instances]);}";
const afterFrame=[
 "  gl.clearColor(.028,.035,.047,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);",
 "  r138Log('frame-clear');",
 "  const draws=[];",
 "  function render(id,vertices,instances=1){",
 "   gl.useProgram(resources.programs[id]);r138Log(id+'.use-program',vertices,instances);",
 "   gl.drawArraysInstanced(gl.TRIANGLES,0,vertices,instances);r138Log(id+'.draw',vertices,instances);",
 "   draws.push([id,vertices,instances]);",
 "  }"
].join('\n');
if(changed.split(beforeFrame).length!==2)throw Error('Renderer draw source anchor not unique');
changed=changed.replace(beforeFrame,afterFrame);
if(!changed.includes("r138Log('frame-clear')")||changed.includes('sourceMappingURL='))throw Error('Unexpected instrument source');
await writeFile(filename,changed);
const receipt={
 label:'TEST_ONLY_MODIFIED_RENDERER_NOT_A_RELEASE_PRODUCT',
 file:filename,
 originalSha256:createHash('sha256').update(original).digest('hex'),
 instrumentedSha256:createHash('sha256').update(changed).digest('hex'),
 sameOriginalAsReviewedRepository:original===canonical,
 originalWasmSha256:createHash('sha256').update(await readFile('dist/experiences/alife/compiled.wasm')).digest('hex')
};
assert.equal(receipt.originalWasmSha256,'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4');
await writeFile('r138-instrumented-renderer.json',JSON.stringify(receipt,null,2)+'\n');
console.log('R138_TEST_INSTRUMENTED_RENDERER',JSON.stringify(receipt));
