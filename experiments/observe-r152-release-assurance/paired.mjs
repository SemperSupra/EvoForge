// R152: paired run of immutable R140 and R152 artifacts on identical scene/backend.
// Evidence is browser/runner specific; no inference about physical iPhone thermal.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';

const lane=process.argv[2],native=lane==='metal',output='observe-r152-precise-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(output,{recursive:true});
const roots={baseline:resolve('baseline'),candidate:resolve('candidate')};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm',
 '.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1'),parts=url.pathname.split('/').filter(Boolean),group=parts.shift();
  assert.ok(group in roots,'Only frozen baseline/candidate paths accepted');
  const root=roots[group],relative=parts.join('/')||'index.html';
  const file=resolve(root,relative.endsWith('/')?relative+'index.html':relative);
  assert.ok(file.startsWith(root+sep),'No upward traversal');
  const bytes=await readFile(file);
  res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store','content-length':bytes.length});
  res.end(bytes);
 }catch{res.writeHead(404).end('not found');}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port+'/';
let browser;const receipts=[];
const sample=page=>page.evaluate(()=>{
 const s=window.__ARENA_RPC__.getState(),c=s.knobs.state;
 return {browserMs:performance.now(),tick:s.tick,telemetryTick:s.telemetry.tick,viewRevision:c.viewRevision,
   hzTarget:c.targetHz,renderDpr:c.renderDpr,backend:window.__ARENA_RPC__.getCapabilities().activeBackend,
   phase:s.phase,scene:window.__ARENA_RPC__.getSceneRecipe()?.starter??null,
   profile:window.__ARENA_RPC__.getPresentationProfile(),
   jsHeapBytes:typeof performance.memory?.usedJSHeapSize==='number'?performance.memory.usedJSHeapSize:null};
});
async function measure(group,style){
 const profile=style==='observe'?'observe-lite':'studio',
 viewport=style==='observe'?{width:390,height:844}:{width:960,height:720};
 const ctx=await browser.newContext({viewport,deviceScaleFactor:style==='observe'?3:1,hasTouch:true,serviceWorkers:'block'});
 let page,errors=[];const receipt={group,style,lane,viewport,status:'NOT_RUN'};
 try{
  page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const url=base+group+'/experiences/alife/index.html?mode='+ (style==='observe'?'observe':'play')+
    '&profile='+profile+'&sceneLab=1&backend='+(native?'webgpu':'webgl2')+'&seed=42';
  await page.goto(url);
  await page.locator('#mobile-start').waitFor({state:'visible'});
  if(style==='studio'){
   await page.locator('#mobile-check-graphics').click();
   await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled,null,{timeout:30000});
  }
  await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
  await page.locator('#mobile-start-button').click();
  await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
  const before=await sample(page);
  assert.equal(before.phase,'running',JSON.stringify(before));
  assert.equal(before.backend,native?'webgpu':'cpu-wasm-webgl2');
  assert.equal(before.scene,'coastal/aquatic/lean');
  if(style==='observe'){
   assert.equal(before.hzTarget,12);
   assert.equal(before.renderDpr,.75);
  }
  if(group==='candidate'&&style==='observe'){
   assert.equal(before.profile.renderDetail.terrainTopology,'polar-64x16-closed-shell');
   assert.equal(before.profile.renderDetail.topVertices,6144);
  }else{
   assert.equal(before.profile.renderDetail.terrainGrid,style==='observe'?32:64);
  }
  // GPU readback is asynchronous; a 15-tick submission cadence is not a
  // guarantee of delivery by the next tick boundary. Observe actual liveness
  // and freshness independently of exact simulation/render throughput.
  receipt.before=before;
  const samples=[before];
  receipt.telemetrySamples=samples;
  let last=before,changedAt=before.browserMs,maxQuietMs=0,maxTickLag=0,updates=0;
  while(last.browserMs-before.browserMs<60000){
   await page.waitForTimeout(1000);
   const point=await sample(page);samples.push(point);
   assert.equal(point.phase,'running');assert.equal(point.backend,before.backend);
   assert.ok(Number.isInteger(point.tick)&&point.tick>=last.tick,'monotonic simulation');
   assert.ok(Number.isInteger(point.telemetryTick)&&point.telemetryTick>=last.telemetryTick&&point.telemetryTick<=point.tick&&point.telemetryTick%15===0,'monotonic valid readback sample');
   maxQuietMs=Math.max(maxQuietMs,point.browserMs-changedAt);
   maxTickLag=Math.max(maxTickLag,point.tick-point.telemetryTick);
   if(point.telemetryTick>last.telemetryTick){changedAt=point.browserMs;updates++;}
   last=point;
  }
  const after=last;
  receipt.after=after;
  receipt.telemetryHealth={updates,maxQuietMs,maxTickLag,scope:'1s sampled publication progress, not GPU execution time'};
  assert.ok(updates>=10&&maxQuietMs<=5000,'Telemetry stalled or stale for more than 5s '+JSON.stringify(receipt.telemetryHealth));
  assert.equal(after.phase,'running',JSON.stringify(after));
  assert.equal(after.backend,before.backend);
  const duration=(after.browserMs-before.browserMs)/1000;
  assert.ok(duration>=59,'Insufficient measurement wall time');
  assert.ok(Number.isInteger(before.tick)&&Number.isInteger(after.tick)&&after.tick>=before.tick,'Exact simulation counter');
  // Exact tick and view rate gates remain unchanged. Tick-lag is retained in the receipt.
  const ticksPerSecond=(after.tick-before.tick)/duration;
  const viewRevisionsPerSecond=(after.viewRevision-before.viewRevision)/duration;
  assert.ok(ticksPerSecond>=(style==='observe'?10.8:2),'Runtime throughput below declared floor');
  assert.deepEqual(errors,[]);
  receipt.status='PASS';Object.assign(receipt,{before,after,duration,
    ticksPerSecond,viewRevisionsPerSecond,jsHeapDelta:before.jsHeapBytes!==null&&after.jsHeapBytes!==null?after.jsHeapBytes-before.jsHeapBytes:null,
    scope:'browser-reported progress; not measured GPU time, physical heat or user-perceived fps'});
  await page.screenshot({path:output+'/'+group+'-'+style+'.png'});
 }catch(e){
  receipt.status='FAIL';receipt.error=String(e);receipt.errors=errors;
  receipt.diagnostics=await page?.evaluate(()=>window.__ARENA_RPC__?.getDiagnostics?.()).catch(()=>null);
  await page?.screenshot({path:output+'/FAIL-'+group+'-'+style+'.png'}).catch(()=>{});
  throw e;
 }finally{
  receipts.push(receipt);await writeFile(output+'/samples.json',JSON.stringify({lane,receipts},null,2));
  await ctx.close();
 }
}
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(
  native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:
  lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined
 );
 // Alternate sequence to limit order/JIT bias, in distinct cold contexts.
 await measure('baseline','observe');await measure('candidate','observe');
 await measure('candidate','studio');await measure('baseline','studio');
 const compare=style=>{
  const a=receipts.find(r=>r.group==='baseline'&&r.style===style);
  const b=receipts.find(r=>r.group==='candidate'&&r.style===style);
  return {style,baselineTicksPerSecond:a.ticksPerSecond,candidateTicksPerSecond:b.ticksPerSecond,
   tickRatio:b.ticksPerSecond/a.ticksPerSecond,
   baselineViewRevisionsPerSecond:a.viewRevisionsPerSecond,
   candidateViewRevisionsPerSecond:b.viewRevisionsPerSecond,
   viewRatio:b.viewRevisionsPerSecond/Math.max(.01,a.viewRevisionsPerSecond),
   limit:'60-second actual tick-counter throughput A/B on cloud browsers only; scene/warmup/driver differ from physical devices'};
 };
 const pairs=['observe','studio'].map(compare);
 const allPass=pairs.every(p=>p.tickRatio>=.90&&p.viewRatio>=.85);
 const report={scope:'immutable artifact A/B only; identical Coastal/aquatic/lean, seed42 and backend; physical iPhone not tested',
    lane,pairs,pass:allPass,perfGate:{tickRatioMinimum:.90,viewRevisionRatioMinimum:.85},receipts};
 await writeFile(output+'/paired.json',JSON.stringify(report,null,2));
 console.log('R152_METAL_PAIRED_TELEMETRY '+JSON.stringify({lane,pass:allPass,pairs}));
 assert.ok(allPass,'Throughput regression exceeds predeclared browser qualification tolerance');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
