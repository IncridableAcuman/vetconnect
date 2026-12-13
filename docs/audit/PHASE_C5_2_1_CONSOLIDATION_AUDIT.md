# VetConnect — Phase C5.2.1 Backup & Monitoring Consolidation Audit

- **Date:** 2026-12-13 (freeze ≈11:36 +05; see §2 for mid-audit parallel consolidation edits)
- **Repository:** `/home/izzatbek/Desktop/vetconnect`, branch `main`, HEAD `9a80d99` ("c3 complated")
- **Scope:** Audit and recommendation only. No production code, configuration, script or document was modified by C5.2.1; no scheduler/systemd unit was installed or enabled; no existing container was stopped; `.env`, secrets, credentials and production backup data were not read; no production database/storage was contacted. The only file created by this phase is this report.
- **Verdict: SAFE WITH LIMITATIONS** — finishing the consolidation in a follow-up phase is safe on today's unified contracts and a 151/151 test suite; four residual duplicates/footguns (§8) must be removed or pinned in that phase, and nothing here is operationally installed yet.

**Evidence tags:** `[VERIFIED]` code read and/or executed by C5.2.1 · `[REPORTED]` stated in C5.2/C4.x reports, not re-executed · `[NOT VERIFIED]` insufficient evidence. File references are `path:line` at freeze.

---

## 1. Executive Summary

