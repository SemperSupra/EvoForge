#!/usr/bin/env python3
"""Separate Safari adapter capability from exact-source ALife startup; no physical-device claim."""
import functools
import http.server
import json
import os
import pathlib
import subprocess
import sys
import threading
import time

mode = sys.argv[1]
assert mode in ("simulator", "desktop")
out = pathlib.Path("safari-capability-evidence")
out.mkdir(exist_ok=True)
root = pathlib.Path("public").resolve()
expected = "7f39561b7ae36426efe8462562f5359c0e60acbb"
source = root / "experiences/alife/index.html"
rows = []
lock = threading.Lock()
def cmd(*args, timeout=120):
    return subprocess.run(args,capture_output=True,text=True,timeout=timeout)
def require(*args,timeout=120):
    result = cmd(*args,timeout=timeout)
    if result.returncode:
        raise RuntimeError(" ".join(args)+"\n"+result.stderr+"\n"+result.stdout)
    return result.stdout.strip()
def save(name, value):
    (out/name).write_text(json.dumps(value,indent=2),encoding="utf-8")
def snapshot():
    with lock: return list(rows)
def screenshot(udid,name):
    args=("xcrun","simctl","io",udid,"screenshot",str(out/name)) if udid else ("screencapture","-x",str(out/name))
    try:
        p=cmd(*args,timeout=30)
        if p.returncode: (out/(name+".error.txt")).write_text(p.stderr)
    except Exception as error:
        (out/(name+".error.txt")).write_text(str(error))
capability="""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Safari GPU capability</title><h1>Standalone graphics capability</h1><pre id="status">Checking…</pre><script>
const send=async row=>{document.getElementById('status').textContent=JSON.stringify(row,null,2);await fetch('/__report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)});};
async function bound(p,label,ms=12000){let timer;try{return await Promise.race([p,new Promise((_,reject)=>timer=setTimeout(()=>reject(new Error(label+' timeout')),ms))]);}finally{clearTimeout(timer);}}
(async()=>{
 const result={type:'capability',ua:navigator.userAgent,secure:isSecureContext,topLevel:window===top,gpu:!!navigator.gpu,webgl2:false,attempts:[],compute:null};
 try{const gl=document.createElement('canvas').getContext('webgl2');result.webgl2=!!gl;gl?.getExtension('WEBGL_lose_context')?.loseContext();}catch(e){result.webglError=String(e);}
 if(navigator.gpu){
  let selected=null;
  for(const [name,options] of [['default',undefined],['low-power',{powerPreference:'low-power'}],['high-performance',{powerPreference:'high-performance'}],['fallback',{forceFallbackAdapter:true}]]){
   try{
    const adapter=await bound(options===undefined?navigator.gpu.requestAdapter():navigator.gpu.requestAdapter(options),'adapter '+name);
    const info=adapter?.info;
    result.attempts.push({name,available:!!adapter,vendor:info?.vendor??null,architecture:info?.architecture??null,fallback:info?.isFallbackAdapter??null,storageBuffers:adapter?.limits.maxStorageBuffersPerShaderStage??null});
    if(adapter&&!selected)selected={name,adapter};
   }catch(e){result.attempts.push({name,available:false,error:String(e)});}
  }
  if(selected){
   let device;
   try{
    device=await bound(selected.adapter.requestDevice(),'device');
    const module=device.createShaderModule({code:'@group(0) @binding(0) var<storage,read_write> output: array<u32>; @compute @workgroup_size(1) fn main(){output[0]=42u;}'});
    const pipeline=await bound(device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}}),'minimal pipeline');
    const storage=device.createBuffer({size:4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
    const readback=device.createBuffer({size:4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const binding=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:storage}}]});
    const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,binding);pass.dispatchWorkgroups(1);pass.end();encoder.copyBufferToBuffer(storage,0,readback,0,4);device.queue.submit([encoder.finish()]);
    await bound(readback.mapAsync(GPUMapMode.READ),'minimal readback');
    const value=new Uint32Array(readback.getMappedRange())[0];readback.unmap();storage.destroy();readback.destroy();
    result.compute={adapter:selected.name,value,pass:value===42};
   }catch(e){result.compute={adapter:selected.name,pass:false,error:String(e).slice(0,4096)};}
   finally{device?.destroy();}
  }
 }
 await send(result);
})().catch(e=>send({type:'capability-error',error:String(e)}));
</script>"""
arena="""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>ALife candidate probe</title><body style="margin:0"><iframe title="ALife" id="arena" style="border:0;width:100vw;height:100dvh" src="/experiences/alife/index.html?profile=mobile&amp;mode=observe&amp;seed=42"></iframe><script>
const f=document.querySelector('#arena');let clicked=false,busy=false;
async function sample(){
 if(busy)return;busy=true;
 try{
  const w=f.contentWindow,d=f.contentDocument,rpc=w.__ARENA_RPC__,s=rpc?.getState(),report=rpc?.getDiagnostics?.(),dialog=d?.getElementById('arena-message'),start=d?.getElementById('mobile-start-button'),box=dialog?.getBoundingClientRect();
  const row={type:'arena',at:Date.now(),ua:w.navigator.userAgent,secure:w.isSecureContext,gpu:!!w.navigator.gpu,viewport:[w.innerWidth,w.innerHeight,w.devicePixelRatio],phase:s?.phase??'unavailable',tick:s?.tick??null,sampled:s?.telemetry?.sampled??null,error:String(s?.error??'').slice(0,16384),diagnostic:report?{stage:report.stage,entryPoint:report.entryPoint,kind:report.kind,truncated:report.truncated,limits:report.limits}:null,startDisabled:start?.disabled??null,scriptedStart:clicked,recovery:dialog?{modal:dialog.matches(':modal'),focus:d.activeElement?.id,visibleText:dialog.innerText.slice(0,600),textLength:dialog.innerText.length,bounded:!!box&&box.left>=-1&&box.top>=-1&&box.right<=w.innerWidth+1&&box.bottom<=w.innerHeight+1,returnLink:dialog.querySelector('a')?.getAttribute('href'),retry:!!d.getElementById('arena-retry'),download:!!d.getElementById('arena-diagnostics')}:null};
  await fetch('/__report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)});
  if(!clicked&&s?.phase==='awaiting-start'&&start&&!start.disabled){clicked=true;start.click();}
 }catch(e){await fetch('/__report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'arena-probe-error',error:String(e)})}).catch(()=>{});}
 finally{busy=false;}
}
setInterval(sample,1500);f.addEventListener('load',sample);
</script></body>"""
class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        body={"/__capability":capability,"/__arena":arena}.get(self.path)
        if body is None:
            if self.path=="/favicon.ico":
                self.send_response(204);self.end_headers();return
            return super().do_GET()
        data=body.encode()
        self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8");self.send_header("Content-Length",str(len(data)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(data)
    def do_POST(self):
        if self.path!="/__report": self.send_error(404);return
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=65536: self.send_error(413);return
            row=json.loads(self.rfile.read(n))
            with lock:
                rows.append(row)
                with (out/"samples.jsonl").open("a",encoding="utf-8") as f:f.write(json.dumps(row)+"\n")
            self.send_response(204);self.end_headers()
        except Exception: self.send_error(400)
