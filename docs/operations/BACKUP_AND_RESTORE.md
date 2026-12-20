# VetConnect Backup and Restore Runbook

This runbook covers the two stateful assets of VetConnect:

1. **PostgreSQL** — users, roles, provider applications, veterinary profiles, pharmacy branches, livestock listings/photos metadata, moderation audit.
2. **Livestock uploads** — the files stored under the configured `LIVESTOCK_STORAGE_ROOT`.

Scripts live in `scripts/backup/`. All scripts are read-only with respect to the source data; restore scripts write only to an explicitly named target.

## 1. Where the data lives

| Environment | Database | Uploads |
|---|---|---|
| Development (`docker-compose.yml`) | `postgres_data` → **`vetconnect_postgres_data`**, database `vetconnect` | `livestock_photos` → **`vetconnect_livestock_photos`**, container path `/var/lib/vetconnect/livestock-photos` |
| Production (`docker-compose.prod.yml`) | `postgres_data` → **`vetconnect-prod_postgres_data`** | `livestock_photos` → **`vetconnect-prod_livestock_photos`**, container path `/var/lib/vetconnect/livestock-photos` |

Always confirm the current names instead of assuming them:

```bash
docker compose -f docker-compose.prod.yml config | sed -n '/^volumes:/,$p'
docker volume ls | grep vetconnect
docker volume inspect vetconnect-prod_livestock_photos --format '{{ .Mountpoint }}'
```

The scripts do **not** guess volume names. Set `UPLOADS_DIR` to the actual uploads directory (a bind path, a volume mountpoint, or a mounted path inside a helper container).

## 2. Prerequisites

- `bash`, `tar`, `gzip`, `sha256sum`
- PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) whose **major version matches the server** (VetConnect uses PostgreSQL 16)
- Network access to the target database
- A protected env file (mode `600`) or `~/.pgpass` for credentials

