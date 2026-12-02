import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {configureNativeInput} from '../native-input-r107.mjs';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',out='r193-evidence',rows=[],backend=native?'webgpu':'webgl2';
await mkdir(out,{recursive:true});const {base,close}=await serve();let browser;
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,source:process.env.GITHUB_SHA,physicalDevice:false,rows},null,2));
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:730,height:245},{width:844,height:390}])for(const lang of ['en','de','th']){
  const id=viewport.width+'x'+viewport.height+'-'+lang,row={id,viewport,lang,status:'NOT_RUN',screens:{},errors:[],controls:[]};let page;
  const ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   page=await ctx.newPage();page.setDefaultTimeout(15000);if(native)await configureNativeInput(ctx,page,true,'r193');
   page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();
   const shot=async(label,selector)=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const png=await page.screenshot({path:out+'/'+id+'-'+label+'.png'});const box=await page.locator(selector).boundingBox();assert.ok(box&&box.width>35&&box.height>=43,'select usable geometry '+selector);const style=await page.locator(selector).evaluate(e=>({label:e.getAttribute('aria-label')||[...e.labels??[]].map(l=>l.innerText).join(' '),value:e.value,selected:e.selectedOptions[0]?.textContent,appearance:getComputedStyle(e).appearance,color:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor}));assert.ok(style.selected&&style.appearance==='none');
    const pixel=await page.evaluate(async({data,box})=>{const img=await createImageBitmap(await(await fetch('data:image/png;base64,'+data)).blob());const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);const x0=Math.max(0,Math.round(box.x)+6),y0=Math.max(0,Math.round(box.y)+5),x1=Math.min(c.width,Math.round(box.x+box.width)-24),y1=Math.min(c.height,Math.round(box.y+box.height)-5);if(x1<=x0||y1<=y0)return {n:0,median:1,brightShare:1};const a=g.getImageData(x0,y0,x1-x0,y1-y0).data;let l=[],bright=0;for(let i=0;i<a.length;i+=4){const v=(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])/255;l.push(v);if(v>.8)bright++;}l.sort((a,b)=>a-b);return {n:l.length,median:l[Math.floor(l.length/2)],brightShare:bright/l.length};},{data:png.toString('base64'),box});row.screens[label]={sha256:createHash('sha256').update(png).digest('hex'),box,style,pixel};row.controls.push({selector,label,pixel});assert.ok(pixel.n>0&&pixel.median<.45,'actual rendered select background too bright '+JSON.stringify(pixel));assert.ok(pixel.brightShare>=.003&&pixel.brightShare<.65,'actual selected glyphs absent or washed out '+JSON.stringify(pixel));assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1);};
   await page.goto(base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+backend+'&lang='+lang);await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await shot('starter','#scene-starter');await click('mobile-start-button');await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getState().phase),'running');await click('lite-pause');await page.waitForTimeout(500);await click('lite-controls-toggle');for(const hand of ['both','left','right']){await page.locator('#lite-hand').selectOption(hand);assert.equal(await page.locator('#lite-docks').getAttribute('data-hand'),hand);await shot('hand-'+hand,'#lite-hand');}await page.locator('#lite-hand').selectOption('both');
   if(await page.locator('#lite-color-toggle').isVisible())await click('lite-color-toggle');
   for(const mode of ['species','guild','environment','accents']){await page.locator('#lite-color-mode').selectOption(mode);assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getColorPresentation().mode),mode);await shot('color-'+mode,'#lite-color-mode');}
   const picker=page.locator('#lite-color-mode');await picker.focus();assert.equal(await page.evaluate(()=>document.activeElement?.id),'lite-color-mode');
   assert.deepEqual(row.errors,[]);row.status='PASS';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await save();await ctx.close();}
 }
 console.log('R193 '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,controls:r.controls.length}))));
 assert.ok(rows.every(r=>r.status==='PASS'),'native select contrast or interaction failure');
}finally{await browser?.close();await close();await save();}
