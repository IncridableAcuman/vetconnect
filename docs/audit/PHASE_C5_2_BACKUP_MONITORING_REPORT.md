# Phase C5.2 — Backup, Disaster Recovery and Monitoring Report

- **Date:** 2026-12-13
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Scope:** backup/restore hardening, scheduler, offsite adapter, disaster recovery drill, RPO/RTO, minimal monitoring, operations documentation.
- **Out of scope:** application code, database schema, Compose files, C5.1 dependency overrides and the OSV gate (all untouched).
- **Verdict:** **COMPLETE WITH LIMITATIONS** (offsite storage and the real alert receiver are READY FOR CONFIGURATION, not operational).

---

## 1. Initial state (preflight audit)

Recorded before any change:

| Check | Result |
|---|---|
| `git branch --show-current` | `main` |
| `git log -5 --oneline` | `9a80d99 c3 complated`, `a5d7e62 m6.5`, `1c30953 milestone 6.03`, `535d9bf auth page refactored`, `d8ed2c3 milestone m06.1` |
| `git status --short` | 27 modified files (25 under `frontend/**`, `backend/build.gradle`, `docs/audit/PHASE_C3_…`), untracked `.github/`, `scripts/ops/`, `scripts/security/`, `scripts/backup/verify-backup.sh`, `RateLimitRegistrationRefreshIntegrationTest.java`, two audit reports |

Existing backup assets studied before editing:

| File | State found |
|---|---|
| `scripts/backup/lib.sh` | logging, manifest read, checksum, path helpers; no lock, no disk check |
| `backup-postgres.sh` / `backup-uploads.sh` | `pg_dump -Fc` + `pg_restore --list` / `tar.gz` + listing; checksum sidecars; per-artifact manifest; client/server major-version check |
| `backup-all.sh` | one run directory, combined `manifest.env`, fail-closed status, re-verification |
| `restore-postgres.sh` | checksum gate, protected database/port refusal, `--confirm`, non-empty protection, `--single-transaction` |
| `restore-uploads.sh` | checksum gate, traversal/symlink rejection, refuses the original directory, per-file content verification |
| `prune-backups.sh` | dry-run, `MIN_VERIFIED_BACKUPS`, only `SUCCESS` runs, path-prefix guard |
| `verify-backup.sh` (untracked, from earlier work) | checksum + readability verification |
| `scripts/ops/notify.sh` (untracked, from earlier work) | local alert log + optional HTTPS webhook, always exits 0 |
| `docs/operations/BACKUP_AND_RESTORE.md` | runbook existed; stated no scheduler, no offsite, no lock |
| `docker-compose*.yml` | PostgreSQL internal-only in prod; healthchecks for postgres/backend/frontend/proxy |
| `.github/workflows/` | only `backend-security.yml` (C5.1) |

Tooling available: Docker 29.1.5, Compose v5.0.1, PostgreSQL 16 client binaries at `/usr/lib/postgresql/16/bin` (system default `pg_dump` is 18, which the scripts correctly refuse), `flock`, `jq`, `curl`, `gpg`, `python3`, systemd 255. No `aws`, `rclone`, `age` and no S3 credentials.

No `.env` or secret file was read. No `git reset`, `checkout`, `restore`, `stash` or `clean` was used. Nothing was staged or committed. The 27 pre-existing modifications and the untracked files listed above were preserved untouched.

---

## 2. Changes

### Modified

| File | Change |
|---|---|
| `scripts/backup/lib.sh` | `acquire_lock` (flock on fd 9, exit 75 when busy, auto-release), `require_free_space` (`df -Pk`, `MIN_FREE_DISK_MB`) |
| `scripts/backup/backup-postgres.sh` | lock + disk-space guard before writing; `BACKUP_FORMAT_VERSION=2` and `RUN_ID` in the artifact manifest |
| `scripts/backup/backup-uploads.sh` | same lock, disk guard and `RUN_ID` binding |
| `scripts/backup/backup-all.sh` | run lock on the backup directory, `--min-free-mb`, `RUN_ID` exported to both components, cross-run verification (`RUN_ID` and `VERIFIED` status of both component manifests), run-level manifest fields |
| `scripts/backup/verify-backup.sh` | `--help`; requires `RUN_ID`; validates the component manifests belong to the run; strict verification summary |
| `docs/operations/BACKUP_AND_RESTORE.md` | lock/disk/run-binding, `verify-backup.sh`, systemd scheduling, offsite section, updated limitations |

