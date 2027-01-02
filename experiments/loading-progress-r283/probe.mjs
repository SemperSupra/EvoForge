// R283 shared loading progress probe (EvoForge-private #42):
//  A. ALife (paired dist): with the world-data and backend-module
//     fetches artificially delayed, the shared indicator is visible
//     during the load, its stages complete in the load path's real
//     order (graphics -> world -> ecosystem -> engine -> frame), the
//     determinate percent sits exactly at the completed stage weight
//     while the engine stage is held open — sampled twice, no creep —
//     and 100% arrives only with the first frame, after which the
//     indicator dismisses. A respawn shows it again (reset mode) and
//     it dismisses when the rebuilt world is live.
//  B. Composed site: the Craft Lab boot with its app chunk delayed
//     shows the same component in indeterminate form (no
//     aria-valuenow) and dismisses it once the surface mounts; an
//     undelayed boot ends with no indicator present.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { serve } from '../human-ux-r58/server.mjs';
import { mkdir, readFile, writeFile, symlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = process.cwd(), out = resolve('loading-progress-r283-evidence'), H = b => createHash('sha256').update(b).digest('hex');
await mkdir(out, { recursive: true });
const html = await readFile('paired/r197/dist/experiences/alife/index.html', 'utf8');
assert.equal(H(html), '77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d', 'patched ALife hash');
const wasm = await readFile('paired/r197/dist/experiences/alife/compiled.wasm');
assert.equal(H(wasm), '6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4', 'compiled.wasm must stay frozen');
assert.ok(html.includes('__EF_LOADING__'), 'loading glue missing');
assert.ok(html.includes('function createEfLoading('), 'shared component missing from shell');

const receipt = { source: process.env.GITHUB_SHA, scope: 'R283 shared loading progress: ALife staged determinate load + reset re-show on the patched paired dist; Craft Lab threshold-gated indeterminate boot on the composed site; synthetic only', rows: [], status: 'NOT_RUN' };
const save = () => writeFile(out + '/receipt.json', JSON.stringify(receipt, null, 2));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const delay = ms => new Promise(r => setTimeout(r, ms));

// ---------------- A. ALife staged load + reset ----------------
const rowA = { id: 'alife-staged-load', status: 'NOT_RUN', errors: [], checks: {} };
const rowR = { id: 'alife-reset-reshow', status: 'NOT_RUN', errors: [], checks: {} };
process.chdir(resolve(root, 'paired/r197'));
const serverA = await serve();
process.chdir(root);
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', e => rowA.errors.push(String(e)));
  page.setDefaultTimeout(30000);
  await page.route('**/organisms/registry.js', async route => { await delay(900); await route.continue(); });
  await page.route('**/arena-cpu-backend.js', async route => { await delay(1800); await route.continue(); });
  await page.goto(serverA.base + 'experiences/alife/index.html?mode=play&sceneLab=1&backend=webgl2');
  await page.locator('#mobile-start').waitFor({ state: 'visible' });
  const checkBtn = page.locator('#mobile-check-graphics');
  if (await checkBtn.isVisible().catch(() => false)) await checkBtn.click();
  await page.waitForFunction(() => !document.getElementById('scene-lab').disabled, null, { timeout: 90000 });
  for (let i = 0; i < 6; i++) await page.locator('#scene-count-' + i).fill(String([2, 1, 0, 1, 0, 0][i]));
  await page.locator('#scene-seed').fill('42');
  await page.waitForFunction(() => !document.getElementById('mobile-start-button').disabled, null, { timeout: 90000 });
  await page.locator('#mobile-start-button').click();
  // Poll the indicator while the world loads under the injected delays.
  const snaps = [];
  const t0 = Date.now();
  let tick = 0;
  while (Date.now() - t0 < 150000) {
    const snap = await page.evaluate(() => {
      const el = document.querySelector('.ef-loading');
      const rpc = window.__ARENA_RPC__?.getState();
      return {
        present: !!el, hidden: el ? el.hidden : null,
        now: el ? el.getAttribute('aria-valuenow') : null,
        label: el ? (el.querySelector('.ef-loading-label')?.textContent || '') : '',
        percent: window.__EF_LOADING__?.percent() ?? null,
        phase: rpc?.phase ?? null, tick: rpc?.telemetry?.tick ?? 0,
      };
    }).catch(() => null);
    if (snap) { snaps.push({ t: Date.now() - t0, ...snap }); tick = snap.tick; if (tick >= 10 && snap.present === false) break; }
    await delay(120);
  }
  assert.ok(tick >= 10, 'world did not reach tick 10 (last phase ' + (snaps.at(-1)?.phase) + ')');
  const engineSnaps = snaps.filter(x => x.present && !x.hidden && x.label === 'Starting simulation');
  assert.ok(engineSnaps.length >= 2, 'engine-stage window not observed: ' + JSON.stringify(snaps.slice(0, 12)));
  const first = engineSnaps[0], last = engineSnaps[engineSnaps.length - 1];
  assert.equal(first.now, '50', 'percent during engine stage must be exactly the completed weight (10+20+20): ' + first.now);
  assert.equal(last.now, '50', 'percent crept while the engine stage was held open: ' + last.now);
  assert.ok(last.t - first.t >= 400, 'engine window too short to prove no-creep: ' + (last.t - first.t) + 'ms');
  rowA.checks.engineWindow = { samples: engineSnaps.length, spanMs: last.t - first.t, ariaValueNow: first.now };
  // Snapshot-level honesty: sampled percents only ever take exact
  // cumulative stage weights and never move backwards; a 100 sample
  // (the completed bar caught during done()'s 200ms fade) can only
  // follow the last sub-100 sample. The event log below pins the
  // exact stage order and the per-stage percents deterministically.
  const seenPercents = snaps.filter(x => x.present && x.now !== null).map(x => Number(x.now));
  assert.ok(seenPercents.every(v => [0, 10, 30, 50, 90, 100].includes(v)), 'snapshot percent outside the stage weights: ' + JSON.stringify(seenPercents));
  assert.ok(seenPercents.every((v, i) => i === 0 || v >= seenPercents[i - 1]), 'percent moved backwards: ' + JSON.stringify(seenPercents));
  const events = await page.evaluate(() => window.__EF_LOADING__.events());
  const doneIds = events.filter(e => e.type === 'stage-done').map(e => e.id);
  assert.deepEqual(doneIds, ['graphics', 'world', 'ecosystem', 'engine', 'frame'], 'stage completion order: ' + JSON.stringify(events));
  const donePercents = events.filter(e => e.type === 'stage-done').map(e => e.percent);
  assert.deepEqual(donePercents, [10, 30, 50, 90, 100], 'stage-done percents must climb by stage weight and reach 100 only at the frame stage: ' + JSON.stringify(donePercents));
  const doneEvent = events.find(e => e.type === 'done');
  assert.ok(doneEvent && doneEvent.percent === 100, 'done event must carry percent 100');
  rowA.checks.stageOrder = doneIds;
  const settled = await page.evaluate(() => ({ present: !!document.querySelector('.ef-loading'), active: window.__EF_LOADING__.active() }));
  assert.equal(settled.present, false, 'indicator must be removed after the load completes');
  assert.equal(settled.active, false);
  rowA.checks.dismissedAfterFirstFrame = true;
  assert.deepEqual(rowA.errors, [], 'page errors: ' + rowA.errors.join(' | '));
  rowA.status = 'PASS_MEASUREMENT_ONLY';

  // ---- Reset: respawn re-shows the indicator and dismisses it. ----
  const before = await page.evaluate(() => window.__EF_LOADING__.events().length);
  await page.evaluate(() => document.getElementById('btn-respawn').click());
  let sawReset = false, completed = false;
  const t1 = Date.now();
  while (Date.now() - t1 < 60000) {
    const st = await page.evaluate(n => {
      const ev = window.__EF_LOADING__.events().slice(n);
      return { present: !!document.querySelector('.ef-loading'), begins: ev.filter(e => e.type === 'begin').map(e => e.mode), completes: ev.filter(e => e.type === 'complete').length, phase: window.__ARENA_RPC__?.getState()?.phase };
    }, before).catch(() => null);
    if (st) {
      if (st.begins.includes('reset')) sawReset = true;
      if (sawReset && st.completes >= 1 && !st.present) { completed = true; rowR.checks.phaseAfterReset = st.phase; break; }
    }
    await delay(150);
  }
  assert.ok(sawReset, 'respawn did not start a reset-mode loading indicator');
  assert.ok(completed, 'reset indicator did not complete and dismiss');
  rowR.checks.resetComplete = true;
  rowR.status = 'PASS_MEASUREMENT_ONLY';
  await ctx.close();
} catch (e) {
  if (rowA.status === 'NOT_RUN') { rowA.status = 'FAIL'; rowA.error = String(e); }
  else { rowR.status = 'FAIL'; rowR.error = String(e); }
}
await serverA.close();
receipt.rows.push(rowA, rowR);

