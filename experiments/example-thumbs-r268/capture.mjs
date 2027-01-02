// EvoForge example-tile capture pipeline (r268).
//
// Regenerates the launcher cover tiles as REAL examples: every tile is
// captured from the actual running experience on the composed site, at a
// fixed recorded seed/state, so anyone can reproduce the identical (or,
// for the live Arena sim, tick-identical) image:
//
//   node experiments/example-thumbs-r268/capture.mjs --site <composed-site-dir> --out <dir>
//
// Mosaic variants: fresh browser profile (empty favorites library, so the
// session seed derivation is the product default path), the Session seed
// input set explicitly to the recorded seed (Legacy 1.0.0 has no seed
// control — its sessionSeed is the app constant, which is the recorded
// seed; the manifest records seedSetVia per tile), generations advanced with the
// paused-mode Next button (the GA advance is a pure function of seed +
// generation + population, so the population at the recorded generation
// is deterministic), then the first non-retired candidate is opened in
// the focus modal and its 960x540 focus render is captured and scaled to
// the 720x405 tile.
// Arena: the world is launched with the recorded ?seed= on the WebGL2
// backend in Play mode, run to the recorded tick target, paused (the
// actual paused tick is recorded), switched to scene-only (panels hidden)
// and captured at a 16:9 viewport; the tile is the measured world view
// (bounding box of the lit world, recorded as a crop) scaled to 720x405.
//
// Output: <out>/<id>.webp per tile + <out>/manifest.json with the full
// recorded state per tile. Synthetic capture only — not human acceptance.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, sep, extname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : dflt; };
const SITE = opt('site', 'composed/site');
const OUT = opt('out', 'example-thumbs-r268-output');
const ONLY = opt('only', '').split(',').filter(Boolean);
const TILE_W = 720, TILE_H = 405, WEBP_Q = 0.85;
const H = b => createHash('sha256').update(b).digest('hex');

export const MOSAIC_TILES = [
  { id: 'craft', route: 'mosaic-craft', seed: 123456789, generation: 6 },
  { id: 'motif', route: 'mosaic-motifs', seed: 123456789, generation: 6 },
  { id: 'emblem', route: 'mosaic-emblems', seed: 123456789, generation: 6 },
  { id: 'mosaic', route: 'mosaic', seed: 123456789, generation: 6 },
  { id: 'legacy', route: 'mosaic-legacy', seed: 123456789, generation: 10 },
];
export const ARENA_TILE = { id: 'arena', seed: 42, targetTick: 600, mode: 'play', backend: 'webgl2', viewport: { width: 1440, height: 810 } };

export async function serveRoot(dir) {
  const base = resolve(dir), mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
  const server = createServer(async (req, res) => { try { const u = new URL(req.url, 'http://localhost'); let rel = u.pathname.slice(1); if (!rel || rel.endsWith('/')) rel += 'index.html'; const p = resolve(base, decodeURIComponent(rel)); if (!p.startsWith(base + sep)) throw Error('path'); const bytes = await readFile(p); if (res.destroyed) return; res.writeHead(200, { 'content-type': mime[extname(p)] || 'application/octet-stream' }); res.end(bytes); } catch { if (res.destroyed) return; if (!res.headersSent) res.writeHead(404); res.end(); } });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { base: 'http://127.0.0.1:' + server.address().port + '/', close: () => new Promise(r => server.close(r)) };
}

const genLabel = page => page.evaluate(() => { const m = document.body.innerText.match(/\bGen (\d+)\b/); return m ? +m[1] : null; });
const allReady = page => page.evaluate(() => { const cards = [...document.querySelectorAll('.grid .card')]; return cards.length >= 16 && cards.every(c => c.dataset.renderState === 'ready'); });

