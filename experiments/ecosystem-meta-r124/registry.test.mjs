import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry} from '../../meta-build/organisms/registry.mjs';
import {organisms} from '../../meta-build/organisms/catalog.mjs';
import {cases,worlds,design} from './scenes.mjs';
const runtime={verified:true,backend:'headless-wasm',engine:'arena-r122',maxCreatures:512,maxNodes:7200};
test('eight definitions, blocked runtime and reviewed IDs only',async()=>{
 assert.equal(organisms.length,8);
 assert.equal(createRegistry({...runtime,verified:false}).catalog().length,0);
 const r=createRegistry(runtime);
 await assert.rejects(r.prepare({fauna:[{id:'https://example.invalid/evil.js',count:1}],flora:'flora-rich'}),/Invalid fauna/);
 await assert.rejects(r.prepare({fauna:[{id:'swarm-worm',count:1},{id:'swarm-worm',count:1}],flora:'flora-rich'}),/Invalid fauna/);
 await assert.rejects(r.prepare({fauna:[{id:'swarm-worm',count:1}],flora:'flora-unimplemented'}),/Invalid flora/);
 await assert.rejects(createRegistry({...runtime,maxNodes:1}).prepare({fauna:[{id:'swarm-worm',count:1}],flora:'flora-rich'}),/budget/);
});
test('selected species data agrees with canonical shape and is detached',async()=>{
 const r=createRegistry(runtime),x=await r.prepare({fauna:[{id:'wall-centipede',count:2},{id:'slime-amoeba',count:3}],flora:'flora-lean'});
 assert.equal(x.count,5);assert.equal(x.nodes,70);assert.equal(x.flora.initialDensity,300);
 assert.equal(x.fauna[0].definition.genome.physio[0],24);
 x.fauna[0].definition.genome.physio[0]=99;
 assert.equal((await r.prepare({fauna:[{id:'wall-centipede',count:2}],flora:'flora-rich'})).fauna[0].definition.genome.physio[0],24);
});
test('screen design has complete matched conditions; independent holdout seeds',()=>{
 const all=worlds.flatMap(w=>cases(w.id));
 assert.equal(all.length,400);assert.equal(new Set(all.map(t=>t.key)).size,400);
 assert.ok(all.every(t=>t.recipe.counts.reduce((a,b)=>a+b,0)===16));
 assert.ok(design.holdoutSeeds.every(s=>!design.screenSeeds.includes(s)));
 for(const w of worlds)assert.equal(cases(w.id).length,80);
});
