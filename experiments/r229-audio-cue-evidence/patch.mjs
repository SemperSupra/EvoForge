// R229: correct telemetry sonification semantics, without changing audio synthesis.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const H=b=>createHash('sha256').update(b).digest('hex'),root='paired/r197/dist/',arena=root+'experiences/alife/';
const p=arena+'index.html',original=await readFile(p,'utf8');assert.equal(H(original),'c6fa4be9c2f6b1ff2eb0da8ecbecc8b3ba5663163d155ea204a9927b8188bf8e');
let s=original;function rep(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b);}
rep('audioEnabled: false, audioCueCount: 0, audioLastCue: "none"','audioEnabled: false, audioCueCount: 0, audioLastCue: "none", audioLastEvidence: null');
rep('state.audioEnabled=true;audioPrevious=null;audioLastTime=-Infinity;','state.audioEnabled=true;audioPrevious=null;state.audioLastEvidence=null;audioLastTime=-Infinity;');
rep('audioPrevious={populations:[...populations],bonds:sample.dynamicBonds,energy:sample.energy.flora};','audioPrevious={tick:sample.tick,populations:[...populations],bonds:sample.dynamicBonds,energy:sample.energy.flora};');
rep("  audioStatus('Ecology soundscape: '+kind+' cue · '+state.audioCueCount);",
"  const meaning=({activity:'activity',birth:'population increase',loss:'population decrease',bond:'bond count increase',bloom:'flora energy increase'})[kind];\n"+
"  state.audioLastEvidence={schema:'evoforge.telemetry-cue.v1',count:state.audioCueCount,legacyKind:kind,meaning,scope:'observed telemetry change, not causal birth/death or creature communication',species,delta,sample:structuredClone(audioPrevious),previous:previous?structuredClone(previous):null,audioTime:now};\n"+
"  audioStatus('Telemetry soundscape: '+meaning+' cue · '+state.audioCueCount);");
rep('<div id="audio-status">Ecology soundscape: off</div>','<div id="audio-status">Telemetry soundscape: off</div>');
rep("audioStatus('Ecology soundscape: off')","audioStatus('Telemetry soundscape: off')");
rep("audioStatus('Ecology soundscape: active')","audioStatus('Telemetry soundscape: active')");
rep("version: '0.1.0-rdte.40'","version: '0.1.0-rdte.48'");
const synthesis=t=>t.slice(t.indexOf('  const freq=[210,340,270,480,155,620]'),t.indexOf('  audioLastTime=now;state.audioCueCount++'));
assert.ok(synthesis(original).length>600);assert.equal(synthesis(original),synthesis(s));await writeFile(p,s);
const sw=arena+'sw.js',w=await readFile(sw,'utf8');assert.equal(H(w),'8632330d93a2fac633b5cb5df22c25108b011bfe3b93929d84c55f7ad5dd402d');assert.equal(w.split('0.1.0-rdte.40').length,2);await writeFile(sw,w.replace('0.1.0-rdte.40','0.1.0-rdte.48'));
const mpath=root+'release.json',m=JSON.parse(await readFile(mpath,'utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.40');Object.assign(m,{arenaVersion:'0.1.0-rdte.48',version:'0.2.0-rdte.229',qualification:'r229-telemetry-cue-evidence-research-not-release',notes:'Truthful telemetry sonification cue labels and last-cue evidence. No simulation or sound generation change; existing audio remains opt-in.'});await writeFile(mpath,JSON.stringify(m,null,2)+'\n');
await mkdir('r229-evidence',{recursive:true});await writeFile('r229-evidence/patch.json',JSON.stringify({scope:'audio presentation and evidence only',before:H(original),after:H(s),synthesisSha256:H(synthesis(s)),version:m.version},null,2));
