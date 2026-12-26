// EvoForge r277 probe — EvoForge-private #31 adaptive-smoke rows.
//
// The r277 batch implements owner decision (a) (#31 comment
// 8080766329): the production smoke's Arena section asserts the
// projection the environment offers, instead of waiting 30 s for the
// full Observe/Play links in environments that cannot project them.
// This probe proves, against the composed candidate site:
//   Row 1 (adaptation shape): scripts/production-smoke.mjs probes the
//     adapter with the launcher's eligibility rule, carries both
//     branches with the exact full entries and the exact observe-lite
//     door (r265/r272 label + href), cross-checks the launcher's
//     settled receipt, and still contains the literal
//     'chromium.launch()' the PQ harness's sed adaptation requires.
//   Row 2 (dist-gate names this candidate): verify-dist's expected
//     qualification equals public/release.json's r277 string.
//   Row 3 (positive): the shipped smoke, run against the composed
//     site served on its hard-coded 127.0.0.1:5174 base, PASSES; the
//     branch it took is recorded from its own output line.
//   Row 4 (negative — corrupted entry): the same smoke run against a
//     scratch copy of the site whose asserted entry href is corrupted
//     (lite branch: the observe-lite door's backend parameter; full
//     branch: the Observe entry's mode) FAILS.
//   Row 5 (negative — forced probe): a scratch copy of the smoke with
//     the probe result forced to the opposite of this environment,
//     run against the genuine site, FAILS (it asserts a projection
//     the launcher did not make).
// Rows 4–5 are the batch's negative controls: the adaptation changes
// WHICH projection is asserted, never WHETHER one is.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const out = 'adaptive-smoke-r277-evidence';
await mkdir(out, { recursive: true });
const rows = [];
const check = (name, pass, detail) => { rows.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + ' — ' + detail); };

const smoke = await readFile('scripts/production-smoke.mjs', 'utf8');
check('adaptation-shape',
  smoke.includes('const probeWebGpu=()=>page.evaluate(')
    && smoke.includes('maxStorageBuffersPerShaderStage')
    && smoke.includes("arenaBranch='full'") && smoke.includes("arenaBranch='lite'")
    && smoke.includes("'Observe (lite) — runs on this browser'")
    && smoke.includes('profile=observe-lite&mode=observe&backend=webgl2&lang=')
    && smoke.includes("receipt.webgpu.state,gpuPresent?'eligible':'unavailable'")
    && smoke.includes('chromium.launch()'),
  'probe + both branches + exact lite door + receipt cross-check present; chromium.launch() literal preserved for the PQ harness sed');

const gate = await readFile('scripts/verify-dist.mjs', 'utf8');
const release = JSON.parse(await readFile('public/release.json', 'utf8'));
check('dist-gate-names-this-candidate',
  gate.includes(`release.qualification!=='${release.qualification}'`) && release.qualification === 'r277-integrated-adaptive-smoke-research-not-release',
  `verify-dist expects qualification=${release.qualification}`);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const serve = async (dir) => {
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:5174').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const data = await readFile(join(dir, '.' + p));
      res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise(r => server.listen(5174, '127.0.0.1', r));
  return server;
};
const runSmoke = (script) => new Promise((resolvePromise) => {
  const child = spawn('node', [script], { cwd: process.cwd(), env: { ...process.env }, timeout: 900000 });
  let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; });
  child.stderr.on('data', d => { stderr += d; });
  child.on('error', e => resolvePromise({ status: -1, stdout, stderr: stderr + String(e) }));
  child.on('close', status => resolvePromise({ status, stdout, stderr }));
});
const branchOf = (stdout) => {
  const line = stdout.trim().split('\n').filter(l => l.includes('"production-smoke"')).pop();
  try { return JSON.parse(line).arenaBranch; } catch { return null; }
};

// Row 3 — positive run against the genuine composed site.
let server = await serve('composed/site');
const pos = await runSmoke('scripts/production-smoke.mjs');
await new Promise(r => server.close(r));
await writeFile(out + '/positive-smoke.log', pos.stdout + '\n--- stderr ---\n' + pos.stderr);
const branch = branchOf(pos.stdout);
check('positive-smoke-passes', pos.status === 0 && (branch === 'lite' || branch === 'full'),
  `exit=${pos.status}; branch=${branch} (this environment: ${branch === 'lite' ? 'no eligible WebGPU adapter — observe-lite door asserted' : 'eligible WebGPU adapter — full entries asserted'})`);

// Row 4 — corrupted asserted entry must fail.
const corruptDir = out + '/corrupt-site';
await cp('composed/site', corruptDir, { recursive: true });
const needle = branch === 'full'
  ? ['experiences/alife/index.html?mode=observe', 'experiences/alife/index.html?mode=observex']
  : ['profile=observe-lite&mode=observe&backend=webgl2', 'profile=observe-lite&mode=observe&backend=webgl9'];
let replacements = 0;
for (const f of await readdir(join(corruptDir, 'assets'))) {
  if (!f.endsWith('.js')) continue;
  const p = join(corruptDir, 'assets', f);
  const s = await readFile(p, 'utf8');
  if (s.includes(needle[0])) { replacements += s.split(needle[0]).length - 1; await writeFile(p, s.split(needle[0]).join(needle[1])); }
}
server = await serve(corruptDir);
const nc1 = await runSmoke('scripts/production-smoke.mjs');
await new Promise(r => server.close(r));
await writeFile(out + '/negative-corrupt-entry.log', nc1.stdout + '\n--- stderr ---\n' + nc1.stderr);
check('negative-corrupted-entry-fails', replacements >= 1 && nc1.status !== 0,
  `corrupted ${replacements} occurrence(s) of the ${branch} entry href; smoke exit=${nc1.status} (must be non-zero)`);

// Row 5 — forced-opposite probe against the genuine site must fail.
const forced = smoke.replace('const gpuPresent=await probeWebGpu();', `const gpuPresent=${branch === 'full' ? 'false' : 'true'};`);
const forcedPath = out + '/forced-smoke.mjs';
await writeFile(forcedPath, forced);
server = await serve('composed/site');
const nc2 = await runSmoke(forcedPath);
await new Promise(r => server.close(r));
await writeFile(out + '/negative-forced-probe.log', nc2.stdout + '\n--- stderr ---\n' + nc2.stderr);
check('negative-forced-probe-fails', forced !== smoke && nc2.status !== 0,
  `probe forced to ${branch === 'full' ? 'absent' : 'present'} against a ${branch} projection; smoke exit=${nc2.status} (must be non-zero)`);

const verdict = rows.every(r => r.pass) ? 'PASS' : 'FAIL';
await writeFile(out + '/receipt.json', JSON.stringify({ probe: 'adaptive-smoke-r277', source: process.env.GITHUB_SHA || null, branch, rows, verdict }, null, 2));
console.log('adaptive-smoke-r277 probe:', verdict, `(${rows.filter(r => r.pass).length}/${rows.length} rows)`);
if (verdict !== 'PASS') process.exit(1);
