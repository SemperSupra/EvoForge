# Using EvoForge

Start at the launcher. Select a Mosaic experience or the experimental ALife arena.

## Evolve artwork

1. Choose an experience, subject and settings available in that experience.
2. Inspect generated candidates. Mark the ones you want to keep with the favorite star overlaid on the candidate's artwork: favorited candidates form the parent pool for the next generation and are saved to the Library. There is no separate pick or skip — candidates you do not favorite simply stay in the pool unmarked, and if nothing is favorited the next generation proceeds unpicked. Retired candidates are not active breeding candidates.
3. Use manual advancement or choose a pace. Pause and focus suspend advancement; pace does not change the evolution math.
4. Export recipes/images using the available controls. Keep the exact recipe and engine version to reproduce canonical output. Local browser storage is not a backup; export important recipes.

In the Craft Lab, candidates on the ravenna, andalusian and marine palettes animate within their generation: colors rotate along each palette's ordered cool-tone track while the artwork itself stays fixed, so a favorite also preserves the motion you saw. How far and how fast a candidate cycles, and whether it reverses or sweeps back and forth, are inherited traits — favoriting candidates whose motion you like breeds for motion in later generations. Other palettes do not cycle. Animation honors the operating system's reduced-motion setting: with reduced motion on, every candidate stays static.

The Reality Rings now carry one view-filter ring by default (saturation at least 40%), so the rings separate the current generation instead of collecting everyone at the eligible ring; remove it in the filter row if you prefer the unfiltered funnel. The population radar shows individual candidates by default, plots saturation around the circle (the widest-spread measure) and contrast as radius, and groups nearby points more tightly when grouping is selected. Every earlier choice remains available in the same controls — only the defaults changed.

The Hybrid Lab (Craft Lab, below the rings and radar) crosses two parents of different types — different subject, palette or construction technique — every way at once: block splice, both directional crosses (one parent gives the structure, the other the surface; swapping them gives the reciprocal animal), per-gene blend, three chimeras that partition the artwork itself (bands, quadrants, Voronoi cells), and two backcrosses that breed the directional child back toward one parent while keeping a chosen trait group from the other. All children come from the same pair under the same seeds, so the grid compares modes, not luck. Types that differ on all three axes are too distant to cross and the Lab says so instead of crossing them. A child can be made sterile (saved to the Library but never usable as a parent — the mule rule) or fertile, and hybrid vigor widens an F1 child's trait ranges and narrows an F2's. Saved hybrids found their own lineages in the Library; they never join the evolving population, and crossing never changes how the population itself evolves.

## Artificial life

Observe mode displays the simulation without interventions. Play mode allows validated changes. Pause before major adjustments and use reset to restart a seeded simulation. The Arena requires a qualified WebGPU adapter or the CPU/WASM–WebGL2 compatibility renderer. The actual backend and support diagnostics are shown by the application. A failure should provide a route back to the launcher. State is session-local; there is no promise of persistent simulation saves or exact cross-device trajectories.

The mobile start screen is a keyboard-accessible modal decision: start the reduced-load session or return to the launcher. It does not start WebGPU automatically after a reload. If neither backend is usable, the return route remains available. Compact Observe admits read-only observation even if Play was requested; the start screen reports that downgrade.

Population, generation, guild and energy readings display `--` until the first actual backend measurement. The API reports `telemetry.sampled: false` and null readings until then; configured founder counts remain available separately in `knobs.state.popCounts`. After sampling, `telemetry.sampled` is true and `telemetry.tick` identifies the measured tick. Reset invalidates the old readings. A stopped simulation may retain its last measured readings for diagnosis; check `phase` and `error` before treating them as current.

## Compatibility

Desktop Chromium is the initial qualification target. Other browser and device support depends on recorded native tests. A simulated mobile viewport does not establish physical mobile performance, memory or thermal behavior. Do not interpret experimental behavior as physical or biological validation.

## R157 evaluation controls and machine contract

