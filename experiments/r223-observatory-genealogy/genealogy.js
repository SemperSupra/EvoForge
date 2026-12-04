// Separate recorded dataset. Never infer parent links in R216 observations.
const data=await fetch('./genealogy.json').then(r=>{if(!r.ok)throw Error('genealogy unavailable');return r.json();});
if(data.schema!=='evoforge.recorded-genealogy.v1'||data.sourceRun!==47291891517||data.cases.length!==6||data.cases.reduce((n,c)=>n+c.events.length,0)!==51)throw Error('genealogy contract');
const L={
en:{title:'Recorded genealogy',close:'Close',case:'Recorded experiment',lineage:'Founder lineage',individual:'Individual',notice:'Separate R214 birth records. Not linked to the observation charts.',founder:'Founder',parent:'Recorded parent',children:'Recorded offspring',path:'Recorded ancestors',slot:'Slot',tick:'Birth tick',generation:'Generation',species:['Worm','Urchin','Centipede','Amoeba','Mimic Angler','Lantern-Jelly'],present:'Observed in final sample',absent:'Not in final sample — fate unknown',changes:'Changed genome words at birth',groups:['Affinity','Diet','Movement traits','Physiology','Brain'],decoded:'Changed decoded brain instructions',export:'Export this lineage (CSV)',none:'None recorded',scope:'Genetic changes do not prove behavioral causes.'},
de:{title:'Aufgezeichnete Abstammung',close:'Schließen',case:'Aufgezeichnetes Experiment',lineage:'Gründerlinie',individual:'Individuum',notice:'Separate R214-Geburtsdaten. Nicht mit den Beobachtungsdiagrammen verknüpft.',founder:'Gründer',parent:'Erfasster Elternteil',children:'Erfasste Nachkommen',path:'Erfasste Vorfahren',slot:'Platz',tick:'Geburtsschritt',generation:'Generation',species:['Wurm','Seeigel','Hundertfüßer','Amöbe','Mimik-Angler','Laternenqualle'],present:'In der letzten Stichprobe erfasst',absent:'Nicht in der letzten Stichprobe — Verbleib unbekannt',changes:'Geänderte Genomwörter bei Geburt',groups:['Affinität','Ernährung','Bewegungsmerkmale','Physiologie','Gehirn'],decoded:'Geänderte dekodierte Gehirnbefehle',export:'Diese Linie exportieren (CSV)',none:'Keine erfasst',scope:'Genetische Änderungen beweisen keine Verhaltensursachen.'},
th:{title:'สายตระกูลที่บันทึกไว้',close:'ปิด',case:'การทดลองที่บันทึก',lineage:'สายตระกูลผู้ก่อตั้ง',individual:'ตัวสิ่งมีชีวิต',notice:'ข้อมูลการเกิด R214 แยกจากกราฟการสังเกต',founder:'ผู้ก่อตั้ง',parent:'พ่อแม่ที่บันทึก',children:'ลูกที่บันทึก',path:'บรรพบุรุษที่บันทึก',slot:'ช่อง',tick:'ขั้นที่เกิด',generation:'รุ่น',species:['หนอน','เม่นทะเล','ตะขาบ','อะมีบา','ปลาตกเบ็ดเลียนแบบ','แมงกะพรุนโคมไฟ'],present:'พบในตัวอย่างสุดท้าย',absent:'ไม่พบในตัวอย่างสุดท้าย — ไม่ทราบชะตากรรม',changes:'คำจีโนมที่เปลี่ยนเมื่อเกิด',groups:['ความชอบ','อาหาร','ลักษณะการเคลื่อนไหว','สรีรวิทยา','สมอง'],decoded:'คำสั่งสมองที่ถอดรหัสแล้วเปลี่ยน',export:'ส่งออกสายตระกูลนี้ (CSV)',none:'ไม่มีข้อมูล',scope:'การเปลี่ยนยีนไม่พิสูจน์สาเหตุของพฤติกรรม'}
};
const cats=['Affinity','Diet','Movement traits','Physiology','Brain'];
const findCase=id=>data.cases.find(c=>c.id===id);
const initial=data.cases.find(c=>c.lane==='metal'&&c.seed===314159);
let selected={caseId:initial.id,lineage:115,individual:'25:69'},dlg=null;
function lineages(c){return [...new Set(c.nodes.map(n=>n.lineage))].sort((a,b)=>a-b);}
function members(c,lineage){return c.nodes.filter(n=>n.lineage===lineage).sort((a,b)=>a.generation-b.generation||a.birthTick-b.birthTick||a.slot-b.slot);}
function getState(){
 const c=findCase(selected.caseId),nodes=members(c,selected.lineage),n=nodes.find(x=>x.id===selected.individual),events=c.events.filter(e=>e.lineage===selected.lineage),event=events.find(e=>e.child===n.id)??null;
 const path=[];let cur=n;while(cur){path.unshift(cur.id);cur=cur.parent===null?null:nodes.find(x=>x.id===cur.parent);if(path.length>nodes.length)throw Error('cycle');}
 return structuredClone({schema:data.schema,sourceRun:data.sourceRun,sourceCommit:data.sourceCommit,sourceArtifact:data.sources.find(s=>s.lane===c.lane),scope:data.scope,observationLink:'NOT_LINKED_DIFFERENT_RUN',selection:selected,case:{id:c.id,lane:c.lane,seed:c.seed,runId:c.runId,epoch:c.epoch,throughTick:c.throughTick},members:nodes,events,individual:n,birth:event,ancestors:path,children:events.filter(e=>e.parent===n.id).map(e=>e.child),finalObserved:c.finalObserved[n.id]??null});
}
function select(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['caseId','lineage','individual'].includes(k)))throw Error('invalid genealogy selection');
 const c=findCase(p.caseId??selected.caseId);if(!c)throw Error('unknown case');
 const changedCase=c.id!==selected.caseId;
 const lineage=p.lineage??(changedCase?lineages(c)[0]:selected.lineage);
 if(!Number.isInteger(lineage)||!lineages(c).includes(lineage))throw Error('unknown lineage');
 const ns=members(c,lineage),individual=p.individual??((changedCase||lineage!==selected.lineage)?ns[0].id:selected.individual);
 if(typeof individual!=='string'||!ns.some(n=>n.id===individual))throw Error('individual not in case/lineage');
 selected={caseId:c.id,lineage,individual};render();return getState();
}
function exportCSV(){const s=getState();return 'case,lineage,parent,child,tick,generation,affinity,diet,movement,physiology,brain,decodedBrain\n'+s.events.map(e=>[s.case.id,e.lineage,e.parent,e.child,e.tick,e.generation,...cats.map(k=>e.changes[k]),e.decodedBrainWordChanges].join(',')).join('\n')+(s.events.length?'\n':'');}
const lang=()=>L[document.documentElement.lang]||L.en;
const entry=document.getElementById('open-genealogy');
function compactLabel(n){return 'G'+n.generation+' · #'+n.slot+' · T'+n.birthTick;}
function label(n,t){return t.species[n.species]+' · G'+n.generation+' · '+t.slot+' '+n.slot+' / '+t.tick+' '+n.birthTick;}
function el(tag,txt){const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;return x;}
function field(id,caption,options,value,change){
 const wrap=el('div'),lab=el('label',caption),s=el('select');lab.htmlFor=id;s.id=id;
 s.replaceChildren(...options.map(([v,t])=>new Option(t,String(v))));s.value=String(value);s.onchange=()=>change(s.value);wrap.append(lab,s);return wrap;
}
function render(){
 entry.textContent=lang().title;if(!dlg)return;
 const t=lang(),s=getState(),c=findCase(s.case.id),n=s.individual,prior=document.activeElement?.id;
 const header=el('div');header.className='gene-head';const h=el('h2',t.title);h.id='gene-title';const close=el('button',t.close);close.id='gene-close';close.onclick=()=>dlg.close();header.append(h,close);
 const notice=el('p',t.notice);notice.className='gene-muted';
 const fields=el('div');fields.className='gene-fields';
 fields.append(field('gene-case',t.case,data.cases.map(c=>[c.id,c.lane+' · '+c.seed+' · epoch '+c.epoch]),c.id,v=>select({caseId:v})),
 field('gene-lineage',t.lineage,lineages(c).map(i=>[i,String(i)]),s.selection.lineage,v=>select({lineage:Number(v)})),
 field('gene-individual',t.individual,s.members.map(n=>[n.id,compactLabel(n)]),n.id,v=>select({individual:v})));
 const card=el('section');card.className='gene-card';const title=el('h3',label(n,t));title.id='gene-selected-summary';fields.querySelector('#gene-individual').setAttribute('aria-describedby',title.id);card.append(title,el('p',s.finalObserved?t.present:t.absent));
 const path=(caption,ids,kind)=>{const a=el('div');a.append(el('strong',caption));const p=el('div');p.className='gene-path';if(!ids.length)p.append(el('span',t.none));for(const id of ids){const b=el('button','G'+s.members.find(n=>n.id===id).generation+' · '+id);b.id='gene-'+kind+'-'+id.replace(':','-');b.setAttribute('aria-label',label(s.members.find(n=>n.id===id),t));if(id===n.id)b.setAttribute('aria-current','true');b.onclick=()=>select({individual:id});p.append(b);}a.append(p);return a;};
 card.append(path(t.path,s.ancestors,'ancestor'),path(t.parent,n.parent?[n.parent]:[],'parent'),path(t.children,s.children,'child'));
 if(s.birth){const h=el('h3',t.changes),dl=el('dl');cats.forEach((k,i)=>dl.append(el('dt',t.groups[i]),el('dd',s.birth.changes[k])));dl.append(el('dt',t.decoded),el('dd',s.birth.decodedBrainWordChanges));card.append(h,dl);}else card.append(el('p',t.founder));
 const scope=el('p',t.scope+' · R214 / '+data.sourceRun+' · '+c.lane+' / '+c.seed);scope.className='gene-muted';
 const exp=el('button',t.export);exp.id='gene-export';exp.onclick=()=>{const u=URL.createObjectURL(new Blob([exportCSV()],{type:'text/csv'}));const a=el('a');a.href=u;a.download='recorded-genealogy.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 dlg.replaceChildren(header,notice,fields,card,scope,exp);
 if(prior&&dlg.open){const f=document.getElementById(prior);if(f&&dlg.contains(f))f.focus({preventScroll:true});else document.getElementById('gene-individual').focus({preventScroll:true});}
}
function open(){
 if(dlg)return getState();window.__EVOLUTION_OBSERVATORY__?.pausePlayback();
 dlg=el('dialog');dlg.className='genealogy';dlg.id='gene-dialog';dlg.setAttribute('aria-labelledby','gene-title');document.body.append(dlg);dlg.addEventListener('close',()=>{dlg.remove();dlg=null;entry.focus();},{once:true});render();dlg.showModal();document.getElementById('gene-case').focus();return getState();
}
entry.onclick=open;
new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});render();
window.__EVOLUTION_GENEALOGY__=Object.freeze({getState,select,open,close:()=>dlg?.close(),exportCSV,listCases:()=>data.cases.map(c=>({id:c.id,lane:c.lane,seed:c.seed,runId:c.runId,epoch:c.epoch,lineages:lineages(c)}))});
