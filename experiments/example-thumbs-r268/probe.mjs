// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// R268 example-thumbs probe (EvoForge-private #33 comment 8063806552 —
// the owner, checking the r267 preview: the mosaics on the intro page
// should be examples from that type of mosaic; scope extended by the
// owner to every tile, 2026-12-25: "What about the others?"):
//   Row 1  source + manifest pins: the launcher wires every one of the
//          six demo cards to its committed example asset with the
//          trilingual alt record, the old generated-SVG cover code and
//          its "illustrative" wording are gone, and the manifest beside
//          the assets records the fixed capture state per tile (mosaic:
//          seed + generation + candidate; arena: seed + tick + mode +
//          backend + viewport).
//   Row 2  served bytes: every tile served by the composed site is
//          byte-identical to the committed public/examples asset and to
//          the manifest's sha256; the six tiles are pairwise distinct,
//          decode at 720x405, and are real pictures (channel variance
//          and colour diversity, not blanks or placeholders).
//   Row 3  alt text: on the live launcher, each card's cover is an
//          <img> for that variant's asset (no SVG covers remain) whose
//          alt names the variant in EN, DE and TH (exact pins below,
//          selected by the launcher's own ?lang= rule).
//   Row 4  regeneration (mosaic-craft): the recorded capture pipeline
//          (capture.mjs, imported) re-renders Craft Lab 3.0 at its
//          recorded seed/generation against this composed site and the
//          result pixel-matches the committed tile within tolerance —
//          the CPU render path is deterministic; the tolerance covers
//          cross-build drawImage/WebP rounding only.
//   Row 5  arena tile state: the manifest's arena entry records the
//          live-world capture state (seed 42 via ?seed=, paused tick at
//          or past the 600 target, Play mode, WebGL2 backend, 1440x810
//          scene-only viewport). The live sim is not re-run in CI (a
//          600-tick world is minutes of wall time and its paused tick
//          is recorded, not forced); its regeneration is the recorded
//          capture.mjs run, characterised locally in the #33 receipt.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {createServer} from 'node:http';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,sep,extname} from 'node:path';
import {captureMosaic,MOSAIC_TILES,ARENA_TILE} from './capture.mjs';
const out=resolve('example-thumbs-r268-evidence'),H=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});
async function serveRoot(dir){
 const base=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');let rel=u.pathname.slice(1);if(!rel||rel.endsWith('/'))rel+='index.html';const p=resolve(base,decodeURIComponent(rel));if(!p.startsWith(base+sep))throw Error('path');const bytes=await readFile(p);if(res.destroyed)return;res.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});res.end(bytes);}catch{if(res.destroyed)return;if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {base:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(r=>server.close(r))};
}
const site=await serveRoot('composed/site');
const receipt={source:process.env.GITHUB_SHA,scope:'R268 example covers: source/manifest pins, served bytes = committed assets, cover alt text EN/DE/TH, craft regeneration pixel-match, arena capture state; synthetic only',rows:[],status:'NOT_RUN'};
const save=()=>writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
const IDS=['arena','craft','motif','emblem','mosaic','legacy'];
const EXPECTED_ALT={
 arena:{en:'Example world from the ALife Creature Arena',de:'Beispielwelt aus der ALife Creature Arena',th:'ตัวอย่างโลกจาก ALife Creature Arena'},
 craft:{en:'Example mosaic evolved in Craft Lab 3.0',de:'Beispielmosaik, entwickelt in Craft Lab 3.0',th:'ตัวอย่างโมเสกที่วิวัฒนาการใน Craft Lab 3.0'},
 motif:{en:'Example mosaic evolved in Motif & Heraldry Lab',de:'Beispielmosaik, entwickelt im Motif & Heraldry Lab',th:'ตัวอย่างโมเสกที่วิวัฒนาการในห้องทดลอง Motif & Heraldry'},
 emblem:{en:'Example mosaic evolved in Emblems & flags',de:'Beispielmosaik, entwickelt in Embleme & Flaggen',th:'ตัวอย่างโมเสกที่วิวัฒนาการในตราสัญลักษณ์และธง'},
 mosaic:{en:'Example mosaic evolved in Mosaic Atelier 2.0',de:'Beispielmosaik, entwickelt im Mosaic Atelier 2.0',th:'ตัวอย่างโมเสกที่วิวัฒนาการใน Mosaic Atelier 2.0'},
 legacy:{en:'Example mosaic evolved in Legacy Mosaic 1.0.0',de:'Beispielmosaik, entwickelt in Legacy Mosaic 1.0.0',th:'ตัวอย่างโมเสกที่วิวัฒนาการใน Legacy Mosaic 1.0.0'}
};
const manifest=JSON.parse(await readFile('public/examples/manifest.json','utf8'));
const tileOf=id=>manifest.tiles.find(t=>t.id===id);

