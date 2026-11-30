// Source-derived rendering adapter. All state comes from the admitted simulation.
import {programs,sourceShaderSHA256} from './render-shaders.js';
const WIDTH=256,WORDS=WIDTH*4;
const ids=['nodeData','genomeData','creatureData','floraData','scentData'];
const counts=[7200*12,512*32,512*8,16384,16384*5];
const pairs=['terrain','link','node','foundation','rim','turtle'];
function words(v){if(v instanceof ArrayBuffer)return new Uint32Array(v);if(!ArrayBuffer.isView(v)||v.byteOffset%4||v.byteLength%4)throw Error('unaligned render storage');return new Uint32Array(v.buffer,v.byteOffset,v.byteLength/4);}
export function createWebGLRenderer(canvas,onLoss=()=>{},{readback=false}={}){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:true,preserveDrawingBuffer:readback});
 if(!gl)throw Error('No usable WebGL2 rendering context');
 let disposed=false;
 const resources={programs:{},textures:[],buffer:null,vao:null};
 const loss=e=>{e.preventDefault();onLoss('WebGL2 context lost');};
 canvas.addEventListener('webglcontextlost',loss);
 function check(stage){const e=gl.getError();if(e!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL2 '+stage+' error '+e);}
 function compile(type,source,id){
  const sh=gl.createShader(type);if(!sh)throw Error('Shader allocation: '+id);
  gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(id+' compilation: '+e);}
  return sh;
 }
 function dispose(){
  if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',loss);
  for(const p of Object.values(resources.programs))gl.deleteProgram(p);
  for(const t of resources.textures)gl.deleteTexture(t.texture);
  if(resources.buffer)gl.deleteBuffer(resources.buffer);if(resources.vao)gl.deleteVertexArray(resources.vao);
 }
 try{
  if(gl.getParameter(gl.MAX_TEXTURE_SIZE)<WIDTH||gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<3||gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)<2)throw Error('Insufficient WebGL2 texture limits');
  const ubo=resources.buffer=gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER,ubo);gl.bufferData(gl.UNIFORM_BUFFER,432,gl.DYNAMIC_DRAW);gl.bindBufferBase(gl.UNIFORM_BUFFER,0,ubo);
  const vao=resources.vao=gl.createVertexArray();gl.bindVertexArray(vao);
  for(const id of pairs){
   const {vert,frag}=programs[id];let v,f,p;
   try{
    v=compile(gl.VERTEX_SHADER,vert,id+' vertex');f=compile(gl.FRAGMENT_SHADER,frag,id+' fragment');
    p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(id+' link: '+gl.getProgramInfoLog(p));
    resources.programs[id]=p;
    const block=gl.getUniformBlockIndex(p,'CameraBlock');if(block===gl.INVALID_INDEX)throw Error(id+' camera block missing');
    const size=gl.getActiveUniformBlockParameter(p,block,gl.UNIFORM_BLOCK_DATA_SIZE);
    if(size!==432)throw Error(id+' camera ABI size '+size);
    gl.uniformBlockBinding(p,block,0);gl.useProgram(p);
    for(let i=0;i<ids.length;i++){const location=gl.getUniformLocation(p,ids[i]);if(location!==null)gl.uniform1i(location,i);}
   }finally{if(v)gl.deleteShader(v);if(f)gl.deleteShader(f);if(p&&!resources.programs[id])gl.deleteProgram(p);}
  }
  for(let i=0;i<ids.length;i++){
   const texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   const height=Math.ceil(counts[i]/WORDS);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32UI,WIDTH,height);
   resources.textures.push({texture,height,padded:new Uint32Array(height*WORDS)});
  }
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  check('initialization');
 }catch(error){dispose();throw error;}
 function upload(i,data,limit){
  const src=words(data),n=limit??src.length,t=resources.textures[i];
  if(n<1||n>counts[i]||n>src.length)throw Error('Invalid render storage length '+ids[i]);
  const height=Math.ceil(n/WORDS);
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t.texture);
  let view=src.subarray(0,n);
  if(n%WORDS){t.padded.fill(0,n,height*WORDS);t.padded.set(view,0);view=t.padded.subarray(0,height*WORDS);}
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,WIDTH,height,gl.RGBA_INTEGER,gl.UNSIGNED_INT,view);
 }
 let uploaded=false,disposedCheck=()=>{if(disposed)throw Error('Renderer disposed');};
 function draw(camera,storage,{pitch=0.72,family=0,refresh=true,cameraDetailLow=false,present=false}={}){
  disposedCheck();const n=storage.activeNodes;
  if(!Number.isInteger(n)||n<1||n>7200||camera.byteLength!==432)throw Error('Invalid camera/node ABI');
  if(refresh||!uploaded){
   upload(0,storage.nodes,n*12);upload(1,storage.genomes);upload(2,storage.creatures);upload(3,storage.flora);upload(4,storage.scents);uploaded=true;
  }
  gl.bindBuffer(gl.UNIFORM_BUFFER,resources.buffer);gl.bufferSubData(gl.UNIFORM_BUFFER,0,new Uint8Array(camera));gl.bindBufferBase(gl.UNIFORM_BUFFER,0,resources.buffer);
  gl.bindVertexArray(resources.vao);gl.viewport(0,0,canvas.width,canvas.height);
  gl.clearColor(.028,.035,.047,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const draws=[];
  function render(id,vertices,instances=1){gl.useProgram(resources.programs[id]);gl.drawArraysInstanced(gl.TRIANGLES,0,vertices,instances);draws.push([id,vertices,instances]);}
  render('foundation',cameraDetailLow?64*16*6:128*32*6);render('rim',cameraDetailLow?64*6:128*6,family===6?2:1);const guardianDrawn=pitch<=.50;if(guardianDrawn)render('turtle',16*8*6,8);canvas.dataset.guardianDrawn=String(guardianDrawn);canvas.dataset.guardianPitch=String(pitch);
  if(pitch>=0){render('terrain',(cameraDetailLow?32:64)**2*6);render('link',n*6);render('node',6,n);}
  if(present)gl.flush(); // Submit paused camera presentation without synchronous readback.
  check('frame');
  return {sourceShaderSHA256,draws};
 }
 function pixels(){disposedCheck();if(!readback)throw Error('Readback not enabled');const data=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);check('readback');const row=canvas.width*4,flipped=new Uint8Array(data.length);for(let y=0;y<canvas.height;y++)flipped.set(data.subarray(y*row,(y+1)*row),(canvas.height-1-y)*row);return flipped;}
 return Object.freeze({draw,pixels,dispose,sourceShaderSHA256,limits:{maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),maxVertexTextureImageUnits:gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)}});
}
