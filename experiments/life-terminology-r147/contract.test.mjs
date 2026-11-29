import test from 'node:test';
import assert from 'node:assert/strict';
import {TERMS,publicGlossary,normalizedTerm,displayTerm} from './terms.mjs';
import {exportIndividual,offerForBreeding,validateBreedingReturn} from './roundtrip.mjs';
import {negotiateExtensions} from './extensions.mjs';
import {readFile} from 'node:fs/promises';
const faunaNames=['swarm-worm','bramble-urchin','wall-centipede','slime-amoeba','mimic-angler','lantern-jelly'];
let reports={languages:[],fauna:[],rejected:0};
test('English/German/Thai concept IDs and search aliases, semantic distinctions preserved',()=>{
 const d=publicGlossary();
 assert.equal(d.status,'PROVISIONAL_TRANSLATIONS_HUMAN_REVIEW_REQUIRED');
 for(const [key,row]of Object.entries(TERMS)){
  assert.ok(row.meaning.length>20);
  for(const lang of ['en','de','th']){assert.ok(displayTerm(key,lang).length>0);reports.languages.push([key,lang]);}
 }
 assert.equal(normalizedTerm('critters'),'fauna');
 assert.equal(normalizedTerm('Fana'),'fauna');
 assert.equal(normalizedTerm('Plant Evolver'),'plantEvolver');
 assert.equal(normalizedTerm('artificial selection'),'breeding');
 assert.equal(normalizedTerm('eugenics'),null);
 assert.notEqual(displayTerm('flora','en'),displayTerm('fauna','en'));
 assert.notEqual(displayTerm('individual','en'),displayTerm('species','en'));
});
test('observational export of six actual reviewed fauna and cross-tier proposed return',async()=>{
 for(let slot=0;slot<faunaNames.length;slot++){
  const id=faunaNames[slot],def=(await import('../../meta-build/organisms/'+id+'.mjs')).default;
  const genome=def.genome;
  const observation=exportIndividual({
   world:{id:'temperate-balanced',epoch:3,tick:900,seed:42},
   individual:{slot:slot+10,species:slot,lineage:40+slot,birthTick:20,generation:2,energy:650,alive:true},
   definition:{id,slot,nodes:def.nodes},
   genome:{affinity:genome.affinity,diet:genome.diet,traits:genome.traits,physio:genome.physio}
  });
  assert.equal(observation.extraction.identity.slot,slot+10);
  assert.equal(observation.extraction.identity.lineage,40+slot);
  assert.equal(observation.package.payload.genotype.slot,slot);
  const offer=await offerForBreeding(observation);
  for(const tier of ['lite','standard','high']){
   const target={tier,backend:tier==='high'?'webgpu':'cpu-wasm-webgl2',verified:true,maxNodes:7200,maxCreatures:512,allowWorldEditor:tier==='high'};
   const r=await validateBreedingReturn({selectedPackage:offer.package,expectedSha256:offer.digestSha256,target,
     policy:{mode:'propose',source:'human-selective-breeding',expectedEpoch:3,expectedRevision:12}});
   assert.equal(r.status,'NOT_APPLIED_ENGINE_ADAPTER_MISSING');
   assert.equal(r.proposal.source,'human-selective-breeding');
   assert.ok(r.safeguards.some(x=>x.includes('new birth')));
  }
  reports.fauna.push({id,slot,hash:offer.digestSha256});
 }
});
test('do not export dead/stale individuals or allow writes to active world',async()=>{
 const def=(await import('../../meta-build/organisms/swarm-worm.mjs')).default;
 const args={world:{id:'w',epoch:0,tick:30,seed:1},
 individual:{slot:2,species:0,lineage:2,birthTick:1,generation:0,energy:100,alive:true},
 definition:{id:def.id,slot:0,nodes:def.nodes},genome:def.genome};
 const o=exportIndividual(args),x=await offerForBreeding(o);
 assert.throws(()=>exportIndividual({...args,individual:{...args.individual,alive:false}}),/living/);reports.rejected++;
 assert.throws(()=>exportIndividual({...args,individual:{...args.individual,birthTick:40}}),/living/);reports.rejected++;
 const target={tier:'lite',backend:'cpu-wasm-webgl2',verified:true,maxNodes:7200,maxCreatures:512,allowWorldEditor:false};
 await assert.rejects(validateBreedingReturn({selectedPackage:x.package,expectedSha256:x.digestSha256,target,
 policy:{mode:'apply',source:'human-selective-breeding',expectedEpoch:0,expectedRevision:0}}),/No direct reinsertion/);reports.rejected++;
 const mut=structuredClone(x.package);mut.payload.genotype.traits[0]+=.1;
 await assert.rejects(validateBreedingReturn({selectedPackage:mut,expectedSha256:x.digestSha256,target,
 policy:{mode:'propose',source:'human-selective-breeding',expectedEpoch:0,expectedRevision:0}}));reports.rejected++;
});
test('high-tier optional features cannot silently degrade biological brains/plant organs',()=>{
 const extras=['visual.skeletal-skinning.v1','biology.large-brain.v1'];
 const lite=negotiateExtensions({tier:'lite',request:extras,available:extras,maxExtraMsPerTick:10});
 assert.deepEqual(lite.omitted,['visual.skeletal-skinning.v1']);
 assert.deepEqual(lite.blocked,['biology.large-brain.v1']);
 assert.equal(lite.simulationAdmitted,false);
 const high=negotiateExtensions({tier:'high',request:extras,available:extras,maxExtraMsPerTick:10});
 assert.deepEqual(high.accepted,extras);assert.equal(high.simulationAdmitted,true);
 const tight=negotiateExtensions({tier:'high',request:extras,available:extras,maxExtraMsPerTick:2.1});
 assert.deepEqual(tight.blocked,['biology.large-brain.v1']);
 assert.throws(()=>negotiateExtensions({tier:'high',request:['ext.untrusted.wasm'],available:[],maxExtraMsPerTick:8}),/Unknown/);reports.rejected++;
});
test('test runner and lexical audit deliver durable receipts',async()=>{
 const a=JSON.parse(await readFile('r147-evidence/terminology-audit.json','utf8'));
 assert.equal(a.schema,'evoforge.lexical-audit.v1');
 assert.ok(a.filesTracked>50&&a.filesMentioningTerms>20);
 assert.ok(a.userInterfaceFiles>0&&a.documentFiles>0);
 assert.ok(a.matchingFiles.some(x=>x.path==='public/experiences/alife/index.html'));
 assert.ok(a.criticalReviewLocations.length>0);
 const summary={status:'R147_REFERENCE_ONLY_NOT_LIVE_ARENA_MUTATION',terms:Object.keys(TERMS).length,
  localizedLabels:reports.languages.length,faunaExportProposals:reports.fauna.length,rejections:reports.rejected,
  scanFiles:a.filesTracked,scanMatching:a.filesMentioningTerms,lexicalFlags:a.criticalReviewLocations.length,
  limitations:['Private DLE is not in public CI checkout','Translations not human-qualified',
   'No live Arena external genotype insertion or animal training','No evolving real plant genotype yet',
   'High-tier optional biology WASM is only planned and refused until signed/admitted']};
 console.log('R147_CONTRACT '+JSON.stringify(summary));
});
