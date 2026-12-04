"""Reconcile exact R208 actual media with prospective experience gate categories.
A completed diagnostic must never become human, ecological or release acceptance.
"""
import argparse, collections, hashlib, json, math, pathlib, statistics, wave, zipfile, io
SOURCES={
 "motion-chromium":(15816139913,"91cac0956a51195c578caeeb22ca0def031e9fd441b813a0195f41a1380a1af5"),
 "motion-webkit":(15816780295,"12932ac5b083c158079d0e8e5ec5b076a990c906800408c07c8d57759ba8058d"),
 "motion-metal":(15816244834,"bbe0ea291ff5bd0a0ce03741f24c13a670417dc9047f39fb294e3ea372d880a9"),
 "graphics-chromium":(15815438614,"ba247244eddf6d48ecfbc6e240f2561fbedff6ac1d3dbca98cbb8473173d3719"),
 "graphics-metal":(15814674983,"3f3d468da608e41fb116441796f04bbc508d4816a10fcafa0952916a6a25d52d"),
 "audio-chromium":(15815299013,"9c00b6eefab89de1d0e8d6208c8eb0b8481a8f92d4a221a7e33a61a114b96007")}
GATES=("functional-integrity","temporal-motion","ecological-behavior","visual-legibility","visual-critique","audio-signal","audio-critique","human-experience","three-audience","performance-lifecycle")
H=lambda b:hashlib.sha256(b).hexdigest()
SOURCE="d7921292749802f470f2c4452b3c24690e3ed08b"
def eligibility(rows):
    if set(rows)!=set(GATES):return False
    return all(r.get("status")=="PASS" and r.get("source")==SOURCE and r.get("independentEvidence") for r in rows.values())
