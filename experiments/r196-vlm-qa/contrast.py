"""Focused advisory vision-language QA on real receipt-bound before/after control crops.
No product change, no remote inference, no claim of general visual acceptance.
"""
import argparse, hashlib, io, json, os, pathlib, time, zipfile, re, math
from PIL import Image, ImageDraw, ImageFont
import torch
from transformers import AutoProcessor, AutoModelForVision2Seq
from huggingface_hub import snapshot_download

MODEL="HuggingFaceTB/SmolVLM-500M-Instruct"
REVISION="46d6298366a58565c27ad0884327446f6545023d"
sha=lambda b:hashlib.sha256(b).hexdigest()
ap=argparse.ArgumentParser()
ap.add_argument("--lane",required=True)
ap.add_argument("--out",required=True)
ap.add_argument("archives",nargs="+")
args=ap.parse_args()
out=pathlib.Path(args.out);out.mkdir(parents=True,exist_ok=True)
manifest=[]
for p in map(pathlib.Path,args.archives):
    with zipfile.ZipFile(p) as z:
        j=json.loads(z.read("receipt.json"))
        assert j["lane"]==args.lane
        assert all(r["status"]=="PASS" for r in j["rows"])
        for r in j["rows"]:
            old="guild-dock" in r["screens"]
            label="guild-dock" if old else "color-guild"
            s=r["screens"][label]
            if old:
                q=s["state"]["picker"]
                box=dict(x=q["x"],y=q["y"],width=q["w"],height=q["h"])
                lang=s["state"]["lang"]
            else:
                box=s["box"];lang=r["lang"]
            name=r["id"]+"-"+label+".png"
            b=z.read(name);assert sha(b)==s["sha256"]
            image=Image.open(io.BytesIO(b)).convert("RGB")
            x,y,w,h=[box[k] for k in ("x","y","width","height")]
            assert x>=0 and y>=0 and x+w<=image.width+1 and y+h<=image.height+1 and w>35 and h>=43
            crop=image.crop((math.floor(x),math.floor(y),math.ceil(x+w),math.ceil(y+h)))
            # Upscale the actual pixels; no sharpening or replacement of text.
            crop=crop.resize((crop.width*3,crop.height*3),Image.Resampling.NEAREST)
            buf=io.BytesIO();crop.save(buf,format="PNG")
            key=("old" if old else "fixed")+"-"+r["id"]
            (out/(key+".png")).write_bytes(buf.getvalue())
            manifest.append(dict(key=key,archive=p.name,file=name,sourceSha256=sha(b),cropSha256=sha(buf.getvalue()),box=box,lang=lang,expectedBackground="WHITE" if old else "DARK",expectedText=None if old else s["style"]["selected"]))
assert manifest
(out/"manifest.json").write_text(json.dumps(manifest,indent=2))
torch.set_num_threads(min(4,os.cpu_count() or 2));torch.set_num_interop_threads(1);torch.manual_seed(0)
local=snapshot_download(MODEL,revision=REVISION,allow_patterns=["*.json","*.safetensors","merges.txt","README.md","*.model"])
processor=AutoProcessor.from_pretrained(local,trust_remote_code=False,size={"longest_edge":768})
model=AutoModelForVision2Seq.from_pretrained(local,torch_dtype=torch.float32,attn_implementation="eager",trust_remote_code=False,use_safetensors=True).to("cpu").eval()
def infer(image,question,max_tokens=16):
    messages=[{"role":"user","content":[{"type":"image"},{"type":"text","text":question}]}]
    prompt=processor.apply_chat_template(messages,add_generation_prompt=True)
    inputs=processor(text=prompt,images=[image.convert("RGB")],return_tensors="pt")
    t=time.monotonic()
    with torch.inference_mode():ids=model.generate(**inputs,max_new_tokens=max_tokens,do_sample=False)
    return dict(raw=processor.decode(ids[0][inputs["input_ids"].shape[-1]:],skip_special_tokens=True).strip(),elapsedSeconds=time.monotonic()-t)
background="Is the main background of the dropdown in this image dark blue or nearly white? Answer only DARK or WHITE."
read="Read the visible selected text. Write only the text, or UNREADABLE if it is not legible."
def token(t):
    m=re.fullmatch(r"\s*(DARK|WHITE)[.!]?\s*",t.upper())
    return m.group(1) if m else "UNCERTAIN"
def norm(t):return " ".join(re.sub(r"[^\w\s]","",t.casefold()).split())
cal=[]
for expected,bg in [("DARK","#253f50"),("WHITE","#f4f7fa")]:
    im=Image.new("RGB",(576,132),bg);d=ImageDraw.Draw(im);d.text((20,40),"Guild colors",font=ImageFont.load_default(size=38),fill="#f4f7fa")
    im.save(out/("synthetic-"+expected+".png"))
    raw=infer(im,background);reading=infer(im,read)
    cal.append(dict(expected=expected,answer=token(raw["raw"]),background=raw,text=reading))
calibrated=all(x["expected"]==x["answer"] for x in cal)
(out/"calibration.json").write_text(json.dumps(dict(samples=cal,backgroundCalibrationPass=calibrated),indent=2))
rows=[]
def persist():
    (out/"receipt.json").write_text(json.dumps(dict(lane=args.lane,model=MODEL,revision=REVISION,scope="focused local CPU VLM; advisory only",planned=len(manifest),completed=len(rows),backgroundCalibrationPass=calibrated,rows=rows),indent=2))
for item in manifest:
    try:
        p=out/(item["key"]+".png");assert sha(p.read_bytes())==item["cropSha256"]
        im=Image.open(p).convert("RGB");bg=infer(im,background);reading=infer(im,read)
        pred=token(bg["raw"])
        rows.append(dict(**item,status="MEASURED",background=bg,reading=reading,backgroundAnswer=pred,backgroundCorrect=pred==item["expectedBackground"],englishExactText=(norm(reading["raw"])==norm(item["expectedText"]) if item["lang"]=="en" and item["expectedText"] else None)))
    except Exception as exc:
        rows.append(dict(**item,status="ERROR",error=str(exc)[:500]))
    persist();print(json.dumps(dict(key=item["key"],status=rows[-1]["status"],answer=rows[-1].get("backgroundAnswer"))),flush=True)
assert len(rows)==len(manifest) and all(r["status"]=="MEASURED" for r in rows),"Incomplete inference"
# Calibration or accuracy failure is a model limitation, never a product pass/fail.
print(json.dumps(dict(lane=args.lane,completed=len(rows),calibrationPass=calibrated,backgroundCorrect=sum(r["backgroundCorrect"] for r in rows),visualPassClaimed=False)))
