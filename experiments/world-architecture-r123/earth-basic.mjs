// Only knobs accepted by the frozen R119 legacy model.
const settings={
 temperate:{ambientTemp:22,waterLevel:-.15,waterVisc:.22,airWind:.30,floraRegrow:.52},
 desert:{ambientTemp:40,waterLevel:-1.15,waterVisc:.08,airWind:.65,floraRegrow:.12},
 tropical:{ambientTemp:30,waterLevel:.55,waterVisc:.25,airWind:.35,floraRegrow:1.10},
 coastal:{ambientTemp:19,waterLevel:1.4,waterVisc:.45,airWind:.10,floraRegrow:.65},
 cold:{ambientTemp:2,waterLevel:-.15,waterVisc:.32,airWind:.45,floraRegrow:.16}
};
export const id='earth-basic',version=1;
export function createWorld(id){if(!Object.hasOwn(settings,id))throw Error('Unsupported configuration');return {schema:1,id,kind:'legacy-knob-analog',knobs:{...settings[id]},limitations:['No pressure, gas chemistry, ice, radiation or climate solver.','Legacy ecology and fixed morphology; no physical-unit calibration.']};}
