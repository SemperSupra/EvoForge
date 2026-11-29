// Benchmark-only projection of R119. Never use this source for a release.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const path='public/experiences/alife/index.html';
assert.equal(execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim(),'9c2b281e96d9a9b083f22bc85165b3aa5bb0fff0');
let s=await readFile(path,'utf8');
const original=s;
function replace(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b);}
replace(" const w=window.innerWidth||1440,small=launchQuery.get('profile')==='smoke',touch=mobileBudget;"," const w=window.innerWidth||1440,small=launchQuery.get('profile')==='smoke',touch=mobileBudget;\n if(launchQuery.get('profile')==='capacity'){\n  const counts=(launchQuery.get('counts')||'').split(',').map(Number),radius=Number(launchQuery.get('radius')),reserve=Number(launchQuery.get('reserve')),hz=Number(launchQuery.get('hz')||60),dpr=Number(launchQuery.get('dpr')||1);\n  const total=counts.reduce((a,b)=>a+b,0);\n  if(counts.length!==6||!counts.every(x=>Number.isInteger(x)&&x>=0&&x<=512)||!Number.isInteger(reserve)||reserve<0||total<1||total+reserve>512||!Number.isFinite(radius)||radius<6.5||radius>80||![24,60].includes(hz)||![1,2].includes(dpr))throw Error('Rejected capacity fixture');\n  return {name:'capacity',counts,radius,reserve,hz,dpr};\n }");
replace("performanceMode:'auto', panel:mobileBudget","performanceMode:arenaProfile.name==='capacity'?'fixed':'auto', panel:mobileBudget");
replace("  getWorldControls: () => controlSnapshot(),","  getWorldControls: () => controlSnapshot(),\n  getCapacityFixture: () => {const eco=buildEcosystem();return structuredClone({profile:arenaProfile,epoch:resetEpoch,limits:{nodes:MAX_NODES,creatures:MAX_CREATURES,hash:HASH_BUCKETS,grid:GRID_DIM},canvas:{width:canvasEl.width,height:canvasEl.height},configuredNodes:eco.activeNodes,configuredSlots:eco.totalCreatures});},");
replace("if(!['play','observe'].includes(mode)||!finite(radius)||radius<4||radius>20)throw Error('world configuration');","if(!['play','observe'].includes(mode)||!finite(radius)||radius<4||radius>(arenaProfile.name==='capacity'?80:20))throw Error('world configuration');");
const shader=x=>x.match(/const WGSL_(?:CRATERS|COMPUTE|RENDER)\s*=\s*\/\* wgsl \*\/\x60[\s\S]*?\x60;/g);
assert.equal(shader(s).length,3);assert.deepEqual(shader(s),shader(original));
await writeFile(path,s);
console.log('CAPACITY_PROFILE_PROJECTION benchmark-only; exact R119 kernels unchanged');
