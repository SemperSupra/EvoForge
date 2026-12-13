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
    expect(focused).toContain("body.append(media,detail,populationHeading,populationNote,population)");
    expect(css).toContain(".focus-modal-body{display:grid;grid-template-columns");
  });
  it("moves Reality Rings and Population Radar to expanded focus, never the tiled gallery",()=>{
    const gridStart=app.indexOf('const grid = document.createElement("div"); grid.className = "grid";');
    const focusStart=app.indexOf('const modal = document.createElement("div"); modal.className = "modal focus-modal";');
    expect(gridStart).toBeGreaterThan(0);
    expect(focusStart).toBeGreaterThan(gridStart);
    const tiled=app.slice(gridStart,focusStart);
    const detailed=app.slice(focusStart,app.indexOf("if (libraryOpen) {",focusStart));
    expect(tiled).toContain("el.appendChild(grid)");
    expect(tiled).not.toContain("el.append(renderEvolutionLenses");
    expect(detailed).toContain("const population=renderEvolutionLenses(");
    expect(detailed).toContain("recorded,c.id");
    expect(detailed).toContain('populationHeading.textContent="This design in the current population"');
    expect(css).toContain(".evolution-lenses.mosaic-workspace.focus-context-lenses{");
    expect(css).toContain("grid-template-columns:repeat(2,minmax(0,1fr))!important");
    expect(css).toContain("@media(max-width:980px)");
  });

  it("pauses on open, preserves prior mode across candidate navigation, then restores it on close",()=>{
    const opened=app.split("function openFocus(id: string) {")[1]?.split("function closeFocus() {")[0];
    const closed=app.split("function closeFocus() {")[1]?.split("async function refreshLibrary()")[0];
    expect(opened).toContain("if(focusResume===null)");
    expect(opened).toContain("suspendEvolutionForDetail(playback");
    expect(opened).toContain("playback=snapshot.paused");
    expect(opened).toContain("cancelReadyTimer()");
    expect(closed).toContain("restoreEvolutionAfterDetail(snapshot");
    expect(closed).toContain("playback=resumed.playback");
    expect(closed).toContain("resumedReviewDelayMs=resumed.remainingReviewMs");
    expect(app).toContain('status.textContent=focusResume?.playback==="playing"');
  });

  it("keeps expanded focus open when changing design parameters",()=>{
    const fn=app.split("function refreshDesign() {")[1]?.split("function setPlayback(")[0];
    expect(fn).toContain("if(focusCandidateId)scheduleFocusRender(focusCandidateId)");
    expect(fn).not.toContain("focusCandidateId=null");
  });
  it("makes actual evolution phases and countdown legible without fake buttons",()=>{
    expect(app).toContain('"Pause evolution":"Play evolution"');
    expect(app).toContain('"Next generation"');
    expect(app).toContain("readyTicker=window.setInterval");
    expect(app).toContain("describeEvolutionCycle({");
    expect(app).toContain('stages.className="cycle-steps"');
    expect(app).toContain('const progress=document.createElement("progress")');
    expect(app).toContain('progress.setAttribute("aria-label",cycle.progressLabel)');
    expect(app).toContain('cycle.heading');
    expect(app).toContain('step.dataset.state=index<cycle.step?');
    expect(app).not.toContain("el.append(latch,renderTimeline())");
  });
  it("explains actual breed/render/review events only inside expanded details",()=>{
    const focused=app.split('const modal = document.createElement("div"); modal.className = "modal focus-modal";')[1]?.split('if (libraryOpen) {')[0];
    expect(focused).toContain('lesson.className="focus-cycle-lesson"');
    expect(focused).toContain('lessonTitle.textContent="How does the next generation emerge?"');
    expect(focused).toContain('detail.append(lesson)');
    expect(css).toContain(".cycle-steps{display:grid");
    expect(css).toContain(".focus-cycle-lesson>summary");
  });
});
