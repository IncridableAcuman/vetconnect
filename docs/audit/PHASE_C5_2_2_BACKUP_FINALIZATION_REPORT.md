# VetConnect — Phase C5.2.2 Backup Architecture Consolidation Finalization

- **Date:** 2026-12-13
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `9a80d99`
- **Input audit:** `docs/audit/PHASE_C5_2_1_CONSOLIDATION_AUDIT.md` (Variant C hybrid)
- **Scope:** Finish the consolidation recommended in C5.2.1 §10. No new backup architecture was created, no scheduler was installed or enabled, no production data or `.env` was read, and nothing was staged, committed or pushed.
- **Verdict: COMPLETE WITH LIMITATIONS** (see §12).

**Evidence tags:** `[VERIFIED]` executed in this phase · `[STATIC]` proven by code/grep only · `[NOT VERIFIED]` no execution possible here.

---

## 1. Summary

The tree already implemented the C5.2.1 Option C hybrid (A orchestration + B creation core). C5.2.2 closed the four residual duplicates and the low/medium findings, keeping the same architecture:

| Concern | Canonical implementation (unchanged) |
|---|---|
| Backup entrypoint | `scripts/ops/backup-job.sh` |
| Creation core | `scripts/backup/{lib,status,backup-all,backup-postgres,backup-uploads,verify-backup,prune-backups}.sh` |
| Offsite workflow | `scripts/backup/offsite.sh` |
| S3 transport | `scripts/ops/offsite_backup.py` (`put`/`get`/`sha` only) |
| Scheduler | `scripts/ops/install-schedulers.sh` + `scripts/ops/systemd/` |
| DR drill | `scripts/ops/dr-drill.sh` |
| Retention | `scripts/backup/prune-backups.sh` |
| Status | `scripts/backup/status.sh` (single contract) |
| Test suite | `scripts/ops/tests/run-tests.sh` |

The deprecated wrappers (`run-scheduled-backup.sh`, `restore-drill.sh`,
`backup/tests/run-tests.sh`) are retained as pure delegation shims (see §9).

---

## 2. C5.2.1 §10 — seven-step result

| # | Step from C5.2.1 §10 | Result in C5.2.2 |
|---|---|---|
| 1 | Review-and-commit gate; record lock-history note | **Reviewed only, not committed** (committing is out of scope). The `.vetconnect-backup.lock` → `.backup.lock` upgrade note is now in `BACKUP_AND_RESTORE.md`. No reset/checkout/restore was used. |
| 2 | R-1: remove `upload/verify/show` from the Python module | **Done.** `offsite_backup.py` is transport-only (`put`/`get`/`sha`). Tests assert the commands are gone and that the S3 workflow still passes through `offsite.sh`. |
| 3 | R-3: remove (or propagate) `BACKUP_LOCK_FILE` | **Done by removal.** The three creation scripts use the fixed `<BACKUP_DIR>/.backup.lock`. A static grep test and a dynamic decoy-lock test both pass. |
| 4 | R-2/R-7: align RPO, fix annotation, document one alert path | **Done.** `MAX_BACKUP_AGE_HOURS` default is 24; `alerts.yml` points at `backup-job.sh`; the one-alert-path rule and the Prometheus overlay status are documented. |
| 5 | R-4/R-5/R-6/R-8 | **Done.** Retention honours `OFFSITE_ENABLED`; local/rclone uploads retry; `notify.sh` guards `jq` and never echoes the webhook URL; `collect-metrics.sh` parses instead of sourcing its state file. |
| 6 | Wrapper retirement after reference sweep | **Intentionally not removed.** See §9 (deviation, justified by the phase constraint to keep deprecated wrappers for backward compatibility). |
| 7 | Acceptance | **Done.** 161/161 suite assertions, 35/35 drill checks, `systemd-analyze verify` OK, `git diff --check` clean. |

---

## 3. Architecture before and after

**Before (C5.2.1 freeze):** one hybrid implementation with deprecated shims and four residual duplicates: a plaintext-capable deprecated offsite path, two alert-delivery paths, a 36 h vs 24 h RPO mismatch, and a splittable lock.

**After (C5.2.2):** the same canonical architecture, with the four residuals removed and the lower-severity findings closed. No new entrypoint, scheduler, receipt format or directory was introduced.

---

## 4. Plaintext offsite upload (R-1, High) — how it was closed

