import {
  FITNESS_METRICS,normalizeFitnessObjectives,
  type FitnessObjective,type FitnessEvaluation,type FitnessFilterSummary
} from "../core/fitness-objectives";

export type FitnessRingRow={id:string;score:number|null;passes:boolean|null;starred:boolean};
export type FitnessRingEditorArgs={
  objectives:FitnessObjective[];
  current:FitnessEvaluation|null;
  currentEligible:boolean;
  summary:FitnessFilterSummary;
  rows:FitnessRingRow[];
  selectedCandidateId:string;
  onChange:(next:FitnessObjective[])=>void;
  rankingOpen?:boolean;
  onRankingOpenChange?:(open:boolean)=>void;
};

/** Fitness rings are actual sequential breeding filters, not radar measurements. */
export function renderFitnessRingEditor(a:FitnessRingEditorArgs):HTMLElement{
  const host=document.createElement("section");host.className="fitness-ring-editor";
  host.setAttribute("aria-label","Editable breeding fitness objective rings");
  const heading=document.createElement("h3");heading.textContent="Fitness functions that influence breeding";host.append(heading);
  const explanation=document.createElement("p");explanation.className="fitness-explain";
  explanation.textContent="Each ring is a real pass/fail breeding filter. Candidates must pass ALL active rings before they can breed; stars prefer passing candidates. Weight ranks the candidates who passed—it cannot override a failed ring. When nobody passes, the next generation receives new blood instead of silently ignoring the filters.";
  host.append(explanation);

  if(a.objectives.length===0){
    const empty=document.createElement("p");empty.className="fitness-none";
    empty.textContent="No fitness filters active: starred candidates guide breeding, otherwise the eligible population breeds. Add a ring to require a measured trait threshold.";
    host.append(empty);
  }else{
    const chart=document.createElementNS("http://www.w3.org/2000/svg","svg");
    chart.setAttribute("viewBox","0 0 320 320");chart.setAttribute("role","img");
    chart.setAttribute("aria-label","Breeding eligibility gates: each circle shows the share of measured candidates remaining after that fitness filter");
    chart.classList.add("fitness-rings-chart");
    const svgNS="http://www.w3.org/2000/svg";
    function svg(tag:string,attrs:Record<string,string|number>){
      const n=document.createElementNS(svgNS,tag);
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;
    }
    const denominator=Math.max(1,a.summary.measured);
    a.objectives.forEach((objective,i)=>{
      // Occupy the chart honestly: one ring is legible, six still fit the viewBox.
      const r=60+i*17,circ=2*Math.PI*r,gate=a.summary.perRing[i];
      const admitted=gate?.passed??0;
      const fraction=admitted/denominator;
      const focused=a.current?.gates.find(x=>x.id===objective.id);
      chart.append(svg("circle",{cx:160,cy:160,r,fill:"none",stroke:"currentColor","stroke-opacity":.17,"stroke-width":12}));
      chart.append(svg("circle",{cx:160,cy:160,r,fill:"none",stroke:focused&&!focused.passes?"#b45309":"#0e9485","stroke-width":11,
        "stroke-linecap":"round","stroke-dasharray":`${fraction*circ} ${circ}`,
        transform:"rotate(-90 160 160)","data-fitness-ring":objective.id,
        "data-passed":admitted,"data-measured":a.summary.measured,
        "data-focused-passes":focused?String(focused.passes):"unknown"}));
    });
    const center=svg("text",{x:160,y:155,"text-anchor":"middle","font-size":19,"font-weight":700,fill:"currentColor"});
    center.textContent=a.summary.passingIds.length+"/"+a.summary.measured;
    const caption=svg("text",{x:160,y:174,"text-anchor":"middle","font-size":11,fill:"currentColor"});
    caption.textContent="Pass every ring";chart.append(center,caption);host.append(chart);
    for(const [i,gate] of a.summary.perRing.entries()){
      const stat=document.createElement("p");stat.className="fitness-pass-count";
      stat.textContent=`Ring ${i+1}: ${gate.passed}/${gate.before} pass; ${gate.removed} removed from breeding eligibility.`;
      host.append(stat);
    }
    const current=document.createElement("p");current.className="fitness-candidate-decision";
    current.textContent=!a.currentEligible?
      "This candidate is retired or otherwise ineligible and cannot breed.":
      a.current?(a.current.passes?
        "This candidate passes all fitness rings and can enter breeding selection.":
        "This candidate fails one or more fitness filters and cannot breed under these rules."):
        "This candidate has no completed raster measurement for fitness yet.";
    current.dataset.passed=a.current?String(a.current.passes):"unknown";host.append(current);
  }

  const list=document.createElement("div");list.className="fitness-objective-list";
  a.objectives.forEach((o,i)=>{
    const row=document.createElement("fieldset");row.className="fitness-objective";
    const label=document.createElement("legend");
    label.textContent=`Ring ${i+1}: ${o.metric} ${o.goal==="higher"?"minimum":"maximum"} ${Math.round(o.target*100)}%`;
    row.append(label);
    const current=a.current?.gates.find(c=>c.id===o.id);
    const update=(patch:Partial<FitnessObjective>)=>{
      const next=a.objectives.map(q=>q.id===o.id?{...q,...patch}:q);
      a.onChange(normalizeFitnessObjectives(next));
    };
    const dropdown=(title:string,value:string,values:readonly [string,string][],onChange:(v:string)=>void)=>{
      const label=document.createElement("label");label.textContent=title;
      const select=document.createElement("select");
      select.dataset.lensFocus="fitness-"+o.id+"-"+title.toLowerCase().replace(/[^a-z]+/g,"-");
      select.setAttribute("aria-label",`Ring ${i+1} ${title}`);
      for(const [v,name] of values){const option=document.createElement("option");option.value=v;option.textContent=name;select.append(option);}
      select.value=value;select.onchange=()=>onChange(select.value);label.append(select);row.append(label);
    };
    dropdown("Metric",o.metric,FITNESS_METRICS.map(x=>[x,x==="edge"?"Edge variation":x[0].toUpperCase()+x.slice(1)] as [string,string]),metric=>update({metric:metric as FitnessObjective["metric"]}));
    dropdown("Goal",o.goal,[["higher","Higher"],["lower","Lower"]],goal=>update({goal:goal as FitnessObjective["goal"]}));
    const numeric=(title:string,value:number,min:number,max:number,step:number,unit:string,save:(v:number)=>void)=>{
      const label=document.createElement("label");label.textContent=title;
      const input=document.createElement("input");input.type="number";
      input.dataset.lensFocus="fitness-"+o.id+"-"+title.toLowerCase().replace(/[^a-z]+/g,"-");
      input.min=String(min);input.max=String(max);input.step=String(step);
      input.value=String(value);input.setAttribute("aria-label",`Ring ${i+1} ${title} ${unit}`);
      input.onchange=()=>{const v=Number(input.value);if(Number.isFinite(v)&&v>=min&&v<=max)save(v);else input.value=String(value);};
      label.append(input);row.append(label);
    };
    numeric("Target",Math.round(o.target*100),0,100,5,"percent",v=>update({target:v/100}));
    numeric("Ranking weight (after passing)",o.weight,.25,5,.25,"importance",v=>update({weight:v}));
    const impact=document.createElement("p");impact.className="fitness-contribution";
    impact.textContent=current?
      `Measured ${Math.round(current.actual*100)}% · ${current.passes?"PASSES":"FAILS"} ${current.goal==="higher"?"minimum":"maximum"} ${Math.round(current.target*100)}%`:
      "Awaiting this candidate's rendered metric; no pass/fail decision yet.";
    impact.dataset.passed=current?String(current.passes):"unknown";
    row.append(impact);
    const remove=document.createElement("button");remove.type="button";remove.textContent="Remove fitness ring";
    remove.setAttribute("aria-label",`Remove ring ${i+1}: ${o.metric}`);
    remove.dataset.lensFocus="fitness-"+o.id+"-remove";
    remove.onclick=()=>a.onChange(a.objectives.filter(q=>q.id!==o.id));row.append(remove);
    list.append(row);
  });host.append(list);
  const add=document.createElement("button");add.type="button";add.className="fitness-add";
  add.textContent="Add fitness ring";add.disabled=a.objectives.length>=6;
  add.dataset.lensFocus="fitness-add";
  if(add.disabled)add.title="Maximum of six fitness functions reached";
  add.onclick=()=>{
    const ids=new Set(a.objectives.map(x=>x.id));let n=1;
    while(ids.has("ring-"+n))n++;
    a.onChange([...a.objectives,{id:"ring-"+n,metric:"brightness",goal:"higher",target:.5,weight:1}]);
  };
  host.append(add);

  if(a.rows.length){
    const ranking=document.createElement("details");ranking.className="fitness-ranking";
    ranking.open=a.rankingOpen===true;
    // Capture the intended state before native summary activation, so the
    // app can rerender immediately without losing the user's open disclosure.
    ranking.addEventListener("click",event=>{
      const target=event.target;
      if(target instanceof Element&&target.closest("summary"))
        a.onRankingOpenChange?.(!ranking.open);
    },true);
    // Detached <details> nodes may dispatch delayed toggle events after a
    // policy edit has already replaced them. Never let a stale node win.
    ranking.addEventListener("toggle",()=>{
      if(ranking.isConnected)a.onRankingOpenChange?.(ranking.open);
    });
    const title=document.createElement("summary");title.textContent="Breeding eligibility and ranking of passing candidates";
    title.dataset.lensFocus="fitness-ranking-toggle";ranking.append(title);
    if(a.objectives.length===0){
      const note=document.createElement("p");note.textContent="No objective scores are active.";ranking.append(note);
    }else{
      const ol=document.createElement("ol");
      for(const item of a.rows.slice().sort((x,y)=>Number(y.passes===true)-Number(x.passes===true)||(y.score??-1)-(x.score??-1)||(x.id<y.id?-1:x.id>y.id?1:0))){
        const li=document.createElement("li");li.dataset.candidate=item.id;li.dataset.focused=String(item.id===a.selectedCandidateId);
        li.dataset.passed=item.passes===null?"unknown":String(item.passes);
        li.textContent=`${item.id} · ${item.passes===null?"awaiting measurement":item.passes?"PASS":"FILTERED OUT"}${item.score!==null?" · rank score "+(item.score*100).toFixed(1)+"%":""}${item.starred?" · favorite":""}`;
        ol.append(li);
      }
      ranking.append(ol);
    }
    host.append(ranking);
  }
  return host;
}
