import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, webkit } from "@playwright/test";
import { serve } from "../human-ux-r58/server.mjs";

const kind=process.argv[2]||"chromium";
const driver={chromium,webkit}[kind];
assert.ok(driver,"Only Chromium/WebKit");
const out="r273-gallery-focus-evidence";await mkdir(out,{recursive:true});
const {base,close}=await serve(),browser=await driver.launch(),rows=[],errors=[];
try{
 for(const [name,width,height,touch] of [["desktop",1360,900,false],["phone",390,844,true]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,serviceWorkers:"block"}),p=await ctx.newPage(),pageErrors=[];
  p.on("pageerror",e=>pageErrors.push(e.message));
  try{
   await p.goto(base+"?experience=mosaic-craft");
   await p.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
   assert.equal(await p.locator(".grid .card").count(),16);
   assert.equal(await p.locator(".candidate-star").count(),16);
   assert.equal(await p.locator(".candidate-actions").count(),0);
   assert.equal(await p.locator(".evolution-lenses").count(),0,"population controls must be absent in tile overview");
   assert.equal(await p.locator(".lens-dock").count(),0);
   assert.equal(await p.locator(".design-panel").count(),0);
   assert.equal(await p.locator(".review-speed").count(),0);
   const area=await p.locator(".grid").boundingBox();assert.ok(area&&area.width>=width-80,JSON.stringify(area));
   if(name==="desktop"){
    const columns=await p.locator(".grid .card").evaluateAll(els=>new Set(els.slice(0,6).map(x=>Math.round(x.getBoundingClientRect().left))).size);
    assert.ok(columns>=3,"tiled gallery should use at least three columns on desktop, got "+columns);
   }
   await p.screenshot({path:out+"/"+kind+"-"+name+"-gallery.png",fullPage:true});
   const star=p.locator(".grid .card").first().locator(".candidate-star"),box=await star.boundingBox();
   assert.ok(box&&box.width>=44&&box.height>=44);
   await star.click();
   await p.waitForFunction(()=>{const e=document.querySelector(".grid .card .candidate-star");return e?.getAttribute("aria-pressed")==="true"&&!e.disabled;},null,{timeout:15000});
   assert.match(await p.locator(".picked-count").textContent(),/1 favorite parent/);
   await p.locator(".grid .card").first().locator("canvas[role=button]").click();
   let modal=p.locator(".focus-modal");await modal.waitFor();
   assert.match(await modal.locator(".focus-playback-state").textContent(),/stays paused on close/);
   const detail=modal.locator(".focus-detail");
   assert.ok(await detail.locator(".focus-refinement[open]").isVisible());
   assert.ok(await detail.locator('select[aria-label="Preview quality"]').isVisible());
   assert.ok(await detail.locator('select[aria-label="Mosaic material palette"]').isVisible());
   assert.equal(await modal.locator(".focus-context-lenses").count(),1);
   assert.equal(await modal.locator(".focus-context-lenses .lens-pane").count(),2);
   assert.ok(await modal.getByText("This design in the current population").isVisible());
   const focusedMarkers=await modal.locator('.focus-context-lenses [data-focused="true"]').count();
   assert.ok(focusedMarkers>=1,"selected candidate must appear as highlighted population member");
   await p.screenshot({path:out+"/"+kind+"-"+name+"-detail-population.png",fullPage:true});
   await modal.getByRole("button",{name:"Next image"}).click();
   assert.match(await modal.locator(".focus-playback-state").textContent(),/stays paused on close/);
   await modal.getByRole("button",{name:"Previous"}).click();
   const palette=modal.locator('select[aria-label="Mosaic material palette"]');
   await palette.selectOption({index:1});
   await modal.waitFor();
   await p.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
   assert.ok(await modal.isVisible(),"focus survives session-wide non-resetting refinement");
   await p.screenshot({path:out+"/"+kind+"-"+name+"-refined-detail.png",fullPage:true});
   await modal.locator('input[aria-label="Review time after previews finish"]').fill("59");
   await modal.getByRole("button",{name:"Close details"}).click();
   assert.equal(await p.locator(".focus-modal").count(),0);
   assert.ok(await p.getByRole("button",{name:"Play evolution"}).isVisible());
   if(name==="desktop"){
    const beforeNext=await p.locator(".grid").getAttribute("data-generation");
    await p.getByRole("button",{name:"Next generation"}).click();
    await p.waitForFunction(old=>document.querySelector(".grid")?.getAttribute("data-generation")!==old,beforeNext,{timeout:30000});
    assert.match(await p.locator(".generation-impact").textContent(),/favorite parent/);
    await p.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
    await p.getByRole("button",{name:"Play evolution"}).click();
    await p.getByRole("button",{name:"Pause evolution"}).waitFor();
    const before=await p.locator(".grid").getAttribute("data-generation");
    await p.locator(".grid .card").first().locator("canvas[role=button]").click();
    modal=p.locator(".focus-modal");await modal.waitFor();
    assert.match(await modal.locator(".focus-playback-state").textContent(),/resumes on close/);
    await modal.getByRole("button",{name:"Next image"}).click();
    await p.waitForTimeout(1800);
    assert.equal(await p.locator(".grid").getAttribute("data-generation"),before,"inspection must freeze generation");
    await modal.getByRole("button",{name:"Close details"}).click();
    await p.getByRole("button",{name:"Pause evolution"}).waitFor();
    await p.waitForFunction(old=>document.querySelector(".grid")?.getAttribute("data-generation")!==old,before,{timeout:120000});
    await p.getByRole("button",{name:"Pause evolution"}).click();
    const stopped=await p.locator(".grid").getAttribute("data-generation");
    await p.waitForTimeout(2300);
    assert.equal(await p.locator(".grid").getAttribute("data-generation"),stopped);
    await p.screenshot({path:out+"/"+kind+"-"+name+"-resumed-paused.png",fullPage:true});
   }else{
    const dims=await p.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
    assert.ok(dims.scroll<=dims.w+1,JSON.stringify(dims));
   }
   assert.deepEqual(pageErrors,[]);
   rows.push({kind,name,width,height,touch,ready16:true,starToggle:true,tileNoInstruments:true,expandedPanels:true,selectedHighlight:true,focusAfterRefine:true,pass:true});
  }catch(error){errors.push({kind,name,error:String(error),pageErrors});throw error;}
  finally{await ctx.close();}
 }
}finally{
 await writeFile(out+"/results-"+kind+".json",JSON.stringify({kind,rows,errors,source:process.env.GITHUB_SHA,scope:"actual headless browser; touch is emulated; physical iPhone, screen reader and human critique are separate"},null,2));
 await browser.close();await close();
}
