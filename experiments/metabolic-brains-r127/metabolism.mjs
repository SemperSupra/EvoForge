// Original bounded reference: virtual usable-energy ledger, not biochemical mass.
// Three resource channels: producer biomass, detritus, redox substrate.
import assert from 'node:assert/strict';
export function rng(seed){let x=seed>>>0||1;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n;};}
const sum=a=>a.reduce((a,b)=>a+b,0),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const N=12,H=4,I=3,W=H*(I+H+1)+3*(H+1);
export function controller(weights,input,state){
 assert.equal(weights.length,W);assert.equal(input.length,3);assert.equal(state.length,H);
 let k=0;const h=new Int16Array(H);
 for(let j=0;j<H;j++){let v=0;for(let i=0;i<I;i++)v+=weights[k++]*input[i];for(let i=0;i<H;i++)v+=weights[k++]*state[i];v+=weights[k++]*32;h[j]=clamp(Math.trunc(v/128),-127,127);}
 const scores=[];for(let j=0;j<3;j++){let v=0;for(let i=0;i<H;i++)v+=weights[k++]*h[i];v+=weights[k++]*32;scores.push(v);}
 return {state:h,choice:scores.indexOf(Math.max(...scores))};
}
export function simulate(seed,{mutable=true,steps=1200,scenario='shift'}={}){
 const next=rng(seed),stock=Array.from({length:N},()=>[120,120,120]),agents=[];
 let id=0,heat=0,inputs=0,births=0,deaths=0,mutations=0;
 const consumed=[0,0,0],samples=[];
 for(let i=0;i<24;i++)agents.push({id:id++,place:i%N,energy:72,access:[4,4,4],weights:Int8Array.from({length:W},()=>next(65)-32),hidden:new Int16Array(H),gen:0});
 const initial=sum(stock.flat())+sum(agents.map(a=>a.energy));
 function sample(t){
  const living=agents.filter(a=>a.energy>0),access=Array.from({length:3},(_,i)=>living.length?sum(living.map(a=>a.access[i]))/living.length:0);
  return {tick:t,population:living.length,access,resource:stock[0].map((_,i)=>sum(stock.map(s=>s[i]))),consumed:consumed.slice(),births,deaths,mutations,heat,inputs,maxGeneration:living.length?Math.max(...living.map(a=>a.gen)):0};
 }
 for(let t=1;t<=steps;t++){
  for(let j=0;j<N;j++){
   const phase=scenario==='shift'&&t>steps/2?2:0;
   // Explicit external flux; bounded by stock capacity. No creation from nothing.
   for(const i of [0,2]){const rate=i===phase?12:1,amount=Math.min(350-stock[j][i],rate);stock[j][i]+=amount;inputs+=amount;}
  }
  const order=agents.slice(); // deterministic order rotated to avoid fixed slot privilege
  const offset=order.length?t%order.length:0;
  for(const a of [...order.slice(offset),...order.slice(0,offset)]){
   if(a.energy<=0)continue;
   const sensed=stock[a.place].map(v=>Math.floor(v*127/350)),decision=controller(a.weights,sensed,a.hidden);a.hidden=decision.state;
   const choice=decision.choice,near=(a.place+1)%N;
   if(stock[near][choice]>stock[a.place][choice]+20)a.place=near;
   const take=Math.min(stock[a.place][choice],a.access[choice]*3);
   stock[a.place][choice]-=take;consumed[choice]+=take;
   const absorbed=Math.floor(take*3/4);a.energy+=absorbed;heat+=take-absorbed;
   const cost=Math.min(a.energy,3+(a.access.filter(x=>x>0).length-1));
   a.energy-=cost;heat+=cost;
   // Detrital by-product returns a part of surplus (an explicit transfer).
   if(a.energy>150){const waste=Math.min(a.energy-150,350-stock[a.place][1]);a.energy-=waste;stock[a.place][1]+=waste;}
   if(a.energy===0){deaths++;continue;}
   if(a.energy>=120&&agents.length<96){
    const childEnergy=Math.floor(a.energy/2);a.energy-=childEnergy;
    const child={id:id++,place:a.place,energy:childEnergy,access:a.access.slice(),weights:a.weights.slice(),hidden:new Int16Array(H),gen:a.gen+1};
    if(mutable){
     const donors=child.access.map((v,i)=>v>0?i:-1).filter(i=>i>=0),from=donors[next(donors.length)],to=next(3);
     if(from!==to){child.access[from]--;child.access[to]++;mutations++;}
     const k=next(W);child.weights[k]=clamp(child.weights[k]+next(17)-8,-64,64);
    }
    agents.push(child);births++;
   }
  }
  for(let i=agents.length-1;i>=0;i--)if(agents[i].energy===0)agents.splice(i,1);
  assert.ok(stock.flat().every(x=>Number.isInteger(x)&&x>=0&&x<=350));assert.ok(agents.every(a=>sum(a.access)===12&&a.access.every(x=>x>=0)));
  assert.equal(sum(stock.flat())+sum(agents.map(a=>a.energy))+heat,initial+inputs,'virtual energy ledger');
  if(t%60===0||t===steps)samples.push(sample(t));
 }
 return {seed,mutable,scenario,steps,initial,samples,final:samples.at(-1),conserved:true,scope:'independent normalized reference, not Arena integration'};
}