- The deprecated per-artifact `upload`, `verify` and `show` commands were **deleted** from `scripts/ops/offsite_backup.py`; only `put`, `get` and `sha` remain. The old `OFFSITE_ENCRYPT` option (default `0`) is gone with them, so there is no longer a code path that can upload an unencrypted object to S3.
- `scripts/backup/offsite.sh` remains the only workflow. It refuses `ENCRYPTION_MODE=none` (`die`) before any object is written, and still supports gpg (AES256 key file) and age.
- `offsite.sh upload` now also refuses a run whose manifest is not `BACKUP_STATUS=SUCCESS`, so a failed/partial run cannot produce a `VERIFIED` receipt.
- Local and rclone adapters share the same encryption step as S3; the S3 adapter only transports the already-encrypted tar.
- Backward compatibility: existing encrypted objects keep their format (`.tar.enc`, gpg/age). `offsite.sh fetch` still decrypts them, and `offsite.sh verify` still accepts receipts with `OBJECT_COUNT` or the legacy single-object keys. Legacy receipts are not trusted for retention unless `OFFSITE_STATUS=VERIFIED` and `RUN_ID` match.

Tests added/kept: `ENCRYPTION_MODE=none` refused with no object written; remote object contains no plaintext manifest; encrypted round-trip and `fetch`; corrupted remote object rejected; wrong-run receipt rejected; non-SUCCESS run refused with no receipt; the deprecated command is gone.

---

## 5. Lock contract (R-3, Medium)

- One path: `<BACKUP_DIR>/.backup.lock`, taken by `lib.sh:acquire_lock` (fd 9, `flock -n`, exit 75 on contention).
- `BACKUP_LOCK_FILE` was removed from `backup-all.sh`, `backup-postgres.sh` and `backup-uploads.sh`; `backup-job.sh` already used the fixed path.
- Children inherit `BACKUP_LOCK_HELD=1`, so the parent/child chain never self-deadlocks.
- A second process exits 75 without writing the status file and without a false failure alert.
- `flock` is kernel-held and released on process death, so a killed job cannot leave a stale lock. The informational pid file is not used for liveness.
- Proof: a static grep test (no override in non-test scripts) plus a dynamic test that sets a decoy `BACKUP_LOCK_FILE` while the canonical lock is held and still gets exit 75.

---

## 6. Alert contract (R-2/R-6)

- **Two mechanisms identified:** (a) `notify.sh` webhook used by the job/health/alerts scripts; (b) Prometheus → Alertmanager.
- **Decision:** one delivery path per deployment, documented in `MONITORING_AND_ALERTING.md`. The shell path is the supported default; the Prometheus stack is an optional, experimental overlay until an operator starts and validates it. This reduces duplicate alerts; full de-duplication is a receiver-side concern.
- `notify.sh` now builds its payload with `jq` when available, otherwise `python3`, otherwise skips the webhook with a warning. It always exits 0, so a notification failure can never turn a failed backup into SUCCESS.
- `curl` no longer uses `--show-error` and its stderr is suppressed, so a webhook URL (which can embed a token) is not echoed on failure.
- `alerts.yml` `BackupFailed` annotation now names `scripts/ops/backup-job.sh` instead of the deprecated wrapper.

---

## 7. RPO / RTO decision (R-7)

- **Canonical RPO: 24 hours.** It was already 24 h in `check-backup-health.sh`, `collect-metrics.sh`, `check-alerts.sh`, Prometheus rules and the DR docs; `check-health.sh` defaulted to 36 h and was changed to 24 h.
- **RPO vs. interval:** the backup interval is also 24 h; the monitor's 5-minute cadence and the 10-minute Prometheus `for:` are detection latency, not a second RPO. A scheduler jitter grace can be configured explicitly, but the target is 24 h.
- **PITR:** not implemented and not hidden. Without WAL archiving, actual loss can be up to one full backup interval.
- **RTO:** the 4-hour target is documented as a target, not a guarantee, and is explicitly not validated at production data size.

---

## 8. Lower-severity findings (R-4/R-5/R-8) and remaining notes

- **R-4 (retention policy):** `prune-backups.sh` now enables `--require-offsite` automatically when `OFFSITE_ENABLED=1`, even on a manual run, and prints a hint otherwise. A run without a matching VERIFIED receipt is never deleted.
- **R-5 (retry):** `offsite.sh` retries local/rclone uploads with bounded backoff (`OFFSITE_RETRIES`, default 3); the S3 transport already retried.
- **R-8 (metrics state):** `collect-metrics.sh` parses `KEY=value` numeric lines instead of `source`-ing the state file.
- **R-9/R-10:** the monitoring compose assumptions and the uncommitted parallel diff still require operator review; nothing was committed here.

