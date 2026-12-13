# Phase C4.3 — Backup Architecture Consolidation

- **Date:** 2026-12-13
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Scope:** consolidate two backup/DR implementations created by parallel work streams into one canonical production workflow.
- **Verdict:** **COMPLETE WITH LIMITATIONS**

Limitations: offsite storage and the real alert receiver still have no real credentials, and the production timer is not enabled on this host. The code and contracts are consolidated and tested.

---

## 1. Preflight state

| Check | Result |
|---|---|
| `git branch --show-current` | `main` |
| `git log -5 --oneline` | `9a80d99 c3 complated`, `a5d7e62 m6.5`, `1c30953 milestone 6.03`, `535d9bf auth page refactored`, `d8ed2c3 milestone m06.1` |
| `git status --short` | 33 modified files, 20 untracked entries (two C5.2 work streams, C4.1 audit, C5.1 security, frontend work) |

No commit, stage, reset, checkout, restore, stash or clean was used. No `.env` or secret was read, and no production database, storage or endpoint was contacted.

Before consolidation, two complete implementations existed side by side:

**Implementation A (C5.2 ops stream):** `scripts/ops/backup-job.sh`, `check-health.sh`, `offsite_backup.py`, `dr-drill.sh`, `install-schedulers.sh`, `scripts/ops/systemd/*`, `scripts/ops/tests/run-tests.sh`.

**Implementation B (backup stream):** `scripts/backup/run-scheduled-backup.sh`, `offsite.sh`, `check-backup-health.sh`, `restore-drill.sh`, `status.sh`, `scripts/backup/tests/run-tests.sh`, `infrastructure/systemd/*`, `infrastructure/monitoring/*`.

The baseline evidence (from the C5.2 report and the C4.1 reconciliation audit) was:

- Backup suite: **37/37 PASS**.
- Ops suite: **103/103 PASS**.
- DR drill: **35/35 PASS** (after the `printf` bug fix).
- Known conflicts: two lock file names, prune before offsite in one path, missing `--require-offsite` in one path, no status file in one path, non-interoperable offsite receipts, duplicate systemd units.

---

## 2. Comparison

| Criterion | A (ops stream) | B (backup stream) | Canonical decision |
|---|---|---|---|
| Backup correctness | same `backup-all.sh` core | same `backup-all.sh` core | shared core, unchanged |
| PostgreSQL / uploads consistency | `RUN_ID` binding on both component manifests, re-verification | same core | **A/B shared**, kept |
| Locking | `flock`, exit 75, parent/child aware | `flock`, exit 75, own file name | **one file `.backup.lock`, 75, `BACKUP_LOCK_HELD`** |
| Atomic status | status file via `status.sh` | `status.sh` | **one contract, `VERIFY_STATUS` added** |
| Offsite encryption | GPG, S3 transport, per-artifact | GPG/age, single encrypted tar, local/rclone | **B workflow + A S3 transport** |
| Remote checksum | download and compare per artifact | read back single object | both kept, one receipt |
| Receipt contract | `<run>/offsite.env`, `OBJECT_n_*` | `<run>/offsite.env`, `OFFSITE_OBJECT` | **contract v2: both key sets, `OBJECT_n_*` required** |
| Retention safety | min-keep, SUCCESS only, path guard | `--require-offsite`, receipt run-ID binding | **B checks + manifest timestamp age** |
| Restore safety | guards, single transaction | same core | unchanged |
| Monitoring | `check-health.sh`, `notify.sh`, metrics textfile | `check-backup-health.sh`, Prometheus stack | **A status reader + B metric reader on one file** |
| systemd | templates + configurable schedule + `systemd-analyze verify` | static units | **A installer**, B units removed |
| Test coverage | 103 checks, container-based | 37 checks, mostly dependency-free | **merged: 151 checks** |
| Operational simplicity | one job, env file | one job, env file | **one job (A), B becomes wrapper** |

Reasons for the choice:

