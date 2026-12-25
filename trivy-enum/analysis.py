#!/usr/bin/env python3
"""EvoForge compiler-image Trivy enumeration (diagnosis only, #31).

Usage: analysis.py EVIDENCE_DIR RUN1_DIR_OR_NONE INDEX_DIR OUT_MD

Reads the regime's own Trivy JSON (compiler-audit.json), the compiler and
base image inventories, the current Alpine v3.24 index, and the latest npm
tarball's bundled dependency versions; writes a Markdown enumeration of
every HIGH plus severity counts for MEDIUM/LOW, clustered by disposition
path. No fixes are applied anywhere; this only reports.
"""
import io
import json
import re
import sys
import tarfile
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

EVID = Path(sys.argv[1])
RUN1 = Path(sys.argv[2]) if sys.argv[2] != "none" else None
INDEX_DIR = Path(sys.argv[3])
OUT = Path(sys.argv[4])


# ---------- version comparison ----------
def semver_key(v):
    m = re.match(r"^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?", v.strip())
    if not m:
        return None
    pre = m.group(4)
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)), 0 if pre else 1, pre or "")


def semver_ge(a, b):
    ka, kb = semver_key(a), semver_key(b)
    if ka is None or kb is None:
        return None
    return ka >= kb


_SUFFIX_RANK = {"alpha": 0, "beta": 1, "pre": 2, "rc": 3, "": 4,
                "cvs": 5, "svn": 6, "git": 7, "hg": 8, "p": 9}


def apk_tokens(v):
    main, _, rev = v.rpartition("-r")
    if not rev.isdigit():
        main, rev = v, "0"
    toks = []
    for part in re.split(r"[._]", main):
        m = re.match(r"^(\d*)([A-Za-z]*)$", part)
        if not m:
            toks.append((0, part, 4))
            continue
        num = int(m.group(1)) if m.group(1) else 0
        toks.append((num, m.group(2), _SUFFIX_RANK.get(m.group(2), 4)))
    return toks, int(rev)


def apk_ge(a, b):
    """True if apk version a >= b (approximates apk_version_compare)."""
    ta, ra = apk_tokens(a)
    tb, rb = apk_tokens(b)
    for i in range(max(len(ta), len(tb))):
        xa = ta[i] if i < len(ta) else (0, "", 4)
        xb = tb[i] if i < len(tb) else (0, "", 4)
        if xa[0] != xb[0]:
            return xa[0] > xb[0]
        if xa[2] != xb[2]:
            return xa[2] > xb[2]
    return ra >= rb


def max_fixed(fixed_str, kind):
    if not fixed_str:
        return None
    parts = [p.strip() for p in fixed_str.split(",") if p.strip()]
    if not parts:
        return None
    if kind == "apk":
        best = parts[0]
        for p in parts[1:]:
            if apk_ge(p, best):
                best = p
        return best
    best = parts[0]
    for p in parts[1:]:
        g = semver_ge(p, best)
        if g:
            best = p
    return best


# ---------- inputs ----------
audit = json.loads((EVID / "compiler-audit.json").read_text())
results = audit.get("Results", [])

inv = {}
for line in (EVID / "compiler-inventory.txt").read_text().splitlines():
    line = line.strip()
    m = re.match(r"^(.+)-([0-9][^-]*-r\d+)$", line)
    if m:
        inv[m.group(1)] = m.group(2)

base_inv = {}
base_inv_path = EVID / "base-inventory.txt"
if base_inv_path.exists():
    for line in base_inv_path.read_text().splitlines():
        line = line.strip()
        m = re.match(r"^(.+)-([0-9][^-]*-r\d+)$", line)
        if m:
            base_inv[m.group(1)] = m.group(2)

# Dockerfile pin list (name -> pinned version)
pin_list = {}
dockerfile = (EVID / "Dockerfile.compiler").read_text()
for name, ver in re.findall(r"([A-Za-z0-9_.+-]+)=([0-9][^\s\\]+)", dockerfile):
    pin_list[name] = ver

# Alpine index (main + community, as fetched for this run)
index = {}
for repo in ("main", "community"):
    text = (INDEX_DIR / repo / "APKINDEX").read_text()
    cur = None
    for line in text.splitlines():
        if line.startswith("P:"):
            cur = line[2:]
        elif line.startswith("V:") and cur:
            index[cur] = (line[2:], repo)
            cur = None

