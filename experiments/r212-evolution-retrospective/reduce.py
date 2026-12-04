"""Read actual R210 archives; no invented parent links or causal attribution."""
import argparse,collections,csv,hashlib,json,math,pathlib,zipfile
SOURCES={"chromium":"26867c33d15b1405b9f2681a907745ca2128011c4f9d9e84130911c281671207","webkit":"c3684e238a7f3b9e0eab5ca9672ac6fa1c179064f17a28411b4a368a183eeb20","metal":"c5ba4f248f9d139bdb78260de2b08a0f71cf5b47d675f9e77b05152b421026e0"}
SOURCE="f03ec31d34d2842ee56758a0318ec194be553f70"
H=lambda x:hashlib.sha256(x).hexdigest()
identity=lambda c:(c["slot"],c["birthTick"])
def reduce(root,out):
    records=[];samples=[];tracks=[];points=[]
    for lane,digest in SOURCES.items():
        p=root/("r210-edge-browser-"+lane+".zip");assert H(p.read_bytes())==digest
        with zipfile.ZipFile(p) as z:
            r=json.loads(z.read("receipt.json"));assert r["source"]==SOURCE and r["lane"]==lane and r["status"]=="PASS_DIAGNOSTIC_EXECUTION"
            assert {(x["seed"],x["hazard"]) for x in r["rows"]}=={(s,h) for s in (42,314159) for h in (0,100)}
            for row in r["rows"]:
                assert row["status"]=="PASS_MEASUREMENT_NOT_BALANCE_ACCEPTANCE"
                for im in row["screens"].values():assert H(z.read(im["file"]))==im["sha256"]
                assert H(z.read(row["video"]["file"]))==row["video"]["sha256"]
                ss=row["samples"];assert [s["sampleTick"] for s in ss]==list(range(15,361,15))
                initial={identity(c) for c in ss[0]["roster"]};final={identity(c) for c in ss[-1]["roster"]}
                seen={};hist=collections.defaultdict(list);key={"lane":lane,"seed":row["seed"],"hazard":row["hazard"]}
                for s in ss:
                    assert s["scene"]["starter"]=="cold/land/rich" and s["scene"]["seed"]==row["seed"]
                    assert len({identity(c) for c in s["roster"]})==len(s["roster"])
                    samples.append({**key,"tick":s["sampleTick"],"alive":len(s["roster"]),"generations":dict(collections.Counter(c["generation"] for c in s["roster"])),"lineages":dict(collections.Counter(c["lineage"] for c in s["roster"]))})
                    for c in s["roster"]:
                        i=identity(c);pos=c["position"];assert len(pos)==3 and all(math.isfinite(x) for x in pos)
                        prior=seen.get(i)
                        if prior:assert (prior["species"],prior["generation"],prior["lineage"])==(c["species"],c["generation"],c["lineage"])
                        seen[i]=c;pt={**key,"tick":s["sampleTick"],"slot":c["slot"],"birthTick":c["birthTick"],"species":c["species"],"lineage":c["lineage"],"generation":c["generation"],"x":pos[0],"y":pos[1],"z":pos[2],"radialFraction":math.hypot(pos[0],pos[2])/9.5,"energy":c["energy"]}
                        hist[i].append(pt);points.append(pt)
                for i,pts in hist.items():
                    c=seen[i];tracks.append({**key,"slot":i[0],"birthTick":i[1],"species":c["species"],"lineage":c["lineage"],"generation":c["generation"],"firstObservedTick":pts[0]["tick"],"lastObservedTick":pts[-1]["tick"],"initiallyObserved":i in initial,"presentAtFinalSample":i in final,"outer10Samples":sum(x["radialFraction"]>=.9 for x in pts),"observations":len(pts),"endEnergy":pts[-1]["energy"],"parent":None,"parentStatus":"NOT_RECORDED"})
                records.append({**key,"initialPopulation":len(initial),"finalPopulation":len(final),"observedNewIncarnations":len(set(seen)-initial),"finalG1":sum(c["generation"]==1 for c in ss[-1]["roster"]),"finalG2":sum(c["generation"]==2 for c in ss[-1]["roster"]),"finalG3":sum(c["generation"]==3 for c in ss[-1]["roster"]),"maxGeneration":max(c["generation"] for c in seen.values()),"finalLineages":len({c["lineage"] for c in ss[-1]["roster"]}),"edgeDebit":row["final"]["edgeEnergyDebited"],"edgeExposure":row["final"]["edgeExposureTicks"]})
    assert len(records)==12 and len(samples)==288 and len(points)==6374 and len(tracks)==294
    assert all(r["maxGeneration"]==3 and r["initialPopulation"]==16 and r["finalPopulation"] in (23,24) for r in records)
    j=[x for x in points if x["lane"]=="metal" and x["seed"]==42 and x["lineage"]==115]
    founder=[x for x in j if x["slot"]==15 and x["birthTick"]==0 and x["tick"]==360]
    assert len(founder)==2 and all(.98<x["radialFraction"]<.99 for x in founder)
    assert {x["hazard"]:x["energy"] for x in founder}=={0:6744,100:6482}
    assert all(x["parent"] is None and x["parentStatus"]=="NOT_RECORDED" for x in tracks)
    out.mkdir(parents=True,exist_ok=True)
    for name,rows in [("cases",records),("incarnations",tracks),("positions",points)]:
        with (out/(name+".csv")).open("w",newline="",encoding="utf-8") as f:
            w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    report={"schema":"evoforge.retrospective.v1","source":SOURCE,"run":47285591783,"archives":SOURCES,"cases":records,"samples":len(samples),"individualObservations":len(points),"observedIncarnationsAcrossCases":len(tracks),"maximumGeneration":3,"founderComparison":founder,"limitations":["15-tick sampled states, not full birth/death history","two seeds; backend repeats correlated","no exact parent, genotype, brain or causal event histories","absolute head Y is not terrain-relative depth","no adaptation claim"]}
    (out/"summary.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({k:v for k,v in report.items() if k!="cases"},indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--root",default="r210-input");p.add_argument("--out",default="r212-evidence");a=p.parse_args();reduce(pathlib.Path(a.root),pathlib.Path(a.out))
