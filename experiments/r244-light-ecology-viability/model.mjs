// R243 reference microcosm, not the Arena implementation. Integer energy units, 1D periodic space.
export const SIZE=32, CAP=96, TRAITS=['emit','channel','period','phase','receptor','sensitivity','response'];
const mod=(n,m)=>((n%m)+m)%m, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function rng(seed,tick,id,salt){let x=(seed^Math.imul(tick+1,0x9e3779b1)^Math.imul(id+1,0x85ebca6b)^Math.imul(salt+1,0xc2b2ae35))>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0;}
export function genome(seed,id){return {emit:rng(seed,0,id,1)%5,channel:rng(seed,0,id,2)%3,period:1+rng(seed,0,id,3)%8,phase:rng(seed,0,id,4)%8,receptor:rng(seed,0,id,5)%3,sensitivity:rng(seed,0,id,6)%5,response:rng(seed,0,id,7)%3-1};}
export function inherit(g,seed,tick,id){const child={...g};if(rng(seed,tick,id,20)%5!==0)return child;const k=TRAITS[rng(seed,tick,id,21)%TRAITS.length],delta=rng(seed,tick,id,22)%2?1:-1;const bounds={emit:[0,4],channel:[0,2],period:[1,8],phase:[0,7],receptor:[0,2],sensitivity:[0,4],response:[-1,1]}[k];child[k]=clamp(child[k]+delta,...bounds);return child;}
export function photonsAt(events,cell,channel,exclude=-1){let v=0;for(const e of events){if(e.id===exclude||e.channel!==channel)continue;const d0=Math.abs(e.cell-cell),d=Math.min(d0,SIZE-d0);if(d<=3)v+=Math.floor(e.photons*4/(d+1));}return v;}
export function chooseDirection(agent,events,baseline,perception){
 if(perception==='off'||agent.genome.sensitivity===0||agent.genome.response===0)return {direction:baseline,left:0,right:0,perceived:false};
 const ch=mod(agent.genome.receptor+(perception==='permuted'?1:0),3);
 const left=photonsAt(events,mod(agent.cell-1,SIZE),ch,agent.id),right=photonsAt(events,mod(agent.cell+1,SIZE),ch,agent.id);
 const score=(right-left)*agent.genome.sensitivity*agent.genome.response;
 return {direction:score===0?baseline:Math.sign(score),left,right,channel:ch,perceived:left+right>0};
}
export function init(seed){
 const organisms=[];for(let i=0;i<24;i++)organisms.push({id:i,parent:null,birth:0,kind:i<12?'plant':'creature',cell:rng(seed,0,i,0)%SIZE,energy:i<12?40:32,genome:genome(seed,i)});
 const food=Array(SIZE).fill(12),heat=Array(SIZE).fill(0);
 return {seed,tick:0,nextId:24,organisms,food,heat,photons:0,input:0,initial:organisms.reduce((s,a)=>s+a.energy,0)+food.reduce((a,b)=>a+b,0),stats:{emissions:0,plantEmissions:0,creatureEmissions:0,perceived:0,responses:0,plantResponses:0,creatureResponses:0,births:0,plantBirths:0,creatureBirths:0,deaths:0,peakPopulation:24,emissionCost:0},lineage:[]};
}
export function ledger(w){return {stored:w.organisms.reduce((s,a)=>s+a.energy,0),food:w.food.reduce((a,b)=>a+b,0),heat:w.heat.reduce((a,b)=>a+b,0),photons:w.photons,input:w.input,initial:w.initial};}
export function checkLedger(w){const l=ledger(w);if(!Object.values(l).every(x=>Number.isSafeInteger(x)&&x>=0)||l.stored+l.food+l.heat+l.photons!==l.initial+l.input)throw Error('Energy ledger violation '+JSON.stringify(l));return l;}
export function step(w,config){
 if(!['off','on'].includes(config.emission)||!['off','on','permuted'].includes(config.perception))throw Error('Invalid treatment');
 const env=config.env??{harvest:5,plantFood:3,creatureMaintenance:2,plantCap:CAP,creatureCap:CAP};
 if(![env.harvest,env.plantFood,env.creatureMaintenance,env.plantCap,env.creatureCap].every(Number.isInteger)||env.harvest<1||env.harvest>16||env.plantFood<1||env.plantFood>12||env.creatureMaintenance<1||env.creatureMaintenance>4||env.plantCap<12||env.plantCap>CAP||env.creatureCap<12||env.creatureCap>CAP)throw Error('Invalid environment');
 const t=w.tick+1,night=(t%24)>=12,events=[],old=w.organisms.slice().sort((a,b)=>a.id-b.id),newborn=[],actions=[];const counts={plant:old.filter(a=>a.kind==='plant').length,creature:old.filter(a=>a.kind==='creature').length};
 const payHeat=(a,c)=>{const spend=Math.min(a.energy,c);a.energy-=spend;w.heat[a.cell]+=spend;return spend;};
 for(const a of old){
  if(a.kind==='plant'&&!night&&a.energy<80){const amount=Math.min(env.harvest,80-a.energy);a.energy+=amount;w.input+=amount;}
  payHeat(a,a.kind==='plant'?1:env.creatureMaintenance);
  if(a.energy===0)continue;
  const g=a.genome;
  if(config.emission==='on'&&night&&g.emit>0&&(t+g.phase)%g.period===0){
   const photons=Math.min(g.emit,Math.floor(Math.max(0,a.energy-1)/2));
   if(photons>0){a.energy-=2*photons;w.photons+=photons;w.heat[a.cell]+=photons;events.push({tick:t,id:a.id,kind:a.kind,cell:a.cell,channel:g.channel,photons,cost:2*photons,heat:photons});w.stats.emissions++;w.stats[a.kind==='plant'?'plantEmissions':'creatureEmissions']++;w.stats.emissionCost+=2*photons;}
  }
 }
 for(const a of old){
  if(a.energy===0)continue;
  const baseline=rng(w.seed,t,a.id,30)%2?1:-1;
  const sensed=chooseDirection(a,events,baseline,config.perception);
  const observe=kind=>{if(sensed.perceived)w.stats.perceived++;if(sensed.direction!==baseline){w.stats.responses++;w.stats[kind==='plant'?'plantResponses':'creatureResponses']++;actions.push({tick:t,id:a.id,kind,cell:a.cell,baseline,...sensed});}};
  if(a.kind==='creature'){
   observe(a.kind);payHeat(a,1);if(a.energy===0)continue;a.cell=mod(a.cell+sensed.direction,SIZE);
   const feed=Math.min(w.food[a.cell],8,80-a.energy);w.food[a.cell]-=feed;a.energy+=feed;
  }else if(a.energy>=10){const deposit=Math.min(env.plantFood,a.energy-6,32-w.food[a.cell]);a.energy-=deposit;w.food[a.cell]+=deposit;}
  if(a.energy>=54&&old.length+newborn.length<CAP&&counts[a.kind]<(a.kind==='plant'?env.plantCap:env.creatureCap)){
   const id=w.nextId++,transfer=Math.floor(a.energy/2);a.energy-=transfer;
   if(a.kind==='plant')observe(a.kind);
   const child={id,parent:a.id,birth:t,kind:a.kind,cell:mod(a.cell+(a.kind==='plant'?sensed.direction:baseline),SIZE),energy:transfer,genome:inherit(a.genome,w.seed,t,id)};
   newborn.push(child);counts[a.kind]++;w.lineage.push({id,parent:a.id,tick:t,kind:a.kind,transfer,parentGenome:{...a.genome},genome:{...child.genome}});w.stats.births++;w.stats[a.kind==='plant'?'plantBirths':'creatureBirths']++;
  }
 }
 const survivors=old.filter(a=>a.energy>0);w.stats.deaths+=old.length-survivors.length;w.organisms=survivors.concat(newborn);w.stats.peakPopulation=Math.max(w.stats.peakPopulation,w.organisms.length);w.tick=t;checkLedger(w);
 return {tick:t,night,events,actions,births:newborn.map(a=>a.id)};
}
export function summarize(w){const groups={};for(const kind of ['plant','creature']){const a=w.organisms.filter(x=>x.kind===kind);groups[kind]={count:a.length,emitMean:a.length?a.reduce((s,x)=>s+x.genome.emit,0)/a.length:null,receiverMean:a.length?a.reduce((s,x)=>s+x.genome.sensitivity,0)/a.length:null,emitCapable:a.filter(x=>x.genome.emit>0).length,channels:[0,1,2].map(c=>a.filter(x=>x.genome.channel===c).length)};}return {tick:w.tick,stats:w.stats,groups,ledger:checkLedger(w),lineageCount:w.lineage.length};}
