// R263 coverage fixes (EvoForge-private #33; owner check receipt #31
// comment 7941964610). Chained AFTER experiments/follow-centroid-r262/
// patch.mjs in the integrated package; input is the exact r262 output
// (sha256 086d065c…). Visibility/honesty layer only, plus CR-1; the
// simulation and the wasm are untouched (hash-asserted in the workflow).
//
// D-01 (audit S-1): the spawn arm status never named the species being
// placed. The spawn arm feedback (chooseWorldControl, the path used by
// the spawn panel's Aim button) now names the species selected in
// #spawn-species and points at where to change it, and changing the
// select while the spawn tool is armed re-states the status with the
// new species. (The rail half of S-1 is superseded by CR-1 below: the
// plant rail slot is now Fertilize, so the panel aim is the spawn
// tool's point of use.)
//
// D-02 (audit S-2): meteor countdown + cancel lived only inside the
// closed-by-default strike panel. A chip (#meteor-chip) now sits next
// to the always-visible #tool-status in the world-tool dock: while a
// meteor is in countdown it shows the ticks to descent and a Cancel
// button (wired to the same cancelStrike() as the panel button); in
// descent it reads "Meteor descending · too late to cancel" with the
// button disabled; with no pending meteor it is hidden. strikeStatus()
// (already called on every intervention step and state change) keeps
// the chip current.
//
// D-03: the WP-D resume offer was inserted only into the start dialog,
// which the desktop Play journey never shows (auto-start), so a reload
// silently started fresh. offerCheckpointResume() now branches: when
// the scene-lab dialog is not the journey (!sceneLab), the same offer
// (same honest wording, same applyCheckpoint path) is placed in the
// Session and evidence section (#world-session) that desktop Play
// actually renders.
//
// D-04 (audit S-3): arena-family presses were silent in both
// directions. The refusal (crater or pending meteor) is now mirrored
// to the always-visible #tool-status via directToolFeedback, and a
// successful press states the split the audit established: live-
// rendered parameters (water, temperature, tide, gravity, bowl) apply
// now; pillar layout and terrain rebuild at the next world reset.
//
// CR-1 (owner change request, #33 spec): the plant rail slot becomes
// Fertilize. Arming sets worldTool='fertilize'; a terrain tap feeds
// flora locally: +450 to every flora cell whose centre lies within
// 1.6 world units of the tap, clamped at the 1000/cell cap (the same
// clamp as the WGSL addFlora), with a 24-sim-tick cooldown whose
// remaining ticks are named on refusal. Species spawning is unchanged
// and remains available via the spawn panel (#spawn-aim / #spawn-apply,
// #spawn-species) and the dedicated Swarm Worms button.
//   WebGPU path: the flora buffer (host floraBufferRef, usage
//   STORAGE|COPY_DST) has no CPU readback, so the boost is applied by
//   a small page-side compute kernel created on the shared gpuDevice:
//   per-cell read-modify-write min(1000, v+450) inside the radius,
//   using the shader's own world->cell mapping (span = 2*arenaRadius+1,
//   cell centre at (g+0.5)/128 of the span). Queue submission from the
//   click handler serialises with the backend's frame submits exactly
//   like the existing Bloom writeBuffer write.
//   WebGL2/CPU path: honest refusal. That backend keeps flora inside
//   the WASM worker, whose existing command set (reset / bloom / step)
//   offers no local write — bloom is whole-grid only — and the page
//   holds no flora handle. Rather than silently no-op or fire a
//   global bloom the user did not ask for, the tool reports plainly
//   in #tool-status that local flora feeding needs the WebGPU
//   backend. (A worker-side floraBoost command is the recorded
//   follow-up; it would expand the qualified changed-file set beyond
//   the established index.html-only patch surface.)
//   Persistence honesty: the boost lives in the running sim's flora
//   grid until grazed/regrown, like Bloom; it is NOT carried by the
//   WP-D checkpoint, and the success status says so.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '086d065c4df349ce87545d935c502eca9b36969d92aa0c98fb350e5c666f853b'); // exact r262 output

let s = original;
function rep(a, b) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); }

