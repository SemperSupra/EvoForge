/**
 * Candidate-scoped editing of the actual Q16 genome. No implicit randomness.
 * A decoded parameter may be locked by the current session-wide engine config;
 * the UI must expose that condition rather than promising a visual effect.
 */
export const GENE_NAMES:Record<string,readonly string[]>={
  "mosaic@3.0.0":[
    "Design family","Palette","Tile size","Grout","Variance","Border",
    "Scale","Petal count","Phase","Ornament","Accent","Symmetry",
    "Warp","Bevel","Seed low","Seed high","Construction technique",
    "Material","Detail","Asymmetry","Subject count","Gold","Fragment","Light"
  ],
  "mosaic@2.0.0":[
    "Design family","Palette","Tile size","Grout","Variance","Border",
    "Scale","Symmetry","Phase","Accent","Detail","Density",
    "Warp","Bevel","Seed low","Seed high"
  ],
  "mosaic-motif@1.0.0":[
    "Technique","Material","Palette","Tile size","Detail","Grout",
    "Variance","Border","Scale","Offset","Seed low","Seed high",
    "Light","Background","Accent","Variant"
  ],
  "mosaic-emblem@1.0.0":[
    "Technique","Material","Tile size","Grout","Variance","Bevel",
    "Frame","Seed low","Seed high","Light","Detail","Fragment"
  ]
};
const locked:Record<string,Readonly<Record<number,string>>>={
  "mosaic@3.0.0":{0:"familyId",1:"paletteId",16:"techniqueId",17:"materialId"},
  "mosaic-motif@1.0.0":{0:"techniqueId",1:"materialId",2:"paletteId"},
  "mosaic-emblem@1.0.0":{0:"techniqueId",1:"materialId"}
};
export function geneName(engineId:string,version:string,index:number):string{
  return GENE_NAMES[engineId+"@"+version]?.[index]??`Gene ${index+1}`;
}
export function geneLockReason(
  engineId:string,version:string,index:number,config:Record<string,unknown>
):string|null{
  const key=locked[engineId+"@"+version]?.[index];
  if(!key)return null;
  const value=config[key];
  if(value===undefined||value===null||value==="evolved")return null;
  return `Session-wide ${key} overrides this gene's visible phenotype`;
}
export function editQ16Genome(
  original:Uint16Array,index:number,value:number,
  repair?: (g:Uint16Array)=>Uint16Array
):Uint16Array{
  if(!Number.isInteger(index)||index<0||index>=original.length)throw Error("Gene index out of bounds");
  if(!Number.isFinite(value)||!Number.isInteger(value)||value<0||value>65535)throw Error("Gene value must be an integer from 0 to 65535");
  const next=original.slice();next[index]=value;
  const repaired=repair?repair(next):next;
  if(!(repaired instanceof Uint16Array)||repaired.length!==original.length)throw Error("Invalid repaired genome");
  return repaired.slice();
}
export type DecodedDelta={name:string;before:string;after:string};
export function decodedDeltas(before:unknown,after:unknown):DecodedDelta[]{
  if(!before||!after||typeof before!=="object"||typeof after!=="object")return [];
  const a=before as Record<string,unknown>,b=after as Record<string,unknown>;
  return Object.keys(b).sort().filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]))
    .map(name=>({name,before:JSON.stringify(a[name])??"undefined",after:JSON.stringify(b[name])??"undefined"}));
}
