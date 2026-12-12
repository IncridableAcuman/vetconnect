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

A backup is **not** verified until both the manifest status is `SUCCESS` and the checksums match.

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

## 9. Retention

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
- Paths outside the configured backup directory are never touched.
- Age is based on the run directory's modification time.

No cron job or systemd timer is installed. To schedule later, an operator can add, for example:

```cron
15 2 * * * cd /opt/vetconnect && set -a && . /etc/vetconnect/backup.env && set +a && scripts/backup/backup-all.sh --label nightly >> /var/log/vetconnect-backup.log 2>&1
30 3 * * * cd /opt/vetconnect && set -a && . /etc/vetconnect/backup.env && set +a && scripts/backup/prune-backups.sh >> /var/log/vetconnect-backup.log 2>&1
```

Review log rotation and the backup disk capacity before enabling a schedule.

## 10. Running backups against production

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

## 11. Security and storage

- Backup files are mode `600`, directories `700`, created with `umask 077`.
- Credentials are read from the environment, `PGPASSFILE` or `~/.pgpass`; they are never written to manifests or logs.
- Store backups outside the database volume, ideally on a separate encrypted disk.
- Keep at least one **off-host** copy (3-2-1 rule), encrypted at rest. Consider `restic`, `borg`, or provider object storage; these scripts intentionally do not add a cloud dependency.
- Test restores regularly. A backup that has never been restored is only a hypothesis.
- Backups contain personal data (phone numbers, moderation reasons). Restrict access and delete according to your data-retention policy.

## 12. Restore drill result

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

## 13. Known limitations

- Volume discovery is manual: operators must set `UPLOADS_DIR` from the real Compose/volume configuration.
- No WAL archiving or point-in-time recovery; backups are consistent dumps, not PITR.
- No built-in encryption or off-host transfer; combine with an encrypted off-host tool.
- No scheduler is installed.
- Retention uses directory mtime, not a manifest timestamp.
- Restoring a non-empty target requires the explicit `--allow-non-empty` destructive procedure.
- Backup and restore during heavy write traffic has not been load-tested; `pg_dump` gives a consistent snapshot, but disk I/O should be monitored.
