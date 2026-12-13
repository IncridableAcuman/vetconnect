# VetConnect — Phase C4.1 Audit Reconciliation & Evidence Verification

- **Date:** 2026-12-13 (evidence freeze ≈ 10:55 +05; see §2 for mid-audit parallel changes)
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `9a80d99` ("c3 complated")
- **Scope:** Documentation/audit only. No production code, dependency, configuration or test file was modified by this phase. The only file created by C4.1 is this report. `PHASE_C4_FINAL_RELEASE_AUDIT.md` was **not** edited: superseded claims are corrected here (§4), preserving C4 as the historical record of its own freeze window.
- **Inputs:** `docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md` (updated, uncommitted), `docs/audit/PHASE_C4_FINAL_RELEASE_AUDIT.md` (untracked), `docs/audit/PHASE_C2_SECURITY_REMEDIATION_REPORT.md` (committed), plus the parallel `PHASE_C5_1_DEPENDENCY_REMEDIATION_REPORT.md` that appeared in the working tree during this audit (used as a claim source, independently re-verified where stated).
- **Safety:** `.env`/secrets were not read in C4.1; no database was connected to; no `git add/commit/reset/checkout/restore/stash` was run; no dependency was changed by C4.1. Live OSV queries were anonymous/read-only. One frontend test run and one production build were executed by C4.1 (artifacts only: Vitest/jsdom, `dist/`).

**Evidence tags used throughout:** `[VERIFIED-C4.1]` executed or directly observed by this audit · `[ARTIFACT]` machine-generated evidence inspected (JUnit XML, OSV record, `.last-run.json`) · `[REPORTED]` stated in C2/C3/C4/C5.1 but not re-executed by C4.1 · `[NOT VERIFIED]` no sufficient evidence · `[OUTDATED]/[INCORRECT]` claim superseded or contradicted by evidence.

---

## 1. Executive Summary

C4's overall security picture was directionally right, but three material updates change the release evidence base:

1. **Playwright (partially outdated).** C4 §I recorded "Playwright browser E2E — NOT VERIFIED". After C4's freeze, the updated C3 report (§9) records `auth.spec.ts` **7/7 PASS** on the `desktop` project against the isolated `vetconnect-e2e` stack. Source + artifact corroborate that a passing Playwright run occurred on 2026-12-13 morning; C4.1 did **not** re-execute it. Only the auth slice is covered — the other five spec files and responsive projects remain `[NOT VERIFIED]` (§3, §4).
2. **Backend full suite (superseded).** C4 could not obtain a trustworthy full-suite result (concurrent-Gradle XML contention, 36 classes). Two subsequent *sequential* full runs report the identical count — C3: 68 classes / **471 tests, 0 failures/errors/skipped** `[REPORTED]`; C5.1: same totals `[ARTIFACT]` — C4.1 aggregated the C5.1 run's JUnit XML on the frozen tree: **68 files, 471 tests, 0/0/0**. C4's contention observation remains historically accurate for its window; it is not retroactively rewritten (§3, §4).
3. **Dependencies (count confirmed; explanation corrected; working tree ahead of HEAD).** Live OSV re-query today reproduces C4's register **exactly**: 24 production advisories (7 CRITICAL / 7 HIGH / 10 MODERATE) at the Spring Boot 3.5.16 baseline `[VERIFIED-C4.1]`. C4's explanation ("four new advisories published since C2") is `[INCORRECT]`: OSV published dates (2025-07-11 … 2026-10-01) all predate C2 (2026-12-12); C2's headline "20" contradicts its own 7+7+10 severity columns. Separately, a parallel C5.1 workstream (uncommitted) adds BOM overrides (Tomcat 10.1.55→10.1.63, Jackson 2.21.4→2.21.10, PostgreSQL JDBC 42.7.11→42.7.15). C4.1 re-scanned the resulting 88-artifact runtime graph: **5 production advisories remain (2 CRITICAL, 0 HIGH, 3 MODERATE)** `[VERIFIED-C4.1]`. HEAD still contains the vulnerable baseline — the reduction exists only in the working tree until committed and CI-enforced (§5).

**Updated verdicts (§9–§12):** Private Beta **READY WITH LIMITATIONS** (unchanged) · Limited Production **NOT READY** as of this freeze (downgraded from C4's "READY WITH LIMITATIONS" to align the verdict with C4 §K's own matrix, which marks TLS/backup-scheduling/monitoring as Limited-production blocks; upgradeable only on P0 operator evidence) · Public Production **NOT READY** (unchanged). Real HTTPS operation, scheduled/encrypted/offsite backups in production, and monitoring/alerting remain `[NOT VERIFIED]` operationally, even though parallel working-tree files for all three appeared mid-audit (§8).

---

## 2. Repository State

### 2.1 At C4.1 start (≈10:23 +05, recorded before any C4.1 file creation)

| Check | Result |
|---|---|
| `git branch --show-current` | `main` |
| `git log -1 --oneline` | `9a80d99 c3 complated` |
| `git diff --stat` | 27 files changed, 471 insertions(+), 215 deletions(-) — 25 parallel `frontend/**` files, updated C3 report, `backend/build.gradle` (pre-existing `bootRun`→`local` dev default from an earlier session, preserved) |
| `git diff --check` | exit 0 (PASS) |
| Untracked | `.github/`, `scripts/security/`, `docs/audit/PHASE_C4_FINAL_RELEASE_AUDIT.md`, `backend/src/test/java/com/vetconnect/integration/RateLimitRegistrationRefreshIntegrationTest.java` |

The 25 frontend files, the C3 report changes, and the rate-limit test file were preserved untouched, per instructions.

