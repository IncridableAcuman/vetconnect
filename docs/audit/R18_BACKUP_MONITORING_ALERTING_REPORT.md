# VetConnect — R18 Backup, Monitoring and Alerting Report

- **Date:** 2026-12-20
- **Repository:** `/home/izzatbek/Desktop/vetconnect`
- **Branch / HEAD:** `main` / `5fa30cb` ("livestock")
- **Scope:** backup strategy, offsite storage, encryption, restore verification, Prometheus/Grafana/Alertmanager configuration, automation, security audit, regression validation.
- **Final verdict:** **PASS WITH LIMITATIONS**
  - Local backup/restore/encryption/retention mechanisms: **PASS** (tested offline).
  - Offsite backup: **READY FOR CONFIGURATION** (tested against local S3 stand-in only, no real credentials, no real upload).
  - Monitoring configuration: **PASS** (configs validated); real monitoring stack runtime: **NOT VERIFIED** (not started on this host).
  - Real alert notification delivery: **NOT VERIFIED** (placeholder webhook, no receiver).

> R17 audit report does not exist in the repository. The latest audit report
> before this work is `R16_GITHUB_AUTHENTICATED_CI_VALIDATION_REPORT.md`. This
> is recorded as a limitation.

---

## 1. Executive Summary

- Existing Phase C4/C5.2 backup implementation is mature and was audited, not
  rewritten: unified `backup-all.sh` run directory with manifest, SHA-256
  checksums, `pg_restore --list` / `tar -tzf` verification, `flock` lock,
  disk-space guard, fail-closed status, safe retention, encrypted offsite
  workflow (`offsite.sh` with `local`/`rclone`/`s3` adapters), and a disposable
  PostgreSQL 16 restore drill (`dr-drill.sh`).
- R18 added the missing pieces:
  - `scripts/ops/restore-verify.sh` + weekly systemd timer to run the drill on
    a schedule and record `RESTORE_VERIFY_STATUS` for monitoring/alerting.
  - New metrics in `collect-metrics.sh`: `vetconnect_backup_offsite_status`,
    `vetconnect_backup_verify_status`, `vetconnect_restore_verify_status`,
    `vetconnect_restore_verify_age_seconds`,
    `vetconnect_restore_verify_max_age_seconds`.
  - Expanded `infrastructure/monitoring/alerts.yml` from 15 to **22 rules**
    (added BackupMissing, BackupUploadFailed, RestoreVerificationFailed,
    RestoreVerificationStale, HighResponseLatency, HighCpuUsage,
    HighMemoryUsage) with `runbook` references on every rule.
  - Five provisioned **Grafana dashboards** (JSON) and Grafana service +
    provisioning in the monitoring Compose stack.
  - Placeholder alert webhook URL example and updated env examples.
  - Test-suite additions (wrong encryption key rejection, offsite/verify/restore
    status metrics, restore-verify timer rendering).
  - Operations docs updated.
- Validation: **168/168** offline tests passed; restore drill **35 checks, 0
  failures**; `promtool` valid (22 rules); `amtool` valid; Compose config valid;
  all dashboard JSON valid; systemd units verified; `git diff --check` clean.
- Not changed: application code, existing `.env`, production server, git commit/
  push. Existing working-tree changes from earlier rounds were preserved.

---

## 2. Existing Infrastructure Audit

