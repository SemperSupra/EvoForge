#!/usr/bin/env python3
"""EvoForge tooling-image vulnerability gate (EvoForge-private #31).

Usage: python3 scripts/scan-gate.py <trivy-audit.json> <exceptions.json>

Replaces the former blanket inline assertion (no CRITICAL, no HIGH) in
public-qualification.yml with the owner's composite disposition
(2026-12-26, #31 comment 8079735237):

  * zero CRITICAL is unconditional — the exception list can never
    except a CRITICAL;
  * zero HIGH outside the scoped exception list — a HIGH finding whose
    (VulnerabilityID, PkgName, InstalledVersion) triple is not an entry
    in the exceptions file fails the gate;
  * every exception entry must match a live finding — an entry that no
    longer matches is stale (upstream fixed it / the bundle changed)
    and fails the gate, forcing the retirement edit the disposition's
    re-check trigger promises.

The scan-shape sanity assertions the regime always carried (the audit
must actually contain os-pkgs and node-pkg package inventories) are
preserved. Exit 0 = gate passes; exit 1 = violation (details printed).
"""
import collections
import json
import sys


def fail(msg):
    print(f"scan-gate: FAIL: {msg}")
    sys.exit(1)


def main():
    if len(sys.argv) != 3:
        fail("usage: scan-gate.py <trivy-audit.json> <exceptions.json>")
    audit = json.load(open(sys.argv[1]))
    exceptions = json.load(open(sys.argv[2]))
    results = audit.get("Results", [])

    if not any(x.get("Class") == "os-pkgs" and x.get("Packages") for x in results):
        fail("audit contains no os-pkgs package inventory (scan shape changed?)")
    if not any(x.get("Type") == "node-pkg" and x.get("Packages") for x in results):
        fail("audit contains no node-pkg package inventory (scan shape changed?)")

    vulns = [v for x in results for v in x.get("Vulnerabilities") or []]
    counts = collections.Counter(v["Severity"] for v in vulns)
    print(f"scan-gate: severity counts: {dict(counts)}")

    critical = sorted({(v["VulnerabilityID"], v["PkgName"], v["InstalledVersion"])
                       for v in vulns if v["Severity"] == "CRITICAL"})
    if critical:
        fail(f"CRITICAL findings are never excepted: {critical}")

    highs = {(v["VulnerabilityID"], v["PkgName"], v["InstalledVersion"])
             for v in vulns if v["Severity"] == "HIGH"}
    entries = {(e["id"], e["package"], e["installedVersion"])
               for e in exceptions.get("entries", [])}
    if len(entries) != len(exceptions.get("entries", [])):
        fail("exceptions file contains duplicate (id, package, installedVersion) entries")

    unexcepted = sorted(highs - entries)
    if unexcepted:
        fail(f"HIGH findings outside the scoped exception list: {unexcepted}")
    stale = sorted(entries - highs)
    if stale:
        fail(f"stale exception entries (no live finding — retire them per the "
             f"re-check trigger in {sys.argv[2]}): {stale}")

    print(f"scan-gate: PASS: 0 CRITICAL, 0 unexcepted HIGH, "
          f"{len(highs & entries)} HIGH excepted per the scoped list, 0 stale entries")


if __name__ == "__main__":
    main()
