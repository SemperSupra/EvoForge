// Build reviewed data-only organism modules from the exact source. No arbitrary
// import targets, downloaded code or claims that kernels are individually split.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {flora} from './scenes.mjs';
const path='public/experiences/alife/index.html',out='meta-build/organisms';
const blob=execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim();
assert.equal(blob,'29bce02ed5bca5ff18e4135212c591cb4f3c2519','R155 source-reviewed visual-only Arena; numerical compiler must still match frozen WASM');
const html=await readFile(path,'utf8');
const readArray=name=>{const i=html.indexOf('const '+name+' = ['),end=html.indexOf('];',i);assert.ok(i>=0&&end>i,name);return Function('return '+html.slice(i+('const '+name+' = ').length,end+1))();};
const names=readArray('SPECIES_NAMES'),diet=readArray('baseDiets'),affinity=readArray('baseAffinities'),traits=readArray('baseTraits'),physio=readArray('basePhysio'),tuning=readArray('speciesConfig');
const ids=['swarm-worm','bramble-urchin','wall-centipede','slime-amoeba','mimic-angler','lantern-jelly'],nodes=[10,13,14,14,9,12];
const rows=[];
await mkdir(out,{recursive:true});
for(let i=0;i<ids.length;i++){
 const id=ids[i],def={schema:1,id,kind:'fauna',engine:'arena-r122',slot:i,title:names[i],nodes:nodes[i],genome:{diet:diet[i],affinity:affinity[i],traits:traits[i],physio:physio[i]},tuning:tuning[i],sourceBlob:blob};
 const code='export default Object.freeze('+JSON.stringify(def)+');\n';
 await writeFile(out+'/'+id+'.mjs',code);
 rows.push({id,title:def.title,kind:'fauna',slot:i,nodes:nodes[i],model:'legacy-archetype',sha256:createHash('sha256').update(code).digest('hex')});
}
for(const f of flora){
 const id='flora-'+f.id,def={schema:1,id,kind:'flora',engine:'arena-r122',model:f.model,initialDensity:f.initialDensity,sourceBlob:blob};
 const code='export default Object.freeze('+JSON.stringify(def)+');\n';
 await writeFile(out+'/'+id+'.mjs',code);rows.push({id,title:f.id+' resource regime',kind:'flora',model:f.model,sha256:createHash('sha256').update(code).digest('hex')});
}
await writeFile(out+'/catalog.mjs','export const organisms=Object.freeze('+JSON.stringify(rows)+');\n');
await writeFile(out+'/registry.mjs',[
 'import {organisms} from "./catalog.mjs";',
 'const loaders=Object.freeze({'+rows.map(r=>JSON.stringify(r.id)+':()=>import("./'+r.id+'.mjs")').join(',')+'});',
 'export function createRegistry(runtime){',
 ' const cache=new Map(),caps=structuredClone(runtime);',
 ' const supported=()=>caps.verified===true&&["webgpu","cpu-wasm-webgl2","headless-wasm"].includes(caps.backend)&&caps.engine==="arena-r122";',
 ' function catalog(){return supported()?structuredClone(organisms):[];}',
 ' async function prepare({fauna,flora}){',
 '  if(!supported())throw Error("Unsupported runtime");',
 '  if(!Array.isArray(fauna)||fauna.length<1||fauna.length>6)throw Error("Invalid fauna selection");',
 '  const seen=new Set();let nodes=0,count=0;',
 '  for(const f of fauna){const row=organisms.find(x=>x.id===f.id&&x.kind==="fauna");if(!row||seen.has(f.id)||!Number.isSafeInteger(f.count)||f.count<1||f.count>512)throw Error("Invalid fauna selection");seen.add(f.id);count+=f.count;nodes+=row.nodes*f.count;}',
 '  const plant=organisms.find(x=>x.kind==="flora"&&x.id===flora);if(!plant)throw Error("Invalid flora resource regime");',
 '  if(count>caps.maxCreatures||nodes>caps.maxNodes)throw Error("Resource budget exceeded");',
 '  async function get(id){if(!cache.has(id)){const p=loaders[id]().then(m=>{if(m.default.schema!==1||m.default.id!==id||m.default.engine!==caps.engine)throw Error("Organism contract mismatch");return m.default;});cache.set(id,p);p.catch(()=>{if(cache.get(id)===p)cache.delete(id);});}return cache.get(id);}',
 '  const loaded=await Promise.all([...fauna.map(f=>f.id),flora].map(get));',
 '  return structuredClone({schema:1,engine:caps.engine,count,nodes,fauna:fauna.map((f,i)=>({count:f.count,definition:loaded[i]})),flora:loaded.at(-1)});',
 ' }return Object.freeze({catalog,prepare});',
 '}'
].join('\n'));
await writeFile(out+'/catalog.json',JSON.stringify({schema:1,engine:'arena-r122',sourceBlob:blob,organisms:rows},null,2));
console.log('ORGANISM_CATALOG '+JSON.stringify({blob,entries:rows.length,source:'canonical definitions; all biological kernels remain in shared engine'}));