| Asset | State found | Assessment |
|---|---|---|
| `scripts/backup/backup-postgres.sh` | `pg_dump -Fc`, timestamped custom format, `pg_restore --list` verify, `.sha256` sidecar, `.manifest` with version/size/checksum/status, client/server major check, mode 600, atomic `.partial` | PASS |
| `scripts/backup/backup-uploads.sh` | tar.gz with modes/mtimes, verify listing, checksum, manifest | PASS |
| `scripts/backup/backup-all.sh` | One run dir, combined manifest, `RUN_ID` binding, fail-closed `FAILED` status, re-verification, canonical lock | PASS |
| `scripts/backup/verify-backup.sh` | Manifest status, checksums, sidecars, `pg_restore --list`, `tar -tzf`, offsite receipt binding | PASS |
| `scripts/backup/restore-postgres.sh` | Checksum gate, protected DB/port refusal, `--confirm`, non-empty protection, `--single-transaction`, version check | PASS |
| `scripts/backup/restore-uploads.sh` | Checksum gate, traversal/symlink rejection, refuses original dir, per-file content verification | PASS |
| `scripts/backup/prune-backups.sh` | Retention days, min-keep, only SUCCESS runs, manifest timestamp age, path guard, `--require-offsite` run-ID bound | PASS (daily only) |
| `scripts/backup/offsite.sh` + `scripts/ops/offsite_backup.py` | One workflow, 3 adapters, mandatory encryption (none refused), upload + read-back SHA-256, canonical receipt | PASS (mechanism) |
| `scripts/ops/backup-job.sh` | Lock -> backup -> verify -> offsite -> prune -> status -> alert, exit 0/75/1 | PASS |
| `scripts/backup/status.sh` | Atomic shared status file (BACKUP_STATUS, OFFSITE_STATUS, VERIFY_STATUS) | PASS |
| `scripts/ops/dr-drill.sh` | Disposable PostgreSQL 16 drill, synthetic data, negative tests | PASS |
| `scripts/ops/check-health.sh` + `notify.sh` | Default shell monitoring + alert adapter (log + optional webhook) | PASS |
| `scripts/ops/collect-metrics.sh` | Prometheus textfile metrics for backup/disk/uploads/db/backend/containers/nginx | PASS (extended in R18) |
| `infrastructure/monitoring/*` | Prometheus, Alertmanager, exporters, alerts (15 rules) | Audited; gaps closed in R18 |
| Grafana dashboards | **None found** (no Grafana service/dashboards) | Gap — added in R18 |
| `scripts/ops/install-schedulers.sh` | Backup + monitor timers only | Extended with weekly restore-verify timer |
| `.env` | Not read, not modified | OK |

R9–R17 reports: R9–R16 exist; **R17 report is missing** (limitation).

---

## 3. Backup Architecture

- **Daily full logical backup**: systemd timer `vetconnect-backup.timer`, default
  `*-*-* 02:15:00` with 15m random delay, `Persistent=true`; runs
  `scripts/ops/backup-job.sh`.
- **Format**: PostgreSQL custom format (`pg_dump -Fc`), timestamped
  `vetconnect-backup-<UTC>/database-<ts>-<label>.dump`, uploads `.tar.gz`.
- **Metadata**: `manifest.env` (`BACKUP_FORMAT_VERSION=2`, `RUN_ID`,
  `BACKUP_TIMESTAMP`, `BACKUP_STATUS`, DB name/host/port, sizes, SHA-256,
  components).
- **Checksum & completion**: SHA-256 in manifest + `.sha256` sidecars; dump
  verified with `pg_restore --list`; uploads with `tar -tzf`; run marked
  `SUCCESS` only after both pass.
- **Failure safety**: any component failure marks the run `FAILED`, exits
  non-zero, updates status file to `FAILED`, and sends a CRITICAL alert.
- **Concurrency**: single `flock` on `<BACKUP_ROOT>/.backup.lock`; overlap exits
  75 and creates nothing.
- **Permissions**: `umask 077`, run dir 700, artifacts/manifests 600 (asserted in
  tests).
- **Weekly restore verification**: `vetconnect-restore-verify.timer` (default
  Sunday 04:00) -> `scripts/ops/restore-verify.sh` -> `dr-drill.sh`.
- **Disk safety**: `MIN_FREE_DISK_MB` floor before a backup starts.

