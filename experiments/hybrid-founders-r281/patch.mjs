// R281 Hybrid Founders (EvoForge-private #41, owner-approved 2027-01-02).
// Chained LAST in the integrated package's ALife patch chain: input is
// the exact r278 candidate ALife (sha256 9099ff40…, chain …polish-r267
// then demo-nav-r272). Simulation semantics and the compiled wasm are
// untouched — every change is JS seed-layer / start-dialog surface:
//
//  1. The hybrid crossing module (experiments/hybrid-founders-r281/
//     hybrids.mjs, the single source of truth) is injected verbatim
//     (minus its ESM export line) into shell scope as `HybridFounders`.
//  2. A Hybrid Founders panel beside the r125 scene lab: pick two
//     archetypes, a mode (block splice / directional / blend /
//     backcross), and the host species; preview the child's 16 genes
//     block-coloured by donor; register crosses for seeding, or as
//     specimens (previewed, never seeded — the honest "sterile").
//  3. buildEcosystem appends registered hybrid founders AFTER the
//     canonical founders and reserve clones, so the canonical prefix of
//     every buffer is byte-identical to the unmodified path; with no
//     crosses registered it writes nothing. Bodies replicate the host
//     species' node template — the child wears the host's body plan.
//  4. prepareScene's canonical-genome check is EXTENDED, not bypassed:
//     a creature is admitted iff its genome is exactly canonical OR
//     exactly a registered hybrid definition's genome in its host slot
//     (the definition itself re-validated by recompute). Compositions
//     with hybrids are labelled "hybrid composition" in the scene
//     recipe, with JS-side parentage (the in-wasm lineageId cannot
//     carry it) and a canonical-prefix fingerprint for byte-identity
//     evidence.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'paired/r197/dist/', arena = root + 'experiences/alife/', H = b => createHash('sha256').update(b).digest('hex');
const path = arena + 'index.html';
const original = await readFile(path, 'utf8');
assert.equal(H(original), '9099ff40404d5ac378391ea904812da18a22e2be11b5bad84d16129027a71018');

const rep = (s, from, to, n = 1) => {
  assert.equal(s.split(from).length - 1, n, 'expected exactly ' + n + ' occurrence(s) of: ' + from.slice(0, 90));
  return s.split(from).join(to);
};

let s = original;

// --- 1. The crossing module, verbatim from its single source. --------------
const moduleRaw = await readFile('experiments/hybrid-founders-r281/hybrids.mjs', 'utf8');
const exportLine = 'export default HybridFounders;';
assert.ok(moduleRaw.trimEnd().endsWith(exportLine), 'hybrids.mjs must end with its export line');
const moduleCode = moduleRaw.trimEnd().slice(0, -exportLine.length).trimEnd();
assert.ok(!moduleCode.includes('</script'), 'module must not contain a script close tag');
assert.ok(!/^\s*export\s/m.test(moduleCode), 'module must be export-free after stripping');

