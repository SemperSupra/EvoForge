import {worlds,communities,flora,events,recipes} from '../ecosystem-meta-r124/scenes.mjs';
import {readFileSync} from 'node:fs';
const catalog=JSON.parse(readFileSync(new URL('../scene-picker-r125/starter-catalog.json',import.meta.url),'utf8'));
export {worlds};
export const design=Object.freeze({version:'r126-critic-seed-v1',screenSeeds:[7,2027,65537],holdoutSeeds:[12345,99991,20261129],screen:{ticks:900,challengeAfter:300,sampleEvery:15},prefixes:[240,450],scope:'known successful recipes plus predator-heavy negative controls; new disjoint seed sets; no claims about physical hardware or long-term stability'});
export function cases(worldId,stage='screen'){
 if(stage!=='screen')throw Error('R126 only screen execution; critic splits are fixed seed groups');
 const candidates=catalog.starters.filter(x=>x.id.startsWith(worldId+'/')).map(x=>recipes(worldId).find(r=>r.id===x.id));
 candidates.push(recipes(worldId).find(r=>r.id===worldId+'/predator-heavy/rich'));
 if(candidates.length!==3||candidates.some(x=>!x))throw Error('Missing fixed recipe');
 return candidates.flatMap(recipe=>[...design.screenSeeds,...design.holdoutSeeds].flatMap(seed=>events.map(event=>({key:[stage,recipe.id,seed,event.id].join(':'),recipe,seed,event,protocol:design.screen,stage}))));
}