// ---------- Row 1: source + manifest pins ----------
const row1={id:'source-and-manifest-pins',status:'NOT_RUN',errors:[],checks:{}};
try{
 const launcher=await readFile('src/ui/launcher.ts','utf8');
 const styles=await readFile('src/ui/styles.css','utf8');
 const release=JSON.parse(await readFile('public/release.json','utf8'));
 // Re-pointed at r278 (exact-string pin, reason: the integrated
 // candidate's qualification advances one batch (r278); the r268 covers
 // content this probe guards is unchanged). Previously re-pointed at
 // r271 for the r272 candidate, same pattern.
 assert.equal(release.qualification,'r283-integrated-loading-progress-research-not-release','release.json qualification must be the r278 string');
 for(const id of IDS)assert.ok(launcher.includes('src="./examples/\'+d.id+\'.webp"'),'launcher must wire the example asset for '+id);
 assert.ok(launcher.includes('EXAMPLE_ALT'),'launcher must carry the trilingual EXAMPLE_ALT record');
 assert.ok(!launcher.includes('Inline, lightweight illustrative covers'),'the old illustrative-cover code must be gone');
 assert.ok(!launcher.includes('Illustrative demo covers'),'the footer must no longer call the covers illustrative');
 assert.ok(launcher.includes('Example covers are real output from each demo'),'footer must say the covers are real output');
 assert.ok(styles.includes('.launcher-cover img'),'styles must size cover images');
 assert.equal(manifest.tiles.length,6,'manifest must record exactly six tiles');
 for(const spec of MOSAIC_TILES){const t=tileOf(spec.id);assert.ok(t,'manifest missing '+spec.id);assert.equal(t.seed,spec.seed,spec.id+' seed pin');assert.equal(t.generation,spec.generation,spec.id+' generation pin');assert.match(t.candidateId,new RegExp('^g'+spec.generation+'-c\\d+$'),spec.id+' candidate must come from the recorded generation');assert.equal(t.file,spec.id+'.webp');assert.ok(t.seedSetVia==='input'||t.seedSetVia==='app-default',spec.id+' must record how its seed was fixed');}
 assert.equal(tileOf('legacy').seedSetVia,'app-default','Legacy 1.0.0 has no seed control — its seed is the app constant, recorded as app-default');
 const a=tileOf('arena');assert.ok(a,'manifest missing arena');assert.equal(a.seed,ARENA_TILE.seed);assert.equal(a.mode,'play');assert.equal(a.backend,'webgl2');assert.ok(a.tick>=ARENA_TILE.targetTick,'arena tick must reach the recorded target, got '+a.tick);
 row1.checks={tiles:manifest.tiles.map(t=>({id:t.id,sha256:t.sha256.slice(0,12),bytes:t.bytes}))};
 row1.status='PASS_MEASUREMENT_ONLY';
}catch(e){row1.status='FAIL';row1.error=String(e);}
receipt.rows.push(row1);

