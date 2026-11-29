import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const name=process.argv[2]||'chromium',out='world-pilot-'+name;
await mkdir(out,{recursive:true});
const dir=fileURLToPath(new URL('.',import.meta.url));
const allowed=new Set(['index.html','catalog.mjs','registry.mjs','earth-basic.mjs']);
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(path==='favicon.ico'){res.writeHead(204).end();return;}assert.ok(allowed.has(path));res.writeHead(200,{'content-type':path.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','cache-control':'no-store'}).end(await readFile(join(dir,path)));}catch{res.writeHead(404).end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;const rows=[];
try{
 browser=await ({chromium,webkit}[name]).launch(name==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 for(const blocked of [false,true]){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  if(blocked)await context.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:orig.call(this,kind,...args);};});
  const page=await context.newPage(),requests=[],errors=[];page.on('request',r=>requests.push(new URL(r.url()).pathname));page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>!!window.__WORLD_PILOT__);
   assert.equal(await page.locator('#choices button').count(),0);assert.equal(requests.includes('/earth-basic.mjs'),false);
   await page.locator('#check').click();
   assert.equal(await page.locator('#choices button').count(),blocked?0:5);
   assert.equal(requests.includes('/earth-basic.mjs'),false);
   if(!blocked){
    await assert.rejects(page.evaluate(()=>window.__WORLD_PILOT__.prepare('europa')),/not implemented/);
    assert.equal(requests.includes('/earth-basic.mjs'),false);
    await page.locator('[data-world="desert"]').click();await page.waitForFunction(()=>window.__WORLD_PILOT__.getPrepared()?.world==='desert');
    assert.equal(requests.filter(x=>x==='/earth-basic.mjs').length,1);
    await page.locator('[data-world="coastal"]').click();await page.waitForFunction(()=>window.__WORLD_PILOT__.getPrepared()?.world==='coastal');
    assert.equal(requests.filter(x=>x==='/earth-basic.mjs').length,1);
   }else await assert.rejects(page.evaluate(()=>window.__WORLD_PILOT__.prepare('temperate')),/No admitted/);
   assert.deepEqual(errors,[]);rows.push({blocked,pass:true,requests,scope:'real detached WebGL2 readback, WASM API and lazy config preparation, no live simulation'});
   await page.screenshot({path:out+'/'+(blocked?'blocked':'eligible')+'.png',fullPage:true});
  }finally{await context.close();}
 }
 console.log('WORLD_REGISTRY_RECEIPT '+JSON.stringify({name,rows}));
}finally{await writeFile(out+'/receipt.json',JSON.stringify({name,rows},null,2));await browser?.close();await new Promise(ok=>server.close(ok));}
