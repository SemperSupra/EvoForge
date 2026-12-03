import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',out=resolve('r205-evidence'),root=process.cwd(),rows=[],backend=native?'webgpu':'webgl2',servers={};
await mkdir(out,{recursive:true});assert.ok(['chromium','webkit','metal'].includes(lane));
const hash=b=>createHash('sha256').update(b).digest('hex');
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,artifact:15691881323,scope:'derived R201 lighting only; exact paused founder tick 0 and matched observed state, not canonical integration or dynamic-state parity',rows},null,2));
let browser;
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls();return {tick:s.tick,phase:s.phase,profile:a.getPresentationProfile().id,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,cycle:w.effective.cycle,settings:w.settings,roster:w.roster,view:s.visual.submittedCamera,guardian:document.getElementById('canvas').dataset.guardianDrawn};});
const waitPose=page=>page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),v=s.visual.submittedCamera;return v&&v.revision===s.knobs.state.viewRevision&&Math.abs(v.pitch-s.knobs.state.camPitch)<1e-6&&v.eye.every((x,i)=>Math.abs(x-s.visual.requestedEye[i])<1e-5);},null,{timeout:20000});
const worlds=['coastal/aquatic/lean','cold/land/rich','desert/land/rich'];
try{
 for(const version of ['r201','lowlight']){process.chdir(resolve(root,'paired',version));servers[version]=await serve();}process.chdir(root);
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const world of worlds)for(const version of lane==='webkit'?['lowlight','r201']:['r201','lowlight']){
  const id=version+'-'+world.split('/')[0],row={id,world,version,status:'NOT_RUN',screens:{},errors:[]};let page;
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(e.message));
   const click=async id=>page.locator('#'+id).click();
   await page.goto(servers[version].base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+backend+'&lang=en&seed=42');
   await page.locator('#mobile-start').waitFor({state:'visible'});await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
   // R201 canonical candidate has the corrected starter event ordering.
   await page.locator('#scene-starter').selectOption(world);
   assert.equal(await page.locator('#scene-starter').inputValue(),world);
   await click('mobile-start-button');await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().telemetry.tick>=30,null,{timeout:120000});
   await click('btn-pause');await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
   // R190 qualified this real Reset action. Start the render comparison at
   // the deterministic initial scene tick instead of racing a running clock.
   if(await page.locator('#strike-panel').isVisible())await click('cam-interact');
   if(!await page.locator('#hud-right').isVisible())await click('panel-world');
   const session=page.locator('#world-session');if(!await session.evaluate(e=>e.open))await session.locator(':scope > summary').click();
   await click('btn-respawn');await page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState();return s.phase==='paused'&&s.tick===0;},null,{timeout:30000});
   await page.waitForTimeout(600);await click('cam-home');await waitPose(page);
   const initial=await read(page);row.initial=initial;assert.equal(initial.tick,0);
   assert.equal(initial.profile,'studio');assert.equal(initial.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(initial.scene.starter,world);
   const shot=async label=>{await waitPose(page);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));await page.waitForTimeout(200);const b=await page.screenshot({path:out+'/'+id+'-'+label+'.png'});const state=await read(page);assert.equal(state.tick,initial.tick);assert.deepEqual(state.roster,initial.roster);const pixel=await page.evaluate(async s=>{const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+s)).blob());const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);const {data}=g.getImageData(0,0,c.width,c.height);const w=c.width,h=c.height,values=[],green=[];let total=0;for(let y=Math.floor(h*.20);y<Math.floor(h*.90);y++)for(let x=Math.floor(w*.20);x<Math.floor(w*.80);x++){const i=(y*w+x)*4,r=data[i],gg=data[i+1],b=data[i+2],max=Math.max(r,gg,b),min=Math.min(r,gg,b);total++;if(max-min>15&&max>30){values.push(.2126*r+.7152*gg+.0722*b);if(gg>r*1.17&&gg>b*1.17)green.push(.2126*r+.7152*gg+.0722*b);}}const q=(xs,p)=>{xs.sort((a,b)=>a-b);return xs.length?xs[Math.floor((xs.length-1)*p)]:null;};return {foreground:values.length/total,median:q(values,.5),p90:q(values,.9),greenCount:green.length,greenMedian:q(green,.5),greenP90:q(green,.9)};},b.toString('base64'));row.screens[label]={sha256:hash(b),pixel,state};};
   for(const [label,phase] of [['day',.5],['dusk',.72],['night',0],['dawn',.26]]){
    await page.evaluate(phase=>window.__ARENA_RPC__.setWorldControls({cycle:{enabled:true,frozen:true,phase}}),phase);
    await click('cam-home');await shot(label+'-home');await click('cam-under');await shot(label+'-guardian');assert.equal(row.screens[label+'-guardian'].state.guardian,'true');await click('guardian-return');
    const cycle=row.screens[label+'-home'].state.cycle;assert.ok(Math.abs(cycle.phase-phase)<1e-6);
   }
   assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await save();await ctx.close();}
 }
 const pairs=[];for(const world of worlds){const a=rows.find(r=>r.world===world&&r.version==='r201'),b=rows.find(r=>r.world===world&&r.version==='lowlight');if(a?.status==='PASS'&&b?.status==='PASS'){const comparisons={};for(const k of Object.keys(a.screens)){const x=a.screens[k],y=b.screens[k];assert.equal(x.state.tick,0);assert.equal(y.state.tick,0);assert.deepEqual(x.state.scene,y.state.scene,'scene recipe mismatch');assert.deepEqual(x.state.roster,y.state.roster,'observed roster mismatch');assert.deepEqual(x.state.cycle,y.state.cycle,'environmental light or irradiance changed');for(const field of ['eye','pitch','yaw','aspect'])assert.deepEqual(x.state.view[field],y.state.view[field],'submitted camera mismatch '+field);assert.equal(x.state.guardian,y.state.guardian);comparisons[k]={baseline:x.pixel,variant:y.pixel,matchedTick:true,matchedScene:true,matchedRoster:true,matchedCycle:true,matchedCamera:true};}pairs.push({world,comparisons});}}
 await writeFile(out+'/pairs.json',JSON.stringify(pairs,null,2));
 console.log('R205 '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,initialTick:r.initial?.tick,screens:Object.keys(r.screens)}))));
 assert.equal(pairs.length,worlds.length);assert.ok(rows.every(r=>r.status==='PASS'),'Incomplete rendering comparison');
}finally{await browser?.close();for(const s of Object.values(servers))await s.close();await save();}
