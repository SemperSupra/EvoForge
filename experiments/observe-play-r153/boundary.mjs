// R153: bounded, conservative open/retaining/mixed boundary reference.
// Uses a connected, sampled hydrostatic plane and a provisional weir-like
// discharge rule; NOT spatial hydrodynamics, calibrated erosion, or live biology.
import {volumeFor} from '../observe-play-r139/water.mjs';
import {step as tip,initial as bowlInitial,plane,LIMITS} from '../observe-play-r152/bowl.mjs';
export const SECTORS=64;
const tau=2*Math.PI,dt=1/LIMITS.hz,eps=1e-9;
const finite=(v,name)=>{if(!Number.isFinite(v))throw new RangeError(name);return v;};
const sector=(x,z)=>Math.min(SECTORS-1,Math.floor(((Math.atan2(z,x)+tau)%tau)/tau*SECTORS));
const policy=(kind)=>{if(!['sealed','spillway','open'].includes(kind))throw new RangeError('boundary kind');return kind;};
export function domain(basin,height,{outer='sealed',inner='sealed',innerRadius=0,lip=.25,discharge=.6}={}){
 if(typeof height!=='function'||!Number.isFinite(innerRadius)||innerRadius<0||innerRadius>=basin.radius*.8||!Number.isFinite(lip)||lip<0||!Number.isFinite(discharge)||discharge<0||discharge>4)throw new RangeError('domain configuration');
 const cells=basin.cells.filter(p=>Math.hypot(p.x,p.z)>=innerRadius);
 if(cells.length<20)throw new RangeError('domain cells');
 const out={...basin,cells,innerRadius};
 const rings=[['outer',basin.radius,outer],...(innerRadius>0?[['inner',innerRadius,inner]]:[])];
 const ports=rings.flatMap(([ring,r,rule])=>Array.from({length:SECTORS},(_,i)=>{
  const a=(i+.5)*tau/SECTORS,x=r*Math.cos(a),z=r*Math.sin(a);
  const kind=policy(typeof rule==='function'?rule(i,ring):rule);
  const crest=finite(height(x,z),'edge height')+(kind==='spillway'?lip:0);
  return Object.freeze({id:ring+':'+i,ring,i,x,z,kind,crest,width:tau*r/SECTORS});
 }));
 return Object.freeze({basin:Object.freeze(out),ports:Object.freeze(ports),discharge});
}
export function initial(d,level,tracers=[]){
 if(!Array.isArray(tracers)||tracers.length>256)throw new RangeError('tracer capacity');
 const ids=new Set();
 for(const p of tracers){
  if(typeof p.id!=='string'||!p.id||ids.has(p.id))throw new RangeError('tracer identity');ids.add(p.id);
  const r=Math.hypot(p.x,p.z);if(!Number.isFinite(r)||r<d.basin.innerRadius||r>d.basin.radius)throw new RangeError('tracer domain');
 }
 const s=bowlInitial(d.basin,level,tracers);
 return {...s,tracers:s.tracers.map((p,i)=>({...p,id:tracers[i].id})),initialVolume:s.volume,initialMass:s.tracers.reduce((a,p)=>a+p.mass,0),waterOut:d.ports.map(()=>0),matterOut:[]};
}
// Solve segment-circle intersections, not just endpoint containment: a fast
// segment may enter and leave the inner hole even with both endpoints valid.
function crossing(x,z,dx,dz,r,ring){
 const a=dx*dx+dz*dz;if(a<=eps)return null;
 const b=2*(x*dx+z*dz),c=x*x+z*z-r*r,disc=b*b-4*a*c;if(disc<0)return null;
 for(const t of [(-b-Math.sqrt(disc))/(2*a),(-b+Math.sqrt(disc))/(2*a)]){
  if(t<-eps||t>1+eps)continue;
  const u=Math.max(0,Math.min(1,t)),cx=x+dx*u,cz=z+dz*u,normal=cx*dx+cz*dz;
  if(ring==='outer'?normal>eps:normal<-eps)return {t:u,x:cx,z:cz,ring};
 }
 return null;
}
export function step(d,state,inputX,inputZ){
 const b=d.basin;
 const s=tip(b,{...state,tracers:[]},inputX,inputZ);
 const [sx,sz]=s.slope;
 const candidates=d.ports.map(p=>{
  const threshold=p.crest-sx*p.x-sz*p.z;
  const head=Math.max(0,s.base-threshold);
  return {threshold,rate:p.kind==='sealed'?0:d.discharge*p.width*head**1.5};
 });
 const totalRate=candidates.reduce((a,p)=>a+p.rate,0);
 const lowest=candidates.reduce((a,p)=>p.rate>0?Math.min(a,p.threshold):a,Infinity);
 const available=Number.isFinite(lowest)?Math.max(0,s.volume-volumeFor(b,lowest,sx,sz)):0;
 const runoff=Math.min(s.volume,available,totalRate*dt);
 const waterOut=state.waterOut.slice();
 let allocated=0,last=-1;
 if(runoff>0&&totalRate>0){
  for(let i=0;i<candidates.length;i++)if(candidates[i].rate>0){const v=runoff*candidates[i].rate/totalRate;waterOut[i]+=v;allocated+=v;last=i;}
  if(last>=0)waterOut[last]+=runoff-allocated;
 }
 const volume=Math.max(0,s.volume-runoff);
 const mag=Math.hypot(...s.attitude),acc=mag?s.attitude.map(v=>LIMITS.gravity*Math.sin(mag)*v/mag):[0,0];
 const tracers=[],matterOut=state.matterOut.slice();
 for(const p of state.tracers){
  let vx=(p.vx+acc[0]*dt)/(1+LIMITS.drag*dt),vz=(p.vz+acc[1]*dt)/(1+LIMITS.drag*dt);
  const speed=Math.hypot(vx,vz);if(speed>LIMITS.maxSpeed){vx*=LIMITS.maxSpeed/speed;vz*=LIMITS.maxSpeed/speed;}
  const dx=vx*dt,dz=vz*dt;
  const hits=[crossing(p.x,p.z,dx,dz,b.radius,'outer'),...(b.innerRadius>0?[crossing(p.x,p.z,dx,dz,b.innerRadius,'inner')]:[])].filter(Boolean).sort((a,b)=>a.t-b.t);
  const h=hits[0];
  if(!h){tracers.push({...p,x:p.x+dx,z:p.z+dz,vx,vz});continue;}
  const index=(h.ring==='outer'?0:SECTORS)+sector(h.x,h.z),port=d.ports[index];
  if(port.kind==='open'){matterOut.push({id:p.id,mass:p.mass,port:port.id,tick:s.tick});continue;}
  // Solid wall or fluid-only spillway: stop normal outward velocity. No wrap,
  // teleport, invisible creation, or deletion without an exit receipt.
  const r=Math.hypot(h.x,h.z),sign=h.ring==='outer'?1:-1,nx=sign*h.x/r,nz=sign*h.z/r;
  const outward=Math.max(0,vx*nx+vz*nz);vx-=outward*nx;vz-=outward*nz;
  tracers.push({...p,x:h.x-nx*eps,z:h.z-nz*eps,vx,vz});
 }
 return {...s,volume,base:plane(b,volume,sx,sz),tracers,waterOut,matterOut,initialVolume:state.initialVolume,initialMass:state.initialMass};
}
