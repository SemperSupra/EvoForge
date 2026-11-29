// R147 human-first terminology contract. Do not rename frozen engine ABI keys,
// serialized third-party formats or stable historical artifacts in place.
export const TERMS=Object.freeze({
 organism:{en:'organism',de:'Organismus',th:'สิ่งมีชีวิต',meaning:'Any simulated living biological individual, including animals and future individual plants'},
 fauna:{en:'animals',de:'Tiere',th:'สัตว์',meaning:'Animal organisms or animal populations; technical faunal category can appear in expert help'},
 flora:{en:'plants',de:'Pflanzen',th:'พืช',meaning:'Plant organisms; currently simulated Arena plant food is a RESOURCE FIELD, not individual plants'},
 species:{en:'species',de:'Art',th:'ชนิดพันธุ์',meaning:'Breeding population or species; not a single individual'},
 individual:{en:'individual',de:'Individuum',th:'ตัวเฉพาะ',meaning:'One identifiable organism with birth/life identity'},
 genotype:{en:'genotype',de:'Genotyp',th:'จีโนไทป์',meaning:'Heritable biological parameters, not a render-only mesh'},
 phenotype:{en:'appearance and behavior',de:'Aussehen und Verhalten',th:'รูปร่างและพฤติกรรม',meaning:'Traits expressed by the genotype in an environment, not guaranteed to be wholly heritable'},
 breeding:{en:'selective breeding',de:'gezielte Zucht',th:'การคัดเลือกพันธุ์',meaning:'Human preference-guided selection over generations, also called artificial selection'},
 wild:{en:'wild population',de:'Wildpopulation',th:'ประชากรในธรรมชาติ',meaning:'Population living without deliberate breeding or husbandry; not automatically descended from domesticated lines'},
 feral:{en:'feral population',de:'verwilderte Population',th:'ประชากรสัตว์เลี้ยงที่กลับไปอยู่ในธรรมชาติ',meaning:'Descendants of domesticated organisms that establish populations without human care; feralization is different from wild adaptation'},
 cannibalism:{en:'cannibalism',de:'Kannibalismus',th:'การกินกันเองในชนิดพันธุ์เดียวกัน',meaning:'Consumption of an organism of the same species; distinguish live predation and scavenging'},
 kin:{en:'kin',de:'Verwandte',th:'เครือญาติ',meaning:'Related organisms, distinct from membership in the same species or population'},
 creatureEvolver:{en:'Animal Evolver',de:'Tier-Evolver',th:'เครื่องมือวิวัฒนาการสัตว์',meaning:'Workspace for intentional animal genotype selection; technical historical Creature Evolver is a searchable alias'},
 plantEvolver:{en:'Plant Evolver',de:'Pflanzen-Evolver',th:'เครื่องมือวิวัฒนาการพืช',meaning:'Future workspace for heritable plant biology; not current flora-density options'},
 arena:{en:'Arena',de:'Arena',th:'สนามจำลอง',meaning:'Running simulation of organisms and ecological processes'},
 world:{en:'world',de:'Welt',th:'โลกจำลอง',meaning:'Versioned simulated habitat/environment/geometry package'},
 guardian:{en:'world guardian',de:'Weltenhüter',th:'ผู้พิทักษ์โลก',meaning:'Decorative world-turtle shown beneath arena, not a biological species or world engine'}
});
export const LEGACY_ALIASES=Object.freeze({
 creature:'organism',creatures:'fauna',critter:'fauna',critters:'fauna',fana:'fauna',
 flora:'flora',plant:'flora',plants:'flora',fauna:'fauna',
 'creature evolver':'creatureEvolver','critter evolver':'creatureEvolver',
 'flora evolver':'plantEvolver','plant evolver':'plantEvolver',
 'artificial selection':'breeding','selective breeding':'breeding',
 'feral':'feral'
});
export function normalizedTerm(raw){
 if(typeof raw!=='string'||raw.length>80)throw TypeError('Term');
 const v=raw.trim().toLowerCase();
 return Object.hasOwn(TERMS,v)?v:LEGACY_ALIASES[v]||null;
}
export function displayTerm(key,locale='en'){
 if(!Object.hasOwn(TERMS,key))throw Error('Unknown canonical concept');
 if(!['en','de','th'].includes(locale))throw Error('Unsupported locale');
 return TERMS[key][locale];
}
export function publicGlossary(){
 return {schema:'evoforge.terms.v1',source:'R147 reviewed semantic dictionary',
 status:'PROVISIONAL_TRANSLATIONS_HUMAN_REVIEW_REQUIRED',
 translations:['en','de','th'],
 concepts:Object.entries(TERMS).map(([id,x])=>({id,en:x.en,de:x.de,th:x.th,definition:x.meaning})),
 aliases:structuredClone(LEGACY_ALIASES),
 compatibilityPolicy:'Legacy code and API identifiers remain versioned/aliased; do not silently break serialized clients or provenance.'
 };
}
