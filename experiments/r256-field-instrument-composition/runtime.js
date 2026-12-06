// Optional binocular-style camera presentation. This is a diagnostic candidate, not stereo or a new biological sensor.
let fieldInstrument={raised:false,aperture:'full',saved:null,contextKey:null};
const fieldWords={en:{raise:'Binoculars',lower:'Lower',aperture:'View frame',full:'Full window',single:'Single lens',dual:'Twin lens',zoomIn:'Zoom in',zoomOut:'Zoom out'},de:{raise:'Fernglas',lower:'Senken',aperture:'Sichtfeld',full:'Vollbild',single:'Einzellinse',dual:'Doppellinse',zoomIn:'Vergrößern',zoomOut:'Verkleinern'},th:{raise:'กล้องส่องทางไกล',lower:'ลดกล้อง',aperture:'กรอบภาพ',full:'เต็มหน้าต่าง',single:'เลนส์เดี่ยว',dual:'สองเลนส์',zoomIn:'ซูมเข้า',zoomOut:'ซูมออก'}};
function fieldCamera(){return {camYaw:state.camYaw,camPitch:state.camPitch,camDist:state.camDist,camCenterX:state.camCenterX,camCenterZ:state.camCenterZ,guardianPeek:state.guardianPeek,camMode:state.camMode};}
function fieldInstrumentState(){const caps=observationSnapshot();return structuredClone({schema:'evoforge.field-instrument.v1',candidate:true,available:caps.instruments.some(x=>x.id==='magnification'&&x.available),raised:fieldInstrument.raised,aperture:fieldInstrument.aperture,contextKey:caps.context.key,camera:fieldCamera(),view:nightViewState(),scope:'camera and display only, optional monocular/twin-aperture frame; no stereo simulation'});}
function renderFieldFrame(){
 const svg=document.getElementById('field-mask'),buttons=document.getElementById('field-controls'),toggle=document.getElementById('field-toggle'),w=fieldWords[observeLang]||fieldWords.en;
 if(!svg||!buttons||!toggle)return;
 const active=fieldInstrument.raised&&observeLite&&mode==='observe'&&['running','paused'].includes(experience.phase);
 toggle.textContent=active?w.lower:w.raise;toggle.setAttribute('aria-pressed',String(active));buttons.hidden=!active;document.getElementById('field-aperture').value=fieldInstrument.aperture;
 const blocked=!document.getElementById('lite-docks').hidden;
 const hidden=!active||blocked||fieldInstrument.aperture==='full';
 svg.toggleAttribute('hidden',hidden);if(hidden)return;
 const top=nightStripBottom()+3,focus=document.getElementById('lite-focus'),bottom=focus.hidden?innerHeight-8:focus.getBoundingClientRect().top-4,width=innerWidth,height=Math.max(0,bottom-top);
 if(height<70){svg.setAttribute('hidden','');return;}
 svg.style.top=top+'px';svg.style.height=height+'px';svg.setAttribute('viewBox','0 0 '+width+' '+height);
 const r=Math.max(1,Math.min(height*.47,width*(fieldInstrument.aperture==='dual'?.245:.47))),cy=height/2,cx=width/2;
 const circle=(x,y,r)=>'M '+(x-r)+' '+y+' a '+r+' '+r+' 0 1 0 '+(2*r)+' 0 a '+r+' '+r+' 0 1 0 '+(-2*r)+' 0 Z ';
 // Disjoint twin apertures avoid even-odd cancellation in an overlapping lens pair.
 const holes=fieldInstrument.aperture==='dual'?circle(cx-r-1,cy,r)+circle(cx+r+1,cy,r):circle(cx,cy,r);
 svg.firstElementChild.setAttribute('d','M0 0 H'+width+' V'+height+' H0 Z '+holes);
}
function lowerFieldInstrument(restore=true){
 if(!fieldInstrument.raised)return;
 const saved=fieldInstrument.saved;
 fieldInstrument={raised:false,aperture:fieldInstrument.aperture,saved:null,contextKey:null};
 if(restore&&saved){clearLiteFocus('MANUAL',false);Object.assign(state,saved.camera);cameraMode(saved.camera.camMode);nightViewMode=saved.mode;nightAutoMode=saved.autoPalette;updateNightAid(currentLight());updateCamera();}
 renderFieldFrame();
}
function setFieldInstrument(command){
 const caps=observationSnapshot(),deny=reason=>({accepted:false,reason,contextKey:caps.context.key});
 if(!command||typeof command!=='object'||Array.isArray(command)||Object.keys(command).sort().join(',')!=='action,aperture,contextKey'||!['raise','lower','aperture','zoom-in','zoom-out'].includes(command.action)||!['full','single','dual'].includes(command.aperture))return deny('INVALID_COMMAND');
 if(command.contextKey!==caps.context.key)return deny('STALE_CONTEXT');
 if(!caps.instruments.some(x=>x.id==='magnification'&&x.available))return deny('CONTEXT_NOT_READY');
 if(command.action==='raise'){
  if(!fieldInstrument.raised){fieldInstrument.saved={camera:fieldCamera(),mode:nightViewMode,autoPalette:nightAutoMode};fieldInstrument.contextKey=caps.context.key;fieldInstrument.raised=true;clearLiteFocus('MANUAL',false);state.guardianPeek=false;state.camPitch=Math.max(.35,state.camPitch);cameraMode('pan');state.camDist*=.55;updateCamera();}
  fieldInstrument.aperture=command.aperture;
 }else if(command.action==='lower')lowerFieldInstrument();
 else {if(!fieldInstrument.raised)return deny('INSTRUMENT_NOT_RAISED');if(command.action==='aperture')fieldInstrument.aperture=command.aperture;else{clearLiteFocus('MANUAL',false);state.camDist*=command.action==='zoom-in'?.82:1/.82;updateCamera();}}
 updateNightAid(currentLight());renderFieldFrame();return {accepted:true,reason:'AVAILABLE_CANDIDATE',state:fieldInstrumentState()};
}
function setupFieldInstrument(){
 const w=fieldWords[observeLang]||fieldWords.en,toggle=document.getElementById('field-toggle'),a=document.getElementById('field-aperture');
 document.getElementById('field-aperture-label').textContent=w.aperture;document.getElementById('field-in').textContent='+';document.getElementById('field-in').setAttribute('aria-label',w.zoomIn);document.getElementById('field-out').textContent='−';document.getElementById('field-out').setAttribute('aria-label',w.zoomOut);
 a.replaceChildren(...['full','single','dual'].map(id=>new Option(w[id],id)));
 const send=(action,aperture=fieldInstrument.aperture)=>setFieldInstrument({action,aperture,contextKey:observationSnapshot().context.key});
 toggle.onclick=()=>send(fieldInstrument.raised?'lower':'raise');a.onchange=()=>send('aperture',a.value);document.getElementById('field-in').onclick=()=>send('zoom-in');document.getElementById('field-out').onclick=()=>send('zoom-out');
 window.addEventListener('resize',renderFieldFrame);document.getElementById('lite-controls-toggle').addEventListener('click',renderFieldFrame);renderFieldFrame();
}
