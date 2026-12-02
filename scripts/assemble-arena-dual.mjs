// Compose the real dual-backend candidate only after the WASM asset exists.
// Normal builds remain the frozen WebGPU-only candidate until this candidate qualifies.
import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import ts from 'typescript';
const root=process.argv[2]||'dist',site=join(root,'experiences/alife'),path=join(site,'index.html');
const raw=await readFile('public/experiences/alife/index.html','utf8');
let shell=await readFile(path,'utf8');
const bytes=await readFile(join(site,'compiled.wasm'));
assert.ok(WebAssembly.validate(bytes),'missing or invalid compiled WASM');
const wasmModule=new WebAssembly.Module(bytes);
assert.ok(WebAssembly.Module.exports(wasmModule).some(e=>e.kind==='memory'));
for(const name of ['compiled.js','compiled-contract.js','render-shaders.js'])assert.ok((await stat(join(site,name))).size>0);
function cut(s,a,z,from=0){const start=s.indexOf(a,from),end=s.indexOf(z,start+a.length);assert.ok(start>=from&&end>start,a);return s.slice(start,end);}
function replace(a,b){assert.equal(shell.split(a).length,2,'shell anchor '+a.slice(0,110));shell=shell.replace(a,()=>b);}
const init=cut(raw,'async function init() {','\nconst canvasEl =');
const sim=cut(init,'const simBuf = new ArrayBuffer(752);','device.queue.writeBuffer(simParamBuffer');
const cameraSource=cut(init,'    eye = cameraEye();','device.queue.writeBuffer(camParamBuffer');
// WebGPU now scopes the camera pack to actual presentation attempts. The CPU
// shared pack remains a standalone function, with local declarations and the
// exact original parameter expressions. Do not copy scheduling into this ABI.
const cameraAnchors=['eye = cameraEye();','lens=arenaViewLens(canvas.width/canvas.height);','viewProj = multiplyMat4('];
let camera=cameraSource;for(const anchor of cameraAnchors){assert.equal(camera.split(anchor).length,2,'camera declaration '+anchor);camera=camera.replace(anchor,'const '+anchor);}
const sample=cut(init,"const keys = ['worms', 'urchins'","statsReadBuffer.unmap();\n        readingStats = false;",init.indexOf('statsReadBuffer.mapAsync'));
const dispatch=cut(init,'const cpass = encoder.beginComputePass();','cpass.end();');
const names={clearPipe:'clearGrid',firePipe:'spreadFire',ecoPipe:'updateEcology',reproducePipe:'reproduce',snapshotPipe:'snapshotNodes',integratePipe:'integrateVerlet',claimPipe:'initCarrionClaims',clearHashPipe:'clearHash',buildHashPipe:'buildSpatialHash',relaxPipe:'relaxConstraints',finalizePipe:'finalizeCarrion',collectPipe:'collectStats'};
for(const [k,v] of Object.entries(names))assert.ok(init.includes(k+"=await pipeline('"+v+"')"),k);
const contract=[
 '// Generated shared host contracts; expressions and dispatch order come from the same canonical Arena source.',
 'export function packSim(host,eco){const {state,fireUntil,CELL_SIZE,NODE_RADIUS,SENSE_RADIUS,speciesConfig,packCraters,packImpacts,packWorldControls}=host;\n'+sim+'\nreturn simBuf;}\n',
 'export function packCamera(host,eco,canvas){const {state,cameraEye,arenaViewLens,multiplyMat4,perspective,lookAt,cameraTargetY,packCraters,currentLight,currentEnvironment}=host;\n'+camera+'\nreturn {camBuf,eye,lens,viewProj};}\n',
 'export function publishSample(host,arr,sampleTick,smoothDt){const {state,telemetry,ecologyAudio,drawSparkline,evaluateEcosystemDirector}=host;\n'+sample+'\n}\n',
 'export function passSequence(host,eco){const {state,fireUntil}=host;const sequence=[];let selected;const encoder={beginComputePass:()=>({setBindGroup(){},setPipeline(x){selected=x},dispatchWorkgroups(n){sequence.push([selected,n])}})};const computeBG=null;'+Object.entries(names).map(([k,v])=>'const '+k+'='+JSON.stringify(v)+';').join('')+'\n'+dispatch+'\nreturn sequence;}\n',
 'export function makeBuffers(eco){const nodes=new ArrayBuffer(7200*48*3),genomes=new Uint8Array(512*128);new Uint8Array(nodes).set(new Uint8Array(eco.nodeBuf,0,eco.activeNodes*48));new Uint8Array(nodes).set(new Uint8Array(eco.templateBuf),eco.activeNodes*96);const g=new Uint8Array(eco.genomeBuf),b=new Uint8Array(eco.brainBuf);for(let i=0;i<512;i++){genomes.set(g.subarray(i*64,i*64+64),i*128);genomes.set(b.subarray(i*64,i*64+64),i*128+64);}return {0:new ArrayBuffer(752),1:nodes,2:new Uint32Array(16384),3:new Uint32Array(7200*2),4:genomes,5:eco.creatureBuf,6:eco.initialFlora,7:new Uint32Array(16384*5),8:new Uint32Array(46)};}\n'
].join('\n');
assert.equal(ts.createSourceFile('host.js',contract,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS).parseDiagnostics.length,0);
await writeFile(join(site,'arena-host-contract.js'),contract);
for(const [from,to] of [['src/runtime/arena-wasm-worker.js','arena-wasm-worker.js'],['src/runtime/arena-cpu-backend.js','arena-cpu-backend.js'],['experiments/arena-webgl-render-r117/renderer.js','webgl-renderer.js']])await copyFile(from,join(site,to));
replace('The simulation uses WebGPU. Start a reduced-load session only when ready.','The simulation chooses WebGPU or CPU/WASM with WebGL2 after capability checks. Start a reduced-load session only when ready.');
replace('id="arena-retry" type="button">Retry Arena</button>','id="arena-retry" type="button">Retry Arena</button><a id="arena-alternate" hidden>Restart with the compatible backend</a>');
replace("const experience = { id: 'alife', version: '0.1.0-rdte.16'","const experience = { id: 'alife', version: '0.1.0-rdte.17'");
replace("contextStatus:'not-checked',renderStatus:'not-checked',backendImplemented:false,limits:null,error:null","contextStatus:'not-checked',renderStatus:'not-checked',backendImplemented:true,arenaStatus:'not-started',limits:null,error:null");
replace('let graphicsAdapter=null,graphicsProbe=null;',[
 'let graphicsAdapter=null,graphicsProbe=null,selectedAttempt=null;',
 'let disposeBackendRef=null,floraResetFnRef=null;',
 "const preferred=launchQuery.get('backend');const backendPreference=preferred==='webgpu'||preferred==='webgl2'?preferred:'auto';",
 "function wasmAvailable(){try{return typeof Worker==='function'&&typeof WebAssembly==='object'&&WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0]));}catch{return false;}}",
 "function glEligible(){return graphics.webgl2.renderStatus==='verified'&&wasmAvailable();}",
 "function candidate(){if(backendPreference!=='webgl2'&&graphicsAdapter)return 'webgpu';if(backendPreference!=='webgpu'&&glEligible())return 'cpu-wasm-webgl2';return null;}",
 "function alternateURL(){const url=new URL(location.href);url.searchParams.set('backend',selectedAttempt==='webgpu'?'webgl2':'webgpu');url.searchParams.set('fallback','explicit-restart');return url.href;}"
].join('\n'));
replace("return 'WebGPU: '+ws+'. WebGL2: '+gs+' (ALife backend not implemented).';","return 'WebGPU: '+ws+'. CPU/WASM–WebGL2: '+gs+'; '+graphics.webgl2.arenaStatus+'. Selected: '+(graphics.activeBackend||candidate()||'none')+'.'+(backendPreference==='webgl2'?' Compatibility backend requested.':'');");
replace("if(experience.phase==='awaiting-start')document.getElementById('mobile-start-button').disabled=!graphics.webgpu.apiPresent||!['not-checked','available'].includes(graphics.webgpu.adapterStatus);",
"if(experience.phase==='awaiting-start'){const untested=graphics.webgl2.contextStatus==='not-checked'&&graphics.webgpu.adapterStatus==='not-checked';const prospective=(backendPreference!=='webgl2'&&graphics.webgpu.apiPresent)||(backendPreference!=='webgpu'&&graphics.webgl2.apiPresent&&wasmAvailable());document.getElementById('mobile-start-button').disabled=!(candidate()||(untested&&prospective));}");
replace("status.textContent=(!graphics.webgpu.apiPresent?'WebGPU is not available in this browser. Return to the other experiences. ':'')+summary;","status.textContent=summary;");
replace("    w.attempts=[];w.adapter=null;\n    if(!w.apiPresent)","    w.attempts=[];w.adapter=null;\n    if(backendPreference==='webgl2'){w.adapterStatus='skipped';updateGraphics();return null;}\n    if(!w.apiPresent)");
replace("  stopped = true; experience.phase = 'error'; graphics.activeBackend=null;graphics.webgpu.arenaStatus='failed';if(gpuStage==='device')graphics.webgpu.deviceStatus='failed';",
"  const startupFailure=state.simTick===0&&experience.phase!=='running'&&experience.phase!=='paused';stopped = true; experience.phase = 'error'; graphics.activeBackend=null;if(selectedAttempt==='cpu-wasm-webgl2')graphics.webgl2.arenaStatus='failed';else if(selectedAttempt==='webgpu')graphics.webgpu.arenaStatus='failed';if(gpuStage==='device')graphics.webgpu.deviceStatus='failed';");
replace("revision:'r111-graphics-capability'","revision:'r122-environment'");
replace("  try{gpuDevice?.destroy();}catch{} try{audioCtx?.close().catch(()=>{});}catch{}","  try{disposeBackendRef?.();}catch{} try{gpuDevice?.destroy();}catch{} try{audioCtx?.close().catch(()=>{});}catch{}");
replace("  failureDialog.hidden=false;if(!failureDialog.open)failureDialog.showModal();",[
 "  const alt=document.getElementById('arena-alternate');const canAlternate=selectedAttempt==='webgpu'?glEligible():!!graphicsAdapter;",
 "  alt.hidden=!canAlternate; if(canAlternate){alt.href=alternateURL();alt.textContent='Restart using '+(selectedAttempt==='webgpu'?'CPU/WASM with WebGL2':'WebGPU');}",
 "  failureDialog.hidden=false;if(!failureDialog.open)failureDialog.showModal();",
 // Automatic startup fallback is a fresh context, never a silent restart after measured ticks.
 "  if(startupFailure&&selectedAttempt==='webgpu'&&backendPreference==='auto'&&glEligible()){try{sessionStorage.setItem('evoforge-arena-fallback-receipt',JSON.stringify(failureReport));}catch{} const url=new URL(alternateURL());url.searchParams.set('fallback','webgpu-initialization');location.replace(url.href);}"
].join('\n'));
replace("if (gpuDevice && floraBufferRef) { const b = new Uint32Array(GRID_DIM * GRID_DIM); b.fill(950); gpuDevice.queue.writeBuffer(floraBufferRef, 0, b); }","if (gpuDevice && floraBufferRef) { const b = new Uint32Array(GRID_DIM * GRID_DIM); b.fill(950); gpuDevice.queue.writeBuffer(floraBufferRef, 0, b); } else if(floraResetFnRef)floraResetFnRef();");
replace("else { stopped = true; gpuDevice?.destroy(); audioCtx?.close().catch(()=>{}); }","else { stopped = true; disposeBackendRef?.(); gpuDevice?.destroy(); audioCtx?.close().catch(()=>{}); }");
const previous=cut(shell,'async function init() {','\nconst canvasEl =');
const bridge=cut(previous,'await initWebGPU({','\n  },adapter);').slice('await initWebGPU({'.length);
const hostBridge=bridge+'\n  ,get disposeBackendRef(){return disposeBackendRef},set disposeBackendRef(v){disposeBackendRef=v},get floraResetFnRef(){return floraResetFnRef},set floraResetFnRef(v){floraResetFnRef=v}';
replace(previous,[
 'async function init(){',
 "  gpuStage='adapter';const adapter=await probeGraphics();if(stopped)return;selectedAttempt=candidate();if(!selectedAttempt)throw Error('No eligible Arena backend after capability verification');",
 "  const host={"+hostBridge+"\n  };",
 "  gpuStage='backend import';if(selectedAttempt==='webgpu'){const {initWebGPU}=await import('./webgpu-backend.js');if(!stopped)await initWebGPU(host,adapter);}",
 "  else{graphics.webgl2.arenaStatus='initializing';updateGraphics();const {initCPUWebGL}=await import('./arena-cpu-backend.js');if(!stopped)await initCPUWebGL(host);}",
 '}',''
].join('\n'));
replace("start.disabled=!graphics.webgpu.apiPresent;updateGraphics();","updateGraphics();");
replace("try{const adapter=await probeGraphics();start.disabled=!adapter;}","try{await probeGraphics();start.disabled=!candidate();}");
const js=cut(shell,'<script>','</script>').slice('<script>'.length);
assert.equal(ts.createSourceFile('shell.js',js,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS).parseDiagnostics.length,0);
await writeFile(path,shell);
const swPath=join(site,'sw.js');let sw=await readFile(swPath,'utf8');
assert.ok(sw.includes("'0.1.0-rdte.16'")&&sw.includes('new Set([shell.href, manifest.href, backend.href])'));
sw=sw.replace("'0.1.0-rdte.16'","'0.1.0-rdte.17'").replace('new Set([shell.href, manifest.href, backend.href])',"new Set([shell.href, manifest.href, backend.href, ...['arena-cpu-backend.js','arena-wasm-worker.js','arena-host-contract.js','webgl-renderer.js','render-shaders.js','compiled-contract.js','compiled.js','compiled.wasm'].map(p=>new URL(p,self.registration.scope).href)])");
await writeFile(swPath,sw);
const catalogPath=join(root,'experiences.json'),catalog=JSON.parse(await readFile(catalogPath,'utf8'));
const arena=catalog.experiences.find(x=>x.id==='alife');arena.status='Experimental · WebGPU or CPU/WASM–WebGL2 · not bit-exact replay';arena.backends=['webgpu','cpu-wasm-webgl2'];delete arena.plannedBackends;
await writeFile(catalogPath,JSON.stringify(catalog,null,2)+'\n');
const releasePath=join(root,'release.json'),release=JSON.parse(await readFile(releasePath,'utf8'));
release.version='0.2.0-rc.9';release.arenaVersion='0.1.0-rdte.17';release.notes='Dual-backend Arena environmental forcing research candidate; open cliff, weather, eruptions, and normalized mineral-excess stress. No bit-exact cross-backend replay claim; physical qualification pending. Mosaic engine versions unchanged.';
await writeFile(releasePath,JSON.stringify(release,null,2)+'\n');
console.log('DUAL_ASSEMBLY '+JSON.stringify({shellBytes:Buffer.byteLength(shell),wasmBytes:bytes.length,wasmSHA256:createHash('sha256').update(bytes).digest('hex'),arenaVersion:release.arenaVersion}));
