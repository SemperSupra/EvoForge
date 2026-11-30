// Distinct research-only candidate identity and honest display topology metadata.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const site='dist/experiences/alife',path=site+'/index.html';
let html=await readFile(path,'utf8');
const replace=(a,b)=>{assert.equal(html.split(a).length,2,'R155 anchor '+a);html=html.replace(a,()=>b);};
replace("version: '0.1.0-rdte.22'","version: '0.1.0-rdte.27'");
replace("revision:'r140-climate-guardian-lod'","revision:'r157-experience-visual-correction'");
replace("terrainGrid:state.deviceProfile==='observe-lite'?32:64","terrainGrid:null,terrainTopology:state.deviceProfile==='observe-lite'?'polar-64x16-closed-shell':'polar-128x32-closed-shell',soilThickness:.16,topVertices:state.deviceProfile==='observe-lite'?6144:24576,closedShellAdditionalDrawCalls:3");
// Add compact Guardian command after localization; preserve the existing top toolbar.
replace('<label id="lite-side-label"','<button id="lite-guardian" type="button" aria-label="Guardian edge view" title="Guardian edge view">Guardian</button><label id="lite-side-label"');
replace('</head>','<style>#lite-guardian{position:absolute;bottom:calc(62px + env(safe-area-inset-bottom));right:calc(8px + env(safe-area-inset-right));pointer-events:auto;min-height:44px;min-width:44px;padding:6px 12px;border-radius:8px;background:#253f50;color:white;border:1px solid #87aabd;font:14px system-ui}#r155-mode-notice{padding:8px;color:inherit;font:13px system-ui}</style></head>');
replace('</script>',"\n{const b=document.getElementById('lite-guardian');const lang=launchQuery.get('lang');const label=lang==='de'?'Wächter':lang==='th'?'ผู้พิทักษ์':'Guardian';b.textContent=label;b.setAttribute('aria-label',label);b.title=label;const back=document.getElementById('guardian-return'),returnLabel=lang==='de'?'Zurück zur Oberfläche':lang==='th'?'กลับสู่พื้นผิว':'Return to surface';back.textContent=returnLabel;back.setAttribute('aria-label',returnLabel);b.onclick=()=>{dispatchWorldAction({action:'camera.guardian'});document.getElementById('lite-controls-toggle').click();};if(launchQuery.get('mode')==='play'&&mode!=='play'){const n=document.createElement('p');n.id='r155-mode-notice';n.textContent=lang==='de'?'Kompaktprofil: nur Beobachtung; Spielmodus und physisches Kippen nicht verfügbar.':lang==='th'?'โหมดกะทัดรัด: สังเกตเท่านั้น ไม่รองรับโหมดเล่นและการเอียงโลก':'Compact profile: observation only. Play and physical tipping are unavailable.';document.getElementById('mobile-start-description').after(n);}}\n</script>");
await writeFile(path,html);
const swpath=site+'/sw.js',sw=await readFile(swpath,'utf8');
assert.equal(sw.split("'0.1.0-rdte.22'").length,2);
await writeFile(swpath,sw.replace("'0.1.0-rdte.22'","'0.1.0-rdte.27'"));
const mpath='dist/release.json',m=JSON.parse(await readFile(mpath,'utf8'));
assert.equal(m.version,'0.2.0-rc.13');assert.equal(m.arenaVersion,'0.1.0-rdte.22');
Object.assign(m,{version:'0.2.0-rc.18',arenaVersion:'0.1.0-rdte.27',channel:'research-only',qualification:'r157-experience-visual-correction-not-release',notes:'R157 critique correction: closed opaque shell across both tiers, bounded centered Guardian edge view, icon rail and explicit beacon action receipts and mode admission. No physical tipping or slosh; research-only. R122 numerical WASM unchanged; physical and human acceptance pending.'});
await writeFile(mpath,JSON.stringify(m,null,2)+'\n');
assert.equal(createHash('sha256').update(await readFile(site+'/compiled.wasm')).digest('hex'),'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4');
console.log('R155 candidate metadata and numerical WASM identity verified');
