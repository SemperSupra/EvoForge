// R252: capabilities require actual fields and a qualified provider, never a tier number.
export const INSTRUMENTS=Object.freeze([
 ['off','display-aid',['surface'],'optical','Unfiltered camera'],
 ['auto','display-aid',['surface','cycle'],'night','Automatic modeled cycle'],
 ['green','display-aid',['surface'],'night','Green display filter, not photon amplification'],
 ['mono','display-aid',['surface'],'night','Grayscale display filter'],
 ['color','display-aid',['surface'],'night','Bounded R239 tone mapping'],
 ['energy','direct-sampled-state',['surface','roster-energy','roster-position'],'energy','Stored energy, not temperature; maximum 128 projected markers'],
 ['magnification','camera',['surface','camera'],'optical','Existing camera bounds'],
 ['focus','camera',['surface','camera','roster-position','roster-identity'],'focus','Sampled living identity, not continuous body tracking'],
 ['binoculars','camera',['surface','camera'],'binoculars','Instrument composition not yet qualified'],
 ['thermal','inferred-sensor',['temperature-field','heat-dissipation'],'thermal','Qualified temperature sensor required'],
 ['gpr','inferred-sensor',['volumetric-terrain','material-interfaces'],'gpr','Modeled depth, attenuation and resolution'],
 ['subsurface-organisms','inferred-sensor',['volumetric-terrain','material-interfaces','subsurface-organisms'],'underground','Actual underground organisms required'],
 ['sar','inferred-sensor',['surface-backscatter','coherent-aperture'],'sar','Coherent aperture synthesis required'],
 ['sonar','inferred-sensor',['submerged-geometry','acoustic-propagation'],'sonar','Modeled medium and returns required'],
 ['cutaway','direct-state',['volumetric-terrain','material-interfaces'],'cutaway','Direct state, not inferred radar'],
 ['bio-light','inferred-sensor',['costed-light-emissions','light-propagation'],'bio-light','Actual emission and qualified sensing required'],
 ['spectroscopy','inferred-sensor',['material-composition','spectral-response'],'spectroscopy','Actual material response required']
].map(([id,kind,requires,provider,limits])=>Object.freeze({id,kind,requires:Object.freeze(requires),provider,limits})));
export function resolveObservationCapabilities(context,providers){
 const fields=new Set(context.fields),instruments=INSTRUMENTS.map(def=>{
 const missing=def.requires.filter(f=>!fields.has(f)),p=Object.hasOwn(providers,def.provider)?providers[def.provider]:null;
 const reason=!context.ready?'CONTEXT_NOT_READY':missing.length?'MISSING_WORLD_CAPABILITY':!p||p.status!=='diagnostic-qualified'?'PROVIDER_NOT_QUALIFIED':!p.backends.includes(context.backend)?'BACKEND_NOT_QUALIFIED':!p.profiles.includes(context.profile)?'PROFILE_NOT_QUALIFIED':'AVAILABLE';
 return {...def,available:reason==='AVAILABLE',reason,missing,qualification:reason==='AVAILABLE'?p.qualification:null,providerSchema:reason==='AVAILABLE'?p.schema:null};
 });
 return {schema:'evoforge.observation-capabilities.v1',context:{key:context.key,ready:context.ready,backend:context.backend,profile:context.profile,fields:[...fields].sort()},instruments};
}
export function admitObservationCommand(s,c){
 const deny=(reason,extra={})=>({accepted:false,reason,...extra});
 if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).sort().join(',')!=='autoPalette,contextKey,mode'||typeof c.mode!=='string'||typeof c.autoPalette!=='string'||typeof c.contextKey!=='string')return deny('INVALID_COMMAND');
 if(c.contextKey!==s.context.key)return deny('STALE_CONTEXT');
 const m=s.instruments.find(x=>x.id===c.mode);if(!m)return deny('UNKNOWN_MODE');
 if(!m.available)return deny(m.reason,{instrument:m.id,missing:m.missing});
 if(!['green','mono','color','energy'].includes(c.autoPalette))return deny('INVALID_PALETTE');
 const p=s.instruments.find(x=>x.id===c.autoPalette);if(!p.available)return deny(p.reason,{instrument:p.id,missing:p.missing});
 if(!['auto','off','green','mono','color','energy'].includes(c.mode))return deny('EXECUTOR_NOT_ADMITTED',{instrument:c.mode});
 return {accepted:true,reason:'AVAILABLE',mode:c.mode,autoPalette:c.autoPalette,contextKey:c.contextKey};
}
export function reconcileObservationSelection(s,selection){
 const available=id=>s.instruments.some(x=>x.id===id&&x.available);
 if(!s.context.ready)return {...selection,changed:false,reason:'CONTEXT_NOT_READY'};
 const autoPalette=available(selection.autoPalette)?selection.autoPalette:'green',mode=available(selection.mode)?selection.mode:'off';
 const changed=mode!==selection.mode||autoPalette!==selection.autoPalette;
 return {mode,autoPalette,changed,reason:changed?'CAPABILITY_LOST':'UNCHANGED'};
}
