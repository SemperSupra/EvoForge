import { DUAL_BACKEND_BUILD } from "../experiences";
// Lightweight runtime observation and admission. Never import a demo backend here.
export type BackendId = "cpu-canvas2d" | "webgpu" | "cpu-wasm-webgl2";
export type ProbeState = "not-checked" | "checking" | "eligible" | "unavailable";
export type BackendReceipt = { state: ProbeState; reason: string };
export type RuntimeReceipt = {
  schema: 1; cpu: BackendReceipt;
  webgpu: BackendReceipt & { apiPresent: boolean; attempts: { name: string; available: boolean; storageBuffers: number | null; fallback: boolean | null; error?: string }[] };
  webgl2: BackendReceipt;
};
type GPUAdapter = { limits?: { maxStorageBuffersPerShaderStage?: number }; info?: { isFallbackAdapter?: boolean }; isFallbackAdapter?: boolean };
type GPU = {requestAdapter(options?: { powerPreference?: "low-power"|"high-performance"; forceFallbackAdapter?: boolean }): Promise<GPUAdapter|null>};
const api=()=> (navigator as Navigator & { gpu?: GPU }).gpu;
const receipt=(state:ProbeState,reason:string):BackendReceipt=>({state,reason});
export function initialRuntime():RuntimeReceipt {
 const present=typeof api()?.requestAdapter==="function";
 return {schema:1,cpu:receipt("not-checked","CPU rendering prerequisites not yet checked"),
  webgpu:{...receipt(present?"not-checked":"unavailable",present?"Check graphics support before opening Arena":"WebGPU API unavailable"),apiPresent:present,attempts:[]},
  webgl2:receipt("not-checked","WebGL2 not yet checked")};
}
export function admission(backend:BackendId,r:RuntimeReceipt):BackendReceipt {
 switch(backend){
 case "cpu-canvas2d":return {...r.cpu};
 case "webgpu":return {state:r.webgpu.state,reason:r.webgpu.reason};
 case "cpu-wasm-webgl2": {
  if(!DUAL_BACKEND_BUILD)return receipt("unavailable","CPU/WASM–WebGL2 ALife backend is not implemented in this build");
  if(r.webgl2.state!=="eligible")return {...r.webgl2};
  try{if(typeof Worker!=="function"||typeof WebAssembly!=="object"||!WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0])))return receipt("unavailable","WASM worker prerequisites unavailable");}catch{return receipt("unavailable","WASM validation failed");}
  return receipt("eligible","WebGL2 verified and WASM worker prerequisites available; initialize after launch.");
 }
 }
}
function bounded<T>(p:Promise<T>,ms:number):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 return Promise.race([p,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(Error("Capability check timed out")),ms);})]).finally(()=>{if(timer!==undefined)clearTimeout(timer);});
}
function observeCpu():BackendReceipt {
 try{
  const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;
  const ctx=canvas.getContext("2d");if(!ctx)return receipt("unavailable","Canvas 2D context unavailable");
  ctx.fillStyle="#ff00ff";ctx.fillRect(0,0,1,1);
  const p=ctx.getImageData(0,0,1,1).data;
  if(p[0]!==255||p[1]!==0||p[2]!==255||p[3]!==255)return receipt("unavailable","Canvas 2D readback failed");
  if(typeof Worker!=="function")return receipt("unavailable","Web Worker API unavailable");
  if(!globalThis.indexedDB)return receipt("unavailable","IndexedDB unavailable");
  return receipt("eligible","Canvas 2D verified; Worker and IndexedDB APIs available. Runtime initialization follows selection.");
 }catch(error){return receipt("unavailable",String(error).slice(0,256));}
}
function observeGL():BackendReceipt {
 let gl:WebGL2RenderingContext|null=null;
 try{
  const c=document.createElement("canvas");c.width=1;c.height=1;
  gl=c.getContext("webgl2",{alpha:true,antialias:false,preserveDrawingBuffer:true});
  if(!gl)return receipt("unavailable","WebGL2 context unavailable");
  gl.clearColor(1,0,1,1);gl.clear(gl.COLOR_BUFFER_BIT);const p=new Uint8Array(4);
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR||p[0]!==255||p[1]!==0||p[2]!==255||p[3]!==255)return receipt("unavailable","WebGL2 readback failed");
  return receipt("eligible","WebGL2 rendering verified; this does not establish simulation support");
 }catch(error){return receipt("unavailable",String(error).slice(0,256));}
 finally{try{gl?.getExtension("WEBGL_lose_context")?.loseContext();}catch{/* disposable probe */}}
}
export function observeBaseRuntime():RuntimeReceipt {
 const r=initialRuntime();r.cpu=observeCpu();return r;
}
export async function observeGraphics(base:RuntimeReceipt):Promise<RuntimeReceipt> {
 const r=structuredClone(base);r.webgl2=observeGL();
 r.webgpu={...initialRuntime().webgpu};
 const gpu=api();
 if(!r.webgpu.apiPresent||!gpu)return r;
 r.webgpu.state="checking";
 const requests:readonly [string,Parameters<GPU["requestAdapter"]>[0]][]=[
  ["default",undefined],["low-power",{powerPreference:"low-power"}],["high-performance",{powerPreference:"high-performance"}],["fallback",{forceFallbackAdapter:true}]
 ];
 for(const [name,options] of requests){
  try{
   const adapter=await bounded(options===undefined?gpu.requestAdapter():gpu.requestAdapter(options),2500);
   const storageBuffers=adapter?.limits?.maxStorageBuffersPerShaderStage??null;
   const fallback=adapter?.info?.isFallbackAdapter??adapter?.isFallbackAdapter??null;
   r.webgpu.attempts.push({name,available:!!adapter,storageBuffers,fallback});
   if(adapter&&storageBuffers!==null&&storageBuffers>=8&&fallback!==true&&name!=="fallback"){
    r.webgpu.state="eligible";r.webgpu.reason="Eligible WebGPU adapter found; Arena must still initialize its device and pipelines.";return r;
   }
  }catch(error){r.webgpu.attempts.push({name,available:false,storageBuffers:null,fallback:null,error:String(error).slice(0,256)});}
 }
 r.webgpu.state="unavailable";r.webgpu.reason="No eligible WebGPU adapter (Arena requires eight storage buffers; fallback not qualified)";
 return r;
}
export function selectBackend(backends:readonly BackendId[],r:RuntimeReceipt):BackendId|null{
 return backends.find(b=>admission(b,r).state==="eligible")??null;
}
export function projectActions<T>(backends:readonly BackendId[],actions:readonly T[],r:RuntimeReceipt):readonly T[]{
 return selectBackend(backends,r)!==null?actions:[];
}
