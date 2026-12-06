// R248 fixed-point thermal reference. Energy ledger is integer quanta, not physical joules.
export const Q=256;
const CELLS=64,valid=i=>Number.isInteger(i)&&i>=0&&i<CELLS;
export function createThermal(capacity,ambient=20,reserve=4096){
 if(!Array.isArray(capacity)||capacity.length!==CELLS||capacity.some(x=>!Number.isInteger(x)||x<1||x>64)||!Number.isFinite(ambient)||!Number.isSafeInteger(reserve)||reserve<0||reserve>1000000)throw Error('Invalid thermal initialization');
 return {capacity:[...capacity],ambient,reserve:reserve*Q,initial:reserve*Q,heat:Array(CELLS).fill(0),coolCarry:Array(CELLS).fill(0),escapedHeat:0,work:0,photons:0,tick:0};
}
export function check(s){const heat=s.heat.reduce((a,b)=>a+b,0);if(![...s.heat,s.reserve,s.escapedHeat,s.work,s.photons].every(x=>Number.isSafeInteger(x)&&x>=0)||s.reserve+heat+s.escapedHeat+s.work+s.photons!==s.initial||s.coolCarry.some(x=>!Number.isInteger(x)||x<0||x>=32))throw Error('Thermal energy conservation failure');return {reserve:s.reserve,heat,escapedHeat:s.escapedHeat,work:s.work,photons:s.photons,initial:s.initial};}
export function activity(s,cell,cost,heatFraction8=6){
 if(!valid(cell)||!Number.isSafeInteger(cost)||cost<0||cost>s.reserve/Q||!Number.isInteger(heatFraction8)||heatFraction8<0||heatFraction8>8)throw Error('Invalid activity');
 const c=cost*Q,heat=c*heatFraction8/8,work=c-heat;s.reserve-=c;s.heat[cell]+=heat;s.work+=work;check(s);return {cell,cost:c,heat,work};
}
export function emission(s,cell,photons){
 if(!valid(cell)||!Number.isSafeInteger(photons)||photons<0||2*photons>s.reserve/Q)throw Error('Invalid emission');
 const p=photons*Q;s.reserve-=2*p;s.heat[cell]+=p;s.photons+=p;check(s);return {cell,cost:2*p,heat:p,photons:p};
}
export function sample(s,cell){if(!valid(cell))throw Error('Invalid cell');const excess=s.heat[cell]/(Q*s.capacity[cell]);return {cell,tick:s.tick,temperature:s.ambient+excess,excess,scope:'abstract model units; not calibrated physical IR'};}
export function stepThermal(s,cooling=true){
 const before=[...s.heat],delta=Array(CELLS).fill(0);
 function exchange(i,j){const a=s.capacity[i],b=s.capacity[j],diff=before[i]*b-before[j]*a;const flow=Math.sign(diff)*Math.floor(Math.abs(diff)/(16*Math.max(a,b)));delta[i]-=flow;delta[j]+=flow;}
 for(let i=0;i<CELLS;i++){if(i%8<7)exchange(i,i+1);if(i<56)exchange(i,i+8);}
 for(let i=0;i<CELLS;i++){s.heat[i]+=delta[i];if(cooling){
 // Fractional cooling demand accumulates separately; carry is not energy.
 const demand=s.heat[i]+s.coolCarry[i],loss=Math.min(s.heat[i],Math.floor(demand/32));
 s.heat[i]-=loss;s.escapedHeat+=loss;s.coolCarry[i]=s.heat[i]===0?0:demand%32;
 }}
 s.tick++;check(s);return s;
}
