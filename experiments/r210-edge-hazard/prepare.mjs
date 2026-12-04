// R210 derived research candidate only. Explicitly version the biological change.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const site='paired/edge/dist/experiences/alife';
const H=b=>createHash('sha256').update(b).digest('hex');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'missing/duplicate anchor '+a.slice(0,100));return s.replace(a,()=>b);};
const patch=async(path,edits)=>{let s=await readFile(path,'utf8');for(const [a,b] of edits)s=replace(s,a,b);await writeFile(path,s);};
const old='    let remaining=e-min(e,burn);';
const next='    var remaining=e-min(e,burn);\n    // Edge exposure is independent of retaining/open topology. Quantized controls.\n    let edgeCode=u32(params.weatherForce.w);\n    if(edgeCode>0u){\n      let edgeWidth=f32(edgeCode/101u)*0.01;\n      let edgeIntensity=f32(edgeCode%101u)*0.01;\n      let edgeStart=params.arena.radius*(1.0-edgeWidth);\n      let exposure=clamp((radial-edgeStart)/max(0.01,params.arena.radius*edgeWidth),0.0,1.0);\n      if(exposure>0.0){\n        let debit=min(remaining,u32(round(8.0*edgeIntensity*exposure)));\n        remaining-=debit;\n        atomicAdd(&stats[46u],debit);\n        atomicAdd(&stats[47u],1u);\n      }\n    }';
const oldSHA='f671fb5a3926fc5e12ff993935d02d5ac7cd63e1893aafad1fc3f129147744bb',newSHA='6b0fddaff57b26cc6e32fbc902a2cbc7f606fc19e9dd74a0bdb863bff82adb25';
function shader(s){const extract=n=>s.split('const WGSL_'+n+' = /* wgsl */'+String.fromCharCode(96))[1].split(String.fromCharCode(96)+';')[0];return extract('COMPUTE').replace('$'+'{WGSL_CRATERS}',extract('CRATERS'));}
for(const file of ['public/experiences/alife/index.html',site+'/webgpu-backend.js']){
 const s=await readFile(file,'utf8');assert.equal(H(shader(s)),oldSHA);
 const v=replace(s,old,next);assert.equal(H(shader(v)),newSHA);await writeFile(file,v);
}
await patch('scripts/lower-arena-compute.mjs',[[oldSHA,newSHA],["stats:'46'","stats:'48'"]]);
const counter='eruptionMineralInput:arr[45]';
const counters='eruptionMineralInput:arr[45],edgeEnergyDebited:arr[46],edgeExposureTicks:arr[47]';
await patch(site+'/webgpu-backend.js',[
 ['size: 184, usage: GPUBufferUsage.STORAGE','size: 192, usage: GPUBufferUsage.STORAGE'],
 ['size: 184, usage: GPUBufferUsage.MAP_READ','size: 192, usage: GPUBufferUsage.MAP_READ'],
 ['new Uint32Array(46)','new Uint32Array(48)'],
 ['statsReadBuffer, 0, 184','statsReadBuffer, 0, 192'],
 [counter,counters]
]);
await patch(site+'/arena-host-contract.js',[['8:new Uint32Array(46)','8:new Uint32Array(48)'],[counter,counters]]);
await patch(site+'/arena-wasm-worker.js',[['16384*4*5,184]','16384*4*5,192]']]);
const path=site+'/index.html';let html=await readFile(path,'utf8');
const edits=[
 ["function createEnvironment(){return {edge:'closed',toxicity:0","function createEnvironment(){return {edge:'closed',edgeHazard:0,edgeBand:10,toxicity:0"],
 ["return {edge:e.edge,toxicity:e.toxicity","return {edge:e.edge,edgeHazard:e.edgeHazard,edgeBand:e.edgeBand,toxicity:e.toxicity"],
 ["keys(q,['edge','toxicity','weather','eruption']);","keys(q,['edge','edgeHazard','edgeBand','toxicity','weather','eruption']);\n  if(q.edgeHazard!==undefined)e.edgeHazard=integer(q.edgeHazard,0,100,'edge hazard percent');\n  if(q.edgeBand!==undefined)e.edgeBand=integer(q.edgeBand,5,25,'edge band percent');"],
 ["out.set([v.windX,v.windZ,v.vortex,0],184);","out.set([v.windX,v.windZ,v.vortex,v.edgeBand*101+v.edgeHazard],184);"],
 ["Open outer cliff (creatures can fall off)</label>","Open outer cliff (creatures can fall off)</label>\n<label for=\"edge-hazard\">Outer rim stress (%)</label><input id=\"edge-hazard\" type=\"range\" min=\"0\" max=\"100\" step=\"1\" value=\"0\" aria-describedby=\"edge-risk-note\"><output id=\"edge-hazard-value\" for=\"edge-hazard\">0%</output>\n<label for=\"edge-band\">Hazard band (% of radius)</label><input id=\"edge-band\" type=\"range\" min=\"5\" max=\"25\" step=\"1\" value=\"10\" aria-describedby=\"edge-risk-note\"><output id=\"edge-band-value\" for=\"edge-band\">10%</output>\n<p id=\"edge-risk-note\">Graded outer-rim energy stress, independent of the cliff. Zero adds no cost. Experimental 0–8 energy units per creature per simulation tick; inner Ringworld rim unchanged.</p><output id=\"edge-risk-telemetry\" aria-live=\"off\">Awaiting sample</output>"],
 ["worldEl('edge-open').checked=e0.edge==='open';","worldEl('edge-open').checked=e0.edge==='open';worldEl('edge-hazard').value=String(e0.edgeHazard);worldEl('edge-band').value=String(e0.edgeBand);worldEl('edge-hazard-value').textContent=e0.edgeHazard+'%';worldEl('edge-band-value').textContent=e0.edgeBand+'%';"],
 ["const environmentFields=['edge-open',","const environmentFields=['edge-open','edge-hazard','edge-band',"],
 ["worldEl('edge-open').onchange=()=>worldAction(()=>setWorldControls({environment:{edge:worldEl('edge-open').checked?'open':'closed'}}));","worldEl('edge-open').onchange=()=>worldAction(()=>setWorldControls({environment:{edge:worldEl('edge-open').checked?'open':'closed'}}));\nworldEl('edge-hazard').onchange=()=>worldAction(()=>setWorldControls({environment:{edgeHazard:Number(worldEl('edge-hazard').value)}}));\nworldEl('edge-band').onchange=()=>worldAction(()=>setWorldControls({environment:{edgeBand:Number(worldEl('edge-band').value)}}));"],
 ["function updateEnvironmentLabel(){const e=currentEnvironment();","function updateEnvironmentLabel(){const e=currentEnvironment();const t=telemetry.latest.environmentalEffects;worldEl('edge-risk-telemetry').textContent=t&&t.edgeExposureTicks!==undefined?'Exposure (creature-ticks): '+t.edgeExposureTicks+' · energy debited: '+t.edgeEnergyDebited:'Awaiting sample';"],
 ["e.edge+' edge · '+e.kind","e.edge+' edge · stress '+e.edgeHazard+'% · band '+e.edgeBand+'% · '+e.kind"],
 ["version: '0.1.0-rdte.41'","version: '0.1.0-rdte.42'"],
 ["r201-starter-event-order-candidate","r210-edge-hazard-research"]
];
for(const [a,b] of edits)html=replace(html,a,b);
await writeFile(path,html);
await patch(site+'/sw.js',[["'0.1.0-rdte.41'","'0.1.0-rdte.42'"]]);
const mpath='paired/edge/dist/release.json',m=JSON.parse(await readFile(mpath,'utf8'));
assert.equal(m.arenaVersion,'0.1.0-rdte.41');assert.equal(m.version,'0.2.0-rc.32');
Object.assign(m,{arenaVersion:'0.1.0-rdte.42',version:'0.2.0-rc.33',channel:'research-only',qualification:'r210-edge-hazard-not-release',notes:'Experimental graded outer-rim exposure debit and cumulative measurements. Default stress 0, band 10%; separate open-cliff topology. Shared WGSL lowered to CPU/WASM, new biological version. No released artifact mutation, no ecology acceptance.'});
await writeFile(mpath,JSON.stringify(m,null,2)+'\n');
await mkdir('r210-evidence',{recursive:true});
await writeFile('r210-evidence/patch.json',JSON.stringify({scope:'derived research artifact only',baselineArtifact:15691881323,computeBefore:oldSHA,computeAfter:newSHA,uniformBytes:752,encodedEdge:'weatherForce.w = edgeBand*101+edgeHazard; integer exact in float32; band 5..25 percent, intensity 0..100 percent',stats:{length:48,edgeEnergyDebited:46,edgeExposureTicks:47,cumulative:true},mechanism:'once per living non-fallen creature per tick, min(remaining, round(8*intensity*radialExposure)), after basal burn before heating; no additional force; outer rim only; open-cliff fall semantics unchanged',version:'0.1.0-rdte.42'},null,2)+'\n');
