import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { serve } from '../human-ux-r58/server.mjs';

const name = process.argv[2] ?? 'chromium';
const engine = { chromium, firefox, webkit }[name];
assert.ok(engine, 'Specify chromium, firefox or webkit');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const out = `mvp-experience-${name}`;
await mkdir(out, { recursive: true });
const { base, close } = await serve();
let browser;
const rows = [];

async function assertUnmeasured(page) {
  const result = await page.evaluate(() => ({
    telemetry: window.__ARENA_RPC__.getState().telemetry,
    counts: Array.from({ length: 6 }, (_, i) => document.getElementById('cnt-' + i).textContent),
    generations: Array.from({ length: 6 }, (_, i) => document.getElementById('gen-' + i).textContent),
    guilds: ['g-herb', 'g-carn', 'g-scav', 'g-omni'].map(id => document.getElementById(id).textContent),
    widths: ['bar-creatures', 'bar-flora', 'bar-carcass'].map(id => document.getElementById(id).style.width),
    label: document.getElementById('tick-label').textContent
  }));
  assert.equal(result.telemetry.sampled, false);
  assert.equal(result.telemetry.fps, null);
  for (const field of ['populations', 'generations', 'guilds', 'energy']) {
    assert.ok(Object.values(result.telemetry[field]).every(value => value === null), JSON.stringify(result));
  }
  assert.ok([...result.counts, ...result.generations, ...result.guilds].every(value => value === '--'), JSON.stringify(result));
  assert.deepEqual(result.widths, ['0%', '0%', '0%']);
  assert.equal(result.label, 'Waiting for first measurement');
  return result;
}

async function toolbarBounds(page) {
  const result = await page.evaluate(() => {
    const toolbar = document.getElementById('experience-toolbar');
    const rect = element => {
      const r = element.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    return {
      viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth },
      toolbar: rect(toolbar),
      controls: [...toolbar.querySelectorAll('a, button')].map(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const textRects = parseFloat(getComputedStyle(element).fontSize) > 0
          ? [...range.getClientRects()].map(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })) : [];
        return {
          label: element.getAttribute('aria-label') || element.textContent.trim(),
          ...rect(element), scrollWidth: element.scrollWidth, clientWidth: element.clientWidth,
          scrollHeight: element.scrollHeight, clientHeight: element.clientHeight, textRects
        };
      }),
      minimum: matchMedia('(pointer:coarse)').matches || innerWidth <= 600 ? 44 : 36
    };
  });
  assert.ok(result.viewport.scrollWidth <= result.viewport.width + 1, JSON.stringify(result));
  for (const control of result.controls) {
    assert.ok(control.label.length > 0, JSON.stringify(control));
    assert.ok(control.width >= result.minimum - 1 && control.height >= result.minimum - 1, JSON.stringify(result));
    assert.ok(control.left >= result.toolbar.left && control.right <= result.toolbar.right + 1 && control.top >= result.toolbar.top && control.bottom <= result.toolbar.bottom + 1, JSON.stringify(result));
    assert.ok(control.scrollWidth <= control.clientWidth + 1, JSON.stringify(control));
    assert.ok(control.scrollHeight <= control.clientHeight + 1, JSON.stringify(control));
    for (const text of control.textRects) {
      assert.ok(text.left >= control.left - 1 && text.right <= control.right + 1 && text.top >= control.top - 1 && text.bottom <= control.bottom + 1,
        'Visible text must fit its control: ' + JSON.stringify(control));
    }
  }
  for (let i = 0; i < result.controls.length; i++) for (let j = i + 1; j < result.controls.length; j++) {
    const a = result.controls[i], b = result.controls[j];
    assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, JSON.stringify({ a, b }));
  }
  return result;
}

