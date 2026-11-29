// R132: Review-only projection on the frozen R130 Observe candidate.
// No ecological kernel, time-step, organism, or graphics admission changes.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import ts from 'typescript';

const site = 'dist/experiences/alife';
const path = site + '/index.html';
let shell = await readFile(path, 'utf8');
assert.ok(shell.includes("version: '0.1.0-rdte.19'"), 'Requires exact R130 projection');
const replace = (oldText, nextText) => {
  assert.equal(shell.split(oldText).length, 2, 'Missing/ambiguous projection anchor: ' + oldText.slice(0, 100));
  shell = shell.replace(oldText, () => nextText);
};

const css = [
  '<style id="mobile-daylight-r132-style">',
  'body.observe-lite #lite-toolbar{gap:4px}',
  'body.observe-lite #lite-cycle{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;align-items:stretch;text-align:center}',
  'body.observe-lite #lite-day-phase{font:600 12px/1.2 system-ui;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f4f7fa}',
  'body.observe-lite #lite-day-progress{width:100%;height:5px;accent-color:#f3cf83}',
  'body.observe-lite #lite-state{flex:0 0 auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;color:#cbd8e4}',
  'body.observe-lite #lite-docks[hidden]{display:none!important}',
  'body.observe-lite #lite-docks{position:fixed;inset:0;z-index:29;pointer-events:none}',
  'body.observe-lite #lite-docks .lite-pad{position:absolute;top:calc(50% + 20px);transform:translateY(-50%);display:grid;grid-template-columns:repeat(2,44px);gap:4px;padding:4px;border:1px solid rgba(185,213,227,.45);border-radius:10px;background:rgba(15,30,43,.72)}',
  'body.observe-lite #lite-pad-left{left:calc(5px + env(safe-area-inset-left))}',
  'body.observe-lite #lite-pad-right{right:calc(5px + env(safe-area-inset-right))}',
  'body.observe-lite #lite-docks #lite-pad-solo{grid-template-columns:repeat(3,44px);left:calc(5px + env(safe-area-inset-left))}',
  'body.observe-lite #lite-docks[data-hand="right"] #lite-pad-solo{left:auto;right:calc(5px + env(safe-area-inset-right))}',
  'body.observe-lite #lite-docks[data-hand="both"] #lite-pad-solo,body.observe-lite #lite-docks[data-hand="left"] #lite-pad-left,body.observe-lite #lite-docks[data-hand="left"] #lite-pad-right,body.observe-lite #lite-docks[data-hand="right"] #lite-pad-left,body.observe-lite #lite-docks[data-hand="right"] #lite-pad-right{display:none}',
  'body.observe-lite #lite-docks .lite-pad button{pointer-events:auto;display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:44px;height:44px;min-width:44px;min-height:44px;padding:0;border-radius:8px;background:rgba(35,61,77,.93);border:1px solid #87aabd;color:white;font:700 21px system-ui;touch-action:manipulation}',
  'body.observe-lite #lite-docks .lite-pad button:active{background:#52738a}',
  'body.observe-lite #lite-docks .lite-pad button:focus-visible,body.observe-lite #lite-hand:focus-visible{outline:3px solid #f3cf83;outline-offset:1px}',
  'body.observe-lite #lite-side-label{position:absolute;bottom:calc(4px + env(safe-area-inset-bottom));left:calc(5px + env(safe-area-inset-left));pointer-events:auto;display:flex;align-items:center;gap:5px;padding:4px 6px;background:rgba(15,30,43,.92);color:white;border-radius:8px;font:12px system-ui;white-space:nowrap}',
  'body.observe-lite #lite-docks[data-hand="left"] #lite-side-label{left:auto;right:calc(5px + env(safe-area-inset-right))}',
  'body.observe-lite #lite-hand{min-height:44px;padding:0 4px;max-width:130px;color:white;background:#253f50;border:1px solid #87aabd;border-radius:6px;font:13px system-ui}',
  '@media(orientation:portrait){body.observe-lite #lite-docks .lite-pad{top:calc(66px + env(safe-area-inset-top));transform:none}}',
  '@media(max-width:375px){body.observe-lite #lite-day-phase{font-size:11px}body.observe-lite #lite-toolbar button,body.observe-lite #lite-toolbar a{padding:4px 5px;font-size:12px}}',
  '</style>'
].join('\n');
replace('</head>', css + '\n</head>');