// ---------- Row 2: served bytes = committed assets ----------
const row2={id:'served-bytes-match-committed',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await (await browser.newContext({serviceWorkers:'block'})).newPage();
 const hashes={};
 for(const id of IDS){
  const committed=await readFile('public/examples/'+id+'.webp');
  const served=await (await fetch(site.base+'examples/'+id+'.webp')).arrayBuffer();
  const t=tileOf(id);
  assert.equal(H(Buffer.from(served)),H(committed),'served '+id+'.webp must be byte-identical to the committed asset');
  assert.equal(H(committed),t.sha256,'committed '+id+'.webp must match the manifest sha256');
  assert.equal(committed.length,t.bytes,'committed '+id+'.webp must match the manifest byte count');
  hashes[id]=H(committed);
  const stats=await page.evaluate(async b64=>{
   const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src='data:image/webp;base64,'+b64;});
   const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);
   const d=x.getImageData(0,0,c.width,c.height).data;let mean=[0,0,0],n=c.width*c.height;
   for(let i=0;i<d.length;i+=4){mean[0]+=d[i];mean[1]+=d[i+1];mean[2]+=d[i+2];}
   mean=mean.map(v=>v/n);let sd=[0,0,0];
   for(let i=0;i<d.length;i+=4){sd[0]+=(d[i]-mean[0])**2;sd[1]+=(d[i+1]-mean[1])**2;sd[2]+=(d[i+2]-mean[2])**2;}
   sd=sd.map(v=>Math.sqrt(v/n));
   const s=document.createElement('canvas');s.width=180;s.height=101;const sx=s.getContext('2d');sx.drawImage(img,0,0,180,101);
   const sdta=sx.getImageData(0,0,180,101).data,colours=new Set();
   for(let i=0;i<sdta.length;i+=4)colours.add((sdta[i]>>3<<10)|(sdta[i+1]>>3<<5)|(sdta[i+2]>>3));
   return {w:img.naturalWidth,h:img.naturalHeight,stdev:sd.map(v=>+v.toFixed(1)),colours:colours.size};
  },committed.toString('base64'));
  assert.equal(stats.w,720,id+' tile width');assert.equal(stats.h,405,id+' tile height');
  assert.ok(Math.min(...stats.stdev)>8,id+' tile looks blank (stdev '+stats.stdev+')');
  assert.ok(stats.colours>64,id+' tile has too few colours to be a real example ('+stats.colours+')');
  row2.checks[id]={bytes:committed.length,sha256:hashes[id].slice(0,12),stdev:stats.stdev,colours:stats.colours};
 }
 assert.equal(new Set(Object.values(hashes)).size,6,'the six tiles must be pairwise distinct');
 row2.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row2.status='FAIL';row2.error=String(e);}
receipt.rows.push(row2);

// ---------- Row 3: cover alt text in EN/DE/TH on the live launcher ----------
const row3={id:'cover-alt-text-languages',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const lang of ['en','de','th']){
  const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
  const page=await ctx.newPage();page.on('pageerror',e=>row3.errors.push(lang+': '+String(e)));page.setDefaultTimeout(30000);
  await page.goto(site.base+'?lang='+lang);
  await page.waitForSelector('.launcher-card[data-demo="arena"] .launcher-cover img',{timeout:30000});
  // Covers are loading="lazy": scroll through the grid so every card
  // enters the viewport and its image actually loads before asserting.
  await page.evaluate(async()=>{for(let y=0;y<=document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}window.scrollTo(0,0);});
  await page.waitForFunction(()=>[...document.querySelectorAll('.launcher-cover img')].every(i=>i.complete&&i.naturalWidth===720),null,{timeout:30000});
  const covers=await page.evaluate(()=>{const out={};for(const card of document.querySelectorAll('.launcher-card[data-demo]')){const img=card.querySelector('.launcher-cover img');out[card.dataset.demo]={src:img?.getAttribute('src')??null,alt:img?.getAttribute('alt')??null};}return out;});
  assert.equal(await page.evaluate(()=>document.querySelectorAll('.launcher-cover svg').length),0,'no generated SVG covers may remain ('+lang+')');
  for(const id of IDS){
   assert.equal(covers[id]?.src,'./examples/'+id+'.webp',id+' cover src ('+lang+')');
   assert.equal(covers[id]?.alt,EXPECTED_ALT[id][lang],id+' cover alt ('+lang+') must name the variant in that language');
  }
  row3.checks[lang]=Object.fromEntries(IDS.map(id=>[id,covers[id].alt]));
  await ctx.close();
 }
 assert.deepEqual(row3.errors,[],'page errors: '+row3.errors.join(' | '));
 row3.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row3.status='FAIL';row3.error=String(e);}
