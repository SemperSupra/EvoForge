import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',out=resolve('r198-evidence'),root=process.cwd(),rows=[],backend=native?'webgpu':'webgl2',servers={};
await mkdir(out,{recursive:true});assert.ok(['chromium','webkit','metal'].includes(lane));
const hash=b=>createHash('sha256').update(b).digest('hex');
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,artifact:15582784823,scope:'derived research artifact only; no numerical or environment-state changes',rows},null,2));
let browser;
const read=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls();return {tick:s.tick,phase:s.phase,profile:a.getPresentationProfile().id,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,cycle:w.effective.cycle,settings:w.settings,roster:w.roster,view:s.visual.submittedCamera,guardian:document.getElementById('canvas').dataset.guardianDrawn};});
const waitPose=page=>page.waitForFunction(()=>{const s=window.__ARENA_RPC__.getState(),v=s.visual.submittedCamera;return v&&v.revision===s.knobs.state.viewRevision&&Math.abs(v.pitch-s.knobs.state.camPitch)<1e-6&&v.eye.every((x,i)=>Math.abs(x-s.visual.requestedEye[i])<1e-5);},null,{timeout:20000});
const worlds=['coastal/aquatic/lean','cold/land/rich','desert/land/rich'];
try{
 for(const version of ['r195','lowlight']){process.chdir(resolve(root,'paired',version));servers[version]=await serve();}process.chdir(root);
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const world of worlds)for(const version of lane==='webkit'?['lowlight','r195']:['r195','lowlight']){
  const id=version+'-'+world.split('/')[0],row={id,world,version,status:'NOT_RUN',screens:{},errors:[]};let page;
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(e.message));
   const click=async id=>page.locator('#'+id).click();
   await page.goto(servers[version].base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+backend+'&lang=en&seed=42');
   await page.locator('#mobile-start').waitFor({state:'visible'});await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);
   // Keep the original starter-picker result as separate diagnostic evidence.
   // In the legacy Studio scene form, bubbling input can recompute the starter
   // from OLD component fields before the starter change handler runs.
   const selection=()=>page.evaluate(()=>{const v=id=>document.getElementById(id).value;return {starter:v('scene-starter'),world:v('scene-world'),community:v('scene-community'),flora:v('scene-flora'),counts:Array.from({length:6},(_,i)=>v('scene-count-'+i)),status:document.getElementById('scene-status').textContent};});
   row.selection={before:await selection()};await page.locator('#scene-starter').selectOption(world);row.selection.afterStarter=await selection();
   row.selection.starterPickerPass=row.selection.afterStarter.starter===world;
   // Independently configure the documented public component controls.
   // This is a lighting experiment, not a waiver or fix of the starter picker.
   const [habitat,community,flora]=world.split('/');
   await page.locator('#scene-world').selectOption(habitat);
   await page.locator('#scene-community').selectOption(community);
   await page.locator('#scene-flora').selectOption(flora);
   row.selection.beforeStart=await selection();
   assert.equal(row.selection.beforeStart.starter,world,'component controls did not resolve requested starter');
   assert.equal(row.selection.beforeStart.world,habitat);assert.equal(row.selection.beforeStart.community,community);assert.equal(row.selection.beforeStart.flora,flora);
   await click('mobile-start-button');await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().telemetry.tick>=30,null,{timeout:120000});
   await click('btn-pause');await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(500);await click('cam-home');await waitPose(page);const initial=await read(page);assert.equal(initial.profile,'studio');assert.equal(initial.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(initial.scene.starter,world);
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
 const pairs=[];for(const world of worlds){const a=rows.find(r=>r.world===world&&r.version==='r195'),b=rows.find(r=>r.world===world&&r.version==='lowlight');if(a?.status==='PASS'&&b?.status==='PASS'){const comparisons={};for(const k of Object.keys(a.screens)){const x=a.screens[k],y=b.screens[k];assert.deepEqual(x.state.cycle,y.state.cycle,'environmental light or irradiance changed');comparisons[k]={baseline:x.pixel,variant:y.pixel,matchedTick:x.state.tick===y.state.tick};}pairs.push({world,comparisons});}}
 await writeFile(out+'/pairs.json',JSON.stringify(pairs,null,2));
 console.log('R198 '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,selection:r.selection,screens:Object.keys(r.screens)}))));
 assert.equal(pairs.length,worlds.length);assert.ok(rows.every(r=>r.status==='PASS'),'Incomplete rendering comparison');
}finally{await browser?.close();for(const s of Object.values(servers))await s.close();await save();}
