// Serial compiled Arena worker. No WebGPU API or GL context is used here.
import {entries} from './compiled-contract.js';
let module=null,activeNodes=0,totalCreatures=0,epoch=-1,tick=0;
const byteSizes=[1584,7200*48*3,16384*4,7200*8,512*128,512*32,16384*4,16384*4*5,192];
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const bytes=v=>v instanceof ArrayBuffer?new Uint8Array(v):new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
function put(id,data){const src=bytes(data),address=module._arena_buffer(id);check(module._arena_size(id)===byteSizes[id]&&src.length===byteSizes[id],'storage ABI '+id);module.HEAPU8.set(src,address);}
function take(id,n=byteSizes[id]){const a=module._arena_buffer(id);return module.HEAPU8.slice(a,a+n).buffer;}
function snapshot(){
 const result={epoch,tick,activeNodes,totalCreatures,nodes:take(1,activeNodes*48),genomes:take(4,totalCreatures*128),creatures:take(5,totalCreatures*32),flora:take(6),scents:take(7),stats:take(8)};
 const transfer=['nodes','genomes','creatures','flora','scents','stats'].map(k=>result[k]);
 return {result,transfer};
}
function validate(result){
 const n=new Float32Array(result.nodes),c=new Uint32Array(result.creatures),flora=new Uint32Array(result.flora),stats=new Uint32Array(result.stats);
 let energy=0,plants=0,soft=0,counts=Array(6).fill(0);
 for(let k=0;k<n.length;k+=12){check([n[k],n[k+1],n[k+2],n[k+3],n[k+7]].every(Number.isFinite),'nonfinite node '+k/12);if(n[k+7]===6)soft+=Math.trunc(Math.fround(Math.max(0,n[k+3])*650));}
 for(let k=0;k<c.length;k+=8){const e=c[k],sp=c[k+1];check(e<=100000&&sp<6,'creature invariant');if(e>0){counts[sp]++;energy+=e;}}
 for(const f of flora){check(f<=1000,'flora invariant');plants+=f;}
 check(counts.every((v,i)=>v===stats[i])&&plants===stats[12]&&energy===stats[13]&&soft===stats[14],'independent telemetry reduction mismatch');
}
async function command(m){
 if(m.kind==='reset'){
  if(!module){const {default:load}=await import('./compiled.js');module=await load();check(module._arena_control()===1,'atomic control failed');}
  check(Number.isSafeInteger(m.epoch)&&m.epoch>epoch,'stale reset');
  check(Number.isInteger(m.activeNodes)&&m.activeNodes>0&&m.activeNodes<=7200&&Number.isInteger(m.totalCreatures)&&m.totalCreatures>0&&m.totalCreatures<=512,'population bounds');
  for(let id=0;id<byteSizes.length;id++)put(id,m.buffers[id]);
  epoch=m.epoch;tick=0;activeNodes=m.activeNodes;totalCreatures=m.totalCreatures;return snapshot();
 }
 check(module&&m.epoch===epoch,'stale worker epoch');
 if(m.kind==='bloom'){const f=new Uint32Array(16384);f.fill(950);put(6,f);return snapshot();}
 if(m.kind==='step'){
  const u=new Uint32Array(m.params);
  check(u.length===396&&u[0]===activeNodes&&u[1]===totalCreatures&&u[4]===tick+1,'invalid tick or uniform');
  put(0,m.params);
  const start=performance.now();
  for(const [entry,groups] of m.passes){
   const id=entries.findIndex(e=>e.entry===entry);check(id>=0&&Number.isInteger(groups)&&groups>=1&&groups<=256,'invalid dispatch');
   check(module._arena_dispatch(id,groups)===1,'dispatch refused '+entry);
  }
  tick++;const computeMs=performance.now()-start;
  const receipt=snapshot();if(tick%15===0||tick===1)validate(receipt.result);
  receipt.result.computeMs=computeMs;return receipt;
 }
 throw Error('Unknown Arena worker command');
}
let busy=false;
self.onmessage=async({data:m})=>{
 if(busy){self.postMessage({id:m.id,error:'overlapping worker command'});return;}
 busy=true;
 try{const {result,transfer}=await command(m);self.postMessage({id:m.id,result},transfer);}
 catch(e){self.postMessage({id:m.id,error:String(e.message||e).slice(0,4000)});}
 finally{busy=false;}
};
