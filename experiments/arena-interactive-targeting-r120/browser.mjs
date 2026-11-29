import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {configureNativeInput} from '../native-input-r107.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
const lane=process.argv[2],native=lane==='metal',out='arena-interactive-targeting-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(out,{recursive:true});const {base,close}=await serve();
let browser;const rows=[],errors=[];
try{
 browser=await (lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 const context=await browser.newContext({viewport:{width:1280,height:960},hasTouch:true,serviceWorkers:'block'});
 const page=await context.newPage();if(native)await configureNativeInput(context,page,true,'interactive-targeting');
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'experiences/alife/index.html?mode=play&profile=smoke&seed=42&backend='+(native?'webgpu':'webgl2'));
 await page.locator('#mobile-start').waitFor({state:'visible'});
 await page.locator('#mobile-check-graphics').click();
 await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);
 await page.locator('#mobile-start-button').click();
 const state=()=>page.evaluate(()=>({state:window.__ARENA_RPC__.getState(),controls:window.__ARENA_RPC__.getWorldControls(),graphics:window.__ARENA_RPC__.getCapabilities()}));
 const wait=pred=>page.waitForFunction(pred,null,{timeout:120000});
 const patch=x=>page.evaluate(x=>window.__ARENA_RPC__.setWorldControls(x),x);
 const pause=x=>page.evaluate(x=>window.__ARENA_RPC__.setPaused(x),x);
 await wait(()=>{const r=window.__ARENA_RPC__,s=r.getState();return s.phase==='error'||s.telemetry.tick>=15&&r.getWorldControls().rosterTick>=15;});
 let v=await state();assert.equal(v.state.phase,'running',v.state.error);
 assert.equal(v.graphics.activeBackend,native?'webgpu':'cpu-wasm-webgl2');
 await pause(true);await page.waitForTimeout(300);
 await page.locator('#cam-interact').click();await page.locator('#world-control-panel > summary').click();
 // Derive expected screen coordinates from the submitted view and measured
 // roster, independently of the picker; choose an unobscured, isolated hit.
 const hit=await page.evaluate(()=>{
  const canvas=document.getElementById('canvas'),rect=canvas.getBoundingClientRect(),view=lastSubmittedCamera;
  const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch),f=arenaViewLens(view.aspect).verticalHalfTan;
  const right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp];
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const project=position=>{const r=position.map((x,i)=>x-view.eye[i]),d=dot(r,forward);return {x:rect.left+rect.width*(.5+.5*dot(r,right)/(d*f*view.aspect)),y:rect.top+rect.height*(.5-.5*dot(r,up)/(d*f))};};
  const points=window.__ARENA_RPC__.getWorldControls().roster.filter(r=>r.position).map(r=>({...project(r.position),slot:r.slot,birthTick:r.birthTick}));
  return points.find(p=>document.elementFromPoint(p.x,p.y)===canvas&&points.every(q=>q.slot===p.slot||Math.hypot(q.x-p.x,q.y-p.y)>3));
 });
 assert.ok(hit,'no isolated measured creature on visible canvas');
 await page.locator('#laser-pick').click();await page.mouse.click(hit.x,hit.y);
 assert.equal(await page.locator('#laser-scope').inputValue(),'individual');
 assert.equal(await page.locator('#laser-individual').inputValue(),hit.slot+':'+hit.birthTick);
 assert.equal((await state()).controls.settings.laser.scope,'legacy','picking alone must not apply designator');
 rows.push({scenario:'direct living creature selection',pass:true,slot:hit.slot,birthTick:hit.birthTick});
 // Find two valid points on visible terrain from submitted projection.
 const path=await page.evaluate(()=>{
  const canvas=document.getElementById('canvas'),rect=canvas.getBoundingClientRect(),view=lastSubmittedCamera;
  const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch),f=arenaViewLens(view.aspect).verticalHalfTan;
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp];
  const ps=[];for(const [x,z] of [[3,0],[-3,0],[0,3],[0,-3],[3,3],[-3,-3],[-3,3],[3,-3]]){
   const r=[x,surface(x,z),z].map((v,i)=>v-view.eye[i]),d=dot(r,forward);
   const q={x:rect.left+rect.width*(.5+.5*dot(r,right)/(d*f*view.aspect)),y:rect.top+rect.height*(.5-.5*dot(r,up)/(d*f)),world:[x,z]};
   if(document.elementFromPoint(q.x,q.y)===canvas)ps.push(q);
  }
  for(const a of ps)for(const b of ps)if(Math.hypot(a.x-b.x,a.y-b.y)>70)return [a,b];return null;
 });
 assert.ok(path,'no visible terrain pair');
 await page.locator('#laser-scope').selectOption('all');
 await page.locator('#laser-strength').fill('1');await page.locator('#laser-power').fill('1');await page.locator('#laser-armed').check();
 await page.locator('#laser-aim').click();
 // Close the tools panel by its header only if the drag needs space: leave
 // selected aiming tool active, do not use Scene View (which disarms it).
 await pause(false);
 await page.mouse.move(path[0].x,path[0].y);await page.mouse.down();
 await wait(()=>window.__ARENA_RPC__.getWorldControls().effective.laser.heating>0);
 const start=await state();assert.equal(start.controls.settings.laser.scope,'all');
 await page.mouse.move(path[1].x,path[1].y,{steps:12});await page.waitForTimeout(80);
 await page.mouse.move(path[1].x+1,path[1].y);
 await page.waitForFunction(p=>{const l=window.__ARENA_RPC__.getWorldControls().settings.laser;return Math.hypot(l.x-p[0],l.z-p[1])<.5;},path[1].world,{timeout:10000});
 const end=await state();assert.ok(Math.hypot(end.controls.settings.laser.x-start.controls.settings.laser.x,end.controls.settings.laser.z-start.controls.settings.laser.z)>1);
 assert.equal(end.controls.effective.laser.heating,1);
 await page.mouse.up();const released=await state();assert.equal(released.controls.effective.laser.heating,0);assert.equal(released.controls.settings.laser.armed,false);assert.equal(released.controls.settings.laser.scope,'all');
 rows.push({scenario:'actual press/drag/release',pass:true,start:start.controls.settings.laser,end:end.controls.settings.laser,released:released.controls.settings.laser});
 // Measure actual movement with a paired deterministic reset and a stationary
 // strong designator. Natural constraints may prevent every individual from
 // approaching; do not infer perfect control from accepted commands.
 await pause(true);await page.evaluate(()=>window.__ARENA_RPC__.setKnobs({pillarCount:0}));
 async function trial(scope){
  await patch({laser:{scope, x:4.5,z:0,strength:1,power:0,armed:false},cycle:{enabled:false}});
  await page.evaluate(()=>window.__ARENA_RPC__.resetEcosystem());
  await wait(()=>{const r=window.__ARENA_RPC__;return r.getState().phase==='paused'&&r.getWorldControls().rosterTick===0;});
  const initial=(await state()).controls.roster;
  await pause(false);
  await wait(()=>{const r=window.__ARENA_RPC__;return r.getState().phase==='error'||r.getWorldControls().rosterTick>=60;});
  await pause(true);const final=await state();assert.equal(final.state.phase,'paused',final.state.error);
  const pairs=initial.map(a=>({a,b:final.controls.roster.find(b=>b.slot===a.slot&&b.birthTick===a.birthTick)})).filter(x=>x.a.position&&x.b?.position);
  assert.ok(pairs.length>0);
  const distance=p=>Math.hypot(p[0]-4.5,p[2]);
  return {scope,sampleTick:final.controls.rosterTick,matched:pairs.length,meanProgress:pairs.reduce((s,x)=>s+distance(x.a.position)-distance(x.b.position),0)/pairs.length,meanDisplacement:pairs.reduce((s,x)=>s+Math.hypot(x.b.position[0]-x.a.position[0],x.b.position[2]-x.a.position[2]),0)/pairs.length};
 }
 const off=await trial('off'),all=await trial('all');assert.ok(Number.isFinite(off.meanProgress)&&Number.isFinite(all.meanProgress));
 rows.push({scenario:'matched seed steering observation',scope:'measured motion; exploratory; not bit-identical cross-backend or a guaranteed convergence threshold',off,all,progressDelta:all.meanProgress-off.meanProgress});
 await page.screenshot({path:out+'/targeting.png'});assert.deepEqual(errors,[]);
 console.log('INTERACTIVE_TARGETING_RECEIPT '+JSON.stringify({lane,rows,errors}));await context.close();
}catch(e){console.log('INTERACTIVE_TARGETING_FAILURE '+JSON.stringify({lane,error:String(e),rows,errors}));throw e;}
finally{await browser?.close();await close();await writeFile(out+'/receipt.json',JSON.stringify({lane,rows,errors},null,2));}
