// Deterministic normalized sediment ledger. No claim of calibrated geology.
// A unit of rock/sediment has the same dry mineral mass; compaction is a state,
// not a mass sink. Explicit boundary export is the only loss in this reference.
const max=1_000_000;
const integer=(x,a,b,k)=>{if(!Number.isSafeInteger(x)||x<a||x>b)throw RangeError('Invalid '+k);return x;};
const field=(x,n,k,hi=max)=>{if(!Array.isArray(x)||x.length!==n)throw RangeError('Invalid '+k);return x.map(v=>integer(v,0,hi,k));};
export function landscape({width,height,rock,sediment,compaction=null,age=null,exported=0}){
 integer(width,1,128,'width');integer(height,1,128,'height');const n=width*height;
 return {schema:1,width,height,rock:field(rock,n,'rock'),sediment:field(sediment,n,'sediment'),compaction:compaction===null?Array(n).fill(0):field(compaction,n,'compaction',1000),age:age===null?Array(n).fill(0):field(age,n,'age',Number.MAX_SAFE_INTEGER-1),exported:integer(exported,0,Number.MAX_SAFE_INTEGER,'exported')};
}
export function totalMineral(s){return s.rock.reduce((a,b)=>a+b,0)+s.sediment.reduce((a,b)=>a+b,0)+s.exported;}
// Elevation proxy in integer height units. Increasing density lowers height,
// not mineral mass. Rock is immobile until converted to mobile sediment.
export function surface(s,i){return s.rock[i]+Math.floor(s.sediment[i]*1000/(1000+s.compaction[i]));}
export function stepLandscape(input,forcing){
 const s=landscape(input),n=s.width*s.height,before=totalMineral(s);
 const read=k=>forcing[k]===undefined?Array(n).fill(0):field(forcing[k],n,k,1000);
 const rain=read('rain'),wind=read('wind'),freeze=read('freezeThaw'),roots=read('roots'),traffic=read('traffic'),burrowing=read('burrowing');
 const edge=forcing.edge??'closed';if(!['closed','open'].includes(edge))throw RangeError('Invalid edge');
 let weathered=0,moved=0,out=0;
 for(let i=0;i<n;i++){
  const rate=Math.floor((rain[i]+freeze[i]*2+wind[i]+burrowing[i])* (1000-roots[i]/2)/100000);
  const amount=Math.min(s.rock[i],max-s.sediment[i],rate);
  s.rock[i]-=amount;s.sediment[i]+=amount;weathered+=amount;
  s.compaction[i]=Math.max(0,Math.min(1000,s.compaction[i]+Math.floor(traffic[i]/25)-Math.floor(burrowing[i]/20)));
  s.age[i]=amount||traffic[i]||burrowing[i]?0:s.age[i]+1;
 }
 const heights=s.rock.map((_,i)=>surface(s,i)),delta=Array(n).fill(0);
 // Simultaneous transfers use frozen elevations. A fixed edge order limits
 // each donor's budget and each recipient's capacity; no double-spending.
 function transfer(a,b){
  const donor=heights[a]>=heights[b]?a:b,recipient=donor===a?b:a;
  const gradient=Math.abs(heights[a]-heights[b]),forcing=Math.max(rain[donor],wind[donor],burrowing[donor]);
  const potential=Math.floor(gradient*forcing*(1000-roots[donor])/1_000_000);
  const mass=Math.min(s.sediment[donor]+Math.min(0,delta[donor]),max-s.sediment[recipient]-Math.max(0,delta[recipient]),potential,250);
  if(mass>0){delta[donor]-=mass;delta[recipient]+=mass;moved+=mass;}
 }
 for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){const i=y*s.width+x;if(x+1<s.width)transfer(i,i+1);if(y+1<s.height)transfer(i,i+s.width);}
 for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){
  const i=y*s.width+x;
  if(edge==='open'&&(x===0||y===0||x===s.width-1||y===s.height-1)){
   const mass=Math.min(s.sediment[i]+delta[i],Math.floor(Math.max(rain[i],wind[i])*(1000-roots[i])/10000),250);
   delta[i]-=mass;out+=mass;
  }
  if(delta[i])s.age[i]=0;
  s.sediment[i]+=delta[i];
  if(s.sediment[i]<0||s.sediment[i]>max)throw Error('Sediment bounds');
 }
 s.exported+=out;if(!Number.isSafeInteger(s.exported)||totalMineral(s)!==before)throw Error('Mineral ledger discrepancy');
 return {state:s,receipt:{before,after:totalMineral(s),weathered,moved,exported:out,compactionChanged:s.compaction.some((x,i)=>x!==input.compaction?.[i])}};
}
