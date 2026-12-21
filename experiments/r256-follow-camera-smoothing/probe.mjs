import assert from 'node:assert/strict';import {chromium,webkit} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';import vm from 'node:vm';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r256-evidence'),rows=[],H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
// Part 1 — follow policy synthetic check: scripted moving target, sampled at 2 Hz,
// camera stepped per 60 fps frame exactly as stepFollowCamera steps it.
const policy=vm.runInNewContext(html.split('// R256_FOLLOW_POLICY_BEGIN')[1].split('// R256_FOLLOW_POLICY_END')[0]+'\n({followDeadZone,followGoal,followEase,followStep})');
let policyChecks=0;assert.equal(policy.followEase(0),0);policyChecks++;
assert.ok(policy.followEase(1/60)>0&&policy.followEase(1/60)<policy.followEase(.05)&&policy.followEase(.05)<1);policyChecks++;
assert.equal(policy.followEase(100),1-Math.exp(-.1/.35));policyChecks++;
const dead=policy.followDeadZone(12);assert.ok(Math.abs(dead-.24)<1e-12);policyChecks++;
{const g=policy.followGoal(0,0,.1,.1,dead);assert.equal(g[0],0);assert.equal(g[1],0);policyChecks++;}
{const g=policy.followGoal(0,0,3,4,dead);assert.ok(Math.abs(Math.hypot(g[0],g[1])-(5-dead))<1e-9);policyChecks++;}
const perSample=Math.hypot(.8,.8);let centre=[0,0],target=[0,0],maxFrameStep=0,framesSimulated=0;
for(let sIdx=0;sIdx<24;sIdx++){target=[.8*(sIdx+1),.8*(sIdx+1)];for(let f=0;f<30;f++){const next=policy.followStep(centre[0],centre[1],target[0],target[1],dead,1/60);maxFrameStep=Math.max(maxFrameStep,Math.hypot(next[0]-centre[0],next[1]-centre[1]));framesSimulated++;centre=next;}}
assert.ok(maxFrameStep<=perSample,`max frame step ${maxFrameStep} > per-sample step ${perSample}`);policyChecks++;
assert.ok(maxFrameStep<.1*perSample,`max frame step ${maxFrameStep} exceeds 10% of per-sample step`);policyChecks++;
for(let f=0;f<180;f++)centre=policy.followStep(centre[0],centre[1],target[0],target[1],dead,1/60);
const residualGap=Math.hypot(target[0]-centre[0],target[1]-centre[1]);assert.ok(residualGap<=dead+1e-3,`residual gap ${residualGap}`);policyChecks++;
{let c=[5,5];for(let i=0;i<600;i++){const t=[5+.05*Math.sin(i/7),5+.05*Math.cos(i/11)];c=policy.followStep(c[0],c[1],t[0],t[1],dead,1/60);}assert.equal(c[0],5);assert.equal(c[1],5);policyChecks++;}
const policyResult={checks:policyChecks,maxFrameStep,perSampleStep:perSample,framesSimulated,residualGap,deadZone:dead};
// Part 2 — browser behaviour per profile.
process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const hints={en:'Selecting a creature moves the camera to follow it; drag to release.',de:'Die Kamera folgt dem ausgewählten Tier; zum Lösen ziehen.',th:'เลือกสิ่งมีชีวิตแล้วกล้องจะติดตามมัน ลากเพื่อปล่อย'};
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,scope:'smoothed follow camera: per-frame centre continuity, acquisition-only pitch/dist, dead zone, identity/manual-release preserved, WP-G hint; not human acceptance',policy:policyResult,design:{profiles:[{world:'coastal/aquatic/lean',lang:'en',viewport:{width:390,height:844}},{world:'tropical/balanced/rich',lang:'de',viewport:{width:390,height:844}},{world:'tropical/balanced/rich',lang:'th',viewport:{width:730,height:390}}]},rows,status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const read=p=>p.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),k=s.knobs.state,r=document.getElementById('canvas').getBoundingClientRect(),t=document.getElementById('lite-toolbar').getBoundingClientRect(),b=document.getElementById('lite-focus').getBoundingClientRect();return {tick:s.tick,sampleTick:s.telemetry.tick,phase:s.phase,backend:a.getCapabilities().activeBackend,focus:a.getCreatureFocus(),roster:a.getWorldControls().roster,camera:s.visual.submittedCamera,canvas:{left:r.left,top:r.top,width:r.width,height:r.height},visible:{left:Math.max(0,r.left),right:Math.min(innerWidth,r.right),top:Math.max(t.bottom,r.top),bottom:Math.min(b.top,r.bottom,innerHeight)},camCenterX:k.camCenterX,camCenterZ:k.camCenterZ,camPitch:k.camPitch,camDist:k.camDist,arenaRadius:k.arenaRadius,hint:document.getElementById('lite-focus-hint')?.textContent??null,hintInPanel:document.getElementById('lite-focus')?.contains(document.getElementById('lite-focus-hint'))??false};});
function proj(p,s){const c=s.camera,b=s.canvas,sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=Math.tan(Math.PI/8)/Math.max(.25,Math.min(1,c.aspect)),d=p.map((v,i)=>v-c.eye[i]),dot=q=>q.reduce((n,x,i)=>n+x*d[i],0),z=dot(forward);if(z<=0)return null;return [b.left+(1+dot(right)/z/f/c.aspect)*b.width/2,b.top+(1-dot(up)/z/f)*b.height/2];}
const inside=(p,v)=>!!p&&p[0]>=v.left&&p[0]<=v.right&&p[1]>=v.top&&p[1]<=v.bottom;
const settled=p=>p.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),c=s.visual.submittedCamera,e=s.visual.requestedEye;return c&&e&&c.eye.every((x,i)=>Math.abs(x-e[i])<1e-4);});
const browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='webkit'?{headless:true}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{for(const {world,lang,viewport} of receipt.design.profiles){
 const row={world,lang,viewport,id:world.split('/')[0]+'-'+lang,status:'NOT_RUN',screens:{},errors:[]};let ctx,page;
 try{
 ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang='+lang+'&starter='+world);
 await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(world);await page.locator('#mobile-start-button').click();
 await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=90;},null,{timeout:180000});
 await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(500);await settled(page);
 const home=await read(page);assert.equal(home.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(home.focus.target,null);
 assert.equal(home.hint,hints[lang]);assert.equal(home.hintInPanel,true);row.hint=true;
 const worm=home.roster.find(r=>r.species===0&&r.fallState===0&&inside(proj(r.position,home),home.visible));assert.ok(worm,'no visible sampled worm');const id=worm.slot+':'+worm.birthTick;
 await page.locator('#lite-focus-select').selectOption(id);await settled(page);
 const focused=await read(page);assert.equal(focused.focus.target.slot,worm.slot);assert.equal(focused.focus.target.birthTick,worm.birthTick);assert.equal(focused.focus.reason,'FOLLOWING');
 // Acquisition sets pitch/dist exactly once, to the established acquisition values.
 assert.ok(Math.abs(focused.camPitch-.72)<1e-9,`acquisition pitch ${focused.camPitch}`);assert.ok(Math.abs(focused.camDist-Math.max(3.5,focused.arenaRadius*.70))<1e-9,`acquisition dist ${focused.camDist}`);row.acquisition={pitch:focused.camPitch,dist:focused.camDist};
 // Capture per-frame camera state while samples advance: centre must glide, pitch/dist must not move.
 await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running');
 const capture=await page.evaluate(()=>new Promise(done=>{const a=window.__ARENA_RPC__,frames=[],start=performance.now();const step=()=>{const s=a.getState(),k=s.knobs.state,f=a.getCreatureFocus();frames.push({t:performance.now()-start,cx:k.camCenterX,cz:k.camCenterZ,pitch:k.camPitch,dist:k.camDist,sampleTick:s.telemetry.tick,slot:f.target?.slot??null,birthTick:f.target?.birthTick??null,tx:f.target?.position?.[0]??null,tz:f.target?.position?.[2]??null});if(performance.now()-start<6000&&f.target)requestAnimationFrame(step);else done(frames);};requestAnimationFrame(step);}));
 assert.ok(capture.length>=10,`only ${capture.length} frames captured`);assert.ok(capture.every(f=>f.slot===worm.slot&&f.birthTick===worm.birthTick),'follow identity changed during capture');
 let maxStep=0;for(let i=1;i<capture.length;i++)maxStep=Math.max(maxStep,Math.hypot(capture[i].cx-capture[i-1].cx,capture[i].cz-capture[i-1].cz));
 const sampleSteps=[];{let prev=null;for(const f of capture){if(prev===null||f.sampleTick!==prev.tick){if(prev)sampleSteps.push(Math.hypot(f.tx-prev.tx,f.tz-prev.tz));prev={tick:f.sampleTick,tx:f.tx,tz:f.tz};}}}
 const maxSampleStep=sampleSteps.length?Math.max(...sampleSteps):0;
 row.continuity={frames:capture.length,maxFrameStep:maxStep,maxSampleStep,samplesSeen:new Set(capture.map(f=>f.sampleTick)).size};await save();
 assert.ok(capture.every(f=>f.pitch===capture[0].pitch&&f.dist===capture[0].dist),'pitch/dist changed across samples');
 assert.ok(maxStep<.5,`per-frame centre step ${maxStep} too large`);assert.ok(maxStep<=Math.max(maxSampleStep,.1),`per-frame centre step ${maxStep} exceeds per-sample target step ${maxSampleStep}`);
 const file=row.id+'-follow.png',bytes=await page.screenshot({path:out+'/'+file});row.screens.follow={file,sha256:H(bytes)};await save();
 // Disturbance: cam-home resets pitch/dist while follow stays active; later samples must NOT stomp them back.
 await page.evaluate(()=>document.getElementById('cam-home').click());await page.waitForTimeout(300);
 const disturbed=await read(page);assert.ok(disturbed.focus.target&&disturbed.focus.target.slot===worm.slot,'follow lost after cam-home');
 const tickAtDisturb=disturbed.sampleTick;
 await page.waitForFunction(prev=>window.__ARENA_RPC__.getState().telemetry.tick>=prev+3,tickAtDisturb,{timeout:120000,polling:50});await page.waitForTimeout(1200);
 const after=await read(page);assert.ok(after.focus.target&&after.focus.target.slot===worm.slot,'follow lost after disturbance samples');
 const gapBefore=Math.hypot(disturbed.focus.target.position[0]-disturbed.camCenterX,disturbed.focus.target.position[2]-disturbed.camCenterZ),gapAfter=Math.hypot(after.focus.target.position[0]-after.camCenterX,after.focus.target.position[2]-after.camCenterZ);
 row.noStomp={pitch:disturbed.camPitch,dist:disturbed.camDist,gapBefore,gapAfter};await save();
 assert.equal(after.camPitch,disturbed.camPitch,'pitch was reset by a follow sample update');assert.equal(after.camDist,disturbed.camDist,'dist was reset by a follow sample update');
 assert.ok(gapAfter<gapBefore||gapAfter<=Math.max(.12,after.arenaRadius*.02)+.05,`centre did not ease back toward target: ${gapBefore} -> ${gapAfter}`);
 // Manual navigation still releases follow; invalid identities still rejected.
 await page.locator('#canvas').focus();await page.keyboard.press('Home');await settled(page);const manual=await read(page);assert.equal(manual.focus.target,null);assert.equal(manual.focus.reason,'MANUAL');row.manualRelease=true;
 await page.locator('#lite-focus-select').selectOption(id);await settled(page);
 const rejected=await page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getCreatureFocus();return [{epoch:s.epoch+1,slot:s.target.slot,birthTick:s.target.birthTick},{epoch:s.epoch,slot:s.target.slot,birthTick:s.target.birthTick+1},{epoch:s.epoch,slot:99999,birthTick:0},{epoch:s.epoch,slot:s.target.slot,birthTick:s.target.birthTick,unknown:1}].map(c=>{try{a.setCreatureFocus(c);return false;}catch{return true;}});});assert.ok(rejected.every(Boolean));assert.equal((await read(page)).focus.target.slot,worm.slot);row.rejected=rejected.length;
 await page.locator('#lite-focus-home').click();await settled(page);assert.equal((await read(page)).focus.target,null);
 assert.deepEqual(row.errors,[]);row.status='PASS_MEASUREMENT_ONLY';
 }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
 finally{await ctx?.close();rows.push(row);await save();}
}receipt.status=rows.length===3&&rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_DIAGNOSTIC':'FAIL';console.log(JSON.stringify({lane,policy:policyResult,rows:rows.map(r=>({id:r.id,status:r.status,error:r.error,hint:r.hint,acquisition:r.acquisition,continuity:r.continuity,noStomp:r.noStomp,manualRelease:r.manualRelease,rejected:r.rejected}))},null,2));assert.equal(receipt.status,'PASS_DIAGNOSTIC');}finally{await browser.close();await server.close();await save();}
