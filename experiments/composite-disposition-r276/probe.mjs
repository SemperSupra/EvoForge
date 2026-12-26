// EvoForge r276 probe — EvoForge-private #31 composite-disposition rows.
//
// The r276 batch implements the owner's composite Trivy disposition
// (2026-12-26, #31 comment 8079735237): refresh what a refresh can clear,
// except per-CVE what it cannot. This probe proves the static
// consistency of that disposition against the exact tree, and exercises
// the new gate (scripts/scan-gate.py) on synthetic scan fixtures:
//   Row 1 (base-refresh pins): Dockerfile.compiler pins the five
//     base-inherited packages at the Alpine v3.24 index's current exact
//     versions (busybox/busybox-binsh/ssl_client 1.37.0-r35,
//     libcrypto3/libssl3 3.5.10-r0) plus zlib 1.4-r0 (the one os-pkg
//     MEDIUM), and the base digest pin in build-alpine-candidate.sh is
//     unchanged — it was verified already-current (alpine:3.24 =
//     3.24.4, the newest 3.24 point release; its minirootfs predates
//     the fixes, which is why the refresh lands as pins).
//   Row 2 (exception file exact): policy/tooling-vuln-exceptions.json
//     carries exactly the 23 enumerated npm-bundle entries (22 tar
//     7.5.22 CVEs + promzard CVE-2026-127109; enumeration #31 comment
//     8078943602) and the disposition/scope/re-check fields.
//   Row 3 (gate positive): a synthetic audit whose HIGHs are exactly
//     the 23 excepted findings passes scan-gate.py.
//   Row 4 (gate negative — unexcepted HIGH): the same audit plus one
//     OS-package HIGH (the pre-refresh busybox finding) FAILS the gate.
//   Row 5 (gate negative — CRITICAL never excepted): an excepted CVE
//     id at CRITICAL severity FAILS the gate.
//   Row 6 (gate negative — stale entry): the same audit minus one tar
//     CVE FAILS the gate (the missing entry is stale).
//   Row 7 (PQ wiring): public-qualification.yml routes BOTH Trivy
//     gates (compiler assessment, browser candidate) through
//     scripts/scan-gate.py with the exceptions file; the former blanket
//     inline assertion is gone.
//   Row 8 (dist-gate names this candidate): verify-dist's expected
//     qualification equals public/release.json's r276 string.
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const out = 'composite-disposition-r276-evidence';
await mkdir(out, { recursive: true });
const rows = [];
const check = (name, pass, detail) => { rows.push({ name, pass: !!pass, detail: String(detail ?? '') }); console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + ' — ' + detail); };

const TAR_CVES = ['CVE-2026-140118', 'CVE-2026-140119', 'CVE-2026-140229', 'CVE-2026-140230', 'CVE-2026-140231', 'CVE-2026-140234', 'CVE-2026-140235', 'CVE-2026-140236', 'CVE-2026-140238', 'CVE-2026-140239', 'CVE-2026-140240', 'CVE-2026-140241', 'CVE-2026-140242', 'CVE-2026-140244', 'CVE-2026-140245', 'CVE-2026-140246', 'CVE-2026-140247', 'CVE-2026-140248', 'CVE-2026-140249', 'CVE-2026-140250', 'CVE-2026-140251', 'CVE-2026-140252'];
const EXPECTED = [
  ...TAR_CVES.map(id => `${id}|tar|7.5.22`),
  'CVE-2026-127109|promzard|4.0.0',
].sort();

const dockerfile = await readFile('containers/alpine/Dockerfile.compiler', 'utf8');
const apkLine = dockerfile.split('\n').find(l => l.includes('apk add')) || '';
const pins = Object.fromEntries([...apkLine.matchAll(/([A-Za-z0-9_.+-]+)=([0-9][^\s]*)/g)].map(m => [m[1], m[2]]));
const script = await readFile('scripts/build-alpine-candidate.sh', 'utf8');
check('base-refresh-pins',
  pins.busybox === '1.37.0-r35' && pins['busybox-binsh'] === '1.37.0-r35' && pins.ssl_client === '1.37.0-r35'
    && pins.libcrypto3 === '3.5.10-r0' && pins.libssl3 === '3.5.10-r0' && pins.zlib === '1.4-r0'
    && script.includes('base=alpine@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf'),
  `busybox=${pins.busybox} libcrypto3=${pins.libcrypto3} zlib=${pins.zlib}; base digest pin unchanged (verified current 3.24.4)`);

