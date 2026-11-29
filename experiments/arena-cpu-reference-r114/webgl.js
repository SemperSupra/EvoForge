// Diagnostic renderer: actual canonical terrain and state buffers, not visual parity.
import {createFixture,perspective,lookAt,multiplyMat4} from './fixture.js';
export function createRenderer(canvas,onLoss){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('No WebGL2 context');
 const lost=e=>{e.preventDefault();onLoss();};canvas.addEventListener('webglcontextlost',lost);
 function shader(type,text){const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(error);}return s;}
 const vs=shader(gl.VERTEX_SHADER,'#version 300 es\nlayout(location=0) in vec3 p;layout(location=1) in vec3 c;uniform mat4 m;uniform float size;out vec3 color;void main(){gl_Position=m*vec4(p,1.);gl_Position.z=2.*gl_Position.z-gl_Position.w;gl_PointSize=size;color=c;}');
 const fs=shader(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;in vec3 color;out vec4 outColor;void main(){outColor=vec4(color,1.);}');
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const buffer=gl.createBuffer(),vao=gl.createVertexArray(),m=gl.getUniformLocation(program,'m'),size=gl.getUniformLocation(program,'size');
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.bindVertexArray(null);
 function probe(){
  gl.clearColor(1,0,1,1);gl.clear(gl.COLOR_BUFFER_BIT);const p=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
  return {verified:!gl.isContextLost()&&gl.getError()===gl.NO_ERROR&&p[0]===255&&p[1]===0&&p[2]===255&&p[3]===255,maxTexture:gl.getParameter(gl.MAX_TEXTURE_SIZE)};
 }
 const colors=[[.92,.28,.18],[.95,.72,.15],[.22,.76,.34],[.22,.74,.97],[.95,.68,.22],[.18,.88,.78],[.56,.25,.12],[0,0,0],[.98,.91,.76]];
 let terrain=null,key=null;
 function render(s){
  const n=s.nodes,nu=new Uint32Array(n.buffer,n.byteOffset,n.length),R=s.state.arenaRadius,verts=[],points=[],links=[];
  const k=s.state.seed+':'+s.state.arenaFamily+':'+R;
  if(key!==k){terrain=createFixture(s.state.seed,s.state.arenaFamily);key=k;}
  const h=(x,z)=>terrain.surface(x,z),grid=48,water=s.state.waterLevel+s.state.tidalAmp*Math.sin(s.tick*.016*.55);
  const v=(x,z)=>{const y=h(x,z),gx=Math.min(127,Math.max(0,Math.floor((x/(R*2+1)+.5)*128))),gz=Math.min(127,Math.max(0,Math.floor((z/(R*2+1)+.5)*128))),f=s.flora[gz*128+gx]/1000;return [x,y,z,y<water?.05:.10+f*.08,y<water?.26:.14+f*.38,y<water?.52:.12+f*.06];};
  for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
   const x=(i/grid*2-1)*R,z=(j/grid*2-1)*R,x1=x+R*2/grid,z1=z+R*2/grid,r=Math.hypot((x+x1)/2,(z+z1)/2);
   if(r>R||(s.state.arenaFamily===6&&r<R*.26))continue;
   const a=v(x,z),b=v(x1,z),c=v(x,z1),d=v(x1,z1);verts.push(...a,...b,...c,...c,...b,...d);
  }
  for(let i=0;i<s.activeNodes;i++){
   const j=i*12,sp=Math.trunc(n[j+7]);if(n[j+3]<=.01||sp===7||!colors[sp])continue;
   const color=colors[sp];points.push(n[j],n[j+1],n[j+2],...color);
   const link=nu[j+10];if(link<s.activeNodes&&n[link*12+3]>.05&&n[link*12+7]===sp&&sp<6)links.push(n[j],n[j+1],n[j+2],...color,n[link*12],n[link*12+1],n[link*12+2],...color);
  }
  const width=canvas.width,height=canvas.height;
  const mat=multiplyMat4(perspective(Math.PI/3,width/height,.1,120),lookAt([R*1.7,R*1.6,R*1.7],[0,.4,0],[0,1,0]));
  gl.viewport(0,0,width,height);gl.clearColor(.028,.035,.047,1);gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);gl.uniformMatrix4fv(m,false,mat);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  function draw(values,mode,pixel){gl.uniform1f(size,pixel);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.DYNAMIC_DRAW);gl.drawArrays(mode,0,values.length/6);}
  draw(verts,gl.TRIANGLES,1);draw(links,gl.LINES,1);draw(points,gl.POINTS,7);
  const pixels=new Uint8Array(width*height*4);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  let hash=2166136261,nonBackground=0;
  for(let i=0;i<pixels.length;i+=4){hash=Math.imul(hash^pixels[i],16777619);hash=Math.imul(hash^pixels[i+1],16777619);hash=Math.imul(hash^pixels[i+2],16777619);if(pixels[i]>15||pixels[i+1]>15||pixels[i+2]>20)nonBackground++;}
  const code=gl.getError();if(code!==gl.NO_ERROR||gl.isContextLost()||nonBackground<100)throw Error('WebGL2 rendering verification failed '+code);
  return {backend:'webgl2',presentation:'diagnostic geometry, not full Arena visual parity',vertices:verts.length/6,points:points.length/6,links:links.length/12,nonBackground,hash:(hash>>>0).toString(16)};
 }
 return {probe,render,dispose(){canvas.removeEventListener('webglcontextlost',lost);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);}};
}
