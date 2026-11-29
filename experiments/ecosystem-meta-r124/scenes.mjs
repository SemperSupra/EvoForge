// Frozen design for the initial screening campaign. Configuration is not a
// biological claim, and the two flora profiles share one legacy resource plane.
export const version='r124-screen-v1';
export const worlds=Object.freeze([
 {id:'temperate',knobs:{ambientTemp:22,waterLevel:-.15,waterVisc:.22,airWind:.30,floraRegrow:.52}},
 {id:'desert',knobs:{ambientTemp:40,waterLevel:-1.15,waterVisc:.08,airWind:.65,floraRegrow:.12}},
 {id:'tropical',knobs:{ambientTemp:30,waterLevel:.55,waterVisc:.25,airWind:.35,floraRegrow:1.10}},
 {id:'coastal',knobs:{ambientTemp:19,waterLevel:1.4,waterVisc:.45,airWind:.10,floraRegrow:.65}},
 {id:'cold',knobs:{ambientTemp:2,waterLevel:-.15,waterVisc:.32,airWind:.45,floraRegrow:.16}}
]);
export const communities=Object.freeze([
 {id:'balanced',counts:[6,2,2,2,2,2]},
 {id:'producer-consumer',counts:[8,1,1,3,0,3]},
 {id:'aquatic',counts:[3,0,0,6,3,4]},
 {id:'land',counts:[8,3,3,1,0,1]},
 {id:'predator-heavy',counts:[0,6,5,0,5,0]}
]);
export const flora=Object.freeze([
 {id:'lean',initialDensity:300,model:'legacy-single-plane'},
 {id:'rich',initialDensity:850,model:'legacy-single-plane'}
]);
export const events=Object.freeze([
 {id:'calm',patch:null},
 {id:'drought',patch:{environment:{weather:{kind:'drought',strength:1,heading:0,durationTicks:120}}}},
 {id:'flood',patch:{environment:{weather:{kind:'flood',strength:1,heading:90,durationTicks:120}}}},
 {id:'eruption',patch:{environment:{toxicity:1,eruption:{strength:1,durationTicks:120}}},clear:{environment:{toxicity:0}}}
]);
export const design={version,geometry:0,radius:9.5,reservePolicy:'12 cyclic slots; absent species skipped',founders:16,screenSeeds:[42,314159],holdoutSeeds:[271828,8675309,123456789],screen:{ticks:420,challengeAfter:120,sampleEvery:15},holdout:{ticks:900,challengeAfter:300,sampleEvery:15}};
export function recipes(worldId){
 const w=worlds.find(x=>x.id===worldId);if(!w)throw Error('Unknown world');
 return communities.flatMap(c=>flora.map(f=>({id:[w.id,c.id,f.id].join('/'),world:w.id,composition:c.id,flora:f.id,counts:c.counts.slice(),initialDensity:f.initialDensity,knobs:{...w.knobs},geometry:design.geometry,radius:design.radius})));
}
export function cases(worldId,stage='screen',selected=null){
 const candidates=recipes(worldId).filter(r=>!selected||selected.includes(r.id));
 const seeds=stage==='holdout'?design.holdoutSeeds:design.screenSeeds, protocol=design[stage];if(!protocol)throw Error('Unknown stage');
 return candidates.flatMap(recipe=>seeds.flatMap(seed=>events.map(event=>({key:[stage,recipe.id,seed,event.id].join(':'),recipe,seed,event,protocol,stage}))));
}
