// Actual renderer and user-input qualification; never physical iPhone evidence.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='observe-r152-'+lane;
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
   page=await ctx.newPage();if(native)await configureNativeInput(ctx,page,true,'r152-bounded-view');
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
   const paused=await read(page);row.screenshots={};row.visualCritic={};
   const shot=async label=>{
    await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),v=s.visual,c=v.submittedCamera;return c&&c.revision===s.knobs.state.viewRevision&&Math.abs(c.pitch-s.knobs.state.camPitch)<1e-8&&c.eye.every((x,i)=>Math.abs(x-v.requestedEye[i])<1e-6);},null,{timeout:10000});
    // Permit bounded presentation frames to reach the compositor; do not retry failed pixels.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))));
    await page.waitForTimeout(100);
    const bytes=await page.screenshot({path:out+'/'+name+'-'+label+'.png'});row.screenshots[label]=createHash('sha256').update(bytes).digest('hex');
    const m=await page.evaluate(async ({b64,cssH})=>{
      const img=await createImageBitmap(await (await fetch('data:image/png;base64,'+b64)).blob());
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const {width:w,height:h}=c,p=ctx.getImageData(0,0,w,h).data;
      let count=0,blue=0,xmin=w,xmax=0,ymin=h,ymax=0;
      for(let y=Math.ceil(60*h/cssH);y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,r=p[i],g=p[i+1],b=p[i+2];if(Math.max(r,g,b)<=25)continue;count++;if(b>r+12&&b>g+5&&b>40)blue++;xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
      img.close();return {coverage:count/(w*h),coldTopShare:blue/Math.max(1,count),coldTopCoverage:blue/(w*h),bounds:[xmin/w,ymin/h,xmax/w,ymax/h]};
    },{b64:bytes.toString('base64'),cssH:viewport.height});
    row.visualCritic[label]=m;
    row.renderedPose??={};row.renderedPose[label]=await page.evaluate(()=>window.__ARENA_RPC__.getState().visual.submittedCamera);
    if(label==='inside-edge'||label==='reentered')assert.ok(m.coldTopShare>=.12&&m.coldTopCoverage>=.005,'cold surface not visibly recovered '+JSON.stringify(m));
    if(label==='outside-low')assert.ok(m.coldTopShare>=.12&&m.coldTopCoverage>=.005,'outside low view lost visible surface '+JSON.stringify(m));
   };
   await shot('top');
   for(let i=0;i<4;i++)await dragDown(page,viewport);
   let s=await read(page);assert.ok(inside(s)&&s.pitch>=.38&&s.pitch<.43,'inside tilt clamp '+JSON.stringify(s));await shot('inside-edge');
   await page.locator('#lite-controls-toggle').click();
   const outward=page.locator('#lite-pad-left [data-pan="down"]');
   for(let i=0;i<24&&inside(await read(page));i++)await outward.click();
   assert.ok(!inside(await read(page)),'visible pan controls did not move pivot outside');
   // Exercise low orbit outside, but do not pan the world completely offscreen.
   await page.locator('#lite-controls-toggle').click();
   for(let i=0;i<4;i++)await dragDown(page,viewport);
   s=await read(page);assert.ok(!inside(s)&&s.pitch>=.25&&s.pitch<=.38,'outside low orbit '+JSON.stringify(s));
   await page.evaluate(()=>document.getElementById('cam-under').click());
   s=await read(page);assert.ok(s.pitch>=.25,'old underside action escaped floor');await shot('outside-low');
   await page.locator('#lite-controls-toggle').click();
   const inward=page.locator('#lite-pad-left [data-pan="up"]');
   for(let i=0;i<32&&!inside(await read(page));i++)await inward.click();
   s=await read(page);assert.ok(inside(s)&&s.pitch>=.38,'reentry '+JSON.stringify(s));
   await page.locator('#lite-controls-toggle').click();await shot('reentered');
   assert.equal((await read(page)).tick,paused.tick,'camera changed paused simulation');
   const idle=await read(page);await page.waitForTimeout(500);const settled=await read(page);
   assert.equal(settled.tick,idle.tick,'paused burst advanced simulation');
   assert.ok(settled.revision-idle.revision<=3,'paused renderer did not settle');
   await page.locator('#lite-pause').click();
   await page.waitForFunction(t=>window.__ARENA_RPC__.getState().tick>t,paused.tick,{timeout:30000});
   assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
   row.status='PASS';row.final=await read(page);
  }catch(e){row.status='FAIL';row.error=String(e);row.snapshot=await page?.evaluate(()=>window.__ARENA_RPC__?.getState()).catch(()=>null);await page?.screenshot({path:out+'/'+name+'-failure.png'}).catch(()=>{});}
  finally{row.pageErrors=errors;row.httpErrors=bad;rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows,physicalDevice:false},null,2));await ctx.close();}
 }
 assert.ok(rows.every(r=>r.status==='PASS'),JSON.stringify(rows.map(r=>({name:r.name,status:r.status,error:r.error}))));
}finally{await browser?.close();await close();}
