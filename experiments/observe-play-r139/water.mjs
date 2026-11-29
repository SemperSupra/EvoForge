// EvoForge R139 — CPU-side bounded *quasi-static* bowl-water prototype.
// Mathematical proof-of-concept only. NOT a released physics solver or app API.
// A banked water plane and damped angular response can alter shoreline wet/dry
// classification while conserving discrete volume. It is NOT propagating waves.
export const CONFIG = Object.freeze({
  resolution: 17,
  radius: 9.5,
  hz: 12,
  maxSlope: 0.065,            // water-height units / local horizontal unit
  angularFrequency: 4,       // rad/s, presentation/response time-scale, not calibration
  damping: 0.52,             // bounded response; underdamped but no unstable recurrence
  iterations: 32,            // fixed bisection count for deterministic replay
});
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const finite=(n,label)=>{if(!Number.isFinite(n))throw new RangeError('non-finite '+label);return n;};
export function basinFromHeightfield(height,config=CONFIG){
  if(typeof height!=='function')throw new TypeError('height function');
  const n=config.resolution,r=config.radius;
  if(!Number.isInteger(n)||n<5||n>65||!Number.isFinite(r)||r<=0||r>30)throw new RangeError('basin bounds');
  const coords=[],dx=2*r/(n-1),area=dx*dx;
  for(let row=0;row<n;row++)for(let col=0;col<n;col++){
    const x=-r+col*dx,z=-r+row*dx;
    if(x*x+z*z>(r-dx*.2)**2)continue;
    const ground=finite(height(x,z),'ground');
    if(Math.abs(ground)>200)throw new RangeError('terrain bounds');
    coords.push({x,z,ground,area});
  }
  if(coords.length<20)throw new Error('insufficient basin cells');
  return Object.freeze({cells:Object.freeze(coords),radius:r,dx,cellArea:area});
}
export function volumeFor(basin,base,slopeX=0,slopeZ=0){
  finite(base,'surface');finite(slopeX,'slopeX');finite(slopeZ,'slopeZ');
  let vol=0;
  for(const p of basin.cells)vol+=p.area*Math.max(0,base+slopeX*p.x+slopeZ*p.z-p.ground);
  return vol;
}
export function solveOffset(basin,volume,slopeX,slopeZ,iterations=CONFIG.iterations){
  finite(volume,'volume');
  if(volume<0||volume>1e7)throw new RangeError('water volume');
  const sx=clamp(finite(slopeX,'slopeX'),-CONFIG.maxSlope,CONFIG.maxSlope);
  const sz=clamp(finite(slopeZ,'slopeZ'),-CONFIG.maxSlope,CONFIG.maxSlope);
  let min=Infinity,max=-Infinity;
  for(const p of basin.cells){
    const h=p.ground-sx*p.x-sz*p.z;
    min=Math.min(min,h);max=Math.max(max,h);
  }
  let lo=min-1,hi=max+volume/(basin.cells.length*basin.cellArea)+1;
  if(volume===0)return {base:lo,slopeX:sx,slopeZ:sz,volume:0};
  for(let i=0;i<iterations;i++){
    const mid=(lo+hi)*.5;
    if(volumeFor(basin,mid,sx,sz)<volume)lo=mid;else hi=mid;
  }
  const base=(lo+hi)*.5;
  return {base,slopeX:sx,slopeZ:sz,volume:volumeFor(basin,base,sx,sz)};
}
export function initialState(basin,waterLevel){
  const volume=volumeFor(basin,finite(waterLevel,'waterLevel'));
  const plane=solveOffset(basin,volume,0,0);
  return Object.freeze({volume,base:plane.base,slopeX:0,slopeZ:0,velocityX:0,velocityZ:0,tick:0});
}
export function nextTick(basin,state,tiltX,tiltZ,config=CONFIG){
  if(!Number.isInteger(state.tick)||state.tick<0)throw new TypeError('tick');
  const dt=1/config.hz,omega=config.angularFrequency,zeta=config.damping;
  const tx=clamp(finite(tiltX,'tiltX'),-1,1)*config.maxSlope;
  const tz=clamp(finite(tiltZ,'tiltZ'),-1,1)*config.maxSlope;
  // Semi-implicit damped mass/spring; bounded fixed timestep and angular velocity.
  const vx=clamp(state.velocityX+(omega*omega*(tx-state.slopeX)-2*zeta*omega*state.velocityX)*dt,-.8,.8);
  const vz=clamp(state.velocityZ+(omega*omega*(tz-state.slopeZ)-2*zeta*omega*state.velocityZ)*dt,-.8,.8);
  const sx=clamp(state.slopeX+vx*dt,-config.maxSlope,config.maxSlope);
  const sz=clamp(state.slopeZ+vz*dt,-config.maxSlope,config.maxSlope);
  const plane=solveOffset(basin,state.volume,sx,sz,config.iterations);
  return Object.freeze({volume:state.volume,base:plane.base,slopeX:sx,slopeZ:sz,velocityX:vx,velocityZ:vz,tick:state.tick+1});
}
export function wetMap(basin,state){
  return basin.cells.map(p=>Math.max(0,state.base+state.slopeX*p.x+state.slopeZ*p.z-p.ground));
}
export function profileHeights(type){
  if(type==='coastal')return (x,z)=>-.20+.035*(x*x+z*z)+.11*Math.sin(.5*x)*Math.cos(.7*z);
  if(type==='atoll')return (x,z)=>-.35+.04*(x*x+z*z)-.11*Math.sin(.6*x+.2*z);
  if(type==='karst')return (x,z)=>-.25+.027*(x*x+z*z)+.22*Math.sin(.9*x)*Math.sin(.7*z);
  throw new RangeError('unknown reference terrain');
}
