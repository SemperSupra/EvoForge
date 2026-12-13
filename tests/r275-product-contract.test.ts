import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
const read=(path:string)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const app=read("src/ui/app.ts"),lens=read("src/ui/evolution-lenses.ts"),
      styles=read("src/ui/styles.css"),core=read("src/core/ga.ts");

describe("R275 real genome/fitness/algorithm experience source contract",()=>{
 it("keeps all advanced controls inside expanded candidate view",()=>{
  const tileStart=app.indexOf('const grid = document.createElement("div"); grid.className = "grid";');
  const focusStart=app.indexOf('const modal = document.createElement("div"); modal.className = "modal focus-modal";');
  const tiles=app.slice(tileStart,focusStart),detail=app.slice(focusStart,app.indexOf("if (libraryOpen) {",focusStart));
  expect(tiles).toContain("el.appendChild(grid)");
  expect(tiles).not.toContain("genomeEditor");
  expect(tiles).not.toContain("renderFitnessRingEditor");
  expect(detail).toContain('genomeEditor.className="focus-genome-editor"');
  expect(detail).toContain('renderGeneticReplay(lastGeneticTraces.get(c.id)');
  expect(detail).toContain('onChange:setFitness');
 });
 it("commits raw gene changes through checked Q16 edits and refreshes exact render intent",()=>{
  expect(app).toContain("editQ16Genome(before,index,value");
  expect(app).toContain("decodedDeltas(engine.decode(before,engineConfig)");
  expect(app).toContain("gen={...gen,renderIntentId,candidates:gen.candidates.map");
  expect(app).toContain('if(cid===id||receipt.status!=="ready")thumbMap.delete(cid)');
  expect(app).toContain("await putFavorite({...saved,recipeJson:recipe})");
  expect(app).toContain("scheduleFocusRender(id)");
 });
 it("fitness rings are actual breeding filters while Radar only measures outcomes",()=>{
  expect(app).toContain("collectFitnessOracle(eligible.map");
  expect(app).toContain("fitnessPassingIds:passSummary.passingIds");
  expect(app).toContain("FITNESS_ORACLE_VERSION");
  expect(app).toContain("fitnessPassingIds:passSummary.passingIds");
  expect(app).toContain("previousPopulation=summarizePopulationMeasurements");
  expect(core).toContain("rankedFitnessPool(eligiblePool,input.fitnessScores!,settings.pickN)");
  expect(core).toContain("const feasible=hasFitnessGates?");
  expect(lens).toContain('details(fitnessControl?"Fitness rings · breeding rules"');
  expect(lens).toContain('const radar=details("Population Radar · measured results"');
  expect(lens).toContain('const ready=candidates.filter(c=>previews.get(c.id)?.status==="ready")');
  expect(lens).toContain("summarizePopulationMeasurements(");
  expect(lens).toContain("comparePopulationMeasurements(");
  expect(lens).toContain("renderFitnessRingEditor({");
  expect(lens).not.toContain('rings.append(editor,oldStages)');
 });
 it("exposes only real captured genetic events in optional replay",()=>{
  expect(app).toContain("traceLimit:gen.candidates.length");
  expect(app).toContain("lastGeneticTraces.set(trace.childId,trace)");
  expect(core).toContain('steps.push(snap("crossover",genome))');
  expect(core).toContain('steps.push(snap("mutation",genome))');
  expect(core).toContain('steps.push(snap("final",genome))');
  expect(styles).toContain(".genetic-gene[data-changed=true]");
 });

});