def main(root,out):
    counter=collections.Counter(); by_species=collections.defaultdict(collections.Counter); dwell=[];step=collections.defaultdict(list);motion=[];audio=[];graphics=[]
    gates={g:{"status":"NOT_TESTED","source":SOURCE,"independentEvidence":[],"reason":"Diagnostic observations not a prospective acceptance gate."} for g in GATES}
    for name,(aid,digest) in SOURCES.items():
        p=root/(name+".zip");assert H(p.read_bytes())==digest,name
        with zipfile.ZipFile(p) as z:
            r=json.loads(z.read("receipt.json"));assert r["source"]==SOURCE and r["artifact"]==15586726591 and r["status"]=="PASS_DIAGNOSTIC_EXECUTION"
            counter["archives"]+=1
            for row in r["rows"]:
                for s in row["screens"].values():
                    assert H(z.read(s["file"]))==s["sha256"];counter["screens"]+=1
                if row.get("video"):
                    v=row["video"];assert H(z.read(v["file"]))==v["sha256"];counter["videos"]+=1
                if name.startswith("motion"):
                    # Prior frozen measurements re-used only for diagnosis, not acceptance.
                    # Retain exact identity, sample time, and occupancy; area fraction not
                    # the null distribution in a heterogeneous, constrained ecosystem.
                    previous={};runs={};last=None;world=row["world"].split("/")[0];lane=r["lane"]
                    for s in row["samples"]:
                        tick=s["sampleTick"]
                        if tick==last:continue
                        assert last is None or tick>last
                        roster={f"{x['slot']}:{x['birthTick']}":x for x in s["roster"] if x.get("position")}
                        for ident,c in roster.items():
                            pos=c["position"];d=math.hypot(pos[0],pos[2])/9.5;sp=c["species"];m=by_species[sp]
                            m["positions"]+=1
                            for lim in (.8,.9,.95):m[f"r>={lim}"]+=d>=lim
                            if ident in previous:
                                prev=previous[ident];q=prev["position"];near=math.hypot(q[0],q[2])/9.5>=.9
                                step[(sp,near)].append(math.dist(pos,q))
                            if d>=.9:runs.setdefault(ident,[]).append((tick,c["energy"],sp))
                            elif ident in runs:dwell.append((lane,world,ident,runs.pop(ident)))
                        for ident in set(runs)-set(roster):dwell.append((lane,world,ident,runs.pop(ident)))
                        previous=roster;last=tick
                    for ident,seq in runs.items():dwell.append((lane,world,ident,seq))
                    motion.append({"lane":lane,"world":world,"source":SOURCE,"artifact":aid,"video":row["video"]["sha256"],"elapsedMs":row["elapsedMs"],"sampleCount":len(row["samples"]),"intervals":len(row["motion"]["intervals"])})
                elif name.startswith("audio"):
                    w=row["audio"];raw=z.read(w["file"]);assert H(raw)==w["sha256"]
                    with wave.open(io.BytesIO(raw)) as f:assert f.getnchannels()==1 and f.getsampwidth()==2;length=f.getnframes();rate=f.getframerate()
                    assert length==w["samples"] and rate==row["sampleRate"];counter["audio"]+=1
                    audio.append({"artifact":aid,"wav":w["sha256"],"seconds":length/rate,"segments":row["segments"],"scope":"signal receipt, not listening acceptance"})
                else:graphics.append({"artifact":aid,"row":row["id"],"result":row["status"]})
    assert counter=={"archives":6,"screens":51,"videos":15,"audio":1}
    totals=sum(by_species.values(),collections.Counter());assert totals["positions"]==7984 and totals["r>=0.9"]==92
    assert by_species[5]["r>=0.9"]==92 and by_species[0]["r>=0.8"]==0
    episodes=[{"lane":l,"world":w,"identity":i,"species":seq[0][2],"samples":len(seq),"firstTick":seq[0][0],"lastTick":seq[-1][0],"energyBefore":seq[0][1],"energyAfter":seq[-1][1]} for l,w,i,seq in dwell]
    longest=max(episodes,key=lambda e:e["lastTick"]-e["firstTick"])
    assert longest["lastTick"]-longest["firstTick"]==150
    # Owner observation is a real unresolved experience failure, not a threshold
    # retroactively fitted to R208. No independent listening/human gate exists.
    gates["human-experience"].update(status="FAIL",reason="Owner reports boring/insufficient visible activity; corrective candidate and human retest required.")
    gates["temporal-motion"].update(reason="Actual trajectories/video measured; no prospective acceptance or independent human motion threshold.",independentEvidence=[x["video"] for x in motion])
    gates["audio-signal"].update(reason="Actual Studio PCM measured; prospective candidate audio gate not yet tested.",independentEvidence=[x["wav"] for x in audio])
    gates["audio-critique"].update(reason="No independent subjective listening acceptance.")
    assert not eligibility(gates)
    # Negative controls for the mechanical fail-closed gate.
    good={k:{"status":"PASS","source":SOURCE,"independentEvidence":["test-only"]} for k in GATES}
    assert eligibility(good)
    for k in GATES:
        missing=dict(good);del missing[k];assert not eligibility(missing)
        for status in ("FAIL","BLOCKED","NOT_TESTED","NOT_APPLICABLE"):
            bad={**good,k:{**good[k],"status":status}};assert not eligibility(bad)
        bad={**good,k:{**good[k],"source":"wrong"}};assert not eligibility(bad)
        bad={**good,k:{**good[k],"independentEvidence":[]}};assert not eligibility(bad)
    report={"scope":"R208 exact released-artifact diagnostic replay; no new model or human acceptance","source":SOURCE,"artifact":15586726591,"media":dict(counter),"uniqueSamplePositions":dict(totals),"bySpecies":{str(k):dict(v) for k,v in sorted(by_species.items())},"edgeSteps":{f"{k[0]}:{k[1]}":{"n":len(v),"medianWorldUnits":statistics.median(v)} for k,v in step.items()},"edgeEpisodes":episodes,"longest":longest,"motion":motion,"audio":audio,"graphics":graphics,"gates":gates,"releaseEligible":eligibility(gates),"notes":["Seed42 and correlated backends; not independent ecological reps.","Outermost 10% radius is a diagnostic band, not proof of adaptive behavior or an area-normalized selection test.","N/A requires a separate authorized scope disposition, not a boolean bypass."] }
    out.mkdir(parents=True,exist_ok=True);(out/"acceptance-replay.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({k:report[k] for k in ("media","uniqueSamplePositions","bySpecies","longest","releaseEligible")},indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--root",default="r208-input");p.add_argument("--out",default="r209-evidence");a=p.parse_args()
    main(pathlib.Path(a.root),pathlib.Path(a.out))