---

## 9. Wrapper retirement decision (deviation from §10 step 6)

C5.2.1 §10 proposed deleting the three B wrappers after a reference sweep. This phase's instructions require deprecated wrappers to be kept **only** for backward compatibility and forbid deleting unnecessary files. A reference sweep still finds references in the docs and in the wrapper tests. The three wrappers are pure `exec` delegation with no independent backup, lock, status, retention or offsite logic:

- `scripts/backup/run-scheduled-backup.sh` → `scripts/ops/backup-job.sh`
- `scripts/backup/restore-drill.sh` → `scripts/ops/dr-drill.sh`
- `scripts/backup/tests/run-tests.sh` → `scripts/ops/tests/run-tests.sh`

They were therefore **kept**, and the tests prove they share the canonical lock, status and suite. If a future phase removes them, the docs and `infrastructure/systemd/vetconnect-backup.service` references must be updated first.

---

## 10. Test results

Executed sequentially, one PostgreSQL/Testcontainers workload at a time:

| Step | Result |
|---|---|
| Shell syntax (`bash -n` on all backup/ops/test scripts) | PASS |
| Python compile (`offsite_backup.py`, mocks) | PASS |
| `scripts/ops/tests/run-tests.sh` | **161/161 passed, 0 failed** (was 151; +10 new assertions, none removed or weakened) |
| `scripts/ops/dr-drill.sh` | **35 checks, 0 failures**, `DRILL_RESULT=PASS` (backup 0.15 s, restore 0.11 s) |
| Scheduler render + `systemd-analyze verify` | PASS (`install-schedulers.sh --check --output-dir /tmp/...`) |
| `git diff --check` | PASS |
| Container/temp cleanup | No leftover test/drill containers or suite directories |

The 161 assertions include the new: plaintext upload refusal, encrypted remote object, deprecated-command removal, decoy lock, policy-driven retention, and the 20 h/30 h RPO boundary.

---

## 11. Not verified / limitations

- **Real cloud providers:** the S3 path is tested only against the local mock S3; rclone and age are not exercised against real remotes/keys. gpg is exercised.
- **Real webhook:** `notify.sh` is tested against a local mock HTTP server, not a real Slack/Teams/PagerDuty endpoint.
- **Prometheus stack:** configs are reviewed but the stack has not been started on this host.
- **systemd:** units render and verify, but were not installed or enabled (deliberately).
- **Production scale:** RTO/RPO numbers are targets from a synthetic dataset, not production measurements.
- **PITR:** absent; sub-24 h RPO is not possible without WAL archiving.
- **Mock-only claims:** nothing here is declared production-ready; offsite and alerting remain **READY FOR CONFIGURATION**.

---

## 12. Verdict

**COMPLETE WITH LIMITATIONS.**

The consolidation is complete on the repository side: one lock, one offsite workflow with mandatory encryption, one alert path per deployment, one 24 h RPO, retention that follows the offsite policy, and a green 161-assertion suite plus a passing drill. The limitations are environmental: no real cloud/webhook credentials, no Prometheus or systemd deployment, and no production-scale RTO/RPO measurement.

---

## 13. Git state and changed files (this phase)

Branch `main`, HEAD `9a80d99`. Nothing staged, committed or pushed. No `reset`/`checkout`/`restore`/`stash`/`clean` was used.

Changed by C5.2.2:

- `scripts/ops/offsite_backup.py` (transport-only)
- `scripts/ops/notify.sh` (jq/python fallback, no URL echo)
- `scripts/ops/collect-metrics.sh` (parse, not source)
- `scripts/ops/check-health.sh` (24 h RPO default)
- `scripts/ops/tests/run-tests.sh` (reworked offsite coverage + new assertions)
- `scripts/backup/offsite.sh` (SUCCESS guard, retry)
- `scripts/backup/backup-all.sh`, `backup-postgres.sh`, `backup-uploads.sh` (fixed lock path)
- `scripts/backup/prune-backups.sh` (offsite policy)
- `infrastructure/monitoring/alerts.yml` (annotation)
- `docs/operations/BACKUP_AND_RESTORE.md`
- `docs/operations/MONITORING_AND_ALERTING.md`
- `docs/operations/DISASTER_RECOVERY.md`
- `docs/audit/PHASE_C5_2_2_BACKUP_FINALIZATION_REPORT.md` (this report)

Pre-existing working-tree changes (frontend, backend, other reports, `lib.sh`, etc.) were left untouched.
