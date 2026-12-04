// Compare exact R197 against a UI-only color-role prototype. No human acceptance.
import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const lane=process.argv[2],native=lane==='metal',root=process.cwd(),out=resolve('r211-evidence'),rows=[],servers={};
await mkdir(out,{recursive:true});
for(const v of ['r197','roles']){process.chdir(resolve(root,'paired',v));servers[v]=await serve();}process.chdir(root);
const H=b=>createHash('sha256').update(b).digest('hex');
const colors=['accents','species','guild','environment'],modes={accents:'mode-accents',species:'mode-species',guild:'mode-guild',environment:'mode-temp'};
const lang=({chromium:'en',webkit:'de',metal:'th'})[lane];
const cases=[{id:'lite-portrait',lite:true,viewport:{width:390,height:844},theme:'dark',lang},{id:'lite-landscape',lite:true,viewport:{width:730,height:245},theme:'dark',lang},{id:'studio-dark',lite:false,viewport:{width:1440,height:900},theme:'dark',lang:'en'},{id:'studio-light',lite:false,viewport:{width:1440,height:900},theme:'light',lang:'en'}];
const read=page=>page.evaluate(()=>{
 const a=window.__ARENA_RPC__,s=a.getState(),w=a.getWorldControls(),c=a.getColorPresentation();
 const prop=id=>{const el=document.getElementById(id);if(!el)return null;const p=getComputedStyle(el),b=el.getBoundingClientRect();return {text:el.textContent,aria:el.getAttribute('aria-label'),color:p.color,background:p.backgroundColor,backgroundImage:p.backgroundImage,outline:p.outlineColor,outlineWidth:p.outlineWidth,visible:b.width>0&&b.height>0&&p.visibility!=='hidden',rect:{x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom},scroll:el.scrollHeight,client:el.clientHeight};};
 const vars=getComputedStyle(document.documentElement);
 return {tick:s.tick,phase:s.phase,roster:w.roster,profile:a.getPresentationProfile().id,backend:a.getCapabilities().activeBackend,color:c,theme:document.documentElement.dataset.efTheme,bodyMode:document.body.dataset.colorMode,semantics:document.body.dataset.colorSemantics,viewport:{w:innerWidth,h:innerHeight},speciesPalette:Array.from({length:6},(_,i)=>vars.getPropertyValue('--sp'+i).trim()),status:prop('color-mode-status'),liteStatus:prop('lite-color-semantics'),liteCaption:prop('lite-guild-caption'),studioCaption:prop('studio-guild-caption'),legend:prop('lite-guild-legend'),legendPanel:prop('lite-color-controls'),energy:[prop('bar-creatures'),prop('bar-flora'),prop('bar-carcass')],energyLabel:prop('resource-energy-label'),guilds:[...document.querySelectorAll('.guild-pill')].map(e=>({label:e.textContent.trim(),color:e.style.getPropertyValue('--guild-ink'),swatch:getComputedStyle(e.querySelector('.guild-swatch')).outlineColor})),dots:[...document.querySelectorAll('.faction-card .dot')].map(e=>getComputedStyle(e).backgroundColor),selectedButtons:[...document.querySelectorAll('#color-mode-controls button[aria-pressed=true]')].map(e=>e.id),picker:document.getElementById('lite-color-mode').value};
});
const save=()=>writeFile(out+'/receipt.json',JSON.stringify({lane,source:process.env.GITHUB_SHA,baseArtifact:15586726591,physicalDevice:false,rows},null,2));
let browser;
try{
 browser=await(lane==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:lane==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const c of cases)for(const variant of lane==='webkit'?['roles','r197']:['r197','roles']){
  const id=c.id+'-'+variant,row={id,variant,case:c,status:'NOT_RUN',screens:{},errors:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport:c.viewport,hasTouch:c.lite,deviceScaleFactor:1,serviceWorkers:'block',colorScheme:c.theme});
   page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>row.errors.push(e.message));
   const click=id=>page.locator('#'+id).click();
   await page.goto(servers[variant].base+'experiences/alife/index.html?'+(c.lite?'':'sceneLab=1&')+'profile='+(c.lite?'observe-lite':'studio')+'&mode='+(c.lite?'observe':'play')+'&backend='+(native?'webgpu':'webgl2')+'&lang='+c.lang+'&seed=42');
   await page.locator('#mobile-start').waitFor({state:'visible'});
   if(!c.lite){await click('mobile-check-graphics');await page.waitForFunction(()=>!document.getElementById('mobile-check-graphics').disabled&&!document.getElementById('scene-lab').disabled);}
   await page.locator('#scene-starter').selectOption('coastal/aquatic/lean');await click('mobile-start-button');
   await page.waitForFunction(()=>{const s=window.__ARENA_RPC__?.getState();return s?.phase==='error'||s?.telemetry?.tick>=30;},null,{timeout:120000});
   await click(c.lite?'lite-pause':'btn-pause');await page.waitForFunction(()=>window.__ARENA_RPC__.getState().phase==='paused');await page.waitForTimeout(500);
   if(c.lite){await click('lite-controls-toggle');if(c.id==='lite-landscape')await click('lite-color-toggle');}
   else{if(!await page.locator('#hud-left').isVisible())await click('panel-life');for(const id of ['life-guilds','life-trends','life-populations']){const d=page.locator('#'+id);if(!await d.evaluate(e=>e.open))await d.locator(':scope > summary').click();}}
   const before=await read(page);row.before={tick:before.tick,theme:before.theme,profile:before.profile,backend:before.backend};
   assert.equal(before.backend,native?'webgpu':'cpu-wasm-webgl2');assert.equal(before.profile,c.lite?'observe-lite':'studio');
   for(const mode of colors){
    if(c.lite){assert.ok(await page.locator('#lite-color-mode').isVisible());await page.locator('#lite-color-mode').selectOption(mode);}
    else await click(modes[mode]);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const s=await read(page);assert.equal(s.color.mode,mode);assert.equal(s.tick,before.tick);assert.deepEqual(s.roster,before.roster);assert.equal(s.picker,mode);assert.deepEqual(s.selectedButtons,[modes[mode]]);
    const collisions=[];for(const [i,p] of s.speciesPalette.entries())for(const [k,v] of Object.entries(s.color.palette))if(v.color.toLowerCase()===p.toLowerCase())collisions.push({species:i,guild:k,token:p});
    assert.equal(collisions.length,4);
    if(variant==='roles'){
      assert.equal(s.color.semanticRoles.schema,'evoforge.color-semantics.v2');assert.equal(s.color.semanticRoles.mode,mode);assert.equal(s.color.semanticRoles.colorOnlyInferenceAllowed,false);assert.equal(s.semantics,mode);
      assert.ok(s.status.text.length>10&&s.liteStatus.text.length>10&&s.liteCaption.text.length>0&&s.studioCaption.text.length>0);
      assert.equal(s.color.semanticRoles.energyKey.palette.fauna,'#94a3b8');assert.ok(s.energy[1].backgroundImage.includes('linear-gradient'));assert.ok(s.energy[2].backgroundImage.includes('radial-gradient'));
      if(c.lite){assert.ok(s.liteStatus.visible&&s.liteCaption.visible&&s.legendPanel.visible);const b=s.legendPanel.rect;assert.ok(b.x>=-1&&b.right<=s.viewport.w+1&&b.bottom<=s.viewport.h+1);if(c.id==='lite-landscape')assert.ok(b.right<=s.viewport.w*.35+1);}
    }
    const f=id+'-'+mode+'.png',bytes=await page.screenshot({path:out+'/'+f});
    row.screens[mode]={file:f,sha256:H(bytes),state:s,collisions};
   }
   assert.deepEqual(row.errors,[]);row.status='PASS_MEASUREMENT_NOT_COLOR_ACCEPTANCE';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 assert.equal(rows.filter(r=>r.status==='PASS_MEASUREMENT_NOT_COLOR_ACCEPTANCE').length,8);
}finally{await browser?.close();for(const s of Object.values(servers))await s.close();await save();}
