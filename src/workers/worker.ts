import type { WorkerMessage, MainMessage } from "./protocol";
import { getEngine } from "../engines/registry";
import {assertRenderRequest} from "../core/render-contract.mjs";

self.onmessage = async (ev: MessageEvent<WorkerMessage>) => {
  const msg = ev.data;
  if (msg.type !== "render") return;
  try {
    const engine = getEngine(msg.engineId, msg.engineVersion);
    assertRenderRequest(engine.spec(),msg.genomeQ16,msg.engineConfig,msg.intent);
    // R278: an indexed job on an engine that offers renderIndexed gets
    // the palette triple from the same single render pass; every other
    // job takes the long-standing static path, unchanged.
    if (msg.indexed && engine.renderIndexed) {
      const r = await engine.renderIndexed(msg.genomeQ16, msg.engineConfig, msg.intent);
      const out: MainMessage = {
        type: "result",
        jobId: msg.jobId,
        generationId: msg.generationId,
        renderIntentId: msg.renderIntentId,
        candidateId: msg.candidateId,
        slot: msg.slot,
        rgba: r.rgba,
        width: msg.intent.width,
        height: msg.intent.height,
        meta: r.meta,
        indexed: { index: r.index, delta: r.delta, lut: r.lut, track: r.track, anim: r.anim }
      };
      (self as any).postMessage(out, [r.rgba.buffer, r.index.buffer, r.delta.buffer, r.lut.buffer]);
      return;
    }
    const { rgba, meta } = await engine.renderRGBA(msg.genomeQ16, msg.engineConfig, msg.intent);
    const out: MainMessage = {
      type: "result",
      jobId: msg.jobId,
      generationId: msg.generationId,
      renderIntentId: msg.renderIntentId,
      candidateId: msg.candidateId,
      slot: msg.slot,
      rgba,
      width: msg.intent.width,
      height: msg.intent.height,
      meta
    };
    (self as any).postMessage(out, [rgba.buffer]);
  } catch (e: any) {
    const out: MainMessage = {
      type: "error",
      jobId: msg.jobId,
      generationId: msg.generationId,
      renderIntentId: msg.renderIntentId,
      candidateId: msg.candidateId,
      slot: msg.slot,
      message: String(e?.message ?? e)
    };
    (self as any).postMessage(out);
  }
};
