// R225: real Observe Lite, exact R197 bytes, camera-only diagnostic.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r225-evidence'),rows=[];
const H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,artifact:15586726591,sourceCommit:'d7921292749802f470f2c4452b3c24690e3ed08b',lane,scope:'same-state camera-only comparison, approximate projected head movement, not pixel optical flow, biological change or human acceptance',physicalDevice:false,rows,design:{worlds:['coastal/aquatic/lean','tropical/balanced/rich'],seed:42,viewport:{width:390,height:844},horizon:360,levels:[0,1,2],minMatchedIntervals:24,minMedianRatio:1.4,minVisibleRetention:.8,minMedianCssPx:1}};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const read=page=>page.evaluate(()=>{
 const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),k=s.knobs.state,canvas=document.getElementById('canvas'),b=canvas.getBoundingClientRect();
 const toolbar=document.getElementById('lite-toolbar').getBoundingClientRect();
 return {tick:s.tick,sampleTick:s.telemetry.tick,phase:s.phase,scene:a.getSceneRecipe(),profile:a.getPresentationProfile().id,backend:a.getCapabilities().activeBackend,camera:s.visual.submittedCamera,requestedEye:s.visual.requestedEye,telemetry:s.telemetry,roster:w.roster.map(x=>({slot:x.slot,birthTick:x.birthTick,species:x.species,energy:x.energy,position:x.position})),knobs:{seed:k.seed,hz:k.targetHz,dpr:k.renderDpr,director:k.autoDirector,surprises:k.autoSurprises,audio:k.audioEnabled,camDist:k.camDist},canvas:{left:b.left,top:b.top,width:b.width,height:b.height,pixelWidth:canvas.width,pixelHeight:canvas.height},visibleRect:{left:Math.max(0,b.left),right:Math.min(innerWidth,b.right),top:Math.max(0,b.top,toolbar.bottom),bottom:Math.min(innerHeight,b.bottom)},cycle:w.effective.cycle};
});
function project(p,pose){
 if(!p||!pose.camera)return null;const c=pose.camera,b=pose.canvas,sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=Math.tan(Math.PI/8)/Math.max(.25,Math.min(1,c.aspect)),d=p.map((v,i)=>v-c.eye[i]),dot=q=>q.reduce((n,x,i)=>n+x*d[i],0),z=dot(forward);
 if(z<=0)return null;return [b.left+(1+dot(right)/z/f/c.aspect)*b.width/2,b.top+(1-dot(up)/z/f)*b.height/2];
}
const inside=(p,v)=>!!p&&p[0]>=v.left&&p[0]<=v.right&&p[1]>=v.top&&p[1]<=v.bottom;
const med=a=>{const b=[...a].sort((a,b)=>a-b),n=b.length;return n?(b[Math.floor((n-1)/2)]+b[Math.floor(n/2)])/2:null;};
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),id=r=>r.slot+':'+r.birthTick;
function assess(row){
 const pose0=row.poses[0].state,pairs=[];
 for(let i=1;i<row.samples.length;i++){
  const a=row.samples[i-1],b=row.samples[i];if(b.sampleTick-a.sampleTick!==15)continue;
  const prior=new Map(a.roster.filter(r=>r.species===0&&r.position).map(r=>[id(r),r.position]));
  for(const r of b.roster.filter(r=>r.species===0&&r.position)){const p=prior.get(id(r));if(p)pairs.push({a:p,b:r.position,world:dist(p,r.position)});}
 }
 const eligible=pairs.filter(p=>[p.a,p.b].every(x=>inside(project(x,pose0),pose0.visibleRect)));
 const base=eligible.map(p=>dist(project(p.a,pose0),project(p.b,pose0)));
 const summary=row.poses.map(({level,state:s})=>{
  const kept=eligible.filter(p=>[p.a,p.b].every(x=>inside(project(x,s),s.visibleRect)));
  const a=kept.map(p=>dist(project(p.a,pose0),project(p.b,pose0))),b=kept.map(p=>dist(project(p.a,s),project(p.b,s)));
  const bm=med(a),cm=med(b),ratio=bm?cm/bm:null,retention=eligible.length?kept.length/eligible.length:null;
  const pass=level>0&&kept.length>=24&&ratio>=1.4&&retention>=.8&&cm>=1;
  return {level,matchedIntervals:kept.length,baselineMedianCssPx:bm,medianCssPx:cm,ratio,retention,under1:b.filter(x=>x<1).length,status:level===0?'BASELINE':pass?'PASS_FRAMING_PILOT':'NO_DEMONSTRATED_FRAMING_GAIN'};
 });
 return {allIntervals:pairs.length,homeVisible:eligible.length,homeMedianWorld:med(eligible.map(p=>p.world)),homeMedianCssPx:med(base),homeUnder1:base.filter(x=>x<1).length,poses:summary};
}
let browser;
try{
 browser=await chromium.launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const world of receipt.design.worlds){
  const row={world,id:world.split('/')[0],status:'NOT_RUN',samples:[],poses:[],errors:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:receipt.design.viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block',recordVideo:{dir:out+'/video',size:receipt.design.viewport}});
   page=await ctx.newPage();const video=page.video();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(e.message));
   await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang=en&starter='+world);
   await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(world);await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   let s=await read(page);assert.equal(s.phase,'running');assert.equal(s.profile,'observe-lite');assert.equal(s.scene.starter,world);assert.equal(s.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(s.knobs.seed,42);assert.equal(s.knobs.hz,12);assert.equal(s.knobs.director,false);assert.equal(s.knobs.surprises,false);assert.equal(s.knobs.audio,false);
   row.samples.push(s);const begin=Date.now();
   while(s.sampleTick<360){
    await page.waitForFunction(prev=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>prev;},s.sampleTick,{timeout:120000,polling:50});
    s=await read(page);assert.equal(s.phase,'running');row.samples.push(s);assert.ok(Date.now()-begin<180000);await save();
   }
   await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(500);
   const frozen=await read(page);assert.ok(frozen.camera);
   const snap=async level=>{const s=await read(page);assert.equal(s.phase,'paused');assert.equal(s.tick,frozen.tick);assert.equal(s.sampleTick,frozen.sampleTick);assert.deepEqual(s.roster,frozen.roster);assert.equal(s.backend,frozen.backend);const file=row.id+'-zoom'+level+'.png',bytes=await page.screenshot({path:out+'/'+file});row.poses.push({level,state:s,file,sha256:H(bytes)});await save();};
   await snap(0);
   for(const level of [1,2]){
    const prev=(await read(page)).knobs.camDist;
    await page.locator('#lite-controls-toggle').click();await page.locator('#lite-pad-right [data-cam="in"]').click();await page.locator('#lite-controls-toggle').click();
    await page.waitForFunction(old=>{const a=window.__ARENA_RPC__,s=a.getState(),c=s.visual.submittedCamera,e=s.visual.requestedEye;return s.knobs.state.camDist<old&&c&&e&&c.eye.every((x,i)=>Math.abs(x-e[i])<1e-4);},prev);
    await snap(level);
   }
   await page.locator('#lite-controls-toggle').click();await page.locator('#lite-pad-right [data-cam="home"]').click();await page.locator('#lite-controls-toggle').click();
   await page.waitForFunction(old=>{const s=window.__ARENA_RPC__.getState();return Math.abs(s.knobs.state.camDist-old)<1e-6&&s.visual.submittedCamera?.eye.every((v,i)=>Math.abs(v-s.visual.requestedEye[i])<1e-4);},frozen.knobs.camDist);
   const reset=await read(page);assert.deepEqual(reset.roster,frozen.roster);assert.equal(reset.tick,frozen.tick);row.reset={tick:reset.tick,camDist:reset.knobs.camDist,camera:reset.camera};
   row.assessment=assess(row);assert.ok(row.assessment.homeVisible>=24,'insufficient real matched motion intervals');assert.deepEqual(row.errors,[]);await ctx.close();ctx=null;
   const file=row.id+'.webm';await video.saveAs(out+'/'+file);row.video={file,sha256:H(await readFile(out+'/'+file))};row.status='PASS_MEASUREMENT_ONLY';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT_ONLY').length,2);receipt.status='PASS_DIAGNOSTIC_EXECUTION';console.log(JSON.stringify({lane,rows:rows.map(r=>({world:r.world,assessment:r.assessment}))},null,2));
}finally{await browser?.close();await server.close();await save();}
