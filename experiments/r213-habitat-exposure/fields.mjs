// R213: extend existing R91/R97 reference, not the live Arena.
// All dose, coefficients and energy are normalized model units, not radiation
// dosimetry, pressure, chemistry or calibrated heat transfer. Geometry/phase
// access, environmental exposure and metabolic cost remain independent.
import assert from 'node:assert/strict';
import {column,locate,volume,gasSpace,access} from '../stratified-arena-r91/strata.mjs';
import {system,totals} from '../coupled-niche-r97/coupled.mjs';
const number=(x,lo,hi,name)=>{if(!Number.isFinite(x)||x<lo||x>hi)throw RangeError(name);return x;};
const integer=(x,lo,hi,name)=>{number(x,lo,hi,name);if(!Number.isSafeInteger(x))throw RangeError(name);return x;};
const exact=(v,keys,name)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw TypeError(name);};
const ramp=(x,a,b)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
export function settings(raw,layers){
 exact(raw,['radius','height','datum','strength','transition','chargedIncident','uvIncident','strata'],'settings');
 const v={radius:number(raw.radius,0.1,1000,'radius'),height:number(raw.height,0.1,1000,'height'),datum:number(raw.datum,-1000,1000,'datum'),strength:number(raw.strength,0,1,'strength'),transition:number(raw.transition,.05,.95,'transition'),chargedIncident:integer(raw.chargedIncident,0,100,'charged incident'),uvIncident:integer(raw.uvIncident,0,100,'UV incident'),strata:{}};
 const ids=new Set(layers.flat().map(l=>l.id));exact(raw.strata,[...ids],'stratum ids');
 for(const id of ids){
  const x=raw.strata[id];if(!x)throw Error('missing explicit stratum '+id);
  exact(x,['chargedAttenuation','uvAttenuation','localRadiation','toxicStress','thermalStress'],'stratum fields');
  v.strata[id]={chargedAttenuation:number(x.chargedAttenuation,0,1,'charged attenuation'),uvAttenuation:number(x.uvAttenuation,0,1,'UV attenuation'),localRadiation:integer(x.localRadiation,0,100,'local radiation'),toxicStress:integer(x.toxicStress,0,100,'toxicity stress'),thermalStress:integer(x.thermalStress,0,100,'thermal stress')};
 }
 return v;
}
// Analytic spatial transmission envelope, not magnetic field lines or forces.
// No UV attenuation from the magnetosphere; no treatment of decorative floor
// as habitat. Column/material attenuation is independent of visible opacity.
export function exposure(rawColumn,rawSettings,{radial,y}){
 const layers=column(rawColumn),v=settings(rawSettings,[layers]);
 number(radial,0,1e6,'radial');number(y,-1000,1000,'height coordinate');
 const local=locate(layers,y);
 if(!local)return {status:'OUTSIDE_LAYER_GEOMETRY',layer:null,dose:null};
 const q=Math.hypot(radial/v.radius,Math.max(0,y-v.datum)/v.height);
 const shield=v.strength*(1-ramp(q,v.transition,1));
 let chargedTransmission=1,uvTransmission=1;
 for(const l of layers){
  if(l.top<=y)continue;
  const fraction=Math.min(1,(l.top-y)/(l.top-l.bottom)),a=v.strata[l.id];
  chargedTransmission*=1-a.chargedAttenuation*fraction;
  uvTransmission*=1-a.uvAttenuation*fraction;
 }
 const a=v.strata[local.id],charged=v.chargedIncident*(1-shield)*chargedTransmission,uv=v.uvIncident*uvTransmission;
 const dose={charged,uv,localRadiation:a.localRadiation,toxicity:a.toxicStress,thermal:a.thermalStress};
 return {status:'OK',layer:local.id,normalizedEnvelopeDistance:q,shield,chargedTransmission,uvTransmission,dose,total:Object.values(dose).reduce((s,x)=>s+x,0),environment:{solidFraction:local.matrix/volume(local),waterFraction:local.water/volume(local),gasFraction:gasSpace(local)/volume(local),oxygenGas:gasSpace(local)?local.oxygenGas/gasSpace(local):null,oxygenWater:local.water?local.oxygenWater/local.water:null}};
}
// Separate illustrative energy repair/stress debit; not a new physics solver,
// mortality, radiation mutation mechanism or evolved tolerance model. One
// body-averaged debit per tick, never count a multi-part creature N times.
// Existing R97 access remains authoritative. No automatic movement or creation.
export function applyExposure(input,rawSettings,radials){
 const s=system(input),before=totals(s),v=settings(rawSettings,s.columns);
 if(!Array.isArray(radials)||radials.length!==s.columns.length)throw Error('column radial map');
 radials.forEach(r=>number(r,0,1e6,'radial'));
 const receipts=[];
 for(let i=0;i<s.locals.length;i++)for(const o of s.locals[i].organisms){
  if(o.energy===0)continue;
  const layers=s.columns[i],localFields={...v,strata:Object.fromEntries(layers.map(l=>[l.id,v.strata[l.id]]))};
  const parts=o.parts.map(p=>{
   const l=layers.find(l=>l.id===p.layer);
   const admissible=access(l,o.traits,p.medium).allowed&&(p.medium!=='burrow'||l.poreSize>=o.traits.size);
   if(!admissible)throw Error('occupied medium not admitted: '+o.id+'/'+p.id);
   return {id:p.id,medium:p.medium,...exposure(layers,localFields,{radial:radials[i],y:(l.bottom+l.top)/2})};
  });
  const demand=Math.ceil(parts.reduce((n,p)=>n+p.total,0)/parts.length/10);
  const debit=Math.min(o.energy,demand);
  o.energy-=debit;s.locals[i].heatSpent+=debit;
  receipts.push({actor:o.id,column:i,parts,demand,debit,energyAfter:o.energy,scope:'normalized illustrative repair/stress budget'});
 }
 const out=system(s),after=totals(out);assert.deepEqual(after,before);
 return {...out,receipt:{scope:'reference only',exposures:receipts,totals:after}};
}
