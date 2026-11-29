// Create a source-bound CPU/GPU differential fixture; no rewritten model.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const input='public/experiences/alife/index.html',expected='06e2cc98aff0d8cc6ea1b492df023654e625dde2';
const actual=execFileSync('git',['hash-object',input],{encoding:'utf8'}).trim();
assert.equal(actual,expected);
const html=await readFile(input,'utf8'),out='webgl-render-evidence/site';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const cut=(a,b)=>{assert.equal(html.split(a).length,2,a);assert.equal(html.split(b).length,2,b);const x=html.indexOf(a),y=html.indexOf(b,x);assert.ok(y>x);return html.slice(x,y);};
const consts=['MAX_NODES','MAX_CREATURES','HASH_BUCKETS','GRID_DIM','CELL_SIZE','SENSE_RADIUS','NODE_RADIUS'].map(k=>{const m=html.match(new RegExp('const '+k+' = [0-9.]+;'));assert.ok(m,k);return m[0];}).join('\n');
const configs=cut('const speciesConfig = [','const state = {');
const state=cut('const state = {',"document.getElementById('seed-label')");
const build=cut('function buildEcosystem()','function perspective(');
const terrain=cut('function baseSurface(x,z)','function intersectSurface(eye,ray)');
const interven=cut('const interventionModel=(()=>{','let strikeWorld=interventionModel.createWorld');
const matrix=cut('function perspective(','// Reference values are simulation presets');
const shader=cut('const WGSL_CRATERS = /* wgsl */','const WGSL_RENDER = /* wgsl */');
const originalRender=cut('const WGSL_RENDER = /* wgsl */','function buildEcosystem()');
const uniforms=cut('const simBuf = new ArrayBuffer(576);','device.queue.writeBuffer(simParamBuffer');
const packs=cut('function packCraters(out,offset)','// CPU-side height matches');
const dispatch=cut('const cpass = encoder.beginComputePass();','cpass.end();');
const names={clearPipe:'clearGrid',firePipe:'spreadFire',ecoPipe:'updateEcology',reproducePipe:'reproduce',snapshotPipe:'snapshotNodes',integratePipe:'integrateVerlet',claimPipe:'initCarrionClaims',clearHashPipe:'clearHash',buildHashPipe:'buildSpatialHash',relaxPipe:'relaxConstraints',finalizePipe:'finalizeCarrion',collectPipe:'collectStats'};
for(const [key,value] of Object.entries(names))assert.ok(html.includes(key+'=await pipeline(\''+value+'\')'),key);
const profile=html.match(/if\(small\)return (\{name:'smoke'[^\n]+?\});/)?.[1];
assert.ok(profile,'canonical smoke profile');
const f=consts+'\n'+shader+originalRender+'\nexport { WGSL_COMPUTE, WGSL_RENDER };\n'+matrix+'\nexport { perspective,lookAt,multiplyMat4 };\n'+
 'export const metadata='+JSON.stringify({source,arenaBlob:actual,scope:'exact compute WGSL and host ABI; serial CPU execution order and experimental WebGL2 presentation; not release parity'})+';\n'+
 'export function createFixture(seed=42,family=0){\nif(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(family)||family<0||family>6)throw Error("fixture configuration");\n'+
 'const arenaProfile='+profile+',mobileBudget=true,validSeed=true,initialSeed=seed,homeCameraDistance=()=>21,viewportAspect=()=>1;\n'+configs+state+'\nstate.arenaFamily=family;\n'+interven+'\nlet strikeWorld=interventionModel.createWorld({mode:"play",radius:state.arenaRadius}),impactTickEvents=[],fireUntil=0;\n'+packs+terrain+build+
 '\nconst eco=buildEcosystem(),nodes=new ArrayBuffer(MAX_NODES*48*3),genomes=new Uint8Array(MAX_CREATURES*128);\n'+
 'new Uint8Array(nodes).set(new Uint8Array(eco.nodeBuf,0,eco.activeNodes*48),0);new Uint8Array(nodes).set(new Uint8Array(eco.templateBuf),eco.activeNodes*96);\n'+
 'for(let i=0;i<MAX_CREATURES;i++){genomes.set(new Uint8Array(eco.genomeBuf,i*64,64),i*128);genomes.set(new Uint8Array(eco.brainBuf,i*64,64),i*128+64);}\n'+
 'const buffers={1:nodes,2:new Uint32Array(HASH_BUCKETS),3:new Uint32Array(MAX_NODES*2),4:genomes,5:eco.creatureBuf,6:eco.initialFlora,7:new Uint32Array(GRID_DIM*GRID_DIM*5),8:new Uint32Array(41)};\n'+
 'function params(tick,impact=false){state.simTick=tick;impactTickEvents=[];if(impact&&tick===1){interventionModel.lightning(strikeWorld,3,0);impactTickEvents=strikeWorld.effects.slice();fireUntil=122;}\n'+uniforms+'\nreturn simBuf;}\n'+
 'function passes(){const sequence=[];let selected;const encoder={beginComputePass:()=>({setBindGroup(){},setPipeline(x){selected=x},dispatchWorkgroups(n){sequence.push([selected,n])}})};const computeBG=null;'+Object.entries(names).map(([k,v])=>'const '+k+'='+JSON.stringify(v)+';').join('')+'\n'+dispatch+'\nreturn sequence;}\n'+
 'return {eco,state,buffers,params,passes,surface};}\n';
await mkdir(out,{recursive:true});
await writeFile(out+'/fixture.js',f);

await copyFile('experiments/arena-webgl-render-r117/renderer.js',out+'/renderer.js');
await writeFile(out+'/index.html','<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ALife renderer differential</title><canvas id="gl" width="640" height="480"></canvas><script type="module">window.fixture=await import("./fixture.js");window.renderer=await import("./renderer.js");</script>');
