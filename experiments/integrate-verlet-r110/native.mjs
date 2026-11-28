import {chromium} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='shader-isolation-evidence';
const fixture=await readFile(root+'/compile-probe.html');
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fixture);});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;
try{
 browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('#start').click();
 await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Finished:'),null,{timeout:300000});
 const report=await page.evaluate(()=>window.probeReport());report.pageErrors=errors;
 await writeFile(root+'/compile-receipt.json',JSON.stringify(report,null,2));
 console.log('COMPILE_RECEIPT '+JSON.stringify({...report,rows:report.rows.map(r=>({id:r.id,pass:r.pass,stage:r.stage,ms:r.ms,reason:r.reason,error:r.error?.slice(0,1500),diagnostics:r.diagnostics.map(d=>({...d,message:d.message.slice(0,300)})),scopeErrors:r.scopeErrors.map(e=>({...e,message:e.message.slice(0,300)}))}))}));
 await page.screenshot({path:root+'/compile-results.png',fullPage:true});
 assert.equal(report.stage,'complete');
 assert.equal(report.adapter.fallback,false);
 assert.match(report.adapter.vendor,/apple/i);
 assert.equal(report.rows.length,19);
 assert.ok(report.rows.every(r=>r.pass),'one or more compile probes failed');
 assert.equal(report.negativeControl?.rejected,true);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