receipt={"status":"NOT_EXECUTED","physicalDevice":False,"mode":mode,"expectedArenaBlob":expected,"scope":"standalone top-level Safari graphics capability; exact Arena source screenshot; same-origin scripted admission/RPC smoke, not physical touch, thermal or full product acceptance"}
udid=None
server=None
try:
    receipt["checkout"]=require("git","rev-parse","HEAD")
    receipt["expectedCheckout"]=os.environ.get("EXPECTED_SOURCE")
    assert receipt["checkout"]==receipt["expectedCheckout"],"checkout source mismatch"
    receipt["arenaBlob"]=require("git","hash-object",str(source))
    assert receipt["arenaBlob"]==expected,"Arena blob mismatch"
    receipt["host"]=require("uname","-m")
    receipt["macOS"]=require("sw_vers","-productVersion")
    receipt["xcode"]=require("xcodebuild","-version")
    if mode=="simulator":
        types=json.loads(require("xcrun","simctl","list","devicetypes","-j"))["devicetypes"]
        runtimes=json.loads(require("xcrun","simctl","list","runtimes","-j"))["runtimes"]
        save("inventory.json",{"types":types,"runtimes":runtimes})
        ios=[r for r in runtimes if r.get("isAvailable") and ".iOS-" in r["identifier"]]
        ios.sort(key=lambda r:tuple(int(v) for v in r.get("version","0").split(".")),reverse=True)
        phones=[d for d in types if d["name"].startswith("iPhone ")]
        phones.sort(key=lambda d:(d["name"]!="iPhone 12",d["name"] not in ("iPhone 17","iPhone 16"),d["name"]))
        attempts=[]
        for phone in phones:
            for runtime in ios:
                p=cmd("xcrun","simctl","create","EvoForge Safari capability",phone["identifier"],runtime["identifier"])
                attempts.append({"type":phone["name"],"runtime":runtime["identifier"],"returncode":p.returncode,"stderr":p.stderr[:1000]})
                if p.returncode==0:
                    udid=p.stdout.strip();receipt.update(device=phone["name"],runtime=runtime["identifier"],exactModel=phone["name"]=="iPhone 12");break
            if udid:break
        save("creation-attempts.json",attempts)
        if not udid: receipt["status"]="NOT_EXECUTED_NO_COMPATIBLE_SIMULATOR";raise RuntimeError("No compatible simulator")
        require("xcrun","simctl","boot",udid)
        require("xcrun","simctl","bootstatus",udid,"-b",timeout=240)
    else:
        receipt["device"]="hosted Mac desktop Safari"
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Handler,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin="http://127.0.0.1:"+str(server.server_port)
    def visit(path):
        if udid:require("xcrun","simctl","openurl",udid,origin+path)
        else:require("open","-a","Safari",origin+path)
    visit("/__capability")
    deadline=time.monotonic()+180
    cap=None
    while time.monotonic()<deadline:
        cap=next((r for r in snapshot() if r.get("type") in ("capability","capability-error")),None)
        if cap:break
        time.sleep(2)
    receipt["capability"]=cap
    screenshot(udid,"01-standalone-capability.png")
    if not cap or cap.get("type")!="capability" or not cap.get("topLevel") or not cap.get("secure"):
        receipt["status"]="NOT_EXECUTED_CAPABILITY_PROBE_INCOMPLETE";raise RuntimeError("No valid top-level secure Safari observation")
    visit("/experiences/alife/index.html?profile=mobile&mode=observe&seed=42")
    time.sleep(10)
    screenshot(udid,"02-top-level-arena.png")
    visit("/__arena")
    deadline=time.monotonic()+180
    last=None
    while time.monotonic()<deadline:
        time.sleep(2)
        arms=[r for r in snapshot() if r.get("type")=="arena"]
        if not arms:continue
        last=arms[-1]
        if last.get("phase")=="error":
            rec=last.get("recovery") or {}
            receipt["recoveryUI"]=bool(rec.get("modal") and rec.get("bounded") and rec.get("focus")=="arena-error-title" and rec.get("textLength",1000)<500 and rec.get("returnLink") and rec.get("retry") and rec.get("download") and not last.get("sampled"))
            if (last.get("diagnostic") or {}).get("stage")=="adapter" and not any(a.get("available") for a in cap.get("attempts",[])):
                receipt["status"]="NOT_EXECUTED_STANDALONE_AND_ARENA_NO_ADAPTER"
            else:receipt["status"]="FAIL_ARENA"
            if not receipt["recoveryUI"]:receipt["status"]="FAIL_RECOVERY_UI"
            break
        if last.get("phase")=="awaiting-start" and last.get("startDisabled") and not last.get("gpu"):
            receipt["status"]="NOT_EXECUTED_WEBGPU_UNAVAILABLE";break
        running=[r for r in arms if r.get("phase")=="running" and isinstance(r.get("tick"),int) and r.get("sampled")]
        if len(running)>1 and running[-1]["at"]-running[0]["at"]>=15000 and running[-1]["tick"]>running[0]["tick"]:
            receipt["status"]="PASS_SCOPED_SAFARI_SMOKE" if mode=="desktop" or receipt["exactModel"] else "PASS_ALTERNATE_MODEL_ONLY";break
    else:receipt["status"]="FAIL_NO_SUSTAINED_MEASURED_RUN"
    receipt["lastArena"]=last
    screenshot(udid,"03-arena-outcome.png")
except Exception as error:
    if receipt["status"]=="NOT_EXECUTED":receipt["status"]="NOT_EXECUTED_RUNNER_OR_HARNESS"
    receipt["exception"]=str(error)
finally:
    save("receipt.json",receipt)
    if server:server.shutdown()
    if udid:
        cmd("xcrun","simctl","shutdown",udid)
        cmd("xcrun","simctl","delete",udid)
print("SAFARI_CAPABILITY_RECEIPT "+json.dumps(receipt))
raise SystemExit(0 if receipt["status"]=="PASS_SCOPED_SAFARI_SMOKE" else 1)
