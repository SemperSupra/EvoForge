import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium,webkit} from "@playwright/test";
import {serve} from "../human-ux-r58/server.mjs";

/** Actual browser replay: identical genomes and fitness gates, changed preview fidelity. */
const kind=process.argv[2]||"chromium";
const driver={chromium,webkit}[kind];
assert.ok(driver,"Only Chromium/WebKit are authorized for this qualification");
const out="r276-oracle-browser-evidence";await mkdir(out,{recursive:true});
const {base,close}=await serve();
const browser=await driver.launch(),results=[],failures=[];
async function runPace(name,value){
  const ctx=await browser.newContext({viewport:{width:1360,height:900},serviceWorkers:"block"});
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  try{
    await page.goto(base+"?experience=mosaic-craft");
    await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
    await page.locator(".grid .card").first().locator("canvas[role=button]").click();
    let modal=page.locator(".focus-modal");
    await modal.waitFor();
    await modal.locator('select[aria-label="Preview quality"]').selectOption(value);
    await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
    modal=page.locator(".focus-modal");
    await modal.locator(".fitness-ring-editor").getByRole("button",{name:"Add fitness ring"}).click();
    modal=page.locator(".focus-modal");
    assert.equal(await modal.locator(".fitness-objective").count(),1);
    await modal.getByRole("button",{name:"Close details"}).click();
    const before=await page.locator(".grid").getAttribute("data-generation");
    await page.getByRole("button",{name:"Next generation"}).click();
    await page.waitForFunction(before=>
      document.querySelector(".grid")?.getAttribute("data-generation")!==before,before,{timeout:210000});
    const impact=await page.locator(".generation-impact").textContent();
    assert.match(impact||"",/Fitness filters:/,"Fitness gate must be used, not bypassed");
    await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
    // Normalize ONLY presentation quality after GA has committed to test genome output.
    await page.locator(".grid .card").first().locator("canvas[role=button]").click();
    modal=page.locator(".focus-modal");await modal.waitFor();
    await modal.locator('select[aria-label="Preview quality"]').selectOption("slow");
    await page.waitForFunction(()=>document.querySelectorAll(".grid .card[data-render-state=ready]").length===16,null,{timeout:150000});
    const digests=await page.locator(".grid .card canvas").evaluateAll(async canvases=>{
      const results=[];
      for(const canvas of canvases){
        const ctx=canvas.getContext("2d");
        if(!ctx)throw Error("Canvas RGBA unavailable");
        const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        const hash=await crypto.subtle.digest("SHA-256",new Uint8Array(rgba));
        results.push([...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,"0")).join(""));
      }
      return results;
    });
    assert.equal(digests.length,16);
    await page.screenshot({path:out+"/"+kind+"-"+name+"-fitness-after.png",fullPage:true});
    assert.deepEqual(errors,[]);
    const receipt={kind,pace:name,initialQuality:value,finalQuality:"slow",impact,digests,
      generation:await page.locator(".grid").getAttribute("data-generation"),errors};
    results.push(receipt);return receipt;
  }finally{await ctx.close();}
}
try{
  const high=await runPace("high","slow");
  const low=await runPace("low","ultra");
  assert.deepEqual(low.digests,high.digests,
    "The same genes/seed/rings MUST generate identical canonical artwork regardless of Preview Quality before breeding");
  assert.equal(low.impact,high.impact);
}catch(error){failures.push(String(error));throw error;}
finally{
  await writeFile(out+"/results-"+kind+".json",JSON.stringify({
    source:process.env.GITHUB_SHA,kind,results,failures,
    scope:"Actual browser same-seed controlled preview-LOD comparison, not physical/mobile or human science acceptance"
  },null,2));
  await browser.close();await close();
}
