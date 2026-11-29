import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {serve} from '../human-ux-r58/server.mjs';
const path='public/experiences/alife/index.html';
const corrected=await readFile(path,'utf8');
const baseline=execFileSync('git',['show','e836fed20d8f19ce9371a98ecbe617cbbc80f639:'+path],{encoding:'utf8'});
const extract=(s,n)=>{const a=s.indexOf('const WGSL_'+n+' = /* wgsl */'+String.fromCharCode(96));assert.ok(a>=0);const start=s.indexOf(String.fromCharCode(96),a)+1,end=s.indexOf(String.fromCharCode(96)+';',start);return s.slice(start,end);};
const source=extract(corrected,'COMPUTE').replace('$'+'{WGSL_CRATERS}',extract(corrected,'CRATERS'));
assert.equal(source,extract(baseline,'COMPUTE').replace('$'+'{WGSL_CRATERS}',extract(baseline,'CRATERS')));
const declarations=source.slice(0,source.indexOf('@group(0) @binding(0)'));
const shader=declarations+
'\n@group(0) @binding(0) var<uniform> params:SimParams;\n@group(0) @binding(1) var<storage,read_write> result:array<vec4<f32>>;\n@compute @workgroup_size(1) fn probe(){ for(var i=0u;i<8u;i++){result[2u*i]=params.craters[i].shape;result[2u*i+1u]=params.craters[i].material;} for(var j=0u;j<4u;j++){result[16u+j]=params.impacts[j];} }';
const craters=Array.from({length:8},(_,i)=>({x:100+i,z:200+i,radius:300+i,depth:400+i,nutrients:500+i,rim:600+i}));
const impacts=Array.from({length:4},(_,i)=>({x:700+i,z:800+i,radius:900+i,impulse:1000+i}));
const expected=craters.flatMap(c=>[c.x,c.z,c.radius,c.depth,c.nutrients,c.rim,0,0]).concat(impacts.flatMap(e=>[e.x,e.z,e.radius,e.impulse]));
function pack(html){
 const size=Number(html.match(/const simBuf = new ArrayBuffer\((\d+)\)/)[1]);
 const offsets=html.match(/packCraters\(f32,(\d+)\);packImpacts\(f32,(\d+)\)/).slice(1).map(Number);
 const begin=html.indexOf('function packCraters(out,offset)'),end=html.indexOf('// CPU-side height matches',begin);
 const packers=new Function('strikeWorld','impactTickEvents',html.slice(begin,end)+'\nreturn {packCraters,packImpacts};')({craters},impacts);
 const f=new Float32Array(size/4);packers.packCraters(f,offsets[0]);packers.packImpacts(f,offsets[1]);
 return {size,offsets,values:Array.from(f)};
}
const old=pack(baseline),next=pack(corrected);
assert.deepEqual([old.size,old.offsets,next.size,next.offsets],[608,[72,136],576,[64,128]]);
const out='uniform-abi-evidence';await mkdir(out,{recursive:true});
const {base,close}=await serve();let browser;
try{
 browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']});
 const page=await browser.newPage();await page.goto(base);
 const result=await page.evaluate(async({shader,old,next})=>{
  const adapter=await navigator.gpu?.requestAdapter();if(!adapter)throw Error('No native WebGPU adapter');
  const info=adapter.info;if(info?.isFallbackAdapter||!String(info?.vendor).toLowerCase().includes('apple'))throw Error('Not native Apple GPU');
  const device=await adapter.requestDevice();
  try{
   const module=device.createShaderModule({code:shader});
   const diagnostics=await module.getCompilationInfo();if(diagnostics.messages.some(m=>m.type==='error'))throw Error(diagnostics.messages.map(m=>m.message).join('; '));
   const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'probe'}});
   async function run(input){
    const u=device.createBuffer({size:input.size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const v=device.createBuffer({size:320,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
    const read=device.createBuffer({size:320,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    try{
     device.queue.writeBuffer(u,0,new Float32Array(input.values));
     const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}},{binding:1,resource:{buffer:v}}]});
     const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(1);pass.end();enc.copyBufferToBuffer(v,0,read,0,320);device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
     const a=Array.from(new Float32Array(read.getMappedRange()));read.unmap();return a;
    }finally{u.destroy();v.destroy();read.destroy();}
   }
   return {adapter:{vendor:info.vendor,architecture:info.architecture,fallback:info.isFallbackAdapter},baseline:await run(old),candidate:await run(next)};
  }finally{device.destroy();}
 },{shader,old,next});
 const receipt={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'native WGSL readback of all 8 crater records and 4 impact vectors; exact original pack functions and corrected offsets',expected,...result};
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
 console.log('UNIFORM_ABI_RECEIPT '+JSON.stringify(receipt));
 assert.notDeepEqual(result.baseline,expected);
 assert.deepEqual(result.candidate,expected);
}finally{await browser?.close();await close();}
