// R266: funded inference ordering on R265 reference semantics; not Arena.
// No external training or in-run injection. Integer bounded neural inference and inherited weights.
import assert from 'node:assert/strict';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),int=(v,l,h)=>Number.isSafeInteger(v)&&v>=l&&v<=h;
export const SPECIES=Object.freeze([
 Object.freeze({id:0,version:1,basal:2,bite:9,maxStride:2,effort:9}),
 Object.freeze({id:1,version:1,basal:2,bite:7,maxStride:3,effort:6})
]);
export const CONTRACT=Object.freeze({
 bite:Object.freeze({scope:'species',unit:'energy-quanta',source:'species-profile',mutableByController:false}),
 heading:Object.freeze({scope:'individual',unit:'signed-direction',source:'individual-neural-or-rule-output',mutableByController:true}),
 effort:Object.freeze({scope:'combined',unit:'sixteenths',source:'species-base+individual-inherited-bias+live-delta',mutableByController:true})
});
export const SCOPES=['shared','mixed'],CONTROLLERS=['rule','select','modulate','permuted'],REGIMES=['steady','pulsed','patchy'];
export const SEEDS=[161803,707107,141421,173205,223607,244949,264575,316227];
export const HOLDOUT=[331662,346410,360555,374165,387298,412311,424264,447213];
export const LIMITS=Object.freeze({cells:24,ticks:192,cap:32,initial:8,initialEnergy:36,initialFood:12,input:16,birthCost:24,birthThreshold:64,maturity:12,networkCost:1});
const W0=[2,-1,0,0, 0,3,0,0, 0,0,3,0, -2,0,0,2];
const B0=[0,0,0,0];
// outputs: forage / explore / rest / heading / effort
const W1=[2,2,0,0, 1,-2,0,1, -2,0,0,1, 0,0,3,0, 2,-1,0,0];
const B1=[2,0,0,0,0];
export function random(seed){let x=seed>>>0||1;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n;};}
function validateGenome(g){
 if(!g||!int(g.bias,-4,4)||![['w0',16],['b0',4],['w1',20],['b1',5]].every(([k,n])=>Array.isArray(g[k])&&g[k].length===n&&g[k].every(v=>int(v,-4,4))))throw Error('INVALID_GENOME');
}
function dense(x,w,b){return b.map((v,i)=>clamp(Math.trunc((v*4+x.reduce((a,z,j)=>a+z*w[i*x.length+j],0))/4),-16,16));}
export function neural(g,inputs){validateGenome(g);if(!Array.isArray(inputs)||inputs.length!==4||!inputs.every(v=>int(v,-16,16)))throw Error('INVALID_SENSOR');return dense(dense(inputs,g.w0,g.b0),g.w1,g.b1);}
export function resolve(species,g,output,scope){
 validateGenome(g);if(!int(species,0,SPECIES.length-1)||!SCOPES.includes(scope))throw Error('INVALID_SCOPE');
 if(!output||Object.keys(output).sort().join(',')!=='action,delta,heading'||!['forage','explore','rest'].includes(output.action)||![-1,1].includes(output.heading)||!int(output.delta,-8,8))throw Error('INVALID_OUTPUT');
 const p=SPECIES[species],effort=scope==='mixed'?clamp(p.effort+g.bias+output.delta,0,16):p.effort;
 return {action:output.action,heading:output.heading,effort,bite:p.bite,basal:p.basal,stride:effort===0?0:Math.min(p.maxStride,1+Math.floor(effort/8)),speciesVersion:p.version};
}
function founder(r){const jitter=a=>a.map(v=>clamp(v+r(3)-1,-4,4));return {bias:r(9)-4,w0:jitter(W0),b0:jitter(B0),w1:jitter(W1),b1:jitter(B1)};}
export function inherit(g,seed,mutation=true){validateGenome(g);const next=structuredClone(g);if(!mutation)return next;const r=random(seed);const k=['bias','w0','b0','w1','b1'][r(5)];if(k==='bias')next.bias=clamp(next.bias+(r(2)?1:-1),-4,4);else{const i=r(next[k].length);next[k][i]=clamp(next[k][i]+(r(2)?1:-1),-4,4);}return next;}
const wrap=x=>(x+LIMITS.cells)%LIMITS.cells;
const sum=a=>a.reduce((s,n)=>s+n,0);
function choose(a,food,t,controller,scope,ruleRest,gain){
 const left=food[wrap(a.x-1)],right=food[wrap(a.x+1)],here=food[a.x],gradient=clamp(right-left,-16,16);
 const input=[clamp(48-a.energy,-16,16),clamp(here,-16,16),gradient,((t+a.id)%16)-8];
 const heading=gradient===0?((t+a.id)%2?1:-1):Math.sign(gradient);
 if(controller==='rule')return {action:a.energy>ruleRest?'rest':here>0||gradient!==0?'forage':'explore',heading,delta:0};
 const n=neural(a.g,input),rank=[0,1,2].sort((i,j)=>n[j]-n[i]||i-j),direction=n[3]===0?heading:Math.sign(n[3]);
 // Permute only live modulation, not local sensor or action selection. Deterministic phase reversal.
 const amplitude=Math.trunc(clamp(n[4],-8,8)*gain/8);const delta=controller==='modulate'?amplitude:controller==='permuted'?((t+a.id)%2?1:-1)*amplitude:0;
 return {action:['forage','explore','rest'][rank[0]],heading:direction,delta};
}
function forcing(food,seed,t,regime){
 // Exactly 16 externally supplied energy units per tick, differing only spatial/temporal distribution.
 if(regime==='pulsed'){if(t%4!==0)return 0;for(let i=0;i<64;i++)food[wrap((seed+i*7+t)%LIMITS.cells)]++;return 64;}
 for(let i=0;i<LIMITS.input;i++){const x=regime==='patchy'?wrap((seed%24)+Math.floor(t/24)+i%3):wrap((seed+i*7+t)%24);food[x]++;}
 return LIMITS.input;
}
export function simulate({seed,regime,scope,controller,mutation=true,ticks=LIMITS.ticks,observe=true,ruleRest=54,ruleBrainCost=0,gain=8}){
 if(!int(seed,1,0xffffffff)||!REGIMES.includes(regime)||!SCOPES.includes(scope)||!CONTROLLERS.includes(controller)||!int(ticks,1,1024)||typeof mutation!=='boolean'||typeof observe!=='boolean'||![54,76].includes(ruleRest)||![0,1].includes(ruleBrainCost)||![0,2,4,8].includes(gain))throw Error('INVALID_TRIAL');
 const r=random(seed),food=Array(LIMITS.cells).fill(LIMITS.initialFood),agents=Array.from({length:LIMITS.initial},(_,id)=>({id,species:id%2,x:r(LIMITS.cells),energy:LIMITS.initialEnergy,birth:0,lineage:id,g:founder(r)}));
 const initial=sum(food)+agents.length*LIMITS.initialEnergy;let nextId=agents.length,external=0,dissipated=0,births=0,deaths=0,blockedBirths=0,aliveTicks=0,moved=0,rest=0,forage=0,explore=0,consumed=0,feedEvents=0,neuralCalls=0,neuralEvaluations=0,neuralAttempts=0,changedGenomes=0,firstBirth=null,maxResidual=0;const receipts=[];
 for(let t=0;t<ticks;t++){
  external+=forcing(food,seed,t,regime);const events=[];
  for(const a of agents.slice()){
   if(a.energy===0)continue;
   aliveTicks++;
   const before=a.energy,x0=a.x,base=Math.min(a.energy,SPECIES[a.species].basal);
   a.energy-=base;dissipated+=base;
   let brain=0,move=0,eat=0,out=null,p=null;
   const isNeural=controller!=='rule',fee=isNeural?LIMITS.networkCost:ruleBrainCost;
   // Attempts count live neural-controlled turns, including basal exhaustion.
   if(isNeural)neuralAttempts++;
   let decision='basal-exhausted';
   if(a.energy>0){
    if(a.energy<fee){decision='insufficient-fee';}
    else{
     // Debit the full fee BEFORE invoking the controller. Preserve the pre-debit
     // energy sensor for exact R265 behavioral comparison, not free inference.
     brain=fee;a.energy-=brain;dissipated+=brain;
     if(isNeural)neuralCalls++;
     out=choose({...a,energy:before},food,t,controller,scope,ruleRest,gain);
     if(isNeural)neuralEvaluations++;
     p=resolve(a.species,a.g,out,scope);decision='evaluated';
    }
   }
   if(a.energy>0&&p){
    if(p.action==='rest')rest++;
    else{
     if(p.action==='forage')forage++;else explore++;
     if(p.action==='explore'||food[a.x]===0){move=Math.min(a.energy,p.stride);a.energy-=move;dissipated+=move;a.x=wrap(a.x+p.heading*move);moved+=move;}
     if(a.energy>0&&p.action==='forage'){eat=Math.min(food[a.x],p.bite);food[a.x]-=eat;a.energy+=eat;consumed+=eat;if(eat)feedEvents++;}
    }
   }
   assert.equal(a.energy,before-base-brain-move+eat);
   if(observe)events.push({kind:'action',id:a.id,species:a.species,before,after:a.energy,x0,x:a.x,base,brain,move,eat,requested:out,effective:p,decision,fee});
   if(a.energy===0){deaths++;if(observe)events.push({kind:'death',id:a.id});continue;}
   if(t-a.birth>=LIMITS.maturity&&a.energy>=LIMITS.birthThreshold){
    if(agents.filter(x=>x.energy>0).length>=LIMITS.cap){blockedBirths++;continue;}
    const g=inherit(a.g,((seed^Math.imul(nextId+1,2654435761)^t)>>>0)||1,mutation),id=nextId++;
    if(JSON.stringify(g)!==JSON.stringify(a.g))changedGenomes++;
    const parentBefore=a.energy;a.energy-=LIMITS.birthCost;agents.push({id,species:a.species,x:a.x,energy:LIMITS.birthCost,birth:t,lineage:a.lineage,g});births++;if(firstBirth===null)firstBirth=t;
    if(observe)events.push({kind:'birth',parent:a.id,id,species:a.species,age:t-a.birth,parentBefore,parentAfter:a.energy,childEnergy:LIMITS.birthCost,genome:g,parentGenome:a.g});
   }
  }
  const live=agents.filter(a=>a.energy>0);agents.splice(0,agents.length,...live);
  const stored=sum(food)+sum(live.map(a=>a.energy)),residual=initial+external-stored-dissipated;maxResidual=Math.max(maxResidual,Math.abs(residual));assert.equal(residual,0,'energy residual');
  assert.ok(food.every(x=>int(x,0,10000000))&&live.every(a=>int(a.energy,1,10000000))&&live.length<=LIMITS.cap);
  if(observe)receipts.push({tick:t,external,dissipated,stored,food:sum(food),reserve:sum(live.map(a=>a.energy)),alive:live.length,residual,events});
 }
 const final={alive:agents.length,aliveBySpecies:SPECIES.map(p=>agents.filter(a=>a.species===p.id).length),lineages:new Set(agents.map(a=>a.lineage)).size,births,deaths,blockedBirths,aliveTicks,moved,rest,forage,explore,consumed,feedEvents,neuralCalls,neuralEvaluations,neuralAttempts,changedGenomes,firstBirth,initial,external,dissipated,stored:sum(food)+sum(agents.map(a=>a.energy)),maxResidual,terminalAgents:agents,food};
 return {config:{seed,regime,scope,controller,mutation,ticks,ruleRest,ruleBrainCost,gain},final,receipts};
}
