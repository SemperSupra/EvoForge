// EvoForge r279 probe — EvoForge-private #38 acceptance rows, plus the
// bundled lens-defaults rows receipted on #36 (diagnostic 8313088597).
//
// Hybrid Lab: on the default session (seed 123456789, fresh profile,
// no favorites) the panel must pick a compatible different-type pair
// by default and render the child of EVERY mode side by side — block
// splice, both directional crosses, per-gene blend, three chimeras,
// two backcrosses — each labelled with mode, child type, F-generation
// and lineage. An alien pair (type distance 3) must be refused in the
// UI with the reason shown. A child saved with the sterile toggle
// must land in the Library AND be refused as a parent (disabled in
// the parent selects — the mule rule enforced, not just labelled).
//
// Lens defaults: the rings carry the default saturation >= 40% filter
// ring with a non-degenerate distribution on this same population
// (the unfiltered funnel measured [0,0,16,0] for whole sessions in
// the #36 diagnostic; the unit suite pins the exact gen-0 split
// [0,0,11,5,0] with the same engine code); the filter ring stays
// removable. The population radar defaults to individual points with
// saturation as the angle axis.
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
const sha = async (rel) => createHash("sha256").update(await readFile(resolve(base, rel))).digest("hex");

// ---- Source pins -------------------------------------------------------
{
  const rel = JSON.parse(await readFile(resolve(base, "release.json"), "utf8"));
  check("source/qualification", rel.qualification === "r279-integrated-hybrids-research-not-release" && rel.channel === "research-only" && rel.version === "0.2.0-rdte.256", JSON.stringify(rel));
  const alife = await sha("experiences/alife/index.html");
  const wasm = await sha("experiences/alife/compiled.wasm");
  check("source/alife-bytes-unchanged", alife === "9099ff40404d5ac378391ea904812da18a22e2be11b5bad84d16129027a71018" && wasm === "6762e629184372ff73b14aa20040dcb0e0c4d105a6bfe7b27df6ef28779382b4", `alife=${alife} wasm=${wasm}`);
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "no-preference" });
const page = await ctx.newPage();
await page.goto(root + "?experience=mosaic-craft");
await page.waitForSelector(".grid .card .fav-overlay");
await page.waitForFunction(() => [...document.querySelectorAll(".grid .card")].length === 16 && [...document.querySelectorAll(".grid .card")].every(c => c.dataset.renderState === "ready"), null, { timeout: 90000 });
// ---- Hybrid Lab (EvoForge-private #38) ---------------------------------
// Runs BEFORE the lens rows below switch the pipeline to live:
// live mode keeps the aux render worker saturated with full-size
// lens renders, which starves these thumbnail renders under
// software rendering (measured locally: canvases never paint).
{
  await page.waitForSelector(".hybrid-lab .hybrid-card canvas", { timeout: 30000 });
  const panel = await page.evaluate(() => ({
    info: document.querySelector(".hybrid-pair-info")?.textContent || "",
    titles: [...document.querySelectorAll(".hybrid-card .hybrid-card-title")].map(e => e.textContent),
    metas: [...document.querySelectorAll(".hybrid-card .small")].map(e => e.textContent)
  }));
  check("hybrids/default-pair-compatible", /type distance [12] \((close|kin)\)/.test(panel.info), panel.info);
  const want = ["Block splice", "Directional — A structure × B surface", "Directional — B structure × A surface", "Per-gene blend", "Chimera — horizontal bands", "Chimera — quadrants", "Chimera — Voronoi cells", "Backcross → A", "Backcross → B"];
  check("hybrids/all-modes-side-by-side", panel.titles.length === 9 && want.every((w, i) => panel.titles[i].startsWith(w)), JSON.stringify(panel.titles));
  check("hybrids/children-labelled-with-lineage", panel.metas.length === 9 && panel.metas.slice(0, 7).every(m => /· F1 · lineage hyb-[a-z0-9]+ · fertile/.test(m)) && panel.metas.slice(7).every(m => /· F2 · lineage hyb-[a-z0-9]+ · fertile/.test(m)), JSON.stringify(panel.metas));
  // Every child canvas paints a real (non-placeholder, varied) image.
  await page.waitForFunction(() => [...document.querySelectorAll(".hybrid-card canvas")].every(cv => {
    const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    const seen = new Set(); for (let i = 0; i < d.length; i += 401 * 4) seen.add(d[i] * 65536 + d[i + 1] * 256 + d[i + 2]);
    return seen.size > 8;
  }), null, { timeout: 300000 });
  check("hybrids/all-children-rendered", true, "9 child canvases painted with varied pixels");
  const samples = await page.evaluate(() => [...document.querySelectorAll(".hybrid-card canvas")].map(cv => {
    const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    const pts = []; for (let i = 0; i < d.length; i += 1733 * 4) pts.push(d[i], d[i + 1], d[i + 2]);
    return pts.join();
  }));
  check("hybrids/directional-orders-differ", samples[1] !== samples[2], "A-structure and B-structure children must differ (liger != tigon)");
  check("hybrids/modes-differ-from-each-other", samples[0] !== samples[1] && samples[4] !== samples[5] && samples[4] !== samples[6], "splice != directional; chimera partitions differ");
  // Alien pair: refused in the UI with the reason, no children.
  const alien = await page.evaluate(() => {
    const selA = document.querySelector('select[data-hybrid-parent="a"]');
    const selB = document.querySelector('select[data-hybrid-parent="b"]');
    const typeOf = (o) => { const m = / — (.+?) · (.+?) · (.+?)( · sterile.*)?$/.exec(o.textContent || ""); return m ? [m[1], m[2], m[3]] : null; };
    const optsA = [...selA.options].filter(o => !o.disabled), optsB = [...selB.options].filter(o => !o.disabled);
    for (const oa of optsA) for (const ob of optsB) {
      if (oa.value === ob.value) continue;
      const ta = typeOf(oa), tb = typeOf(ob);
      if (ta && tb && ta[0] !== tb[0] && ta[1] !== tb[1] && ta[2] !== tb[2]) {
        const keep = { a: selA.value, b: selB.value };
        selA.value = oa.value; selA.dispatchEvent(new Event("change", { bubbles: true }));
        selB.value = ob.value; selB.dispatchEvent(new Event("change", { bubbles: true }));
        return keep;
      }
    }
    return null;
  });
  check("hybrids/alien-pair-exists-in-roster", !!alien, "the default population must contain a distance-3 pair to exercise the refusal");
  if (alien) {
    await page.waitForSelector("[data-hybrid-refusal]", { timeout: 15000 });
    const refusal = await page.evaluate(() => ({
      text: document.querySelector("[data-hybrid-refusal]")?.textContent || "",
      cards: document.querySelectorAll(".hybrid-card").length
    }));
    check("hybrids/alien-cross-refused-with-reason", /Alien cross refused/.test(refusal.text) && /compatibility limit/.test(refusal.text) && refusal.cards === 0, refusal.text);
    await page.evaluate((keep) => {
      const selA = document.querySelector('select[data-hybrid-parent="a"]');
      const selB = document.querySelector('select[data-hybrid-parent="b"]');
      selA.value = keep.a; selA.dispatchEvent(new Event("change", { bubbles: true }));
      selB.value = keep.b; selB.dispatchEvent(new Event("change", { bubbles: true }));
    }, alien);
    await page.waitForSelector(".hybrid-lab .hybrid-card canvas", { timeout: 30000 });
  }
  // Mule rule: a child saved sterile joins the Library and is refused
  // as a parent (its roster option is disabled).
  const before = await page.evaluate(() => Number(document.querySelector(".lib-count")?.textContent || 0));
  await page.evaluate(() => { const f = document.querySelector('select[data-hybrid-fertility]'); f.value = "sterile"; f.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.waitForSelector(".hybrid-lab .hybrid-card [data-hybrid-save]", { timeout: 30000 });
  await page.locator(".hybrid-lab .hybrid-card [data-hybrid-save]").first().click();
  await page.waitForFunction((n) => Number(document.querySelector(".lib-count")?.textContent || 0) === n + 1, before, { timeout: 30000 });
  const sterileOption = await page.evaluate(() => [...document.querySelectorAll('select[data-hybrid-parent="a"] option')].some(o => o.disabled && /sterile \(Library only\)/.test(o.textContent || "")));
  check("hybrids/sterile-child-in-library-but-not-a-parent", sterileOption, "sterile hybrid saved; its parent-select option is disabled");
  await page.evaluate(() => { const f = document.querySelector('select[data-hybrid-fertility]'); f.value = "fertile"; f.dispatchEvent(new Event("change", { bubbles: true })); });
}

// Live pipeline so lens stages settle immediately for the lens rows.
await page.evaluate(() => {
  const sel = document.querySelector('select[aria-label="Pipeline presentation"]');
  sel.value = "live"; sel.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.waitForTimeout(600);

// ---- Lens defaults (EvoForge-private #36) ------------------------------
{
  const stages = await page.evaluate(() => [...document.querySelectorAll('select[aria-label="Browse ring stage"] option')].map(o => o.textContent));
  const parsed = stages.map(t => { const m = /^(.*) · (\d+) here$/.exec(t || ""); return m ? { label: m[1], here: Number(m[2]) } : { label: t, here: -1 }; });
  const filter = parsed.find(s => s.label.startsWith("Saturation"));
  const eligible = parsed.find(s => s.label === "Eligible");
  check("lens/default-filter-ring-present", parsed.length === 5 && !!filter && filter.label === "Saturation ≥ 40%", JSON.stringify(parsed));
  check("lens/default-filter-distribution-nondegenerate", !!filter && !!eligible && filter.here >= 1 && filter.here <= 15 && eligible.here >= 1 && filter.here + eligible.here === 16, JSON.stringify(parsed));
  const radar = await page.evaluate(() => ({
    display: document.querySelector('select[aria-label="Radar display"]')?.value,
    angle: document.querySelector('#mosaic-lens-right select[aria-label="Angle"]')?.value,
    chartDisplay: document.querySelector("svg.population-plot")?.dataset.display,
    clusters: Number(document.querySelector("svg.population-plot")?.dataset.clusterCount),
    measured: Number(document.querySelector("svg.population-plot")?.dataset.measuredCount)
  }));
  check("lens/radar-defaults-individual-saturation", radar.display === "individual" && radar.chartDisplay === "individual" && radar.angle === "saturation" && radar.measured === 16, JSON.stringify(radar));
  // The default filter ring is a default, not a fixture: removing it
  // returns the rings to the four pipeline stages.
  await page.getByRole("button", { name: "Remove Saturation ring 1" }).click();
  await page.waitForFunction(() => document.querySelectorAll('select[aria-label="Browse ring stage"] option').length === 4, null, { timeout: 15000 });
  check("lens/default-filter-removable", true, "stages back to 4 after removing the default filter ring");
}

console.log(JSON.stringify(rows, null, 1));
await ctx.close();
await browser.close();
server.close();