**Retention evaluation**: implemented policy is 7-day retention with
`MIN_VERIFIED_BACKUPS=7` (keeps the newest 7 verified runs; FAILED runs and
unverified runs are preserved). The proposed 4-week weekly tier is **not**
implemented; current retention keeps one week of daily runs. This is documented
as a limitation and an R19 item. Rationale for keeping 7 daily runs on a single
host: simple, bounded disk use, and with daily backup + offsite copy it matches
the 24h RPO. A 4-week weekly tier increases offline recovery depth and should be
added with an explicit weekly-keep option.

---

## 4. Offsite Storage

- Workflow: `scripts/backup/offsite.sh upload|verify|fetch` with adapters
  `local`, `rclone`, `s3` (S3-compatible: AWS, MinIO, Ceph, R2, B2).
- **Transport security**: HTTPS S3 SigV4 via Python stdlib; TLS verification on
  by default; plain `http` refused unless `OFFSITE_ALLOW_INSECURE=1`; non-local
  endpoints refused unless `OFFSITE_ALLOW_REMOTE=1`.
- **Encryption**: client-side GPG (AES-256) or age; `ENCRYPTION_MODE=none` is
  refused.
- **Upload verification**: object is re-read after upload and SHA-256 compared;
  receipt written only after match.
- **Receipt**: `<run>/offsite.env` mode 600, `OFFSITE_STATUS=VERIFIED`,
  `RUN_ID`, adapter, timestamp, object count and per-object SHA-256; retention
  binds the receipt to the run ID.
- **Retention**: local `--require-offsite` protects runs without a valid
  receipt; offsite lifecycle (30 days) is a provider-side operator step.
- **Credentials**: none exist in the repository; env example uses placeholders.
  Least-privilege bucket policy and credential rotation are operator tasks
  documented in `BACKUP_AND_RESTORE.md` section 10.

**Status**: **READY FOR CONFIGURATION**. The workflow was tested end-to-end
against the repository's local S3 stand-in in the offline suite (upload with
injected HTTP 500 retry, verify, tampered-object detection, fetch/decrypt,
wrong-key rejection, receipt run-ID binding). No real provider was contacted and
no real upload occurred.

---

## 5. Encryption

- Mandatory client-side encryption before offsite upload (`ENCRYPTION_MODE=gpg`
  default with `ENCRYPTION_KEY_FILE`, or `age` with recipient/identity).
- Key file is external to backups and outside Git (path under
  `/etc/vetconnect/...`, mode 600 in examples; `.gitignore` excludes env files).
- Restore path `offsite.sh fetch` decrypts; wrong key fails closed.
- **Evidence**: test `offsite fetch fails with the wrong encryption key` PASS;
  `offsite.sh refuses ENCRYPTION_MODE=none (no plaintext upload)` PASS; remote
  object contains no plaintext manifest PASS.
- Local backup artifacts themselves are not encrypted at rest (filesystem
  permissions only, mode 600/700). This is documented; disk encryption or
  encrypted local artifacts is an R19 recommendation.

---

## 6. Retention Policy

| Item | Value | Evidence |
|---|---|---|
| Retention days | 7 | `RETENTION_DAYS=7`, `prune-backups.sh` |
| Min verified runs kept | 7 | `MIN_VERIFIED_BACKUPS=7` |
| Weekly 4-week tier | Not implemented | Limitation / R19 item |
| Only SUCCESS eligible | Yes | tests: FAILED run preserved |
| Manifest-timestamp age | Yes | tests: fresh mtime does not keep old run |
| Offsite dependency | `--require-offsite` | tests: unverified run kept; receipt bound to RUN_ID |
| Path safety | Prefix guard | tests: file outside runs preserved |

---

## 7. Restore Verification

Disposable, synthetic, isolated drill on `127.0.0.1` (no production DB or
volumes). `scripts/ops/restore-verify.sh` was added to run the drill on a
schedule and record status.

**Latest measured run (R18):**

```
RESTORE_VERIFY_STATUS=SUCCESS
RESTORE_VERIFY_CHECKS=35
RESTORE_VERIFY_FAILURES=0
DRILL_RESULT=PASS
DRILL_BACKUP_SECONDS=0.16
DRILL_RESTORE_SECONDS=0.11
```

