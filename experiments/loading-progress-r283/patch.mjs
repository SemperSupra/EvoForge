// R283 shared loading progress (EvoForge-private #42, owner direction
// 2027-01-02: "the ALife thing needs a simple loading indicator thing
// that shows the loading progress — the others might also if they get
// 'beefier' — probably just make it a thing").
//
// Chained LAST in the integrated package's ALife patch chain: input is
// the exact r281 candidate ALife (sha256 3de8a79b…, chain …demo-nav-r272
// then hybrid-founders-r281). Simulation semantics and the compiled
// wasm are untouched — every change is shell JS around the load path:
//
//  1. The shared EfLoading component (src/ui/chrome.mjs, the single
//     source of truth, marker-delimited EF-LOADING section) is injected
//     verbatim (export prefixes stripped, the contract-test transform)
//     into shell scope. The launcher and the Mosaic app use the same
//     component from chrome.mjs directly.
//  2. A thin glue object, EfLoad283, drives the component from the
//     shell's REAL load events — no timers, no synthetic creep:
//       graphics   probeGraphics() resolves
//       world      registry import + scene definitions prepared
//                  (prepareScene up to buildEcosystem; scene-lab only)
//       ecosystem  buildEcosystem() returns (scene-lab only; without
//                  the scene lab the build happens inside the backend
//                  reset and is honestly part of the engine stage)
//       engine     backend module imported and initialised — this is
//                  where the wasm fetch/compile happens, inside the
//                  backend's worker; the shell cannot see its bytes,
//                  so the stage completes on init resolving and does
//                  not pretend to sub-progress
//       frame      one requestAnimationFrame after init resolves (the
//                  backends render their first frame inside init)
//     Percent reaches 100 only at that frame. failArena dismisses.
//  3. Resets: a capture-phase document click listener for #btn-respawn
//     (registered before the backends' own handlers run) shows the
//     indicator with a rebuild stage; completion is watched on the
//     shell's own signals — resetEpoch advancing past the click-time
//     value with the phase back at running/paused — then the same
//     first-frame step. A 30s watchdog dismisses rather than sticking.
//  4. Probe surface: window.__EF_LOADING__ exposes the event log.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '3de8a79b6e321691f2c29ef45a63eafe272048c8c68efee26cd5d4b86cfde31a');

const rep = (s, from, to, n = 1) => {
  assert.equal(s.split(from).length - 1, n, 'expected exactly ' + n + ' occurrence(s) of: ' + from.slice(0, 90));
  return s.split(from).join(to);
};

let s = original;

// --- 1. The shared component, verbatim from its single source. -------------
const chrome = await readFile('src/ui/chrome.mjs', 'utf8');
const beginMark = '// ==== EF-LOADING-BEGIN', endMark = '// ==== EF-LOADING-END ====';
const bi = chrome.indexOf(beginMark), ei = chrome.indexOf(endMark);
assert.ok(bi >= 0 && ei > bi, 'EF-LOADING markers missing in src/ui/chrome.mjs');
const section = chrome.slice(bi, ei + endMark.length);
const component = section.replace(/^export /gm, '');
assert.ok(component.includes('function createEfLoading('), 'component extraction lost createEfLoading');
assert.ok(component.includes('function efLoadingPercent('), 'component extraction lost efLoadingPercent');
assert.ok(!component.includes('</script'), 'component must not contain a script close tag');
assert.ok(!/^export /m.test(component), 'component must be export-free after stripping');

