import {createThermal,check,activity,stepThermal,sample} from './model.mjs';import {mkdir,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const rows=[];for(const capacity of [4,8,16])for(const rate of [0,2,6,12]){
 const s=createThermal(Array(64).fill(capacity),20,4096),trace=[];for(let t=0;t<240;t++){if(t<120)activity(s,27,rate,6);stepThermal(s);if(t%12===11)trace.push({tick:s.tick,source:sample(s,27),neighbor:sample(s,28),ledger:check(s)});}
 rows.push({capacity,rate,trace,peakExcess:Math.max(...trace.map(x=>x.source.excess)),final:check(s)});
}
for(const capacity of [4,8,16]){const r=rows.filter(x=>x.capacity===capacity);assert.equal(r[0].peakExcess,0);assert.ok(r.every((x,i)=>i===0||x.peakExcess>=r[i-1].peakExcess));}
await mkdir('r242-evidence',{recursive:true});await writeFile('r242-evidence/receipt.json',JSON.stringify({source:process.env.GITHUB_SHA,scope:'abstract integer energy and finite heat capacity reference, not actual Arena temperature or calibrated IR',rows},null,2));console.log(JSON.stringify(rows.map(r=>({capacity:r.capacity,rate:r.rate,peakExcess:r.peakExcess,final:r.final})),null,2));
