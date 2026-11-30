// R155 actual renderer/interaction regression. Audit failures are preserved.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='r155-qa-'+lane;
const cases=[{id:'desktop',profile:'studio',mode:'play',viewport:{width:1440,height:900},touch:false},{id:'tablet',profile:'studio',mode:'play',viewport:{width:1024,height:768},touch:true},{id:'portrait',profile:'observe-lite',mode:'observe',viewport:{width:390,height:844},touch:true},{id:'landscape',profile:'observe-lite',mode:'play',viewport:{width:730,height:245},touch:true}];
await mkdir(out,{recursive:true});const {base,close}=await serve();let browser;const rows=[];
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState();return {phase:s.phase,tick:s.tick,pitch:s.knobs.state.camPitch,peek:s.knobs.state.guardianPeek,profile:a.getPresentationProfile(),cap:a.getActionCapabilities(),action:a.getActionState(),view:s.visual.submittedCamera,draws:window.__qaDraws,status:document.getElementById('tool-status').textContent};});
const targets=page=>page.evaluate(()=>{
 const s=window.__ARENA_RPC__.getState(),k=s.knobs.state,v=s.visual.submittedCamera,b=document.getElementById('canvas').getBoundingClientRect();if(!v||k.arenaFamily!==0)return [];
 const sy=Math.sin(v.yaw),cy=Math.cos(v.yaw),sp=Math.sin(v.pitch),cp=Math.cos(v.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=Math.tan(Math.PI/8)/Math.max(.25,Math.min(1,v.aspect)),out=[];
 for(const r of [k.arenaRadius*.35,k.arenaRadius*.5,k.arenaRadius*.65])for(let j=0;j<16;j++){const a=j*Math.PI/8,x=r*Math.cos(a),z=r*Math.sin(a),seed=k.seed*.137,y=k.bowlSlope*(r*r*.07-1.2)+Math.sin(x*.85+seed)*Math.cos(z*.85-seed)*.14;
  const d=[x-v.eye[0],y-v.eye[1],z-v.eye[2]],dot=q=>q.reduce((sum,a,i)=>sum+a*d[i],0),w=dot(forward),px=b.left+(1+dot(right)/w/f/v.aspect)*b.width/2,py=b.top+(1-dot(up)/w/f)*b.height/2;
  if(w>0&&px>10&&py>10&&px<innerWidth-10&&py<innerHeight-10&&document.elementFromPoint(px,py)?.id==='canvas')out.push({x,z,px,py});}
 return out;
});

try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const c of cases){
  const ctx=await browser.newContext({viewport:c.viewport,hasTouch:c.touch,deviceScaleFactor:1,serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
   window.__qaDraws={guardian:0,full:0,lite:0,rim:0};
   const count=(n,i)=>{const d=window.__qaDraws;if(n===768&&i===8)d.guardian++;if(n===24576&&i===1)d.full++;if(n===6144&&i===1)d.lite++;if((n===384||n===768)&&i<=2)d.rim++;};
   for(const [proto,fn,offset] of [[globalThis.WebGL2RenderingContext?.prototype,'drawArraysInstanced',2],[globalThis.GPURenderPassEncoder?.prototype,'draw',0],[globalThis.GPURenderBundleEncoder?.prototype,'draw',0]]){try{if(!proto?.[fn])continue;const old=proto[fn];proto[fn]=function(...a){count(a[offset],a[offset+1]??1);return old.apply(this,a);};}catch{}}
  });
  const row={...c,lane,status:'NOT_RUN',screens:{},errors:[]};let page;
  try{
   page=await ctx.newPage();page.setDefaultTimeout(15000);if(native&&c.touch)await configureNativeInput(ctx,page,true,'r155-qa');
   page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();
   const shot=async label=>{await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),v=s.visual,c=v.submittedCamera;return c&&Math.abs(c.pitch-s.knobs.state.camPitch)<1e-8&&c.eye.every((x,i)=>Math.abs(x-v.requestedEye[i])<1e-6);},null,{timeout:10000});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))));await page.waitForTimeout(250);const data=await page.screenshot({path:out+'/'+c.id+'-'+label+'.png'});const state=await read(page);row.screens[label]={sha256:createHash('sha256').update(data).digest('hex'),state};
    if(['placed','rearmed','guardian','guardian-night'].includes(label)){
      const pixels=await page.evaluate(async ({b64,label})=>{
       const img=await createImageBitmap(await (await fetch('data:image/png;base64,'+b64)).blob()),cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;
       const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);const {width:w,height:h}=cv,d=ctx.getImageData(0,0,w,h).data;
       const beacon=document.getElementById('beacon-overlay'),bx=Number(beacon.dataset.x)*w/innerWidth,by=Number(beacon.dataset.y)*h/innerHeight;
       let yellow=0,green=0,blue=0,body=0;
       for(let y=Math.floor(h*.17);y<h*.82;y++)for(let x=Math.floor(w*.15);x<w*.85;x++){
        const i=(y*w+x)*4,r=d[i],g=d[i+1],b=d[i+2];
        if(Math.abs(x-bx)<25*w/innerWidth&&Math.abs(y-by)<30*h/innerHeight&&r>185&&g>175&&b<175&&g-b>35)yellow++;
        if(y>h*.47&&g>=45&&g>r*1.28&&g>b*1.45&&g-r>12)green++;
        if(y<h*.60&&b>r+12&&b>g+5&&b>36)blue++;
        if(y>h*.43&&y<h*.72&&r>30&&r>g&&g>b+8)body++;
       }
       img.close();return {yellow,greenShare:green/(w*h),blueShare:blue/(w*h),bodyShare:body/(w*h)};
      },{b64:data.toString('base64'),label});
      row.screens[label].pixels=pixels;
      if(label==='placed'||label==='rearmed')assert.ok(pixels.yellow>=12,'Beacon marker not visibly bright '+JSON.stringify(pixels));
      else assert.ok(pixels.greenShare>.0005&&pixels.bodyShare>.0005&&pixels.blueShare>.0005,'Guardian, soil or surface not visibly present '+JSON.stringify(pixels));
    }
    return state;};
   await page.goto(base+'experiences/alife/index.html?sceneLab=1&profile='+c.profile+'&mode='+c.mode+'&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed=42');
   await page.locator('#mobile-start').waitFor({state:'visible'});
   if(c.profile==='studio'){await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled,null,{timeout:30000});}
   await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
   if(c.id==='landscape')assert.ok(await page.locator('#r155-mode-notice').isVisible(),'explicit mode downgrade missing');
   await click('mobile-start-button');
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.tick>=30;},null,{timeout:120000});
   if(c.profile==='studio'){await page.evaluate(()=>window.__ARENA_RPC__.setWorldControls({cycle:{enabled:true,frozen:true,phase:.5}}));await click('btn-pause');}else await click('lite-pause');
   const s=await shot('home');assert.equal(s.phase,'paused');assert.ok(s.draws.guardian>0&&s.draws.rim>0,'missing Guardian or rim draw');assert.equal(s.profile.renderDetail.soilThickness,.16);assert.equal(s.profile.renderDetail.terrainTopology,c.profile==='studio'?'polar-128x32-closed-shell':'polar-64x16-closed-shell');
   if(c.profile==='studio'){
    const buttons=await page.locator('#direct-rail button').evaluateAll(es=>es.map(e=>{const b=e.getBoundingClientRect();return {id:e.id,label:e.getAttribute('aria-label')||e.textContent,w:b.width,h:b.height};}));
    row.buttons=buttons;assert.equal(buttons.length,7);assert.ok(buttons.every(b=>b.label&&b.w>=44&&b.h>=44));
    await click('direct-stop');await click('direct-beacon');let armed=await shot('armed');assert.equal(armed.action.selectedTool,'laser');assert.equal(await page.locator('#strike-panel').isVisible(),false);
    const ts=await targets(page);row.targets=ts;assert.ok(ts.length>0,'no unobstructed target');
    await page.mouse.move(ts[0].px,ts[0].py);await shot('hover');await page.mouse.click(ts[0].px,ts[0].py);
    const placed=await shot('placed');assert.equal(placed.action.receipt?.code,'BEACON_ACTIVE');assert.ok(placed.action.laser.active&&placed.action.laser.scope==='all'&&placed.action.laser.heating===0);assert.ok(placed.status.includes('Beacon active'));assert.ok(await page.locator('#beacon-overlay').isVisible(),'visible SVG beacon required');
    await click('direct-stop');const stopped=await shot('stopped');assert.equal(stopped.action.laser.active,false);assert.equal(stopped.action.receipt.code,'BEACON_STOPPED');assert.ok(!(await page.locator('#beacon-overlay').isVisible()));
    await click('direct-beacon');const re=await targets(page);assert.ok(re.length);await page.mouse.click(re[0].px,re[0].py);assert.equal((await shot('rearmed')).action.receipt.code,'BEACON_ACTIVE');
    await click('direct-beacon');await click('cam-interact');const settings=await shot('settings');assert.equal(settings.action.selectedTool,null);await click('cam-interact');
    row.rpc=await page.evaluate(()=>{const a=window.__ARENA_RPC__,r=a.getActionCapabilities().revision;const invalid=a.dispatchWorldAction({action:'beacon.place',expectedRevision:r,scope:'off',x:3,z:0,strength:.5});const valid=a.dispatchWorldAction({action:'beacon.place',expectedRevision:r,scope:'all',x:3,z:0,strength:.7});const stale=a.dispatchWorldAction({action:'beacon.stop',expectedRevision:r});const stop=a.dispatchWorldAction({action:'beacon.stop',expectedRevision:valid.revision});return {invalid,valid,stale,stop};});
    assert.equal(row.rpc.invalid.code,'INVALID_TARGET');assert.equal(row.rpc.valid.code,'BEACON_ACTIVE');assert.equal(row.rpc.stale.code,'STALE_REVISION');assert.equal(row.rpc.stop.code,'BEACON_STOPPED');
    await click('cam-under');
   }else{
    assert.equal(s.cap.admittedMode,'observe');assert.equal(s.cap.features.slosh,false);
    const denied=await page.evaluate(()=>window.__ARENA_RPC__.dispatchWorldAction({action:'beacon.place',expectedRevision:0,scope:'all',x:3,z:0,strength:.5}));assert.equal(denied.code,'MODE_DENIED');row.denied=denied;
    await click('lite-controls-toggle');await click('lite-guardian');
   }
   const peek=await shot('guardian');assert.ok(peek.peek&&peek.pitch>=.22&&peek.pitch<.3&&peek.draws.guardian>0);assert.ok(peek.view.eye.every(Number.isFinite));assert.ok(await page.locator('#guardian-return').isVisible());if(c.profile==='studio')assert.equal(await page.locator('#viewport-tool-stack').isVisible(),false,'Guardian blocked by tool rail');
   if(c.profile==='studio'){await page.evaluate(()=>window.__ARENA_RPC__.setWorldControls({cycle:{enabled:true,frozen:true,phase:0}}));await shot('guardian-night');}
   await click('guardian-return');const returned=await shot('return');assert.equal(returned.peek,false);assert.ok(returned.pitch>.38);if(c.profile==='studio')assert.ok(await page.locator('#viewport-tool-stack').isVisible());
   assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+c.id+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows,scope:'real browser regression, not physical device or human translation acceptance'},null,2));await ctx.close();}
 }
 console.log('R155_QA '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,screens:Object.keys(r.screens)}))));assert.ok(rows.every(r=>r.status==='PASS'),'one or more QA scenarios failed');
}finally{await browser?.close();await close();}
