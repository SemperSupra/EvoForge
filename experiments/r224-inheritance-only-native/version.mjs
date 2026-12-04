import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const root='paired/edge/dist/',arena=root+'experiences/alife/';
for(const p of [arena+'index.html',arena+'sw.js']){
 const old=await readFile(p,'utf8');assert.ok(old.includes('0.1.0-rdte.44'));await writeFile(p,old.replaceAll('0.1.0-rdte.44','0.1.0-rdte.46').replaceAll('r214-birth-ledger-research','r224-inheritance-only-research'));
}
const p=root+'release.json',m=JSON.parse(await readFile(p,'utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.44');Object.assign(m,{arenaVersion:'0.1.0-rdte.46',version:'0.2.0-rdte.224',qualification:'r224-inheritance-only-research-not-release',notes:'R219 exact zero-mutation inheritance only; no exploratory movement change; derived R214 research, not a release.'});await writeFile(p,JSON.stringify(m,null,2)+'\n');