This branch is an unqualified research candidate, not a published stable release. Camera navigation never changes the physical world. Guardian selects a bounded centered edge view and temporarily hides the Studio dock. Return to surface resets the view. Both tier renderers submit the sediment/rim and Guardian; visual acceptance is still required.

Studio Play provides an icon rail: navigate, place attraction beacon, spawn anchor, lightning, meteor, stop beacon, world settings. Aim collapses settings; click valid terrain, or press Escape to cancel targeting. Attraction is separate from thermal exposure. A successful beacon placement must report an active nonthermal beacon, not merely a coordinate update; Stop clears it. An invalid target remains uncommitted. Advanced configuration resides in separate expandable sections in the settings drawer. Compact Observe has no Play actions, physical tilt, or sloshing in this candidate.

Browser automation and agents can discover the admitted mode/profile, action availability and revision from `window.__ARENA_RPC__.getActionCapabilities()`; inspect the selected tool, last receipt, effective laser and peek state via `getActionState()`. The new narrow dispatcher shares the validated beacon operations with the UI. Existing validated `setWorldControls` and intervention methods remain available under their previous contracts.

```js
const arena = window.__ARENA_RPC__;
const capabilities = arena.getActionCapabilities();
if (capabilities.actions["beacon.place"].available) {
  const result = arena.dispatchWorldAction({
    action: "beacon.place", expectedRevision: capabilities.revision,
    scope: "all", x: 3, z: 0, strength: .55
  });
  if (!result.ok) console.warn(result.code, result.message);
  else console.log(result.revision, result.effective);
}
```

The narrow dispatcher requires the current revision for beacon placement and stop. Valid scopes are all, species (integer species index), or individual (living slot and birthTick). Position uses world-local X/Z units; footprints must clear the playable boundary. Positive strength is bounded by 1, thermal power is always zero in this dispatcher. Rejections include INVALID_COMMAND, UNSUPPORTED_ACTION, MODE_DENIED, NOT_READY, STALE_REVISION, INVALID_TARGET, REJECTED and NO_EFFECT. Camera commands camera.guardian and camera.home report VIEW_REQUESTED, not completion of a rendered frame. For actual submission, check the next getState().visual.submittedCamera revision. The schema does not yet provide event-level idempotency keys, complete typed intervention dispatch, or visible pixel evidence. Do not equate capability with actual human-visible result.

The exact qualification workflow builds the dual backend through the reviewed projection chain and tests it in real cloud browsers. Never claim physical iOS/Android, native VoiceOver, human translation, calibration, cross-platform bit-exact simulation, or live slosh from these tests.

## R158 creature colors and side panels

The four trophic guilds use a canonical color palette (herbivore #3fb950, carnivore #ff5533, scavenger #f0b429, omnivore #38bdf8). Guild is classified from each individual's current float32 genome diet; no permanent species-to-guild mapping. Accents (default) combine species appearance and dietary tint, with a pure guild head; Guilds colors the whole creature, Species removes guild tint, Environment displays environmental data with species coloring. Lighting, shading and inspection may modulate exact rendered pixels. The same guild palette is used in the legend, guild population trend and sampled per-species count chips. Color is redundant with text, not the only distinction. `getColorPresentation()` returns schema, mode, palette, classifier, sampled tick, counts and per-species distribution; `getWorldControls().roster` includes each creature's diet, guild, color and sample tick (initial snapshot is not a measured telemetry sample). `setColorMode('accents'|'species'|'guild'|'environment')` is presentation-only and available in Observe. No biological mutation or tick advancement is caused by changing color mode.

Side panels extend below the main toolbar and panel toggles to the bottom safe margin. Sections use native disclosure controls, independently open or closed. Collapse sections when a short screen or multiple large open sections causes accessible overflow; no inaccessible clipping. Compact Observe uses the color selector in its optional control dock, not the full Studio panels. `getPanelPresentation()` lists visible panels and section IDs; `setPanelSection(id,boolean)` updates a section. Changes are local to the current session.