export async function captureMosaic(browser, base, spec) {
  // reducedMotion: 'reduce' — since r278 the Craft Lab focus view animates
  // via palette color cycling; the product's reduced-motion contract disables
  // the cycle loop, so the captured focus render is the deterministic base
  // frame the committed tiles record. Without this the capture would land on
  // an arbitrary animation phase and the pixel-match row could never hold.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  page.setDefaultTimeout(30000);
  await page.goto(base + '?experience=' + spec.route, { waitUntil: 'load' });
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('.grid .card')]; return c.length >= 16 && c.every(x => x.dataset.renderState === 'ready'); }, null, { timeout: 180000 });
  // Fix the session seed explicitly (fresh profile: no favorites, default
  // settings — the seed derivation is then a pure function of this seed).
  // The seed input is part of the atelier design controls, which some
  // variants render after the first ready grid — wait for it to exist.
  // Legacy Mosaic 1.0.0 has NO seed control (the input is built only in
  // the atelier branch of render()): its sessionSeed is the app constant
  // 123456789, which is exactly the recorded seed — nothing to set.
  const hasSeedInput = await page.waitForFunction(() => !!document.querySelector('input[aria-label="Session seed"]'), null, { timeout: 15000 }).then(() => true).catch(() => false);
  let seedSetVia = 'app-default';
  if (hasSeedInput) {
    seedSetVia = 'input';
    const genIdBefore = await page.evaluate(() => document.querySelector('.grid')?.dataset.generation);
    await page.evaluate(seed => {
      const input = document.querySelector('input[aria-label="Session seed"]');
      if (!input) throw new Error('seed input missing');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, String(seed));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, spec.seed);
    await page.waitForFunction(g => document.querySelector('.grid')?.dataset.generation !== g, genIdBefore, { timeout: 60000 });
  } else if (spec.seed !== 123456789) {
    throw new Error('no seed input on ' + spec.route + ' and the recorded seed is not the app default');
  }
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('.grid .card')]; return c.length >= 16 && c.every(x => x.dataset.renderState === 'ready'); }, null, { timeout: 180000 });
  if ((await genLabel(page)) !== 0) throw new Error('expected Gen 0 after seed set, got ' + (await genLabel(page)));
  // Advance with the paused-mode Next button, one generation per click.
  const next = page.getByRole('button', { name: 'Next', exact: true }).first();
  for (let g = 1; g <= spec.generation; g++) {
    await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Next'); return b && !b.disabled; }, null, { timeout: 90000 });
    await next.click();
    await page.waitForFunction(target => { const m = document.body.innerText.match(/\bGen (\d+)\b/); const cards = [...document.querySelectorAll('.grid .card')]; return m && +m[1] >= target && cards.length >= 16 && cards.every(x => x.dataset.renderState === 'ready'); }, g, { timeout: 120000 });
  }
  // First non-retired candidate (no overlay) — a mechanical, recorded choice.
  const candidateId = await page.evaluate(() => { const card = [...document.querySelectorAll('.grid .card')].find(c => !c.querySelector('.overlay')); return card?.dataset.candidateId ?? null; });
  if (!candidateId) throw new Error('no non-retired candidate at Gen ' + spec.generation);
  await page.locator(`.grid .card[data-candidate-id="${candidateId}"] canvas`).click();
  await page.waitForSelector('.modalBack .focus-frame canvas', { timeout: 30000 });
  // Wait for the 960x540 focus render to replace the upscaled thumb
  // fallback and settle. The landing signal is the focus radar panel:
  // updateFocusSurface() replaces it exactly when a focus result is
  // processed. Fast renders (Legacy) may land before the first poll, so
  // the rule is: radar replaced OR 10s elapsed, AND the downscaled
  // canvas hash then holds for three consecutive polls, AND the canvas
  // is not blank. (An earlier change-detection rule failed on Legacy,
  // whose focus render lands inside the first poll interval.)
  await page.evaluate(() => { const r = document.querySelector('.modalBack .focus-radar'); if (r) window.__thumbsRadar0 = r; });
  const focusPoll = () => page.evaluate(() => {
    const c = document.querySelector('.modalBack .focus-frame canvas'); if (!c) return null;
    const t = document.createElement('canvas'); t.width = 48; t.height = 27;
    const x = t.getContext('2d'); x.drawImage(c, 0, 0, 48, 27);
    const d = x.getImageData(0, 0, 48, 27).data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    const radar = document.querySelector('.modalBack .focus-radar');
    return { hash: t.toDataURL('image/png'), sum, radarChanged: !!window.__thumbsRadar0 && !!radar && radar !== window.__thumbsRadar0 };
  });
  let prev = null, stable = 0, focusSignal = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    const s = await focusPoll();
    if (!s) { await page.waitForTimeout(700); continue; }
    if (s.hash !== prev) { prev = s.hash; stable = 0; } else stable++;
    const elapsed = Date.now() - t0;
    if ((s.radarChanged || elapsed > 10000) && stable >= 3 && s.sum > 0) { focusSignal = s.radarChanged ? 'radar-replaced' : 'elapsed-fallback'; break; }
    await page.waitForTimeout(700);
  }
  if (!focusSignal) throw new Error('focus render did not settle for ' + candidateId);
  const shot = await page.evaluate(({ w, h, q }) => {
    const c = document.querySelector('.modalBack .focus-frame canvas');
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    t.getContext('2d').drawImage(c, 0, 0, w, h);
    return { dataUrl: t.toDataURL('image/webp', q), caption: document.querySelector('.modalHead .focus-caption')?.textContent ?? null };
  }, { w: TILE_W, h: TILE_H, q: WEBP_Q });
  await ctx.close();
  return { ...spec, candidateId, caption: shot.caption, seedSetVia, focusSignal, errors, dataUrl: shot.dataUrl };
}

