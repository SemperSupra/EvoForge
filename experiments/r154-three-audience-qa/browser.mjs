// Read-only artifact QA; isolated browser sessions can exercise existing Play.
// Capture actual visual outcomes and negative witnesses, not a release PASS.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='r154-compact-qa-'+lane;
const cases=[
 {name:'studio-compact',profile:'studio',mode:'play',viewport:{width:960,height:720},touch:false,sceneLab:true},
 {name:'studio-tablet',profile:'studio',mode:'play',viewport:{width:1024,height:768},touch:true,sceneLab:true}
];
await mkdir(out,{recursive:true});const {base,close}=await serve();let browser;const rows=[];
const read=page=>page.evaluate(()=>{
 const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),k=s.knobs.state;
 return {phase:s.phase,tick:s.tick,mode:s.mode,device:k.deviceProfile,pitch:k.camPitch,center:[k.camCenterX,k.camCenterZ],worldTool:k.worldTool,laser:w.effective.laser,revision:w.settings.revision,profile:a.getPresentationProfile(),api:Object.keys(a),warnings:a.getRuntimeWarnings(),submitted:s.visual.submittedCamera,status:document.getElementById('tool-status').textContent,innerStatus:document.getElementById('world-control-status').textContent,scope:document.getElementById('laser-scope').value,draws:window.__qaDraws};
});
const layout=page=>page.evaluate(()=>{
 const ids=['world-tool-dock','strike-panel','world-control-panel','viewport-tool-stack','camera-controls','hud-left','hud-right','lite-toolbar','lite-docks'];
 const controls=[...document.querySelectorAll('#world-tool-dock button,#world-tool-dock input,#world-tool-dock select,#lite-toolbar button,#camera-controls button')].map(e=>{const b=e.getBoundingClientRect();return {id:e.id,name:e.getAttribute('aria-label')||e.textContent.trim()||e.labels?.[0]?.textContent?.trim()||'',w:b.width,h:b.height,visible:!!(b.width&&b.height)&&getComputedStyle(e).visibility!=='hidden',disabled:e.disabled};});
 return {overflow:document.documentElement.scrollWidth-innerWidth,panels:Object.fromEntries(ids.map(id=>{const el=document.getElementById(id),b=el.getBoundingClientRect(),s=getComputedStyle(el);return [id,{bounds:[b.x,b.y,b.width,b.height],scroll:el.scrollHeight,client:el.clientHeight,visible:b.width>0&&b.height>0&&s.visibility!=='hidden'&&s.display!=='none'}]})),controls};
});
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
   window.__qaDraws={guardian:0,foundationOrRim768:0,terrain64:0,lite6144:0,renderBundles:0};
   const count=(n,i)=>{const d=window.__qaDraws;if(n===768&&i===8)d.guardian++;if(n===768&&i===1)d.foundationOrRim768++;if(n===24576&&i===1)d.terrain64++;if(n===6144&&i===1)d.lite6144++;};
   for(const [proto,fn,offset] of [[globalThis.WebGL2RenderingContext?.prototype,'drawArraysInstanced',2],[globalThis.GPURenderPassEncoder?.prototype,'draw',0],[globalThis.GPURenderBundleEncoder?.prototype,'draw',0]]){try{if(!proto?.[fn])continue;const old=proto[fn];proto[fn]=function(...a){count(a[offset],a[offset+1]??1);return old.apply(this,a);};}catch{}}
   try{const p=globalThis.GPURenderPassEncoder?.prototype;if(p?.executeBundles){const old=p.executeBundles;p.executeBundles=function(...a){window.__qaDraws.renderBundles++;return old.apply(this,a);};}}catch{}
  });
  const row={...c,lane,status:'NOT_RUN',screens:{},observations:{},errors:[]};let page;
  try{
   page=await ctx.newPage();page.setDefaultTimeout(12000);if(native&&c.touch)await configureNativeInput(ctx,page,true,'r154-qa');
   page.on('pageerror',e=>row.errors.push(e.message));
   const snap=async label=>{await page.waitForTimeout(400);const bytes=await page.screenshot({path:out+'/'+c.name+'-'+label+'.png'});row.screens[label]={sha256:createHash('sha256').update(bytes).digest('hex'),state:await read(page),layout:await layout(page)};};
   const click=id=>page.locator('#'+id).click();
   await page.goto(base+'experiences/alife/index.html?profile='+c.profile+'&mode='+c.mode+'&backend='+(native?'webgpu':'webgl2')+'&lang=en&seed=42'+(c.sceneLab?'&sceneLab=1':''));
   await page.waitForFunction(()=>window.__ARENA_RPC__&&['awaiting-start','running','error'].includes(window.__ARENA_RPC__.getState().phase),null,{timeout:60000});
   if(await page.locator('#mobile-start').isVisible()){
    if(c.profile==='studio'){
     await snap('before-graphics-probe');await click('mobile-check-graphics');
     await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled,null,{timeout:30000});
    }
    if(await page.locator('#scene-starter').isVisible())await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
    await snap('start');await click('mobile-start-button');
   }
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='error'||s.tick>=15;},null,{timeout:120000});
   row.initial=await read(page);await snap('home');assert.equal(row.initial.phase,'running');
   if(c.profile==='studio'){
    await click('cam-interact');await snap('tools-open');
    await page.locator('#world-control-panel summary').click();await snap('expanded');
    await click('laser-aim');await snap('aim-armed');
    row.observations.visibleTargets=await targets(page);
    if(row.observations.visibleTargets.length){const t=row.observations.visibleTargets[0];await page.mouse.move(t.px,t.py);await snap('aim-hover');await page.mouse.click(t.px,t.py);await snap('aim-placed');}
    await click('laser-stop');await snap('stop');await click('laser-aim');await snap('aim-off-armed');
    const second=await targets(page);if(second.length){await page.mouse.click(second[0].px,second[0].py);await snap('aim-while-off');}
    row.observations.api=await page.evaluate(()=>{const a=window.__ARENA_RPC__,r=a.getWorldControls().settings.revision,out={};const attempt=(k,f)=>{try{const v=f();out[k]={ok:true,value:v?.effective?.laser??v}}catch(e){out[k]={ok:false,error:String(e)}}};attempt('valid',()=>a.setWorldControls({expectedRevision:r,laser:{scope:'all',x:3,z:0,strength:.55,power:0,armed:false}}));attempt('stale',()=>a.setWorldControls({expectedRevision:r,laser:{scope:'off'}}));attempt('invalid',()=>a.setWorldControls({laser:{scope:'all',x:20,z:20}}));attempt('stop',()=>a.setWorldControls({laser:{scope:'off',armed:false}}));return out;});
    await snap('api-stop');
    // Re-arm valid attraction and close its settings drawer; inspect hidden
    // pending targeting. Escape is a separate action from stopping a beacon.
    await page.locator('#laser-scope').selectOption('all');await click('laser-aim');await click('cam-interact');await snap('drawer-closed-armed');
    await page.keyboard.press('Escape');await snap('escape');
    await click('cam-under');await snap('low-view');
   }else{
    await click('lite-controls-toggle');await snap('controls');await click('lite-controls-toggle');
    const {width:w,height:h}=c.viewport;await page.mouse.move(w*.5,h*.76);await page.mouse.down();await page.mouse.move(w*.5,h*.32,{steps:12});await page.mouse.up();await snap('low-view');
    row.observations.observeMutationRejection=await page.evaluate(()=>{try{window.__ARENA_RPC__.setWorldControls({laser:{scope:'all',x:3,z:0}});return 'unexpectedly accepted';}catch(e){return String(e)}});
   }
   row.status='AUDITED';
  }catch(e){row.status='INCOMPLETE';row.error=String(e);await page?.screenshot({path:out+'/'+c.name+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows,scope:'actual browser audit, no product mutation or physical device acceptance'},null,2));await ctx.close();}
 }
 console.log('R154_QA '+JSON.stringify(rows.map(r=>({name:r.name,status:r.status,error:r.error,device:r.initial?.device,mode:r.initial?.mode,screens:Object.keys(r.screens),api:r.observations.api,observeRejection:r.observations.observeMutationRejection,aimOff:r.screens['aim-while-off']?.state,low:r.screens['low-view']?.state?.draws}))));
 assert.ok(rows.some(r=>r.status==='AUDITED'),'No usable audit case');
}finally{await browser?.close();await close();}
