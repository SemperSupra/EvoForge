import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { advanceGeneration } from "../src/core/ga";
import type { Candidate, GASettingsSnapshot } from "../src/core/types";

const source=(path:string)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const app=source("src/ui/app.ts");
const css=source("src/ui/styles.css");

const settings:GASettingsSnapshot={pickN:4,mutationRate:0,crossoverRate:0,newBloodRate:0,longevityMin:3,longevityMax:7};
const candidate=(id:string,v:number,status:Candidate["status"]="normal"):Candidate=>({id,genomeQ16:new Uint16Array([v,v,v,v]),status,age:0,maxAge:5});

describe("R272 owner-directed evolution and expanded-refinement experience",()=>{
  it("uses the chosen star as a genuine parent without randomly mixing in nonfavorites",()=>{
    const initial=[candidate("a",111,"picked"),candidate("b",222),candidate("c",333),candidate("d",444)];
    const {nextCandidates,selectionImpact}=advanceGeneration({sessionSeed:42,generationIndex:0,candidates:initial,settings});
    expect(selectionImpact).toEqual({starredParents:1,retainedFavorites:1,retiredFavorites:0,descendantsFromFavorites:3,newBlood:0});
    expect(nextCandidates).toHaveLength(4);
    expect(nextCandidates[0].status).toBe("picked");
    for(const c of nextCandidates)expect(Array.from(c.genomeQ16)).toEqual([111,111,111,111]);
  });
  it("offers a transparent no-star default, still evolves and stays deterministic",()=>{
    const initial=[candidate("a",11),candidate("b",22),candidate("c",33),candidate("d",44)];
    const input={sessionSeed:42,generationIndex:0,candidates:initial,settings};
    const one=advanceGeneration(input),two=advanceGeneration(input);
    expect(one).toEqual(two);
    expect(one.selectionImpact.starredParents).toBe(0);
    expect(one.nextCandidates).toHaveLength(4);
  });
  it("renders a single keyboard/touch accessible star over each live mosaic, not three footer actions",()=>{
    const grid=app.split('const grid = document.createElement("div"); grid.className = "grid";')[1]?.split("const recorded=journal.reviewing")[0];
    expect(grid).toBeTruthy();
    expect(grid).toContain('star.className="candidate-star"');
    expect(grid).toContain('star.setAttribute("aria-pressed"');
    expect(grid).toContain("e.stopPropagation()");
    expect(grid).toContain("wrap.appendChild(star)");
    expect(grid).not.toContain("pickBtn");
    expect(grid).not.toContain("skipBtn");
    expect(grid).not.toContain("candidate-actions");
    expect(css).toContain(".candidate-star{position:absolute");
    expect(css).toContain("width:44px;height:44px");
  });
  it("keeps all detailed controls in expanded focus rather than cluttering the tiled gallery",()=>{
    const gallery=app.split('const controls = document.createElement("div");')[1]?.split("const grid = document.createElement")[0];
    expect(gallery).toContain('const evolveCluster=cluster("Evolution"');
    expect(gallery).not.toContain('controls.appendChild(timingPanel)');
    expect(gallery).not.toContain('el.appendChild(designPanel)');
    const focused=app.split('const modal = document.createElement("div"); modal.className = "modal focus-modal";')[1]?.split('if (libraryOpen) {')[0];
    expect(focused).toContain('className = "modalBody focus-modal-body"');
    expect(focused).toContain('className="focus-detail"');
    expect(focused).toContain("fine.append(timingTitle,timingPanel)");
    expect(focused).toContain("fine.append(designTitle,designPanel)");
    expect(focused).toContain("body.append(media,detail)");
    expect(css).toContain(".focus-modal-body{display:grid;grid-template-columns");
  });
  it("keeps expanded focus open when changing design parameters",()=>{
    const fn=app.split("function refreshDesign() {")[1]?.split("function setPlayback(")[0];
    expect(fn).toContain("if(focusCandidateId)scheduleFocusRender(focusCandidateId)");
    expect(fn).not.toContain("focusCandidateId=null");
  });
  it("makes generation Play/Pause and the countdown distinguishable from advanced visualization",()=>{
    expect(app).toContain('"Pause evolution":"Play evolution"');
    expect(app).toContain('"Next generation"');
    expect(app).toContain('"Playing · next generation in "');
    expect(app).toContain("readyTicker=window.setInterval");
    expect(app).toContain("currentGate()===");
    expect(app).not.toContain("el.append(latch,renderTimeline())");
  });
});
