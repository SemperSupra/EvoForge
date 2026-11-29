// R146 four conceptual workspaces delivered as on-demand modules, not four
// copies of the Arena. The live Arena and its WASM remain independent.
const slices=Object.freeze({
 'arena':{tiers:['lite','standard','high'],budget:'existing Arena; never import evolvers on Observe start'},
 'creature-evolver':{tiers:['lite','standard','high'],budget:'small deterministic parameter search; authoritative Arena fitness not yet wired'},
 'flora-evolver':{tiers:['standard','high'],budget:'placeholder only until actual plant DNA, growth/reproduction and ecological API'},
 'world-editor':{tiers:['high'],budget:'higher-tier authoring; low-tier uses preset world selection'}
});
export function manifest(){return structuredClone(slices);}
export function admission(slice,tier){
 if(!Object.hasOwn(slices,slice)||!['lite','standard','high'].includes(tier))throw Error('Unknown slice or tier');
 const enabled=slices[slice].tiers.includes(tier);
 return Object.freeze({slice,tier,enabled,reason:enabled?'supported research surface':'not admitted for this tier'});
}
export async function loadSlice(slice,tier){
 const status=admission(slice,tier);
 if(!status.enabled)throw Error('Unavailable or deferred slice');
 // Static allowlisted imports. No eval, runtime URL, network package script,
 // automatic Arena loader or independent simulation implementation.
 if(slice==='creature-evolver')return {status,api:await import('./ea.mjs')};
 if(slice==='world-editor')return {status,api:await import('./world-experiments.mjs')};
 if(slice==='flora-evolver')return {status,api:{status:'NOT_IMPLEMENTED_NO_PLANT_GENOTYPE'}};
 if(slice==='arena')return {status,api:{status:'EXTERNAL_ARENA_SHARED_ENGINE_NOT_LOADED_BY_SELECTION_MODULE'}};
 throw Error('Unreachable slice');
}