// --- 2. Panel + glue, injected immediately before prepareScene. ------------
const GLUE = `// --- R281 Hybrid Founders glue (EvoForge-private #41) ---
let hybridDefs=[],hybridSeedPlan=[];
function hybridSeedSpecs(){const out=[];for(const p of hybridSeedPlan){const def=hybridDefs.find(d=>d.id===p.defId);if(!def)continue;const genome=HybridFounders.genomeOf(def);for(let k=0;k<p.count;k++)out.push({defId:def.id,host:def.slot,genome});}return out;}
window.__HYBRID_FOUNDERS__={version:HybridFounders.VERSION,defs:()=>structuredClone(hybridDefs),plan:()=>structuredClone(hybridSeedPlan)};
function hfEl(id){return document.getElementById(id);}
function hfOpts(sel,items,selected){sel.replaceChildren();for(const it of items){const o=document.createElement('option');o.value=it.value;o.textContent=it.label;if(it.value===selected)o.selected=true;sel.append(o);}}
function hfSelection(){
 const a=hfEl('hf-a').value,b=hfEl('hf-b').value,mode=hfEl('hf-mode').value,opts={};
 if(mode==='directional')opts.structure=hfEl('hf-structure').value;
 if(mode==='backcross'){opts.target=hfEl('hf-target').value;opts.keepBlocks=[hfEl('hf-keep').value];}
 let host=hfEl('hf-host').value;
 if(host==='auto')host=mode==='directional'?(opts.structure==='B'?b:a):mode==='backcross'?(opts.target==='B'?b:a):a;
 return {parentA:a,parentB:b,mode,host,opts};
}
function hfPreview(){
 const box=hfEl('hf-preview');if(!box)return null;
 const sel=hfSelection();
 hfEl('hf-structure-row').style.display=sel.mode==='directional'?'block':'none';
 hfEl('hf-backcross-row').style.display=sel.mode==='backcross'?'block':'none';
 let def;
 try{def=HybridFounders.makeHybridDefinition({parentA:sel.parentA,parentB:sel.parentB,mode:sel.mode,host:sel.host,seed:state.seed,...sel.opts});}
 catch(e){box.replaceChildren();hfEl('hf-status').textContent=String(e.message||e);return null;}
 const A=HybridFounders.archetypeById(sel.parentA),B=HybridFounders.archetypeById(sel.parentB);
 box.replaceChildren();
 for(const blk of HybridFounders.BLOCKS){
  const src=def.provenance.blocks[blk.id];
  const head=document.createElement('div');head.style.cssText='flex:1 1 100%;font-size:.85em;margin-top:.4em';
  head.textContent=blk.id+' · '+(src==='blend'?'blend of both parents':'from '+(src==='A'?A.title:B.title));
  box.append(head);
  for(let k=0;k<4;k++){
   const i=blk.offset+k,v=def.genome[blk.id][k],cell=document.createElement('span');
   cell.style.cssText='display:inline-block;min-width:4.2em;padding:.35em .2em;margin:.15em;text-align:center;border-radius:.35em;color:#10151c;background:'+(src==='blend'?'linear-gradient(90deg,#f2b25c,#5ea9e6)':src==='A'?'#f2b25c':'#5ea9e6');
   cell.textContent=String(Math.round(v*100)/100);
   cell.title='gene '+i+' · '+blk.id+' · '+(src==='blend'?'mean of '+A.title+' and '+B.title:'from '+(src==='A'?A.title:B.title));
   box.append(cell);
  }
 }
 hfEl('hf-host-note').textContent='Host: '+HybridFounders.archetypeById(sel.host).title+' — the child lives in the host species slot and wears its body and telemetry identity.';
 hfEl('hf-status').textContent='';
 return def;
}
function hfBudget(founders,counts){
 let nodes=0;for(let i=0;i<6;i++)nodes+=counts[i]*HybridFounders.ARCHETYPES[i].nodes;
 let reserveNodes=0;for(let e=0;e<12;e++){const sp=e%6;if(counts[sp]>0)reserveNodes+=HybridFounders.ARCHETYPES[sp].nodes;}
 return {creatures:founders+12,nodes:nodes+reserveNodes};
}
function hfRegister(){
 const def=hfPreview();if(!def)return;
 const status=hfEl('hf-status'),specimen=hfEl('hf-specimen').checked;
 const count=Math.max(1,Math.min(8,Number(hfEl('hf-count').value)||1));
 const baseId=def.id;let n=2;while(hybridDefs.some(d=>d.id===def.id))def.id=baseId+'-'+(n++);
 try{
  if(specimen){const v=HybridFounders.validateHybridDefinition(def);if(!v.ok)throw Error(v.errors.join('; '));}
  else{
   const input=sceneInput(),planned=hybridSeedPlan.reduce((acc,p)=>acc+p.count,0);
   if(input.counts[def.slot]<1)throw Error('The host species needs at least one canonical founder in the scene');
   const plannedNodes=hybridSeedPlan.reduce((acc,p)=>acc+p.count*(hybridDefs.find(d=>d.id===p.defId)?.nodes||0),0);
   const base=hfBudget(input.total,input.counts);
   HybridFounders.admitHybrid(def,{count:count,usedCreatures:base.creatures+planned,usedNodes:base.nodes+plannedNodes,maxCreatures:28,maxNodes:400});
  }
 }catch(e){status.textContent='Not registered: '+String(e.message||e);return;}
 hybridDefs.push(def);
 if(!specimen)hybridSeedPlan.push({defId:def.id,count:count});
 const li=document.createElement('li');
 li.textContent=def.title+' · '+def.provenance.mode+' · '+(specimen?'specimen only — never seeded':'seeds '+count+' founder'+(count>1?'s':''));
 hfEl('hf-list').append(li);
 status.textContent=specimen?'Registered as a specimen (never seeded).':'Registered and planned for seeding. The composition will be labelled "hybrid composition".';
}
function setupHybridLab(){
 const field=hfEl('hybrid-lab');if(!field)return;
 field.hidden=false;
 const arch=HybridFounders.ARCHETYPES.map(a=>({value:a.id,label:a.title}));
 hfOpts(hfEl('hf-a'),arch,'swarm-worm');hfOpts(hfEl('hf-b'),arch,'bramble-urchin');
 hfOpts(hfEl('hf-host'),[{value:'auto',label:'Auto (structure donor / parent A)'}].concat(arch),'auto');
 hfOpts(hfEl('hf-mode'),HybridFounders.MODES.map(m=>({value:m,label:m})),'splice');
 hfOpts(hfEl('hf-structure'),[{value:'A',label:'Parent A'},{value:'B',label:'Parent B'}],'A');
 hfOpts(hfEl('hf-target'),[{value:'A',label:'Parent A'},{value:'B',label:'Parent B'}],'A');
 hfOpts(hfEl('hf-keep'),HybridFounders.BLOCK_IDS.map(b=>({value:b,label:b})),'diet');
 for(const id of ['hf-a','hf-b','hf-mode','hf-structure','hf-target','hf-keep','hf-host'])hfEl(id).addEventListener('change',hfPreview);
 hfEl('hf-register').addEventListener('click',hfRegister);
 hfPreview();
}
// --- R281 Hybrid Founders glue end ---
`;
s = rep(s,
  'async function prepareScene(backend){',
  moduleCode + '\n' + GLUE + 'async function prepareScene(backend){');

