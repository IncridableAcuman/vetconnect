# VetConnect — Phase C4.1 Final Release Audit Reconciliation

- **Date:** 2026-12-13
- **Role:** independent Senior Security Auditor / DevSecOps Engineer / Release Manager
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Mode:** AUDIT AND DOCUMENTATION ONLY. No production code, dependency version, test, SCA gate, backup or monitoring script was modified. Nothing was staged or committed.
- **Inputs:** C1, C2, C3, C4, C5.1 and C5.2 reports plus the operational runbooks. Every conclusion below was re-derived from the current working tree, the live OSV API, or an executed test in a disposable environment.

---

## 1. Audit scope

1. Reconcile C3 → C4 → C5.1 → C5.2 claims against the current tree.
2. Independently re-check the backend dependency security state (OSV, not the C5.1 numbers).
3. Independently re-check backup/DR/monitoring behaviour where a safe local test exists.
4. Re-assess every C4 residual risk with an explicit status.
5. Decide Private Beta / Limited Production / Public Production readiness.

Out of scope: changing application behaviour, dependencies, tests, SCA policy, backup or monitoring scripts.

---

## 2. Repository state

### 2.1 At audit start

| Check | Result |
|---|---|
| Branch | `main` |
| HEAD | `9a80d99 c3 complated` |
| `git status --short` | 27 modified + 2 untracked files |
| `git diff --stat` | 27 files, 471 insertions(+), 215 deletions(-) |
| Gradle | only idle daemons; no active build |

Pre-existing work preserved: 25 `frontend/**` files (parallel agent), `backend/build.gradle` (C5.1 overrides + SCA tasks), the uncommitted C3 report revision, `RateLimitRegistrationRefreshIntegrationTest.java`, C4/C5.1 reports, `scripts/security/`, `.github/`.

### 2.2 The tree changed during this audit

The C5.2 workstream was still active. New files appeared between 10:41 and 10:49 (`scripts/ops/{backup-job,check-health,dr-drill,install-schedulers}.sh`, `scripts/ops/offsite_backup.py`, `scripts/ops/systemd/*`, `scripts/ops/tests/*`). They were not reverted. This report is a snapshot of the tree as read between 10:46 and 10:52 UTC.

`git status --short` at the end is reproduced in §12. No file was staged or committed; `git diff --check` is clean.

---

## 3. C3–C5.2 reconciliation

| Source | Claim | C4.1 finding |
|---|---|---|
| C2 | 6 C1 findings resolved; 469 backend / 353 frontend tests | Source controls confirmed in C4; numbers **not re-run** here |
| C3 | 471 backend tests, 7/7 Playwright, prod cookie/CSRF/refresh evidence | Report in the tree is the **uncommitted 2026-12-13 revision**; C4 assessed the committed version. Not independently re-run in C4.1 → claims **NOT VERIFIED** here, though C4 already re-ran the focused 45-test security suite green |
| C4 | 7 critical / 7 high / 10 moderate backend advisories; ops gaps | Advisories re-checked in §4; ops gaps re-checked in §6 |
| C5.1 | Tomcat/Jackson/pgjdbc overrides; SCA gate; 2 unfixable Spring criticals | **Confirmed** by fresh scan (§4) |
| C5.2 | Scheduling, offsite, encryption, drill, monitoring architecture | **Partially confirmed**; the report predates additional ops artifacts and two integration defects were found (§6) |

**Distinction of evidence:** C5.2's monitoring section is configuration, not a running system; its offsite test is a mock/local test, not a cloud upload; its systemd units are templates, not installed timers. Those statements remain accurate and are repeated in §6–§8.

---

## 4. Dependency security status (independent re-scan)

Fresh execution in this audit (not copied from C5.1):

```
./gradlew runtimeDependencyCoordinates -q   -> 88 runtime artifacts
./gradlew testDependencyCoordinates -q      -> 135 dev/test artifacts
python3 scripts/security/osv_scan.py --production ... --dev ...
```

| Severity | Fresh production result |
|---|---|
| CRITICAL | **2** |
| HIGH | **0** |
| MODERATE | **3** |

