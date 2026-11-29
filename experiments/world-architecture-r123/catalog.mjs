// Small, data-only manifest. Importing the catalog never imports a world/backend.
const common=['arena.v1','terrain.surface','medium.water-air','biology.legacy'];
const config=(id,title,notes)=>({id,title,kind:'configuration',evidence:'illustrative',status:'pilot',requires:common,models:['earth-basic'],cost:{fields:5,substeps:1},notes});
const planned=(id,title,requires,models,evidence,notes)=>({id,title,kind:'extension',status:'planned',requires,models,evidence,cost:null,notes});
export const worlds=Object.freeze([
 config('temperate','Temperate arena','Current-model analog; normalized knobs, not climate calibration.'),
 config('desert','Dry / desert analog','Low water and regrowth, elevated temperature; no dune transport.'),
 config('tropical','Tropical analog','Warm, wet, productive; no humidity or cloud solver.'),
 config('coastal','Shallow-water analog','More submersion and water drag; not high-pressure ocean.'),
 config('cold','Cold terrestrial analog','Low-temperature ecology; no ice or snow.'),
 planned('alpine','High-altitude mountains',['medium.pressure','climate.altitude','terrain.weathering'],['pressure','weathering'],'illustrative','Thin air, snow, UV, terrain and oxygen gradients.'),
 planned('arctic','Arctic / polar',['medium.ice','climate.seasonal','terrain.weathering'],['phase-change','climate'],'illustrative','Sea ice, freeze-thaw, seasonal darkness and meltwater.'),
 planned('deep-ocean','Deep ocean',['medium.pressure','medium.water-columns','biology.redox'],['strata','redox'],'illustrative','Hydrostatic pressure, darkness, oxygen and chemical gradients.'),
 planned('moon','Lunar surface',['medium.exosphere','radiation','terrain.regolith'],['vacuum','regolith'],'observed-environment','No ordinary rain or wind; no known native biology. Closed habitats require their own module.'),
 planned('mars','Mars',['medium.low-pressure','medium.co2','climate.dust','radiation'],['atmosphere','dust'],'observed-environment','Thin CO2-rich atmosphere; unknown native biology.'),
 planned('venus','Venus',['medium.high-pressure','medium.co2','chemistry.acid'],['atmosphere','chemistry'],'observed-environment','Very hot surface, high pressure; atmospheric habitats would be separate hypotheses.'),
 planned('europa','Europa subsurface ocean',['medium.ice','medium.water-columns','medium.pressure','biology.redox','radiation'],['strata','redox','ice'],'inferred-environment','Ice shell and inferred ocean; chemical energy scenarios, no confirmed life.'),
 planned('titan','Titan',['medium.hydrocarbon','medium.nitrogen-methane','chemistry.cryogenic'],['hydrocarbon','chemistry'],'observed-environment','Methane/ethane cycle and cold chemistry; speculative biology.'),
 planned('trappist-1e','TRAPPIST-1 e scenarios',['stellar.spectrum','medium.variable-atmosphere','radiation','biology.spectral'],['spectral','atmosphere'],'hypothetical-scenarios','Astronomical observations constrain scenarios; atmosphere, ocean and life unknown.')
].map(w=>Object.freeze({...w,requires:Object.freeze([...w.requires]),models:Object.freeze([...w.models]),cost:w.cost&&Object.freeze(w.cost)})));
