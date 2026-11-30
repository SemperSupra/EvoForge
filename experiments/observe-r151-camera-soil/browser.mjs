// Actual renderer and user-input qualification; never physical iPhone evidence.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='observe-r151-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(out,{recursive:true});
const {base,close}=await serve();
let browser;const rows=[];
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),k=s.knobs.state;return {phase:s.phase,tick:s.tick,pitch:k.camPitch,x:k.camCenterX,z:k.camCenterZ,radius:k.arenaRadius,revision:k.viewRevision,backend:a.getCapabilities().activeBackend,profile:a.getPresentationProfile(),warnings:a.getRuntimeWarnings()};});
const inside=s=>Math.hypot(s.x,s.z)<=s.radius+.2+1e-8;
async function dragDown(page,viewport){const x=viewport.width*.5,y=viewport.height*.76;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,viewport.height*.36,{steps:12});await page.mouse.up();}
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const viewport of [{width:390,height:844},{width:730,height:245}]){
  const name=viewport.width+'x'+viewport.height,ctx=await browser.newContext({viewport,deviceScaleFactor:3,hasTouch:true,serviceWorkers:'block'});
  const row={name,lane,status:'NOT_RUN'},errors=[],bad=[];let page;
  try{
   page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'r151-camera-soil');
   page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push({url:r.url(),status:r.status()});});
   await page.goto(base+'experiences/alife/index.html?sceneLab=1&mode=observe&profile=observe-lite&backend='+(native?'webgpu':'webgl2')+'&lang=en');
   await page.locator('#mobile-start').waitFor({state:'visible'});
   await page.locator('#scene-starter').selectOption('cold/land/rich');
   await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.tick>=45;},null,{timeout:120000});
   const start=await read(page);assert.equal(start.phase,'running',JSON.stringify(start));assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');
   assert.equal(start.profile.renderDetail.terrainTopology,'polar-64x16-closed-shell');assert.equal(start.profile.renderDetail.topVertices,6144);
   const t0=performance.now();await page.waitForTimeout(20000);const end=await read(page),elapsed=(performance.now()-t0)/1000;
   row.ticksPerSecond=(end.tick-start.tick)/elapsed;assert.ok(row.ticksPerSecond>=10.8&&row.ticksPerSecond<=12.5,'20s tick rate: '+row.ticksPerSecond);
   await page.locator('#lite-pause').click();
   const paused=await read(page);row.screenshots={};
   const shot=async label=>{await page.waitForTimeout(350);const bytes=await page.screenshot({path:out+'/'+name+'-'+label+'.png'});row.screenshots[label]=createHash('sha256').update(bytes).digest('hex');};
   await shot('top');
   for(let i=0;i<4;i++)await dragDown(page,viewport);
   let s=await read(page);assert.ok(inside(s)&&s.pitch>=0&&s.pitch<.05,'inside tilt clamp '+JSON.stringify(s));await shot('inside-edge');
   await page.locator('#lite-controls-toggle').click();
   const outward=page.locator('#lite-pad-left [data-pan="down"]');
   for(let i=0;i<24&&inside(await read(page));i++)await outward.click();
   assert.ok(!inside(await read(page)),'visible pan controls did not move pivot outside');
   // Move further outside so the continuous transition admits a visible underside.
   for(let i=0;i<3;i++)await outward.click();
   await page.locator('#lite-controls-toggle').click();
   for(let i=0;i<4;i++)await dragDown(page,viewport);
   s=await read(page);assert.ok(!inside(s)&&s.pitch<-.05,'outside underside '+JSON.stringify(s));await shot('outside-underside');
   await page.locator('#lite-controls-toggle').click();
   const inward=page.locator('#lite-pad-left [data-pan="up"]');
   for(let i=0;i<32&&!inside(await read(page));i++)await inward.click();
   s=await read(page);assert.ok(inside(s)&&s.pitch>=0,'reentry '+JSON.stringify(s));
   await page.locator('#lite-controls-toggle').click();await shot('reentered');
   assert.equal((await read(page)).tick,paused.tick,'camera changed paused simulation');
   await page.locator('#lite-pause').click();
   await page.waitForFunction(t=>window.__ARENA_RPC__.getState().tick>t,paused.tick,{timeout:30000});
   assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
   row.status='PASS';row.final=await read(page);
  }catch(e){row.status='FAIL';row.error=String(e);row.snapshot=await page?.evaluate(()=>window.__ARENA_RPC__?.getState()).catch(()=>null);await page?.screenshot({path:out+'/'+name+'-failure.png'}).catch(()=>{});}
  finally{row.pageErrors=errors;row.httpErrors=bad;rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows,physicalDevice:false},null,2));await ctx.close();}
 }
 assert.ok(rows.every(r=>r.status==='PASS'),JSON.stringify(rows.map(r=>({name:r.name,status:r.status,error:r.error}))));
}finally{await browser?.close();await close();}
