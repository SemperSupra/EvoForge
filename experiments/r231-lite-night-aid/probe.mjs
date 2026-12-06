// R231: derived candidate; actual night-aid UI and synchronous clock qualification. No biology change.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {serve} from '../human-ux-r58/server.mjs';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r231-evidence'),rows=[],H=x=>createHash('sha256').update(x).digest('hex');
await mkdir(out,{recursive:true});process.chdir(resolve(root,'paired/r197'));const server=await serve();process.chdir(root);
const design={worlds:['coastal/aquatic/lean','tropical/balanced/rich'],seed:42,viewport:{width:390,height:844},nightTick:180,dayTick:360,brightness:[1,1.35],minMedianLumaRatio:1.25,maxAddedClipFraction:.02,scope:'baseline fixed chromatic foreground mask, not actual creature segmentation or human acceptance'};
const receipt={source:process.env.GITHUB_SHA,lane,physicalDevice:false,artifact:15586726591,design,rows,status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const read=p=>p.evaluate(()=>{const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),c=document.getElementById('canvas'),b=c.getBoundingClientRect(),t=document.getElementById('lite-toolbar').getBoundingClientRect();return {aid:a.getNightVisibility(),tick:s.tick,sampleTick:s.telemetry.tick,phase:s.phase,scene:a.getSceneRecipe(),backend:a.getCapabilities().activeBackend,cycle:w.effective.cycle,settings:w.settings,roster:w.roster,energy:s.telemetry.energy,clock:document.getElementById('lite-day-phase').textContent,progress:document.getElementById('lite-day-progress').value,filter:getComputedStyle(c).filter,canvas:{left:b.left,top:b.top,right:b.right,bottom:b.bottom},roi:{left:Math.max(0,Math.ceil(b.left)),right:Math.min(innerWidth,Math.floor(b.right)),top:Math.max(Math.ceil(t.bottom)+2,Math.ceil(b.top)),bottom:Math.min(innerHeight-48,Math.floor(b.bottom))}};});
const same=(a,b)=>{for(const k of ['tick','sampleTick','phase','scene','backend','cycle','settings','roster','energy'])assert.deepEqual(a[k],b[k],k);};
const expectedClock=s=>{const m=Math.floor(s.cycle.phase*1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const browser=await chromium.launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{for(const world of design.worlds){const row={world,id:world.split('/')[0],conditions:[],errors:[],status:'NOT_RUN'};let ctx,page;
 try{
 ctx=await browser.newContext({viewport:design.viewport,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(String(e)));
 await page.goto(server.base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2')+'&lang=en&starter='+world);
 await page.locator('#mobile-start').waitFor({state:'visible'});await page.locator('#scene-starter').selectOption(world);await page.locator('#mobile-start-button').click();
 for(const [name,target] of [['night',180],['day',360]]){
  await page.waitForFunction(t=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=t;},target,{timeout:180000});
  await page.locator('#lite-pause').click();await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');
  const immediate=await read(page);assert.ok(immediate.clock.endsWith(expectedClock(immediate)),JSON.stringify({actual:immediate.clock,expected:expectedClock(immediate)}));await page.waitForTimeout(1200);const frozen=await read(page);same(immediate,frozen);assert.equal(frozen.aid.enabled,false);assert.equal(frozen.aid.factor,1);
  assert.equal(frozen.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(frozen.scene.starter,world);
  assert.ok(frozen.cycle.enabled&&Number.isFinite(frozen.cycle.phase));
  if(name==='night')assert.ok(frozen.cycle.irradiance<=.05,JSON.stringify(frozen.cycle));else assert.ok(frozen.cycle.irradiance>=.9,JSON.stringify(frozen.cycle));
  const condition={name,target,immediateClock:immediate.clock,settledClock:frozen.clock,expectedClock:expectedClock(frozen),clockMatched:frozen.clock.endsWith(expectedClock(frozen)),frozen,shots:[]};
  const shots=[];
  for(const factor of design.brightness){
   if(factor!==1){await page.locator('#lite-controls-toggle').click();if(!await page.locator('#lite-night-aid').isVisible())await page.locator('#lite-color-toggle').click();await page.locator('#lite-night-aid').click();assert.equal(await page.locator('#lite-night-aid').getAttribute('aria-pressed'),'true');await page.locator('#lite-controls-toggle').click();}
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const s=await read(page);same(s,frozen);assert.equal(s.aid.enabled,factor!==1);assert.ok(Math.abs(s.aid.factor-(factor===1||name==='day'?1:1.35))<1e-8);const before=s.aid;const denied=await page.evaluate(()=>[1,'true',null,{}].every(v=>{try{window.__ARENA_RPC__.setNightVisibility(v);return false;}catch{return true;}}));assert.ok(denied);assert.deepEqual((await read(page)).aid,before);
   const file=row.id+'-'+name+'-'+factor+'.png',bytes=await page.screenshot({path:out+'/'+file});
   shots.push(bytes.toString('base64'));condition.shots.push({factor,file,sha256:H(bytes),filter:s.filter});
  }
  condition.metrics=await page.evaluate(async({shots,roi})=>{
   const images=[];for(const b64 of shots){const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);images.push({w:c.width,h:c.height,data:x.getImageData(0,0,c.width,c.height).data});}
   const [base]=images,mask=[];for(let y=roi.top;y<roi.bottom;y+=2)for(let x=roi.left;x<roi.right;x+=2){const i=(y*base.w+x)*4,r=base.data[i],g=base.data[i+1],b=base.data[i+2];if(Math.max(r,g,b)>24&&Math.max(r,g,b)-Math.min(r,g,b)>12)mask.push(i);}
   const med=a=>{a.sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;};
   return {maskPixels:mask.length,arms:images.map(({data})=>{let clipped=0,under40=0;const lum=mask.map(i=>{const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];if(Math.max(data[i],data[i+1],data[i+2])>=250)clipped++;if(l<40)under40++;return l;});return {medianLuma:med(lum),clipFraction:clipped/mask.length,darkFraction:under40/mask.length};})};
  },{shots,roi:frozen.roi});
  assert.ok(condition.metrics.maskPixels>=1000);
  const a=condition.metrics.arms[0];condition.treatments=condition.metrics.arms.slice(1).map((b,i)=>({factor:design.brightness[i+1],ratio:b.medianLuma/a.medianLuma,addedClip:b.clipFraction-a.clipFraction,status:name==='day'?(Math.abs(b.medianLuma/a.medianLuma-1)<=.01&&Math.abs(b.clipFraction-a.clipFraction)<=.005?'PASS_DAY_UNCHANGED':'FAIL_DAY_GUARD'):(b.medianLuma/a.medianLuma>=design.minMedianLumaRatio&&b.clipFraction-a.clipFraction<=design.maxAddedClipFraction?'PASS_NIGHT_DISPLAY_PROXY':'FAIL_NIGHT_PROXY')}));
  await page.evaluate(()=>window.__ARENA_RPC__.setNightVisibility(false));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const reset=await read(page);same(reset,frozen);assert.equal(reset.filter,'none');assert.equal(reset.aid.enabled,false);condition.resetFilter=reset.filter;assert.ok(condition.treatments.every(t=>t.status.startsWith('PASS_')),JSON.stringify(condition.treatments));
  row.conditions.push(condition);await save();if(name==='night')await page.locator('#lite-pause').click();
 }
 assert.deepEqual(row.errors,[]);row.status='PASS_MEASUREMENT_ONLY';
 }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+row.id+'-failure.png'}).catch(()=>{});}
 finally{await ctx?.close();rows.push(row);await save();}
}assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT_ONLY').length,2);receipt.status='PASS_DIAGNOSTIC';console.log(JSON.stringify({lane,rows:rows.map(r=>({world:r.world,conditions:r.conditions.map(c=>({name:c.name,clockMatched:c.clockMatched,maskPixels:c.metrics.maskPixels,arms:c.metrics.arms,treatments:c.treatments}))}))},null,2));}finally{await browser.close();await server.close();await save();}