const dock = [
  '<div id="lite-cycle" role="group" aria-label="Simulation daylight clock">',
  '<span id="lite-day-phase">Daylight</span>',
  '<progress id="lite-day-progress" max="100" value="50" aria-label="Time through simulated day"></progress>',
  '<output id="lite-state">Observe</output></div>',
  '<button id="lite-pause" disabled>Pause</button>',
  '<button id="lite-controls-toggle" type="button" aria-expanded="false" aria-controls="lite-docks">Controls</button>',
  '</nav>',
  '<section id="lite-docks" hidden data-hand="both" role="group" aria-label="Optional camera controls">',
  '<div id="lite-pad-left" class="lite-pad" role="group" aria-label="Left thumb: pan">',
  '<button type="button" data-pan="up" aria-label="Pan up">↑</button>',
  '<button type="button" data-pan="down" aria-label="Pan down">↓</button>',
  '<button type="button" data-pan="left" aria-label="Pan left">←</button>',
  '<button type="button" data-pan="right" aria-label="Pan right">→</button></div>',
  '<div id="lite-pad-right" class="lite-pad" role="group" aria-label="Right thumb: orbit and zoom">',
  '<button type="button" data-cam="left" aria-label="Orbit left">↶</button>',
  '<button type="button" data-cam="right" aria-label="Orbit right">↷</button>',
  '<button type="button" data-cam="in" aria-label="Zoom in">+</button>',
  '<button type="button" data-cam="out" aria-label="Zoom out">−</button>',
  '<button type="button" data-cam="home" aria-label="Reset camera">⌂</button>',
  '<button type="button" data-cam="top" aria-label="Top view">⊙</button></div>',
  '<div id="lite-pad-solo" class="lite-pad" role="group" aria-label="Single thumb: pan, orbit and zoom">',
  '<button type="button" data-cam="left" aria-label="Orbit left">↶</button>',
  '<button type="button" data-pan="up" aria-label="Pan up">↑</button>',
  '<button type="button" data-cam="right" aria-label="Orbit right">↷</button>',
  '<button type="button" data-pan="left" aria-label="Pan left">←</button>',
  '<button type="button" data-cam="home" aria-label="Reset camera">⌂</button>',
  '<button type="button" data-pan="right" aria-label="Pan right">→</button>',
  '<button type="button" data-cam="out" aria-label="Zoom out">−</button>',
  '<button type="button" data-pan="down" aria-label="Pan down">↓</button>',
  '<button type="button" data-cam="in" aria-label="Zoom in">+</button></div>',
  '<label id="lite-side-label" for="lite-hand">Control layout <select id="lite-hand">',
  '<option value="both">Two thumbs</option><option value="left">Left thumb</option>',
  '<option value="right">Right thumb</option></select></label></section>'
].join('');
replace('<output id="lite-state">Starting…</output><button id="lite-pause" disabled>Pause</button><button id="lite-home">Reset view</button></nav>', dock);

