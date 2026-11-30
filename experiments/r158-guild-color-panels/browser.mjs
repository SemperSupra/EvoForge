import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';
const lane=process.argv[2],native=lane==='metal',out='r158-qa-'+lane;
const cases=[
 {id:'desktop',profile:'studio',mode:'play',viewport:{width:1440,height:900},touch:false,lang:'en'},
 {id:'tablet',profile:'studio',mode:'play',viewport:{width:1024,height:768},touch:true,lang:'en'},
 {id:'portrait',profile:'observe-lite',mode:'observe',viewport:{width:390,height:844},touch:true,lang:lane==='webkit'?'de':'en'},
 {id:'landscape',profile:'observe-lite',mode:'observe',viewport:{width:730,height:245},touch:true,lang:lane==='metal'?'th':'en'}
];
await mkdir(out,{recursive:true});const {base,close}=await serve();let browser;const rows=[];
const snapshot=page=>page.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),colors=a.getColorPresentation(),roster=a.getWorldControls().roster;return {tick:s.tick,phase:s.phase,telemetry:s.telemetry.tick,mode:colors.mode,palette:colors.palette,counts:colors.guildCounts,bySpecies:colors.bySpecies,sampleTick:colors.sampleTick,roster:roster.map(r=>({slot:r.slot,species:r.species,guild:r.guild,color:r.guildColor,diet:r.diet,tick:r.guildSampleTick})),viewRevision:s.knobs.state.viewRevision,renderMode:s.knobs.state.renderMode,panel:a.getPanelPresentation()};});
const layout=page=>page.evaluate(()=>{const info=id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {id,x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,scroll:e.scrollHeight,client:e.clientHeight,display:s.display,visibility:s.visibility,overflow:e.scrollHeight-e.clientHeight}};return {width:innerWidth,height:innerHeight,life:info('hud-left'),world:info('hud-right'),dock:info('viewport-tool-stack'),scroll:document.documentElement.scrollWidth-innerWidth,sections:[...document.querySelectorAll('.hud-section')].map(e=>({id:e.id,open:e.open,summary:e.querySelector('summary').getBoundingClientRect().height}))};});
const settle=async page=>{await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))));await page.waitForTimeout(250);};
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const c of cases){const ctx=await browser.newContext({viewport:c.viewport,hasTouch:c.touch,deviceScaleFactor:1,serviceWorkers:'block',colorScheme:'dark'});const row={...c,lane,status:'NOT_RUN',screens:{},errors:[]};let page;
 try{page=await ctx.newPage();page.setDefaultTimeout(15000);if(native&&c.touch)await configureNativeInput(ctx,page,true,'r158-qa');page.on('pageerror',e=>row.errors.push(e.message));
 const click=id=>page.locator('#'+id).click();
 const shot=async name=>{await settle(page);const bytes=await page.screenshot({path:out+'/'+c.id+'-'+name+'.png'});row.screens[name]={sha256:createHash('sha256').update(bytes).digest('hex'),layout:await layout(page)};return bytes;};
 await page.goto(base+'experiences/alife/index.html?sceneLab=1&profile='+c.profile+'&mode='+c.mode+'&backend='+(native?'webgpu':'webgl2')+'&lang='+c.lang+'&seed=42');await page.locator('#mobile-start').waitFor({state:'visible'});
 if(c.profile==='studio'){await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled,null,{timeout:30000});}
 await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await click('mobile-start-button');
 await page.waitForFunction(()=>{const a=window.__ARENA_RPC__,s=a?.getState();return s?.phase==='error'||(s?.telemetry?.sampled&&s.telemetry.tick>=30);},null,{timeout:120000});
 if(c.profile==='studio')await click('btn-pause');else await click('lite-pause');
 await settle(page);const initial=await snapshot(page);row.initial=initial;assert.equal(initial.phase,'paused');assert.equal(initial.mode,'accents');assert.equal(initial.sampleTick,initial.telemetry);assert.ok(initial.roster.length>0);
 const totals={herbivore:0,carnivore:0,scavenger:0,omnivore:0};for(const r of initial.roster){assert.ok(Object.hasOwn(totals,r.guild));assert.equal(r.color,initial.palette[r.guild].color);assert.equal(r.tick,initial.sampleTick);assert.equal(r.diet.length,4);totals[r.guild]++;}
 assert.deepEqual(totals,initial.counts);assert.deepEqual(Object.fromEntries(Object.keys(totals).map(k=>[k,initial.bySpecies.reduce((sum,v)=>sum+v[k],0)])),totals);
 if(c.profile==='studio'){
   if(!(await page.locator('#hud-left').isVisible()))await click('panel-life');
   if(c.id==='desktop'&&!(await page.locator('#hud-right').isVisible()))await click('panel-world');
   const l=await layout(page);row.initialLayout=l;
   await shot('default');
   assert.ok(l.life.bottom>=l.height-10&&l.life.h>l.height*.70,'life panel not full height');
   assert.ok(l.life.overflow<=2,'default life panel scrollbar '+l.life.overflow);
   if(l.world.display!=='none'&&l.world.visibility!=='hidden'){assert.ok(l.world.bottom>=l.height-10&&l.world.h>l.height*.70);assert.ok(l.world.overflow<=2);assert.ok(l.dock.x>=l.life.x+l.life.w&&l.dock.x+l.dock.w<=l.world.x,'dock intersects side panel');}
   assert.ok(l.scroll<=1);
   await page.locator('#life-inspection summary').click();assert.equal((await snapshot(page)).panel.sections['life-inspection'],true);
   await page.locator('#life-inspection summary').focus();await page.keyboard.press('Enter');assert.equal((await snapshot(page)).panel.sections['life-inspection'],false);
   await click('life-collapse-all');assert.ok(Object.entries((await snapshot(page)).panel.sections).filter(([k])=>k.startsWith('life-')).every(([,v])=>!v));assert.ok((await layout(page)).life.overflow<=2);await shot('collapsed');
   await page.locator('#life-guilds summary').click();assert.equal((await snapshot(page)).panel.sections['life-guilds'],true);
   await click('mode-species');assert.equal((await snapshot(page)).mode,'species');await shot('species');
   await click('mode-guild');assert.equal((await snapshot(page)).mode,'guild');await shot('guild');
   await click('mode-accents');assert.equal((await snapshot(page)).mode,'accents');await shot('accents');
   await click('mode-temp');assert.equal((await snapshot(page)).mode,'environment');
   const panels=await page.evaluate(()=>{const a=window.__ARENA_RPC__;a.setPanelSection('life-populations',true);return a.getPanelPresentation()});assert.equal(panels.sections['life-populations'],true);
   if(c.id==='tablet'&&!(await page.locator('#hud-right').isVisible()))await click('panel-world');
   await page.evaluate(()=>{const a=window.__ARENA_RPC__;a.setPanelSection('world-climate',true);a.setPanelSection('world-terrain',false);a.setColorMode('accents');});await shot('focused-world');
 }else{
   await click('lite-controls-toggle');assert.ok(await page.locator('#lite-color-mode').isVisible());const overlap=await page.evaluate(()=>{const a=document.getElementById('lite-color-mode').getBoundingClientRect(),b=document.getElementById('lite-guardian').getBoundingClientRect();return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));});assert.equal(overlap,0,'compact picker overlaps Guardian button');
   await page.locator('#lite-color-mode').selectOption('species');assert.equal((await snapshot(page)).mode,'species');await shot('species');
   await page.locator('#lite-color-mode').selectOption('guild');assert.equal((await snapshot(page)).mode,'guild');await shot('guild');
   await page.locator('#lite-color-mode').selectOption('accents');assert.equal((await snapshot(page)).mode,'accents');await shot('accents');
   await page.evaluate(()=>window.__ARENA_RPC__.setColorMode('environment'));assert.equal(await page.locator('#lite-color-mode').inputValue(),'environment');
   await page.evaluate(()=>window.__ARENA_RPC__.setColorMode('accents'));await click('lite-guardian');await shot('guardian');const b=await page.locator('#guardian-return').boundingBox();if(c.id==='landscape')assert.ok(b.x>c.viewport.width*.65,'return overlaps centered Guardian');
   await click('guardian-return');await settle(page);
 }
 const final=await snapshot(page);assert.equal(final.tick,initial.tick,'view change advanced physics while paused');assert.deepEqual(final.roster,initial.roster,'view change mutated roster');assert.equal(final.mode,'accents');assert.equal(await page.evaluate(()=>{try{window.__ARENA_RPC__.setColorMode('invalid');return false;}catch{return true;}}),true);assert.equal(await page.evaluate(()=>{try{window.__ARENA_RPC__.setPanelSection('invalid',true);return false;}catch{return true;}}),true);
 assert.notEqual(row.screens.species.sha256,row.screens.guild.sha256);row.final=final;assert.deepEqual(row.errors,[]);row.status='PASS';
 }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+c.id+'-failure.png'}).catch(()=>{});}
 finally{rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows},null,2));await ctx.close();}
 }
 console.log('R158_QA '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,defaultOverflow:r.initialLayout?.life.overflow}))));assert.ok(rows.every(r=>r.status==='PASS'),'one or more R158 scenarios failed');
}finally{await browser?.close();await close();}
