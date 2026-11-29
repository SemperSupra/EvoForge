// R149 pure reference: age-dependent life history and resource-conserving births.
// The live R140 Arena still uses asexual single-parent energy splitting.
// This model is not an alternative Arena implementation and cannot claim
// validated offspring, natural mating, nursing or evolved parental care.
const finite=(n,k,min=0,max=1e6)=>{if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)throw Error('Invalid '+k);return n};
const integer=(n,k,min=0,max=0xffffffff)=>{finite(n,k,min,max);if(!Number.isSafeInteger(n))throw Error('Invalid integer '+k);return n};
const STAGES=['juvenile','adolescent','adult','elder'];
export const LIFE_STAGES=Object.freeze(STAGES);
export const REPRODUCTION=Object.freeze(['asexual','sexual','facultative','clonal']);
export function lifeStage(birthTick,now,life){
 integer(birthTick,'birthTick');integer(now,'tick');if(now<birthTick)throw Error('Negative age');
 const [j,a,e]=life.stages;
 [j,a,e].forEach((t,i)=>integer(t,'stage'+i,0,1000000));
 if(!(j<a&&a<e))throw Error('Unordered stages');
 const age=now-birthTick;
 return {age,stage:age<j?'juvenile':age<a?'adolescent':age<e?'adult':'elder',
   reproductivelyMature:age>=a,postReproductive:age>=life.fertilityEnd};
}
export function validateLifeHistory(v){
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Life history');
 const keys=['stages','fertilityStart','fertilityEnd','reproduction','clutch','offspringInvestment','careInvestment','careDuration','maintenancePerTick','courtshipCost','kinAvoidance','sexualCompatibility'];
 if(Object.keys(v).some(x=>!keys.includes(x)))throw Error('Unknown life history field');
 if(!Array.isArray(v.stages)||v.stages.length!==3)throw Error('Stage boundaries');
 const [j,a,e]=v.stages.map(x=>integer(x,'stage',1,1000000));
 if(!(j<a&&a<e))throw Error('Stage boundaries');
 integer(v.fertilityStart,'fertilityStart',a,e);
 integer(v.fertilityEnd,'fertilityEnd',v.fertilityStart,e+1000000);
 if(!REPRODUCTION.includes(v.reproduction))throw Error('Reproduction mode');
 integer(v.clutch,'clutch',1,16);
 finite(v.offspringInvestment,'offspringInvestment',1,100000);
 finite(v.careInvestment,'careInvestment',0,100000);
 integer(v.careDuration,'careDuration',0,100000);
 finite(v.maintenancePerTick,'maintenancePerTick',0,1000);
 finite(v.courtshipCost,'courtshipCost',0,10000);
 finite(v.kinAvoidance,'kinAvoidance',0,1);
 if(!['none','species','genotype'].includes(v.sexualCompatibility))throw Error('Invalid compatibility policy');
 if((v.reproduction==='sexual'||v.reproduction==='facultative')&&v.sexualCompatibility==='none')throw Error('Sexual mode requires compatibility guard');
 return structuredClone(v);
}
export function birthProposal({life,parent,now,partner=null,foodBudget=0,freeSlots=0,seed=0}){
 const l=validateLifeHistory(life);
 if(!parent||typeof parent!=='object')throw Error('Parent state');
 integer(now,'now');integer(seed,'seed');integer(parent.birthTick,'parent birth');
 finite(parent.energy,'parent energy');integer(freeSlots,'free slots',0,512);
 finite(foodBudget,'food budget',0,1000000);
 const age=now-parent.birthTick,phase=lifeStage(parent.birthTick,now,l);
 const ready=age>=l.fertilityStart&&age<=l.fertilityEnd;
 if(!ready||!freeSlots||parent.energy<=0)return {admitted:false,reason:'not-mature-or-capacity',births:0,energies:null};
 const requiresMate=l.reproduction==='sexual'||(l.reproduction==='facultative'&&partner!==null);
 if(requiresMate){
  if(!partner||partner.alive!==true||partner.species!==parent.species) return {admitted:false,reason:'mate-unavailable',births:0,energies:null};
  if(partner.birthTick>now||now-partner.birthTick<l.fertilityStart||now-partner.birthTick>l.fertilityEnd)return {admitted:false,reason:'mate-outside-fertile-window',births:0,energies:null};
  if(partner.lineage===parent.lineage&&l.kinAvoidance>=1)return {admitted:false,reason:'kin-avoidance',births:0,energies:null};
 }
 const mates=requiresMate?2:1,sourceEnergy=parent.energy+(requiresMate?finite(partner.energy,'partner energy'):0);
 const support=l.careInvestment+l.courtshipCost;
 const perChild=l.offspringInvestment;
 const births=Math.min(l.clutch,freeSlots,Math.floor(Math.max(0,sourceEnergy-support)/perChild));
 if(births<1)return {admitted:false,reason:'energy-insufficient',births:0,energies:null};
 const transferred=births*perChild,surplus=sourceEnergy-transferred-support;
 if(surplus<0)throw Error('Energy debit');
 // Explicit deterministic debit ledger; NO spontaneous energy generation.
 // Food budget is not silently credited. A resource exchange must do that.
 const debit1=parent.energy/sourceEnergy*(transferred+support);
 const debit2=requiresMate?partner.energy/sourceEnergy*(transferred+support):0;
 const receipt={inputEnergy:sourceEnergy,outputParentEnergy:parent.energy-debit1,
  outputPartnerEnergy:requiresMate?partner.energy-debit2:0,offspringEnergy:transferred,
  courtship:l.courtshipCost,care:l.careInvestment,energyLoss:support,
  foodBudgetUnspent:foodBudget};
 const conserved=receipt.outputParentEnergy+receipt.outputPartnerEnergy+receipt.offspringEnergy+receipt.energyLoss;
 if(Math.abs(conserved-sourceEnergy)>1e-7)throw Error('Energy conservation violated');
 return {admitted:true,births,mode:l.reproduction,geneticParents:mates,
  offspringGenomeMethod:requiresMate?'CROSSOVER_NOT_IMPLEMENTED':'CLONE_MUTATION_REFERENCE_ONLY',
  stage:phase.stage,energies:receipt,
  careState:l.careDuration>0?'proposed-not-simulated':'none',
  status:'MODEL_REFERENCE_ONLY_NOT_IN_ARENA'};
}
