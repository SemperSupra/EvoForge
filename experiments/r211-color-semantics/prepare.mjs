// UI-only semantic correction; preserve canonical renderer and numerical engine.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const root='paired/roles/dist/experiences/alife/',file=root+'index.html';
let s=await readFile(file,'utf8');
const replace=(a,b)=>{assert.equal(s.split(a).length,2,'anchor '+a.slice(0,100));s=s.replace(a,()=>b);};
const contract=String.raw`
function colorSemanticContract(){
 const mode=Object.keys(colorModes).find(k=>colorModes[k]===state.renderMode)??'species';
 const encoding={
  species:{body:'species-material-palette',head:'species-part-material',age:'species-only-muted-age-tint',terrain:'natural-environment'},
  accents:{body:'0.60-guild-blend-with-species-material',head:'diet-guild',age:'not-encoded',terrain:'natural-environment'},
  guild:{body:'diet-guild',head:'diet-guild',age:'not-encoded',terrain:'natural-environment'},
  environment:{body:'species-material-palette',head:'species-part-material',age:'not-encoded',terrain:'clamped-temperature-scale-with-hazard-overlays'}
 }[mode];
 return {schema:'evoforge.color-semantics.v2',mode,encoding,
  speciesKey:{role:'morphological-archetype-not-diet',palette:['#ff5533','#f0b429','#3fb950','#38bdf8','#d946ef','#2dd4bf'],names:SPECIES_NAMES.slice(),materialVariation:true,legendSwatches:'representative UI tokens not exact pixels'},
  guildKey:{role:'current-genome-diet-not-permanent-species',palette:guildPalette,legend:'summary-only outside accents/guild modes'},
  energyKey:{role:'resource-category-not-guild',palette:{fauna:'#94a3b8',flora:'#22866f',carcass:'#a56740'},labels:{fauna:'Living creatures',flora:'Plant food',carcass:'Remains'},patterns:{fauna:'solid',flora:'diagonal',carcass:'dots'},sampleTick:rosterSampleTick},
  environmentKey:{role:'terrain-temperature-not-creature-diet',scaleC:[0,45],clamped:true,exceptions:['pillars','crusher','lava','fire','scorch','inspection-overlay'],notMeasuredPixels:true},
  warnings:{role:'action/condition-state',requiresText:true,selection:'explicit focus/pressed state; not inferred from hue'},
  otherCreatureAspects:{identity:'slot+birthTick',lineage:'numeric',generation:'numeric',diet:'current sampled four-value genome vector',energy:'numeric sampled',age:'visual tint only in species mode; no juvenile/adult claim',sex:'not implemented in current biology',health:'do not infer from rendered hue'},
  presentationOnly:true,colorOnlyInferenceAllowed:false,sampleTick:rosterSampleTick};
}
function syncColorSemantics(){
 const c=colorSemanticContract(),lang=launchQuery.get('lang')||'en';
 const messages={
 en:{species:'Body = species; age and light modify color. Diet legend is a summary.',accents:'Head = diet guild; body blends diet and species. Light modifies colors.',guild:'Head and body = current diet guild, not species.',environment:'Terrain = temperature (0–45°C, clamped). Creatures = species; hazards override terrain.'},
 de:{species:'Körper = Art; Alter und Licht verändern Farben. Nahrungsgilden: Übersicht.',accents:'Kopf = Nahrungsgilde; Körper mischt Gilde und Art. Licht verändert Farben.',guild:'Kopf und Körper = aktuelle Nahrungsgilde, nicht Art.',environment:'Boden = Temperatur (0–45 °C, begrenzt). Tiere = Art; Gefahren überlagern.'},
 th:{species:'ลำตัว = ชนิด อายุและแสงเปลี่ยนสี กลุ่มอาหารเป็นข้อมูลสรุป',accents:'หัว = กลุ่มอาหาร ลำตัวผสมสีชนิดและกลุ่มอาหาร แสงเปลี่ยนสี',guild:'หัวและลำตัว = กลุ่มอาหารปัจจุบัน ไม่ใช่ชนิด',environment:'พื้น = อุณหภูมิ (0–45°C) ตัวสัตว์ = ชนิด สีอันตรายอาจทับสีพื้น'}
 };
 const text=(messages[lang]??messages.en)[c.mode];document.getElementById('color-mode-status').textContent=text;
 document.getElementById('lite-color-semantics').textContent=text;
 const summary=c.mode==='species'||c.mode==='environment';
 const legend=document.getElementById('lite-guild-caption');
 legend.textContent=summary?(lang==='de'?'Nahrungsgilden – Übersicht':lang==='th'?'กลุ่มอาหาร – สรุป':'Diet guilds — summary only'):(lang==='de'?'Nahrungsgilden – Farbschlüssel':lang==='th'?'กลุ่มอาหาร – คำอธิบายสี':'Diet guilds — color key');
 document.getElementById('studio-guild-caption').textContent=summary?'Diet guild counts — not body colors':'Diet guild color key and counts';
 document.body.dataset.colorSemantics=c.mode;
 document.getElementById('resource-energy-label').textContent='Resource energy (not guild colors)';
}
`;
replace("function colorPresentation(){",contract+"\nfunction colorPresentation(){");
replace("schema:'evoforge.creature-colors.v1',mode:","schema:'evoforge.creature-colors.v1',semanticRoles:colorSemanticContract(),mode:");
replace(" document.getElementById('trend-label').textContent=value==='guild'||value==='accents'?'Guild population trend':'Species population trend';"," document.getElementById('trend-label').textContent=value==='guild'||value==='accents'?'Diet-guild population trend':'Morphological-archetype population trend';\n syncColorSemantics();");
replace('<div class="guild-bar" aria-label="Trophic guild legend and measured counts">','<p id="studio-guild-caption">Diet guild color key and counts</p><div class="guild-bar" aria-label="Trophic guild legend and measured counts">');
replace('<div id="lite-guild-legend" aria-label="Trophic guild legend"></div>','<p id="lite-color-semantics" role="status"></p><p id="lite-guild-caption"></p><div id="lite-guild-legend" aria-label="Trophic guild legend"></div>');
replace('<div class="energy-bar">','<p id="resource-energy-label">Resource energy (not guild colors)</p><div class="energy-bar" role="group" aria-labelledby="resource-energy-label">');
replace('id="bar-creatures" style="width:0%; background:#ff5533;"','id="bar-creatures" style="width:0%; background:#94a3b8;"');
replace('id="bar-flora" style="width:0%; background:#2ea043;"','id="bar-flora" style="width:0%; background:#22866f;"');
replace('id="bar-carcass" style="width:0%; background:#d29922;"','id="bar-carcass" style="width:0%; background:#a56740;"');
replace('Fauna: <b id="e-fauna"','Living creatures: <b id="e-fauna"');
replace('Flora: <b id="e-flora"','Plant food: <b id="e-flora"');
replace('Carcass: <b id="e-carcass"','Remains: <b id="e-carcass"');
replace('data-color-mode="guild"] .faction-card .dot','data-color-mode="guild"] .faction-card .dot'); // unique existing role boundary witness
replace("picker.value=colorPresentation().mode;picker.onchange","picker.value=colorPresentation().mode;syncColorSemantics();picker.onchange");
replace('</head>',`<style id="r211-color-role">
#lite-color-semantics,#lite-guild-caption,#studio-guild-caption,#resource-energy-label{font:11px/1.35 system-ui;margin:4px 0;overflow-wrap:anywhere}
#lite-color-semantics,#lite-guild-caption{color:#f4f7fa}
#studio-guild-caption,#resource-energy-label{color:var(--text)}
.guild-swatch,#lite-guild-legend i,.guild-mix i{outline:2px solid #e6edf3;outline-offset:1px}
:root[data-ef-theme=light] :is(#hud-left,#hud-right) :is(.guild-swatch,.guild-mix i){outline-color:#17252e}
body[data-color-semantics=accents] .faction-card .dot,body[data-color-semantics=guild] .faction-card .dot{background:var(--muted)!important}
body[data-color-semantics=environment] .faction-card .dot{background:var(--muted)!important}
#bar-flora{background:repeating-linear-gradient(45deg,#22866f 0px,#22866f 4px,#cce5d8 4px,#cce5d8 6px)!important}
#bar-carcass{background:radial-gradient(circle,#f1d8b8 1px,#a56740 2px)!important;background-size:5px 5px!important}
.energy-bar{height:10px;border:1px solid var(--border)}
#lite-guild-legend i{margin-left:2px;margin-right:6px}
</style></head>`);
replace("version: '0.1.0-rdte.40'","version: '0.1.0-rdte.43'");
replace("r197-clock-fit-candidate","r211-color-role-ui-research");
await writeFile(file,s);
let sw=await readFile(root+'sw.js','utf8');assert.equal(sw.split("'0.1.0-rdte.40'").length,2);await writeFile(root+'sw.js',sw.replace("'0.1.0-rdte.40'","'0.1.0-rdte.43'"));
const p='paired/roles/dist/release.json',m=JSON.parse(await readFile(p,'utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.40');Object.assign(m,{arenaVersion:'0.1.0-rdte.43',version:'0.2.0-rc.34',qualification:'r211-color-role-ui-research-not-release',notes:'UI semantic role and energy pattern prototype; unchanged render shaders and numerical WASM; human visual/localization acceptance open.'});await writeFile(p,JSON.stringify(m,null,2)+'\n');
