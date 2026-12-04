import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const lane=process.argv[2],root=process.cwd(),out=resolve('r216-evidence'),rows=[];
await mkdir(out,{recursive:true});
const data=JSON.parse(await readFile('paired/observatory/dist/data.json','utf8')),H=x=>createHash('sha256').update(x).digest('hex');
process.chdir(resolve(root,'paired/observatory'));const server=await serve();process.chdir(root);
const receipt={source:process.env.GITHUB_SHA,lane,sourceRun:data.sourceRun,sourceDigest:data.sourceDigest,scope:'recorded observations, not simulation replay or human/audio acceptance',physicalDevice:false,rows};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
let browser;
try{
 browser=await(lane==='webkit'?webkit:chromium).launch({headless:true});
 const lang=({chromium:'en',webkit:'de',metal:'th'})[lane];
 for(const [id,viewport] of [['desktop',{width:1440,height:900}],['portrait',{width:390,height:844}],['narrow',{width:320,height:640}]]){
  const row={id,viewport,lang,status:'NOT_RUN',screens:{},errors:[],cases:[]};let ctx,page;
  try{
   ctx=await browser.newContext({viewport,deviceScaleFactor:1,acceptDownloads:true,recordVideo:{dir:out+'/video',size:viewport}});page=await ctx.newPage();const video=page.video();page.on('pageerror',e=>row.errors.push(e.message));page.setDefaultTimeout(15000);
   await page.goto(server.base);await page.waitForFunction(()=>!!window.__EVOLUTION_OBSERVATORY__);await page.locator('#lang').selectOption(lang);
   const get=()=>page.evaluate(()=>window.__EVOLUTION_OBSERVATORY__.getState());
   const shot=async label=>{const f=id+'-'+label+'.png',bytes=await page.screenshot({path:out+'/'+f,fullPage:true});row.screens[label]={file:f,sha256:H(bytes),state:await get()};};
   const initial=await get();assert.equal(initial.selection.caseId,'metal/42/0');assert.equal(initial.selection.lineage,'115');assert.equal(initial.parentStatus,'NOT_RECORDED');assert.equal(initial.replay,'OBSERVATION_ONLY');await shot('lineage');
   for(const c of data.cases){
    await page.locator('#case').selectOption(c.id);await page.locator('#tick').fill('360');
    const s=await get();const expected=c.tracks.flatMap(t=>t.points.filter(p=>p[0]===360).map(p=>({id:t.id,lineage:t.lineage,generation:t.generation,species:t.species,point:p})));
    assert.deepEqual(s.active,expected);assert.equal(s.metrics.individuals,c.finalPopulation);assert.equal(s.tracks,c.tracks.length);assert.equal(s.metrics.edgeHeads,expected.filter(t=>t.point[1]>=.9).length);assert.equal(s.metrics.energySum,expected.reduce((n,t)=>n+t.point[2],0));
    const csv=await page.evaluate(()=>window.__EVOLUTION_OBSERVATORY__.exportCSV());assert.equal(csv.trimEnd().split('\n').length-1,c.tracks.reduce((n,t)=>n+t.points.length,0));
    row.cases.push({id:c.id,metrics:s.metrics,tracks:s.tracks,exportRows:csv.trimEnd().split('\n').length-1});
   }
   await page.locator('#case').selectOption('metal/42/100');await page.locator('#lineage').selectOption('115');await page.locator('#tick').fill('15');
   const start=await get();assert.equal(start.selection.tick,15);await page.locator('#play').click();await page.waitForFunction(()=>window.__EVOLUTION_OBSERVATORY__.getState().selection.tick>=45);await page.locator('#play').click();const pause=await get();await page.waitForTimeout(650);assert.deepEqual((await get()).selection,pause.selection);row.playback={start:start.selection.tick,paused:pause.selection.tick};
   await page.locator('#tick').fill('360');await shot('lineage-stress');
   const before=await get();const rejected=await page.evaluate(()=>{const a=window.__EVOLUTION_OBSERVATORY__;return [{tick:361},{lineage:'missing'},{caseId:'unknown'},{lang:'xx'},{parent:'invented'}].map(p=>{try{a.select(p);return false;}catch{return true;}});});assert.ok(rejected.every(Boolean));assert.deepEqual(await get(),before);row.rejected=rejected.length;
   const dl=page.waitForEvent('download');await page.locator('#export').click();const download=await dl;const file=id+'-selected.csv';await download.saveAs(out+'/'+file);const expected=await page.evaluate(()=>window.__EVOLUTION_OBSERVATORY__.exportCSV());assert.equal(await readFile(out+'/'+file,'utf8'),expected);row.export={file,sha256:H(await readFile(out+'/'+file))};
   await page.locator('#case').selectOption('metal/42/100');await shot('all-lineages');
   const layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,lang:document.documentElement.lang,charts:[...document.querySelectorAll('svg')].map(e=>({label:e.getAttribute('aria-label'),width:e.getBoundingClientRect().width})),controls:[...document.querySelectorAll('select,button,input')].map(e=>({id:e.id,height:e.getBoundingClientRect().height,accessible:e.labels?.length>0||e.tagName==='BUTTON'}))}));
   assert.equal(layout.lang,lang);assert.ok(layout.scrollWidth<=layout.width+1);assert.ok(layout.charts.every(c=>c.label&&c.width>0));assert.ok(layout.controls.every(c=>c.height>=44&&c.accessible));row.layout=layout;assert.deepEqual(row.errors,[]);
   await ctx.close();ctx=null;const f=id+'.webm';await video.saveAs(out+'/'+f);row.video={file:f,sha256:H(await readFile(out+'/'+f))};row.status='PASS_OBSERVED_INTERFACE';
  }catch(e){row.status='FAIL';row.error=String(e);await page?.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});}
  finally{await ctx?.close();rows.push(row);await save();}
 }
 assert.equal(rows.filter(r=>r.status==='PASS_OBSERVED_INTERFACE').length,3);receipt.status='PASS_DIAGNOSTIC';
}finally{await browser?.close();await server.close();await save();}
