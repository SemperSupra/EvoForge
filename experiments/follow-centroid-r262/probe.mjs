// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// INTEGRATION RE-POINT (r272, 2026-12-25): probe hash assert re-pointed exact-hash to the r272 output 9099ff40… (chain …polish-r267 then demo-nav-r272: slim inter-demo tab strip injected into both ALife shells, the toolbars' home/Exit anchors removed, EvoForge-private #35); assertions otherwise unchanged.
// INTEGRATION RE-POINT (r263, 2026-12-22): probe hash assert re-pointed exact-hash to the r263 output 19b8b7df… (chain …follow-centroid then coverage-fixes D-01..D-04 + CR-1, EvoForge-private #33); assertions otherwise unchanged.
// R262 follow-centroid probe (EvoForge-private #29 follow-up).
// Part 1 (node, synthetic): a rigid arc-of-nodes creature rotating in a
// circle — the owner's circling case, deterministically. The R256 follow
// policy is stepped toward (a) the head node (pre-R262 anchor) and (b) the
// body centroid from the page's own rosterCentroid (R262 anchor); the
// metric is the camera centre's mean offset from the creature's true body
// centroid. Part 2 (chromium): live observe-lite follow of the creature
// with the largest head↔centroid separation; proves the follow target is
// the centroid, pitch/dist stay acquisition-only, identity/manual-release
// semantics hold, and the live camera-to-centroid offset beats the
// old-anchor camera simulated over the same recorded head trajectory.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';import vm from 'node:vm';
const root=process.cwd(),out=resolve('follow-centroid-r262-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','paired ALife is not the exact R262 output');
// ---------- Part 1: synthetic circling creature ----------
const policy=vm.runInNewContext(html.split('// R256_FOLLOW_POLICY_BEGIN')[1].split('// R256_FOLLOW_POLICY_END')[0]+'\n({followDeadZone,followGoal,followEase,followStep})');
const centroidFn=vm.runInNewContext(html.split('// R262_FOLLOW_CENTROID_BEGIN')[1].split('// R262_FOLLOW_CENTROID_END')[0]+'\n(rosterCentroid)');
let checks=0;
// rosterCentroid unit checks: mean of node positions; honest fallbacks.
{const nd=new Float32Array(9*12);for(let j=0;j<9;j++){nd[j*12]=j;nd[j*12+1]=2;nd[j*12+2]=-j;}
 const c=centroidFn(nd,0,9,[0,2,0]);assert.ok(Math.abs(c[0]-4)<1e-6&&Math.abs(c[1]-2)<1e-6&&Math.abs(c[2]+4)<1e-6,'centroid mean wrong: '+c);checks++;
 assert.deepEqual(centroidFn(null,0,9,[1,2,3]),[1,2,3]);checks++;
 assert.deepEqual(centroidFn(nd,0,1,[7,8,9]),[7,8,9]);checks++;
 assert.deepEqual(centroidFn(nd,0,9,null),null);checks++;
 const short=new Float32Array(12);assert.deepEqual(centroidFn(short,0,9,[5,5,5]),[5,5,5]);checks++;}
// Circling creature: 9 nodes on a 270-degree arc, radius 1.2, rigid rotation
// (one revolution / 12 s). Samples at 2 Hz; camera stepped at 60 fps.
const N=9,SPAN=3*Math.PI/2,R=1.2,OMEGA=2*Math.PI/12,C=[3,3];
function nodeDataAt(t){const nd=new Float32Array(N*12);for(let j=0;j<N;j++){const a=OMEGA*t+SPAN*j/(N-1);nd[j*12]=C[0]+R*Math.cos(a);nd[j*12+1]=1;nd[j*12+2]=C[1]+R*Math.sin(a);}return nd;}
function headAt(t){const nd=nodeDataAt(t);return[nd[0],nd[2]];}
function centroidAt(t){const c=centroidFn(nodeDataAt(t),0,N,[0,1,0]);return[c[0],c[2]];}
const dead=policy.followDeadZone(12);
function runAnchor(anchorFn){let cam=null,acc=0,n=0;const total=36,fps=60,sampleEvery=Math.round(fps/2);
 for(let f=0;f<total*fps;f++){const t=f/fps;if(f%sampleEvery===0){var anchor=anchorFn(t);}if(cam===null){cam=[anchor[0],anchor[1]];continue;}cam=policy.followStep(cam[0],cam[1],anchor[0],anchor[1],dead,1/fps);if(t>=6){const c=centroidAt(t);acc+=Math.hypot(cam[0]-c[0],cam[1]-c[1]);n++;}}
 return acc/n;}