**Verified checks** (from `dr-drill.sh`): backup run created with 700/600
permissions; manifest SUCCESS; `verify-backup.sh` accepts; PostgreSQL restore
into separate empty DB; row counts and per-table content hashes match; zero
foreign-key orphans; Liquibase `databasechangelog` restored; uploads count/
content/modes/mtimes match and source unchanged; tampered/truncated dumps
rejected and failed restore leaves target empty; protected DB/port/source
refused; path-traversal archive rejected; original uploads dir refused. Container
and temp dirs removed afterwards.

**Frequency**: weekly timer (`vetconnect-restore-verify.timer`, default Sunday
04:00 with 20m random delay). Wrapper updates `.last-restore-verify.env` and
alerts CRITICAL on failure.

---

## 8. RPO / RTO

| Measure | Value | Basis |
|---|---|---|
| RPO (data loss) | **24 hours** (target) | One verified daily backup; no PITR/WAL archiving |
| RTO (service back) | **4 hours** (target) | Provision host, restore DB + uploads, verify, switch traffic |
| Backup frequency | 1/day + manual before risky changes | systemd timer |
| Restore verification frequency | Weekly | restore-verify timer |
| Retention (local) | 7 verified daily runs | `RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7` |
| Offsite retention | 30 days (provider rule, to configure) | documented target |
| Recovery dependencies | host + Docker + PostgreSQL 16 client tools + `backup.env` + (if offsite) bucket credentials + encryption key | runbook |

**Not measured at production scale.** The 0.16s/0.11s readings are for the
synthetic 8-table/17-row drill dataset and prove the procedure, not production
duration. RPO/RTO remain targets, not guaranteed measurements.

---

## 9. Prometheus Monitoring

- `infrastructure/monitoring/prometheus.yml` scrapes: Prometheus itself,
  node-exporter, postgres-exporter, and blackbox probes for backend
  `/actuator/health`, frontend, proxy `/healthz`.
- `collect-metrics.sh` textfile metrics (consumed via node-exporter):
  backup status/age/timestamps/RPO, offsite status, verify status, restore
  verification status/age/max-age, disk usage, uploads availability, DB
  connectivity, backend health, container restarts/health, nginx-derived 5xx/429/
  auth-failure counters, explicit availability flags where metrics are absent.
- **Validated**: `promtool check config` PASS, 1 rule file, 22 rules.
- **Gap (honest)**: backend exposes `/actuator/health` only. JVM heap, JVM
  threads, per-request HTTP rate and response latency metrics are **not
  exposed** and are not claimed. High response latency alert uses blackbox
  `probe_duration_seconds` (health-probe latency). Adding
  `micrometer-registry-prometheus` is an R19 recommendation.

---

## 10. Grafana Dashboards

Added JSON dashboards (provisioned, no secrets, version-control friendly, all
using existing metrics/datasource `vetconnect-prometheus`):

| File | Dashboard | Key metrics |
|---|---|---|
| `vetconnect-application-overview.json` | VetConnect Application Overview | backend health, probe success/latency, 5xx/429/auth rates, container health |
| `vetconnect-postgresql-health.json` | PostgreSQL Health | `pg_up`, DB connectivity, connections, max_connections, DB size |
| `vetconnect-docker-infrastructure.json` | Docker Infrastructure | scrape up, container restarts/health, disk usage, uploads availability |
| `vetconnect-backup-status.json` | Backup Status | backup status/age vs RPO, offsite status, verify status, restore verify status/age |
| `vetconnect-resource-utilization.json` | Resource Utilization | CPU, memory, load, disk usage, filesystem available |

Provisioning: `grafana/provisioning/datasources/prometheus.yml` and
`grafana/provisioning/dashboards/dashboards.yml`. Grafana service added to
`infrastructure/monitoring/docker-compose.monitoring.yml` with no published host
port, sign-up/anonymous disabled, admin password required from env.

