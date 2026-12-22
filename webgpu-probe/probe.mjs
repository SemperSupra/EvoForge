// WebGPU adapter probe for GHA runners.
// Launches the *installed* Google Chrome (playwright channel:'chrome',
// playwright-core only -- NOT the Playwright-bundled headless shell) against a
// localhost page (secure context) and reports navigator.gpu / requestAdapter /
// requestDevice evidence per flag combo. Writes results JSON to RESULTS_FILE.
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';

const PAGE = '<!doctype html><meta charset="utf-8"><title>webgpu-probe</title><body>probe</body>';

const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(PAGE);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const COMBO_C = [
  '--enable-unsafe-swiftshader',
  '--use-vulkan=swiftshader',
  '--enable-features=Vulkan,WebGPU',
  '--disable-vulkan-surface',
];

let combos;
if (process.env.PROBE_MODE === 'headed') {
  combos = [{ id: 'd-headed-c', headless: false, args: COMBO_C }];
} else {
  combos = [
    { id: 'z-default', headless: true, args: [] },
    { id: 'a-unsafe-swiftshader', headless: true, args: ['--enable-unsafe-swiftshader'] },
    { id: 'b-a-plus-angle-swiftshader', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
    { id: 'c-vulkan-swiftshader', headless: true, args: COMBO_C },
    {
      id: 'e-webgpu-adapter-swiftshader',
      headless: true,
      args: ['--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader'],
    },
    {
      id: 'f-c-plus-webgpu-adapter-swiftshader',
      headless: true,
      args: [...COMBO_C, '--use-webgpu-adapter=swiftshader'],
    },
  ];
}

async function probeOne(combo) {
  const out = { combo: combo.id, headless: combo.headless, args: combo.args };
  let browser;
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      headless: combo.headless,
      args: combo.args,
      timeout: 60000,
    });
    out.browserVersion = browser.version();
    const page = await browser.newPage();
    await page.goto(url, { timeout: 30000 });
    out.result = await page.evaluate(async () => {
      const r = { gpuInNavigator: 'gpu' in navigator, ua: navigator.userAgent };
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2');
        if (gl) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          r.webgl2Renderer = ext
            ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
            : gl.getParameter(gl.RENDERER);
        } else {
          r.webgl2Renderer = null;
        }
      } catch (e) {
        r.webgl2Error = String(e);
      }
      if (!navigator.gpu) return r;
      const timeoutP = (ms, v) => new Promise((res) => setTimeout(() => res(v), ms));
      try {
        const adapter = await Promise.race([
          navigator.gpu.requestAdapter(),
          timeoutP(20000, 'TIMEOUT'),
        ]);
        if (adapter === 'TIMEOUT') {
          r.adapter = 'TIMEOUT';
          return r;
        }
        r.adapter = adapter ? 'non-null' : null;
        if (adapter) {
          try {
            const info = adapter.info || (await adapter.requestAdapterInfo());
            r.adapterInfo = {
              vendor: info.vendor,
              architecture: info.architecture,
              device: info.device,
              description: info.description,
            };
          } catch (e) {
            r.adapterInfoError = String(e);
          }
          try {
            const device = await Promise.race([
              adapter.requestDevice(),
              timeoutP(20000, 'TIMEOUT'),
            ]);
            if (device === 'TIMEOUT') {
              r.device = 'TIMEOUT';
            } else if (device) {
              r.device = 'ok';
              try {
                device.queue.submit([]);
                r.queueSubmit = 'ok';
              } catch (e) {
                r.queueSubmitError = String(e);
              }
              // Minimal real work: 4-byte buffer round-trip via compute-less copy.
              try {
                const buf = device.createBuffer({
                  size: 4,
                  usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
                });
                r.bufferCreate = 'ok';
                buf.destroy();
              } catch (e) {
                r.bufferCreateError = String(e);
              }
            } else {
              r.device = null;
            }
          } catch (e) {
            r.deviceError = String(e);
          }
        }
      } catch (e) {
        r.adapterError = String(e);
      }
      return r;
    });
  } catch (e) {
    out.launchError = String(e).slice(0, 800);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  return out;
}

const results = [];
for (const combo of combos) {
  const r = await probeOne(combo);
  results.push(r);
  console.log(JSON.stringify(r));
}
const payload = {
  os: process.platform,
  mode: process.env.PROBE_MODE || 'headless',
  node: process.version,
  results,
};
const outFile = process.env.RESULTS_FILE || 'results.json';
fs.writeFileSync(outFile, JSON.stringify(payload, null, 2));
console.log(`WROTE ${outFile}`);
server.close();
