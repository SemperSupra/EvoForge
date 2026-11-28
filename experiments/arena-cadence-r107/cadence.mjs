import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Exercise the real application frame callback with the existing strict GPU/DOM doubles.
// These checks establish scheduling and command parity, not GPU or physical-device speed.
const html=await readFile('public/experiences/alife/index.html','utf8');
let host=await readFile('tests/helpers/arena-gpu-host.mjs','utf8');
function once(text,needle,replacement){assert.equal(text.split(needle).length,2,'unique harness anchor: '+needle);return text.replace(needle,replacement);}
host=once(host,'export async function testGpuHost','async function testGpuHost');
host=once(host,'async onSubmittedWorkDone(){}','onSubmittedWorkDone(){return options.fence?options.fence():Promise.resolve();}');
host=once(host,'return {...h,frames,buffers,writes,groups,pipes,submissions,retired,events,lost,frame,drain,elements};','return {...h,frames,buffers,writes,groups,pipes,submissions,retired,events,lost,frame,drain,elements,doc};');
const cut='\n const h=await start(';
assert.equal(host.split(cut).length,2,'exact existing qualification boundary');
const getStart=new Function(host.slice(0,host.indexOf(cut))+'\n return start;\n}\nreturn testGpuHost;')();
const start=await getStart(html,URLSearchParams,structuredClone);
const rows=[];
async function fixture(factory=start,target=24,options={}){
 const h=await factory('?mode=play&seed=42',options);
 assert.equal(h.experience.phase,'running',h.experience.error);
 h.state.targetHz=target;
 h.state.performanceMode='reduced';
 await h.frame(0);
 assert.equal(h.state.simTick,0);
 return h;
}
const dispatches=['clearGrid','updateEcology','reproduce','snapshotNodes','integrateVerlet','initCarrionClaims',...Array.from({length:4},()=>['clearHash','snapshotNodes','buildSpatialHash','relaxConstraints']).flat(),'finalizeCarrion','collectStats'];
async function measure(factory,refreshHz,targetHz){
 const h=await fixture(factory,targetHz),seconds=10,steps=[];
 const founders=h.buildEcosystem();
 for(let i=1;i<=seconds*refreshHz;i++){
  const before=h.state.simTick,at=i*1000/refreshHz;
  await h.frame(at);
  const delta=h.state.simTick-before;
  assert.ok(delta===0||delta===1,'at most one simulation step per callback');
  assert.equal(h.frames.length,1,'exactly one scheduled successor');
  if(delta){
   steps.push(at);
   const cmd=h.submissions.at(-1);
   assert.deepEqual(cmd.calls.map(x=>x[0]),dispatches,'solver/compute sequence unchanged');
   const uniform=h.buffers.find(b=>b.size===608&&b.usage===18);
   const u32=new Uint32Array(uniform.bytes.buffer);
   assert.equal(u32[0],founders.activeNodes,'node capacity unchanged');
   assert.equal(u32[1],founders.totalCreatures,'population unchanged');
   assert.equal(u32[4],steps.length,'no skipped or replayed simulation ticks');
  }
 }
 assert.equal(h.submissions.length,steps.length);
 return {refreshHz,targetHz,ticks:steps.length,seconds,ticksPerSecond:steps.length/seconds};
}
for(const refresh of [60,120])for(const target of [24,45]){
 const row=await measure(start,refresh,target);
 assert.ok(Math.abs(row.ticks-row.seconds*target)<=1,JSON.stringify(row));
 rows.push(row);
}

// A targeted negative control reinstates the old rounding behavior in the real loop.
const oldCadence=once(html,'nextStepAt += period;\n    if (nextStepAt <= now + 1) nextStepAt = now + period;','nextStepAt = now + period;');
const oldStart=await getStart(oldCadence,URLSearchParams,structuredClone);
for(const [target,expected] of [[24,20],[45,30]]){
 const row=await measure(oldStart,60,target);
 assert.equal(row.ticksPerSecond,expected,'old cadence must reproduce the defect');
 rows.push({...row,negativeControl:true});
}

const h=await fixture();
await h.frame(50);assert.equal(h.state.simTick,1);
h.api.setPaused(true);
await h.frame(100); // one view-only redraw is allowed when pause dirties the view
const n=h.submissions.length;
await h.frame(300000);
assert.equal(h.state.simTick,1);assert.equal(h.submissions.length,n);
h.api.setPaused(false);
await h.frame(300001);assert.equal(h.state.simTick,1,'pause creates no catch-up credit');
await h.frame(300050);assert.equal(h.state.simTick,2);
const visibleSubmissions=h.submissions.length;
h.doc.hidden=true;
await h.frame(600000);await h.frame(600100);
assert.equal(h.state.simTick,2);assert.equal(h.submissions.length,visibleSubmissions);
h.doc.hidden=false;
await h.frame(600101);assert.equal(h.state.simTick,2,'hidden interval creates no catch-up credit');
await h.frame(600150);assert.equal(h.state.simTick,3);
await h.frame(900000);assert.equal(h.state.simTick,4,'long stall admits one current step');
await h.frame(900000);await h.frame(900016);await h.frame(900033);
assert.equal(h.state.simTick,4,'missed deadlines are discarded, not burst-replayed');
await h.frame(900050);assert.equal(h.state.simTick,5);
h.state.targetHz=45;
await h.frame(900051);assert.equal(h.state.simTick,5,'changed target rebases cadence');
await h.frame(900074);assert.equal(h.state.simTick,6);

let resolveFence;
const bounded=await fixture(start,24,{fence:()=>new Promise(resolve=>{assert.equal(resolveFence,undefined,'one in-flight fence');resolveFence=resolve;})});
await bounded.frame(50);
assert.equal(bounded.state.simTick,1);assert.equal(bounded.frames.length,0,'no RAF scheduled before GPU completion');
const release=resolveFence;resolveFence=undefined;release();await bounded.drain();
assert.equal(bounded.frames.length,1,'one successor after GPU completion');
await bounded.frame(100);
assert.equal(bounded.state.simTick,2);assert.equal(bounded.frames.length,0);
resolveFence();await bounded.drain();assert.equal(bounded.frames.length,1);

console.log(JSON.stringify({scope:'deterministic real-loop scheduling; mocked GPU, not hardware throughput',rows,pauseAndHiddenRecovery:true,stallDropsBacklog:true,changedTargetRebased:true,singleGpuSubmissionInFlight:true,unchangedComputeSequence:true},null,2));