Remaining production advisories:

| ID | CVE | Artifact | Severity | Fix available? |
|---|---|---|---|---|
| GHSA-j9f9-w8pj-32f8 | CVE-2026-47890 | spring-webmvc 6.2.19 | CRITICAL | No in 6.2.x; fixed 7.0.9 |
| GHSA-pc63-qcmh-9cmg | CVE-2026-47884 | spring-webmvc 6.2.19 | CRITICAL | No in 6.2.x; fixed 7.0.9 |
| GHSA-549f-4rpc-3rw9 | CVE-2026-59281 | spring-web 6.2.19 | MODERATE | No in 6.2.x |
| GHSA-j288-q9x7-2f5v | CVE-2025-48924 | commons-lang3 3.17.0 | MODERATE | 3.18.0 |
| GHSA-qv9r-c865-cp47 | CVE-2026-49844 | log4j-api 2.24.3 | MODERATE | 2.25.5 |

Dev/test-only findings (non-blocking): the same 2 Spring criticals, 2 × commons-compress 1.24.0, spring-web, commons-lang3, log4j-api.

Verification details:

- **Overrides present and effective:** `ext['tomcat.version']=10.1.63`, `ext['jackson-bom.version']=2.21.10`, `ext['postgresql.version']=42.7.15` in `backend/build.gradle`; resolved tree shows Tomcat 10.1.63, Jackson 2.21.10, pgjdbc 42.7.15. All Tomcat/Jackson/pgjdbc advisories from C4 are gone.
- **No newer fix exists:** Maven Central still lists 6.2.19 as the latest Spring 6.2.x; OSV marks it `last_affected`. OSV query for spring-webmvc 7.0.9 returns no advisories. Spring Boot 3.5.16 is still the latest 3.5.x.
- **SCA gate:** `.github/workflows/backend-security.yml` runs the OSV gate in a separate `sca` job and the tests in a `tests` job. The gate blocks CRITICAL/HIGH production findings; dev-only findings are reported separately.
- **Suppression policy:** `osv-suppressions.txt` is empty. The scanner enforces a mandatory reason and explicitly ignores suppressions for CRITICAL findings.
- **Gate result:** the `sca` job fails today on exactly the two Spring criticals. That is intentional and honest; it must not be suppressed green.
- **Reachability:** 20 controllers are `@RestController`; no `SseEmitter`, `text/event-stream`, `XsltView` or XSLT was found. Reachability is therefore *reduced by evidence*, but the advisories remain unpatched. This is a migration blocker, not a dismissed risk.

---

## 5. Authentication security status

| Control | Status | Evidence |
|---|---|---|
| JWT validation, live role/status reload | PASS | C4 §E re-verified; code unchanged |
| Refresh rotation + reuse family revocation | PASS (rotation) | `findByTokenHashForUpdate` in `AuthService` |
| Logout family revocation | **PARTIALLY FIXED** | `AuthService.logout` still uses non-locking `findByTokenHash` (line ~172) and revokes only the presented token |
| Concurrent refresh | FIXED | Pessimistic lock + C2/C3 concurrency tests |
| Concurrent logout vs refresh race | **OPEN** | documented in C3 §11; still present |
| CSRF path normalization | FIXED | `UrlPathHelper` + `CookieAuthCsrfFilterTest`/`CsrfE2ETest` |
| Rate limiting | PARTIALLY FIXED | Nginx 4 zones + app filter; **no per-account lockout** (grep found none); per-instance state |
| Absolute session lifetime / purge | **OPEN** | no purge job or absolute family cap found; only the photo cleanup is `@Scheduled` |
| Prod profile fail-closed | FIXED | default `prod`, guard, `Secure` cookie |
| Playwright browser E2E | NOT VERIFIED independently | C3 revision claims 7/7; C4 did not observe it |

---

## 6. Backup / disaster recovery status

### 6.1 What was independently executed

