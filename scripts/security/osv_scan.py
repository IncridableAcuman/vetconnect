#!/usr/bin/env python3
"""Backend dependency vulnerability gate backed by the OSV API.

Input files contain one resolved coordinate per line in the form
``group:artifact:version`` (produced by the Gradle tasks
``runtimeDependencyCoordinates`` and ``testDependencyCoordinates``).

Policy:
  * Production (runtime) findings with severity CRITICAL or HIGH fail the run.
  * Development/test-only findings are always reported separately and never
    fail the run.
  * HIGH findings may be suppressed with a documented reason in
    ``scripts/security/osv-suppressions.txt``. CRITICAL findings cannot be
    suppressed.
  * No credentials are read or printed; the OSV API is anonymous.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

OSV_BATCH = "https://api.osv.dev/v1/querybatch"
OSV_VULN = "https://api.osv.dev/v1/vulns/{id}"
SUPPRESSIONS = Path(__file__).with_name("osv-suppressions.txt")
BLOCKING = {"CRITICAL", "HIGH"}
SEVERITY_ORDER = {"CRITICAL": 0, "HIGH": 1, "MODERATE": 2, "MEDIUM": 2, "LOW": 3, "UNKNOWN": 4}


def read_coordinates(path: Path) -> list[tuple[str, str, str]]:
    coords: list[tuple[str, str, str]] = []
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(":")
        if len(parts) != 3:
            raise SystemExit(f"Invalid coordinate in {path}: {line!r} (expected group:artifact:version)")
        coords.append((parts[0], parts[1], parts[2]))
    return coords


def read_suppressions(path: Path) -> dict[str, str]:
    suppressed: dict[str, str] = {}
    if not path.exists():
        return suppressed
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if "#" not in line:
            raise SystemExit(f"Suppression without a reason is not allowed: {line!r}")
        ident, reason = line.split("#", 1)
        ident, reason = ident.strip(), reason.strip()
        if not reason:
            raise SystemExit(f"Suppression without a reason is not allowed: {line!r}")
        suppressed[ident] = reason
    return suppressed


def post(url: str, payload: dict) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.load(response)


def get(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=60) as response:
        return json.load(response)


def scan(coords: list[tuple[str, str, str]]) -> dict[str, dict]:
    if not coords:
        return {}
    queries = [{"package": {"name": f"{g}:{a}", "ecosystem": "Maven"}, "version": v} for g, a, v in coords]
    results = post(OSV_BATCH, {"queries": queries}).get("results", [])
    findings: dict[str, dict] = {}
    for (group, artifact, version), result in zip(coords, results):
        for vuln in result.get("vulns", []):
            ident = vuln["id"]
            if ident not in findings:
                detail = get(OSV_VULN.format(id=ident))
                severity = (detail.get("database_specific") or {}).get("severity", "UNKNOWN").upper()
                aliases = [a for a in detail.get("aliases", []) if a.startswith("CVE-")]
                findings[ident] = {
                    "id": ident,
                    "aliases": aliases,
                    "severity": "MODERATE" if severity == "MEDIUM" else severity,
                    "summary": detail.get("summary", ""),
                    "packages": set(),
                }
            findings[ident]["packages"].add(f"{group}:{artifact}:{version}")
    return findings


def report(title: str, findings: dict[str, dict], suppressed: dict[str, str], blocking: bool) -> list[str]:
    print(f"\n=== {title} ===")
    if not findings:
        print("No known advisories.")
        return []
    failures: list[str] = []
    ordered = sorted(findings.values(), key=lambda f: (SEVERITY_ORDER.get(f["severity"], 9), f["id"]))
    for finding in ordered:
        pkgs = ", ".join(sorted(finding["packages"]))
        alias = f" ({', '.join(finding['aliases'])})" if finding["aliases"] else ""
        is_blocking = blocking and finding["severity"] in BLOCKING
        if is_blocking and finding["id"] in suppressed:
            if finding["severity"] == "CRITICAL":
                print(f"[BLOCK] {finding['severity']:<8} {finding['id']}{alias} :: {pkgs}")
                print("        suppression ignored: CRITICAL findings cannot be suppressed")
                failures.append(finding["id"])
            else:
                print(f"[SUPPRESSED] {finding['severity']:<8} {finding['id']}{alias} :: {pkgs}")
                print(f"        reason: {suppressed[finding['id']]}")
        elif is_blocking:
            print(f"[BLOCK] {finding['severity']:<8} {finding['id']}{alias} :: {pkgs}")
            print(f"        {finding['summary']}")
            failures.append(finding["id"])
        else:
            print(f"[REPORT] {finding['severity']:<8} {finding['id']}{alias} :: {pkgs}")
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--production", type=Path, required=True, help="runtime classpath coordinates")
    parser.add_argument("--dev", type=Path, help="test/dev classpath coordinates (reported, never blocking)")
    parser.add_argument("--suppressions", type=Path, default=SUPPRESSIONS)
    args = parser.parse_args()

    suppressed = read_suppressions(args.suppressions)
    prod_findings = scan(read_coordinates(args.production))
    failures = report("PRODUCTION DEPENDENCIES", prod_findings, suppressed, blocking=True)

    if args.dev:
        dev_findings = scan(read_coordinates(args.dev))
        report("DEVELOPMENT / TEST DEPENDENCIES (non-blocking)", dev_findings, suppressed, blocking=False)

    if failures:
        print(f"\nSCA GATE FAILED: {len(failures)} blocking production advisor{'y' if len(failures) == 1 else 'ies'}.")
        return 1
    print("\nSCA GATE PASSED: no unsuppressed CRITICAL/HIGH production advisories.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
