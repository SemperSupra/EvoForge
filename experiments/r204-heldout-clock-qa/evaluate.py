"""Held-out R197 product clock OCR and fully obscured controls.
18 actual receipt-bound clock crops, 9 explicitly derived non-text masks.
This is screening, not human acceptance or route admission.
"""
import argparse,collections,hashlib,io,json,math,os,pathlib,random,re,resource,statistics,subprocess,time,unicodedata,zipfile
from PIL import Image,ImageDraw
SOURCES={
 "chromium":(15587427089,"73de38d49b17b10b87940e12083fc4ff23fea55243b8dab8329b3dc2ccf9755a"),
 "webkit":(15587627621,"153427847ce419b2eac72fb72ab78fe5bfcf4582e86a4f5d13674966b23f94fd"),
 "metal":(15589082608,"02cc35214fdf8c7d945c71b7adf08461329138dcc7c917d4505ad3da17a18797")}
SOURCE="d7921292749802f470f2c4452b3c24690e3ed08b"
MODEL="Qwen/Qwen2-VL-2B-Instruct"
REVISION="1860c46f12b7449d0f5b426a7474ab715342bc65"
MODEL_FILES={"README.md":"74a9e36341dfd645f6dc4260c07d0ee21c4cf6122ac17033fd6cdc552d097f3d","chat_template.json":"ad60d90252ed0b0705ba14e2d0ad0fec0beac1ea955642b54059b36052d8bc96","config.json":"422adefa19e62dd175961cec85bc0400344fe5bf9b22bd1182e05aaae78556e0","generation_config.json":"d2864bf1edea5863d331edfff48106b586a366f5a2c41aa77731fadc53aa25d2","merges.txt":"599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3","model-00001-of-00002.safetensors":"994ac2b03f97de8bc647d0fe5eba2e4b632b3e28dc03574c29bdfc36cf47e1b9","model-00002-of-00002.safetensors":"92540d8353c8d226a589a3b179bdb33851c970ee2cc2ac7ba035f79425e7b833","model.safetensors.index.json":"260ab9fa1418d6d6ab79daa1d9da2c47264f3b72edb4630fc799077ac67d27c6","preprocessor_config.json":"b5eaad0c2815f07631535dcc58f3c462b0d73693638ad21d19f3c50820eae1cc","tokenizer.json":"cb63a0a23eef3d5b01063a9880a1925a65aaf4d1591d519910ee3527852950a0","tokenizer_config.json":"ff5c4fd898fe8c39591eb70e5d39d2782802d4204d6ae9ba1223252f354842a0","vocab.json":"ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910"}
PROMPT="Read the visible clock text exactly, including phase, separator and time. If there is no readable text, answer UNREADABLE. Output only the transcription or UNREADABLE."
LANG={"en":"eng","de":"deu","th":"tha"}
def H(b):return hashlib.sha256(b).hexdigest()
def sha(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return h.hexdigest()
def load(p):return json.loads(p.read_text(encoding="utf-8"))
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def norm(s):return unicodedata.normalize("NFC",s.strip())
TIME=re.compile(r"(?<!\d)(?:[01]\d|2[0-3]):[0-5]\d(?!\d)")
def time_value(s):
    v=TIME.findall(s)
    return v[0] if len(v)==1 else None
def p95(a):return sorted(a)[math.ceil(.95*len(a))-1]
def prepare(root):
    stim=root/"stimuli";oracle=root/"oracle";stim.mkdir(parents=True,exist_ok=True);oracle.mkdir(parents=True,exist_ok=True)
    cases=[];truth=[];rng=random.Random(204197)
    for lane,(aid,digest) in SOURCES.items():
        path=root/"input"/(lane+".zip");assert sha(path)==digest
        with zipfile.ZipFile(path) as z:
            r=json.loads(z.read("receipt.json"));assert r["lane"]==lane and r["source"]==SOURCE
            for lang in LANG:
                for width,phase in ((320,"day"),(390,"night")):
                    rows=[x for x in r["rows"] if x["viewport"]["width"]==width and x["lang"]==lang]
                    assert len(rows)==1 and rows[0]["status"]=="PASS";row=rows[0];shot=row["screens"][phase];a=shot["audit"]
                    assert a["clockFits"] and a["statusFits"] and a["documentFits"]
                    name=row["id"]+"-"+phase+".png";raw=z.read(name);assert H(raw)==shot["sha256"]
                    rect=a["clockRect"];box=(math.floor(rect["x"]),math.floor(rect["y"]),math.ceil(rect["right"]),math.ceil(rect["bottom"]))
                    with Image.open(io.BytesIO(raw)) as im:
                        assert im.size==(row["viewport"]["width"],row["viewport"]["height"])
                        assert 0<=box[0]<box[2]<=im.width and 0<=box[1]<box[3]<=im.height
                        crop=im.convert("RGB").crop(box)
                    expected=norm(a["clock"]);assert time_value(expected) and "·" in expected
                    treatments=[("actual",crop)]
                    if width==320:
                        # Fully opaque replacement of the selected clock ROI: no original
                        # glyph pixels survive. Nonuniform low/high contrast controls.
                        mask=Image.new("RGB",crop.size);d=ImageDraw.Draw(mask)
                        colors={"chromium":[(23,33,43),(26,36,46),(28,38,48)],
                                "webkit":[(23,33,43),(61,85,100),(37,48,61)],
                                "metal":[(23,33,43),(140,159,171),(52,68,82)]}[lane]
                        for x in range(0,crop.width,13):
                            d.rectangle((x,0,min(x+12,crop.width-1),crop.height-1),fill=colors[(x//13)%len(colors)])
                        assert len(set(mask.getdata()))>1
                        treatments.append(("opaque_nontext",mask))
                    for kind,im in treatments:
                        ident=H(f"r204:{lane}:{row['id']}:{phase}:{kind}".encode())[:20]
                        file=ident+".png";im.resize((im.width*3,im.height*3),Image.Resampling.NEAREST).save(stim/file)
                        entry={"id":ident,"file":file,"language":lang,"sha256":sha(stim/file),"prompt":PROMPT}
                        cases.append(entry)
                        truth.append({**{k:entry[k] for k in ("id","language","sha256")},"kind":kind,"expected":expected if kind=="actual" else "UNREADABLE","expected_time":time_value(expected) if kind=="actual" else None,"source":{"lane":lane,"artifact":aid,"archive_sha256":digest,"png":name,"png_sha256":shot["sha256"],"clock_box":box,"source_commit":SOURCE},"transform":"3x nearest-neighbor; actual crop or completely opaque nontext replacement"})
    rng.shuffle(cases);rng.shuffle(truth);assert len(cases)==len(truth)==27
    dump(stim/"manifest.json",{"schema":"heldout-clock-v1","cases":cases})
    dump(oracle/"expected.json",{"stimulus_manifest_sha256":sha(stim/"manifest.json"),"cases":truth,"scope":"18 actual screenshot clock crops and 9 fully opaque nontext controls"})
def get_inputs(root):
    stim=root/"stimuli";assert not (root/"oracle").exists()
    m=load(stim/"manifest.json");assert len(m["cases"])==27 and len({c["id"] for c in m["cases"]})==27
    for c in m["cases"]:assert sha(stim/c["file"])==c["sha256"] and c["prompt"]==PROMPT
    return stim,m
def ocr(root):
    stim,m=get_inputs(root);out=root/"ocr";out.mkdir(exist_ok=True)
    runtime={"version":subprocess.check_output(["tesseract","--version"],text=True),"packages":subprocess.check_output(["dpkg-query","-W","-f=${Package}=${Version}\n","tesseract-ocr","tesseract-ocr-eng","tesseract-ocr-deu","tesseract-ocr-tha"],text=True),"traineddata":{v:sha(pathlib.Path("/usr/share/tesseract-ocr/5/tessdata")/(v+".traineddata")) for v in LANG.values()},"psm":7,"threads":1,"low_contrast_rule":"grayscale max-min <=12; candidate abstention only"}
    rows=[]
    for c in m["cases"]:
        p=stim/c["file"];t=time.monotonic()
        with Image.open(p) as im:lo,hi=im.convert("L").getextrema()
        px=time.monotonic()-t;t=time.monotonic()
        proc=subprocess.run(["tesseract",str(p),"stdout","-l",LANG[c["language"]],"--psm","7"],capture_output=True,timeout=30,env={**os.environ,"OMP_THREAD_LIMIT":"1"})
        seconds=time.monotonic()-t;assert proc.returncode==0
        raw=proc.stdout.decode("utf-8");plain=norm(raw) or "UNREADABLE"
        rows.append({"id":c["id"],"language":c["language"],"image_sha256":c["sha256"],"raw":raw,"answer":plain,"guarded":"UNREADABLE" if hi-lo<=12 else plain,"grayscale_range":hi-lo,"pixel_seconds":px,"seconds":seconds})
        dump(out/"receipt.json",{"stimulus_manifest_sha256":sha(stim/"manifest.json"),"runtime":runtime,"rows":rows})
def vlm(root):
    import torch,transformers
    from transformers import AutoProcessor,Qwen2VLForConditionalGeneration
    from huggingface_hub import snapshot_download
    stim,m=get_inputs(root);out=root/"vlm";out.mkdir(exist_ok=True)
    local=pathlib.Path(snapshot_download(MODEL,revision=REVISION,allow_patterns=list(MODEL_FILES)))
    files={str(f.relative_to(local)):sha(f) for f in sorted(local.rglob("*")) if f.is_file()}
    assert files==MODEL_FILES,"R1 model-file binding changed"
    dump(out/"model-files.json",{"model":MODEL,"revision":REVISION,"files":files})
    torch.set_num_threads(min(4,os.cpu_count() or 2));torch.set_num_interop_threads(1);torch.manual_seed(0)
    t=time.monotonic()
    proc=AutoProcessor.from_pretrained(local,trust_remote_code=False,min_pixels=56*56,max_pixels=768*768)
    model=Qwen2VLForConditionalGeneration.from_pretrained(local,torch_dtype=torch.float32,attn_implementation="eager",trust_remote_code=False,use_safetensors=True,low_cpu_mem_usage=True).to("cpu").eval()
    meta={"model":MODEL,"revision":REVISION,"model_files_manifest_sha256":sha(out/"model-files.json"),"stimulus_manifest_sha256":sha(stim/"manifest.json"),"runtime":{"torch":torch.__version__,"transformers":transformers.__version__,"device":"cpu","dtype":"float32","processor":{"min_pixels":3136,"max_pixels":589824},"seed":0,"greedy":True,"max_new_tokens":32,"load_seconds":time.monotonic()-t}}
    rows=[]
    for c in m["cases"]:
        with Image.open(stim/c["file"]) as im:
            messages=[{"role":"user","content":[{"type":"image"},{"type":"text","text":c["prompt"]}]}]
            template=proc.apply_chat_template(messages,add_generation_prompt=True)
            inputs=proc(text=[template],images=[im.convert("RGB")],return_tensors="pt");t=time.monotonic()
            with torch.inference_mode():result=model.generate(**inputs,max_new_tokens=32,do_sample=False)
            elapsed=time.monotonic()-t;raw=proc.decode(result[0][inputs["input_ids"].shape[-1]:],skip_special_tokens=True).strip()
        rows.append({"id":c["id"],"language":c["language"],"image_sha256":c["sha256"],"prompt_sha256":H(c["prompt"].encode()),"raw":raw,"seconds":elapsed})
        dump(out/"receipt.json",{**meta,"rows":rows,"peak_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss});print(c["id"],repr(raw),flush=True)
def score(root):
    stim=root/"stimuli";m=load(stim/"manifest.json");o=load(root/"oracle"/"expected.json");a=load(root/"ocr"/"receipt.json");b=load(root/"vlm"/"receipt.json")
    assert sha(stim/"manifest.json")==o["stimulus_manifest_sha256"]==a["stimulus_manifest_sha256"]==b["stimulus_manifest_sha256"]
    assert b["model"]==MODEL and b["revision"]==REVISION and b["model_files_manifest_sha256"]==sha(root/"vlm"/"model-files.json") and load(root/"vlm"/"model-files.json")["files"]==MODEL_FILES
    cases={c["id"]:c for c in m["cases"]};truth={c["id"]:c for c in o["cases"]};ocrrows={c["id"]:c for c in a["rows"]};vlmrows={c["id"]:c for c in b["rows"]}
    assert len(a["rows"])==len(b["rows"])==len(cases)==len(truth)==len(ocrrows)==len(vlmrows)==27 and set(cases)==set(truth)==set(ocrrows)==set(vlmrows)
    counts=collections.Counter();details=[]
    for k,c in cases.items():
        t,x,y=truth[k],ocrrows[k],vlmrows[k];lang=c["language"];kind=t["kind"]
        assert sha(stim/c["file"])==c["sha256"]==t["sha256"]==x["image_sha256"]==y["image_sha256"] and lang==t["language"]==x["language"]==y["language"]
        assert y["prompt_sha256"]==H(PROMPT.encode())
        with Image.open(stim/c["file"]) as im:lo,hi=im.convert("L").getextrema()
        assert x["grayscale_range"]==hi-lo and x["answer"]==(norm(x["raw"]) or "UNREADABLE")
        assert x["guarded"]==("UNREADABLE" if hi-lo<=12 else x["answer"])
        # Policy simulation, not production admission. Only a low-contrast abstention
        # or exact cross-tool agreement on plausible clock syntax yields a proposal.
        vr=norm(y["raw"]);guard=x["guarded"]
        if hi-lo<=12:route="UNREADABLE"
        elif guard==vr and time_value(guard) and "·" in guard:route=guard
        else:route="REVIEW_REQUIRED"
        answers={"ocr":x["answer"],"ocr_guarded":guard,"vlm":vr,"agreement_route":route}
        for arm,value in answers.items():
            group=f"{lang}:{kind}:{arm}"
            counts[group+":total"]+=1;counts[group+":exact"]+=int(value==t["expected"])
            if kind=="actual":counts[group+":time"]+=int(time_value(value)==t["expected_time"])
            if value=="REVIEW_REQUIRED":counts[group+":review"]+=1
            if value not in ("REVIEW_REQUIRED","UNREADABLE") and value!=t["expected"]:counts[group+":wrong_proposal"]+=1
            if kind=="actual" and value=="UNREADABLE":counts[group+":false_abstention"]+=1
        details.append({"id":k,"language":lang,"kind":kind,"expected":t["expected"],"expected_time":t["expected_time"],"answers":answers,"ocr_raw":x["raw"],"vlm_raw":y["raw"],"gray_range":hi-lo})
    out=root/"score";out.mkdir(exist_ok=True)
    report={"scope":"HELDOUT_SCREEN_ONLY_NO_ADMISSION","manifest_sha256":sha(stim/"manifest.json"),"oracle_sha256":sha(root/"oracle"/"expected.json"),"ocr_receipt_sha256":sha(root/"ocr"/"receipt.json"),"vlm_receipt_sha256":sha(root/"vlm"/"receipt.json"),"counts":dict(counts),"latency":{"ocr_p50":statistics.median(x["seconds"] for x in a["rows"]),"ocr_p95":p95([x["seconds"] for x in a["rows"]]),"vlm_p50":statistics.median(x["seconds"] for x in b["rows"]),"vlm_p95":p95([x["seconds"] for x in b["rows"]])},"rows":details}
    dump(out/"heldout.json",report);print(json.dumps({k:v for k,v in report.items() if k!="rows"},ensure_ascii=False))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("stage",choices=["prepare","ocr","vlm","score"]);p.add_argument("--root",default="r204-evidence");a=p.parse_args()
    globals()[a.stage](pathlib.Path(a.root))
