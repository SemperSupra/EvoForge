// R147 whole checked-out public source lexical audit (not automatic renaming).
// Path/classification and user-facing contexts prevent breaking stable ABI keys.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {publicGlossary} from './terms.mjs';
const paths=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const scan=/\b(creatures?|critters?|fauna|fana|floras?|plants?|organisms?|evolvers?|revolvers?|eugenics?|selective breeding|artificial selection|feral|guardian|worlds?|arenas?)\b/gi;
const ext=/\.(?:md|mdx|ts|tsx|js|mjs|html|json|css|yml|yaml|txt)$/i;
const kept=[],occ={},ui=[],docs=[],api=[],legacy=[],critical=[];
function classify(path){
 if(/(^|\/)(docs?|readme|AGENTS)(\/|\.|-)/i.test(path)||/\.mdx?$/i.test(path))return 'documentation';
 if(/\.html$|(^|\/)ui\//i.test(path))return 'user-interface';
 if(/(^|\/)(core|runtime|engines|workers|api|contracts)\//i.test(path)||/\.d\.mts$/.test(path))return 'api-or-runtime';
 return 'other-source';
}
for(const p of paths){
 if(!ext.test(p))continue;
 const raw=await readFile(p).catch(()=>null);
 if(!raw||raw.length>1024*1024)continue;
 // Only textual data; skip binaries and vendored/dependency assets.
 if(raw.includes(0))continue;
 const lines=raw.toString('utf8').split('\n'),category=classify(p);
 const mentions=[];
 for(let i=0;i<lines.length;i++){
  for(const match of lines[i].matchAll(scan)){
   const word=match[1].toLowerCase();
   occ[word]=(occ[word]||0)+1;
   if(mentions.length<20)mentions.push({line:i+1,token:word,excerpt:lines[i].trim().slice(0,160)});
   if(['critter','critters','fana','revolver','revolvers','eugenic','eugenics'].includes(word)||
      (category==='user-interface'&&['fauna','flora'].includes(word))){if(critical.length<200)critical.push({path:p,line:i+1,token:word,category});}
  }
 }
 if(mentions.length){
  kept.push({path:p,category,hits:mentions.length,examples:mentions.slice(0,6)});
  if(category==='documentation')docs.push(p);
  else if(category==='user-interface')ui.push(p);
  else if(category==='api-or-runtime')api.push(p);
  else legacy.push(p);
 }
}
const report={
 schema:'evoforge.lexical-audit.v1',scope:'all Git-tracked text files in curated public branch at exact build commit; private DLE files are not in this checkout',
 terminology:publicGlossary(),filesTracked:paths.length,filesMentioningTerms:kept.length,
 documentFiles:docs.length,userInterfaceFiles:ui.length,apiRuntimeFiles:api.length,
 otherSourceFiles:legacy.length,tokenCounts:Object.fromEntries(Object.entries(occ).sort((a,b)=>b[1]-a[1])),
 criticalReviewLocations:critical,actionableReviewLocations:critical.filter(x=>!x.path.startsWith('experiments/life-terminology-r147/')),matchingFiles:kept,
 policy:'Audit occurrences; DO NOT automatically rewrite code fields, wire ABI, historical evidence, third-party data or quoted primary materials',
 followUps:['Review private canonical DLE against same glossary in a separate authorized access context',
  'Annotate labels by audience: human text vs stable API field vs internal symbol',
  'Unit-test EN/DE/TH UI descriptions, assistive names, search aliases and glossary discoverability',
  'Use deprecations/migrations for public API keys rather than incompatible rename',
  'Human translation QA needed for German and Thai','Localize error/action/status strings, not only headers']
};
await mkdir('r147-evidence',{recursive:true});
await writeFile('r147-evidence/terminology-audit.json',JSON.stringify(report,null,2)+'\n');
console.log('R147_LEXICAL_AUDIT '+JSON.stringify({filesTracked:report.filesTracked,filesMentioningTerms:report.filesMentioningTerms,
 documentFiles:report.documentFiles,userInterfaceFiles:report.userInterfaceFiles,apiRuntimeFiles:report.apiRuntimeFiles,
 criticalLocations:critical.length,actionableLocations:report.actionableReviewLocations.length,tokenCounts:report.tokenCounts,scope:report.scope}));
