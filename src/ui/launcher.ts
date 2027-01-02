import { EXPERIENCES, DUAL_BACKEND_BUILD } from "../experiences";
import { admission, observeBaseRuntime, observeGraphics, projectActions, selectBackend, type BackendId, type RuntimeReceipt } from "../runtime/admission";
import { RESEARCH_ARTICLES, RESEARCH_SOURCES } from "./research-encyclopedia";
import { DEMO_LIMITATIONS } from "./research-limitations";
import { mountTeachingModel } from "./research-visuals";
import { buildDemoNav, demoNavLang } from "./demo-nav";
import { endEfBootLoading } from "./chrome.mjs";

type Action = {readonly label:string;readonly href:string};
export type Demo = {id:string;title:string;category:"life"|"art"|"archive";description:string;features:readonly string[];requirement:string;preview:"arena"|"craft"|"motif"|"emblem"|"mosaic"|"legacy";actions:readonly Action[]};
const art=EXPERIENCES[0].actions,life=EXPERIENCES[1].actions;
export const DEMOS:readonly Demo[]=[
 {id:"arena",title:"ALife Creature Arena",category:"life",description:"Watch artificial creatures evolve, explore seven environments, or intervene directly in the ecosystem.",features:["Artificial life","Evolution","World simulation"],requirement:DUAL_BACKEND_BUILD?"Works in your browser · WebGPU or CPU/WebGL2 fallback":"Needs a WebGPU browser",preview:"arena",actions:life},
 {id:"craft",title:"Craft Lab",category:"art",description:"Explore material, construction and mosaic design families through evolutionary selection.",features:["Materials","Procedural design","Evolution"],requirement:"Works in your browser · nothing to install",preview:"craft",actions:[art[0]]},
 {id:"motif",title:"Motif & Heraldry Lab",category:"art",description:"Evolve artistic motifs and heraldic compositions while preserving subject identity.",features:["Motifs","Heraldry","Design"],requirement:"Works in your browser · nothing to install",preview:"motif",actions:[art[1]]},
 {id:"emblem",title:"Emblems & flags",category:"art",description:"Explore artistic interpretations of fixed emblem and flag identities using different construction techniques.",features:["Emblems","Flags","Artistic interpretation"],requirement:"Works in your browser · nothing to install",preview:"emblem",actions:[art[2]]},
 {id:"mosaic",title:"Mosaic Atelier 2.0",category:"art",description:"Explore the earlier mosaic evolution workflow and its retained versioned recipes.",features:["Mosaics","Selection","Recipe replay"],requirement:"Works in your browser · nothing to install",preview:"mosaic",actions:[art[3]]},
 {id:"legacy",title:"Legacy Mosaic 1.0.0",category:"archive",description:"Run the original mosaic experience for comparison and continuity with historical recipes.",features:["Legacy","Reproducibility","Comparison"],requirement:"Works in your browser · earlier version, kept so older recipes still run",preview:"legacy",actions:[art[4]]}
];
export const CATEGORIES=[["all","All demos"],["life","Artificial life"],["art","Generative art"],["archive","Archive"]] as const;
export type Category=typeof CATEGORIES[number][0];
export function filterDemos(category:Category,query:string){const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);return DEMOS.filter(d=>(category==="all"||d.category===category)&&words.every(w=>[d.title,d.description,d.requirement,...d.features,...d.actions.map(a=>a.label),...RESEARCH_ARTICLES[d.id].terms].join(" ").toLowerCase().includes(w)));}

