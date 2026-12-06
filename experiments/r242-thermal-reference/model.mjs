// R242 abstract conservative thermal reference; energy and temperature are model units, not kelvin or physical IR.
export function createThermal(capacity,ambient=20,reserve=4096){
 if(!Array.isArray(capacity)||capacity.length!==64||capacity.some(x=>!Number.isInteger(x)||x<1||x>64)||!Number.isFinite(ambient)||!Number.isSafeInteger(reserve)||reserve<0)throw Error('Invalid thermal initialization');
 return {capacity:[...capacity],ambient,reserve,initial:reserve,heat:Array(64).fill(0),escapedHeat:0,work:0,photons:0,tick:0};
}
const validCell=i=>Number.isInteger(i)&&i>=0&&i<64;
export function check(s){const heat=s.heat.reduce((a,b)=>a+b,0);if(![...s.heat,s.reserve,s.escapedHeat,s.work,s.photons].every(x=>Number.isSafeInteger(x)&&x>=0)||s.reserve+heat+s.escapedHeat+s.work+s.photons!==s.initial)throw Error('Thermal energy conservation failure');return {reserve:s.reserve,heat,escapedHeat:s.escapedHeat,work:s.work,photons:s.photons,initial:s.initial};}
export function activity(s,cell,cost,heatFraction8=6){
 if(!validCell(cell)||!Number.isSafeInteger(cost)||cost<0||cost>s.reserve||!Number.isInteger(heatFraction8)||heatFraction8<0||heatFraction8>8)throw Error('Invalid activity');
 const heat=Math.floor(cost*heatFraction8/8),work=cost-heat;s.reserve-=cost;s.heat[cell]+=heat;s.work+=work;check(s);return {cell,cost,heat,work};
}
export function emission(s,cell,photons){
 if(!validCell(cell)||!Number.isSafeInteger(photons)||photons<0||2*photons>s.reserve)throw Error('Invalid emission');
 s.reserve-=2*photons;s.heat[cell]+=photons;s.photons+=photons;check(s);return {cell,cost:2*photons,heat:photons,photons};
}
export function sample(s,cell){if(!validCell(cell))throw Error('Invalid cell');const excess=s.heat[cell]/s.capacity[cell];return {cell,tick:s.tick,temperature:s.ambient+excess,excess,scope:'abstract thermal model units; not calibrated physical IR'};}
export function stepThermal(s,cooling=true){
 const before=[...s.heat],delta=Array(64).fill(0);
 function exchange(i,j){const a=s.capacity[i],b=s.capacity[j],diff=before[i]*b-before[j]*a;const flow=Math.sign(diff)*Math.floor(Math.abs(diff)/(16*Math.max(a,b)));delta[i]-=flow;delta[j]+=flow;}
 for(let i=0;i<64;i++){if(i%8<7)exchange(i,i+1);if(i<56)exchange(i,i+8);}
 for(let i=0;i<64;i++){s.heat[i]+=delta[i];if(cooling){const loss=Math.ceil(s.heat[i]/32);s.heat[i]-=loss;s.escapedHeat+=loss;}}
 s.tick++;check(s);return s;
}