### Created

| File | Purpose |
|---|---|
| `scripts/ops/backup-job.sh` | scheduled entry point: backup -> verify -> retention -> optional offsite -> alert; exit 0/75/1 |
| `scripts/ops/check-health.sh` | 8 read-only checks, one alert per CRITICAL run |
| `scripts/ops/offsite_backup.py` | provider-neutral S3 adapter (stdlib SigV4), upload/verify/show, client-side GPG, retries, remote checksum |
| `scripts/ops/dr-drill.sh` | automated disaster recovery drill on a disposable container |
| `scripts/ops/install-schedulers.sh` | renders, verifies and optionally installs the timers |
| `scripts/ops/systemd/vetconnect-backup.{service,timer}.template` | daily backup units |
| `scripts/ops/systemd/vetconnect-monitor.{service,timer}.template` | 5-minute health units |
| `scripts/ops/tests/run-tests.sh` | 103-check offline test suite |
| `scripts/ops/tests/mock_s3.py`, `mock_http.py` | local S3 and HTTP/Webhook fixtures |
| `docs/operations/DISASTER_RECOVERY.md` | DR plan, RPO/RTO, recovery sequence, drill procedure |
| `docs/operations/MONITORING_AND_ALERTING.md` | checks, configuration, alert response |
| `docs/audit/PHASE_C5_2_BACKUP_MONITORING_REPORT.md` | this report |

No existing script was rewritten; changes are additions in the same style.

---

## 3. Test results

### Backup/restore/monitoring suite

`scripts/ops/tests/run-tests.sh` — one disposable `postgres:16-alpine` on `127.0.0.1:55440`, temp directories, local S3 stand-in.

```
RESULT: tests=103 passed=103 failed=0
```

Covered:

| Area | Checks |
|---|---|
| Static | `bash -n` on every script, Python compile, executable bits, `--help` for all entry points |
| Backup | run created, `SUCCESS` manifest, `BACKUP_FORMAT_VERSION=2`, `RUN_ID`, component list, 700/600 modes, SHA-256 match, `pg_restore --list`, `tar -tzf` |
| Lock | concurrent run exits 75 and creates no run directory; lock released afterwards |
| Disk | `MIN_FREE_DISK_MB=999999999` fails before creating anything |
| Failure path | unreachable database exits non-zero and writes `BACKUP_STATUS=FAILED` |
| Restore | 3 rows/3 labels restored; refuses protected name, port 5432, source database, missing `--confirm`, non-empty target |
| Corruption | modified dump fails `verify-backup.sh` and the restore; truncated dump fails even with a matching checksum; target stays empty |
| Uploads | 3 files, content and modes; refuses original directory, non-empty destination, archive without checksum; traversal archive rejected and wrote nothing |
| Retention | dry-run deletes nothing; expired verified run removed; `FAILED` run, newest verified run and an outside file preserved |
| Offsite | upload with retry after an injected HTTP 500, 7 objects, full verify, receipt mode 600, no credential in receipt or output, corruption detected, encrypted upload + decrypt verify, guards for plaintext/no-credentials/non-local endpoint/non-SUCCESS run |
| Monitoring | healthy backend exit 0; DOWN backend exit 1 with webhook + local log and no secret in the payload; missing container exit 1; stale backup exit 1; missing backup root exit 1; `notify.sh` exit 0 with an unreachable webhook |
| Scheduler | units render, `OnCalendar` from configuration, no placeholders, `Persistent=true`, env file wired, `systemd-analyze verify` passes |
| Job wrapper | end-to-end success, success line in the log, run directory reported, output passes `verify-backup.sh`; failing job exits non-zero and sends CRITICAL |
| Hygiene | `git diff --check` clean; no backup artifact tracked |

The suite does not weaken or remove any existing test. `git diff --check` was also run directly (clean).

### Backend regression suite

`./gradlew cleanTest test --max-workers=1 --no-daemon` (single process, no parallel Gradle or Testcontainers):

