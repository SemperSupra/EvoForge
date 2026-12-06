// R237: exact R235 product, unmodified ecology; observe real loss/reuse, never inject a death.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r237-evidence'),rows=[],H=b=>createHash('sha256').update(b).digest('hex');
const design={profiles:[{world:'coastal/aquatic/lean',lang:'en',viewport:{width:390,height:844}},{world:'tropical/balanced/rich',lang:'th',viewport:{width:730,height:390}}],seed:42,startTick:90,maxTick:1440,wallLimitMs:180000,maxSamples:100,minSamples:20,minProgress:300,markerToleranceCssPx:1.5,scope:'sampled natural identity and cadence observation; not continuous trajectory, independent ecological seeds, physical frame pacing or human acceptance'};
await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,design,rows,status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const browser=await chromium.launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const read=p=>p.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),e=document.getElementById('lite-focus-marker'),b=e.getBoundingClientRect();return {tick:s.tick,sampleTick:s.telemetry.tick,phase:s.phase,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,focus:a.getCreatureFocus(),roster:w.roster,energy:s.telemetry.energy,wallMs:performance.now(),camera:s.visual.submittedCamera,requestedEye:s.visual.requestedEye,marker:{hidden:e.hidden||getComputedStyle(e).display==='none',x:b.left+b.width/2,y:b.top+b.height/2},aid:a.getNightVisibility()};});
const eligible=r=>r.fallState===0&&Array.isArray(r.position)&&r.position.length===3&&r.position.every(Number.isFinite);
const key=r=>r.slot+':'+r.birthTick;
const settled=p=>p.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),c=s.visual.submittedCamera,e=s.visual.requestedEye;return c&&e&&c.eye.every((x,i)=>Math.abs(x-e[i])<1e-4);});
try{for(const {world,lang,viewport} of design.profiles){
 const row={world,lang,viewport,id:world.split('/')[0]+'-'+lang,samples:[],losses:[],reuses:[],screens:{},errors:[],status:'NOT_RUN'};let ctx,page,video;const seen=new Map();
 try{
 ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block',recordVideo:{dir:out+'/raw-video',size:viewport}});page=await ctx.newPage();video=page.video();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(String(e)));
 await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang='+lang+'&starter='+world);
 await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(world);await page.locator('#mobile-start-button').click();
 await page.waitForFunction(t=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=t;},design.startTick,{timeout:120000});
 await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await settled(page);
 const initial=await read(page);assert.equal(initial.scene.starter,world);assert.equal(initial.scene.seed,design.seed);assert.equal(initial.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(initial.aid.enabled,false);
 const candidate=initial.roster.filter(eligible).sort((a,b)=>a.energy-b.energy||a.slot-b.slot||a.birthTick-b.birthTick)[0];assert.ok(candidate,'no eligible natural target');
 await page.locator('#lite-focus-select').selectOption(key(candidate));await settled(page);await page.waitForFunction(()=>window.__ARENA_RPC__.getCreatureFocus().marker.visible);
 const focus=await read(page),identity={epoch:focus.focus.epoch,slot:candidate.slot,birthTick:candidate.birthTick};row.identity=identity;
 assert.equal(focus.focus.target.slot,identity.slot);assert.equal(focus.focus.target.birthTick,identity.birthTick);assert.deepEqual(focus.roster,initial.roster);assert.deepEqual(focus.energy,initial.energy);
 const shot=async label=>{const file=row.id+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+file});row.screens[label]={file,sha256:H(bytes)};};
 await shot('selected');await page.evaluate(()=>window.__ARENA_RPC__.setNightVisibility(true));await page.locator('#lite-pause').click();
 let previous=focus.sampleTick,begin=performance.now(),cleared=false;
 while(row.samples.length<design.maxSamples&&performance.now()-begin<design.wallLimitMs&&previous<design.maxTick){
  await page.waitForFunction(t=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.telemetry.tick>t;},previous,{timeout:20000,polling:50});
  await settled(page);const s=await read(page);assert.equal(s.phase,'running');assert.ok(s.sampleTick>previous);assert.equal(s.backend,initial.backend);assert.equal(s.scene.seed,design.seed);
  const target=s.roster.find(r=>key(r)===key(identity)&&eligible(r));const replacement=s.roster.find(r=>r.slot===identity.slot&&r.birthTick!==identity.birthTick);
  if(!cleared&&target){assert.ok(s.focus.target,'lost live eligible identity');assert.equal(s.focus.target.slot,identity.slot);assert.equal(s.focus.target.birthTick,identity.birthTick);assert.equal(s.focus.target.epoch,identity.epoch);assert.deepEqual(s.focus.target.position,target.position);if(s.focus.marker.visible){assert.equal(s.marker.hidden,false);assert.ok(Math.hypot(s.marker.x-s.focus.marker.x,s.marker.y-s.focus.marker.y)<=design.markerToleranceCssPx);}}
  else if(!cleared){assert.equal(s.focus.target,null,'stale target not cleared');assert.equal(s.focus.reason,'NOT_OBSERVED');assert.equal(s.marker.hidden,true);cleared=true;row.losses.push({tick:s.sampleTick,identity,reason:s.focus.reason,replacement:replacement??null});await shot('natural-loss');}
  else {assert.equal(s.focus.target,null,'silent reselection after loss');assert.equal(s.marker.hidden,true);}
  if(replacement&&!row.reuses.some(x=>x.birthTick===replacement.birthTick)){let rejected=false;try{await page.evaluate(id=>window.__ARENA_RPC__.setCreatureFocus(id),identity);}catch{rejected=true;}assert.ok(rejected,'stale identity admitted after slot reuse');row.reuses.push({tick:s.sampleTick,slot:replacement.slot,birthTick:replacement.birthTick});}
  for(const r of s.roster){const old=seen.get(r.slot);if(old&&old.birthTick!==r.birthTick)row.observedRosterReuses=(row.observedRosterReuses??0)+1;seen.set(r.slot,{birthTick:r.birthTick});}
  row.samples.push(s);previous=s.sampleTick;await save();
 }
 row.wallElapsedMs=performance.now()-begin;assert.ok(row.samples.length>=design.minSamples);assert.ok(previous-focus.sampleTick>=design.minProgress);
 await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await settled(page);await shot('end');
 row.status='PASS_MEASUREMENT_ONLY';row.naturalLossStatus=cleared?'OBSERVED_AND_CLEARED':'NOT_OBSERVED';row.selectedSlotReuseStatus=row.reuses.length?'OBSERVED_AND_STALE_REJECTED':'NOT_OBSERVED';row.tickRate=(previous-focus.sampleTick)/(row.wallElapsedMs/1000);assert.deepEqual(row.errors,[]);
 }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
 finally{await ctx?.close();if(video){try{const file=row.id+'.webm';await video.saveAs(out+'/'+file);row.video={file,sha256:H(await readFile(out+'/'+file))};}catch(e){row.status='FAIL';row.videoError=String(e);}}rows.push(row);await save();}
 }
 receipt.status=rows.length===2&&rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_DIAGNOSTIC':'FAIL';
 console.log(JSON.stringify({lane,rows:rows.map(r=>({id:r.id,status:r.status,error:r.error,samples:r.samples.length,tickRate:r.tickRate,naturalLossStatus:r.naturalLossStatus,selectedSlotReuseStatus:r.selectedSlotReuseStatus,observedRosterReuses:r.observedRosterReuses}))},null,2));assert.equal(receipt.status,'PASS_DIAGNOSTIC');
}finally{await browser.close();await server.close();await save();}
