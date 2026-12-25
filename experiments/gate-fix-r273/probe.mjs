// EvoForge r273 probe — EvoForge-private #31 gate-fix acceptance rows.
//
// scripts/verify-dist.mjs was modernized to the current product; this probe
// proves the gate still bites in both directions, against the dist built
// from this exact tree (DIST_DIR, default 'dist'):
//   Row 1 (clean build passes): verify-dist exits 0 on the unmodified
//     dist and reports the full allowlisted artifact count.
//   Row 2 (unexpected directory rejected): a copy of the dist with one
//     added directory (unexpected-r273/) fails with
//     "Unexpected directory unexpected-r273".
//   Row 3 (unexpected artifact rejected): a copy with one added root
//     file fails with "Unexpected artifact".
//   Row 4 (identity still exact): a copy whose release.json carries a
//     foreign qualification string fails with
//     "Arena candidate provenance mismatch".
// The probe never mutates the real dist; corrupted copies live in a
// temporary directory that is removed afterwards.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const distDir = process.env.DIST_DIR || 'dist';
const out = 'gate-fix-r273-evidence';
await mkdir(out, { recursive: true });
const rows = [];
const check = (name, pass, detail) => { rows.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + ' — ' + detail); };

function runGate(dir) {
  try {
    const stdout = execFileSync('node', ['scripts/verify-dist.mjs', dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out: stdout.trim() };
  } catch (e) {
    return { code: e.status ?? 1, out: ((e.stdout || '') + (e.stderr || '')).trim() };
  }
}

const errLine = out => (out.split('\n').find(l => l.includes('Error:')) || out.split('\n').filter(Boolean).pop() || '');
const clean = runGate(distDir);
check('clean-dist-passes', clean.code === 0 && /^PASS: \d+ allowlisted static artifacts/.test(clean.out), clean.out.split('\n').pop());

const scratch = await mkdtemp(join(tmpdir(), 'r273-gate-'));
try {
  const dirCopy = join(scratch, 'with-dir');
  await cp(distDir, dirCopy, { recursive: true });
  await mkdir(join(dirCopy, 'unexpected-r273'));
  await writeFile(join(dirCopy, 'unexpected-r273', 'x.txt'), 'corruption fixture\n');
  const r2 = runGate(dirCopy);
  check('unexpected-directory-rejected', r2.code !== 0 && r2.out.includes('Unexpected directory unexpected-r273'), errLine(r2.out));

  const fileCopy = join(scratch, 'with-file');
  await cp(distDir, fileCopy, { recursive: true });
  await writeFile(join(fileCopy, 'unexpected-r273.txt'), 'corruption fixture\n');
  const r3 = runGate(fileCopy);
  check('unexpected-artifact-rejected', r3.code !== 0 && r3.out.includes('Unexpected artifact unexpected-r273.txt'), errLine(r3.out));

  const idCopy = join(scratch, 'with-foreign-id');
  await cp(distDir, idCopy, { recursive: true });
  const manifest = JSON.parse(await readFile(join(idCopy, 'release.json'), 'utf8'));
  manifest.qualification = 'r999-foreign-not-this-candidate';
  await writeFile(join(idCopy, 'release.json'), JSON.stringify(manifest, null, 2) + '\n');
  const r4 = runGate(idCopy);
  check('foreign-identity-rejected', r4.code !== 0 && r4.out.includes('Arena candidate provenance mismatch'), errLine(r4.out));
} finally {
  await rm(scratch, { recursive: true, force: true });
}

const verdict = rows.every(r => r.pass) ? 'PASS' : 'FAIL';
await writeFile(out + '/receipt.json', JSON.stringify({ probe: 'gate-fix-r273', source: process.env.GITHUB_SHA || null, distDir, rows, verdict }, null, 2));
console.log('gate-fix-r273 probe:', verdict, `(${rows.filter(r => r.pass).length}/${rows.length} rows)`);
if (verdict !== 'PASS') process.exit(1);
