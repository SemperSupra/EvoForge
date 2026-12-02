// Compatibility backend for the same Arena shell and controls.
import {createWebGLRenderer} from './webgl-renderer.js';
import {makeBuffers,packSim,packCamera,passSequence,publishSample} from './arena-host-contract.js';
export async function initCPUWebGL(host){
 const {graphics,state,experience,arenaProfile,telemetry,initialTelemetry,clearTelemetryPresentation,resetInterventions,buildEcosystem,stepInterventions,seededRandom,triggerSurprise,paintInterventions,failArena,updateGraphics,publishRoster,stopThermal}=host;
 const canvas=document.getElementById('canvas'),badge=document.getElementById('backend-badge');
 let renderer,worker,disposed=false,pending=null,sequence=0,eco,snapshot,resetPending=true,bloomPending=false;
 let lastTime=performance.now(),nextAt=lastTime,smoothed=16.6,lastSample=0,refresh=true,slowMs=0,pausedRedraws=0,lastPresentedTick=-1,lastPresentedAt=0,computeSubmissions=0;
 const error=e=>{if(!disposed&&!host.stopped)failArena(e?.message||String(e),'cpu-wasm-webgl2');};
 function dispose(){
  if(disposed)return;disposed=true;
  if(pending){clearTimeout(pending.timer);pending.reject(Error('backend disposed'));pending=null;}
  worker?.terminate();renderer?.dispose();window.removeEventListener('resize',resize);
 }
 host.disposeBackendRef=dispose;
 function invoke(kind,fields={},transfer=[]){
  if(disposed||pending)return Promise.reject(Error('Worker command not admitted'));
  const id=++sequence;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending=null;reject(Error('WASM worker deadline exceeded'));},20000);
   pending={id,resolve,reject,timer};
   worker.postMessage({id,kind,...fields},transfer);
  });
 }
 function resize(){
  if(disposed)return;const cap=renderer?.limits.maxTextureSize||4096,dpr=Math.min(devicePixelRatio,state.renderDpr);
  canvas.width=Math.max(1,Math.min(cap,Math.floor(innerWidth*dpr)));canvas.height=Math.max(1,Math.min(cap,Math.floor(innerHeight*dpr)));host.viewDirty=true;
 }
 function requestReset(){
  host.resetEpoch++;state.simTick=0;host.randomState=state.seed||0x6d2b79f5;state.blastPower=0;resetInterventions();
  telemetry.history=[];telemetry.latest=structuredClone(initialTelemetry);clearTelemetryPresentation();host.audioPrevious=null;
  resetPending=true;bloomPending=false;host.viewDirty=true;experience.phase='resetting';
 }
 function requestBloom(){bloomPending=true;host.viewDirty=true;}
 host.resetFnRef=requestReset;host.floraResetFnRef=requestBloom;
 document.getElementById('btn-respawn').addEventListener('click',requestReset);
 function budget(hz,dpr){state.targetHz=hz;state.renderDpr=dpr;resize();document.getElementById('budget-status').textContent=state.deviceProfile+' · '+hz+' Hz target · '+dpr.toFixed(2)+' DPR cap';}
 document.getElementById('performance-mode').addEventListener('change',e=>{state.performanceMode=e.target.value;slowMs=0;if(state.performanceMode==='reduced')budget(Math.min(24,arenaProfile.hz),Math.min(.75,arenaProfile.dpr));else budget(arenaProfile.hz,arenaProfile.dpr);});
 async function reset(){
  resetPending=false;const epoch=host.resetEpoch;eco=buildEcosystem();
  const buffers=makeBuffers(eco);const data=await invoke('reset',{epoch,activeNodes:eco.activeNodes,totalCreatures:eco.totalCreatures,buffers},Object.values(buffers).map(b=>b instanceof ArrayBuffer?b:b.buffer));
  if(disposed||host.stopped||epoch!==host.resetEpoch)return false;
  snapshot=data;publishRoster(new Uint32Array(data.creatures),data.totalCreatures,new Float32Array(data.nodes),new Float32Array(data.genomes),data.tick===0?null:data.tick);lastSample=0;refresh=true;experience.phase=host.paused?'paused':'running';graphics.activeBackend='cpu-wasm-webgl2';graphics.webgl2.arenaStatus='running';updateGraphics();badge.textContent='WASM / WEBGL2';document.getElementById('btn-pause').disabled=false;
  return true;
 }
 function render(){
  if(!snapshot)return;
  const {camBuf,eye,lens,viewProj}=packCamera(host,eco,canvas);
  renderer.draw(camBuf,snapshot,{pitch:state.camPitch,family:state.arenaFamily,refresh,cameraDetailLow:state.deviceProfile==='observe-lite',present:host.paused});
  refresh=false;paintInterventions(viewProj,canvas.width,canvas.height);
  host.lastSubmittedCamera={eye:eye.slice(),yaw:state.camYaw,pitch:state.camPitch,aspect:lens.aspect,width:canvas.width,height:canvas.height,cssWidth:canvas.clientWidth||innerWidth||canvas.width,cssHeight:canvas.clientHeight||innerHeight||canvas.height,revision:state.viewRevision+1};
  state.viewRevision++;lastPresentedTick=state.simTick;lastPresentedAt=performance.now();canvas.dataset.presentedTick=String(lastPresentedTick);
 }
 host.gpuStage='compatibility renderer initialization';
 renderer=createWebGLRenderer(canvas,message=>error(new Error(message)));
 resize();window.addEventListener('resize',resize);
 host.gpuStage='WASM worker initialization';
 worker=new Worker(new URL('./arena-wasm-worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data:m})=>{if(!pending||m.id!==pending.id){error(new Error('Unexpected worker response'));return;}const p=pending;pending=null;clearTimeout(p.timer);if(m.error)p.reject(Error(m.error));else p.resolve(m.result);};
 worker.onerror=e=>error(new Error(e.message||'WASM worker error'));
 requestReset();
 if(await reset())render();if(disposed||host.stopped)return;
 host.gpuStage='runtime';
 async function frame(now){
  if(disposed||host.stopped)return;
  try{
   if(resetPending){if(await reset())render();nextAt=now;lastTime=now;requestAnimationFrame(frame);return;}
   const period=1000/state.targetHz;
   if(document.hidden){stopThermal();lastTime=now;nextAt=now+period;requestAnimationFrame(frame);return;}
   const stepping=!host.paused&&now>=nextAt-1;
   // A single paused draw can leave a stale composited WebGL frame on some browsers.
   // Complete a bounded presentation burst on view edits, never additional sim ticks.
   if(host.paused&&host.viewDirty)pausedRedraws=3;
   if(!host.paused)pausedRedraws=0;
   if(!stepping&&!host.viewDirty&&!bloomPending&&pausedRedraws===0){requestAnimationFrame(frame);return;}
   const start=performance.now(),epoch=host.resetEpoch,forcePresent=host.viewDirty||bloomPending||host.paused;
   host.viewDirty=false;
   if(stepping){
    const dt=Math.max(1,now-lastTime);lastTime=now;smoothed=smoothed*.9+dt*.1;nextAt=Math.max(nextAt+period,now+1);
    state.simTick++;state.blastPower=0;stepInterventions();
    if(state.autoSurprises&&state.simTick%480===0){const pool=['bloom','drought','meteor','heatwave','lowg'];triggerSurprise(pool[Math.floor(seededRandom()*pool.length)]);}
   }else{lastTime=now;nextAt=now+period;}
   if(bloomPending){bloomPending=false;const b=await invoke('bloom',{epoch});if(epoch!==host.resetEpoch||disposed){if(!disposed)requestAnimationFrame(frame);return;}snapshot=b;refresh=true;}
   if(stepping){
    const params=packSim(host,eco),passes=passSequence(host,eco),data=await invoke('step',{epoch,params,passes},[params]);
    if(epoch!==host.resetEpoch||disposed){if(!disposed)requestAnimationFrame(frame);return;}
    snapshot=data;refresh=true;computeSubmissions++;canvas.dataset.computeSubmissions=String(computeSubmissions);
    if(data.tick!==state.simTick)throw Error('Simulation tick drift');
    if(data.tick%15===0&&lastSample!==data.tick){lastSample=data.tick;publishRoster(new Uint32Array(data.creatures),data.totalCreatures,new Float32Array(data.nodes),new Float32Array(data.genomes),data.tick===0?null:data.tick);publishSample(host,new Uint32Array(data.stats),data.tick,smoothed);}
    document.getElementById('perf-line').textContent=eco.activeNodes.toLocaleString()+' Nodes | '+Math.round(1000/smoothed)+' ticks/s · '+state.deviceProfile+' / '+state.targetHz+' Hz · WASM '+data.computeMs.toFixed(1)+' ms';
    document.getElementById('env-telemetry').textContent='T_amb: '+state.ambientTemp.toFixed(0)+'°C | g: '+state.gravityScale.toFixed(2)+'G';
   }
   if(state.deviceProfile==='observe-lite'||forcePresent||host.viewDirty||!stepping||state.simTick-lastPresentedTick>=4||performance.now()-lastPresentedAt>=250)render();
   if(host.paused&&pausedRedraws>0)pausedRedraws--;
   if(stepping&&state.performanceMode==='auto'&&arenaProfile.name!=='smoke'){
    const cost=performance.now()-start;
    slowMs=cost>period*.9?slowMs+Math.min(cost,500):Math.max(0,slowMs-2*Math.min(cost,500));
    const dpr=Math.min(devicePixelRatio,state.renderDpr);
    if(slowMs>=2000&&dpr>.75){slowMs=0;budget(state.targetHz,Math.max(.75,dpr-(cost>period*2?.5:.25)));}
   }
   if(!disposed&&!host.stopped)requestAnimationFrame(frame);
  }catch(e){error(e);}
 }
 requestAnimationFrame(frame);
}
