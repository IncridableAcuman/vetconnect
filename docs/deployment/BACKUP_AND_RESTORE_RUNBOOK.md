# VetConnect — Backup and Restore Runbook

> Canonical reference: `docs/operations/BACKUP_AND_RESTORE.md` and `docs/operations/DISASTER_RECOVERY.md`.

## 1. Recovery Objectives (Private Beta / MVP)

| Metric | Target | Basis |
|---|---|---|
| **RPO (Recovery Point Objective)** | **24 hours** | Daily verified backup (`vetconnect-backup.timer`) |
| **RTO (Recovery Time Objective)** | **4 hours** | Clean host provisioning + DB & uploads restore + verification |
| **Local Retention** | **7 verified runs** | `RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7` |
| **Offsite Retention** | **30 days** | Encrypted archive (`gpg`/`age`), `ENCRYPTION_MODE=none` is blocked |

## 2. Backup Components & Scripts

- **Unified Backup:** `scripts/backup/backup-all.sh` (PostgreSQL `pg_dump -Fc` + uploads `tar.gz` + SHA-256 `manifest.env`, mode `700`/`600`).
- **Scheduled Job:** `scripts/ops/backup-job.sh` (holds canonical lock `.backup.lock`, updates `.last-backup.env`, sends `CRITICAL` alert on failure).
- **Offline Verification:** `scripts/backup/verify-backup.sh <run_dir>` (verifies manifest, SHA-256 checksums, `pg_restore --list`, and `tar -tzf`).
- **Offsite Sync:** `scripts/backup/offsite.sh` (encrypts and uploads to S3/rclone/local offsite; verifies remote checksum).

## 3. Manual Backup Execution

```bash
set -a; . /etc/vetconnect/backup.env; set +a
bash scripts/ops/backup-job.sh
```

## 4. Restore Procedure (Isolated / Clean Target Only)

> **Safety Rule:** Never restore directly over a live production database or original uploads directory. Restore scripts refuse protected DB names (`vetconnect`, `postgres`) and port `5432` by default unless explicitly targeting a clean recovery host.

1. Verify the backup archive first:

```bash
bash scripts/backup/verify-backup.sh /var/backups/vetconnect/<run_id>
# If recovering from offsite:
# bash scripts/backup/offsite.sh fetch <run_id>.tar.enc /tmp/recovered
# bash scripts/backup/verify-backup.sh /tmp/recovered/<run_id>
```

2. Restore PostgreSQL into a clean PostgreSQL 16 instance:

```bash
bash scripts/backup/restore-postgres.sh \
  --file /var/backups/vetconnect/<run_id>/database-*.dump \
  --target-db vetconnect_restored \
  --port 5433 \
  --confirm
```

3. Restore uploads into a clean directory:

```bash
bash scripts/backup/restore-uploads.sh \
  --file /var/backups/vetconnect/<run_id>/uploads-*.tar.gz \
  --target-dir /var/lib/vetconnect/livestock-photos-restored \
  --confirm
```

4. Validate restored row counts, Liquibase `databasechangelog`, and sample file checksums before switching traffic.

## 5. Verification Drill

Run the automated disposable drill (never touches production data):

```bash
bash scripts/ops/dr-drill.sh --port 55434
```
