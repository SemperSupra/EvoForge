// Independent cultural transmission reference, not Arena implementation.
// Teach an evolved controller's observable decision table, not its genotype.
// Quantized inputs, deterministic bounded actions, no host code or ambient authority.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
const rand=seed=>{let s=seed>>>0||1;return n=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)%n;};};
const scenarios={coast:[3,1,2],dry:[1,3,2]};
const key=v=>v[0]*9+v[1]*3+v[2];
const input=i=>[Math.floor(i/9),Math.floor(i/3)%3,i%3];
const policy=(g,v)=>{const x=Array.from({length:3},(_,i)=>g[i*4+3]+g[i*4]*v[0]+g[i*4+1]*v[1]+g[i*4+2]*v[2]);return x.indexOf(Math.max(...x));};
const reward=(action,v,env)=>v[action]*env[action];
const score=(g,states,env)=>states.reduce((sum,v)=>sum+reward(policy(g,v),v,env),0);
const training=Array.from({length:27},(_,i)=>input(i));
const heldout=[123,456,789].flatMap(seed=>{const r=rand(seed);return Array.from({length:128},()=>[r(3),r(3),r(3)]);});
function evolve(seed,env){
 const r=rand(seed),genome=()=>Int8Array.from({length:12},()=>r(17)-8);
 let pop=Array.from({length:48},genome),first=null,best;
 for(let g=0;g<60;g++){
  const ranked=pop.map(x=>({x,s:score(x,training,env)})).sort((a,b)=>b.s-a.s);
  first??=ranked[0].s;best=ranked[0];
  pop=[...ranked.slice(0,8).map(x=>x.x),...Array.from({length:40},()=>{const child=ranked[r(8)].x.slice(),j=r(child.length);child[j]=Math.max(-32,Math.min(32,child[j]+r(9)-4));return child;})];
 }
 return {weights:best.x,first,last:best.s};
}
function distill(teacher,envId){
 const bytes=Uint8Array.from(training,v=>policy(teacher.weights,v));
 const id=createHash('sha256').update(envId).update(bytes).digest('hex');
 return {schema:1,id,environment:envId,sensorABI:'resource-bins-3x3-v1',actionABI:'select-available-resource-v1',table:bytes};
}
function select(artifact,v,envId){
 if(!artifact||artifact.environment!==envId||artifact.sensorABI!=='resource-bins-3x3-v1'||artifact.actionABI!=='select-available-resource-v1')return 0;
 return artifact.table[key(v)];
}
const innate=Int8Array.from([0,0,0,1,0,0,0,0,0,0,0,0]),geneHash=createHash('sha256').update(innate).digest('hex');
function transmission(artifact,{mode,seed,envId='coast'}){
 const r=rand(seed),cells=Array.from({length:8},()=>null),rows=[];
 // A discoverer deposits a local tablet once. It is not automatically copied to all species.
 cells[0]=mode==='culture'?artifact:null;
 for(let g=0;g<12;g++){
  const learned=Array.from({length:8},(_,i)=>cells[i]),receipts=[];let total=0;
  for(let i=0;i<8;i++){
   const v=[r(3),r(3),r(3)],a=select(learned[i],v,envId),gain=reward(a,v,scenarios[envId]);
   total+=gain;receipts.push({i,learned:!!learned[i]&&learned[i].environment===envId,action:a,gain,genotype:geneHash});
  }
  // New generation has the same innate genome; learning from an artifact costs
  // one bounded unit on first contact. Diffusion is an explicit neighbor event.
  let teachingCost=0;
  if(mode==='culture'){
   const next=cells.slice();
   for(let i=0;i<7;i++)if(cells[i]&&!cells[i+1]){next[i+1]=cells[i];teachingCost++;break;}
   for(let i=0;i<8;i++)cells[i]=next[i];
  }
  rows.push({generation:g,learned:receipts.filter(x=>x.learned).length,gain:total,teachingCost,receipts});
 }
 assert.ok(rows.every(r=>r.receipts.every(x=>x.genotype===geneHash)));
 return {mode,seed,envId,rows,total:rows.reduce((s,r)=>s+r.gain-r.teachingCost,0),learners:rows.at(-1).learned};
}
const teacher=evolve(42,scenarios.coast),skill=distill(teacher,'coast');
assert.ok(teacher.last>=teacher.first);
assert.ok(heldout.every(v=>policy(teacher.weights,v)===select(skill,v,'coast')));
assert.ok(heldout.every(v=>select(skill,v,'dry')===0),'incompatible knowledge falls back, no automatic reuse');
const oracle=heldout.reduce((n,v)=>n+Math.max(...v.map((x,i)=>x*scenarios.coast[i])),0);
const learned=heldout.reduce((n,v)=>n+reward(select(skill,v,'coast'),v,scenarios.coast),0);
const baseline=heldout.reduce((n,v)=>n+reward(0,v,scenarios.coast),0);
assert.ok(learned>baseline);
const pairs=[7,42,2027,65537,99991,20261129].map(seed=>({seed,control:transmission(skill,{mode:'isolated',seed}),culture:transmission(skill,{mode:'culture',seed}),shift:transmission(skill,{mode:'culture',seed,envId:'dry'})}));
assert.ok(pairs.every(p=>p.culture.learners===8&&p.control.learners===0&&p.shift.learners===0));
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const report={scope:'bounded independent synthetic foraging decision task, not actual Arena behavior, neural/WASM distillation, or demonstrated open-ended culture',teacher:{first:teacher.first,last:teacher.last,weights:Array.from(teacher.weights)},artifact:{id:skill.id,bytes:skill.table.byteLength,table:Array.from(skill.table),agreement:1,heldout:{count:heldout.length,learned,baseline,oracle}},transmission:{pairs,meanControl:mean(pairs.map(p=>p.control.total)),meanCulture:mean(pairs.map(p=>p.culture.total)),meanShift:mean(pairs.map(p=>p.shift.total)),genotype:geneHash}};
await mkdir('cultural-skills-evidence',{recursive:true});await writeFile('cultural-skills-evidence/report.json',JSON.stringify(report,null,2));
console.log('CULTURE_RECEIPT '+JSON.stringify({...report,transmission:{...report.transmission,pairs:pairs.map(p=>({seed:p.seed,control:p.control.total,culture:p.culture.total,shift:p.shift.total,learners:p.culture.learners}))}}));