const behavior = [
  '// Separate simulated clock from wall-clock time; never change ecology or simulation phase.',
  'function refreshLiteDaylight(){',
  " if(!observeLite)return;",
  " const label=document.getElementById('lite-day-phase'),bar=document.getElementById('lite-day-progress');",
  ' if(!label||!bar)return;',
  ' const day=currentLight();',
  " if(!day.enabled||!Number.isFinite(day.phase)){if(label.textContent!=='Steady daylight')label.textContent='Steady daylight';bar.value=50;bar.setAttribute('aria-valuetext','Day cycle disabled');return;}",
  ' const p=day.phase,mins=Math.floor(p*1440)%1440;',
  " const clock=String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');",
  " const name=(p>=.77||p<.23)?'Night':p<.31?'Dawn':p<.69?'Daylight':'Dusk';",
  " const next=name+' · '+clock;",
  ' if(label.textContent!==next)label.textContent=next;',
  ' const pct=Math.floor(p*100);if(bar.value!==pct)bar.value=pct;',
  " const spoken=name+', simulated time '+clock;",
  " if(bar.getAttribute('aria-valuetext')!==spoken)bar.setAttribute('aria-valuetext',spoken);",
  " label.title='Simulated ecosystem time; actual solar input and temperature follow the model';",
  '}',
  '// Buttons invoke existing camera authority. Touch gestures remain attached to the canvas.',
  'function setupLiteControls(){',
  " const panel=document.getElementById('lite-docks'),toggle=document.getElementById('lite-controls-toggle'),hand=document.getElementById('lite-hand');",
  " const storageKey='evoforge:observe-control-layout-r132';",
  " let remembered='both';try{remembered=localStorage.getItem(storageKey)||'both';}catch{}",
  " const choose=v=>{const side=['both','left','right'].includes(v)?v:'both';panel.dataset.hand=side;hand.value=side;try{localStorage.setItem(storageKey,side);}catch{}};",
  ' choose(remembered);hand.addEventListener("change",()=>choose(hand.value));',
  " toggle.addEventListener('click',()=>{const open=panel.hidden;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'Hide':'Controls';toggle.setAttribute('aria-label',open?'Hide camera controls':'Show camera controls');});",
  " for(const btn of panel.querySelectorAll('[data-cam]'))btn.addEventListener('click',()=>document.getElementById('cam-'+btn.dataset.cam).click());",
  " const delta={left:[-36,0],right:[36,0],up:[0,-36],down:[0,36]};",
  " for(const btn of panel.querySelectorAll('[data-pan]'))btn.addEventListener('click',()=>{const d=delta[btn.dataset.pan];panView(d[0],d[1]);});",
  '}'
].join('\n') + '\n';
replace('function setupLiteScene(applyStarter){', behavior + 'function setupLiteScene(applyStarter){');
replace(" el('lite-home').onclick=()=>el('cam-home').click();", " setupLiteControls();refreshLiteDaylight();window.setInterval(()=>{if(!document.hidden)refreshLiteDaylight();},1000);");
// Same frame sample updates the clock without adding any GPU/CPU compute pass.
replace(" if(observeLite){refreshLite();return;}", " if(observeLite){refreshLite();refreshLiteDaylight();return;}");
replace("version: '0.1.0-rdte.19'", "version: '0.1.0-rdte.20'");
replace("revision:'r130-mobile-observe'", "revision:'r132-mobile-daylight'");

const inner = shell.split('<script>')[1]?.split('</script>')[0];
assert.ok(inner);
const parsed=ts.createSourceFile('arena-r132.js',inner,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS);
assert.equal(parsed.parseDiagnostics.length,0,parsed.parseDiagnostics.map(d=>d.messageText).join('; '));
await writeFile(path,shell);

// Display-only illumination is packed in the shared camera uniform for BOTH
// real backends. Solar irradiance, the thermal cycle, and WASM kernels are untouched.
const lightingOld = 'cf32[21] = currentLight().light;';
const lightingNew = "cf32[21] = Math.max(state.deviceProfile === 'observe-lite' ? 0.58 : 0, currentLight().light);";
for(const filename of ['arena-host-contract.js','webgpu-backend.js']){
  const file=site+'/'+filename;
  const original=await readFile(file,'utf8');
  assert.equal(original.split(lightingOld).length,2,'Camera light ABI anchor in '+filename);
  await writeFile(file,original.replace(lightingOld,lightingNew));
}
const swFile=site+'/sw.js',oldSW=await readFile(swFile,'utf8');
assert.equal(oldSW.split("'0.1.0-rdte.19'").length,2,'SW identity');
await writeFile(swFile,oldSW.replace("'0.1.0-rdte.19'","'0.1.0-rdte.20'"));
const manifestFile='dist/release.json',manifest=JSON.parse(await readFile(manifestFile,'utf8'));
assert.equal(manifest.arenaVersion,'0.1.0-rdte.19');
Object.assign(manifest,{version:'0.2.0-rc.11',arenaVersion:'0.1.0-rdte.20',channel:'research-only',
  qualification:'mobile-daylight-navigation-evaluation-not-release',
  notes:'R132 visible day/dusk/night/dawn simulated clock; camera-only minimum night light .58 in Observe-lite; collapsed responsive left/right and single-thumb controls. Same R122 model/WASM, unmodified biological time/irradiance, physical iPhone acceptance pending.'});
await writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n');
const wasm=await readFile(site+'/compiled.wasm');
assert.equal(createHash('sha256').update(wasm).digest('hex'),'6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4');
console.log('R132_PROJECTED night visibility + read-only clock + optional orientation-aware controls; unchanged R122 WASM');