# latest npm and its bundled dependency versions
npm_latest = None
npm_bundled = {}
try:
    with urllib.request.urlopen("https://registry.npmjs.org/npm/latest", timeout=60) as r:
        npm_latest = json.load(r)["version"]
    url = f"https://registry.npmjs.org/npm/-/npm-{npm_latest}.tgz"
    with urllib.request.urlopen(url, timeout=300) as r:
        blob = r.read()
    tf = tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz")
    for member in tf.getmembers():
        m = re.match(r"^package/node_modules/((?:@[^/]+/)?[^/]+)/package\.json$", member.name)
        if m and member.isfile():
            try:
                pkg = json.load(tf.extractfile(member))
                npm_bundled[m.group(1)] = pkg.get("version")
            except Exception:
                pass
except Exception as e:  # report, do not fail the enumeration
    print(f"npm latest lookup failed: {e}", file=sys.stderr)

# package layer/filepath lookup from the audit's package list
pkg_meta = {}
for res in results:
    for p in res.get("Packages") or []:
        key = (res.get("Class"), res.get("Type"), p.get("Name"), p.get("Version"))
        pkg_meta[key] = p


def classify(vuln, res):
    """Return (origin_class, origin_detail, cluster, cluster_note)."""
    cls, typ = res.get("Class"), res.get("Type")
    name, installed = vuln["PkgName"], vuln["InstalledVersion"]
    fixed_raw = vuln.get("FixedVersion") or ""
    meta = pkg_meta.get((cls, typ, name, installed)) or {}
    if cls == "os-pkgs":
        fixed = max_fixed(fixed_raw, "apk")
        in_pin = name in pin_list
        in_base = base_inv.get(name) == installed
        origin = "Alpine os-pkg (%s; %s)" % (
            "Dockerfile pin" if in_pin else "not pinned",
            "from base image" if in_base else "added by Dockerfile apk layer")
        idx = index.get(name)
        if not fixed:
            return origin, idx, "OS-NOFIX", "no fixed version published"
        if idx and apk_ge(idx[0], fixed):
            if in_pin:
                return origin, idx, "OS-PIN-REFRESH", \
                    f"pin refresh {installed} -> index {idx[0]} ({idx[1]}) clears (fix {fixed})"
            return origin, idx, "OS-BASE-REFRESH", \
                f"index {idx[0]} ({idx[1]}) >= fix {fixed}; clears via newer base image digest, not a Dockerfile pin"
        return origin, idx, "OS-NOFIX", \
            f"fix {fixed} not in current index (index has {idx[0] if idx else 'no package'})"
    if typ == "node-pkg":
        fixed = max_fixed(fixed_raw, "semver")
        fpath = meta.get("FilePath") or ""
        if "/usr/local/lib/node_modules/npm/" in fpath or fpath.startswith("usr/local/lib/node_modules/npm/"):
            origin = "npm-bundled node-pkg (npm tarball)"
            if not fixed:
                return origin, None, "NPM-NOFIX", "no fixed version published"
            bundled = npm_bundled.get(name)
            if bundled is not None and semver_ge(bundled, fixed):
                return origin, None, "NPM-BUMP", \
                    f"npm {npm_latest} bundles {name} {bundled} >= fix {fixed}"
            if bundled is not None:
                return origin, None, "NPM-STUCK", \
                    f"even latest npm {npm_latest} bundles {name} {bundled} < fix {fixed}"
            return origin, None, "NPM-UNKNOWN", \
                f"{name} not found in npm {npm_latest} bundle listing"
        return f"node-pkg (other target: {res.get('Target')})", None, "OTHER", \
            f"file path {fpath or 'unknown'}"
    return f"class={cls} type={typ} target={res.get('Target')}", None, "OTHER", ""


rows = []
counts = Counter()
cluster_counts = defaultdict(Counter)
for res in results:
    for v in res.get("Vulnerabilities") or []:
        counts[v["Severity"]] += 1
        origin, idx, cluster, note = classify(v, res)
        cluster_counts[cluster][v["Severity"]] += 1
        rows.append({
            "id": v["VulnerabilityID"], "pkg": v["PkgName"],
            "installed": v["InstalledVersion"],
            "fixed": v.get("FixedVersion") or "—",
            "severity": v["Severity"], "origin": origin,
            "cluster": cluster, "note": note,
            "target": res.get("Target"),
        })

highs = [r for r in rows if r["severity"] == "HIGH"]
crits = [r for r in rows if r["severity"] == "CRITICAL"]
highs.sort(key=lambda r: (r["cluster"], r["pkg"], r["id"]))

