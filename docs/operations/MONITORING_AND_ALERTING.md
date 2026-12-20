# VetConnect Monitoring and Alerting

VetConnect uses one status contract and two readers of it:

1. **Default (no extra services):** `scripts/ops/check-health.sh` runs from a
   systemd timer with `scripts/ops/notify.sh` as the alert adapter.
2. **Optional:** `scripts/ops/collect-metrics.sh` writes the same state as
   Prometheus textfile metrics for `infrastructure/monitoring/` (Prometheus,
   Alertmanager, exporters) when an operator chooses to run that stack.

Both read the same file, so they cannot disagree. Neither path is a second
backup scheduler: there is exactly one, `scripts/ops/systemd/` rendered by
`scripts/ops/install-schedulers.sh`.

**One alert path per deployment.** Pick exactly one delivery path: either the
shell path (`check-health.sh` -> `notify.sh`) or the Prometheus path
(`collect-metrics.sh` -> Prometheus -> Alertmanager). Running both for the same
failure sends duplicate alerts with no de-duplication. The shell path is the
supported default; the Prometheus stack is an optional overlay that is
**experimental until an operator starts and validates it** (its configs are
reviewed but have never run on this host).

**RPO vs. check interval.** The RPO target is 24 hours (one verified backup per
day). The monitor runs every 5 minutes and the Prometheus rule waits 10 minutes,
so that is detection latency, not a second RPO. A backup is considered too old
only after 24 hours (`MAX_BACKUP_AGE_HOURS`, `RPO_HOURS`).

Why keep the default minimal: the MVP runs on a single Docker host. A metric
stack adds services to operate, memory to size and another failure mode. Use it
when someone owns the dashboards, and read it against the same failure list.

### Canonical backup status contract

`scripts/backup/status.sh` writes `<BACKUP_ROOT>/.last-backup.env` atomically
(temp file + rename, mode 600) before and after every run:

| Key | Values |
|---|---|
| `BACKUP_STATUS` | `RUNNING`, `SUCCESS`, `FAILED` |
| `BACKUP_TIMESTAMP` | UTC ISO-8601 of the write |
| `BACKUP_RUN_ID` | manifest `BACKUP_ID` (empty while running) |
| `BACKUP_RUN_DIR` | absolute run directory |
| `OFFSITE_STATUS` | `VERIFIED`, `SKIPPED`, `FAILED`, `PENDING` |
| `VERIFY_STATUS` | `VERIFIED`, `FAILED`, `PENDING` |

No credential is ever written. `check-health.sh`, `check-backup-health.sh` and
`collect-metrics.sh` all read this file; a `FAILED` status is authoritative even
when an older run still says `SUCCESS`.

Status: configuration and tests are complete. The real alert receiver
(Telegram/Slack/webhook) and the production env files need operator
configuration, so alerting is **READY FOR CONFIGURATION**.

## 1. Components

| Path | Role |
|---|---|
| `scripts/ops/check-health.sh` | Runs every check, prints a summary, exits 1 on CRITICAL, sends one alert |
| `scripts/ops/notify.sh` | Alert adapter: durable local log + optional HTTPS webhook |
| `scripts/backup/status.sh` | The single backup status contract (sourced by every entry point) |
| `scripts/ops/backup-job.sh` | The single backup entry point; alerts on failure and (optionally) on success |
| `scripts/backup/check-backup-health.sh` | Narrow CLI: exit 1 when the last run failed, is missing or is older than `RPO_HOURS`; reads the same status file |
| `scripts/ops/collect-metrics.sh` | Optional Prometheus textfile metrics from the same status file |
| `scripts/ops/restore-verify.sh` | Weekly restore verification wrapper; records `.last-restore-verify.env` |
| `scripts/ops/systemd/vetconnect-monitor.*` | 5-minute health check timer |
| `scripts/ops/systemd/vetconnect-restore-verify.*` | Weekly restore verification timer (default Sunday 04:00) |
| `scripts/ops/install-schedulers.sh` | Renders and installs all three timers (the only scheduler source) |
| `infrastructure/monitoring/` | Optional Prometheus/Alertmanager/exporters/Grafana stack; not required |
| `infrastructure/monitoring/grafana/dashboards/*.json` | Five provisioned dashboards: Application Overview, PostgreSQL Health, Docker Infrastructure, Backup Status, Resource Utilization |
| `infrastructure/monitoring/alerts.yml` | 22 Prometheus/Alertmanager rules with runbook references |
| `/etc/vetconnect/monitor.env` | Protected configuration (mode 600) |
| `/etc/vetconnect/restore-verify.env` | Protected restore-verification configuration (mode 600) |

Monitoring is read-only. It does not write to the application, the database or
the uploads directory. `check-health.sh` exits non-zero on a critical finding,
but a monitoring failure cannot stop the application: nothing in the app depends
on these scripts.

## 2. Checks

