// R135: EN/DE/TH compact Observe localization + accessible naming projection.
// Exact R132 biological code and dual render backends remain unchanged.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import ts from 'typescript';

const base='dist/experiences/alife',path=base+'/index.html';
let shell=await readFile(path,'utf8');
assert.ok(shell.includes("version: '0.1.0-rdte.20'"),'R135 requires exact R132 projection');
const replace=(before,after)=>{
 assert.equal(shell.split(before).length,2,'R135 missing/ambiguous source anchor: '+before.slice(0,120));
 shell=shell.replace(before,()=>after);
};
const dictionary={
 en:{
  title:'EvoForge — Observe a world',exit:'Exit',worlds:'Worlds',pause:'Pause',resume:'Resume',controls:'Controls',hide:'Hide',
  showCamera:'Show camera controls',hideCamera:'Hide camera controls',
  observeControls:'Observation controls',dayClock:'Simulation daylight clock',dayProgress:'Progress through the simulated day',
  day:'Daylight',dawn:'Dawn',dusk:'Dusk',night:'Night',steady:'Steady daylight',cycleOff:'Day cycle disabled',
  simTime:'simulated time',clockInfo:'Simulated ecosystem time; solar energy and temperature follow the model',
  observe:'Observe',stopped:'Stopped',alive:'alive',tick:'tick',
  chooseWorld:'Choose a world',testedWorld:'Tested starter world',ready:'Ready to watch · tested starting composition',
  coast:'Coastal life',tropical:'Tropical life',cold:'Cold-world life',temperate:'Temperate life',desert:'Desert life',
  startTitle:'Watch an ecosystem',startDescription:'Choose a tested world. Drag to orbit and pinch to zoom. This device runs a reduced-load observation.',
  startButton:'Watch world',returnAll:'Return to all experiences',
  graphicsCheck:'Graphics will be checked when you start watching.',graphicsReady:'Live observation',graphicsPending:'Checking device support…',
  dock:'Optional camera controls',leftPad:'Left thumb: pan',rightPad:'Right thumb: orbit and zoom',soloPad:'Single thumb: pan, orbit and zoom',
  layout:'Control layout',both:'Two thumbs',leftHand:'Left thumb',rightHand:'Right thumb',
  panUp:'Pan up',panDown:'Pan down',panLeft:'Pan left',panRight:'Pan right',
  orbitLeft:'Orbit left',orbitRight:'Orbit right',zoomIn:'Zoom in',zoomOut:'Zoom out',home:'Reset camera',top:'Top view',
  errorTitle:'Arena stopped',retry:'Retry Arena',report:'Download technical report',returnEvo:'Return to EvoForge'
 },
 de:{
  title:'EvoForge — Welt beobachten',exit:'Zurück',worlds:'Welten',pause:'Pause',resume:'Weiter',controls:'Steuern',hide:'Schließen',
  showCamera:'Kamerasteuerung einblenden',hideCamera:'Kamerasteuerung ausblenden',
  observeControls:'Steuerung der Beobachtung',dayClock:'Simulierter Tag-Nacht-Zyklus',dayProgress:'Fortschritt des simulierten Tages',
  day:'Tageslicht',dawn:'Morgendämmerung',dusk:'Abenddämmerung',night:'Nacht',steady:'Dauerhaftes Tageslicht',cycleOff:'Tag-Nacht-Zyklus deaktiviert',
  simTime:'simulierte Uhrzeit',clockInfo:'Simulierte Tageszeit; Sonnenenergie und Temperatur folgen dem Modell',
  observe:'Beobachten',stopped:'Angehalten',alive:'lebendig',tick:'Schritt',
  chooseWorld:'Welt auswählen',testedWorld:'Getestete Welt',ready:'Bereit zur Beobachtung · getestete Startbedingungen',
  coast:'Küstenleben',tropical:'Tropenleben',cold:'Kalte Welt',temperate:'Gemäßigte Welt',desert:'Wüstenleben',
  startTitle:'Ökosystem beobachten',startDescription:'Wähle eine getestete Welt. Ziehen zum Drehen, mit zwei Fingern zoomen. Das Gerät verwendet einen sparsamen Beobachtungsmodus.',
  startButton:'Welt ansehen',returnAll:'Zurück zu allen Erlebnissen',
  graphicsCheck:'Grafik wird beim Start der Beobachtung geprüft.',graphicsReady:'Beobachtung läuft',graphicsPending:'Grafikunterstützung wird geprüft…',
  dock:'Optionale Kamerasteuerung',leftPad:'Linker Daumen: verschieben',rightPad:'Rechter Daumen: drehen und zoomen',soloPad:'Ein Daumen: bewegen, drehen und zoomen',
  layout:'Anordnung',both:'Beide',leftHand:'Links',rightHand:'Rechts',
  panUp:'Nach oben verschieben',panDown:'Nach unten verschieben',panLeft:'Nach links verschieben',panRight:'Nach rechts verschieben',
  orbitLeft:'Nach links drehen',orbitRight:'Nach rechts drehen',zoomIn:'Vergrößern',zoomOut:'Verkleinern',home:'Kamera zurücksetzen',top:'Draufsicht',
  errorTitle:'Arena angehalten',retry:'Arena neu starten',report:'Technischen Bericht laden',returnEvo:'Zurück zu EvoForge'
 },
 th:{
  title:'EvoForge — ชมโลกจำลอง',exit:'ออก',worlds:'โลก',pause:'หยุด',resume:'ต่อ',controls:'ควบคุม',hide:'ซ่อน',
  showCamera:'แสดงการควบคุมกล้อง',hideCamera:'ซ่อนการควบคุมกล้อง',
  observeControls:'การควบคุมโหมดสังเกต',dayClock:'วงจรกลางวันและกลางคืนจำลอง',dayProgress:'ความคืบหน้าของวันจำลอง',
  day:'กลางวัน',dawn:'รุ่งเช้า',dusk:'พลบค่ำ',night:'กลางคืน',steady:'กลางวันตลอดเวลา',cycleOff:'ปิดวงจรกลางวันกลางคืน',
  simTime:'เวลาในโลกจำลอง',clockInfo:'เวลาในระบบจำลอง พลังงานแสงอาทิตย์และอุณหภูมิยังเป็นไปตามแบบจำลอง',
  observe:'สังเกต',stopped:'หยุดทำงาน',alive:'ยังมีชีวิต',tick:'รอบ',
  chooseWorld:'เลือกโลก',testedWorld:'โลกที่ทดสอบแล้ว',ready:'พร้อมรับชม · ใช้สภาพเริ่มต้นที่ทดสอบแล้ว',
  coast:'โลกชายฝั่ง',tropical:'โลกเขตร้อน',cold:'โลกหนาว',temperate:'โลกอบอุ่น',desert:'โลกทะเลทราย',
  startTitle:'ชมระบบนิเวศ',startDescription:'เลือกโลกที่ทดสอบแล้ว ลากเพื่อหมุนมุมมอง และใช้สองนิ้วซูม อุปกรณ์จะใช้โหมดสังเกตที่ลดภาระการประมวลผล',
  startButton:'ชมโลก',returnAll:'กลับไปยังประสบการณ์ทั้งหมด',
  graphicsCheck:'จะตรวจสอบกราฟิกเมื่อเริ่มรับชม',graphicsReady:'กำลังสังเกต',graphicsPending:'กำลังตรวจสอบกราฟิก…',
  dock:'การควบคุมกล้องเพิ่มเติม',leftPad:'นิ้วโป้งซ้าย: เลื่อน',rightPad:'นิ้วโป้งขวา: หมุนและซูม',soloPad:'นิ้วเดียว: เลื่อน หมุน และซูม',
  layout:'รูปแบบ',both:'สองมือ',leftHand:'มือซ้าย',rightHand:'มือขวา',
  panUp:'เลื่อนขึ้น',panDown:'เลื่อนลง',panLeft:'เลื่อนไปซ้าย',panRight:'เลื่อนไปขวา',
  orbitLeft:'หมุนมุมมองซ้าย',orbitRight:'หมุนมุมมองขวา',zoomIn:'ซูมเข้า',zoomOut:'ซูมออก',home:'คืนค่ามุมกล้อง',top:'มุมมองด้านบน',
  errorTitle:'อารีนาหยุดทำงาน',retry:'เริ่มอารีนาใหม่',report:'ดาวน์โหลดรายงานทางเทคนิค',returnEvo:'กลับไปยัง EvoForge'
 }
};
const reference=Object.keys(dictionary.en).sort();
for(const [language,strings] of Object.entries(dictionary)){
 assert.deepEqual(Object.keys(strings).sort(),reference,'Missing or unmatched locale keys '+language);
 assert.ok(Object.values(strings).every(x=>typeof x==='string'&&x.trim().length>0&& !/[<>]/.test(x)),language);
}
const early=[
 "const normalizeObserveLanguage=value=>String(value||'').toLowerCase().split(/[-_]/)[0];",
 "const languageRequest=normalizeObserveLanguage(launchQuery.get('lang'));",
 "const browserLanguage=normalizeObserveLanguage(navigator.languages?.[0]||navigator.language||'en');",
 "const observeLang=['en','de','th'].includes(languageRequest)?languageRequest:(['en','de','th'].includes(browserLanguage)?browserLanguage:'en');",
 'const observeWords='+JSON.stringify(dictionary)+';',
 "function tr(key){return observeWords[observeLang][key]||observeWords.en[key]||key;}"
].join('\n');
replace('const launchQuery = new URLSearchParams(location.search);',
 'const launchQuery = new URLSearchParams(location.search);\n'+early);
