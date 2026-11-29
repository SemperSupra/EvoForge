// R139 headless bakeoff: deterministic quasi-static tilted plane + limited lightning.
// No production integration. Benchmarks on public runners are not iPhone timings.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {basinFromHeightfield,profileHeights,initialState,nextTick,wetMap,volumeFor,CONFIG} from './water.mjs';
import {createAdmission,advanceAdmission,requestObserveEvent,LIMITS} from './policy.mjs';

const scenarios = [
 {name:'coastal',level:.12},
 {name:'atoll',level:.18},
 {name:'karst',level:.10}
];
const cases=[];
for(const {name,level} of scenarios){
 const basin=basinFromHeightfield(profileHeights(name));
 const state0=initialState(basin,level);
 assert.ok(state0.volume>0,'Nonempty water reservoir');
 const run=()=>{
  let state=state0,changes=0,min=Math.min(...wetMap(basin,state0)),max=0,peakSlope=0;
  let maxAbsoluteLoss=0,prevMask=wetMap(basin,state0).map(h=>h>1e-8),dryTransitions=0,wetTransitions=0;
  for(let tick=0;tick<600;tick++){
   // Quantized owner input, not sensor raw stream: tilt forward / sideways / neutral.
   const input=tick<120?[1,0]:tick<240?[-1,.6]:tick<360?[0,-1]:[0,0];
   state=nextTick(basin,state,...input);
   assert.ok(state.tick===tick+1,'Fixed sim tick');
   const observed=volumeFor(basin,state.base,state.slopeX,state.slopeZ);
   const err=Math.abs(observed-state0.volume);maxAbsoluteLoss=Math.max(maxAbsoluteLoss,err);
   assert.ok(err<1e-5,'Water volume not conserved within bisection tolerance');
   const depths=wetMap(basin,state);const mask=depths.map(h=>h>1e-8);
   for(let i=0;i<mask.length;i++)if(mask[i]!==prevMask[i]){
    changes++;if(mask[i])wetTransitions++;else dryTransitions++;
   }
   prevMask=mask;max=Math.max(max,...depths);
   peakSlope=Math.max(peakSlope,Math.abs(state.slopeX),Math.abs(state.slopeZ));
   assert.ok(Math.abs(state.slopeX)<=CONFIG.maxSlope+1e-10);
   assert.ok(Math.abs(state.slopeZ)<=CONFIG.maxSlope+1e-10);
   assert.ok(Number.isFinite(state.base)&&Number.isFinite(state.velocityX));
  }
  return {final:state,changes,maxAbsoluteLoss,wetTransitions,dryTransitions,peakSlope,minDepth:min,maxDepth:max};
 };
 const t0=performance.now(),first=run(),elapsedMs=performance.now()-t0;
 const second=run();
 assert.deepEqual(first,second,'Exact deterministic replay of tilt input events');
 assert.ok(first.changes>0,'Tilt had no wet/dry shoreline consequence in '+name);
 assert.ok(first.wetTransitions>0&&first.dryTransitions>0,'No reversible shoreline response');
 assert.ok(first.peakSlope>.01,'Input tilt not admitted');
 assert.ok(Math.abs(first.final.slopeX)<.001&&Math.abs(first.final.slopeZ)<.001,'Gravity tilt failed to return to neutral');
 const checksum=createHash('sha256').update(JSON.stringify(first)).digest('hex');
 cases.push({name,grid:CONFIG.resolution,cellCount:basin.cells.length,waterVolume:state0.volume,
             shorelineTransitions:first.changes,wetTransitions:first.wetTransitions,dryTransitions:first.dryTransitions,
             maxVolumeError:first.maxAbsoluteLoss,maxSlope:first.peakSlope,
             elapsedMsFor600Ticks:elapsedMs,meanCpuMsPerTick:elapsedMs/600,checksum});
}
assert.throws(()=>initialState(basinFromHeightfield(()=>0),Number.NaN),/non-finite/);
assert.throws(()=>basinFromHeightfield(()=>Infinity),/non-finite/);
const p0=createAdmission(),reject=(state,request,re)=>assert.throws(()=>requestObserveEvent(state,request),re);
reject(p0,{kind:'meteor',x:0,z:0,tick:0,expectedRevision:0},/Only bounded lightning/);
reject(p0,{kind:'lightning',x:100,z:0,tick:0,expectedRevision:0},/Invalid target/);
reject(p0,{kind:'lightning',x:0,z:0,tick:0,expectedRevision:99},/Stale/);
reject(p0,{kind:'lightning',x:0,z:0,tick:0,expectedRevision:0,escape:'Play'},/Unknown/);
const firstStrike=requestObserveEvent(p0,{kind:'lightning',x:1,z:-2,tick:0,expectedRevision:0});
assert.equal(firstStrike.event.type,'watcher-lightning');
assert.equal(firstStrike.event.ledger.energySource,'external-watcher-event');
assert.equal(firstStrike.state.tokens,1);
reject(firstStrike.state,{kind:'lightning',x:1,z:-2,tick:0,expectedRevision:1},/cooling down/);
let p=advanceAdmission(firstStrike.state,LIMITS.cooldownTicks);
const strike2=requestObserveEvent(p,{kind:'lightning',x:0,z:0,tick:p.tick,expectedRevision:p.revision});
assert.equal(strike2.state.tokens,0);
reject(strike2.state,{kind:'lightning',x:1,z:1,tick:120,expectedRevision:2},/Interaction budget exhausted/);
p=advanceAdmission(strike2.state,240);
assert.equal(p.tokens,1);
const strike3=requestObserveEvent(p,{kind:'lightning',x:0,z:0,tick:240,expectedRevision:2});
assert.equal(strike3.state.tokens,0);
assert.throws(()=>advanceAdmission(strike3.state,239),/bounded monotonic tick/);
assert.throws(()=>createAdmission({mode:'play'}),/only to observe/);
const receipt={
 scope:'R139 *standalone* CPU quasi-static water mass and Observe lightning policy research (not renderer/ecosystem integrated)',
 input:'12Hz simulation, 17x17 bowl grid, bounded tilt +/-1, 600 ticks per scenario, 2 exact replays, 120-tick strike cooldown',
 water:{solver:'volume-conserving shifted plane with damped response, not propagating shallow-water waves or full liquid physics',
        source:'fixed sampled ground and local plane; wet/dry cells are predictions, not the existing organism engine',
        scenarios:cases},
 lightning:{policy:'Observe-only explicit narrow capability, external energy receipt, 2-charge quota, recharge at 180 ticks, cooldown 120 ticks',
            wiredToExistingEcology:false,ledger:firstStrike.event.ledger},
 limits:['Benchmark timings are GitHub-runner timings; do not claim iPhone CPU/GPU cost',
         'No actual sensors, biology coupling, WebGL2 draws, physical splash, or smartphone energy measurement in this bakeoff',
         'Screen/world attitude and camera coordinate systems must remain distinct',
         'Real life-cycle, screen-reader, iPhone Safari memory and thermal qualification still required'],
 pass:true
};
console.log('R139_BAKEOFF '+JSON.stringify(receipt));
