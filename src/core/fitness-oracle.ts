import type { RasterMetrics } from "./fitness-objectives";

/**
 * Fixed, publicly reviewable candidate fitness oracle.
 * The display's preview pace/LOD is NEVER a fitness input.
 * Changing these numbers requires versioned qualification, not a UI change.
 */
export const FITNESS_ORACLE_INTENT = Object.freeze({
  kind: "thumb" as const, width: 256, height: 144, lod: 2
});
export const FITNESS_ORACLE_VERSION = "r276-fixed-thumb-256x144-lod2-v1";

export type FitnessOracleCandidate = { id: string; genomeQ16: Uint16Array };
export type FitnessOraclePixels = { width: number; height: number; rgba: Uint8ClampedArray };
export type FitnessOracleRecord = {
  id: string;
  metrics: RasterMetrics;
  intent: typeof FITNESS_ORACLE_INTENT;
  version: typeof FITNESS_ORACLE_VERSION;
};

export class FitnessOracleStale extends Error {
  constructor() { super("Fitness evaluation cancelled: generation or selection changed"); this.name = "FitnessOracleStale"; }
}
export class FitnessOracleFailure extends Error {
  constructor(message: string) { super(message); this.name = "FitnessOracleFailure"; }
}
const metricKeys = ["brightness", "contrast", "saturation", "edge"] as const;

/** Fail closed if anything changes while an asynchronous canonical render runs. */
export async function collectFitnessOracle(
  candidates: readonly FitnessOracleCandidate[],
  render: (genome: Uint16Array, intent: typeof FITNESS_ORACLE_INTENT) => Promise<FitnessOraclePixels>,
  measure: (image: FitnessOraclePixels) => RasterMetrics | null,
  stillCurrent: () => boolean
): Promise<FitnessOracleRecord[]> {
  if (candidates.length === 0 || candidates.length > 128) {
    throw new FitnessOracleFailure("Fitness oracle expects 1–128 candidates");
  }
  const seen = new Set<string>();
  const records: FitnessOracleRecord[] = [];
  for (const candidate of candidates) {
    if (!stillCurrent()) throw new FitnessOracleStale();
    if (!candidate.id || seen.has(candidate.id) || candidate.genomeQ16.length === 0) {
      throw new FitnessOracleFailure("Fitness oracle requires distinct nonempty candidate IDs and genomes");
    }
    seen.add(candidate.id);
    // Never let an engine mutate the current candidate's genome in-place.
    const image = await render(candidate.genomeQ16.slice(), FITNESS_ORACLE_INTENT);
    if (!stillCurrent()) throw new FitnessOracleStale();
    if (image.width !== FITNESS_ORACLE_INTENT.width ||
        image.height !== FITNESS_ORACLE_INTENT.height ||
        image.rgba.length !== image.width * image.height * 4) {
      throw new FitnessOracleFailure("Fixed fitness raster size or byte count is invalid");
    }
    const metrics = measure(image);
    if (!metrics || metricKeys.some(k => !Number.isFinite(metrics[k]) ||
      metrics[k] < 0 || metrics[k] > 1)) {
      throw new FitnessOracleFailure("Fixed raster is missing valid measured fitness metrics");
    }
    records.push({id: candidate.id, metrics: {...metrics},
      intent: FITNESS_ORACLE_INTENT, version: FITNESS_ORACLE_VERSION});
  }
  if (!stillCurrent()) throw new FitnessOracleStale();
  return records;
}
