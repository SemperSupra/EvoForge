"""Advisory VLM review of exact browser screenshots, locally inferred on a public CPU runner.
The model is not a visual acceptance oracle. Report uncertainty and preserve raw outputs.
No remote inference, credentials, private prompts, or product modification.
"""
import argparse, hashlib, io, json, os, pathlib, time, zipfile
from PIL import Image, ImageDraw
import torch
from transformers import AutoProcessor, AutoModelForVision2Seq
from huggingface_hub import snapshot_download

MODEL="HuggingFaceTB/SmolVLM-256M-Instruct"
REVISION="cee7dc33d83ff2ddec17238b7aba85145169e631"
PROMPT=("This is a screenshot of a fictional ecosystem simulation. Review only visible pixels. "
        "Is the world cut off, too dark to see, or covered by controls? Are controls or text visibly clipped? "
        "Is a turtle under the world visible? Briefly describe concrete visible problems; say uncertain if unclear. "
        "Do not assume the image is correct.")
sha=lambda b:hashlib.sha256(b).hexdigest()
ap=argparse.ArgumentParser()
ap.add_argument("--lane",required=True)
ap.add_argument("--scope",required=True)
ap.add_argument("--out",required=True)
ap.add_argument("archives",nargs="+")
args=ap.parse_args()
out=pathlib.Path(args.out);out.mkdir(parents=True,exist_ok=True)
manifest=[]
for path in args.archives:
    p=pathlib.Path(path)
    with zipfile.ZipFile(p) as z:
        receipt_names=[n for n in z.namelist() if n.endswith("/receipt.json") or n=="receipt.json"]
        if len(receipt_names)!=1: raise RuntimeError(f"Unexpected receipt set {p.name}: {receipt_names}")
        receipt=json.loads(z.read(receipt_names[0]))
        if receipt["lane"]!=args.lane:raise RuntimeError("Lane mismatch")
        if not all(r["status"]=="PASS" for r in receipt["rows"]):raise RuntimeError("Nonpassing source receipts")
        pngs=[n for n in z.namelist() if n.endswith(".png")]
        seen=set()
        for row in receipt["rows"]:
            prefix=row.get("id") or row.get("profile")
            for label,info in row["screens"].items():
                name=prefix+"-"+label+".png"
                matches=[n for n in pngs if n.rsplit("/",1)[-1]==name]
                if len(matches)!=1:raise RuntimeError(f"Missing/ambiguous screenshot {name}")
                n=matches[0];b=z.read(n);h=sha(b)
                if h!=info["sha256"]:raise RuntimeError(f"Screenshot hash mismatch {name}")
                if n in seen:raise RuntimeError(f"Duplicate receipt for {name}")
                seen.add(n)
                manifest.append({"archive":p.name,"file":n,"sha256":h,"label":label,"case":prefix})
        if len(seen)!=len(pngs):raise RuntimeError(f"Unbound screenshots in {p.name}: {set(pngs)-seen}")
(out/"manifest.json").write_text(json.dumps({"lane":args.lane,"scope":args.scope,"screens":manifest},indent=2))
if not manifest:raise RuntimeError("No verified screenshots")
torch.set_num_threads(min(4,os.cpu_count() or 2))
torch.set_num_interop_threads(1)
torch.manual_seed(0)
# Pin immutable revision; request only safetensors/config/tokenizer files, not ONNX or remote Python.
local=snapshot_download(MODEL,revision=REVISION,allow_patterns=["*.json","*.safetensors","merges.txt","README.md","*.model"])
processor=AutoProcessor.from_pretrained(local,trust_remote_code=False,size={"longest_edge":768})
model=AutoModelForVision2Seq.from_pretrained(local,torch_dtype=torch.float32,attn_implementation="eager",trust_remote_code=False,use_safetensors=True).to("cpu").eval()
messages=[{"role":"user","content":[{"type":"image"},{"type":"text","text":PROMPT}]}]
prompt=processor.apply_chat_template(messages,add_generation_prompt=True)
def infer(image):
    image=image.convert("RGB")
    inputs=processor(text=prompt,images=[image],return_tensors="pt")
    t=time.monotonic()
    with torch.inference_mode():
        output=model.generate(**inputs,max_new_tokens=48,do_sample=False)
    answer=processor.decode(output[0][inputs["input_ids"].shape[-1]:],skip_special_tokens=True).strip()
    if not answer:raise RuntimeError("Empty VLM response")
    return {"text":answer,"elapsedSeconds":time.monotonic()-t}
archive_paths={pathlib.Path(x).name:pathlib.Path(x) for x in args.archives}
# Negative calibration: synthetic blank and deliberately occluded screenshot. Not product evidence.
first=manifest[0]
with zipfile.ZipFile(archive_paths[first["archive"]]) as z:
    original=Image.open(io.BytesIO(z.read(first["file"]))).convert("RGB")
blank=Image.new("RGB",original.size,"black")
occluded=original.copy();d=ImageDraw.Draw(occluded);w,h=occluded.size;d.rectangle((int(.12*w),int(.15*h),int(.88*w),int(.85*h)),fill="#374151")
calibration=[{"synthetic":"blank",**infer(blank)},{"synthetic":"occluded-center",**infer(occluded)}]
(out/"calibration.json").write_text(json.dumps(calibration,indent=2))
rows=[]
def persist():
    (out/"receipt.json").write_text(json.dumps({"scope":args.scope,"lane":args.lane,"model":MODEL,"revision":REVISION,"inference":"local CPU on standard public runner; advisory only","torch":torch.__version__,"prompt":PROMPT,"planned":len(manifest),"completed":len(rows),"rows":rows},indent=2))
for item in manifest:
    try:
        with zipfile.ZipFile(archive_paths[item["archive"]]) as z:
            b=z.read(item["file"]);assert sha(b)==item["sha256"]
            image=Image.open(io.BytesIO(b)).convert("RGB")
        result=infer(image)
        rows.append({**item,"status":"MEASURED",**result})
    except Exception as exc:
        rows.append({**item,"status":"ERROR","error":str(exc)[:500]})
    persist()
    print(json.dumps({"file":item["file"],"status":rows[-1]["status"],"seconds":rows[-1].get("elapsedSeconds")}),flush=True)
assert len(rows)==len(manifest) and all(r["status"]=="MEASURED" for r in rows),"Incomplete inference; retain partial receipts"
print(json.dumps({"lane":args.lane,"scope":args.scope,"inferenceComplete":len(rows),"visualPassClaimed":False}))
