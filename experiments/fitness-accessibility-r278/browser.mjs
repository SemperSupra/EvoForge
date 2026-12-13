import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium,webkit} from "@playwright/test";
import {serve} from "../human-ux-r58/server.mjs";

const kind=process.argv[2]||"chromium";
const driver={chromium,webkit}[kind];assert.ok(driver,"Only Chromium/WebKit");
const out="r278-fitness-accessibility-evidence";await mkdir(out,{recursive:true});
const {base,close}=await serve(),browser=await driver.launch(),results=[],errors=[];
try{
 for(const [name,w,h,touch] of [["desktop",1360,900,false],["phone",390,844,true]]){
  const context=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,serviceWorkers:"block"});
  const page=await context.newPage(),pageErrors=[];
  page.on("pageerror",e=>pageErrors.push(e.message));
  try{
   await page.goto(base+"?experience=mosaic-craft");
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
   await page.locator(".grid .card").first().locator("canvas[role=button]").click();
   let modal=page.locator(".focus-modal");await modal.waitFor();
   assert.equal(await modal.locator(".fitness-ring-editor").count(),1);
   const editor=modal.locator(".fitness-ring-editor");
   await editor.getByRole("button",{name:"Add fitness ring"}).click();
   modal=page.locator(".focus-modal");assert.equal(await modal.locator(".fitness-objective").count(),1);
   let metric=modal.locator('select[aria-label="Ring 1 Metric"]');
   await metric.focus();await metric.selectOption("contrast");
   modal=page.locator(".focus-modal");
   let focus=await page.evaluate(()=>document.activeElement?.getAttribute("data-lens-focus"));
   assert.equal(focus,"fitness-ring-1-metric","Keyboard focus must survive policy re-render");
   const ranking=modal.locator(".fitness-ranking");
   await ranking.locator("summary").click();
   assert.equal(await ranking.getAttribute("open"),"");
   let target=modal.locator('input[aria-label^="Ring 1 Target"]');
   await target.focus();await target.fill("75");await target.press("Tab");
   modal=page.locator(".focus-modal");
   assert.equal(await modal.locator(".fitness-ranking").getAttribute("open"),"",
     "Read-only population ranking stays expanded during edits");
   assert.match(await modal.locator(".fitness-objective legend").textContent(),/contrast/);
   assert.match(await modal.locator(".fitness-pass-count").first().textContent(),/pass/);
   // Actual visual geometry: the large artwork must not overlay the Rings
   // panel while the independent expanded-dialog scroller is moved.
   const ringChart=modal.locator(".fitness-rings-chart");
   await ringChart.scrollIntoViewIfNeeded();
   const artwork=await modal.locator(".focus-media .focus-frame").boundingBox();
   const ringBox=await ringChart.boundingBox();
   assert.ok(artwork&&ringBox);
   assert.ok(ringBox.width<=302&&ringBox.height<=302,
     "Eligibility Rings should occupy a readable bounded chart rather than an empty full-width panel");
   const intersection=Math.max(0,Math.min(artwork.x+artwork.width,ringBox.x+ringBox.width)-Math.max(artwork.x,ringBox.x))*
     Math.max(0,Math.min(artwork.y+artwork.height,ringBox.y+ringBox.height)-Math.max(artwork.y,ringBox.y));
   assert.equal(intersection,0,"Sticky artwork visually covers the actual Fitness Rings chart");
   const radial=modal.locator(".radar-measured-outcomes");
   assert.ok(await radial.isVisible());
   assert.equal(await radial.locator(".radar-outcome-table tbody tr").count(),4);
   await page.screenshot({path:out+"/"+kind+"-"+name+"-fitness-radar.png",fullPage:true});
   const counts=await modal.locator(".fitness-ring-editor button").count();
   assert.ok(counts>=2);
   if(name==="phone"){
     const b=await modal.locator('.fitness-objective button').first().boundingBox();
     assert.ok(b&&b.height>=44);
     const dimensions=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
     assert.ok(dimensions.scroll<=dimensions.w+1,JSON.stringify(dimensions));
   }
   if(kind==="chromium"){
     await page.emulateMedia({forcedColors:"active"});
     await page.screenshot({path:out+"/chromium-"+name+"-forced-colors.png",fullPage:true});
     assert.ok(await modal.locator(".fitness-objective").first().isVisible());
     await page.emulateMedia({forcedColors:"none"});
   }
   assert.deepEqual(pageErrors,[]);
   results.push({kind,name,touchEmulated:touch,focusRestored:focus,rankingPersists:true,
     radarIndependent:true,ringCount:1,pageErrors:[]});
  }catch(e){errors.push({kind,name,error:String(e),pageErrors});throw e;}
  finally{await context.close();}
 }
}finally{
 await writeFile(out+"/results-"+kind+".json",JSON.stringify({
  source:process.env.GITHUB_SHA,kind,results,errors,
  scope:"Headless native desktop browsers and emulated touch only; human, VoiceOver and physical device separate"
 },null,2));
 await browser.close();await close();
}