| Check | Source | Environment | Status when failing |
|---|---|---|---|
| `backend_health` | `GET /actuator/health` must contain `"status":"UP"` | `BACKEND_HEALTH_URL` (default `http://127.0.0.1:8080/actuator/health`) | CRITICAL |
| `database` | `SELECT 1` through `psql` | `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSFILE` | CRITICAL |
| `disk` | `df -P` usage per path | `DISK_PATHS`, `DISK_WARN_PERCENT`=85, `DISK_CRIT_PERCENT`=95 | WARNING / CRITICAL |
| `backup_latest` | Newest `vetconnect-backup-*` with `BACKUP_STATUS=SUCCESS` | `BACKUP_ROOT`, `MAX_BACKUP_AGE_HOURS`=24 | CRITICAL when missing, too old, or unreadable |
| `backup_status` | `.last-backup.env` written atomically by every backup entry point | `BACKUP_ROOT` | RUNNING/FAILED is never reported as a fresh SUCCESS |
| `uploads_storage` | Uploads directory exists, readable, executable | `UPLOADS_DIR` | CRITICAL |
| `containers` | `docker inspect` state, health and restart count | `MONITOR_CONTAINERS` (comma list) | CRITICAL if not running/unhealthy/missing, WARNING if restarted |
| `nginx` | `GET /healthz` returns `ok` | `NGINX_HEALTH_URL` | CRITICAL if unreachable |
| `http_errors` | 5xx and 429 counts in an access log tail | `NGINX_ACCESS_LOG`, `ACCESS_LOG_TAIL`=2000, `HTTP_5XX_WARN`=10, `HTTP_429_WARN`=100 | WARNING |

Every unconfigured optional check reports `SKIP`; it never turns into a false
CRITICAL. The existing health endpoint (`management.endpoints.web.exposure.include:
health`, probes enabled, `show-details: never`) and the Docker healthchecks in
both Compose files are reused, not replaced.

### Example configuration

```bash
# /etc/vetconnect/monitor.env  (mode 600, root or the service user)
BACKEND_HEALTH_URL=http://127.0.0.1:8080/actuator/health
NGINX_HEALTH_URL=http://127.0.0.1/healthz
BACKUP_ROOT=/var/backups/vetconnect
UPLOADS_DIR=/var/lib/vetconnect/livestock-photos
MAX_BACKUP_AGE_HOURS=24
DISK_PATHS=/var/backups/vetconnect,/var/lib/vetconnect/livestock-photos,/var/lib/docker
MONITOR_CONTAINERS=vetconnect-prod-postgres,vetconnect-prod-backend,vetconnect-prod-frontend,vetconnect-prod-proxy
# Backend health is simpler than a second database connection:
# PGHOST=postgres PGDATABASE=vetconnect PGUSER=vetconnect_app PGPASSFILE=/etc/vetconnect/.pgpass
# Access log sampling is only useful if nginx writes a file:
# NGINX_ACCESS_LOG=/var/log/nginx/access.log
ALERT_LOG=/var/log/vetconnect/alerts.log
# ALERT_WEBHOOK_URL=https://hooks.example.invalid/...
```

The backend publishes no host port in production. Run the monitor on the host
with the published proxy port, or run it as a one-off container on the Compose
network:

```bash
docker run --rm --network vetconnect-prod_default \
  --env-file /etc/vetconnect/monitor.env \
  -e BACKEND_HEALTH_URL=http://backend:8080/actuator/health \
  -v "$PWD/scripts:/scripts:ro" \
  alpine:3.20 sh -lc 'apk add -q curl jq && /scripts/ops/check-health.sh'
```

## 3. Alert adapter

`scripts/ops/notify.sh SEVERITY SUBJECT [MESSAGE]`:

- always writes one line to `ALERT_LOG` (default `/var/log/vetconnect/alerts.log`).
  If that file is not writable, the line goes to stderr instead.
- if `ALERT_WEBHOOK_URL` is set, POSTs JSON:
  `{severity, subject, message, host, time}` with a 10-second timeout.
- **always exits 0.** A failed notification must never mask the original job
  result; the failure is printed to stderr.
- sends no credentials, connection strings, phone numbers, tokens or file
  contents. Only severity, subject, a short message, hostname and UTC time.

To use Telegram, point a small relay at the Telegram Bot API and set
`ALERT_WEBHOOK_URL` to it. The token then stays in the relay, not in this
repository. Slack and PagerDuty incoming webhooks work directly.

## 4. Schedule

```bash
sudo scripts/ops/install-schedulers.sh \
  --backup-schedule "*-*-* 02:15:00" \
  --monitor-schedule "*:0/5" \
  --restore-schedule "Sun *-*-* 04:00:00" \
  --user vetconnect
```

Without `--enable` the script only renders and verifies the units (default
`/etc/systemd/system`) and prints the remaining operator steps. With `--enable`
(root) it reloads systemd and starts all three timers. The health check runs
every five minutes; the backup once a day with a 15-minute random delay and
`Persistent=true` (a missed run after downtime starts on boot); the restore
verification runs weekly on Sunday 04:00 with a 20-minute random delay.