1. `backup-job.sh` was already the safer path after the C4.1 fixes: offsite before prune, `--require-offsite`, status writes.
2. `offsite.sh` is the better workflow: encryption is mandatory, one atomic object, `fetch` for recovery, adapters without a cloud SDK.
3. `offsite_backup.py` is the better S3 transport: SigV4, TLS policy, retries, remote read-back — and it needs no rclone.
4. `install-schedulers.sh` is the better scheduler interface: schedule from configuration, unit validation, and no hand-edited copies.

---

## 3. Resulting canonical architecture

| Concern | Canonical artefact |
|---|---|
| Scheduler | `scripts/ops/systemd/*.template` rendered by `scripts/ops/install-schedulers.sh` |
| Backup entry point | `scripts/ops/backup-job.sh` |
| Lock | `<BACKUP_ROOT>/.backup.lock`, `flock -n`, exit **75**, `BACKUP_LOCK_HELD=1` for children |
| Status | `scripts/backup/status.sh` -> `<BACKUP_ROOT>/.last-backup.env` (atomic) |
| Offsite | `scripts/backup/offsite.sh` (adapters `local`, `rclone`, `s3`) |
| Receipt | `<run>/offsite.env`, contract v2, written only after remote verification |
| Retention | `scripts/backup/prune-backups.sh`, manifest-timestamp age, `--require-offsite` |
| Drill | `scripts/ops/dr-drill.sh` |
| Tests | `scripts/ops/tests/run-tests.sh` |
| Monitoring | `scripts/ops/check-health.sh` (+ optional `collect-metrics.sh` / Prometheus) |

Compatibility wrappers kept (all delegate, none contain logic):

| Wrapper | Delegates to |
|---|---|
| `scripts/backup/run-scheduled-backup.sh` | `scripts/ops/backup-job.sh` |
| `scripts/backup/restore-drill.sh` | `scripts/ops/dr-drill.sh` |
| `scripts/backup/tests/run-tests.sh` | `scripts/ops/tests/run-tests.sh` |

Wrapper guarantees: same lock, same status file, same receipt contract, same exit codes.

---

## 4. Contract details

### Lock

- Every entry point uses `<BACKUP_ROOT>/.backup.lock`.
- `backup-job.sh` takes it, then exports `BACKUP_LOCK_HELD=1`; `backup-all.sh`, `backup-postgres.sh` and `backup-uploads.sh` skip acquisition when that flag is set, so a run never deadlocks against its own parent.
- A manual `backup-all.sh` during a scheduled run is blocked by the same file.
- Busy lock: exit `75`, no status write, no false alert, no run directory.
- Stale lock: impossible in practice because `flock` releases on process exit; a leftover empty lock file is harmless.
- `vetconnect-backup.service` declares `SuccessExitStatus=75`.

### Status

Fields: `BACKUP_STATUS` (`RUNNING|SUCCESS|FAILED`), `BACKUP_TIMESTAMP`, `BACKUP_RUN_ID`, `BACKUP_RUN_DIR`, `OFFSITE_STATUS`, `VERIFY_STATUS`. Written to a temp file, `chmod 600`, renamed atomically. `RUNNING` is written before work, so a killed job cannot leave an old `SUCCESS` looking current. No secret is written.

### Offsite receipt

`<run>/offsite.env`, mode 600, written only after the uploaded object was read back with a matching SHA-256:

```
OFFSITE_STATUS=VERIFIED
OFFSITE_RECEIPT_VERSION=2
RUN_ID=<run>
OFFSITE_ADAPTER=local|rclone|s3
OFFSITE_TIMESTAMP=<UTC>
OBJECT_COUNT=1
OBJECT_1_NAME=<file>
OBJECT_1_KEY=<remote key>
OBJECT_1_SIZE=<bytes>
OBJECT_1_REMOTE_SHA256=<hash>
OBJECT_1_LOCAL_SHA256=<hash of plaintext>
OBJECT_1_ENCRYPTED=1
ENCRYPTION_MODE=gpg|age
```

`OFFSITE_OBJECT` and `OFFSITE_SHA256` remain for older readers. Retention accepts a receipt only when `OFFSITE_STATUS=VERIFIED` **and** `RUN_ID` equals the run's `BACKUP_ID`. Legacy `.offsite/<run>.env` receipts are not trusted.

