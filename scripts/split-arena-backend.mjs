// Deterministically derive a lazy WebGPU backend from the reviewed standalone Arena source.
// The canonical source stays intact for the existing source-bound numerical/host checks.
// The actual built distribution is independently browser-qualified.
import ts from 'typescript';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const root=process.argv[2]||'dist',path=join(root,'experiences/alife/index.html');
const source=await readFile(path,'utf8');
const canonical=await readFile('public/experiences/alife/index.html','utf8');
assert.equal(source,canonical,'unexpected Arena input: split exactly the copied source');
const unique=(s,x)=>{assert.equal(s.split(x).length,2,'unique anchor '+x);return s.indexOf(x);};
const scriptStart=unique(source,'<script>')+'<script>'.length;
const scriptEnd=unique(source,'</script>');
let script=source.slice(scriptStart,scriptEnd);
const shaderStart=unique(script,'const WGSL_CRATERS = /* wgsl */');
const shaderEnd=unique(script,'function buildEcosystem()');
const shaders=script.slice(shaderStart,shaderEnd);
assert.equal((shaders.match(/const WGSL_(CRATERS|COMPUTE|RENDER) =/g)||[]).length,3);
const initStart=unique(script,'async function init() {');
const initEnd=unique(script,'\nconst canvasEl =');
let init=script.slice(initStart,initEnd);
const gateStart=unique(init,"  gpuStage='adapter';");
const gateEnd=unique(init,"  gpuStage='device';");
const gate=init.slice(gateStart,gateEnd);
assert.ok(gate.includes('await probeGraphics()')&&gate.includes('if (!adapter)'));
init=init.slice(0,gateStart)+init.slice(gateEnd);
// Generate an explicit bridge for mutable live bindings. Do not snapshot mutable
// scalar state or use eval/with. TypeScript's AST distinguishes identifiers from
// comments, strings, property names and template literal text.
const mutable=['gpuDevice','gpuLimits','gpuStage','gpuEntryPoint','floraBufferRef','resetFnRef','stopped','paused','viewDirty','resetEpoch','randomState','audioPrevious','fireUntil','lastSubmittedCamera'];
const immutable=['graphics','updateGraphics','failArena','buildEcosystem','MAX_NODES','HASH_BUCKETS','MAX_CREATURES','GRID_DIM','state','resetInterventions','telemetry','initialTelemetry','clearTelemetryPresentation','arenaProfile','stepInterventions','seededRandom','triggerSurprise','CELL_SIZE','NODE_RADIUS','SENSE_RADIUS','speciesConfig','packCraters','packImpacts','packWorldControls','currentEnvironment','currentLight','stopThermal','publishRoster','cameraEye','arenaViewLens','multiplyMat4','perspective','lookAt','cameraTargetY','paintInterventions','ecologyAudio','drawSparkline','evaluateEcosystemDirector','experience'];
const ast=ts.createSourceFile('init.js',init,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS);
assert.equal(ast.parseDiagnostics.length,0);
const changes=[],counts=new Map(mutable.map(k=>[k,0]));
function visit(node){
 if(ts.isIdentifier(node)&&counts.has(node.text)){
  const parent=node.parent;
  if(ts.isPropertyAccessExpression(parent)&&parent.name===node)return;
  if(ts.isPropertyAssignment(parent)&&parent.name===node)return;
  assert.ok(!ts.isVariableDeclaration(parent)||parent.name!==node,'mutable binding unexpectedly shadowed '+node.text);
  const text=ts.isShorthandPropertyAssignment(parent)?node.text+':host.'+node.text:'host.'+node.text;
  changes.push({start:node.getStart(ast),end:node.end,text});
  counts.set(node.text,counts.get(node.text)+1);
 }
 ts.forEachChild(node,visit);
}
visit(ast);
assert.ok([...counts.values()].every(n=>n>0));
for(const c of changes.sort((a,b)=>b.start-a.start))init=init.slice(0,c.start)+c.text+init.slice(c.end);
init=init.replace('async function init() {','export async function initWebGPU(host,adapter) {\n  const {'+immutable.join(',')+'}=host;');
const module='// Generated from canonical ALife Arena; do not edit.\n'+shaders+init;
const bridge=mutable.map(k=>'get '+k+'(){return '+k+'},set '+k+'(value){'+k+'=value}').concat(immutable).join(',\n  ');
const shell='async function init() {\n'+gate+"  gpuStage='backend import';\n  const {initWebGPU}=await import('./webgpu-backend.js');\n  if(stopped)return;\n  await initWebGPU({\n  "+bridge+"\n  },adapter);\n}\n";
script=script.slice(0,initStart)+shell+script.slice(initEnd);
script=script.slice(0,shaderStart)+script.slice(shaderEnd);
assert.ok(!script.includes('const WGSL_COMPUTE')&&!script.includes('createComputePipelineAsync'));
assert.equal(ts.createSourceFile('webgpu-backend.js',module,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS).parseDiagnostics.length,0);
assert.equal(ts.createSourceFile('arena-shell.js',script,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS).parseDiagnostics.length,0);
const html=source.slice(0,scriptStart)+script+source.slice(scriptEnd);
await writeFile(join(root,'experiences/alife/webgpu-backend.js'),module);
await writeFile(path,html);
const sha=x=>createHash('sha256').update(x).digest('hex');
console.log('ARENA_LAZY_SPLIT '+JSON.stringify({sourceBytes:Buffer.byteLength(source),shellBytes:Buffer.byteLength(html),backendBytes:Buffer.byteLength(module),shaderSHA256:sha(shaders),shellSHA256:sha(html),backendSHA256:sha(module),mutableBindings:[...counts]}));