// --- CR-1: rail slot relabel (id and WP-E data-testid hook unchanged;
// the sprout icon stays, per the #33 spec). ---
rep('<button id="direct-spawn" data-testid="tool-spawn" type="button" title="Place species spawn" aria-label="Place species spawn" aria-pressed="false">',
    '<button id="direct-spawn" data-testid="tool-spawn" type="button" title="Fertilize · tap terrain to feed flora" aria-label="Fertilize · tap terrain to feed flora" aria-pressed="false">');

// --- D-02: meteor chip markup next to the always-visible tool status. ---
rep('<span id="tool-status" role="status" aria-live="polite">Navigation · no armed tool</span>',
    '<span id="tool-status" role="status" aria-live="polite">Navigation · no armed tool</span>\n    <span id="meteor-chip" role="status" hidden><span id="meteor-chip-text"></span> <button id="meteor-cancel" data-testid="meteor-cancel" type="button">Cancel meteor</button></span>');

// --- D-02: strikeStatus() keeps the chip current (countdown text,
// descent honesty, hidden when nothing is pending). ---
rep("strikeEl('strike-cancel').disabled=mode!=='play'||p?.phase!=='countdown';",
    "strikeEl('strike-cancel').disabled=mode!=='play'||p?.phase!=='countdown';\n const chip=strikeEl('meteor-chip');\n if(chip){const chipCancel=strikeEl('meteor-cancel');\n  if(p&&p.phase==='countdown'){chip.hidden=false;strikeEl('meteor-chip-text').textContent='Meteor · '+(p.launchAt-strikeWorld.tick)+' ticks to descent ·';if(chipCancel)chipCancel.disabled=mode!=='play';}\n  else if(p){chip.hidden=false;strikeEl('meteor-chip-text').textContent='Meteor descending · too late to cancel';if(chipCancel)chipCancel.disabled=true;}\n  else chip.hidden=true;}");

// --- D-02: the chip's Cancel button runs the same cancel path. ---
rep("strikeEl('strike-cancel').onclick=()=>cancelStrike();",
    "strikeEl('strike-cancel').onclick=()=>cancelStrike();strikeEl('meteor-cancel').onclick=()=>cancelStrike();");

