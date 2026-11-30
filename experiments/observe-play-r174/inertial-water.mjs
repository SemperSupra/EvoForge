// R174 standalone conservative local-inertia water reference; not a calibrated SWE solver.
// No product/ABI/sensor integration. Closed basin, no source/sink, bounded explicit flux.
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {basinFromHeightfield,profileHeights,initialState,wetMap,CONFIG} from '../observe-play-r139/water.mjs';
const dt=1/(12*8),g=9.81,drag=1.5,maxVelocity=3,substeps=8,area=CONFIG.radius*2/(CONFIG.resolution-1),terrainQuantum=1e-9;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function mesh(height){
 // Quantize only analytic terrain initialization; JS transcendentals may differ by ULP across engines/architectures.
 const b=basinFromHeightfield((x,z)=>{const v=height(x,z),q=Math.round(v/terrainQuantum)*terrainQuantum;assert.ok(Math.abs(q-v)<=terrainQuantum*.500001);return q;}),lookup=new Map(b.cells.map((c,i)=>[Math.round(c.x/b.dx)+','+Math.round(c.z/b.dx),i])),edges=[];
 for(const [i,c] of b.cells.entries())for(const [dx,dz] of [[1,0],[0,1]]){
  const j=lookup.get((Math.round(c.x/b.dx)+dx)+','+(Math.round(c.z/b.dx)+dz));
  if(j!==undefined)edges.push({i,j,dx,dz});
 }
 return {...b,edges};
}
function state(m,level){const p=initialState(m,level);return {h:Float64Array.from(wetMap(m,p)),q:new Float64Array(m.edges.length),tick:0};}
const volume=(m,s)=>s.h.reduce((a,b)=>a+b,0)*m.cellArea;
function substep(m,s,tx,tz){
 const h=s.h,q=s.q,proposed=new Float64Array(q.length),out=new Float64Array(h.length);
 for(const [k,e] of m.edges.entries()){
  const a=m.cells[e.i],b=m.cells[e.j],etaA=a.ground+h[e.i],etaB=b.ground+h[e.j];
  const depth=Math.max(0,Math.max(etaA,etaB)-Math.max(a.ground,b.ground));
  if(depth<=1e-12)continue;
  const slope=(etaA-etaB)/m.dx+CONFIG.maxSlope*(tx*e.dx+tz*e.dz);
  // Flux per unit edge width, then convert to volume/time. Preserve inertial
  // state but bound wave speed and damp; this is a reference, not full momentum conservation.
  const next=clamp((q[k]+dt*g*depth*slope*m.dx)/(1+drag*dt),-maxVelocity*depth*m.dx,maxVelocity*depth*m.dx);
  proposed[k]=next;out[next>=0?e.i:e.j]+=Math.abs(next)*dt;
 }
 const scale=Float64Array.from(h,(v,i)=>out[i]>0?Math.min(1,v*m.cellArea/out[i]):1);
 const delta=new Float64Array(h.length),nextQ=new Float64Array(q.length);
 for(const [k,e] of m.edges.entries()){
  const f=proposed[k]*scale[proposed[k]>=0?e.i:e.j],v=f*dt;
  delta[e.i]-=v;delta[e.j]+=v;nextQ[k]=f;
 }
 const nextH=Float64Array.from(h,(v,i)=>{const n=v+delta[i]/m.cellArea;assert.ok(n>=-1e-12,'negative depth');return Math.max(0,n);});
 return {h:nextH,q:nextQ,tick:s.tick};
}
function step(m,s,tx,tz){assert.ok([tx,tz].every(v=>Number.isFinite(v)&&Math.abs(v)<=1),'bounded normalized input');for(let i=0;i<substeps;i++)s=substep(m,s,tx,tz);return {...s,tick:s.tick+1};}
function hash(s){return createHash('sha256').update(JSON.stringify({h:[...s.h],q:[...s.q],tick:s.tick})).digest('hex');}
function centroid(m,s){let x=0,z=0,mass=0;for(let i=0;i<s.h.length;i++){const h=s.h[i];x+=h*m.cells[i].x;z+=h*m.cells[i].z;mass+=h;}return [x/Math.max(mass,1e-12),z/Math.max(mass,1e-12)];}
await mkdir('r174-evidence',{recursive:true});
const rows=[];
for(const [name,level] of [['coastal',.12],['atoll',.18],['karst',.10]]){
 const m=mesh(profileHeights(name)),s0=state(m,level),v0=volume(m,s0);
 assert.ok(v0>0);
 let idle=s0;for(let i=0;i<60;i++)idle=step(m,idle,0,0);
 const idleDrift=Math.max(...idle.h.map((x,i)=>Math.abs(x-s0.h[i])));assert.ok(idleDrift<1e-8,'lake-at-rest drift');
 const run=()=>{
  let s=s0,maxLoss=0,minDepth=Infinity,wet=0,dry=0,maxQ=0,maxDepth=0,previous=s0.h,frames=[],positions=[];
  for(let t=0;t<600;t++){
   const input=t<120?[1,0]:t<240?[-1,.6]:t<360?[0,-1]:[0,0];
   s=step(m,s,...input);
   maxLoss=Math.max(maxLoss,Math.abs(volume(m,s)-v0));assert.ok(maxLoss<1e-7*Math.max(1,v0),'volume drift');
   minDepth=Math.min(minDepth,...s.h);maxDepth=Math.max(maxDepth,...s.h);maxQ=Math.max(maxQ,...s.q.map(Math.abs));
   for(let i=0;i<s.h.length;i++){if(previous[i]<=1e-5&&s.h[i]>1e-5)wet++;if(previous[i]>1e-5&&s.h[i]<=1e-5)dry++;}
   previous=s.h;
   if([0,119,239,359,599].includes(t)){frames.push({tick:s.tick,depth:[...s.h]});positions.push({tick:s.tick,centroid:centroid(m,s)});}
  }
  assert.ok(wet>0&&dry>0&&maxQ>0&&minDepth>=0);
  return {s,maxLoss,minDepth,maxDepth,maxQ,wet,dry,frames,positions};
 };
 const t0=performance.now(),a=run(),elapsed=performance.now()-t0,b=run();assert.equal(hash(a.s),hash(b.s));assert.deepEqual(a.frames,b.frames);
 // SVGs depict the actual sampled depth field (not production graphics).
 const n=CONFIG.resolution,px=22,images=a.frames.map((frame,index)=>'<g transform="translate('+(index*390)+',0)"><text x="10" y="16" fill="white">tick '+frame.tick+'</text>'+m.cells.map((c,i)=>{const d=frame.depth[i],x=Math.round((c.x+CONFIG.radius)/m.dx),z=Math.round((c.z+CONFIG.radius)/m.dx),blue=Math.round(55+180*Math.min(1,d/Math.max(a.maxDepth,1e-9)));return '<rect x="'+(x*px)+'" y="'+(22+z*px)+'" width="'+(px-1)+'" height="'+(px-1)+'" fill="'+(d>1e-5?'rgb(20,95,'+blue+')':'#806b4e')+'"/>';}).join('')+'</g>').join('');
 await writeFile('r174-evidence/'+name+'.svg','<svg xmlns="http://www.w3.org/2000/svg" width="1950" height="410" viewBox="0 0 1950 410"><rect width="1950" height="410" fill="#19222c"/>'+images+'</svg>');
 rows.push({name,cells:m.cells.length,edges:m.edges.length,terrainChecksum:createHash('sha256').update(JSON.stringify(m.cells)).digest('hex'),volume:v0,maxVolumeError:a.maxLoss,idleDrift,minDepth:a.minDepth,maxDepth:a.maxDepth,maxFlux:a.maxQ,wet:a.wet,dry:a.dry,positions:a.positions,meanCpuMsPerTick:elapsed/600,checksum:hash(a.s)});
}
// Finite propagation check on a fully wet flat basin; perturb exactly one cell,
// then check the first substep does not update non-adjacent cells.
const flat=mesh(()=>0),f=state(flat,.4),i=flat.cells.findIndex(c=>Math.hypot(c.x,c.z)<1e-6);
assert.ok(i>=0);f.h[i]+=.1;
const adjacent=new Set(flat.edges.filter(e=>e.i===i||e.j===i).map(e=>e.i===i?e.j:e.i));
const first=substep(flat,f,0,0),changed=[...first.h].flatMap((x,k)=>Math.abs(x-f.h[k])>1e-12?[k]:[]);
assert.ok(changed.length>1&&changed.every(k=>k===i||adjacent.has(k)),'nonlocal propagation');
let pulse=first;for(let k=0;k<substeps*12;k++)pulse=substep(flat,pulse,0,0);
assert.ok([...pulse.h].some((x,k)=>k!==i&&!adjacent.has(k)&&Math.abs(x-f.h[k])>1e-8),'no propagating perturbation');
assert.ok(Math.abs(volume(flat,pulse)-volume(flat,f))<1e-7);
assert.throws(()=>step(flat,f,2,0),/bounded/);
const receipt={scope:'standalone local-inertia reference only, closed basin, no biological or renderer coupling; not full SWE/momentum or calibrated physical model',hz:12,substeps,dt,gravity:g,drag,maxVelocity,terrainQuantum,rows,propagation:{firstChanged:changed.length,adjacent:adjacent.size,farCellsAffected:true},pass:true};
await writeFile('r174-evidence/receipt.json',JSON.stringify(receipt,null,2));console.log('R174_REFERENCE '+JSON.stringify(receipt));
