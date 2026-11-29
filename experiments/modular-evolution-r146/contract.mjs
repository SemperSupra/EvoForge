// R146 independent evolution pack interchange. No executable imports from packs.
const FAUNA=['swarm-worm','bramble-urchin','wall-centipede','slime-amoeba','mimic-angler','lantern-jelly'];
const NODES=[10,13,14,14,9,12],WORLD_IDS=['temperate','desert','tropical','coastal','cold'],COMMUNITIES=['balanced','producer-consumer','aquatic','land','predator-heavy'];
const FLORA=['flora-lean','flora-rich'],HEX=/^[a-f0-9]{64}$/;
const object=(v,kind)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype)throw Error('Invalid '+kind);};
const fields=(v,allow,kind)=>{object(v,kind);if(Object.keys(v).some(k=>!allow.includes(k)))throw Error('Unknown '+kind+' field');};
const label=(v,kind,n=120)=>{if(typeof v!=='string'||!v.length||v.length>n||/[<>\u0000-\u001f]/.test(v))throw Error('Invalid '+kind);return v;};
const finite=(v,kind,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Invalid '+kind);return v;};
const integer=(v,kind,min,max)=>{finite(v,kind,min,max);if(!Number.isSafeInteger(v))throw Error('Invalid integer '+kind);return v;};
const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sort(x)])):v;
export const canonical=v=>JSON.stringify(sort(v));
export const CONTRACT=Object.freeze({schema:'evoforge.selection.v1',package:'evoforge.package.v1',engine:'arena-r122',computeAbi:'arena-r122-wasm-v1',
  fauna:FAUNA,floraResourceRegimes:FLORA,worlds:WORLD_IDS,communities:COMMUNITIES,
  note:'v1 flora profiles are resource regimes, NOT plant genetic lineages. No executable code or genetic plant genome admitted'});
