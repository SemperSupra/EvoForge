// R278 (EvoForge-private #36): color cycling for Mosaic Craft Lab.
//
// A rendered candidate is an index map: every pixel names a palette
// slot (0..6, or 7 for grout) and carries a brightness delta, so a
// frame is LUT[slot] + delta. Cycling rewrites only the LUT entries
// that sit on the candidate palette's authored cycle track, rotating
// the track's own colors through the track's slots with BlendShift
// interpolation (a fractional step blends the two neighbouring track
// colors). Slots off the track — warm tones, the gold substitutions
// baked into slots 0/2, the brick accent, grout — never move.
//
// Motion parameters are genome genes (range in track steps, rate in
// steps/second, direction, ping-pong), decoded by the engine. Grid
// neighbours additionally get phase offsets from prime-length rings
// (12/13/17) so no two adjacent candidates pulse in sync.
//
// This module is pure (no DOM, no canvas) so the unit tests exercise
// the exact arithmetic the app animates with.

export type CycleAnim = { range: number; rate: number; direction: number; pingpong: number };

export const PRIME_RINGS: readonly number[] = [12, 13, 17];

// Phase offset, in track steps, for the candidate at grid position
// `index`. The position's golden-ratio spread (maximally even, never
// repeating for neighbouring positions) is quantized onto the
// candidate's prime-length ring — 12/13/17 by position — so adjacent
// candidates sit on different rings at well-separated phases and
// never pulse in sync.
export function phaseForIndex(index: number, trackLength = 3): number {
  const i = Math.abs(index);
  const ring = PRIME_RINGS[i % PRIME_RINGS.length];
  const spread = (i * 0.6180339887498949) % 1;
  return (Math.round(spread * ring) / ring) * trackLength;
}

// The candidate's cycle offset, in track steps, at time `tSeconds`.
// Wrap mode rotates through the range and repeats (seamless when the
// range is the full track, the authored default). Ping-pong mode
// sweeps 0 -> range -> 0 with period 2*range/rate, so partial ranges
// stay smooth. Direction reverses the sign; phase shifts the origin.
export function cycleOffset(anim: CycleAnim, tSeconds: number, phaseSteps: number): number {
  if (anim.range <= 0 || anim.rate <= 0) return 0;
  const raw = tSeconds * anim.rate + phaseSteps;
  let o: number;
  if (anim.pingpong) {
    const period = 2 * anim.range;
    const m = ((raw % period) + period) % period;
    o = m <= anim.range ? m : period - m;
  } else {
    o = ((raw % anim.range) + anim.range) % anim.range;
  }
  return anim.direction ? -o : o;
}

const clamp255 = (x: number) => Math.min(255, Math.max(0, Math.round(x)));

// Build the cycled LUT for a signed offset (in track steps). The base
// LUT is 8 RGB entries (24 numbers); the result is the same shape as
// Int16 so the redraw kernel adds deltas without re-clamping inputs.
// Non-track entries are copied through untouched at every offset, and
// offset 0 reproduces the base LUT exactly.
export function cycledLut(baseLut: Uint8Array, track: readonly number[] | null, offsetSteps: number): Int16Array {
  const out = new Int16Array(24);
  for (let i = 0; i < 24; i++) out[i] = baseLut[i];
  if (!track || track.length < 2 || offsetSteps === 0) return out;
  const len = track.length;
  const colors = track.map((slot) => [baseLut[slot * 3], baseLut[slot * 3 + 1], baseLut[slot * 3 + 2]]);
  for (let k = 0; k < len; k++) {
    const pos = k + offsetSteps;
    const fl = Math.floor(pos);
    const frac = pos - fl;
    const i0 = ((fl % len) + len) % len;
    const i1 = (i0 + 1) % len;
    const slot = track[k];
    for (let ch = 0; ch < 3; ch++) {
      out[slot * 3 + ch] = clamp255(colors[i0][ch] + (colors[i1][ch] - colors[i0][ch]) * frac);
    }
  }
  return out;
}

// The CPU bucket redraw: write LUT[index] + delta for every pixel
// into an RGBA buffer. This is the whole per-frame cost of cycling —
// no scene re-render, no per-pixel geometry.
export function redrawIndexed(target: Uint8ClampedArray, index: Uint8Array, delta: Int16Array, lut: Int16Array): void {
  const n = index.length;
  for (let p = 0; p < n; p++) {
    const j = index[p] * 3, o = p * 4, d = delta[p];
    const r = lut[j] + d, g = lut[j + 1] + d, b = lut[j + 2] + d;
    target[o] = r < 0 ? 0 : r > 255 ? 255 : r;
    target[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    target[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    target[o + 3] = 255;
  }
}