**Validated**: all 5 JSON files parse as valid JSON; Compose config parses.
**NOT VERIFIED**: dashboards were not rendered in a running Grafana instance
(monitoring stack not started on this host). Grafana image is pinned by release
tag `11.4.0`, not by digest — record a verified digest before production.

---

## 11. Alertmanager Rules

`alerts.yml`: 22 rules, each with `severity` (critical/warning), meaningful
labels, actionable description/operator_action, and `runbook` reference.

| Requirement | Rule | Severity | for |
|---|---|---|---|
| Backend down | BackendDown | critical | 2m |
| PostgreSQL down | DatabaseDown | critical | 2m |
| High HTTP 5xx | High5xxRate | critical | 10m |
| High response latency | HighResponseLatency (probe latency, documented) | warning | 10m |
| High CPU | HighCpuUsage | warning | 10m |
| High memory | HighMemoryUsage | warning | 10m |
| Disk almost full | DiskWarning / DiskCritical | warning / critical | 15m / 5m |
| Container restart | ContainerRestarted / ContainerUnhealthy | warning / critical | - / 5m |
| Backup failed | BackupFailed | critical | 5m |
| Backup missing | BackupMissing / BackupMetricsMissing | critical / warning | 10m / 15m |
| Backup older than RPO | BackupOlderThanRPO | critical | 10m |
| Backup upload failed | BackupUploadFailed | critical | 5m |
| Restore verification failed | RestoreVerificationFailed | critical | 5m |
| Restore verification stale | RestoreVerificationStale | warning | 30m |
| Other | FrontendDown, ProxyDown, High429Rate, AuthFailureSpike, UploadsUnavailable | mixed | - |

- **Validated**: `promtool check config` -> 22 rules found, syntax SUCCESS;
  `amtool check-config` -> SUCCESS (1 receiver).
- **Receiver**: `alertmanager.yml` uses runtime-mounted `url_file`
  (`/etc/alertmanager/webhook_url`). Placeholder example added at
  `infrastructure/monitoring/alert-webhook-url.example`. No real receiver is
  configured and **no notification delivery is claimed**.

---

## 12. Security Audit

| Check | Result | Evidence |
|---|---|---|
| Backup permissions | PASS | mode 700 dir / 600 artifacts/manifests, `umask 077`, asserted in tests |
| Encryption | PASS | mandatory GPG/age before offsite upload; `none` refused; wrong key fails |
| Secret exposure | PASS | no secrets in manifests/receipts/logs; test canary not leaked; `.env` untouched; key path outside Git |
| Offsite credential scope | READY FOR CONFIGURATION | no credentials exist; least-privilege/rotation documented for operator |
| Network isolation | PASS | monitoring services `expose` only on internal network; no published host ports |
| Monitoring endpoint exposure | PASS | Prometheus/Alertmanager/exporters/Grafana not published to host/internet |
| Grafana authentication | PASS (config) | sign-up and anonymous disabled; admin password required from env |
| Prometheus access restrictions | PASS | internal network only; retention 15d |
| Alertmanager access restrictions | PASS | internal network only; webhook URL from mounted secret file |
| Backup deletion protection | PASS | only SUCCESS runs, min-keep, path guard, `--require-offsite` run-ID bound; FAILED/unverified preserved |
| CI/monitoring logs | PASS | no credentials printed; `notify.sh` payload contains severity/subject/message/host/time only |

---

## 13. Regression Results

Executed sequentially in the working environment; no production data/volumes
touched.

