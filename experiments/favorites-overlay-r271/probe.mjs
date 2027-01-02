// EvoForge r271 probe — EvoForge-private #34 acceptance rows.
//
// Part 1 (selection model): one overlay favorite toggle per candidate
// replaces the Pick/Skip/Favorite button row. Favorited candidates
// are the parent pool for the next generation AND are saved to the
// Library; no favorites keeps the unpicked path; Skip does not exist.
// The pool rows use the app's own state as the oracle: favorites are
// carried into the next generation WITH their candidate ids (the GA
// longevity carry-over), so after an advance the set of gen-0 ids
// still present in the grid must equal the favorited set exactly —
// and must be empty on the unpicked path.
//
// Part 1b (migration): a legacy `mosaic-selection-v1` localStorage
// record (the pre-r271 persisted selection format) seeded before load
// converts its picks to Library favorites and drops its skips; the
// key is consumed. Keys are the app's own genome keys (4 hex chars
// per Q16 value; the Craft Lab engine is mosaic@3.0.0 with genome
// length 24 -> 96 chars, and the record scopes by engine id).
//
// Part 2 (chrome): grid-start is measured on the r271 build at the
// owner's two viewports (desktop 1280x800, phone 390x844) against the
// r270 baseline measured with the same harness (desktop 353px,
// phone 317px); the design disclosure starts closed and opens to
// reveal every design control; ONE transport strip carries both the
// advance controls and the stage-timeline controls.
import{chromium}from"@playwright/test";import{createServer}from"node:http";import{readFile,stat}from"node:fs/promises";import{resolve,sep,extname}from"node:path";
const base=resolve(process.env.SITE_DIR||"site");const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".wasm":"application/wasm",".webp":"image/webp",".svg":"image/svg+xml",".png":"image/png"};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,"http://localhost");let rel=decodeURIComponent(u.pathname.slice(1));if(!rel||rel.endsWith("/"))rel+="index.html";const p=resolve(base,rel);if(p!==base&&!p.startsWith(base+sep))throw new Error("outside");const info=await stat(p);if(!info.isFile())throw new Error("not file");res.writeHead(200,{"content-type":mime[extname(p).toLowerCase()]||"application/octet-stream","cache-control":"no-store"});res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const root=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const rows=[];const check=(id,ok,detail)=>{rows.push({id,ok:!!ok,detail});if(!ok)process.exitCode=1;};
async function openCraft(ctx){const page=await ctx.newPage();await page.goto(root+"?experience=mosaic-craft");await page.waitForSelector(".grid .card .fav-overlay");return page;}
async function advance(page){await page.locator(".transport-next").click();await page.waitForFunction(()=>/Gen 1\b/.test(document.querySelector(".gallery-title")?.textContent||""),null,{timeout:60000});await page.waitForSelector(".grid .card .fav-overlay");}
try{
// ---- Row 1: overlay model on the cards -------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await openCraft(ctx);
 const dom=await page.evaluate(()=>({actions:document.querySelectorAll(".candidate-actions").length,pickSkip:[...document.querySelectorAll(".grid .card button")].filter(b=>/^(Pick|Unpick|Skip|Unskip)$/.test(b.getAttribute("aria-label")||"")).length,stars:document.querySelectorAll(".grid .card .fav-overlay").length,cards:document.querySelectorAll(".grid .card").length,pressed:document.querySelector(".grid .card .fav-overlay")?.getAttribute("aria-pressed"),glyph:document.querySelector(".grid .card .fav-overlay")?.textContent?.trim()}));
 check("overlay/no-pick-skip-row",dom.actions===0&&dom.pickSkip===0&&dom.stars===dom.cards&&dom.cards>0,JSON.stringify(dom));
 check("overlay/starts-unfavorited",dom.pressed==="false"&&dom.glyph==="☆",JSON.stringify(dom));
 const star=page.locator(".grid .card .fav-overlay").first();
 await star.click();
 await page.waitForFunction(()=>document.querySelector(".favorite-count")?.textContent?.includes("Favorited 1"));
 const on=await page.evaluate(()=>({pressed:document.querySelector(".grid .card .fav-overlay")?.getAttribute("aria-pressed"),glyph:document.querySelector(".grid .card .fav-overlay")?.textContent?.trim(),lib:document.querySelector(".lib-count")?.textContent?.trim(),toast:document.querySelector(".toast-stack")?.textContent||""}));
 check("overlay/toggle-on-artwork-state",on.pressed==="true"&&on.glyph==="★",JSON.stringify(on));
 check("overlay/toggle-on-library+toast",on.lib==="1"&&on.toast.includes("Saved to Library"),JSON.stringify(on));
 await star.click();
 await page.waitForFunction(()=>document.querySelector(".favorite-count")?.textContent?.includes("Favorited 0"));
 const off=await page.evaluate(()=>({pressed:document.querySelector(".grid .card .fav-overlay")?.getAttribute("aria-pressed"),toast:document.querySelector(".toast-stack")?.textContent||""}));
 check("overlay/toggle-off",off.pressed==="false"&&off.toast.includes("Favorite removed"),JSON.stringify(off));
 await ctx.close();
}
// ---- Row 2: parent pool equals the favorited set ---------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await openCraft(ctx);
 const ids=await page.evaluate(()=>[...document.querySelectorAll(".grid .card")].map(c=>c.getAttribute("data-candidate-id")));
 const favs=[ids[0],ids[2]];
 await page.locator(".grid .card .fav-overlay").nth(0).click();
 await page.waitForFunction(()=>document.querySelector(".favorite-count")?.textContent?.includes("Favorited 1"));
 await page.locator(".grid .card .fav-overlay").nth(2).click();
 await page.waitForFunction(()=>document.querySelector(".favorite-count")?.textContent?.includes("Favorited 2"));
 await advance(page);
 const after=await page.evaluate(()=>[...document.querySelectorAll(".grid .card")].map(c=>c.getAttribute("data-candidate-id")||""));
 const carried=after.filter(id=>id.startsWith("g0-")).sort();
 check("pool/equals-favorited-set",JSON.stringify(carried)===JSON.stringify([...favs].sort()),`carried=${JSON.stringify(carried)} favs=${JSON.stringify(favs)}`);
 const reset=await page.evaluate(()=>document.querySelector(".favorite-count")?.textContent||"");
 check("pool/marks-are-per-generation",reset.includes("Favorited 0"),reset.trim());
 await ctx.close();
}
// ---- Row 3: unpicked path ---------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await openCraft(ctx);
 await advance(page);
 const after=await page.evaluate(()=>[...document.querySelectorAll(".grid .card")].map(c=>c.getAttribute("data-candidate-id")||""));
 check("pool/unpicked-path-no-carryover",after.length>0&&after.every(id=>!id.startsWith("g0-")),JSON.stringify(after.slice(0,4)));
 await ctx.close();
}
// ---- Row 4: migration ---------------------------------------------------
{
 const pickKey="00ab".repeat(24),skipKey="00cd".repeat(24);
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 await ctx.addInitScript(({pickKey,skipKey})=>{try{localStorage.setItem("evoforge:mosaic-selection-v1",JSON.stringify({engine:"mosaic",picked:[pickKey],skipped:[skipKey]}));}catch{}},{pickKey,skipKey});
 const page=await openCraft(ctx);
 await page.waitForFunction(()=>document.querySelector(".lib-count")?.textContent?.trim()==="1",null,{timeout:15000});
 const state=await page.evaluate(()=>({key:localStorage.getItem("evoforge:mosaic-selection-v1"),lib:document.querySelector(".lib-count")?.textContent?.trim()}));
 check("migration/pick-becomes-library-favorite",state.lib==="1",JSON.stringify(state));
 check("migration/key-consumed-skip-dropped",state.key===null,JSON.stringify(state));
 // R279 re-point (locator precision only; assertions unchanged):
 // the Hybrid Lab's per-child "Save to Library" buttons also match
 // the loose /Library/ regex — target the header toggle by its
 // exact accessible name.
 await page.getByRole("button",{name:"Library",exact:true}).click();
 await page.waitForSelector('[aria-label="Favorites library"]');
 const libText=await page.evaluate(()=>document.querySelector('[aria-label="Favorites library"]')?.textContent||"");
 check("migration/record-labelled-migrated",/migrated favorite/.test(libText),libText.slice(0,160));
 await ctx.close();
}
// ---- Row 5: chrome, desktop ---------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await openCraft(ctx);
 const m=await page.evaluate(()=>{const g=document.querySelector(".evolution-lenses");const dc=document.querySelector(".design-controls");const strips=[...document.querySelectorAll(".advance-strip")];const strip=document.querySelector(".transport-strip");return{gridTop:Math.round(g.getBoundingClientRect().top),designHidden:!!dc&&dc.getBoundingClientRect().height===0,stripCount:strips.length,sameEl:strips.length===1&&strips[0]===strip,hasStatus:!!strip?.querySelector(".advance-status"),hasHold:[...strip?.querySelectorAll("button")||[]].some(b=>/Hold/.test(b.getAttribute("aria-label")||b.textContent||"")),hasTimeline:[...strip?.querySelectorAll("button")||[]].some(b=>(b.getAttribute("aria-label")||"")==="Rewind stage timeline"),hasOptions:!!strip?.querySelector(".stage-options-toggle")};});
 check("chrome/desktop-grid-start",m.gridTop<=280,`gridTop=${m.gridTop} (r270 baseline 353)`);
 check("chrome/design-closed-by-default",m.designHidden,JSON.stringify(m));
 check("chrome/one-transport-strip",m.stripCount===1&&m.sameEl&&m.hasStatus&&m.hasHold&&m.hasTimeline&&m.hasOptions,JSON.stringify(m));
 await page.locator(".design-toggle").click();
 const opened=await page.evaluate(()=>{const dc=document.querySelector(".design-controls");return{visible:!!dc&&dc.getBoundingClientRect().height>0,selects:dc?.querySelectorAll("select").length||0,hasSeed:!!dc?.querySelector('input[aria-label="Session seed"]'),hasNewSeed:[...dc?.querySelectorAll("button")||[]].some(b=>b.textContent?.includes("New Seed"))};});
 check("chrome/disclosure-reveals-design-controls",opened.visible&&opened.selects>=3&&opened.hasSeed&&opened.hasNewSeed,JSON.stringify(opened));
 await ctx.close();
}
// ---- Row 6: chrome, phone ------------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:"block"});
 const page=await openCraft(ctx);
 const m=await page.evaluate(()=>{const g=document.querySelector(".evolution-lenses");const star=document.querySelector(".grid .card .fav-overlay");const r=star?.getBoundingClientRect();return{gridTop:Math.round(g.getBoundingClientRect().top),starW:Math.round(r?.width||0),starH:Math.round(r?.height||0),strips:document.querySelectorAll(".advance-strip").length};});
 check("chrome/phone-grid-start",m.gridTop<=317,`gridTop=${m.gridTop} (r270 baseline 317)`);
 check("chrome/phone-star-touch-target",m.starW>=44&&m.starH>=44&&m.strips===1,JSON.stringify(m));
 await page.locator(".grid .card .fav-overlay").first().tap();
 await page.waitForFunction(()=>document.querySelector(".favorite-count")?.textContent?.includes("Favorited 1"));
 check("chrome/phone-tap-toggles",true,"tap favorited the first card");
 await ctx.close();
}
}catch(error){check("probe/completed",false,String(error?.stack||error));}
finally{await browser.close();server.close();}
console.log(JSON.stringify({probe:"favorites-overlay-r271",rows},null,2));