### Retention

- Only `vetconnect-backup-*` with `BACKUP_STATUS=SUCCESS`.
- Age from `BACKUP_TIMESTAMP` (not directory mtime), so writing a receipt cannot extend life.
- Keeps the newest `MIN_VERIFIED_BACKUPS`; never deletes the only verified run.
- With `--require-offsite`, keeps any run without a verified, run-bound receipt.
- Path prefix validated before deletion.

---

## 5. Files changed

**Modified**

| File | Change |
|---|---|
| `scripts/backup/lib.sh` | kept lock/disk helpers (unchanged this phase) |
| `scripts/backup/backup-all.sh` | canonical lock, parent-aware acquisition |
| `scripts/backup/backup-postgres.sh`, `backup-uploads.sh` | canonical lock, no double-lock under a parent |
| `scripts/backup/prune-backups.sh` | age from manifest timestamp |
| `scripts/backup/status.sh` | added `VERIFY_STATUS` to the contract |
| `scripts/backup/offsite.sh` | `s3` adapter, contract v2 receipt, multi-object verify |
| `scripts/backup/check-backup-health.sh` | timestamp from status, fallback to mtime |
| `scripts/ops/backup-job.sh` | lock exit 75, `BACKUP_LOCK_HELD`, `VERIFY_STATUS`, offsite via `offsite.sh`, `MIN_FREE_MB` alias |
| `scripts/ops/offsite_backup.py` | `put|get|sha` transport commands; upload/verify/show marked deprecated |
| `scripts/ops/check-health.sh` | reads the canonical status file, timestamp-based age |
| `scripts/ops/collect-metrics.sh` | timestamp from status |
| `scripts/ops/systemd/vetconnect-backup.service.template` | `SuccessExitStatus=75` |
| `scripts/ops/tests/run-tests.sh` | consolidation tests (151 total) |
| `infrastructure/systemd/backup.env.example` | canonical variables and adapters |
| `docs/operations/BACKUP_AND_RESTORE.md` | lock, status, offsite, retention, scheduling |
| `docs/operations/DISASTER_RECOVERY.md` | offsite workflow, drill wrapper |
| `docs/operations/MONITORING_AND_ALERTING.md` | status contract, two readers, limitations |

**Replaced by compatibility wrappers** (content replaced, path kept)

- `scripts/backup/run-scheduled-backup.sh`
- `scripts/backup/restore-drill.sh`
- `scripts/backup/tests/run-tests.sh`

**Deleted**

- `infrastructure/systemd/vetconnect-backup.service`
- `infrastructure/systemd/vetconnect-backup.timer`

Deleted after checking every reference: the only references were the files themselves and one comment in `infrastructure/systemd/backup.env.example` (rewritten). The canonical installer renders units with the same names, so an operator who copied the old files gets the canonical definition instead. `backup.env.example` and `vetconnect-backup.logrotate` are kept.

**Kept unchanged:** `scripts/backup/restore-postgres.sh`, `restore-uploads.sh`, `verify-backup.sh`, `scripts/ops/notify.sh`, `scripts/ops/dr-drill.sh`, `infrastructure/monitoring/*` (optional stack), all frontend/backend files.

---

## 6. Test results (sequential)

| Suite | Command | Result |
|---|---|---|
| Canonical suite | `scripts/ops/tests/run-tests.sh` | **151/151 PASS** (exit 0) |
| Deprecated wrapper suite | `scripts/backup/tests/run-tests.sh` | **151/151 PASS** (delegates) |
| DR drill | `scripts/ops/dr-drill.sh` | **35/35 PASS**, backup 0.15 s, restore 0.10 s |
| Deprecated drill wrapper | `scripts/backup/restore-drill.sh --help` | delegates, exit 0 |
| `bash -n` all scripts | — | PASS |
| Python compile | — | PASS |
| `git diff --check` | — | PASS (exit 0) |

New coverage added in this phase (on top of the previous 37 + 103):

