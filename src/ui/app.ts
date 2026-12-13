import { decorateMosaicChrome } from "./chrome.mjs";
import type { Candidate, CandidateStatus, GenerationState, Pace, Playback, GASettingsSnapshot } from "../core/types";
import { paceProfile } from "../core/pace";
import { renderEvolutionLenses, renderCandidateRadar, readLensLayout, saveLensLayout, previewMetrics, type LensState } from "./evolution-lenses";
import { advanceDisplayedStage, nextStageTime, StageJournal, clampDwell, presentationComplete, type PresentationStage, type PresentationRecord } from "./lens-presentation";
import { WorkerPool } from "../workers/pool";
import type { RenderJob, MainMessage } from "../workers/protocol";
import { XorShift32, mixU32 } from "../core/prng";
import { randomGenome, advanceGeneration, type GeneticTrace, type FitnessSelection } from "../core/ga";
import {evaluateFitnessRings,summarizeFitnessFilters,normalizeFitnessObjectives,type FitnessObjective} from "../core/fitness-objectives";
import {collectFitnessOracle,FITNESS_ORACLE_VERSION,FitnessOracleStale} from "../core/fitness-oracle";
import {summarizePopulationMeasurements,type PopulationMeasurement} from "../core/population-measurements";
import {editQ16Genome,geneName,geneLockReason,decodedDeltas} from "../core/genome-editor";
import {renderGeneticReplay,type GeneticReplayWidget} from "./genetic-replay";
import { makeRecipe } from "../core/recipe";
import { putFavorite, listFavorites, deleteFavorite, getSetting, putSetting, importFavoritesBatch, type FavoriteRecord } from "../storage/db";
import { deriveSessionSeedFromFavorites } from "../core/session-seed";
import { canAutoAdvance, canManualNext, type AdvanceGate } from "../core/ux-gating";
import { suspendEvolutionForDetail, restoreEvolutionAfterDetail, type DetailResume } from "../core/detail-focus";
import { describeEvolutionCycle, type EvolutionCycleView } from "../core/evolution-cycle-view";
import { parseRecipe, recipeGenomeU16 } from "../core/recipe";
import { getEngine } from "../engines/registry";
import {assertRenderRequest} from "../core/render-contract.mjs";
import { ATELIER_FAMILIES, ATELIER_PALETTES, atelierParents, initialAtelierGenome } from "../engines/mosaic/studio";
import { SYMBOLS, TECHNIQUES as EMBLEM_TECHNIQUES, MATERIALS as EMBLEM_MATERIALS, decode as decodeEmblem } from "../engines/mosaic/emblems.mjs";
import { CATALOG,HERALDRY_OPTIONS,TECHNIQUES as MOTIF_TECHNIQUES,MATERIALS as MOTIF_MATERIALS,PALETTES as MOTIF_PALETTES,decode as decodeMotif,noveltyKey as motifNoveltyKey } from "../engines/mosaic/motif-lab.mjs";
import { validateHeraldry } from "../engines/mosaic/motif-shapes.mjs";
import { SUBJECTS as CRAFT_FAMILIES,TECHNIQUES as CRAFT_TECHNIQUES,MATERIALS as CRAFT_MATERIALS,PALETTE_NAMES as CRAFT_PALETTES,mosaicNoveltyKey } from "../engines/mosaic/v3";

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
  const fitnessStorageKey=`evoforge:fitness-rings-v1:${engineRef.engineId}@${engineRef.engineVersion}`;
  function readFitness():FitnessObjective[]{
    try{return normalizeFitnessObjectives(JSON.parse(localStorage.getItem(fitnessStorageKey)||"[]"));}
    catch{return [];}
  }
  let fitnessObjectives=readFitness(),fitnessRevision=0;
  function setFitness(next:FitnessObjective[]){
    fitnessRevision++;
    fitnessOracleFault=null;
    fitnessObjectives=normalizeFitnessObjectives(next);
    try{localStorage.setItem(fitnessStorageKey,JSON.stringify(fitnessObjectives));}
    catch{/* local persistence is optional; current session is still effective */}
    setLastAction(fitnessObjectives.length?
      `${fitnessObjectives.length} fitness ring(s) active for next breeding`:
      "Fitness rings cleared · manual favorites only");
    render();
  }
  const el = document.createElement("div");
  if(atelier)el.classList.add("atelier");

  let playback: Playback = "paused";
  let pace: Pace = atelier ? "slow" : "medium";
  let reviewSeconds=12;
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
  let fitnessAdjudicating=false,selectionRevision=0;
  let fitnessOracleFault:string|null=null;
  let readyTimer: number | null = null;
  let readyTicker: number | null = null;
  let readyDeadline: number | null = null;
  let generationImpact = "Star favorites to guide breeding. Open stars are not selected.";
  const candidateFavoriteIds=new Map<string,string>();
  const candidateGeneUndo=new Map<string,Uint16Array>();
  const geneEditsInFlight=new Set<string>();
  const lastGeneticTraces=new Map<string,GeneticTrace>();
  let lastFitnessSelection:FitnessSelection|null=null;
  let previousPopulation:PopulationMeasurement|null=null;
  let comparisonConfig:string|null=null;
  let precedingFitnessPolicy="no fitness rings";
  let activeReplay:GeneticReplayWidget|null=null;
  let genomeEditorOpen=false,mathReplayOpen=false;
  let lastGeneEditMessage:string|null=null;
  const favoriteInFlight=new Set<string>();

  let gen: GenerationState = { generationId, renderIntentId, candidates: [] };
  const thumbMap = new Map<string, { w:number; h:number; rgba: Uint8ClampedArray; status: "gen"|"ready"|"err" }>();
  let focusCandidateId: string | null = null;
  let focusResume: DetailResume | null = null;
  let resumedReviewDelayMs: number | null = null;
  let pausedReviewRemainingMs: number | null = null;
  let radarCandidateId: string | null = null;
  let focusRender: { candidateId: string; w:number; h:number; rgba: Uint8ClampedArray; status: "gen"|"ready"|"err" } | null = null;

  const compactLens=window.matchMedia("(max-width: 999px)");
  const lensState:LensState={ringsOpen:true,radarOpen:true,selected:null,filters:[],stage:0,...readLensLayout(),pipelineMode:"live",combined:false};
  // Both population views live in expanded focus; small screens stack them below the artwork.
  lensState.ringsOpen=true;lensState.radarOpen=true;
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
  let designExpanded=true;
  compactLens.addEventListener("change",()=>{if(el.isConnected)render();});
  document.addEventListener("visibilitychange",()=>{if(!el.isConnected)return;presentationLast=null;stopPresentationTimer();stopHistoryTimer();cancelReadyTimer();render();});
  // First session seed is derived from favorites (if any). App() can't be async, so bootstrap.
  void startNewSession();

  function workerCountFromPace(p: Pace): number {
    const cores = navigator.hardwareConcurrency || 4;
    const cap = p === "ultra" ? 8 : p === "fast" ? 6 : p === "medium" ? 4 : 3;
    return Math.max(1, Math.min(cap, cores, matchMedia('(pointer: coarse) and (max-width: 900px)').matches ? 2 : 8));
  }

  async function startNewSession() {
    selectionRevision++;
    fitnessOracleFault=null;
    cancelReadyTimer();
    // Fixed subject/seed edits close detail and recover its previous evolution mode.
    if(focusResume){playback=focusResume.playback;focusResume=null;}
    resumedReviewDelayMs=null;
    pausedReviewRemainingMs=null;
    focusCandidateId = null;
    focusRender = null;
    candidateFavoriteIds.clear();
    candidateGeneUndo.clear();geneEditsInFlight.clear();
    lastGeneticTraces.clear();lastFitnessSelection=null;lastGeneEditMessage=null;
    previousPopulation=null;comparisonConfig=null;precedingFitnessPolicy="no fitness rings";
    genomeEditorOpen=false;mathReplayOpen=false;
    generationImpact="Star favorites to guide breeding. Open stars are not selected.";

    const request=++sessionRequest;
    generationIndex = 0;
    refineHold = false;
    generationId++;
    renderIntentId = 0;
    gen={generationId,renderIntentId,candidates:[]};
    thumbMap.clear();
    activeFocusJob=null;
    replaceGalleryPool();
    render();

    const favs = await listFavorites();
    const ids = await getSetting<any>(SEED_FAVORITE_IDS_KEY);
    if(request!==sessionRequest)return;
    seedFavoriteIds = Array.isArray(ids) ? ids.slice() : null;
    const selectedIds=seedFavoriteIds;
    const selected = selectedIds === null ? favs : favs.filter(f => selectedIds.includes(f.id));
    const compatible=atelier?selected.filter(f=>f.recipeJson?.engineId===engineId&&f.recipeJson?.engineVersion===engineVersion&&(!emblem||f.recipeJson?.engineConfig?.symbolId===engineConfig.symbolId)&&(!motif||sameMotif(f.recipeJson?.engineConfig??{}))):selected;
    let parents:Uint16Array[]=[];
    if(emblem){
      const unique=new Map<string,Uint16Array>();
      for(const f of compatible){try{const recipe=parseRecipe(f.recipeJson),g=recipeGenomeU16(recipe);const p=decodeEmblem(g,recipe.engineConfig);g[0]=Math.floor((p.technique+.5)*65536/4);g[1]=Math.floor((p.material+.5)*65536/3);unique.set(Array.from(g,n=>n.toString(16).padStart(4,"0")).join(""),g);}catch{/* invalid recipe */}}
      parents=[...unique.keys()].sort().map(k=>unique.get(k)!);
    }else if(motif||craft){
      const unique=new Map<string,Uint16Array>();
      const q=(v:number,n:number)=>Math.floor((v+.5)*65536/n);
      for(const f of compatible){try{
        const recipe=parseRecipe(f.recipeJson),g=recipeGenomeU16(recipe);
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
      // Already completed receipts for unchanged candidates remain valid when
      // editing one genome; only invalidated and pending jobs are resubmitted.
      if(thumbMap.has(c.id))continue;
      thumbMap.set(c.id,{w:intent.width,h:intent.height,
        rgba:new Uint8ClampedArray(intent.width*intent.height*4),status:"gen"});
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
        intent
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
      intent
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
      if (msg.type === "result") thumbMap.set(msg.candidateId, { w: msg.width, h: msg.height, rgba: msg.rgba, status: "ready" });
      else {
        const cur = thumbMap.get(msg.candidateId);
        if (cur) thumbMap.set(msg.candidateId, { ...cur, status: "err" });
      }
    } else if (msg.slot === "focus") {
      if (focusCandidateId !== msg.candidateId || activeFocusJob!==msg.jobId) return;
      if (!focusRender || focusRender.candidateId !== msg.candidateId) return;
      if (msg.type === "result") focusRender = { candidateId: msg.candidateId, w: msg.width, h: msg.height, rgba: msg.rgba, status: "ready" };
      else focusRender = { ...focusRender, status: "err" };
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

  function pickedCount(): number { return gen.candidates.filter(c => c.status === "picked").length; }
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
    const heading=document.createElement("div");heading.className="stage-transport-heading";heading.textContent=journal.reviewing?"Stage replay · frame "+(journal.index+1)+" / "+journal.length+" · evolution paused":"Advanced: stage replay (visual only, does not breed)";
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
    const rate=document.createElement("label");rate.className="stage-interval";const label=document.createElement("span");label.textContent="Stage interval";const range=document.createElement("input");range.type="range";range.min="250";range.max="10000";range.step="50";range.value=String(stageInterval());range.setAttribute("aria-label","Stage interval");range.dataset.lensFocus="timeline-interval";
    const output=document.createElement("output");const show=()=>{output.textContent=(stageInterval()/1000).toFixed(2)+" s";range.setAttribute("aria-valuetext",output.textContent+" per stage");};show();
    range.oninput=()=>{lensState.stageMs=clampDwell(Number(range.value));show();stopHistoryTimer();};
    range.onchange=()=>{saveLensLayout(lensState);commitInteraction();render();};rate.append(label,range,output);
    section.dataset.options=String(timelineOptionsExpanded);
    const options=document.createElement("button");options.type="button";options.className="stage-options-toggle";options.textContent=timelineOptionsExpanded?"Hide stage replay":"Show stage replay";options.setAttribute("aria-label","Show or hide stage replay and timing controls");options.setAttribute("aria-expanded",String(timelineOptionsExpanded));options.dataset.lensFocus="stage-options";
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

  function cancelReadyTimer() {
    if (readyTimer !== null) { clearTimeout(readyTimer); readyTimer = null; }
    if (readyTicker !== null) { clearInterval(readyTicker); readyTicker=null; }
    readyDeadline=null;
  }
  function cycleView():EvolutionCycleView {
    const total=gen.candidates.length;
    const ready=gen.candidates.filter(c=>thumbMap.get(c.id)?.status==="ready").length;
    const failed=gen.candidates.filter(c=>thumbMap.get(c.id)?.status==="err").length;
    const remaining=readyDeadline!==null?Math.max(0,readyDeadline-performance.now())
      :focusResume?.remainingReviewMs??pausedReviewRemainingMs??resumedReviewDelayMs;
    const view=describeEvolutionCycle({
      generation:generationIndex,total,ready,failed,selectedParents:pickedCount(),
      playback,inspecting:focusCandidateId!==null,reviewingHistory:journal.reviewing,
      renderingHeld:refineHold,reviewDurationMs:reviewSeconds*1000,
      remainingReviewMs:remaining
    });
    if(fitnessAdjudicating)return {...view,heading:"Checking fixed-fidelity fitness",
      detail:"Comparing actual candidate genomes under one fixed 256×144, LOD 2 rendering contract; Preview Quality does not affect breeding.",
      progressValue:null,progressLabel:"Fitness scoring underway; fixed evaluation, time not estimated"};
    if(fitnessOracleFault)return {...view,heading:"Fitness check blocked · evolution paused",
      detail:"The fixed-fidelity fitness calculation failed. No generation advanced; select Next generation to retry.",
      progressValue:null,progressLabel:"Fitness evaluation failed; no artificial progress"};
    return view;
  }
  function refreshAdvanceStatus() {
    const view=cycleView();
    const status=el.querySelector<HTMLElement>(".advance-status");
    if(status)status.textContent=view.heading;
    const note=el.querySelector<HTMLElement>(".cycle-phase-detail");
    if(note)note.textContent=view.detail;
    const progress=el.querySelector<HTMLProgressElement>(".cycle-progress");
    if(progress){
      progress.max=view.progressMax;
      if(view.progressValue===null)progress.removeAttribute("value");
      else progress.value=view.progressValue;
      progress.setAttribute("aria-label",view.progressLabel);
    }
  }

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
    if (refineHold || favoriteInFlight.size>0 || geneEditsInFlight.size>0 || fitnessAdjudicating) return "hold_refine";
    return "open";
  }

  function armReadyTimerIfNeeded() {
    const prof = paceProfile(pace);
    if (!canAutoAdvance({ playback, pace, gate: currentGate(), readyToAdvance: readyToAdvance() })) { cancelReadyTimer(); return; }
    // Preserve the exact deadline through status renders; expose the remaining time.
    if (readyTimer !== null) { refreshAdvanceStatus(); return; }
    const expectedGeneration = gen.generationId, expectedIntent = gen.renderIntentId;
    const delayMs=resumedReviewDelayMs??reviewSeconds*1000;
    resumedReviewDelayMs=null;
    readyDeadline=performance.now()+delayMs;
    readyTicker=window.setInterval(()=>{if(!el.isConnected){cancelReadyTimer();return;}refreshAdvanceStatus();},500);
    readyTimer = window.setTimeout(() => {
      cancelReadyTimer();
      if (gen.generationId !== expectedGeneration || gen.renderIntentId !== expectedIntent) return;
      if (!canAutoAdvance({ playback, pace, gate: currentGate(), readyToAdvance: readyToAdvance() })) return;
      void advanceOneGeneration("automatic");
    }, delayMs);
    refreshAdvanceStatus();
  }

  async function advanceOneGeneration(trigger:"manual"|"automatic"="manual") {
    if(journal.reviewing||focusCandidateId!==null||favoriteInFlight.size||geneEditsInFlight.size||fitnessAdjudicating)return;
    if(!actualReady())return;
    if(trigger==="automatic"&&
      !canAutoAdvance({playback,pace,gate:currentGate(),readyToAdvance:readyToAdvance()}))return;
    if(trigger==="manual"&&
      !canManualNext({playback,pace,gate:currentGate(),readyToAdvance:actualReady()}))return;
    // A configured fitness filter requires actual, complete source measurements.
    // Never silently ignore a filter and breed from an unqualified population.
    const metricsBefore=gen.candidates.map(c=>{
      const p=thumbMap.get(c.id);return p?previewMetrics(p):null;
    });
    if(fitnessObjectives.length&&metricsBefore.some(x=>x===null)){
      setLastAction("Breeding blocked: fitness rings require all candidate images to be measured.");
      return;
    }
    const beforeGeneration=generationIndex;
    const fitnessActive=fitnessObjectives.length>0;
    const objectiveSnapshot=fitnessObjectives.map(o=>({...o}));
    const engineConfigSnapshot=structuredClone(engineConfig);
    const captured={generationId:gen.generationId,renderIntentId:gen.renderIntentId,
      fitnessRevision,selectionRevision,playback};
    const isCurrent=()=>gen.generationId===captured.generationId&&
      gen.renderIntentId===captured.renderIntentId&&
      fitnessRevision===captured.fitnessRevision&&selectionRevision===captured.selectionRevision&&
      playback===captured.playback&&focusCandidateId===null&&!libraryOpen&&!document.hidden;
    const scores:Record<string,number>={};
    let passSummary:{passingIds:string[]}={passingIds:[]};
    cancelReadyTimer();
    if(fitnessActive){
      fitnessAdjudicating=true;
      fitnessOracleFault=null;
      setLastAction("Checking fitness at fixed 256×144, LOD 2 (not Preview Quality)…");
      render();
      try{
        const eligible=gen.candidates.filter(c=>c.status==="normal"||c.status==="picked");
        const records=eligible.length?
          await collectFitnessOracle(eligible.map(c=>({id:c.id,genomeQ16:c.genomeQ16})),
            (g,intent)=>renderAuxRGBA({engineId:engineRef.engineId,engineVersion:engineRef.engineVersion,
              genomeQ16:g,engineConfig:engineConfigSnapshot,intent}),
            image=>previewMetrics({w:image.width,h:image.height,rgba:image.rgba,status:"ready"}),
            isCurrent):[];
        if(!isCurrent())throw new FitnessOracleStale();
        const measured=records.map(record=>({id:record.id,metrics:record.metrics}));
        for(const record of records){
          const result=evaluateFitnessRings(record.metrics,objectiveSnapshot);
          if(!result)throw new Error("Missing fixed-fidelity fitness score for "+record.id);
          scores[record.id]=result.score;
        }
        passSummary=summarizeFitnessFilters(measured,objectiveSnapshot);
      }catch(error){
        if(error instanceof FitnessOracleStale)return;
        fitnessOracleFault=String(error);
        playback="paused"; // Fail closed; manual Next explicitly retries.
        setLastAction("Fitness check failed; evolution paused. Retry with Next generation.");
        console.warn("EvoForge fitness oracle blocked breeding",error);
        return;
      }finally{
        fitnessAdjudicating=false;
        if(!isCurrent()||fitnessOracleFault){if(el.isConnected)render();}
      }
    }
    if(!isCurrent())return;
    if(fitnessOracleFault&&!fitnessActive)fitnessOracleFault=null;
    cancelReadyTimer();
    focusCandidateId=null;
    focusResume=null;
    resumedReviewDelayMs=null;
    pausedReviewRemainingMs=null;
    focusRender=null;
    generationIndex++;
    generationId++;
    renderIntentId=0;

    // Radar observes actual preview raster outcomes independently; fitness
    // receives ONLY the fixed-intent oracle measurements above.
    previousPopulation=summarizePopulationMeasurements(beforeGeneration,metricsBefore);
    comparisonConfig=JSON.stringify({engineConfig:engineConfigSnapshot,pace});
    precedingFitnessPolicy=fitnessActive
      ?objectiveSnapshot.map(o=>o.metric+(o.goal==="higher"?" ≥ ":" ≤ ")+Math.round(o.target*100)+"%").join(" AND ")+
        " · "+FITNESS_ORACLE_VERSION
      :"no fitness rings";
    const out=advanceGeneration({
      sessionSeed:atelier?effectiveSessionSeed:sessionSeed,generationIndex:generationIndex-1,
      candidates:gen.candidates,settings,...(atelier?{engine}:{}),
      ...(novelty?{noveltyKey:novelty}:{}),
      ...(fitnessActive?{fitnessScores:scores,fitnessPassingIds:passSummary.passingIds}:{}),
      traceLimit:gen.candidates.length
    });
    lastGeneticTraces.clear();
    for(const trace of out.traces??[])lastGeneticTraces.set(trace.childId,trace);
    lastFitnessSelection=out.fitnessSelection??null;
    candidateGeneUndo.clear();
    genomeEditorOpen=false;mathReplayOpen=false;
    const impact=out.selectionImpact;
    generationImpact=impact.starredParents
      ? `Gen ${generationIndex}: ${impact.starredParents} favorite parent(s) → ${impact.retainedFavorites} retained, ${impact.descendantsFromFavorites} offspring, ${impact.newBlood} new blood${impact.retiredFavorites?`, ${impact.retiredFavorites} retired`:""}.`
      : `Gen ${generationIndex}: no favorites chosen; the available population bred normally (${impact.newBlood} new blood).`;
    if(out.fitnessSelection){
      generationImpact+=` Fitness filters: ${out.fitnessSelection.passingIds.length} pass, ${out.fitnessSelection.filteredOutIds.length} excluded; `+
        `breeding parents: ${out.fitnessSelection.selectedParentIds.join(", ")||"none (new blood only)"}.`;
      if(out.fitnessSelection.starredExcludedIds.length)
        generationImpact+=` Starred designs failing filters cannot breed: ${out.fitnessSelection.starredExcludedIds.join(", ")}.`;
    }
    gen = { generationId, renderIntentId, candidates: out.nextCandidates };
    for(const id of candidateFavoriteIds.keys())if(!gen.candidates.some(c=>c.id===id&&c.status==="picked"))candidateFavoriteIds.delete(id);
    activeFocusJob=null;
    replaceGalleryPool();

    thumbMap.clear();
    scheduleThumbs();
    render();
  }

  function refreshDesign() {
    // A refinement edit made in expanded focus must not unexpectedly close the view.
    cancelReadyTimer();resumedReviewDelayMs=null;pausedReviewRemainingMs=null;refineHold=false;focusRender=null;
    activeFocusJob=null;
    replaceGalleryPool();
    renderIntentId++;gen={...gen,renderIntentId};
    thumbMap.clear();scheduleThumbs();
    if(focusCandidateId)scheduleFocusRender(focusCandidateId);
    render();
  }

  function setPlayback(p: Playback) {
    if(p==="playing"){journal.live();historyDirection=0;stopHistoryTimer();presentationLast=null;}
    const remaining=readyDeadline!==null?Math.max(0,readyDeadline-performance.now()):resumedReviewDelayMs;
    if(p==="paused"&&playback==="playing"){
      pausedReviewRemainingMs=remaining;
      resumedReviewDelayMs=null;
    }else if(p==="playing"&&playback==="paused"){
      if(pausedReviewRemainingMs!==null)resumedReviewDelayMs=pausedReviewRemainingMs;
      pausedReviewRemainingMs=null;
    }
    playback=p;
    cancelReadyTimer();
    if(p==="playing"&&pace==="manual"){setPace("medium");return;}
    render();
  }

  function setPace(newPace: Pace) {
    pausedReviewRemainingMs=null;
    resumedReviewDelayMs=null;
    pace = newPace;
    if (newPace === "manual") playback = "paused";
    refineHold = playback === "playing" && gen.candidates.length > 0;

    activeFocusJob=null;
    replaceGalleryPool();

    renderIntentId++;
    gen = { ...gen, renderIntentId };
    // A new intent cannot inherit ready receipts from the old raster budget.
    thumbMap.clear();
    scheduleThumbs();
    if (focusCandidateId) {
      focusRender = null;
      scheduleFocusRender(focusCandidateId);
    }

    cancelReadyTimer();
    render();
  }

  // The only candidate-level preference: the filled star both guides reproduction
  // and saves the design for reuse. Removing the star undoes this session's saved item.
  async function toggleFavorite(c: Candidate) {
    if(journal.reviewing || c.status==="retired" || favoriteInFlight.has(c.id))return;
    if(!gen.candidates.some(item=>item.id===c.id))return;
    const origin=gen.generationId,previousStatus=c.status,selected=c.status!=="picked";
    const savedId=candidateFavoriteIds.get(c.id);
    favoriteInFlight.add(c.id);
    toggleCandidateStatus(c.id,selected?"picked":"normal");
    setLastAction(selected?"★ Favorite selected · next-generation parent":"☆ Favorite removed");
    try {
      if(selected){
        const prof=paceProfile(pace);
        const recipe=makeRecipe({
          engineId:engineRef.engineId,engineVersion:engineRef.engineVersion,
          genomeQ16:c.genomeQ16,engineConfig:{...engineConfig},
          renderIntent:{kind:"full",width:1920,height:1080,lod:Math.max(2,prof.lod),format:"png"},
          provenance:{sessionSeed,...(atelier?{effectiveSessionSeed}:{}),generationIndex,gaSettings:settings}
        });
        const rec:FavoriteRecord={id:crypto.randomUUID(),createdAt:new Date().toISOString(),
          label:`${engine.spec().displayName} g${generationIndex}`,
          tags:motif?[String(engineConfig.motifId)]:craft?[CRAFT_PALETTES[(engine.decode(c.genomeQ16,engineConfig) as {palette:number}).palette]]:emblem?[String(engineConfig.symbolId)]:atelier?[String((engine.decode(c.genomeQ16,engineConfig) as {paletteId:string}).paletteId)]:[],
          recipeJson:recipe};
        await putFavorite(rec);
        if(gen.generationId===origin)candidateFavoriteIds.set(c.id,rec.id);
      }else if(savedId){
        await deleteFavorite(savedId);
        if(gen.generationId===origin)candidateFavoriteIds.delete(c.id);
      }
      if(libraryOpen)await refreshLibrary();
    }catch(error){
      if(gen.generationId===origin)toggleCandidateStatus(c.id,previousStatus);
      setLastAction("Favorite update failed; selection restored");
      console.warn("EvoForge favorite persistence failed",error);
    }finally{
      favoriteInFlight.delete(c.id);
      if(el.isConnected)render();
    }
  }

  async function applyCandidateGenome(id:string,index:number,value:number,undo=false){
    const candidate=gen.candidates.find(c=>c.id===id);
    if(!candidate||candidate.status==="retired"||journal.reviewing||geneEditsInFlight.has(id))return;
    const origin=gen.generationId,intent=gen.renderIntentId;
    const before=candidate.genomeQ16;
    const originalUndo=candidateGeneUndo.get(id);
    let next:Uint16Array;
    try{
      next=undo&&originalUndo?originalUndo.slice():
        editQ16Genome(before,index,value,engine.repair?.bind(engine));
      if(next.every((v,i)=>v===before[i])){
        setLastAction("Gene is unchanged");return;
      }
    }catch(error){setLastAction("Gene edit rejected: "+String(error));return;}
    geneEditsInFlight.add(id);
    cancelReadyTimer();
    setLastAction("Applying candidate gene changes…");
    try{
      const changed=decodedDeltas(engine.decode(before,engineConfig),engine.decode(next,engineConfig));
      const savedId=candidateFavoriteIds.get(id);
      if(savedId){
        const saved=(await listFavorites()).find(f=>f.id===savedId);
        if(!saved)throw Error("Selected favorite record missing; cannot alter saved genome");
        const recipe=makeRecipe({
          engineId:engineRef.engineId,engineVersion:engineRef.engineVersion,
          genomeQ16:next,engineConfig:{...engineConfig},
          renderIntent:saved.recipeJson.renderIntent,
          provenance:{...saved.recipeJson.provenance,editedCandidate:id,editedGene:index}
        });
        if(gen.generationId!==origin||gen.renderIntentId!==intent)throw Error("Generation changed during edit");
        await putFavorite({...saved,recipeJson:recipe});
      }
      if(gen.generationId!==origin||gen.renderIntentId!==intent)throw Error("Generation changed during edit");
      if(!undo&&!candidateGeneUndo.has(id))candidateGeneUndo.set(id,before.slice());
      if(undo)candidateGeneUndo.delete(id);
      selectionRevision++;
      renderIntentId++;
      gen={...gen,renderIntentId,candidates:gen.candidates.map(c=>
        c.id===id?{...c,genomeQ16:next.slice()}:c)};
      for(const [cid,receipt] of thumbMap)
        if(cid===id||receipt.status!=="ready")thumbMap.delete(cid);
      activeFocusJob=null;focusRender=null;
      refineHold=false;resumedReviewDelayMs=null;pausedReviewRemainingMs=null;
      scheduleThumbs();
      if(focusCandidateId===id)scheduleFocusRender(id);
      lastGeneEditMessage=changed.length
        ? `${geneName(engineRef.engineId,engineRef.engineVersion,index)}: ${changed.slice(0,4)
            .map(d=>d.name+" "+d.before+" → "+d.after).join("; ")}`
        : "Raw Q16 genome changed. The decoded phenotype did not change under current settings.";
      setLastAction("Candidate genome updated · "+lastGeneEditMessage);
    }catch(error){
      setLastAction("Genome edit not applied: "+String(error));
    }finally{
      geneEditsInFlight.delete(id);
      if(el.isConnected)render();
    }
  }

  function toggleCandidateStatus(id: string, next: CandidateStatus) {
    if(journal.reviewing)return;
    selectionRevision++;
    // Favoriting should not unexpectedly restart the elapsed review window.
    if(playback==="playing"&&readyDeadline!==null)
      resumedReviewDelayMs=Math.max(0,readyDeadline-performance.now());
    gen={...gen,candidates:gen.candidates.map(c=>c.id===id?{...c,status:next}:c)};
    cancelReadyTimer();
    render();
  }

  function openFocus(id: string) {
    if(!gen.candidates.some(c=>c.id===id))return;
    if(focusResume===null){
      const remaining=readyDeadline===null?pausedReviewRemainingMs??resumedReviewDelayMs:Math.max(0,readyDeadline-performance.now());
      const snapshot=suspendEvolutionForDetail(playback,gen.generationId,gen.renderIntentId,remaining);
      pausedReviewRemainingMs=null;
      focusResume=snapshot.resume;
      playback=snapshot.paused;
    }
    // Changing the inspected item must NOT replace the original saved Play/Pause mode.
    cancelReadyTimer();
    stopPresentationTimer();
    focusCandidateId=id;
    scheduleFocusRender(id);
    render();
  }

  function closeFocus() {
    cancelReadyTimer();
    const snapshot=focusResume;
    focusResume=null;
    activeFocusJob=null;
    focusCandidateId=null;
    focusRender=null;
    if(snapshot){
      const resumed=restoreEvolutionAfterDetail(snapshot,gen.generationId,gen.renderIntentId);
      playback=resumed.playback;
      if(playback==="paused")pausedReviewRemainingMs=resumed.remainingReviewMs;
      else resumedReviewDelayMs=resumed.remainingReviewMs;
    }
    // Only automatic generation advancement was suspended; detail inspection and edits stayed available.
    render();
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
    for(const [cid,saved] of candidateFavoriteIds)if(saved===id){
      candidateFavoriteIds.delete(cid);
      if(gen.candidates.some(c=>c.id===cid&&c.status==="picked"))toggleCandidateStatus(cid,"normal");
    }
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
      const genomeQ16 = recipeGenomeU16(recipe);
      const intent=recipe.renderIntent;
      assertRenderRequest(getEngine(recipe.engineId,recipe.engineVersion).spec(),genomeQ16,recipe.engineConfig,intent);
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
    activeReplay?.dispose();activeReplay=null;
    syncPresentation();
    if(currentGate()!=="open")stopPresentationTimer();
    if(!journal.reviewing||interactionHeld||focusCandidateId!==null||libraryOpen||document.hidden)stopHistoryTimer();
    const lensFocus=el.contains(document.activeElement)?document.activeElement?.getAttribute("data-lens-focus"):null;
    for(const p of el.querySelectorAll<HTMLElement>(".lens-pane"))lensScroll.set(p.id,p.scrollTop);
    const priorScroll=el.querySelector<HTMLElement>(".modalBody")?.scrollTop??0;
    el.innerHTML = "";

    const header = document.createElement("div");
    header.className = "header";

    const title = document.createElement("div");
    title.className="gallery-title";
    title.innerHTML = `<b>${motif?"Motif & Heraldry Lab":craft?"Mosaic Atelier - Craft Lab":emblem?"Emblems & Heraldry":atelier?"Mosaic Atelier":"EvoForge — Legacy Mosaic"}</b> <span class="small">Gen ${generationIndex}</span>`;
    header.appendChild(title);

    const controls = document.createElement("div");
    controls.className = "controls";
    const cluster=(name:string,cssClass:string)=>{
      const section=document.createElement("section");section.className="control-cluster "+cssClass;
      section.setAttribute("aria-label",name);
      const heading=document.createElement("h2");heading.className="cluster-heading";heading.textContent=name;section.appendChild(heading);
      controls.appendChild(section);return section;
    };
    const evolveCluster=cluster("Evolution","cluster-evolution");
    const sessionCluster=cluster("Session","cluster-session");
    // Detailed controls are created each render but mounted only in expanded candidate focus.
    const timingPanel=document.createElement("section");timingPanel.className="focus-timing";
    timingPanel.setAttribute("aria-label","Evolution review and rendering settings");
    let designPanel:HTMLElement|null=null;
    if(atelier){
      const designControls=document.createElement('div');designControls.className='design-controls design-panel';designControls.id='mosaic-design-controls';designControls.hidden=!designExpanded;
      designPanel=designControls;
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
    playBtn.textContent=playback==="playing"?"Pause evolution":"Play evolution";
    playBtn.setAttribute("aria-pressed",String(playback==="playing"));
    playBtn.title=playback==="playing"?"Stop automatic generation advancement":"Automatically advance after previews and review delay";
    playBtn.onclick = () => {setPlayback(playback==="playing"?"paused":"playing");setLastAction(playback==="playing"?"Automatic generations running":"Automatic generations paused");};
    evolveCluster.appendChild(playBtn);

    const paceSel = document.createElement("select");
    paceSel.setAttribute("aria-label","Preview quality");
    paceSel.title="Rendering detail, independent of review speed";
    for (const p of ["slow","medium","fast","ultra"] as Pace[]) {
      const opt = document.createElement("option");
      opt.value = p; opt.textContent = ({slow:"High detail",medium:"Balanced",fast:"Quick preview",ultra:"Lowest detail",manual:"Manual"})[p]; if (p === pace) opt.selected = true;
      paceSel.appendChild(opt);
    }
    paceSel.onchange = () => setPace(paceSel.value as Pace);
    timingPanel.appendChild(paceSel);
    const speed=document.createElement("div");speed.className="review-speed";
    const slow=document.createElement("span");slow.textContent="Long wait";const fast=document.createElement("span");fast.textContent="Short wait";
    const slider=document.createElement("input");slider.type="range";slider.min="0";slider.max="59";slider.step="1";slider.value=String(60-reviewSeconds);slider.setAttribute("aria-label","Review time after previews finish");slider.setAttribute("aria-valuetext",reviewSeconds+" seconds after previews finish");
    const reading=document.createElement("output");reading.textContent=reviewSeconds+"s after previews";
    slider.oninput=()=>{reviewSeconds=60-Number(slider.value);reading.textContent=reviewSeconds+"s after previews";slider.setAttribute("aria-valuetext",reviewSeconds+" seconds after previews finish");cancelReadyTimer();};slider.onchange=()=>{cancelReadyTimer();if(!interactionHeld)render();};
    speed.append(slow,slider,fast,reading);timingPanel.append(speed);

    const nextBtn = document.createElement("button");
    nextBtn.textContent = "Next generation";
    nextBtn.title="Use the current starred favorites as parents; available when previews are complete";
    nextBtn.disabled=gen.candidates.length===0 || !canManualNext({playback,pace,gate:currentGate(),readyToAdvance:actualReady()});
    nextBtn.onclick=()=>{void advanceOneGeneration("manual");};
    evolveCluster.appendChild(nextBtn);

    const picked = document.createElement("div");
    picked.className="small picked-count";
    picked.setAttribute("role","status");
    picked.textContent=pickedCount()? `★ ${pickedCount()} favorite parent(s) selected`:"☆ No favorites · breed from the full population";
    evolveCluster.appendChild(picked);

    const libBtn = document.createElement("button");
    libBtn.textContent = "Library";
    libBtn.onclick = () => openLibrary();
    sessionCluster.appendChild(libBtn);

    const newBtn = document.createElement("button");
    newBtn.textContent = atelier?"New Seed":"New Session";
    newBtn.disabled=favoriteInFlight.size>0||geneEditsInFlight.size>0||fitnessAdjudicating;
    newBtn.onclick = () => { if(atelier)sessionSeed=(sessionSeed+1)>>>0; void startNewSession(); };
    sessionCluster.appendChild(newBtn);

    header.appendChild(controls);
    el.appendChild(header);

    const prof = paceProfile(pace);
    const latch=document.createElement("section");latch.className="advance-strip cycle-strip";
    latch.setAttribute("aria-label","Live evolutionary cycle");
    const cycle=cycleView();
    const stages=document.createElement("ol");stages.className="cycle-steps";
    stages.setAttribute("aria-label","Evolution lifecycle (read-only)");
    for(const [index,name] of ["Seed / breed","Render","Review & star"].entries()){
      const step=document.createElement("li");step.className="cycle-step";
      step.textContent=name;
      step.dataset.state=index<cycle.step?"complete":index===cycle.step?cycle.phase==="error"?"error":"active":"pending";
      if(index===cycle.step)step.setAttribute("aria-current","step");
      stages.append(step);
    }
    const status=document.createElement("span");status.className="advance-status";
    status.setAttribute("aria-live","off");status.textContent=cycle.heading;
    const progress=document.createElement("progress");progress.className="cycle-progress";
    progress.max=cycle.progressMax;
    if(cycle.progressValue!==null)progress.value=cycle.progressValue;
    progress.setAttribute("aria-label",cycle.progressLabel);
    const explanation=document.createElement("span");explanation.className="cycle-phase-detail";
    explanation.textContent=cycle.detail;
    const impact=document.createElement("span");impact.className="generation-impact";
    impact.hidden=generationIndex===0;
    impact.textContent="Previous cycle: "+generationImpact;
    latch.append(stages,status,progress,explanation,impact);el.append(latch);
    const notification=document.createElement("div");notification.className="gallery-notice";notification.setAttribute("role","status");notification.textContent=lastActionMsg??"";el.append(notification);
    armReadyTimerIfNeeded();

    const grid = document.createElement("div"); grid.className = "grid";
    grid.dataset.playback = playback; grid.dataset.pace = pace; grid.dataset.advanceGate = currentGate();
    grid.dataset.engineId=engineRef.engineId;grid.dataset.engineVersion=engineRef.engineVersion;grid.dataset.generation=String(gen.generationId);

    for (const c of gen.candidates) {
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
        ctx.fillStyle = "rgba(127,127,127,0.18)"; ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fillText(entry?.status === "err" ? "render error" : "…", 10, 20);
      }

      canvas.onclick = () => {if(c.status!=="retired")openFocus(c.id);};
      canvas.setAttribute("role","button");
      canvas.tabIndex=c.status==="retired"?-1:0;
      canvas.onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&c.status!=="retired"){e.preventDefault();openFocus(c.id);}};
      wrap.appendChild(canvas);

      if(c.status==="retired"){
        const badge=document.createElement("div");badge.className="badge retired";badge.textContent="RETIRED";card.appendChild(badge);
      }

      if (c.status === "retired") {
        const ov = document.createElement("div");
        ov.className = "overlay";
        ov.innerHTML = `<div class="small">out of turns (${c.age}/${c.maxAge})</div>`;
        card.appendChild(ov);
      }

      if(c.status!=="retired"){
        const star=document.createElement("button");
        star.type="button";star.className="candidate-star";
        star.textContent=c.status==="picked"?"★":"☆";
        star.setAttribute("aria-label",c.status==="picked"?"Remove favorite from breeding and Library":"Favorite this design for breeding and Library");
        star.setAttribute("aria-pressed",String(c.status==="picked"));
        star.title=c.status==="picked"?"Remove favorite":"Favorite: breed from this design and save it";
        star.disabled=journal.reviewing||favoriteInFlight.has(c.id);
        star.onclick=e=>{e.preventDefault();e.stopPropagation();void toggleFavorite(c);};
        wrap.appendChild(star);
      }

      card.appendChild(wrap);
      if(motif){const d=decodeMotif(c.genomeQ16,engineConfig);const name=document.createElement("div");name.className="atelier-caption";name.textContent=d.title+" · "+MOTIF_TECHNIQUES[d.technique]+" · "+MOTIF_MATERIALS[d.material];card.appendChild(name);}
      else if(craft){const d=engine.decode(c.genomeQ16,engineConfig) as {family:number;palette:number;technique:number;material:number};const name=document.createElement("div");name.className="atelier-caption";name.textContent=CRAFT_FAMILIES[d.family]+" · "+CRAFT_TECHNIQUES[d.technique]+" · "+CRAFT_MATERIALS[d.material];card.appendChild(name);}
      else if(emblem){const design=decodeEmblem(c.genomeQ16,engineConfig);const name=document.createElement("div");name.className="atelier-caption";name.textContent=design.title+" · "+EMBLEM_TECHNIQUES[design.technique]+" · "+EMBLEM_MATERIALS[design.material];card.appendChild(name);}
      else if(atelier){const design=engine.decode(c.genomeQ16,engineConfig) as {family:number;paletteId:string};const name=document.createElement("div");name.className="atelier-caption";name.textContent=ATELIER_FAMILIES[design.family]+" · "+design.paletteId;card.appendChild(name);}
      grid.appendChild(card);
    }

    // The tiled overview is deliberately only artwork, favorite stars and essential evolution.
    // Population diagnostics live in the expanded candidate, not alongside each grid tile.
    const recorded=journal.reviewing?journal.current:undefined;
    el.appendChild(grid);
    armPresentationTimer();armHistoryTimer();

    if (focusCandidateId) {
      const c = gen.candidates.find(x => x.id === focusCandidateId);
      if (!c) {
        // Candidate went away (new session/advance). Close focus defensively.
        focusCandidateId = null;
        focusRender = null;
        cancelReadyTimer();
        render();
        return;
      }
      const back = document.createElement("div");
      back.className = "modalBack";
      back.onclick = (e) => { if (e.target === back) closeFocus(); };

      const modal = document.createElement("div"); modal.className = "modal focus-modal";modal.setAttribute("role","dialog");modal.setAttribute("aria-label","Expanded candidate and refinement controls");modal.setAttribute("aria-modal","true");
      const mh = document.createElement("div"); mh.className = "modalHead";
      mh.innerHTML = `<b>Candidate details</b> <span class="small">${c.id}</span>`;
      const status=document.createElement("span");status.className="focus-playback-state";status.setAttribute("role","status");
      status.textContent=focusResume?.playback==="playing"?"Evolution paused for inspection · resumes on close":"Evolution paused for inspection · stays paused on close";
      const close = document.createElement("button"); close.textContent = "Close details"; close.onclick = () => closeFocus();
      const radarToggle=document.createElement("button");radarToggle.textContent=radarCandidateId===c.id?"Show artwork":"Candidate metrics";radarToggle.setAttribute("aria-expanded",String(radarCandidateId===c.id));radarToggle.title="Toggle individual raster metrics over the artwork";radarToggle.onclick=()=>{radarCandidateId=radarCandidateId===c.id?null:c.id;render();};mh.append(status,radarToggle,close); modal.appendChild(mh);

      const body = document.createElement("div"); body.className = "modalBody focus-modal-body";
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
      const frame=document.createElement("div");frame.className="focus-frame";frame.append(canvas2);const panel=renderCandidateRadar(src??undefined);panel.classList.toggle("open",radarCandidateId===c.id);panel.setAttribute("aria-hidden",String(radarCandidateId!==c.id));frame.append(panel);
      const media=document.createElement("div");media.className="focus-media";media.append(frame);
      const detail=document.createElement("aside");detail.className="focus-detail";detail.setAttribute("aria-label","Candidate refinement and settings");
      const heading=document.createElement("h2");heading.textContent="Refine and evolve this design";detail.append(heading);
      const explanation=document.createElement("p");explanation.className="focus-help";explanation.textContent="Star this candidate to use it as a parent while it remains alive and save it to your Library. Its genome influences offspring in the next generation; the current artwork does not change.";detail.append(explanation);
      const facts=document.createElement("p");facts.className="focus-facts";facts.textContent=`Gen ${generationIndex} · ${c.id} · Age ${c.age}/${c.maxAge} · ${c.status==="picked"?"★ Favorite parent":c.status==="retired"?"Retired":"☆ Not selected"}`;detail.append(facts);
      const impactInfo=document.createElement("p");impactInfo.className="focus-help";impactInfo.textContent="Previous generation: "+generationImpact;detail.append(impactInfo);
      const actions=document.createElement("div");actions.className="focus-actions";
      const items=gen.candidates,at=items.findIndex(x=>x.id===c.id);
      const action=(label:string,fn:()=>void,disabled=false)=>{const b=document.createElement("button");b.textContent=label;b.disabled=disabled;b.onclick=fn;actions.append(b);return b;};
      action("Previous",()=>openFocus(items[at-1].id),at===0);
      const starAction=action(c.status==="picked"?"★ Remove favorite":"☆ Favorite this design",()=>{void toggleFavorite(c);},journal.reviewing||c.status==="retired"||favoriteInFlight.has(c.id));
      starAction.setAttribute("aria-pressed",String(c.status==="picked"));
      starAction.title="Favorite star affects breeding and Library";
      action("Next image",()=>openFocus(items[at+1].id),at===items.length-1);
      detail.append(actions);
      const genomeEditor=document.createElement("details");genomeEditor.className="focus-genome-editor";
      genomeEditor.open=genomeEditorOpen;
      genomeEditor.addEventListener("toggle",()=>{genomeEditorOpen=genomeEditor.open;});
      const genomeTitle=document.createElement("summary");genomeTitle.textContent="Tune this candidate's genome (Q16)";
      genomeEditor.append(genomeTitle);
      const genomeExplanation=document.createElement("p");genomeExplanation.className="focus-help";
      genomeExplanation.textContent="These are this candidate's actual 16-bit inherited genes (0–65535). Editing a gene changes only this candidate and rerenders its artwork; Apply commits one gene. Session-wide design locks may hide a visible effect.";
      genomeEditor.append(genomeExplanation);
      if(lastGeneEditMessage){const notice=document.createElement("p");notice.className="genome-edit-feedback";notice.textContent=lastGeneEditMessage;genomeEditor.append(notice);}
      const undo=document.createElement("button");undo.type="button";undo.className="genome-undo";
      undo.textContent="Undo candidate genome edits";
      undo.disabled=!candidateGeneUndo.has(c.id)||geneEditsInFlight.has(c.id);
      undo.onclick=()=>{void applyCandidateGenome(c.id,0,0,true);};
      genomeEditor.append(undo);
      const geneRows=document.createElement("div");geneRows.className="genome-gene-rows";
      for(let geneIndex=0;geneIndex<c.genomeQ16.length;geneIndex++){
        const geneLabel=geneName(engineRef.engineId,engineRef.engineVersion,geneIndex);
        const row=document.createElement("div");row.className="genome-gene-row";
        const title=document.createElement("label");title.className="genome-gene-title";
        title.textContent=`${String(geneIndex+1).padStart(2,"0")} · ${geneLabel}`;
        const key=`gene-${c.id}-${geneIndex}`;title.htmlFor=key;row.append(title);
        const lock=geneLockReason(engineRef.engineId,engineRef.engineVersion,geneIndex,engineConfig);
        if(lock){const warning=document.createElement("p");warning.className="genome-gene-lock";warning.textContent=lock;row.append(warning);}
        const edit=document.createElement("div");edit.className="genome-gene-edit";
        const range=document.createElement("input");range.type="range";range.id=key;
        range.min="0";range.max="65535";range.step="1";range.value=String(c.genomeQ16[geneIndex]);
        range.setAttribute("aria-label",`${geneLabel}: raw 16-bit value`);
        const numeric=document.createElement("input");numeric.type="number";numeric.min="0";
        numeric.max="65535";numeric.step="1";numeric.value=range.value;
        numeric.setAttribute("aria-label",`${geneLabel}: precise raw Q16 value`);
        const feedback=document.createElement("output");feedback.className="genome-draft-effect";
        feedback.textContent=`Current raw value: ${range.value} / 65535`;
        const preview=()=>{
          const raw=Number(numeric.value);
          if(!Number.isInteger(raw)||raw<0||raw>65535){feedback.textContent="Enter a valid integer 0–65535";return;}
          try{
            const candidateGene=editQ16Genome(c.genomeQ16,geneIndex,raw,engine.repair?.bind(engine));
            const delta=decodedDeltas(engine.decode(c.genomeQ16,engineConfig),engine.decode(candidateGene,engineConfig));
            feedback.textContent=delta.length?
              "Preview of decoded changes: "+delta.slice(0,3).map(x=>x.name+" "+x.before+" → "+x.after).join("; "):
              "No decoded parameter changes under current settings; image may look unchanged.";
          }catch(error){feedback.textContent="Invalid gene edit: "+String(error);}
        };
        range.oninput=()=>{numeric.value=range.value;preview();};
        numeric.oninput=()=>{const v=Number(numeric.value);if(Number.isInteger(v)&&v>=0&&v<=65535)range.value=numeric.value;preview();};
        const apply=document.createElement("button");apply.type="button";apply.textContent="Apply gene";
        apply.disabled=journal.reviewing||c.status==="retired"||geneEditsInFlight.has(c.id);
        apply.setAttribute("aria-label",`Apply ${geneLabel} to this candidate only`);
        apply.onclick=()=>{void applyCandidateGenome(c.id,geneIndex,Number(numeric.value));};
        edit.append(range,numeric,apply);row.append(edit,feedback);geneRows.append(row);
      }
      genomeEditor.append(geneRows);detail.append(genomeEditor);
      const fine=document.createElement("details");fine.className="focus-refinement";fine.open=designExpanded;
      fine.addEventListener("toggle",()=>{designExpanded=fine.open;});
      const fineTitle=document.createElement("summary");fineTitle.textContent="Detailed controls and refinement";fine.append(fineTitle);
      const about=document.createElement("p");about.className="focus-help";about.textContent="Preview quality and review timing apply to all candidates. Changing family, palette or construction parameters redraws the entire current generation, not just this design. Changing the fixed subject or session seed starts a new session.";fine.append(about);
      const timingTitle=document.createElement("h3");timingTitle.textContent="Review timing and quality";fine.append(timingTitle,timingPanel);
      if(designPanel){designPanel.hidden=false;const designTitle=document.createElement("h3");designTitle.textContent="Design parameters (session-wide)";fine.append(designTitle,designPanel);}
      detail.append(fine);
      const lesson=document.createElement("details");lesson.className="focus-cycle-lesson";
      const lessonTitle=document.createElement("summary");lessonTitle.textContent="How does the next generation emerge?";lesson.append(lessonTitle);
      const lessonIntro=document.createElement("p");lessonIntro.textContent="EvoForge has real, separate computational steps. The strip above is not a continuous percentage of genetic work: it shows completed image jobs or review time, depending on the active phase.";lesson.append(lessonIntro);
      const lessonSteps=document.createElement("ol");
      for(const [name,meaning] of [
        ["Seed / breed","The first population is seeded. Later, the algorithm uses starred parents when available (otherwise other eligible candidates), may retain favorites within their age limit, and produces offspring using crossover, mutation and occasional new-blood genomes. This computation is an event, not a gradual visual buildup."],
        ["Render","Workers convert the resulting genomes into candidate artwork. Progress counts actually completed images; the remaining rendering time cannot be known reliably."],
        ["Review & star","You compare real mosaics and star designs that should influence the next breeding event. The countdown measures only this review window; Pause or expanded inspection stops automatic advancement."]
      ] as const){
        const li=document.createElement("li");const title=document.createElement("strong");title.textContent=name;
        li.append(title,document.createTextNode(" — "+meaning));lessonSteps.append(li);
      }
      lesson.append(lessonSteps);
      const outcome=document.createElement("p");outcome.className="focus-cycle-outcome";outcome.textContent=generationIndex===0?"Initial generation: no breeding event has yet occurred.":"Last completed breeding event: "+generationImpact;lesson.append(outcome);
      detail.append(lesson);
      const priorSelection=document.createElement("p");priorSelection.className="focus-fitness-evidence";
      priorSelection.textContent=lastFitnessSelection?
        `Last breeding: ${lastFitnessSelection.passingIds.length} passed all fitness rings; `+
        `${lastFitnessSelection.filteredOutIds.length} filtered out; parents ${lastFitnessSelection.selectedParentIds.join(", ")||"none; new blood generated"}.`:
        "Previous breeding used no active fitness-ring filters.";
      detail.append(priorSelection);
      activeReplay=renderGeneticReplay(lastGeneticTraces.get(c.id)??null,
        engineRef.engineId,engineRef.engineVersion);
      activeReplay.element.open=mathReplayOpen;
      activeReplay.element.addEventListener("toggle",()=>{mathReplayOpen=activeReplay?.element.open??false;});
      detail.append(activeReplay.element);
      const population=renderEvolutionLenses(
        recorded?.candidates??gen.candidates,recorded?.previews??thumbMap,lensState,
        ()=>{cancelReadyTimer();render();},openFocus,undefined,
        recorded?.stages??(activePresentation()?presentationStages:undefined),recorded,c.id,
        {objectives:fitnessObjectives,onChange:setFitness},
        {baseline:previousPopulation,comparable:comparisonConfig===JSON.stringify({engineConfig,pace}),
         policy:precedingFitnessPolicy,currentGeneration:generationIndex}
      );
      const populationHeading=document.createElement("h2");populationHeading.className="focus-population-heading";
      populationHeading.textContent="This design in the current population";
      const populationNote=document.createElement("p");populationNote.className="focus-help focus-population-note";
      populationNote.textContent="Fitness Rings define breeding eligibility. Population Radar measures the actual candidate images and compares generations. An observed change is not proof of which fitness rule caused it.";
      body.append(media,detail,populationHeading,populationNote,population);
      modal.appendChild(body);
      back.appendChild(modal);
      el.appendChild(back);
      for(const p of back.querySelectorAll<HTMLElement>(".lens-pane"))p.scrollTop=lensScroll.get(p.id)??0;
      if(lensFocus){const replacement=[...back.querySelectorAll<HTMLElement>("[data-lens-focus]")].find(e=>e.getAttribute("data-lens-focus")===lensFocus);replacement?.focus({preventScroll:true});}
      body.scrollTop=priorScroll;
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
    decorateMosaicChrome(el);
  }

  render();
  return el;
}
