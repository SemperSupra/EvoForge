import { createFixture,WGSL_COMPUTE,metadata } from './fixture.js';
let fixture,exec,bind,tick=0,failed=false;
const note=[];
const error=console.error.bind(console);
console.error=(...args)=>{note.push(args.map(x=>String(x).slice(0,512)).join(' '));error(...args);};
function check(condition,message){if(!condition)throw Error(message);}
function snapshot(sampled,passes=[]){
 const {eco,buffers,state}=fixture,n=new Float32Array(buffers[1],0,eco.activeNodes*12),c=new Uint32Array(buffers[5]),stats=buffers[8];
 const nodes=n.slice(),creatures=c.slice(0,eco.totalCreatures*8),flora=buffers[6].slice(),scents=buffers[7].slice();
 return {metadata,tick,sampled,passes,activeNodes:eco.activeNodes,totalCreatures:eco.totalCreatures,state:{...state},nodes,creatures,flora,scents,stats:Array.from(stats),warnings:note.slice()};
}
function validate(){
 const {eco,buffers}=fixture,n=new Float32Array(buffers[1]),c=new Uint32Array(buffers[5]),stats=buffers[8];
 let total=0,flora=0,carcass=0,counts=Array(6).fill(0);
 for(let i=0;i<eco.activeNodes;i++){const k=i*12;check([n[k],n[k+1],n[k+2],n[k+3],n[k+7]].every(Number.isFinite),'nonfinite node '+i);if(n[k+7]===6)carcass+=Math.trunc(Math.max(0,n[k+3])*650);}
 for(let i=0;i<eco.totalCreatures;i++){const e=c[i*8],species=c[i*8+1];check(e<=100000&&species<6,'invalid creature '+i);if(e>0){counts[species]++;total+=e;}}
 for(const f of buffers[6]){check(f<=1000,'flora bound');flora+=f;}
 check(counts.every((v,i)=>stats[i]===v),'population reduction mismatch '+counts+' / '+Array.from(stats.slice(0,6)));
 check(stats[12]===flora&&stats[13]===total,'energy reduction mismatch');
 // The shader explicitly performs f32 multiplication before integer conversion.
 const soft=Array.from({length:eco.activeNodes},(_,i)=>i*12).reduce((a,k)=>a+(n[k+7]===6?Math.trunc(Math.fround(Math.max(0,n[k+3])*650)):0),0);
 check(stats[14]===soft,'carcass reduction mismatch');
 check(!note.length,'interpreter emitted errors '+note.slice(0,3).join('; '));
}
self.onmessage=async({data:m})=>{
 try{
  if(failed)throw Error('Worker failed; restart required');
  if(m.type==='init'){
   if(fixture)throw Error('Already initialized');
   const {WgslExec,WgslParser}=await import('./vendor/wgsl_reflect.module.js');
   const control=new Uint32Array([9,0]);
   const small=new WgslExec(WgslParser.Parse('@group(0) @binding(0) var<storage, read_write> a: array<atomic<u32>>; @compute @workgroup_size(1) fn main(){ let old=atomicCompareExchangeWeak(&a[0],9u,4u); if(old.exchanged){atomicAdd(&a[1],old.old_value);} }'));
   small.dispatchWorkgroups('main',1,{0:{0:control}});
   check(control[0]===4&&control[1]===9,'atomic compare exchange control failed '+Array.from(control));
   fixture=createFixture(m.seed,m.family);
   exec=new WgslExec(WgslParser.Parse(WGSL_COMPUTE));
   bind={0:{...fixture.buffers,0:{uniform:fixture.params(0)}}};
   self.postMessage({type:'ready',snapshot:snapshot(false)});
  }else if(m.type==='step'){
   check(fixture&&tick<3,'bounded reference workload exhausted');
   const next=tick+1;bind[0][0]={uniform:fixture.params(next,m.impact===true)};
   const passes=[];
   for(const [entry,groups] of fixture.passes()){
    self.postMessage({type:'progress',entry,groups,tick:next});
    const start=performance.now();
    exec.dispatchWorkgroups(entry,groups,bind);
    passes.push({entry,groups,ms:performance.now()-start});
    check(!note.length,'interpreter error after '+entry+': '+note.slice(0,3).join('; '));
   }
   validate();tick=next;
   self.postMessage({type:'sample',snapshot:snapshot(true,passes)});
  }else throw Error('Unknown command');
 }catch(e){failed=true;self.postMessage({type:'error',message:String(e.stack||e).slice(0,4000),warnings:note.slice(0,10),tick});}
};
