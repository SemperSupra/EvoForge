import assert from 'node:assert/strict';
import { configureNativeInput } from '../native-input-r107.mjs';
import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {serve} from '../human-ux-r58/server.mjs';

const out='arena-r107-evidence';await mkdir(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.ok(process.env.ARENA_BASELINE_HTML,'set ARENA_BASELINE_HTML to exact R106 source HTML');
const baseline=await readFile(process.env.ARENA_BASELINE_HTML,'utf8');
const blob=text=>createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex');
assert.equal(blob(baseline),'82e4d8940f193636654e4776583a329107c13a9b','exact R106 baseline product blob');
const candidate=await readFile('public/experiences/alife/index.html','utf8');
const pct=(xs,q)=>xs.length?[...xs].sort((a,b)=>a-b)[Math.floor((xs.length-1)*q)]:null;
const summarize=xs=>({p50:pct(xs,.5),p95:pct(xs,.95),mean:xs.reduce((a,b)=>a+b,0)/Math.max(1,xs.length)});
async function startupSnapshot(page,errors){
 const state=await page.evaluate(()=>{
  let app=null,stateReadError=null,classifiedMobile=null;
  try{app=window.__ARENA_RPC__?.getState();}catch(error){stateReadError=error.message;}
  try{classifiedMobile=mobileBudget;}catch{}
  const dialog=document.getElementById('mobile-start'),style=dialog?getComputedStyle(dialog):null;
  return {readyState:document.readyState,phase:app?.phase??null,error:app?.error??null,stateReadError,tick:app?.tick??null,deviceProfile:app?.knobs.state.deviceProfile??null,classifiedMobile,
   coarsePointer:matchMedia('(pointer: coarse)').matches,anyCoarsePointer:matchMedia('(any-pointer: coarse)').matches,hoverNone:matchMedia('(hover: none)').matches,
   maxTouchPoints:navigator.maxTouchPoints,platform:navigator.platform,userAgent:navigator.userAgent,gpuAvailable:Boolean(navigator.gpu),admission:window.__cadence?.admission??null,
   bodyClass:document.body.className,activeElement:document.activeElement?.id??null,
   dialog:dialog?{tag:dialog.tagName,hidden:dialog.hidden,open:dialog.open??null,modal:dialog.matches(':modal'),display:style.display,visibility:style.visibility,width:dialog.getBoundingClientRect().width,height:dialog.getBoundingClientRect().height}:null};
 });
 return {...state,pageErrors:[...errors]};
}
const rows=[];const {base,close}=await serve();let browser;
try{
 browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']});
 // Balanced order within each profile. DPR, founders, seed and solver are identical.
 const arms=[['phone','baseline'],['phone','candidate'],['phone','candidate'],['phone','baseline'],['laptop','candidate'],['laptop','baseline'],['laptop','baseline'],['laptop','candidate']];
 for(let trial=0;trial<arms.length;trial++){
  const [profile,arm]=arms[trial],touch=profile==='phone',width=touch?390:1280,height=touch?844:800;
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:.75,serviceWorkers:'block'}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/experiences/alife/index.html*',async route=>{
   const response=await route.fetch(),served=await response.text();
   assert.equal(blob(served),blob(candidate),'native fixture serves exact candidate HTML');
   await route.fulfill({response,body:arm==='baseline'?baseline:served});
  });
  await ctx.addInitScript(()=>{
   const coarse=matchMedia('(pointer: coarse)');
   const P=window.__cadence={frames:[],adapter:null,phase:'warmup',pending:0,maxPending:0,errors:[],admission:{coarseAtInit:coarse.matches,coarseChanges:[],gpuRequests:0}};
   coarse.addEventListener('change',event=>{if(P.admission.coarseChanges.length<8)P.admission.coarseChanges.push({matches:event.matches,at:performance.now()});});
   let tick=0,nodes=0,lastTick=0,lastFrame=null,lastRaf=null,dispatches=0,workgroups=0;
   const raf=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=callback=>{
    const requested=performance.now();
    return raf(timestamp=>{lastRaf={requested,timestamp,delivered:performance.now()};callback(timestamp);});
   };
   if(!navigator.gpu?.requestAdapter)return;
   const request=navigator.gpu.requestAdapter.bind(navigator.gpu);
   navigator.gpu.requestAdapter=async(...args)=>{P.admission.gpuRequests++;const a=await request(...args);if(a)P.adapter={vendor:a.info.vendor,fallback:a.info.isFallbackAdapter??a.isFallbackAdapter};return a;};
   const write=GPUQueue.prototype.writeBuffer;
   GPUQueue.prototype.writeBuffer=function(b,o,d,...rest){
    if(b.size===608&&o===0&&d instanceof ArrayBuffer&&d.byteLength===608){const v=new Uint32Array(d);nodes=v[0];tick=v[4];}
    return write.call(this,b,o,d,...rest);
   };
   const dispatch=GPUComputePassEncoder.prototype.dispatchWorkgroups;
   GPUComputePassEncoder.prototype.dispatchWorkgroups=function(x,y=1,z=1){dispatches++;workgroups+=x*y*z;return dispatch.call(this,x,y,z);};
   const submit=GPUQueue.prototype.submit,fence=GPUQueue.prototype.onSubmittedWorkDone;
   GPUQueue.prototype.submit=function(commands){
    const c=document.getElementById('canvas');
    lastFrame={phase:P.phase,tick,nodes,stepping:tick!==lastTick,submitted:performance.now(),raf:lastRaf,width:c.width,height:c.height,dispatches,workgroups};
    dispatches=workgroups=0;lastTick=tick;P.pending++;P.maxPending=Math.max(P.maxPending,P.pending);
    return submit.call(this,commands);
   };
   GPUQueue.prototype.onSubmittedWorkDone=function(...args){
    const f=lastFrame;lastFrame=null;const promise=fence.apply(this,args);
    promise.then(()=>{P.pending--;if(f&&f.phase==='measure'&&f.stepping){f.completed=performance.now();P.frames.push(f);}},e=>P.errors.push(String(e)));
    return promise;
   };
  });
  const input=await configureNativeInput(ctx,p,touch,`cadence-${trial}-${profile}-${arm}`);
  await writeFile(out+'/trial-'+trial+'-input.json',JSON.stringify(input,null,2));
  await p.goto(base+'experiences/alife/index.html?mode=play&seed=42');
  try{
   await p.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s&&s.phase!=='initializing';},null,{timeout:30000});
   const startup=await startupSnapshot(p,errors);
   await writeFile(out+'/trial-'+trial+'-startup.json',JSON.stringify(startup,null,2));
   console.log('CADENCE_STARTUP '+JSON.stringify({trial,profile,arm,...startup}));
   if(touch){
    assert.equal(startup.phase,'awaiting-start','Touch startup must await an explicit decision');
    assert.equal(startup.admission.gpuRequests,0,'Touch startup must not request a GPU before Start');
    await p.locator('#mobile-start-button').click();
   }
  }catch(error){
   const failure=await startupSnapshot(p,errors).catch(captureError=>({captureError:captureError.message,pageErrors:[...errors]}));
   console.log('CADENCE_STARTUP_FAILURE '+JSON.stringify({trial,profile,arm,...failure}));
   await writeFile(out+'/trial-'+trial+'-startup-failure.json',JSON.stringify(failure,null,2));
   await p.screenshot({path:out+'/trial-'+trial+'-startup-failure.png'}).catch(captureError=>console.log('CADENCE_STARTUP_SCREENSHOT_FAILURE '+captureError.message));
   throw error;
  }
  await p.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s&&(s.phase==='error'||s.tick>=15);},null,{timeout:120000});
  const initial=await p.evaluate(()=>window.__ARENA_RPC__.getState());
  assert.notEqual(initial.phase,'error',initial.error);assert.equal(initial.knobs.state.deviceProfile,profile);
  assert.equal(initial.knobs.state.targetHz,touch?24:45);
  await p.evaluate(()=>window.__cadence.phase='measure');
  await p.waitForTimeout(12000);
  await p.evaluate(()=>{window.__cadence.phase='stop';window.__ARENA_RPC__.setPaused(true);});
  await p.waitForFunction(()=>window.__cadence.pending===0);
  const [state,receipt]=await Promise.all([p.evaluate(()=>window.__ARENA_RPC__.getState()),p.evaluate(()=>window.__cadence)]);
  assert.notEqual(state.phase,'error',state.error);assert.equal(receipt.adapter.fallback,false);
  assert.deepEqual(receipt.errors,[]);assert.deepEqual(errors,[]);assert.equal(receipt.maxPending,1,'preserved bounded GPU submission');
  const frames=receipt.frames;assert.ok(frames.length>30,'sufficient actual submitted frames');
  assert.ok(frames.every(f=>f.nodes===(touch?512:1449)&&f.dispatches===24&&f.workgroups===(touch?1921:2161)),'fixed workload');
  assert.ok(frames.slice(1).every((f,i)=>f.tick===frames[i].tick+1),'no repeated or skipped simulation steps');
  const seconds=(frames.at(-1).completed-frames[0].completed)/1000;
  const row={trial,profile,arm,source:arm==='baseline'?'f2d0065b1213d75aaf87c619d25665927546de42':source,productBlob:blob(arm==='baseline'?baseline:candidate),targetHz:state.knobs.state.targetHz,ticks:frames.length-1,seconds,ticksPerSecond:(frames.length-1)/seconds,activeNodes:frames[0].nodes,dispatches:frames[0].dispatches,workgroups:frames[0].workgroups,width:frames[0].width,height:frames[0].height,maxPending:receipt.maxPending,adapter:receipt.adapter,
   fenceMs:summarize(frames.map(f=>f.completed-f.submitted)),rafWaitMs:summarize(frames.map(f=>f.raf.delivered-f.raf.requested)),rafCallbackLagMs:summarize(frames.map(f=>f.raf.delivered-f.raf.timestamp)),hostToSubmitMs:summarize(frames.map(f=>f.submitted-f.raf.delivered)),completedToNextSubmitMs:summarize(frames.slice(1).map((f,i)=>f.submitted-frames[i].completed)),submissionIntervalMs:summarize(frames.slice(1).map((f,i)=>f.submitted-frames[i].submitted))};
  rows.push(row);console.log('CADENCE '+JSON.stringify(row));
  await writeFile(out+'/trial-'+trial+'.json',JSON.stringify({row,frames},null,2));
  if(arm==='candidate')await p.screenshot({path:out+'/'+profile+'-'+trial+'.png'});
  await ctx.close();
 }
}finally{
 await writeFile(out+'/results.json',JSON.stringify({source,baseline:'f2d0065b1213d75aaf87c619d25665927546de42',scope:'native same-runner balanced cadence diagnostic; emulated viewport, no physical-device or kernel attribution claim',rows},null,2));
 await browser?.close();await close();
}
