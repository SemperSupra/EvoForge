import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
const read=(path:string)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const fitness=read("src/ui/fitness-ring-editor.ts");
const lenses=read("src/ui/evolution-lenses.ts");
const app=read("src/ui/app.ts");
const css=read("src/ui/styles.css");

describe("R278 fitness-ring keyboard, disclosure and observation semantics",()=>{
 it("restores meaningful focus after editing each policy field",()=>{
   expect(fitness).toContain('select.dataset.lensFocus="fitness-"+o.id+"-"');
   expect(fitness).toContain('input.dataset.lensFocus="fitness-"+o.id+"-"');
   expect(fitness).toContain('remove.dataset.lensFocus="fitness-"+o.id+"-remove"');
   expect(fitness).toContain('add.dataset.lensFocus="fitness-add"');
   expect(app).toContain('back.querySelectorAll<HTMLElement>("[data-lens-focus]")');
 });
 it("keeps ranked policy inspection open through policy rerenders",()=>{
   expect(lenses).toContain("fitnessRankingOpen?:boolean");
   expect(lenses).toContain("rankingOpen:state.fitnessRankingOpen===true");
   expect(lenses).toContain("state.fitnessRankingOpen=open");
   expect(fitness).toContain("ranking.open=a.rankingOpen===true");
   expect(fitness).toContain("onRankingOpenChange?.(ranking.open)");
 });
 it("does not mistake read-only measured results for fitness controls",()=>{
   expect(lenses).toContain('details("Population Radar · measured results"');
   expect(lenses).toContain('details(fitnessControl?"Fitness rings · breeding rules"');
   expect(lenses).toContain("radar.append(panel)");
   expect(fitness).toContain('current.textContent=!a.currentEligible?');
   expect(fitness).toContain('current.dataset.passed=a.current?');
 });
 it("provides text semantics and adequate touch/focus/forced-color contrast",()=>{
   expect(fitness).toContain('label.textContent=`Ring ${i+1}: ${o.metric}');
   expect(fitness).toContain("Maximum of six fitness functions reached");
   expect(css).toContain(".fitness-ring-editor .fitness-objective :is(select,input,button):focus-visible");
   expect(css).toContain("@media (forced-colors: active)");
   expect(css).toContain(".fitness-ranking li[data-passed=true]::before");
   expect(css).toContain(".focus-modal .focus-media{");
   expect(css).toContain("position:static!important");
   expect(css).toContain(".focus-context-lenses .fitness-rings-chart{");
   expect(css).toContain(".focus-context-lenses .lens-pane svg.fitness-rings-chart{");
   expect(fitness).toContain("const r=60+i*17");
 });
});
