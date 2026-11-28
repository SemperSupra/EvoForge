import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(process.env.EXPECTED_SOURCE??'',/^[a-f0-9]{40}$/,'exact candidate source is required');
assert.equal(source,process.env.EXPECTED_SOURCE);
const out='stable-storage-evidence',dist=resolve(process.env.EVOFORGE_DIST_DIR||'dist');
await mkdir(out,{recursive:true});
const errors=[],httpErrors=[],rows=[];
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
// Match the deployed project path, including the nested preview, on one actual origin.
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/EvoForge/storage-fixture.html'){
   res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
   res.end('<!doctype html><title>Storage upgrade fixture</title><link rel="icon" href="data:,"><p>Before application startup</p>');return;
  }
  const prefix=url.pathname.startsWith('/EvoForge/preview/')?'/EvoForge/preview/':'/EvoForge/';
  assert.ok(url.pathname.startsWith(prefix),'unexpected route');
  let relative=decodeURIComponent(url.pathname.slice(prefix.length));
  if(!relative||relative.endsWith('/'))relative+='index.html';
  const target=resolve(dist,relative);assert.ok(target.startsWith(dist+sep));
  const data=await readFile(target);
  res.writeHead(200,{'content-type':mime[extname(target)]||'application/octet-stream'});res.end(data);
 }catch(error){httpErrors.push({url:req.url,error:String(error)});res.writeHead(404);res.end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port,base=origin+'/EvoForge/',preview=base+'preview/';
const stableDB='evoforge-db',previewDB='evoforge-preview-db';
const stableTheme='evoforge.appearance.v1',previewTheme='evoforge.preview.appearance.v1';
const stableLens='evoforge:mosaic-lens-layout-v1',previewLens='evoforge:preview:mosaic-lens-layout-v1';
const oldStableCache='evoforge-alife-0.1.0-rdte.5',newStableCache='evoforge-alife-0.1.0-rdte.10',previewCache='evoforge-preview-alife-0.1.0-rdte.9';
const ready=p=>p.waitForFunction(()=>document.querySelectorAll('.grid .card[data-render-state="ready"]').length===16,null,{timeout:120000});
const library=p=>p.getByRole('dialog',{name:'Favorites library',exact:true});
const readDB=(p,name)=>p.evaluate(name=>new Promise((ok,fail)=>{
 const request=indexedDB.open(name);
 request.onblocked=()=>fail(new Error('Database read blocked: '+name));
 request.onupgradeneeded=()=>{request.transaction.abort();fail(new Error('Expected existing database '+name));};
 request.onerror=()=>fail(request.error);
 request.onsuccess=()=>{
  const db=request.result;
  try{
  const tx=db.transaction(['favorites','settings']);
  const favorites=tx.objectStore('favorites'),settings=tx.objectStore('settings');
  const result={name:db.name,version:db.version,stores:Array.from(db.objectStoreNames),favoriteKeyPath:favorites.keyPath,indexes:Array.from(favorites.indexNames),createdIndexKeyPath:favorites.index('by-createdAt').keyPath};
  const values=favorites.index('by-createdAt').getAll(),keys=settings.getAllKeys(),settingsValues=settings.getAll();
  tx.oncomplete=()=>{Object.assign(result,{favorites:values.result,settings:Object.fromEntries(keys.result.map((key,i)=>[key,settingsValues.result[i]]))});db.close();ok(result);};
  tx.onerror=tx.onabort=()=>{db.close();fail(tx.error||new Error('Database read aborted'));};
  }catch(error){db.close();fail(error);}
 };
}),name);
const saveFavorite=async p=>{
 await p.locator('.grid .card').first().getByRole('button',{name:'Favorite',exact:true}).click();
 try {
  await p.waitForFunction(()=>document.querySelector('.gallery-notice')?.textContent==='Saved to Library',null,{timeout:30000});
 } catch(error) {
  const snapshot=await p.evaluate(()=>({url:location.pathname+location.search,notice:document.querySelector('.gallery-notice')?.textContent,noticeCount:document.querySelectorAll('.gallery-notice').length,active:document.activeElement?.getAttribute('aria-label'),cards:document.querySelectorAll('.grid .card').length}));
  let database;
  try { database=await readDB(p,stableDB); } catch(readError) { database={error:String(readError)}; }
  console.error('STORAGE_SAVE_FAILURE '+JSON.stringify({snapshot,database,pageErrors:errors,httpErrors}));
  await p.screenshot({path:out+'/save-failure.png'});
  throw error;
 }
};
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
let browser,context;
try{
 browser=await chromium.launch();
 // Obtain a valid, current recipe through the human UI; do not fabricate engine data.
 const authoring=await browser.newContext({viewport:{width:1600,height:1000},serviceWorkers:'block'});
 const author=await authoring.newPage();author.on('pageerror',e=>errors.push({phase:'authoring',message:e.message}));
 await author.goto(base+'?experience=mosaic-craft');await ready(author);await saveFavorite(author);
 const authored=await readDB(author,stableDB);assert.equal(authored.favorites.length,1);
 const valid=authored.favorites[0];assert.equal(valid.recipeJson.recipeFormatVersion,1);
 assert.equal(valid.recipeJson.genomeQ16.encoding,'base64-u16le');assert.ok(valid.recipeJson.engineId&&valid.recipeJson.engineVersion);
 await authoring.close();

 context=await browser.newContext({viewport:{width:1600,height:1000},serviceWorkers:'allow'});
 const page=await context.newPage();page.on('pageerror',e=>errors.push({phase:'migration',message:e.message}));
 await page.goto(base+'storage-fixture.html');
 const existing={...valid,id:'existing-stable-favorite',createdAt:'2026-01-01T12:00:00.000Z',label:'Previously saved stable favorite'};
 const previewRecord={...valid,id:'preview-sentinel-favorite',createdAt:'2026-01-02T12:00:00.000Z',label:'Preview favorite must be retained'};
 const appearance={theme:'light',labels:'shown'},previewAppearance={theme:'dark',labels:'compact'};
 const lens={leftWidth:333,rightWidth:319,combined:false,pipelineMode:'live',stageMs:650,ringsOpen:true,radarOpen:true};
 const previewLayout={leftWidth:287,rightWidth:291,pipelineMode:'walkthrough'};
 await page.evaluate(async f=>{
  // This fixture predates application startup and matches the shipped v1 schema.
  const seed=async(name,record,settings)=>new Promise((ok,fail)=>{
   const r=indexedDB.open(name,1);
   r.onupgradeneeded=()=>{const favorites=r.result.createObjectStore('favorites',{keyPath:'id'});favorites.createIndex('by-createdAt','createdAt');r.result.createObjectStore('settings');};
   r.onerror=()=>fail(r.error);
   r.onsuccess=()=>{const db=r.result,tx=db.transaction(['favorites','settings'],'readwrite');tx.objectStore('favorites').put(record);for(const [key,value] of Object.entries(settings))tx.objectStore('settings').put(value,key);tx.oncomplete=()=>{db.close();ok();};tx.onerror=()=>{db.close();fail(tx.error);};};
  });
  await seed(f.stableDB,f.existing,{seedFavoriteIds:[f.existing.id],migrationSentinel:{value:'retain stable setting',schema:1}});
  await seed(f.previewDB,f.previewRecord,{seedFavoriteIds:[],previewSentinel:{value:'retain preview setting',schema:1}});
  localStorage.setItem(f.stableTheme,JSON.stringify(f.appearance));localStorage.setItem(f.previewTheme,JSON.stringify(f.previewAppearance));
  localStorage.setItem(f.stableLens,JSON.stringify(f.lens));localStorage.setItem(f.previewLens,JSON.stringify(f.previewLayout));
  await(await caches.open(f.oldStableCache)).put(f.base+'experiences/alife/index.html',new Response('Old stable shell fixture'));
  await(await caches.open(f.previewCache)).put(f.preview+'retain-marker',new Response('Preview cache bytes must remain'));
 },{stableDB,previewDB,existing,previewRecord,stableTheme,previewTheme,stableLens,previewLens,appearance,previewAppearance,lens,previewLayout,oldStableCache,previewCache,base,preview});
 const before=await readDB(page,stableDB),previewBefore=await readDB(page,previewDB);
 assert.equal(before.version,1);assert.equal(before.favoriteKeyPath,'id');assert.deepEqual(before.indexes,['by-createdAt']);assert.equal(before.createdIndexKeyPath,'createdAt');

 await page.goto(base+'?experience=mosaic-craft');await ready(page);
 assert.equal(await page.locator('html').getAttribute('data-ef-theme'),'light');
 assert.equal(await page.locator('html').getAttribute('data-ef-labels'),'shown');
 assert.equal(await page.locator('#mosaic-lens-left').getByRole('combobox',{name:'Pipeline presentation'}).inputValue(),'live');
 await page.getByRole('button',{name:'Library',exact:true}).click();
 const oldRow=library(page).locator('.row').filter({has:page.getByText(existing.label,{exact:true})});
 await oldRow.waitFor({state:'visible'});assert.equal(await oldRow.getByRole('checkbox').isChecked(),true,'persisted seed setting must be read');
 assert.equal(await library(page).locator('.row').count(),1);
 const [download]=await Promise.all([page.waitForEvent('download'),oldRow.getByRole('button',{name:'Recipe',exact:true}).click()]);
 const exported=JSON.parse(await readFile(await download.path(),'utf8'));assert.deepEqual(exported,existing.recipeJson,'existing recipe export must remain exact');
 await library(page).getByRole('button',{name:'Close',exact:true}).click();
 await saveFavorite(page);
 const withNew=await readDB(page,stableDB);assert.equal(withNew.favorites.length,2);
 assert.deepEqual(withNew.favorites.find(f=>f.id===existing.id),existing,'saving must not rewrite an old favorite');
 const added=withNew.favorites.find(f=>f.id!==existing.id);assert.ok(added&&added.id&&added.recipeJson.engineVersion);
 await page.reload();await ready(page);
 await page.getByRole('button',{name:'Library',exact:true}).click();await oldRow.waitFor({state:'visible'});
 await page.waitForFunction(()=>document.querySelectorAll('[aria-label="Favorites library"] .row').length===2);
 assert.equal(await oldRow.getByRole('checkbox').isChecked(),true);
 const reloaded=await readDB(page,stableDB);assert.deepEqual(reloaded.favorites,withNew.favorites,'both recipes must persist across reload');
 assert.deepEqual(reloaded.settings,before.settings,'opening/saving must preserve existing settings');
 await library(page).getByRole('button',{name:'Seed: None',exact:true}).click();
 await page.waitForFunction(()=>[...document.querySelectorAll('[aria-label="Favorites library"] input[type=checkbox]')].every(e=>!e.checked));
 assert.deepEqual((await readDB(page,stableDB)).settings.seedFavoriteIds,[]);
 await page.reload();await ready(page);await page.getByRole('button',{name:'Library',exact:true}).click();await oldRow.waitFor({state:'visible'});
 assert.equal(await oldRow.getByRole('checkbox').isChecked(),false,'updated seed setting must survive reload');
 assert.deepEqual((await readDB(page,stableDB)).settings.migrationSentinel,before.settings.migrationSentinel);
 await page.screenshot({path:out+'/stable-library-after-reload.png'});

 // Stable shell migration may retire only stable caches, including under the real project prefix.
 await page.goto(base+'experiences/alife/index.html?mode=observe&profile=mobile');
 await page.locator('#mobile-start-button').waitFor({state:'visible'});
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:30000});
 await page.waitForFunction(async({oldStableCache,newStableCache,previewCache})=>{const keys=await caches.keys();return !keys.includes(oldStableCache)&&keys.includes(newStableCache)&&keys.includes(previewCache);},{oldStableCache,newStableCache,previewCache},{timeout:30000});
 const workerScope=await page.evaluate(async()=> (await navigator.serviceWorker.getRegistration()).scope);assert.equal(workerScope,base+'experiences/alife/');
 const preserved=await page.evaluate(async({previewTheme,previewLens,previewCache,preview,newStableCache})=>{
  const response=await(await caches.open(previewCache)).match(preview+'retain-marker');
  return {theme:localStorage.getItem(previewTheme),lens:localStorage.getItem(previewLens),cache:response?await response.text():null,stableCacheKeys:(await(await caches.open(newStableCache)).keys()).map(r=>r.url).sort()};
 },{previewTheme,previewLens,previewCache,preview,newStableCache});
 assert.deepEqual(await readDB(page,previewDB),previewBefore,'stable startup, save, reload and SW migration must leave preview DB unchanged');
 assert.equal(preserved.theme,JSON.stringify(previewAppearance));assert.equal(preserved.lens,JSON.stringify(previewLayout));assert.equal(preserved.cache,'Preview cache bytes must remain');
 assert.deepEqual(preserved.stableCacheKeys,[base+'experiences/alife/index.html',base+'experiences/alife/manifest.webmanifest'].sort());
 const finalStable=await readDB(page,stableDB);assert.deepEqual(finalStable.favorites,withNew.favorites);assert.equal(finalStable.version,1);
 assert.deepEqual(errors,[]);assert.deepEqual(httpErrors,[]);
 rows.push({source,databaseVersion:1,existingFavoriteRead:true,existingRecipeExact:true,existingSeedSettingRead:true,newFavoritePersists:true,updatedSeedSelectionPersists:true,unrelatedSettingPreserved:true,appearanceAndLensSettingsRead:true,previewDatabasePreserved:true,previewAppearanceAndLensPreserved:true,previewCachePreserved:true,stableCacheMigrated:true,workerScope,existingRecipeSha256:sha(existing.recipeJson),savedRecipeSha256:sha(added.recipeJson),pass:true});
}finally{
 await writeFile(out+'/results.json',JSON.stringify({source,browser:browser?.version(),rows,errors,httpErrors,scope:'Actual Chromium IndexedDB v1 seeded before application, real Favorite/Library/export UI, reload and service-worker cache scope; no physical hardware or browser-wide migration claim'},null,2));
 await context?.close();await browser?.close();await new Promise(ok=>server.close(ok));
}