// Real example covers (r268, EvoForge-private #33 comment 8063806552 —
// the owner, checking the r267 preview: "The different mosaics on the
// intro page should actually be examples from that type of mosaic", then
// extended to every tile: "What about the others?"). Every cover is an
// actual capture from the running experience its card launches: the five
// Mosaic variants at the fixed seed/generation recorded in
// public/examples/manifest.json, the Arena from a live world at the
// recorded seed/tick. Regenerate with
// experiments/example-thumbs-r268/capture.mjs — do not hand-edit the
// images. Alt text names the variant, in the launcher's three languages,
// following the same liteLang() selection rule as the other trilingual
// labels below.
const EXAMPLE_ALT:Readonly<Record<Demo["id"],Readonly<Record<string,string>>>>={
 arena:{en:"Example world from the ALife Creature Arena",de:"Beispielwelt aus der ALife Creature Arena",th:"ตัวอย่างโลกจาก ALife Creature Arena"},
 craft:{en:"Example mosaic evolved in Craft Lab 3.0",de:"Beispielmosaik, entwickelt in Craft Lab 3.0",th:"ตัวอย่างโมเสกที่วิวัฒนาการใน Craft Lab 3.0"},
 motif:{en:"Example mosaic evolved in Motif & Heraldry Lab",de:"Beispielmosaik, entwickelt im Motif & Heraldry Lab",th:"ตัวอย่างโมเสกที่วิวัฒนาการในห้องทดลอง Motif & Heraldry"},
 emblem:{en:"Example mosaic evolved in Emblems & flags",de:"Beispielmosaik, entwickelt in Embleme & Flaggen",th:"ตัวอย่างโมเสกที่วิวัฒนาการในตราสัญลักษณ์และธง"},
 mosaic:{en:"Example mosaic evolved in Mosaic Atelier 2.0",de:"Beispielmosaik, entwickelt im Mosaic Atelier 2.0",th:"ตัวอย่างโมเสกที่วิวัฒนาการใน Mosaic Atelier 2.0"},
 legacy:{en:"Example mosaic evolved in Legacy Mosaic 1.0.0",de:"Beispielmosaik, entwickelt in Legacy Mosaic 1.0.0",th:"ตัวอย่างโมเสกที่วิวัฒนาการใน Legacy Mosaic 1.0.0"}
};
function cover(d:Demo,alt:string):string{
 const esc=alt.replace(/&/g,"&amp;").replace(/"/g,"&quot;");
 return '<img src="./examples/'+d.id+'.webp" alt="'+esc+'" width="720" height="405" loading="lazy" decoding="async">';
}
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string,value?:string)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;};
export function mountLauncher(root:HTMLElement){
 const shell=node("main","launcher-shell"),heading=node("h1",undefined,"EvoForge"),intro=node("p","launcher-intro","Explore evolving worlds and generative design. Choose a demo and launch it in your browser.");
 const statusLine=node("p","launcher-status","Research-only preview · for owner evaluation · not a release");
 const header=node("header","launcher-header"),brand=node("div");brand.append(heading,intro,statusLine);header.append(brand);
 // One canonical status line, taken from the release.json that ships with
 // this build so the launcher can never drift from the shipped manifest.
 if(typeof fetch==="function"){fetch("./release.json").then(r=>r.ok?r.json():null).then(m=>{if(m&&m.channel==="research-only")statusLine.textContent="Research-only preview · for owner evaluation · not a release";}).catch(()=>{});}
 const workspace=node("div","launcher-workspace"),nav=node("nav","launcher-categories");nav.setAttribute("aria-label","Demo categories");
 const body=node("section","launcher-content");body.setAttribute("aria-label","Demo catalog");
 const toolbar=node("div","launcher-toolbar"),label=node("label",undefined,"Search demos"),search=node("input");search.type="search";search.id="demo-search";search.placeholder="Search by name or capability";label.htmlFor=search.id;label.append(search);
 const count=node("output","launcher-count");count.setAttribute("aria-live","polite");toolbar.append(label,count);
 const grid=node("div","launcher-grid"),moreVersions=node("details","launcher-more-versions"),detail=node("section","launcher-detail");detail.setAttribute("aria-label","Selected demo details");
 let category:Category="all",selected=DEMOS[0].id;
 const categoryButtons=new Map<Category,HTMLButtonElement>();
 for(const [id,name] of CATEGORIES){const b=node("button",undefined,name);b.type="button";b.setAttribute("aria-pressed",String(id===category));b.onclick=()=>{category=id;refresh();};nav.append(b);categoryButtons.set(id,b);}
 const cardLinks=new Map<string,HTMLAnchorElement>();
 let runtime=observeBaseRuntime(),checking=false,pending:Promise<RuntimeReceipt>|null=null;
 const backends=(d:Demo):readonly BackendId[]=>d.id==="arena"?EXPERIENCES[1].backends:EXPERIENCES[0].backends;
 const backend=(d:Demo):BackendId=>backends(d)[0];
 const compactObserve=()=>DUAL_BACKEND_BUILD&&(navigator.maxTouchPoints>0||(window.matchMedia?.("(pointer: coarse)")?.matches??false)||/iPhone|iPad|iPod/.test(navigator.userAgent))&&Math.min(window.innerWidth,window.innerHeight)<640;
 // The observe-lite door for browsers with no eligible WebGPU adapter
 // (EvoForge-private #31 comment 8058320832 — delegated review of the
 // r264 preview, CONCERN 1): the qualified WebGL2 lite path, in the
 // exact URL profile the owner's checks use. The language follows the
 // rule the lite page itself applies — an explicit ?lang= wins, then
 // the browser language, then en — restricted to the three languages
 // the lite build ships, and the label is carried in all three.
 const liteLang=():string=>{
   const q=new URLSearchParams(location.search).get("lang");
   if(q==="en"||q==="de"||q==="th")return q;
   const n=(navigator.languages?.[0]||navigator.language||"en").toLowerCase();
   return n.startsWith("de")?"de":n.startsWith("th")?"th":"en";
 };
 // R267 (delegated checklist run on the r266 preview, EvoForge-private
 // #31 comment 8062212360, item 8): the graphics-check button label is
 // carried in all three languages like the lite labels, so its sizing
 // can be verified against the longest one (DE).
 const CHECK_GRAPHICS_LABEL:Readonly<Record<string,string>>={en:"Check graphics support",de:"Grafikunterstützung prüfen",th:"ตรวจสอบการรองรับกราฟิก"};
 const OBSERVE_LITE_LABEL:Readonly<Record<string,string>>={en:"Observe (lite) — runs on this browser",de:"Beobachten (Lite) — läuft in diesem Browser",th:"ชมโลกจำลอง (ไลต์) — เปิดได้ในเบราว์เซอร์นี้"};
 // R266 (V-01): when the lite door is the Arena's entry, the graphics
 // result line and the card copy tell ONE story — the lite path is the
 // answer, and the full-experience WebGPU note is demoted to the
 // admission detail instead of contradicting the door above it.
 const OBSERVE_LITE_STATUS:Readonly<Record<string,string>>={en:"Observe (lite) runs on this browser — open it from the ALife Creature Arena card. The full Arena needs a WebGPU adapter, and none was found.",de:"Beobachten (Lite) läuft in diesem Browser — öffnen Sie es über die Karte der ALife Creature Arena. Die volle Arena braucht einen WebGPU-Adapter, und es wurde keiner gefunden.",th:"ชมโลกจำลอง (ไลต์) ทำงานในเบราว์เซอร์นี้ — เปิดได้จากการ์ด ALife Creature Arena ส่วน Arena แบบเต็มต้องใช้ WebGPU และไม่พบอะแดปเตอร์ที่ใช้งานได้"};
 const OBSERVE_LITE_REQUIREMENT:Readonly<Record<string,string>>={en:"Full experience needs WebGPU · Observe (lite) runs in this browser",de:"Volle Version braucht WebGPU · Beobachten (Lite) läuft in diesem Browser",th:"เวอร์ชันเต็มต้องใช้ WebGPU · ชมโลกจำลอง (ไลต์) เปิดได้ในเบราว์เซอร์นี้"};
 const observeLiteAction=():Action=>({label:OBSERVE_LITE_LABEL[liteLang()],href:"./experiences/alife/index.html?profile=observe-lite&mode=observe&backend=webgl2&lang="+liteLang()});
 const liveActions=(d:Demo)=>{
   if(d.id==="arena"&&compactObserve()){
     // Opening the small scene picker is not simulation admission. The picker
     // validates graphics on the user's Watch action before loading any engine.
     return [{label:"Watch worlds",href:"./experiences/alife/index.html?mode=observe&profile=observe-lite"}];
   }
   const projected=projectActions(backends(d),d.actions,runtime);
   if(d.id==="arena"&&!projected.length&&runtime.webgl2.state==="eligible"){
     // No eligible WebGPU adapter, but the graphics check found WebGL2
     // eligible — the same eligibility the observe-lite admission uses.
     // Offer the lite door instead of leaving the Arena with no entry
     // at all. The full WebGPU entries return unchanged as soon as an
     // adapter qualifies; nothing about their messaging is weakened.
     return [observeLiteAction()];
   }
   return projected;
 };
 const compatibility=node("p","launcher-compatibility");compatibility.setAttribute("role","status");
 const check=node("button","launcher-graphics-check",CHECK_GRAPHICS_LABEL[liteLang()]);check.type="button";
 toolbar.append(check,compatibility);
 // The lite-door condition, exactly as liveActions applies it: no full
 // entry projects for the Arena, but WebGL2 is eligible.
 const liteOffered=()=>{const d=DEMOS[0];return !compactObserve()&&!projectActions(backends(d),d.actions,runtime).length&&runtime.webgl2.state==="eligible";};
 const requirementFor=(d:Demo)=>d.id==="arena"&&liteOffered()?OBSERVE_LITE_REQUIREMENT[liteLang()]:d.requirement;
 function updateRuntimeStatus(){check.disabled=checking;
   if(!checking&&liteOffered()){compatibility.textContent="CPU: "+runtime.cpu.state+" · WebGPU: "+runtime.webgpu.state+" · WebGL2: "+runtime.webgl2.state+". "+OBSERVE_LITE_STATUS[liteLang()];return;}
   compatibility.textContent="CPU: "+runtime.cpu.state+" · WebGPU: "+(checking?"checking":runtime.webgpu.state)+" · WebGL2: "+runtime.webgl2.state+". "+(checking?"Checking graphics support…":runtime.webgpu.reason)+(runtime.webgl2.state==="eligible"?(DUAL_BACKEND_BUILD?" CPU/WASM–WebGL2 candidate "+admission("cpu-wasm-webgl2",runtime).state+".":" The full CPU/WebGL2 Arena backend is not implemented in this build."):"");}
 function fillActions(group:HTMLElement,d:Demo){group.replaceChildren();for(const a of liveActions(d))group.append(actionLink(a));if(!liveActions(d).length){const reason=checking&&d.id==="arena"?"Checking graphics support…":admission(selectBackend(backends(d),runtime)??backend(d),runtime).reason;group.append(node("p","launcher-compatibility",reason));}}
 function actionGroup(d:Demo){const group=node("div","launcher-actions");group.dataset.runtimeDemo=d.id;fillActions(group,d);return group;}
 function reconcileActions(){for(const group of root.querySelectorAll<HTMLElement>('[data-runtime-demo="arena"]')){const d=DEMOS.find(x=>x.id===group.dataset.runtimeDemo);if(d)fillActions(group,d);}for(const n of root.querySelectorAll<HTMLElement>('[data-requirement-for="arena"]'))n.textContent=requirementFor(DEMOS[0]);updateRuntimeStatus();updateDetail(filterDemos(category,search.value));}
 function checkGraphics():Promise<RuntimeReceipt>{
  if(pending)return pending.then(r=>structuredClone(r));
  checking=true;
  runtime={...runtime,webgpu:{...runtime.webgpu,state:"checking",reason:"Checking graphics support…",attempts:[]},webgl2:{state:"checking",reason:"Checking WebGL2…"}};
  reconcileActions();
  pending=observeGraphics(runtime).then(r=>{runtime=r;return r;},error=>{
   const reason=String(error).slice(0,256);runtime={...runtime,webgpu:{...runtime.webgpu,state:"unavailable",reason},webgl2:{state:"unavailable",reason}};return runtime;
  }).finally(()=>{pending=null;checking=false;reconcileActions();});
  return pending.then(r=>structuredClone(r));
 }
 check.onclick=()=>{void checkGraphics();};
 Object.assign(window,{__EVOFORGE_RUNTIME__:Object.freeze({getCapabilities:()=>structuredClone(runtime),checkGraphics,getDemos:()=>DEMOS.map(d=>({id:d.id,backends:backends(d),selectedBackend:selectBackend(backends(d),runtime),admission:admission(selectBackend(backends(d),runtime)??backend(d),runtime),actions:structuredClone(liveActions(d))}))})});
 const research=node("section","launcher-research");research.hidden=true;research.setAttribute("aria-label","Research encyclopedia");
 let previousFocus:HTMLElement|null=null;
 let stopTeaching:(()=>void)|undefined;
 function showResearch(d:Demo,trigger:HTMLElement){
   stopTeaching?.();previousFocus=trigger;const article=RESEARCH_ARTICLES[d.id];research.replaceChildren();research.hidden=false;workspace.hidden=true;
   const top=node("div","research-top"),back=node("button",undefined,"Back to demos");back.onclick=()=>{stopTeaching?.();research.hidden=true;workspace.hidden=false;previousFocus?.focus();};top.append(back);
   const h=node("h2",undefined,article.title);h.tabIndex=-1;const lead=node("p","research-lead",article.lead);const links=actionGroup(d);research.append(top,h,lead,links);
   const concept=node("p","research-terms","Explore concepts: "+article.terms.join(" · "));research.append(concept);
   const ids=[...new Set(article.sections.flatMap(s=>s.refs))],numbers=new Map(ids.map((id,i)=>[id,i+1]));
   for(const s of article.sections){const section=node("details","research-section"),title=node("summary",undefined,s.heading),body=node("p",undefined,s.body);section.append(title,body);if(s.refs.length){const line=node("p","research-citations","Original and related research: ");for(const id of s.refs){const source=RESEARCH_SOURCES[id],link=node("a",undefined,"["+numbers.get(id)+"] "+source.author.split(",")[0]+" ("+source.year+")");link.href=source.url;line.append(link,document.createTextNode(" "));}section.append(line);}research.append(section);}
   const teaching=mountTeachingModel(d.id);stopTeaching=teaching.stop;research.append(teaching.element);
   const challenge=node("section","research-challenge"),ct=node("h3",undefined,"Investigate it yourself"),q=node("p",undefined,article.challenge.question),steps=node("ol");for(const step of article.challenge.steps)steps.append(node("li",undefined,step));challenge.append(ct,q,steps,node("p",undefined,article.challenge.next));research.append(challenge);
   const scope=node("section","research-scope");scope.append(node("h3",undefined,"What EvoForge actually implements"),node("p",undefined,article.scope));research.append(scope);
   const limits=node("section","research-limitations");limits.append(node("h3",undefined,"Limitations and why they exist"),node("p",undefined,"Use these boundaries to interpret the demo as an experiment rather than as a perfect model."));for(const item of DEMO_LIMITATIONS[d.id]){const entry=node("details","research-section");entry.append(node("summary",undefined,item.title),node("p",undefined,"Why: "+item.why),node("p",undefined,"What this means: "+item.effect),node("p",undefined,"How to investigate: "+item.investigate));limits.append(entry);}research.append(limits);
   const bibliography=node("section","research-references");bibliography.append(node("h3",undefined,"Original publications and primary sources"));const ol=node("ol");for(const id of ids){const s=RESEARCH_SOURCES[id],li=node("li"),a=node("a",undefined,s.author+" ("+s.year+"). "+s.title+". "+s.venue+".");a.href=s.url;li.append(a,node("p",undefined,s.why));ol.append(li);}bibliography.append(ol);research.append(bibliography);
   const code=node("details","research-section");code.append(node("summary",undefined,"Inspect the implementation"));for(const path of article.paths){const a=node("a",undefined,path);a.href="https://github.com/SemperSupra/EvoForge/blob/rdte/launcher-status/"+path;const line=node("p");line.append(a);code.append(line);}research.append(code);
   h.focus();window.scrollTo(0,0);
 }
 function actionLink(action:Action){const a=node("a","launcher-launch",action.label);a.href=action.href;a.dataset.testid="launcher-action";a.dataset.action=action.label;return a;}
 // One primary action per experience on the first screen: "Start Mosaic" for
 // Mosaic, Observe/Play for the Arena. The five Mosaic variants keep their
 // original labels and destinations, disclosed under "More versions".
 const MOSAIC_VARIANT_IDS=["craft","motif","emblem","mosaic","legacy"] as const;
 function primaryMosaicGroup(d:Demo){const group=node("div","launcher-actions");const projected=liveActions(d);if(projected.length){group.append(actionLink({label:"Start Mosaic",href:projected[0].href}));}else{group.append(node("p","launcher-compatibility",admission(selectBackend(backends(d),runtime)??backend(d),runtime).reason));}return group;}
 function cardActions(d:Demo){if(d.id==="mosaic")return primaryMosaicGroup(d);return actionGroup(d);}
 // R270 whole-card activation (EvoForge-private #33 comment 8066785983 —
 // the owner, checking the r269 preview: the cards "look like and act
 // like buttons but don't do anything"). One real anchor per card wraps
 // the cover and the title and activates the card's primary action: the
 // first entry liveActions projects, the same list that fills the
 // card's actions area — so every card, including the four Mosaic
 // variants that previously carried no in-card launch control at all,
 // launches its own experience from its largest surface. The anchor's
 // target is recomputed by the same reconcile path as the actions
 // area (syncCardLinks runs from updateDetail/reconcileActions). For
 // the Arena with no projected entry — graphics not yet checked on a
 // touch device, or nothing eligible — the click is intercepted and
 // runs the graphics check instead of navigating; until an entry
 // projects, the href carries the card's first static action purely
 // as a fallback target and the handler never lets it navigate. The
 // detail pane's selection follows the last focused or activated
 // card: the old title button's select-only behaviour is subsumed by
 // activation (focusing or activating a card selects it).
 const cardHref=(d:Demo):string=>liveActions(d)[0]?.href??d.actions[0]?.href??"./";
 function syncCardLinks(){for(const [id,a] of cardLinks){const d=DEMOS.find(x=>x.id===id);if(!d)continue;a.href=cardHref(d);if(id===selected)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current");}}
 function fillMoreVersions(list:readonly Demo[]){moreVersions.replaceChildren();const show=list.some(d=>(MOSAIC_VARIANT_IDS as readonly string[]).includes(d.id));moreVersions.hidden=!show;if(!show)return;moreVersions.append(node("summary",undefined,"More versions"));moreVersions.append(node("p","launcher-requirement","Every Mosaic version, including earlier ones kept so older recipes still run."));const group=node("div","launcher-actions");for(const id of MOSAIC_VARIANT_IDS){const d=DEMOS.find(x=>x.id===id);if(!d)continue;for(const a of liveActions(d))group.append(actionLink(a));}moreVersions.append(group);}
 function updateDetail(list:readonly Demo[]){detail.replaceChildren();const d=list.find(x=>x.id===selected);if(!d){detail.hidden=true;return;}detail.hidden=false;const title=node("h2",undefined,d.title),description=node("p",undefined,d.description),requirement=node("p","launcher-requirement",requirementFor(d)),tags=node("div","launcher-tags");for(const f of d.features)tags.append(node("span",undefined,f));detail.append(title,description,tags,requirement);detail.append(node("p","launcher-compatibility",d.id==="arena"&&liteOffered()?OBSERVE_LITE_STATUS[liteLang()]:admission(selectBackend(backends(d),runtime)??backend(d),runtime).reason));const note=node("p","launcher-detail-note",d.id==="arena"?"Choose Observe for read-only exploration or Play to modify the world.":d.id==="mosaic"?"Start Mosaic from its card above. Every Mosaic version is listed under More versions.":"Open this version from its card above, or from More versions below the demo list.");detail.append(note);syncCardLinks();}
 function refresh(){const list=filterDemos(category,search.value);for(const [id,b] of categoryButtons)b.setAttribute("aria-pressed",String(id===category));if(!list.some(d=>d.id===selected))selected=list[0]?.id??"";count.textContent=list.length+" "+(list.length===1?"demo":"demos");grid.replaceChildren();cardLinks.clear();if(!list.length){grid.append(node("p","launcher-empty","No demos match. Try a different search or category."));fillMoreVersions(list);updateDetail(list);return;}
 for(const d of list){const card=node("article","launcher-card");card.dataset.demo=d.id;const link=node("a","launcher-card-link");link.dataset.cardLink=d.id;link.href=cardHref(d);if(d.id===selected)link.setAttribute("aria-current","true");const preview=node("span","launcher-cover");preview.innerHTML=cover(d,EXAMPLE_ALT[d.id][liteLang()]);const title=node("span","launcher-card-title",d.title);link.append(preview,title);link.addEventListener("focus",()=>{if(selected!==d.id){selected=d.id;updateDetail(list);}});link.addEventListener("click",e=>{selected=d.id;updateDetail(list);if(!liveActions(d).length){e.preventDefault();if(d.id==="arena")void checkGraphics();}});cardLinks.set(d.id,link);const summary=node("p","launcher-summary",d.description);const req=node("p","launcher-requirement",requirementFor(d));req.dataset.requirementFor=d.id;const actions=cardActions(d);const science=node("button","launcher-research-link","Explore the science");science.type="button";science.onclick=()=>showResearch(d,science);card.append(link,summary,req,actions,science);grid.append(card);}
 fillMoreVersions(list);updateDetail(list);}
 search.addEventListener("input",refresh);
 body.append(toolbar,grid,moreVersions,detail);workspace.append(nav,body);
 const footer=node("footer","launcher-footer"),api=node("a",undefined,"Machine-readable experience catalog");api.href="./experiences.json";footer.append(node("span",undefined,"Example covers are real output from each demo · no simulation starts until launched"),api);
 shell.append(header,workspace,research,footer);
 // R272 (EvoForge-private #35): the slim inter-demo tab strip sits
 // above the launcher shell, full-width; Home is the current tab.
 root.append(buildDemoNav("home",demoNavLang()),shell);refresh();updateRuntimeStatus();
 // Do not request a graphics adapter on touch devices without explicit consent.
 // CPU routes are independent of graphics admission; never pre-load the Arena.
 const touch=(window.matchMedia?.("(pointer: coarse)")?.matches??false)||/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.maxTouchPoints>0;
 // R283 (EvoForge-private #42): the boot loading indicator ends at the
 // launcher's real completion point — the initial graphics check
 // settling on devices where it auto-runs; on touch devices the mount
 // itself is the whole boot load, so it ends here.
 if(!touch)void checkGraphics().finally(()=>endEfBootLoading());
 else endEfBootLoading();
}
