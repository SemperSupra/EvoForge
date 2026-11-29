const el=id=>document.getElementById(id);
let worker=null,renderer=null,timer=null,epoch=0,last=null;
const status={phase:'not-started',activeBackend:null,tick:0,sampled:false,receipt:null};
window.__CPU_REFERENCE__=Object.freeze({getState:()=>structuredClone(status)});
function show(s){el('status').textContent=s;}
function buttons(busy){
 el('start').disabled=!!worker;el('step').disabled=busy||!worker||status.phase!=='ready'||status.tick>=3;
 el('impact').disabled=el('step').disabled||status.tick!==0;el('stop').disabled=!worker;
}
function stop(reason='Stopped',failure=false){
 clearTimeout(timer);epoch++;worker?.terminate();worker=null;renderer?.dispose();renderer=null;
 status.phase=failure?'error':'stopped';status.activeBackend=null;status.error=failure?reason:null;
 buttons(false);show(reason);
}
function deadline(){clearTimeout(timer);timer=setTimeout(()=>stop('Bounded worker deadline exceeded',true),120000);}
async function start(){
 if(worker||status.phase==='initializing')return;
 status.phase='initializing';status.tick=0;status.sampled=false;status.receipt=null;status.error=null;el('start').disabled=true;show('Checking WebGL2 rendering…');
 try{
  const seed=Number(el('seed').value),family=Number(el('family').value);
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid seed');
  const {createRenderer}=await import('./webgl.js');
  renderer=createRenderer(el('view'),()=>stop('WebGL2 context lost',true));
  status.graphics=renderer.probe();
  if(!status.graphics.verified)throw Error('WebGL2 render/readback failed');
  const id=++epoch;worker=new Worker('./worker.js',{type:'module'});
  deadline();buttons(true);
  worker.onerror=e=>{if(id===epoch)stop(e.message||'Worker failed',true);};
  worker.onmessage=({data:m})=>{
   if(id!==epoch)return;
   if(m.type==='progress'){show('Executing '+m.entry+' · tick '+m.tick);return;}
   clearTimeout(timer);
   if(m.type==='error'){stop(m.message,true);return;}
   if(m.type==='ready'||m.type==='sample'){
    try{
     last=m.snapshot;const render=renderer.render(last);
     status.phase='ready';status.activeBackend='cpu-wgsl-webgl2';status.tick=last.tick;status.sampled=last.sampled;
     status.receipt={metadata:last.metadata,tick:last.tick,sampled:last.sampled,activeNodes:last.activeNodes,totalCreatures:last.totalCreatures,stats:last.sampled?last.stats:null,passes:last.passes,render};
     el('report').textContent=JSON.stringify(status.receipt,null,2);show(last.sampled?'Measured tick '+last.tick:'Seeded state; no computed telemetry yet');buttons(false);
    }catch(error){stop(String(error),true);}
   }
  };
  worker.postMessage({type:'init',seed,family});
 }catch(error){stop(String(error),true);}
}
function step(impact=false){if(!worker||status.phase!=='ready'||status.tick>=3)return;status.phase='stepping';buttons(true);deadline();worker.postMessage({type:'step',impact});}
el('start').onclick=()=>void start();el('step').onclick=()=>step();el('impact').onclick=()=>step(true);el('stop').onclick=()=>stop();window.addEventListener('pagehide',()=>stop());
buttons(false);
