import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import vm from 'node:vm';
const s=await readFile('paired/r197/dist/experiences/alife/index.html','utf8');const code=s.split('// R231_NIGHT_POLICY_BEGIN')[1].split('// R231_NIGHT_POLICY_END')[0];const f=vm.runInNewContext(code+'\nnightDisplayFactor');
let n=0,last=Infinity;for(let i=0;i<=1000;i++){const x=i/1000,b=f(true,x);assert.ok(b>=1&&b<=1.28+1e-12&&b<=last+1e-12);assert.equal(f(false,x),1);if(x<=.05)assert.ok(Math.abs(b-1.28)<1e-12);if(x>=.25)assert.equal(b,1);last=b;n+=2;}for(const x of [NaN,Infinity,-Infinity]){assert.equal(f(true,x),1);n++;}await writeFile('r239-evidence/policy.json',JSON.stringify({cases:n,status:'PASS_EXTRACTED_POLICY',scope:'actual candidate pure policy; no runtime/physical claim'},null,2));

const toneCode=s.split('// R239_TONE_POLICY_BEGIN')[1].split('// R239_TONE_POLICY_END')[0];const tone=vm.runInNewContext(toneCode+'\n({nightToneChannel,nightToneTable})');let toneChecks=0;
for(const gain of [1,1.01,1.05,1.10,1.20,1.28]){
 let previous=-Infinity;const table=tone.nightToneTable(gain).split(' ').map(Number);assert.equal(table.length,256);
 for(let x=0;x<=255;x++){const y=tone.nightToneChannel(x,gain);assert.ok(Number.isFinite(y)&&y>=x-1e-10&&y<=255+1e-10&&y>=previous-1e-10);assert.ok(Math.abs(table[x]*255-y)<.00002);if(x>=250||gain===1)assert.ok(Math.abs(y-x)<1e-10);if(x<250)assert.ok(Math.round(y)<250);previous=y;toneChecks++;}
}
await writeFile('r239-evidence/tone-policy.json',JSON.stringify({cases:toneChecks,status:'PASS_EXTRACTED_TONE_POLICY',scope:'pure exact candidate table mapping; browser compositing and human color perception require actual evidence'},null,2));