// ---------------- B. Composed site boot form ----------------
const rowB = { id: 'craft-delayed-boot', status: 'NOT_RUN', errors: [], checks: {} };
const rowC = { id: 'craft-fast-boot', status: 'NOT_RUN', errors: [], checks: {} };
try {
  const serveRoot = resolve(out, 'serve-root');
  await mkdir(serveRoot, { recursive: true });
  await symlink(resolve(root, 'composed/site'), resolve(serveRoot, 'dist'), 'dir').catch(() => {});
  process.chdir(serveRoot);
  const serverB = await serve();
  process.chdir(root);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', e => rowB.errors.push(String(e)));
  page.setDefaultTimeout(30000);
  await page.route('**/assets/app-*.js', async route => { await delay(1600); await route.continue(); });
  await page.goto(serverB.base + '?experience=mosaic-craft');
  let sawIndeterminate = false;
  const t2 = Date.now();
  while (Date.now() - t2 < 60000) {
    const st = await page.evaluate(() => {
      const el = document.querySelector('.ef-loading');
      return { present: !!el, hidden: el ? el.hidden : null, now: el ? el.getAttribute('aria-valuenow') : 'absent', cards: document.querySelectorAll('.card').length };
    }).catch(() => null);
    if (st && st.present && !st.hidden) {
      assert.equal(st.now, null, 'boot form must be indeterminate (no aria-valuenow), got: ' + st.now);
      sawIndeterminate = true;
    }
    if (st && st.cards > 0) break;
    await delay(100);
  }
  assert.ok(sawIndeterminate, 'delayed Craft boot never showed the threshold-gated indicator');
  await page.waitForSelector('.card', { timeout: 60000 });
  // The boot indicator dismisses at mount; allow a short settle.
  for (let i = 0; i < 50 && await page.evaluate(() => !!document.querySelector('.ef-loading')); i++) await delay(300);
  await delay(400);
  const after = await page.evaluate(() => ({ present: !!document.querySelector('.ef-loading'), cards: document.querySelectorAll('.card').length }));
  assert.equal(after.present, false, 'indicator must dismiss after the Craft surface mounts');
  assert.ok(after.cards > 0, 'Craft candidates did not render');
  rowB.checks.dismissedAfterMount = true;
  rowB.checks.cardsRendered = after.cards;
  assert.deepEqual(rowB.errors, [], 'page errors: ' + rowB.errors.join(' | '));
  rowB.status = 'PASS_MEASUREMENT_ONLY';
  await page.unroute('**/assets/app-*.js');

  // ---- Fast boot: no delay; the boot completes and nothing lingers. ----
  const page2 = await ctx.newPage();
  page2.on('pageerror', e => rowC.errors.push(String(e)));
  page2.setDefaultTimeout(30000);
  await page2.goto(serverB.base + '?experience=mosaic-craft');
  await page2.waitForSelector('.card', { timeout: 60000 });
  await delay(400);
  const fast = await page2.evaluate(() => ({ present: !!document.querySelector('.ef-loading'), cards: document.querySelectorAll('.card').length }));
  assert.equal(fast.present, false, 'indicator lingered after a fast boot');
  assert.ok(fast.cards > 0);
  rowC.checks.cardsRendered = fast.cards;
  assert.deepEqual(rowC.errors, [], 'page errors: ' + rowC.errors.join(' | '));
  rowC.status = 'PASS_MEASUREMENT_ONLY';
  await ctx.close();
  await serverB.close();
} catch (e) {
  if (rowB.status === 'NOT_RUN') { rowB.status = 'FAIL'; rowB.error = String(e); }
  else { rowC.status = 'FAIL'; rowC.error = String(e); }
}
receipt.rows.push(rowB, rowC);
await browser.close().catch(() => {});
receipt.status = receipt.rows.every(r => r.status === 'PASS_MEASUREMENT_ONLY') ? 'PASS_MEASUREMENT_ONLY' : 'FAIL';
await save();
console.log(JSON.stringify(receipt.rows.map(r => ({ id: r.id, status: r.status, checks: r.checks, error: r.error })), null, 2));
if (receipt.status !== 'PASS_MEASUREMENT_ONLY') process.exit(1);
