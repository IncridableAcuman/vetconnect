# VetConnect — Phase C4.2 Backup & DR Integration Fixes

- **Date:** 2026-12-13
- **Role:** Senior DevOps Engineer / SRE
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Mode:** integration fixes + regression tests. Nothing staged or committed.
- **Starting state:** `main`, HEAD `9a80d99`, pre-existing frontend/C5.1/C5.2 work preserved (no reset/checkout/stash/clean).

---

## 1. Defects and root causes

| # | Defect | Root cause |
|---|---|---|
| 1 | `dr-drill.sh` exited 1 after every check passed | Summary `printf` had 3 conversions (`%d %d %s`) but 5 arguments. `printf` reuses the format, so the run-id string was consumed by a `%d` and rejected as a number; `set -e` then aborted before the report was written. |
| 2 | `backup-job.sh` pruned before offsite upload | Retention block was placed before the offsite block and was called without `--require-offsite`. The systemd unit runs this script, so the scheduled path had the weaker guarantee. |
| 3 | Receipt contract mismatch | `offsite_backup.py` wrote `.offsite/<run_id>.env`, while `prune --require-offsite` and `verify-backup.sh` looked for `<run>/offsite.env`. The legacy receipt also had no `VERIFIED` marker. |
| 4 | Monitoring could report a false "backup missing" | `backup-job.sh` did not write `.last-backup.env`, which `collect-metrics.sh` reads. |

---

## 2. Fixes

### 2.1 DR drill summary

- The summary now has one conversion per argument (`checks=%d failures=%d backup_s=%s restore_s=%s run=%s`).
- The report is written only after the summary succeeds; `DRILL_RESULT` is `PASS` only when `DRILL_FAILURES=0`.
- The failure path still exits non-zero (`(( FAILURES == 0 )) || exit 1`).

### 2.2 Backup job execution order

`scripts/ops/backup-job.sh` now follows:

1. exclusive `flock` on `$BACKUP_ROOT/.backup.lock` (shared with `run-scheduled-backup.sh` and manual runs; skip exits **75** without a false alert or status write)
2. local PostgreSQL + uploads backup
3. local integrity/checksum verification
4. optional offsite upload
5. remote receipt/checksum verification (`offsite_backup.py verify`)
6. `OFFSITE_STATUS=VERIFIED`
7. **retention**, passing `--require-offsite` when offsite is enabled
8. status `SUCCESS` written atomically

If offsite upload or verification fails, the job dies before retention: the local run is kept, the status file records `FAILED` with `OFFSITE_STATUS=FAILED`, and a CRITICAL alert is sent.

### 2.3 Canonical offsite receipt

Canonical contract: **`<run>/offsite.env`**, written only after every object was uploaded and re-downloaded with a matching SHA-256.

```
OFFSITE_STATUS=VERIFIED
OFFSITE_RECEIPT_VERSION=2
RUN_ID=<run id>
BACKUP_ID=<run id>
...
```

- `offsite_backup.py upload` writes it; `verify` and `show` refuse it unless `OFFSITE_STATUS=VERIFIED` and `RUN_ID` matches the run.
- `offsite.sh` (rclone/local adapter) writes the same contract.
- `verify-backup.sh` checks any present receipt against the run's `RUN_ID`.
- `prune-backups.sh --require-offsite` keeps a run unless the receipt is `VERIFIED` **and** bound to that run.
- **Migration:** legacy `.offsite/<run>.env` receipts are deliberately **not trusted** (no verification marker). Re-run `offsite_backup.py upload <run>` to create a canonical receipt. `OFFSITE_RECEIPT_DIR` is deprecated and ignored.

### 2.4 Monitoring status contract

`scripts/backup/status.sh` is the single contract used by `backup-job.sh` and `run-scheduled-backup.sh`:

```
BACKUP_STATUS=RUNNING|SUCCESS|FAILED
BACKUP_TIMESTAMP=<UTC>
BACKUP_RUN_ID=<run>
BACKUP_RUN_DIR=<absolute path>
OFFSITE_STATUS=PENDING|VERIFIED|SKIPPED|FAILED
VERIFY_STATUS=PENDING|VERIFIED|FAILED
```

- Written with `mktemp` + `chmod 600` + `mv` (atomic).
- `RUNNING` is written before any work, so a killed process cannot leave the previous `SUCCESS` looking current.
- No credential, token or secret is written.

---

## 3. Regression tests

Added/extended cases (all in the existing suites):