const exc = JSON.parse(await readFile('policy/tooling-vuln-exceptions.json', 'utf8'));
const actual = (exc.entries || []).map(e => `${e.id}|${e.package}|${e.installedVersion}`).sort();
check('exception-file-exact',
  JSON.stringify(actual) === JSON.stringify(EXPECTED)
    && exc.schema === 'evoforge.tooling-vuln-exceptions/v1'
    && !!exc.disposition && !!exc.scope && !!exc.recheckTrigger,
  `entries=${actual.length} (expected 23: 22 tar + 1 promzard); disposition/scope/recheck present`);

const vuln = (id, pkg, ver, sev) => ({ VulnerabilityID: id, PkgName: pkg, InstalledVersion: ver, Severity: sev });
const auditWith = highs => ({
  Results: [
    { Target: 'fixture (alpine 3.24.4)', Class: 'os-pkgs', Type: 'alpine', Packages: [{ Name: 'busybox', Version: '1.37.0-r35' }], Vulnerabilities: [] },
    { Target: 'Node.js', Type: 'node-pkg', Packages: [{ Name: 'tar', Version: '7.5.22' }, { Name: 'promzard', Version: '4.0.0' }], Vulnerabilities: highs },
  ],
});
const exceptedHighs = [
  ...TAR_CVES.map(id => vuln(id, 'tar', '7.5.22', 'HIGH')),
  vuln('CVE-2026-127109', 'promzard', '4.0.0', 'HIGH'),
];
const runGate = async (name, audit) => {
  const p = `${out}/fixture-${name}.json`;
  await writeFile(p, JSON.stringify(audit));
  const r = spawnSync('python3', ['scripts/scan-gate.py', p, 'policy/tooling-vuln-exceptions.json'], { encoding: 'utf8' });
  return { status: r.status, output: (r.stdout || '') + (r.stderr || '') };
};

const pos = await runGate('positive', auditWith(exceptedHighs));
check('gate-positive-exact-exceptions', pos.status === 0, `exit=${pos.status}; ${pos.output.trim().split('\n').pop()}`);

const neg = await runGate('unexcepted', auditWith([...exceptedHighs, vuln('CVE-2026-124747', 'busybox', '1.37.0-r31', 'HIGH')]));
check('gate-negative-unexcepted-high', neg.status !== 0 && neg.output.includes('outside the scoped exception list'),
  `exit=${neg.status}; unexcepted busybox HIGH rejected`);

const crit = await runGate('critical', auditWith([...exceptedHighs.slice(1), vuln('CVE-2026-140118', 'tar', '7.5.22', 'CRITICAL')]));
check('gate-negative-critical-never-excepted', crit.status !== 0 && crit.output.includes('CRITICAL'),
  `exit=${crit.status}; an excepted id at CRITICAL severity still fails`);

const stale = await runGate('stale', auditWith(exceptedHighs.filter(v => v.VulnerabilityID !== 'CVE-2026-140252')));
check('gate-negative-stale-entry', stale.status !== 0 && stale.output.includes('stale exception entries'),
  `exit=${stale.status}; a retired-without-edit entry fails as stale`);

const pq = await readFile('.github/workflows/public-qualification.yml', 'utf8');
check('pq-wiring',
  pq.includes('python3 scripts/scan-gate.py evidence/compiler-audit.json policy/tooling-vuln-exceptions.json')
    && pq.includes('python3 scripts/scan-gate.py browser-evidence/audit.json policy/tooling-vuln-exceptions.json')
    && !pq.includes("assert not counts['CRITICAL'] and not counts['HIGH']")
    && !pq.includes('"browser candidate has unresolved high/critical findings"'),
  'both PQ Trivy gates route through scan-gate.py + the exceptions file; blanket assertions gone');

const gate = await readFile('scripts/verify-dist.mjs', 'utf8');
const release = JSON.parse(await readFile('public/release.json', 'utf8'));
check('dist-gate-names-this-candidate',
  gate.includes(`release.qualification!=='${release.qualification}'`) && release.qualification === 'r276-integrated-composite-disposition-research-not-release',
  `verify-dist expects qualification=${release.qualification}`);

const verdict = rows.every(r => r.pass) ? 'PASS' : 'FAIL';
await writeFile(out + '/receipt.json', JSON.stringify({ probe: 'composite-disposition-r276', source: process.env.GITHUB_SHA || null, rows, verdict }, null, 2));
console.log('composite-disposition-r276 probe:', verdict, `(${rows.filter(r => r.pass).length}/${rows.length} rows)`);
if (verdict !== 'PASS') process.exit(1);
