// Narrow, fail-closed lowering of the frozen ALife compute shader into a serial C++ reference.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const out=process.argv[2]||'build/arena-wasm',site=process.argv[3]||'dist/experiences/alife',sha=s=>createHash('sha256').update(s).digest('hex');
await mkdir(out,{recursive:true});await mkdir(site,{recursive:true});
const html=await readFile('public/experiences/alife/index.html','utf8');
const extract=name=>{const prefix='const WGSL_'+name+' = /* wgsl */'+String.fromCharCode(96);assert.equal(html.split(prefix).length,2);const a=html.indexOf(prefix)+prefix.length;return html.slice(a,html.indexOf(String.fromCharCode(96)+';',a));};
const original=extract('COMPUTE').replace('$'+'{WGSL_CRATERS}',extract('CRATERS'));
assert.equal(sha(original),'a3fd930b489066ba1a6f4d9687cf5a082bbaab7f2aa2258ef47709d466f5583c','review changed compute shader before lowering');
const metadata={schema:1,uniformBytes:1584,model:'canonical ALife compute kernels'};
let s=original.replace(/\/\/[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'');
const entries=[...s.matchAll(/@compute\s+@workgroup_size\((\d+)\)\s*fn\s+(\w+)/g)].map(m=>({size:Number(m[1]),entry:m[2]}));
assert.equal(entries.length,12);assert.ok(entries.every(x=>[1,64].includes(x.size)));
function split(list){
 let depth=0,start=0,parts=[];
 for(let i=0;i<list.length;i++){if(list[i]==='<')depth++;else if(list[i]==='>')depth--;else if(list[i]===','&&depth===0){parts.push(list.slice(start,i).trim());start=i+1;}}
 assert.equal(depth,0,'unbalanced type list');parts.push(list.slice(start).trim());return parts.filter(Boolean);
}
function type(t){
 t=t.trim().replace(/atomic<u32>/g,'u32').replace(/vec([234])<(f32|i32|u32)>/g,(_,n,k)=>(k==='f32'?'vec':k==='i32'?'ivec':'uvec')+n);
 t=t.replace(/array<(\w+)\s*,\s*(\d+)>/g,'std::array<$1,$2>');
 assert.match(t,/^(?:[A-Za-z_]\w*|std::array<\w+,\d+>)$/,'unsupported type '+t);return t;
}
const param=t=>{const m=t.match(/^(\w+)\s*:\s*(.+)$/);assert.ok(m,'typed declaration '+t);return type(m[2])+' '+m[1];};
s=s.replace(/\bstruct\s+(\w+)\s*\{([^}]+)\};/g,(_,name,body)=>'struct '+name+' {\n'+split(body).map(x=>'  '+param(x)+';').join('\n')+'\n};');
const sizes={nodes:'7200*3',headPtrs:'16384',nextPtrs:'7200*2',genomes:'512',creatures:'512',floraGrid:'16384',scentGrid:'16384*5',stats:'48'};
const bindings=[];
s=s.replace(/@group\(0\)\s+@binding\((\d+)\)\s+var<(uniform|storage,\s*read_write)>\s+(\w+)\s*:\s*([^;]+);/g,(_,id,access,name,t)=>{
 bindings.push({id:Number(id),name});
 if(access==='uniform'){assert.equal(name,'params');return 'alignas(16) static '+type(t)+' '+name+';';}
 const m=t.match(/^array<(.+)>$/);assert.ok(m&&sizes[name],name);
 return 'alignas(16) static '+type(m[1])+' '+name+'['+sizes[name]+'];';
});
assert.deepEqual(bindings.map(b=>b.id),[0,1,2,3,4,5,6,7,8]);
s=s.replace(/@compute\s+@workgroup_size\(\d+\)\s*/g,'').replace(/@builtin\(global_invocation_id\)\s*/g,'');
s=s.replace(/\bfn\s+(\w+)\s*\(([^)]*)\)\s*(?:->\s*([^{}]+?))?\s*\{/g,(_,name,args,ret)=>(ret?type(ret):'void')+' '+name+'('+split(args).map(param).join(', ')+') {');
s=s.replace(/\barray<f32,\s*8>\(([^;]+)\);/g,'std::array<f32,8>{$1};');
s=s.replace(/vec([234])<(f32|i32|u32)>/g,(_,n,k)=>(k==='f32'?'vec':k==='i32'?'ivec':'uvec')+n);
s=s.replace(/\b(var|let|const)\s+(\w+)\s*:\s*(\w+)\s*=/g,(_,kind,name,t)=>(kind==='const'?'constexpr ':kind==='let'?'const ':'')+type(t)+' '+name+' =');
s=s.replace(/\blet\s+(\w+)/g,'const auto $1').replace(/\bvar\s+(\w+)/g,'auto $1');
s=s.replace(/\.(xyz|xz|xy)\b/g,'.$1()');
s=s.replace(/\bu32\(/g,'to_u32(').replace(/\bi32\(/g,'to_i32(');
s=s.replace(/\b_\s*=/g,'(void)');
s=s.replace(/(?<![\w.])(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?(?![\w.])|(?<![\w.])\d+[eE][+-]?\d+(?![\w.])/g,m=>m+'f');
assert.ok(!/\b(?:fn|let|var)\b|@group|@compute|vec[234]<|atomic<|array<[^>]+>\(/.test(s.replace(/std::array/g,'std_array')),'unlowered syntax');
const shim="#define GLM_FORCE_SWIZZLE\n#include <glm/glm.hpp>\n#include <array>\n#include <cstdint>\n#include <cstddef>\n#include <cmath>\n#include <cstring>\n#include <limits>\nusing u32=uint32_t;using i32=int32_t;using f32=float;\nusing glm::vec2;using glm::vec3;using glm::vec4;using glm::ivec2;using glm::ivec3;using glm::ivec4;using glm::uvec2;using glm::uvec3;using glm::uvec4;\nusing glm::min;using glm::max;using glm::clamp;using glm::mix;using glm::smoothstep;using glm::dot;using glm::length;using glm::normalize;using glm::floor;using glm::round;using glm::sin;using glm::cos;using glm::abs;using glm::exp;using glm::sqrt;using glm::tanh;using std::atan2;\ntemplate<class T>T select(T a,T b,bool choose){return choose?b:a;}\ninline bool all(bool x){return x;}\ntemplate<class T>u32 to_u32(T x){if constexpr(std::numeric_limits<T>::is_integer)return static_cast<u32>(x);else{if(std::isnan(x)||x<=0)return 0;if(static_cast<double>(x)>=4294967295.)return 0xffffffffu;return static_cast<u32>(x);}}\ntemplate<class T>i32 to_i32(T x){if constexpr(std::numeric_limits<T>::is_integer)return static_cast<i32>(x);else{if(std::isnan(x))return 0;if(static_cast<double>(x)>=2147483647.)return 2147483647;if(static_cast<double>(x)<=-2147483648.)return (-2147483647-1);return static_cast<i32>(x);}}\ntemplate<class T,class U>T bitcast(U x){static_assert(sizeof(T)==sizeof(U));T r;std::memcpy(&r,&x,sizeof(T));return r;}\ninline u32 atomicLoad(const u32* p){return *p;}\ninline void atomicStore(u32* p,u32 v){*p=v;}\ninline u32 atomicAdd(u32* p,u32 v){const u32 old=*p;*p+=v;return old;}\ninline u32 atomicExchange(u32* p,u32 v){const u32 old=*p;*p=v;return old;}\nstruct CAS{u32 old_value;bool exchanged;};\ninline CAS atomicCompareExchangeWeak(u32* p,u32 cmp,u32 v){const u32 old=*p;const bool ok=old==cmp;if(ok)*p=v;return {old,ok};}\n";
const tail=[
 'static_assert(sizeof(SimParams)==1584 && offsetof(SimParams,spTuning)==160 && offsetof(SimParams,craters)==256 && offsetof(SimParams,impacts)==512 && offsetof(SimParams,spawnAnchors)==576 && offsetof(SimParams,designator)==672 && offsetof(SimParams,designatorScope)==688 && offsetof(SimParams,dayCycle)==704 && offsetof(SimParams,spawnEmission)==720 && offsetof(SimParams,spawnGenes)==816 && offsetof(SimParams,spawnBrains)==1200);',
 'static_assert(sizeof(Node)==48 && offsetof(Node,nodeMeta)==32);',
 'static_assert(sizeof(CreatureGenome)==128 && offsetof(CreatureGenome,brain)==64);',
 'static_assert(sizeof(CreatureState)==32 && sizeof(CraterRecord)==32);',
 'extern "C" uintptr_t arena_buffer(u32 id){switch(id){'+bindings.map(b=>'case '+b.id+':return reinterpret_cast<uintptr_t>(&'+b.name+');').join(' ')+' default:return 0;}}',
 'extern "C" u32 arena_size(u32 id){switch(id){'+bindings.map(b=>'case '+b.id+':return sizeof('+b.name+');').join(' ')+' default:return 0;}}',
 'extern "C" u32 arena_control(){u32 a=9,b=0;const auto good=atomicCompareExchangeWeak(&a,9,4);if(good.exchanged)b+=good.old_value;const auto bad=atomicCompareExchangeWeak(&a,9,7);return a==4&&b==9&&!bad.exchanged&&bad.old_value==4?1:0;}',
 'extern "C" u32 arena_dispatch(u32 id,u32 groups){if(groups<1||groups>256||params.totalNodes>7200||params.totalCreatures>512)return 0;switch(id){'+entries.map((e,i)=>'case '+i+':'+(e.size===1?'if(groups!=1)return 0;'+e.entry+'();':'for(u32 i=0;i<groups*'+e.size+';i++)'+e.entry+'(uvec3(i,0,0));')+'return 1;').join(' ')+' default:return 0;}}'
].join('\n');
const cpp=shim+s+'\n'+tail;
await writeFile(out+'/arena.generated.cpp',cpp);
await writeFile(site+'/compiled-contract.js','export const entries='+JSON.stringify(entries)+';\nexport const compiledMetadata='+JSON.stringify({...metadata,sourceShaderSHA256:sha(original),generatedCppSHA256:sha(cpp),semantics:'serial workgroup order, no spurious compare exchange failure; no claim of bit-exact parallel GPU replay'})+';\n');
await writeFile(out+'/compiler-input.json',JSON.stringify({sourceShaderSHA256:sha(original),generatedCppSHA256:sha(cpp),entries,bindings,uniformLayout:{bytes:1584,craters:256,impacts:512,spawnAnchors:576,designator:672,designatorScope:688,dayCycle:704,spawnEmission:720,spawnGenes:816,spawnBrains:1200,scope:'R121 population-source layout'}},null,2));
console.log('COMPILED_LOWERING '+JSON.stringify({sourceShaderSHA256:sha(original),generatedCppSHA256:sha(cpp),entries,bindings}));
