import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve('r220-evidence'),data=JSON.parse(await readFile(root+'/site/genealogy.json','utf8')),H=x=>createHash('sha256').update(x).digest('hex');
const rows=[];
for(const [name,type] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await type.launch({headless:true});
 try{for(const width of [320,1440]){
  const page=await browser.newPage({viewport:{width,height:width===320?740:1000},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(pathToFileURL(root+'/site/index.html').href);
  assert.equal(await page.locator('details.case').count(),6);
  for(let i=0;i<6;i++){
   const el=page.locator('details.case').nth(i);
   await el.locator(':scope > summary').evaluate(s=>{if(!s.parentElement.open)s.click();});
   assert.equal(await el.locator('.changes').count(),data.cases[i].events.length);
   const v=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(v.scroll<=v.w+1,JSON.stringify(v));
  }
  assert.equal(await page.locator('.changes').count(),51);
  assert.equal(await page.locator('a[href="births.csv"]').count(),1);
  assert.equal(await page.locator('a[href="genealogy.json"]').count(),1);
  assert.deepEqual(errors,[]);
  const file=name+'-'+width+'.png',bytes=await page.screenshot({path:root+'/'+file,fullPage:true});
  rows.push({name,width,edges:51,status:'PASS_LAYOUT_DIAGNOSTIC',file,sha256:H(bytes)});
  await page.close();
 }}finally{await browser.close();}
}
await writeFile(root+'/browser.json',JSON.stringify({scope:'recorded genealogy static layout, not human acceptance',rows},null,2));
console.log(JSON.stringify(rows));
