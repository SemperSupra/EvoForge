#!/usr/bin/env python3
"""R145: diagnostic-only isolated GLSL terrain variant on exact frozen R140 iOS Simulator Safari.
This is NOT physical iPhone, native user touch, VoiceOver or device thermal qualification.
"""
import functools
import hashlib
import http.server
import json
import os
import pathlib
import subprocess
import threading
import time
from urllib.parse import urlsplit

OUTPUT = pathlib.Path("ios-shader-r145-evidence")
OUTPUT.mkdir(exist_ok=True)
ROOT = pathlib.Path("dist").resolve()
HTML = ROOT / "experiences/alife/index.html"
WASM = ROOT / "experiences/alife/compiled.wasm"
FROZEN_WASM_SHA256 = "6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4"

def call(*args, timeout=120):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)

def run(*args, timeout=120):
    result = call(*args, timeout=timeout)
    if result.returncode != 0:
        raise RuntimeError("Command failed: " + " ".join(args) + "\n" + (result.stderr or "")[-4000:])
    return result.stdout.strip()

def save(name, data):
    (OUTPUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def screen(udid, name):
    try:
        proc = call("xcrun", "simctl", "io", udid, "screenshot", str(OUTPUT / name), timeout=20)
        if proc.returncode:
            (OUTPUT / (name + ".error.txt")).write_text(proc.stderr, encoding="utf-8")
    except (subprocess.TimeoutExpired, OSError) as error:
        # A hosted simulator UI screenshot failure must not prevent the live
        # browser/engine admission probe from running.
        (OUTPUT / (name + ".error.txt")).write_text(str(error), encoding="utf-8")

PROBE = """<!doctype html><html lang=en><head>
<meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1.0">
<title>EvoForge R136 iOS Simulator Observation</title>
<style>html,body{margin:0;height:100%;background:#07090c}iframe{display:block;border:0;width:100vw;height:100dvh}</style>
</head><body><iframe id=arena title="Frozen R132 mobile Observe" src="/experiences/alife/index.html?profile=observe-lite&amp;mode=observe&amp;backend=webgl2&amp;terrainVariant=__R145_VARIANT__&amp;sceneLab=1"></iframe>
<script>
const frame=document.getElementById('arena');
let started=false,reportCount=0;
async function report(){
 try{
  const windowArena=frame.contentWindow,doc=frame.contentDocument;
  if(!windowArena||!doc)return;
  const rpc=windowArena.__ARENA_RPC__,state=rpc?.getState(),caps=rpc?.getCapabilities();
  const btn=doc.getElementById('mobile-start-button'),glass=doc.getElementById('canvas'),progress=doc.getElementById('lite-day-phase');
  const scene=rpc?.getSceneRecipe?.(),diagnostic=rpc?.getDiagnostics?.();
  const r={timestamp:Date.now(),seq:++reportCount,
    ua:windowArena.navigator.userAgent,lang:doc.documentElement.lang,
    viewport:{width:windowArena.innerWidth,height:windowArena.innerHeight,dpr:windowArena.devicePixelRatio},
    secureContext:windowArena.isSecureContext,
    webgl2API:!!windowArena.WebGL2RenderingContext,webgpuAPI:!!windowArena.navigator.gpu,
    activeBackend:caps?.activeBackend||null,
    webglStatus:caps?.webgl2?.renderStatus||null,
    phase:state?.phase||null,tick:state?.tick??null,sampledTick:state?.telemetry?.tick??null,
    mode:state?.mode||null,profile:rpc?.getPresentationProfile?.()?.id||null,
    scene:scene?.starter||null,simClock:progress?.textContent||null,
    canvas:{width:glass?.width||null,height:glass?.height||null},
    startAvailable:!!btn,startDisabled:btn?.disabled??null,scriptedStart:started,
    failure:diagnostic?.message?.slice(0,1800)||null,terrainVariant:windowArena.__R145_VARIANT__||null};
  await fetch('/__ios_report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(r)});
  if(!started && btn && state?.phase==='awaiting-start'){
   started=true;
   if(btn.disabled) await rpc.checkGraphics?.().catch(()=>{});
   if(!btn.disabled)btn.click();
  }
 }catch(e){try{await fetch('/__ios_report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phase:'probe-error',message:String(e).slice(0,1800)})});}catch{}}
}
frame.addEventListener('load',report);
setInterval(report,1200);
</script></body></html>"""
VARIANT=os.environ.get("R145_VARIANT","full")
if VARIANT not in ("full","flat","noScent","noFloraScent"):
    raise SystemExit("Invalid R145 variant")
PROBE=PROBE.replace("__R145_VARIANT__",VARIANT)

samples=[]
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return
    def do_GET(self):
        if urlsplit(self.path).path == "/__ios_probe":
            data=PROBE.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()
    def do_POST(self):
        if urlsplit(self.path).path != "/__ios_report":
            self.send_error(404)
            return
        try:
            size=int(self.headers.get("Content-Length","0"))
            if size <= 0 or size > 16384: self.send_error(413);return
            value=json.loads(self.rfile.read(size))
            if not isinstance(value,dict): self.send_error(400);return
            samples.append(value)
            with (OUTPUT/"samples.jsonl").open("a",encoding="utf-8") as out:
                out.write(json.dumps(value,ensure_ascii=False) + "\n")
            self.send_response(204);self.end_headers()
        except Exception:
            self.send_error(400)
    def guess_type(self,path):
        if pathlib.Path(path).suffix == ".wasm":return "application/wasm"
        return super().guess_type(path)

receipt={
    "status":"NOT_EXECUTED",
    "scope":"R145 test-only locally mutated GLSL diagnostic; original R140 WASM and HTML exact; no product or physical-device certification",
    "limitations":["Not a physical iPhone 12","Scripted iframe button, not physical touch","No true background lifecycle or thermal measurement","Hosted virtual graphics may lack capabilities"],
    "model":"not-selected",
    "expectedWasmSha256":FROZEN_WASM_SHA256,
    "expectedHtmlSha256":"49810f2ae1d8868ee2e571dcb5bec004e937294f064ec9728c7d8f3cefacf620",
    "terrainGrid":"32x32 Observe; 64x64 normal",
    "diagnosticVariant":VARIANT,
    "changedOnlyRendererGLSL":True,
    "sourceRun":46267727421
}
udid=None
server=None
try:
    assert HTML.is_file() and WASM.is_file(),"Frozen artifact not downloaded"
    h=hashlib.sha256(WASM.read_bytes()).hexdigest()
    receipt["wasmSha256"]=h
    assert h==FROZEN_WASM_SHA256,"WASM simulation kernel mismatch"
    receipt["htmlSha256"]=hashlib.sha256(HTML.read_bytes()).hexdigest()
    assert receipt["htmlSha256"]==receipt["expectedHtmlSha256"],"R140 HTML artifact mismatch"
    receipt["xcode"]=run("xcodebuild","-version")
    receipt["host"]=run("uname","-m")
    types=json.loads(run("xcrun","simctl","list","devicetypes","-j"))["devicetypes"]
    runtimes=json.loads(run("xcrun","simctl","list","runtimes","-j"))["runtimes"]
    ios=[x for x in runtimes if x.get("isAvailable") and ".iOS-" in x.get("identifier","")]
    ios.sort(key=lambda r: tuple(int(t) for t in r.get("version","0").split(".")), reverse=True)
    phones=[x for x in types if x.get("name","").startswith("iPhone ")]
    phones.sort(key=lambda d:(d["name"]!="iPhone 12",d["name"] not in ("iPhone 16","iPhone 15"),d["name"]))
    save("simulator-inventory.json",{
      "iOS":[{"identifier":x["identifier"],"version":x.get("version"),"available":x.get("isAvailable")}for x in ios],
      "iPhones":[{"name":x["name"],"identifier":x["identifier"]}for x in phones]
    })
    attempts=[]
    for phone in phones:
        for runtime in ios:
            p=call("xcrun","simctl","create","EvoForge R136 Safari",phone["identifier"],runtime["identifier"],timeout=100)
            attempts.append({"phone":phone["name"],"runtime":runtime["identifier"],"returnCode":p.returncode,"error":p.stderr[-300:]})
            if not p.returncode:
                udid=p.stdout.strip()
                receipt.update(model=phone["name"],runtime=runtime["identifier"],exactIPhone12Type=phone["name"]=="iPhone 12")
                break
        if udid:break
    save("creation-attempts.json",attempts)
    if not udid:
        receipt["status"]="NOT_EXECUTED_NO_SUPPORTED_IPHONE_SIMULATOR"
        raise RuntimeError("No hosted iOS simulator runtime/device type available")
    run("xcrun","simctl","boot",udid,timeout=100)
    run("xcrun","simctl","bootstatus",udid,"-b",timeout=280)
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Handler,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url="http://127.0.0.1:"+str(server.server_port)+"/__ios_probe"
    # Hosted simulator app launch can stall even when bootstatus succeeds.
    # Separate a browser-control-plane failure from a graphics/engine result.
    open_attempts=[]
    try:
        launched=call("xcrun","simctl","launch",udid,"com.apple.mobilesafari",timeout=40)
        open_attempts.append({"action":"launch-safari","returnCode":launched.returncode,"stderr":launched.stderr[-1200:]})
    except (subprocess.TimeoutExpired,OSError) as err:
        open_attempts.append({"action":"launch-safari","error":str(err)[-1200:]})
    opened=False
    for attempt in (1,2):
        try:
            result=call("xcrun","simctl","openurl",udid,url,timeout=55)
            open_attempts.append({"action":"openurl","attempt":attempt,"returnCode":result.returncode,"stderr":result.stderr[-1600:]})
            if result.returncode == 0:
                opened=True
                break
        except (subprocess.TimeoutExpired,OSError) as err:
            open_attempts.append({"action":"openurl","attempt":attempt,"error":str(err)[-1600:]})
        time.sleep(6)
    save("safari-launch-attempts.json",open_attempts)
    if not opened:
        receipt["status"]="NOT_EXECUTED_SIMULATOR_SAFARI_LAUNCH"
        raise RuntimeError("Hosted simulator did not accept any bounded Safari openurl attempt")
    time.sleep(7)
    screen(udid,"ios-safari-begin.png")
    deadline=time.monotonic()+155
    while time.monotonic()<deadline:
        time.sleep(2)
        rows=list(samples)
        if any(x.get("phase")=="error" for x in rows):
            receipt["status"]="FAIL_SAFARI_ARENA_ERROR"
            break
        running=[x for x in rows if x.get("phase")=="running" and isinstance(x.get("sampledTick"),int) and x.get("activeBackend")=="cpu-wasm-webgl2"]
        if len(running)>=3 and running[-1]["timestamp"]-running[0]["timestamp"]>=12000 and running[-1]["sampledTick"]-running[0]["sampledTick"]>=30:
            receipt["status"]="PASS_EXACT_IPHONE12_SIMULATOR_SAFARI" if receipt["exactIPhone12Type"] else "PASS_ALTERNATE_IPHONE_SIMULATOR_SAFARI"
            receipt["run"]={"sampleCount":len(running),"firstTick":running[0]["sampledTick"],"lastTick":running[-1]["sampledTick"],
                          "observedSeconds":(running[-1]["timestamp"]-running[0]["timestamp"])/1000,
                          "backend":running[-1]["activeBackend"],"scene":running[-1]["scene"],
                          "clock":running[-1]["simClock"],"simulatedViewport":running[-1]["viewport"]}
            break
    else:
        last=samples[-1]if samples else {}
        receipt["status"]="NOT_EXECUTED_OR_TIMED_OUT"
        receipt["lastPhase"]=last.get("phase")
        receipt["lastWebGL2"]=last.get("webglStatus")
        receipt["lastError"]=last.get("failure")
    screen(udid,"ios-safari-final.png")
    receipt["observedSamples"]=len(samples)
    receipt["lastSample"]=samples[-1]if samples else None
except Exception as e:
    if receipt["status"]=="NOT_EXECUTED":
        receipt["status"]="NOT_EXECUTED_HARNESS_OR_RUNNER"
    receipt["exception"]=str(e)[:3000]
finally:
    save("receipt.json",receipt)
    if server:server.shutdown()
    if udid:
        call("xcrun","simctl","shutdown",udid,timeout=90)
        call("xcrun","simctl","delete",udid,timeout=90)
receipt["observedShaderVariant"]=samples[-1].get("terrainVariant") if samples else None
print(json.dumps({k:v for k,v in receipt.items() if k!="lastSample"},ensure_ascii=False,indent=2))
raise SystemExit(0 if receipt["status"].startswith("PASS_") else 1)
