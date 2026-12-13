import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";

const root=process.argv[2]||"r279-browser-input";
const source=process.env.GITHUB_SHA;
const read=async(folder,browser)=>{
  const suiteFolder=folder==="oracle"?"r276-oracle-browser-evidence":"r278-fitness-accessibility-evidence";
  const raw=await readFile(`${root}/r279-${folder}-${browser}/${suiteFolder}/results-${browser}.json`,"utf8");
  const parsed=JSON.parse(raw);
  assert.equal(parsed.source,source,"Artifacts must refer to the exact same public GHA head");
  assert.deepEqual(parsed.failures??parsed.errors??[],[]);
  return parsed;
};
const r={chromium:await read("oracle","chromium"),webkit:await read("oracle","webkit")};
const a={chromium:await read("accessibility","chromium"),webkit:await read("accessibility","webkit")};
const summaries={};
for(const browser of ["chromium","webkit"]){
  const oracle=r[browser],access=a[browser];
  assert.equal(oracle.results.length,2);
  assert.equal(access.results.length,2);
  const high=oracle.results.find(x=>x.pace==="high"),low=oracle.results.find(x=>x.pace==="low");
  assert.ok(high&&low);
  assert.deepEqual(high.digests,low.digests,"Preview LOD must not change GA outputs");
  assert.equal(high.impact,low.impact);
  assert.equal(high.digests.length,16);
  assert.ok(access.results.every(x=>x.rankingPersists&&x.radarIndependent));
  summaries[browser]={
    high:high.impact,low:low.impact,
    digestListSha256:createHash("sha256").update(high.digests.join("")).digest("hex"),
    accessibilityCoverage:access.results.map(x=>({name:x.name,focus:x.focusRestored,ranking:x.rankingPersists}))
  };
}
assert.deepEqual(r.chromium.results[0].digests,r.webkit.results[0].digests,
  "Fixed-fidelity GA offspring must be pixel-identical across Chromium and WebKit");
assert.equal(r.chromium.results[0].impact,r.webkit.results[0].impact);
await mkdir("r279-parity-evidence",{recursive:true});
await writeFile("r279-parity-evidence/result.json",
  JSON.stringify({source,qualified:true,comparisons:["preview high vs low","Chromium vs WebKit",
    "fitness focus/disclosure keyboard and Radar observation"],summaries},null,2)+"\n");
console.log(JSON.stringify({source,qualified:true,combinedDigest:summaries.chromium.digestListSha256}));
