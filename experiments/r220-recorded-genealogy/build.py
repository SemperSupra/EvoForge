"""R220: actual R214 recorded births, strictly case- and epoch-scoped."""
import csv, copy, hashlib, html, io, json, math, pathlib, struct, zipfile
P=pathlib.Path
OUT=P('r220-evidence'); SITE=OUT/'site'; SITE.mkdir(parents=True,exist_ok=True)
SOURCE='05a4614e13f21ee4dc8b24a8689569625037d64b'
INPUTS={
 'chromium':(15820063562,'8a3d08e5d83b2ce84d6c8145b962fd0d35786c76840b82c82e8e81fa17a1ebdf'),
 'webkit':(15820237685,'adadcc891d54c162680de1e81be124de03e205f999f7c3e4d7fee1d5b55beeef'),
 'metal':(15819304806,'76e1a2bbe654d85976458fa9770180357908ae077aa3af9b8b2a5041988838df')}
NAMES=('Worm','Urchin','Centipede','Amoeba','Mimic Angler','Lantern-Jelly')
GROUPS=(('Affinity',0,4),('Diet',4,8),('Movement traits',8,12),('Physiology',12,16),('Brain',16,32))
def H(b):return hashlib.sha256(b).hexdigest()
def f32(w):return struct.unpack('<f',struct.pack('<I',w))[0]
def words(w):
 assert len(w)==32 and all(type(x) is int and 0<=x<2**32 for x in w)
 assert all(math.isfinite(f32(x)) for x in w[:16]);return w
def validate(row,lane):
 h=row['history']; reset=row['reset']
 assert row['status']=='PASS_MEASUREMENT' and not row['errors']
 assert h['schema']=='evoforge.birth-ledger.v1' and h['status']=='RECORDED_PREFIX' and h['dropped']==0 and h['throughTick']==360
 assert reset['runId']==h['runId'] and reset['epoch']==h['epoch']+1 and reset['throughTick']==0 and reset['births']==[] and reset['founders']==h['founders']
 case=f"{lane}/{row['seed']}/{h['runId']}/{h['epoch']}"
 def key(slot,tick):return f'{slot}:{tick}'
 nodes={};events=[];last=0
 for f in h['founders']:
  k=key(f['slot'],f['birthTick']);assert k not in nodes and f['birthTick']==0 and f['generation']==1
  assert 0<=f['species']<6;nodes[k]={**f,'genomeWords':words(f['genomeWords']),'id':k,'parent':None}
 assert len(nodes)==16
 for ix,r in enumerate(h['births']):
  pk=key(r['parentSlot'],r['parentBirthTick']);ck=key(r['childSlot'],r['childBirthTick'])
  assert r['sequence']==ix and last<=r['tick']<=h['throughTick'] and r['childBirthTick']==r['tick'] and r['parentBirthTick']<r['tick']
  assert pk in nodes and ck not in nodes and r['parentSlot']!=r['childSlot']
  p=nodes[pk];assert r['generation']==p['generation']+1 and r['species']==p['species'] and r['lineage']==(p['lineage']&65535)
  assert words(r['parentGenomeWords'])==p['genomeWords'] and r['parentEnergyBefore']==r['parentEnergyAfter']+r['childEnergy'] and r['childEnergy']>0
  g=words(r['childGenomeWords']);prev=p['genomeWords'];changes={name:sum(prev[i]!=g[i] for i in range(a,b)) for name,a,b in GROUPS}
  brain_effective=sum((prev[i]&4095)!=(g[i]&4095) for i in range(16,32))
  e={'case':case,'sequence':ix,'tick':r['tick'],'parent':pk,'child':ck,'species':r['species'],'generation':r['generation'],'lineage':r['lineage'],'parentEnergyBefore':r['parentEnergyBefore'],'parentEnergyAfter':r['parentEnergyAfter'],'childEnergy':r['childEnergy'],'mutationRate':f32(r['mutationRateWord']),'changes':changes,'decodedBrainWordChanges':brain_effective,'parentGenomeWords':prev,'childGenomeWords':g}
  events.append(e);nodes[ck]={'id':ck,'parent':pk,'slot':r['childSlot'],'birthTick':r['tick'],'species':r['species'],'generation':r['generation'],'lineage':r['lineage'],'energy':r['childEnergy'],'genomeWords':g};last=r['tick']
 final={}
 for r in row['finalRoster']:
  k=key(r['slot'],r['birthTick']);assert k in nodes and k not in final
  n=nodes[k];assert all(n[x]==r[x] for x in ('species','generation','lineage'));assert r['energy']>0
  final[k]={'energy':r['energy'],'position':r['position']}
 return {'id':case,'lane':lane,'seed':row['seed'],'runId':h['runId'],'epoch':h['epoch'],'throughTick':h['throughTick'],'founders':16,'nodes':list(nodes.values()),'events':events,'finalObserved':final}