| Check | Result |
|---|---|
| `scripts/backup/tests/run-tests.sh` | **37 passed, 0 failed** |
| `scripts/ops/tests/run-tests.sh` (mock S3 + mock HTTP) | **103 passed, 0 failed** |
| `scripts/backup/restore-drill.sh` (disposable PostgreSQL 16) | **PASS** — row counts 3/3/3/2, uploads 3/3 checksum-matched, corrupted backup refused, scheduled wrapper + health check passed |
| `scripts/ops/dr-drill.sh --port 55435` | **all data/negative checks PASS, but the command exited 1** (see 6.3) |
| systemd templates rendered + `systemd-analyze verify` | **PASS** (to `/tmp`, nothing installed) |
| Timer installed? | **NO** (`systemctl` cannot find `vetconnect-backup.timer`) |

### 6.2 What remains unverified

- No real systemd timer, cron job, cloud bucket, webhook or production host was exercised.
- Offsite S3 was tested only against the in-repo mock S3; a real provider is **NOT VERIFIED**.
- Encryption round trip (GPG AES-256) passed; real key custody is an operator process, **NOT VERIFIED**.
- RPO 24h / RTO 4h are targets; production-size RTO is **NOT VERIFIED**.

### 6.3 Defects and inconsistencies found

1. **`dr-drill.sh` exits 1 after all checks pass.** The summary `printf` has two `%d` conversions but passes five arguments, so the format is reused and the run-id string is interpreted as a number:
   `printf: vetconnect-backup-...: invalid number`.
   Consequence: no `--report` file is written and an operator sees a failed drill even though every check printed PASS. (The older `restore-drill.sh` exits 0 correctly.)
2. **Two competing backup entry points with different guarantees.**
   - `run-scheduled-backup.sh`: offsite **before** prune, passes `--require-offsite`, writes `.last-backup.env`. Correct.
   - `backup-job.sh`: prunes **before** offsite, does **not** pass `--require-offsite`, and does **not** write `.last-backup.env`. The systemd backup template executes `backup-job.sh`, so the *scheduled* path has the weaker guarantee.
3. **Offsite receipts are not interoperable.** `offsite_backup.py` writes `.offsite/<run_id>.env`, while `prune-backups.sh --require-offsite` checks `<run>/offsite.env`. Even if the flag were passed by `backup-job.sh`, it would not recognise S3 receipts.
4. **Monitoring may report a false "backup missing".** `collect-metrics.sh` reads `.last-backup.env`, which `backup-job.sh` never writes.

None of these corrupts an existing backup, but they mean the C5.2 statement "local backup is not deleted before an offsite copy is verified" is **not true for the systemd-scheduled path**; it is true only for `run-scheduled-backup.sh`.

### 6.4 Safety questions requested by the task

| Question | Answer |
|---|---|
| Can a bad state be marked VERIFIED? | `verify-backup.sh` requires `BACKUP_STATUS=SUCCESS`, matching SHA-256, readable dump/archive and VERIFIED component manifests. A tampered dump was rejected in the drill. **No false VERIFIED observed.** `backup-job.sh`'s offsite ordering is a separate retention weakness, not a false VERIFIED. |
| Does `--require-offsite` really refuse a run without an offsite copy? | **Yes** for runs carrying `offsite.env`: unit test shows the unverified run is kept. It cannot see `offsite_backup.py` receipts (6.3.3). |
| Is the encryption key handled safely? | Keys are environment/file references only; no key or private material exists in the repository (searched). Custody, rotation and off-host storage are operator responsibilities. |
| Is the restore protected from the production database? | **Yes**: protected DB names (`vetconnect`, `vetconnect_e2e`, `vetconnect_test`, `postgres`, `template*`), protected port 5432, `--confirm`, checksum required, non-empty target refusal. Independently re-tested by the drill. |
| Is a non-installed timer presented as operational? | The C5.2 report says the timer is not installed. The *tree* nevertheless contains two competing schedulers. Status remains **NOT OPERATIONAL** until a timer is installed and observed. |
| Are alert errors recorded? | `notify.sh` writes the alert locally and reports webhook failure on stderr while exiting 0; the ops test verifies an unreachable webhook is reported and does not mask the job. |
| Can a monitoring failure affect the app? | **No evidence of coupling**: monitoring is a separate Compose stack/network; `docker-compose.prod.yml` is unchanged by C5.2. The health scripts are read-only. |