```
BUILD SUCCESSFUL in 3m 31s
tests=471 failures=0 errors=0 skipped=0 (68 suites)
```

No backend code changed; the suite was run to prove no regression from the repository changes. Frontend tests were not run: no frontend file was touched.

---

## 4. Disaster recovery drill

`scripts/ops/dr-drill.sh --report /tmp/c52-drill-report.env`

```
DRILL_CHECKS=35
DRILL_FAILURES=0
DRILL_BACKUP_SECONDS=0.40
DRILL_RESTORE_SECONDS=0.24
DRILL_RESULT=PASS
```

Environment: disposable `postgres:16-alpine`, container `vetconnect-c52-drill-<pid>`, `127.0.0.1:55433`, no project volume, no project database. Dataset: 8 tables, 17 rows (users 4, veterinarian_profiles 1, livestock_listings 3, livestock_listing_photos 2, pharmacy_branches 1, provider_applications 2, moderation_actions 2, databasechangelog 2) and 4 upload files with mixed modes (600/640) and fixed mtimes.

Verified:

| Check | Result |
|---|---|
| Backup run created, `SUCCESS`, 700/600 modes | PASS |
| `verify-backup.sh` accepts the run | PASS |
| PostgreSQL restore into a separate empty database | PASS |
| Table row counts identical to the source | PASS |
| Content hash (`md5(string_agg(...))`) identical for all 8 tables | PASS |
| Zero foreign-key orphans across 6 relationships | PASS |
| Liquibase `databasechangelog` rows and `md5sum` restored | PASS |
| Uploads: count, per-file SHA-256, modes 600/640, mtime | PASS |
| Source uploads tree unchanged before/after | PASS |
| Tampered checksum rejected by verify and by restore | PASS |
| Truncated dump with a matching checksum fails the restore and leaves the target at 0 tables | PASS |
| Protected database name, source database name, port 5432 refused | PASS |
| Path-traversal archive rejected, nothing written outside the destination | PASS |
| Restore refuses the original uploads directory | PASS |
| Container and temp directories removed afterwards | PASS |

### Measured restore time

| Operation | Dataset | Measured |
|---|---|---|
| Backup (dump + archive + verify) | 8 tables / 17 rows / 4 files | **0.40 s** |
| Restore into an empty database | same | **0.24 s** |

These numbers are small because the dataset is synthetic. They prove the procedure and the tooling, not production duration. Production restore time must be measured by the operator on a copy of the real dataset (`pg_restore` throughput is typically dominated by index rebuild and disk speed).

---

## 5. RPO / RTO

| Measure | Proposed | Basis |
|---|---|---|
| RPO | **24 hours** | Daily verified run; accepted loss for the MVP |
| RTO | **4 hours** | Provision host, restore DB and uploads, verify, switch traffic |
| Backup frequency | 1/day + manual before risky changes | systemd timer, `Persistent=true` |
| Local retention | 7 verified runs | `RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7` |
| Offsite retention | 30 days (provider rule, to configure) | slow-corruption recovery |
| Restore owner | on-call operator | single owner today |

To reach RPO under one hour, add WAL archiving/PITR; that is a separate project. The numbers above are targets, not measurements — only the drill timings in section 4 are measured.

---

## 6. Monitoring status

Implemented: `check-health.sh` with backend health, database `SELECT 1`, disk usage, newest verified backup age, uploads storage, container state/restarts, proxy `/healthz`, and 5xx/429 sampling; `notify.sh` as the configurable adapter (local log + optional webhook); systemd 5-minute timer. All checks are read-only and cannot stop the application.

Status: **READY FOR CONFIGURATION.** The scripts, units and tests are complete and the units pass `systemd-analyze verify`, but the timers are not enabled on this machine and no real alert receiver exists. The webhook path was tested against a local mock only; the payload carries severity/subject/message/host/time and no secrets or personal data (asserted in tests).

No Prometheus/Grafana/agents were added by this work: the project has a single Docker host, no owner for dashboards, and the existing `/actuator/health` plus Compose healthchecks already provide the needed signal. See section 8a: a parallel work stream did add such a stack in `infrastructure/monitoring/`, and it is not part of the verified path in this report.

---

## 7. Offsite backup status

