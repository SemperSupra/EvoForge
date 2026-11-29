// R147 selective high-tier extras. Distinguish graphics-only upgrades from
// biological/neural capabilities, which cannot silently disappear on lower tiers.
const KNOWN=Object.freeze({
 'visual.skeletal-skinning.v1':{kind:'presentation',minTier:'high',maxMsPerTick:2.0,canOmitWithoutChangingBiology:true},
 'visual.smooth-plant-morphology.v1':{kind:'presentation',minTier:'standard',maxMsPerTick:1.2,canOmitWithoutChangingBiology:true},
 'visual.fine-materials.v1':{kind:'presentation',minTier:'high',maxMsPerTick:1.0,canOmitWithoutChangingBiology:true},
 'biology.large-brain.v1':{kind:'biology',minTier:'high',maxMsPerTick:5.0,canOmitWithoutChangingBiology:false},
 'biology.growth-organs.v1':{kind:'biology',minTier:'high',maxMsPerTick:5.0,canOmitWithoutChangingBiology:false}
});
const levels=['lite','standard','high'];
export function extensions(){return structuredClone(KNOWN);}
export function negotiateExtensions({tier,request=[],available=[],authoritativeEngine='arena-r122',maxExtraMsPerTick=0}){
 if(!levels.includes(tier)||authoritativeEngine!=='arena-r122')throw Error('Unsupported tier or engine');
 if(!Number.isFinite(maxExtraMsPerTick)||maxExtraMsPerTick<0||maxExtraMsPerTick>25)throw Error('Invalid extension budget');
 if(!Array.isArray(request)||request.length>16||new Set(request).size!==request.length||
   !Array.isArray(available)||available.length>16)throw Error('Invalid extension catalog');
 const accepted=[],omitted=[],blocked=[];let cost=0;
 for(const id of request){
  const x=KNOWN[id];
  if(!x)throw Error('Unknown extension ID or untrusted WASM');
  const eligible=levels.indexOf(tier)>=levels.indexOf(x.minTier)&&available.includes(id)&&
      cost+x.maxMsPerTick<=maxExtraMsPerTick;
  if(eligible){accepted.push(id);cost+=x.maxMsPerTick;}
  else if(x.canOmitWithoutChangingBiology)omitted.push(id);
  else blocked.push(id);
 }
 return {schema:'evoforge.extensions.v1',tier,accepted,omitted,blocked,
  simulationAdmitted:blocked.length===0,estimatedBudgetMsPerTick:cost,
  codeLoading:'ONLY_SIGNED_BUILD_BUNDLED_MODULES_AFTER_CAPABILITY_ADMISSION',
  fidelityCaveat:blocked.length?'Biological fidelity unavailable; refuse/reschedule instead of silently substituting smaller brains or growth organs':'Visual-only omissions do not claim different biological outcomes',
  note:'Budget policy is a ceiling, not actual measured runtime performance'};
}