A newer client can create a dump that an older server cannot restore (for example PG18's `transaction_timeout` into PG16). The scripts check client/server major versions and fail early.

## 3. Environment variables

```bash
# Database connection (never commit these values)
export PGHOST=127.0.0.1
export PGPORT=5432
export PGDATABASE=vetconnect
export PGUSER=vetconnect_app
# Prefer a protected env file or ~/.pgpass over exporting a password in a shell.
# export PGPASSWORD=...

# Uploads and backup destination
export UPLOADS_DIR=/var/lib/vetconnect/livestock-photos
export BACKUP_ROOT=/var/backups/vetconnect
```

Optional:

| Variable | Default | Meaning |
|---|---|---|
| `RETENTION_DAYS` | `7` | Age after which old verified backups become eligible for pruning |
| `MIN_VERIFIED_BACKUPS` | `7` | Always keep at least this many newest verified backups |
| `MIN_FREE_DISK_MB` | `1024` | Free space that must remain on the backup filesystem before a run starts |
| `PROTECTED_DATABASES` | `vetconnect,vetconnect_e2e,vetconnect_test,postgres,template0,template1` | Restore targets that are always refused |
| `PROTECTED_DB_PORTS` | `5432` | Ports refused for restore unless explicitly overridden |
| `PGPASSFILE` | unset | Protected libpq password file |
| `VERIFY_CONTENTS` | `1` | Set `0` to skip per-file checksum verification after an uploads restore |

Keep the env file readable only by the operator:

```bash
install -m 600 /dev/null /etc/vetconnect/backup.env
# edit /etc/vetconnect/backup.env, then:
set -a; . /etc/vetconnect/backup.env; set +a
```

## 4. Creating a backup

### Unified (recommended)

```bash
scripts/backup/backup-all.sh --backup-dir /var/backups/vetconnect --label nightly
```

It creates one run directory `vetconnect-backup-<UTC timestamp>/` containing:

- `database-<timestamp>-<label>.dump` (+ `.sha256`, `.manifest`)
- `uploads-<timestamp>.tar.gz` (+ `.sha256`, `.manifest`)
- `manifest.env` with `BACKUP_STATUS=SUCCESS|FAILED`, sizes and checksums

If either component fails, the run is marked `FAILED` and the command exits non-zero. A partial run is never reported as complete.

Run guards:

- **Lock (one contract).** `flock` on `<backup dir>/.backup.lock`. The scheduled
  job, the deprecated wrapper and every manual `backup-all.sh` /
  `backup-postgres.sh` / `backup-uploads.sh` run use the same file. The child
  scripts detect `BACKUP_LOCK_HELD=1` from their parent, so a run never
  deadlocks against itself. A second run exits `75` (EX_TEMPFAIL) and creates
  nothing; the systemd unit declares `SuccessExitStatus=75` so an overlap is a
  skip, not a failure. The lock is released when the process ends, so a killed
  job never leaves a stale lock. The path is fixed: there is no
  `BACKUP_LOCK_FILE` override, because an inconsistent override could silently
  split mutual exclusion.
  **Upgrade note:** older releases used `<backup dir>/.vetconnect-backup.lock`.
  Stop any old timer before installing the new units; otherwise an old and a new
  job can run at the same time because they hold different lock files.
- **Disk space.** The run refuses to start unless `MIN_FREE_DISK_MB` (default
  1024) stays free on the destination filesystem.
- **Run binding.** Both component manifests carry the same `RUN_ID`
  (`BACKUP_FORMAT_VERSION=2`). `backup-all.sh` and `verify-backup.sh` refuse a
  database dump and an uploads archive from different runs, because restoring a
  mismatched pair loses consistency between photo rows and files.
- **Permissions.** Directories are `700`, artifacts and manifests `600`, created
  under `umask 077`.
- **Atomic artifacts.** Each artifact is written as `*.partial` and renamed only
  after verification; an existing file is never overwritten.

### PostgreSQL only

```bash
scripts/backup/backup-postgres.sh --backup-dir /var/backups/vetconnect --label manual
```

The script uses `pg_dump -Fc`, writes with `umask 077`, refuses to overwrite an existing file, and verifies the result with `pg_restore --list`.

### Uploads only

```bash
scripts/backup/backup-uploads.sh --uploads-dir "$UPLOADS_DIR" --backup-dir /var/backups/vetconnect
```

The archive preserves directory layout, modes and modification times (tar stores timestamps at whole-second precision). The source directory is never modified.

## 5. Verifying a backup

```bash
RUN=/var/backups/vetconnect/vetconnect-backup-YYYYMMDDTHHMMSSZ
cat "$RUN/manifest.env"

# Artifact checksums
( cd "$RUN" && sha256sum -c ./*.sha256 )

# PostgreSQL dump is readable
pg_restore --list "$RUN"/database-*.dump >/dev/null && echo "dump OK"

# Uploads archive is readable
tar -tzf "$RUN"/uploads-*.tar.gz >/dev/null && echo "uploads OK"
```

A backup is **not** verified until both the manifest status is `SUCCESS` and the
checksums match. The one-command check is:

```bash
scripts/backup/verify-backup.sh /var/backups/vetconnect/<run>
exit status 0 = verified, 1 = rejected (and the reason on stderr)
```

It re-checks the manifest status, the `RUN_ID` binding of both component
manifests, both artifact checksums, the `.sha256` sidecars, `pg_restore --list`
and `tar -tzf`. Use it before any restore and from monitoring.

## 6. Restoring PostgreSQL

Restore only into a disposable, explicitly named database on an isolated server/port. The script never drops or recreates the target database.

```bash
# 1. Create an empty disposable target (example on an isolated instance)
psql -h 127.0.0.1 -p 55433 -U postgres -d postgres \
  -c 'CREATE DATABASE restore_check'

# 2. Restore
PGHOST=127.0.0.1 PGPORT=55433 PGUSER=postgres \
  scripts/backup/restore-postgres.sh \
  --manifest "$RUN/manifest.env" \
  --target-db restore_check \
  --confirm
```

Safety behavior:

- Refuses `vetconnect`, `vetconnect_e2e`, `vetconnect_test`, `postgres`, `template0/1` (configurable).
- Refuses port `5432` unless `ALLOW_PROTECTED_PORT_RESTORE=1` is set after review.
- Requires `--confirm`.
- Verifies the SHA-256 checksum before restoring.
- Refuses a non-empty target unless `--allow-non-empty` is given; that mode uses `pg_restore --clean --if-exists` **inside the existing database**, never `DROP DATABASE`.
- Uses `--single-transaction --exit-on-error --no-owner --no-privileges`.

## 7. Restoring uploads

```bash
scripts/backup/restore-uploads.sh \
  --manifest "$RUN/manifest.env" \
  --destination /tmp/vetconnect-restore-check \
  --confirm
```

Safety behavior:

- Verifies the archive SHA-256 first.
- Refuses absolute paths, `..`, symlinks, hardlinks and special files.
- Refuses a destination equal to `UPLOADS_DIR`.
- Refuses a non-empty destination unless `--allow-non-empty` is given.
- Verifies every restored file against the archive after extraction.

## 8. Full recovery procedure

1. Provision a new PostgreSQL 16 instance and an empty uploads directory.
2. Create the application database and user (Liquibase will create the schema on application start, but restoring the dump includes the schema).
3. Restore the database with `restore-postgres.sh` into a disposable database first.
4. Run integrity queries (users, listings, audit rows) and compare with the source volume if available.
5. Restore uploads into a separate directory and compare checksums.
6. Only after verification, point the application at the restored database and uploads directory.
7. Start the backend with the production profile and check `/actuator/health`.
8. Log in, open a public catalog, load a livestock photo, and run one moderation read.

Never point a restore at the live production database. Use a new instance/database and switch the application over after verification.

## 9. Retention and scheduling

Retention is separate from backup creation:

```bash
# Show what would be removed
scripts/backup/prune-backups.sh --backup-dir /var/backups/vetconnect --dry-run

# Remove expired verified runs
scripts/backup/prune-backups.sh --backup-dir /var/backups/vetconnect
```

Rules:

- Only directories named `vetconnect-backup-*` with `BACKUP_STATUS=SUCCESS` are eligible.
- The newest `MIN_VERIFIED_BACKUPS` (default 7) are always kept.
- A backup is never removed if it is the only verified one.
- With `--require-offsite`, a run is also kept unless its canonical
  `<run>/offsite.env` receipt says `OFFSITE_STATUS=VERIFIED` **and** its
  `RUN_ID` matches that run.
- Paths outside the configured backup directory are never touched.
- Age comes from `BACKUP_TIMESTAMP` in the run manifest, not the directory
  mtime. The canonical offsite receipt is written inside the run after the
  backup, so an mtime-based age would extend retention on every upload.

### Automatic schedule (systemd timer)

`scripts/ops/backup-job.sh` is the scheduled entry point. It locks, backs up,
verifies, optionally uploads and re-verifies an offsite copy, **then** applies
retention, and sends an alert on failure:

| Script | What it does |
|---|---|
| `scripts/ops/backup-job.sh` | lock -> backup -> verify -> optional offsite upload + verify -> prune -> status -> alert |
| `scripts/ops/install-schedulers.sh --check` | render and validate the units, install nothing |
| `sudo scripts/ops/install-schedulers.sh --enable` | install, enable and start the timers |

Configuration lives in `/etc/vetconnect/backup.env` (mode 600, never in git).
Schedule changes are made with `--backup-schedule "<systemd OnCalendar>"`, for
example `--backup-schedule "*-*-* 02:15:00"`; the default timer is daily at
02:15 with a 15-minute random delay and `Persistent=true`. Job exit codes: `0`
success, `75` another run holds the lock (skipped, and the unit declares
`SuccessExitStatus=75`), `1` failure. Skipped runs are logged, not alerted.

There is one backup entry point. `scripts/backup/run-scheduled-backup.sh` is a
deprecated compatibility wrapper that `exec`s `backup-job.sh`; it shares the
lock, the status file and the receipt contract. Do not install a second timer.

The same scheduler installs a weekly restore verification timer
(`vetconnect-restore-verify.timer`, default Sunday 04:00) that runs
`scripts/ops/restore-verify.sh`. It runs the disposable drill, records
`<BACKUP_ROOT>/.last-restore-verify.env`, and alerts CRITICAL on failure. See
`docs/operations/DISASTER_RECOVERY.md` section 9.
`infrastructure/systemd/backup.env.example` is the example env file (install it
as `/etc/vetconnect/backup.env`, mode 600).

```bash
# One manual run through the same entry point:
sudo -u vetconnect env BACKUP_ENV_FILE=/etc/vetconnect/backup.env \
  /opt/vetconnect/scripts/ops/backup-job.sh
```

The job log defaults to `/var/log/vetconnect/backup.log`. Unit files are in
`scripts/ops/systemd/`. Enabling the timer is not proof that backups work: run
one job by hand and one drill before trusting the schedule.

A plain cron alternative is equivalent if systemd is not available:

```cron
15 2 * * * cd /opt/vetconnect && /opt/vetconnect/scripts/ops/backup-job.sh >> /var/log/vetconnect/cron.log 2>&1
```

The job already applies retention (`RETENTION_DAYS`, `MIN_VERIFIED_BACKUPS`), so
there is no separate prune entry.

## 10. Offsite copy (S3-compatible)

The local backup dies with the host. There is one offsite workflow:
`scripts/backup/offsite.sh`, with a single receipt contract and three adapters.

| Adapter | Destination | Needs |
|---|---|---|
| `local` | a mounted directory or a test directory | `OFFSITE_LOCAL_DIR` |
| `rclone` | any rclone remote | `OFFSITE_REMOTE`, `rclone` |
| `s3` | any S3-compatible endpoint (AWS, MinIO, Ceph, R2, B2) | endpoint and credentials; the Python module is used only as the transport (stdlib SigV4, no SDK) |

```bash
# S3 example; the job uses the same command when OFFSITE_ENABLED=1.
OFFSITE_ADAPTER=s3 \
OFFSITE_ENDPOINT=https://s3.example.net \
OFFSITE_BUCKET=vetconnect-backups \
OFFSITE_PREFIX=vetconnect \
OFFSITE_REGION=eu-central-1 \
OFFSITE_ALLOW_REMOTE=1 \
ENCRYPTION_MODE=gpg \
ENCRYPTION_KEY_FILE=/etc/vetconnect/backup-encryption.key \
scripts/backup/offsite.sh upload /var/backups/vetconnect/<run>

# Re-check the remote copy
scripts/backup/offsite.sh verify /var/backups/vetconnect/<run>

# Recovery: download, decrypt and extract into a directory
scripts/backup/offsite.sh fetch <run>.tar.enc /tmp/restored-run
```

`scripts/ops/offsite_backup.py` is now **transport only**: `put`, `get` and
`sha` against S3-compatible storage. The former per-artifact `upload`, `verify`
and `show` commands were removed because they could upload unencrypted objects
when `OFFSITE_ENCRYPT` was not set. Always use `offsite.sh` for the workflow:
it refuses `ENCRYPTION_MODE=none`, so no offsite object is written in plaintext.

| Variable | Meaning |
|---|---|
| `OFFSITE_ENDPOINT`, `OFFSITE_BUCKET` | Path-style S3 endpoint and bucket |
| `OFFSITE_ACCESS_KEY_ID`, `OFFSITE_SECRET_ACCESS_KEY`, `OFFSITE_SESSION_TOKEN` | Credentials; never logged |
| `OFFSITE_REGION` | Signature region (default `us-east-1`) |
| `OFFSITE_PREFIX` | Key prefix (default `vetconnect`) |
| `OFFSITE_TLS_VERIFY`, `OFFSITE_CA_BUNDLE` | TLS verification (on by default) |
| `OFFSITE_RETRIES`, `OFFSITE_TIMEOUT` | Retry count and per-request timeout |
| `ENCRYPTION_MODE` | `gpg` (default), `age`; `none` is refused |
| `ENCRYPTION_KEY_FILE`, `ENCRYPTION_RECIPIENT`, `ENCRYPTION_IDENTITY_FILE` | Encryption material for gpg/age |
| `OFFSITE_LOCAL_DIR` | Destination for the `local` adapter |
| `OFFSITE_REMOTE` | Destination for the `rclone` adapter |
| `OFFSITE_ALLOW_INSECURE` | Permit plain `http://` for the S3 adapter (local tests only) |
| `OFFSITE_ALLOW_REMOTE` | Required for a non-local S3 endpoint |

Receipt contract (one format, written only after remote verification):
`<run>/offsite.env`, mode `600`, with `OFFSITE_STATUS=VERIFIED`, `RUN_ID`,
`OFFSITE_ADAPTER`, `OFFSITE_TIMESTAMP`, `OBJECT_COUNT` and one `OBJECT_<n>_*`
block per uploaded object (`NAME`, `KEY`, `SIZE`, `REMOTE_SHA256`,
`LOCAL_SHA256`, `ENCRYPTED`). Legacy keys `OFFSITE_OBJECT`/`OFFSITE_SHA256` are
still written for older readers but are not sufficient alone. Retention binds
the receipt to the run with `RUN_ID`; a receipt copied from another run is
ignored.

Safety behaviour:

- Refuses plain `http` unless `OFFSITE_ALLOW_INSECURE=1`.
- Refuses a non-local endpoint unless `OFFSITE_ALLOW_REMOTE=1`, so test
  credentials cannot reach a real provider by accident.
- Refuses a run whose manifest is not `SUCCESS`.
- Encrypts the run (encryption is mandatory; `ENCRYPTION_MODE=none` is
  refused), uploads one object, then **reads it back** and compares SHA-256.
- TLS for transport; encryption at rest is the provider's job unless
  `ENCRYPTION_MODE=gpg|age` encrypts the client side first.
- Retries 5xx/429 and network errors with backoff; 4xx fails immediately.
- Never deletes or modifies the local run.
- Writes the canonical receipt `<run>/offsite.env` (mode 600) only after every
  object was uploaded **and** re-downloaded with matching SHA-256. The receipt
  contains `OFFSITE_STATUS=VERIFIED` and `RUN_ID=<run>`, so retention can bind
  it to that run. Legacy `.offsite/<run>.env` receipts are not accepted because
  they carry no verification marker; re-upload a run to create a canonical one.

Status: the workflow and its tests are complete. No real provider credentials
exist in this project, so offsite backup is **READY FOR CONFIGURATION**, not
operational. To enable it, set `OFFSITE_ENABLED=1` and the adapter settings in
`/etc/vetconnect/backup.env`; the canonical job then uploads and verifies the
copy **before** retention runs, and passes `--require-offsite` to retention.

## 11. Running backups against production

The production PostgreSQL service has no published host port. Do not publish it just for backups. Run the scripts from a helper container attached to the production network, with the uploads volume mounted read-only and a backup directory mounted read-write:

```bash
docker run --rm \
  --network vetconnect-prod_default \
  --env-file /etc/vetconnect/backup.env \
  -e PGHOST=postgres -e PGPORT=5432 -e UPLOADS_DIR=/uploads \
  -v "$PWD/scripts/backup:/scripts:ro" \
  -v /srv/vetconnect/backups:/backups \
  -v vetconnect-prod_livestock_photos:/uploads:ro \
  postgres:16-alpine \
  /scripts/backup/backup-all.sh --backup-dir /backups
```

Confirm the volume and network names with `docker compose config` first. The `postgres:16-alpine` image provides matching PostgreSQL 16 client tools.

## 12. Security and storage

- Backup files are mode `600`, directories `700`, created with `umask 077`.
- Credentials are read from the environment, `PGPASSFILE` or `~/.pgpass`; they are never written to manifests or logs.
- Store backups outside the database volume, ideally on a separate encrypted disk.
- Keep at least one **off-host** copy (3-2-1 rule), encrypted at rest, using section 10 or an operator tool such as `restic`/`borg`.
- Test restores regularly. A backup that has never been restored is only a hypothesis.
- Backups contain personal data (phone numbers, moderation reasons). Restrict access and delete according to your data-retention policy.

## 13. Restore drill result

A disposable PostgreSQL 16 instance was started on `127.0.0.1:55433` with a synthetic dataset. A unified backup was created, verified with `pg_restore --list` and `tar -tzf`, and restored into a separate empty database.

Restored row counts matched the source exactly:

| Entity | Rows |
|---|---:|
| users | 4 |
| veterinarian_profiles | 2 |
| pharmacy_branches | 2 |
| livestock_listings | 3 |
| livestock_listing_photos | 3 |
| provider_applications | 2 |
| moderation_actions | 2 |

Uploads: 4 files restored into a separate directory; file count, SHA-256 contents, modes and second-precision mtimes matched, including a representative livestock photo. The original uploads tree was checksum-compared before and after and was unchanged.

Retention dry-run listed only the expired verified synthetic run; a `FAILED` run, the current verified run and a file outside the backup directory were preserved. The disposable container and directories were removed afterwards.

### Phase C5.2 automated drill

The drill is now scripted: `scripts/ops/dr-drill.sh`. It repeats the checks above
and adds content hashes per table, foreign-key orphan checks, Liquibase
`databasechangelog` verification, tampered and truncated dumps, and path
traversal. Latest run: 35 checks, 0 failures, backup 0.40 s, restore 0.24 s on a
synthetic 8-table / 17-row dataset with 4 upload files. The container and all
temporary directories were removed afterwards. Details are in
`docs/audit/PHASE_C5_2_BACKUP_MONITORING_REPORT.md`.

## 14. Known limitations

- Volume discovery is manual: operators must set `UPLOADS_DIR` from the real Compose/volume configuration.
- No WAL archiving or point-in-time recovery; backups are consistent dumps, not PITR. The canonical RPO is **24 hours** (one verified run per day); it cannot go lower without PITR. The backup interval is also 24 hours, which is why an operator may add a small monitoring grace, but the target itself is 24 h.
- The offsite adapter is tested only against a local S3 stand-in; no real provider has been used.
- The systemd units are rendered and verified but not enabled on this machine; production scheduling is an operator step.
- Retention uses `BACKUP_TIMESTAMP` from the manifest, not the directory mtime, because the offsite receipt is written inside the run after the backup.
- Retention deletes whole runs; there is no per-artifact or incremental mode.
- `flock` protects one backup directory; runs in different directories can proceed in parallel.
- Restoring a non-empty target requires the explicit `--allow-non-empty` destructive procedure.
- Backup and restore during heavy write traffic has not been load-tested; `pg_dump` gives a consistent snapshot, but disk I/O should be monitored.
