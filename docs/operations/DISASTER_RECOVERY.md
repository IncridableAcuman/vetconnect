# VetConnect Disaster Recovery Plan

This plan covers the loss of the VetConnect host, the PostgreSQL database, or the
uploads volume. It states the recovery targets, the order of steps, and who does
what. Backup mechanics are in `BACKUP_AND_RESTORE.md`; monitoring is in
`MONITORING_AND_ALERTING.md`.

Status: procedures are tested in a disposable environment. The production
schedule, offsite storage and alert receiver still need real credentials, so
they are **READY FOR CONFIGURATION**, not operational.

## 1. Recovery targets (MVP)

| Measure | Value | Reasoning |
|---|---|---|
| RPO (data loss) | **24 hours** | One verified run per day. A loss of up to one day of new listings, users and photos is accepted for the MVP. |
| RTO (service back) | **4 hours** | Provision host + restore database and uploads + verify + switch traffic. |
| Backup frequency | 1 per day, plus a manual run before any risky change | See the systemd timer. |
| Retention (local) | 7 verified daily runs (`RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7`) | One week of recovery depth. |
| Retention (offsite) | 30 days (provider lifecycle rule, to be configured) | Covers discovery of slow corruption. |
| Restore owner | The on-call operator (currently the project owner) | Single person, so the drill is repeated whenever the scripts change. |

These are targets, not measurements, and they are **not guaranteed at
production scale**. The measured restore time of the test dataset is in
`docs/audit/PHASE_C5_2_BACKUP_MONITORING_REPORT.md`; production restore time
depends on data size, disk speed and network. The canonical RPO is **24 hours**
(same value used by the scheduler, monitoring and the Prometheus rules).

If a shorter RPO is needed, add a second daily run. WAL archiving / PITR is not
implemented; that is required only if the business needs RPO under one hour.
Without PITR, the actual data loss can be up to one full backup interval.

## 2. What must be recovered

| Asset | Source of truth | Recovery method |
|---|---|---|
| PostgreSQL database `vetconnect` | daily verified `pg_dump -Fc` | `scripts/backup/restore-postgres.sh` |
| Livestock photos (`LIVESTOCK_STORAGE_ROOT`) | daily verified `tar.gz` | `scripts/backup/restore-uploads.sh` |
| Application code | git repository + image build | redeploy the tagged commit |
| Configuration and secrets | `/etc/vetconnect/*.env` held by the operator, `.env.production` | from the operator's secret store; never from a backup |
| TLS certificates | operator / ACME | re-issue |
| Offsite copy | S3-compatible bucket, rclone remote or local directory | `scripts/backup/offsite.sh` |

Backups do not contain `.env`, JWT secrets or database passwords. Restoring a
backup alone is not enough: the new host also needs its configuration.

## 3. Declaration and escalation

1. Operator confirms the incident: host unreachable, volume lost, or data
   corruption confirmed.
2. Operator sends a CRITICAL notification through the same channel the
   monitoring uses (`ALERT_WEBHOOK_URL`).
3. Restore always happens on a **new or isolated** host/instance. Never restore
   over the failing production database.
4. If the backup itself fails verification, do not proceed: escalate and use
   the previous verified run (retention keeps 7).

## 4. Recovery sequence — PostgreSQL and uploads on a new host

Assumptions: a clean Ubuntu host with Docker, the repository checked out at the
release tag, and access to `/etc/vetconnect/backup.env`.

```bash
# 0. On the new host, before anything else, restore the configuration.
sudo install -d -m 700 /etc/vetconnect
sudo install -m 600 /dev/null /etc/vetconnect/backup.env
# paste the operator's stored values, then:
set -a; . /etc/vetconnect/backup.env; set +a

# 1. Get the newest verified run (local disk or offsite).
ls -1 /var/backups/vetconnect | grep '^vetconnect-backup-' | tail -5
# Offsite only: fetch and extract the run first, then verify it locally.
# scripts/backup/offsite.sh fetch <run>.tar.enc /tmp/recovered
# scripts/backup/verify-backup.sh /tmp/recovered/<run>

# 2. Prove the archive is intact.
scripts/backup/verify-backup.sh /var/backups/vetconnect/<run>

# 3. Start an empty PostgreSQL 16 instance (no project volume).
docker run -d --name vetconnect-restore-postgres \
  -e POSTGRES_PASSWORD="$(openssl rand -hex 16)" \
  -e POSTGRES_DB=vetconnect \
  -p 127.0.0.1:55433:5432 postgres:16-alpine

# 4. Restore into a disposable database first and check it.
PGHOST=127.0.0.1 PGPORT=55433 PGUSER=postgres \
  scripts/backup/restore-postgres.sh \
  --manifest /var/backups/vetconnect/<run>/manifest.env \
  --target-db vetconnect_restore --confirm
# Then inspect counts, foreign keys and the Liquibase changelog (section 5).

# 5. Restore the photos into a fresh directory.
scripts/backup/restore-uploads.sh \
  --manifest /var/backups/vetconnect/<run>/manifest.env \
  --destination /srv/vetconnect/livestock-photos --confirm

# 6. Start the stack with the restored database and the restored pictures.
#    Follow docs/audit/PHASE_A_DEPLOYMENT_HARDENING_REPORT.md.
docker compose --env-file .env.production -f docker-compose.prod.yml up -d

# 7. Smoke test: /actuator/health UP, login, public catalog, one photo, one
#    moderation read. Only then switch DNS / the load balancer.
```

