import { decorateMosaicChrome } from "./chrome.mjs";
import type { Candidate, CandidateStatus, GenerationState, Pace, Playback, GASettingsSnapshot } from "../core/types";
import { paceProfile } from "../core/pace";
import { renderEvolutionLenses, renderCandidateRadar, readLensLayout, saveLensLayout, defaultLensFilters, type LensState } from "./evolution-lenses";
import { advanceDisplayedStage, nextStageTime, StageJournal, clampDwell, presentationComplete, type PresentationStage, type PresentationRecord } from "./lens-presentation";
import { WorkerPool } from "../workers/pool";
import type { RenderJob, MainMessage } from "../workers/protocol";
import { XorShift32, mixU32 } from "../core/prng";
import { randomGenome, advanceGeneration } from "../core/ga";
import { makeRecipe } from "../core/recipe";
import { putFavorite, listFavorites, deleteFavorite, getSetting, putSetting, importFavoritesBatch, type FavoriteRecord } from "../storage/db";
import { deriveSessionSeedFromFavorites } from "../core/session-seed";
import { canAutoAdvance, canManualNext, shouldShowReadyLatch, type AdvanceGate } from "../core/ux-gating";
import { parseRecipe, recipeGenomeU16 } from "../core/recipe";
import { getEngine } from "../engines/registry";
import {assertRenderRequest} from "../core/render-contract.mjs";
import { ATELIER_FAMILIES, ATELIER_PALETTES, atelierParents, initialAtelierGenome } from "../engines/mosaic/studio";
import { SYMBOLS, TECHNIQUES as EMBLEM_TECHNIQUES, MATERIALS as EMBLEM_MATERIALS, decode as decodeEmblem } from "../engines/mosaic/emblems.mjs";
import { CATALOG,HERALDRY_OPTIONS,TECHNIQUES as MOTIF_TECHNIQUES,MATERIALS as MOTIF_MATERIALS,PALETTES as MOTIF_PALETTES,decode as decodeMotif,noveltyKey as motifNoveltyKey } from "../engines/mosaic/motif-lab.mjs";
import { validateHeraldry } from "../engines/mosaic/motif-shapes.mjs";
import { SUBJECTS as CRAFT_FAMILIES,TECHNIQUES as CRAFT_TECHNIQUES,MATERIALS as CRAFT_MATERIALS,PALETTE_NAMES as CRAFT_PALETTES,mosaicNoveltyKey } from "../engines/mosaic/v3";
import { cycledLut, cycleOffset, phaseForIndex, redrawIndexed, type CycleAnim } from "./color-cycle";
import { craftTypeOf, craftTypeLabel, compatibility, spliceCross, directionalCross, blendCross, backcrossCross, chimeraPlan, compositeChimera, applyVigor, hybridStream, lineageIdFor, parentEligibility, hybridGenerationOf, type CraftType, type ChimeraPlan, type HybridProvenance } from "../engines/mosaic/hybrids";
import { u16ToBase64LE } from "../core/genome";

type EngineRef = { engineId: string; engineVersion: string };


const SEED_FAVORITE_IDS_KEY = "seedFavoriteIds";

