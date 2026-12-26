// EvoForge r275 probe — EvoForge-private #31 regime-repair rows.
//
// The r275 batch completes the policy-regime repair: it remediates the
// lockfile audit finding, refreshes the isolated-browser Chromium pin,
// and re-pins the script's lockfile_sha. This probe proves the static
// consistency of that repair against the exact tree:
//   Row 1 (audit remediation minimal + exact): the lockfile's
//     cross-spawn entry is exactly 7.1.2 with the fixed release's
//     resolved URL and integrity (GHSA-ghv9-86vm-4v8m fixed range
//     >=7.1.0; 7.1.2 also clears GHSA-m6qr-m48x-3xhh <7.1.0 and
//     GHSA-w3gc-668g-rf8f <7.1.1), and package.json carries no
//     cross-spawn entry of its own (the remediation moved exactly one
//     lockfile entry and no manifest — diagnostic run 51858932696).
//   Row 2 (package pins recomputed): the script's package_sha equals
//     sha256(package.json) and lockfile_sha equals
//     sha256(package-lock.json), computed from this tree.
//   Row 3 (chromium pin current): public-qualification.yml pins
//     chromium=158.0.8127.107-r0 (the Alpine v3.24 community index's
//     current exact version; index evidence recorded with the batch)
//     and no longer carries the stale 158.0.8127.36-r0; the companion
//     icu-data-full pin stays 78.1-r0 (still index-current).
//   Row 4 (compiler pins carried): Dockerfile.compiler still pins
//     nodejs 24.24.0-r0 + sqlite-libs 3.54.1-r1 (the r274 refresh,
//     index-unchanged since), and the script's node assertion follows.
//   Row 5 (manifest pin well-formed): manifest_sha is a 64-hex pin.
//     Its VALUE is proven by the r275 PQ-mirror run's qualify-mode
//     exercise of build-alpine-candidate.sh (the first run ever to
//     pass the audit gate and reach the qualify check), recorded on
//     EvoForge-private #31.
//   Row 6 (dist-gate names this candidate): verify-dist's expected
//     qualification equals public/release.json's current string (re-pointed at r276: the r275 repair content this probe guards is unchanged).
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const out = 'regime-repair-r275-evidence';
await mkdir(out, { recursive: true });
const rows = [];
const check = (name, pass, detail) => { rows.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + ' — ' + detail); };
const H = b => createHash('sha256').update(b).digest('hex');

const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const cs = (lock.packages || {})['node_modules/cross-spawn'] || {};
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const allSpecs = JSON.stringify({ d: pkg.dependencies || {}, dd: pkg.devDependencies || {} });
check('audit-remediation-minimal-exact',
  cs.version === '7.1.2'
    && cs.resolved === 'https://registry.npmjs.org/cross-spawn/-/cross-spawn-7.1.2.tgz'
    && cs.integrity === 'sha512-8BPK2r+sKWC8sDinRwLwrFMq2lXTBBwzYYEB9LiCznfMurOi4FOvQflq3XOLGG+HPdMSVpe+k/s96+AtDEOgPg=='
    && !allSpecs.includes('cross-spawn'),
  `cross-spawn=${cs.version} resolved/integrity exact; package.json cross-spawn-free`);

const script = await readFile('scripts/build-alpine-candidate.sh', 'utf8');
const pinOf = name => (script.match(new RegExp('^' + name + '=([0-9a-f]{64})', 'm')) || [])[1];
const pkgSha = H(await readFile('package.json'));
const lockSha = H(await readFile('package-lock.json'));
check('package-pins-recomputed',
  pinOf('package_sha') === pkgSha && pinOf('lockfile_sha') === lockSha,
  `package_sha=${pinOf('package_sha') === pkgSha} lockfile_sha=${pinOf('lockfile_sha') === lockSha} (${lockSha})`);

const pq = await readFile('.github/workflows/public-qualification.yml', 'utf8');
check('chromium-pin-current',
  pq.includes('chromium=158.0.8127.107-r0') && !pq.includes('chromium=158.0.8127.36-r0') && pq.includes('icu-data-full=78.1-r0'),
  'chromium=158.0.8127.107-r0 pinned; stale pin absent; icu-data-full=78.1-r0');

const dockerfile = await readFile('containers/alpine/Dockerfile.compiler', 'utf8');
const apkLine = dockerfile.split('\n').find(l => l.includes('apk add')) || '';
const pins = Object.fromEntries([...apkLine.matchAll(/([A-Za-z0-9_.+-]+)=([0-9][^\s]*)/g)].map(m => [m[1], m[2]]));
const nodeAssert = (script.match(/test "\$\(node --version\)" = (v[0-9.]+)/) || [])[1];
check('compiler-pins-carried',
  pins.nodejs === '24.24.0-r0' && pins['sqlite-libs'] === '3.54.1-r1' && nodeAssert === 'v24.24.0',
  `nodejs=${pins.nodejs} sqlite-libs=${pins['sqlite-libs']} node assertion=${nodeAssert}`);

check('manifest-pin-well-formed', /^[0-9a-f]{64}$/.test(pinOf('manifest_sha') || ''),
  `manifest_sha=${pinOf('manifest_sha')} (value proven by the r275 PQ-mirror qualify run, #31)`);

const gate = await readFile('scripts/verify-dist.mjs', 'utf8');
const release = JSON.parse(await readFile('public/release.json', 'utf8'));
check('dist-gate-names-this-candidate',
  gate.includes(`release.qualification!=='${release.qualification}'`) && release.qualification === 'r276-integrated-composite-disposition-research-not-release',
  `verify-dist expects qualification=${release.qualification}`);

const verdict = rows.every(r => r.pass) ? 'PASS' : 'FAIL';
await writeFile(out + '/receipt.json', JSON.stringify({ probe: 'regime-repair-r275', source: process.env.GITHUB_SHA || null, rows, verdict }, null, 2));
console.log('regime-repair-r275 probe:', verdict, `(${rows.filter(r => r.pass).length}/${rows.length} rows)`);
if (verdict !== 'PASS') process.exit(1);