---

## 7. Monitoring status

| Item | Status |
|---|---|
| `collect-metrics.sh`, `check-alerts.sh`, `check-health.sh` | Implemented; exercised by the 103-test ops suite |
| Prometheus / Alertmanager / exporters | **Configuration only, NOT RUNNING** (`docker ps` shows nothing) |
| Alert delivery to a real operator | **NOT VERIFIED** (no webhook configured) |
| Dashboards (Grafana) | Not provided; no dashboard is claimed |
| Response-time metric | NOT CONFIGURED (nginx combined log lacks `$request_time`) |
| 5xx / 429 / auth-failure rates | Covered by nginx-log counters + Prometheus rules |
| Log aggregation | Proposed only (Promtail/Vector → Loki → Grafana), not deployed |

A valid YAML file is not a working monitor. The honest status is: **monitoring logic tested locally, monitoring system not operational.**

---

## 8. All open risks (C4 re-assessment)

| C4 risk | Status | Evidence |
|---|---|---|
| Rate limiting and account lockout | **PARTIALLY FIXED** | 4 nginx zones + app filter; no lockout; per-instance limiter |
| Refresh token family revocation | **PARTIALLY FIXED** | family revoked on reuse; logout revokes only the presented token |
| Absolute session lifetime | **OPEN** | no purge job/absolute cap found |
| Concurrent refresh/logout race | **PARTIALLY FIXED** | refresh serialised; logout still non-locking |
| CSRF path normalization | **FIXED** | servlet-normalized matching + tests |
| CSP | **OPEN** | no `Content-Security-Policy` in nginx template |
| EXIF stripping | **OPEN** | uploads stored with `Files.write` unchanged |
| Public search query limits | **OPEN** | no cap in public controllers/services |
| N+1 query | **OPEN** | no backend Java change since C4; no batching/caching added |
| Container hardening | **OPEN** | no `cap_drop`, `read_only`, limits in prod Compose |
| Dependency supply-chain pinning | **PARTIALLY FIXED** | SCA gate added; images still tag-pinned, no wrapper checksum, no dependency verification |
| TLS / real certificate | **NOT VERIFIED** | no certificate in repo; operator step |
| Backup offsite | **PARTIALLY FIXED** | adapters + mock/local tests; real provider not tested |
| Backup encryption key management | **PARTIALLY FIXED** | encryption tested; custody/rotation operational, unverified |
| Monitoring / alert delivery | **PARTIALLY FIXED** | config + local tests; stack not running, no real alert delivered |

Additional open items: the two unfixable Spring criticals (migration blocker), the `dr-drill.sh` summary bug, and the `backup-job.sh` retention/status inconsistencies.

**Accepted risks (require written operator acceptance):** the two Spring criticals for Private Beta (no reachable path found by evidence), per-IP-only rate limiting, and no absolute session cap.

---

## 9. Deployment readiness matrix

| Deployment | Verdict | Blocking risks | Accepted risks | Operator work | Missing tests |
|---|---|---|---|---|---|
| **Private Beta** | **READY** | None blocking an invite-only deployment behind TLS | 2 Spring criticals (evidence-based non-reachability), IP-only abuse limits, no absolute session cap | Install TLS certificate, run a real backup once, keep the dev postgres port private | Browser E2E independently re-observed; live-proxy run |
| **Limited Production** | **NOT READY** | Timer not installed/observed; monitoring not running; no real alert delivery; offsite not tested against a real provider; production-size RTO unmeasured; 2 Spring criticals need written acceptance or Boot 4 | Backups verified locally, encryption round trip, restore drill | Install systemd timers, start the Prometheus/Alertmanager stack with a real webhook, configure an S3 offsite bucket and key custody, provision TLS, sign a risk acceptance, re-run the drill on production-size data | Full-size restore timing; webhook delivery; cloud offsite |
| **Public Production** | **NOT READY** | 2 CRITICAL Spring advisories with no 6.2.x fix (Boot 4 required); CSP absent; EXIF retained; N+1; no container hardening; mutable image tags/no wrapper checksum; no absolute session cap/logout family revocation | None sufficient | Boot 4 migration proposal and execution, CSP, image re-encoding, batching/caching, container hardening, digest pinning, session lifetime work | Boot 4 regression suite; load test; DAST/pentest |

