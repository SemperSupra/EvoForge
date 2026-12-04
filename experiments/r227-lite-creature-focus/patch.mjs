// R227 derived immutable R197 site, presentation only. No compute/render shader edits.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const root='paired/r197/dist/',arena=root+'experiences/alife/',H=b=>createHash('sha256').update(b).digest('hex');
const original=await readFile(arena+'index.html','utf8');assert.equal(H(original),'c6fa4be9c2f6b1ff2eb0da8ecbecc8b3ba5663163d155ea204a9927b8188bf8e');
let s=original;function rep(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b);}
rep('let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;','let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;\nlet focusTarget=null,focusReason="OVERVIEW";');
rep('</head>',String.raw`<style id="r227-focus">#lite-focus[hidden]{display:none!important}body.observe-lite #lite-focus{position:fixed;z-index:28;bottom:calc(6px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 12px));box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;padding:5px;background:#17232e;color:#f4f7fa;border:1px solid #87aabd;border-radius:8px;font:13px system-ui}body.observe-lite:has(#lite-docks:not([hidden])) #lite-focus{display:none!important}#lite-focus select,#lite-focus button{min-height:44px;min-width:0;max-width:100%;box-sizing:border-box;border:1px solid #87aabd;border-radius:6px;color:#f4f7fa;background:#263a49;font:13px system-ui;padding:4px}#lite-focus label{grid-column:1/-1}#lite-focus-status{grid-column:1/-1;min-width:0;overflow-wrap:anywhere;font-size:12px}#lite-focus :focus-visible{outline:2px solid #f3cf83;outline-offset:1px}</style></head>`);
rep('<nav id="experience-toolbar"', '<section id="lite-focus" hidden aria-label="Creature focus"><label for="lite-focus-select" id="lite-focus-label">Creature focus</label><select id="lite-focus-select"></select><button id="lite-focus-home" type="button">Overview</button><output id="lite-focus-status" role="status" aria-live="polite"></output></section><nav id="experience-toolbar"');
rep(' creatureRoster=rows;\n updateGuildCards();',' creatureRoster=rows;\n updateLiteFocus(rows,sampleTick);\n updateGuildCards();');
rep('function resetWorldControls(){creatureRoster=[];','function resetWorldControls(){clearLiteFocus("RESET",false);creatureRoster=[];');
rep('  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getCreatureFocus: () => focusState(),\n  setCreatureFocus: command => selectLiteFocus(command),');
rep('const base=state.guardianPeek?', 'const base=focusTarget?.position?focusTarget.position[1]:state.guardianPeek?');
rep('function setupLiteControls(){',String.raw`// Focus follows only admitted sampled incarnation identity. It is not a physics action.
const focusWords={en:{label:'Creature focus',home:'Overview',none:'Choose a creature',follow:'Following sampled creature',lost:'Creature no longer observed',manual:'Manual view',names:['Worm','Urchin','Centipede','Amoeba','Angler','Jelly']},de:{label:'Tierfokus',home:'Übersicht',none:'Tier auswählen',follow:'Beobachtetes Tier im Fokus',lost:'Tier nicht mehr beobachtet',manual:'Manuelle Ansicht',names:['Wurm','Seeigel','Hundertfüßer','Amöbe','Angler','Qualle']},th:{label:'ติดตามสิ่งมีชีวิต',home:'ภาพรวม',none:'เลือกสิ่งมีชีวิต',follow:'ติดตามตัวที่สังเกต',lost:'ไม่พบตัวที่ติดตาม',manual:'มุมมองด้วยตนเอง',names:['หนอน','เม่นทะเล','ตะขาบ','อะมีบา','ปลาตกเบ็ด','แมงกะพรุน']}};
function focusState(){return structuredClone({schema:'evoforge.creature-focus.v1',available:observeLite&&mode==='observe',epoch:resetEpoch,target:focusTarget,reason:focusReason,scope:'sampled camera only; no simulation action'});}
function clearLiteFocus(reason,home=false){
 const active=!!focusTarget;focusTarget=null;focusReason=reason;
 const select=document.getElementById('lite-focus-select');if(select)select.value='';
 if(active&&home)document.getElementById('cam-home').click();
 renderLiteFocusStatus();
}
function renderLiteFocusStatus(){const out=document.getElementById('lite-focus-status');if(!out)return;const w=focusWords[observeLang]||focusWords.en;const v=focusTarget?w.follow+' #'+focusTarget.slot+' / T'+focusTarget.birthTick:focusReason==='NOT_OBSERVED'?w.lost:focusReason==='MANUAL'?w.manual:w.home;if(out.textContent!==v)out.textContent=v;}
function syncLiteFocusCamera(){if(!focusTarget)return;state.guardianPeek=false;state.camCenterX=focusTarget.position[0];state.camCenterZ=focusTarget.position[2];state.camPitch=.72;state.camDist=Math.max(3.5,state.arenaRadius*.70);updateCamera();}
function selectLiteFocus(command){
 if(!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase))throw Error('Focus unavailable');
 if(command===null){clearLiteFocus('OVERVIEW',false);document.getElementById('cam-home').click();return focusState();}
 if(!command||typeof command!=='object'||Array.isArray(command)||Object.keys(command).sort().join(',')!=='birthTick,epoch,slot'||!Number.isInteger(command.epoch)||command.epoch!==resetEpoch||!Number.isInteger(command.slot)||!Number.isInteger(command.birthTick))throw Error('Invalid focus identity');
 const r=creatureRoster.find(x=>x.slot===command.slot&&x.birthTick===command.birthTick);
 if(!r||!r.position||!r.position.every(Number.isFinite)||r.fallState!==0)throw Error('Creature not observed');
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
 if(focusTarget){const r=eligible.find(r=>r.slot===focusTarget.slot&&r.birthTick===focusTarget.birthTick);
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
 for(const type of ['pointerdown','wheel','keydown'])canvasEl.addEventListener(type,release,true);
}
function setupLiteControls(){`);
rep(' setupLiteControls();refreshLiteDaylight();',' setupLiteControls();setupFocusControls();refreshLiteDaylight();');
assert.equal((s.match(/0\.1\.0-rdte\.40/g)||[]).length,1);s=s.replace('0.1.0-rdte.40','0.1.0-rdte.47');await writeFile(arena+'index.html',s);
let sw=await readFile(arena+'sw.js','utf8');assert.equal(H(sw),'8632330d93a2fac633b5cb5df22c25108b011bfe3b93929d84c55f7ad5dd402d');await writeFile(arena+'sw.js',sw.replace('0.1.0-rdte.40','0.1.0-rdte.47'));
const m=JSON.parse(await readFile(root+'release.json','utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.40');Object.assign(m,{arenaVersion:'0.1.0-rdte.47',version:'0.2.0-rdte.227',qualification:'r227-sampled-focus-research-not-release',notes:'Optional sampled creature focus only; exact R197 compute and rendering programs preserved. No release.'});await writeFile(root+'release.json',JSON.stringify(m,null,2)+'\n');
await mkdir('r227-evidence',{recursive:true});await writeFile('r227-evidence/patch.json',JSON.stringify({scope:'presentation only',before:H(original),after:H(s),version:m.version},null,2));
