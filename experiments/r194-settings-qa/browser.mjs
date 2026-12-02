import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {configureNativeInput} from '../native-input-r107.mjs';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',out='r194-evidence',rows=[],backend=native?'webgpu':'webgl2';
await mkdir(out,{recursive:true});const {base,close}=await serve();let browser;
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,source:process.env.GITHUB_SHA,physicalDevice:false,rows},null,2));
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const viewport of [{width:1024,height:768},{width:1280,height:720},{width:1440,height:900}])for(const theme of ['light','dark']){
  const id=viewport.width+'x'+viewport.height+'-'+theme,row={id,viewport,theme,status:'NOT_RUN',screens:{},errors:[],controls:[]};let page;
  const touch=viewport.width===1024,ctx=await browser.newContext({viewport,hasTouch:touch,deviceScaleFactor:1,serviceWorkers:'block',colorScheme:theme});
  try{
   page=await ctx.newPage();page.setDefaultTimeout(20000);if(native&&touch)await configureNativeInput(ctx,page,true,'r194');
   page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();
   const shot=async label=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const png=await page.screenshot({path:out+'/'+id+'-'+label+'.png'});row.screens[label]={sha256:createHash('sha256').update(png).digest('hex')};};
   const visibleRect=async selector=>{const el=page.locator(selector);await el.scrollIntoViewIfNeeded();const r=await el.boundingBox();assert.ok(r&&r.width>0&&r.height>0,selector+' has no layout');assert.ok(r.x>=-1&&r.y>=-1&&r.x+r.width<=viewport.width+1&&r.y+r.height<=viewport.height+1,selector+' outside viewport '+JSON.stringify(r));const center=await el.evaluate(e=>{const b=e.getBoundingClientRect(),t=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return t===e||e.contains(t);});assert.ok(center,selector+' obscured');row.controls.push({selector,rect:r});};
   const open=async id=>{const detail=page.locator('#'+id);if(!await detail.evaluate(e=>e.open))await detail.locator(':scope > summary').click();assert.ok(await detail.evaluate(e=>e.open));await visibleRect('#'+id+' > summary');};
   const closeDetail=async id=>{const detail=page.locator('#'+id);if(await detail.evaluate(e=>e.open))await detail.locator(':scope > summary').click();};
   await page.goto(base+'experiences/alife/index.html?sceneLab=1&profile=studio&mode=play&backend='+backend+'&lang=en&seed=42');await page.locator('#mobile-start').waitFor({state:'visible'});await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await click('mobile-start-button');await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getState().phase),'running');await click('btn-pause');await page.waitForTimeout(500);await click('cam-interact');assert.ok(await page.locator('#strike-panel').isVisible());await shot('settings-open');
   const dock=await page.locator('#world-tool-dock').boundingBox(),panel=await page.locator('#strike-panel').boundingBox(),camera=await page.locator('#camera-controls').boundingBox();assert.ok(panel.x>=dock.x-1&&panel.x+panel.width<=dock.x+dock.width+1&&panel.height>=44,'settings must remain inside dock');assert.ok(camera.y>=0&&camera.y+camera.height<=viewport.height+1,'camera panel below viewport');assert.ok(dock.y+dock.height<=camera.y+1,'dock and camera overlap');
   for(const id of ['strike-meteor','strike-lightning','strike-x','strike-z','strike-place','strike-mineral'])await visibleRect('#'+id);
   await open('world-control-panel');for(const [section,controls] of [['spawn-settings',['spawn-species','spawn-enabled','spawn-x','spawn-z','spawn-spread','spawn-apply','spawn-aim']],['laser-settings',['laser-scope','laser-species','laser-individual','laser-x','laser-z','laser-strength','laser-power','laser-armed','laser-apply','laser-aim','laser-stop']],['day-settings',['day-enabled','day-frozen','day-phase','day-period','day-amplitude','day-apply']]]){
    await open(section);for(const field of controls){const el=page.locator('#'+field);if(await el.isEnabled())await visibleRect('#'+field);const label=await el.evaluate(e=>e.getAttribute('aria-label')||e.textContent?.trim()||[...(e.labels??[])].map(l=>l.textContent.trim()).join(' '));assert.ok(label,field+' missing accessible name');}
    await shot(section);await closeDetail(section);}
   assert.equal(await page.getByRole('combobox',{name:'Spawn species',exact:true}).count(),0,'closed detail should not be exposed in accessible tree');await open('spawn-settings');assert.equal(await page.getByRole('combobox',{name:'Spawn species',exact:true}).count(),1);await closeDetail('spawn-settings');await closeDetail('world-control-panel');
   await open('environment-panel');for(const field of ['edge-open','mineral-toxicity','weather-kind','weather-strength','weather-heading','weather-duration','weather-apply','weather-clear','eruption-strength','eruption-duration','eruption-start','eruption-stop']){await visibleRect('#'+field);const label=await page.locator('#'+field).evaluate(e=>e.getAttribute('aria-label')||e.textContent?.trim()||[...(e.labels??[])].map(l=>l.textContent.trim()).join(' '));assert.ok(label,field);}
   await shot('environment');await closeDetail('environment-panel');
   for(const field of ['cam-orbit','cam-pan','cam-left','cam-right','cam-up','cam-down','cam-in','cam-out','cam-top','cam-under','cam-home'])await visibleRect('#'+field);
   await click('cam-interact');assert.equal(await page.locator('#strike-panel').isVisible(),false);await shot('closed');assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await save();await ctx.close();}
 }
 console.log('R194 '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,controls:r.controls.length}))));
 assert.ok(rows.every(r=>r.status==='PASS'),'Studio settings clipping, reachability or accessibility regression');
}finally{await browser?.close();await close();await save();}
