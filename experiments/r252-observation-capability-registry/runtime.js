// Code-owned providers; no RPC accepts capability declarations from callers.
const observerProviders=Object.freeze(Object.fromEntries([
 ['optical','evoforge.surface-camera.v1','R241/R246'],
 ['night','evoforge.night-view.v1','R241/R246'],
 ['energy','evoforge.night-view.v1','R241/R246'],
 ['focus','evoforge.creature-focus.v1','R230/R237']
].map(([id,schema,qualification])=>[id,{schema,qualification,status:'diagnostic-qualified',backends:['cpu-wasm-webgl2','webgpu'],profiles:['observe-lite']}])));
// Document-local context key: not a cross-document session identifier.
let observationMenuKey='',lastObserverContext=null,observerInvalidation=null;
function observationSnapshot(){
 const profile=observeLite&&mode==='observe'?'observe-lite':'other',backend=graphics.activeBackend;
 const ready=profile==='observe-lite'&&['running','paused'].includes(experience.phase)&&!stopped&&['cpu-wasm-webgl2','webgpu'].includes(backend);
 const fields=[];
 if(ready){fields.push('surface','camera');const d=currentLight();if(typeof d.enabled==='boolean'&&(!d.enabled||Number.isFinite(d.phase)))fields.push('cycle');
 if(Number.isInteger(rosterSampleTick)&&rosterSampleTick>=0&&Array.isArray(creatureRoster)){
  if(creatureRoster.every(r=>Number.isFinite(r.energy)&&r.energy>=0))fields.push('roster-energy');
  if(creatureRoster.every(r=>Array.isArray(r.position)&&r.position.length===3&&r.position.every(Number.isFinite)))fields.push('roster-position');
  if(creatureRoster.every(r=>Number.isInteger(r.slot)&&Number.isInteger(r.birthTick)))fields.push('roster-identity');
 }}
 const key=JSON.stringify([profile,backend,resetEpoch,state.seed,state.arenaFamily,window.__ARENA_RPC__?.getSceneRecipe?.()?.starter??null]);
 return {...resolveObservationCapabilities({ready,profile,backend,key,fields},observerProviders),sampleTick:rosterSampleTick,scope:'document-scoped observation; diagnostic providers only',lastInvalidation:observerInvalidation};
}
function invalidateObservation(){
 if(energyLayer)energyLayer.setAttribute('hidden','');
 energyKey='';energyViewReceipt={sampleTick:null,maxEnergy:null,total:0,shown:0,points:[]};
 if(nightViewMode==='energy'||nightAutoMode==='energy'){observerInvalidation={reason:'WORLD_RESET',previous:{mode:nightViewMode,autoPalette:nightAutoMode}};nightViewMode='off';nightAutoMode='green';}
 lastObserverContext=null;
}
function refreshObservationMenus(snapshot){
 const m=document.getElementById('lite-night-mode'),a=document.getElementById('lite-night-auto'),w=nightWords[observeLang]||nightWords.en;
 const available=new Set(snapshot.instruments.filter(x=>x.available).map(x=>x.id));
 const modes=NIGHT_MODES.filter(id=>available.has(id)),palettes=NIGHT_PALETTES.filter(id=>available.has(id));
 const sig=JSON.stringify([observeLang,modes,palettes]);if(sig!==observationMenuKey){observationMenuKey=sig;m.replaceChildren(...modes.map(id=>new Option(w[id],id)));a.replaceChildren(...palettes.map(id=>new Option(w[id],id)));}
 m.disabled=!snapshot.context.ready;a.disabled=!snapshot.context.ready;m.value=nightViewMode;a.value=nightAutoMode;
}
function setObservationMode(command){
 const snapshot=observationSnapshot(),decision=admitObservationCommand(snapshot,command);
 if(!decision.accepted)return structuredClone({...decision,contextKey:snapshot.context.key});
 nightViewMode=decision.mode;nightAutoMode=decision.autoPalette;updateNightAid(currentLight());
 return {accepted:true,reason:'AVAILABLE',contextKey:snapshot.context.key,view:nightViewState()};
}
function reconcileObserverRuntime(){
 const snapshot=observationSnapshot(),previous=lastObserverContext;
 if(previous!==null&&previous!==snapshot.context.key){invalidateObservation();observerInvalidation={reason:'CONTEXT_CHANGED',previousContext:previous};}
 if(snapshot.context.ready){const next=reconcileObservationSelection(snapshot,{mode:nightViewMode,autoPalette:nightAutoMode});if(next.changed){observerInvalidation={reason:next.reason,previous:{mode:nightViewMode,autoPalette:nightAutoMode}};nightViewMode=next.mode;nightAutoMode=next.autoPalette;}}
 lastObserverContext=snapshot.context.key;refreshObservationMenus(snapshot);return snapshot;
}