Recovery order matters: database first, uploads second, application last. The
application validates the schema on start (`ddl-auto=validate`), so restoring a
dump from an older release against a newer jar fails fast; deploy the release
that matches the backup.

## 5. Integrity checks after a restore

```bash
psql -h 127.0.0.1 -p 55433 -U postgres -d vetconnect_restore <<'SQL'
SELECT count(*) FROM users;
SELECT count(*) FROM livestock_listings;
SELECT count(*) FROM livestock_listing_photos;
SELECT count(*) FROM provider_applications;
SELECT count(*) FROM moderation_actions;
SELECT count(*) FROM databasechangelog;              -- Liquibase applied changesets

-- Foreign-key orphans must each return 0
SELECT count(*) FROM livestock_listings l
  LEFT JOIN users u ON u.id = l.owner_id WHERE u.id IS NULL;
SELECT count(*) FROM livestock_listing_photos p
  LEFT JOIN livestock_listings l ON l.id = p.listing_id WHERE l.id IS NULL;
SELECT count(*) FROM veterinarian_profiles v
  LEFT JOIN users u ON u.id = v.user_id WHERE u.id IS NULL;

-- Uploaded-file metadata must point at files that exist on disk
SELECT count(*) FROM livestock_listing_photos;
SQL

find /srv/vetconnect/livestock-photos -type f | wc -l
```

Compare the newest `BACKUP_TIMESTAMP` in the manifest with the data: rows created
after that time are the expected RPO loss.

## 6. If the backup is unusable

| Symptom | Action |
|---|---|
| Checksum mismatch | Try the previous verified run. Do not "fix" the checksum. |
| `pg_restore` fails | Try the previous run; if it also fails, restore the newest run into a database with `--allow-non-empty` only after review, and check the error output. |
| Uploads archive unreadable | Restore the previous run's archive. Photo metadata and files must come from the same run (`RUN_ID` in the manifests). |
| Offsite copy differs from local | The local copy is usually newer; verify both with `verify-backup.sh` and use the one that passes. |
| No verified run at all | Escalate. Recovery from a database snapshot or provider volume snapshot is the fallback. |

A run is usable only when `verify-backup.sh` returns 0. Never skip that check to
save time.

## 7. If the database is lost but uploads survive

The database is the index for the photos. Restoring photos alone gives files
without metadata. Restore the newest verified database dump; orphaned files that
are not referenced by `livestock_listing_photos` are harmless and can be removed
later by the cleanup job. Never delete the surviving uploads directory before the
restore is verified.

## 8. Offsite copy

`scripts/backup/offsite.sh` copies one verified run to a local directory, an
rclone remote or any S3-compatible endpoint. It encrypts the run, uploads it,
reads it back, compares SHA-256, and only then writes the canonical receipt
`<run>/offsite.env` (`OFFSITE_STATUS=VERIFIED`, `RUN_ID=<run>`,
`OBJECT_<n>_*`). Retention refuses to delete a run without that receipt when
`--require-offsite` is active. Legacy `.offsite/<run>.env` receipts are not
trusted. Configure it with environment variables only; see
`BACKUP_AND_RESTORE.md` section 10.

The workflow is implemented and tested against a local adapter and a local S3
stand-in. It has **not** been run against a real provider because no credentials
exist. Treat production offsite backups as **READY FOR CONFIGURATION**.

## 9. Drill schedule and record

Run the drill after every change to `scripts/backup/` and at least once per
week. The weekly schedule is a systemd timer (`vetconnect-restore-verify.timer`,
default Sunday 04:00) that runs `scripts/ops/restore-verify.sh`. That wrapper
runs the canonical drill, records `RESTORE_VERIFY_STATUS` in
`<BACKUP_ROOT>/.last-restore-verify.env` for Prometheus/Alertmanager, and sends
a CRITICAL alert on failure.

```bash
scripts/ops/restore-verify.sh                 # scheduled path (records status)
scripts/ops/dr-drill.sh --report /tmp/drill.env  # direct drill only
```

It starts a disposable PostgreSQL 16 container on `127.0.0.1` (default port
55433), creates synthetic data, backs it up, restores it into a separate
database, compares counts, content hashes, foreign keys and Liquibase rows,
restores the uploads tree into a temporary directory, and checks the negative
cases (corrupt dump, wrong checksum, protected database name, port 5432,
path traversal). Everything is removed at the end. `scripts/backup/restore-drill.sh`
is a compatibility wrapper for the same drill.

Record the date, `DRILL_CHECKS`, `DRILL_FAILURES`, `DRILL_BACKUP_SECONDS` and
`DRILL_RESTORE_SECONDS`. A passing drill must exit 0 and write
`DRILL_RESULT=PASS`; a failed drill must exit non-zero and must not write a PASS
report. The latest recorded result is in the R18 audit report
(`docs/audit/R18_BACKUP_MONITORING_ALERTING_REPORT.md`).

## 10. Do not

- Do not restore into the live `vetconnect` database.
- Do not set `ALLOW_PROTECTED_PORT_RESTORE=1` on a production host.
- Do not delete the local backup after uploading it offsite.
- Do not put credentials in commit messages, tickets, or chat.
- Do not claim recovery capability from a timer that has never produced a
  verified run. A backup that was never restored is only a hypothesis.