// --- 3. Panel markup, immediately after the scene-lab fieldset. ------------
const PANEL = `<fieldset id="hybrid-lab" hidden style="margin:16px 0;padding:20px 14px 14px;border:1px solid #637c92;max-width:42rem"><legend>Hybrid founders</legend><p style="line-height:1.5" title="Crosses happen at the seed layer only: JS composes a founder genome from two archetype parents before the world starts, and the frozen simulation then propagates it by its own fission and mutation. There is no mating inside the running sim, and the ABI has no seventh species slot. Per-creature fertility and vigor do not exist inside the sim (split thresholds are per-species, mutation rate is world-wide), so nothing here pretends to offer them.">Cross two archetypes before the world starts; the simulation raises the child as its host species. <span id="hf-host-note"></span></p><label style="display:block">Parent A <select id="hf-a" style="min-height:2.75em"></select></label><label style="display:block">Parent B <select id="hf-b" style="min-height:2.75em"></select></label><label style="display:block">Mode <select id="hf-mode" style="min-height:2.75em"></select></label><div id="hf-structure-row" style="display:none"><label style="display:block" title="Directional cross: the structure donor gives traits + physio (body and environment fit); the other parent gives affinity + diet (feeding and sensing surface). Swapping the structure donor produces the reciprocal cross — liger versus tigon.">Structure donor <select id="hf-structure" style="min-height:2.75em"></select></label></div><div id="hf-backcross-row" style="display:none"><label style="display:block" title="Backcross: the child is the target parent, except for one block group kept from the other parent.">Backcross toward <select id="hf-target" style="min-height:2.75em"></select></label><label style="display:block">Keep this block from the other parent <select id="hf-keep" style="min-height:2.75em"></select></label></div><label style="display:block" title="The child occupies the host species' slot and wears its body plan and telemetry identity. Default: the structure donor for directional crosses, the backcross target for backcrosses, otherwise parent A.">Host species <select id="hf-host" style="min-height:2.75em"></select></label><label style="display:block">Founders <input id="hf-count" type="number" min="1" max="8" step="1" value="2" style="width:5em;min-height:2.75em"></label><label style="display:block" title="At this layer, sterile honestly means specimen-only: the cross is registered and previewed but never seeded, so it can never reproduce. A per-creature sterility flag inside the sim would require a new compiled.wasm — a regime decision, not a panel option."><input id="hf-specimen" type="checkbox"> Specimen only (never seeded)</label><div id="hf-preview" style="display:flex;flex-wrap:wrap;align-items:center;margin:.6em 0" aria-label="Child genome preview, coloured by donor parent"></div><button id="hf-register" type="button" style="min-height:2.75em;padding:.4em 1em;width:100%">Register cross</button><p id="hf-status" role="status" style="line-height:1.5"></p><ul id="hf-list" style="line-height:1.5"></ul></fieldset>`;
s = rep(s,
  '<p id="scene-status" role="status">Check graphics before choosing a scene.</p></fieldset>',
  '<p id="scene-status" role="status">Check graphics before choosing a scene.</p></fieldset>' + PANEL);

