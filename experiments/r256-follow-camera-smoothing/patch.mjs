// R256: cumulative R241 patch plus smoothed follow camera (per-frame eased centre, dead zone,
// acquisition-only pitch/dist) and the WP-G follow hint (EvoForge-private #29 / #30 WP-G).
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root='paired/r197/dist/',arena=root+'experiences/alife/',H=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(arena+'index.html','utf8');assert.equal(H(original),'c6fa4be9c2f6b1ff2eb0da8ecbecc8b3ba5663163d155ea204a9927b8188bf8e');
let s=original;function rep(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b);}
rep('let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;','let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;\nlet focusTarget=null,focusReason="OVERVIEW",focusMarker={visible:false};');
rep('</head>',String.raw`<style id="r227-focus">#lite-focus[hidden]{display:none!important}body.observe-lite #lite-focus{position:fixed;z-index:28;bottom:calc(6px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 12px));box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;padding:5px;background:#17232e;color:#f4f7fa;border:1px solid #87aabd;border-radius:8px;font:13px system-ui}body.observe-lite:has(#lite-docks:not([hidden])) #lite-focus{display:none!important}#lite-focus select,#lite-focus button{min-height:44px;min-width:0;max-width:100%;box-sizing:border-box;border:1px solid #87aabd;border-radius:6px;color:#f4f7fa;background:#263a49;font:13px system-ui;padding:4px}#lite-focus label{grid-column:1/-1}#lite-focus-status{grid-column:1/-1;min-width:0;overflow-wrap:anywhere;font-size:12px}#lite-focus :focus-visible{outline:2px solid #f3cf83;outline-offset:1px}#lite-focus-marker[hidden]{display:none!important}#lite-focus-marker{position:fixed;z-index:23;pointer-events:none;width:26px;height:26px;box-sizing:border-box;transform:translate(-50%,-50%);border:2px dashed #fff3ae;outline:1px solid #17232e;border-radius:50%;box-shadow:0 0 0 1px #17232e}#lite-focus-marker span{position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);color:white;background:#17232e;border:1px solid #87aabd;border-radius:4px;padding:3px 5px;font:12px system-ui;white-space:nowrap}body.observe-lite:has(#lite-docks:not([hidden])) #lite-focus-marker{display:none!important}</style></head>`);
rep('<nav id="experience-toolbar"', '<div id="lite-focus-marker" hidden aria-hidden="true"><span></span></div><section id="lite-focus" hidden aria-label="Creature focus"><label for="lite-focus-select" id="lite-focus-label">Creature focus</label><select id="lite-focus-select"></select><button id="lite-focus-home" type="button">Overview</button><output id="lite-focus-status" role="status" aria-live="polite"></output></section><nav id="experience-toolbar"');
rep(' creatureRoster=rows;\n updateGuildCards();',' creatureRoster=rows;\n updateLiteFocus(rows,sampleTick);renderEnergyView(lastSubmittedCamera);\n updateGuildCards();');
rep('function resetWorldControls(){creatureRoster=[];','function resetWorldControls(){clearLiteFocus("RESET",true);creatureRoster=[];');
rep('  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getCreatureFocus: () => focusState(),\n  setCreatureFocus: command => selectLiteFocus(command),');
rep('const base=state.guardianPeek?', 'const base=focusTarget?.position?focusTarget.position[1]:state.guardianPeek?');
rep('set lastSubmittedCamera(value){lastSubmittedCamera=value}', 'set lastSubmittedCamera(value){lastSubmittedCamera=value;renderFocusMarker(value);renderEnergyView(value)}');
rep('function setupLiteControls(){',String.raw`// Focus follows only admitted sampled incarnation identity. It is not a physics action.
const focusWords={en:{label:'Creature focus',home:'Overview',none:'Choose a creature',follow:'Following sampled creature',lost:'Creature no longer observed',manual:'Manual view',names:['Worm','Urchin','Centipede','Amoeba','Angler','Jelly']},de:{label:'Tierfokus',home:'Übersicht',none:'Tier auswählen',follow:'Beobachtetes Tier im Fokus',lost:'Tier nicht mehr beobachtet',manual:'Manuelle Ansicht',names:['Wurm','Seeigel','Hundertfüßer','Amöbe','Angler','Qualle']},th:{label:'ติดตามสิ่งมีชีวิต',home:'ภาพรวม',none:'เลือกสิ่งมีชีวิต',follow:'ติดตามตัวที่สังเกต',lost:'ไม่พบตัวที่ติดตาม',manual:'มุมมองด้วยตนเอง',names:['หนอน','เม่นทะเล','ตะขาบ','อะมีบา','ปลาตกเบ็ด','แมงกะพรุน']}};
function focusState(){return structuredClone({schema:'evoforge.creature-focus.v1',available:observeLite&&mode==='observe',epoch:resetEpoch,target:focusTarget,reason:focusReason,marker:focusMarker,scope:'document-scoped sampled camera only; marker is sampled position, not continuous head tracking; no simulation action'});}
function clearLiteFocus(reason,home=false){
 const active=!!focusTarget;focusTarget=null;focusReason=reason;
 const select=document.getElementById('lite-focus-select');if(select)select.value='';
 if(active&&home)document.getElementById('cam-home').click();
 renderFocusMarker(null);renderLiteFocusStatus();
}
function renderLiteFocusStatus(){const out=document.getElementById('lite-focus-status');if(!out)return;const w=focusWords[observeLang]||focusWords.en;const v=focusTarget?w.follow+' #'+focusTarget.slot+' / T'+focusTarget.birthTick:focusReason==='NOT_OBSERVED'?w.lost:focusReason==='MANUAL'?w.manual:w.home;if(out.textContent!==v)out.textContent=v;}
// R230_IDENTITY_BEGIN
function findFocusSample(rows,identity,epoch){
 if(!identity||identity.epoch!==epoch)return null;
 return rows.find(r=>r.slot===identity.slot&&r.birthTick===identity.birthTick&&r.fallState===0&&Array.isArray(r.position)&&r.position.length===3&&r.position.every(Number.isFinite))??null;
}
// R230_IDENTITY_END
function renderFocusMarker(c){
 const m=document.getElementById('lite-focus-marker');if(!m)return;
 const hide=()=>{m.hidden=true;focusMarker={visible:false};};
 if(!focusTarget||!c||!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase)||!document.getElementById('lite-docks').hidden)return hide();
 const b=canvasEl.getBoundingClientRect(),t=document.getElementById('lite-toolbar').getBoundingClientRect(),panel=document.getElementById('lite-focus').getBoundingClientRect();
 const sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=arenaViewLens(c.aspect).verticalHalfTan,d=focusTarget.position.map((v,i)=>v-c.eye[i]),dot=q=>q.reduce((n,x,i)=>n+x*d[i],0),z=dot(forward);
 if(z<=0)return hide();
 const x=b.left+(1+dot(right)/z/f/c.aspect)*b.width/2,y=b.top+(1-dot(up)/z/f)*b.height/2;
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<Math.max(b.left,0)+14||x>Math.min(b.right,innerWidth)-14||y<Math.max(t.bottom,b.top,nightStripBottom(),0)+34||y>Math.min(panel.top,b.bottom,innerHeight)-14)return hide();
 m.style.left=x+'px';m.style.top=y+'px';const label=m.firstElementChild,text='#'+focusTarget.slot+' · T'+focusTarget.sampleTick;if(label.textContent!==text)label.textContent=text;m.hidden=false;
 focusMarker={visible:true,x,y,epoch:focusTarget.epoch,slot:focusTarget.slot,birthTick:focusTarget.birthTick,sampleTick:focusTarget.sampleTick};
}
function syncLiteFocusCamera(){if(!focusTarget)return;state.guardianPeek=false;state.camCenterX=focusTarget.position[0];state.camCenterZ=focusTarget.position[2];state.camPitch=.72;state.camDist=Math.max(3.5,state.arenaRadius*.70);updateCamera();}
function selectLiteFocus(command){
 if(!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase))throw Error('Focus unavailable');
 if(command===null){clearLiteFocus('OVERVIEW',false);document.getElementById('cam-home').click();return focusState();}
 if(!command||typeof command!=='object'||Array.isArray(command)||Object.keys(command).sort().join(',')!=='birthTick,epoch,slot'||!Number.isInteger(command.epoch)||command.epoch!==resetEpoch||!Number.isInteger(command.slot)||!Number.isInteger(command.birthTick))throw Error('Invalid focus identity');
 const r=findFocusSample(creatureRoster,command,resetEpoch);
 if(!r)throw Error('Creature not observed');
 focusTarget={epoch:resetEpoch,slot:r.slot,birthTick:r.birthTick,species:r.species,position:r.position.slice(),sampleTick:rosterSampleTick};focusReason='FOLLOWING';
 const select=document.getElementById('lite-focus-select');select.value=r.slot+':'+r.birthTick;syncLiteFocusCamera();renderLiteFocusStatus();return focusState();
}
function updateLiteFocus(rows,sampleTick){
 if(!observeLite||mode!=='observe')return;
 const box=document.getElementById('lite-focus'),select=document.getElementById('lite-focus-select'),w=focusWords[observeLang]||focusWords.en;
 const eligible=rows.filter(r=>r.position?.every(Number.isFinite)&&r.fallState===0);
 const key=eligible.map(r=>r.slot+':'+r.birthTick+':'+r.species).join(',');
 if(select.dataset.key!==key){select.dataset.key=key;select.replaceChildren(new Option(w.none,''),...eligible.map(r=>new Option(w.names[r.species]+' #'+r.slot+' · T'+r.birthTick,r.slot+':'+r.birthTick)));}
 box.hidden=eligible.length===0;
 if(focusTarget){const r=findFocusSample(eligible,focusTarget,resetEpoch);
  if(!r||focusTarget.epoch!==resetEpoch){clearLiteFocus('NOT_OBSERVED',true);}
  else{focusTarget={...focusTarget,position:r.position.slice(),sampleTick};select.value=r.slot+':'+r.birthTick;syncLiteFocusCamera();}
 }else select.value='';
 renderLiteFocusStatus();
}
function setupFocusControls(){
 if(!observeLite||mode!=='observe')return;
 const w=focusWords[observeLang]||focusWords.en,select=document.getElementById('lite-focus-select'),home=document.getElementById('lite-focus-home');
 document.getElementById('lite-focus-label').textContent=w.label;document.getElementById('lite-focus').setAttribute('aria-label',w.label);home.textContent=w.home;
 select.onchange=()=>{if(!select.value){selectLiteFocus(null);return;}const [slot,birthTick]=select.value.split(':').map(Number);selectLiteFocus({epoch:resetEpoch,slot,birthTick});};
 home.onclick=()=>selectLiteFocus(null);
 // Explicit manual navigation releases follow before the existing camera handler.
 const release=()=>{if(focusTarget)clearLiteFocus('MANUAL',false);};
 for(const e of document.querySelectorAll('#lite-docks [data-cam],#lite-docks [data-pan],#lite-guardian,#guardian-return'))e.addEventListener('click',release,true);
 for(const type of ['pointerdown','wheel'])canvasEl.addEventListener(type,release,true);
 canvasEl.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))release();},true);
 document.getElementById('lite-controls-toggle').addEventListener('click',()=>{renderFocusMarker(lastSubmittedCamera);});
}
function setupLiteControls(){`);
rep(' setupLiteControls();refreshLiteDaylight();',' setupLiteControls();setupFocusControls();refreshLiteDaylight();');
rep('let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;','let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;\nlet nightAidEnabled=false,nightAidReceipt={factor:1,tick:null,irradiance:null};\nlet nightViewMode="auto",nightAutoMode="green",nightEffective="off",energyViewReceipt={sampleTick:null,maxEnergy:null,total:0,shown:0,points:[]};');
rep('  if(observeLite)refreshLite();','  if(observeLite){refreshLite();refreshLiteDaylight();}');
rep('<div id="lite-guild-legend"','<button id="lite-night-aid" type="button" aria-pressed="false" aria-describedby="lite-night-aid-note" hidden>Night vision</button><label id="lite-night-mode-label" for="lite-night-mode" hidden>Night view</label><select id="lite-night-mode" hidden></select><label id="lite-night-auto-label" for="lite-night-auto" hidden>Automatic palette</label><select id="lite-night-auto" hidden></select><output id="lite-night-aid-note" role="status" hidden></output><div id="lite-guild-legend"');
rep('<section id="lite-docks" hidden','<section id="lite-night-strip" hidden aria-label="Night vision"><button id="lite-night-quick" type="button" aria-pressed="false"></button><span id="lite-night-effective"></span><span id="lite-energy-legend" hidden></span></section><section id="lite-docks" hidden');
rep('</head>', '<style id="r231-night-aid">#lite-night-aid[hidden],#lite-night-aid-note[hidden]{display:none!important}#lite-night-aid{box-sizing:border-box;min-height:44px;width:100%;margin:4px 0;font:13px system-ui;white-space:normal;overflow-wrap:anywhere}#lite-night-aid-note{display:block;color:inherit;font:12px/1.4 system-ui;overflow-wrap:anywhere}#lite-night-mode,#lite-night-auto{width:100%;min-height:44px;font:13px system-ui}#lite-energy-overlay{position:fixed;inset:0;width:100vw;height:100dvh;z-index:22;pointer-events:none}#lite-energy-overlay[hidden]{display:none!important}#lite-night-strip[hidden],#lite-energy-legend[hidden]{display:none!important}#lite-night-strip{position:fixed;z-index:28;left:calc(6px + env(safe-area-inset-left));right:calc(6px + env(safe-area-inset-right));box-sizing:border-box;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:3px;background:#17232e;color:#f4f7fa;border:1px solid #87aabd;border-radius:6px;font:12px system-ui}#lite-night-quick{min-height:44px;min-width:44px;max-width:100%;border:1px solid #87aabd;border-radius:6px;background:#263a49;color:#f4f7fa;padding:4px 8px;font:13px system-ui;overflow-wrap:anywhere}#lite-night-quick:focus-visible{outline:2px solid #f3cf83;outline-offset:1px}#lite-night-effective{flex:1;min-width:0;overflow-wrap:anywhere}#lite-energy-legend{flex:1 1 100%;min-width:0;overflow-wrap:anywhere;font-size:12px}body.observe-lite:has(#lite-docks:not([hidden])) #lite-night-strip{display:none!important}</style></head>');
rep('  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getNightVisibility: () => nightVisibilityState(),\n  setNightVisibility: value => setNightVisibility(value),\n  getNightView: () => nightViewState(),\n  setNightView: command => setNightView(command),');
rep('function refreshLiteDaylight(){',String.raw`// R231_NIGHT_POLICY_BEGIN
function nightDisplayFactor(enabled,irradiance){
 if(!enabled||!Number.isFinite(irradiance))return 1;
 return 1+.28*Math.max(0,Math.min(1,(.25-irradiance)/.20));
}
// R231_NIGHT_POLICY_END
function nightVisibilityState(){return structuredClone({schema:'evoforge.night-visibility.v1',available:observeLite&&mode==='observe',enabled:nightAidEnabled,...nightAidReceipt,scope:'display only; does not change simulated sunlight',tone:'sRGB channel knee 128, anchor 250; identity above anchor'});}
// R239_TONE_POLICY_BEGIN
function nightToneChannel(x,gain){
 const g=Number.isFinite(gain)?Math.max(1,Math.min(1.28,gain)):1;
 if(!Number.isFinite(x))return 0;
 const v=Math.max(0,Math.min(255,x)),k=128,h=250;
 return v<=k?g*v:v<h?g*k+(v-k)*(h-g*k)/(h-k):v;
}
function nightToneTable(gain){return Array.from({length:256},(_,i)=>(nightToneChannel(i,gain)/255).toFixed(7)).join(' ');}
// R239_TONE_POLICY_END
let nightToneFunctions=null,nightToneFactor=null;
function ensureNightTone(gain){
 if(!nightToneFunctions){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),defs=document.createElementNS(ns,'defs'),filter=document.createElementNS(ns,'filter'),transfer=document.createElementNS(ns,'feComponentTransfer');
  svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');svg.style.position='absolute';svg.style.pointerEvents='none';
  filter.setAttribute('id','r239-night-tone');filter.setAttribute('x','0%');filter.setAttribute('y','0%');filter.setAttribute('width','100%');filter.setAttribute('height','100%');filter.setAttribute('color-interpolation-filters','sRGB');
  nightToneFunctions=['R','G','B'].map(ch=>{const f=document.createElementNS(ns,'feFunc'+ch);f.setAttribute('type','table');transfer.appendChild(f);return f;});
  filter.appendChild(transfer);defs.appendChild(filter);svg.appendChild(defs);document.body.appendChild(svg);
 }
 if(nightToneFactor!==gain){const table=nightToneTable(gain);for(const f of nightToneFunctions)f.setAttribute('tableValues',table);nightToneFactor=gain;}
 return 'url(#r239-night-tone)';
}
// R240_MODE_POLICY_BEGIN
const NIGHT_MODES=['auto','off','green','mono','color','energy'];
const NIGHT_PALETTES=['green','mono','color','energy'];
function effectiveNightView(mode,palette,day){
 if(mode!=='auto')return mode;
 return day.enabled&&Number.isFinite(day.phase)&&(day.phase>=.77||day.phase<.23)?palette:'off';
}
function energyPalette(value,max){const u=max>0?Math.max(0,Math.min(1,value/max)):0;return {ratio:u,color:'hsl('+Math.round(240*(1-u))+' 95% 58%)'};}
// R240_MODE_POLICY_END
const nightWords={
 en:{toggle:'Night vision',mode:'Viewing mode',autoPalette:'Automatic night palette',auto:'Auto',off:'Off',green:'Green phosphor',mono:'Grayscale',color:'Enhanced color',energy:'Creature energy',note:'Observer display only. Energy points: stored energy relative to sampled maximum, not temperature; may appear through objects.'},
 de:{toggle:'Nachtsicht',mode:'Ansichtsmodus',autoPalette:'Automatische Nachtpalette',auto:'Auto',off:'Aus',green:'Grüner Phosphor',mono:'Graustufen',color:'Farbverstärkung',energy:'Tierenergie',note:'Nur Anzeige. Energiepunkte relativ zum gemessenen Maximum, keine Temperatur; können durch Objekte sichtbar sein.'},
 th:{toggle:'การมองเห็นกลางคืน',mode:'โหมดการมองเห็น',autoPalette:'สีอัตโนมัติกลางคืน',auto:'อัตโนมัติ',off:'ปิด',green:'ฟอสเฟอร์สีเขียว',mono:'ระดับสีเทา',color:'เพิ่มความชัดของสี',energy:'พลังงานสิ่งมีชีวิต',note:'เพื่อการแสดงผลเท่านั้น จุดพลังงานเทียบกับค่าสูงสุดที่วัด ไม่ใช่อุณหภูมิ และอาจเห็นผ่านวัตถุ'}
};
function nightViewState(){return structuredClone({schema:'evoforge.night-view.v1',available:observeLite&&mode==='observe',requested:nightViewMode,autoPalette:nightAutoMode,effective:nightEffective,...nightAidReceipt,energy:energyViewReceipt,scope:'observer display only; no thermal, metabolic rate or biological claim'});}
let energyLayer=null,energyKey='';
function renderEnergyView(c){
 if(nightEffective!=='energy'||!c||!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase)||!document.getElementById('lite-docks').hidden){
  if(energyLayer)energyLayer.setAttribute('hidden','');energyKey='';energyViewReceipt={sampleTick:null,maxEnergy:null,total:0,shown:0,points:[]};return;
 }
 if(!energyLayer){energyLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');energyLayer.id='lite-energy-overlay';energyLayer.setAttribute('aria-hidden','true');document.body.appendChild(energyLayer);}
 const rows=creatureRoster.filter(r=>r.fallState===0&&Array.isArray(r.position)&&r.position.length===3&&r.position.every(Number.isFinite)&&Number.isFinite(r.energy)&&r.energy>=0);
 const max=rows.reduce((m,r)=>Math.max(m,r.energy),0),b=canvasEl.getBoundingClientRect(),t=document.getElementById('lite-toolbar').getBoundingClientRect(),panel=document.getElementById('lite-focus').getBoundingClientRect();
 const sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),right=[sy,0,-cy],up=[-cy*sp,cp,-sy*sp],forward=[-cy*cp,-sp,-sy*cp],f=arenaViewLens(c.aspect).verticalHalfTan,points=[];
 for(const r of rows.slice(0,128)){const d=r.position.map((v,i)=>v-c.eye[i]),dot=q=>q.reduce((n,x,i)=>n+x*d[i],0),z=dot(forward);if(z<=0)continue;const x=b.left+(1+dot(right)/z/f/c.aspect)*b.width/2,y=b.top+(1-dot(up)/z/f)*b.height/2;if(!Number.isFinite(x)||!Number.isFinite(y)||x<12||x>innerWidth-12||y<Math.max(t.bottom,nightStripBottom())+12||y>Math.min(panel.top,innerHeight)-12)continue;points.push({slot:r.slot,birthTick:r.birthTick,energy:r.energy,x,y,...energyPalette(r.energy,max)});}
 energyViewReceipt={sampleTick:rosterSampleTick,maxEnergy:max,total:rows.length,shown:points.length,cap:128,points};
 const sig=JSON.stringify(points);if(sig!==energyKey){energyKey=sig;energyLayer.replaceChildren(...points.map(p=>{const e=document.createElementNS('http://www.w3.org/2000/svg','circle');e.setAttribute('cx',p.x);e.setAttribute('cy',p.y);e.setAttribute('r',String(4+5*p.ratio));e.setAttribute('fill',p.color);e.setAttribute('stroke','white');e.setAttribute('stroke-width','1');return e;}));}
 energyLayer.removeAttribute('hidden');
}
const energyLegendWords={
 en:{max:'Stored energy',low:'blue/small = lower',high:'red/large = higher',noHeat:'not temperature',sample:'sample'},
 de:{max:'Gespeicherte Energie',low:'blau/klein = weniger',high:'rot/groß = mehr',noHeat:'keine Temperatur',sample:'Messung'},
 th:{max:'พลังงานสะสม',low:'น้ำเงิน/เล็ก = ต่ำ',high:'แดง/ใหญ่ = สูง',noHeat:'ไม่ใช่อุณหภูมิ',sample:'ตัวอย่าง'}
};
function nightStripBottom(){const e=document.getElementById('lite-night-strip');return !e||e.hidden||getComputedStyle(e).display==='none'?0:e.getBoundingClientRect().bottom;}
function updateNightStrip(){
 const strip=document.getElementById('lite-night-strip'),q=document.getElementById('lite-night-quick'),s=document.getElementById('lite-night-effective'),legend=document.getElementById('lite-energy-legend'),w=nightWords[observeLang]||nightWords.en,l=energyLegendWords[observeLang]||energyLegendWords.en;
 strip.hidden=!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase);
 if(strip.hidden)return;
 const top=Math.ceil(document.getElementById('lite-toolbar').getBoundingClientRect().bottom)+3+'px';if(strip.style.top!==top)strip.style.top=top;
 q.setAttribute('aria-pressed',String(nightAidEnabled));q.textContent=w.toggle;s.textContent=w[nightEffective];
 legend.hidden=nightEffective!=='energy';if(!legend.hidden){const r=energyViewReceipt,next=l.max+' 0–'+(r.maxEnergy??'—')+' · '+l.low+' / '+l.high+' · '+l.noHeat+' · '+l.sample+' T'+(r.sampleTick??'—')+' · '+r.shown+'/'+r.total;if(legend.textContent!==next)legend.textContent=next;}
}
function quickNightToggle(){
 const day=currentLight(),night=day.enabled&&Number.isFinite(day.phase)&&(day.phase>=.77||day.phase<.23);
 return setNightView({mode:nightAidEnabled?'off':night?'auto':nightAutoMode,autoPalette:nightAutoMode});
}
function updateNightAid(day){
 if(!observeLite||mode!=='observe')return;
 nightEffective=effectiveNightView(nightViewMode,nightAutoMode,day);nightAidEnabled=nightEffective!=='off';
 const factor=nightDisplayFactor(nightAidEnabled,day.enabled?day.irradiance:NaN);
 nightAidReceipt={factor,tick:state.simTick,irradiance:day.enabled&&Number.isFinite(day.irradiance)?day.irradiance:null};
 const tone=factor===1?'':ensureNightTone(factor),mono='grayscale(1)',green='grayscale(1) sepia(1) hue-rotate(70deg) saturate(1.7)';
 const f=nightEffective==='green'?[tone,green].filter(Boolean).join(' '):nightEffective==='mono'||nightEffective==='energy'?[tone,mono].filter(Boolean).join(' '):nightEffective==='color'?tone:'';
 if(canvasEl.style.filter!==f)canvasEl.style.filter=f;
 const b=document.getElementById('lite-night-aid'),n=document.getElementById('lite-night-aid-note'),w=nightWords[observeLang]||nightWords.en;
 b.setAttribute('aria-pressed',String(nightAidEnabled));document.getElementById('lite-night-mode').value=nightViewMode;document.getElementById('lite-night-auto').value=nightAutoMode;
 updateNightStrip();renderEnergyView(lastSubmittedCamera);updateNightStrip();
 const label=w[nightEffective]+' · '+w.note+(nightEffective==='energy'?' · Emax '+(energyViewReceipt.maxEnergy??'—')+' · '+energyViewReceipt.shown+'/'+energyViewReceipt.total:'');
 if(n.textContent!==label)n.textContent=label;
}
function setNightView(command){
 if(!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase))throw Error('Night view unavailable');
 if(!command||typeof command!=='object'||Array.isArray(command)||Object.keys(command).sort().join(',')!=='autoPalette,mode'||!NIGHT_MODES.includes(command.mode)||!NIGHT_PALETTES.includes(command.autoPalette))throw TypeError('Invalid night view');
 nightViewMode=command.mode;nightAutoMode=command.autoPalette;updateNightAid(currentLight());return nightViewState();
}
function setNightVisibility(value){
 if(typeof value!=='boolean')throw TypeError('Expected boolean');
 setNightView({mode:value?'color':'off',autoPalette:nightAutoMode});return nightVisibilityState();
}
function setupNightAid(){
 if(!observeLite||mode!=='observe')return;
 const b=document.getElementById('lite-night-aid'),n=document.getElementById('lite-night-aid-note'),m=document.getElementById('lite-night-mode'),a=document.getElementById('lite-night-auto'),ml=document.getElementById('lite-night-mode-label'),al=document.getElementById('lite-night-auto-label'),w=nightWords[observeLang]||nightWords.en;
 for(const e of [b,n,m,a,ml,al])e.hidden=false;
 b.textContent=w.toggle;ml.textContent=w.mode;al.textContent=w.autoPalette;
 m.replaceChildren(...NIGHT_MODES.map(x=>new Option(w[x],x)));a.replaceChildren(...NIGHT_PALETTES.map(x=>new Option(w[x],x)));
 m.onchange=()=>setNightView({mode:m.value,autoPalette:a.value});a.onchange=()=>setNightView({mode:'auto',autoPalette:a.value});b.onclick=quickNightToggle;document.getElementById('lite-night-quick').onclick=quickNightToggle;document.getElementById('lite-night-strip').setAttribute('aria-label',w.toggle);
 document.getElementById('lite-controls-toggle').addEventListener('click',()=>{updateNightStrip();renderEnergyView(lastSubmittedCamera);updateNightStrip();});window.addEventListener('resize',()=>{updateNightStrip();renderEnergyView(lastSubmittedCamera);updateNightStrip();});
}
function refreshLiteDaylight(){`);
rep(' const day=currentLight();',' const day=currentLight();updateNightAid(day);');
rep(' setupLiteControls();setupFocusControls();refreshLiteDaylight();',' setupLiteControls();setupFocusControls();setupNightAid();refreshLiteDaylight();');
// R256_DELTA_BEGIN — follow-camera smoothing + WP-G hint; anchors are R241-output strings.
rep("lost:'Creature no longer observed',manual:'Manual view'","lost:'Creature no longer observed',manual:'Manual view',hint:'Selecting a creature moves the camera to follow it; drag to release.'");
rep("lost:'Tier nicht mehr beobachtet',manual:'Manuelle Ansicht'","lost:'Tier nicht mehr beobachtet',manual:'Manuelle Ansicht',hint:'Die Kamera folgt dem ausgewählten Tier; zum Lösen ziehen.'");
rep("lost:'ไม่พบตัวที่ติดตาม',manual:'มุมมองด้วยตนเอง'","lost:'ไม่พบตัวที่ติดตาม',manual:'มุมมองด้วยตนเอง',hint:'เลือกสิ่งมีชีวิตแล้วกล้องจะติดตามมัน ลากเพื่อปล่อย'");
rep('<output id="lite-focus-status" role="status" aria-live="polite"></output></section>','<output id="lite-focus-status" role="status" aria-live="polite"></output><p id="lite-focus-hint"></p></section>');
rep('#lite-focus-status{grid-column:1/-1;min-width:0;overflow-wrap:anywhere;font-size:12px}','#lite-focus-status{grid-column:1/-1;min-width:0;overflow-wrap:anywhere;font-size:12px}#lite-focus-hint{grid-column:1/-1;margin:0;font-size:12px}');
rep("document.getElementById('lite-focus-label').textContent=w.label;document.getElementById('lite-focus').setAttribute('aria-label',w.label);home.textContent=w.home;","document.getElementById('lite-focus-label').textContent=w.label;document.getElementById('lite-focus').setAttribute('aria-label',w.label);home.textContent=w.home;document.getElementById('lite-focus-hint').textContent=w.hint;");
rep('let focusTarget=null,focusReason="OVERVIEW",focusMarker={visible:false};','let focusTarget=null,focusReason="OVERVIEW",focusMarker={visible:false};\nlet followSmoothY=null,followRaf=0,followLastTs=0,followAcquired=false;');
rep("select.value=r.slot+':'+r.birthTick;syncLiteFocusCamera();renderLiteFocusStatus();","select.value=r.slot+':'+r.birthTick;syncLiteFocusCamera(true);renderLiteFocusStatus();");
rep('function clearLiteFocus(reason,home=false){\n const active=!!focusTarget;focusTarget=null;focusReason=reason;','function clearLiteFocus(reason,home=false){\n const active=!!focusTarget;focusTarget=null;focusReason=reason;followAcquired=false;followSmoothY=null;stopFollowSmoothing();');
rep('const base=focusTarget?.position?focusTarget.position[1]:state.guardianPeek?','const base=focusTarget?.position?(followSmoothY===null?focusTarget.position[1]:followSmoothY):state.guardianPeek?');
rep('function syncLiteFocusCamera(){if(!focusTarget)return;state.guardianPeek=false;state.camCenterX=focusTarget.position[0];state.camCenterZ=focusTarget.position[2];state.camPitch=.72;state.camDist=Math.max(3.5,state.arenaRadius*.70);updateCamera();}',String.raw`// R256_FOLLOW_POLICY_BEGIN
function followDeadZone(arenaRadius){return Math.max(.12,arenaRadius*.02);}
function followGoal(cx,cz,tx,tz,dead){const dx=tx-cx,dz=tz-cz,d=Math.hypot(dx,dz);if(!(d>dead))return[cx,cz];const k=(d-dead)/d;return[cx+dx*k,cz+dz*k];}
function followEase(dt){return 1-Math.exp(-Math.max(0,Math.min(dt,.1))/.35);}
function followStep(cx,cz,tx,tz,dead,dt){const g=followGoal(cx,cz,tx,tz,dead),k=followEase(dt);return[cx+(g[0]-cx)*k,cz+(g[1]-cz)*k];}
// R256_FOLLOW_POLICY_END
function stopFollowSmoothing(){if(followRaf)cancelAnimationFrame(followRaf);followRaf=0;followLastTs=0;}
function stepFollowCamera(ts){
 if(!focusTarget){followRaf=0;followLastTs=0;return;}
 if(!followLastTs){followLastTs=ts;followRaf=requestAnimationFrame(stepFollowCamera);return;}
 const dt=(ts-followLastTs)/1000;followLastTs=ts;
 const next=followStep(state.camCenterX,state.camCenterZ,focusTarget.position[0],focusTarget.position[2],followDeadZone(state.arenaRadius),dt),k=followEase(dt),prevY=followSmoothY===null?focusTarget.position[1]:followSmoothY,ny=prevY+(focusTarget.position[1]-prevY)*k;
 const moved=Math.hypot(next[0]-state.camCenterX,next[1]-state.camCenterZ)>.0005||Math.abs(ny-prevY)>.0005;
 if(moved){state.camCenterX=next[0];state.camCenterZ=next[1];followSmoothY=ny;updateCamera();followRaf=requestAnimationFrame(stepFollowCamera);}
 else{followRaf=0;followLastTs=0;}
}
function ensureFollowSmoothing(){if(focusTarget&&!followRaf)followRaf=requestAnimationFrame(stepFollowCamera);}
function syncLiteFocusCamera(acquire=false){
 if(!focusTarget)return;
 state.guardianPeek=false;
 if(acquire||!followAcquired){
  state.camCenterX=focusTarget.position[0];state.camCenterZ=focusTarget.position[2];
  state.camPitch=.72;state.camDist=Math.max(3.5,state.arenaRadius*.70);
  followSmoothY=focusTarget.position[1];followAcquired=true;updateCamera();
 }
 ensureFollowSmoothing();
}`);
// R256_DELTA_END