// --- CR-1 + D-01 helpers, inserted before chooseWorldControl. ---
rep('function chooseWorldControl(tool){',
`// R263_COVERAGE_FIXES_BEGIN
// D-01: name the species the spawn tool will place (the #spawn-species
// option text is the product's own species naming).
function spawnSpeciesName(){const sel=worldEl('spawn-species');if(!sel)return 'species';const opt=sel.options&&sel.selectedIndex>=0?sel.options[sel.selectedIndex]:null;return opt?opt.textContent.trim():('species '+(sel.value||''));}
// CR-1 Fertilize (EvoForge-private #33): local flora feeding. The boost
// is sim-transient (grazed/regrown away, like Bloom) and is not carried
// by the WP-D checkpoint; the status texts say so.
const FERTILIZE_RADIUS=1.6,FERTILIZE_AMOUNT=450,FERTILIZE_COOLDOWN=24;
const fertilizeState={readyTick:-Infinity};
let fertilizePipeline=null;
function chooseFertilize(){assertPlay();if(state.camPitch<0)throw Error('Return to the surface');disarmTool();state.worldTool='fertilize';showWorldTools(false,true);syncDirectRail();canvasEl.style.cursor='crosshair';strikeEl('tool-navigate').setAttribute('aria-pressed','false');directToolFeedback('Fertilize · tap terrain to feed flora · +'+FERTILIZE_AMOUNT+' within '+FERTILIZE_RADIUS+' · not saved in checkpoints');}
function fertilizeBoostGpu(cx,cz){
 const device=gpuDevice;
 if(!fertilizePipeline){
  const module=device.createShaderModule({code:'struct P{cx:f32,cz:f32,radius:f32,span:f32,amount:u32,dim:u32,pad0:u32,pad1:u32};@group(0)@binding(0)var<storage,read_write> flora:array<u32>;@group(0)@binding(1)var<uniform> p:P;@compute@workgroup_size(256)fn main(@builtin(global_invocation_id) gid:vec3<u32>){let i=gid.x;if(i>=p.dim*p.dim){return;}let gx=i%p.dim;let gz=i/p.dim;let wx=(f32(gx)+0.5)/f32(p.dim)*p.span-p.span*0.5;let wz=(f32(gz)+0.5)/f32(p.dim)*p.span-p.span*0.5;let dx=wx-p.cx;let dz=wz-p.cz;if(dx*dx+dz*dz<=p.radius*p.radius){flora[i]=min(1000u,flora[i]+p.amount);}}'});
  fertilizePipeline=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'main'}});
 }
 const params=new ArrayBuffer(32),pf=new Float32Array(params),pu=new Uint32Array(params);
 pf[0]=cx;pf[1]=cz;pf[2]=FERTILIZE_RADIUS;pf[3]=state.arenaRadius*2+1;pu[4]=FERTILIZE_AMOUNT;pu[5]=GRID_DIM;
 const uniformBuffer=device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 device.queue.writeBuffer(uniformBuffer,0,params);
 const bindGroup=device.createBindGroup({layout:fertilizePipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:floraBufferRef}},{binding:1,resource:{buffer:uniformBuffer}}]});
 const encoder=device.createCommandEncoder();const pass=encoder.beginComputePass();pass.setPipeline(fertilizePipeline);pass.setBindGroup(0,bindGroup);pass.dispatchWorkgroups(Math.ceil(GRID_DIM*GRID_DIM/256));pass.end();
 device.queue.submit([encoder.finish()]);
}
function fertilizeAt(x,z){
 try{assertPlay();}catch(e){directToolFeedback('Not applied · '+e.message);return null;}
 if(state.camPitch<0){directToolFeedback('Not applied · Return to the surface to fertilize');return null;}
 if(stopped||!['running','paused'].includes(experience.phase)){directToolFeedback('Not applied · Resume a running arena first');return null;}
 if(!Number.isFinite(x)||!Number.isFinite(z)||Math.hypot(x,z)>state.arenaRadius){directToolFeedback('Not applied · Fertilize target must be terrain inside the arena');return null;}
 const remain=fertilizeState.readyTick-strikeWorld.tick;
 if(remain>0){directToolFeedback('Not applied · Fertilize ready in '+remain+' ticks');return null;}
 if(!(gpuDevice&&floraBufferRef)){directToolFeedback('Not applied · Fertilize is unavailable on the WebGL2 compatibility backend · local flora feeding needs the WebGPU backend');return null;}
 try{fertilizeBoostGpu(x,z);}catch(e){directToolFeedback('Not applied · Fertilize failed on this device · '+String(e&&e.message||e));return null;}
 fertilizeState.readyTick=strikeWorld.tick+FERTILIZE_COOLDOWN;
 directToolFeedback('Fertilized · flora +'+FERTILIZE_AMOUNT+' near ('+x.toFixed(1)+', '+z.toFixed(1)+') · lasts until grazed · not saved in checkpoints');
 logEvent('FERTILIZE: local flora boost +'+FERTILIZE_AMOUNT+' near '+x.toFixed(1)+', '+z.toFixed(1));
 viewDirty=true;
 return {ok:true,tool:'fertilize',x,z};
}
// R263_COVERAGE_FIXES_END
function chooseWorldControl(tool){`);

// --- D-01: the spawn arm status names the current species. ---
rep("directToolFeedback((tool==='spawn'?'Spawn placement':'Attraction beacon · '+worldEl('laser-scope').value+' · no heat')+' · select terrain or Escape');",
    "directToolFeedback((tool==='spawn'?('Spawn · '+spawnSpeciesName()+' · change species in the spawn panel'):('Attraction beacon · '+worldEl('laser-scope').value+' · no heat'))+' · select terrain or Escape');");

// --- D-01: changing the species select while armed re-states it. ---
rep("worldEl('spawn-species').onchange=syncSpawnTools;",
    "worldEl('spawn-species').onchange=()=>{syncSpawnTools();if(state.worldTool==='spawn'&&!wormsFixed)directToolFeedback('Spawn · '+spawnSpeciesName()+' · select terrain or Escape · change species in the spawn panel');};");

