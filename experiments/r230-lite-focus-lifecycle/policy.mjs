import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import vm from 'node:vm';
const s=await readFile('paired/r197/dist/experiences/alife/index.html','utf8'),code=s.split('// R230_IDENTITY_BEGIN')[1].split('// R230_IDENTITY_END')[0];const f=vm.runInNewContext(code+'\nfindFocusSample');
let n=0;for(let epoch=0;epoch<8;epoch++)for(let slot=0;slot<8;slot++)for(const birthTick of [0,15,120]){
 const identity={epoch,slot,birthTick},row={slot,birthTick,fallState:0,position:[1,2,3]};
 assert.equal(f([row],identity,epoch),row);assert.equal(f([],identity,epoch),null);assert.equal(f([{...row,birthTick:birthTick+1}],identity,epoch),null);assert.equal(f([row],identity,epoch+1),null);assert.equal(f([{...row,fallState:1}],identity,epoch),null);assert.equal(f([{...row,position:[1,NaN,3]}],identity,epoch),null);assert.equal(f([{...row,position:[1,2]}],identity,epoch),null);assert.equal(f([{...row,slot:slot+1}],identity,epoch),null);n+=8;
}
await writeFile('r230-evidence/identity-policy.json',JSON.stringify({cases:n,status:'PASS_EXTRACTED_IDENTITY_POLICY',scope:'candidate helper fixtures, not actual death/reset/slot reuse events'},null,2));
