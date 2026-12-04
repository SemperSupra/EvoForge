import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from '../stratified-arena-r91/fixtures.mjs';
import {column,inventory} from '../stratified-arena-r91/strata.mjs';
import {system,totals,act} from '../coupled-niche-r97/coupled.mjs';
import {exposure,applyExposure,settings} from './fields.mjs';
const base=example();
const field=(layers=base)=>({radius:10,height:3,datum:3,strength:.8,transition:.6,chargedIncident:100,uvIncident:100,strata:Object.fromEntries(layers.map(l=>[l.id,{chargedAttenuation:l.id.includes('water')?.8:l.matrix?.95:.1,uvAttenuation:l.matrix?1:l.id.includes('water')?.65:.2,localRadiation:0,toxicStress:0,thermalStress:0}]))});
const at=(r,y,f=field(),layers=base)=>exposure(layers,f,{radial:r,y});
const traits={size:4,dig:80,gasResp:70,waterResp:70,root:60};
const body=(id,layer,medium,energy=100)=>({id,energy,traits,parts:[{id:'body',layer,medium}]});
const habitat=()=>column(base.map(l=>l.id==='bedrock'?{...l,id:'basal-stratum',matrix:65,water:10,oxygenGas:12,oxygenWater:3,hardness:55,permeability:20,poreSize:10}:l));
test('charged exposure rises toward rim and upper envelope; UV unchanged by magnetic strength',()=>{
 const f=field(),a=at(0,3.5,f),b=at(9.8,3.5,f),c=at(0,5.9,f);
 assert.ok(b.dose.charged>a.dose.charged&&c.dose.charged>a.dose.charged);
 assert.equal(a.dose.uv,b.dose.uv);
 const weak=at(0,3.5,{...f,strength:0});assert.ok(weak.dose.charged>a.dose.charged);assert.equal(weak.dose.uv,a.dose.uv);
 assert.equal(at(10,3.5,{...f,strength:1}).shield,0);
});
test('shielding is distinct from visible opacity and attenuates incident dose through material',()=>{
 const f=field(),surface=at(0,2.5,f),deep=at(0,1,f);
 assert.ok(deep.dose.charged<surface.dose.charged&&deep.dose.uv<surface.dose.uv);
 const opaque=column(base.map(l=>({...l,opacity:100})));
 assert.deepEqual(at(0,1,f,opaque),deep);
 assert.equal(at(0,-4.01,f).status,'OUTSIDE_LAYER_GEOMETRY');assert.equal(at(0,6,f).dose,null);
});
test('independent basal heat, toxicity and local radiation can coexist with external shielding',()=>{
 const layers=habitat(),f=field(layers);
 f.strata['basal-stratum']={...f.strata['basal-stratum'],localRadiation:40,toxicStress:30,thermalStress:50};
 const low=at(0,-3.5,f,layers),high=at(0,5,f,layers);
 assert.equal(low.dose.localRadiation,40);assert.equal(low.dose.toxicity,30);assert.equal(low.dose.thermal,50);
 assert.equal(high.dose.localRadiation,0);assert.equal(high.dose.toxicity,0);
 const off={...f,chargedIncident:0,uvIncident:0};assert.equal(at(9.9,-3.5,off,layers).total,120);assert.equal(at(9.9,5,off,layers).total,0);
});
test('actual prior coupled occupancy and energy ledger; capped debit, no invented movement',()=>{
 const layers=habitat(),f=field(layers);f.strata['basal-stratum']={...f.strata['basal-stratum'],localRadiation:40,toxicStress:30,thermalStress:50};
 const s=system({width:2,depth:1,columns:[layers,layers],locals:[{organisms:[body('burrower','basal-stratum','burrow',3),body('swimmer','deep-water','liquid'),body('flyer','upper-air','gas')]},{organisms:[body('edge-flyer','upper-air','gas')]}]});
 const before=totals(s),raw=structuredClone(s);
 const a=applyExposure(s,f,[0,9.8]);assert.deepEqual(totals(a),before);assert.deepEqual(s,raw);
 const receipts=Object.fromEntries(a.receipt.exposures.map(x=>[x.actor,x]));
 assert.equal(receipts.burrower.debit,3);assert.equal(receipts.burrower.energyAfter,0);
 assert.ok(receipts['edge-flyer'].debit>=receipts.flyer.debit);
 assert.deepEqual(a.locals.flatMap(l=>l.organisms.map(o=>o.parts)),s.locals.flatMap(l=>l.organisms.map(o=>o.parts)));
 assert.deepEqual(a.columns,s.columns);
 const b=applyExposure(a,f,[0,9.8]);assert.ok(!b.receipt.exposures.some(r=>r.actor==='burrower'));assert.deepEqual(totals(b),before);
 console.log('REFERENCE_EXPOSURE '+JSON.stringify({scope:a.receipt.scope,receipts:a.receipt.exposures.map(({actor,demand,debit,energyAfter,parts})=>({actor,demand,debit,energyAfter,dose:parts[0].dose})),conserved:before}));
});
test('medium admission prevents arbitrary bottom access; input remains atomic',()=>{
 const s=system({width:1,depth:1,columns:[base],locals:[{organisms:[body('trapped','bedrock','burrow')]}]});
 const before=structuredClone(s);assert.throws(()=>applyExposure(s,field(),[0]),/not admitted/);assert.deepEqual(s,before);
 const surface=system({width:1,depth:1,columns:[base],locals:[{organisms:[body('digger','organic-soil','burrow')]}]});
 assert.throws(()=>act(surface,'digger','move',{part:'body',target:'bedrock',medium:'burrow'}),/nonadjacent|inaccessible/);
});
test('strict validation, independent hazard controls and no implicit all-layer defaults',()=>{
 const f=field();assert.throws(()=>settings({...f,strength:1.1},[base]));assert.throws(()=>settings({...f,chargedIncident:-1},[base]));assert.throws(()=>settings({...f,extra:true},[base]));
 const missing=structuredClone(f);delete missing.strata['bedrock'];assert.throws(()=>settings(missing,[base]));
 const negative=structuredClone(f);negative.strata['bedrock'].toxicStress=-1;assert.throws(()=>settings(negative,[base]));
 assert.throws(()=>at(-1,4));assert.throws(()=>at(0,NaN));
 const zero=field();zero.chargedIncident=zero.uvIncident=0;assert.equal(at(9.9,5,zero).total,0);
});
