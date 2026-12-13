import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium,webkit} from "@playwright/test";
import {serve} from "../human-ux-r58/server.mjs";

const kind=process.argv[2]||"chromium";
const driver={chromium,webkit}[kind];
assert.ok(driver,"Only Chromium and WebKit are qualified");
const out="r275-fitness-radar-evidence";await mkdir(out,{recursive:true});
const {base,close}=await serve(),browser=await driver.launch(),rows=[],errors=[];
try{
 for(const [name,width,height,touch] of [["desktop",1360,900,false],["phone",390,844,true]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,serviceWorkers:"block"});
  const page=await context.newPage(),pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  try{
   await page.goto(base+"?experience=mosaic-craft");
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
   assert.equal(await page.locator(".candidate-star").count(),16);
   assert.equal(await page.locator(".evolution-lenses").count(),0,"Rings/Radar must not clutter tiles");
   await page.locator('.grid .card').first().locator("canvas[role=button]").click();
   let modal=page.locator(".focus-modal");await modal.waitFor();
   assert.equal(await modal.locator('.lens-pane').count(),2);
   const rings=modal.getByRole("group",{name:"Current generation context: Reality Rings and Population radar"});
   assert.equal(await modal.locator(".fitness-ring-editor").count(),1);
   assert.equal(await modal.locator(".radar-measured-outcomes").count(),1);
   assert.equal(await modal.locator(".radar-outcome-table tbody tr").count(),4);
   assert.equal(await modal.locator(".fitness-objective").count(),0);
   assert.equal(await modal.locator('.fitness-legacy-stages').count(),0);
   const measured=await modal.locator('.radar-outcome-table tbody tr').allTextContents();
   await page.screenshot({path:out+"/"+kind+"-"+name+"-before-rings.png",fullPage:true});
   const ringPanel=modal.locator(".fitness-ring-editor");
   await ringPanel.getByRole("button",{name:"Add fitness ring"}).click();
   modal=page.locator(".focus-modal");
   assert.equal(await modal.locator(".fitness-objective").count(),1);
   const high=modal.locator('.fitness-objective input[aria-label*="Target"]');
   await high.fill("100");await high.dispatchEvent("change");
   modal=page.locator(".focus-modal");
   const arc=modal.locator('.fitness-rings-chart [data-fitness-ring]').first();
   const highPass=Number(await arc.getAttribute("data-passed"));
   await modal.locator('.fitness-objective input[aria-label*="Target"]').fill("0");
   await modal.locator('.fitness-objective input[aria-label*="Target"]').dispatchEvent("change");
   modal=page.locator(".focus-modal");
   const lowPass=Number(await modal.locator('.fitness-rings-chart [data-fitness-ring]').first().getAttribute("data-passed"));
   assert.ok(lowPass>=highPass,"Relaxing a pass/fail filter must not reduce admitted population");
   assert.equal(lowPass,16,"Minimum brightness zero must pass all measured eligible candidates");
   assert.equal(await modal.locator(".radar-outcome-table tbody tr").count(),4,"Radar measures regardless of ring selection");
   assert.deepEqual(await modal.locator('.radar-outcome-table tbody tr').allTextContents(),measured);
   await modal.locator(".fitness-ring-editor").getByRole("button",{name:"Add fitness ring"}).click();
   modal=page.locator(".focus-modal");
   assert.equal(await modal.locator(".fitness-objective").count(),2);
   await modal.locator(".fitness-objective").last().getByRole("button",{name:/Remove ring/}).click();
   modal=page.locator(".focus-modal");
   assert.equal(await modal.locator(".fitness-objective").count(),1);
   await page.screenshot({path:out+"/"+kind+"-"+name+"-fitness-filter.png",fullPage:true});
   const editor=modal.locator(".focus-genome-editor");
   await editor.locator("summary").click();
   await editor.locator(".genome-gene-row").nth(2).locator('input[type="number"]').fill("48000");
   await editor.locator(".genome-gene-row").nth(2).getByRole("button",{name:/Apply/}).click();
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
   modal=page.locator(".focus-modal");
   assert.ok(await modal.isVisible(),"Genomic tuning must retain expanded focus");
   await page.screenshot({path:out+"/"+kind+"-"+name+"-genomic-tuning.png",fullPage:true});
   await modal.getByRole("button",{name:"Close details"}).click();
   assert.ok(await page.getByRole("button",{name:"Play evolution"}).isVisible());
   if(name==="desktop"){
    const before=await page.locator(".grid").getAttribute("data-generation");
    await page.getByRole("button",{name:"Next generation"}).click();
    await page.waitForFunction(old=>document.querySelector(".grid")?.getAttribute("data-generation")!==old,before,{timeout:30000});
    assert.match(await page.locator(".generation-impact").textContent(),/Fitness filters:/);
    await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
    await page.locator(".grid .card").first().locator("canvas[role=button]").click();
    modal=page.locator(".focus-modal");await modal.waitFor();
    assert.equal(await modal.locator(".radar-outcome-table tbody tr").count(),4);
    assert.ok(await modal.getByText("Compared with measured Generation",{exact:false}).count()>=1);
    await page.screenshot({path:out+"/"+kind+"-"+name+"-outcome-comparison.png",fullPage:true});
   }
   assert.deepEqual(pageErrors,[]);
   rows.push({kind,name,viewport:[width,height],touchEmulated:touch,passed:true,fitnessHighPass:highPass,fitnessRelaxedPass:lowPass,measuredRows:4});
  }catch(error){errors.push({kind,name,error:String(error),pageErrors});throw error;}
  finally{await context.close();}
 }
}finally{
 await writeFile(out+"/results-"+kind+".json",JSON.stringify({
  kind,rows,errors,source:process.env.GITHUB_SHA,
  scope:"Real headless browser mechanics; touch is emulated; physical iPhone, screen reader and human critique are separate"
 },null,2));
 await browser.close();await close();
}