const synthBefore=runAnchor(headAt),synthAfter=runAnchor(centroidAt);
assert.ok(synthAfter<0.5*synthBefore,`synthetic circling: centroid anchor offset ${synthAfter} not < 50% of head anchor ${synthBefore}`);checks++;
const synthetic={checks,meanOffsetHeadAnchor:synthBefore,meanOffsetCentroidAnchor:synthAfter,ratio:synthAfter/synthBefore,deadZone:dead};
console.log('synthetic circling:',JSON.stringify(synthetic));
// ---------- Part 2: live browser ----------
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,scope:'R262 follow-centroid: live observe-lite follow anchored to the sampled body centroid; circling case covered synthetically in Part 1; not human acceptance',synthetic,syntheticChecks:checks,row:{status:'NOT_RUN'},status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const read=p=>p.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),k=s.knobs.state;return{tick:s.tick,sampleTick:s.telemetry.tick,phase:s.phase,backend:a.getCapabilities().activeBackend,focus:a.getCreatureFocus(),roster:a.getWorldControls().roster,camera:s.visual.submittedCamera,canvas:(()=>{const r=document.getElementById('canvas').getBoundingClientRect();return{left:r.left,top:r.top,width:r.width,height:r.height};})(),camCenterX:k.camCenterX,camCenterZ:k.camCenterZ,camPitch:k.camPitch,camDist:k.camDist,arenaRadius:k.arenaRadius};});
function proj(p,s){const c=s.camera,b=s.canvas,sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=Math.tan(Math.PI/8)/Math.max(.25,Math.min(1,c.aspect)),d=p.map((v,i)=>v-c.eye[i]),dot=q=>q.reduce((n,x,i)=>n+x*d[i],0),z=dot(forward);if(z<=0)return null;return[b.left+(1+dot(right)/z/f/c.aspect)*b.width/2,b.top+(1-dot(up)/z/f)*b.height/2];}
const settled=p=>p.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),c=s.visual.submittedCamera,e=s.visual.requestedEye;return c&&e&&c.eye.every((x,i)=>Math.abs(x-e[i])<1e-4);});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const row=receipt.row;let ctx,page;
try{
 ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en&starter=coastal/aquatic/lean');
 await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=90;},null,{timeout:180000});
 await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(500);await settled(page);
 const home=await read(page);assert.equal(home.backend,'cpu-wasm-webgl2');assert.equal(home.focus.target,null);
 // Test subject: visible creature with the largest head<->centroid separation (worms preferred).
 const vis={left:0,right:390,top:0,bottom:844};
 const sep=r=>r.centroid?Math.hypot(r.position[0]-r.centroid[0],r.position[2]-r.centroid[2]):0;
 const cands=home.roster.filter(r=>r.fallState===0&&Array.isArray(r.position)&&Array.isArray(r.centroid)&&proj(r.position,home)&&sep(r)>=0.25);
 assert.ok(cands.length,'no visible creature with head/centroid separation >= 0.25');cands.sort((a,b)=>(b.species===0)-(a.species===0)||sep(b)-sep(a));
 const subject=cands[0],id=subject.slot+':'+subject.birthTick;row.subject={slot:subject.slot,species:subject.species,birthTick:subject.birthTick,headCentroidSeparation:sep(subject)};
 await page.locator('#lite-focus-select').selectOption(id);await settled(page);
 const focused=await read(page);assert.equal(focused.focus.target.slot,subject.slot);assert.equal(focused.focus.target.birthTick,subject.birthTick);assert.equal(focused.focus.reason,'FOLLOWING');
 const frow=focused.roster.find(r=>r.slot===subject.slot&&r.birthTick===subject.birthTick);assert.ok(frow&&Array.isArray(frow.centroid),'followed roster row lacks centroid');
 const anchorErr=Math.hypot(focused.focus.target.position[0]-frow.centroid[0],focused.focus.target.position[2]-frow.centroid[2]);
 row.anchorErrorVsCentroid=anchorErr;assert.ok(anchorErr<1e-4,`follow target is not the centroid (err ${anchorErr})`);
 const headErr=Math.hypot(focused.focus.target.position[0]-frow.position[0],focused.focus.target.position[2]-frow.position[2]);
 row.anchorErrorVsHead=headErr;assert.ok(headErr>0.2,'follow target still sits on the head node');
 assert.ok(Math.abs(focused.camPitch-.72)<1e-9,'acquisition pitch');assert.ok(Math.abs(focused.camDist-Math.max(3.5,focused.arenaRadius*.70))<1e-9,'acquisition dist');row.acquisition={pitch:focused.camPitch,dist:focused.camDist};
 await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running');
 const capture=await page.evaluate((idStr)=>new Promise(done=>{const a=window.__ARENA_RPC__,frames=[],start=performance.now();const[slot,birthTick]=idStr.split(':').map(Number);const step=()=>{const s=a.getState(),k=s.knobs.state,f=a.getCreatureFocus(),r=a.getWorldControls().roster.find(x=>x.slot===slot&&x.birthTick===birthTick);frames.push({t:performance.now()-start,cx:k.camCenterX,cz:k.camCenterZ,pitch:k.camPitch,dist:k.camDist,sampleTick:s.telemetry.tick,slot:f.target?.slot??null,birthTick:f.target?.birthTick??null,hx:r?.position?.[0]??null,hz:r?.position?.[2]??null,gx:r?.centroid?.[0]??null,gz:r?.centroid?.[2]??null});if(performance.now()-start<8000&&f.target)requestAnimationFrame(step);else done(frames);};requestAnimationFrame(step);}),id);
 assert.ok(capture.length>=10,`only ${capture.length} frames`);assert.ok(capture.every(f=>f.slot===subject.slot&&f.birthTick===subject.birthTick),'follow identity changed during capture');
 assert.ok(capture.every(f=>f.pitch===capture[0].pitch&&f.dist===capture[0].dist),'pitch/dist changed across samples');
 let maxStep=0;for(let i=1;i<capture.length;i++)maxStep=Math.max(maxStep,Math.hypot(capture[i].cx-capture[i-1].cx,capture[i].cz-capture[i-1].cz));
 assert.ok(maxStep<.5,`per-frame centre step ${maxStep} too large`);
 const usable=capture.filter(f=>f.hx!==null&&f.gx!==null);assert.ok(usable.length>=10,'roster data missing during capture');
 const meanAfter=usable.reduce((a,f)=>a+Math.hypot(f.cx-f.gx,f.cz-f.gz),0)/usable.length;
 const meanSep=usable.reduce((a,f)=>a+Math.hypot(f.hx-f.gx,f.hz-f.gz),0)/usable.length;
 // Counterfactual: the pre-R262 camera over the same recorded head trajectory.
 let sim=[capture[0].cx,capture[0].cz],accB=0;for(let i=1;i<usable.length;i++){const dt=Math.min(.1,Math.max(0,(usable[i].t-usable[i-1].t)/1000));sim=policy.followStep(sim[0],sim[1],usable[i].hx,usable[i].hz,policy.followDeadZone(home.arenaRadius),dt);accB+=Math.hypot(sim[0]-usable[i].gx,sim[1]-usable[i].gz);}
 const meanBefore=accB/(usable.length-1);
 row.live={frames:capture.length,samplesSeen:new Set(capture.map(f=>f.sampleTick)).size,maxFrameStep:maxStep,meanHeadCentroidSeparation:meanSep,meanOffsetCentroidAnchor:meanAfter,meanOffsetHeadAnchorSimulated:meanBefore,ratio:meanAfter/meanBefore};
 assert.ok(meanSep>=0.25,`capture was vacuous: mean head/centroid separation ${meanSep}`);
 assert.ok(meanAfter<0.6*meanBefore,`live: centroid anchor offset ${meanAfter} not < 60% of simulated head anchor ${meanBefore}`);
 const file='r262-follow.png',bytes=await page.screenshot({path:out+'/'+file});row.screens={follow:{file,sha256:H(bytes)}};
 // Manual release + identity rejection (regression, as R256).
 await page.locator('#canvas').focus();await page.keyboard.press('Home');await settled(page);const manual=await read(page);assert.equal(manual.focus.target,null);assert.equal(manual.focus.reason,'MANUAL');row.manualRelease=true;
 await page.locator('#lite-focus-select').selectOption(id);await settled(page);
 const rejected=await page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getCreatureFocus();return[{epoch:s.epoch+1,slot:s.target.slot,birthTick:s.target.birthTick},{epoch:s.epoch,slot:s.target.slot,birthTick:s.target.birthTick+1},{epoch:s.epoch,slot:99999,birthTick:0},{epoch:s.epoch,slot:s.target.slot,birthTick:s.target.birthTick,unknown:1}].map(c=>{try{a.setCreatureFocus(c);return false;}catch{return true;}});});assert.ok(rejected.every(Boolean));row.rejected=rejected.length;
 await page.locator('#lite-focus-home').click();await settled(page);assert.equal((await read(page)).focus.target,null);
 assert.deepEqual(errors,[]);row.status='PASS_MEASUREMENT_ONLY';
}catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/r262-failure.png'}).catch(()=>{});}
finally{await ctx?.close();await browser.close();await server.close();}
receipt.status=row.status==='PASS_MEASUREMENT_ONLY'?'PASS_DIAGNOSTIC':'FAIL';await save();
console.log(JSON.stringify({synthetic,row},null,2));assert.equal(receipt.status,'PASS_DIAGNOSTIC');
