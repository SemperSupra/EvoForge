import {
  FITNESS_METRICS,normalizeFitnessObjectives,fitnessFormula,
  type FitnessObjective,type FitnessResult
} from "../core/fitness-objectives";

export type FitnessRingRow={id:string;score:number|null;starred:boolean};
export type FitnessRingEditorArgs={
  objectives:FitnessObjective[];
  current:FitnessResult|null;
  rows:FitnessRingRow[];
  selectedCandidateId:string;
  onChange:(next:FitnessObjective[])=>void;
};

/** The ring visual is driven by actual raster metrics and objective weights. */
export function renderFitnessRingEditor(a:FitnessRingEditorArgs):HTMLElement{
  const host=document.createElement("section");host.className="fitness-ring-editor";
  host.setAttribute("aria-label","Editable breeding fitness objective rings");
  const heading=document.createElement("h3");heading.textContent="Fitness functions that influence breeding";host.append(heading);
  const explanation=document.createElement("p");explanation.className="fitness-explain";
  explanation.textContent="Each circle is one weighted objective based on measured artwork. Stars determine the preferred parent pool; when objectives exist, scores rank eligible parents and the best group enters breeding. The threshold is part of the score, not just decoration.";
  host.append(explanation);
  const formula=document.createElement("code");formula.textContent=fitnessFormula;formula.className="fitness-formula";host.append(formula);

  if(a.objectives.length===0){
    const empty=document.createElement("p");empty.className="fitness-none";
    empty.textContent="No fitness rings: only the starred-parent preference applies. Add a ring to activate objective-based breeding selection.";
    host.append(empty);
  }else{
    const chart=document.createElementNS("http://www.w3.org/2000/svg","svg");
    chart.setAttribute("viewBox","0 0 320 320");chart.setAttribute("role","img");
    chart.setAttribute("aria-label","Actual objective achievements for the selected candidate, each concentric circle is one fitness function");
    chart.classList.add("fitness-rings-chart");
    const svgNS="http://www.w3.org/2000/svg";
    function svg(tag:string,attrs:Record<string,string|number>){
      const n=document.createElementNS(svgNS,tag);
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;
    }
    a.objectives.forEach((objective,i)=>{
      const r=31+i*20,circ=2*Math.PI*r,part=a.current?.contributions.find(x=>x.id===objective.id);
      const achievement=part?.achievement??0;
      chart.append(svg("circle",{cx:160,cy:160,r,fill:"none",stroke:"currentColor","stroke-opacity":.17,"stroke-width":12}));
      const arc=svg("circle",{cx:160,cy:160,r,fill:"none",stroke:"#0e9485","stroke-width":11,
        "stroke-linecap":"round","stroke-dasharray":`${achievement*circ} ${circ}`,
        transform:"rotate(-90 160 160)","data-fitness-ring":objective.id,"data-achievement":achievement});
      chart.append(arc);
    });
    const center=svg("text",{x:160,y:155,"text-anchor":"middle","font-size":19,"font-weight":700,fill:"currentColor"});
    center.textContent=a.current?(a.current.total*100).toFixed(1)+"%":"Pending";
    const caption=svg("text",{x:160,y:174,"text-anchor":"middle","font-size":11,fill:"currentColor"});
    caption.textContent="Composite fitness";chart.append(center,caption);host.append(chart);
  }

  const list=document.createElement("div");list.className="fitness-objective-list";
  a.objectives.forEach((o,i)=>{
    const row=document.createElement("fieldset");row.className="fitness-objective";
    const label=document.createElement("legend");label.textContent=`Ring ${i+1}`;row.append(label);
    const current=a.current?.contributions.find(c=>c.id===o.id);
    const update=(patch:Partial<FitnessObjective>)=>{
      const next=a.objectives.map(q=>q.id===o.id?{...q,...patch}:q);
      a.onChange(normalizeFitnessObjectives(next));
    };
    const dropdown=(title:string,value:string,values:readonly [string,string][],onChange:(v:string)=>void)=>{
      const label=document.createElement("label");label.textContent=title;
      const select=document.createElement("select");select.setAttribute("aria-label",`Ring ${i+1} ${title}`);
      for(const [v,name] of values){const option=document.createElement("option");option.value=v;option.textContent=name;select.append(option);}
      select.value=value;select.onchange=()=>onChange(select.value);label.append(select);row.append(label);
    };
    dropdown("Metric",o.metric,FITNESS_METRICS.map(x=>[x,x==="edge"?"Edge variation":x[0].toUpperCase()+x.slice(1)] as [string,string]),metric=>update({metric:metric as FitnessObjective["metric"]}));
    dropdown("Goal",o.goal,[["higher","Higher"],["lower","Lower"]],goal=>update({goal:goal as FitnessObjective["goal"]}));
    const numeric=(title:string,value:number,min:number,max:number,step:number,unit:string,save:(v:number)=>void)=>{
      const label=document.createElement("label");label.textContent=title;
      const input=document.createElement("input");input.type="number";input.min=String(min);input.max=String(max);input.step=String(step);
      input.value=String(value);input.setAttribute("aria-label",`Ring ${i+1} ${title} ${unit}`);
      input.onchange=()=>{const v=Number(input.value);if(Number.isFinite(v)&&v>=min&&v<=max)save(v);else input.value=String(value);};
      label.append(input);row.append(label);
    };
    numeric("Target",Math.round(o.target*100),0,100,5,"percent",v=>update({target:v/100}));
    numeric("Weight",o.weight,.25,5,.25,"importance",v=>update({weight:v}));
    const impact=document.createElement("p");impact.className="fitness-contribution";
    impact.textContent=current?
      `Measured ${Math.round(current.actual*100)}% · achieves ${Math.round(current.achievement*100)}% · weighted +${current.weighted.toFixed(3)}`:
      "Awaiting this candidate's rendered metric before scoring.";
    row.append(impact);
    const remove=document.createElement("button");remove.type="button";remove.textContent="Remove fitness ring";
    remove.setAttribute("aria-label",`Remove ring ${i+1}: ${o.metric}`);
    remove.onclick=()=>a.onChange(a.objectives.filter(q=>q.id!==o.id));row.append(remove);
    list.append(row);
  });host.append(list);
  const add=document.createElement("button");add.type="button";add.className="fitness-add";
  add.textContent="Add fitness ring";add.disabled=a.objectives.length>=6;
  add.onclick=()=>{
    const ids=new Set(a.objectives.map(x=>x.id));let n=1;
    while(ids.has("ring-"+n))n++;
    a.onChange([...a.objectives,{id:"ring-"+n,metric:"brightness",goal:"higher",target:.5,weight:1}]);
  };
  host.append(add);

  if(a.rows.length){
    const ranking=document.createElement("details");ranking.className="fitness-ranking";
    const title=document.createElement("summary");title.textContent="Actual population fitness ranking";ranking.append(title);
    if(a.objectives.length===0){
      const note=document.createElement("p");note.textContent="No objective scores are active.";ranking.append(note);
    }else{
      const ol=document.createElement("ol");
      for(const item of a.rows.slice().sort((x,y)=>(y.score??-1)-(x.score??-1)||(x.id<y.id?-1:x.id>y.id?1:0))){
        const li=document.createElement("li");li.dataset.candidate=item.id;li.dataset.focused=String(item.id===a.selectedCandidateId);
        li.textContent=`${item.id} · ${item.score===null?"awaiting image":(item.score*100).toFixed(1)+"%"}${item.starred?" · favorite":""}`;
        ol.append(li);
      }
      ranking.append(ol);
    }
    host.append(ranking);
  }
  return host;
}
