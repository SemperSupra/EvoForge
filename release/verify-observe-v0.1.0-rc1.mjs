// RC1 read-only proof that the already published R140 site is byte-for-byte
// identical to exact frozen qualified product artifact. NEVER deploy here.
import assert from 'node:assert/strict';
import {readFile,readdir,stat,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,relative,sep} from 'node:path';
const manifest=JSON.parse(await readFile('release/observe-v0.1.0-rc1.json','utf8'));
const dir='frozen-r140-site';
assert.equal(manifest.pinnedPublicSource,'ef1dd9bd6164d446df413ff709d4748e83b45387');
assert.equal(manifest.productArtifact.fileCount,32);
assert.equal(manifest.stableRootHold,true);
const sha=b=>createHash('sha256').update(b).digest('hex');
async function files(path){const all=[];for(const d of await readdir(path,{withFileTypes:true})){const p=join(path,d.name);if(d.isDirectory())all.push(...await files(p));else if(d.isFile())all.push(p)}return all}
const paths=(await files(dir)).sort();
assert.equal(paths.length,32,'Frozen package file count drift');
const prefix='https://sempersupra.github.io/EvoForge/preview/r140/';
let checked=0,failures=[],receipts=[];
for(const p of paths){
 const rel=relative(dir,p).split(sep).join('/');
 assert.ok(!rel.startsWith('/')&&!rel.includes('..'),'Invalid distribution path');
 const expected=sha(await readFile(p));
 let received=null,error=null;
 for(let attempt=1;attempt<=3;attempt++){
  try{
   const ctrl=AbortSignal.timeout(15000);
   const response=await fetch(prefix+rel+'?rc1-integrity='+expected.slice(0,12),{signal:ctrl,cache:'no-store'});
   if(!response.ok)throw Error('HTTP '+response.status);
   received=sha(Buffer.from(await response.arrayBuffer()));
   if(received!==expected)throw Error('Live SHA256 differs from immutable artifact');
   break;
  }catch(e){error=String(e);received=null;}
 }
 if(received!==expected)failures.push({path:rel,error});
 receipts.push({path:rel,expectedSha256:expected,liveSha256:received,pass:received===expected});
 if(received===expected)checked++;
}
const status={schema:'evoforge.release-candidate-acceptance.v1',candidate:manifest.id,
 pinnedSource:manifest.pinnedPublicSource,immutableProductArtifact:manifest.productArtifact,
 checked,expected:paths.length,pass:failures.length===0,failures,productFilesChanged:0,
 supportedConclusion:'RC1 immutable preflight only; physical mobile/audio/a11y/release root are not certified',
 site:prefix,receipts};
await mkdir('rc1-evidence',{recursive:true});
await writeFile('rc1-evidence/live-package-sha.json',JSON.stringify(status,null,2)+'\n');
console.log('EVOFORGE_RC1_FREEZE '+JSON.stringify({candidate:status.candidate,checked,expected:paths.length,pass:status.pass,failures}));
assert.equal(failures.length,0,'Public preview drifted from exact candidate');
