import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {configureNativeInput} from '../native-input-r107.mjs';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',out='r197-evidence',rows=[],backend=native?'webgpu':'webgl2';
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser;
const sizes=[{width:320,height:568},{width:375,height:667},{width:390,height:844},{width:430,height:932},{width:730,height:245}];
const worlds=['coastal/aquatic/lean','tropical/balanced/rich','cold/land/rich','temperate/balanced/rich','desert/land/rich'];
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,source:process.env.GITHUB_SHA,physicalDevice:false,rows},null,2));
const phaseRead=()=>{const a=window.__ARENA_RPC__,s=a.getState(),c=a.getWorldControls().effective.cycle;return {phase:c.phase,tick:s.tick,running:s.phase,irradiance:c.irradiance}};
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const [i,viewport] of sizes.entries())for(const lang of ['en','de','th']){
  const id=viewport.width+'x'+viewport.height+'-'+lang,row={id,viewport,lang,status:'NOT_RUN',screens:{},errors:[]};let page;
  const ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   page=await ctx.newPage();page.setDefaultTimeout(20000);if(native)await configureNativeInput(ctx,page,true,'r197');
   page.on('pageerror',e=>row.errors.push(e.message));
   await page.goto(base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+backend+'&lang='+lang+'&seed=42');
   await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(worlds[i]);await page.locator('#mobile-start-button').tap();
   await page.waitForFunction(()=>window.__ARENA_RPC__?.getState().telemetry.tick>=30,null,{timeout:120000});
   await page.locator('#lite-controls-toggle').tap();
   const audit=()=>page.evaluate(()=>{
    const a=window.__ARENA_RPC__,s=a.getState(),c=a.getWorldControls().effective.cycle,nav=document.getElementById('lite-toolbar'),b=nav.getBoundingClientRect();
    const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
    const fit=e=>{const r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const rs=[...range.getClientRects()];return e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1&&rs.every(t=>t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1);};
    const clock=document.getElementById('lite-day-phase'),status=document.getElementById('lite-state'),progress=document.getElementById('lite-day-progress');
    const buttons=[...nav.querySelectorAll('button,a')].map(e=>{const r=rect(e),t=document.elementFromPoint(r.x+r.w/2,r.y+r.h/2);return {id:e.id,text:e.textContent,rect:r,fit:fit(e),hit:t===e||e.contains(t)};});
    const pads=[...document.querySelectorAll('#lite-docks .lite-pad')].filter(e=>e.getClientRects().length&&getComputedStyle(e).display!=='none').map(rect);
    return {tick:s.tick,phase:c.phase,irradiance:c.irradiance,clock:clock.textContent,spoken:progress.getAttribute('aria-valuetext'),clockFits:fit(clock),statusFits:fit(status),clockRect:rect(clock),nav:rect(nav),buttons,pads,documentFits:document.documentElement.scrollWidth<=innerWidth+1,visibleWorld:document.getElementById('canvas').getBoundingClientRect().width>0};
   });
   for(const [label,lo,hi] of [['day',.48,.65],['dusk',.70,.76],['night',.80,.94],['dawn',.24,.30]]){
    await page.waitForFunction(([lo,hi])=>{const a=window.__ARENA_RPC__,s=a.getState(),p=a.getWorldControls().effective.cycle.phase;return s.phase==='running'&&p>=lo&&p<=hi;},[lo,hi],{timeout:55000});
    await page.locator('#lite-pause').tap();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(300);
    const q=await audit();const png=await page.screenshot({path:out+'/'+id+'-'+label+'.png'});row.screens[label]={sha256:createHash('sha256').update(png).digest('hex'),audit:q};
    assert.ok(q.clockFits&&q.statusFits&&q.documentFits&&q.visibleWorld,'clock/status text clipped '+JSON.stringify(q));assert.match(q.clock,/\d\d:\d\d/);assert.ok(q.spoken.includes(q.clock.match(/\d\d:\d\d/)[0]));assert.equal(q.buttons.length,4);assert.ok(q.buttons.every(x=>x.fit&&x.hit&&x.rect.w>=43&&x.rect.h>=43&&x.rect.x>=0&&x.rect.right<=viewport.width+1),'action geometry');assert.ok(q.pads.every(x=>x.y>=q.nav.bottom-1),'camera pad under toolbar');
    await page.locator('#lite-pause').tap();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='running');
   }
   assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await save();await ctx.close();}
 }
 console.log('R197 '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,screens:Object.keys(r.screens)}))));
 assert.ok(rows.every(r=>r.status==='PASS'),'localized clock or action fit failure');
}finally{await browser?.close();await close();await save();}