---

## 10. Mandatory next work

**Before Limited Production (P0):**

1. Install and observe `vetconnect-backup.timer` (or cron); prove one real run and one real restore.
2. Start the monitoring stack with a real webhook; prove one alert is delivered.
3. Configure a real S3-compatible offsite bucket, TLS endpoint, least-privilege credential and off-host encryption key; upload and fetch one run.
4. Provision the TLS certificate and verify HTTPS + `Secure` cookie through the real proxy.
5. Obtain a written risk acceptance for the two Spring criticals, or schedule Boot 4.
6. Fix the `backup-job.sh` ordering/status contract (or standardise on `run-scheduled-backup.sh`) and the `dr-drill.sh` summary `printf` bug.

**Before Public Production (P1):**

7. Execute the Spring Boot 4 / Spring Framework 7 migration and re-run the full suite.
8. Add CSP, EXIF re-encoding, catalog batching/caching, container hardening and digest pinning.
9. Add absolute session lifetime + logout family revocation; re-test the logout/refresh race.
10. Run a production-size restore timing to validate the 4h RTO; consider WAL/PITR to improve the 24h RPO.

---

## 11. Final verdict

**READY WITH LIMITATIONS.**

Specifically: **READY for Private Beta**, **NOT READY for Limited Production**, **NOT READY for Public Production**.

The security core is strong and the dependency position materially improved (7 → 2 critical, 7 → 0 high). The remaining two criticals are genuinely unfixable inside Spring 6.2.x and are documented as a Boot 4 migration blocker, not suppressed. Operational readiness is the limiting factor: the backup/DR logic passes local drills, but no timer, monitor or real offsite target is running, and two integration defects in the scheduled path must be fixed first.

---

## 12. Audit closure

- **Files changed by this audit:** only this report, `docs/audit/PHASE_C4_1_RELEASE_RECONCILIATION_REPORT.md`.
- **`git diff --check`:** clean (exit 0).
- **Nothing staged or committed.**
- **Tests were not run in parallel:** the only Gradle calls were read-only dependency-coordinate resolution; drills used one disposable PostgreSQL container at a time.

`git status --short` at close (protected parallel work preserved; `scripts/backup/*` modifications include the concurrent format-v2 work and C5.2 additions):

```
 M backend/build.gradle
 M docs/audit/PHASE_C3_AUTHENTICATION_E2E_REPORT.md
 M frontend/... (25 files)
 M scripts/backup/backup-all.sh
 M scripts/backup/backup-postgres.sh
 M scripts/backup/backup-uploads.sh
 M scripts/backup/lib.sh
 M scripts/backup/prune-backups.sh
?? .github/
?? backend/src/test/java/com/vetconnect/integration/RateLimitRegistrationRefreshIntegrationTest.java
?? docs/audit/PHASE_C4_FINAL_RELEASE_AUDIT.md
?? docs/audit/PHASE_C5_1_DEPENDENCY_REMEDIATION_REPORT.md
?? docs/audit/PHASE_C5_2_BACKUP_MONITORING_REPORT.md
?? docs/audit/PHASE_C4_1_RELEASE_RECONCILIATION_REPORT.md
?? docs/operations/DISASTER_RECOVERY.md
?? docs/operations/MONITORING_AND_ALERTING.md
?? infrastructure/monitoring/
?? infrastructure/systemd/
?? scripts/backup/check-backup-health.sh
?? scripts/backup/offsite.sh
?? scripts/backup/restore-drill.sh
?? scripts/backup/run-scheduled-backup.sh
?? scripts/backup/tests/
?? scripts/backup/verify-backup.sh
?? scripts/ops/
?? scripts/security/
```