export async function captureArena(browser, base, spec) {
  const ctx = await browser.newContext({ viewport: spec.viewport, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  page.setDefaultTimeout(30000);
  await page.goto(base + `experiences/alife/index.html?mode=${spec.mode}&backend=${spec.backend}&seed=${spec.seed}`, { waitUntil: 'load' });
  await page.waitForFunction(() => (window.__ARENA_RPC__?.getState()?.tick ?? 0) >= 1, null, { timeout: 240000 });
  await page.waitForFunction(t => (window.__ARENA_RPC__?.getState()?.tick ?? 0) >= t, spec.targetTick, { timeout: 900000 });
  await page.locator('#btn-pause').click();
  await page.waitForFunction(() => window.__ARENA_RPC__?.getState()?.phase === 'paused', null, { timeout: 30000 });
  const state = await page.evaluate(() => { const s = window.__ARENA_RPC__.getState(); return { tick: s.tick, seed: s.seed ?? s.knobs?.state?.seed, phase: s.phase }; });
  await page.locator('#scene-only').click();
  await page.waitForFunction(() => document.body.classList.contains('scene-only'), null, { timeout: 10000 });
  await page.waitForTimeout(800);
  const png = await page.screenshot();
  // Crop to the world view, then re-encode in-page. Scene-only hides the
  // panels but a thin top chrome bar remains over the fullscreen canvas,
  // and the default camera frames the world bowl in the centre of a dark
  // surround. The crop is measured from the image itself: the bounding
  // box of non-dark pixels below the top 6% of the frame (chrome zone;
  // the bowl never reaches it at the default camera), then a 16:9 region
  // centred on that box at 1.3x its width, clamped to the frame. The
  // crop rectangle is recorded in the manifest.
  const shot = await page.evaluate(async ({ png64, w, h, q }) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + png64; });
    const W = img.naturalWidth, Hh = img.naturalHeight;
    const probe = document.createElement('canvas'); probe.width = W; probe.height = Hh;
    const px = probe.getContext('2d'); px.drawImage(img, 0, 0);
    const data = px.getImageData(0, 0, W, Hh).data;
    // The surround is a flat (8,9,13) (channel sum 30); the bowl's
    // dimmest edge samples at ~124+. Threshold 90 sits between them
    // with ~3x margin on both sides. Stray chrome remnants (the
    // scene-only button, bar slivers) also pass the threshold, so the
    // world is isolated as the LARGEST connected cluster of lit cells
    // on a coarse grid — the bowl is one huge cluster, the remnants
    // are specks.
    const STEP = 6, gw = Math.ceil(W / STEP), gh = Math.ceil(Hh / STEP), yStart = Math.floor(Hh * 0.06);
    const lit = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const x = gx * STEP, y = gy * STEP; if (y < yStart) continue;
      const i = (y * W + x) * 4;
      if (data[i] + data[i + 1] + data[i + 2] > 90) lit[gy * gw + gx] = 1;
    }
    const seen = new Uint8Array(gw * gh); let best = null;
    for (let s = 0; s < lit.length; s++) {
      if (!lit[s] || seen[s]) continue;
      const stack = [s]; seen[s] = 1; let n = 0, bx0 = gw, bx1 = -1, by0 = gh, by1 = -1;
      while (stack.length) {
        const c = stack.pop(); n++;
        const cx = c % gw, cy = (c / gw) | 0;
        if (cx < bx0) bx0 = cx; if (cx > bx1) bx1 = cx; if (cy < by0) by0 = cy; if (cy > by1) by1 = cy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const ni = ny * gw + nx; if (lit[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
        }
      }
      if (!best || n > best.n) best = { n, bx0, bx1, by0, by1 };
    }
    if (!best || best.n < 500) throw new Error('world not found in frame');
    const x0 = best.bx0 * STEP, x1 = Math.min(W - 1, (best.bx1 + 1) * STEP - 1), y0 = best.by0 * STEP, y1 = Math.min(Hh - 1, (best.by1 + 1) * STEP - 1);
    const bw = x1 - x0 + 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let cw = Math.min(W, bw * 1.3), ch = cw * 9 / 16;
    if (ch > Hh) { ch = Hh; cw = ch * 16 / 9; }
    let cx0 = Math.round(Math.max(0, Math.min(W - cw, cx - cw / 2)));
    // Never start the crop inside the top chrome bar (~3.5% of frame).
    let cy0 = Math.round(Math.max(Math.floor(Hh * 0.045), Math.min(Hh - ch, cy - ch / 2)));
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    t.getContext('2d').drawImage(img, cx0, cy0, cw, ch, 0, 0, w, h);
    return { dataUrl: t.toDataURL('image/webp', q), crop: { x: cx0, y: cy0, w: Math.round(cw), h: Math.round(ch) }, frame: { w: W, h: Hh } };
  }, { png64: png.toString('base64'), w: TILE_W, h: TILE_H, q: WEBP_Q });
  await ctx.close();
  return { ...spec, tick: state.tick, seedEcho: state.seed, phase: state.phase, crop: shot.crop, frame: shot.frame, errors, dataUrl: shot.dataUrl };
}

