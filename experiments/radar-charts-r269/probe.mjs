// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// R269 radar-charts probe (EvoForge-private #33 comment 8063979683 —
// the radar investigation, plan vs shipped; owner disposition
// 2026-12-25: build the chart fixes F-B and F-C):
//   F-B  focus radar (per-candidate, focus slide-over): the chart now
//        draws its 4 axis spokes centre-to-vertex under the grid
//        (stroke-opacity .25) and carries the 25/50/75/100 scale
//        numerals along the top (Brightness) axis at (146, 120-78f),
//        font-size 8, text-anchor start. Grid polygons, data polygon
//        and the list beneath are regression-pinned to the r268
//        measurement (worker-radar/geometry.json): grid points exact,
//        data points on their axis rays and consistent with the
//        percentages in the list under the chart.
//   F-C  population radar (workspace right pane): radius-scale
//        numerals 25/50/75/100 now sit along the 0-degree spoke at
//        (160+130f+4, 156), font-size 8, and a caption names the
//        perimeter numerals as the angle metric's scale. Grid ring
//        radii, spoke endpoints and the angle numerals are
//        regression-pinned to the r268 measurement.
// Geometry assertions run on parsed SVG attributes (not screenshots);
// screenshots at 1280x800 and 390x844 are archived as evidence.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {createServer} from 'node:http';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,sep,extname} from 'node:path';
const root=process.cwd(),out=resolve('radar-charts-r269-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});
const html=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');
// INTEGRATION RE-POINT (r272, 2026-12-25): hash assert re-pointed exact-hash to the r272 output 9099ff40… (demo-nav-r272 patch chained after the r267 patch; the r269 radar content this probe guards is unchanged, EvoForge-private #35).
assert.equal(H(html),'77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d','patched ALife hash must stay at the r272 output');
const lenses=await readFile('src/ui/evolution-lenses.ts','utf8');
for(const frag of ['class:"radar-scale-label"','class:"radar-radius-label"','class:"radar-angle-caption"','"Perimeter: "+names[angle]+" angle scale"'])assert.ok(lenses.includes(frag),'missing F-B/F-C source fragment: '+frag);
async function serveRoot(dir){
 const base=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');let rel=u.pathname.slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const p=resolve(base,decodeURIComponent(rel));if(!p.startsWith(base+sep))throw Error('path');const bytes=await readFile(p);if(res.destroyed)return;res.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});res.end(bytes);}catch{if(res.destroyed)return;if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(r=>server.close(r))};
}
const site=await serveRoot('composed/site');
const receipt={source:process.env.GITHUB_SHA,scope:'R269 radar charts: F-B focus-radar spokes + top-axis scale numerals, F-C population-radar radius scale + perimeter caption, geometry regression vs the r268 measurement; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const near=(a,b,eps=1e-6)=>Math.abs(a-b)<=eps;
const parsePts=s=>s.trim().split(/\s+/).map(p=>p.split(',').map(Number));

// r268 baseline (worker-radar/geometry.json, measured on r267 bytes;
// r268 did not touch these builders).
const FOCUS_GRID=[[.25,'140,100.5 159.5,120 140,139.5 120.5,120'],[.5,'140,81 179,120 140,159 101,120'],[.75,'140,61.5 198.5,120 140,178.5 81.5,120.00000000000001'],[1,'140,42 218,120 140,198 62,120.00000000000000001']];
const FOCUS_AXES=[['Brightness',140,25],['Contrast',238,123],['Saturation',140,221],['Edge variation',42,123]];
const FOCUS_VERTICES=[[140,42],[218,120],[140,198],[62,120]];

async function openFocusRadar(page){
 await page.goto(site.base+'?experience=mosaic');
 await page.waitForFunction(()=>{const cards=[...document.querySelectorAll('.grid .card')];return cards.some(c=>c.dataset.renderState==='err')||cards.length===16&&cards.every(c=>c.dataset.renderState==='ready');},null,{timeout:120000});
 await page.locator('.grid .card canvas').first().click();
 await page.locator('.modal').waitFor({state:'visible',timeout:30000});
 await page.locator('.modalHead button[data-focus-key="radar"]').click();
 await page.waitForFunction(()=>document.querySelector('.focus-radar.open')?.querySelector('svg'),null,{timeout:30000});
}
const extractFocus=()=>{const sec=document.querySelector('.focus-radar'),svg=sec.querySelector('svg');
 const lines=[...svg.querySelectorAll('line')].map(l=>({x1:+l.getAttribute('x1'),y1:+l.getAttribute('y1'),x2:+l.getAttribute('x2'),y2:+l.getAttribute('y2'),o:l.getAttribute('stroke-opacity')}));
 const polys=[...svg.querySelectorAll('polygon')].map(p=>({points:p.getAttribute('points'),fill:p.getAttribute('fill')}));
 const texts=[...svg.querySelectorAll('text')].map(t=>({text:t.textContent,x:+t.getAttribute('x'),y:+t.getAttribute('y'),anchor:t.getAttribute('text-anchor'),size:t.getAttribute('font-size'),cls:t.getAttribute('class')}));
 const list=[...sec.querySelectorAll('li')].map(li=>li.textContent);
 return {lines,polys,texts,list,viewBox:svg.getAttribute('viewBox')};};
function assertFocus(g,label){
 assert.equal(g.viewBox,'0 0 280 240',label+': viewBox');
 // F-B spokes: exactly 4, centre -> each vertex, grid styling.
 assert.equal(g.lines.length,4,label+': focus chart must draw exactly 4 spokes, got '+g.lines.length);
 for(const [i,l] of g.lines.entries()){
  assert.ok(near(l.x1,140)&&near(l.y1,120),label+': spoke '+i+' must start at the centre');
  const [vx,vy]=FOCUS_VERTICES[i];
  assert.ok(near(l.x2,vx)&&near(l.y2,vy),label+': spoke '+i+' must end at vertex '+vx+','+vy+', got '+l.x2+','+l.y2);
  assert.equal(l.o,'0.25',label+': spoke '+i+' stroke-opacity');
 }
 // F-B scale numerals along the top axis.
 const scale=g.texts.filter(t=>t.cls==='radar-scale-label');
 assert.equal(scale.length,4,label+': exactly 4 scale numerals');
 for(const [i,t] of scale.entries()){const f=[.25,.5,.75,1][i];
  assert.equal(t.text,String(f*100),label+': scale numeral '+i+' text');
  assert.ok(near(t.x,146)&&near(t.y,120-78*f),label+': scale numeral '+t.text+' must sit at (146,'+(120-78*f)+'), got ('+t.x+','+t.y+')');
  assert.equal(t.anchor,'start',label+': scale numeral anchor');assert.equal(t.size,'8',label+': scale numeral font-size');
 }
 // Regression: grid polygons exact vs r268; data polygon on its rays
 // and consistent with the percentages in the list beneath.
 const grid=g.polys.filter(p=>p.fill==='none'),data=g.polys.find(p=>p.fill==='#0d9488');
 assert.equal(grid.length,4,label+': 4 grid polygons');assert.ok(data,label+': data polygon present');
 for(const [i,[f,expected]] of FOCUS_GRID.entries()){
  const got=parsePts(grid[i].points),want=parsePts(expected);
  assert.equal(got.length,4,label+': grid polygon '+f+' point count');
  for(const [j,pt] of got.entries())assert.ok(near(pt[0],want[j][0],1e-9)&&near(pt[1],want[j][1],1e-9),label+': grid polygon '+f+' point '+j+' changed: '+grid[i].points);
 }
 const dp=parsePts(data.points);assert.equal(dp.length,4,label+': data polygon point count');
 assert.equal(g.list.length,4,label+': list under chart keeps 4 rows');
 for(const [i,pt] of dp.entries()){
  const [vx,vy]=FOCUS_VERTICES[i],dist=Math.hypot(pt[0]-140,pt[1]-120);
  const cross=Math.abs((pt[0]-140)*(vy-120)-(pt[1]-120)*(vx-140));
  assert.ok(cross<1e-6,label+': data point '+i+' must stay on its axis ray');
  assert.ok(dist<=78+1e-6,label+': data point '+i+' inside the grid');
  const listed=Number(/(\d+)%/.exec(g.list[i])?.[1]);
  assert.ok(Math.abs(dist/78*100-listed)<=0.51,label+': data point '+i+' plots '+Math.round(dist/78*100)+'% but the list says '+listed+'%');
 }
 // Axis name labels unchanged.
 for(const [name,x,y] of FOCUS_AXES){const t=g.texts.find(t=>t.text===name);assert.ok(t,label+': axis label '+name+' present');assert.ok(near(t.x,x)&&near(t.y,y),label+': axis label '+name+' moved to ('+t.x+','+t.y+')');}
 return {spokes:g.lines.length,scale:scale.map(t=>t.text),dataPoints:dp};
}

// ---------- Row 1: focus radar F-B (desktop + phone) ----------
const row1={id:'focus-radar-spokes-and-scale',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [label,vp] of [['desktop',{width:1280,height:800}],['phone',{width:390,height:844}]]){
  const ctx=await browser.newContext({viewport:vp,serviceWorkers:'block'});
  const page=await ctx.newPage();page.on('pageerror',e=>row1.errors.push(label+': '+String(e)));page.setDefaultTimeout(30000);
  await openFocusRadar(page);
  const g=await page.evaluate(extractFocus);
  row1.checks[label]=assertFocus(g,label);
  // The panel re-renders in place on state changes (replaceWith), so
  // an element screenshot can lose the race and detach; a clipped
  // page screenshot of the panel's box is stable across the swap.
  const box=await page.evaluate(()=>{const r=document.querySelector('.focus-radar').getBoundingClientRect();return {x:Math.max(0,r.x),y:Math.max(0,r.y),width:Math.min(innerWidth,r.width),height:Math.min(innerHeight,r.height)};});
  await page.screenshot({path:out+'/focus-radar-'+label+'.png',clip:box});
  await ctx.close();
 }
 assert.deepEqual(row1.errors,[],'page errors: '+row1.errors.join(' | '));
 row1.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row1.status='FAIL';row1.error=String(e);}
receipt.rows.push(row1);

// ---------- Row 2: population radar F-C (desktop + phone) ----------
const row2={id:'population-radar-radius-scale',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const extractPop=()=>{const svg=document.querySelector('#mosaic-lens-right svg.population-plot');if(!svg)return null;
  const circles=[...svg.querySelectorAll(':scope > circle')].map(c=>+c.getAttribute('r'));
  const lines=[...svg.querySelectorAll(':scope > line')].map(l=>({x1:+l.getAttribute('x1'),y1:+l.getAttribute('y1'),x2:+l.getAttribute('x2'),y2:+l.getAttribute('y2')}));
  const texts=[...svg.querySelectorAll(':scope > text')].map(t=>({text:t.textContent,x:+t.getAttribute('x'),y:+t.getAttribute('y'),anchor:t.getAttribute('text-anchor'),size:t.getAttribute('font-size'),cls:t.getAttribute('class')}));
  const angleSel=document.querySelector('#mosaic-lens-right select[aria-label="Angle"]')?.value||document.querySelector('select[aria-label="Angle"]')?.value;
  return {circles,lines,texts,angleSel};};
 const NAMES={brightness:'Brightness',contrast:'Contrast',saturation:'Saturation',edge:'Edge variation'};
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 const page=await ctx.newPage();page.on('pageerror',e=>row2.errors.push(String(e)));page.setDefaultTimeout(30000);
 await page.goto(site.base+'?experience=mosaic-craft');
 await page.waitForFunction(()=>document.querySelector('#mosaic-lens-right svg.population-plot'),null,{timeout:120000});
 const g=await page.evaluate(extractPop);
 assert.ok(g,'population radar svg present');
 // Regression: ring radii + spokes + angle numerals vs r268.
 assert.deepEqual(g.circles.map(r=>Math.round(r*10)/10),[32.5,65,97.5,130],'grid ring radii changed: '+JSON.stringify(g.circles));
 assert.equal(g.lines.length,5,'population chart keeps 5 spokes');
 for(const [i,l] of g.lines.entries()){const f=[0,.25,.5,.75,1][i],a=(-135+270*f)*Math.PI/180;
  assert.ok(near(l.x1,160)&&near(l.y1,160)&&near(l.x2,160+130*Math.cos(a))&&near(l.y2,160+130*Math.sin(a)),'spoke '+i+' endpoints changed');}
 const angleTexts=g.texts.filter(t=>!t.cls);
 assert.equal(angleTexts.length,5,'perimeter angle numerals remain (5)');
 for(const [i,t] of angleTexts.entries()){const f=[0,.25,.5,.75,1][i],a=(-135+270*f)*Math.PI/180;
  assert.equal(t.text,String(f*100),'angle numeral '+i+' text');
  assert.ok(near(t.x,160+145*Math.cos(a))&&near(t.y,164+145*Math.sin(a)),'angle numeral '+t.text+' moved to ('+t.x+','+t.y+')');}
 // F-C radius scale along the 0-degree spoke.
 const radius=g.texts.filter(t=>t.cls==='radar-radius-label');
 assert.equal(radius.length,4,'exactly 4 radius-scale numerals');
 for(const [i,t] of radius.entries()){const f=[.25,.5,.75,1][i];
  assert.equal(t.text,String(f*100),'radius numeral '+i+' text');
  assert.ok(near(t.x,160+130*f+4)&&near(t.y,156),'radius numeral '+t.text+' must sit at ('+(160+130*f+4)+',156), got ('+t.x+','+t.y+')');
  assert.equal(t.size,'8','radius numeral font-size');}
 // F-C perimeter caption names the angle metric.
 const cap=g.texts.find(t=>t.cls==='radar-angle-caption');
 assert.ok(cap,'perimeter caption present');
 assert.equal(cap.text,'Perimeter: '+NAMES[g.angleSel]+' angle scale','caption must name the current angle metric, got: '+cap.text);
 row2.checks.desktop={rings:g.circles,radiusLabels:radius.map(t=>t.text),caption:cap.text};
 if(!await page.evaluate(()=>document.querySelector('#mosaic-lens-right').open))await page.locator('#mosaic-lens-right summary').click();
 await page.waitForFunction(()=>document.querySelector('#mosaic-lens-right').open,null,{timeout:30000});
 // R270 hardening (probe-only; assertions unchanged): the r270 CI
 // run 51790401896 lost this element screenshot to the same
 // re-render detach race row 1 already documents — the pane
 // re-renders in place, so capture a clipped page screenshot of
 // the pane's box instead, the pattern rows 1 and 2-phone use.
 const popBox=await page.evaluate(()=>{const r=document.querySelector('#mosaic-lens-right').getBoundingClientRect();return {x:Math.max(0,r.x),y:Math.max(0,r.y),width:Math.min(innerWidth,r.width),height:Math.min(innerHeight,r.height)};});
 await page.screenshot({path:out+'/population-radar-desktop.png',clip:popBox});
 await ctx.close();
 // Phone: open the radar pane from the dock and confirm the labels render.
 const pctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const ppage=await pctx.newPage();ppage.on('pageerror',e=>row2.errors.push('phone: '+String(e)));ppage.setDefaultTimeout(30000);
 await ppage.goto(site.base+'?experience=mosaic-craft');
 await ppage.waitForFunction(()=>document.querySelector('.lens-dock'),null,{timeout:120000});
 if(!await ppage.evaluate(()=>!!document.querySelector('#mosaic-lens-right')?.open)){
  await ppage.locator('[data-lens-focus="right-dock"]').click();
 }
 await ppage.waitForFunction(()=>{const p=document.querySelector('#mosaic-lens-right');return p&&p.querySelectorAll('svg.population-plot .radar-radius-label').length===4&&p.querySelector('svg.population-plot .radar-angle-caption');},null,{timeout:60000});
 // Measured, not asserted visible: at <=640px the pre-existing
 // show-plot rule hides the plot until toggled (and the workspace
 // media query hides the toggle), so the phone pane serves the
 // roster/cards — r268 behaviour this batch does not change. The
 // F-C geometry is in the DOM at phone size; the phone legibility
 // requirement lands on the focus slide-over (row 1).
 row2.checks.phone=await ppage.evaluate(()=>{const svg=document.querySelector('#mosaic-lens-right svg.population-plot');return {radiusLabels:svg.querySelectorAll('.radar-radius-label').length,caption:svg.querySelector('.radar-angle-caption')?.textContent,plotDisplay:getComputedStyle(svg).display};});
 // The open pane is position:fixed at this width and re-renders on
 // state changes, so capture the viewport, not the element.
 await ppage.screenshot({path:out+'/population-radar-phone.png'});
 await pctx.close();
 assert.deepEqual(row2.errors,[],'page errors: '+row2.errors.join(' | '));
 row2.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row2.status='FAIL';row2.error=String(e);}
receipt.rows.push(row2);

receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,checks:r.checks,error:r.error||undefined})),null,2));
await site.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