// --- 4. Panel setup rides along with the scene lab setup. ------------------
s = rep(s,
  ' if(observeLite)setupLiteScene(applyStarter);\n}',
  ' setupHybridLab();\n if(observeLite)setupLiteScene(applyStarter);\n}');

// --- 5. buildEcosystem: append hybrid founders after the reserve clones. ---
const SEED = `  // R281 hybrid founders (EvoForge-private #41): seed-layer crosses only.
  // Appended AFTER canonical founders and reserve clones, so the canonical
  // prefix of every buffer is byte-identical to the unmodified path; with
  // no crosses registered this block writes nothing. Bodies replicate the
  // host species' node template — the child wears the host's body plan.
  function writeHybridBody(sp,cid,bx,bz,a){
    const base=nCursor;
    if(sp===0){for(let s2=0;s2<10;s2++)writeNode(bx-Math.cos(a)*s2*0.22,1.1,bz-Math.sin(a)*s2*0.22,0,cid,s2,s2>0?base+s2-1:NONE,s2<9?base+s2+1:NONE);}
    else if(sp===1){writeNode(bx,1.4,bz,1,cid,0,base+1,base+7);for(let s2=0;s2<12;s2++)writeNode(bx+ico[s2][0],1.4+ico[s2][1],bz+ico[s2][2],1,cid,s2+1,base,base+1+((s2+1)%12));}
    else if(sp===2){for(let s2=0;s2<6;s2++)writeNode(bx-Math.cos(a)*s2*0.28,1.0,bz-Math.sin(a)*s2*0.28,2,cid,s2,s2>0?base+s2-1:NONE,s2<5?base+s2+1:NONE);for(let l=0;l<8;l++){const side=(l%2===0)?1:-1;const seg=1+Math.floor(l/2);writeNode(bx-Math.cos(a)*seg*0.28-Math.sin(a)*side*0.28,0.85,bz-Math.sin(a)*seg*0.28+Math.cos(a)*side*0.28,2,cid,6+l,base+seg,NONE);}}
    else if(sp===3){for(let s2=0;s2<14;s2++){const th=(s2/14)*Math.PI*2;writeNode(bx+Math.cos(th)*0.58,0.95,bz+Math.sin(th)*0.58,3,cid,s2,base+((s2+13)%14),base+((s2+1)%14));}}
    else if(sp===4){writeNode(bx,0.65,bz,4,cid,0,base+1,base+5);for(let s2=0;s2<8;s2++){const th=(s2/8)*Math.PI*2;writeNode(bx+Math.cos(th)*0.48,0.55,bz+Math.sin(th)*0.48,4,cid,s2+1,base,base+1+((s2+1)%8));}}
    else{for(let s2=0;s2<12;s2++){const th=(s2/12)*Math.PI*2;writeNode(bx+Math.cos(th)*0.52,1.45,bz+Math.sin(th)*0.52,5,cid,s2,base+((s2+11)%12),base+((s2+1)%12));}}
  }
  const hybridSpecs281=hybridSeedSpecs();
  if(hybridSpecs281.length){
    const canonicalFounders281=state.popCounts.reduce((a,b)=>a+b,0);
    const totalFounders281=canonicalFounders281+hybridSpecs281.length;
    hybridSpecs281.forEach((spec,hi)=>{
      if(cCursor>=MAX_CREATURES)throw new RangeError('Creature capacity');
      const cid=cCursor++;
      const go=cid*16;
      for(let k=0;k<16;k++)gf32[go+k]=spec.genome[k];
      const co=cid*8;
      cu32[co+4]=nCursor;cu32[co+0]=1150;cu32[co+1]=spec.host;cu32[co+2]=1;cu32[co+3]=100+cid;
      for(let k=0;k<16;k++)bu32[cid*16+k]=((state.seed+cid*7919+spec.host*104729+k*2654435761)>>>0);
      const a=(canonicalFounders281+hi)*2.399963229728653;
      const rad=state.arenaRadius*0.72*Math.sqrt(((canonicalFounders281+hi)+.5)/Math.max(1,totalFounders281));
      writeHybridBody(spec.host,cid,Math.cos(a)*rad,Math.sin(a)*rad,a);
    });
  }
`;
s = rep(s,
  '  // Third node-array region is an immutable morphology template for every allocated slot.',
  SEED + '  // Third node-array region is an immutable morphology template for every allocated slot.');

