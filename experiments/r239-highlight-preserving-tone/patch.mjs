// R239: highlight-preserving display-only treatment, R235 focus/clock and irradiance gain retained.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root='paired/r197/dist/',arena=root+'experiences/alife/',H=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(arena+'index.html','utf8');assert.equal(H(original),'c6fa4be9c2f6b1ff2eb0da8ecbecc8b3ba5663163d155ea204a9927b8188bf8e');
let s=original;function rep(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b);}
rep('let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;','let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;\nlet focusTarget=null,focusReason="OVERVIEW",focusMarker={visible:false};');
rep('</head>',String.raw`<style id="r227-focus">#lite-focus[hidden]{display:none!important}body.observe-lite #lite-focus{position:fixed;z-index:28;bottom:calc(6px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 12px));box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;padding:5px;background:#17232e;color:#f4f7fa;border:1px solid #87aabd;border-radius:8px;font:13px system-ui}body.observe-lite:has(#lite-docks:not([hidden])) #lite-focus{display:none!important}#lite-focus select,#lite-focus button{min-height:44px;min-width:0;max-width:100%;box-sizing:border-box;border:1px solid #87aabd;border-radius:6px;color:#f4f7fa;background:#263a49;font:13px system-ui;padding:4px}#lite-focus label{grid-column:1/-1}#lite-focus-status{grid-column:1/-1;min-width:0;overflow-wrap:anywhere;font-size:12px}#lite-focus :focus-visible{outline:2px solid #f3cf83;outline-offset:1px}#lite-focus-marker[hidden]{display:none!important}#lite-focus-marker{position:fixed;z-index:23;pointer-events:none;width:26px;height:26px;box-sizing:border-box;transform:translate(-50%,-50%);border:2px dashed #fff3ae;outline:1px solid #17232e;border-radius:50%;box-shadow:0 0 0 1px #17232e}#lite-focus-marker span{position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);color:white;background:#17232e;border:1px solid #87aabd;border-radius:4px;padding:3px 5px;font:12px system-ui;white-space:nowrap}body.observe-lite:has(#lite-docks:not([hidden])) #lite-focus-marker{display:none!important}</style></head>`);
rep('<nav id="experience-toolbar"', '<div id="lite-focus-marker" hidden aria-hidden="true"><span></span></div><section id="lite-focus" hidden aria-label="Creature focus"><label for="lite-focus-select" id="lite-focus-label">Creature focus</label><select id="lite-focus-select"></select><button id="lite-focus-home" type="button">Overview</button><output id="lite-focus-status" role="status" aria-live="polite"></output></section><nav id="experience-toolbar"');
rep(' creatureRoster=rows;\n updateGuildCards();',' creatureRoster=rows;\n updateLiteFocus(rows,sampleTick);\n updateGuildCards();');
rep('function resetWorldControls(){creatureRoster=[];','function resetWorldControls(){clearLiteFocus("RESET",true);creatureRoster=[];');
rep('  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getCreatureFocus: () => focusState(),\n  setCreatureFocus: command => selectLiteFocus(command),');
rep('const base=state.guardianPeek?', 'const base=focusTarget?.position?focusTarget.position[1]:state.guardianPeek?');
rep('set lastSubmittedCamera(value){lastSubmittedCamera=value}', 'set lastSubmittedCamera(value){lastSubmittedCamera=value;renderFocusMarker(value)}');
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
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<Math.max(b.left,0)+14||x>Math.min(b.right,innerWidth)-14||y<Math.max(t.bottom,b.top,0)+34||y>Math.min(panel.top,b.bottom,innerHeight)-14)return hide();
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
rep('let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;','let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;\nlet nightAidEnabled=false,nightAidReceipt={factor:1,tick:null,irradiance:null};');
rep('  if(observeLite)refreshLite();','  if(observeLite){refreshLite();refreshLiteDaylight();}');
rep('<div id="lite-guild-legend"','<button id="lite-night-aid" type="button" aria-pressed="false" aria-describedby="lite-night-aid-note" hidden>Night visibility</button><span id="lite-night-aid-note" hidden></span><div id="lite-guild-legend"');
rep('</head>', '<style id="r231-night-aid">#lite-night-aid[hidden],#lite-night-aid-note[hidden]{display:none!important}#lite-night-aid{box-sizing:border-box;min-height:44px;width:100%;margin:4px 0;font:13px system-ui;white-space:normal;overflow-wrap:anywhere}#lite-night-aid-note{display:block;color:inherit;font:12px/1.4 system-ui;overflow-wrap:anywhere}</style></head>');
rep('  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getNightVisibility: () => nightVisibilityState(),\n  setNightVisibility: value => setNightVisibility(value),');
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
function updateNightAid(day){
 if(!observeLite||mode!=='observe')return;
 const factor=nightDisplayFactor(nightAidEnabled,day.enabled?day.irradiance:NaN);
 nightAidReceipt={factor,tick:state.simTick,irradiance:day.enabled&&Number.isFinite(day.irradiance)?day.irradiance:null};
 const f=factor===1?'':ensureNightTone(factor);if(canvasEl.style.filter!==f)canvasEl.style.filter=f;
 const b=document.getElementById('lite-night-aid');b.setAttribute('aria-pressed',String(nightAidEnabled));
}
function setNightVisibility(value){
 if(!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase))throw Error('Night visibility unavailable');
 if(typeof value!=='boolean')throw TypeError('Expected boolean');
 nightAidEnabled=value;updateNightAid(currentLight());return nightVisibilityState();
}
function setupNightAid(){
 if(!observeLite||mode!=='observe')return;
 const b=document.getElementById('lite-night-aid'),n=document.getElementById('lite-night-aid-note');
 const words=({en:['Night visibility','Display aid only; simulated light is unchanged.'],de:['Nachtsicht','Nur Anzeigehilfe; simuliertes Licht bleibt unverändert.'],th:['การมองเห็นกลางคืน','ช่วยการแสดงผลเท่านั้น ไม่เปลี่ยนแสงในแบบจำลอง']})[observeLang];
 b.hidden=false;n.hidden=false;b.textContent=words[0];n.textContent=words[1];b.onclick=()=>setNightVisibility(!nightAidEnabled);
}
function refreshLiteDaylight(){`);
rep(' const day=currentLight();',' const day=currentLight();updateNightAid(day);');
rep(' setupLiteControls();setupFocusControls();refreshLiteDaylight();',' setupLiteControls();setupFocusControls();setupNightAid();refreshLiteDaylight();');

assert.equal((s.match(/0\.1\.0-rdte\.40/g)||[]).length,1);s=s.replace('0.1.0-rdte.40','0.1.0-rdte.53');await writeFile(arena+'index.html',s);
let sw=await readFile(arena+'sw.js','utf8');assert.equal(H(sw),'8632330d93a2fac633b5cb5df22c25108b011bfe3b93929d84c55f7ad5dd402d');await writeFile(arena+'sw.js',sw.replace('0.1.0-rdte.40','0.1.0-rdte.53'));
const m=JSON.parse(await readFile(root+'release.json','utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.40');Object.assign(m,{arenaVersion:'0.1.0-rdte.53',version:'0.2.0-rdte.239',qualification:'r239-highlight-preserving-tone-research-not-release',notes:'Optional sampled creature focus, sampled marker, night-only highlight-preserving tone curve capped at 1.28, and paused clock refresh. Exact R197 compute/render programs preserved. No release.'});await writeFile(root+'release.json',JSON.stringify(m,null,2)+'\n');
await mkdir('r239-evidence',{recursive:true});await writeFile('r239-evidence/patch.json',JSON.stringify({scope:'presentation only',before:H(original),after:H(s),version:m.version},null,2));
