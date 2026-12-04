import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';import {createHash} from 'node:crypto';
const lane=process.argv[2],root=process.cwd(),out=resolve('r226-evidence'),rows=[],H=x=>createHash('sha256').update(x).digest('hex');
const data=JSON.parse(await readFile('paired/observatory/dist/genealogy.json','utf8'));await mkdir(out,{recursive:true});
process.chdir(resolve(root,'paired/observatory'));const server=await serve();process.chdir(root);
const browser=await(lane==='webkit'?webkit:chromium).launch({headless:true});
try{for(const width of [320,1440])for(const locale of ['en','de','th']){
 const page=await browser.newPage({viewport:{width,height:width===320?740:1000},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(server.base);await page.waitForFunction(()=>window.__EVOLUTION_GENEALOGY__&&window.__EVOLUTION_OBSERVATORY__);await page.locator('#lang').selectOption(locale);
 const state=()=>page.evaluate(()=>window.__EVOLUTION_GENEALOGY__.getState()),obs=()=>page.evaluate(()=>window.__EVOLUTION_OBSERVATORY__.getState());
 const old=await obs();assert.equal(old.parentStatus,'NOT_RECORDED');await page.locator('#open-genealogy').click();await page.locator('#gene-dialog').waitFor({state:'visible'});
 const initial=await state();assert.equal(initial.case.seed,314159);assert.equal(initial.case.lane,'metal');assert.equal(initial.individual.id,'25:69');assert.deepEqual(initial.ancestors,['15:0','20:34','25:69']);assert.equal(initial.observationLink,'NOT_LINKED_DIFFERENT_RUN');assert.deepEqual(await obs(),old);
 let checked=0;
 for(const c of data.cases){
  await page.locator('#gene-case').selectOption(c.id);
  for(const n of c.nodes){
   const s=await page.evaluate(p=>window.__EVOLUTION_GENEALOGY__.select(p),{caseId:c.id,lineage:n.lineage,individual:n.id});
   assert.deepEqual(s.individual,n);assert.deepEqual(s.birth,c.events.find(e=>e.child===n.id)??null);assert.deepEqual(s.children,c.events.filter(e=>e.parent===n.id).map(e=>e.child));assert.deepEqual(s.finalObserved,c.finalObserved[n.id]??null);
   assert.equal(s.sourceRun,47291891517);assert.equal(s.case.epoch,c.epoch);assert.equal(s.observationLink,'NOT_LINKED_DIFFERENT_RUN');checked++;
  }
 }
 assert.equal(checked,147);const before=await state();
 const rejected=await page.evaluate(()=>{const a=window.__EVOLUTION_GENEALOGY__;return [{caseId:'metal/42/0'},{lineage:-1},{individual:'unknown'},{parent:'invented'}].map(p=>{try{a.select(p);return false;}catch{return true;}});});assert.ok(rejected.every(Boolean));assert.deepEqual(await state(),before);
 await page.evaluate(id=>window.__EVOLUTION_GENEALOGY__.select({caseId:id,lineage:115,individual:'25:69'}),initial.case.id);
 await page.locator('#gene-ancestor-20-34').focus();await page.keyboard.press('Enter');
 assert.equal((await state()).individual.id,'20:34');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'gene-ancestor-20-34');
 await page.locator('#gene-individual').selectOption('25:69');assert.equal((await state()).individual.id,'25:69');
 const compact=await page.evaluate(()=>{
  const s=document.getElementById('gene-individual'),b=document.getElementById('gene-close'),title=document.getElementById('gene-selected-summary'),style=getComputedStyle(s),ctx=document.createElement('canvas').getContext('2d');ctx.font=style.font;
  const widest=Math.max(...Array.from(s.options).map(o=>ctx.measureText(o.textContent).width));
  const usable=s.clientWidth-48;const range=document.createRange();range.selectNodeContents(b);const heading=document.getElementById('gene-title');const hs=getComputedStyle(heading);ctx.font=hs.font;const headingWidest=Math.max(...heading.textContent.split(/\s+/).map(w=>ctx.measureText(w).width));
  return {headingWidest,headingWidth:heading.clientWidth,widest,usable,closeTextRects:range.getClientRects().length,closeWhiteSpace:getComputedStyle(b).whiteSpace,describedBy:s.getAttribute('aria-describedby'),description:title.textContent,selected:s.selectedOptions[0].textContent};
 });
 assert.ok(compact.widest<=compact.usable,JSON.stringify(compact));if(locale!=='th')assert.ok(compact.headingWidest<=compact.headingWidth+1,JSON.stringify(compact));assert.equal(compact.closeTextRects,1);assert.equal(compact.closeWhiteSpace,'nowrap');assert.equal(compact.describedBy,'gene-selected-summary');assert.ok(compact.description.includes('25')&&compact.description.includes('69')&&compact.description.includes('G3'));assert.equal(compact.selected,'G3 · #25 · T69');
 const names={en:{dialog:'Recorded genealogy',individual:'Individual',close:'Close'},de:{dialog:'Erfasste Abstammung',individual:'Individuum',close:'Schließen'},th:{dialog:'สายตระกูลที่บันทึกไว้',individual:'ตัวสิ่งมีชีวิต',close:'ปิด'}}[locale];
 assert.equal(await page.getByRole('dialog',{name:names.dialog,exact:true}).count(),1);
 assert.equal(await page.getByRole('combobox',{name:names.individual,exact:true}).count(),1);
 assert.equal(await page.getByRole('button',{name:names.close,exact:true}).count(),1);
 const snapshot=await page.locator('#gene-dialog').ariaSnapshot();assert.ok(snapshot.includes('dialog')&&snapshot.includes(names.dialog)&&snapshot.includes(names.individual));
 const snapshotFile=lane+'-'+locale+'-'+width+'-aria.txt';await writeFile(out+'/'+snapshotFile,snapshot);
 const layout=await page.evaluate(()=>{const d=document.getElementById('gene-dialog'),r=d.getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,dialogWidth:d.clientWidth,dialogScrollWidth:d.scrollWidth,rect:{left:r.left,right:r.right},controls:[...d.querySelectorAll('button,select')].map(e=>({height:e.getBoundingClientRect().height,accessible:e.tagName==='BUTTON'||e.labels.length>0}))};});
 assert.ok(layout.scrollWidth<=width+1&&layout.dialogScrollWidth<=layout.dialogWidth+1&&layout.rect.left>=0&&layout.rect.right<=width+1,JSON.stringify(layout));assert.ok(layout.controls.every(x=>x.height>=44&&x.accessible));
 await page.locator('#gene-dialog').evaluate(d=>d.scrollTop=0);
 const topFile=lane+'-'+locale+'-'+width+'-top.png',topBytes=await page.screenshot({path:out+'/'+topFile});
 const expected=await page.evaluate(()=>window.__EVOLUTION_GENEALOGY__.exportCSV());const download=page.waitForEvent('download');await page.locator('#gene-export').click();const dl=await download;const csv=lane+'-'+locale+'-'+width+'.csv';await dl.saveAs(out+'/'+csv);assert.equal(await readFile(out+'/'+csv,'utf8'),expected);
 const sticky=await page.locator('#gene-close').evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,visible:r.top>=0&&r.bottom<=innerHeight};});
 assert.ok(sticky.visible,JSON.stringify(sticky));
 const file=lane+'-'+locale+'-'+width+'.png',bytes=await page.screenshot({path:out+'/'+file});
 await page.keyboard.press('Escape');await page.locator('#gene-dialog').waitFor({state:'detached'});assert.equal(await page.locator('#open-genealogy').evaluate(e=>e===document.activeElement),true);assert.deepEqual(await obs(),old);assert.deepEqual(errors,[]);
 rows.push({width,locale,checked,rejected:rejected.length,layout,sticky,compact,aria:{file:snapshotFile,sha256:H(snapshot)},topFile,topSha256:H(topBytes),keyboardAncestor:true,file,sha256:H(bytes),csv,csvSha256:H(await readFile(out+'/'+csv)),status:'PASS_LAYOUT_DIAGNOSTIC'});await writeFile(out+'/receipt.json',JSON.stringify({lane,source:process.env.GITHUB_SHA,scope:'recorded genealogy, separate from observations, no human/assistive acceptance',rows},null,2));await page.close();
}}finally{await browser.close();await server.close();}
assert.equal(rows.length,6);console.log(JSON.stringify({lane,layouts:rows.length,individualChecks:rows.reduce((n,r)=>n+r.checked,0)}));