### 2.2 Parallel changes during C4.1 (observed, preserved, not authored by C4.1)

The working tree moved twice while this audit ran — the same pattern C4 documented (§B.2):

1. **≈10:24–10:31 +05 — C5.1 dependency remediation** by a parallel process: `backend/build.gradle` gained security overrides + `runtimeDependencyCoordinates`/`testDependencyCoordinates` tasks (file sha256 at freeze: `405e79b1d9dd62e0e00e57bafa973488d4df163e903b857cd396e990af966c86`), and `docs/audit/PHASE_C5_1_DEPENDENCY_REMEDIATION_REPORT.md` was created (mtime 10:31). Its backend test run's XML (newest 10:30:05) is the artifact aggregated in §3.
2. **From ≈10:38 +05 — operations workstream** by another parallel process: new untracked `infrastructure/monitoring/*`, `infrastructure/systemd/*` (backup timer/service), `scripts/backup/{offsite,run-scheduled-backup,restore-drill,check-backup-health,verify-backup}.sh` + `scripts/backup/tests/`, `docs/operations/{MONITORING_AND_ALERTING,DISASTER_RECOVERY}.md`, and modifications to tracked `scripts/backup/*.sh` + `docs/operations/BACKUP_AND_RESTORE.md`. Snapshot-read (§8) at 10:53; **not audited in depth** and still changing at freeze.

Consequence: any statement below about the working tree is pinned to the ≈10:55 freeze. Files changed by C4.1 itself: **only this report**. Final `git status` is reproduced in the C4.1 completion message; pre-existing/parallel changes were neither reverted nor staged.

---

## 3. C3 Updated Evidence

| # | C3 updated claim (report §) | C4.1 assessment | Basis |
|---|---|---|---|
| 1 | Backend **68 classes / 471 tests, 0 failures, 0 errors, 0 skipped** (§10) | `[ARTIFACT]` corroborated, provenance-disclosed | Aggregated `backend/build/test-results/test/*.xml` at freeze: **68 files, 471 tests, 0 failures, 0 errors, 0 skipped**, newest XML 10:30:05 today — from the *C5.1* sequential `--no-daemon` run on a tree whose test sources match C3's (incl. the untracked rate-limit test). Executed by the C5.1 process, aggregated by C4.1; **not** re-executed by C4.1. C3's own run XMLs were overwritten by later runs (normal Gradle behaviour), so C3 §10 itself remains `[REPORTED]`. Batch subtotals are arithmetically consistent (54+13+9+5=81; 81+5+24+3=113 focused; 469+2 new=471). |
| 2 | New `RateLimitRegistrationRefreshIntegrationTest` (2 tests): registration shares auth bucket; refresh throttled without consuming token (§8) | `[VERIFIED-C4.1]` (source) + `[ARTIFACT]` (execution) | File present, untracked, preserved. Two `@Test` methods at `:51` and `:78`; real-HTTP + DB assertions incl. throttled user not persisted (`:71-75`) and `revoked_at IS NULL` after 429 (`:106-110`). Its JUnit XML in the 10:30 run: tests=2, failures=0, errors=0, skipped=0. Companion `RateLimitIntegrationTest` XML: 1/0/0/0. |
| 3 | Registration/login/refresh rate limiting over real HTTP (§8); frontend single-flight, 429 fail-closed (§8, `apiClient.ts`) | `[VERIFIED-C4.1]` (source) | `RateLimitFilter.java:74-75` keys `policy|clientKey` (IP-based, trusted-proxy right-most hop `:124`); `apiClient.ts:34,132-166` single-flight `refreshPromise`. Execution evidence: row 2 above. |
| 4 | Frontend **52 files / 353 tests PASS**; typecheck PASS; build PASS (§10) | `[VERIFIED-C4.1]` — re-executed | C4.1 ran `npm test` at 10:39: **52 files / 353 tests passed** (31.4s); `npm run typecheck` exit 0; `npm run build` PASS. Main chunk now **756.24 kB (207.72 kB gzip)** vs C4's 753.59 kB — parallel frontend changes; >500 kB warning persists (finding C4-012 open). |
| 5 | Playwright `auth.spec.ts` **7/7 PASS (23.0s)**, desktop, isolated stack (§9) | `[REPORTED]` + partial `[ARTIFACT]`; **not** re-executed by C4.1 | Spec source contains exactly 7 `test()` cases (`auth.spec.ts:8,18,24,34,42,85,94`) matching C3's list 1:1. `frontend/e2e/test-results/.last-run.json` (mtime today 08:48, inside C3's run window) reads `{"status":"passed","failedTests":[]}` — corroborates *a* passing Playwright run that morning, but carries no per-test breakdown proving it was precisely these 7 on desktop. C4 (§I) did not observe this run; C4.1 did not re-run it (isolated E2E stack not started). |
| 6 | All other E2E suites | `[NOT VERIFIED]` | Inventory today: `admin.spec.ts` (3 tests), `livestock.spec.ts` (2), `pharmacy.spec.ts` (3), `veterinary.spec.ts` (2), `provider-application.spec.ts` (2), `responsive/smoke.spec.ts` (8) — none executed in C3's updated run (C3 §9/§11.6 say so explicitly) and none re-executed here. **Do not generalize 7/7 to "frontend E2E verified".** |
| 7 | Refresh concurrency: strict family revocation, winner's token also invalidated (§6) | `[REPORTED]` (C3) + `[ARTIFACT]` | Deterministic barrier tests inside the 471 XML run (0 failures). Code re-read: `AuthService.java:119-121` locking lookup, `:125-127` family revoke on reuse. See §6. |
| 8 | `git diff --check` PASS (§10) | `[VERIFIED-C4.1]` at audit start | Exit 0 at 10:23 snapshot (§2.1). Tree changed afterwards (§2.2); re-check at completion. |