export function App(engineVersion = "1.0.0", engineId = "mosaic"): HTMLElement {
  const engineRef: EngineRef = {engineId,engineVersion};
  const engine = getEngine(engineRef.engineId,engineRef.engineVersion);
  const emblem=engineId==="mosaic-emblem";
  const motif=engineId==="mosaic-motif";
  const craft=engineId==="mosaic"&&engineVersion==="3.0.0";
  const atelier=engineVersion==="2.0.0"||emblem||motif||craft;
  const familyNames=craft?CRAFT_FAMILIES:ATELIER_FAMILIES;
  const paletteNames=craft?CRAFT_PALETTES:ATELIER_PALETTES;
  const sameMotif=(c:Record<string,unknown>)=>{try{
    if(c.motifId!==engineConfig.motifId)return false;
    if(c.motifId!=="heraldry")return true;
    return JSON.stringify(validateHeraldry(c.heraldry as Record<string,unknown>|undefined))===JSON.stringify(validateHeraldry(engineConfig.heraldry as Record<string,unknown>|undefined));
  }catch{return false;}};
  const novelty=motif?((g:Uint16Array)=>motifNoveltyKey(g,engineConfig)):craft?((g:Uint16Array)=>mosaicNoveltyKey(g,engineConfig)):undefined;
  let engineConfig=engine.defaultConfig();
  const el = document.createElement("div");
  el.classList.add("mosaic-gallery");
  if(atelier)el.classList.add("atelier");

  let playback: Playback = "paused";
  let pace: Pace = atelier ? "slow" : "medium";
  let reviewSeconds=20;
  let interactionHeld=false,interactionRelease:number|null=null;
  let editingControl:HTMLElement|null=null;

  let sessionSeed = 123456789;
  let effectiveSessionSeed=sessionSeed;
  let sessionRequest=0;
  let generationIndex = 0;

  const settings: GASettingsSnapshot = {
    pickN: 4,
    mutationRate: atelier ? 0.22 : 0.08,
    crossoverRate: 0.7,
    newBloodRate: atelier ? 0.2 : 0.15,
    longevityMin: 3,
    longevityMax: 7
  };

  let generationId = 0;
  let renderIntentId = 0;
  let refineHold = false;
  let readyTimer: number | null = null;

  let gen: GenerationState = { generationId, renderIntentId, candidates: [] };
  const thumbMap = new Map<string, { w:number; h:number; rgba: Uint8ClampedArray; status: "gen"|"ready"|"err" }>();
  let focusCandidateId: string | null = null;
  let focusReturnEl: HTMLElement | null = null;
  let focusReturnKey: { lensFocus: string | null; candidateId: string; label: string } | null = null;
  let pendingFocusRestore: { lensFocus: string | null; candidateId: string; label: string } | null = null;
  let focusModalKey: string | null = null;
  let radarCandidateId: string | null = null;
  let focusRender: { candidateId: string; w:number; h:number; rgba: Uint8ClampedArray; status: "gen"|"ready"|"err" } | null = null;

  // R278 (EvoForge-private #36): color-cycling frames for Craft Lab
  // candidates whose palette carries an authored cycle track. A frame
  // is the candidate's indexed render (palette slot + brightness delta
  // per pixel, the static palette LUT, the track, the motion genes).
  // The animation loop recomposes a frame through a cycled LUT and
  // paints the live canvas directly — render() is never called per
  // frame, and candidates without a track (or with range 0) simply
  // never get a frame and stay static.
  type CycleFrame = { candidateId: string; slot: "thumb" | "focus"; index: Uint8Array; delta: Int16Array; lut: Uint8Array; track: readonly number[]; anim: CycleAnim; w: number; h: number; candIndex: number; rgba: Uint8ClampedArray; lastQuantum: number; tmp: HTMLCanvasElement | null };
  const cycleFrames = new Map<string, CycleFrame>();
  let cycleRaf: number | null = null;
  let cycleEpoch = 0;

  // R279 (#38): Hybrid Lab state (the panel builder lives with the
  // other render helpers below; state is declared here because
  // startNewSession renders before the App body reaches them).
  let hybridParentA = "", hybridParentB = "";
  let hybridSterile = false;
  let hybridVigor = true;
  let hybridCurrentChildren: HybridChild[] = [];
  const hybridRenders = new Map<string, { status: "gen" | "ready" | "err"; rgba?: Uint8ClampedArray; w: number; h: number }>();

  const compactLens=window.matchMedia("(max-width: 999px)");
  // R279 (EvoForge-private #36, diagnostic 8313088597): the default
  // lens state carries one metric filter ring (saturation >= 40%, see
  // DEFAULT_LENS_FILTER in evolution-lenses.ts) so ring membership is
  // informative in unattended flow, and the population radar defaults
  // to individual points instead of the single merged cluster glyph.
  // Both are defaults only — the filter row and the radar display
  // control still offer every alternative, including no filter ring.
  const lensState:LensState={ringsOpen:!compactLens.matches,radarOpen:!compactLens.matches,selected:null,filters:defaultLensFilters(),stage:0,pipelineMode:"walkthrough",radarDisplay:"individual",...readLensLayout()};
  if(compactLens.matches){lensState.ringsOpen=false;lensState.radarOpen=false;}
  let presentationKey="",presentationElapsed=0,presentationLast:number|null=null,presentationTimer:number|null=null,presentationStarted=false;
  let presentationRecords=new Map<string,PresentationRecord>(),presentationStages=new Map<string,PresentationStage>();
  type StageFrame={stages:Map<string,PresentationStage>;candidates:Candidate[];previews:typeof thumbMap;filters:LensState["filters"];elapsed:number};
  const journal=new StageJournal<StageFrame>();
  let historyDirection:-1|0|1=0,historyTimer:number|null=null;
  let timelineOptionsExpanded=false;
  const stageInterval=()=>clampDwell(lensState.stageMs??1100);
  const lensScroll=new Map<string,number>();
  let libraryOpen = false;
  let libraryItems: FavoriteRecord[] = [];
  // `null` means "all favorites" (default when unset). `[]` means "none".
  let seedFavoriteIds: string[] | null = null;
  let lastActionMsg: string | null = null;
  let lastActionTimer: number | null = null;
  // R266 (EvoForge-private #33): transient verdict toasts, modelled on the
  // ALife meteor chip — visible with panels closed, auto-dismissing,
  // aria-live polite. The gallery notice keeps the persistent record.
  let toasts: { id: number; msg: string }[] = [];
  let toastSeq = 0;
  // Genome keys of stored Library favorites (V-05 point-of-use state;
  // R271: the card star itself reads the candidate's favorite status —
  // this set only prevents duplicate Library records and feeds the
  // session-seed derivation).
  const favGenomeKeys = new Set<string>();
  const genomeKey = (g: Uint16Array) => Array.from(g, n => n.toString(16).padStart(4, "0")).join("");
  // Render-then-swap (V-03): the previous generation's ready thumbnails,
  // kept by candidate id (same-id re-renders) and by slot index (advance),
  // so a generation change never blanks the grid to bare grey boxes.
  let prevById = new Map<string, { rgba: Uint8ClampedArray; w: number; h: number }>();
  let prevByIndex: ({ rgba: Uint8ClampedArray; w: number; h: number } | null)[] = [];
  // Transport progress (S-A): the armed auto-advance deadline and the
  // lightweight DOM-only progress driver.
  let readyDeadline: number | null = null;
  let progressTimer: number | null = null;
  let sessionMoreOpen = false;

  let auxSeq = 0;
  let focusSeq=0;
  let activeFocusJob:string|null=null;
  let auxPool:WorkerPool|null=null;
  const auxPending = new Map<string, { resolve: (m: MainMessage) => void; reject: (e: Error) => void; timeoutId: number }>();

  let pool = new WorkerPool(workerCountFromPace(pace));
  pool.onMessage(onWorkerMessage);
  const replaceGalleryPool=()=>{pool.terminate();pool=new WorkerPool(workerCountFromPace(pace));pool.onMessage(onWorkerMessage);};

  // Preserve the live control during pointer gestures, native pickers and keyboard edits.
  const actionable=(t:EventTarget|null)=>t instanceof Element?t.closest<HTMLElement>("button,select,input,summary,canvas,[role=button],[role=separator]"):null;
  function holdInteraction(){if(interactionRelease!==null){clearTimeout(interactionRelease);interactionRelease=null;}interactionHeld=true;cancelReadyTimer();stopPresentationTimer();stopHistoryTimer();presentationLast=null;}
  function releaseInteraction(){if(interactionRelease!==null)clearTimeout(interactionRelease);interactionRelease=window.setTimeout(()=>{interactionRelease=null;interactionHeld=false;editingControl=null;render();},180);}
  el.addEventListener("pointerdown",e=>{const target=actionable(e.target);if(target){holdInteraction();if(target.matches("select,input:not([type=range])"))editingControl=target;}},true);
  window.addEventListener("pointerup",()=>{if(interactionHeld&&!editingControl)releaseInteraction();},true);
  window.addEventListener("pointercancel",()=>{if(interactionHeld)releaseInteraction();},true);
  el.addEventListener("focusin",e=>{const target=actionable(e.target);if(target?.matches("select,input:not([type=range])")){editingControl=target;holdInteraction();}},true);
  el.addEventListener("focusout",e=>{if(editingControl===e.target)releaseInteraction();},true);
  // A committed click/change can update synchronously, but never replace the control mid-gesture.
  function commitInteraction(){if(!interactionHeld)return;if(interactionRelease!==null){clearTimeout(interactionRelease);interactionRelease=null;}interactionHeld=false;editingControl=null;}
  el.addEventListener("click",e=>{const target=actionable(e.target);if(target?.matches("button,summary,canvas,[role=button]"))commitInteraction();},true);
  el.addEventListener("change",()=>commitInteraction(),true);
  el.addEventListener("keydown",e=>{const target=actionable(e.target);if(target){if(target.matches("[role=button]")&&(e.key==="Enter"||e.key===" ")){commitInteraction();return;}holdInteraction();if(target.matches("select,input:not([type=range])"))editingControl=target;else releaseInteraction();}},true);
  // R271 (EvoForge-private #34, Part 2): the design-options disclosure
  // starts CLOSED at every viewport — the workspace leads with the
  // candidates, and the header toggle opens the options. (Pre-r271 it
  // started open on desktop, stacking a full selects row — plus the
  // New Seed row — above the grid.)
  let designExpanded=false;
  compactLens.addEventListener("change",()=>{if(el.isConnected)render();});
  document.addEventListener("visibilitychange",()=>{if(!el.isConnected)return;presentationLast=null;stopPresentationTimer();stopHistoryTimer();cancelReadyTimer();render();});
  // First session seed is derived from favorites (if any). App() can't be async, so bootstrap.
  void startNewSession();

  function workerCountFromPace(p: Pace): number {
    const cores = navigator.hardwareConcurrency || 4;
    const cap = p === "ultra" ? 8 : p === "fast" ? 6 : p === "medium" ? 4 : 3;
    return Math.max(1, Math.min(cap, cores, matchMedia('(pointer: coarse) and (max-width: 900px)').matches ? 2 : 8));
  }

  // R271 (EvoForge-private #34) load-time migration. A legacy
  // selection record — genome keys under the mosaic-selection-v1 key,
  // the only cross-session candidate identity the product has — is
  // consumed where persisted state loads: stored picks become Library
  // favorites in this experience (the record the new model keeps);
  // stored skips become nothing, deleted with the verb. The key is
  // removed on first read, so the migration runs exactly once.
  function legacySelectionKey(): string {
    return /\/preview\//.test(location.pathname) ? "evoforge:preview:mosaic-selection-v1" : "evoforge:mosaic-selection-v1";
  }
  function genomeFromKey(key: string): Uint16Array | null {
    if (!/^(?:[0-9a-f]{4})+$/i.test(key)) return null;
    const out = new Uint16Array(key.length / 4);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(key.slice(i * 4, i * 4 + 4), 16);
    return out;
  }
  // R278: an engine that defines repair() (Craft Lab, whose genome
  // grew 24 -> 28 when the animation genes landed) normalizes stored
  // genomes through it, so Library favorites and legacy selection
  // records written by earlier builds keep working at the current
  // genome length. Engines without repair() pass genomes through
  // untouched, and a genome repair() cannot fix stays rejected by the
  // caller's exact-length check, as before.
  function normalizeGenome(eng: ReturnType<typeof getEngine>, g: Uint16Array): Uint16Array {
    if (g.length === eng.spec().genomeLength) return g;
    const repaired = eng.repair?.(g);
    return repaired && repaired.length === eng.spec().genomeLength ? repaired : g;
  }
  async function migrateLegacySelection(existing: FavoriteRecord[]): Promise<boolean> {
    let raw: string | null = null;
    try { raw = localStorage.getItem(legacySelectionKey()); } catch { return false; }
    if (!raw) return false;
    try { localStorage.removeItem(legacySelectionKey()); } catch { /* consumed regardless */ }
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch { return false; }
    // Scoped to the engine that stored it: a record naming a different
    // engine is not this session's selection (genome lengths collide
    // across engines, so the length check alone is not a scope check).
    if (typeof parsed?.engine === "string" && parsed.engine !== engineRef.engineId) return false;
    const picks: unknown[] = Array.isArray(parsed?.picked) ? parsed.picked : [];
    if (!picks.length) return false;
    const known = new Set<string>();
    for (const f of existing) { try { known.add(genomeKey(recipeGenomeU16(parseRecipe(f.recipeJson)))); } catch { /* invalid recipe */ } }
    let wrote = false;
    for (const key of picks) {
      if (typeof key !== "string" || known.has(key)) continue;
      const rawGenome = genomeFromKey(key);
      if (!rawGenome) continue;
      const genome = normalizeGenome(engine, rawGenome);
      if (genome.length !== engine.spec().genomeLength) continue;
      const prof = paceProfile(pace);
      const recipe = makeRecipe({
        engineId: engineRef.engineId,
        engineVersion: engineRef.engineVersion,
        genomeQ16: genome,
        engineConfig: { ...engineConfig },
        renderIntent: { kind: "full", width: 1920, height: 1080, lod: Math.max(2, prof.lod), format: "png" },
        provenance: { sessionSeed, generationIndex, gaSettings: settings, migratedFrom: "mosaic-selection-v1" }
      });
      await putFavorite({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), label: `${engine.spec().displayName} · migrated favorite`, tags: [], recipeJson: recipe });
      known.add(key);
      wrote = true;
    }
    return wrote;
  }

  async function startNewSession() {
    cancelReadyTimer();
    focusCandidateId = null;
    focusRender = null;

    const request=++sessionRequest;
    generationIndex = 0;
    prevById = new Map(); prevByIndex = [];
    refineHold = false;
    generationId++;
    renderIntentId = 0;
    gen={generationId,renderIntentId,candidates:[]};
    thumbMap.clear();
    cycleFrames.clear(); cycleEpoch = 0;
    activeFocusJob=null;
    replaceGalleryPool();
    render();

    let favs = await listFavorites();
    if (await migrateLegacySelection(favs)) favs = await listFavorites();
    const ids = await getSetting<any>(SEED_FAVORITE_IDS_KEY);
    if(request!==sessionRequest)return;
    seedFavoriteIds = Array.isArray(ids) ? ids.slice() : null;
    const selectedIds=seedFavoriteIds;
    const selected = selectedIds === null ? favs : favs.filter(f => selectedIds.includes(f.id));
    const compatible=atelier?selected.filter(f=>f.recipeJson?.engineId===engineId&&f.recipeJson?.engineVersion===engineVersion&&(!emblem||f.recipeJson?.engineConfig?.symbolId===engineConfig.symbolId)&&(!motif||sameMotif(f.recipeJson?.engineConfig??{}))):selected;
    libraryItems = favs.slice();
    favGenomeKeys.clear();
    for(const f of compatible){try{favGenomeKeys.add(genomeKey(normalizeGenome(engine,recipeGenomeU16(parseRecipe(f.recipeJson)))));}catch{/* invalid recipe */}}
    let parents:Uint16Array[]=[];
    if(emblem){
      const unique=new Map<string,Uint16Array>();
      for(const f of compatible){try{const recipe=parseRecipe(f.recipeJson),g=recipeGenomeU16(recipe);const p=decodeEmblem(g,recipe.engineConfig);g[0]=Math.floor((p.technique+.5)*65536/4);g[1]=Math.floor((p.material+.5)*65536/3);unique.set(Array.from(g,n=>n.toString(16).padStart(4,"0")).join(""),g);}catch{/* invalid recipe */}}
      parents=[...unique.keys()].sort().map(k=>unique.get(k)!);
    }else if(motif||craft){
      const unique=new Map<string,Uint16Array>();
      const q=(v:number,n:number)=>Math.floor((v+.5)*65536/n);
      for(const f of compatible){try{
        const recipe=parseRecipe(f.recipeJson),g=normalizeGenome(engine,recipeGenomeU16(recipe));
        if(g.length!==engine.spec().genomeLength)continue;
        if(motif){const d=decodeMotif(g,recipe.engineConfig);g[0]=q(d.technique,4);g[1]=q(d.material,3);g[2]=q(d.palette,6);}
        else{const d=engine.decode(g,recipe.engineConfig) as {family:number;palette:number;technique:number;material:number};g[0]=q(d.family,6);g[1]=q(d.palette,6);g[16]=q(d.technique,4);g[17]=q(d.material,3);}
        unique.set(Array.from(g,n=>n.toString(16).padStart(4,"0")).join(""),g);
      }catch{/* invalid recipe */}}
      parents=[...unique.keys()].sort().map(k=>unique.get(k)!);
    }else if(atelier)parents=atelierParents(compatible.map(f=>f.recipeJson));
    const seeded = deriveSessionSeedFromFavorites({ baseSeed: sessionSeed, favorites: compatible, settings });
    effectiveSessionSeed=seeded;
    gen = { generationId, renderIntentId, candidates: makeInitialPopulation(seeded, generationIndex, 16, engine.spec().genomeLength,parents) };
    thumbMap.clear();
    scheduleThumbs();
    render();
  }

  function makeInitialPopulation(seed: number, genIndex: number, popSize: number, genomeLen: number, parents: readonly Uint16Array[]): Candidate[] {
    const rng = new XorShift32(mixU32(seed>>>0, genIndex>>>0));
    const out: Candidate[] = [];
    for (let i = 0; i < popSize; i++) {
      const r = rng.fork(i);
      const inherited=Math.min(parents.length,Math.floor(popSize/2));
      let genomeQ16:Uint16Array;
      if(emblem||motif||craft){genomeQ16=i<inherited?parents[i].slice():randomGenome(r,genomeLen);if(i>=inherited)genomeQ16[craft?16:0]=Math.floor(((i-inherited)%4+.5)*65536/4);}
      else genomeQ16=atelier?initialAtelierGenome(r,i,parents,popSize):randomGenome(r,genomeLen);
      out.push({ id: `g${genIndex}-c${i}`, genomeQ16, status: "normal", age: 0, maxAge: 5 + (r.nextU32() % 4) });
    }
    return out;
  }

  function scheduleThumbs() {
    const prof = paceProfile(pace);
    const intent = { kind: "thumb" as const, width: prof.thumb.w, height: prof.thumb.h, lod: prof.lod };
    for (const c of gen.candidates) {
      const jobId = `${gen.generationId}:${gen.renderIntentId}:${c.id}`;
      if (!thumbMap.has(c.id)) {
        thumbMap.set(c.id, { w: intent.width, h: intent.height, rgba: new Uint8ClampedArray(intent.width*intent.height*4), status: "gen" });
      }
      const job: RenderJob = {
        type: "render",
        jobId,
        generationId: gen.generationId,
        renderIntentId: gen.renderIntentId,
        candidateId: c.id,
        slot: "thumb",
        engineId: engineRef.engineId,
        engineVersion: engineRef.engineVersion,
        genomeQ16: c.genomeQ16.slice(),
        engineConfig: { ...engineConfig },
        intent,
        indexed: craft || undefined
      };
      pool.post(job);
    }
  }

  function scheduleFocusRender(candidateId: string) {
    const c = gen.candidates.find(x => x.id === candidateId);
    if (!c) return;

    // Focus is an explicit user action: spend more work on a sharper render than a thumb.
    const prof = paceProfile(pace);
    const intent = { kind: "full" as const, width: 960, height: 540, lod: Math.max(2, prof.lod), format: "png" as const };

    const jobId = `${gen.generationId}:${gen.renderIntentId}:focus:${++focusSeq}:${c.id}`;
    activeFocusJob=jobId;
    focusRender = { candidateId: c.id, w: intent.width, h: intent.height, rgba: new Uint8ClampedArray(intent.width*intent.height*4), status: "gen" };

    const job: RenderJob = {
      type: "render",
      jobId,
      generationId: gen.generationId,
      renderIntentId: gen.renderIntentId,
      candidateId: c.id,
      slot: "focus",
      engineId: engineRef.engineId,
      engineVersion: engineRef.engineVersion,
      genomeQ16: c.genomeQ16.slice(),
      engineConfig: { ...engineConfig },
      intent,
      indexed: craft || undefined
    };
    pool.post(job);
  }

  function onWorkerMessage(msg: MainMessage) {
    const pending = auxPending.get(msg.jobId);
    if (pending) {
      auxPending.delete(msg.jobId);
      clearTimeout(pending.timeoutId);
      if (msg.type === "result") pending.resolve(msg);
      else pending.reject(new Error(msg.message));
      return;
    }

    if (msg.generationId !== gen.generationId) return;
    if (msg.renderIntentId !== gen.renderIntentId) return;

    if (msg.slot === "thumb") {
      if (msg.type === "result") { thumbMap.set(msg.candidateId, { w: msg.width, h: msg.height, rgba: msg.rgba, status: "ready" }); registerCycleFrame("thumb", msg); }
      else {
        cycleFrames.delete("thumb:" + msg.candidateId);
        const cur = thumbMap.get(msg.candidateId);
        if (cur) thumbMap.set(msg.candidateId, { ...cur, status: "err" });
      }
    } else if (msg.slot === "focus") {
      if (focusCandidateId !== msg.candidateId || activeFocusJob!==msg.jobId) return;
      if (!focusRender || focusRender.candidateId !== msg.candidateId) return;
      if (msg.type === "result") { focusRender = { candidateId: msg.candidateId, w: msg.width, h: msg.height, rgba: msg.rgba, status: "ready" }; registerCycleFrame("focus", msg); }
      else { cycleFrames.delete("focus:" + msg.candidateId); focusRender = { ...focusRender, status: "err" }; }
      if(updateFocusSurface())return;
    }
    if (refineHold && gen.candidates.length && gen.candidates.every(c => {
      const s = thumbMap.get(c.id)?.status;
      return s === "ready" || s === "err";
    })) refineHold = false;
    render();
  }

  function updateFocusSurface():boolean {
    const frame=el.querySelector<HTMLElement>(".focus-frame"),canvas=frame?.querySelector("canvas");
    if(!frame||!canvas||!focusCandidateId||!focusRender||focusRender.candidateId!==focusCandidateId)return false;
    const ctx=canvas.getContext("2d");if(!ctx)return false;
    const fallback=thumbMap.get(focusCandidateId),src=focusRender.status==="ready"?focusRender:fallback?.status==="ready"?fallback:null;
    if(src){const tmp=document.createElement("canvas");tmp.width=src.w;tmp.height=src.h;tmp.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(src.rgba),src.w,src.h),0,0);ctx.drawImage(tmp,0,0,canvas.width,canvas.height);}
    else{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle="white";ctx.fillText("render error",10,20);}
    const panel=renderCandidateRadar(src??undefined),old=frame.querySelector(".focus-radar");panel.classList.toggle("open",radarCandidateId===focusCandidateId);panel.setAttribute("aria-hidden",String(radarCandidateId!==focusCandidateId));old?.replaceWith(panel);return true;
  }

  // R278 (EvoForge-private #36): the color-cycling loop. A result with
  // an indexed payload becomes a cycle frame only when the candidate's
  // palette has an authored track and its range gene is non-zero;
  // everything else stays static. The loop is rAF-driven, paints live
  // canvases in place (never a full render()), stops when no frames
  // remain, and never starts under prefers-reduced-motion or while the
  // stage journal is reviewing recorded frames.
  function registerCycleFrame(slot: "thumb" | "focus", msg: Extract<MainMessage, { type: "result" }>) {
    const key = slot + ":" + msg.candidateId;
    const ix = msg.indexed;
    if (!ix || !ix.track || ix.anim.range <= 0) { cycleFrames.delete(key); return; }
    const candIndex = gen.candidates.findIndex(c => c.id === msg.candidateId);
    cycleFrames.set(key, { candidateId: msg.candidateId, slot, index: ix.index, delta: ix.delta, lut: ix.lut, track: ix.track, anim: ix.anim, w: msg.width, h: msg.height, candIndex: Math.max(0, candIndex), rgba: new Uint8ClampedArray(msg.width * msg.height * 4), lastQuantum: -1, tmp: null });
    ensureCycleLoop();
  }
  function cycleAllowed(): boolean {
    if (!cycleFrames.size || journal.reviewing) return false;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function ensureCycleLoop() {
    if (cycleRaf !== null || !cycleAllowed()) return;
    cycleRaf = requestAnimationFrame(cycleTick);
  }
  function cycleTick(now: number) {
    cycleRaf = null;
    if (!cycleAllowed()) { cycleEpoch = 0; return; }
    if (!cycleEpoch) cycleEpoch = now;
    const t = (now - cycleEpoch) / 1000;
    for (const f of cycleFrames.values()) drawCycleFrame(f, t);
    ensureCycleLoop();
  }
  function drawCycleFrame(f: CycleFrame, t: number) {
    // A focus frame whose candidate is no longer focused has no live
    // canvas; skip before the (comparatively expensive) recomposition.
    if (f.slot === "focus" && focusCandidateId !== f.candidateId) return;
    const offset = cycleOffset(f.anim, t, phaseForIndex(f.candIndex, f.track.length));
    // Quantized phase: a frame repaints only when its offset crosses a
    // 1/24-step (focus) or 1/16-step (thumb) boundary, so the redraw
    // rate follows the gene rate instead of the display refresh.
    const quantum = Math.round(offset * (f.slot === "focus" ? 24 : 16));
    if (quantum === f.lastQuantum) return;
    f.lastQuantum = quantum;
    redrawIndexed(f.rgba, f.index, f.delta, cycledLut(f.lut, f.track, offset));
    let canvas: HTMLCanvasElement | null = null;
    if (f.slot === "focus") {
      canvas = el.querySelector(".focus-frame canvas");
    } else {
      const card = [...el.querySelectorAll<HTMLElement>(".grid .card")].find(c => c.dataset.candidateId === f.candidateId);
      canvas = card?.querySelector("canvas") ?? null;
    }
    if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    if (!f.tmp) { f.tmp = document.createElement("canvas"); f.tmp.width = f.w; f.tmp.height = f.h; }
    const tctx = f.tmp.getContext("2d"); if (!tctx) return;
    tctx.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), f.w, f.h), 0, 0);
    ctx.drawImage(f.tmp, 0, 0, canvas.width, canvas.height);
  }

  // R279 (EvoForge-private #38): the Hybrid Lab — cross-breeding
  // experiment surface for the Craft Lab. Favorites made the parent
  // pool in r271; this panel is where two parents of DIFFERENT types
  // are crossed, in every mode, side by side on one fixed pair so the
  // modes can be judged rather than the luck of a seed. Hybrid
  // children found new lineages in the Library (provenance.hybrid);
  // they never enter the GA population, and the crosses themselves
  // run on private content-seeded streams (engines/mosaic/hybrids.ts)
  // — the shared GA stream and the recorded lineages are untouched.
  type HybridParent = { key: string; label: string; genome: Uint16Array; type: CraftType; sterile: boolean; hybridGen: number };
  type HybridChild = { key: string; mode: string; title: string; genome: Uint16Array; plan: ChimeraPlan | null; provenance: HybridProvenance; childType: CraftType };
  // (The hybrid state variables themselves are declared with the
  // other session state above: render() can run before this point of
  // the App body is reached, via startNewSession's first render.)

  function hybridRoster(): HybridParent[] {
    if (!craft) return [];
    const out: HybridParent[] = [];
    for (const c of gen.candidates) out.push({ key: "cand:" + c.id, label: c.id + " · " + captionFor(c), genome: c.genomeQ16, type: craftTypeOf(c.genomeQ16, engineConfig), sterile: false, hybridGen: 0 });
    for (const f of libraryItems) {
      try {
        const recipe = parseRecipe(f.recipeJson);
        if (recipe.engineId !== engineRef.engineId || recipe.engineVersion !== engineRef.engineVersion) continue;
        const genome = normalizeGenome(engine, recipeGenomeU16(recipe));
        if (genome.length !== engine.spec().genomeLength) continue;
        const eligibility = parentEligibility(recipe.provenance);
        out.push({ key: "lib:" + f.id, label: "Library · " + (f.label || f.id), genome, type: craftTypeOf(genome, engineConfig), sterile: !eligibility.eligible, hybridGen: hybridGenerationOf(recipe.provenance) });
      } catch { /* invalid recipe */ }
    }
    return out;
  }

  function hybridPair(roster: HybridParent[]): [HybridParent, HybridParent] | null {
    const byKey = new Map(roster.map(p => [p.key, p]));
    const a = byKey.get(hybridParentA), b = byKey.get(hybridParentB);
    if (a && b && a.key !== b.key) return [a, b];
    for (const x of roster) for (const y of roster) {
      if (x.key === y.key || x.sterile || y.sterile) continue;
      if (compatibility(x.type, y.type).allowed) { hybridParentA = x.key; hybridParentB = y.key; return [x, y]; }
    }
    return null;
  }

  function hybridChildrenFor(a: HybridParent, b: HybridParent): HybridChild[] {
    const pairSeed = (() => { let h = 27938; for (const ch of genomeKey(a.genome) + "|" + genomeKey(b.genome)) h = (Math.imul(h ^ ch.charCodeAt(0), 0x01000193)) >>> 0; return h; })();
    const gen = Math.max(a.hybridGen, b.hybridGen) + 1;
    const parents = [{ type: a.type, genomeKey: genomeKey(a.genome) }, { type: b.type, genomeKey: genomeKey(b.genome) }];
    const mk = (mode: string, title: string, genome: Uint16Array, childGen: number, lineageMode: string, extra?: Partial<HybridProvenance>, plan: ChimeraPlan | null = null): HybridChild => {
      const provenance: HybridProvenance = { mode, lineageId: lineageIdFor(parents[0].genomeKey, parents[1].genomeKey, lineageMode, pairSeed), generation: childGen, sterile: hybridSterile, vigor: hybridVigor, parents, ...extra };
      const finalGenome = applyVigor(genome, childGen, hybridVigor);
      return { key: [a.key, b.key, mode, title, "g" + childGen, hybridSterile ? "sterile" : "fertile", hybridVigor ? "vigor" : "plain"].join("|"), mode, title, genome: finalGenome, plan, provenance, childType: craftTypeOf(finalGenome, engineConfig) };
    };
    const f1 = directionalCross(a.genome, b.genome);
    const stream = (salt: string) => hybridStream(a.genome, b.genome, salt);
    return [
      mk("splice", "Block splice — liger", spliceCross(a.genome, b.genome), gen, "splice"),
      mk("directional", "Directional — A structure × B surface", f1, gen, "directional"),
      mk("directional", "Directional — B structure × A surface", directionalCross(b.genome, a.genome), gen, "directional-rev"),
      mk("blend", "Per-gene blend", blendCross(a.genome, b.genome, stream("blend")), gen, "blend"),
      mk("chimera", "Chimera — horizontal bands", f1, gen, "chimera-bands", { partition: "bands" }, chimeraPlan("bands", stream("chimera"))),
      mk("chimera", "Chimera — quadrants", f1, gen, "chimera-quadrants", { partition: "quadrants" }, chimeraPlan("quadrants", stream("chimera"))),
      mk("chimera", "Chimera — Voronoi cells", f1, gen, "chimera-voronoi", { partition: "voronoi" }, chimeraPlan("voronoi", stream("chimera:voronoi"))),
      mk("backcross", "Backcross → A · keeps B surface", backcrossCross(f1, a.genome, "surface"), gen + 1, "directional", { keptGroup: "surface" }),
      mk("backcross", "Backcross → B · keeps A structure", backcrossCross(f1, b.genome, "structure"), gen + 1, "directional", { keptGroup: "structure" }),
    ];
  }

  function paintHybridCanvases() {
    for (const canvas of el.querySelectorAll<HTMLCanvasElement>("canvas[data-hybrid-child]")) {
      const entry = hybridRenders.get(canvas.dataset.hybridChild || "");
      if (!entry || entry.status !== "ready" || !entry.rgba) continue;
      const ctx = canvas.getContext("2d"); if (!ctx) continue;
      const tmp = document.createElement("canvas"); tmp.width = entry.w; tmp.height = entry.h;
      tmp.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(entry.rgba), entry.w, entry.h), 0, 0);
      ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
    }
  }

  function ensureHybridRenders(children: HybridChild[], a: HybridParent, b: HybridParent) {
    const intent = { kind: "thumb" as const, width: 384, height: 216, lod: 2 };
    for (const child of children) {
      if (hybridRenders.has(child.key)) continue;
      hybridRenders.set(child.key, { status: "gen", w: intent.width, h: intent.height });
      void (async () => {
        try {
          if (child.plan) {
            const [ra, rb] = await Promise.all([
              renderAuxRGBA({ engineId: engineRef.engineId, engineVersion: engineRef.engineVersion, genomeQ16: a.genome, engineConfig: { ...engineConfig }, intent }),
              renderAuxRGBA({ engineId: engineRef.engineId, engineVersion: engineRef.engineVersion, genomeQ16: b.genome, engineConfig: { ...engineConfig }, intent })
            ]);
            hybridRenders.set(child.key, { status: "ready", rgba: compositeChimera(ra.rgba, rb.rgba, intent.width, intent.height, child.plan), w: intent.width, h: intent.height });
          } else {
            const r = await renderAuxRGBA({ engineId: engineRef.engineId, engineVersion: engineRef.engineVersion, genomeQ16: child.genome, engineConfig: { ...engineConfig }, intent });
            hybridRenders.set(child.key, { status: "ready", rgba: r.rgba, w: r.width, h: r.height });
          }
        } catch { hybridRenders.set(child.key, { status: "err", w: intent.width, h: intent.height }); }
        paintHybridCanvases();
      })();
    }
  }

  async function saveHybridChild(child: HybridChild, a: HybridParent, b: HybridParent) {
    const prof = paceProfile(pace);
    const recipe = makeRecipe({
      engineId: engineRef.engineId,
      engineVersion: engineRef.engineVersion,
      genomeQ16: child.genome,
      engineConfig: { ...engineConfig },
      renderIntent: { kind: "full", width: 1920, height: 1080, lod: Math.max(2, prof.lod), format: "png" },
      provenance: {
        sessionSeed, effectiveSessionSeed, generationIndex, gaSettings: settings,
        hybrid: child.provenance,
        ...(child.plan ? { chimera: { partition: child.plan.partition, sites: child.plan.sites, parentGenomes: [u16ToBase64LE(a.genome), u16ToBase64LE(b.genome)] } } : {})
      }
    });
    const rec: FavoriteRecord = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), label: "Hybrid · " + child.title, tags: ["hybrid", child.provenance.mode, CRAFT_PALETTES[child.childType.palette]], recipeJson: recipe };
    await putFavorite(rec);
    favGenomeKeys.add(genomeKey(child.genome));
    libraryItems = [...libraryItems, rec];
    setLastAction(child.provenance.sterile ? "Hybrid saved to Library (sterile — Library only)" : "Hybrid saved to Library");
    showToast(child.provenance.sterile ? "Saved — sterile hybrid, Library only" : "Hybrid saved to Library");
    render();
  }

  function renderHybridLab(): HTMLElement {
    const section = document.createElement("section");
    section.className = "hybrid-lab";
    section.setAttribute("aria-label", "Hybrid Lab — cross-breeding experiment");
    const heading = document.createElement("h2");
    heading.textContent = "Hybrid Lab";
    // Owner design direction (2027-01-02 19:08): visual-first,
    // tooltip-over-text for NEW UI — the explanation rides in the
    // heading's tooltip instead of a text block eating screen space.
    heading.title = "Two parents of different types, crossed every way at once — the same pair and the same per-mode seeds under each child, so you judge the modes, not the luck. Children found new lineages in the Library; they never join the evolving population.";
    const sub = document.createElement("span"); sub.className = "small"; sub.textContent = " cross-breeding experiment · EvoForge-private #38";
    heading.appendChild(sub);
    section.appendChild(heading);
    const roster = hybridRoster();
    const controls = document.createElement("div"); controls.className = "hybrid-controls";
    const parentSelect = (which: "a" | "b", current: string) => {
      const label = document.createElement("label");
      label.append(document.createTextNode(which === "a" ? "Parent A " : "Parent B "));
      const sel = document.createElement("select");
      sel.setAttribute("aria-label", which === "a" ? "Hybrid parent A" : "Hybrid parent B");
      sel.dataset.hybridParent = which;
      for (const p of roster) {
        const o = document.createElement("option");
        o.value = p.key;
        o.textContent = p.label + " — " + craftTypeLabel(p.type) + (p.sterile ? " · sterile (Library only)" : "");
        o.disabled = p.sterile;
        sel.appendChild(o);
      }
      sel.value = current;
      sel.title = "Parents come from the current generation and the Library. Sterile hybrids are listed disabled — they can never be parents (the mule rule).";
      sel.onchange = () => { if (which === "a") hybridParentA = sel.value; else hybridParentB = sel.value; render(); };
      label.appendChild(sel);
      return label;
    };
    const pair = hybridPair(roster);
    controls.append(parentSelect("a", pair?.[0].key ?? ""), parentSelect("b", pair?.[1].key ?? ""));
    const fertLabel = document.createElement("label");
    fertLabel.append(document.createTextNode("Fertility "));
    const fert = document.createElement("select");
    fert.setAttribute("aria-label", "Hybrid fertility");
    fert.dataset.hybridFertility = "";
    for (const [v, t] of [["fertile", "Fertile — may parent"], ["sterile", "Sterile — Library only (mule rule)"]] as const) { const o = document.createElement("option"); o.value = v; o.textContent = t; fert.appendChild(o); }
    fert.value = hybridSterile ? "sterile" : "fertile";
    fert.title = "Fertile children may be selected as parents later. Sterile children are saved to the Library but can never parent — the mule rule.";
    fert.onchange = () => { hybridSterile = fert.value === "sterile"; render(); };
    fertLabel.appendChild(fert);
    controls.appendChild(fertLabel);
    const vigorLabel = document.createElement("label");
    vigorLabel.title = "Hybrid vigor: an F1 child's continuous trait ranges expand (heterosis); an F2 child's narrow. Categorical traits never move.";
    const vigorBox = document.createElement("input");
    vigorBox.type = "checkbox"; vigorBox.checked = hybridVigor; vigorBox.dataset.hybridVigor = "";
    vigorBox.setAttribute("aria-label", "Hybrid vigor");
    vigorBox.onchange = () => { hybridVigor = vigorBox.checked; render(); };
    vigorLabel.append(vigorBox, document.createTextNode(" Hybrid vigor"));
    controls.appendChild(vigorLabel);
    // Owner design direction (2027-01-02 19:08): control clusters
    // for the generative surfaces follow the video-tool pattern —
    // bottom, centered. The cluster is appended AFTER the comparison
    // grid (or the refusal note) at the end of this builder.
    if (!pair) {
      const note = document.createElement("p"); note.className = "hybrid-refusal";
      note.textContent = "No compatible different-type pair is available yet — favorite or evolve candidates of two different types (subject, palette or technique), or save hybrids to the Library first.";
      section.appendChild(note);
      hybridCurrentChildren = [];
      section.appendChild(controls);
      return section;
    }
    const [a, b] = pair;
    const compat = compatibility(a.type, b.type);
    const info = document.createElement("p"); info.className = "small hybrid-pair-info";
    info.textContent = "A: " + craftTypeLabel(a.type) + " · B: " + craftTypeLabel(b.type) + " · type distance " + compat.distance + " (" + compat.klass + "). " + compat.reason;
    section.appendChild(info);
    if (!compat.allowed) {
      const refusal = document.createElement("p"); refusal.className = "hybrid-refusal"; refusal.dataset.hybridRefusal = "";
      refusal.textContent = compat.reason;
      section.appendChild(refusal);
      hybridCurrentChildren = [];
      section.appendChild(controls);
      return section;
    }
    const children = hybridChildrenFor(a, b);
    hybridCurrentChildren = children;
    ensureHybridRenders(children, a, b);
    const grid = document.createElement("div"); grid.className = "hybrid-children";
    for (const child of children) {
      const card = document.createElement("div"); card.className = "hybrid-card";
      const canvas = document.createElement("canvas");
      canvas.width = 384; canvas.height = 216; canvas.style.width = "100%";
      canvas.dataset.hybridChild = child.key;
      canvas.setAttribute("aria-label", "Hybrid child: " + child.title);
      const entry = hybridRenders.get(child.key);
      if (!entry || entry.status === "gen") { const ctx = canvas.getContext("2d"); if (ctx) { ctx.fillStyle = "rgba(127,127,127,0.18)"; ctx.fillRect(0, 0, canvas.width, canvas.height); } }
      if (entry?.status === "err") { const ctx = canvas.getContext("2d"); if (ctx) { ctx.fillStyle = "white"; ctx.fillText("render error", 10, 20); } }
      card.appendChild(canvas);
      const title = document.createElement("div"); title.className = "hybrid-card-title"; title.textContent = child.title;
      card.appendChild(title);
      const meta = document.createElement("div"); meta.className = "small";
      meta.textContent = craftTypeLabel(child.childType) + " · " + (child.provenance.generation === 1 ? "F1" : "F" + child.provenance.generation) + " · lineage " + child.provenance.lineageId + " · " + (child.provenance.sterile ? "sterile" : "fertile");
      card.appendChild(meta);
      const save = document.createElement("button"); save.type = "button"; save.textContent = "Save to Library";
      save.dataset.hybridSave = child.key;
      save.onclick = () => { const c = hybridCurrentChildren.find(x => x.key === child.key); if (c) void saveHybridChild(c, a, b); };
      card.appendChild(save);
      grid.appendChild(card);
    }
    section.appendChild(grid);
    section.appendChild(controls);
    paintHybridCanvases();
    return section;
  }

  function favoriteCount(): number { return gen.candidates.filter(c => c.status === "favorite").length; }
  function actualReady():boolean {return gen.candidates.length>0&&gen.candidates.every(c=>thumbMap.get(c.id)?.status==="ready");}
  function activePresentation():boolean{return lensState.pipelineMode!=="live"&&presentationStarted;}
  function stopPresentationTimer(){if(presentationTimer!==null){clearTimeout(presentationTimer);presentationTimer=null;}}
  function syncPresentation():boolean{
    const key=gen.generationId+":"+gen.renderIntentId+":"+(lensState.pipelineMode??"walkthrough");
    if(presentationKey!==key){presentationKey=key;presentationElapsed=0;presentationLast=null;presentationStarted=false;presentationRecords.clear();presentationStages.clear();stopPresentationTimer();stopHistoryTimer();historyDirection=0;journal.clear();}
    if(lensState.pipelineMode==="live"){presentationLast=null;return false;}
    if(playback==="playing")presentationStarted=true;
    const now=performance.now(),running=presentationStarted&&currentGate()==="open"&&!document.hidden;
    if(running&&presentationLast!==null)presentationElapsed+=Math.max(0,Math.min(250,now-presentationLast));
    presentationLast=running?now:null;
    let changed=false;
    for(const [index,c] of gen.candidates.entries()){
      const ready=thumbMap.get(c.id)?.status==="ready";
      if(ready&&!presentationRecords.has(c.id))presentationRecords.set(c.id,{readyAt:presentationElapsed});
      const old=presentationStages.get(c.id)??0;
      const next=advanceDisplayedStage(ready,presentationRecords.get(c.id),presentationElapsed,index,stageInterval(),old);
      presentationStages.set(c.id,next);changed||=next!==old;
    }
    if(activePresentation()&&gen.candidates.length){
      // Store only immutable references to the real receipt objects, not copied pixel buffers.
      const signature=JSON.stringify([gen.candidates.map(c=>[c.id,c.status,presentationStages.get(c.id),thumbMap.get(c.id)?.status==="err"]),lensState.filters]);
      journal.append(signature,{stages:new Map(presentationStages),candidates:gen.candidates.map(c=>({...c})),previews:new Map(thumbMap),filters:lensState.filters.map(f=>({...f})),elapsed:presentationElapsed});
    }
    return changed;
  }
  function stopHistoryTimer(){if(historyTimer!==null){clearTimeout(historyTimer);historyTimer=null;}}
  function prepareHistory(){
    if(lensState.pipelineMode==="live"){lensState.pipelineMode="walkthrough";saveLensLayout(lensState);}
    playback="paused";cancelReadyTimer();stopPresentationTimer();presentationLast=null;
    syncPresentation();presentationStarted=true;syncPresentation();
    if(!journal.reviewing&&journal.length)journal.seek(journal.index);
  }
  function nextRecordedOrAvailable():boolean{
    if(!journal.atEnd){journal.step(1);return true;}
    const times=gen.candidates.map((c,index)=>nextStageTime(thumbMap.get(c.id)?.status==="ready",presentationRecords.get(c.id),index,stageInterval(),presentationStages.get(c.id)??0)).filter((v):v is number=>v!==null);
    if(!times.length)return false;
    presentationElapsed=Math.max(presentationElapsed,Math.min(...times));presentationLast=null;
    const changed=syncPresentation();journal.seek(journal.length-1);return changed;
  }
  function armHistoryTimer(){
    if(historyTimer!==null||!historyDirection||!journal.reviewing||interactionHeld||document.hidden||focusCandidateId!==null||libraryOpen)return;
    historyTimer=window.setTimeout(()=>{
      historyTimer=null;if(!el.isConnected)return;
      if(historyDirection===-1){if(journal.index>0)journal.step(-1);if(journal.index===0)historyDirection=0;}
      else if(historyDirection===1&&!nextRecordedOrAvailable())historyDirection=0;
      render();
    },stageInterval());
  }
  function timelineAction(command:"first"|"prev"|"next"|"reverse"|"forward"|"pause"|"live",seek?:number){
    stopHistoryTimer();historyDirection=0;
    if(command==="live"){journal.live();render();return;}
    if(!gen.candidates.length)return;
    prepareHistory();
    if(seek!==undefined)journal.seek(seek);
    else if(command==="first")journal.seek(0);
    else if(command==="prev")journal.step(-1);
    else if(command==="next")nextRecordedOrAvailable();
    else if(command==="reverse"){if(journal.index>0)historyDirection=-1;}
    else if(command==="forward"){historyDirection=1;}
    render();
  }
  function renderTimeline(){
    const section=document.createElement("section");section.className="stage-transport";
    section.setAttribute("aria-label","Reality Rings and radar timeline");
    section.dataset.history=String(journal.reviewing);section.dataset.frame=String(journal.index);section.dataset.frames=String(journal.length);section.dataset.direction=String(historyDirection);
    const heading=document.createElement("div");heading.className="stage-transport-heading";heading.textContent=journal.reviewing?"Timeline · frame "+(journal.index+1)+" / "+journal.length+" · evolution paused":"Stage timeline · "+(journal.length?journal.length+" recorded states":"ready to record");
    const buttons=document.createElement("div");buttons.className="stage-transport-buttons";
    const add=(glyph:string,label:string,command:Parameters<typeof timelineAction>[0],disabled=false)=>{const b=document.createElement("button");b.type="button";b.textContent=glyph;b.title=label;b.setAttribute("aria-label",label);b.dataset.lensFocus="timeline-"+command;b.disabled=disabled;b.onclick=()=>timelineAction(command);buttons.append(b);return b;};
    const empty=!gen.candidates.length;
    add("⏮","Rewind stage timeline","first",empty);
    add("◀","Play stages backward","reverse",empty||journal.length<2||journal.index===0);
    add("‹","Previous stage frame","prev",empty||journal.length<2||journal.index===0);
    add("Ⅱ","Pause stage replay","pause",empty||!historyDirection);
    add("›","Next stage frame","next",empty);
    add("▶","Play stages forward","forward",empty);
    add("Live","Return to live stages","live",!journal.reviewing);
    const scrub=document.createElement("input");scrub.type="range";scrub.min="0";scrub.max=String(Math.max(0,journal.length-1));scrub.step="1";scrub.value=String(journal.index);scrub.disabled=journal.length<2;scrub.setAttribute("aria-label","Stage history position");scrub.setAttribute("aria-valuetext","Frame "+(journal.index+1)+" of "+journal.length);scrub.dataset.lensFocus="timeline-scrub";
    scrub.oninput=()=>{scrub.setAttribute("aria-valuetext","Frame "+(Number(scrub.value)+1)+" of "+journal.length);heading.textContent="Timeline · frame "+(Number(scrub.value)+1)+" / "+journal.length;};
    scrub.onchange=()=>{const pos=Number(scrub.value);commitInteraction();timelineAction("pause",pos);};
    const rate=document.createElement("label");rate.className="stage-interval";rate.title="Stage interval — time between recorded stage frames during stage-timeline replay; it does not change the generation review speed";const label=document.createElement("span");label.textContent="Stage interval";const range=document.createElement("input");range.type="range";range.min="250";range.max="10000";range.step="50";range.value=String(stageInterval());range.setAttribute("aria-label","Stage interval");range.title="Stage interval — replay frame timing only; generations advance at the review speed";range.dataset.lensFocus="timeline-interval";
    const output=document.createElement("output");const show=()=>{output.textContent=(stageInterval()/1000).toFixed(2)+" s";range.setAttribute("aria-valuetext",output.textContent+" per stage");};show();
    range.oninput=()=>{lensState.stageMs=clampDwell(Number(range.value));show();stopHistoryTimer();};
    range.onchange=()=>{saveLensLayout(lensState);commitInteraction();render();};rate.append(label,range,output);
    section.dataset.options=String(timelineOptionsExpanded);
    const options=document.createElement("button");options.type="button";options.className="stage-options-toggle";options.textContent=timelineOptionsExpanded?"Less":"Stage options";options.setAttribute("aria-label","Stage timing and position options");options.setAttribute("aria-expanded",String(timelineOptionsExpanded));options.dataset.lensFocus="stage-options";
    options.onclick=()=>{timelineOptionsExpanded=!timelineOptionsExpanded;render();};
    section.append(heading,options,buttons,scrub,rate);
    return section;
  }
  function armPresentationTimer(){
    if(presentationTimer!==null||!activePresentation()||currentGate()!=="open"||document.hidden)return;
    if(!gen.candidates.some(c=>thumbMap.get(c.id)?.status==="ready"&&presentationStages.get(c.id)!==2))return;
    presentationTimer=window.setTimeout(()=>{presentationTimer=null;if(!el.isConnected)return;if(syncPresentation())render();else armPresentationTimer();},100);
  }
  function readyToAdvance(): boolean { return actualReady()&&(!activePresentation()||presentationComplete(gen.candidates.map(c=>c.id),presentationStages)); }

  function cancelReadyTimer() { if (readyTimer !== null) { clearTimeout(readyTimer); readyTimer = null; } readyDeadline = null; }

  function setLastAction(msg: string) {
    lastActionMsg = msg;
    // Async actions must acknowledge completion without waiting for another
    // gallery render or replacing the control the user is interacting with.
    const notice = el.querySelector(".gallery-notice");
    if (notice) notice.textContent = msg;
    if (lastActionTimer !== null) clearTimeout(lastActionTimer);
    lastActionTimer = window.setTimeout(() => {
      lastActionTimer = null;
      lastActionMsg = null;
      const notice = el.querySelector(".gallery-notice");
      if (notice) notice.textContent = "";
    }, 1500);
  }

  function toastNode(id: number, msg: string): HTMLElement {
    const t = document.createElement("div");
    t.className = "toast";
    t.dataset.toastId = String(id);
    t.setAttribute("role", "status");
    t.textContent = msg;
    t.title = "Dismiss";
    t.onclick = () => { toasts = toasts.filter(x => x.id !== id); t.remove(); };
    return t;
  }

  function showToast(msg: string) {
    const id = ++toastSeq;
    toasts.push({ id, msg });
    if (toasts.length > 3) toasts.splice(0, toasts.length - 3);
    const stack = el.querySelector(".toast-stack");
    if (stack) {
      for (const child of [...stack.children]) if (!toasts.some(t => String(t.id) === (child as HTMLElement).dataset.toastId)) child.remove();
      stack.appendChild(toastNode(id, msg));
    }
    window.setTimeout(() => {
      toasts = toasts.filter(t => t.id !== id);
      el.querySelector(`[data-toast-id="${id}"]`)?.remove();
    }, 4500);
  }

  function snapshotThumbs() {
    prevById = new Map();
    for (const [id, e] of thumbMap) if (e.status === "ready") prevById.set(id, { rgba: e.rgba, w: e.w, h: e.h });
    prevByIndex = gen.candidates.map(c => {
      const e = thumbMap.get(c.id);
      return e && e.status === "ready" ? { rgba: e.rgba, w: e.w, h: e.h } : null;
    });
  }

  function captionFor(c: Candidate): string {
    if (motif) { const d = decodeMotif(c.genomeQ16, engineConfig); return d.title + " · " + MOTIF_TECHNIQUES[d.technique] + " · " + MOTIF_MATERIALS[d.material]; }
    if (craft) { const d = engine.decode(c.genomeQ16, engineConfig) as { family: number; palette: number; technique: number; material: number }; return CRAFT_FAMILIES[d.family] + " · " + CRAFT_TECHNIQUES[d.technique] + " · " + CRAFT_MATERIALS[d.material]; }
    if (emblem) { const d = decodeEmblem(c.genomeQ16, engineConfig); return d.title + " · " + EMBLEM_TECHNIQUES[d.technique] + " · " + EMBLEM_MATERIALS[d.material]; }
    if (atelier) { const d = engine.decode(c.genomeQ16, engineConfig) as { family: number; paletteId: string }; return ATELIER_FAMILIES[d.family] + " · " + d.paletteId; }
    // Legacy (V-07): captions like the other variants — generation +
    // state; generation 0 is the random seed generation.
    const state = c.status === "favorite" ? "Favorited" : c.status === "retired" ? "Retired" : "In play";
    return (generationIndex === 0 ? "Generation 0 · random seed generation" : "Generation " + generationIndex) + " · " + state;
  }

  function downloadBlob(filename: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadJson(filename: string, obj: any) {
    const text = JSON.stringify(obj, null, 2) + "\n";
    downloadBlob(filename, new Blob([text], { type: "application/json" }));
  }

  async function readJsonFile(file: File): Promise<any> {
    if(file.size>8*1024*1024)throw Error("Library import exceeds 8 MiB");
    const txt = await file.text();
    return JSON.parse(txt);
  }

  async function renderAuxRGBA(args: {
    engineId: string;
    engineVersion: string;
    genomeQ16: Uint16Array;
    engineConfig: Record<string, unknown>;
    intent: { kind: "thumb" | "full"; width: number; height: number; lod: number; format?: "png" | "webp" };
  }): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
    const jobId = `aux:${++auxSeq}`;
    const timeoutId = window.setTimeout(() => {
      const p = auxPending.get(jobId);
      if (!p) return;
      auxPending.delete(jobId);
      p.reject(new Error("Aux render timed out"));
    }, 60_000);

    const p = new Promise<MainMessage>((resolve, reject) => auxPending.set(jobId, { resolve, reject, timeoutId }));

    const job: RenderJob = {
      type: "render",
      jobId,
      generationId: -1,
      renderIntentId: -1,
      candidateId: jobId,
      slot: "aux",
      engineId: args.engineId,
      engineVersion: args.engineVersion,
      genomeQ16: args.genomeQ16.slice(),
      engineConfig: structuredClone(args.engineConfig),
      intent: { ...args.intent, format: (args.intent.kind === "full" ? (args.intent.format ?? "png") : undefined) } as any
    };
    if(!auxPool){auxPool=new WorkerPool(1);auxPool.onMessage(onWorkerMessage);}
    auxPool.post(job);

    const msg = await p;
    if (msg.type !== "result") throw new Error("Aux render failed");
    return { rgba: msg.rgba, width: msg.width, height: msg.height };
  }

  function currentGate(): AdvanceGate {
    if (journal.reviewing || focusCandidateId !== null || libraryOpen || interactionHeld || document.hidden) return "focus_open";
    if (playback === "paused") return "paused";
    if (refineHold) return "hold_refine";
    return "open";
  }

  function armReadyTimerIfNeeded() {
    const prof = paceProfile(pace);
    if (!canAutoAdvance({ playback, pace, gate: currentGate(), readyToAdvance: readyToAdvance() })) { cancelReadyTimer(); return; }
    // Rendering/status refreshes must not indefinitely postpone a valid deadline.
    if (readyTimer !== null) return;
    const expectedGeneration = gen.generationId, expectedIntent = gen.renderIntentId;
    readyDeadline = Date.now() + reviewSeconds * 1000;
    readyTimer = window.setTimeout(() => {
      readyTimer = null; readyDeadline = null;
      if (gen.generationId !== expectedGeneration || gen.renderIntentId !== expectedIntent) return;
      if (!canAutoAdvance({ playback, pace, gate: currentGate(), readyToAdvance: readyToAdvance() })) return;
      advanceOneGeneration();
    }, reviewSeconds*1000);
  }

  function updateProgress() {
    const wrap = el.querySelector<HTMLElement>(".advance-progress");
    const fill = el.querySelector<HTMLElement>(".advance-progress-fill");
    if (!wrap || !fill) return;
    let frac: number | null = null;
    if (readyDeadline !== null) {
      frac = Math.min(1, Math.max(0, 1 - (readyDeadline - Date.now()) / (reviewSeconds * 1000)));
      const status = el.querySelector<HTMLElement>(".advance-status");
      if (status && status.dataset.countdown === "true") status.textContent = "Ready · continuing in " + Math.max(0, Math.ceil((readyDeadline - Date.now()) / 1000)) + "s";
    } else if (gen.candidates.length) {
      const ready = gen.candidates.filter(c => thumbMap.get(c.id)?.status === "ready").length;
      frac = ready / gen.candidates.length;
    }
    if (frac !== null) { fill.style.width = (frac * 100).toFixed(1) + "%"; wrap.setAttribute("aria-valuenow", String(Math.round(frac * 100))); }
  }

  function syncProgressTimer() {
    const want = playback === "playing" && !journal.reviewing && focusCandidateId === null;
    if (want && progressTimer === null) { progressTimer = window.setInterval(updateProgress, 200); updateProgress(); }
    else if (!want && progressTimer !== null) { clearInterval(progressTimer); progressTimer = null; }
  }

  function advanceOneGeneration() {
    if(journal.reviewing)return;
    cancelReadyTimer();
    snapshotThumbs();
    focusCandidateId = null;
    focusRender = null;

    generationIndex++;
    generationId++;
    renderIntentId = 0;

    const out = advanceGeneration({ sessionSeed:atelier?effectiveSessionSeed:sessionSeed, generationIndex: generationIndex-1, candidates: gen.candidates, settings, ...(atelier?{engine}:{}), ...(novelty?{noveltyKey:novelty}:{}) });
    gen = { generationId, renderIntentId, candidates: out.nextCandidates };
    activeFocusJob=null;
    replaceGalleryPool();

    thumbMap.clear();
    cycleFrames.clear(); cycleEpoch = 0;
    scheduleThumbs();
    render();
  }

  function refreshDesign() {
    cancelReadyTimer(); refineHold=false; focusCandidateId=null; focusRender=null;
    activeFocusJob=null;
    replaceGalleryPool();
    snapshotThumbs();
    renderIntentId++;gen={...gen,renderIntentId};
    thumbMap.clear();cycleFrames.clear(); cycleEpoch = 0;scheduleThumbs();render();
  }

  function setPlayback(p: Playback) {
    if(p==="playing"){journal.live();historyDirection=0;stopHistoryTimer();presentationLast=null;}
    playback = p;
    cancelReadyTimer();
    if (p === "playing" && pace === "manual") { setPace("medium"); return; }
    render();
  }

  function setPace(newPace: Pace) {
    pace = newPace;
    if (newPace === "manual") playback = "paused";
    refineHold = playback === "playing" && gen.candidates.length > 0;

    activeFocusJob=null;
    replaceGalleryPool();
    snapshotThumbs();

    renderIntentId++;
    gen = { ...gen, renderIntentId };
    // A new intent cannot inherit ready receipts from the old raster budget.
    thumbMap.clear();
    cycleFrames.clear(); cycleEpoch = 0;
    scheduleThumbs();
    if (focusCandidateId) {
      focusRender = null;
      scheduleFocusRender(focusCandidateId);
    }

    cancelReadyTimer();
    render();
  }

  async function saveToLibrary(c: Candidate) {
    const prof = paceProfile(pace);
    const recipe = makeRecipe({
      engineId: engineRef.engineId,
      engineVersion: engineRef.engineVersion,
      genomeQ16: c.genomeQ16,
      engineConfig: { ...engineConfig },
      renderIntent: { kind: "full", width: 1920, height: 1080, lod: Math.max(2, prof.lod), format: "png" },
      provenance: { sessionSeed, ...(atelier?{effectiveSessionSeed}:{}), generationIndex, gaSettings: settings }
    });

    const rec: FavoriteRecord = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), label: `${engine.spec().displayName} g${generationIndex}`, tags: motif?[String(engineConfig.motifId)]:craft?[CRAFT_PALETTES[(engine.decode(c.genomeQ16,engineConfig) as {palette:number}).palette]]:emblem?[String(engineConfig.symbolId)]:atelier?[String((engine.decode(c.genomeQ16,engineConfig) as {paletteId:string}).paletteId)]:[], recipeJson: recipe };
    await putFavorite(rec);
    favGenomeKeys.add(genomeKey(c.genomeQ16));
    libraryItems = [...libraryItems, rec];
    if (libraryOpen) await refreshLibrary();
  }

  // R271 (EvoForge-private #34): the single selection verb, shared by
  // the card overlay star and the focus modal. Favoriting a candidate
  // makes it a parent for the next generation (the GA pool) AND saves
  // it to the Library — one state, both outcomes. Un-favoriting
  // returns the candidate to the default state; the Library record is
  // the durable copy and stays (removing it is the Library's own
  // Delete action). There is no skip.
  async function toggleFavorite(c: Candidate) {
    if (journal.reviewing || c.status === "retired") return;
    const next: CandidateStatus = c.status === "favorite" ? "normal" : "favorite";
    gen = { ...gen, candidates: gen.candidates.map(x => x.id === c.id ? { ...x, status: next } : x) };
    cancelReadyTimer();
    render();
    if (next === "favorite") {
      if (!favGenomeKeys.has(genomeKey(c.genomeQ16))) await saveToLibrary(c);
      setLastAction("Saved to Library");
      showToast("Saved to Library");
    } else {
      setLastAction("Favorite removed");
      showToast("Favorite removed");
    }
    render();
  }

  const focusableSelector = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex=\"-1\"])";
  function focusModalItems(modal: HTMLElement): HTMLElement[] {
    return [...modal.querySelectorAll<HTMLElement>(focusableSelector)].filter(n => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden");
  }
  function applyFocusKey(key: { lensFocus: string | null; candidateId: string; label: string }): boolean {
    if (key.lensFocus) {
      const lens = el.querySelector<HTMLElement>(`[data-lens-focus="${key.lensFocus}"]`);
      if (lens) { lens.focus({ preventScroll: true }); return true; }
    }
    const scope = key.candidateId ? el.querySelector<HTMLElement>(`.card[data-candidate-id="${key.candidateId}"]`) : null;
    const match = [...(scope ?? el).querySelectorAll<HTMLElement>("button, [role=\"button\"], canvas")].find(n => (n.getAttribute("aria-label") ?? n.textContent ?? "") === key.label);
    if (match) { match.focus({ preventScroll: true }); return true; }
    // R266 (V-08) last resort: restore to the candidate's marker by
    // candidate id. Lens markers normally restore through the
    // data-lens-focus branch above (they carry ring-/radar- keys); this
    // covers a marker opener whose lens key did not survive the render.
    // It runs AFTER the label match so a card control that opened the
    // modal (e.g. Favorite, the WP-B flow) gets its own focus back.
    if (key.candidateId) {
      const marker = el.querySelector<HTMLElement>(`svg [data-candidate-id="${key.candidateId}"][role="button"]`);
      if (marker) { marker.focus({ preventScroll: true }); return true; }
    }
    return false;
  }
  function restoreFocusReturn() {
    const target = focusReturnEl;
    const key = focusReturnKey;
    focusReturnEl = null;
    focusReturnKey = null;
    focusModalKey = null;
    if (target && document.contains(target)) { target.focus({ preventScroll: true }); return; }
    // render() rebuilds the whole surface, so the opener element is normally
    // destroyed; re-find its replacement by identity, like data-lens-focus.
    // The interaction-release timer renders once more ~180ms after a close
    // begun from a control, which would destroy the restored element again,
    // so the restore is also left pending for that rebuild to re-apply.
    if (!key) return;
    applyFocusKey(key);
    pendingFocusRestore = key;
  }

  function openFocus(id: string) {
    if (focusCandidateId === null) {
      // Fresh open: remember the invoking element so close can restore focus
      // to it, and start with no remembered in-modal control.
      // R266 (V-08): the candidate markers are SVG elements, not
      // HTMLElements — the old instanceof check silently discarded them,
      // so no return key was ever stored for the keyboard path.
      const ae = document.activeElement;
      focusReturnEl = ae instanceof Element && el.contains(ae) ? ae as unknown as HTMLElement : null;
      focusReturnKey = focusReturnEl ? {
        lensFocus: focusReturnEl.getAttribute("data-lens-focus"),
        candidateId: focusReturnEl.closest<HTMLElement>("[data-candidate-id]")?.dataset.candidateId ?? "",
        label: focusReturnEl.getAttribute("aria-label") ?? focusReturnEl.textContent ?? ""
      } : null;
      pendingFocusRestore = null;
      focusModalKey = null;
    }
    focusCandidateId = id;
    cancelReadyTimer();
    scheduleFocusRender(id);
    render();
  }

  function closeFocus() {
    activeFocusJob=null;
    if (focusCandidateId) cycleFrames.delete("focus:" + focusCandidateId);
    focusCandidateId = null;
    focusRender = null;
    cancelReadyTimer();
    render();
    restoreFocusReturn();
  }

  async function refreshLibrary() {
    const favs = await listFavorites();
    libraryItems = favs.slice();
    const ids = await getSetting<any>(SEED_FAVORITE_IDS_KEY);
    seedFavoriteIds = Array.isArray(ids) ? ids.slice() : null;
    render();
  }

  function exportLibraryJson() {
    downloadJson("evoforge-library.json", {
      format: "evoforge-library",
      version: 1,
      exportedAt: new Date().toISOString(),
      seedFavoriteIds,
      favorites: libraryItems
    });
    setLastAction("Exported library JSON");
  }

  function pickImportLibraryFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      void importLibraryJsonFile(f);
    };
    input.click();
  }

  async function importLibraryJsonFile(file: File) {
    try {
      const parsed = await readJsonFile(file);
      let favs: any[] = [];
      let importedSeed: any = undefined;

      if (parsed && typeof parsed === "object" && parsed.format === "evoforge-library" && parsed.version === 1 && Array.isArray(parsed.favorites)) {
        favs = parsed.favorites;
        importedSeed = parsed.seedFavoriteIds;
      } else if (Array.isArray(parsed)) {
        // Accept a bare array as "recipe-only" import.
        favs = parsed.map((recipeJson) => ({
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          label: "imported",
          tags: [],
          recipeJson
        }));
      } else {
        throw new Error("Unrecognized import format");
      }

      // Preflight every recipe before writing anything; remap seed IDs.
      const existing = await listFavorites();
      const existingIds = new Set(existing.map(e => e.id));
      if(favs.length>1024)throw Error("Library import exceeds 1024 favorites");
      const records:FavoriteRecord[]=[];
      const idMap=new Map<string,string>();

      for (const raw of favs) {
        if (!raw || typeof raw !== "object") throw Error("Invalid favorite record");
        const recipe = parseRecipe(raw.recipeJson ?? raw);
        const eng=getEngine(recipe.engineId,recipe.engineVersion),g=recipeGenomeU16(recipe);
        assertRenderRequest(eng.spec(),g,recipe.engineConfig,recipe.renderIntent);
        eng.decode(g,recipe.engineConfig);
        const createdAt = (typeof raw.createdAt === "string" && raw.createdAt) ? raw.createdAt : new Date().toISOString();
        const label = (typeof raw.label === "string" && raw.label) ? raw.label : `${recipe.engineId} import`;
        const tags = Array.isArray(raw.tags) ? raw.tags.filter((t: any) => typeof t === "string") : [];

        const oldId=(typeof raw.id === "string" && raw.id) ? raw.id : null;
        if(oldId&&idMap.has(oldId))throw Error("Duplicate imported favorite ID");
        let id=oldId??crypto.randomUUID();
        while(existingIds.has(id))id=crypto.randomUUID();
        existingIds.add(id);
        if(oldId)idMap.set(oldId,id);
        records.push({id,createdAt,label,tags,recipeJson:recipe});
      }

      let seedSelection:string[]|null|undefined;
      if(importedSeed===null)seedSelection=null;
      else if(importedSeed!==undefined){
        if(!Array.isArray(importedSeed)||importedSeed.some(x=>typeof x!=="string"||!idMap.has(x)))throw Error("Invalid imported seed selection");
        seedSelection=[...new Set<string>(importedSeed.map(x=>idMap.get(x)!))].sort();
      }
      await importFavoritesBatch(records,SEED_FAVORITE_IDS_KEY,seedSelection);
      await refreshLibrary();
      setLastAction(`Imported ${records.length} favorites`);
    } catch (e: any) {
      alert(`Import failed: ${String(e?.message ?? e)}`);
    }
  }

  function openLibrary() {
    libraryOpen = true;
    cancelReadyTimer();
    void refreshLibrary();
    render();
  }

  function closeLibrary() {
    libraryOpen = false;
    render();
  }

  function isSeedSelected(id: string): boolean {
    if (seedFavoriteIds === null) return true;
    return seedFavoriteIds.includes(id);
  }

  async function toggleSeedSelected(id: string) {
    const set = new Set(seedFavoriteIds ?? []);
    if (seedFavoriteIds === null) for (const f of libraryItems) set.add(f.id);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    seedFavoriteIds = Array.from(set).sort();
    await putSetting(SEED_FAVORITE_IDS_KEY, seedFavoriteIds);
    setLastAction("Seed selection saved");
    render();
  }

  async function selectSeedAll() {
    seedFavoriteIds = null;
    await putSetting(SEED_FAVORITE_IDS_KEY, null);
    setLastAction("Seed selection: all");
    render();
  }

  async function selectSeedNone() {
    seedFavoriteIds = [];
    await putSetting(SEED_FAVORITE_IDS_KEY, []);
    setLastAction("Seed selection: none");
    render();
  }

  async function removeFavorite(id: string) {
    await deleteFavorite(id);
    if (Array.isArray(seedFavoriteIds)) {
      seedFavoriteIds = seedFavoriteIds.filter(x => x !== id);
      await putSetting(SEED_FAVORITE_IDS_KEY, seedFavoriteIds);
    }
    await refreshLibrary();
    setLastAction("Removed favorite");
  }

  function exportFavoriteRecipeJson(f: FavoriteRecord) {
    downloadJson(`evoforge-recipe-${f.id}.json`, f.recipeJson);
    setLastAction("Exported recipe JSON");
  }

  async function exportFavoritePng(f: FavoriteRecord) {
    try {
      const recipe = parseRecipe(f.recipeJson);
      const recipeEngine = getEngine(recipe.engineId, recipe.engineVersion);
      const genomeQ16 = normalizeGenome(recipeEngine, recipeGenomeU16(recipe));
      const intent=recipe.renderIntent;
      assertRenderRequest(recipeEngine.spec(),genomeQ16,recipe.engineConfig,intent);
      const { rgba, width, height } = await renderAuxRGBA({
        engineId: recipe.engineId,
        engineVersion: recipe.engineVersion,
        genomeQ16,
        engineConfig: recipe.engineConfig,
        intent: intent as any
      });

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D unavailable");
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);

      const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG encode failed");
      downloadBlob(`evoforge-${recipe.engineId}@${recipe.engineVersion}-${f.id}.png`, blob);
      setLastAction("Exported PNG");
    } catch (e: any) {
      alert(`PNG export failed: ${String(e?.message ?? e)}`);
    }
  }

  function render() {
    if(interactionHeld)return;
    syncPresentation();
    if(currentGate()!=="open")stopPresentationTimer();
    if(!journal.reviewing||interactionHeld||focusCandidateId!==null||libraryOpen||document.hidden)stopHistoryTimer();
    const lensFocus=el.contains(document.activeElement)?document.activeElement?.getAttribute("data-lens-focus"):null;
    if (focusCandidateId !== null) {
      // The rebuild below destroys the open Focus modal; remember which of its
      // controls holds focus so it can be restored into the rebuilt modal.
      const openModal = el.querySelector<HTMLElement>(".modal");
      const ae = document.activeElement;
      if (openModal && ae instanceof HTMLElement && openModal.contains(ae)) focusModalKey = ae === openModal ? "dialog" : ae.getAttribute("data-focus-key") ?? focusModalKey;
    }
    for(const p of el.querySelectorAll<HTMLElement>(".lens-pane"))lensScroll.set(p.id,p.scrollTop);
    const priorScroll=el.querySelector<HTMLElement>(".modalBody")?.scrollTop??0;
    el.innerHTML = "";

    const header = document.createElement("div");
    header.className = "header";
    header.classList.toggle("session-more-open", sessionMoreOpen);

    const title = document.createElement("div");
    title.className="gallery-title";
    title.innerHTML = `<b>${motif?"Motif & Heraldry Lab":craft?"Mosaic Atelier - Craft Lab":emblem?"Emblems & Heraldry":atelier?"Mosaic Atelier":"EvoForge — Legacy Mosaic"}</b> <span class="small">Gen ${generationIndex}</span>`;
    header.appendChild(title);

    const controls = document.createElement("div");
    controls.className = "controls";
    let designControlsEl: HTMLElement | null = null;
    if(atelier){
      const designControls=document.createElement('div');designControls.className='design-controls session-secondary';designControls.id='mosaic-design-controls';designControls.hidden=!designExpanded;designControlsEl=designControls;
      const configToggle=document.createElement('button');configToggle.type='button';configToggle.className='design-toggle session-secondary';configToggle.textContent=designExpanded?'Hide design options':'Design options';configToggle.setAttribute('aria-expanded',String(designExpanded));configToggle.setAttribute('aria-controls',designControls.id);configToggle.onclick=()=>{designExpanded=!designExpanded;designControls.hidden=!designExpanded;configToggle.textContent=designExpanded?'Hide design options':'Design options';configToggle.setAttribute('aria-expanded',String(designExpanded));};controls.appendChild(configToggle);controls.appendChild(designControls);
      const seed=document.createElement("input"); seed.type="number";seed.min="0";seed.max="4294967295";seed.step="1";seed.value=String(sessionSeed);seed.setAttribute("aria-label","Session seed");seed.title="Explicit replay seed";seed.style.width="110px";
      seed.onchange=()=>{const n=Number(seed.value);if(!Number.isInteger(n)||n<0||n>0xffffffff){seed.value=String(sessionSeed);return;}sessionSeed=n;void startNewSession();};
      designControls.appendChild(seed);
      function indexedControl(key:string,caption:string,names:readonly string[]){
        const select=document.createElement("select");select.setAttribute("aria-label",caption);const opt=document.createElement("option");opt.value="evolved";opt.textContent="Evolve "+caption.toLowerCase();select.appendChild(opt);
        names.forEach((name,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=name;select.appendChild(o);});
        select.value=String(engineConfig[key]);select.onchange=()=>{engineConfig={...engineConfig,[key]:select.value==="evolved"?"evolved":Number(select.value)};refreshDesign();};designControls.appendChild(select);
      }
      if(motif){
        const subject=document.createElement("select");subject.setAttribute("aria-label","Fixed motif identity");
        const groups=new Map<string,HTMLOptGroupElement>();
        for(const [id,name,domain] of CATALOG){let group=groups.get(domain);if(!group){group=document.createElement("optgroup");group.label=domain;subject.appendChild(group);groups.set(domain,group);}const opt=document.createElement("option");opt.value=id;opt.textContent=name;group.appendChild(opt);}
        subject.value=String(engineConfig.motifId);subject.onchange=()=>{engineConfig={...engineConfig,motifId:subject.value};void startNewSession();render();};designControls.appendChild(subject);
        indexedControl("techniqueId","Construction technique",MOTIF_TECHNIQUES);
        indexedControl("materialId","Material",MOTIF_MATERIALS);
        if(engineConfig.motifId!=="heraldry"){
          const pal=document.createElement("select");pal.setAttribute("aria-label","Motif palette");
          for(const v of ["evolved",...MOTIF_PALETTES]){const o=document.createElement("option");o.value=v;o.textContent=v==="evolved"?"Evolving palettes":v;pal.appendChild(o);}
          pal.value=String(engineConfig.paletteId);pal.onchange=()=>{engineConfig={...engineConfig,paletteId:pal.value};refreshDesign();};designControls.appendChild(pal);
        }else{
          const h=validateHeraldry(engineConfig.heraldry as Record<string,unknown>|undefined);
          for(const [key,values] of Object.entries(HERALDRY_OPTIONS)){
            const select=document.createElement("select");select.setAttribute("aria-label","Heraldry "+key);
            for(const value of values){const o=document.createElement("option");o.value=value;o.textContent=key+": "+value;select.appendChild(o);}
            select.value=h[key];select.onchange=()=>{engineConfig={...engineConfig,heraldry:validateHeraldry({...h,[key]:select.value})};void startNewSession();render();};designControls.appendChild(select);
          }
          const motto=document.createElement("input");motto.type="text";motto.maxLength=14;motto.pattern="[A-Z ]{0,14}";motto.value=h.motto;motto.placeholder="Motto (A-Z, 14 chars)";motto.setAttribute("aria-label","Heraldry motto");
          motto.onchange=()=>{const value=motto.value.toUpperCase();if(!/^[A-Z ]{0,14}$/.test(value)){motto.value=h.motto;return;}engineConfig={...engineConfig,heraldry:validateHeraldry({...h,motto:value})};void startNewSession();render();};designControls.appendChild(motto);
        }
        const hint=document.createElement("span");hint.className="small";hint.textContent="Subject and heraldic identity locked · artistic interpretation";designControls.appendChild(hint);
      }else if(emblem){
        const symbol=document.createElement("select");symbol.setAttribute("aria-label","Fixed emblem identity");
        const groups=new Map<string,HTMLOptGroupElement>();
        for(const [id,name,kind] of SYMBOLS){let group=groups.get(kind);if(!group){group=document.createElement("optgroup");group.label=kind==="national"?"National flags":kind;symbol.appendChild(group);groups.set(kind,group);}const opt=document.createElement("option");opt.value=id;opt.textContent=name;group.appendChild(opt);}
        symbol.value=String(engineConfig.symbolId);
        symbol.onchange=()=>{engineConfig={...engineConfig,symbolId:symbol.value};void startNewSession();render();};
        designControls.appendChild(symbol);
        for(const [key,caption,names] of [["techniqueId","Construction technique",EMBLEM_TECHNIQUES],["materialId","Material",EMBLEM_MATERIALS]] as const){
          const select=document.createElement("select");select.setAttribute("aria-label",caption);const evolve=document.createElement("option");evolve.value="evolved";evolve.textContent="Evolve "+caption.toLowerCase();select.appendChild(evolve);
          names.forEach((name,i)=>{const opt=document.createElement("option");opt.value=String(i);opt.textContent=name;select.appendChild(opt);});
          select.value=String(engineConfig[key]);select.onchange=()=>{engineConfig={...engineConfig,[key]:select.value==="evolved"?"evolved":Number(select.value)};refreshDesign();};designControls.appendChild(select);
        }
        const hint=document.createElement("span");hint.className="small";hint.textContent="Identity locked · artistic interpretations, not official insignia";designControls.appendChild(hint);
      }else{
      const family=document.createElement("select");family.setAttribute("aria-label","Mosaic design family");
      for(const [i,name] of [["evolved","All design families"],...familyNames.map((name,i)=>[String(i),name])]){
        const opt=document.createElement("option");opt.value=i;opt.textContent=name;family.appendChild(opt);
      }
      family.value=String(engineConfig.familyId);
      family.onchange=()=>{engineConfig={...engineConfig,familyId:family.value==="evolved"?"evolved":Number(family.value)};refreshDesign();};
      designControls.appendChild(family);
      const palette=document.createElement("select");palette.setAttribute("aria-label","Mosaic material palette");
      for(const key of ["evolved",...paletteNames]){
        const opt=document.createElement("option");opt.value=key;opt.textContent=key==="evolved"?"Evolving palettes":key.charAt(0).toUpperCase()+key.slice(1);palette.appendChild(opt);
      }
      palette.value=String(engineConfig.paletteId);
      palette.onchange=()=>{engineConfig={...engineConfig,paletteId:palette.value};refreshDesign();};
      designControls.appendChild(palette);
      if(craft){indexedControl("techniqueId","Construction technique",CRAFT_TECHNIQUES);indexedControl("materialId","Material",CRAFT_MATERIALS);}
      }
    }

    const playBtn = document.createElement("button");
    playBtn.className="playback-toggle";
    playBtn.textContent = (playback === "playing") ? "Pause" : "Play";
    playBtn.title = (playback === "playing") ? "Pause — stop auto-advance (Hold does the same)" : "Play — auto-advance one generation at the review speed";
    playBtn.onclick = () => setPlayback(playback === "playing" ? "paused" : "playing");
    controls.appendChild(playBtn);

    const paceSel = document.createElement("select");
    paceSel.className="session-secondary";
    paceSel.setAttribute("aria-label","Preview quality");
    paceSel.title="Preview quality — rendering detail only; it does not change the review speed";
    for (const p of ["slow","medium","fast","ultra"] as Pace[]) {
      const opt = document.createElement("option");
      opt.value = p; opt.textContent = ({slow:"High detail",medium:"Balanced",fast:"Quick preview",ultra:"Lowest detail",manual:"Manual"})[p]; if (p === pace) opt.selected = true;
      paceSel.appendChild(opt);
    }
    paceSel.onchange = () => setPace(paceSel.value as Pace);
    controls.appendChild(paceSel);
    const speed=document.createElement("div");speed.className="review-speed";speed.title="Review speed — how long each generation stays on screen while playing, before the next one advances";
    const slow=document.createElement("span");slow.textContent="Slow";const fast=document.createElement("span");fast.textContent="Fast";
    const slider=document.createElement("input");slider.type="range";slider.min="0";slider.max="59";slider.step="1";slider.value=String(60-reviewSeconds);slider.setAttribute("aria-label","Review speed");slider.setAttribute("aria-valuetext",reviewSeconds+" seconds per generation");
    const reading=document.createElement("output");reading.textContent=reviewSeconds+"s / generation";
    slider.oninput=()=>{reviewSeconds=60-Number(slider.value);reading.textContent=reviewSeconds+"s / generation";slider.setAttribute("aria-valuetext",reviewSeconds+" seconds per generation");cancelReadyTimer();};slider.onchange=()=>{cancelReadyTimer();if(!interactionHeld)render();};
    speed.append(slow,slider,fast,reading);controls.append(speed);

    const nextBtn = document.createElement("button");
    nextBtn.className="transport-next";
    nextBtn.textContent = "Next";
    nextBtn.disabled = gen.candidates.length===0 || !canManualNext({ playback, pace, gate: currentGate() });
    nextBtn.title = nextBtn.disabled && playback === "playing" ? "Next — step one generation; available while paused (use Advance now while playing)" : "Next — step one generation (available while paused)";
    nextBtn.onclick = () => advanceOneGeneration();
    controls.appendChild(nextBtn);

    // R266 (V-02): on phone the secondary controls collapse behind one
    // disclosure so the candidate grid starts materially higher; nothing
    // is removed — one tap reveals the full set. Desktop never collapses.
    const moreBtn = document.createElement("button");
    moreBtn.className="session-more-toggle";
    moreBtn.textContent = sessionMoreOpen ? "Fewer controls" : "More controls";
    moreBtn.setAttribute("aria-expanded", String(sessionMoreOpen));
    moreBtn.onclick = () => { sessionMoreOpen = !sessionMoreOpen; render(); };
    controls.appendChild(moreBtn);

    const favCount = document.createElement("div");
    favCount.className = "small favorite-count session-secondary";
    favCount.textContent = `Favorited ${favoriteCount()}`;
    controls.appendChild(favCount);

    const spacer = document.createElement("div"); spacer.className = "spacer session-secondary"; controls.appendChild(spacer);

    const libBtn = document.createElement("button");
    libBtn.textContent = "Library";
    libBtn.setAttribute("aria-label","Library");
    if (libraryItems.length) { const badge = document.createElement("span"); badge.className = "lib-count"; badge.textContent = String(libraryItems.length); libBtn.appendChild(badge); }
    libBtn.onclick = () => openLibrary();
    controls.appendChild(libBtn);

    const newBtn = document.createElement("button");
    newBtn.textContent = atelier?"New Seed":"New Session";
    newBtn.onclick = () => { if(atelier)sessionSeed=(sessionSeed+1)>>>0; void startNewSession(); };
    // R271 (Part 2): New Seed is a design/session-setup control and
    // lives inside the design-options disclosure with the selects;
    // the disclosure governs its visibility. Legacy has no disclosure
    // and keeps it in the header row as before.
    if (designControlsEl) designControlsEl.appendChild(newBtn);
    else { newBtn.className="session-secondary"; controls.appendChild(newBtn); }

    header.appendChild(controls);
    el.appendChild(header);

    const prof = paceProfile(pace);
    const readyLatch=shouldShowReadyLatch({ playback, pace, gate: currentGate(), readyToAdvance: readyToAdvance() });
    // R271 (EvoForge-private #34, Part 2): the Paused/status bar and
    // the Stage timeline bar are ONE slim transport strip. The single
    // section carries both class hooks (.advance-strip and
    // .stage-transport) and the timeline dataset, so every existing
    // CSS/probe hook keeps its meaning while the stack loses a full
    // bar of height above the grid.
    const latch=document.createElement("section");latch.className="transport-strip advance-strip stage-transport";latch.setAttribute("aria-label","Playback and stage timeline transport");
    const status=document.createElement("span");status.className="advance-status";status.textContent=journal.reviewing?"Recorded stages · live gallery":readyLatch?"Ready · continuing in "+reviewSeconds+"s":currentGate()==="hold_refine"?"Refining generation…":playback==="playing"&&actualReady()?"Showing candidate stages…":playback==="playing"?"Rendering / exploring":"Paused";
    if(readyLatch)status.dataset.countdown="true";
    status.title="Hold and Pause do the same thing — both stop auto-advance on this generation. Next steps one generation while paused; Advance now jumps immediately while playing.";
    const hold=document.createElement("button");hold.textContent="Hold";hold.disabled=!readyLatch;hold.title="Hold — pause auto-advance on this generation (the same as Pause)";hold.onclick=()=>setPlayback("paused");
    const adv=document.createElement("button");adv.textContent="Advance now";adv.disabled=!readyLatch;adv.title="Advance now — jump to the next generation immediately (while playing)";adv.onclick=()=>advanceOneGeneration();
    latch.append(status,hold,adv);
    // R266 (S-A): visible progress toward the next generation — candidate
    // render fraction while rendering, countdown fraction once the
    // auto-advance timer is armed. Driven by a DOM-only interval, so the
    // strip's geometry never moves (tabular status, fixed track).
    if(playback==="playing"&&!journal.reviewing){
      const progress=document.createElement("div");progress.className="advance-progress";progress.setAttribute("role","progressbar");progress.setAttribute("aria-label","Progress to next generation");progress.setAttribute("aria-valuemin","0");progress.setAttribute("aria-valuemax","100");progress.setAttribute("aria-valuenow","0");
      const fill=document.createElement("div");fill.className="advance-progress-fill";progress.appendChild(fill);latch.append(progress);
    }
    const timeline=renderTimeline();
    for(const k of Object.keys(timeline.dataset))latch.dataset[k]=timeline.dataset[k]!;
    while(timeline.firstChild)latch.append(timeline.firstChild);
    el.append(latch);
    const notification=document.createElement("div");notification.className="gallery-notice";notification.setAttribute("role","status");notification.textContent=lastActionMsg??"";el.append(notification);
    const toastStack=document.createElement("div");toastStack.className="toast-stack";toastStack.setAttribute("aria-live","polite");for(const t of toasts)toastStack.appendChild(toastNode(t.id,t.msg));el.append(toastStack);
    armReadyTimerIfNeeded();
    syncProgressTimer();

    const grid = document.createElement("div"); grid.className = "grid";
    grid.dataset.playback = playback; grid.dataset.pace = pace; grid.dataset.advanceGate = currentGate();
    grid.dataset.engineId=engineRef.engineId;grid.dataset.engineVersion=engineRef.engineVersion;grid.dataset.generation=String(gen.generationId);

    for (const [index, c] of gen.candidates.entries()) {
      const card = document.createElement("div"); card.className = "card";
      const wrap = document.createElement("div"); wrap.className = "canvasWrap";

      const entry = thumbMap.get(c.id);
      const canvas = document.createElement("canvas");
      card.dataset.candidateId=c.id;
      card.dataset.renderState=entry?.status??"gen";
      card.dataset.generation=String(gen.generationId);
      canvas.setAttribute("aria-label","Preview of candidate "+c.id);
      canvas.width = prof.thumb.w;
      canvas.height = prof.thumb.h;
      canvas.style.width = "100%"; canvas.style.height = "100%";

      const ctx = canvas.getContext("2d");
      if (ctx && entry && entry.status === "ready") {
        if (entry.w === canvas.width && entry.h === canvas.height) {
          ctx.putImageData(new ImageData(new Uint8ClampedArray(entry.rgba), entry.w, entry.h), 0, 0);
        } else {
          // Scale the previous thumb into the new requested size while refinement is in flight.
          const tmp = document.createElement("canvas");
          tmp.width = entry.w; tmp.height = entry.h;
          const tctx = tmp.getContext("2d"); if (tctx) tctx.putImageData(new ImageData(new Uint8ClampedArray(entry.rgba), entry.w, entry.h), 0, 0);
          ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
        }
      } else if (ctx) {
        // R266 (V-03) render-then-swap: while the next render is in
        // flight, keep showing the previous ready image for this slot
        // under a "rendering" label — never a bare grey box.
        const prev = prevById.get(c.id) ?? prevByIndex[index] ?? null;
        if (prev) {
          card.dataset.prevShown = "true";
          const tmp = document.createElement("canvas");
          tmp.width = prev.w; tmp.height = prev.h;
          const tctx = tmp.getContext("2d"); if (tctx) tctx.putImageData(new ImageData(new Uint8ClampedArray(prev.rgba), prev.w, prev.h), 0, 0);
          ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
        } else {
          ctx.fillStyle = "rgba(127,127,127,0.18)"; ctx.fillRect(0,0,canvas.width,canvas.height);
        }
        const note = document.createElement("div");
        note.className = "rendering-note";
        note.textContent = entry?.status === "err" ? "Render error" : prev ? "Next generation rendering…" : "Rendering…";
        wrap.appendChild(note);
      }

      canvas.onclick = () => { if (c.status !== "retired") openFocus(c.id); };
      wrap.appendChild(canvas);

      // R271: the favorite state is shown by the overlay star itself;
      // the text badge remains only for retired (out of turns).
      if (c.status === "retired") {
        const badge = document.createElement("div");
        badge.className = "badge " + c.status;
        badge.textContent = c.status.toUpperCase();
        card.appendChild(badge);
      }

      if (c.status === "retired") {
        const ov = document.createElement("div");
        ov.className = "overlay";
        ov.innerHTML = `<div class="small">out of turns (${c.age}/${c.maxAge})</div>`;
        card.appendChild(ov);
      }

      // R271 (EvoForge-private #34): ONE overlay favorite toggle on
      // the artwork itself (top corner) — the Pick/Skip/Favorite
      // button row under the caption is deleted. The star is the
      // candidate's favorite state, visible on the artwork: filled =
      // favorited (a parent for the next generation, saved to the
      // Library). Keyboard reachable, aria-pressed carries the state.
      const favBtn = document.createElement("button");
      favBtn.type = "button";
      favBtn.className = "fav-overlay";
      const isFav = c.status === "favorite";
      favBtn.textContent = isFav ? "★" : "☆";
      favBtn.setAttribute("aria-label", "Favorite");
      favBtn.setAttribute("aria-pressed", String(isFav));
      favBtn.classList.toggle("favorite-active", isFav);
      favBtn.title = isFav ? "Favorited — a parent for the next generation, saved to the Library" : "Favorite — make a parent for the next generation and save to the Library";
      favBtn.disabled = journal.reviewing || c.status === "retired";
      favBtn.onclick = () => { void toggleFavorite(c); };
      wrap.appendChild(favBtn);

      card.appendChild(wrap);
      const caption = captionFor(c);
      if (caption) { const name = document.createElement("div"); name.className = "atelier-caption"; name.textContent = caption; card.appendChild(name); }
      grid.appendChild(card);
    }

    const recorded=journal.reviewing?journal.current:undefined;
    el.append(renderEvolutionLenses(recorded?.candidates??gen.candidates,recorded?.previews??thumbMap,lensState,()=>{cancelReadyTimer();render();},openFocus,grid,recorded?.stages??(activePresentation()?presentationStages:undefined),recorded));
    for(const p of el.querySelectorAll<HTMLElement>(".lens-pane"))p.scrollTop=lensScroll.get(p.id)??0;
    // R279 (#38): the Hybrid Lab sits below the lenses in the live
    // Craft Lab view only — never in recorded-stage review, and never
    // for the other engines.
    if(craft&&!journal.reviewing)el.append(renderHybridLab());
    if(lensFocus){const replacement=[...el.querySelectorAll<HTMLElement>("[data-lens-focus]")].find(e=>e.getAttribute("data-lens-focus")===lensFocus);replacement?.focus({preventScroll:true});}
    armPresentationTimer();armHistoryTimer();

    if (focusCandidateId) {
      const c = gen.candidates.find(x => x.id === focusCandidateId);
      if (!c) {
        // Candidate went away (new session/advance). Close focus defensively.
        focusCandidateId = null;
        focusRender = null;
        cancelReadyTimer();
        render();
        restoreFocusReturn();
        return;
      }
      const back = document.createElement("div");
      back.className = "modalBack";
      back.onclick = (e) => { if (e.target === back) closeFocus(); };
      back.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); closeFocus(); return; }
        if (e.key !== "Tab") return;
        const items = focusModalItems(modal);
        if (!items.length) { e.preventDefault(); modal.focus({ preventScroll: true }); return; }
        const first = items[0], last = items[items.length - 1];
        const ae = document.activeElement;
        if (e.shiftKey) { if (ae === first || ae === modal || !modal.contains(ae)) { e.preventDefault(); last.focus({ preventScroll: true }); } }
        else if (ae === last || ae === modal || !modal.contains(ae)) { e.preventDefault(); first.focus({ preventScroll: true }); }
      });

      const modal = document.createElement("div"); modal.className = "modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-label","Candidate focus");modal.setAttribute("aria-modal","true");modal.tabIndex = -1; modal.setAttribute("data-focus-key","dialog");
      const mh = document.createElement("div"); mh.className = "modalHead";
      // R266 (V-06): the title is the human caption (family · palette, as
      // on the card); the raw candidate id stays as secondary text.
      const mhTitle = document.createElement("b"); mhTitle.textContent = "Focus";
      const mhCaption = document.createElement("span"); mhCaption.className = "focus-caption"; mhCaption.textContent = captionFor(c);
      const mhId = document.createElement("span"); mhId.className = "small"; mhId.textContent = c.id;
      mh.append(mhTitle, mhCaption, mhId);
      const close = document.createElement("button"); close.textContent = "Close"; close.setAttribute("data-focus-key","close"); close.onclick = () => closeFocus();
      const radarToggle=document.createElement("button");radarToggle.textContent=radarCandidateId===c.id?"Image":"Radar";radarToggle.setAttribute("aria-expanded",String(radarCandidateId===c.id));radarToggle.setAttribute("data-focus-key","radar");radarToggle.onclick=()=>{radarCandidateId=radarCandidateId===c.id?null:c.id;render();};mh.append(radarToggle,close); modal.appendChild(mh);

      const body = document.createElement("div"); body.className = "modalBody";
      const canvas2 = document.createElement("canvas"); canvas2.width = 960; canvas2.height = 540; canvas2.style.width = "100%";
      const ctx2 = canvas2.getContext("2d");

      const focus = focusRender && focusRender.candidateId === c.id ? focusRender : null;
      const fallback = thumbMap.get(c.id);
      const src = (focus && focus.status === "ready") ? focus : (fallback && fallback.status === "ready") ? fallback : null;

      if (ctx2 && src) {
        const tmp = document.createElement("canvas");
        tmp.width = src.w; tmp.height = src.h;
        const tctx = tmp.getContext("2d"); if (tctx) tctx.putImageData(new ImageData(new Uint8ClampedArray(src.rgba), src.w, src.h), 0, 0);
        ctx2.drawImage(tmp, 0, 0, canvas2.width, canvas2.height);
      } else if (ctx2) {
        ctx2.fillStyle = "rgba(127,127,127,0.18)";
        ctx2.fillRect(0, 0, canvas2.width, canvas2.height);
        ctx2.fillStyle = "rgba(255,255,255,0.75)";
        ctx2.fillText((focus && focus.status === "err") ? "render error" : "…", 10, 20);
      }
      const frame=document.createElement("div");frame.className="focus-frame";frame.append(canvas2);const panel=renderCandidateRadar(src??undefined);panel.classList.toggle("open",radarCandidateId===c.id);panel.setAttribute("aria-hidden",String(radarCandidateId!==c.id));frame.append(panel);body.append(frame);
      const actions=document.createElement("div");actions.className="focus-actions";
      const items=gen.candidates,at=items.findIndex(x=>x.id===c.id);
      const action=(label:string,fn:()=>void,disabled=false,key?:string)=>{const b=document.createElement("button");b.textContent=label;b.disabled=disabled;if(key)b.setAttribute("data-focus-key",key);b.onclick=fn;actions.append(b);return b;};
      action("Previous",()=>openFocus(items[at-1].id),at===0,"prev");
      // R271 (EvoForge-private #34): overlay parity — the modal shows
      // the same single favorite toggle state as the card overlay;
      // the Pick/Skip modal verbs are deleted with the model.
      const favAction=action(c.status==="favorite"?"Favorited":"Favorite",()=>{ void toggleFavorite(c); },journal.reviewing||c.status==="retired","favorite");
      favAction.setAttribute("aria-pressed",String(c.status==="favorite"));
      favAction.classList.toggle("favorite-active",c.status==="favorite");
      action("Next image",()=>openFocus(items[at+1].id),at===items.length-1,"next");
      body.append(actions);
      modal.appendChild(body);
      back.appendChild(modal);
      el.appendChild(back);body.scrollTop=priorScroll;
      // Move focus into the rebuilt modal: back to the remembered control, or
      // to the dialog container itself on a fresh open.
      const restoreKey = focusModalKey;
      const restoreTarget = restoreKey && restoreKey !== "dialog" ? modal.querySelector<HTMLElement>(`[data-focus-key="${restoreKey}"]`) : null;
      (restoreTarget ?? modal).focus({ preventScroll: true });
    }

    if (libraryOpen) {
      const back = document.createElement("div");
      back.className = "modalBack";
      back.onclick = (e) => { if (e.target === back) closeLibrary(); };

      const modal = document.createElement("div");
      modal.className = "modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-label","Favorites library");modal.setAttribute("aria-modal","true");

      const mh = document.createElement("div");
      mh.className = "modalHead";
      mh.innerHTML = `<b>Library</b> <span class="small">${libraryItems.length} favorites</span>`;
      const exportBtn = document.createElement("button");
      exportBtn.textContent = "Export JSON";
      exportBtn.onclick = () => exportLibraryJson();
      mh.appendChild(exportBtn);
      const importBtn = document.createElement("button");
      importBtn.textContent = "Import JSON";
      importBtn.onclick = () => pickImportLibraryFile();
      mh.appendChild(importBtn);
      const close = document.createElement("button");
      close.textContent = "Close";
      close.onclick = () => closeLibrary();
      mh.appendChild(close);
      modal.appendChild(mh);

      const body = document.createElement("div");
      body.className = "modalBody";

      const hint = document.createElement("div");
      hint.className = "small";
      hint.textContent = motif?"Only favorites with the same locked motif and heraldic composition seed this session; other artwork remains exportable.":emblem?"Only compatible favorites of the selected symbol seed this session; other saved artwork remains available for export.":atelier?"Selected compatible Atelier favorites become actual parents in the next session (up to half the population). Legacy recipes remain exportable.":"Seed selection affects the next New Session. Default is: all favorites.";
      body.appendChild(hint);

      const seedRow = document.createElement("div");
      seedRow.className = "controls";
      const allBtn = document.createElement("button");
      allBtn.textContent = "Seed: All";
      allBtn.onclick = () => { void selectSeedAll(); };
      seedRow.appendChild(allBtn);
      const noneBtn = document.createElement("button");
      noneBtn.textContent = "Seed: None";
      noneBtn.onclick = () => { void selectSeedNone(); };
      seedRow.appendChild(noneBtn);
      body.appendChild(seedRow);

      const list = document.createElement("div");
      list.className = "list";

      if (!libraryItems.length) {
        const empty = document.createElement("div");
        empty.className = "small";
        empty.textContent = "(no favorites yet)";
        list.appendChild(empty);
      } else {
        for (const f of libraryItems.slice().sort((a,b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id.localeCompare(b.id)))) {
          const row = document.createElement("div");
          row.className = "row";

          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = isSeedSelected(f.id);
          cb.onchange = () => { void toggleSeedSelected(f.id); };
          row.appendChild(cb);

          const meta = document.createElement("div");
          meta.className = "meta";
          const label = document.createElement("div");
          label.className = "label";
          label.textContent = f.label || "(untitled)";
          meta.appendChild(label);
          const sub = document.createElement("div");
          sub.className = "sub";
          sub.textContent = `${f.createdAt}`;
          meta.appendChild(sub);
          row.appendChild(meta);

          const actions = document.createElement("div");
          actions.className = "actions";
          const recipeBtn = document.createElement("button");
          recipeBtn.textContent = "Recipe";
          recipeBtn.onclick = () => exportFavoriteRecipeJson(f);
          actions.appendChild(recipeBtn);
          const pngBtn = document.createElement("button");
          pngBtn.textContent = "PNG";
          pngBtn.onclick = () => { void exportFavoritePng(f); };
          actions.appendChild(pngBtn);
          const del = document.createElement("button");
          del.textContent = "Delete";
          del.onclick = () => { void removeFavorite(f.id); };
          actions.appendChild(del);
          row.appendChild(actions);

          list.appendChild(row);
        }
      }

      body.appendChild(list);
      modal.appendChild(body);
      back.appendChild(modal);
      el.appendChild(back);body.scrollTop=priorScroll;
    }
    if (pendingFocusRestore && focusCandidateId === null && !libraryOpen) {
      // A rebuild (e.g. the interaction-release render) landed after a modal
      // close restored focus; re-apply the restore to the rebuilt opener.
      const key = pendingFocusRestore;
      pendingFocusRestore = null;
      applyFocusKey(key);
    }
    decorateMosaicChrome(el);
    // R278: a rebuild repaints canvases from the static frames; make
    // every cycle frame repaint its cycled appearance on the next tick
    // instead of waiting for its next quantum boundary.
    if (cycleFrames.size) { for (const f of cycleFrames.values()) f.lastQuantum = -1; ensureCycleLoop(); }
  }

  render();
  return el;
}