cases=[];sources=[];negative=0;media=0
for lane,(aid,expected) in INPUTS.items():
 path=P('r220-input')/(lane+'.zip');raw=path.read_bytes();assert H(raw)==expected
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  d=json.loads(z.read('receipt.json'));assert d['source']==SOURCE and d['lane']==lane and d['status']=='PASS_BIRTH_LEDGER_ONLY' and d['physicalDevice'] is False
  assert {x['seed'] for x in d['rows']}=={42,314159}
  for row in d['rows']:
   for rec in [*row['screens'].values(),row['video']]:
    assert H(z.read(rec['file']))==rec['sha256'];media+=1
   c=validate(row,lane);cases.append(c)
   # Independent negative fixtures from actual records. Rejection, not reconstruction.
   for defect in ('missingParent','parentGenome','resetEpoch','duplicateChild','energy'):
    x=copy.deepcopy(row);b=x['history']['births'][0]
    if defect=='missingParent':b['parentSlot']=99999
    elif defect=='parentGenome':b['parentGenomeWords'][0]^=1
    elif defect=='resetEpoch':x['reset']['epoch']+=1
    elif defect=='duplicateChild':b['childSlot']=b['parentSlot'];b['childBirthTick']=0
    else:b['childEnergy']+=1
    try:validate(x,lane)
    except AssertionError:negative+=1
    else:raise AssertionError('accepted '+defect)
 sources.append({'lane':lane,'artifactId':aid,'sha256':expected})