replace("if(observeLite)document.body.classList.add('observe-lite');",
 "if(observeLite){document.body.classList.add('observe-lite');document.documentElement.lang=observeLang;}");
const behavior=[
 'function localizeCompact(){',
 ' if(!observeLite)return;',
 " const el=id=>document.getElementById(id),set=(id,key)=>{const node=el(id);if(node)node.textContent=tr(key);};",
 " document.title=tr('title');",
 " el('lite-toolbar').setAttribute('aria-label',tr('observeControls'));",
 " const exit=el('lite-toolbar').querySelector('a');if(exit)exit.textContent=tr('exit');",
 " set('lite-worlds','worlds');set('lite-pause','pause');set('lite-controls-toggle','controls');",
 " el('lite-controls-toggle').setAttribute('aria-label',tr('showCamera'));",
 " el('lite-cycle').setAttribute('aria-label',tr('dayClock'));",
 " el('lite-day-progress').setAttribute('aria-label',tr('dayProgress'));",
 " el('lite-docks').setAttribute('aria-label',tr('dock'));",
 " for(const [id,key] of [['lite-pad-left','leftPad'],['lite-pad-right','rightPad'],['lite-pad-solo','soloPad']])el(id).setAttribute('aria-label',tr(key));",
 " const hand=el('lite-hand');if(hand){for(const opt of hand.options){opt.textContent=tr({both:'both',left:'leftHand',right:'rightHand'}[opt.value]);}}",
 " const label=el('lite-side-label');if(label?.firstChild)label.firstChild.textContent=tr('layout')+' ';",
 " for(const button of el('lite-docks').querySelectorAll('button[data-cam],button[data-pan]')){",
 "  const key=button.dataset.pan?{up:'panUp',down:'panDown',left:'panLeft',right:'panRight'}[button.dataset.pan]:{left:'orbitLeft',right:'orbitRight',in:'zoomIn',out:'zoomOut',home:'home',top:'top'}[button.dataset.cam];",
 "  if(key)button.setAttribute('aria-label',tr(key));",
 ' }',
 " set('mobile-start-title','startTitle');set('mobile-start-description','startDescription');set('mobile-start-button','startButton');",
 " const returnLink=document.querySelector('#mobile-start a[href]');if(returnLink)returnLink.textContent=tr('returnAll');",
 " const legend=document.querySelector('#scene-lab legend');if(legend)legend.textContent=tr('chooseWorld');",
 " const starter=el('scene-starter');if(starter?.closest('label')?.firstChild)starter.closest('label').firstChild.textContent=tr('testedWorld')+' ';",
 " set('scene-status','ready');",
 " set('arena-error-title','errorTitle');set('arena-retry','retry');set('arena-diagnostics','report');",
 " const errorLink=document.querySelector('#arena-message a[href]');if(errorLink)errorLink.textContent=tr('returnEvo');",
 '}'
].join('\n')+'\n';
replace('function refreshLiteDaylight(){',behavior+'function refreshLiteDaylight(){');
replace("if(label.textContent!=='Steady daylight')label.textContent='Steady daylight';bar.value=50;bar.setAttribute('aria-valuetext','Day cycle disabled');",
 "if(label.textContent!==tr('steady'))label.textContent=tr('steady');bar.value=50;bar.setAttribute('aria-valuetext',tr('cycleOff'));");
