import {worlds} from './catalog.mjs';
// Reviewed compile-time registry. Untrusted profile JSON never names import URLs.
const loaders=Object.freeze({'earth-basic':()=>import('./earth-basic.mjs')});
const allowedBackends=['webgpu','cpu-wasm-webgl2'];
const fail=(reason)=>({state:'unavailable',reason});
const validInt=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function worldAdmission(id,runtime){
 const w=worlds.find(x=>x.id===id);
 if(!w)return fail('Unknown world');
 if(w.status!=='pilot')return fail('Required physics not implemented or qualified');
 if(!runtime||!allowedBackends.includes(runtime.backend)||runtime.verified!==true)return fail('No verified compatible backend');
 const capabilities=new Set(Array.isArray(runtime.models)?runtime.models:[]);
 const missing=w.requires.filter(x=>!capabilities.has(x));
 if(missing.length)return fail('Missing '+missing.join(', '));
 if(w.models.some(m=>!Object.hasOwn(loaders,m)))return fail('Missing reviewed module');
 if(!validInt(runtime.maxFields,0,1024)||runtime.maxFields<w.cost.fields)return fail('Insufficient field budget');
 return {state:'eligible',world:id,modules:[...w.models]};
}
export function projectWorlds(runtime,{research=false}={}){
 return worlds.map(w=>({id:w.id,title:w.title,kind:w.kind,evidence:w.evidence,notes:w.notes,admission:worldAdmission(w.id,runtime)})).filter(w=>research||w.admission.state==='eligible');
}
export function createRegistry(runtime,{load=loaders}={}){
 const frozen=structuredClone(runtime),cache=new Map();
 return Object.freeze({
  catalog:opts=>projectWorlds(frozen,opts),
  async prepare(id){
   const decision=worldAdmission(id,frozen);if(decision.state!=='eligible')throw Error(decision.reason);
   const modules=[];
   for(const key of decision.modules){
    if(!cache.has(key)){const p=Promise.resolve().then(()=>load[key]()).then(m=>{if(m.id!==key||m.version!==1||typeof m.createWorld!=='function')throw Error('Module contract mismatch');return m;});cache.set(key,p);p.catch(()=>{if(cache.get(key)===p)cache.delete(key);});}
    modules.push(await cache.get(key));
   }
   // Preparation is side-effect free; a separate host transaction commits a reset.
   return structuredClone({schema:1,world:id,backend:frozen.backend,configuration:modules[0].createWorld(id),moduleVersions:modules.map(m=>[m.id,m.version])});
  }
 });
}
