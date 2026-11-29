import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,sep,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
const engine=process.argv[2]||'chromium',native=engine==='metal',out='webgl-render-evidence',root=resolve(out,'site');
assert.ok(['chromium','webkit','metal'].includes(engine));
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(url.pathname==='/favicon.ico'){res.writeHead(204).end();return;}const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));assert.ok(path.startsWith(root+sep));res.writeHead(200,{'Content-Type':extname(path)==='.js'?'text/javascript; charset=utf-8':'text/html; charset=utf-8'}).end(await readFile(path));}catch{res.writeHead(404).end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
const evidence={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),engine,scope:'identical seeded state and camera; render-only parity, no simulation scheduling equivalence',rows:[],errors:[]};
try{
 browser=await (engine==='webkit'?webkit:chromium).launch(native?{channel:'chromium',headless:true,args:['--enable-unsafe-webgpu']}:engine==='chromium'?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined);
 const page=await browser.newPage({viewport:{width:760,height:540}});page.on('pageerror',e=>evidence.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')evidence.errors.push(m.text().slice(0,1000));});
 await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForFunction(()=>!!window.renderer&&!!window.fixture);
 evidence.rows=await page.evaluate(async native=>{
  const canvas=document.getElementById('gl'),W=canvas.width,H=canvas.height;
  const {createFixture,WGSL_RENDER,perspective,lookAt,multiplyMat4}=window.fixture;
  const renderer=window.renderer.createWebGLRenderer(canvas,()=>{throw Error('Context lost');},{readback:true});
  const adapter=native?await navigator.gpu?.requestAdapter():null;
  if(native&&(!adapter||adapter.info?.isFallbackAdapter||!String(adapter.info?.vendor).toLowerCase().includes('apple')))throw Error('Native nonfallback Apple adapter required');
  let device,pipelines,bgl,depth,color,read;
  if(native){
   device=await adapter.requestDevice();
   bgl=device.createBindGroupLayout({entries:[0,1,2,3,4,5].map(binding=>({binding,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:binding===0?'uniform':'read-only-storage'}}))});
   const layout=device.createPipelineLayout({bindGroupLayouts:[bgl]}),module=device.createShaderModule({code:WGSL_RENDER});
   const info=await module.getCompilationInfo();if(info.messages.some(m=>m.type==='error'))throw Error(info.messages.map(m=>m.message).join(';'));
   pipelines={};
   for(const [id,v,f] of [['terrain','vsTerrain','fsTerrain'],['link','vsLink','fsLink'],['node','vsNode','fsNode'],['foundation','vsFoundation','fsFoundation'],['rim','vsFoundationRim','fsFoundation'],['turtle','vsWorldTurtle','fsWorldTurtle']])pipelines[id]=await device.createRenderPipelineAsync({layout,vertex:{module,entryPoint:v},fragment:{module,entryPoint:f,targets:[{format:'rgba8unorm'}]},primitive:{topology:'triangle-list'},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}});
   color=device.createTexture({size:[W,H],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
   depth=device.createTexture({size:[W,H],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});
   read=device.createBuffer({size:W*H*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  }
  function camera(f,pitch,mode,inspect){
   const s=f.state,R=s.arenaRadius,dist=R*2.7,yaw=.65,t=Math.max(0,Math.min(1,-pitch/.72));
   const baseY=s.arenaFamily===0?Math.min(-3.5,Math.min(0,s.bowlSlope)*(R+.2)**2*.07-2):-3.5;
   const ty=.4+(baseY-R*.12-.4)*t,eye=[Math.cos(yaw)*Math.cos(pitch)*dist,ty+Math.sin(pitch)*dist,Math.sin(yaw)*Math.cos(pitch)*dist];
   const b=new ArrayBuffer(432),x=new Float32Array(b),i=new Uint32Array(b);
   x.set(multiplyMat4(perspective(Math.PI/4,W/H,.1,120),lookAt(eye,[0,ty,0],[0,1,0])),0);x.set([...eye,1],16);x.set([0,.4,0,inspect],20);
   i.set([mode,f.eco.activeNodes,20,s.seed],24);
   x.set([R,s.pillarCount,s.pillarRadius,s.smoothMinK,s.bowlSlope,s.lavaRadius,s.crusherSpeed,s.surfaceGrip,s.waterLevel,s.tidalAmp,s.waterVisc,s.airWind,s.ambientTemp,s.gravityScale,s.bendStiff],28);i[43]=s.arenaFamily;
   // A concrete crater, independent of the compute path, tests uniform render layout.
   x.set([3,0,2.25,.9,.65,.24,0,0],44);return b;
  }
  const fixtures=[];
  for(let family=0;family<7;family++){
   for(let mode=0;mode<3;mode++)fixtures.push({family,mode,pitch:.72,inspect:9});
   fixtures.push({family,mode:0,pitch:-.70,inspect:9});
  }
  fixtures.push({family:0,mode:0,pitch:.04,inspect:0},{family:2,mode:0,pitch:.72,inspect:7});
  const rows=[];
  function measure(bytes){
   let coverage=0,h=2166136261;for(let i=0;i<bytes.length;i+=4){const r=bytes[i],g=bytes[i+1],b=bytes[i+2];if(Math.abs(r-7)+Math.abs(g-9)+Math.abs(b-12)>6)coverage++;h=Math.imul(h^r,16777619);h=Math.imul(h^g,16777619);h=Math.imul(h^b,16777619);}
   return {coverage,hash:(h>>>0).toString(16)};
  }
  async function gpuFrame(f,cam,draws){
   const raw=[cam,f.buffers[1],f.buffers[6],f.buffers[7],f.buffers[4],f.buffers[5]];
   const buffers=raw.map((v,i)=>{const b=device.createBuffer({size:v.byteLength,usage:(i===0?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE)|GPUBufferUsage.COPY_DST});device.queue.writeBuffer(b,0,v);return b;});
   try{
    const bg=device.createBindGroup({layout:bgl,entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
    const enc=device.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:color.createView(),clearValue:{r:.028,g:.035,b:.047,a:1},loadOp:'clear',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
    pass.setBindGroup(0,bg);for(const [id,n,count] of draws){pass.setPipeline(pipelines[id]);pass.draw(n,count);}pass.end();enc.copyTextureToBuffer({texture:color},{buffer:read,bytesPerRow:W*4,rowsPerImage:H},[W,H]);device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);const data=new Uint8Array(read.getMappedRange()).slice();read.unmap();return data;
   }finally{buffers.forEach(b=>b.destroy());}
  }
  try{
   for(const options of fixtures){
    const f=createFixture(42,options.family);
    for(let j=0;j<16;j++){f.buffers[7][16384+8500+j]=40+j;f.buffers[7][65536+8500+j]=600;}
    const cam=camera(f,options.pitch,options.mode,options.inspect);
    const receipt=renderer.draw(cam,{activeNodes:f.eco.activeNodes,nodes:f.buffers[1],genomes:f.buffers[4],creatures:f.buffers[5],flora:f.buffers[6],scents:f.buffers[7]},{pitch:options.pitch,family:options.family});
    const gl=renderer.pixels(),glStats=measure(gl);
    if(glStats.coverage<300)throw Error('Empty WebGL2 frame '+JSON.stringify(options));
    let differential=null;
    if(native){
     const gpu=await gpuFrame(f,cam,receipt.draws),gpuStats=measure(gpu);
     let sum=0,within=0,union=0,foregroundSum=0;
     for(let i=0;i<gl.length;i+=4){const d=Math.abs(gl[i]-gpu[i])+Math.abs(gl[i+1]-gpu[i+1])+Math.abs(gl[i+2]-gpu[i+2]);sum+=d;if(d<=12)within++;
      const foreground=Math.abs(gl[i]-7)+Math.abs(gl[i+1]-9)+Math.abs(gl[i+2]-12)>6||Math.abs(gpu[i]-7)+Math.abs(gpu[i+1]-9)+Math.abs(gpu[i+2]-12)>6;
      if(foreground){union++;foregroundSum+=d;}
     }
     differential={gpu:gpuStats,meanAbsoluteRgb:sum/(W*H*3),foregroundMeanAbsoluteRgb:foregroundSum/(union*3),within4MeanChannelFraction:within/(W*H),coverageRelativeError:Math.abs(glStats.coverage-gpuStats.coverage)/Math.max(1,gpuStats.coverage)};
    }
    rows.push({...options,gl:glStats,draws:receipt.draws,shader:receipt.sourceShaderSHA256,differential});
   }
   return rows;
  }finally{renderer.dispose();depth?.destroy();color?.destroy();read?.destroy();device?.destroy();}
 },native);
 await page.screenshot({path:out+'/'+engine+'-last.png'});
 assert.equal(evidence.rows.length,30);
 assert.equal(new Set(evidence.rows.filter(r=>r.pitch===.72&&r.mode===0&&r.inspect===9).map(r=>r.gl.hash)).size,7);
 if(native)for(const row of evidence.rows){
  assert.ok(row.differential.coverageRelativeError<.06,'coverage mismatch '+JSON.stringify(row));
  assert.ok(row.differential.foregroundMeanAbsoluteRgb<12,'foreground pixel mismatch '+JSON.stringify(row));
 }
 assert.deepEqual(evidence.errors,[]);
 evidence.status='PASS_RENDER_FIXTURES';
}catch(error){evidence.status='FAIL_RENDER_FIXTURES';evidence.error=String(error);throw error;}
finally{console.log('RENDER_PARITY_RECEIPT '+JSON.stringify(evidence));await writeFile(out+'/'+engine+'-receipt.json',JSON.stringify(evidence,null,2));await browser?.close();await new Promise(ok=>server.close(ok));}