// --- CR-1: the rail button arms Fertilize, not spawn. ---
rep("strikeEl('direct-spawn').onclick=()=>worldAction(()=>chooseWorldControl('spawn'));",
    "strikeEl('direct-spawn').onclick=()=>worldAction(()=>chooseFertilize());");

// --- CR-1: rail pressed-state tracks the fertilize tool; the worms
// override that repurposed the plant button's pressed state is gone. ---
rep("[['direct-beacon','laser'],['direct-spawn','spawn'],['direct-lightning','lightning'],['direct-meteor','meteor']]",
    "[['direct-beacon','laser'],['direct-spawn','fertilize'],['direct-lightning','lightning'],['direct-meteor','meteor']]");
rep("if(state.worldTool==='spawn')strikeEl('direct-spawn').setAttribute('aria-pressed',String(!wormsFixed));",
    "");

// --- CR-1: target application routes fertilize before the generic
// below-surface guard so its refusals are spoken in its own words. ---
rep("function applyWorldTarget(tool,x,z){if(state.camPitch<0)return null;",
    "function applyWorldTarget(tool,x,z){if(tool==='fertilize')return fertilizeAt(x,z);if(state.camPitch<0)return null;");

// --- CR-1: canvas taps and the panel Place button leave fertilize
// feedback to fertilizeAt (it speaks for success and refusal alike)
// and keep the tool armed for the next spot. ---
rep("const tool=state.worldTool;const applied=applyWorldTarget(tool,strikeHover.x,strikeHover.z);if(applied&&tool!=='laser'){const label=tool==='spawn'&&wormsFixed?'Swarm Worms spawn':tool;disarmTool();directToolFeedback(label+' applied');}",
    "const tool=state.worldTool;const applied=applyWorldTarget(tool,strikeHover.x,strikeHover.z);if(applied&&tool!=='laser'&&tool!=='fertilize'){const label=tool==='spawn'&&wormsFixed?'Swarm Worms spawn':tool;disarmTool();directToolFeedback(label+' applied');}");
rep("const tool=state.worldTool;const applied=applyWorldTarget(tool,Number(strikeEl('strike-x').value),Number(strikeEl('strike-z').value));if(applied&&tool!=='laser'){const note=(tool==='meteor'||tool==='lightning')?strikeMessage:'';disarmTool();if(note)directToolFeedback(note);}",
    "const tool=state.worldTool;const applied=applyWorldTarget(tool,Number(strikeEl('strike-x').value),Number(strikeEl('strike-z').value));if(applied&&tool!=='laser'&&tool!=='fertilize'){const note=(tool==='meteor'||tool==='lightning')?strikeMessage:'';disarmTool();if(note)directToolFeedback(note);}");

// --- CR-1: the hover ring previews the fertilize radius. ---
rep("ring(strikeHover.x,strikeHover.z,state.worldTool==='spawn'?.45:state.worldTool==='laser'?.65:strikeProfiles[strikeTool].radius,'rgba(255,220,150,.55)',1)",
    "ring(strikeHover.x,strikeHover.z,state.worldTool==='fertilize'?1.6:state.worldTool==='spawn'?.45:state.worldTool==='laser'?.65:strikeProfiles[strikeTool].radius,'rgba(255,220,150,.55)',1)");

// --- D-04: family refusal mirrored to the visible status; a
// successful press states the live-now vs rebuild-at-reset split. ---
rep("if(strikeWorld.pending||strikeWorld.craters.length){strikeMessage='Reset world before changing arena family.';strikeStatus();return;}",
    "if(strikeWorld.pending||strikeWorld.craters.length){strikeMessage='Reset world before changing arena family.';strikeStatus();directToolFeedback('Not applied · Reset world before changing arena family.');return;}");
rep("logEvent(`Switched Parametric Arena Family #${f + 1}`);",
    "directToolFeedback('Arena family '+(f+1)+' set · water, temperature, tide, gravity and bowl apply now · pillar layout and terrain rebuild at the next world reset');\n    logEvent(`Switched Parametric Arena Family #${f + 1}`);");

