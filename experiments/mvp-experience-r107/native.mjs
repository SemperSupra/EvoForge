import assert from 'node:assert/strict';
import { configureNativeInput } from '../native-input-r107.mjs';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { serve } from '../human-ux-r58/server.mjs';

const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const out = 'mvp-experience-native';
await mkdir(out, { recursive: true });
const { base, close } = await serve();
let browser;
const rows = [];
const species = ['worms', 'urchins', 'centipedes', 'amoebas', 'anglers', 'jellies'];
let visualBytes = 0;

async function emitVisual(name, target, width, height) {
  // Public-safe screenshots of the synthetic fixture; the full PNG evidence is
  // retained separately. Limit log payload without altering application state.
  const remaining = 75000 - visualBytes;
  let bytes, quality;
  for (quality of [45, 30, 20]) {
    bytes = await target.screenshot({ type: 'jpeg', quality });
    if (bytes.length <= remaining) break;
  }
  if (bytes.length > remaining) {
    console.log('EVOFORGE_VISUAL_LIMIT ' + JSON.stringify({ name, remaining, bytes: bytes.length }));
    return;
  }
  visualBytes += bytes.length;
  console.log('EVOFORGE_VISUAL ' + JSON.stringify({ name, width, height, mime: 'image/jpeg', quality, base64: bytes.toString('base64') }));
}

async function measuredView(page) {
  return page.evaluate(() => ({
    state: window.__ARENA_RPC__.getState(),
    counts: Array.from({ length: 6 }, (_, i) => document.getElementById('cnt-' + i).textContent),
    generations: Array.from({ length: 6 }, (_, i) => document.getElementById('gen-' + i).textContent),
    label: document.getElementById('tick-label').textContent,
    historyTick: telemetry.history.at(-1)?.tick ?? null,
    advice: document.getElementById('director-advice').textContent,
    events: document.getElementById('event-log').textContent
  }));
}

async function startupSnapshot(page, errors) {
  const observed = await page.evaluate(() => {
    const dialog = document.getElementById('mobile-start');
    const style = dialog ? getComputedStyle(dialog) : null;
    let state = null, stateReadError = null;
    try { state = window.__ARENA_RPC__?.getState(); } catch (error) { stateReadError = error.message; }
    let classifiedMobile = null;
    try { classifiedMobile = mobileBudget; } catch {}
    return {
      readyState: document.readyState,
      phase: state?.phase ?? null,
      error: state?.error ?? null,
      stateReadError,
      tick: state?.tick ?? null,
      sampled: state?.telemetry.sampled ?? null,
      classifiedMobile,
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      anyCoarsePointer: matchMedia('(any-pointer: coarse)').matches,
      hoverNone: matchMedia('(hover: none)').matches,
      maxTouchPoints: navigator.maxTouchPoints,
      platform: navigator.platform,
      userAgent: navigator.userAgent,
      gpuAvailable: Boolean(navigator.gpu),
      admission: window.observedAdmission ?? null,
      bodyClass: document.body.className,
      activeElement: document.activeElement?.id ?? null,
      dialog: dialog ? {
        hidden: dialog.hidden, open: dialog.open, modal: dialog.matches(':modal'),
        display: style.display, visibility: style.visibility,
        width: dialog.getBoundingClientRect().width, height: dialog.getBoundingClientRect().height
      } : null
    };
  });
  return { ...observed, pageErrors: [...errors] };
}

function assertSampleParity(view) {
  assert.equal(view.state.telemetry.sampled, true);
  assert.ok(view.state.telemetry.tick >= 15);
  for (let i = 0; i < species.length; i++) {
    const expected = view.state.telemetry.populations[species[i]];
    assert.ok(Number.isInteger(expected) && expected >= 0 && expected <= 512);
    assert.equal(view.counts[i], String(expected));
    assert.equal(view.generations[i], 'G' + view.state.telemetry.generations[species[i]]);
  }
  assert.match(view.label, new RegExp('^Measured T=' + view.state.telemetry.tick + ' \\|'));
  assert.equal(view.historyTick, view.state.telemetry.tick);
}