export function validateSelection(v){
 fields(v,['schema','engine','kind','id','genotype','appearance','origin','constraints'],'selection');
 if(v.schema!==CONTRACT.schema||v.engine!==CONTRACT.engine)throw Error('Unsupported selection format/engine');
 if(!['fauna','flora-resource'].includes(v.kind))throw Error('Unsupported organism kind; plant heredity not implemented');
 label(v.id,'id',48);
 fields(v.origin,['seed','operator','candidate','parentDigest','provenanceTag'],'origin');
 integer(v.origin.seed,'seed',0,4294967295);
 if(v.origin.operator!==undefined)label(v.origin.operator,'operator',32);
 if(v.origin.candidate!==undefined)integer(v.origin.candidate,'candidate',0,10000000);
 if(v.origin.parentDigest!==undefined&&!HEX.test(v.origin.parentDigest))throw Error('Invalid parentDigest');
 if(v.origin.provenanceTag!==undefined)label(v.origin.provenanceTag,'provenanceTag',80);
 fields(v.appearance,['palette','morphologyTier'],'appearance');label(v.appearance.palette,'palette',32);
 if(!['lite','standard','high'].includes(v.appearance.morphologyTier))throw Error('Invalid morphologyTier');
 fields(v.constraints,['maxNodes','minTier','capabilities'],'constraints');
 integer(v.constraints.maxNodes,'maxNodes',0,7200);
 if(!['lite','standard','high'].includes(v.constraints.minTier))throw Error('Invalid minTier');
 const caps=v.constraints.capabilities;
 if(!Array.isArray(caps)||caps.length>12||caps.some(x=>typeof x!=='string'||!/^[-a-z0-9.]{1,48}$/.test(x))||new Set(caps).size!==caps.length)throw Error('Invalid capability list');
 if(v.kind==='fauna'){
  const slot=FAUNA.indexOf(v.id);
  if(slot<0)throw Error('Unreviewed fauna archetype');
  fields(v.genotype,['encoding','slot','diet','affinity','traits','physio'],'fauna genotype');
  if(v.genotype.encoding!=='archetype-r122-v1'||v.genotype.slot!==slot)throw Error('Fauna ABI mismatch');
  for(const key of ['diet','affinity','traits','physio']){
   const a=v.genotype[key];
   if(!Array.isArray(a)||a.length!==4||a.some(n=>typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>128))throw Error('Invalid '+key+' vector');
  }
  if(v.constraints.maxNodes<NODES[slot]||!caps.includes('arena-r122.fauna-archetype'))throw Error('Fauna capability or node budget');
 }else{
  if(!FLORA.includes(v.id))throw Error('Unreviewed flora resource regime');
  fields(v.genotype,['encoding','initialDensity','heritable'],'flora genotype');
  if(v.genotype.encoding!=='legacy-single-plane'||v.genotype.heritable!==false||v.genotype.initialDensity!==(v.id==='flora-rich'?850:300))throw Error('No plant heredity in legacy flora profile');
  if(!caps.includes('arena-r122.flora-resource'))throw Error('Flora capability');
 }
 return structuredClone(v);
}
export function validateWorld(v){
 fields(v,['schema','engine','kind','id','habitat','community','floraResource','seed','knobs','hypothesis'],'world');
 if(v.schema!==CONTRACT.schema||v.engine!==CONTRACT.engine||v.kind!=='world')throw Error('World format mismatch');
 label(v.id,'world id',80);
 if(!WORLD_IDS.includes(v.habitat)||!COMMUNITIES.includes(v.community)||!FLORA.includes(v.floraResource))throw Error('Unknown reviewed world');
 integer(v.seed,'seed',0,4294967295);
 fields(v.knobs,['ambientTemp','waterLevel','waterVisc','airWind','floraRegrow'],'knobs');
 for(const [k,lo,hi]of [['ambientTemp',-25,65],['waterLevel',-1.8,3],['waterVisc',0,1],['airWind',0,1],['floraRegrow',0,1.5]])finite(v.knobs[k],k,lo,hi);
 fields(v.hypothesis,['id','metric','direction','controlWorldId','status'],'hypothesis');
 label(v.hypothesis.id,'hypothesis id',80);label(v.hypothesis.metric,'metric',80);label(v.hypothesis.controlWorldId,'control id',80);
 if(!['increase','decrease','different'].includes(v.hypothesis.direction)||v.hypothesis.status!=='unproven')throw Error('Unproven hypothesis only');
 return structuredClone(v);
}
export function packageSelection(payload){
 const validated=payload?.kind==='world'?validateWorld(payload):validateSelection(payload);
 const bytes=new TextEncoder().encode(canonical(validated));
 if(bytes.length>16384)throw Error('16 KiB package payload budget');
 return {schema:CONTRACT.package,encoding:'canonical-json',payload:validated,byteLength:bytes.length};
}
export async function digestPack(pack){
 const bytes=new TextEncoder().encode(canonical(pack.payload));
 if(bytes.length!==pack.byteLength)throw Error('Payload size mismatch');
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function verifyPack(pack,expectedSha){
 fields(pack,['schema','encoding','payload','byteLength'],'package');
 if(pack.schema!==CONTRACT.package||pack.encoding!=='canonical-json')throw Error('Invalid package header');
 integer(pack.byteLength,'byteLength',1,16384);
 const reconstructed=packageSelection(pack.payload);
 if(reconstructed.byteLength!==pack.byteLength)throw Error('Invalid package byte count');
 if(!HEX.test(expectedSha)||await digestPack(pack)!==expectedSha)throw Error('Package checksum mismatch');
 return reconstructed.payload;
}
export function negotiate(pack,context){
 const p=pack.payload;
 fields(context,['tier','backend','verified','maxNodes','maxCreatures','allowWorldEditor'],'target');
 if(context.verified!==true||!['webgpu','cpu-wasm-webgl2','headless-wasm'].includes(context.backend))throw Error('Unverified backend');
 if(!['lite','standard','high'].includes(context.tier))throw Error('Invalid tier');
 integer(context.maxNodes,'maxNodes',1,7200);integer(context.maxCreatures,'maxCreatures',1,512);
 const order=['lite','standard','high'];
 const min=p.kind==='world'?'lite':p.constraints.minTier;
 if(order.indexOf(context.tier)<order.indexOf(min))throw Error('Unsupported tier');
 if(p.kind==='world')return {accepted:true,biology:'arena-r122',worldId:p.id,tier:context.tier,editor:context.tier==='high'&&context.allowWorldEditor===true};
 if(p.kind==='fauna'&&context.maxNodes<p.constraints.maxNodes)throw Error('Node budget exceeded');
 return {accepted:true,biology:'arena-r122',kind:p.kind,tier:context.tier,
  render:context.tier==='lite'?'procedural-lite':context.tier==='standard'?'procedural-standard':'optional-hires',
  caveat:'Reference admission only; genotype injection into actual Arena NOT IMPLEMENTED'};
}
export function catalog(){return {fauna:FAUNA.map((id,slot)=>({id,slot,nodes:NODES[slot]})),flora:FLORA.map(id=>({id,heritable:false})),worlds:WORLD_IDS};}