| Check | Result | Evidence |
|---|---|---|
| Shell syntax (`bash -n`) for changed/new scripts | PASS | restore-verify, install-schedulers, collect-metrics, test suite |
| Backup script syntax (full suite static check) | PASS | 168/168 suite includes all scripts |
| Backup creation + manifest + permissions | PASS | suite |
| Checksum validation + corruption handling | PASS | suite (tampered/truncated) |
| Encryption/decryption + wrong-key rejection | PASS | suite (incl. new wrong-key test) |
| Restore verification | PASS | drill 35 checks, 0 failures (0.16s backup / 0.11s restore, synthetic) |
| Retention cleanup | PASS | suite (dry-run, min-keep, require-offsite, run-ID binding) |
| Prometheus config + alert rules | PASS | `promtool check config`: 22 rules, SUCCESS |
| Alertmanager config | PASS | `amtool check-config`: SUCCESS |
| Grafana JSON validation | PASS | Python `json.load` on 5 dashboards |
| Monitoring Compose validation | PASS | `docker compose config` with test env |
| Scheduler units render + `systemd-analyze verify` | PASS | 6 units incl. weekly restore-verify |
| `git diff --check` | PASS | exit 0 (also checked in suite) |
| Offline ops test suite | PASS | `RESULT: tests=168 passed=168 failed=0` |
| Monitoring containers running/healthy | **NOT VERIFIED** | monitoring stack not started on this host |
| Real alert notification delivery | **NOT VERIFIED** | placeholder receiver only |
| `git diff --check` repository hygiene | PASS | exit 0 |

---

## 14. Known Limitations

1. **R17 audit report is missing**; latest is R16.
2. **Backend metrics gap**: only `/actuator/health` is exposed; no JVM
   heap/threads, no per-request HTTP rate/latency counters. HighResponseLatency
   uses blackbox health-probe latency.
3. **Offsite not operational**: no real bucket/credentials; tested only against
   local S3 stand-in. Local backup is still a single-host copy until configured.
4. **No PITR/WAL archiving**: RPO floor is one backup interval (24h).
5. **RTO/RPO not measured at production scale**; drill timings are synthetic.
6. **Monitoring stack not started/validated at runtime** on this host; Grafana
   dashboards not rendered in a live Grafana.
7. **Grafana image not digest-pinned** (release tag only; no network to verify
   digest here). Pin a verified digest before production.
8. **No real alert receiver**; notification delivery unverified.
9. **Weekly 4-week retention tier not implemented**; local retention is 7 daily
   verified runs.
10. **Local backup artifacts not encrypted at rest** (mode 600 only).
11. **Timers not installed on production**; no production server was touched.
12. **No log aggregation/tracing/external uptime check**; a fully dead host
    sends no alert.

---

## 15. User Actions Required

1. **Production host**: create `/etc/vetconnect/backup.env` (mode 600), service
   account, backup directory permissions.
2. **Install timers** (with permission): `sudo scripts/ops/install-schedulers.sh
   --enable` (backup daily, monitor every 5m, restore-verify weekly). Verify with
   `systemctl list-timers 'vetconnect-*'`.
3. **Run one real backup** via `scripts/ops/backup-job.sh` and confirm SUCCESS +
   `verify-backup.sh`. Run one `restore-verify.sh` and record timings.
4. **Offsite**: create an S3-compatible bucket (or rclone remote), least-
   privilege credentials, lifecycle rule (30 days), set `OFFSITE_ENABLED=1`,
   adapter/endpoint/bucket/credentials and `OFFSITE_ALLOW_REMOTE=1` in
   `/etc/vetconnect/backup.env`.
5. **Encryption key**: create a GPG passphrase file (mode 600) or age recipient
   at `/etc/vetconnect/backup-encryption.key` (or identity) and store a copy in
   a separate safe location; never commit it.
6. **Alert receiver**: create `/etc/vetconnect/alert-webhook-url` (mode 600)
   with a real receiver URL (Slack/Teams/PagerDuty/relay), and/or set
   `ALERT_WEBHOOK_URL` in `/etc/vetconnect/monitor.env` for the shell path.
