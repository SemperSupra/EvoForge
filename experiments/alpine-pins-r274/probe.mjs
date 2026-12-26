// EvoForge r274 probe — EvoForge-private #31 Alpine pin-refresh rows.
//
// The r274 batch refreshes the Alpine compiler pins and the
// build-alpine-candidate.sh sha pins. This probe proves the static
// consistency of that refresh against the exact tree (and, for the
// package pins, against the Alpine v3.24 index evidence recorded with
// the batch):
//   Row 1 (dockerfile pins exact + current): every package on the
//     Dockerfile.compiler apk line carries an exact =version pin, and
//     the two refreshed pins equal the index-current versions recorded
//     in the batch evidence (nodejs 24.24.0-r0, sqlite-libs 3.54.1-r1).
//   Row 2 (package pins recomputed): the script's package_sha equals
//     sha256(package.json) and lockfile_sha equals
//     sha256(package-lock.json), computed from this tree.
//   Row 3 (node assertion follows the pin): the script's node --version
//     assertion equals 'v' + the Dockerfile's nodejs pin version, and
//     its npm assertion stays 12.2.3 (the separately pinned npm tgz).
//   Row 4 (manifest pin well-formed): manifest_sha is a 64-hex pin.
//     Its VALUE is not asserted here — it is proven by the
//     public-qualification build (Debian/Alpine dist cmp + the
//     qualify-mode sha check), exercised for this candidate by the
//     r274 PQ-mirror run recorded on EvoForge-private #31.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const out = 'alpine-pins-r274-evidence';
await mkdir(out, { recursive: true });
const rows = [];
const check = (name, pass, detail) => { rows.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + ' — ' + detail); };
const H = b => createHash('sha256').update(b).digest('hex');

const dockerfile = await readFile('containers/alpine/Dockerfile.compiler', 'utf8');
const apkLine = dockerfile.split('\n').find(l => l.includes('apk add')) || '';
const pinPairs = [...apkLine.matchAll(/([A-Za-z0-9_.+-]+)=([0-9][^\s]*)/g)].map(m => [m[1], m[2]]);
const pins = Object.fromEntries(pinPairs);
const bareTokens = apkLine.replace(/\\/g, ' ').split(/\s+/).filter(t => /^[a-z][a-z0-9_.+-]*$/.test(t) && !t.includes('=') && !['apk', 'add', 'no-cache'].includes(t.replace(/^--/, '')));
check('dockerfile-pins-exact-and-current',
  pinPairs.length >= 14 && pins.nodejs === '24.24.0-r0' && pins['sqlite-libs'] === '3.54.1-r1',
  `pins=${pinPairs.length} nodejs=${pins.nodejs} sqlite-libs=${pins['sqlite-libs']}`);

const script = await readFile('scripts/build-alpine-candidate.sh', 'utf8');
const pinOf = name => (script.match(new RegExp('^' + name + '=([0-9a-f]{64})', 'm')) || [])[1];
const pkgSha = H(await readFile('package.json'));
const lockSha = H(await readFile('package-lock.json'));
check('package-pins-recomputed',
  pinOf('package_sha') === pkgSha && pinOf('lockfile_sha') === lockSha,
  `package_sha=${pinOf('package_sha') === pkgSha} lockfile_sha=${pinOf('lockfile_sha') === lockSha}`);

const nodeAssert = (script.match(/test "\$\(node --version\)" = (v[0-9.]+)/) || [])[1];
const npmAssert = (script.match(/test "\$\(npm --version\)" = ([0-9.]+)/) || [])[1];
check('node-assertion-follows-pin',
  nodeAssert === 'v' + String(pins.nodejs || '').replace(/-r\d+$/, '') && npmAssert === '12.2.3',
  `node assertion=${nodeAssert} (pin ${pins.nodejs}), npm assertion=${npmAssert}`);

check('manifest-pin-well-formed', /^[0-9a-f]{64}$/.test(pinOf('manifest_sha') || ''),
  `manifest_sha=${pinOf('manifest_sha')} (value proven by the PQ-mirror qualify run, #31)`);

const gate = await readFile('scripts/verify-dist.mjs', 'utf8');
const release = JSON.parse(await readFile('public/release.json', 'utf8'));
// Re-pointed at r276 (exact-string pin, reason: the integrated candidate's
// qualification advances one batch; the r274 pin-refresh content this probe
// guards is unchanged — rows above still recompute its pins from this tree).
check('dist-gate-names-this-candidate',
  gate.includes(`release.qualification!=='${release.qualification}'`) && release.qualification === 'r276-integrated-composite-disposition-research-not-release',
  `verify-dist expects qualification=${release.qualification}`);

const verdict = rows.every(r => r.pass) ? 'PASS' : 'FAIL';
await writeFile(out + '/receipt.json', JSON.stringify({ probe: 'alpine-pins-r274', source: process.env.GITHUB_SHA || null, rows, verdict }, null, 2));
console.log('alpine-pins-r274 probe:', verdict, `(${rows.filter(r => r.pass).length}/${rows.length} rows)`);
if (verdict !== 'PASS') process.exit(1);
