// R149 multimodal signaling: message semantics exist in simulation before sound.
// This is deterministic model/policy research, not wired to R140 GPU/WASM.
const CHANNELS=Object.freeze(['chemical','acoustic','visual','contact']);
const INTENTS=Object.freeze(['mate-attraction','fear-alarm','under-attack','food-found','parent-offspring','territory','stage-transition']);
const COSTS=Object.freeze({chemical:.35,acoustic:1.2,visual:.6,contact:.2});
export const SIGNAL_CHANNELS=CHANNELS;
export const SIGNAL_INTENTS=INTENTS;
const valid=(x,label,lo=0,hi=1e8)=>{if(typeof x!=='number'||!Number.isFinite(x)||x<lo||x>hi)throw Error('Invalid '+label);return x};
export function transmit({actor,tick,channel,intent,strength=1,range=1,sequence=0}){
 if(!CHANNELS.includes(channel)||!INTENTS.includes(intent))throw Error('Unsupported channel/intent');
 if(!actor||typeof actor!=='object'||actor.alive!==true)throw Error('No living sender');
 valid(tick,'tick',0,4294967295);valid(strength,'strength',0,1);valid(range,'range',0,100);valid(sequence,'sequence',0,0xffffffff);
 valid(actor.energy,'energy',0,1e8);valid(actor.species,'species',0,5);
 if(tick<actor.birthTick)throw Error('Invalid sender age');
 const cost=COSTS[channel]*strength*(1+range*.05);
 if(actor.energy<cost)return {admitted:false,reason:'insufficient-energy',cost};
 return {admitted:true,schema:'evoforge.signal.v1',tick,sequence,
  sender:{id:actor.id,species:actor.species,lineage:actor.lineage,birthTick:actor.birthTick},
  channel,intent,range,strength,cost,remainingEnergy:actor.energy-cost,
  ledger:{senderDebit:cost,ambientHeat:cost},
  status:'REFERENCE_NOT_ENGINE_COUPLED'};
}
export function receive(signal,{receiver,distance=1,light=1,occlusion=0,medium='air',priorSignals=[]}){
 if(!signal||signal.admitted!==true||!CHANNELS.includes(signal.channel))throw Error('Invalid signal');
 if(!receiver||receiver.alive!==true)throw Error('No living receiver');
 valid(distance,'distance',0,100);valid(light,'light',0,1);valid(occlusion,'occlusion',0,1);
 if(!['air','water','soil'].includes(medium))throw Error('Unknown medium');
 if(!Array.isArray(priorSignals)||priorSignals.length>64)throw Error('Signal history bounds');
 let sensitivity=receiver.senses?.[signal.channel]??0;
 valid(sensitivity,'sensitivity',0,1);
 const rangeFalloff=Math.max(0,1-distance/Math.max(.001,signal.range));
 let attenuation=1-occlusion;
 if(signal.channel==='visual')attenuation*=light;
 if(signal.channel==='acoustic'&&medium==='soil')attenuation*=.25;
 if(signal.channel==='chemical')attenuation*=medium==='air'?.55:1;
 if(signal.channel==='contact'&&distance>.1)attenuation=0;
 const perceived=signal.strength*sensitivity*rangeFalloff*attenuation;
 return {observed:perceived>=.1,perceived,classification:signal.intent,
   responsePolicy:'NOT_IMPLEMENTED: agent must evolve a reaction, avoid predefined fear/mate success'};
}
export function presentationDecision(event,{tier,enabled=false,voiceLimit=0,reducedMotion=false}){
 if(!['lite','standard','high'].includes(tier))throw Error('Invalid tier');
 const spoken=enabled&&tier!=='lite'&&voiceLimit>0&&event?.channel==='acoustic';
 return {renderAudio:spoken,caption:event?.intent||'activity',
  showSignalIcon:event?.channel==='visual'&&tier!=='lite'&&!reducedMotion,
  simulationEmissionMustStillBeProcessed:true,
  scope:'presentation separate from authoritative simulated signal'};
}