// --- D-03: desktop Play gets the resume offer in the Session section;
// the dialog insertion is unchanged where the dialog is the journey. ---
rep('function offerCheckpointResume(){',
`// R263 (D-03): desktop Play never presents the start dialog, so the
// WP-D offer is placed in the Session and evidence section instead —
// same wording, same applyCheckpoint path, reachable on the real
// desktop journey (world already auto-started; the click polls for a
// running arena exactly like the dialog flow polls for Start).
function offerCheckpointResumePanel(cp){const section=document.getElementById('world-session');if(!section||document.getElementById('checkpoint-resume'))return;const content=section.querySelector('.hud-content')||section;
 const note=document.createElement('p');note.id='checkpoint-note';note.style.cssText='line-height:1.5;margin:0 0 12px';
 note.textContent='A saved world setup is available (tick '+cp.tick+', saved '+String(cp.savedAt).slice(0,19).replace('T',' ')+'). Resuming restores the world seed, settings, controls, terrain and camera. Creatures restart from the seed - evolution does not carry over.';
 const btn=document.createElement('button');btn.id='checkpoint-resume';btn.type='button';btn.textContent='Resume last world setup';btn.style.cssText='min-height:44px;padding:10px 14px;margin-bottom:12px';
 btn.addEventListener('click',()=>{btn.disabled=true;btn.textContent='Resuming...';const iv=setInterval(()=>{if(['running','paused'].includes(experience.phase)&&resetFnRef){clearInterval(iv);const r=applyCheckpoint();note.textContent=r&&r.ok?'World setup resumed. Creatures restarted from the seed.':'Resume failed: '+((r&&r.reason)||'unknown');if(!r||!r.ok){btn.disabled=false;btn.textContent='Resume last world setup';}}},500);setTimeout(()=>clearInterval(iv),180000);});
 content.appendChild(note);content.appendChild(btn);}
function offerCheckpointResume(){`);
rep("function offerCheckpointResume(){const cp=readCheckpoint();if(!cp||mode!=='play')return;const anchor=document.getElementById('mobile-start-button');",
    "function offerCheckpointResume(){const cp=readCheckpoint();if(!cp||mode!=='play')return;if(!sceneLab){offerCheckpointResumePanel(cp);return;}const anchor=document.getElementById('mobile-start-button');");

assert.ok(s.includes('id="meteor-chip"'), 'meteor chip missing');
assert.ok(s.includes("id=\"meteor-cancel\""), 'meteor cancel button missing');
assert.ok(s.includes('function fertilizeAt('), 'fertilizeAt missing');
assert.ok(s.includes("state.worldTool='fertilize'"), 'fertilize arm missing');
assert.ok(s.includes('offerCheckpointResumePanel(cp)'), 'desktop resume offer missing');
assert.ok(s.includes('Spawn · '+''), 'spawn species feedback missing');
assert.ok(!s.includes("title=\"Place species spawn\""), 'stale spawn label present');
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
await mkdir('coverage-fixes-r263-evidence', { recursive: true });
await writeFile('coverage-fixes-r263-evidence/patch.json', JSON.stringify({
  scope: 'R263 coverage fixes (EvoForge-private #33 D-01..D-04 + CR-1): spawn arm status names the selected species and follows select changes; meteor countdown + Cancel mirrored to an always-visible chip beside #tool-status (same cancelStrike path; descent states too-late honestly); WP-D resume offer reachable in desktop Play via the Session section (same honest partial-restore wording and applyCheckpoint path); arena-family presses give visible two-part feedback (live-rendered params now, layout/terrain at next reset) and the crater/pending refusal is mirrored to #tool-status; CR-1 turns the plant rail slot into Fertilize (local flora +450 within 1.6 world units, cap 1000, 24-tick cooldown) via a page-side WebGPU compute kernel on the shared device, with a plainly-worded honest refusal on the WebGL2/CPU backend whose WASM-worker command set has no local flora write. Species spawning unchanged via the spawn panel and the Swarm Worms button. No simulation, RPC schema, or wasm change.',
  before: H(original), after: H(s)
}, null, 2));
console.log('R263 patch applied:', H(original), '->', H(s));