const isMain = import.meta.url === 'file://' + resolve(process.argv[1]);
if (isMain) {
  await mkdir(OUT, { recursive: true });
  const site = await serveRoot(SITE);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const manifest = { pipeline: 'experiments/example-thumbs-r268/capture.mjs', tileSize: TILE_W + 'x' + TILE_H, format: 'webp', quality: WEBP_Q, tiles: [] };
  const wanted = t => !ONLY.length || ONLY.includes(t.id);
  for (const spec of MOSAIC_TILES.filter(wanted)) {
    const r = await captureMosaic(browser, site.base, spec);
    const bytes = Buffer.from(r.dataUrl.split(',')[1], 'base64');
    await writeFile(resolve(OUT, spec.id + '.webp'), bytes);
    manifest.tiles.push({ id: spec.id, kind: 'mosaic', route: spec.route, seed: spec.seed, seedSetVia: r.seedSetVia, generation: spec.generation, candidateId: r.candidateId, caption: r.caption, focusSignal: r.focusSignal, file: spec.id + '.webp', bytes: bytes.length, sha256: H(bytes), pageErrors: r.errors });
    console.log('mosaic', spec.id, 'gen', spec.generation, r.candidateId, bytes.length, H(bytes).slice(0, 12));
  }
  if (wanted(ARENA_TILE)) {
    const r = await captureArena(browser, site.base, ARENA_TILE);
    const bytes = Buffer.from(r.dataUrl.split(',')[1], 'base64');
    await writeFile(resolve(OUT, 'arena.webp'), bytes);
    manifest.tiles.push({ id: 'arena', kind: 'alife', seed: ARENA_TILE.seed, seedEcho: r.seedEcho, targetTick: ARENA_TILE.targetTick, tick: r.tick, mode: ARENA_TILE.mode, backend: ARENA_TILE.backend, viewport: ARENA_TILE.viewport, crop: r.crop, frame: r.frame, file: 'arena.webp', bytes: bytes.length, sha256: H(bytes), pageErrors: r.errors });
    console.log('arena tick', r.tick, bytes.length, H(bytes).slice(0, 12));
  }
  await writeFile(resolve(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await browser.close(); await site.close();
  console.log('manifest written to', OUT);
}
