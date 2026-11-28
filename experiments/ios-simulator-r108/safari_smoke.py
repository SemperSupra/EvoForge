#!/usr/bin/env python3
"""iOS Simulator Safari smoke on the exact R107 Arena source; no physical-device claim."""
import functools
import http.server
import json
import pathlib
import subprocess
import threading
import time

out = pathlib.Path("ios-simulator-evidence")
out.mkdir(exist_ok=True)
root = pathlib.Path("public").resolve()
source = root / "experiences/alife/index.html"
expected = "72528590556b3eb05833e3e24fed79b4178b7dc4"
def command(*args, timeout=120):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)
def require(*args, timeout=120):
    p = command(*args, timeout=timeout)
    if p.returncode:
        raise RuntimeError(" ".join(args) + "\n" + p.stderr + "\n" + p.stdout)
    return p.stdout.strip()
def save(name, value):
    (out / name).write_text(json.dumps(value, indent=2), encoding="utf-8")
def screenshot(udid, name):
    p = command("xcrun", "simctl", "io", udid, "screenshot", str(out / name))
    if p.returncode:
        (out / (name + ".error.txt")).write_text(p.stderr)
probe = """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Safari simulator probe</title></head><body style="margin:0"><iframe id="arena" title="ALife" style="border:0;width:100vw;height:100dvh" src="/experiences/alife/index.html?profile=mobile&amp;mode=observe"></iframe><script>
const f=document.querySelector('#arena');let clicked=false;
async function sample(){
  try {
    const w=f.contentWindow,d=f.contentDocument,rpc=w.__ARENA_RPC__,s=rpc?.getState();
    const start=d?.getElementById('mobile-start-button'), error=d?.getElementById('arena-error');
    const row={at:Date.now(),ua:w.navigator.userAgent,secure:w.isSecureContext,gpu:!!w.navigator.gpu,viewport:[w.innerWidth,w.innerHeight,w.devicePixelRatio],phase:s?.phase||'unavailable',tick:s?.tick??null,error:String(s?.error||error?.textContent||'').slice(0,16384),startDisabled:start?.disabled??null,scriptedStart:clicked};
    await fetch('/__ios_report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)});
    if(!clicked&&s?.phase==='awaiting-start'&&start&&!start.disabled){clicked=true;start.click();}
  } catch(e) {
    await fetch('/__ios_report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phase:'probe-error',error:String(e)})}).catch(()=>{});
  }
}
setInterval(sample,1500);f.addEventListener('load',sample);
</script></body></html>"""
samples = []
class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/__ios_probe":
            b = probe.encode()
            self.send_response(200); self.send_header("Content-Type","text/html; charset=utf-8"); self.send_header("Content-Length",str(len(b))); self.end_headers(); self.wfile.write(b)
        else:
            super().do_GET()
    def do_POST(self):
        if self.path != "/__ios_report":
            self.send_error(404); return
        try:
            length = int(self.headers.get("Content-Length","0"))
            if length > 65536:
                self.send_error(413); return
            row = json.loads(self.rfile.read(length))
            samples.append(row)
            with (out / "samples.jsonl").open("a", encoding="utf-8") as f:
                f.write(json.dumps(row) + "\n")
            self.send_response(204); self.end_headers()
        except Exception:
            self.send_error(400)

receipt = {"status":"NOT_EXECUTED", "physicalDevice":False, "testMethod":"actual simulator Safari; exact top-level source screenshot, same-origin iframe scripted start and RPC observation; not native touch or full site qualification", "expectedArenaBlob":expected}
udid = None
server = None
try:
    receipt["checkout"] = require("git","rev-parse","HEAD")
    receipt["arenaBlob"] = require("git","hash-object",str(source))
    assert receipt["arenaBlob"] == expected, "Arena source mismatch"
    receipt["xcode"] = require("xcodebuild","-version")
    receipt["host"] = require("uname","-m")
    types = json.loads(require("xcrun","simctl","list","devicetypes","-j"))["devicetypes"]
    runtimes = json.loads(require("xcrun","simctl","list","runtimes","-j"))["runtimes"]
    save("simulator-inventory.json",{"types":types,"runtimes":runtimes})
    ios = [r for r in runtimes if r.get("isAvailable") and ".iOS-" in r["identifier"]]
    ios.sort(key=lambda r:tuple(int(v) for v in r.get("version","0").split(".")),reverse=True)
    phones = [d for d in types if d["name"].startswith("iPhone ")]
    phones.sort(key=lambda d:(d["name"] != "iPhone 12", d["name"] not in ("iPhone 16","iPhone 15"),d["name"]))
    attempts = []
    for phone in phones:
        for runtime in ios:
            p = command("xcrun","simctl","create","EvoForge Safari smoke",phone["identifier"],runtime["identifier"])
            attempts.append({"type":phone["name"],"runtime":runtime["identifier"],"returncode":p.returncode,"stderr":p.stderr[:2000]})
            if p.returncode == 0:
                udid = p.stdout.strip()
                receipt.update(device=phone["name"],runtime=runtime["identifier"],exactModel=phone["name"]=="iPhone 12")
                break
        if udid: break
    save("creation-attempts.json",attempts)
    if not udid:
        receipt["status"]="NOT_EXECUTED_NO_COMPATIBLE_SIMULATOR"
        raise RuntimeError("No available iOS simulator phone/runtime")
    require("xcrun","simctl","boot",udid)
    require("xcrun","simctl","bootstatus",udid,"-b",timeout=240)
    server = http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Handler,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url = "http://127.0.0.1:" + str(server.server_port)
    require("xcrun","simctl","openurl",udid,url+"/experiences/alife/index.html?profile=mobile&mode=observe")
    time.sleep(8)
    screenshot(udid,"01-top-level-arena.png")
    require("xcrun","simctl","openurl",udid,url+"/__ios_probe")
    deadline = time.monotonic()+100
    while time.monotonic()<deadline:
        time.sleep(2)
        rows = list(samples)
        if any(r.get("phase")=="error" for r in rows):
            receipt["status"]="FAIL_ARENA"
            break
        if any(r.get("phase")=="awaiting-start" and r.get("startDisabled") and not r.get("gpu") for r in rows):
            receipt["status"]="NOT_EXECUTED_SIMULATOR_WEBGPU_UNAVAILABLE"
            break
        running = [r for r in rows if r.get("phase")=="running" and isinstance(r.get("tick"),int)]
        if len(running)>1 and running[-1]["at"]-running[0]["at"]>=15000 and running[-1]["tick"]>running[0]["tick"]:
            receipt["status"]="PASS_SIMULATOR_SMOKE" if receipt["exactModel"] else "PASS_ALTERNATE_MODEL_ONLY"
            break
    else:
        receipt["status"]="FAIL_NO_OBSERVED_SUSTAINED_RUN"
    screenshot(udid,"02-probe-arena.png")
    receipt["samples"]=len(samples)
    receipt["lastSample"]=samples[-1] if samples else None
except Exception as exc:
    if receipt["status"]=="NOT_EXECUTED":
        receipt["status"]="NOT_EXECUTED_RUNNER_OR_HARNESS"
    receipt["exception"]=str(exc)
finally:
    save("receipt.json",receipt)
    if server: server.shutdown()
    if udid:
        command("xcrun","simctl","shutdown",udid)
        command("xcrun","simctl","delete",udid)
print(json.dumps(receipt,indent=2))
raise SystemExit(0 if receipt["status"]=="PASS_SIMULATOR_SMOKE" else 1)
