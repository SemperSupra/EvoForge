"""Build a read-only observatory dataset from exact R212 observations."""
import csv,hashlib,io,json,pathlib,zipfile,collections,shutil
root=pathlib.Path("paired/observatory/dist");root.mkdir(parents=True,exist_ok=True)
raw=pathlib.Path("r212.zip").read_bytes()
assert hashlib.sha256(raw).hexdigest()=="0c4407590e5990c344a4deed790b341966697914678e4b1637ddb2e170ed5aee"
with zipfile.ZipFile(io.BytesIO(raw)) as z:
 def read(n):return list(csv.DictReader(io.StringIO(z.read(n).decode())))
 cs=read("cases.csv");ts=read("incarnations.csv");ps=read("positions.csv")
 receipt=json.loads(z.read("summary.json"))
assert receipt["samples"]==288 and len(cs)==12 and len(ts)==294 and len(ps)==6374
key=lambda x:x["lane"]+"/"+x["seed"]+"/"+x["hazard"]
cases={}
for c in cs:
 k=key(c);assert k not in cases;cases[k]={"id":k,**{n:int(v) if n!="lane" else v for n,v in c.items()},"tracks":{}}
for t in ts:
 assert t["parentStatus"]=="NOT_RECORDED" and not t["parent"]
 k=key(t);i=t["slot"]+":"+t["birthTick"];assert i not in cases[k]["tracks"]
 cases[k]["tracks"][i]={"id":i,**{n:int(t[n]) for n in ("slot","birthTick","species","lineage","generation","firstObservedTick","lastObservedTick","observations","endEnergy")},"parentStatus":"NOT_RECORDED","points":[]}
for p in ps:
 t=cases[key(p)]["tracks"][p["slot"]+":"+p["birthTick"]]
 assert (t["species"],t["lineage"],t["generation"])==tuple(int(p[n]) for n in ("species","lineage","generation"))
 t["points"].append([int(p["tick"]),float(p["radialFraction"]),int(p["energy"]),float(p["x"]),float(p["y"]),float(p["z"])])
for c in cases.values():
 for t in c["tracks"].values():
  pts=t["points"];assert len(pts)==t["observations"] and pts[0][0]==t["firstObservedTick"] and pts[-1][0]==t["lastObservedTick"]
  assert all(b[0]>a[0] for a,b in zip(pts,pts[1:]))
 c["tracks"]=list(c["tracks"].values())
data={"schema":"evoforge.observatory.observed.v1","sourceRun":47285591783,"reductionRun":47289577532,"sourceDigest":"0c4407590e5990c344a4deed790b341966697914678e4b1637ddb2e170ed5aee","scope":"Observed histories only; no exact parent links, causal attribution or simulation replay","sampleInterval":15,"cases":list(cases.values())}
(root/"data.json").write_text(json.dumps(data,separators=(",",":"))+"\n",encoding="utf-8")
shutil.copyfile("experiments/r216-evolution-observatory/index.html",root/"index.html")
print("ACTUAL_DATA 12 cases 294 tracks 6374 observations; parent data not recorded")
