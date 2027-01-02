// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// EvoForge r272 probe — EvoForge-private #35 acceptance rows.
//
// One slim inter-demo tab strip (Home + one tab per experience) on
// every surface, replacing the per-surface navigation dialects:
//   Row 1 (source pins): the paired ALife bytes are the exact r272
//     patch output 9099ff40… with the wasm unchanged; the source
//     carries the shared strip builder and no "All EvoForge
//     experiences" dialect remains in src/; USAGE.md describes the
//     favorites-overlay model; release.json carries the current
//     candidate's qualification string (pin re-pointed per batch).
//   Row 2 (launcher): the strip is present with seven tabs, Home is
//     aria-current and inert (no href), the strip is one 40px row,
//     and clicking the Emblems tab lands on that variant (whose own
//     strip marks Emblems current). Launcher grid start is within
//     the strip height of the settled r271 baseline (327px desktop,
//     graphics status settled before measuring, as in the harness
//     that produced the baseline).
//   Row 3 (Mosaic): on Craft Lab the current tab is inert (a click
//     does not navigate); the Arena tab lands on the Arena's entry
//     page (which carries its own strip); the Legacy tab from the
//     Emblems surface lands on Legacy. Desktop grid start within
//     the strip height of the r271 baseline (207px); on the phone
//     viewport the strip stays one row (offsetHeight <= 44) while
//     its tab row overflows horizontally (scrollWidth > clientWidth)
//     and grid start stays within the strip height of the phone
//     baseline (264px).
//   Row 4 (ALife full): the strip is present, the Arena tab is
//     aria-current and inert, the full toolbar no longer carries
//     the "All experiences" anchor (its other controls remain), the
//     toolbar starts exactly one strip height lower than the r271
//     baseline (8px -> 46px), and the Craft tab resolves ../../ to
//     the SPA root variant.
//   Row 5 (ALife lite): the strip is present; the lite toolbar has
//     no anchor left (Exit replaced) while Worlds / pause / the
//     controls toggle remain; the lite toolbar starts exactly one
//     strip height lower than baseline (0px -> 38px); with
//     ?lang=de the strip's Home tab reads "Startseite".
//   Row 6 (subpath): the composed site served under /preview/r272/
//     keeps every tab inside the subpath — launcher -> Motif tab ->
//     Arena tab -> Home tab all resolve within /preview/r272/.
// Synthetic evidence only — not human acceptance.
import{chromium}from"@playwright/test";import{createServer}from"node:http";import{mkdir,readFile,writeFile}from"node:fs/promises";import{createHash}from"node:crypto";import{resolve,sep,extname}from"node:path";
const base=resolve(process.env.SITE_DIR||"composed/site");const out=resolve("demo-nav-r272-evidence");await mkdir(out,{recursive:true});
const H=b=>createHash("sha256").update(b).digest("hex");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".wasm":"application/wasm",".webp":"image/webp",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,"http://localhost");let rel=decodeURIComponent(u.pathname.slice(1));if(rel.startsWith("preview/r272/"))rel=rel.slice("preview/r272/".length);if(!rel||rel.endsWith("/"))rel+="index.html";const p=resolve(base,rel);if(p!==base&&!p.startsWith(base+sep))throw new Error("outside");res.writeHead(200,{"content-type":mime[extname(p).toLowerCase()]||"application/octet-stream","cache-control":"no-store"});res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const root=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const rows=[];const check=(id,ok,detail)=>{rows.push({id,ok:!!ok,detail});if(!ok)process.exitCode=1;};
const stripInfo=()=>({tabs:[...document.querySelectorAll(".demo-nav .demo-nav-tab, #demo-nav a")].map(a=>({label:a.textContent.trim(),href:a.getAttribute("href"),current:a.getAttribute("aria-current")})),h:Math.round((document.querySelector(".demo-nav, #demo-nav")?.getBoundingClientRect().height)??-1),w:document.querySelector(".demo-nav, #demo-nav")?.getBoundingClientRect().width??-1,sw:document.querySelector(".demo-nav, #demo-nav")?.scrollWidth??-1,cw:document.querySelector(".demo-nav, #demo-nav")?.clientWidth??-1});
try{
// ---- Row 1: source pins -------------------------------------------------
{
 const html=await readFile("paired/r197/dist/experiences/alife/index.html","utf8");
 check("pins/alife-hash",H(html)==="77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d",H(html));
 const wasm=await readFile("paired/r197/dist/experiences/alife/compiled.wasm");
 check("pins/wasm-unchanged",H(wasm)==="6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4",H(wasm));
 const release=JSON.parse(await readFile("public/release.json","utf8"));
 // Re-pointed at r278 (exact-string pin, reason: the integrated
 // candidate's qualification advances one batch; the r272 demo-nav
 // content this probe guards is unchanged). Previously this pin
 // expected the r272 string in r272's own qualification run.
 check("pins/qualification",release.qualification==="r283-integrated-loading-progress-research-not-release",release.qualification);
 const demoNav=await readFile("src/ui/demo-nav.ts","utf8");
 check("pins/shared-builder",demoNav.includes("buildDemoNav")&&demoNav.includes('aria-current'),"src/ui/demo-nav.ts");
 const main=await readFile("src/main.ts","utf8"),styles=await readFile("src/ui/styles.css","utf8"),launcher=await readFile("src/ui/launcher.ts","utf8");
 check("pins/dialect-replaced",!main.includes('textContent = "All EvoForge experiences"')&&!main.includes('"experience-nav"')&&!styles.includes(".experience-nav")&&main.includes("buildDemoNav")&&launcher.includes("buildDemoNav"),"main/styles/launcher");
 const usage=await readFile("docs/USAGE.md","utf8");
 check("pins/usage-favorites-model",!usage.includes("Pick promising candidates")&&usage.includes("favorite star")&&usage.includes("parent pool"),"docs/USAGE.md");
 check("pins/alife-anchors-removed",!html.includes(">All experiences</a>")&&!html.includes('<a href="../../">Exit</a>')&&html.includes('id="demo-nav"'),"paired alife");
}
// ---- Row 2: launcher -----------------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await ctx.newPage();await page.goto(root);await page.waitForSelector(".launcher-grid .launcher-card");
 await page.waitForFunction(()=>{const c=document.querySelector(".launcher-toolbar .launcher-compatibility");return c&&!/checking/i.test(c.textContent||"");},null,{timeout:20000}).catch(()=>{});
 const info=await page.evaluate(stripInfo);
 check("launcher/strip-shape",info.tabs.length===7&&info.h===40,JSON.stringify(info));
 const home=info.tabs[0];
 check("launcher/home-current-inert",home.current==="page"&&home.href===null,JSON.stringify(home));
 const m=await page.evaluate(()=>({gridTop:Math.round(document.querySelector(".launcher-grid").getBoundingClientRect().top)}));
 check("launcher/content-start",m.gridTop<=327+40+4&&m.gridTop>=327,`gridTop=${m.gridTop} (r271 baseline 327, strip 40)`);
 await page.locator('.demo-nav [data-demo-nav="emblem"]').click();
 await page.waitForFunction(()=>new URL(location.href).searchParams.get("experience")==="mosaic-emblems");
 await page.waitForSelector(".evolution-lenses");
 const cur=await page.evaluate(()=>document.querySelector('.demo-nav [data-demo-nav="emblem"]')?.getAttribute("aria-current"));
 check("launcher/tab-lands-on-variant",cur==="page",`aria-current=${cur}`);
 await ctx.close();
}
// ---- Row 3: mosaic -------------------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await ctx.newPage();await page.goto(root+"?experience=mosaic-craft");await page.waitForSelector(".evolution-lenses");
 const before=page.url();
 await page.locator('.demo-nav [data-demo-nav="craft"]').click();
 await page.waitForTimeout(300);
 check("mosaic/current-tab-inert",page.url()===before,page.url());
 const m=await page.evaluate(()=>({gridTop:Math.round(document.querySelector(".evolution-lenses").getBoundingClientRect().top)}));
 check("mosaic/content-start-desktop",m.gridTop<=207+40+4,`gridTop=${m.gridTop} (r271 baseline 207, strip 40)`);
 await page.locator('.demo-nav [data-demo-nav="arena"]').click();
 await page.waitForFunction(()=>location.pathname.endsWith("/experiences/alife/index.html"));
 await page.waitForSelector("#demo-nav");
 const arenaCur=await page.evaluate(()=>document.querySelector('#demo-nav a[aria-current="page"]')?.textContent.trim());
 check("mosaic/arena-tab-lands-on-arena",arenaCur==="ALife Creature Arena",String(arenaCur));
 await ctx.close();
 const ctx2=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const p2=await ctx2.newPage();await p2.goto(root+"?experience=mosaic-emblems");await p2.waitForSelector(".evolution-lenses");
 await p2.locator('.demo-nav [data-demo-nav="legacy"]').click();
 await p2.waitForFunction(()=>new URL(location.href).searchParams.get("experience")==="mosaic-legacy");
 check("mosaic/variant-to-variant",true,"emblems -> legacy tab");
 await ctx2.close();
 const ctx3=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:"block"});
 const p3=await ctx3.newPage();await p3.goto(root+"?experience=mosaic-craft");await p3.waitForSelector(".evolution-lenses");
 const info=await p3.evaluate(stripInfo);
 check("mosaic/phone-one-row-scrolls",info.h<=44&&info.sw>info.cw,JSON.stringify({h:info.h,sw:info.sw,cw:info.cw}));
 const mp=await p3.evaluate(()=>({gridTop:Math.round(document.querySelector(".evolution-lenses").getBoundingClientRect().top)}));
 check("mosaic/content-start-phone",mp.gridTop<=264+40+4,`gridTop=${mp.gridTop} (r271 baseline 264, strip 40)`);
 await ctx3.close();
}
// ---- Row 4: ALife full ----------------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await ctx.newPage();await page.goto(root+"experiences/alife/index.html?mode=observe");await page.waitForSelector("#demo-nav");
 const state=await page.evaluate(()=>{const tb=document.getElementById("experience-toolbar");return{toolbarTop:Math.round(tb.getBoundingClientRect().top),homeAnchors:[...tb.querySelectorAll("a")].filter(a=>a.getAttribute("href")==="../../"||a.textContent.trim()==="All experiences").length,modeLinks:[...tb.querySelectorAll("a")].map(a=>a.textContent.trim()),mode:document.getElementById("experience-mode")?.textContent||"",pause:!!document.getElementById("btn-pause"),stripH:Math.round(document.getElementById("demo-nav").getBoundingClientRect().height)};});
 check("alife-full/toolbar-offset",state.toolbarTop===46&&state.stripH===38,JSON.stringify(state));
 check("alife-full/home-anchor-replaced",state.homeAnchors===0&&state.pause,JSON.stringify(state));
 const cur=await page.evaluate(()=>document.querySelector('#demo-nav a[aria-current="page"]')?.getAttribute("href"));
 check("alife-full/arena-current-inert",cur===null,String(cur));
 await page.locator('#demo-nav a[href="../../?experience=mosaic-craft"]').click();
 await page.waitForFunction(()=>new URL(location.href).searchParams.get("experience")==="mosaic-craft");
 check("alife-full/tab-resolves-to-root-variant",true,"../../?experience=mosaic-craft");
 await ctx.close();
}
// ---- Row 5: ALife lite ------------------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:"block"});
 const page=await ctx.newPage();await page.goto(root+"experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=en");await page.waitForSelector("#demo-nav");
 await page.waitForFunction(()=>document.body.classList.contains("observe-lite"),null,{timeout:15000}).catch(()=>{});
 const state=await page.evaluate(()=>{const lt=document.getElementById("lite-toolbar");return{liteTop:Math.round(lt.getBoundingClientRect().top),anchors:lt.querySelectorAll("a").length,worlds:!!document.getElementById("lite-worlds"),toggle:!!document.getElementById("lite-controls-toggle"),pause:!!document.getElementById("lite-pause")};});
 check("alife-lite/toolbar-offset",state.liteTop===38,JSON.stringify(state));
 check("alife-lite/exit-replaced-controls-kept",state.anchors===0&&state.worlds&&state.toggle&&state.pause,JSON.stringify(state));
 await ctx.close();
 const ctx2=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:"block"});
 const p2=await ctx2.newPage();await p2.goto(root+"experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang=de");await p2.waitForSelector("#demo-nav");
 await p2.waitForFunction(()=>document.querySelector('#demo-nav [data-demo-nav="home"]')?.textContent==="Startseite",null,{timeout:10000}).catch(()=>{});
 const homeLabel=await p2.evaluate(()=>document.querySelector('#demo-nav [data-demo-nav="home"]')?.textContent);
 check("alife-lite/strip-localised-de",homeLabel==="Startseite",String(homeLabel));
 await ctx2.close();
}
// ---- Row 6: subpath ---------------------------------------------------------
{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:"block"});
 const page=await ctx.newPage();await page.goto(root+"preview/r272/");await page.waitForSelector(".launcher-grid .launcher-card");
 await page.locator('.demo-nav [data-demo-nav="motif"]').click();
 await page.waitForFunction(()=>location.pathname==="/preview/r272/"&&new URL(location.href).searchParams.get("experience")==="mosaic-motifs");
 await page.waitForSelector(".evolution-lenses");
 await page.locator('.demo-nav [data-demo-nav="arena"]').click();
 await page.waitForFunction(()=>location.pathname==="/preview/r272/experiences/alife/index.html");
 await page.waitForSelector("#demo-nav");
 await page.locator('#demo-nav [data-demo-nav="home"]').click();
 await page.waitForFunction(()=>location.pathname==="/preview/r272/"&&!new URL(location.href).searchParams.get("experience"));
 check("subpath/tabs-stay-in-subpath",true,"launcher -> motif -> arena -> home under /preview/r272/");
 await ctx.close();
}
}catch(error){check("probe/completed",false,String(error?.stack||error));}
finally{await browser.close();server.close();}
await writeFile(out+"/receipt.json",JSON.stringify({probe:"demo-nav-r272",source:process.env.GITHUB_SHA||null,rows},null,2));
console.log(JSON.stringify({probe:"demo-nav-r272",rows},null,2));