try {
  browser = await engine.launch();
  for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, serviceWorkers: 'block' });
    await context.addInitScript(() => {
      window.gpuRequests = 0;
      Object.defineProperty(navigator, 'gpu', {
        configurable: true,
        value: { requestAdapter: async () => { window.gpuRequests++; return null; } }
      });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = base + 'experiences/alife/index.html?mode=play&profile=mobile';
    await page.goto(url);
    const gate = page.getByRole('dialog', { name: /mobile safe start/ });
    await gate.waitFor({ state: 'visible' });
    assert.equal(await gate.evaluate(element => element.matches(':modal')), true);
    assert.equal(await page.evaluate(() => window.gpuRequests), 0);
    assert.equal(await page.evaluate(() => window.__ARENA_RPC__.getState().phase), 'awaiting-start');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mobile-start-button');
    await assertUnmeasured(page);

    // Programmatic focus and keyboard traversal must not enter the inert arena.
    await page.locator('#canvas').evaluate(element => element.focus());
    assert.equal(await gate.evaluate(element => element.contains(document.activeElement)), true);
    for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      assert.equal(await gate.evaluate(element => element.contains(document.activeElement) || document.activeElement === document.body || document.activeElement === document.documentElement), true);
    }
    await page.keyboard.press('Escape');
    assert.equal(await gate.evaluate(element => element.matches(':modal')), true);
    assert.equal(await page.evaluate(() => window.gpuRequests), 0);
    await page.screenshot({ path: `${out}/${width}x${height}-safe-start.png` });
    await writeFile(`${out}/${width}x${height}-safe-start.ax.txt`, await gate.ariaSnapshot());
    await gate.getByRole('button', { name: 'Start reduced-load simulation' }).click();
    await page.locator('#arena-message').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => window.gpuRequests), 1);
    assert.equal(await page.locator('#mobile-start').evaluate(element => element.open), false);
    assert.equal(await page.evaluate(() => window.__ARENA_RPC__.getState().phase), 'error');
    await assertUnmeasured(page);
    await page.screenshot({ path: `${out}/${width}x${height}-adapter-refused.png` });
    await page.reload();
    await gate.waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => window.gpuRequests), 0, 'Reload must not retry GPU admission');
    await gate.getByRole('link', { name: 'Return to all experiences' }).click();
    await page.getByRole('heading', { name: 'EvoForge', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.gpuRequests), 0);
    assert.deepEqual(errors, []);
    rows.push({ width, height, scope: 'Native HTML dialog, keyboard focus, explicit mocked adapter refusal and reload', pass: true });
    await context.close();
  }

  // Missing API is a separate admission path: the return link remains usable.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined }));
    const page = await context.newPage();
    await page.goto(base + 'experiences/alife/index.html?mode=observe&profile=mobile');
    const gate = page.getByRole('dialog', { name: /mobile safe start/ });
    await gate.waitFor();
    assert.equal(await gate.getByRole('button', { name: 'Start reduced-load simulation' }).isDisabled(), true);
    assert.equal(await gate.getByRole('link', { name: 'Return to all experiences' }).evaluate(element => document.activeElement === element), true);
    assert.match(await page.locator('#mobile-start-status').textContent(), /not available/);
    await assertUnmeasured(page);
    await gate.getByRole('link', { name: 'Return to all experiences' }).click();
    await page.getByRole('heading', { name: 'EvoForge', exact: true }).waitFor();
    rows.push({ scope: 'Missing GPU API: disabled start and focused return route', pass: true });
    await context.close();
  }

  // UI geometry does not require a mock GPU implementation. Defer adapter
  // resolution and explicitly classify these as pre-initialization UI checks.
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000, serviceWorkers: 'block' });
    await context.addInitScript(() => Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: () => new Promise(() => {}) } }));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + 'experiences/alife/index.html?mode=play&profile=mobile');
    await page.locator('#mobile-start-button').click();
    const settings = page.getByRole('button', { name: 'Settings', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Appearance and controls' });
    for (const labels of ['Icons only for familiar commands', 'Icons and text labels']) {
      await settings.click();
      await dialog.getByRole('radio', { name: labels, exact: true }).check();
      await dialog.getByRole('button', { name: 'Done' }).click();
      assert.equal(await settings.evaluate(element => document.activeElement === element), true);
      const before = await toolbarBounds(page);
      await page.locator('#scene-only').click();
      assert.equal(await page.locator('#scene-only').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#viewport-tool-stack').isVisible(), false);
      const scene = await toolbarBounds(page);
      const suffix = labels.startsWith('Icons only') ? 'compact' : 'labels';
      await page.screenshot({ path: `${out}/${width}x${height}-toolbar-${suffix}-no-gpu.png` });
      await page.locator('#scene-only').click();
      assert.equal(await page.locator('#scene-only').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#cam-home').isVisible(), true);
      rows.push({ width, height, labels, scope: 'Toolbar geometry before GPU initialization', before, scene, pass: true });
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify({ source, browser: name, physicalDevice: false, actualGpuExecution: false, rows }, null, 2));
  await browser?.close();
  await close();
}