assert len(cases)==6 and len({c['id'] for c in cases})==6 and media==24 and negative==30
events=[e for c in cases for e in c['events']]
assert len(events)==51 and sum(c['founders'] for c in cases)==96
assert sum(e['changes']['Brain']>0 for e in events)==9
data={'schema':'evoforge.recorded-genealogy.v1','sourceRun':47291891517,'sourceCommit':SOURCE,'scope':'recorded birth prefix and final sampled roster only; no deaths, inferred behavioral causes or trajectory join','sources':sources,'cases':cases}
(SITE/'genealogy.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
with (SITE/'births.csv').open('w',newline='',encoding='utf-8') as f:
 w=csv.writer(f,lineterminator='\n');w.writerow(['case','tick','parent','child','species','generation','lineage','parent_energy_before','parent_energy_after','child_energy','mutation_rate']+[g[0] for g in GROUPS]+['decoded_brain_word_changes'])
 for e in events:w.writerow([e[k] for k in ('case','tick','parent','child','species','generation','lineage','parentEnergyBefore','parentEnergyAfter','childEnergy','mutationRate')]+[e['changes'][g[0]] for g in GROUPS]+[e['decodedBrainWordChanges']])
assert len(list(csv.reader((SITE/'births.csv').open())))==52
E=html.escape
def render_case(c,i):
 by={n['id']:n for n in c['nodes']};kids={n['id']:[] for n in c['nodes']}
 for e in c['events']:kids[e['parent']].append(e)
 def node(n,edge=None):
  obs=c['finalObserved'].get(n['id']);state=f"Observed at tick 360 · energy {obs['energy']}" if obs else 'Not in final sample · fate unknown'
  label=f"{NAMES[n['species']]} · {n['id']} · G{n['generation']}"
  desc=''
  if edge:
   desc='<p class="changes">'+E(' · '.join(f"{k}: {v}" for k,v in edge['changes'].items()))+'</p><p class="meta">Birth tick '+str(edge['tick'])+' · inherited brain instructions changed: '+str(edge['decodedBrainWordChanges'])+'</p>'
  children=''.join(node(by[e['child']],e) for e in kids[n['id']])
  return '<li><div class="node"><strong>'+E(label)+'</strong><span class="meta">'+E(state)+'</span>'+desc+'</div>'+('<ul>'+children+'</ul>' if children else '')+'</li>'
 # Default show founder trees that actually reproduced; retain all founders in expandable section.
 active=''.join(node(n) for n in c['nodes'] if n['parent'] is None and kids[n['id']])
 inactive=''.join(node(n) for n in c['nodes'] if n['parent'] is None and not kids[n['id']])
 return f'<details class="case" data-case="{i}"'+(' open' if i==0 else '')+'><summary>'+E(f"{c['lane']} · seed {c['seed']}")+'<span>'+E(f"{len(c['events'])} births · {len(c['finalObserved'])} observed")+'</span></summary><p class="meta">Epoch '+str(c['epoch'])+' · recorded through tick '+str(c['throughTick'])+'</p><h3>Recorded parent–child trees</h3><ul class="tree">'+active+'</ul><details><summary>Founders without recorded offspring</summary><ul class="tree">'+inactive+'</ul></details><p class="meta source">'+E(c['id'])+'</p></details>'
site='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Recorded genealogy — EvoForge</title><style>
*{box-sizing:border-box}body{margin:0;background:#111b23;color:#eef4f7;font:16px/1.5 system-ui,sans-serif}main{max-width:950px;margin:auto;padding:20px}h1{font-size:clamp(23px,4vw,36px);line-height:1.2;margin:.3em 0;overflow-wrap:anywhere}h2,h3{font-size:1.05rem}p{margin:.5em 0}.meta{font-size:.875rem;color:#bacbd6;display:block;overflow-wrap:anywhere}.source{font-family:monospace;font-size:.75rem}.notice{border-left:3px solid #d5b77d;padding:8px 12px}.case{border:1px solid #516570;border-radius:8px;padding:12px;margin:12px 0;background:#1a2934}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:650;overflow-wrap:anywhere}summary span{font-size:.875rem;color:#bacbd6;display:block;font-weight:400}a{color:#b6def5;display:inline-block;min-height:44px;padding:10px 8px}a:focus-visible,summary:focus-visible{outline:3px solid #a9d8ec;outline-offset:3px}.tree,.tree ul{list-style:none;padding-left:12px;margin:6px 0;min-width:0}.tree{padding-left:0}.tree ul{border-left:2px solid #7d9bac}.tree li{margin:6px 0;min-width:0}.node{background:#223541;border:1px solid #506b7a;border-radius:5px;padding:8px;overflow-wrap:anywhere}.changes{font-size:.875rem;margin:4px 0}.totals{display:flex;gap:12px;flex-wrap:wrap}.totals b{font-size:1.35rem;display:block}@media(max-width:450px){main{padding:10px}.case{padding:8px}.tree ul{padding-left:7px}}</style></head><body><main><p class="meta">EVOFORGE / RESEARCH / R220</p><h1>Recorded genealogy</h1><p class="notice">Actual parent–child births from R214. Genome changes do not establish behavioral causation. Missing from final sample does not mean dead.</p><div class="totals"><div><b>6</b>cases</div><div><b>96</b>founders</div><div><b>51</b>births</div><div><b>9</b>brain-word changes at birth</div></div><p><a href="births.csv" download>Export birth edges (CSV)</a> <a href="genealogy.json" download>Full evidence (JSON)</a></p>'''
site+=''.join(render_case(c,i) for i,c in enumerate(cases))+'<p class="meta">Read-only archival workbench · source run <a href="https://github.com/SemperSupra/EvoForge/actions/runs/47291891517">R214 / 47291891517</a>. English diagnostic prototype, not release or human acceptance.</p></main></body></html>'
(SITE/'index.html').write_text(site,encoding='utf-8')
summary={'status':'PASS_RECORDED_GENEALOGY','cases':6,'founders':96,'births':51,'incarnations':147,'brainWordChangeBirths':9,'decodedBrainChangeBirths':sum(e['decodedBrainWordChanges']>0 for e in events),'mediaVerified':media,'negativeControls':negative,'sources':sources,'siteHashes':{p.name:H(p.read_bytes()) for p in sorted(SITE.iterdir())}}
(OUT/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary))
