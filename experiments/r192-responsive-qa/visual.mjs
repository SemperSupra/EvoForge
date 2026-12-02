import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {configureNativeInput} from '../native-input-r107.mjs';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const lane=process.argv[2],native=lane==='metal',out='r192-evidence',rows=[],backend=native?'webgpu':'webgl2';
assert.ok(['chromium','webkit','metal'].includes(lane));await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser;
const worlds=['coastal/aquatic/lean','tropical/balanced/rich','cold/land/rich','temperate/balanced/rich','desert/land/rich'];
const viewports=[{width:320,height:568},{width:375,height:667},{width:390,height:844},{width:430,height:932},{width:568,height:320},{width:667,height:375},{width:730,height:245},{width:844,height:390}];
const cases=viewports.flatMap((viewport,i)=>['en','de','th'].map((lang,j)=>({viewport,lang,world:worlds[(i+j)%5],profile:'observe-lite',touch:true}))).concat([{viewport:{width:1024,height:768},lang:'en',profile:'studio',touch:true},{viewport:{width:1280,height:720},lang:'en',profile:'studio',touch:false},{viewport:{width:1440,height:900},lang:'en',profile:'studio',touch:false}]);
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,source:process.env.GITHUB_SHA,artifactName:'r195-isolated-site',physicalDevice:false,rows},null,2));
const audit=page=>page.evaluate(()=>{
 const vp={w:innerWidth,h:innerHeight},modal=document.querySelector('dialog:modal'),root=modal??document,issues=[],controls=[];
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
 const visible=e=>{if(!e.getClientRects().length||getComputedStyle(e).visibility!=='visible'||getComputedStyle(e).display==='none'||e.closest('[hidden]'))return false;for(let p=e.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS'&&!p.open){const summary=Array.from(p.children).find(c=>c.tagName==='SUMMARY');if(!summary?.contains(e))return false;}}return true;};
 const label=e=>e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>document.getElementById(id)?.textContent??'').join(' ')||e.labels&&Array.from(e.labels).map(l=>l.innerText).join(' ')||e.innerText||e.getAttribute('title')||'';
 const rgb=s=>{const m=s.match(/^rgba?\(([^)]+)\)$/);return m?m[1].split(/[,\s/]+/).filter(Boolean).map(Number):null;};
 const lum=a=>a.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((x,v,i)=>x+v*[.2126,.7152,.0722][i],0);
 for(const e of root.querySelectorAll('button,a[href],input,select,summary,[role="button"],[tabindex="0"]')){
  if(!visible(e)||e.closest('[inert]'))continue;const r=rect(e),style=getComputedStyle(e),disabled=!!e.disabled||e.getAttribute('aria-disabled')==='true',name=String(label(e)).trim();
  const id=e.id||e.dataset.cam||e.dataset.pan||e.tagName+':'+name.slice(0,45);
  // Offscreen descendants of scroll containers are reachable after scrolling, not clipped by the viewport.
  let scrollable=false,clip=false;for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const st=getComputedStyle(p),b=rect(p);if(['auto','scroll'].includes(st.overflowY)&&p.scrollHeight>p.clientHeight+1)scrollable=true;if(st.overflowX==='hidden'&&(r.x<b.x-1||r.right>b.right+1))clip=true;}
  const inViewport=r.x>=-1&&r.y>=-1&&r.right<=vp.w+1&&r.bottom<=vp.h+1;
  let hit=null;if(inViewport&&r.w&&r.h){const t=document.elementFromPoint(r.x+r.w/2,r.y+r.h/2);hit=t===e||e.contains(t);}
  let contrast=null,fg=rgb(style.color),bg=null;for(let p=e;p&&p!==document.documentElement;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c&&c.length>=3&&(c.length===3||c[3]>=.999)){bg=c;break;}if(c&&c.length>=4&&c[3]>0&&c[3]<.999){bg=null;break;}}
  if(fg&&bg&&fg.slice(0,3).every(Number.isFinite)&&bg.slice(0,3).every(Number.isFinite)){const a=lum(fg),b=lum(bg);contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);}
  const primary=!!e.closest('#lite-toolbar,#lite-docks,#mobile-start,#guardian-return');
  const c={id,tag:e.tagName,name,r,disabled,scrollable,inViewport,hit,clip,textOverflow:e.scrollWidth>e.clientWidth+2&&style.whiteSpace==='nowrap',contrast};
  controls.push(c);
  if(!disabled&&!name&&e.tagName!=='CANVAS')issues.push({severity:'P1',kind:'missing-accessible-name',id});
  if(!disabled&&primary&&!scrollable&&!inViewport)issues.push({severity:'P1',kind:'primary-control-outside-viewport',id,r});
  if(!disabled&&primary&&hit===false&&!scrollable)issues.push({severity:'P1',kind:'primary-control-obstructed',id,r});
  if(!disabled&&primary&&['BUTTON','A'].includes(e.tagName)&&Math.min(r.w,r.h)<43)issues.push({severity:'P2',kind:'touch-target-under-44',id,r});
  if(!disabled&&c.textOverflow&&!scrollable)issues.push({severity:'P2',kind:'text-overflow',id});
  if(!disabled&&clip&&!scrollable)issues.push({severity:'P2',kind:'ancestor-horizontal-clipping',id});
  if(!disabled&&!(e.tagName==='INPUT'&&['range','checkbox','radio','color'].includes(e.type))&&contrast!==null&&contrast<4.5&&parseFloat(style.fontSize)<24)issues.push({severity:'P2',kind:'estimated-contrast-under-4.5',id,contrast});
 }
 if(document.documentElement.scrollWidth>vp.w+1)issues.push({severity:'P1',kind:'document-horizontal-overflow',actual:document.documentElement.scrollWidth});
 return {viewport:vp,lang:document.documentElement.lang,modal:modal?.id??null,focus:document.activeElement?.id??'',controls,issues};
});
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const c of cases){
  const id=c.profile+'-'+c.viewport.width+'x'+c.viewport.height+'-'+c.lang,row={id,case:c,status:'NOT_RUN',screens:{},errors:[],httpErrors:[]};let page;
  const ctx=await browser.newContext({viewport:c.viewport,hasTouch:c.touch,deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   page=await ctx.newPage();page.setDefaultTimeout(15000);if(native&&c.touch)await configureNativeInput(ctx,page,true,'r192');
   page.on('pageerror',e=>row.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)row.httpErrors.push({status:r.status(),path:new URL(r.url()).pathname});});
   const click=id=>page.locator('#'+id).click();
   const shot=async label=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const b=await page.screenshot({path:out+'/'+id+'-'+label+'.png'});const dom=await audit(page);const pixel=await page.evaluate(async data=>{const img=await createImageBitmap(await(await fetch('data:image/png;base64,'+data)).blob());const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);const a=g.getImageData(0,0,c.width,c.height).data,w=c.width,h=c.height;let n=0,col=0,dark=0,left=w,right=0,top=h,bottom=0;for(let y=Math.floor(h*.22);y<Math.floor(h*.79);y++)for(let x=Math.floor(w*.32);x<Math.floor(w*.68);x++){const i=(y*w+x)*4,max=Math.max(a[i],a[i+1],a[i+2]),min=Math.min(a[i],a[i+1],a[i+2]);n++;if(max-min>15&&max>30){col++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);if(max<65)dark++;}}return {centralColorFraction:col/n,darkColoredShare:col?dark/col:null,centralColorBounds:col?[left,top,right,bottom]:null};},b.toString('base64'));row.screens[label]={sha256:createHash('sha256').update(b).digest('hex'),dom,pixel};};
   await page.goto(base+'experiences/alife/index.html?sceneLab=1&profile='+c.profile+'&mode='+(c.profile==='studio'?'play':'observe')+'&backend='+backend+'&lang='+c.lang+'&seed=42');
   await page.locator('#mobile-start').waitFor({state:'visible'});if(c.profile==='studio'){await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled);}await page.locator('#scene-starter').selectOption(c.world??worlds[0]);
   await shot('picker');
   // Keyboard trap check on actual modal: focus must remain inside modal or browser chrome/body.
   for(let t=0;t<6;t++){await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>{const d=document.querySelector('dialog:modal');return !d||d.contains(document.activeElement)||document.activeElement===document.body||document.activeElement===document.documentElement;}),'focus escapes modal');}
   await click('mobile-start-button');await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   assert.equal(await page.evaluate(()=>window.__ARENA_RPC__.getState().phase),'running');await click(c.profile==='studio'?'btn-pause':'lite-pause');await page.waitForTimeout(500);await shot('home');
   if(c.profile==='observe-lite'){
    await click('lite-controls-toggle');await shot('camera');if(await page.locator('#lite-color-toggle').isVisible())await click('lite-color-toggle');await page.locator('#lite-color-mode').selectOption('guild');await shot('color');await click('lite-guardian');await shot('guardian');await click('guardian-return');await shot('return');
   }else{
    await page.evaluate(()=>window.__ARENA_RPC__.setWorldControls({cycle:{enabled:true,frozen:true,phase:.5}}));await shot('day');await page.evaluate(()=>window.__ARENA_RPC__.setWorldControls({cycle:{enabled:true,frozen:true,phase:0}}));await shot('night');await click('cam-under');await shot('guardian-night');await click('guardian-return');await click('cam-interact');await shot('settings');await click('cam-interact');
   }
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.httpErrors,[]);const findings=Object.values(row.screens).flatMap(s=>s.dom.issues);row.status=findings.some(x=>x.severity==='P1')?'VISUAL_FINDINGS':'PASS_SCREEN';row.findings=findings;
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{rows.push(row);await save();await ctx.close();}
 }
 console.log('R192 '+JSON.stringify(rows.map(r=>({id:r.id,status:r.status,error:r.error,findings:r.findings?.length,screens:Object.keys(r.screens).length}))));
 // Completion and product pass are different. Fail on P1 and test failures, preserve all cases.
 assert.ok(rows.every(r=>r.status==='PASS_SCREEN'),'responsive/a11y defects or harness errors');
}finally{await browser?.close();await close();await save();}
