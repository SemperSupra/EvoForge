import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium,webkit} from "@playwright/test";
import {serve} from "../human-ux-r58/server.mjs";

const kind=process.argv[2]||"chromium";
const driver={chromium,webkit}[kind];
assert.ok(driver,"This bounded R275 test supports Chromium and WebKit");
const out="r275-fitness-genome-evidence";await mkdir(out,{recursive:true});
const {base,close}=await serve(),browser=await driver.launch(),rows=[],errors=[];
try{
 for(const [name,width,height,touch] of [["desktop",1360,900,false],["phone",390,844,true]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,serviceWorkers:"block"});
  const page=await ctx.newPage(),pageErrors=[];
  page.on("pageerror",err=>pageErrors.push(err.message));
  try{
   await page.goto(base+"?experience=mosaic-craft");
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
   assert.equal(await page.locator(".grid .card").count(),16);
   assert.equal(await page.locator(".candidate-star").count(),16);
   assert.equal(await page.locator(".cycle-steps .cycle-step").count(),3);
   assert.equal(await page.locator(".cycle-progress").count(),1);
   assert.equal(await page.locator(".evolution-lenses").count(),0);
   await page.screenshot({path:out+"/"+kind+"-"+name+"-tile-cycle.png",fullPage:true});
   const first=page.locator(".grid .card").first();
   await first.locator("canvas[role=button]").click();
   let modal=page.locator(".focus-modal");
   await modal.waitFor();
   assert.equal(await modal.locator(".focus-context-lenses .lens-pane").count(),2);
   assert.ok(await modal.getByText("This design in the current population").isVisible());

   const genome=modal.locator(".focus-genome-editor");
   await genome.locator("summary").click();
   assert.equal(await genome.locator(".genome-gene-row").count(),24);
   const gene=genome.locator(".genome-gene-row").nth(2),edit=gene.locator("input[type=number]");
   const original=Number(await edit.inputValue());
   const target=original<30000?original+7000:original-7000;
   await edit.fill(String(target));
   await gene.getByRole("button",{name:/Apply.*Tile size/}).click();
   await page.waitForFunction(value=>{
    const modal=document.querySelector(".focus-modal");
    const numeric=modal?.querySelectorAll(".genome-gene-row")[2]?.querySelector('input[type=number]');
    return Number(numeric?.value)===value;
   },target,{timeout:90000});
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
   assert.ok(await modal.locator(".genome-edit-feedback").count()>=1);
   await page.screenshot({path:out+"/"+kind+"-"+name+"-genome-edited.png",fullPage:true});

   const rings=modal.locator(".fitness-ring-editor");await rings.waitFor();
   assert.equal(await rings.locator(".fitness-objective").count(),0);
   await rings.getByRole("button",{name:"Add fitness ring"}).click();
   assert.equal(await rings.locator(".fitness-objective").count(),1);
   let row=rings.locator(".fitness-objective").first();
   await row.getByRole("combobox",{name:"Ring 1 Metric"}).selectOption("contrast");
   await row.getByRole("combobox",{name:"Ring 1 Goal"}).selectOption("lower");
   await row.getByRole("spinbutton",{name:/Ring 1 Target/}).fill("65");
   await row.getByRole("spinbutton",{name:/Ring 1 Target/}).press("Tab");
   row=rings.locator(".fitness-objective").first();
   await row.getByRole("spinbutton",{name:/Ring 1 Ranking weight/}).fill("2");
   await row.getByRole("spinbutton",{name:/Ring 1 Ranking weight/}).press("Tab");
   await rings.getByRole("button",{name:"Add fitness ring"}).click();
   assert.equal(await rings.locator(".fitness-objective").count(),2);
   await rings.getByRole("button",{name:/Remove ring 2/}).click();
   assert.equal(await rings.locator(".fitness-objective").count(),1);
   assert.equal(await rings.locator("[data-fitness-ring]").count(),1);
   await page.screenshot({path:out+"/"+kind+"-"+name+"-fitness-rings.png",fullPage:true});

   await modal.getByRole("button",{name:"Close details"}).click();
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
   const before=await page.locator(".grid").getAttribute("data-generation");
   await page.getByRole("button",{name:"Next generation"}).click();
   await page.waitForFunction(old=>document.querySelector(".grid")?.getAttribute("data-generation")!==old,before,{timeout:30000});
   assert.match(await page.locator(".generation-impact").textContent(),/Fitness filters:/);
   await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
   await page.locator(".grid .card").last().locator("canvas[role=button]").click();
   modal=page.locator(".focus-modal");await modal.waitFor();
   const replay=modal.locator(".genetic-replay");
   await replay.locator("summary").click();
   assert.ok(await replay.locator(".genetic-gene").count()>0);
   assert.match(await replay.locator(".genetic-source").textContent(),/g1-c/);
   const beforeStep=await replay.locator(".genetic-step-status").textContent();
   await replay.getByRole("button",{name:"Next step"}).click();
   const afterStep=await replay.locator(".genetic-step-status").textContent();
   assert.notEqual(afterStep,beforeStep);
   await page.screenshot({path:out+"/"+kind+"-"+name+"-recorded-algorithm.png",fullPage:true});
   assert.deepEqual(pageErrors,[]);
   rows.push({kind,name,touch,ready16:true,genomeEdited:true,fitnessRingEdits:true,
     trueFitnessBreeding:true,replayActualSteps:true,pass:true});
  }catch(error){errors.push({kind,name,error:String(error),pageErrors});throw error;}
  finally{await ctx.close();}
 }
}finally{
 await writeFile(out+"/results-"+kind+".json",JSON.stringify({
  kind,rows,errors,source:process.env.GITHUB_SHA,
  scope:"Real headless Chromium/WebKit, touch simulated for viewport only. Not a physical iPhone, screen reader or human UX acceptance."
 },null,2));
 await browser.close();await close();
}
