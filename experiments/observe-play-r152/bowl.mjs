// R152 Play reference: physical bowl attitude independent of camera pose.
// Closed sampled basin, damped bulk slosh and passive loose tracers. Not a CFD,
// wave, spill, creature-locomotion, or production GPU implementation.
import {volumeFor} from '../observe-play-r139/water.mjs';
export const LIMITS=Object.freeze({hz:12,maxAngle:12*Math.PI/180,maxRate:24*Math.PI/180,omega:4,damping:.55,maxWaterSlope:Math.tan(12*Math.PI/180),gravity:9.81,drag:1.8,maxSpeed:1.5});
const finite=(v,n)=>{if(!Number.isFinite(v))throw new RangeError(n);return v;};
const disk=(x,z,max)=>{const r=Math.hypot(x,z),s=r>max?max/r:1;return [x*s,z*s];};
const advance=(x,z,tx,tz,maxStep)=>{const [dx,dz]=disk(tx-x,tz-z,maxStep);return [x+dx,z+dz];};
export function plane(basin,volume,x,z){
 let lo=Infinity,hi=-Infinity;
 for(const p of basin.cells){const ground=p.ground-x*p.x-z*p.z;lo=Math.min(lo,ground);hi=Math.max(hi,ground);}
 lo-=1;hi+=volume/(basin.cells.length*basin.cellArea)+1;
 for(let i=0;i<40;i++){const m=(lo+hi)/2;if(volumeFor(basin,m,x,z)<volume)lo=m;else hi=m;}
 return volume===0?lo:(lo+hi)/2;
}
export function initial(basin,level,tracers=[]){
 const volume=volumeFor(basin,finite(level,'level'));
 return {tick:0,attitude:[0,0],slope:[0,0],velocity:[0,0],base:plane(basin,volume,0,0),volume,tracers:tracers.map(p=>{
  if(Math.hypot(finite(p.x,'x'),finite(p.z,'z'))>basin.radius||finite(p.mass,'mass')<=0)throw new RangeError('tracer');
  return {x:p.x,z:p.z,mass:p.mass,vx:0,vz:0};
 })};
}
// Input is a normalized downhill direction, not camera angle or device pose.
// Magnitude is radially saturated; [0,0] levels the bowl smoothly.
export function step(basin,state,inputX,inputZ){
 const dt=1/LIMITS.hz;
 const target=disk(finite(inputX,'tilt x'),finite(inputZ,'tilt z'),1).map(v=>v*LIMITS.maxAngle);
 const attitude=advance(...state.attitude,...target,LIMITS.maxRate*dt);
 const mag=Math.hypot(...attitude),n=mag?attitude.map(v=>v/mag):[0,0];
 const desired=n.map(v=>v*Math.tan(mag));
 const omega=LIMITS.omega,zeta=LIMITS.damping;
 let velocity=state.velocity.map((v,i)=>v+(omega*omega*(desired[i]-state.slope[i])-2*zeta*omega*v)*dt);
 const raw=state.slope.map((v,i)=>v+velocity[i]*dt);
 const slope=disk(...raw,LIMITS.maxWaterSlope);
 if(Math.hypot(...raw)>LIMITS.maxWaterSlope){const norm=slope.map(v=>v/LIMITS.maxWaterSlope);const outward=velocity[0]*norm[0]+velocity[1]*norm[1];if(outward>0)velocity=velocity.map((v,i)=>v-outward*norm[i]);}
 const gravity=n.map(v=>LIMITS.gravity*Math.sin(mag)*v);
 const tracers=state.tracers.map(p=>{
  let [vx,vz]=disk((p.vx+gravity[0]*dt)/(1+LIMITS.drag*dt),(p.vz+gravity[1]*dt)/(1+LIMITS.drag*dt),LIMITS.maxSpeed);
  let x=p.x+vx*dt,z=p.z+vz*dt;
  const r=Math.hypot(x,z),wall=basin.radius-basin.dx*.2;
  if(r>wall){const nx=x/r,nz=z/r;x=nx*wall;z=nz*wall;const out=vx*nx+vz*nz;if(out>0){vx-=out*nx;vz-=out*nz;}}
  return {x,z,vx,vz,mass:p.mass};
 });
 return {tick:state.tick+1,attitude,slope,velocity,base:plane(basin,state.volume,...slope),volume:state.volume,tracers};
}