// --- 2. Glue, injected with the component before prepareScene. -------------
const GLUE = `// --- R283 loading-progress glue (EvoForge-private #42) ---
const EfLoad283=(()=>{
 const events=[];
 const log=(type,detail)=>{events.push(Object.assign({type},detail||{},{t:Math.round(performance.now())}));};
 let ctl=null,watchId=0;
 const FULL=[{id:'graphics',label:'Checking graphics',weight:10},{id:'world',label:'Loading world data',weight:20},{id:'ecosystem',label:'Building ecosystem',weight:20},{id:'engine',label:'Starting simulation',weight:40},{id:'frame',label:'First frame',weight:10}];
 const LITE=[{id:'graphics',label:'Checking graphics',weight:15},{id:'engine',label:'Starting simulation',weight:70},{id:'frame',label:'First frame',weight:15}];
 const RESET=[{id:'ecosystem',label:'Rebuilding world',weight:70},{id:'frame',label:'First frame',weight:30}];
 function stopWatch(){if(watchId){cancelAnimationFrame(watchId);watchId=0;}}
 function start(stages,mode){
  stopWatch();if(ctl){ctl.dismiss();ctl=null;}
  ctl=createEfLoading({label:mode==='reset'?'Resetting ALife':'Loading ALife',stages,onEvent:(type,detail)=>log(type,detail)});
  log('begin',{mode});ctl.begin();ctl.stage(stages[0].id);return ctl;
 }
 function stage(id){if(ctl)ctl.stage(id);}
 function stageDone(id){if(ctl)ctl.completeStage(id);}
 function firstFrame(){
  if(!ctl)return;ctl.stage('frame');
  requestAnimationFrame(()=>{if(!ctl)return;ctl.completeStage('frame');const c=ctl;ctl=null;c.done();log('complete',{});});
 }
 function fail(){stopWatch();if(ctl){const c=ctl;ctl=null;c.fail();}log('fail',{});}
 function beginLoad(){start(sceneLab?FULL:LITE,'load');}
 function beginReset(){
  const epoch0=resetEpoch;start(RESET,'reset');
  const t0=performance.now();
  const poll=()=>{
   if(!ctl)return;
   if(experience.phase==='error'){fail();return;}
   if(resetEpoch>epoch0&&(experience.phase==='running'||experience.phase==='paused')){stageDone('ecosystem');firstFrame();return;}
   if(performance.now()-t0>30000){log('reset-timeout',{});fail();return;}
   watchId=requestAnimationFrame(poll);
  };
  watchId=requestAnimationFrame(poll);
 }
 document.addEventListener('click',e=>{if(e.target&&e.target.id==='btn-respawn')beginReset();},true);
 window.__EF_LOADING__={version:1,events:()=>events.slice(),active:()=>!!ctl,percent:()=>ctl?ctl.percent():null};
 return {beginLoad,stage,stageDone,firstFrame,fail};
})();
// --- R283 loading-progress glue end ---
`;
s = rep(s,
  'async function prepareScene(backend){',
  component + '\n' + GLUE + 'async function prepareScene(backend){');

// --- 3. Load-path hooks (real events only). --------------------------------
s = rep(s,
  "const beginArena=()=>{experience.phase='initializing';return init()",
  "const beginArena=()=>{experience.phase='initializing';EfLoad283.beginLoad();return init()");
s = rep(s,
  "gpuStage='adapter';const adapter=await probeGraphics();if(stopped)return;",
  "gpuStage='adapter';const adapter=await probeGraphics();EfLoad283.stageDone('graphics');if(stopped)return;");
s = rep(s,
  "if(sceneLab){gpuStage='scene admission';await prepareScene(selectedAttempt);if(stopped)return;}",
  "if(sceneLab){gpuStage='scene admission';EfLoad283.stage('world');await prepareScene(selectedAttempt);if(stopped)return;}");
s = rep(s,
  ' const eco=buildEcosystem(),c=new Uint32Array(eco.creatureBuf),g=new Float32Array(eco.genomeBuf),initialCounts=Array(6).fill(0);',
  " EfLoad283.stageDone('world');EfLoad283.stage('ecosystem');\n const eco=buildEcosystem(),c=new Uint32Array(eco.creatureBuf),g=new Float32Array(eco.genomeBuf),initialCounts=Array(6).fill(0);\n EfLoad283.stageDone('ecosystem');");
s = rep(s,
  "gpuStage='backend import';if(selectedAttempt==='webgpu')",
  "gpuStage='backend import';EfLoad283.stage('engine');if(selectedAttempt==='webgpu')");
s = rep(s,
  "if(!stopped)await initCPUWebGL(host);}\n}",
  "if(!stopped)await initCPUWebGL(host);}\n  EfLoad283.stageDone('engine');EfLoad283.firstFrame();\n}");
s = rep(s,
  "function failArena(message,kind='runtime-error') {",
  "function failArena(message,kind='runtime-error') {EfLoad283.fail();");

// Structural assertions: script still balanced, every delta present once.
assert.equal((s.match(/__EF_LOADING__/g) || []).length, 1);
assert.equal((s.match(/function createEfLoading\(/g) || []).length, 1);
assert.equal((s.match(/EfLoad283\.beginLoad\(\)/g) || []).length, 1);
assert.equal((s.match(/EfLoad283\.stageDone\('graphics'\)/g) || []).length, 1);
assert.equal((s.match(/EfLoad283\.stageDone\('ecosystem'\)/g) || []).length, 1);
assert.equal((s.match(/EfLoad283\.firstFrame\(\)/g) || []).length, 1); // init hook (the reset watcher calls the closure-local firstFrame)
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
console.log('R283 patch applied:', H(original), '->', H(s));