replace("const name=(p>=.77||p<.23)?'Night':p<.31?'Dawn':p<.69?'Daylight':'Dusk';",
 "const name=(p>=.77||p<.23)?tr('night'):p<.31?tr('dawn'):p<.69?tr('day'):tr('dusk');");
replace("const spoken=name+', simulated time '+clock;","const spoken=name+' · '+tr('simTime')+' '+clock;");
replace("label.title='Simulated ecosystem time; actual solar input and temperature follow the model';","label.title=tr('clockInfo');");
replace("toggle.textContent=open?'Hide':'Controls';toggle.setAttribute('aria-label',open?'Hide camera controls':'Show camera controls');",
 "toggle.textContent=open?tr('hide'):tr('controls');toggle.setAttribute('aria-label',open?tr('hideCamera'):tr('showCamera'));");
replace("const labels=['Coastal life','Tropical life','Cold-world life','Temperate life','Desert life'];",
 "const labels=[tr('coast'),tr('tropical'),tr('cold'),tr('temperate'),tr('desert')];");
replace("el('mobile-start-button').textContent='Watch world';",
 "el('mobile-start-button').textContent='Watch world';localizeCompact();");
replace("document.getElementById('scene-status').textContent='Ready to watch · tested starting composition';",
 "document.getElementById('scene-status').textContent=tr('ready');");
