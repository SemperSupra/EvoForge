// R151 source-bound shell topology and camera constraints; not browser evidence.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync('public/experiences/alife/index.html','utf8');
const block=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,a);return html.slice(i,j);};
const shell=block(' fn liteShellPoint(', ' @vertex fn vsFoundation(');
assert.ok(shell.includes('sector%sectors')&&shell.includes('f32(band)/f32(bands)')&&shell.includes('cell/sectors+q/2u')&&shell.includes('select(128u,64u')&&shell.includes('select(32u,16u'));
assert.ok(html.includes('liteShellXZ(reverseShellTriangle(i))'));
assert.ok(html.includes('select(reverseShellTriangle(i),i,ring==1u)'));
assert.ok(html.includes('liteShellPoint(j/6u+q%2u,select(bands,0u,ring==1u))'));
assert.ok(html.includes('terrainHeight(xz)-.16')&&html.includes('terrainHeight(xz)-select(.16,0.0,q>=2u)'));
assert.ok(html.includes('let xz:vec2<f32> = liteShellXZ(vIdx);'));
assert.ok(html.includes('state.guardianPeek=true;state.camCenterX=0;state.camCenterZ=0;state.camYaw=0;state.camPitch=.22')&&html.includes('Guardian edge view; never below the horizon'));
const corner=[0,1,2,2,1,3],rev=i=>i-i%3+(i%3===0?0:3-i%3);
let sectors=64,bands=16;
const vertex=(i,face,ring)=>{const q=corner[i%6],cell=Math.floor(i/6),band=Math.floor(cell/sectors)+Math.floor(q/2),sector=(cell%sectors+q%2)%sectors;return key(sector,band,face,ring)};
const key=(sector,band,face,ring)=>[!ring&&band===0?0:sector,band,face].join(':');
let triangles=0;
for(const quality of [[64,16],[128,32]])for(const ring of [false,true]){
 [sectors,bands]=quality;
 const faces=[],push=tri=>{if(new Set(tri).size===3)faces.push(tri);};
 for(let i=0;i<sectors*bands*6;i+=3){
  push([i,i+1,i+2].map(j=>vertex(j,'top',ring)));
  push([i,i+1,i+2].map(j=>vertex(rev(j),'bottom',ring)));
 }
 for(const inner of ring?[false,true]:[false]){
  const band=inner?0:bands;
  for(let i=0;i<sectors*6;i+=3){
   push([i,i+1,i+2].map(j=>{if(!inner)j=rev(j);const q=corner[j%6],sector=(Math.floor(j/6)+q%2)%sectors;return key(sector,band,q>=2?'top':'bottom',ring);}));
  }
 }
 const edges=new Map();
 for(const face of faces)for(let j=0;j<3;j++){
  const a=face[j],b=face[(j+1)%3],k=[a,b].sort().join('|'),entry=edges.get(k)||[0,0];
  entry[a<b?0:1]++;edges.set(k,entry);
 }
 for(const [k,entry] of edges)assert.deepEqual(entry,[1,1],'nonmanifold/misoriented edge '+k);
 triangles+=faces.length;
}
const src=block('function foundationBaseY()','let lastSurfaceView');
const state={guardianPeek:false,deviceProfile:'observe-lite',arenaRadius:9.5,bowlSlope:.3,arenaFamily:0,camCenterX:0,camCenterZ:0,camPitch:0,camYaw:0,camDist:3.5};
const strikeWorld={craters:[{rim:.24},{rim:.24}]};
const terrain=runInNewContext(block('function baseSurface(','function surface(')+';baseSurface',{state});
let aspect=390/844;
const camera=runInNewContext(block('function arenaViewLens(aspect)','function homeCameraDistance(')+src+';({cameraPitchFloor,cameraEye,cameraTerrainCeiling,cameraViewDistance})',{state,strikeWorld,surface:terrain,viewportAspect:()=>aspect,clamp:(v,lo,hi)=>Math.max(lo,Math.min(hi,v))});
let samples=0,terrainSamples=0;
for(const profile of ['observe-lite','studio'])for(const family of [0,1,2,3,4,5,6])for(const slope of [-.75,0,.95]){
 state.deviceProfile=profile;
 Object.assign(state,{arenaFamily:family,bowlSlope:slope,seed:42});
 // Ringworld renders a closed annulus with its inner edge at .26R; the
 // analytic baseSurface inside the hole is not rendered terrain. Sample every
 // mesh radial band (including both rims) at both quality levels.
 const R=state.arenaRadius,inner=family===6?R*.26:0,outer=R+.2;
 assert.ok(shell.includes('cam.arena.radius*.26,cam.multi.arenaFamily==6u'),'ring mesh inner radius contract');
 for(const [sectors,bands] of [[64,16],[128,32]])for(let k=0;k<=bands;k++)for(let j=0;j<sectors;j++){
  const r=inner+(outer-inner)*k/bands,a=j*Math.PI*2/sectors;
  assert.ok(terrain(r*Math.cos(a),r*Math.sin(a))<=camera.cameraTerrainCeiling()-.48+1e-9,'rendered terrain ceiling: family '+family+' radius '+r);
  terrainSamples++;
 }
 if(family===6){
  // Keep the full-disk analytical bound explicitly tested as a separate domain.
  const fullDiskBound=Math.max((R*.62)**2,(outer-R*.62)**2)*.48**2-.25;
  for(let k=0;k<=16;k++){const r=inner*k/16;assert.ok(terrain(r,0)<=fullDiskBound+1e-9,'analytic hole bound');}
  assert.ok(camera.cameraTerrainCeiling()>=Math.max((R*.36)**2,(outer-R*.62)**2)*.48**2-.25+.48-1e-9,'annulus bound');
 }
 for(const view of [390/844,730/245])for(const d of [3.5,8,24])for(const x of [0,8,9.7,9.8,11.5,14])for(const yaw of [0,Math.PI/2,Math.PI]){
  aspect=view;Object.assign(state,{camDist:d,camCenterX:x,camYaw:yaw});
  for(const request of [-1.5,-.8,0,.7]){
   state.camPitch=Math.max(request,camera.cameraPitchFloor());
   assert.ok(state.camPitch>=.25,'all player camera poses above horizon');
   if(x<=9.7)assert.ok(state.camPitch>=.38,'inside pivot above visual horizon');
   const [ex,ey,ez]=camera.cameraEye();
   assert.ok(ey+1e-9>=camera.cameraTerrainCeiling()+.25,'eye clearance');
   assert.ok(Number.isFinite(camera.cameraViewDistance())&&camera.cameraViewDistance()>=d,'effective zoom');
   if(state.camPitch>=0)assert.equal(camera.cameraViewDistance(),d,'surface zoom restored');
   samples++;
  }
 }
}
for(const family of [0,1,2,3,4,5,6])for(const view of [390/844,730/245,1440/900]){aspect=view;Object.assign(state,{arenaFamily:family,guardianPeek:true,camCenterX:0,camCenterZ:0,camYaw:0,camDist:9.5*2.42,camPitch:.22});assert.equal(camera.cameraPitchFloor(),.22);const [x,y,z]=camera.cameraEye();assert.ok(Math.hypot(x,z)>9.7&&y>=camera.cameraTerrainCeiling()+.25-1e-9);samples++;}
console.log(JSON.stringify({shellOrientedClosedTriangles:triangles,terrainSamples,cameraSamples:samples,scope:'source-bound topology and numerical state; not GPU or physical-device evidence'}));
