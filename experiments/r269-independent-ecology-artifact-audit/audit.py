import hashlib,json,math,sys,zipfile,os,pathlib,subprocess,tempfile
archive,expected,study,lane=sys.argv[1:]
out=pathlib.Path('r269-evidence');out.mkdir(exist_ok=True)
H=lambda b:hashlib.sha256(b).hexdigest()
assert H(pathlib.Path(archive).read_bytes())==expected
source={'261':'d4a0c53e9a7f382765050c591fd9daff26bc1720','262':'d8c0c10884c242f3376f5f3f2a4ea157724dcb04'}[study]
def distance(a,b):
 return None if a is None or b is None else math.dist(a,b)
def identity(r):return str(r['slot'])+':'+str(r['birthTick'])
def equal(a,b):
 if a is None or b is None:return a is b
 return math.isclose(a,b,rel_tol=1e-10,abs_tol=1e-10)
result={'study':study,'lane':lane,'archiveSha256':expected,'source':source,'auditSource':os.getenv('GITHUB_SHA'),'rows':[]}
with zipfile.ZipFile(archive) as z:
 names=z.namelist()
 def read(name):
  hits=[n for n in names if pathlib.PurePosixPath(n).name==name and not n.endswith('/')]
  assert len(hits)==1,(name,hits)
  return z.read(hits[0])
 receipt=json.loads(read('receipt.json'))
 assert receipt['source']==source and receipt['lane']==lane and receipt['status']=='PASS_DIAGNOSTIC'
 assert len(receipt['rows'])==8 and len({r['id'] for r in receipt['rows']})==8
 for row in receipt['rows']:
  assert row['status']=='PASS_MEASUREMENT_ONLY' and not row['errors']
  samples=row['samples'];assert samples[0]['sampleTick']>=30 and samples[-1]['sampleTick']>=570
  counts=[];intervals=[]
  for s in samples:
   assert s['phase']=='running' and s['backend']==('webgpu' if lane=='metal' else 'cpu-wasm-webgl2')
   assert s['scene']['starter']==row['world'] and s['scene']['seed']==row['seed']
   assert len({identity(r) for r in s['roster']})==len(s['roster'])
   live=[r for r in s['roster'] if r['fallState']==0]
   counts.append({'tick':s['sampleTick'],'alive':len(live),'carnivores':sum(r['guild']=='carnivore' for r in live)})
  for p,s in zip(samples,samples[1:]):
   dt=s['sampleTick']-p['sampleTick'];assert dt>0
   prev={identity(r):r for r in p['roster']}
   for r in s['roster']:
    q=prev.get(identity(r))
    if q is None or r['fallState']!=0 or q['fallState']!=0:continue
    d=distance(q['position'],r['position'])
    if d is not None:intervals.append({'identity':identity(r),'guild':r['guild'],'dt':dt,'d':d,'px':distance(q['screenHead'],r['screenHead']),'energyDelta':r['energy']-q['energy']})
  assert counts==row['motion']['counts']
  old=row['motion']['intervals'];assert len(old)==len(intervals)
  for a,b in zip(intervals,old):
   assert all(a[k]==b[k] for k in ('identity','guild','dt','energyDelta'))
   assert equal(a['d'],b['d']) and equal(a['px'],b['px'])
  media=[]
  assert len(row['screens'])==3
  for m in [*row['screens'].values(),row['video']]:
   data=read(m['file']);assert H(data)==m['sha256']
   media.append({'file':m['file'],'sha256':m['sha256'],'bytes':len(data)})
  frames=[]
  with tempfile.TemporaryDirectory() as t:
   path=pathlib.Path(t)/'video.webm';path.write_bytes(read(row['video']['file']))
   duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(path)],text=True).strip())
   assert math.isfinite(duration) and duration>0
   for i,fraction in enumerate((.15,.4,.65,.9)):
    timestamp=duration*fraction
    png=out/(row['id']+'-frame-'+str(i)+'.png')
    subprocess.run(['ffmpeg','-nostdin','-v','error','-ss',str(timestamp),'-i',str(path),'-frames:v','1','-vf','scale=390:-1','-threads','1','-y',str(png)],check=True)
    data=png.read_bytes();assert data.startswith(b'\x89PNG\r\n\x1a\n')
    frames.append({'file':png.name,'timeSeconds':timestamp,'sha256':H(data)})
  carn=[a for a in intervals if a['guild']=='carnivore']
  result['rows'].append({'id':row['id'],'seed':row['seed'],'world':row['world'],'geometry':row['geometry'],'water':row.get('water'),'samples':len(samples),'intervals':len(intervals),'carnivoreIntervals':len(carn),'stationary':sum(a['d']/a['dt']<=.002 for a in carn),'subpixel':sum(a['px'] is not None and a['px']<1 for a in carn),'positiveNetEnergy':sum(a['energyDelta']>0 for a in carn),'initial':counts[0],'final':counts[-1],'media':media,'videoDuration':duration,'frames':frames})
result['totals']={k:sum(r[k] for r in result['rows']) for k in ('samples','intervals','carnivoreIntervals','stationary','subpixel','positiveNetEnergy')}
result['totals']['mediaHashes']=sum(len(r['media']) for r in result['rows'])
result['totals']['extractedFrames']=sum(len(r['frames']) for r in result['rows'])
result['status']='PASS_RECEIPT_MEDIA_INTEGRITY_ONLY'
(out/'audit.json').write_text(json.dumps(result,indent=2))
print(json.dumps({'study':study,'lane':lane,'status':result['status'],'totals':result['totals'],'rows':[{k:r[k] for k in ('id','carnivoreIntervals','stationary','subpixel','positiveNetEnergy','initial','final')} for r in result['rows']]},indent=2))
