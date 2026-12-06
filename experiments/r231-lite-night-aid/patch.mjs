// R231 exact R197 derivative: optional display-only night aid and pause-label refresh.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';
const H=b=>createHash('sha256').update(b).digest('hex'),root='paired/r197/dist/',arena=root+'experiences/alife/';
const p=arena+'index.html',original=await readFile(p,'utf8');assert.equal(H(original),'c6fa4be9c2f6b1ff2eb0da8ecbecc8b3ba5663163d155ea204a9927b8188bf8e');
let s=original;function rep(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b);}
rep('let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;','let paused = false, stopped = false, resetEpoch = 0, viewDirty = true;\nlet nightAidEnabled=false,nightAidReceipt={factor:1,tick:null,irradiance:null};');
rep('  if(observeLite)refreshLite();','  if(observeLite){refreshLite();refreshLiteDaylight();}');
rep('<div id="lite-guild-legend"','<button id="lite-night-aid" type="button" aria-pressed="false" aria-describedby="lite-night-aid-note" hidden>Night visibility</button><span id="lite-night-aid-note" hidden></span><div id="lite-guild-legend"');
rep('</head>', '<style id="r231-night-aid">#lite-night-aid[hidden],#lite-night-aid-note[hidden]{display:none!important}#lite-night-aid{box-sizing:border-box;min-height:44px;width:100%;margin:4px 0;font:13px system-ui;white-space:normal;overflow-wrap:anywhere}#lite-night-aid-note{display:block;color:inherit;font:12px/1.4 system-ui;overflow-wrap:anywhere}</style></head>');
rep('  getWorldControls: () => controlSnapshot(),','  getWorldControls: () => controlSnapshot(),\n  getNightVisibility: () => nightVisibilityState(),\n  setNightVisibility: value => setNightVisibility(value),');
rep('function refreshLiteDaylight(){',String.raw`// R231_NIGHT_POLICY_BEGIN
function nightDisplayFactor(enabled,irradiance){
 if(!enabled||!Number.isFinite(irradiance))return 1;
 return 1+.35*Math.max(0,Math.min(1,(.25-irradiance)/.20));
}
// R231_NIGHT_POLICY_END
function nightVisibilityState(){return structuredClone({schema:'evoforge.night-visibility.v1',available:observeLite&&mode==='observe',enabled:nightAidEnabled,...nightAidReceipt,scope:'display only; does not change simulated sunlight'});}
function updateNightAid(day){
 if(!observeLite||mode!=='observe')return;
 const factor=nightDisplayFactor(nightAidEnabled,day.enabled?day.irradiance:NaN);
 nightAidReceipt={factor,tick:state.simTick,irradiance:day.enabled&&Number.isFinite(day.irradiance)?day.irradiance:null};
 const f=factor===1?'':'brightness('+factor+')';if(canvasEl.style.filter!==f)canvasEl.style.filter=f;
 const b=document.getElementById('lite-night-aid');b.setAttribute('aria-pressed',String(nightAidEnabled));
}
function setNightVisibility(value){
 if(!observeLite||mode!=='observe'||!['running','paused'].includes(experience.phase))throw Error('Night visibility unavailable');
 if(typeof value!=='boolean')throw TypeError('Expected boolean');
 nightAidEnabled=value;updateNightAid(currentLight());return nightVisibilityState();
}
function setupNightAid(){
 if(!observeLite||mode!=='observe')return;
 const b=document.getElementById('lite-night-aid'),n=document.getElementById('lite-night-aid-note');
 const words=({en:['Night visibility','Display aid only; simulated light is unchanged.'],de:['Nachtsicht','Nur Anzeigehilfe; simuliertes Licht bleibt unverändert.'],th:['การมองเห็นกลางคืน','ช่วยการแสดงผลเท่านั้น ไม่เปลี่ยนแสงในแบบจำลอง']})[observeLang];
 b.hidden=false;n.hidden=false;b.textContent=words[0];n.textContent=words[1];b.onclick=()=>setNightVisibility(!nightAidEnabled);
}
function refreshLiteDaylight(){`);
rep(' const day=currentLight();',' const day=currentLight();updateNightAid(day);');
rep(' setupLiteControls();refreshLiteDaylight();',' setupLiteControls();setupNightAid();refreshLiteDaylight();');
assert.equal((s.match(/0\.1\.0-rdte\.40/g)||[]).length,1);s=s.replace('0.1.0-rdte.40','0.1.0-rdte.50');
await writeFile(p,s);
const sw=arena+'sw.js',w=await readFile(sw,'utf8');assert.equal(H(w),'8632330d93a2fac633b5cb5df22c25108b011bfe3b93929d84c55f7ad5dd402d');assert.equal(w.split('0.1.0-rdte.40').length,2);await writeFile(sw,w.replace('0.1.0-rdte.40','0.1.0-rdte.50'));
const mpath=root+'release.json',m=JSON.parse(await readFile(mpath,'utf8'));assert.equal(m.arenaVersion,'0.1.0-rdte.40');Object.assign(m,{arenaVersion:'0.1.0-rdte.50',version:'0.2.0-rdte.231',qualification:'r231-night-visibility-research-not-release',notes:'Optional bounded night-only display aid, synchronous pause clock refresh; no compute or ecological change.'});await writeFile(mpath,JSON.stringify(m,null,2)+'\n');
await mkdir('r231-evidence',{recursive:true});await writeFile('r231-evidence/patch.json',JSON.stringify({before:H(original),after:H(s),version:m.version,scope:'presentation only'},null,2));