- deprecated entrypoint shares the canonical lock (exit 75), creates no run;
- deprecated entrypoint delegates and writes the canonical status;
- the status file contains `VERIFY_STATUS=VERIFIED`;
- `offsite.sh` local adapter: upload, verify, receipt `OBJECT_COUNT` / `OBJECT_1_REMOTE_SHA256` / `RUN_ID`;
- receipt from another run rejected by `offsite.sh verify`;
- `offsite.sh fetch` decrypts and restores content;
- `offsite.sh s3` adapter through the Python transport, one encrypted object;
- retention ignores a fresh mtime on an old backup;
- `--require-offsite` keeps an unverified run and prunes a verified expired one;
- a receipt from another run does not authorize deletion;
- monitoring accepts fresh `SUCCESS`, treats `RUNNING` as a warning, reports `FAILED` and `VERIFY_STATUS=FAILED` as CRITICAL;
- duplicate systemd unit absent; canonical unit has `SuccessExitStatus=75`;
- drill wrapper delegates.

Regression baseline comparison: previous 37 (backup) + 103 (ops) = 140 checks; canonical suite now runs 151 checks, and no previous assertion was removed or weakened. The 35-check drill is the same drill, still passing, with measured times recorded.

Test environment: one disposable `postgres:16-alpine` on `127.0.0.1:55440`, local HTTP and S3 stand-ins, temporary directories only. Containers and directories removed afterwards (verified: no leftover containers).

---

## 7. Lock collision evidence

| Scenario | Result |
|---|---|
| Timer job vs manual `backup-all.sh` | manual run blocked (same `.backup.lock`), exit 75 |
| Timer job vs deprecated wrapper | blocked, exit 75, no status write |
| Job vs its own child scripts | no deadlock (`BACKUP_LOCK_HELD=1`) |
| Two root directories | independent, by design |

---

## 8. Remaining risks

1. **Offsite not operational.** No real provider credentials; tested against local adapter and local S3 stand-in.
2. **Alert receiver not configured.** Webhook path tested with a mock only.
3. **Timer not enabled.** Units render and pass `systemd-analyze verify`; installation is an operator step.
4. **Optional Prometheus stack untested.** `infrastructure/monitoring/` is configured but was not started here.
5. **No PITR.** 24-hour RPO remains the floor.
6. **Restore timing is synthetic.** 0.15 s backup / 0.10 s restore on 8 tables, 17 rows, 4 files.
7. **Prometheus/Alertmanager alert rules reference `run-scheduled-backup.sh`.** That path still works (wrapper), but the operator should update the annotation to `backup-job.sh` when they next edit `infrastructure/monitoring/alerts.yml`.
8. **Two backup universes** (different `BACKUP_ROOT`) are independent; monitoring reads one.
9. **Wrapper scripts are technical debt.** They contain no logic and can be removed once references are updated.
10. Pre-existing C5.1 risk: 2 CRITICAL Spring WebMVC advisories (migration blocker), unrelated to this phase.

---

## 9. Operator actions

1. Choose the device/disk for backups and create `/etc/vetconnect/backup.env` from `infrastructure/systemd/backup.env.example` (mode 600).
2. Create the service account; it needs read on uploads and write on `BACKUP_ROOT` and its log.
3. `sudo scripts/ops/install-schedulers.sh --enable` (one scheduler only).
4. Run one job by hand; confirm `.last-backup.env` says `SUCCESS` with `VERIFY_STATUS=VERIFIED`.
5. Choose one offsite adapter (`local`, `rclone` or `s3`), set `OFFSITE_ENABLED=1`, run one upload and one `offsite.sh verify`.
6. Configure the alert webhook and prove one alert end to end.
7. Run `scripts/ops/dr-drill.sh` on the host and record the numbers.
8. Update the `run-scheduled-backup.sh` mention in `infrastructure/monitoring/alerts.yml` when editing that file.

---

## 10. Git state

- Branch `main`, HEAD `9a80d99`.
- Nothing staged, no commit created.
- `git diff --check` clean.
- All changes are working-tree changes, as in the previous phases.
