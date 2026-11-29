import {createFixture,metadata} from './fixture.js';
import {entries,compiledMetadata} from './compiled-contract.js';
let fixture,mod,tick=0,failed=false;
function check(c,m){if(!c)throw Error(m);}
function bytes(v){return v instanceof ArrayBuffer?new Uint8Array(v):new Uint8Array(v.buffer,v.byteOffset,v.byteLength);}
function write(id,data){const b=bytes(data);check(mod._arena_size(id)===b.length,'binding size '+id+' '+b.length+' / '+mod._arena_size(id));mod.HEAPU8.set(b,mod._arena_buffer(id));}
function readAll(){for(const [id,v] of Object.entries(fixture.buffers)){const b=bytes(v);b.set(mod.HEAPU8.subarray(mod._arena_buffer(Number(id)),mod._arena_buffer(Number(id))+b.length));}}
function snapshot(sampled,passes=[]){
 const {eco,buffers,state}=fixture;
 return {metadata:{...metadata,compiledMetadata},tick,sampled,passes,activeNodes:eco.activeNodes,totalCreatures:eco.totalCreatures,state:{...state},nodes:new Float32Array(buffers[1],0,eco.activeNodes*12).slice(),creatures:new Uint32Array(buffers[5]).slice(0,eco.totalCreatures*8),flora:buffers[6].slice(),scents:buffers[7].slice(),stats:Array.from(buffers[8]),warnings:[]};
}
function validate(){
 const {eco,buffers}=fixture,n=new Float32Array(buffers[1]),c=new Uint32Array(buffers[5]),stats=buffers[8];let total=0,flora=0,soft=0,counts=Array(6).fill(0);
 for(let i=0;i<eco.activeNodes;i++){const k=i*12;check([n[k],n[k+1],n[k+2],n[k+3],n[k+7]].every(Number.isFinite),'nonfinite node '+i);if(n[k+7]===6)soft+=Math.trunc(Math.fround(Math.max(0,n[k+3])*650));}
 for(let i=0;i<eco.totalCreatures;i++){const e=c[i*8],sp=c[i*8+1];check(e<=100000&&sp<6,'invalid creature');if(e>0){counts[sp]++;total+=e;}}
 for(const f of buffers[6]){check(f<=1000,'flora bound');flora+=f;}
 check(counts.every((v,i)=>stats[i]===v),'population reduction mismatch');
 check(stats[12]===flora&&stats[13]===total&&stats[14]===soft,'energy reduction mismatch');
}
self.onmessage=async({data:m})=>{
 try{
  if(failed)throw Error('Worker failed; restart required');
  if(m.type==='init'){
   check(!fixture,'Already initialized');
   const {default:load}=await import('./compiled.js');mod=await load();
   check(mod._arena_control()===1,'serial atomic compare-exchange control');
   fixture=createFixture(m.seed,m.family);
   for(const [id,v] of Object.entries(fixture.buffers))write(Number(id),v);
   write(0,fixture.params(0));self.postMessage({type:'ready',snapshot:snapshot(false)});
  }else if(m.type==='step'){
   check(fixture&&tick<3,'bounded reference workload exhausted');
   const next=tick+1;write(0,fixture.params(next,m.impact===true));const passes=[];
   for(const [entry,groups] of fixture.passes()){
    const id=entries.findIndex(e=>e.entry===entry);check(id>=0,'entry absent '+entry);
    self.postMessage({type:'progress',entry,groups,tick:next});const start=performance.now();
    check(mod._arena_dispatch(id,groups)===1,'dispatch refused '+entry);passes.push({entry,groups,ms:performance.now()-start});
   }
   readAll();validate();tick=next;self.postMessage({type:'sample',snapshot:snapshot(true,passes)});
  }else throw Error('Unknown command');
 }catch(e){failed=true;self.postMessage({type:'error',message:String(e.message||e)+'\n'+String(e.stack||'').slice(0,3000),tick});}
};
