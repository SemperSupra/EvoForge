// R146 deterministic EA core: pure search, pluggable objective. No assumed biology.
// It evolves an array of bounded floating-point genotype parameters. Production
// Arena evaluation/phenotype integration is NOT implemented by this harness.
const finite=(x,k)=>{if(!Number.isFinite(x))throw Error('Nonfinite '+k);return x;};
export function prng(seed){
 if(!Number.isSafeInteger(seed)||seed<0||seed>4294967295)throw Error('Invalid seed');
 let state=seed>>>0;
 return ()=>{state=(state+0x6d2b79f5)>>>0;let x=state;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
}
export function mutate(parent,random,range,rate=.15){
 if(!Array.isArray(parent)||parent.length<1||parent.length>64||!Number.isFinite(rate)||rate<0||rate>1)throw Error('Invalid genome');
 if(!Number.isFinite(range)||range<=0||range>128)throw Error('Invalid mutation bound');
 return parent.map(v=>{
  finite(v,'parent');
  return Math.max(-range,Math.min(range,v+(random()<rate?(random()*2-1)*range*.12:0)));
 });
}
export async function evolve({seed,initial,evaluate,generations=8,population=8,range=2,mutationRate=.15}){
 if(typeof evaluate!=='function')throw Error('An explicitly provided evaluator is mandatory');
 if(!Array.isArray(initial)||initial.length<1||initial.length>64||
   !Number.isSafeInteger(generations)||generations<1||generations>50||
   !Number.isSafeInteger(population)||population<2||population>64)throw Error('Invalid search budget');
 const random=prng(seed),started=initial.slice(),history=[];
 let champion=started,championScore=-Infinity,evalCount=0;
 for(let gen=0;gen<generations;gen++){
  const candidates=Array.from({length:population},(_,i)=>gen===0&&i===0?started.slice():mutate(champion,random,range,mutationRate));
  const scores=[];
  for(const candidate of candidates){
   const v=await evaluate(candidate.slice(),{generation:gen,index:scores.length,seed});
   const score=finite(v,'fitness');scores.push(score);evalCount++;
  }
  const rank=candidates.map((genome,i)=>({genome,score:scores[i],index:i})).sort((a,b)=>b.score-a.score||a.index-b.index);
  if(rank[0].score>championScore){champion=rank[0].genome.slice();championScore=rank[0].score;}
  history.push(Object.freeze({generation:gen,best:rank[0].score,champion:championScore,consumed:population}));
 }
 return Object.freeze({schema:'evoforge.ea-bakeoff.v1',seed,generations,population,evaluations:evalCount,
  bestScore:championScore,champion:champion.slice(),history,
  scope:'EA algorithm reference ONLY; production evaluator must be authoritative Arena with births/deaths/resources; no true biological fitness demonstrated'});
}
