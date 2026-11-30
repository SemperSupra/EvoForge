import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {basinFromHeightfield,profileHeights,volumeFor} from '../observe-play-r139/water.mjs';
import {initial,step,LIMITS} from './bowl.mjs';
const rows=[];
for(const name of ['coastal','atoll','karst']){
 const basin=basinFromHeightfield(profileHeights(name)),start=initial(basin,.12,[{x:0,z:0,mass:1},{x:1,z:-1,mass:2}]);
 assert.ok(start.volume>0);
 const run=()=>{
  let s=start,peakAngle=0,peakSlope=0,volumeError=0,peakRate=0,maxTracerDistance=0,shoreChanges=0;
  let mask=basin.cells.map(p=>s.base-p.ground>1e-8);
  for(let t=0;t<600;t++){
   const cmd=t<120?[2,2]:t<240?[-1,0]:t<360?[0,-1]:[0,0];
   const prev=s;s=step(basin,s,...cmd);
   const angle=Math.hypot(...s.attitude),rate=Math.hypot(s.attitude[0]-prev.attitude[0],s.attitude[1]-prev.attitude[1])*LIMITS.hz;
   peakAngle=Math.max(peakAngle,angle);peakRate=Math.max(peakRate,rate);peakSlope=Math.max(peakSlope,Math.hypot(...s.slope));
   assert.ok(angle<=LIMITS.maxAngle+1e-10&&rate<=LIMITS.maxRate+1e-10);
   assert.ok(Math.hypot(...s.slope)<=LIMITS.maxWaterSlope+1e-10);
   const v=volumeFor(basin,s.base,...s.slope);volumeError=Math.max(volumeError,Math.abs(v-start.volume));assert.ok(Math.abs(v-start.volume)<1e-6);
   const next=basin.cells.map(p=>s.base+s.slope[0]*p.x+s.slope[1]*p.z-p.ground>1e-8);shoreChanges+=next.filter((v,i)=>v!==mask[i]).length;mask=next;
   assert.equal(s.tracers.reduce((a,p)=>a+p.mass,0),3);
   for(const p of s.tracers)assert.ok(Math.hypot(p.x,p.z)<=basin.radius+1e-9&&Math.hypot(p.vx,p.vz)<=LIMITS.maxSpeed+1e-9);
   maxTracerDistance=Math.max(maxTracerDistance,Math.hypot(s.tracers[0].x,s.tracers[0].z));
  }
  assert.ok(Math.hypot(...s.attitude)<1e-9&&Math.hypot(...s.slope)<1e-6,'level and settle');
  assert.ok(shoreChanges>0&&maxTracerDistance>.1,'slosh and passive contents move');
  return {final:s,peakAngle,peakSlope,peakRate,volumeError,maxTracerDistance,shoreChanges};
 };
 const a=run(),b=run();assert.deepEqual(a,b,'repeatable fixed-step execution');
 rows.push({name,cells:basin.cells.length,steps:600,peakAngleDegrees:a.peakAngle*180/Math.PI,peakRateDegreesPerSecond:a.peakRate*180/Math.PI,peakSlope:a.peakSlope,volumeError:a.volumeError,shoreChanges:a.shoreChanges,maxTracerDistance:a.maxTracerDistance,sha256:createHash('sha256').update(JSON.stringify(a)).digest('hex')});
 assert.throws(()=>step(basin,start,NaN,0),/tilt x/);
}
console.log('R152_BOWL '+JSON.stringify({pass:true,scope:'standalone closed sampled-basin reference; no propagating waves, spill or creature integration',limits:LIMITS,rows}));
