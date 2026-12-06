import {world,advance,at,totals} from '../strata-spatial-r92/world.mjs';import {example} from '../stratified-arena-r91/fixtures.mjs';import {getReferenceCapabilities,inspectDepth} from './adapter.mjs';import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';
let w=world(2,2,Array.from({length:4},()=>example())),rows=[],previous=null;const initial=totals(w.columns);
for(let tick=0;tick<=24;tick++){
 const c=getReferenceCapabilities(w,0);const samples=[];for(let z=0;z<2;z++)for(let x=0;x<2;x++)for(const y of [-3.5,-2.5,-1.5,-.5]){const r=inspectDepth(w,0,{x,y,z,contextKey:c.context.key});assert.equal(r.accepted,true);assert.deepEqual(r.state,at(w,x,z,y));samples.push(r);}
 assert.equal(c.instruments.find(x=>x.id==='cutaway').available,true);assert.equal(c.instruments.find(x=>x.id==='gpr').available,false);assert.deepEqual(totals(w.columns),initial);
 const stale=previous&&previous!==c.context.key?inspectDepth(w,0,{x:0,y:-1,z:0,contextKey:previous}):null;if(stale)assert.equal(stale.reason,'STALE_CONTEXT');rows.push({tick,c,samples,stale,inventory:totals(w.columns)});previous=c.context.key;
 const n=advance(w);w=world(n.width,n.depth,n.columns);
}
await mkdir('r253-evidence',{recursive:true});await writeFile('r253-evidence/receipt.json',JSON.stringify({source:process.env.GITHUB_SHA,scope:'actual normalized R92 reference data; no live Arena, radar or organism admission',rows},null,2));console.log(JSON.stringify({snapshots:rows.length,samples:rows.reduce((s,r)=>s+r.samples.length,0),staleRejected:rows.filter(r=>r.stale).length},null,2));
