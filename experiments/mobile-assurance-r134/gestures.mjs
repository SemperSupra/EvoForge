// R134: frozen-artifact browser input and accessibility qualification.
// Chrome CDP touch dispatch exercises real browser touch; WebKit PointerEvent
// fallback is explicitly a synthetic gesture-model check, NOT real iPhone touch.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';

const lane=process.argv[2],native=lane==='metal',out='mobile-input-r134-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(out,{recursive:true});
const {base,close}=await serve();
let browser;
const rows=[];
const within=(r,w,h)=>r&&r.width>=44&&r.height>=44&&r.x>=-1&&r.y>=-1&&r.x+r.width<=w+1&&r.y+r.height<=h+1;
const camera=page=>page.evaluate(()=>{
 const a=window.__ARENA_RPC__,s=a.getState(),c=s.knobs.state;
 return {phase:s.phase,mode:s.mode,backend:a.getCapabilities().activeBackend,tick:s.tick,
 yaw:c.camYaw,pitch:c.camPitch,dist:c.camDist,centerX:c.camCenterX,centerZ:c.camCenterZ,
 revision:c.viewRevision,clock:document.getElementById('lite-day-phase').textContent,
 tooltip:document.getElementById('lite-day-progress').getAttribute('aria-valuetext'),
 expanded:document.getElementById('lite-controls-toggle').getAttribute('aria-expanded'),
 warnings:a.getRuntimeWarnings()};
});
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const viewport of [{width:390,height:844},{width:730,height:245}]){
  const ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'});
  let page;const errors=[],row={lane,viewport,status:'NOT_RUN'};
  try{
   page=await ctx.newPage();
   if(native)await configureNativeInput(ctx,page,true,'r134-input');
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'experiences/alife/index.html?profile=observe-lite&mode=observe&backend='+(native?'webgpu':'webgl2'));
   await page.locator('#mobile-start').waitFor({state:'visible'});
   await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
   await page.locator('#mobile-start-button').click();
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   const initial=await camera(page);assert.equal(initial.phase,'running',JSON.stringify(initial));
   assert.equal(initial.mode,'observe');
   assert.equal(initial.backend,native?'webgpu':'cpu-wasm-webgl2');
   assert.equal(initial.expanded,'false');
   assert.ok(initial.tooltip.includes('simulated time'),JSON.stringify(initial));
   assert.ok((await page.locator('#lite-day-progress').getAttribute('aria-label')).includes('Time'));
   const top=await page.locator('#lite-toolbar button,#lite-toolbar a').evaluateAll(es=>es.map(e=>{
    const b=e.getBoundingClientRect();
    return {name:e.getAttribute('aria-label')||e.textContent.trim(),x:b.x,y:b.y,width:b.width,height:b.height};
   }));
   assert.equal(top.length,4);assert.ok(top.every(r=>r.name&&within(r,viewport.width,viewport.height)),JSON.stringify(top));
   assert.equal(await page.locator('#lite-docks').isVisible(),false);
   const canvas=await page.locator('#canvas').boundingBox();
   const cx=Math.floor(canvas.x+canvas.width*.51),cy=Math.floor(canvas.y+canvas.height*.57);
   assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y).id,[cx,cy]),'canvas');
   await page.mouse.move(cx,cy);
   await page.mouse.down();await page.mouse.move(cx+46,cy+16,{steps:6});await page.mouse.up();
   const afterDrag=await camera(page);
   assert.ok(Math.abs(afterDrag.yaw-initial.yaw)>.05,'Real browser pointer drag did not orbit');
   const preWheel=afterDrag.dist;await page.mouse.wheel(0,-140);
   await page.waitForTimeout(80);
   const wheel=await camera(page);assert.ok(wheel.dist<preWheel,'Mouse wheel did not zoom');
   await page.touchscreen.tap(cx,cy);
   assert.equal((await camera(page)).phase,'running','Touch tap must not crash observe world');
   const beforePinch=await camera(page);
   let touchMethod='';
   if(lane!=='webkit'){
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-24,y:cy,id:11},{x:cx+24,y:cy,id:12}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-51,y:cy-3,id:11},{x:cx+51,y:cy+3,id:12}]});
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    touchMethod='Chromium CDP native browser touch dispatch';
   }else{
    await page.evaluate(([x,y])=>{
     const c=document.getElementById('canvas'),original=c.setPointerCapture;
     c.setPointerCapture=()=>{}; // Required only because untrusted synthetic pointers are not registered as active.
     const send=(type,id,xx,yy)=>c.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:id,pointerType:'touch',isPrimary:id===1,button:0,clientX:xx,clientY:yy}));
     try{
      send('pointerdown',1,x-24,y);send('pointerdown',2,x+24,y);
      send('pointermove',1,x-51,y-3);send('pointermove',2,x+51,y+3);
      send('pointerup',1,x-51,y-3);send('pointerup',2,x+51,y+3);
     }finally{c.setPointerCapture=original;}
    },[cx,cy]);
    touchMethod='Synthetic WebKit PointerEvent model only (not physical touch)';
   }
   const afterPinch=await camera(page);
   assert.ok(afterPinch.dist<beforePinch.dist*.93,'Two-pointer pinch did not zoom '+JSON.stringify({beforePinch,afterPinch,touchMethod}));
   // Controls must be keyboard accessible with close/open transitions and persisted layout.
   await page.locator('#lite-controls-toggle').focus();
   await page.keyboard.press('Enter');
   assert.equal((await camera(page)).expanded,'true');
   const opts=await page.locator('#lite-hand option').allTextContents();assert.deepEqual(opts,['Two thumbs','Left thumb','Right thumb']);
   await page.locator('#lite-hand').selectOption('right');
   const pad=await page.locator('#lite-pad-solo').boundingBox();
   assert.ok(pad&&pad.x>viewport.width/2&&pad.y>=0&&pad.y+pad.height<=viewport.height+1);
   const names=await page.locator('#lite-pad-solo button').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')));
   assert.equal(names.length,9);assert.ok(names.every(n=>n&&n.length>=3));
   const focusable=await page.locator('#lite-pad-solo button').evaluateAll(es=>es.every(e=>e.tabIndex>=0&&e.getBoundingClientRect().width>=44));
   assert.ok(focusable);
   await page.locator('#lite-controls-toggle').focus();await page.keyboard.press('Enter');
   assert.equal((await camera(page)).expanded,'false');
   assert.equal(await page.locator('#lite-docks').isVisible(),false);
   const stored=await page.evaluate(()=>localStorage.getItem('evoforge:observe-control-layout-r132'));
   assert.equal(stored,'right');
   await page.screenshot({path:out+'/input-'+viewport.width+'.png'});
   assert.deepEqual(errors,[],'Unexpected browser errors');
   row.status='PASS';row.initial=initial;row.drag=afterDrag;row.wheel=wheel;row.pinch={method:touchMethod,before:beforePinch.dist,after:afterPinch.dist};row.toolbar=top;row.layout=stored;row.errors=errors;
  }catch(e){
   row.error=String(e);row.errors=errors;
   row.state=await page?.evaluate(()=>window.__ARENA_RPC__?.getState()).catch(()=>null);
   await page?.screenshot({path:out+'/failure-'+viewport.width+'.png'}).catch(()=>{});
   throw e;
  }finally{
   rows.push(row);await writeFile(out+'/receipt.json',JSON.stringify({lane,rows},null,2));
   await ctx.close();
  }
 }
 console.log('R134_INPUT '+JSON.stringify(rows.map(r=>({viewport:r.viewport,status:r.status,backend:r.initial?.backend,gesture:r.pinch?.method}))));
}finally{await browser?.close();await close();}
