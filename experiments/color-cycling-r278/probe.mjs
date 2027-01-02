// INTEGRATION RE-POINT (r283, 2027-01-02): pins advanced to the r283 candidate (ALife chain …hybrid-founders-r281 then loading-progress-r283 patch; qualification r283-integrated-loading-progress-research-not-release; EvoForge-private #42). Assertions otherwise unchanged.
// EvoForge r278 probe — EvoForge-private #36 acceptance rows.
//
// Color cycling for the Craft Lab (mosaic@3.0.0): candidates whose
// palette carries an authored cycle track animate within their
// generation by palette-LUT rotation; everything else stays static.
// The population is pinned by session seed 3 (set through the app's
// own Session seed control, fresh profile, no favorites). The seed's
// generation-0 population was computed with the shipped engine code
// before this probe was written:
//
//   animating (track palette, range > 0): idx 4,5,8,9,10,12,14,15
//   static (no track, or range gene 0):   idx 0,1,2,3,6,7,11,13
//
// Pixel sampling is the oracle: a candidate animates iff its card
// canvas pixels change across samples while the app is otherwise
// idle. Rows: source pins; the exact animated/static partition of
// the pinned population; focus-view animation; stillness under
// prefers-reduced-motion; the 28-gene genome landing in the Library;
// and a synthetic benchmark of the redraw kernel (the same typed-
// array loop shape as src/ui/color-cycle.ts redrawIndexed, run in
// the qualification browser — labelled synthetic, not app timing).
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createHash } from "node:crypto";
const base = resolve(process.env.SITE_DIR || "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer(async (req, res) => { try { const u = new URL(req.url, "http://localhost"); let rel = decodeURIComponent(u.pathname.slice(1)); if (!rel || rel.endsWith("/")) rel += "index.html"; const p = resolve(base, rel); if (p !== base && !p.startsWith(base + sep)) throw new Error("outside"); const info = await stat(p); if (!info.isFile()) throw new Error("not file"); res.writeHead(200, { "content-type": mime[extname(p).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" }); res.end(await readFile(p)); } catch { res.writeHead(404); res.end(); } });
await new Promise(r => server.listen(0, "127.0.0.1", r));
const root = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const rows = []; const check = (id, ok, detail) => { rows.push({ id, ok: !!ok, detail }); if (!ok) process.exitCode = 1; };
const ANIM = [4, 5, 8, 9, 10, 12, 14, 15];
const STATIC = [0, 1, 2, 3, 6, 7, 11, 13];
const sha = async (rel) => createHash("sha256").update(await readFile(resolve(base, rel))).digest("hex");

// ---- Source pins -------------------------------------------------------
{
  const rel = JSON.parse(await readFile(resolve(base, "release.json"), "utf8"));
  check("source/qualification", rel.qualification === "r283-integrated-loading-progress-research-not-release" && rel.channel === "research-only" && rel.version === "0.2.0-rdte.256", JSON.stringify(rel));
  const alife = await sha("experiences/alife/index.html");
  const wasm = await sha("experiences/alife/compiled.wasm");
  check("source/alife-bytes-unchanged", alife === "77675c2e17ab8b426c3fdb5d1902f673185c21c99a3869d4d82943d805de6e3d" && wasm === "6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4", `alife=${alife} wasm=${wasm}`);
}

async function openCraftSeeded(ctx) {
  const page = await ctx.newPage();
  await page.goto(root + "?experience=mosaic-craft");
  await page.waitForSelector(".grid .card .fav-overlay");
  await page.getByRole("button", { name: "Design options" }).click();
  await page.evaluate(() => {
    const seed = document.querySelector('input[aria-label="Session seed"]');
    seed.value = "3";
    seed.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(() => [...document.querySelectorAll(".grid .card")].length === 16 && [...document.querySelectorAll(".grid .card")].every(c => c.dataset.renderState === "ready"), null, { timeout: 90000 });
  await page.waitForTimeout(400);
  return page;
}
const sampleCards = (page) => page.evaluate(() => [...document.querySelectorAll(".grid .card canvas")].map(cv => {
  const ctx = cv.getContext("2d"); const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const pts = []; for (let i = 0; i < d.length; i += 991 * 4) pts.push(d[i], d[i + 1], d[i + 2]);
  return pts;
}));
const changedIdx = (a, b) => { const out = []; for (let i = 0; i < a.length; i++) { if (a[i].join() !== b[i].join()) out.push(i); } return out; };

// ---- Grid partition + focus + library (motion allowed) -----------------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "no-preference" });
  const page = await openCraftSeeded(ctx);
  const s0 = await sampleCards(page);
  await page.waitForTimeout(900);
  const s1 = await sampleCards(page);
  await page.waitForTimeout(900);
  const s2 = await sampleCards(page);
  const changed = [...new Set([...changedIdx(s0, s1), ...changedIdx(s1, s2), ...changedIdx(s0, s2)])].sort((x, y) => x - y);
  check("grid/animates-exactly-the-track-population", JSON.stringify(changed) === JSON.stringify(ANIM), `changed=${JSON.stringify(changed)} expected=${JSON.stringify(ANIM)}`);
  check("grid/static-candidates-never-move", STATIC.every(i => !changed.includes(i)), `static=${JSON.stringify(STATIC)} changed=${JSON.stringify(changed)}`);

  // Focus view animates (candidate 4: ravenna, range 1, rate 0.75).
  await page.locator(".grid .card canvas").nth(4).click();
  await page.waitForSelector(".focus-frame canvas");
  await page.waitForTimeout(900);
  const sampleFocus = () => page.evaluate(() => {
    const cv = document.querySelector(".focus-frame canvas");
    const ctx = cv.getContext("2d"); const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const pts = []; for (let i = 0; i < d.length; i += 1543 * 4) pts.push(d[i], d[i + 1], d[i + 2]);
    return { pts, w: cv.width, h: cv.height };
  });
  const f0 = await sampleFocus();
  await page.waitForTimeout(1500);
  const f1 = await sampleFocus();
  check("focus/canvas-is-960x540", f0.w === 960 && f0.h === 540, `${f0.w}x${f0.h}`);
  check("focus/animates", f0.pts.join() !== f1.pts.join(), `samples ${f0.pts.length} pts`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // Genome growth lands in the Library: a favorited candidate's
  // recipe carries 28 genes.
  await page.locator(".grid .card .fav-overlay").first().click();
  await page.waitForFunction(() => document.querySelector(".lib-count")?.textContent?.trim() === "1", null, { timeout: 15000 });
  await page.getByRole("button", { name: /Library/ }).click();
  await page.waitForSelector('[aria-label="Favorites library"]');
  const dlPromise = page.waitForEvent("download", { timeout: 15000 });
  await page.getByRole("button", { name: "Export JSON" }).click();
  const dl = await dlPromise;
  const path = await dl.path();
  const lib = JSON.parse(await readFile(path, "utf8"));
  const len = lib.favorites?.[0]?.recipeJson?.genomeQ16?.length;
  check("library/recipe-genome-length-28", len === 28, `genomeQ16.length=${len}`);
  await ctx.close();
}

// ---- Reduced motion: nothing animates ----------------------------------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "reduce" });
  const page = await openCraftSeeded(ctx);
  const s0 = await sampleCards(page);
  await page.waitForTimeout(1800);
  const s1 = await sampleCards(page);
  const changed = changedIdx(s0, s1);
  check("reduced-motion/everything-static", changed.length === 0, `changed=${JSON.stringify(changed)}`);
  await ctx.close();
}

// ---- Redraw kernel budget (synthetic benchmark, labelled) --------------
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(root);
  const bench = await page.evaluate(() => {
    const run = (w, h) => {
      const n = w * h, index = new Uint8Array(n), delta = new Int16Array(n), target = new Uint8ClampedArray(n * 4);
      const lut = new Int16Array(24); for (let i = 0; i < 24; i++) lut[i] = 40 + i * 7;
      for (let p = 0; p < n; p++) { index[p] = p % 8; delta[p] = (p % 29) - 14; }
      const t0 = performance.now();
      for (let p = 0; p < n; p++) { const j = index[p] * 3, o = p * 4, d = delta[p]; const r = lut[j] + d, g = lut[j + 1] + d, b = lut[j + 2] + d; target[o] = r < 0 ? 0 : r > 255 ? 255 : r; target[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g; target[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b; target[o + 3] = 255; }
      return performance.now() - t0;
    };
    const thumb = Math.min(...Array.from({ length: 5 }, () => run(384, 216)));
    const focus = Math.min(...Array.from({ length: 5 }, () => run(960, 540)));
    return { thumb, focus, grid12: thumb * 12 };
  });
  check("budget/kernel-thumb-and-focus", bench.thumb < 4 && bench.focus < 25, `thumb(384x216)=${bench.thumb.toFixed(2)}ms focus(960x540)=${bench.focus.toFixed(2)}ms grid12-extrapolation=${bench.grid12.toFixed(2)}ms per full repaint pass (synthetic kernel benchmark)`);
  await ctx.close();
}

console.log(JSON.stringify(rows, null, 1));
await browser.close();
server.close();
