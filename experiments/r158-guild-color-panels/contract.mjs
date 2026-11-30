import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const h=readFileSync('public/experiences/alife/index.html','utf8');
const s=h.slice(h.indexOf('const guildPalette='),h.indexOf('const SPECIES_NAMES ='));
const {guildPalette,colorModes,classifyGuild,guildDistribution}=new Function(s+';return {guildPalette,colorModes,classifyGuild,guildDistribution}')();
assert.deepEqual(colorModes,{species:0,guild:1,environment:2,accents:3});
const rules=[[1.3,.15,.1,.05,'herbivore'],[.05,.15,.85,.55,'carnivore'],[.45,.85,.2,.1,'scavenger'],[.7,.3,.35,.35,'omnivore'],[.85,.1,.1,.1,'omnivore'],[.85,.76,.1,.1,'scavenger'],[.35,.2,.5,.5,'omnivore'],[.9,.9,.1,.1,'herbivore']];
for(const [a,b,c,d,k] of rules)assert.equal(classifyGuild([a,b,c,d]),k);
assert.equal(classifyGuild([NaN,0,0,0]),null);
const f=Math.fround;let seed=42;
for(let i=0;i<65536;i++){
 const diet=Array.from({length:4},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return f(seed/4294967296*1.5)});
 const [a,b,c,d]=diet,meat=f(c+d),expected=a>f(.85)&&meat<f(.35)?'herbivore':meat>f(.85)&&a<f(.35)?'carnivore':b>f(.75)?'scavenger':'omnivore';
 assert.equal(classifyGuild(diet),expected);
}
const shader=h.slice(h.indexOf('fn guildTint('),h.indexOf('// Render-only phenotypes'));
const stats=h.slice(h.indexOf('if(d.x>0.85 && meat<0.35)'),h.indexOf('if(d.x>0.85 && meat<0.35)')+300);
for(const [k,p] of Object.entries(guildPalette)){
 assert.equal('#'+p.rgb.map(v=>v.toString(16).padStart(2,'0')).join(''),p.color);
 assert.ok(shader.includes('vec3<f32>('+p.rgb.map(v=>v+'.0').join(',')+')/255.0'));
 assert.ok(h.includes('data-guild="'+k+'" style="--guild-ink:'+p.color+'"'));
}
for(const rule of ['d.x>0.85 && meat<0.35','meat>0.85 && d.x<0.35','d.y>0.75'])assert.ok(shader.includes(rule)&&stats.includes(rule));
assert.deepEqual(guildDistribution([{species:0,guild:'herbivore'},{species:0,guild:'carnivore'},{species:2,guild:null}])[0],{herbivore:1,carnivore:1,scavenger:0,omnivore:0,unknown:0});
const ids=['life-guilds','life-trends','life-runtime','life-populations','life-inspection','life-morphology','life-director','world-families','world-interventions','world-climate','world-terrain','world-ecology','world-performance','world-session'];
for(const id of ids)assert.equal(h.split('id="'+id+'"').length,2);
console.log('R158_CONTRACT '+JSON.stringify({classifications:65536+rules.length,paletteEntries:4,sections:ids.length,pass:true}));