# cross-check vs run 1 (the first diagnostic run of this enumeration)
xcheck = ""
if RUN1 is not None and (RUN1 / "compiler-audit.json").exists():
    a1 = json.loads((RUN1 / "compiler-audit.json").read_text())
    c1 = Counter(v["Severity"] for x in a1.get("Results", []) for v in x.get("Vulnerabilities") or [])
    h1 = {(v["VulnerabilityID"], v["PkgName"], v["InstalledVersion"])
          for x in a1.get("Results", []) for v in x.get("Vulnerabilities") or []
          if v["Severity"] == "HIGH"}
    h2 = {(r["id"], r["pkg"], r["installed"]) for r in highs}
    xcheck = (f"Cross-check vs the first enumeration run's retained audit: "
              f"counts {dict(c1)}; HIGH set identical: {h1 == h2} "
              f"(only in first: {sorted(h1 - h2)}; only in this run: {sorted(h2 - h1)}).")

trivy_ver = ""
tv_path = EVID / "trivy-version.json"
if tv_path.exists():
    try:
        tv = json.loads(tv_path.read_text())
        db = tv.get("VulnerabilityDB") or {}
        trivy_ver = f"Trivy {tv.get('Version')}; vuln DB updated {db.get('UpdatedAt')}"
    except Exception:
        pass
if not trivy_ver and (EVID / "trivy-version.txt").exists():
    trivy_ver = (EVID / "trivy-version.txt").read_text().strip().splitlines()[0]

lines = []
lines.append("# Compiler-image Trivy enumeration (diagnosis only)")
lines.append("")
lines.append(f"- Source: {(EVID / 'source.txt').read_text().strip()}")
lines.append(f"- Compiler image: {(EVID / 'compiler-id.txt').read_text().strip()}")
lines.append(f"- Scanner: {trivy_ver}")
lines.append(f"- Severity counts: {dict(counts)} (CRITICAL {counts['CRITICAL']}, "
             f"HIGH {counts['HIGH']}, MEDIUM {counts['MEDIUM']}, LOW {counts['LOW']})")
if xcheck:
    lines.append(f"- {xcheck}")
lines.append("")
lines.append("## Clusters (all severities)")
lines.append("")
lines.append("| Cluster | HIGH | MEDIUM | LOW | Meaning |")
lines.append("|---|---|---|---|---|")
meanings = {
    "OS-PIN-REFRESH": "Alpine pkg in the Dockerfile pin list; current index version clears it",
    "OS-BASE-REFRESH": "Alpine pkg inherited from the base image; current index version clears it (needs a newer base digest)",
    "OS-NOFIX": "Alpine pkg with no clearing version in the current index (or no fix published)",
    "NPM-BUMP": "npm-bundled dep; latest npm tarball bundles a clearing version",
    "NPM-STUCK": "npm-bundled dep; even the latest npm tarball does not clear it",
    "NPM-NOFIX": "npm-bundled dep; no fixed version published",
    "NPM-UNKNOWN": "npm-bundled dep; not located in the latest npm bundle listing",
    "OTHER": "other class/target (see table)",
}
for cl in sorted(cluster_counts):
    c = cluster_counts[cl]
    lines.append(f"| {cl} | {c['HIGH']} | {c['MEDIUM']} | {c['LOW']} | {meanings.get(cl, '')} |")
lines.append("")
lines.append(f"## HIGH findings ({len(highs)})")
lines.append("")
lines.append("| # | ID | Package | Installed | Fixed | Origin | Cluster / disposition fact |")
lines.append("|---|---|---|---|---|---|---|")
for i, r in enumerate(highs, 1):
    lines.append(f"| {i} | {r['id']} | {r['pkg']} | {r['installed']} | {r['fixed']} | "
                 f"{r['origin']} | {r['cluster']}: {r['note']} |")
if crits:
    lines.append("")
    lines.append(f"## CRITICAL findings ({len(crits)})")
    lines.append("")
    for r in crits:
        lines.append(f"- {r['id']} {r['pkg']} {r['installed']} (fix {r['fixed']}) — {r['origin']}")
lines.append("")
lines.append(f"Latest npm on the registry at scan time: {npm_latest} "
             f"(image pins npm 12.2.3 by tarball sha).")
lines.append(f"Alpine index used: v3.24 main+community as fetched by this run "
             f"({len(index)} packages).")
OUT.write_text("\n".join(lines) + "\n")
print(f"HIGH={len(highs)} CRITICAL={len(crits)} counts={dict(counts)}")
print("clusters:", {k: dict(v) for k, v in sorted(cluster_counts.items())})
