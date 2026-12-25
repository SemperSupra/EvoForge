// Narrow source-derived GLSL ES 3.00 rendering for the frozen ALife WGSL renderer.
// Preserve procedural geometry, fragment expressions and draw sequence; lower
// storage reads to integer textures and WGSL clip depth to GL clip depth.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const html=await readFile(process.argv[2]||'public/experiences/alife/index.html','utf8');
const dest=process.argv[3]||'webgl-render-evidence/site';
const extract=name=>{const start='const WGSL_'+name+' = /* wgsl */'+String.fromCharCode(96);assert.equal(html.split(start).length,2);const a=html.indexOf(start)+start.length;return html.slice(a,html.indexOf(String.fromCharCode(96)+';',a));};
const source=extract('RENDER').replace('$'+'{WGSL_CRATERS}',extract('CRATERS'));
const s=source.replace(/\/\/[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'');
const types={
 craterOffset:{float:'value r bowl rim',uint:'i',CraterRecord:'c'},
 mineralPotential:{float:'value r f',uint:'i',CraterRecord:'c'},
 ageFactor:{},ageColor:{float:'a'},square:{},terrainHeight:{},
 baseTerrainHeight:{float:'r s amp meander rimR sink normR dTrack',uint:'fam'},
 inspectColor:{uint:'kind',float:'gray'},speciesBaseColor:{},guildTint:{},speciesColor:{},
 vsLink:{uint:'nodeIdx k linkA sp',Node:'n other',vec2:'uv',vec3:'direction middle side p',bool:'hybrid',float:'width'},
 fsLink:{float:'edge shade lum',vec3:'col'},
 vsNode:{vec2:'uv axes',Node:'n',vec3:'p forward right up d projected worldP',uint:'sp lid linkA',float:'taper'},
 fsNode:{vec2:'uv',float:'r angle limit z shade luminance sensor',bool:'boneCore shaft ends',vec3:'normal color'},
 foundationY:{float:'r'},foundationVertex:{},foundationCorner:{},liteShellPoint:{},reverseShellTriangle:{},liteShellXZ:{},
 vsFoundation:{uint:'q',float:'a inner r',vec2:'xz'},
 vsFoundationRim:{uint:'q',float:'a r y',vec2:'xz'},
 fsFoundation:{float:'strata grain'},
 vsWorldTurtle:{uint:'q cell',float:'phi theta lighting terrainFloor anchor',vec2:'anchorPoint',vec3:'n p normal color'},
 fsWorldTurtle:{vec3:'col',float:'u v'},
 vsTerrain:{uint:'gridN quadIdx corner gx gz ox oz',float:'u v',vec2:'xz',vec3:'p'},
 fsTerrain:{vec2:'xz gridWidth uv grid q dir local',uint:'gIdx fireTicks h kind',int:'nPillars',float:'r flora simT wLevel gridMask terrainChange depth ventHeat tNorm ringR sector ang localAng dPillar theta proj scorch ember phase pulse life core glow f gray',vec3:'col base'}
};
function split(list){let d=0,a=0,o=[];for(let i=0;i<list.length;i++){if(list[i]==='<')d++;if(list[i]==='>')d--;if(list[i]===','&&d===0){o.push(list.slice(a,i).trim());a=i+1;}}assert.equal(d,0);o.push(list.slice(a).trim());return o.filter(Boolean);}
function type(t){const x=t.trim().replace(/vec([234])<f32>/g,'vec$1').replace(/vec([234])<u32>/g,'uvec$1').replace(/vec([234])<i32>/g,'ivec$1').replace(/mat4x4<f32>/g,'mat4').replace(/\bf32\b/g,'float').replace(/\bu32\b/g,'uint').replace(/\bi32\b/g,'int');assert.match(x,/^[A-Za-z_]\w*$/);return x;}
function decl(d){d=d.trim().replace(/@(?:builtin|location|interpolate)\([^)]*\)\s*/g,'');const m=d.match(/^(\w+)\s*:\s*(.*)$/);assert.ok(m,d);const a=m[2].match(/^array<(.+),\s*(\d+)>$/);return a?type(a[1])+' '+m[1]+'['+a[2]+']':type(m[2])+' '+m[1];}
const structs=[];
for(const name of ['CraterRecord','ArenaParams','MultiphaseParams','CameraUniforms','Node','VSOut']){
 const m=s.match(new RegExp('struct\\s+'+name+'\\s*\\{([^}]+)\\}'));
 assert.ok(m,name);structs.push('struct '+name+' { '+split(m[1]).map(decl).join('; ')+'; };');
}
const header=[
 '#version 300 es','precision highp float;','precision highp int;','precision highp usampler2D;',
 ...structs,
 'layout(std140) uniform CameraBlock { CameraUniforms cam; };',
 'uniform highp usampler2D nodeData, genomeData, creatureData, floraData, scentData;',
 'uvec4 word4(highp usampler2D data, uint i){return texelFetch(data,ivec2(int(i%256u),int(i/256u)),0);}',
 'Node readNode(uint i){return Node(uintBitsToFloat(word4(nodeData,i*3u)),uintBitsToFloat(word4(nodeData,i*3u+1u)),word4(nodeData,i*3u+2u));}',
 'vec4 genomeDiet(uint i){return uintBitsToFloat(word4(genomeData,i*8u+1u));}',
 'uint creatureBirth(uint i){return word4(creatureData,i*2u+1u).z;}',
 'uint gridWord(highp usampler2D data,uint i){return word4(data,i/4u)[int(i%4u)];}',
 'float choose(float a,float b,bool c){return c?b:a;}',
 'vec2 choose(vec2 a,vec2 b,bool c){return c?b:a;}',
 'vec3 choose(vec3 a,vec3 b,bool c){return c?b:a;}',
 'vec4 choose(vec4 a,vec4 b,bool c){return c?b:a;}',
 'uint choose(uint a,uint b,bool c){return c?b:a;}'
].join('\n');
const funcs=[];
const re=/(?:(@vertex|@fragment)\s+)?fn\s+(\w+)\s*\(([^)]*(?:\)[^)]*)*?)\)\s*(?:->\s*([^{}]+?))?\s*\{/g;
for(const m of s.matchAll(re)){
 const name=m[2];assert.ok(Object.hasOwn(types,name),'unknown function '+name);
 let k=m.index+m[0].length,d=1;while(d&&k<s.length){if(s[k]==='{')d++;else if(s[k]==='}')d--;k++;}assert.equal(d,0);
 let body=s.slice(m.index+m[0].length,k-1);
 const locals=Object.fromEntries(Object.entries(types[name]).flatMap(([t,n])=>n.split(' ').filter(Boolean).map(v=>[v,t])));
 body=body.replace(/\b(let|var)\s+(\w+)\s*(?::\s*([^=;]+?))?\s*(?:=\s*([^;]+))?;/g,(_,kind,id,explicit,expr)=>{
  if(expr){
   const arr=expr.trim().match(/^array<(.+?),\s*(\d+)>\(([\s\S]*)\)$/);
   if(arr){const t=type(arr[1]);return t+' '+id+'['+arr[2]+'] = '+t+'['+arr[2]+']('+arr[3]+');';}
  }
  const t=explicit?type(explicit):locals[id];assert.ok(t,'missing local type '+name+'.'+id+' = '+expr);
  const value=expr??(t==='VSOut'?'VSOut(vec4(0.0),vec2(0.0),vec3(0.0),vec3(0.0),0u,0u)':null);
  assert.ok(value!==null,'uninitialized local '+name+'.'+id);return t+' '+id+' = '+value+';';
 });
 const result=type(m[4].replace(/@location\([^)]*\)\s*/g,''));
 let args=split(m[3]).map(decl).join(', ');
 let text=result+' '+name+'('+args+') { '+body+' }';
 text=text.replace(/\bgenomes\[([^\]]+)\]\.diet\b/g,'genomeDiet($1)').replace(/\bcreatureVisual\[([^\]]+)\]\.birthTick\b/g,'creatureBirth($1)')
 .replace(/\bnodes\[([^\]]+)\]/g,'readNode($1)').replace(/\bfloraGrid\[([^\]]+)\]/g,'gridWord(floraData,$1)').replace(/\bscentGrid\[([^\]]+)\]/g,'gridWord(scentData,$1)')
 .replace(/vec([234])<f32>/g,'vec$1').replace(/vec([234])<u32>/g,'uvec$1')
 .replace(/\bf32\(/g,'float(').replace(/\bu32\(/g,'uint(').replace(/\bi32\(/g,'int(')
 .replace(/\bselect\(/g,'choose(').replace(/\batan2\(/g,'atan(')
 .replace(/\bout\b/g,'result').replace(/\bin\b/g,'inputData');
 assert.ok(!/\b(?:let|var|fn)\s+\w+|@builtin|@location|array<|vec[234]</.test(text),'unlowered '+name);
 funcs.push({name,stage:m[1]||'shared',text,args:m[3]});
}
assert.equal(funcs.length,Object.keys(types).length);
const shared=funcs.filter(f=>f.stage==='shared').map(f=>f.text).join('\n');
const pairs=[['terrain','vsTerrain','fsTerrain'],['link','vsLink','fsLink'],['node','vsNode','fsNode'],['foundation','vsFoundation','fsFoundation'],['rim','vsFoundationRim','fsFoundation'],['turtle','vsWorldTurtle','fsWorldTurtle']];
const programs={};
for(const [id,v,f] of pairs){
 const vs=funcs.find(x=>x.name===v),fs=funcs.find(x=>x.name===f);assert.ok(vs&&fs);
 const args=vs.args.includes('instance_index')?'uint(gl_VertexID),uint(gl_InstanceID)':'uint(gl_VertexID)';
 const vert=[header,shared,vs.text,'out vec2 uvOut;out vec3 worldOut;out vec3 colorOut;flat out uint speciesOut;flat out uint partOut;',
 'void main(){VSOut v='+v+'('+args+');gl_Position=v.clipPos;gl_Position.z=2.0*gl_Position.z-gl_Position.w;uvOut=v.localUV;worldOut=v.worldPos;colorOut=v.color;speciesOut=v.species;partOut=v.part;}'].join('\n');
 const frag=[header,shared,fs.text,'in vec2 uvOut;in vec3 worldOut;in vec3 colorOut;flat in uint speciesOut;flat in uint partOut;out vec4 fragColor;',
 'void main(){fragColor='+f+'(VSOut(gl_FragCoord,uvOut,worldOut,colorOut,speciesOut,partOut));}'].join('\n');
 programs[id]={vert,frag};
}
await mkdir(dest,{recursive:true});
const hash=createHash('sha256').update(source).digest('hex');
await writeFile(dest+'/render-shaders.js','// Generated from frozen original render shader.\nexport const sourceShaderSHA256='+JSON.stringify(hash)+';\nexport const programs='+JSON.stringify(programs)+';\n');
console.log('WEBGL_RENDER_LOWERED '+JSON.stringify({sourceShaderSHA256:hash,programs:Object.keys(programs),functions:funcs.length}));
