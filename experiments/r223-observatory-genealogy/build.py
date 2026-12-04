"""Add verified R220 recorded genealogy to exact R216 observational workbench."""
import pathlib,zipfile,hashlib,json,shutil
P=pathlib.Path
root=P('paired/observatory/dist');src=P('r220.zip')
H=lambda b:hashlib.sha256(b).hexdigest()
assert H(src.read_bytes())=='363d19da5b63ad6091682f5af93aab3a8fc978aadc7f28f82e2d79722c2e1558'
with zipfile.ZipFile(src) as z:
 raw=z.read('site/genealogy.json')
assert H(raw)=='69a47f42d708602d49829f6bf970f8c0fa819f0a425af505a8daa7d83730a54d'
g=json.loads(raw);assert g['schema']=='evoforge.recorded-genealogy.v1' and len(g['cases'])==6 and sum(len(c['events']) for c in g['cases'])==51
assert H((root/'data.json').read_bytes())=='db4abeeec37fded1b1d3b023b69588a8228d3e6a7f8e155e48c4f4b48847d3f2'
(root/'genealogy.json').write_bytes(raw)
p=root/'index.html';s=p.read_text()
def repl(a,b):
 global s
 assert s.count(a)==1,a;s=s.replace(a,b)
repl('EVOFORGE / RESEARCH WORKBENCH / R216','EVOFORGE / RESEARCH WORKBENCH / R226')
repl('</header>','</header><div class="gene-entry"><button id="open-genealogy" type="button" aria-haspopup="dialog">Recorded genealogy</button></div>')
repl('listCases:()=>data.cases.map','pausePlayback:()=>{if(timer){clearInterval(timer);timer=null;sync();}return getState();},listCases:()=>data.cases.map')
repl('</script></body></html>','</script><script type="module" src="./genealogy.js"></script></body></html>')
repl('</style>','''
.gene-entry{margin:12px 0}.gene-entry button{width:auto;max-width:100%;overflow-wrap:anywhere}
dialog.genealogy{color:var(--text);background:var(--bg);border:1px solid var(--border);border-radius:8px;width:min(760px,calc(100% - 24px));max-width:100%;max-height:calc(100% - 24px);padding:16px;overflow:auto;box-sizing:border-box}dialog.genealogy::backdrop{background:#0009}
.genealogy h2{font-size:clamp(20px,4vw,27px);overflow-wrap:anywhere}.gene-head{display:flex;align-items:start;gap:12px;justify-content:space-between;position:sticky;top:0;background:var(--bg);z-index:2;padding:4px 0 8px;border-bottom:1px solid var(--border)}.gene-head h2{flex:1;min-width:0}.gene-head button{width:auto;max-width:none;flex:0 0 auto;white-space:nowrap;overflow-wrap:normal}.gene-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.gene-fields>div{min-width:0}.gene-fields>div:last-child{grid-column:1/-1}.gene-fields select{width:100%;min-width:0}.gene-card{border:1px solid var(--border);border-radius:6px;padding:12px;background:var(--panel);overflow-wrap:anywhere} .gene-card dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(3ch,auto);gap:4px 8px;margin:10px 0}.gene-card dd{margin:0;text-align:right}.gene-path{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}.gene-path button{width:auto;max-width:100%;min-width:44px}.gene-path button[aria-current="true"]{border:2px solid var(--accent)}.genealogy [hidden]{display:none!important}.gene-muted{font-size:13px;color:var(--muted);overflow-wrap:anywhere}
@media(max-width:450px){dialog.genealogy{padding:10px}.gene-fields{grid-template-columns:minmax(0,1fr)}.gene-head{gap:6px}.gene-card{padding:8px}}
</style>''')
p.write_text(s)
shutil.copyfile('experiments/r223-observatory-genealogy/genealogy.js',root/'genealogy.js')
print('R223 exact R212 observations unchanged; separate exact R220 genealogy, 6 cases/51 births')
