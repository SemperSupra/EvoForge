import test from 'node:test';
import assert from 'node:assert/strict';
import {LIFE_STAGES,validateLifeHistory,lifeStage,birthProposal} from './lifecycle.mjs';
import {SIGNAL_CHANNELS,SIGNAL_INTENTS,transmit,receive,presentationDecision} from './signals.mjs';
const life={stages:[40,120,650],fertilityStart:130,fertilityEnd:520,
 reproduction:'asexual',clutch:2,offspringInvestment:120,careInvestment:40,
 careDuration:30,maintenancePerTick:.2,courtshipCost:0,kinAvoidance:1,sexualCompatibility:'none'};
let ledgerChecks=0,signalChecks=0;
test('juvenile-adolescent-adult-elder and reproductive interval',()=>{
 assert.deepEqual(LIFE_STAGES,['juvenile','adolescent','adult','elder']);
 const l=validateLifeHistory(life);
 for(const [tick,expected]of [[0,'juvenile'],[39,'juvenile'],[40,'adolescent'],[119,'adolescent'],[120,'adult'],[649,'adult'],[650,'elder']]){
  assert.equal(lifeStage(0,tick,l).stage,expected);
 }
 assert.equal(lifeStage(0,120,l).reproductivelyMature,true);
 assert.equal(lifeStage(0,521,l).postReproductive,true);
});
test('asexual and sexual fertility, kin guard, finite energy, clutch and capacity',()=>{
 const parent={birthTick:0,energy:500,species:0,lineage:12};
 const p=birthProposal({life,parent,now:140,freeSlots:6});
 assert.equal(p.admitted,true);assert.equal(p.births,2);
 assert.equal(p.geneticParents,1);
 assert.equal(p.offspringGenomeMethod,'CLONE_MUTATION_REFERENCE_ONLY');
 const e=p.energies;
 assert.ok(Math.abs(e.outputParentEnergy+e.offspringEnergy+e.energyLoss-e.inputEnergy)<1e-7);ledgerChecks++;
 const j=birthProposal({life,parent,now:100,freeSlots:6});
 assert.equal(j.admitted,false);
 const older=birthProposal({life,parent,now:600,freeSlots:6});
 assert.equal(older.admitted,false);
 const full=birthProposal({life,parent,now:150,freeSlots:0});
 assert.equal(full.admitted,false);
 const scarce=birthProposal({life,parent:{...parent,energy:100},now:150,freeSlots:2});
 assert.equal(scarce.admitted,false);
 const sexual={...life,reproduction:'sexual',sexualCompatibility:'species',clutch:3};
 const none=birthProposal({life:sexual,parent,now:150,freeSlots:4});
 assert.equal(none.reason,'mate-unavailable');
 const kin={alive:true,birthTick:0,energy:400,species:0,lineage:12};
 assert.equal(birthProposal({life:sexual,parent,partner:kin,now:150,freeSlots:4}).reason,'kin-avoidance');
 const mate={...kin,lineage:18};
 const paired=birthProposal({life:sexual,parent,partner:mate,now:150,freeSlots:4});
 assert.equal(paired.admitted,true);
 assert.equal(paired.geneticParents,2);
 assert.equal(paired.offspringGenomeMethod,'CROSSOVER_NOT_IMPLEMENTED');
 assert.ok(Math.abs(paired.energies.outputParentEnergy+paired.energies.outputPartnerEnergy+paired.energies.offspringEnergy+paired.energies.energyLoss-paired.energies.inputEnergy)<1e-7);ledgerChecks++;
});
test('signals cost energy; receivers sense media, darkness and distance',()=>{
 assert.deepEqual(SIGNAL_CHANNELS,['chemical','acoustic','visual','contact']);
 assert.equal(SIGNAL_INTENTS.length,7);
 const actor={id:'w2:9:7',alive:true,birthTick:2,species:0,lineage:7,energy:100};
 const rec={alive:true,senses:{chemical:1,acoustic:1,visual:1,contact:1}};
 for(const channel of SIGNAL_CHANNELS){
  const s=transmit({actor,tick:20,channel,intent:'fear-alarm',strength:1,range:4,sequence:3});
  assert.equal(s.admitted,true);
  assert.ok(s.cost>0&&s.remainingEnergy<100);
  assert.equal(s.ledger.senderDebit,s.ledger.ambientHeat);signalChecks++;
  const close=receive(s,{receiver:rec,distance:.2,light:1});
  assert.equal(close.observed,channel!=='contact'); // contact perceives only within .1
  const far=receive(s,{receiver:rec,distance:8,light:1});
  assert.equal(far.observed,false);
  signalChecks++;
 }
 const dark=transmit({actor,tick:20,channel:'visual',intent:'mate-attraction',range:5});
 assert.equal(receive(dark,{receiver:rec,distance:1,light:0}).observed,false);
 const soil=transmit({actor,tick:20,channel:'chemical',intent:'food-found',range:5});
 assert.equal(receive(soil,{receiver:rec,distance:1,medium:'soil'}).observed,true);
 assert.equal(transmit({actor:{...actor,energy:0},tick:20,channel:'acoustic',intent:'under-attack'}).admitted,false);
 assert.equal(presentationDecision(soil,{tier:'lite',enabled:true,voiceLimit:4}).renderAudio,false);
 const a=transmit({actor,tick:20,channel:'acoustic',intent:'mate-attraction',range:5});
 assert.equal(presentationDecision(a,{tier:'high',enabled:true,voiceLimit:2}).renderAudio,true);
 assert.equal(presentationDecision(a,{tier:'high',enabled:false,voiceLimit:2}).renderAudio,false);
});
test('negative API and budget controls',()=>{
 assert.throws(()=>validateLifeHistory({...life,stages:[100,20,650]}),/Unordered|Stage/);
 assert.throws(()=>validateLifeHistory({...life,reproduction:'magic'}),/Reproduction/);
 assert.throws(()=>validateLifeHistory({...life,neuralArchitecture:'untrusted-wasm'}),/Unknown/);
 assert.throws(()=>transmit({actor:{energy:100,alive:true,species:0,birthTick:0},tick:1,channel:'radio',intent:'fear-alarm'}),/Unsupported/);
 assert.throws(()=>transmit({actor:{energy:100,alive:true,species:0,birthTick:0},tick:1,channel:'acoustic',intent:'unknown'}),/Unsupported/);
});
test.after(()=>console.log('R149_REFERENCE '+JSON.stringify({scope:'not live Arena',lifeStages:LIFE_STAGES,
 reproductionModes:['asexual','sexual','facultative','clonal'],energyLedgerChecks:ledgerChecks,signalChecks,
 channelCount:SIGNAL_CHANNELS.length,intents:SIGNAL_INTENTS.length,limitations:[
 'no live Arena sexual crossover or stage transitions',
 'no real mating/parental defense or acoustic receiver simulation',
 'Web Audio currently sonifies population telemetry only, no expressive calls',
 'floral individual genetics does not yet exist',
 'no validated ecological emergence, device cost or release claim'
 ]})));
