// R281 Hybrid Founders probe (EvoForge-private #41): the seed-level
// proof against the patched paired-dist ALife —
//  (i)   the panel preview's 16 genes match the crossing module's
//        provenance exactly for a directional cross (worm x urchin,
//        urchin structure), cell colours included;
//  (ii)  canonical founders are byte-identical to the unmodified path:
//        the scene recipe's canonical-prefix fingerprint (genome +
//        creature + node buffers) with hybrids seeded equals the
//        control run's fingerprint with no hybrids;
//  (iii) a specimen-only cross is registered but ABSENT from the
//        seeded world (the recipe lists only the seeded cross);
//  (iv)  the frozen compiled.wasm bytes are untouched (hash pin) and
//        the composition is labelled "hybrid composition" with
//        JS-side parentage in the scene recipe.
// Synthetic evidence only — not human acceptance.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { serve } from '../human-ux-r58/server.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import HybridFounders from './hybrids.mjs';

const root = process.cwd(), out = resolve('hybrid-founders-r281-evidence'), H = b => createHash('sha256').update(b).digest('hex');
await mkdir(out, { recursive: true });
const html = await readFile('paired/r197/dist/experiences/alife/index.html', 'utf8');
assert.equal(H(html), '3de8a79b6e321691f2c29ef45a63eafe272048c8c68efee26cd5d4b86cfde31a', 'patched ALife hash');
const wasm = await readFile('paired/r197/dist/experiences/alife/compiled.wasm');
assert.equal(H(wasm), '6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4', 'compiled.wasm must stay frozen');
assert.ok(html.includes('id="hybrid-lab"'), 'hybrid panel missing');
assert.ok(html.includes('hybrid composition'), 'composition label missing');
assert.ok(html.includes('specimen only — never seeded') || html.includes('Specimen only (never seeded)'), 'specimen honesty copy missing');

process.chdir(resolve(root, 'paired/r197'));
const server = await serve();
process.chdir(root);
const receipt = { source: process.env.GITHUB_SHA, scope: 'R281 Hybrid Founders: panel preview provenance, seeded hybrid founders in host slots, canonical-prefix byte identity vs control, specimen absence, hybrid composition labelling; synthetic only', rows: [], status: 'NOT_RUN' };
const save = () => writeFile(out + '/receipt.json', JSON.stringify(receipt, null, 2));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const COUNTS = [2, 1, 0, 1, 0, 0]; // worm 2, urchin 1, amoeba 1 — both parents present, host (urchin) founded
async function startWorld(page, configure) {
  await page.goto(server.base + 'experiences/alife/index.html?mode=play&sceneLab=1&backend=webgl2');
  await page.locator('#mobile-start').waitFor({ state: 'visible' });
  const checkBtn = page.locator('#mobile-check-graphics');
  if (await checkBtn.isVisible().catch(() => false)) await checkBtn.click();
  await page.waitForFunction(() => !document.getElementById('scene-lab').disabled, null, { timeout: 90000 });
  for (let i = 0; i < 6; i++) await page.locator('#scene-count-' + i).fill(String(COUNTS[i]));
  await page.locator('#scene-seed').fill('42');
  if (configure) await configure(page);
  await page.waitForFunction(() => !document.getElementById('mobile-start-button').disabled, null, { timeout: 90000 });
  await page.locator('#mobile-start-button').click();
  await page.waitForFunction(() => { const s = window.__ARENA_RPC__?.getState(); return s?.phase === 'error' || s?.telemetry?.tick >= 30; }, null, { timeout: 180000 });
  const s = await page.evaluate(() => window.__ARENA_RPC__.getState());
  assert.notEqual(s.phase, 'error', 'world failed to start');
  return page.evaluate(() => window.__ARENA_RPC__.getSceneRecipe());
}

