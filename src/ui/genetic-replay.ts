import type {GeneticTrace,GeneticTraceStep} from "../core/ga";
import {geneName} from "../core/genome-editor";

export type GeneticReplayWidget={element:HTMLDetailsElement;dispose:()=>void};

const descriptions:Record<GeneticTraceStep["phase"],string>={
 "parent-a":"The algorithm selected this actual first parent from the eligible pool.",
 "parent-b":"The algorithm selected this actual second parent. It can be the same individual.",
 "crossover":"This is the actual crossover result. If no crossover was chosen, it is a copy of Parent A.",
 "mutation":"This is the real post-mutation Q16 genome. Only differences shown actually occurred.",
 "repair":"The engine's actual repair output, if that engine has a repair operator.",
 "novelty":"A real novelty-retry or final immigrant fallback adjusted this genome.",
 "new-blood":"The algorithm created an actual random immigrant from its seeded PRNG, not a fictional parent.",
 "retained":"This favorite was actually retained, not bred into a new genome; lifespan still advances.",
 "retired":"This favorite reached its actual lifespan and is retired.",
 "final":"The exact genome committed as the next-generation candidate."
};
const caps=(s:string)=>s.replace(/-/g," ").replace(/\b\w/g,x=>x.toUpperCase());

/**
 * Deterministic visualization of already recorded synchronous GA steps.
 * Animation only changes which evidence is displayed; it never runs the algorithm.
 */
export function renderGeneticReplay(trace:GeneticTrace|null,engineId:string,version:string):GeneticReplayWidget{
  const host=document.createElement("details");host.className="genetic-replay";
  const summary=document.createElement("summary");summary.textContent="Watch the real algorithm change gene values";host.append(summary);
  const intro=document.createElement("p");intro.className="genetic-note";
  intro.textContent="The genetic computation was synchronous. This optional replay animates its recorded inputs and exact Q16 outputs; timing is educational, not a live runtime measurement.";
  host.append(intro);
  if(!trace||!trace.steps.length){
    const missing=document.createElement("p");missing.className="genetic-none";
    missing.textContent="No operation trace exists for this candidate yet. Advance an actual generation, then inspect an offspring to see its recorded steps.";
    host.append(missing);
    return {element:host,dispose:()=>{}};
  }
  const header=document.createElement("p");header.className="genetic-source";
  header.textContent=`${trace.childId} · ${trace.kind}`+
    (trace.parentAId?` · parent A ${trace.parentAId}`:"")+
    (trace.parentBId?` · parent B ${trace.parentBId}`:"");
  host.append(header);
  const controls=document.createElement("div");controls.className="genetic-controls";
  const previous=document.createElement("button"),next=document.createElement("button"),play=document.createElement("button");
  for(const b of [previous,next,play])b.type="button";
  previous.textContent="Previous step";next.textContent="Next step";play.textContent="Play recorded steps";
  const status=document.createElement("output");status.className="genetic-step-status";
  controls.append(previous,play,next,status);host.append(controls);
  const explanation=document.createElement("p");explanation.className="genetic-note";
  host.append(explanation);
  const plot=document.createElement("div");plot.className="genetic-gene-plot";
  plot.setAttribute("role","group");plot.setAttribute("aria-label","Captured Q16 gene values at each actual genetic operation");host.append(plot);
  const detail=document.createElement("output");detail.className="genetic-gene-detail";host.append(detail);
  let frame=0,selectedGene=0,interval:number|null=null;
  const steps=trace.steps;
  const changedIndices=(step:GeneticTraceStep,index:number)=>{
    const prior=step.phase==="crossover"?steps.find(s=>s.phase==="parent-a")?.genome:steps[index-1]?.genome;
    if(!prior)return [];
    return step.genome.map((v,i)=>v!==prior[i]?i:-1).filter(v=>v>=0);
  };
  function render(){
    const step=steps[frame],values=step.genome,changes=changedIndices(step,frame);
    status.textContent=`Step ${frame+1} of ${steps.length}: ${caps(step.phase)}`;
    explanation.textContent=descriptions[step.phase]+
      ((["crossover","mutation","repair","novelty"].includes(step.phase))?
       ` ${changes.length} gene values differ from the relevant input at this step.`:"");
    plot.replaceChildren();
    for(let i=0;i<values.length;i++){
      const gene=document.createElement("button");gene.type="button";gene.className="genetic-gene";
      gene.dataset.index=String(i);gene.dataset.changed=String(changes.includes(i));
      gene.setAttribute("aria-label",`${geneName(engineId,version,i)}, Q16 ${values[i]}${changes.includes(i)?", changed":""}`);
      gene.setAttribute("aria-pressed",String(i===selectedGene));
      const bar=document.createElement("span");bar.className="genetic-gene-bar";
      bar.style.height=`${Math.max(1,values[i]/65535*100)}%`;
      const number=document.createElement("span");number.className="genetic-gene-index";number.textContent=String(i+1);
      gene.append(bar,number);gene.onclick=()=>{selectedGene=i;render();};plot.append(gene);
    }
    const original=frame>0?steps[frame-1].genome[selectedGene]:undefined;
    detail.textContent=`${geneName(engineId,version,selectedGene)} (gene ${selectedGene+1}): ${values[selectedGene]} / 65535`+
      (original===undefined?"":` · previous recorded stage: ${original}`);
    previous.disabled=frame===0;next.disabled=frame===steps.length-1;
  }
  function stop(){
    if(interval!==null){window.clearInterval(interval);interval=null;}
    play.textContent="Play recorded steps";play.setAttribute("aria-pressed","false");
  }
  previous.onclick=()=>{stop();frame=Math.max(0,frame-1);render();};
  next.onclick=()=>{stop();frame=Math.min(steps.length-1,frame+1);render();};
  play.onclick=()=>{
    if(interval!==null){stop();return;}
    if(frame===steps.length-1)frame=0;
    play.textContent="Pause replay";play.setAttribute("aria-pressed","true");render();
    interval=window.setInterval(()=>{
      if(!host.isConnected||!host.open){stop();return;}
      if(frame===steps.length-1){stop();return;}
      frame++;render();
    },900);
  };
  host.addEventListener("toggle",()=>{if(!host.open)stop();});
  render();return {element:host,dispose:stop};
}