**Classification summary:** INDEPENDENTLY VERIFIED by C4.1 — frontend suite/typecheck/build (row 4), rate-limit test source (rows 2–3), Playwright spec inventory + pass artifact existence (rows 5–6). REPORTED BUT NOT RE-EXECUTED by C4.1 — backend 471 execution (artifact-aggregated from C5.1's run), Playwright 7/7 execution. OUTDATED — none of C3's updated numbers were contradicted; C4's older statements about them were (§4). NOT VERIFIED — non-auth E2E execution, live TLS/Nginx (C3 §11.1, unchanged).

---

## 4. C4 Outdated Claims

C4 is preserved unedited; each item below states the C4 claim, its status, and the superseding evidence. C4's findings about its own freeze window (08:29–08:59) are **not** retroactively altered.

| # | C4 location | C4 claim | C4.1 status |
|---|---|---|---|
| 1 | §I, §C.3, §C.4, §K | "Playwright browser run — **NOT VERIFIED** (not executed)" | `[OUTDATED]` **for the auth slice only.** Post-C4, C3 §9 executed `auth.spec.ts` 7/7 (desktop, isolated stack). Correct current statement: *auth/desktop `[REPORTED]`+artifact-corroborated; all other E2E specs `[NOT VERIFIED]`.* C4 §I's caveat ("did not observe that run; treat as a claim to re-verify") was accurate at its freeze and is discharged only to the extent in §3 row 5. |
| 2 | §B.2, §C.2, §C.4, Limitations | Full backend suite `[NOT VERIFIED]` — own run aborted by concurrent Gradle XML contention (36 classes); focused 45/45 passed | `[SUPERSEDED]` by two later sequential full runs reporting **471/471** (C3 `[REPORTED]`; C5.1 `[ARTIFACT]` aggregated by C4.1, §3 row 1). The contention failure itself remains the correct description of C4's window. Focused-suite result is subsumed by the full runs. |
| 3 | §C.2, §D.2 | "Four new advisories were published since C2" (20 → 24) | `[INCORRECT]` explanation (count 24 itself is correct, §5). OSV `published` dates for all 24: 2025-07-11 … 2026-10-01 — **all before C2 (2026-12-12)**. The delta is a C2 counting defect: C2's table total (20) contradicts its own severity columns (7+7+10=24), and its prose subcounts omit the 2 Jackson-*core* HIGH items and double-attribute the Spring Web MODERATE (§5.1). |
| 4 | §B.2 | Concurrent uncommitted C3 revision "is not verified by this audit" | `[SUPERSEDED]` — assessed in §3: numbers corroborated (471 artifact-backed; 353 re-executed; Playwright partially corroborated). |
| 5 | §J, §K | Main bundle 753.59 kB / 206.33 kB gzip | `[OUTDATED]` (immaterial): 756.24 kB / 207.72 kB after parallel frontend changes `[VERIFIED-C4.1 build]`. Finding unchanged. |
| 6 | §G, §H, §K | "No monitoring/alerting exists in the repository"; backups "not scheduled / no scheduler in the repository" | **Correct for HEAD at C4 freeze; `[OUTDATED]` for the working tree at C4.1 freeze.** Since ≈10:38 today a parallel workstream has added (untracked, uncommitted) a Prometheus/Alertmanager stack, a systemd backup timer, encrypted offsite upload script and ops runbooks (§8). None of it is in HEAD, none is shown installed/running, and C4.1 did not audit it beyond existence/headers ⇒ operational status remains `[NOT VERIFIED]`. |
| 7 | §D (baseline versions) | Runtime baseline Boot 3.5.16 / Tomcat 10.1.55 / Jackson 2.21.4 / PG JDBC 42.7.11, 24 advisories | `[SUPERSEDED in working tree only]`: C5.1 overrides (Tomcat 10.1.63, Jackson 2.21.10, PG 42.7.15) reduce the count to **5** `[VERIFIED-C4.1 OSV re-scan]`. HEAD unchanged (still 24). See §5. |
| 8 | §B.2 | "24 modified files under `frontend/src/**`" during C4 | Evolved to 25 tracked-modified frontend files by C4.1 start (tailwind config included). Immaterial drift in a moving tree; no finding affected. |
| 9 | Verdict table (§A/§M) | Limited Production = READY WITH LIMITATIONS | `[REASSESSED]` in §9–§11: aligned to C4 §K's own "Block" cells for Limited (TLS operator step, backup scheduled/offsite, monitoring) ⇒ **NOT READY today**, upgradeable on P0 evidence. Deviation documented in §11. |

Everything else material in C4 (auth core (§E), application security (§F), prod topology (§G), backup implementation quality (§H), findings C4-001…018) was **not** contradicted by C4.1's checks; §6/§8 re-read the cited code/config and found C4's descriptions accurate.

---

## 5. Dependency Advisory Reconciliation

### 5.1 Method and the C2→C4 count discrepancy

C4.1 independently: (a) resolved the current runtime graph (`./gradlew -q runtimeDependencyCoordinates`, working tree at freeze) — **88 artifacts**, same count as C4; (b) ran `scripts/security/osv_scan.py` (the parallel-added gate; suppressions file is empty — comments only) against those coordinates; (c) queried OSV `querybatch` for the **baseline** (HEAD) coordinates of the eight affected artifacts; (d) fetched `/v1/vulns/{id}` for all 24 GHSA IDs (severity, `published`, Maven ranges). OSV was reachable; no result below is `[NOT VERIFIED]` for lack of access.

- Baseline query today: **24 unique** (tomcat-embed-core:10.1.55→7, jackson-core:2.21.4→2, jackson-databind:2.21.4→9, postgresql:42.7.11→1, spring-webmvc:6.2.19→2, spring-web:6.2.19→1, commons-lang3:3.17.0→1, log4j-api:2.24.3→1); severities **7 CRITICAL / 7 HIGH / 10 MODERATE** — C4's register reproduces exactly `[VERIFIED-C4.1]`.
- Current working-tree query today: **5 unique** (2 CRITICAL / 0 HIGH / 3 MODERATE); gate exits 1 by design on the 2 criticals. This matches C5.1 §7's local run output line-for-line `[VERIFIED-C4.1]`.
- Test/dev graph (135 artifacts, C4.1 scan): unique test-only findings today are 2 MODERATE `commons-compress:1.24.0` (GHSA-4265-ccf5-phj5/CVE-2024-26308, GHSA-4g9r-vxhx-9pgx/CVE-2024-25710); the rest overlap production. C2's "4 test-only findings" (AssertJ XXE, json-smart, 2×commons-compress) did **not** reproduce today — minor, not shipped either way.
- C2 mapping (C2 §7 prose): Tomcat group 5C+1H+1M ✓ matches OSV; Spring WebMVC 2C+1M ✓ (MODERATE is `spring-web` in OSV); PostgreSQL 1H ✓; Jackson prose "3H+6M" counts *databind only* — the 2 Jackson-*core* HIGH items are the missing +2H; C2 listed Spring Web MODERATE under both the WebMVC group and "Others". Headline "20" is irreconcilable; its own 7/7/10 columns sum to the correct 24. **No advisory was published between C2 and C4** (all `published` ≤ 2026-10-01 < C2's 2026-12-12).

### 5.2 Per-advisory register (24)

"C2" = group-level state in C2 §7 (C2 published no per-ID register). "C4.1 WT" = state of the working tree at freeze (C5.1 overrides **uncommitted**; HEAD = baseline column). Fixed = first fixed version on the affected (10.1.x / 2.x / 42.7.x / 6.2.x) line per OSV today. Reachability: carried from C4 §D.3 static analysis, not re-derived (code paths unchanged); ★ = C4 marked NOT VERIFIED.

| # | GHSA / CVE | Dependency (HEAD baseline) | Sev | Published | Fixed (line) | C2 group | C4 | C4.1 WT state |
|---|---|---|---|---|---|---|---|---|
| 1 | GHSA-9xv2-5v5q-p794 / CVE-2026-65905 | tomcat-embed-core 10.1.55 | CRIT | 2026-08-26 | 10.1.58 | Tomcat 5C | Present | **Resolved\*** (10.1.63) |
| 2 | GHSA-f525-44xv-f2qj / CVE-2026-65637 | tomcat-embed-core 10.1.55 | CRIT | 2026-08-26 | 10.1.59 | Tomcat 5C | Present ★ | **Resolved\*** |
| 3 | GHSA-gcx9-497g-6cp6 / CVE-2026-65182 | tomcat-embed-core 10.1.55 | CRIT | 2026-08-26 | 10.1.58 | Tomcat 5C | Present ★ | **Resolved\*** |
| 4 | GHSA-h3x4-894j-xpx5 / CVE-2026-68525 | tomcat-embed-core 10.1.55 | CRIT | 2026-08-26 | 10.1.58 | Tomcat 5C | Present | **Resolved\*** |
| 5 | GHSA-j9f9-w8pj-32f8 / CVE-2026-47890 | spring-webmvc 6.2.19 | CRIT | 2026-08-27 | none in 6.2.x (7.0.9) | WebMVC 2C | Present | **PRESENT — blocking** |
| 6 | GHSA-mqg3-r7h5-24x4 / CVE-2026-55276 | tomcat-embed-core 10.1.55 | CRIT | 2026-06-29 | 10.1.56 | Tomcat 5C | Present ★ | **Resolved\*** |
| 7 | GHSA-pc63-qcmh-9cmg / CVE-2026-47884 | spring-webmvc 6.2.19 | CRIT | 2026-08-27 | none in 6.2.x (7.0.9) | WebMVC 2C | Present | **PRESENT — blocking** |
| 8 | GHSA-7hhh-6rmp-j9qf / CVE-2026-89425 | jackson-core 2.21.4 | HIGH | 2026-10-01 | 2.21.7 | *omitted in C2 prose* | Present | **Resolved\*** (2.21.10) |
| 9 | GHSA-cxp5-3px4-pw24 / CVE-2026-91777 | jackson-databind 2.21.4 | HIGH | 2026-09-30 | 2.21.7 | Jackson 3H | Present | **Resolved\*** |
| 10 | GHSA-h792-v28v-ppgr / CVE-2026-53404 | tomcat-embed-core 10.1.55 | HIGH | 2026-06-29 | 10.1.56 | Tomcat 1H | Present | **Resolved\*** |
| 11 | GHSA-j92g-9f8w-j867 / CVE-2026-54291 | postgresql 42.7.11 | HIGH | 2026-07-21 | 42.7.12 | PG 1H | Present | **Resolved\*** (42.7.15) |
| 12 | GHSA-p6pp-m3f8-5c89 / CVE-2026-89407 | jackson-core 2.21.4 | HIGH | 2026-10-01 | 2.21.7 | *omitted in C2 prose* | Present | **Resolved\*** |
| 13 | GHSA-q4xh-88c3-wmh7 / CVE-2026-68497 | jackson-databind 2.21.4 | HIGH | 2026-09-28 | 2.21.6† | Jackson 3H | Present | **Resolved\*** |
| 14 | GHSA-wv8q-qhhj-9h54 / CVE-2026-91776 | jackson-databind 2.21.4 | HIGH | 2026-09-30 | 2.21.7 | Jackson 3H | Present | **Resolved\*** |
| 15 | GHSA-549f-4rpc-3rw9 / CVE-2026-59281 | spring-web 6.2.19 | MOD | 2026-08-27 | none in 6.2.x (7.0.9) | WebMVC 1M / "Others" | Present | **PRESENT** |
| 16 | GHSA-5gvw-p9qm-jgwh / CVE-2026-59889 | jackson-databind 2.21.4 | MOD | 2026-07-21 | 2.21.5 | Jackson 6M | Present | **Resolved\*** |
| 17 | GHSA-5jmj-h7xm-6q6v / CVE-2026-54515 | jackson-databind 2.21.4 | MOD | 2026-06-23 | 2.21.5† | Jackson 6M | Present | **Resolved\*** |
| 18 | GHSA-5v3h-fjv2-54fg / CVE-2026-55956 | tomcat-embed-core 10.1.55 | MOD | 2026-06-29 | 10.1.56 | Tomcat 1M | Present | **Resolved\*** |
| 19 | GHSA-gx83-3vf8-gh7j / CVE-2026-83557 | jackson-databind 2.21.4 | MOD | 2026-09-28 | 2.21.6† | Jackson 6M | Present | **Resolved\*** |
| 20 | GHSA-j288-q9x7-2f5v / CVE-2025-48924 | commons-lang3 3.17.0 | MOD | 2025-07-11 | 3.18.0 | Others 1M | Present | **PRESENT** (not bumped) |
| 21 | GHSA-mhm7-754m-9p8w / — | jackson-databind 2.21.4 | MOD | 2026-07-21 | 2.21.5 | Jackson 6M | Present | **Resolved\*** |
| 22 | GHSA-qv9r-c865-cp47 / CVE-2026-49844 | log4j-api 2.24.3 | MOD | 2026-07-11 | 2.25.5 | Others 1M | Present | **PRESENT** (not bumped) |
| 23 | GHSA-vvgp-rfg2-7rr6 / CVE-2026-77310 | jackson-databind 2.21.4 | MOD | 2026-09-28 | 2.21.5 | Jackson 6M | Present | **Resolved\*** |
| 24 | GHSA-wjgm-6hv5-3cvf / CVE-2026-19032 | jackson-databind 2.21.4 | MOD | 2026-09-28 | 2.21.6† | Jackson 6M | Present | **Resolved\*** |

\* "Resolved" strictly means: the overridden artifact no longer matches the OSV affected range **in the uncommitted working tree**. Committing the overrides (and actually running the gate in CI — `.github/workflows/backend-security.yml` untracked, never executed on GitHub Actions so far `[NOT VERIFIED]`) is required before this counts as release state. † C4's register quoted the 2.18.x-branch fix for rows 13/17/19/24; OSV today shows the 2.19-line fixes 2.21.6/2.21.5 — all ≤2.21.10, so the conclusion is unchanged.

Direct-dependency note (unchanged from C4): affected direct deps are `jackson-databind` and `postgresql`; the rest are transitive via the Boot 3.5.16 BOM. The 2 remaining CRITICALs (rows 5, 7 — Spring WebMVC SSE / XsltView) have **no 6.2.x fix** (`last_affected=6.2.19`, first fix 7.0.9); C4 found no reachable code path (no SSE endpoint, no XsltView, `@RestController`-only) `[REPORTED-C4 static]`. No Spring Boot 4 migration was performed or is performed here.

Minor drift in the parallel C5.1 report: its §7 describes "separate `tests` and `sca` jobs", but the workflow as written is a single `sca-and-tests` job (SCA step then tests step) `[VERIFIED-C4.1 by reading the file]`. Immaterial to counts; noted for C5 document hygiene.

---

## 6. Authentication Risk Reassessment

Code re-read by C4.1 today; execution evidence from C3 + the 10:30 XML run (471/0/0/0). No code was changed.

| Risk | Real risk in VetConnect | Evidence | Remediation priority |
|---|---|---|---|
| **Concurrent refresh → strict family revocation** (winner's token also dies) | By-design fail-closed behaviour: row lock serializes (`AuthService.java:119-121` `findByTokenHashForUpdate`); loser triggers `revokeFamily` (`:125-127`), invalidating the winner's just-issued descendant. Security-positive (no grace window to abuse); availability/UX cost: legitimate double-submit and two-tab races log the user out (C4-013). | C3 §6 deterministic 2-way (1×200/1×401) and 5-way (1×200/4×401) PostgreSQL tests `[REPORTED]`; classes green in 471 XML `[ARTIFACT]` | **P2** — only with a weighed design (cross-tab coordination preferred over a grace window, which weakens reuse detection) |
| **Logout vs refresh race** | LOW likelihood, MEDIUM impact if won: `logout` uses non-locking `findByTokenHash` and revokes only the presented token (`AuthService.java:171-178`), and never revokes the family. A descendant minted in the race window can survive logout; a stale `replaced_by_token_id` can be overwritten. Requires sub-millisecond interleaving + possession of a valid token — an attacker who already had the token gains session persistence past the victim's logout. | Code `[VERIFIED-C4.1]`; not deterministically reproduced in C3/C4 (both document it identically: C3 §11.2, C4-004) | **P1 (before Limited)** — locking lookup in logout + revoke family on logout + deterministic race test. C4's MEDIUM stands. |
| **Per-IP fixed-window limiter** | MEDIUM: limits are per client IP (and per backend instance), epoch-aligned fixed windows (`InMemoryRateLimiter.java:35` `floorDiv`) permit a 2× burst across a boundary (`:42-47`); restart resets; N instances multiply the allowance. Nginx zones are the shared edge backstop. `Retry-After` exists at app layer, absent on Nginx 429s. | Code `[VERIFIED-C4.1]`; rate-limit E2E incl. new registration/refresh coverage green (§3 row 2) | **P1/P2** — per-account progressive lockout first; shared/edge counter only when scaling out |
| **Refresh 429 UX** | LOW: a throttled refresh fails closed in the SPA (local logout, no `Retry-After` honoured — `apiClient.ts` single-flight + fail-closed path); the DB token itself survives (filter rejects before controller — proven by the new test, `revoked_at IS NULL`) so the user *could* retry after the window. Reachable mainly under shared-egress NAT (>30 refreshes/min/IP) or a misbehaving client. No loop/storm risk. | C3 §8 `[REPORTED]` + test source/XML `[VERIFIED/ARTIFACT]` | **P2** — honour `Retry-After`/delayed single retry in the SPA |
| **No account-level brute-force protection** | MEDIUM (HIGH for public): only per-IP throttling (auth 10/min default) stands between an attacker and credential stuffing; distributed IPs bypass it. Mitigations present: generic `401 INVALID_CREDENTIALS` (no enumeration), BCrypt(12), blocked-account handling. No progressive lockout/delay per account anywhere in the auth path. | C3 §3/§8, C4-003 `[REPORTED]`; `RateLimitFilter.java:74-75` key is IP-only `[VERIFIED-C4.1]` | **P1 (before Limited; blocker for Public)** — per-account (phone) progressive delay/lockout with careful anti-DoS design |
| (adjacent) **No refresh-token purge / no absolute session cap** | MEDIUM hygiene: expired/revoked rows accumulate; sessions can renew indefinitely via rotation. | C4-005 `[REPORTED]`; no purge job found | **P1** — scheduled purge + optional absolute family lifetime |

Net: C3's updated E2E closes the *coverage* gap C4 noted for registration/refresh throttling; it does not change any risk rating above.

---

## 7. N+1 Evidence

**Endpoint:** `GET /api/v1/livestock` (paginated public directory, default `size=20`) — `PublicLivestockController.java:30,41-62` → `LivestockListingService.listPublic:302-315` → `LivestockListingRepositoryAdapter.findPublic:90-141` (`repository.findAll(spec, pageable)` returning `Page`, i.e. content query + count query) → per-item `toPublicDto:532-539`.

**Cause (code-derived):** for *each* listing, `toPublicDto` issues (a) `photos(id)` `:519-522` → `photoRepository.findByListingId(id)` — 1 query/item; (b) `regionName()` `:560-562` and (c) `districtName()` `:564-566` → `LocationQueryService.findRegionById/findDistrictById:47-54` (`regionRepository/districtRepository.findById`) — 2 queries/item, no caching (`@Cacheable` absent anywhere under `shared/location/` `[VERIFIED-C4.1 grep]`). Relations: the listing stores plain `regionId`/`districtId` UUID columns (`LivestockListing.java:73-77`), not JPA associations; photos are a separate repository, not an entity collection — so this is application-level N+1 (loop queries), not lazy-collection N+1.

**Arithmetic:** 2 base statements (content + count; count elided by Spring only on a short first page) + 3 × N. N=20 ⇒ **≈62** (61 when the count is elided); N=50 (hard cap `MAX_PAGE_SIZE=50`, `LivestockListingService.java:58`) ⇒ **≈152**. The owner/moderation list DTOs (`:541-558`) repeat the per-item `photos()` query (location names not fetched there) ⇒ 2 + N.

**Evidence class — `[NOT MEASURED]`:** C4's "≈61 SQL statements for a 20-item page" (C4 §J/K, finding C4-002) is **arithmetically consistent with the code** (within the ±1 count-query nuance) but C4's own verification column says "Read code; measure with a query counter" — i.e. it was a derivation, not a measurement. C4.1 found **no** supporting measurement anywhere: no query-count test, no Hibernate statistics/`show-sql` instrumentation in test or main config (grep), no query log in docs. The exact figure must therefore be cited as a *code-derived estimate (≈61–62)*, not a measured fact. (Qualitative awareness predates C4: `docs/M05_2_CHECKPOINT_H.md:253` flagged "potential N+1 … one photo query plus [location lookups]".) No fix was made in C4.1.

**Scaling impact:** linear in page size, fully inside the public (unauthenticated, cache-unfriendly) endpoint; per-IP Nginx `public_limit` (C2 §2, 5 r/s zone) bounds abuse rate but not per-request cost. At size 50 a single request costs ≈152 small queries — latency/DB-CPU multiplier ≈50–75× vs a joined/batch implementation (2–3 queries). Acceptable at beta scale; a Public-Production blocker only in combination with traffic (keep C4's MEDIUM; fix = batch photo query + preload/cache the two location lookups, then *measure* with a query counter — neither done here).

---

## 8. Infrastructure & Backup Readiness

Two layers must not be conflated: **HEAD** (committed, what a release would ship today) and **working tree at freeze** (parallel, uncommitted, still moving).

| Item | HEAD (9a80d99) | Working tree at ≈10:55 freeze |
|---|---|---|
| Prod topology | Only `proxy` publishes 80/443; postgres/backend/frontend `expose`-only (`docker-compose.prod.yml:19-128`) `[VERIFIED-C4.1 grep]` | Unchanged (no edits observed) |
| TLS | Template + `:?TLS_CERT_DIR` fail-fast; C4 `nginx -t` PASS with dummy cert `[REPORTED-C4]`; **no certificate, no live proxy, no HTTPS handshake ever recorded** ⇒ operational HTTPS `[NOT VERIFIED]` | Unchanged — no cert/DNS/handshake evidence appeared during C4.1 |
| Backup implementation | `scripts/backup/{backup-all,backup-postgres,backup-uploads,prune-backups,restore-*}.sh` + checksums + fail-closed status (C4 §H); Phase B isolated restore drill `[REPORTED]` | Tracked scripts *modified* by the parallel ops workstream (unaudited changes) |
| Backup scheduling | **Absent in HEAD** (C4 §H correct for HEAD) | `infrastructure/systemd/vetconnect-backup.timer` (daily 02:15 + jitter, `Persistent=true`) exists **untracked** (mtime 10:38) — a unit *file*, not evidence of installation on any host |
| Offsite/encryption | **Absent** in HEAD | `scripts/backup/offsite.sh` (mtime 10:40) implements gpg/age-encrypted upload via rclone/local adapter — **untracked**, no successful-run artifact reviewed |
| Monitoring/alerting | **Absent** in HEAD (C4 correct) | `infrastructure/monitoring/` (Prometheus/Alertmanager/blackbox compose + rules, mtime 10:38) + `docs/operations/MONITORING_AND_ALERTING.md` — **untracked, optional separate stack**; no running monitoring container observed (`docker ps` at freeze: only `vetconnect-postgres` + an unrelated project) |
| RPO/RTO | **Undefined** — no RPO/RTO in HEAD's `BACKUP_AND_RESTORE.md` `[VERIFIED-C4.1 grep of HEAD version]` | New WT `DISASTER_RECOVERY.md` (10:51) not audited; any RPO/RTO in it is `[NOT VERIFIED]` until read + proven |

Bottom line unchanged in substance from C4 §H/§M: configuration *artifacts* are accumulating in the working tree, but **operational** HTTPS, scheduled+encrypted+offsite backups, and alerting have no production evidence. Configured ≠ operational — for TLS exactly as C4 put it, and now equally for backups/monitoring.

---

## 9. Updated Release Readiness Matrix

Δ = changed vs C4 §K. Severities and remaining cells carried from C4 where C4.1 did not re-audit.

| Area | Evidence now | Sev | Private Beta | Limited Production | Public Production |
|---|---|---|---|---|---|
| Repository hygiene | HEAD `9a80d99`; large uncommitted WT (frontend 25, C3 report, build.gradle, C4/C5.1 reports, ops files) — release must pin a commit | — | OK (pin commit) | Pin commit | Pin commit |
| C1/C2 remediation + auth core | 471 backend `[ARTIFACT]`, 353 frontend `[VERIFIED-C4.1]`, Playwright auth 7/7 `[REPORTED]` Δ | — | OK | OK | OK |
| Backend dependency security | HEAD: 24 (7C) `[VERIFIED]`; WT: 5 (2C, no 6.2.x fix) `[VERIFIED]` Δ | HIGH | OK (written acceptance) | Risk acceptance + committed overrides + CI gate running | **Block** (2 unpatched CRITICALs; Boot 4) |
| Frontend dependency security | `npm audit` 0 (C4 `[REPORTED]`, not re-run in C4.1) | — | OK | OK | OK |
| Logout/family revocation, token purge, account lockout | Open (§6) | MED | OK | Fix (P1) | Fix |
| Playwright evidence | Auth slice executed `[REPORTED]`; other specs `[NOT VERIFIED]` Δ | MED | OK | Operator run recorded | Operator run (full) |
| TLS / HTTPS operational | Config valid; no live evidence `[NOT VERIFIED]` | HIGH | Operator step | **Block until live** | **Block** |
| Backup scheduled/offsite/monitored | HEAD absent; WT unit files exist, uninstalled/unproven `[NOT VERIFIED]` Δ | HIGH | OK (manual) | **Block until proven running** | **Block** |
| Monitoring/alerting | HEAD absent; WT stack files exist, not running `[NOT VERIFIED]` Δ | HIGH | OK | **Block until live** | **Block** |
| CSP | Absent (C4-006, unchanged) | MED | OK | Fix | Fix |
| Performance (N+1 est. ≈62/page, bundle 756 kB) | §7 (unmeasured), §3 row 4 | MED | OK | OK | Fix + measure |
| Container hardening / supply-chain pinning | Mutable tags, no wrapper checksum, no `cap_drop`/limits (C4-010/011) | LOW | OK | Fix | Fix |
| Rate limiting at scale | Per-IP/per-instance (§6) | MED | OK | Risk acceptance (single instance) | Fix (shared + account) |

---

## 10. Final Private Beta Verdict

**READY WITH LIMITATIONS** (unchanged from C4).

Criteria applied: small, invite-only cohort; real-user data limited and explicitly labelled beta; no public sign-up at scale. Preconditions/concessions: (a) operator records **written acceptance** of the advisory state — 24 at HEAD, or 5 once the C5.1 overrides are committed (2 Spring CRITICALs are code-unreachable per C4's static analysis, but unpatched); (b) TLS provisioned before any non-localhost exposure, or beta explicitly localhost/LAN-only; (c) a manual backup taken before beta data matters (no scheduler can be promised yet); (d) IP-only abuse protection accepted for a small cohort; (e) release pinned to a single commit (the current multi-workstream tree is not a release artifact). Monitoring absence is tolerable only at this scale with manual log/health checks.

## 11. Final Limited Production Verdict

**NOT READY** as of this freeze — **downgrade from C4's READY WITH LIMITATIONS**, for the reason C4's own matrix already contained: assessed against §5's Limited criteria (real HTTPS, encrypted offsite backup, monitoring/alerting, dependency risk decision, defined RPO/RTO), **none is evidenced today**. C4's verdict text treated these as imminent operator steps; a readiness verdict must grade today's evidence, so Limited becomes ready only when *all* P0 items (§13) are evidenced — at which point it is READY WITH LIMITATIONS (residual: 2 unpatched Spring CRITICALs under written acceptance with a Boot 4 date; single-instance limiter; CSP/token-purge fixes in flight). The parallel ops files (§8) shorten the path but, being uncommitted and unrun, do not change today's grade.

## 12. Final Public Production Verdict

**NOT READY** (unchanged, now on precise grounds): 2 CRITICAL Spring Framework advisories with no 6.2.x fix and a by-design-red SCA gate until Boot 4 (§5); no CSP (C4-006); IP-only, per-instance rate limiting with no per-account lockout (§6); unmeasured-but-code-derived ≈62-query public listing page and 756 kB main bundle (§7, §3); TLS, scheduled/offsite/monitored backups and alerting all `[NOT VERIFIED]` operationally (§8); RPO/RTO undefined at HEAD. Public launch additionally presupposes every Limited precondition (§11) plus the P2 items (§13).

---

## 13. Prioritized C5 Roadmap

**P0 — before Limited Production (release gates)**
1. **Commit & enforce the dependency remediation:** land the C5.1 overrides (`build.gradle` sha-pinned in §2.2) + SCA workflow; prove the gate runs in CI; record written acceptance (with expiry) for the 2 remaining CRITICALs and schedule the Boot 4 migration — or start it. *(C4-001)*
2. **Live HTTPS evidence:** certificate + DNS + proxy deployed; recorded HTTPS handshake and `Secure` refresh-cookie check *through the real proxy*. *(C4-008)*
3. **Backup operations proven:** install the timer, encrypted offsite upload, failure alerting; restore drill *from the offsite copy* on the prod topology; publish RPO/RTO. *(C4-007)*
4. **Monitoring live:** deploy the monitoring stack (or equivalent), fire-test at least one alert end-to-end (backup-failure alert minimum). *(new; §8)*
5. **E2E release record:** store a full Playwright run (auth + business specs, or an explicitly-scoped auth-only gate with the residual recorded) with the release artifacts. *(C4 §I follow-up)*

**P1 — during Limited Production**
6. Logout family revocation + locking lookup + deterministic race test *(C4-004, §6)*.
7. Per-account progressive login throttling/lockout *(C4-003, §6)*.
8. Scheduled refresh-token purge; optional absolute family lifetime *(C4-005)*.
9. CSP at the proxy, validated against the SPA build *(C4-006)*.
10. Bump the two remaining MODERATEs in WT (commons-lang3 3.18.0, log4j-api 2.25.5) — trivial, same-line.

**P2 — before Public Production**
11. Measure then fix the listing N+1 (batch photos + location preload/cache; query-counter test) *(C4-002, §7)*; vendor bundle split + budget *(C4-012)*.
12. Shared/edge rate limiting for multi-instance; multi-tab refresh UX *(§6)*.
13. Container hardening + digest pinning + Gradle wrapper checksum; SCA gate must be green (post-Boot-4) *(C4-010/011)*.
14. Image re-encode/EXIF strip *(C4-009)*; dev-Compose localhost binding *(C4-014)*.

---

## 14. Unverified Items

1. **Live TLS/HTTPS** through Nginx with a real certificate (only syntax + `Secure`-attribute unit evidence exists) — blocks Limited/Public.
2. **Backup operations**: timer installed? offsite upload ever succeeded? restore from offsite copy drilled? RPO/RTO defined/met? (WT files exist; zero operational artifacts reviewed.)
3. **Monitoring operations**: stack deployed? alert ever fired/delivered? (WT files only.)
4. **Playwright re-execution by an independent auditor** (auth 7/7 is C3-reported + artifact-corroborated, not C4.1-executed); **all non-auth E2E specs and responsive projects** never executed in C2/C3/C4/C4.1.
5. **GitHub Actions execution** of `.github/workflows/backend-security.yml` (untracked; gate verified only locally by C5.1/C4.1).
6. **Advisory reachability** for the Tomcat items C4 marked NOT VERIFIED (rows 2, 3, 6 in §5.2) — moot *if* overrides are committed, live at HEAD; remaining-5 reachability is C4 static analysis, not dynamically tested (no DAST/pen-test/loud test anywhere in C1–C4.1).
7. **Parallel ops workstream** (§2.2/§8): contents changed during C4.1 and were snapshot-read only; requires its own review (incl. the tracked `scripts/backup/*.sh` modifications) before any reliance.
8. **N+1 magnitude**: ≈62 is code-derived (§7); no query-count measurement exists. Latency impact under load unmeasured (no load test performed).
9. **C5.1 report micro-drift**: workflow "separate jobs" description vs actual single job (§5.2 note); SCA/test figures themselves verified.
10. **RPO/RTO** (undefined at HEAD; WT disaster-recovery doc unaudited).

---

*Safety confirmation: C4.1 modified no production code, dependency, configuration, migration or test file; created only this report; read no `.env`/secret; connected to no database; staged/committed nothing; preserved all pre-existing and parallel working-tree changes (25 frontend files, C3 report, rate-limit test, build.gradle, C4/C5.1 reports, ops files).*
