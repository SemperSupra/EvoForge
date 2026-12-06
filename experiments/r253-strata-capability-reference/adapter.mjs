// R253: actual historical R92 modeled column lattice. Normalized units, not Arena integration.
import {world,at,totals} from '../strata-spatial-r92/world.mjs';
import {volume} from '../stratified-arena-r91/strata.mjs';
import {resolveObservationCapabilities} from '../r252-observation-capability-registry/policy.mjs';
import {createHash} from 'node:crypto';
const H=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const keyOf=(w,surfaceY)=>H({schema:'evoforge.strata-reference.v1',surfaceY,w});
const provider={cutaway:{status:'diagnostic-qualified',schema:'evoforge.strata-depth-inspection.v1',qualification:'R253-reference-candidate',backends:['cpu-reference'],profiles:['strata-reference']}};
function derive(input,surfaceY){
 const w=world(input.width,input.depth,input.columns);if(!Number.isFinite(surfaceY))throw TypeError('Invalid surface elevation');
 const fields=[];const below=w.columns.map(c=>c.filter(l=>l.bottom<surfaceY&&l.matrix>0));
 if(below.some(c=>c.length))fields.push('volumetric-terrain');
 const material=l=>[l.matrix/volume(l),l.water/volume(l),l.hardness,l.permeability];
 if(w.columns.some(c=>c.some((l,i)=>i>0&&l.bottom<=surfaceY&&c[i-1].matrix>0&&JSON.stringify(material(l))!==JSON.stringify(material(c[i-1])))))fields.push('material-interfaces');
 return {w,snapshot:resolveObservationCapabilities({ready:true,backend:'cpu-reference',profile:'strata-reference',key:keyOf(w,surfaceY),fields},provider)};
}
export function getReferenceCapabilities(input,surfaceY){return derive(input,surfaceY).snapshot;}
export function inspectDepth(input,surfaceY,command){
 const {w,snapshot}=derive(input,surfaceY),deny=reason=>({accepted:false,reason,contextKey:snapshot.context.key});
 if(!command||typeof command!=='object'||Array.isArray(command)||Object.keys(command).sort().join(',')!=='contextKey,x,y,z')return deny('INVALID_COMMAND');
 if(command.contextKey!==snapshot.context.key)return deny('STALE_CONTEXT');
 if(!snapshot.instruments.find(x=>x.id==='cutaway').available)return deny('MISSING_WORLD_CAPABILITY');
 const {x,y,z}=command;if(!Number.isInteger(x)||!Number.isInteger(z)||x<0||x>=w.width||z<0||z>=w.depth||!Number.isFinite(y)||y>=surfaceY)return deny('OUTSIDE_SUBSURFACE');
 const state=at(w,x,z,y);if(!state)return deny('OUTSIDE_MODELED_DEPTH');
 return {accepted:true,reason:'AVAILABLE',schema:'evoforge.strata-depth-inspection.v1',kind:'direct-state',contextKey:snapshot.context.key,depth:surfaceY-y,state,inventory:totals(w.columns),scope:'R92 normalized reference, not radar inference or actual Arena'};
}