7. **Monitoring stack**: install `/etc/vetconnect/monitoring.env` (mode 600)
   with `POSTGRES_EXPORTER_DSN` (least-privilege exporter user),
   `ALERT_WEBHOOK_FILE`, `TEXTFILE_DIR`, `GRAFANA_ADMIN_PASSWORD`; start with
   `docker compose -f infrastructure/monitoring/docker-compose.monitoring.yml
   --env-file /etc/vetconnect/monitoring.env up -d`. Access Grafana via SSH
   tunnel, not by publishing ports.
8. **Install textfile collector**: schedule `scripts/ops/collect-metrics.sh
   --output $TEXTFILE_DIR/vetconnect.prom` (cron/systemd) and set its
   environment (`BACKUP_ROOT`, `UPLOADS_HOST_DIR`, `DISK_MOUNTS`,
   `DOCKER_CONTAINERS`, `NGINX_ACCESS_LOG`, `PGHOST`/`PGUSER` as appropriate).
9. **Pin Grafana image digest** after verifying it in a trusted environment.
10. **Decide retention**: keep 7 daily or approve implementation of a 4-week
    weekly tier.
11. **Provide missing R17 report** or confirm it is intentionally skipped.

---

## 16. R19 Recommendations

1. Add `micrometer-registry-prometheus` to the backend and expose
   `/actuator/prometheus` on the internal network only (protected by network
   policy/auth); add JVM heap/threads, HTTP request rate/error/latency metrics
   and dashboards/alerts.
2. Implement the 4-week weekly retention tier in `prune-backups.sh` with tests.
3. Configure real offsite storage and verify one real upload + fetch + restore
   from offsite; document measured timings.
4. Configure a real alert receiver and perform an end-to-end induced-failure
   test (backup failure, backend down, disk threshold) to verify delivery.
5. Start the monitoring stack on a non-production or staging host, validate
   dashboards render, alert rules fire, and Alertmanager routes; record results.
6. Pin image digests for all monitoring images (Prometheus/Alertmanager/exporter
   already pinned; add Grafana).
7. Add encrypted-at-rest local backups or host disk encryption.
8. Consider WAL archiving/PITR if business RPO must be below 24h.
9. Add external uptime check for host-down detection.
10. Measure production-scale backup/restore times and update RTO/RPO evidence.

---

## Changed Files (R18)

Created:
- `scripts/ops/restore-verify.sh`
- `scripts/ops/systemd/vetconnect-restore-verify.service.template`
- `scripts/ops/systemd/vetconnect-restore-verify.timer.template`
- `infrastructure/systemd/restore-verify.env.example`
- `infrastructure/monitoring/grafana/provisioning/datasources/prometheus.yml`
- `infrastructure/monitoring/grafana/provisioning/dashboards/dashboards.yml`
- `infrastructure/monitoring/grafana/dashboards/vetconnect-application-overview.json`
- `infrastructure/monitoring/grafana/dashboards/vetconnect-postgresql-health.json`
- `infrastructure/monitoring/grafana/dashboards/vetconnect-docker-infrastructure.json`
- `infrastructure/monitoring/grafana/dashboards/vetconnect-backup-status.json`
- `infrastructure/monitoring/grafana/dashboards/vetconnect-resource-utilization.json`
- `infrastructure/monitoring/alert-webhook-url.example`
- `docs/audit/R18_BACKUP_MONITORING_ALERTING_REPORT.md`

Modified:
- `scripts/ops/collect-metrics.sh`
- `scripts/ops/install-schedulers.sh`
- `scripts/ops/tests/run-tests.sh`
- `infrastructure/monitoring/alerts.yml`
- `infrastructure/monitoring/docker-compose.monitoring.yml`
- `infrastructure/monitoring/monitoring.env.example`
- `docs/operations/MONITORING_AND_ALERTING.md`
- `docs/operations/BACKUP_AND_RESTORE.md`
- `docs/operations/DISASTER_RECOVERY.md`

No commit, push, PR, merge, deploy or production connection was performed.
Pre-existing working-tree modifications were preserved.
