export const DUAL_BACKEND_BUILD = import.meta.env.VITE_ARENA_DUAL_BACKEND === "1";
export const EXPERIENCES = [
  {
    "id": "mosaic",
    "title": "Mosaic Atelier",
    "description": "Evolve mosaics through artistic motifs, construction techniques, materials, heraldic composition and favorite ancestry.",
    "status": "Browser-based CPU rendering · versioned recipes",
    "backends": ["cpu-canvas2d"],
    "actions": [
      {
        "label": "Craft Lab 3.0",
        "href": "./?experience=mosaic-craft"
      },
      {
        "label": "Motif & Heraldry Lab",
        "href": "./?experience=mosaic-motifs"
      },
      {
        "label": "Emblems & flags",
        "href": "./?experience=mosaic-emblems"
      },
      {
        "label": "Mosaic Atelier 2.0",
        "href": "./?experience=mosaic"
      },
      {
        "label": "Legacy Mosaic 1.0.0",
        "href": "./?experience=mosaic-legacy"
      }
    ]
  },
  {
    "id": "alife",
    "title": "ALife Creature Arena",
    "description": "Watch and influence evolving artificial creatures across seven configurable environments.",
    "status": DUAL_BACKEND_BUILD ? "Experimental · WebGPU or CPU/WASM–WebGL2 · not bit-exact replay" : "Experimental · WebGPU required · not bit-exact replay",
    "backends": DUAL_BACKEND_BUILD ? (["webgpu","cpu-wasm-webgl2"] as const) : (["webgpu"] as const),
    ...(!DUAL_BACKEND_BUILD ? {"plannedBackends": ["cpu-wasm-webgl2"] as const} : {}),
    "actions": [
      {
        "label": "Observe",
        "href": "./experiences/alife/index.html?mode=observe"
      },
      {
        "label": "Play",
        "href": "./experiences/alife/index.html?mode=play"
      }
    ]
  }
] as const;

export type ExperienceRoute = "launcher"|"mosaic"|"mosaic-legacy"|"mosaic-craft"|"mosaic-motifs"|"mosaic-emblems"|"golden";
export function resolveExperience(search:string,hash:string):ExperienceRoute {
 if(hash==="#golden")return "golden";
 const id=new URLSearchParams(search).get("experience");
 switch(id){case "mosaic":case "mosaic-legacy":case "mosaic-craft":case "mosaic-motifs":case "mosaic-emblems":return id;default:return "launcher";}
}