replace("'Graphics are checked when you start watching.'","tr('graphicsCheck')");
replace("'Live observation'","tr('graphicsReady')");
replace("'Checking device support…'","tr('graphicsPending')");
replace("btn.textContent=paused?'Resume':'Pause';","btn.textContent=paused?tr('resume'):tr('pause');");
replace("out.textContent='Observe';return;","out.textContent=tr('observe');return;");
replace("out.textContent='Stopped';return;","out.textContent=tr('stopped');return;");
replace("out.textContent=t.sampled?Object.values(t.populations).reduce((a,b)=>a+b,0)+' alive · T '+t.tick:'Observe';",
 "out.textContent=t.sampled?Object.values(t.populations).reduce((a,b)=>a+b,0)+' '+tr('alive')+' · '+tr('tick')+' '+t.tick:tr('observe');");

replace("version: '0.1.0-rdte.20'","version: '0.1.0-rdte.21'");
replace("revision:'r132-mobile-daylight'","revision:'r135-mobile-localization'");
const js=shell.split('<script>')[1]?.split('</script>')[0];
assert.ok(js,'Arena JS source');
const parsed=ts.createSourceFile('r135-arena.js',js,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS);
assert.equal(parsed.parseDiagnostics.length,0,parsed.parseDiagnostics.map(x=>String(x.messageText)).join('; '));
await writeFile(path,shell);
const releasePath='dist/release.json',release=JSON.parse(await readFile(releasePath,'utf8'));
assert.equal(release.arenaVersion,'0.1.0-rdte.20');
Object.assign(release,{version:'0.2.0-rc.12',arenaVersion:'0.1.0-rdte.21',
 qualification:'mobile-observe-english-german-thai-evaluation-not-release',
 notes:'R135 EN/DE/TH compact Observe localization by browser or explicit whitelisted lang query; responsive accessible names/status/clock. Same R132 0.58 display night floor and frozen biological renderer/WASM. Offline/VoiceOver/physical iPhone acceptance pending.',
 channel:'research-only'});
await writeFile(releasePath,JSON.stringify(release,null,2)+'\n');
const swFile=base+'/sw.js',sw=await readFile(swFile,'utf8');
assert.equal(sw.split("'0.1.0-rdte.20'").length,2,'R132 SW version');
await writeFile(swFile,sw.replace("'0.1.0-rdte.20'","'0.1.0-rdte.21'"));
const wasm=await readFile(base+'/compiled.wasm');
assert.equal(createHash('sha256').update(wasm).digest('hex'),'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4');
for(const file of ['webgpu-backend.js','arena-host-contract.js']){
 const s=await readFile(base+'/'+file,'utf8');assert.ok(s.includes("cf32[21] = Math.max(state.deviceProfile === 'observe-lite' ? 0.58 : 0, currentLight().light);"),'R132 display light frozen '+file);
}
console.log('R135: localized compact Observe en/de/th, exact R132 biological model and dual camera unchanged');
