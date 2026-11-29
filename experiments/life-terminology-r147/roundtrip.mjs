// R147 lossless observational export + safe proposed reinsertion of one existing
// source-grounded fauna genotype. Does not perform live WASM/GL mutation.
// Individual runtime snapshots are not new organism types or executables.
import {CONTRACT,packageSelection,digestPack,verifyPack,negotiate} from '../modular-evolution-r146/contract.mjs';
const allowed=(o,keys,kind)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))throw Error('Invalid '+kind);};
const int=(v,k,lo,hi)=>{if(!Number.isSafeInteger(v)||v<lo||v>hi)throw Error('Invalid '+k);return v;};
const finite=(v,k)=>{if(typeof v!=='number'||!Number.isFinite(v))throw Error('Invalid '+k);return v;};
export function exportIndividual({world,individual,genome,definition}){
 allowed(world,['id','epoch','tick','seed'],'world snapshot');
 allowed(individual,['slot','species','lineage','birthTick','generation','energy','alive'],'individual snapshot');
 allowed(genome,['affinity','diet','traits','physio'],'genotype snapshot');
 allowed(definition,['id','slot','nodes'],'reviewed definition');
 if(typeof world.id!=='string'||world.id.length<1||world.id.length>80)throw Error('World id');
 int(world.epoch,'epoch',0,2147483647);int(world.tick,'tick',0,4294967295);
 int(world.seed,'seed',0,4294967295);
 int(individual.slot,'slot',0,511);int(individual.species,'species',0,5);
 int(individual.lineage,'lineage',0,4294967295);
 int(individual.birthTick,'birthTick',0,4294967295);
 int(individual.generation,'generation',0,4294967295);
 finite(individual.energy,'energy');
 if(individual.alive!==true||individual.energy<=0||world.tick<individual.birthTick)throw Error('Only living individuals can be extracted as active breeding candidates');
 if(individual.species!==definition.slot)throw Error('Unreviewed species slot mismatch');
 for(const x of ['affinity','diet','traits','physio']){
  if(!Array.isArray(genome[x])||genome[x].length!==4)throw Error('Invalid genotype descriptor '+x);
 }
 const pack=packageSelection({
  schema:CONTRACT.schema,engine:CONTRACT.engine,kind:'fauna',id:definition.id,
  genotype:{encoding:'archetype-r122-v1',slot:definition.slot,
   affinity:[...genome.affinity],diet:[...genome.diet],traits:[...genome.traits],physio:[...genome.physio]},
  appearance:{palette:'original',morphologyTier:'lite'},
  origin:{seed:world.seed,operator:'arena-observational-export',candidate:individual.slot,
   provenanceTag:'exported-from-'+world.id.slice(0,40)},
  constraints:{maxNodes:definition.nodes,minTier:'lite',capabilities:['arena-r122.fauna-archetype']}
 });
 return {schema:'evoforge.observation.v1',extraction:{worldId:world.id,epoch:world.epoch,tick:world.tick,
  identity:{slot:individual.slot,birthTick:individual.birthTick,lineage:individual.lineage,generation:individual.generation},
  energy:individual.energy,alive:true},package:pack,
  note:'Snapshot genotype and birth identity only; does not copy running state, acquired memories, learned culture, health, world resources or population slots'};
}
export async function offerForBreeding(observation){
 allowed(observation,['schema','extraction','package','note'],'observation envelope');
 if(observation.schema!=='evoforge.observation.v1')throw Error('Unsupported observation envelope');
 const p=observation.package;
 const sha=await digestPack(p);
 await verifyPack(p,sha);
 return {digestSha256:sha,package:p,editorStatus:'READ_ONLY_SOURCE_CANDIDATE',
  next:'Owner may propose mutations and compare on a genuine Arena evaluator; not yet executable in live Arena'};
}
export async function validateBreedingReturn({selectedPackage,expectedSha256,target,policy}){
 allowed(policy,['mode','source','expectedEpoch','expectedRevision'],'breeding return policy');
 if(policy.mode!=='propose'||policy.source!=='human-selective-breeding')throw Error('No direct reinsertion into running world');
 int(policy.expectedEpoch,'epoch',0,2147483647);
 int(policy.expectedRevision,'revision',0,4294967295);
 const payload=await verifyPack(selectedPackage,expectedSha256);
 if(payload.kind!=='fauna')throw Error('Only reviewed fauna admitted in reference contract');
 const admitted=negotiate(selectedPackage,target);
 return {schema:'evoforge.reinsert-proposal.v1',status:'NOT_APPLIED_ENGINE_ADAPTER_MISSING',
  proposal:{organismDigest:expectedSha256,engine:payload.engine,reviewedSpecies:payload.id,
   expectedEpoch:policy.expectedEpoch,expectedRevision:policy.expectedRevision,
   source:'human-selective-breeding',phenotypePreviewTier:admitted.render},
  safeguards:['fresh epoch/revision CAS required on actual world','new birth/identity required; never overwrite existing individual',
   'no raw executable code','equal resource/energy admission','verify original genotype and provenance hashes',
   'replay receipt and lineage parent link on actual engine','refuse unqualified high-tier neural capability on low-tier']};
}