Two parallel implementations were created on 2026-12-13: **Variant A** (`scripts/ops/**`, by the C5.2 agent) and **Variant B** (`scripts/backup/**` additions + `infrastructure/{systemd,monitoring}/**`, by an operations agent). As originally built they genuinely conflicted (C5.2 report §8a `[REPORTED]`, corroborated by C4.1's 10:53 snapshot `[VERIFIED]`): two schedulers with **different lock files**, **same systemd unit names**, two offsite mechanisms, duplicated drills/tests/health checks.

During C5.2.1 itself, a third parallel workstream ("Phase C4.3", file mtimes 11:04–11:11) **pre-executed most of the consolidation**: one canonical flock, A `backup-job.sh` orchestrating the B creation core, B entrypoints turned into deprecated wrappers delegating to A, one offsite workflow (B `offsite.sh`) with A `offsite_backup.py` demoted to S3 transport, shared status/receipt contracts, deletion of B's duplicate systemd units, and one test suite with an explicit "consolidation contracts" section. C5.2.1 independently re-read the resulting code and **re-executed the canonical suite: 151/151 PASS, 0 failures** `[VERIFIED]`.

The working tree at freeze is therefore no longer "two implementations" but **one hybrid implementation with deprecated shims and four residual duplicates**: (1) A's deprecated per-artifact offsite `upload/verify/show` commands remain callable and encrypt only optionally — a plaintext-offsite footgun; (2) two alert-delivery paths (direct webhook via `notify.sh` and Prometheus→Alertmanager) can double-alert; (3) the shell health check defaults to a 36 h backup-age threshold while the documented RPO everywhere else is 24 h; (4) `BACKUP_LOCK_FILE` can silently split the canonical lock if set inconsistently. The Prometheus stack and systemd installation remain unexecuted `[NOT VERIFIED]` operationally.

**Canonical decision (§9): Option C** — formalize the hybrid that already exists: A orchestration/scheduling/drill + B creation/restore/prune/offsite-workflow/status-contract + A Python as transport-only, with the residual duplicates removed in the next phase (§10). Neither pure Variant A nor pure Variant B describes the current tree or would be the right end state.

---

## 2. Repository Freeze State

### 2.1 Preflight (recorded before any audit action, ≈11:04 +05)

| Check | Result |
|---|---|
| Branch / HEAD | `main` @ `9a80d99 c3 complated` |
| `git diff --stat` | 33 files changed, 786 insertions(+), 234 deletions(-) |
| `git diff --check` | exit 0 (PASS) |
| Tracked-modified backup files | `scripts/backup/{backup-all,backup-postgres,backup-uploads,prune-backups,restore-postgres,restore-uploads,verify-backup}.sh`, `docs/operations/BACKUP_AND_RESTORE.md` (the tracked core) |
| Untracked (audit-relevant) | all of `scripts/ops/`, `scripts/backup/{offsite,run-scheduled-backup,check-backup-health,restore-drill,status,verify-backup…}.sh` additions (several), `scripts/backup/tests/`, `infrastructure/monitoring/**`, `infrastructure/systemd/**`, reports C4/C4.1/C5.1/C5.2, `.github/`, `scripts/security/` (55 status lines total) |

### 2.2 Mid-audit parallel changes (preserved; not authored or reviewed line-by-line by C5.2.1)

A parallel "C4.3" consolidation edited the tree between ≈11:04 and 11:11 while this audit ran (observed via mtime/size changes and a 20 s stability probe; stable from ≈11:13):

- `scripts/backup/run-scheduled-backup.sh` (126 → 29 lines), `restore-drill.sh`, `tests/run-tests.sh` rewritten as deprecated wrappers delegating to `scripts/ops/*`.
- `scripts/backup/{lib,backup-all,backup-postgres,backup-uploads,prune-backups,offsite,verify-backup,status,check-backup-health}.sh` and `scripts/ops/offsite_backup.py` contract-aligned (shared lock/receipt/status; encryption made mandatory in `offsite.sh:58-60`).
- **`infrastructure/systemd/vetconnect-backup.service` and `.timer` deleted** (directory mtime 11:07; they existed at C4.1's 10:53 snapshot and at C5.2.1 start, 11:04). `backup.env.example` rewritten to declare A canonical (11:11).
- `scripts/ops/tests/run-tests.sh` grew a "consolidation contracts" section (§615-776 at freeze).

Freeze pinning (sha256 not computed for all files; size+mtime at ≈11:36): `backup-job.sh` 7169 B (11:04), `offsite_backup.py` 22616 B (11:05), `offsite.sh` 8870 B (11:05), `backup-all.sh` 6045 B (11:04), `prune-backups.sh` 4201 B (11:06), `tests/run-tests.sh` 42562 B (11:10). §11 lists everything C5.2.1 did **not** change.

---

## 3. Inventory of Both Variants

### Variant A — `scripts/ops/` (all untracked, 2765 lines at start-of-audit count)

| File | Lines | Role |
|---|---|---|
| `backup-job.sh` | 202 | Scheduled orchestration: lock → `backup-all` → verify → optional offsite → prune → status → notify |
| `offsite_backup.py` | 512→568 | S3 SigV4 stdlib adapter; now transport (`put/get/sha`) + deprecated `upload/verify/show` |
| `check-health.sh` | 324→353 | Broad read-only health check (8 checks) → `notify.sh` |
| `collect-metrics.sh` | 145→152 | Prometheus textfile metrics from status file/disk/containers/nginx log |
| `check-alerts.sh` | 92 | Threshold evaluation over metrics → `notify.sh` |
| `notify.sh` | 48 | Log-file + optional webhook alerter; always-0 contract (see §8) |
| `dr-drill.sh` | 416 | Disposable-PG disaster-recovery drill (26+ checks incl. negatives) |
| `install-schedulers.sh` | 139 | Renders systemd templates; `systemd-analyze verify`; `--enable` root-gated |
| `systemd/*.template` | 4 files | `vetconnect-backup.{service,timer}`, `vetconnect-monitor.{service,timer}` templates |
| `tests/run-tests.sh` | 619→785 | Canonical suite (disposable PG16 + mock S3/HTTP) |
| `tests/mock_s3.py`, `mock_http.py` | 169+109 | Local stand-ins (SigV4-checking store; health/webhook fixture) |

### Variant B — `scripts/backup/` + `infrastructure/` (core tracked; additions untracked, 1658 + 349 lines)

| File | Lines | Role |
|---|---|---|
| `lib.sh` (tracked, modified) | 152 | Shared: flock (`acquire_lock`), manifest helpers, sha256, disk-space validation, defaults |
| `status.sh` | 40 | **Shared status contract** (`.last-backup.env`, atomic write) used by both variants |
| `backup-all.sh` (tracked, modified) | 175 | Run orchestration: RUN_ID, component binding+re-verification, aggregate manifest |
| `backup-postgres.sh` / `backup-uploads.sh` (tracked, modified) | 129 / 93 | Component backups (tmp+rename, checksum sidecars, VERIFIED manifests) |
| `verify-backup.sh` | 85 | Offline run verification (checksums, `pg_restore --list`, tar, RUN_ID/receipt binding) |
| `prune-backups.sh` (tracked, modified) | 120 | Retention: SUCCESS+manifest-ts+MIN_KEEP, `--require-offsite` receipt gate, dry-run |
| `offsite.sh` | 201 | **Single offsite workflow**: local/rclone/s3 adapters, mandatory encryption, receipt v2 |
| `run-scheduled-backup.sh` | 126→29 | Was scheduler; now deprecated wrapper → A `backup-job.sh` |
| `check-backup-health.sh` | 66 | RPO probe over the shared status file (24 h default) |
| `restore-drill.sh` | 99→24 | Was drill runner; now deprecated wrapper → A `dr-drill.sh` |
| `restore-postgres.sh` / `restore-uploads.sh` (tracked) | 135 / 124 | Guarded restores (protected DB/port, traversal rejection, `--confirm`) |
| `tests/run-tests.sh` | 34→24 | Was own suite; now wrapper → A suite |
| `infrastructure/systemd/vetconnect-backup.{service,timer}` | existed 10:38–11:07, **deleted mid-audit** | B's original units (only the timer was read before deletion `[VERIFIED-era]`; service `[NOT VERIFIED]`) |
| `infrastructure/systemd/backup.env.example`, `vetconnect-backup.logrotate` | 40 / 8 | Canonical-A-aligned env example; logrotate for backup/alert logs |
| `infrastructure/monitoring/` | 7 files | Prometheus + Alertmanager + node/postgres/blackbox exporters, 11 alert rules; consumes A `collect-metrics.sh` textfile |

Docs: `docs/operations/BACKUP_AND_RESTORE.md` (tracked, modified — now declares `backup-job.sh` canonical), `DISASTER_RECOVERY.md`, `MONITORING_AND_ALERTING.md`; reports `PHASE_C5_2_BACKUP_MONITORING_REPORT.md` (Variant A's own report incl. §8a duplicate disclosure) `[REPORTED]`.

---

## 4. Functional Comparison Matrix

Assessed at freeze (post-C4.3-merge tree), with original divergences noted. "Better" = stronger implementation *as it stands*.

| # | Criterion | Variant A | Variant B | Test evidence | Risk / better |
|---|---|---|---|---|---|
| 1 | Backup lock / parallel protection | `backup-job.sh:110` flock `<BACKUP_ROOT>/.backup.lock` via shared `lib.sh:100-123`; exit 75 | Creation scripts take same lock (`backup-all.sh:66`, `backup-postgres.sh:79`, `backup-uploads.sh:52`); `BACKUP_LOCK_HELD` inheritance | Suite: external-holder lock test, job lock test, wrapper lock test — PASS `[VERIFIED]` | Orig. A used `.vetconnect-backup.lock` (no mutual exclusion) `[REPORTED-C5.2§8a]`; now unified. Residual: `BACKUP_LOCK_FILE` override can split lock (§5). **Tie (unified)** |
| 2 | PostgreSQL integrity | Delegates to B | B: pg_dump custom-format, server/client **major-match gate** (`backup-postgres.sh:51-55`), tmp+`mv` atomicity, trap cleanup, checksum+sidecar+VERIFIED manifest; `verify-backup.sh:64` `pg_restore --list` | Suite backup+verify+corruption sections PASS | **B** (only implementation) |
| 3 | Uploads integrity | Delegates to B | B: archives source tree itself (not caller tar), log/temp/regex excludes, tar preserves modes/mtimes, checksum+manifest (`backup-uploads.sh:84-93`) | Suite uploads-restore PASS (bytes/modes/mtimes compared) | **B** |
| 4 | RUN_ID / manifest consistency | Job derives RUN_ID from run dir name (`backup-job.sh:153`) | B: single RUN_ID exported to components (`backup-all.sh:47,127`), re-verifies each component manifest RUN_ID + VERIFIED before SUCCESS (`:147-154`); receipts/prune/verify all RUN_ID-bound | Suite: manifest RUN_ID assertions; consolidation §4/§6 receipt-binding tests PASS | **B-core, A-consistent** |
| 5 | Checksum verification | Via B verify step in job (`backup-job.sh:157`) | B: SHA-256 artifacts+sidecars+manifests, re-verified offline (`verify-backup.sh:55-62`) | Suite tamper/truncation negatives PASS | **B** |
| 6 | Disk-space validation | Passes `MIN_FREE_DISK_MB` (alias `MIN_FREE_MB`) into `backup-all` | B `lib.sh:125-152` preflight before any work, floor enforced (`backup-all.sh:70,117`) | Suite disk-guard section PASS | **B (lib), A passes through** |
| 7 | Retention / verified-only deletion | Job prunes only after verify (+offsite verify); auto `--require-offsite` when offsite on (`backup-job.sh:178-190`); prune failure = WARNING, backups kept | B `prune-backups.sh`: only SUCCESS manifests, **manifest timestamp** (not mtime), newest MIN_KEEP always kept, `--require-offsite` needs in-run VERIFIED receipt with matching RUN_ID + OBJECT_COUNT≥1 (`:52-58`), dry-run, refuses `/` roots, locked | Suite retention + consolidation §5/§6 PASS (incl. wrong-run receipt refused) | **B algorithm, A wiring — combined strongest** |
| 8 | Offsite upload | Py transport `put/get/sha` (used by B for s3); deprecated per-artifact `upload` still callable | B `offsite.sh`: local/rsync, rclone, s3 adapters; one encrypted `vetconnect-backup-<id>.tar.enc` + `package.sha256`; `fetch` reverses with verification | Suite: A-py upload/verify vs mock S3 PASS; B local round-trip + s3 single-object PASS (consolidation §3/§4) | **B workflow**; A deprecated path = residual risk R-1 (§8) |
| 9 | Client-side encryption | Py: optional (`OFFSITE_ENCRYPT` default 0, `:117`) in deprecated path; transport itself encrypts nothing | B: **mandatory** — `ENCRYPTION_MODE=none` refused (`offsite.sh:58-60`); gpg AES256 key-file or age recipient; decrypt+compare after download | Suite encrypted upload/verify PASS (gpg); age branch `[NOT VERIFIED]` by execution | **B** |
| 10 | Remote checksum verification | Py `cmd_upload`: per-object GET+SHA compare (+decrypt-compare), `:400-414` | B: downloads `.sha256`, compares, then decrypts+compares plaintext SHA (`offsite.sh:157-179`); `verify` re-checks receipt OBJECT_*_REMOTE_SHA256 | Suite corrupted-remote-object negative PASS | **Tie** (B simpler: 1 object) |
| 11 | Retry / timeout | Py transport: 3 retries, exp. backoff ≤8 s, timeout 60 s, retries 5xx/429/network (`offsite_backup.py:267-288`) | B local/rclone: single attempt (no wrapper retry); s3 inherits py retries | Suite injected-HTTP-500 retry PASS (py path) | **A transport**; gap: local/rclone transient failure → job fails, next-day retry (R-5) |
| 12 | Restore safety | Drill exercises B restores | B: `--confirm` mandatory; refuses protected DB names (`vetconnect*`, `postgres`, `template*`), port 5432 default, source DB; refuses non-empty target; traversal/symlink/special-file rejection (`restore-*.sh` headers + drill negatives) | Suite restore + all negative tests PASS; failed restore leaves target empty PASS | **B** |
| 13 | DR drill | A `dr-drill.sh`: counts, per-table content hashes, FK orphans, Liquibase rows, modes/mtimes, source-unchanged, 8 negative tests (`:337-398`) | Wrapper delegates to A (`restore-drill.sh:16-24`) | Suite hygiene + drill-wrapper help PASS; full drill `[REPORTED-C5.2§4]` (not re-run in C5.2.1 — it starts its own container; suite covers same paths) | **A** |
| 14 | Monitoring / alert delivery | A: `check-health.sh` (8 checks), `collect-metrics.sh`, `check-alerts.sh`, `notify.sh` (log+webhook); systemd monitor timer 5 min | B infra: Prometheus/Alertmanager/exporters + 11 rules consuming A's textfile metrics | Suite monitoring section PASS (mock HTTP/containers/notify-unreachable/metrics/status contract); Prometheus stack: configs read, **never executed** `[NOT VERIFIED]` | **A (evidenced)**; B broader but unproven + dual-path duplication (R-2) |
| 15 | Secret leakage prevention | Py: never prints credentials/keys; non-local endpoint refused w/o opt-in; http refused w/o override (`:143-156`) | B: `umask 077`, chmod 600 artifacts/receipts/keys (mode-checked), receipts carry no key material; `notify` payload = severity/subject/message/host/time only | Suite secret-canary tests PASS (canary absent from output+receipt) | **Tie** (minor: `notify.sh:41` curl `--show-error` may echo webhook URL to stderr on failure — Low) |
| 16 | Failure handling / exit codes | Job trap: FAILED status + CRITICAL alert, never leaves stale SUCCESS (`backup-job.sh:87-105`); 75 = lock-skip (unit `SuccessExitStatus=75`) | `die()` propagation; wrappers preserve codes | Suite failure-path + lock-skip (75) PASS | **Tie** (unified convention) — except R-6 (`jq`) |
| 17 | systemd service/timer | A templates + `install-schedulers.sh` (render, `systemd-analyze verify`, root-gated `--enable`, hardening: `ProtectSystem`, `PrivateTmp`, `NoNewPrivileges`, `UMask=0077`) | B units **deleted mid-audit** (existed at start, same names — collision orig.) `[VERIFIED]`; `backup.env.example` + logrotate remain | Suite scheduler render+verify PASS; actual install/enable `[NOT VERIFIED]` (deliberately not done) | **A** (only surviving definition) |
| 18 | Docs / operator usability | A texts inside scripts; C5.2 report §8a discloses duplication honestly | `BACKUP_AND_RESTORE.md` updated to canonical A entrypoint (`:237-273`); `DISASTER_RECOVERY.md`/`MONITORING_AND_ALERTING.md` exist (skimmed only) | — | **Tie**, with stale ref: `alerts.yml` BackupFailed annotation still says rerun `run-scheduled-backup.sh` (R-7) |

---

## 5. Lock & systemd Conflict Analysis

**Lock — resolved at freeze, one residual config risk.** Every entry point now flocks the same file, `<BACKUP_ROOT>/.backup.lock`, through `lib.sh:acquire_lock` (fd 9, `flock -n`, exit 75 on contention) `[VERIFIED]`:
`scripts/ops/backup-job.sh:110`, `scripts/backup/backup-all.sh:66`, `backup-postgres.sh:79`, `backup-uploads.sh:52`. Children inherit via exported `BACKUP_LOCK_HELD=1` (`backup-job.sh:116`, `backup-all.sh:92`) so the chain never self-deadlocks; the deprecated wrapper delegates into the job and therefore shares the lock (suite consolidation §2 proves: wrapper exits 75 under an external holder, creates no run, and produces a canonical run unlocked `[VERIFIED-PASS]`).

- *Two schedulers at once:* second job skips with 75, systemd treats 75 as success, **no status-file write, no false alert** (`backup-job.sh:110-113`). Safe.
- *Stale lock:* impossible to go stale — `flock` is kernel-held and released on process death (incl. SIGKILL). The informational `.backup-run.pid` (`lib.sh:110-114`) may linger after a crash but nothing keys liveness off it. Safe.
- *Residual (R-3):* `BACKUP_LOCK_FILE` env override exists in the three B creation scripts (`backup-all.sh:66` etc.) but the A job hardcodes `.backup.lock` (`:110`). If an operator sets `BACKUP_LOCK_FILE` for manual B runs but not for the job (or vice versa), mutual exclusion silently splits. Default configurations are safe; the consolidation phase should drop the override or have the job honor/export it consistently.

**systemd — resolved at freeze by deletion; was a real collision.** Both variants originally defined `vetconnect-backup.service` + `.timer` (A via templates+installer, B as static units in `infrastructure/systemd/`) `[REPORTED-C5.2§8a + VERIFIED presence at 10:53/11:04]`. Installing both would have overwritten the same unit names with different ExecStart definitions — last-writer-wins, silently. At ≈11:07 the parallel C4.3 workstream deleted B's units; freeze state has exactly one definition set: A's templates rendered by `install-schedulers.sh` (backup daily 02:15 + 15 m jitter, `Persistent=true`; monitor every 5 min, `Persistent=false`) `[VERIFIED]`. `infrastructure/systemd/` retains only `backup.env.example` (rewritten to name A canonical) and the logrotate rule. Residual: any host that had installed B's units will get A's same-name units on next install — ExecStart moves from the old wrapper to `backup-job.sh` directly, same env file (`/etc/vetconnect/backup.env`), so the change is semantically continuous; still, the deletion was unreviewed parallel work and should be commit-reviewed (§10 step 1). No unit was installed or enabled by C5.2.1.

---

## 6. Retention & Offsite Safety

- **When `--require-offsite` applies:** automatically, and only, via the canonical job when `OFFSITE_ENABLED=1` (`backup-job.sh:182-184`). A manual `prune-backups.sh` run defaults to **off** — an operator footgun if offsite is policy-mandatory (R-4): manual pruning could delete expired local-only runs the job would have protected. The flag itself is sound: deletion requires an in-run `offsite.env` with `OFFSITE_STATUS=VERIFIED`, `RUN_ID` == run's `BACKUP_ID`, and `OBJECT_COUNT ≥ 1` (`prune-backups.sh:52-58`); the suite proves wrong-run receipts do **not** authorize deletion `[VERIFIED-PASS]`.
- **Offsite failure ⇒ local deletion?** No. The job dies at the offsite step before retention (`backup-job.sh:163-176` with `die`), or retention failure is downgraded to WARNING with backups kept (`:185-190`). B `offsite.sh upload` itself never deletes local files on any path.
- **Verified-only guarantee:** prune considers only `BACKUP_STATUS=SUCCESS` manifests; age comes from `BACKUP_TIMESTAMP` in the manifest (mtime-proof, suite consolidation §5); the newest `MIN_VERIFIED_BACKUPS` verified runs are kept regardless of age — note this also means with `--require-offsite` the floor-protected runs may lack receipts, which is the safe direction (kept, not deleted).
- **Conflicting retention rules between variants?** No longer: one prune implementation (B) driven by one caller (A job). Original A/B retention divergence reported in C5.2 §8a is superseded at freeze.

**Backup consistency (partial failure):** a run is SUCCESS only after both components report VERIFIED under the shared RUN_ID and the aggregate manifest checksums re-verify (`backup-all.sh:147-175`). Any partial failure leaves `FAILED` (or no) manifest → offsite refuses non-SUCCESS (`offsite.sh:96-97`; py `:360-361`), `verify-backup.sh` rejects, prune ignores non-SUCCESS, restores demand checksum+manifest. A wrong/incomplete backup cannot be restored through the canonical paths `[VERIFIED by code + suite negatives]`.

---

## 7. Test Evidence

**Canonical suite executed by C5.2.1:** `bash scripts/ops/tests/run-tests.sh` → **exit 0, 151 passed / 0 failed** `[VERIFIED]`. Pre-run safety inspection confirmed: disposable `postgres:16-alpine` container with unique name (`vetconnect-c52-tests-$$-$RANDOM`) on `127.0.0.1:${TEST_PGPORT:-55440}`, temp workdir, mock S3/HTTP on localhost, EXIT-trap cleanup removes only its own container/dir (verified afterward: no leftover test containers; existing containers untouched). Coverage includes: bash/python syntax + exec bits + `--help`; backup creation + manifest/RUN_ID/checksum/mode assertions; lock contention (external holder, job, wrapper); disk guard; failure path (no false SUCCESS); restore correctness; corruption/tamper negatives; uploads restore; retention incl. manifest-timestamp and `--require-offsite` receipt binding; offsite vs mock S3 (injected 500 retry, encrypted round-trip, wrong-run receipt, secret canary, non-SUCCESS refusal) and B `offsite.sh` local+S3 adapters (consolidation §3/§4); monitoring (mock health endpoints, container checks, notify-unreachable-still-0, metrics, shared status contract incl. FAILED-over-SUCCESS); scheduler render + `systemd-analyze verify`; job end-to-end (success, failure, lock-skip); drill/test wrapper delegation; `git diff --check` hygiene.

**Variant B runner:** `scripts/backup/tests/run-tests.sh` is now a 24-line wrapper that `exec`s the canonical suite `[VERIFIED source]`; C5.2.1 exercised it via `--help` (exit 0) rather than re-running the identical 151-test suite a second time — the suite's own §2/§8 tests cover wrapper lock-sharing, delegation output and status contracts. **No interference between suites is possible anymore; there is only one suite.** The two suites did not interfere during this audit (run sequentially, single disposable container).

**Not covered by execution anywhere:** real S3/rclone/age paths (mocks + gpg only), Prometheus/Alertmanager stack (configs inspected, never started), systemd install/enable (render+verify only), full `dr-drill.sh` execution in C5.2.1 (its paths are covered by the suite; the drill itself is `[REPORTED-C5.2§4]` from its own run), restore at production scale.

---

## 8. Findings (Critical / High / Medium / Low)

No **Critical** conflict remains at freeze. (The original different-lock and same-unit-name collisions were Critical-class *if both had been installed* — both are resolved in the current tree, §5.)

**High**
- **R-1 — Deprecated plaintext-capable offsite path remains live.** `offsite_backup.py upload/verify/show` (`:355-518`, self-labelled deprecated) uploads per-artifact and encrypts only when `OFFSITE_ENCRYPT=1` (default **0**, `:117`). An operator (or old automation) using it directly produces **unencrypted** offsite objects with a `VERIFIED` receipt that retention accepts. Fix in consolidation phase: delete these commands, keep transport `put/get/sha` only (which B's workflow always feeds encrypted payloads).

**Medium**
- **R-2 — Dual alert-delivery paths.** `notify.sh` webhook (job/health/alerts) and Prometheus→Alertmanager webhook can both fire for the same failure (different subjects, no dedup). Pick one per deployment and document it; stale annotation in `alerts.yml` (BackupFailed → "rerun `run-scheduled-backup.sh`") should name `backup-job.sh`.
- **R-3 — Lock split via `BACKUP_LOCK_FILE`.** B creation scripts honor the override; A job hardcodes the path (§5). Remove the override or propagate it from the job.
- **R-4 — Manual prune without `--require-offsite`.** Safe default via job, unsafe-by-omission manually (§6). Document loudly or make prune read a policy env (`OFFSITE_ENABLED`) itself.

**Low**
- **R-5 — No retry for local/rclone adapters** in B `offsite.sh` (single attempt; transient failure = failed job, next-day retry). Consider a small retry loop mirroring the py transport.
- **R-6 — `notify.sh` `jq` dependency** contradicts its "always exit 0" contract: with a webhook configured but no `jq`, `set -e` aborts non-zero at `:34-40`. Callers all use `|| true`, so impact is a lost alert, not a masked failure. Guard with `command -v jq` or python fallback.
- **R-7 — RPO threshold mismatch:** `check-health.sh` defaults `MAX_BACKUP_AGE_HOURS=36` (`:67`) vs 24 h in `check-backup-health.sh:16`, `collect-metrics.sh:33`, `check-alerts.sh:32`, Prometheus rules, and C5.2's RPO=24 h target. Align to 24 (or document grace explicitly).
- **R-8 — `collect-metrics.sh` sources its state file** (`:118` `source "$STATE_FILE"`): safe while the log dir is trusted; note for hardening (parse, don't source).
- **R-9 — Monitoring compose assumptions:** external network `vetconnect-prod_default`, `TEXTFILE_DIR`, exporter DSN must all exist or the stack fails to start (fail-visible, acceptable); stack itself `[NOT VERIFIED]` by execution.
- **R-10 — Process risk:** consolidation edits/deletions landed in the working tree mid-audit by parallel agents (11:04–11:11), including deletion of B's systemd units. They are coherent and test-backed, but they are **uncommitted and unreviewed**; the consolidation phase must review the full diff as one change set before committing (§10).

---

## 9. Canonical Architecture Decision

**Decision: Option C — formalize the hybrid that the tree already implements** (A orchestration + B components). Justification is evidence-based, not taste: the 151-test suite `[VERIFIED]` exercises exactly this composition (A job → B `backup-all` → B verify/offsite/prune; B restores inside A drill; A metrics feeding B Prometheus configs), the shared lock/status/receipt contracts are implemented consistently across both directories, and each side's unique strengths are load-bearing (B: component backup/restore/prune/offsite-workflow; A: job orchestration, drill, scheduler installer, health/metrics). Pure-A would discard the tracked, guarded restore/prune core; pure-B would discard the tested scheduler/drill/monitoring scripts. The C4.3 parallel work already chose this shape; C5.2.1 confirms it rather than inventing a third one.

Canonical assignments for the consolidation phase to ratify:

| Concern | Canonical |
|---|---|
| Backup entrypoint | `scripts/ops/backup-job.sh` (only scheduled entry; B `run-scheduled-backup.sh` wrapper retained until reference sweep, then removed) |
| Creation core | `scripts/backup/{lib,status,backup-all,backup-postgres,backup-uploads,verify-backup,prune-backups}.sh` |
| Lock | `lib.sh` flock on `<BACKUP_ROOT>/.backup.lock`, exit 75; remove `BACKUP_LOCK_FILE` override (R-3) |
| systemd | `scripts/ops/systemd/*.template` + `install-schedulers.sh` (single definition of `vetconnect-backup.*` + `vetconnect-monitor.*`); `infrastructure/systemd/{backup.env.example,vetconnect-backup.logrotate}` kept; B units stay deleted |
| Offsite | `scripts/backup/offsite.sh` single workflow (adapters local/rclone/s3; encryption mandatory); `scripts/ops/offsite_backup.py` reduced to transport `put/get/sha` (R-1) |
| Monitoring | Shell path canonical for MVP: `check-health.sh` + `collect-metrics.sh` + `check-alerts.sh` + `notify.sh` via monitor timer; Prometheus stack = optional overlay — a deployment enables **one** webhook path (R-2); RPO thresholds unified at 24 h (R-7) |
| DR | `scripts/ops/dr-drill.sh` single drill; B wrapper removed after sweep |
| Retention | `prune-backups.sh`; job passes `--require-offsite` iff offsite enabled (already); manual-run warning documented (R-4) |
| Tests | `scripts/ops/tests/run-tests.sh` single suite; B wrapper removed after sweep |

**Verdict: SAFE WITH LIMITATIONS.** Safe: contracts unified, no remaining Critical collision, 151/151 green, wrappers preserve old invocation paths during transition. Limitations: R-1…R-4 must be closed in the consolidation phase; Prometheus/systemd operations are unproven; the parallel C4.3 diff needs commit-level review (R-10).

---

## 10. Next Phase (Consolidation Implementation) — Exact Scope

**Phase C5.2.2 — consolidation implementation** (separate phase; not performed here):

1. **Review-and-commit gate:** review the entire uncommitted C4.3+C5.2 diff (incl. B unit deletions) as one change set; record the lock-history note (`.vetconnect-backup.lock` → `.backup.lock`) in `BACKUP_AND_RESTORE.md` so operators with old timers don't run two jobs.
2. **R-1:** delete `upload/verify/show` from `offsite_backup.py` (keep `put/get/sha`); update its docstring; suite: assert deprecated commands gone + B s3 workflow still green.
3. **R-3:** remove `BACKUP_LOCK_FILE` override (or export it from `backup-job.sh`); grep-proof single lock path.
4. **R-2/R-7:** align `MAX_BACKUP_AGE_HOURS` default to 24; fix `alerts.yml` annotation to `backup-job.sh`; document one-alert-path rule; decide Prometheus stack's status (supported overlay vs experimental) in `MONITORING_AND_ALERTING.md`.
5. **R-4/R-5/R-6/R-8:** prune reads `OFFSITE_ENABLED` policy (or loud doc warning + `--require-offsite` hint); retry loop for local/rclone uploads; `jq` guard in `notify.sh`; parse-don't-source in `collect-metrics.sh`.
6. **Wrapper retirement:** after a reference sweep (`grep -rn run-scheduled-backup|restore-drill|backup/tests docs scripts infrastructure`), remove the three B wrappers; keep one release-note redirect table in `BACKUP_AND_RESTORE.md`.
7. **Acceptance:** full suite green (≥151 tests incl. new R-1/R-3 assertions), `systemd-analyze verify` on rendered units, `git diff --check` clean, docs cross-references consistent. Explicitly **out of scope**: installing/enabling timers, real-provider offsite, Prometheus deployment (operator phase, cf. C4.1 P0 items).

---

## 11. Files Not Changed by C5.2.1

C5.2.1 changed **exactly one file**: `docs/audit/PHASE_C5_2_1_CONSOLIDATION_AUDIT.md` (this report). Everything else it touched was read-only inspection, plus executions with only ephemeral effects: canonical test suite (disposable container + `/tmp` workdir, both removed; log at `/tmp/c521-tests.log`, outside the repo) and `--help` invocations. Preserved untouched, including parallel work that landed mid-audit: all 25 frontend modifications, C3/C4/C4.1/C5.1/C5.2 reports, `.github/**`, `scripts/security/**`, `backend/build.gradle` (C5.1 overrides + bootRun default), `scripts/ops/**`, `scripts/backup/**`, `infrastructure/**`, `docs/operations/**`. No file was deleted, installed, enabled, staged or committed by this phase; no container was stopped (the suite removed only its own disposable container).

## 12. Git State at Completion

Branch `main`, HEAD `9a80d99`, `git diff --check` PASS (also asserted inside the suite). Working tree: 33 tracked files modified (25 frontend, C3 report, `backend/build.gradle`, 7 tracked `scripts/backup/*.sh`, `docs/operations/BACKUP_AND_RESTORE.md` — the exact set evolved under parallel work during the audit, §2.2); untracked: `.github/`, `scripts/security/`, `scripts/ops/`, `scripts/backup/` additions + `tests/`, `infrastructure/monitoring/`, `infrastructure/systemd/{backup.env.example,vetconnect-backup.logrotate}`, audit reports C4/C4.1/C5.1/C5.2 + this C5.2.1 report. Nothing staged, nothing committed by C5.2.1.

---

*Safety confirmation: production code, configurations, scripts and documents were not modified by C5.2.1; both implementations and all parallel work were preserved; no scheduler was installed or enabled; no `.env`/secret/credential/production backup data was read; no production database or storage was contacted; existing containers were not stopped.*