assert.equal((s.match(/0\.1\.0-rdte\.40/g)||[]).length,1);s=s.replace('0.1.0-rdte.40','0.1.0-rdte.56');await writeFile(arena+'index.html',s);
let sw=await readFile(arena+'sw.js','utf8');assert.equal(H(sw),'8632330d93a2fac633b5cb5df22c25108b011bfe3b93929d84c55f7ad5dd402d');await writeFile(arena+'sw.js',sw.replace('0.1.0-rdte.40','0.1.0-rdte.56'));
const m=JSON.parse(await readFile(root+'release.json','utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.40');Object.assign(m,{arenaVersion:'0.1.0-rdte.56',version:'0.2.0-rdte.256',qualification:'r256-follow-camera-smoothing-research-not-release',notes:'Smoothed follow camera: per-frame eased centre with dead zone, pitch and distance set on follow acquisition only, follow hint in EN/DE/TH; automatic night vision with quick toggle, persistent effective-mode/energy legend and sampled overlay; no simulation change. Exact R197 compute/render programs preserved. No release.'});await writeFile(root+'release.json',JSON.stringify(m,null,2)+'\n');
await mkdir('r256-evidence',{recursive:true});await writeFile('r256-evidence/patch.json',JSON.stringify({scope:'camera presentation only',before:H(original),after:H(s),version:m.version},null,2));
