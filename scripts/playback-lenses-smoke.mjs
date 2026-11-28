import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const shots=process.env.EVOFORGE_SCREENSHOT_DIR;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch(process.env.EVOFORGE_CHROMIUM_EXECUTABLE?{executablePath:process.env.EVOFORGE_CHROMIUM_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
const page=await browser.newPage({viewport:{width:1600,height:1000},serviceWorkers:'block'});
await page.addInitScript(()=>{
 const compact=matchMedia('(max-width: 999px)');
 const trace=window.__rosterViewportTrace=[];
 const record=event=>{trace.push({event,time:performance.now(),width:innerWidth,height:innerHeight,compact:compact.matches});if(trace.length>40)trace.shift();};
 record('init');
 window.addEventListener('resize',()=>record('resize'));
 compact.addEventListener('change',()=>record('compact-change'));
 document.addEventListener('DOMContentLoaded',()=>record('dom-ready'),{once:true});
});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>{const cards=[...document.querySelectorAll('.grid .card')];return cards.length===16&&cards.every(c=>c.getAttribute('data-render-state')==='ready');},null,{timeout:90000});
const generation=()=>page.locator('.grid').getAttribute('data-generation').then(Number);
const next=async g=>{await page.waitForFunction(v=>Number(document.querySelector('.grid')?.getAttribute('data-generation'))>v,g,{timeout:90000});return generation();};
const pace=()=>page.getByRole('combobox',{name:'Preview quality'});
const speed=()=>page.getByRole('slider',{name:'Review speed'});
const setSpeed=async(seconds)=>{await speed().fill(String(60-seconds));await page.waitForTimeout(250);};
const btn=name=>page.getByRole('button',{name,exact:true});
const sleep=ms=>page.waitForTimeout(ms);
const results=[];
async function rosterSnapshot(route,phase){
 const state=await page.evaluate(()=>{
  const read=element=>{
   if(!element)return null;
   const style=getComputedStyle(element),r=element.getBoundingClientRect();
   const details=element.tagName==='DETAILS'?getComputedStyle(element,'::details-content'):null;
   return {tag:element.tagName,id:element.id,className:element.getAttribute('class'),open:element.hasAttribute('open'),hidden:element.hidden,
    ariaHidden:element.getAttribute('aria-hidden'),display:style.display,visibility:style.visibility,contentVisibility:style.contentVisibility,
    detailsDisplay:details?.display,detailsVisibility:details?.contentVisibility,overflow:style.overflow,position:style.position,
    rect:{x:r.x,y:r.y,width:r.width,height:r.height},scrollTop:element.scrollTop,scrollHeight:element.scrollHeight,clientHeight:element.clientHeight,
    checkVisibility:typeof element.checkVisibility==='function'?element.checkVisibility({contentVisibilityAuto:true,visibilityProperty:true}):null};
  };
  const radar=document.getElementById('mosaic-lens-right'),roster=radar?.querySelector('details.radar-all-candidates'),summary=roster?.querySelector(':scope > summary');
  const ancestry=[];for(let element=summary;element;element=element.parentElement)ancestry.push(read(element));
  return {viewport:{width:innerWidth,height:innerHeight,scrollX,scrollY},viewportTrace:window.__rosterViewportTrace??[],workspace:{...document.querySelector('.mosaic-workspace')?.dataset},
   focused:read(document.activeElement),radar:read(radar),roster:read(roster),summary:read(summary),ancestry};
 });
 console.log('PLAYBACK_ROSTER_STATE '+JSON.stringify({route,phase,...state}));
 return state;
}
try{
 for(const route of ['mosaic-legacy','mosaic']){
   await page.goto('http://127.0.0.1:5174/?experience='+route);
   await ready();assert.equal(await page.locator('.grid').getAttribute('data-playback'),'paused');
   await pace().selectOption('slow');await setSpeed(3);await ready();
   const initial=await generation(),started=Date.now();
   await btn('Play').click();await next(initial);const slow=Date.now()-started;assert.ok(slow>=2200,'slow pace advanced too early '+slow);
   const current=await generation();await next(current); // No manual picks in either cycle.
   await btn('Pause').click();await ready();const held=await generation();await sleep(2700);assert.equal(await generation(),held);
   await btn('Next').click();await next(held);await ready();
   await pace().selectOption('fast');await setSpeed(1);await ready();const g=await generation(),fastStarted=Date.now();
   await btn('Play').click();await next(g);const fast=Date.now()-fastStarted;assert.ok(fast>=270,'fast pace advanced too early '+fast);
   await btn('Pause').click();await ready();
   await setSpeed(2);await ready();const m=await generation();await sleep(1100);assert.equal(await generation(),m);
   await btn('Play').click();await setSpeed(8);await ready();const slider=await speed().elementHandle();const box=await speed().boundingBox();assert.ok(box);await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await sleep(2000);assert.equal(await generation(),m,'live speed gesture must defer advance');assert.ok(await slider.evaluate(e=>e.isConnected),'slider must survive worker/timer updates');await page.mouse.up();await setSpeed(1);await next(m);await btn('Pause').click();await ready();
   // Manual selections remain optional; verify a selected parent remains represented.
   const parentId=await page.locator('.grid .card').first().getAttribute('data-candidate-id');
   await page.locator('.grid .card').first().getByRole('button',{name:'Pick',exact:true}).click();
   const picked=await generation();await btn('Next').click();await next(picked);await ready();
   assert.ok(await page.locator('.grid .card').evaluateAll((cards,id)=>cards.some(c=>c.getAttribute('data-candidate-id')===id),parentId),'picked parent identity not retained');
   await pace().selectOption('slow');await setSpeed(3);await ready();await btn('Play').click();
   await page.locator('.grid .card canvas').first().click();const focus=await generation();
   await sleep(2700);assert.equal(await generation(),focus,'focus must hold autoplay');
   await btn('Close').click();await next(focus);await btn('Pause').click();await ready();
   await btn('Play').click();await btn('Library').click();const library=await generation();
   await sleep(2700);assert.equal(await generation(),library,'library must hold autoplay');
   await btn('Close').click();await next(library);await btn('Pause').click();await ready();
   const rings=page.locator('#mosaic-lens-left');
   const radar=page.locator('#mosaic-lens-right');
   // Each pane owns one direct disclosure; nested candidate rosters are separate controls.
   for(const [pane,side] of [[rings,'left'],[radar,'right']]){
     if(await pane.getAttribute('open')===null)await pane.locator(':scope > summary[data-lens-focus="'+side+'-summary"]').click();
     assert.equal(await pane.getAttribute('open'),'');
   }
   // Here we test measured membership. The dedicated workspace gate tests staged dwell.
   await rings.getByRole('combobox',{name:'Pipeline presentation'}).selectOption('live');
   await rings.getByRole('combobox',{name:'Reality Rings layout'}).selectOption('rings');
   const ringMap=rings.locator('svg[aria-label="Concentric rings of current generation candidate membership"]');
   const chart=radar.locator('.population-plot');
   await ringMap.waitFor({state:'visible'});await chart.waitFor({state:'visible'});
   const members=()=>page.locator('.grid .card').evaluateAll(es=>es.map(e=>e.dataset.candidateId).sort());
   const ringIds=()=>ringMap.locator('g[data-candidate-id][data-ring]').evaluateAll(es=>es.map(e=>e.dataset.candidateId).sort());
   const points=()=>chart.locator('g[data-candidate-id][data-ring]').evaluateAll(es=>es.map(e=>({id:e.dataset.candidateId,x:Number(e.dataset.x),y:Number(e.dataset.y),ring:Number(e.dataset.ring)})).sort((a,b)=>a.id.localeCompare(b.id)));
   const identities=await members(),viewGeneration=await generation();
   assert.equal(identities.length,16);assert.equal(new Set(identities).size,16);
   assert.deepEqual(await ringIds(),identities,'rings must represent each actual candidate once');
   const measured=await points();assert.deepEqual(measured.map(p=>p.id),identities,'radar must preserve measured candidate identities');
   const display=radar.getByRole('combobox',{name:'Radar display'});
   await display.selectOption('clusters');assert.deepEqual(await points(),measured);
   let clusterKeyboardInspection=false;
   const clusters=chart.locator('g[data-cluster-id]');
   if(await clusters.count()){
     const group=clusters.first(),count=Number(await group.getAttribute('data-count'));
     assert.ok(count>1&&count<=16);await group.focus();await group.press('Enter');
     assert.equal(await group.getAttribute('aria-expanded'),'true');
     const expanded=await radar.locator('[data-radar-group-member]').evaluateAll(es=>es.map(e=>e.dataset.radarGroupMember));
     assert.equal(expanded.length,count);assert.equal(new Set(expanded).size,count);
     assert.ok(expanded.every(id=>identities.includes(id)),'expanded group must contain actual candidates');
     clusterKeyboardInspection=true;
   }
   await display.selectOption('individual');assert.deepEqual(await points(),measured,'individual mode must preserve coordinates');
   assert.equal(await chart.getAttribute('data-display'),'individual');
   await display.selectOption('clusters');assert.deepEqual(await points(),measured,'grouping must preserve coordinates');
   await rings.getByRole('combobox',{name:'View filter metric'}).selectOption('contrast');
   await rings.getByRole('spinbutton',{name:'Minimum metric percent'}).fill('100');
   await rings.getByRole('button',{name:'Add filter ring'}).click();
   await rings.getByRole('button',{name:/Contrast ≥ 100%/}).click();
   assert.ok(await rings.getByText(/Residents at this ring:/).isVisible());
   assert.deepEqual(await ringIds(),identities);
   assert.deepEqual(await members(),identities,'View filtering must not delete or replace candidates');
   assert.equal(await generation(),viewGeneration,'view changes must not advance evolution');
   // Keep capture inside this test's fixed interaction viewport. Full-page CDP
   // capture previously changed responsive pane state between the two readouts.
   await rosterSnapshot(route,'before-viewport-capture');
   if(shots)await page.screenshot({path:join(shots,route+'-rings-radar.png')});
   await rosterSnapshot(route,'after-viewport-capture');
   const roster=radar.locator('details.radar-all-candidates');
   try{
    // Filter changes and screenshots must preserve the explicitly opened pane.
    assert.equal(await radar.getAttribute('open'),'','Radar must stay open through view-only updates');
    if(await roster.getAttribute('open')===null)await roster.locator(':scope > summary').click();
   }catch(error){
    await rosterSnapshot(route,'roster-open-failure');
    let bytes=await page.screenshot({type:'jpeg',quality:35});
    if(bytes.length>90000)bytes=await page.screenshot({type:'jpeg',quality:20});
    if(bytes.length<=90000)console.log('EVOFORGE_ROSTER_VISUAL '+JSON.stringify({route,mime:'image/jpeg',base64:bytes.toString('base64')}));
    else console.log('EVOFORGE_ROSTER_VISUAL_LIMIT '+JSON.stringify({route,bytes:bytes.length,limit:90000}));
    throw error;
   }
   assert.deepEqual(await roster.locator('button[data-radar-candidate]').evaluateAll(es=>es.map(e=>e.dataset.radarCandidate).sort()),identities);
   await roster.locator('button[data-radar-candidate]').first().click();
   await btn('Radar').click();assert.ok(await page.locator('.focus-radar.open').isVisible());
   await btn('Image').click();await btn('Close').click();
   await rings.getByRole('button',{name:'Remove Contrast ring 1'}).click();
   results.push({route,slowObservedMs:slow,fastObservedMs:fast,automaticWithoutPicks:true,pauseNext:true,manualPlay:true,pickedParent:true,focusAndLibraryHold:true,liveRingsRadar:true,clusterCoordinateParity:true,clusterKeyboardInspection,candidateIdentityParity:true});
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({gate:'playback-lenses',results},null,2));
}finally{await browser.close();}