receipt.rows.push(row3);

// ---------- Row 4: regeneration — Craft Lab re-render pixel-matches ----------
const row4={id:'regeneration-craft-pixel-match',status:'NOT_RUN',errors:[],checks:{}};
try{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
 const spec=MOSAIC_TILES.find(t=>t.id==='craft');
 const regen=await captureMosaic(browser,site.base,spec);
 assert.equal(regen.candidateId,tileOf('craft').candidateId,'regeneration must land on the recorded candidate');
 const committed=await readFile('public/examples/craft.webp');
 const page=await (await browser.newContext({serviceWorkers:'block'})).newPage();
 const metrics=await page.evaluate(async({a,b})=>{
  const load=u=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=u;});
  const [ia,ib]=[await load(a),await load(b)];
  const c1=document.createElement('canvas'),c2=document.createElement('canvas');c1.width=c2.width=720;c1.height=c2.height=405;
  const x1=c1.getContext('2d'),x2=c2.getContext('2d');x1.drawImage(ia,0,0);x2.drawImage(ib,0,0);
  const d1=x1.getImageData(0,0,720,405).data,d2=x2.getImageData(0,0,720,405).data;
  let abs=0,over=0,n=720*405;
  for(let i=0;i<d1.length;i+=4){const m=Math.max(Math.abs(d1[i]-d2[i]),Math.abs(d1[i+1]-d2[i+1]),Math.abs(d1[i+2]-d2[i+2]));abs+=Math.abs(d1[i]-d2[i])+Math.abs(d1[i+1]-d2[i+1])+Math.abs(d1[i+2]-d2[i+2]);if(m>16)over++;}
  return {meanAbsDiff:+(abs/(n*3)).toFixed(3),fracPixelsOver16:+(over/n).toFixed(4)};
 },{a:'data:image/webp;base64,'+committed.toString('base64'),b:regen.dataUrl});
 row4.checks=metrics;
 assert.ok(metrics.meanAbsDiff<=2.0,'regeneration mean abs diff too large: '+metrics.meanAbsDiff);
 assert.ok(metrics.fracPixelsOver16<=0.01,'regeneration differing-pixel fraction too large: '+metrics.fracPixelsOver16);
 row4.status='PASS_MEASUREMENT_ONLY';
 await browser.close();
}catch(e){row4.status='FAIL';row4.error=String(e);}
receipt.rows.push(row4);

// ---------- Row 5: arena capture state ----------
const row5={id:'arena-capture-state',status:'NOT_RUN',errors:[],checks:{}};
try{
 const a=tileOf('arena');
 assert.equal(a.kind,'alife');assert.equal(a.seed,42);assert.equal(a.seedEcho,42,'the running world must echo the recorded seed');
 assert.equal(a.targetTick,600);assert.ok(a.tick>=600,'arena paused tick must be at or past target');
 assert.deepEqual(a.viewport,{width:1440,height:810});assert.ok(a.crop&&Math.abs(a.crop.w/a.crop.h-16/9)<0.02,'arena tile must record its 16:9 world-view crop');
 row5.checks={seed:a.seed,tick:a.tick,mode:a.mode,backend:a.backend,viewport:a.viewport};
 row5.status='PASS_MEASUREMENT_ONLY';
}catch(e){row5.status='FAIL';row5.error=String(e);}
receipt.rows.push(row5);

receipt.status=receipt.rows.every(r=>r.status==='PASS_MEASUREMENT_ONLY')?'PASS_MEASUREMENT_ONLY':'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r=>({id:r.id,status:r.status,checks:r.checks,error:r.error||undefined})),null,2));
await site.close();
if(receipt.status!=='PASS_MEASUREMENT_ONLY')process.exit(1);