### Prometheus metrics for backup and restore

`collect-metrics.sh` exposes, in addition to the backup status/age metrics:

| Metric | Meaning |
|---|---|
| `vetconnect_backup_offsite_status` | `1` VERIFIED, `0` FAILED, `-1` SKIPPED/PENDING |
| `vetconnect_backup_verify_status` | `1` VERIFIED, `0` FAILED, `-1` PENDING |
| `vetconnect_restore_verify_status` | `1` last drill PASSED, `0` FAILED or never passed |
| `vetconnect_restore_verify_age_seconds` | Seconds since the last PASS, `-1` if none |
| `vetconnect_restore_verify_max_age_seconds` | Weekly target (`RESTORE_VERIFY_MAX_AGE_HOURS`, default 168) |

`alerts.yml` covers backend/proxy/frontend/database down, high 5xx, high
health-probe latency, CPU, memory, disk, container restarts, backup failure,
missing backup, backup older than RPO, offsite upload failure, restore
verification failure and stale restore verification. Every rule names its
runbook. Alertmanager uses a mounted `url_file` placeholder; no real receiver
is configured.

### Grafana

The monitoring Compose stack includes Grafana with provisioning for the
Prometheus datasource and five dashboards. Grafana has no published host port;
reach it through an SSH tunnel. Set `GRAFANA_ADMIN_PASSWORD` in
`/etc/vetconnect/monitoring.env` before starting the stack. The dashboard JSON
uses only metrics that the current exporters/collector produce. The Grafana
image is pinned by release tag but not by digest; record a verified digest
before production rollout.

### Validation

`promtool check config` and `amtool check-config` accept the configuration
(22 alert rules). Dashboard JSON files parse as valid JSON. The Compose stack
has not been started on this host; validate dashboards and alerts against the
running stack before relying on them.

## 5. Alert response

| Alert | First action |
|---|---|
| `vetconnect-backup-failed` | Read `journalctl -u vetconnect-backup` and `/var/log/vetconnect/backup.log`. Check disk space, database reachability, credentials. Run `scripts/ops/backup-job.sh` by hand after fixing. |
| `backup_latest` CRITICAL | No verified backup within 24 hours (the RPO). Treat as an outage risk: fix the backup first, then run a drill. |
| `vetconnect-monitor` with `backend_health` | `docker compose -f docker-compose.prod.yml ps`, then `docker logs vetconnect-prod-backend --tail 200`. |
| `database` | Check `pg_isready`, disk space, and the postgres container logs. Do not restart blindly during a restore. |
| `disk` | `du -sh /var/backups/vetconnect/*`, prune verified old runs, or extend the volume. Never delete the newest verified run. |
| `uploads_storage` | Check the volume mount. A missing uploads directory breaks photo reads and uploads. |
| `containers` restarts | `docker inspect --format '{{.RestartCount}}'`, then the container logs for the crash cause. |
| `nginx` | `docker logs vetconnect-prod-proxy`, check the TLS certificate files and upstream health. |
| `http_errors` | Inspect the access log tail for the endpoint and status. 429 means rate limits are active; check for a client flood. |

## 6. Test evidence

`scripts/ops/tests/run-tests.sh` exercises the monitor with local mock servers:

- backend health UP → exit 0;
- backend health DOWN → exit 1, webhook receives the alert, local alert log gets a CRITICAL line, and the payload contains no secret;
- a missing watched container → exit 1;
- a stale backup and a missing backup root → exit 1;
- `notify.sh` with an unreachable webhook → exit 0 and a stderr warning.

The mock servers are test fixtures (`scripts/ops/tests/mock_http.py`). No real
alert provider token was used.

## 7. Limitations

- The backend exposes health only, not metrics. HTTP 5xx/429 checks therefore
  depend on an nginx access log file, which the default Docker logging driver
  does not create. Configure a file log or accept the SKIP.
- No alert de-duplication or escalation policy. Repeated CRITICAL alerts arrive
  every five minutes until the condition clears; the receiver may group them.
- No log aggregation, no tracing, no uptime check from outside the host. A host
  that is completely down sends nothing; add an external uptime monitor if the
  business needs that signal.
- The disk check observes usage, not inode exhaustion.
- Container restart counts reset when a container is recreated.
- The optional Prometheus stack in `infrastructure/monitoring/` is configured
  and its configs are validated with `promtool`/`amtool`, but it has not been
  started or exercised on this host; the tested path is `check-health.sh` plus
  `collect-metrics.sh` output.
- The backend exposes `/actuator/health` only. JVM heap/threads and per-request
  HTTP rate/latency metrics are not exposed, so the dashboards show health-probe
  latency and nginx-log-derived 5xx/429 counters instead. Adding
  `micrometer-registry-prometheus` is an R19 recommendation.
- No real Alertmanager webhook receiver is configured; the webhook is a
  placeholder file and no notification delivery is claimed.
- Status is one file per backup root. Two different `BACKUP_ROOT` values are two
  independent backup universes; monitoring reads one of them.
