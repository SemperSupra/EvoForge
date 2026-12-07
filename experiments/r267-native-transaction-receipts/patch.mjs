import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const H=b=>createHash('sha256').update(b).digest('hex'),root='paired/r197/dist/',arena=root+'experiences/alife/',file=arena+'webgpu-backend.js',htmlFile=arena+'index.html';let s=await readFile(file,'utf8'),html=await readFile(htmlFile,'utf8');
const before=H(s), prior=JSON.parse(await readFile('r262-evidence/patch.json','utf8'));assert.equal(H(html),prior.after);assert.equal(H(html),'118f6737e4394e1c5b1566252905c772cb6da7fe3cd93c48074306056da8554d');assert.equal(before,'215ba38f045e2bd5cc1c72d05b2c489d2de5d9ed9361d2f671f44e938658cca4');
function rep(a,b,n=1){assert.equal(s.split(a).length-1,n,a);s=s.replaceAll(a,()=>b);}
const recordCode=[
'// R267: bounded sampled transaction recorder, existing stats binding.',
'fn receipt(kind:u32,actor:u32,actorBirth:u32,targetSlot:u32,targetBirth:u32,requested:u32,debit:u32,credit:u32){',
'  if (RECORDER_DISABLED || params.simTick%15u!=0u){return;}',
'  let slot=atomicAdd(&stats[46u],1u);',
'  if(slot>=512u){atomicAdd(&stats[47u],1u);return;}',
'  let b=48u+slot*8u;',
'  atomicStore(&stats[b],kind);atomicStore(&stats[b+1u],actor);atomicStore(&stats[b+2u],actorBirth);atomicStore(&stats[b+3u],targetSlot);',
'  atomicStore(&stats[b+4u],targetBirth);atomicStore(&stats[b+5u],requested);atomicStore(&stats[b+6u],debit);atomicStore(&stats[b+7u],credit);',
'}'
].join('\n').replace('RECORDER_DISABLED','$'+"{new URLSearchParams(globalThis.location.search).get('studyReceipts')==='on'?'false':'true'}");
rep('// Bounded compare-exchange loops debit the actually available resource.',recordCode+'\n// Bounded compare-exchange loops debit the actually available resource.');
rep('if(atomicCompareExchangeWeak(&creatures[cid].energy,before,before-taken).exchanged){return taken;}','if(atomicCompareExchangeWeak(&creatures[cid].energy,before,before-taken).exchanged){if(before==taken){receipt(5u,cid,creatures[cid].birthTick,0xffffffffu,0xffffffffu,amount,taken,0u);}return taken;}');
rep(['fn creditEnergy(cid: u32, amount: u32) {','  for(var tries=0u;tries<64u;tries++){','    let before=atomicLoad(&creatures[cid].energy);','    if(before==0u){return;}','    let after=min(100000u,before+amount);','    if(atomicCompareExchangeWeak(&creatures[cid].energy,before,after).exchanged){return;}','  }','  atomicAdd(&stats[21u],1u);','}'].join('\n'),['fn creditEnergy(cid: u32, amount: u32) -> u32 {','  for(var tries=0u;tries<64u;tries++){','    let before=atomicLoad(&creatures[cid].energy);','    if(before==0u){return 0u;}','    let after=min(100000u,before+amount);','    if(atomicCompareExchangeWeak(&creatures[cid].energy,before,after).exchanged){return after-before;}','  }','  atomicAdd(&stats[21u],1u);return 0u;','}'].join('\n'));
rep('creditEnergy(cid,u32(f32(bite)*min(1.0,genome.diet.x)));','let gained=creditEnergy(cid,u32(f32(bite)*min(1.0,genome.diet.x)));receipt(1u,cid,creatures[cid].birthTick,gIdx,0xffffffffu,32u,bite,gained);');
rep('creditEnergy(cid,u32(f32(taken)*0.78));','let gained=creditEnergy(cid,u32(f32(taken)*0.78));receipt(2u,cid,creatures[cid].birthTick,otherCid,creatures[otherCid].birthTick,dmg,taken,gained);');
rep('atomicStore(&creatures[c].energy,childEnergy);','atomicStore(&creatures[c].energy,childEnergy);receipt(3u,i,creatures[i].birthTick,c,creatures[c].birthTick,childEnergy,childEnergy,childEnergy);');
rep('creditEnergy(cid,u32(cal*650.0*min(1.0,myGenome.diet.y)));atomicAdd(&stats[37u],u32(round(cal*650.0)));','let nominal=u32(cal*650.0*min(1.0,myGenome.diet.y));let gained=creditEnergy(cid,nominal);receipt(4u,cid,creatures[cid].birthTick,other,0xffffffffu,nominal,0u,gained);atomicAdd(&stats[37u],u32(round(cal*650.0)));');
rep('creditEnergy(cid,3u);','let gained=creditEnergy(cid,3u);receipt(6u,cid,creatures[cid].birthTick,0xffffffffu,0xffffffffu,3u,0u,gained);');
rep('atomicAdd(&stats[42u],e);','atomicAdd(&stats[42u],e);receipt(7u,i,creatures[i].birthTick,0xffffffffu,0xffffffffu,e,e,0u);');
rep('if (gid.x < 16384u) { atomicStore(&headPtrs[gid.x], 0xffffffffu); }','if (gid.x < 16384u) { atomicStore(&headPtrs[gid.x], 0xffffffffu); }\n  if(gid.x==46u||gid.x==47u){atomicStore(&stats[gid.x],0u);}');
rep('size: 184,','size: 16576,',2);rep('new Uint32Array(46)','new Uint32Array(4144)');rep('statsReadBuffer, 0, 184)','statsReadBuffer, 0, 16576)');
rep('telemetry.latest.environmentalEffects={fallenCreatures:arr[41]',"telemetry.latest.transactionReceipts={schema:'evoforge.native.sampled-transactions.v1',backend:'webgpu',enabled:new URLSearchParams(globalThis.location.search).get('studyReceipts')==='on',sampleTick,capacity:512,attempted:arr[46],overflow:arr[47],events:Array.from({length:Math.min(arr[46],512)},(_,i)=>Array.from(arr.subarray(48+i*8,56+i*8)))};\n        telemetry.latest.environmentalEffects={fallenCreatures:arr[41]");
assert.equal(html.split('0.1.0-rdte.59').length,2);html=html.replace('0.1.0-rdte.59','0.1.0-rdte.60');await writeFile(htmlFile,html);
await writeFile(file,s);let sw=await readFile(arena+'sw.js','utf8');assert.ok(sw.includes('0.1.0-rdte.59'));await writeFile(arena+'sw.js',sw.replaceAll('0.1.0-rdte.59','0.1.0-rdte.60'));
const m=JSON.parse(await readFile(root+'release.json','utf8'));assert.equal(m.version,'0.2.0-rdte.262');Object.assign(m,{version:'0.2.0-rdte.267',arenaVersion:'0.1.0-rdte.60',qualification:'r267-native-sampled-transactions-not-release',notes:'Native WebGPU sampled transactions only; no WASM recorder, no full ledger or ecological acceptance.'});await writeFile(root+'release.json',JSON.stringify(m,null,2)+'\n');
await mkdir('r267-evidence',{recursive:true});await writeFile('r267-evidence/patch.json',JSON.stringify({before,after:H(s),htmlBefore:prior.after,htmlAfter:H(html),version:m.version,capacity:512,stride:8,sampleEvery:15,kind:{1:'flora',2:'contact',3:'birth',4:'carrion-claim',5:'energy-depletion',6:'nearby-grazer-credit',7:'fall-export'}},null,2));