const row = { id: 'hybrid-founders', status: 'NOT_RUN', errors: [], checks: {} };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', e => row.errors.push(String(e)));
  page.setDefaultTimeout(30000);

  // ---- Flow A: a seeded directional cross + a specimen-only blend. ----
  const recipeA = await startWorld(page, async p => {
    assert.equal(await p.locator('#hybrid-lab').isVisible(), true, 'hybrid panel not visible');
    const version = await p.evaluate(() => window.__HYBRID_FOUNDERS__?.version);
    assert.equal(version, HybridFounders.VERSION, 'injected module version mismatch');
    await p.selectOption('#hf-a', 'swarm-worm');
    await p.selectOption('#hf-b', 'bramble-urchin');
    await p.selectOption('#hf-mode', 'directional');
    await p.selectOption('#hf-structure', 'B'); // urchin structure: traits+physio from B, affinity+diet from A
    await p.selectOption('#hf-host', 'auto');   // resolves to the structure donor (urchin)
    await p.locator('#hf-count').fill('2');
    // (i) Preview provenance, gene by gene, against the module itself.
    const expected = HybridFounders.crossGenomes(
      HybridFounders.archetypeById('swarm-worm'), HybridFounders.archetypeById('bramble-urchin'),
      'directional', { structure: 'B' });
    const cells = await p.locator('#hf-preview > span').all();
    assert.equal(cells.length, 16, 'preview must show 16 genes');
    for (let i = 0; i < 16; i++) {
      const text = await cells[i].textContent();
      assert.ok(Math.abs(Number(text) - Math.round(expected.genome[i] * 100) / 100) < 0.001, 'gene ' + i + ' preview ' + text + ' != ' + expected.genome[i]);
      const bg = await cells[i].evaluate(el => getComputedStyle(el).backgroundColor);
      const want = expected.provenance[i] === 'A' ? 'rgb(242, 178, 92)' : 'rgb(94, 169, 230)';
      assert.equal(bg, want, 'gene ' + i + ' donor colour');
    }
    row.checks.previewProvenance = 'directional worm x urchin, structure=B: 16/16 genes + colours';
    const hostNote = await p.locator('#hf-host-note').textContent();
    assert.ok(hostNote.includes('Bramble Urchins'), 'host note must name the resolved host: ' + hostNote);
    row.checks.hostNote = hostNote.trim();
    // Register the seeded cross, then a specimen-only blend.
    await p.locator('#hf-register').click();
    await p.selectOption('#hf-mode', 'blend');
    await p.locator('#hf-specimen').check();
    await p.locator('#hf-register').click();
    const regs = await p.evaluate(() => ({ defs: window.__HYBRID_FOUNDERS__.defs(), plan: window.__HYBRID_FOUNDERS__.plan() }));
    assert.equal(regs.defs.length, 2, 'two crosses registered');
    assert.equal(regs.plan.length, 1, 'only the seeded cross is planned');
    assert.equal(regs.plan[0].count, 2);
    row.checks.registered = regs.defs.map(d => d.id);
    row.checks.seededDefId = regs.plan[0].defId;
    row.checks.specimenDefId = regs.defs.find(d => d.id !== regs.plan[0].defId).id;
  });
  assert.ok(recipeA, 'scene recipe missing after start');
  assert.equal(recipeA.composition, 'hybrid composition', 'composition label: ' + recipeA.composition);
  assert.deepEqual(recipeA.counts, COUNTS, 'canonical founder counts must exclude hybrids');
  assert.equal(recipeA.hybrids.length, 2, 'two hybrid founders in the recipe');
  for (const h of recipeA.hybrids) {
    assert.equal(h.defId, row.checks.seededDefId, 'seeded hybrid must be the directional cross');
    assert.equal(h.host, 1, 'hybrid host slot must be the urchin slot');
    assert.deepEqual(h.parents, ['swarm-worm', 'bramble-urchin']);
    assert.equal(h.mode, 'directional');
  }
  assert.ok(!recipeA.hybrids.some(h => h.defId === row.checks.specimenDefId), 'specimen cross leaked into the seeded world');
  row.checks.recipeA = { composition: recipeA.composition, hybrids: recipeA.hybrids.length, canonicalFingerprint: recipeA.canonicalFingerprint };
  await ctx.close();

  // ---- Flow B: control — identical scene, no hybrids registered. ----
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', e => row.errors.push('control: ' + String(e)));
  page2.setDefaultTimeout(30000);
  const recipeB = await startWorld(page2, null);
  assert.equal(recipeB.composition, 'canonical composition');
  assert.deepEqual(recipeB.hybrids, []);
  assert.deepEqual(recipeB.counts, COUNTS);
  row.checks.recipeB = { composition: recipeB.composition, canonicalFingerprint: recipeB.canonicalFingerprint };
  // (ii) The canonical prefix of every buffer is byte-identical.
  assert.equal(recipeA.canonicalFingerprint, recipeB.canonicalFingerprint,
    'canonical prefix fingerprint differs: hybrid run ' + recipeA.canonicalFingerprint + ' vs control ' + recipeB.canonicalFingerprint);
  row.checks.canonicalPrefixByteIdentical = recipeA.canonicalFingerprint;
  await ctx2.close();

  assert.deepEqual(row.errors, [], 'page errors: ' + row.errors.join(' | '));
  row.status = 'PASS_MEASUREMENT_ONLY';
} catch (e) { row.status = 'FAIL'; row.error = String(e); }
receipt.rows.push(row);
receipt.status = row.status;
await save();
console.log(JSON.stringify(row, null, 2));
await browser.close();
await server.close();
if (row.status !== 'PASS_MEASUREMENT_ONLY') process.exit(1);