| # | Required case | Where |
|---|---|---|
| 1 | DR drill PASS → exit 0 | executed drill (below) |
| 2 | DR drill failure → non-zero, no PASS report | occupied-port run (below) |
| 3 | Offsite success → receipt created | ops suite (canonical path, fields, mode) |
| 4 | Offsite failure → no receipt | ops suite |
| 5 | Valid receipt → retention proceeds | backup suite |
| 6 | Missing receipt → `--require-offsite` keeps run | backup suite |
| 7 | Wrong run ID receipt → rejected | backup + ops suites |
| 8 | Backup job success → `.last-backup.env` updated | ops suite |
| 9 | Backup job failure → status FAILED | ops suite |
| 10 | Parallel backup job → lock protects | ops suite |
| 11 | Retention never deletes the only unverified copy | backup suite |
| 12 | Monitoring reads the status correctly | ops suite |

### Results

| Suite | Before (C4.1 baseline) | After |
|---|---:|---:|
| `scripts/backup/tests/run-tests.sh` | 37 | **42 passed, 0 failed** |
| `scripts/ops/tests/run-tests.sh` | 103 | **121 passed, 0 failed** |
| **Total regression tests** | **140** | **163 passed, 0 failed** |

### DR drill exit code

| Case | Exit | Report |
|---|---|---|
| Full drill (`--port 55439 --report /tmp/c42-drill-final.env`) | **0** | `DRILL_CHECKS=35`, `DRILL_FAILURES=0`, `DRILL_RESULT=PASS` |
| Failure case (port already in use) | **125** (non-zero) | **No report written** (correct) |

Before the fix the full drill printed 35 PASS checks but exited **1** and wrote no report.

### Other checks

- `install-schedulers.sh --check --output-dir /tmp/c42-units` → units rendered, `systemd-analyze verify: OK`, nothing installed.
- `git diff --check` → clean.

---

## 4. Retention safety

- Pruning only considers `vetconnect-backup-*` directories whose `manifest.env` is `SUCCESS`.
- `MIN_VERIFIED_BACKUPS` newest runs are always kept; the only verified run is never deleted.
- With `--require-offsite`, a run needs a canonical `VERIFIED` receipt bound to its own run ID.
- A stale, copied, legacy or missing receipt keeps the run.
- Offsite failure in `backup-job.sh` aborts before pruning.

Residual: if retention itself fails, `backup-job.sh` logs a warning and keeps the backup as `SUCCESS`; disk growth must be monitored.

---

## 5. Monitoring status contract

- `collect-metrics.sh` maps `BACKUP_STATUS=SUCCESS` to `vetconnect_backup_last_status 1`; `RUNNING`, `FAILED` and missing map to `0`.
- `check-health.sh` independently finds the newest `SUCCESS` run and flags stale/missing backups.
- The status file never contains credentials.

---

## 6. Remaining risks

1. No systemd timer is installed on a host; operational scheduling is still **NOT VERIFIED**.
2. No real cloud offsite provider or webhook was used; only mock S3 / local tests.
3. Production-size RTO and the 24h RPO remain targets, not guarantees.
4. Two offsite implementations remain (`offsite.sh` for rclone/local, `offsite_backup.py` for S3); both now share the receipt contract, but this is duplicated surface.
5. Legacy `.offsite` receipts are intentionally rejected; old runs must be re-uploaded.
6. The tree is being edited concurrently; any later change to `scripts/backup/` requires a fresh regression run and drill.

---

## 7. Modified files

- `scripts/ops/dr-drill.sh` (summary/report fix; verified)
- `scripts/ops/backup-job.sh` (ordering, lock, status)
- `scripts/backup/offsite.sh` (receipt run binding)
- `scripts/ops/offsite_backup.py` (canonical receipt, verification)
- `scripts/backup/prune-backups.sh` (receipt validation)
- `scripts/backup/verify-backup.sh` (receipt validation)
- `scripts/backup/run-scheduled-backup.sh` (shared status contract)
- `scripts/backup/status.sh` (new shared contract)
- `scripts/backup/tests/run-tests.sh`, `scripts/ops/tests/run-tests.sh` (regression tests)
- `docs/operations/BACKUP_AND_RESTORE.md`, `docs/operations/DISASTER_RECOVERY.md`, `docs/operations/MONITORING_AND_ALERTING.md`
- `docs/audit/PHASE_C4_2_BACKUP_DR_INTEGRATION_FIXES.md` (this report)

Not touched: `frontend/**`, `backend/build.gradle`, C5.1 dependency overrides, OSV security gate, `.env`.

---

## 8. Final verdict

**COMPLETE WITH LIMITATIONS.**

All four integration defects are fixed and covered by regression tests; the DR drill now exits 0 with a PASS report and a real failure exits non-zero without a report. The limitation is environmental: no timer is installed, and no real cloud provider or webhook was used. Those must not be described as operational until observed on a host.
