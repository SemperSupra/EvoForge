import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, webkit } from "@playwright/test";
import { serve } from "../human-ux-r58/server.mjs";

const kind=process.argv[2]||"chromium";
const driver={chromium,webkit}[kind];
assert.ok(driver,"Only approved Chromium/WebKit lanes");
const out="r272-gallery-focus-evidence";
await mkdir(out,{recursive:true});
const rows=[],errors=[];
const {base,close}=await serve();
const browser=await driver.launch();
try {
  for(const [name,width,height,touch] of [["desktop",1360,900,false],["phone",390,844,true]]){
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,serviceWorkers:"block"});
    const p=await ctx.newPage(),pageErrors=[];
    p.on("pageerror",e=>pageErrors.push(e.message));
    try{
      await p.goto(base+"?experience=mosaic-craft");
      await p.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
      assert.equal(await p.locator(".grid .card").count(),16);
      assert.equal(await p.locator(".candidate-star").count(),16);
      assert.equal(await p.locator(".candidate-actions").count(),0);
      assert.equal(await p.locator(".controls .control-cluster").count(),2);
      assert.equal(await p.locator(".design-panel").count(),0,"detailed parameters must not clutter gallery");
      assert.equal(await p.locator(".review-speed").count(),0,"review timing is detail-only");
      assert.equal(await p.locator(".stage-transport").count(),0,"diagnostic replay must not masquerade as evolution playback");
      assert.ok(await p.getByRole("button",{name:"Play evolution"}).isVisible());
      assert.ok(await p.getByRole("button",{name:"Next generation"}).isVisible());
      const target=p.locator(".grid .card").first();
      const star=target.getByRole("button",{name:"Favorite this design for breeding and Library"});
      const starSize=await star.boundingBox();
      assert.ok(starSize&&starSize.width>=44&&starSize.height>=44,JSON.stringify(starSize));
      await p.screenshot({path:out+"/"+kind+"-"+name+"-gallery-before.png",fullPage:true});
      await star.click();
      await p.waitForFunction(()=>{const e=document.querySelector(".grid .card .candidate-star");return e?.getAttribute("aria-pressed")==="true"&&!e.disabled;},null,{timeout:15000});
      assert.equal(await p.locator(".grid .card").first().locator(".candidate-star").textContent(),"★");
      assert.match(await p.locator(".picked-count").textContent(),/1 favorite parent/);
      await p.screenshot({path:out+"/"+kind+"-"+name+"-selected.png",fullPage:true});
      await p.locator(".grid .card").first().locator("canvas[role=button]").click();
      const modal=p.locator(".focus-modal");
      await modal.waitFor();
      const detail=modal.locator(".focus-detail");
      assert.ok(await detail.isVisible());
      assert.ok(await modal.locator(".focus-media .focus-frame canvas").isVisible());
      assert.ok(await detail.getByText("Refine and evolve this design").isVisible());
      assert.match(await detail.locator(".focus-refinement .focus-help").first().textContent(),/session|all candidates/i);
      assert.ok(await detail.locator(".focus-refinement[open]").isVisible());
      assert.ok(await detail.locator('select[aria-label="Preview quality"]').isVisible());
      assert.ok(await detail.locator('select[aria-label="Mosaic material palette"]').isVisible());
      assert.equal(await detail.getByRole("button",{name:/Remove favorite/}).getAttribute("aria-pressed"),"true");
      assert.ok((await modal.boundingBox())?.width<=width+1);
      await p.screenshot({path:out+"/"+kind+"-"+name+"-expanded.png",fullPage:true});
      // This engine config is session-wide; editing should re-render without closing focus.
      const palette=detail.locator('select[aria-label="Mosaic material palette"]');
      await palette.selectOption({index:1});
      await modal.waitFor();
      assert.ok(await modal.isVisible(),"refining should not close expanded view");
      await p.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
      await p.screenshot({path:out+"/"+kind+"-"+name+"-refined.png",fullPage:true});
      if(name==="desktop"){
        const delay=modal.locator('input[aria-label="Review time after previews finish"]');
        await delay.fill("59");
        await modal.getByRole("button",{name:"Close"}).click();
        await p.waitForFunction(()=>!document.querySelector(".focus-modal"));
        const generation=await p.locator(".grid").getAttribute("data-generation");
        await p.getByRole("button",{name:"Next generation"}).click();
        await p.waitForFunction(old=>document.querySelector(".grid")?.getAttribute("data-generation")!==old,generation,{timeout:15000});
        assert.match(await p.locator(".generation-impact").textContent(),/1 favorite parent/);
        assert.equal(await p.locator(".grid .card .candidate-star[aria-pressed=true]").count(),1);
        await p.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:120000});
        const newGen=await p.locator(".grid").getAttribute("data-generation");
        await p.getByRole("button",{name:"Play evolution"}).click();
        await p.getByRole("button",{name:"Pause evolution"}).waitFor();
        await p.waitForFunction(old=>document.querySelector(".grid")?.getAttribute("data-generation")!==old,newGen,{timeout:120000});
        await p.getByRole("button",{name:"Pause evolution"}).click();
        const paused=await p.locator(".grid").getAttribute("data-generation");
        await p.waitForTimeout(2500);
        assert.equal(await p.locator(".grid").getAttribute("data-generation"),paused);
        assert.match(await p.locator(".advance-status").textContent(),/Paused/);
        await p.screenshot({path:out+"/"+kind+"-"+name+"-next-generation-paused.png",fullPage:true});
      }else{
        const dims=await p.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));
        assert.ok(dims.scrollWidth<=dims.width+1,JSON.stringify(dims));
      }
      assert.deepEqual(pageErrors,[]);
      rows.push({kind,name,width,height,touch,ready16:true,starToggle:true,expandedSettings:true,focusAfterRefine:true,pass:true});
    }catch(error){errors.push({kind,name,message:String(error),pageErrors});throw error;}
    finally{await ctx.close();}
  }
}finally{
  await writeFile(out+"/results-"+kind+".json",JSON.stringify({kind,rows,errors,source:process.env.GITHUB_SHA,scope:"actual headless browser for desktop and emulated touch viewport; not physical iPhone or human acceptance"},null,2));
  await browser.close();await close();
}
