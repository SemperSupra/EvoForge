// R146 preregistered WORLD experiments. Designs are hypotheses, not results.
// All regimes use reviewed R124 world knob constraints; no novel engine source.
import {CONTRACT,packageSelection} from './contract.mjs';
import {worlds} from '../ecosystem-meta-r124/scenes.mjs';
const world=name=>worlds.find(x=>x.id===name);
const trials=[
 {id:'water-edge-foraging',world:'coastal',community:'aquatic',flora:'flora-lean',
  metric:'shoreline-zone-visit-fraction',direction:'increase',control:'temperate',
  reason:'Wet-dry ecotone may favor habitat switching versus uniform inland habitat'},
 {id:'arid-survival',world:'desert',community:'land',flora:'flora-rich',
  metric:'descendants-per-founder-at-holdout',direction:'different',control:'temperate',
  reason:'Reduced water and regrowth may change survivorship and exploration'},
 {id:'cold-resource-stress',world:'cold',community:'land',flora:'flora-rich',
  metric:'resource-intake-per-active-tick',direction:'decrease',control:'temperate',
  reason:'Low ambient temperature and regrowth may constrain survival'},
 {id:'humid-foraging',world:'tropical',community:'balanced',flora:'flora-rich',
  metric:'feeding-encounter-frequency',direction:'increase',control:'temperate',
  reason:'Elevated plant resources may shift encounter and travel patterns'},
 {id:'consumer-pressure',world:'temperate',community:'predator-heavy',flora:'flora-lean',
  metric:'surviving-founder-lineages',direction:'decrease',control:'temperate',
  reason:'Predator composition may change extinction/lineage survival versus balanced controls'}
];
export const PRE_REGISTERED=Object.freeze(trials.map(x=>Object.freeze({...x})));
const SEEDS=[42,314159,271828,8675309,123456789];
export const CONTROL_COMPOSITION='balanced';
export function experimentalWorlds(){
 const result=[];
 for(const t of trials){
  const w=world(t.world),control=world(t.control);
  for(const seed of SEEDS){
   const change=packageSelection({
    schema:CONTRACT.schema,engine:CONTRACT.engine,kind:'world',id:t.id+'-trial-'+seed,
    habitat:t.world,community:t.community,floraResource:t.flora,seed,knobs:{...w.knobs},
    hypothesis:{id:t.id,metric:t.metric,direction:t.direction,controlWorldId:t.id+'-control-'+seed,status:'unproven'}
   });
   const baseline=packageSelection({
    schema:CONTRACT.schema,engine:CONTRACT.engine,kind:'world',id:t.id+'-control-'+seed,
    habitat:t.control,community:CONTROL_COMPOSITION,floraResource:t.flora,seed,knobs:{...control.knobs},
    hypothesis:{id:t.id+'-control',metric:t.metric,direction:'different',controlWorldId:t.id+'-control-'+seed,status:'unproven'}
   });
   result.push({caseId:t.id,seed,trial:change,control:baseline,reason:t.reason});
  }
 }
 return result;
}
export function experimentProtocol(){
 return {
  status:'DESIGNED_UNTESTED',
  claim:'none - measured emergent behavior must be earned from headless Arena and matched controls',
  independentCases:trials.length,
  matchedSeedPairs:trials.length*SEEDS.length,
  screenSeeds:SEEDS.slice(0,2),
  untouchedHoldoutSeeds:SEEDS.slice(2),
  baselineFounderBudget:16,
  preregistration:'negative controls, paired seed, equal tick/energy budget, no injected target behavior',
  capabilityRequirements:['true trait heredity and mutation','ecological feedback','tracked births/deaths and lineage IDs','organism/environment adaptation endpoint'],
  excludedFromCurrentProof:['No current genuine evolvable plant DNA','No Arena injections of independent fauna genomes','No observed emergent behavior from this fixture suite']
 };
}