Implemented: `offsite_backup.py` with path-style S3 SigV4 (stdlib only), TLS verification, retries/backoff, optional GPG AES-256 client-side encryption, upload-then-download checksum verification, and a receipt outside the backup run. Guard rails: no plaintext HTTP without an explicit override, no non-local endpoint without an explicit opt-in, refusal of non-`SUCCESS` runs, credentials never printed.

Status: **READY FOR CONFIGURATION.** No cloud credentials exist, no real provider was contacted, and the `minio/minio` image could not be pulled on this machine, so the adapter was tested against the repository's local S3 stand-in (`scripts/ops/tests/mock_s3.py`). It is not operational.

---

## 8. Remaining risks

1. **No PITR.** A 24-hour RPO is the floor; a database loss can lose up to a day of listings, users and photos.
2. **Offsite not operational.** Until credentials and a bucket exist, the local disk is a single point of failure (the original goal of C5.2's offsite part is only half met).
3. **Scheduler not enabled in production.** Timer installation and the service account are operator steps.
4. **Monitoring blind spots.** No metrics endpoint (health only), no external uptime probe, no log shipping, no alert de-duplication. A fully dead host sends no alert.
5. **Restore time not measured at production scale.** Drill timings are synthetic.
6. **Uploads volume discovery is manual.** `UPLOADS_DIR` must be set from the real Compose/volume configuration.
7. **Backups contain personal data** (phone numbers, moderation reasons); access control and deletion policy are still operator responsibilities.
8. **Retention is mtime-based** and deletes whole runs only.
9. **Load behaviour unmeasured.** Backup during heavy writes is believed safe (`pg_dump` snapshot) but not load-tested.
10. **Pre-existing repository risk (from C5.1, unchanged):** 2 CRITICAL Spring WebMVC advisories block Public Production; unrelated to this phase but still open.
11. **Duplicate C5.2 implementation** from a parallel work stream (section 8a): two schedulers with different locks, two offsite adapters and two unit sets. Only one of each may be installed; the repository needs a single owner before production.

---

## 8a. Parallel implementation discovered during the phase

While this phase was running, another work stream created an overlapping
implementation in the same working tree. It was **not modified or deleted** by
this work, and its behaviour was **not verified here**.

| Parallel path | This phase's path |
|---|---|
| `scripts/backup/run-scheduled-backup.sh` | `scripts/ops/backup-job.sh` |
| `scripts/backup/offsite.sh` (rclone/age, local adapter) | `scripts/ops/offsite_backup.py` (S3 SigV4, GPG) |
| `scripts/backup/check-backup-health.sh` | `scripts/ops/check-health.sh` |
| `scripts/backup/restore-drill.sh` | `scripts/ops/dr-drill.sh` |
| `scripts/backup/tests/run-tests.sh` | `scripts/ops/tests/run-tests.sh` |
| `infrastructure/systemd/vetconnect-backup.{service,timer}` | `scripts/ops/systemd/*.template` + `install-schedulers.sh` |
| `infrastructure/monitoring/` (Prometheus, Alertmanager, exporters) | none (minimal shell check) |
| `prune-backups.sh --require-offsite` (modification) | unchanged retention CLI |

Consequences to resolve before production:

1. **Two schedulers, two locks.** The two job wrappers use different lock files
   (`<BACKUP_ROOT>/.vetconnect-backup.lock` here, `<BACKUP_ROOT>/.backup.lock`
   in the parallel script), so they do not exclude each other. Install and
   enable exactly one scheduler.
2. **Same unit names.** `vetconnect-backup.service`/`.timer` exist in both
   `infrastructure/systemd/` and the rendered output of
   `install-schedulers.sh`. Only one definition can be active.
3. **Two offsite mechanisms.** Pick one adapter path and one credential set.
4. **Duplicated tests.** Both suites pass on their own; neither covers the
   other's scripts. Run one suite, or make one the owner and delete the other
   after review (outside this phase's constraints).

This overlap is a repository state fact, not a claim about the parallel code.
It is the main reason the verdict is COMPLETE WITH LIMITATIONS rather than
COMPLETE.

## 9. Operator actions required in production

0. Choose **one** scheduler and **one** offsite mechanism (section 8a). Installing
   both unit sets or both job wrappers would run competing backups.
1. Create `/etc/vetconnect/backup.env` (mode 600) with database, uploads and backup settings.
2. Create the `vetconnect` service account; grant write to `/var/backups/vetconnect` and read to the uploads path.
3. Install and enable the timers: `sudo scripts/ops/install-schedulers.sh --enable`.
4. Run one job by hand, confirm a `SUCCESS` manifest and a `verify-backup.sh` pass.
5. Run `scripts/ops/dr-drill.sh` on the host and record the timings.
6. Configure the alert receiver: `ALERT_WEBHOOK_URL` in `/etc/vetconnect/monitor.env`, then one manual `check-health.sh` and one induced failure.
7. Configure offsite: bucket, credentials, lifecycle rule (30 days), `OFFSITE_ALLOW_REMOTE=1`, `OFFSITE_ENABLED=1`; run one upload and `verify`.
8. Load `/etc/vetconnect/monitor.env` with `MONITOR_CONTAINERS` for the four production containers.
9. Decide whether to enable an nginx access log file for the 5xx/429 check; otherwise accept `SKIP`.

---

## 10. Changed files and git state

Created:

- `scripts/ops/backup-job.sh`
- `scripts/ops/check-health.sh`
- `scripts/ops/offsite_backup.py`
- `scripts/ops/dr-drill.sh`
- `scripts/ops/install-schedulers.sh`
- `scripts/ops/systemd/vetconnect-backup.service.template`
- `scripts/ops/systemd/vetconnect-backup.timer.template`
- `scripts/ops/systemd/vetconnect-monitor.service.template`
- `scripts/ops/systemd/vetconnect-monitor.timer.template`
- `scripts/ops/tests/run-tests.sh`
- `scripts/ops/tests/mock_s3.py`
- `scripts/ops/tests/mock_http.py`
- `docs/operations/DISASTER_RECOVERY.md`
- `docs/operations/MONITORING_AND_ALERTING.md`
- `docs/audit/PHASE_C5_2_BACKUP_MONITORING_REPORT.md`

Modified:

- `scripts/backup/lib.sh`
- `scripts/backup/backup-postgres.sh`
- `scripts/backup/backup-uploads.sh`
- `scripts/backup/backup-all.sh`
- `scripts/backup/verify-backup.sh`
- `docs/operations/BACKUP_AND_RESTORE.md`

Not touched: `backend/**`, `frontend/**`, `docker-compose*.yml`, `infrastructure/**`, `scripts/security/**`, `.github/**`, `.env`, `.env.example`, all other pre-existing modified and untracked files.

Observed but not modified: `scripts/backup/prune-backups.sh` gained a
`--require-offsite` option and several `scripts/backup/*` and
`infrastructure/*` files appeared while this phase ran (section 8a). The test
runs reported here were executed against that current tree, with the retention
CLI additions present and their default behaviour unchanged.

Git: no commit, no stage, no revert. All Phase C5.2 files are new/modified in the working tree only, as in the previous phases.

---

## 11. Acceptance criteria

| Criterion | Status |
|---|---|
| Backup and restore processes tested | PASS (103/103) |
| PostgreSQL and uploads restored | PASS (drill 35/35) |
| Checksum verification works | PASS (positive and negative) |
| Retention is safe | PASS (dry-run, min-keep, FAILED/outside preserved) |
| Parallel backup lock verified | PASS (exit 75, nothing created) |
| Scheduler passes a safe test | PASS (render + `systemd-analyze verify`; not enabled in production) |
| Disaster recovery drill performed | PASS (measured 0.40 s backup, 0.24 s restore) |
| Monitoring configuration verified | PASS (script + mock webhook + timer units); real receiver READY FOR CONFIGURATION |
| Documentation updated | PASS (3 runbooks + this report) |
| `git diff --check` | PASS (exit 0) |
| Offsite storage | IMPLEMENTED AND TESTED, **READY FOR CONFIGURATION** (no credentials) |

**Final verdict: COMPLETE WITH LIMITATIONS.**

Local backup, restore, retention, locking, scheduling and monitoring are implemented and tested. Offsite storage and the production alert receiver are not operational because no real credentials exist; the production timers are rendered and verified but not enabled.