try {
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--enable-unsafe-webgpu'] });
  for (const [width, height, touch] of [[390, 844, true], [844, 390, true], [1280, 800, false]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await context.addInitScript(() => {
      const coarse = matchMedia('(pointer: coarse)');
      window.observedAdmission = { coarseAtInit: coarse.matches, coarseChanges: [], gpuRequests: 0 };
      coarse.addEventListener('change', event => {
        if (window.observedAdmission.coarseChanges.length < 8) {
          window.observedAdmission.coarseChanges.push({ matches: event.matches, at: performance.now() });
        }
      });
      if (!navigator.gpu?.requestAdapter) return;
      const request = navigator.gpu.requestAdapter.bind(navigator.gpu);
      navigator.gpu.requestAdapter = async (...args) => {
        window.observedAdmission.gpuRequests++;
        const adapter = await request(...args);
        if (adapter) window.observedAdapter = { vendor: adapter.info.vendor, fallback: adapter.info.isFallbackAdapter ?? adapter.isFallbackAdapter };
        return adapter;
      };
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const input = await configureNativeInput(context, page, touch, `visual-${width}x${height}`);
    await writeFile(`${out}/${width}x${height}-input.json`, JSON.stringify(input, null, 2));
    await page.goto(base + 'experiences/alife/index.html?mode=play&seed=42&profile=smoke');
    try {
      // Observe the application's admission boundary, without changing the input
      // classification or triggering GPU initialization on behalf of the page.
      await page.waitForFunction(() => {
        const state = window.__ARENA_RPC__?.getState();
        return state && state.phase !== 'initializing';
      }, null, { timeout: 30000 });
      const startup = await startupSnapshot(page, errors);
      await writeFile(`${out}/${width}x${height}-startup.json`, JSON.stringify(startup, null, 2));
      console.log('NATIVE_STARTUP ' + JSON.stringify({ width, height, touch, ...startup }));
      if (touch) {
        assert.equal(await page.locator('#mobile-start').evaluate(element => element.matches(':modal')), true);
        assert.equal(await page.evaluate(() => window.__ARENA_RPC__.getState().telemetry.sampled), false);
        assert.equal(startup.phase, 'awaiting-start', 'Touch startup must await an explicit decision');
        assert.equal(startup.admission.gpuRequests, 0, 'Touch startup must not request a GPU before Start');
        await page.locator('#mobile-start-button').click();
      }
    } catch (error) {
      const failure = await startupSnapshot(page, errors).catch(captureError => ({ captureError: captureError.message, pageErrors: [...errors] }));
      console.log('NATIVE_STARTUP_FAILURE ' + JSON.stringify({ width, height, touch, ...failure }));
      await writeFile(`${out}/${width}x${height}-startup-failure.json`, JSON.stringify(failure, null, 2));
      await page.screenshot({ path: `${out}/${width}x${height}-startup-failure.png` }).catch(captureError => console.log('NATIVE_STARTUP_SCREENSHOT_FAILURE ' + captureError.message));
      throw error;
    }
    await page.waitForFunction(() => {
      const state = window.__ARENA_RPC__?.getState();
      return state && (state.phase === 'error' || state.telemetry.sampled);
    }, null, { timeout: 120000 });
    await page.evaluate(() => window.__ARENA_RPC__.setPaused(true));
    const first = await measuredView(page);
    assert.notEqual(first.state.phase, 'error', first.state.error);
    const adapter = await page.evaluate(() => window.observedAdapter);
    assert.equal(adapter.fallback, false);
    assert.match(adapter.vendor, /apple/i);
    assertSampleParity(first);

    // A real reset must invalidate both old API readings and displayed data.
    await page.evaluate(() => window.__ARENA_RPC__.resetEcosystem());
    const reset = await measuredView(page);
    assert.equal(reset.state.tick, 0);
    assert.equal(reset.state.telemetry.tick, 0);
    assert.equal(reset.state.telemetry.sampled, false);
    assert.ok(Object.values(reset.state.telemetry.populations).every(value => value === null));
    assert.deepEqual(reset.counts, Array(6).fill('--'));
    assert.deepEqual(reset.generations, Array(6).fill('--'));
    assert.equal(reset.label, 'Waiting for first measurement');
    assert.equal(reset.historyTick, null);
    assert.equal(reset.advice, 'Waiting for first measurement');
    assert.equal(reset.events, '');
    await page.evaluate(() => window.__ARENA_RPC__.setPaused(false));
    await page.waitForFunction(() => window.__ARENA_RPC__.getState().telemetry.sampled, null, { timeout: 90000 });
    await page.evaluate(() => window.__ARENA_RPC__.setPaused(true));
    const sampled = await measuredView(page);
    assertSampleParity(sampled);

    const settings = page.getByRole('button', { name: 'Settings', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Appearance and controls' });
    for (const labels of ['Icons only for familiar commands', 'Icons and text labels']) {
      await settings.click();
      await dialog.getByRole('radio', { name: labels, exact: true }).check();
      await dialog.getByRole('button', { name: 'Done' }).click();
      assert.equal(await settings.evaluate(element => document.activeElement === element), true);
      await page.locator('#scene-only').click();
      const suffix = labels.startsWith('Icons only') ? 'compact' : 'labels';
      await page.evaluate(() => gpuDevice.queue.onSubmittedWorkDone());
      await page.screenshot({ path: `${out}/${width}x${height}-scene-${suffix}.png` });
      if (width === 390) await emitVisual(`phone-scene-${suffix}`, page, width, height);
      await writeFile(`${out}/${width}x${height}-toolbar-${suffix}.ax.txt`, await page.locator('#experience-toolbar').ariaSnapshot());
      await page.locator('#scene-only').click();
    }

    // Exercise a native keyboard path through the populated Life panel.
    if (await page.locator('#panel-life').getAttribute('aria-expanded') !== 'true') await page.locator('#panel-life').click();
    await page.locator('#card-1').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#card-1').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => window.__ARENA_RPC__.getState().knobs.state.inspectKind), 1);
    assert.equal((await measuredView(page)).state.tick, sampled.state.tick);
    await page.screenshot({ path: `${out}/${width}x${height}-measured-life.png` });
    if (!touch) {
      const life = page.locator('#hud-left'), box = await life.boundingBox();
      await emitVisual('desktop-measured-life-panel', life, Math.round(box.width), Math.round(box.height));
    }
    await page.locator('#inspect-all').click();

    if (!touch) {
      if (await page.locator('#panel-world').getAttribute('aria-expanded') !== 'true') await page.locator('#panel-world').click();
      const families = [];
      for (let family = 0; family < 7; family++) {
        const oldRevision = await page.evaluate(() => window.__ARENA_RPC__.getState().knobs.state.viewRevision);
        await page.locator('#fam-' + family).click();
        await page.waitForFunction(old => window.__ARENA_RPC__.getState().knobs.state.viewRevision > old, oldRevision);
        await page.locator('#scene-only').click();
        await page.evaluate(() => gpuDevice.queue.onSubmittedWorkDone());
        await page.screenshot({ path: `${out}/family-${family}-native.png` });
        if (family === 3) await emitVisual('desktop-volcano-scene', page, width, height);
        const view = await measuredView(page);
        assert.equal(view.state.knobs.state.arenaFamily, family);
        assert.equal(view.state.tick, sampled.state.tick, 'View changes cannot advance a paused simulation');
        families.push({ family, tick: view.state.tick, revision: view.state.knobs.state.viewRevision });
        await page.locator('#scene-only').click();
      }
      rows.push({ scope: 'Actual native renders of seven arena families while paused', families, pass: true });
    }
    assert.deepEqual(errors, []);
    rows.push({ width, height, touch, adapter, initialSampleTick: first.state.telemetry.tick, resetInvalidated: true, nextSampleTick: sampled.state.telemetry.tick, pausedKeyboard: true, pass: true });
    await context.close();
  }
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify({ source, actualGpuExecution: true, physicalMobileDevice: false, screenReaderCertification: false, scope: 'Native Metal telemetry/UI parity, reset invalidation, keyboard activation, actual scene screenshots and accessibility-tree receipts', rows }, null, 2));
  await browser?.close();
  await close();
}
