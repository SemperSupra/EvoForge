import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='arena-capacity-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve(),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const rows=[];let browser;
const cases=[
 {id:'smoke',counts:[6,2,2,2,2,2],reserve:12,radius:9.5},
 {id:'phone',counts:[12,4,4,4,4,4],reserve:12,radius:8},
 {id:'desktop',counts:[50,23,22,19,16,14],reserve:36,radius:17},
 {id:'mixed-256',counts:[38,38,38,38,36,36],reserve:32,radius:20},
 {id:'mixed-512',counts:[75,75,75,75,74,74],reserve:64,radius:20},
 {id:'dense-512',counts:[75,75,75,75,74,74],reserve:64,radius:8},
 {id:'large-radius-512',counts:[75,75,75,75,74,74],reserve:64,radius:40},
 {id:'node-ceiling',counts:[0,0,512,0,0,0],reserve:0,radius:20},
 {id:'pixel-load-desktop',counts:[50,23,22,19,16,14],reserve:36,radius:17,viewport:{width:1280,height:720},dpr:2},
 {id:'phone-24hz',counts:[12,4,4,4,4,4],reserve:12,radius:8,hz:24}
];
const weights=[10,13,14,14,9,12];
try{
 browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const fixture of cases){
  const viewport=fixture.viewport||{width:390,height:844};
  const context=await browser.newContext({viewport,deviceScaleFactor:fixture.dpr||1,hasTouch:true,serviceWorkers:'block'});
  const errors=[],requests=[];let page;
  const row={id:fixture.id,lane,fixture,status:'NOT_EXECUTED'};
  try{
   page=await context.newPage();
   if(native)await configureNativeInput(context,page,true,'capacity-'+fixture.id);
   await page.addInitScript(native=>{
    window.capacityAdapter=null;window.capacityGPUCalls=0;
    if(!native){
     Object.defineProperty(navigator,'gpu',{configurable:true,value:{async requestAdapter(){window.capacityGPUCalls++;throw Error('Forced WebGL2 must not request WebGPU');}}});
    }else if(navigator.gpu){
     const orig=navigator.gpu.requestAdapter.bind(navigator.gpu);
     navigator.gpu.requestAdapter=async options=>{window.capacityGPUCalls++;const a=await orig(options);if(a)window.capacityAdapter={vendor:a.info?.vendor??null,fallback:a.info?.isFallbackAdapter??null,limits:{storage:a.limits.maxStorageBufferBindingSize,maxBuffer:a.limits.maxBufferSize}};return a;};
    }
   },native);
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>requests.push(new URL(r.url()).pathname));
   const q=new URLSearchParams({mode:'play',profile:'capacity',backend:native?'webgpu':'webgl2',seed:'42',counts:fixture.counts.join(','),reserve:String(fixture.reserve),radius:String(fixture.radius),hz:String(fixture.hz||60),dpr:String(fixture.dpr||1)});
   const started=Date.now();await page.goto(base+'experiences/alife/index.html?'+q);
   await page.locator('#mobile-start').waitFor({state:'visible'});
   await page.locator('#mobile-check-graphics').click();
   await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
   assert.equal(await page.locator('#mobile-start-button').isEnabled(),true);
   await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>=30;},null,{timeout:60000});
   const info=await page.evaluate(()=>({s:window.__ARENA_RPC__.getState(),g:window.__ARENA_RPC__.getCapabilities(),fixture:window.__ARENA_RPC__.getCapacityFixture(),adapter:window.capacityAdapter,gpuCalls:window.capacityGPUCalls}));
   assert.equal(info.s.phase,'running',info.s.error);assert.equal(info.g.activeBackend,native?'webgpu':'cpu-wasm-webgl2');
   if(native){assert.equal(info.adapter?.vendor,'apple');assert.equal(info.adapter?.fallback,false);}
   else assert.equal(info.gpuCalls,0);
   assert.equal(info.fixture.configuredSlots,fixture.counts.reduce((a,b)=>a+b,0)+fixture.reserve);
   assert.equal(info.fixture.configuredNodes,fixture.counts.reduce((a,b,i)=>a+b*weights[i],0)+Array.from({length:fixture.reserve},(_,i)=>weights[i%6]).reduce((a,b)=>a+b,0));
   row.initializationMs=Date.now()-started;row.actual=info.fixture;row.adapter=info.adapter;
   row.measured=await page.evaluate(async()=>{
    const api=window.__ARENA_RPC__,start=performance.now(),first=api.getState(),intervals=[],samples=[];
    let last=first.knobs.state.viewRevision,previous=start,lastSample=-1,lastState=first;
    const end=await new Promise(resolve=>{
     const step=now=>{
      const s=api.getState(),rev=s.knobs.state.viewRevision;lastState=s;
      if(rev!==last){intervals.push((now-previous)/Math.max(1,rev-last));previous=now;last=rev;}
      if(s.telemetry.sampled&&s.telemetry.tick!==lastSample){lastSample=s.telemetry.tick;samples.push({tick:lastSample,populations:s.telemetry.populations,contention:s.telemetry.contentionDrops,neighborTruncations:s.telemetry.neighborTruncations,energy:s.telemetry.energy});}
      if(now-start>=8000||s.phase==='error'){resolve(now);return;}
      requestAnimationFrame(step);
     };requestAnimationFrame(step);
    });
    const seconds=(end-start)/1000,quantile=q=>{const a=intervals.slice().sort((a,b)=>a-b);return a.length?a[Math.floor((a.length-1)*q)]:null;};
    const controls=api.getWorldControls();
    return {seconds,startTick:first.tick,endTick:lastState.tick,sampledEndTick:lastState.telemetry.tick,ticksPerSecond:(lastState.tick-first.tick)/seconds,completedViewsPerSecond:(lastState.knobs.state.viewRevision-first.knobs.state.viewRevision)/seconds,p50ViewMs:quantile(.5),p95ViewMs:quantile(.95),samples,phase:lastState.phase,error:lastState.error,finiteRoster:controls.roster.every(r=>r.position?.every(Number.isFinite)&&Number.isFinite(r.energy)),alive:controls.roster.length,renderDpr:lastState.knobs.state.renderDpr};
   });
   assert.equal(row.measured.phase,'running',row.measured.error);
   assert.ok(row.measured.samples.length>=1&&row.measured.sampledEndTick>row.measured.startTick-15);
   assert.ok(row.measured.finiteRoster,'nonfinite measured creature');
   assert.ok(row.measured.samples.every(s=>Object.values(s.energy).every(x=>Number.isFinite(x)&&x>=0)&&Object.values(s.populations).every(x=>Number.isInteger(x)&&x>=0)));
   assert.deepEqual(errors,[]);
   row.meets24Hz=row.measured.ticksPerSecond>=23.5;
   row.meets60Hz=row.measured.ticksPerSecond>=58;
   row.status='EXECUTED';
   await page.evaluate(()=>window.__ARENA_RPC__.setPaused(true));
   await page.screenshot({path:out+'/'+fixture.id+'.png'});
  }catch(e){row.status='FAILED';row.error=String(e).slice(0,3500);row.diagnostic=await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics()).catch(()=>null);await page?.screenshot({path:out+'/'+fixture.id+'-failure.png'}).catch(()=>{});}
  finally{row.errors=errors;row.requests=requests;rows.push(row);console.log('CAPACITY_ROW '+JSON.stringify({...row,measured:row.measured&&{...row.measured,samples:row.measured.samples.slice(0,1).concat(row.measured.samples.slice(-1)),maxContention:Math.max(0,...row.measured.samples.map(s=>s.contention)),maxTruncations:Math.max(0,...row.measured.samples.map(s=>s.neighborTruncations))}}));await context.close();await writeFile(out+'/receipt.json',JSON.stringify({source,lane,rows},null,2));}
 }
 assert.equal(rows.length,cases.length);assert.ok(rows.every(r=>r.status==='EXECUTED'),'one or more workloads did not execute');
}finally{await browser?.close();await close();}
