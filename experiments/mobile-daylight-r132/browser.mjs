// R132 cross-backend browser checks for actual compact screen geometry, light clock, and controls.
// Browser emulation/native Apple Metal are not physical iPhone certification.
import assert from 'node:assert/strict';
import {chromium, webkit} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';
import {serve} from '../human-ux-r58/server.mjs';
import {configureNativeInput} from '../native-input-r107.mjs';

const lane=process.argv[2], native=lane==='metal', out='mobile-daylight-'+lane;
assert.ok(['chromium','webkit','metal'].includes(lane));
await mkdir(out,{recursive:true});
const {base,close}=await serve();
let browser;
const results=[];
const inside=(r,w,h)=>r&&r.width>=44&&r.height>=44&&r.x>=-1&&r.y>=-1&&r.x+r.width<=w+1&&r.y+r.height<=h+1;
try{
  browser=await (lane==='webkit'?webkit:chromium).launch(
    native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:
      lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined
  );
  for(const viewport of [{width:390,height:844},{width:730,height:245}]){
    const ctx=await browser.newContext({viewport,hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'});
    let page;
    const record={lane,viewport,status:'NOT_RUN'};
    try{
      page=await ctx.newPage();
      if(native)await configureNativeInput(ctx,page,true,'mobile-daylight');
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const backend=native?'webgpu':'webgl2';
      await page.goto(base+'experiences/alife/index.html?sceneLab=1&mode=play&profile=observe-lite&backend='+backend+'&seed=99');
      await page.locator('#mobile-start').waitFor({state:'visible'});
      assert.equal(await page.locator('#scene-starter option').count(),5);
      assert.equal(await page.locator('#lite-docks').isVisible(),false);
      assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'false');
      assert.equal(await page.locator('#lite-toolbar button,#lite-toolbar a').count(),4);
      await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');
      await page.locator('#mobile-start-button').click();
      await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
      const snapshot=()=>page.evaluate(()=>{
        const rpc=window.__ARENA_RPC__,state=rpc.getState(),cycle=rpc.getWorldControls().effective.cycle;
        return {phase:state.phase,mode:state.mode,tick:state.telemetry.tick,backend:rpc.getCapabilities().activeBackend,
          runtimeProfile:rpc.getPresentationProfile(),cycle,camDist:state.knobs.state.camDist,camX:state.knobs.state.camCenterX,
          dpr:state.knobs.state.renderDpr,hz:state.knobs.state.targetHz,
          daylight:document.getElementById('lite-day-phase').textContent,
          clock:document.getElementById('lite-day-progress').value,
          controls:document.getElementById('lite-controls-toggle').getAttribute('aria-expanded'),
          canvasTouchAction:getComputedStyle(document.getElementById('canvas')).touchAction};
      });
      const start=await snapshot();
      assert.equal(start.phase,'running',JSON.stringify(start));
      assert.equal(start.mode,'observe');
      assert.equal(start.backend,native?'webgpu':'cpu-wasm-webgl2');
      assert.equal(start.runtimeProfile.id,'observe-lite');
      assert.equal(start.cycle.enabled,true);
      assert.equal(start.hz,12);assert.equal(start.dpr,.75);
      assert.equal(start.controls,'false');
      assert.equal(start.canvasTouchAction,'none');
      assert.ok(start.daylight.startsWith('Daylight'),JSON.stringify(start));
      assert.ok(start.clock>=0&&start.clock<=100);
      const controls=await page.locator('#lite-controls-toggle').boundingBox();
      assert.ok(inside(controls,viewport.width,viewport.height),'Controls 44px hit area '+JSON.stringify(controls));
      const allTopButtons=await page.locator('#lite-toolbar button,#lite-toolbar a').evaluateAll(els=>els.map(e=>{
        const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
      }));
      assert.ok(allTopButtons.every(r=>inside(r,viewport.width,viewport.height)),JSON.stringify(allTopButtons));
      await page.screenshot({path:out+'/day-'+viewport.width+'.png'});

      // Default collapsed, expose two-thumb edge controls, then test handed single pad.
      await page.locator('#lite-controls-toggle').click();
      assert.equal(await page.locator('#lite-controls-toggle').getAttribute('aria-expanded'),'true');
      assert.equal(await page.locator('#lite-pad-left').isVisible(),true);
      assert.equal(await page.locator('#lite-pad-right').isVisible(),true);
      assert.equal(await page.locator('#lite-pad-solo').isVisible(),false);
      const two=await Promise.all(['#lite-pad-left','#lite-pad-right'].map(s=>page.locator(s).boundingBox()));
      assert.ok(two.every(r=>r.x>=0&&r.x+r.width<=viewport.width+1&&r.y>=0&&r.y+r.height<=viewport.height+1),JSON.stringify(two));
      assert.ok(two[0].x+two[0].width<two[1].x,'Thumb pads must leave central world gap');
      await page.locator('#lite-hand').selectOption('left');
      assert.equal(await page.locator('#lite-pad-solo').isVisible(),true);
      assert.equal(await page.locator('#lite-pad-left').isVisible(),false);
      const soloGrid=await page.locator('#lite-pad-solo').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
      assert.equal(soloGrid,3,'Solo control pad must use three columns; two-column inheritance is a real viewport overflow');
      const singleLeft=await page.locator('#lite-pad-solo').boundingBox();
      assert.ok(singleLeft.x<viewport.width/2&&singleLeft.y>=0&&singleLeft.y+singleLeft.height<=viewport.height+1,'Single left pad must fit the viewport '+JSON.stringify(singleLeft));
      const beforeZoom=(await snapshot()).camDist;
      await page.locator('#lite-pad-solo [data-cam="in"]').click();
      const zoomed=(await snapshot()).camDist;
      assert.ok(zoomed<beforeZoom,'Zoom in must invoke the real camera');
      await page.locator('#lite-pad-solo [data-cam="home"]').click();
      await page.locator('#lite-hand').selectOption('right');
      const singleRight=await page.locator('#lite-pad-solo').boundingBox();
      assert.ok(singleRight.x>viewport.width/2);
      await page.locator('#lite-hand').selectOption('both');
      await page.screenshot({path:out+'/dual-'+viewport.width+'.png'});
      await page.locator('#lite-controls-toggle').click();
      assert.equal(await page.locator('#lite-docks').isVisible(),false);
      const center=await page.evaluate(()=>{const n=document.elementFromPoint(innerWidth/2,innerHeight/2);return n?.id||n?.nodeName;});
      assert.equal(center,'canvas','Collapsed controls must expose the world center');

      // Verify time changes from actual simulation ticks (not host wall clock).
      await page.waitForFunction(()=>document.getElementById('lite-day-phase')?.textContent?.startsWith('Night')||window.__ARENA_RPC__.getState().phase==='error',null,{timeout:120000});
      const night=await snapshot();
      assert.equal(night.phase,'running',JSON.stringify(night));
      assert.ok(night.daylight.startsWith('Night'));
      assert.equal(night.cycle.irradiance,0,'Night ecological solar input must remain zero');
      assert.ok(night.clock>=70||night.clock<=25,JSON.stringify(night));
      await page.screenshot({path:out+'/night-'+viewport.width+'.png'});

      // Orientation transition retains the same paused/live world and 44px toolbar.
      const other=viewport.width===390?{width:730,height:245}:{width:390,height:844};
      await page.setViewportSize(other);
      const rotated=await snapshot();
      assert.equal(rotated.phase,'running');
      assert.equal(rotated.controls,'false');
      const rotatedButtons=await page.locator('#lite-toolbar button,#lite-toolbar a').evaluateAll(els=>els.map(e=>{
        const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
      }));
      assert.ok(rotatedButtons.every(r=>inside(r,other.width,other.height)),JSON.stringify(rotatedButtons));
      assert.deepEqual(errors,[]);
      record.status='PASS';record.start=start;record.night=night;record.rotated=rotated;
      record.controls={two,singleLeft,singleRight,center};record.top=allTopButtons;
    }catch(e){
      record.status='FAIL';record.error=String(e);
      record.state=await page?.evaluate(()=>window.__ARENA_RPC__?.getState()).catch(()=>null);
      await page?.screenshot({path:out+'/failure-'+viewport.width+'.png'}).catch(()=>{});
      throw e;
    }finally{
      results.push(record);
      await writeFile(out+'/receipt.json',JSON.stringify({lane,results},null,2));
      await ctx.close();
    }
  }
  console.log('MOBILE_DAYLIGHT_R132 '+JSON.stringify(results));
}finally{
  await browser?.close();await close();
}