// Reference resource governor: never writes biological state or genome fitness.
export const bodyWeights=Object.freeze([10,13,14,14,9,12]);
export function estimate({counts,reserve=0,radius,grid=128,width=390,height=844,dpr=1}){
 if(!Array.isArray(counts)||counts.length!==6||counts.some(x=>!Number.isSafeInteger(x)||x<0||x>512)||!Number.isSafeInteger(reserve)||reserve<0||reserve>512||!Number.isFinite(radius)||radius<=0||!Number.isSafeInteger(grid)||grid<1||grid>4096||![width,height,dpr].every(x=>Number.isFinite(x)&&x>0))throw RangeError('Invalid workload');
 const slots=counts.reduce((a,b)=>a+b,0)+reserve;
 const nodes=counts.reduce((n,c,i)=>n+c*bodyWeights[i],0)+Array.from({length:reserve},(_,i)=>counts[i%6]?bodyWeights[i%6]:0).reduce((a,b)=>a+b,0);
 // The legacy allocator skips reserve slots whose species has no founder.
 const allocatedSlots=slots-Array.from({length:reserve},(_,i)=>counts[i%6]?0:1).reduce((a,b)=>a+b,0);
 const cells=grid*grid,pixels=Math.ceil(width*dpr)*Math.ceil(height*dpr);
 return {slots:allocatedSlots,nodes,cells,cellWidth:(2*radius+1)/grid,pixels,density:nodes/(Math.PI*radius**2),workerBytesPerTick:48*nodes+160*allocatedSlots+24*cells+164,neighborVisitUpperBound:4*27*24*nodes,admittedLegacy:nodes<=7200&&allocatedSlots<=512&&grid===128&&radius<=20};
}
export function createGovernor({targetHz=24,dprLevels=[.5,.75,1,1.25,1.5,2],initialDpr=1}={}){
 if(!Number.isFinite(targetHz)||targetHz<=0||targetHz>120||!Array.isArray(dprLevels)||!dprLevels.length||dprLevels.some((x,i)=>!Number.isFinite(x)||x<=0||x>4||i>0&&x<=dprLevels[i-1])||!dprLevels.includes(initialDpr))throw RangeError('Invalid governor policy');
 const levels=dprLevels.slice();let i=levels.indexOf(initialDpr),bad=0,good=0,lastSequence=-1;
 return Object.freeze({
  observe(m){
   if(!m||!Number.isSafeInteger(m.sequence)||m.sequence<=lastSequence||![m.ticksPerSecond,m.p95RenderMs,m.computeMs].every(x=>Number.isFinite(x)&&x>=0))throw RangeError('Stale or invalid performance sample');
   lastSequence=m.sequence;
   const period=1000/targetHz,renderBound=m.p95RenderMs>period*.75,computeBound=m.computeMs>period*.85;
   const overload=m.ticksPerSecond<targetHz*.90||m.p95RenderMs>period;
   bad=overload?bad+1:0;good=!overload&&m.p95RenderMs<period*.50&&m.computeMs<period*.55?good+1:0;
   let action='hold';
   if(bad>=3){if(renderBound&&i>0){i--;action='reduce-render-resolution';}else if(computeBound||i===0)action='recommend-smaller-next-world-or-slower-wall-clock';else action='measure-bottleneck';bad=0;good=0;}
   else if(good>=8&&i<levels.length-1){i++;action='increase-render-resolution';good=0;}
   return {sequence:lastSequence,action,dpr:levels[i],targetHz,changePhysics:false,changePopulation:false,reason:{renderBound,computeBound}};
  }
 });
}
// Experimental search archive. Use only externally measured/validated outcomes,
// never wall-clock values in the default ecology's birth/death logic.
export function paretoArchive(rows){
 if(!Array.isArray(rows)||rows.some(r=>typeof r.id!=='string'||!r.id||!Number.isFinite(r.ecologicalFitness)||!Number.isFinite(r.cost)||r.cost<0||r.valid!==true))throw RangeError('Only validated measured candidates');
 return rows.filter(a=>!rows.some(b=>b.ecologicalFitness>=a.ecologicalFitness&&b.cost<=a.cost&&(b.ecologicalFitness>a.ecologicalFitness||b.cost<a.cost))).map(r=>({...r})).sort((a,b)=>a.cost-b.cost||b.ecologicalFitness-a.ecologicalFitness||a.id.localeCompare(b.id));
}