// --- 6. prepareScene: extend the canonical check to hybrid definitions. ----
s = rep(s,
  ` for(let i=0;i<eco.totalCreatures;i++){
  const sp=c[i*8+1],def=definitions.fauna.find(x=>x.definition.slot===sp)?.definition;
  if(!def)throw Error('Unselected archetype allocated');
  const expected=[...def.genome.affinity,...def.genome.diet,...def.genome.traits,...def.genome.physio].map(Math.fround);
  if(expected.some((v,k)=>v!==g[i*16+k]))throw Error('Canonical genome mismatch');
  if(c[i*8]>0)initialCounts[sp]++;
 }`,
  ` // R281: the canonical check is EXTENDED, not bypassed — a creature is
 // admitted iff its genome is exactly its species' canonical genome OR
 // exactly a registered hybrid definition's genome in that definition's
 // host slot (the definition re-validated by recompute before use).
 const hybridAlive=[];
 for(let i=0;i<eco.totalCreatures;i++){
  const sp=c[i*8+1],def=definitions.fauna.find(x=>x.definition.slot===sp)?.definition;
  if(!def)throw Error('Unselected archetype allocated');
  const expected=[...def.genome.affinity,...def.genome.diet,...def.genome.traits,...def.genome.physio].map(Math.fround);
  if(expected.every((v,k)=>v===g[i*16+k])){if(c[i*8]>0)initialCounts[sp]++;continue;}
  const hdef=hybridDefs.find(d=>d.slot===sp&&HybridFounders.validateHybridDefinition(d).ok&&HybridFounders.genomeOf(d).every((v,k)=>Math.fround(v)===g[i*16+k]));
  if(!hdef)throw Error('Canonical genome mismatch');
  if(c[i*8]>0)hybridAlive.push({cid:i,defId:hdef.id,host:sp,parents:hdef.provenance.parents.slice(),mode:hdef.provenance.mode});
 }
 if(hybridAlive.length!==hybridSeedPlan.reduce((a,p)=>a+p.count,0))throw Error('Hybrid founder mismatch');
 const hybridNodes281=hybridAlive.reduce((a,h)=>a+(hybridDefs.find(d=>d.id===h.defId)?.nodes||0),0);
 const fnv281=u8=>{let h=0x811c9dc5;for(let i=0;i<u8.length;i++){h^=u8[i];h=Math.imul(h,0x01000193)>>>0;}return ('0000000'+h.toString(16)).slice(-8);};
 const prefixCreatures281=eco.totalCreatures-hybridAlive.length,prefixNodes281=eco.activeNodes-hybridNodes281;
 const canonicalFingerprint=fnv281(new Uint8Array(eco.genomeBuf,0,prefixCreatures281*64))+'-'+fnv281(new Uint8Array(eco.creatureBuf,0,prefixCreatures281*32))+'-'+fnv281(new Uint8Array(eco.nodeBuf,0,prefixNodes281*48));`);
s = rep(s,
  'selected:definitions.fauna.map(x=>x.definition.id),backend};',
  "selected:definitions.fauna.map(x=>x.definition.id),backend,composition:hybridAlive.length?'hybrid composition':'canonical composition',hybrids:hybridAlive,canonicalFingerprint};");

// Structural assertions: script still balanced, every delta present once.
assert.equal((s.match(/HYBRID_FOUNDERS__/g) || []).length, 1);
assert.equal((s.match(/id="hybrid-lab"/g) || []).length, 1);
assert.equal((s.match(/hybridSeedSpecs\(\)/g) || []).length, 2); // definition + buildEcosystem call
assert.equal((s.match(/writeHybridBody/g) || []).length, 2); // definition + call
assert.equal((s.match(/setupHybridLab\(\)/g) || []).length, 2); // definition + setupSceneLab call
assert.equal((s.match(/hybrid composition/g) || []).length >= 2, true);
assert.equal((s.match(/<script/g) || []).length, (original.match(/<script/g) || []).length);
assert.equal((s.match(/<\/script>/g) || []).length, (original.match(/<\/script>/g) || []).length);

await writeFile(path, s);
console.log('R281 patch applied:', H(original), '->', H(s));
