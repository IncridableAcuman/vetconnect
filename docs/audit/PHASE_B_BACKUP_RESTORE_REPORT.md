# Phase B — Backup & Restore Report

**Date:** 2026-12-12
**Scope:** DEP-05 (PostgreSQL + uploads backup, restore drill, retention, runbook)
**Status:** COMPLETE
**Commit created:** No

## 1. Initial audit

| Item | Verified configuration |
|---|---|
| Dev database volume | `vetconnect_postgres_data` → `/var/lib/postgresql/data` |
| Dev uploads volume | `vetconnect_livestock_photos` → `/var/lib/vetconnect/livestock-photos` |
| Production database volume | `vetconnect-prod_postgres_data` → `/var/lib/postgresql/data` |
| Production uploads volume | `vetconnect-prod_livestock_photos` → `/var/lib/vetconnect/livestock-photos` |
| Database name | `vetconnect` by default in both Compose files |
| Upload storage setting | `LIVESTOCK_STORAGE_ROOT` / `livestock.storage-root` |
| Existing script conventions | No `scripts/` directory existed before this phase |
| Host tooling | `pg_dump`/`pg_restore`/`psql` 18 available; PostgreSQL 16 client binaries also installed at `/usr/lib/postgresql/16/bin` |

No secrets are reproduced here. The existing development database and volumes were not read, written or mounted.

## 2. Files created/modified

### Created
| Path | Purpose |
|---|---|
| `scripts/backup/lib.sh` | Shared logging, manifest, checksum and path helpers |
| `scripts/backup/backup-postgres.sh` | `pg_dump -Fc` + `pg_restore --list` verification + manifest |
| `scripts/backup/backup-uploads.sh` | Verified `tar.gz` of the configured uploads directory |
| `scripts/backup/backup-all.sh` | Unified entry point with combined manifest and fail-closed status |
| `scripts/backup/restore-postgres.sh` | Guarded restore into an explicit disposable database |
| `scripts/backup/restore-uploads.sh` | Checksum/traversal-checked restore into a separate directory |
| `scripts/backup/prune-backups.sh` | Retention with dry-run and minimum verified-backup protection |
| `docs/operations/BACKUP_AND_RESTORE.md` | Operator runbook |
| `docs/audit/PHASE_B_BACKUP_RESTORE_REPORT.md` | This report |

### Modified
None. No application code, migration, Compose file or existing document was changed.

## 3. Backup verification

A unified backup was created against a synthetic PostgreSQL 16 source database and a representative uploads tree:

| Artifact | Size | SHA-256 | Verification |
|---|---:|---|---|
| `database-20261212T073758Z-drill.dump` | 11,286 bytes | `57bae0628e934181bf0824a2fc43432805ade4d64a4fbcf50606b44b09c35568` | `pg_restore --list` OK; `sha256sum -c` OK |
| `uploads-20261212T073758Z.tar.gz` | 363 bytes | `e2d03bf876455580cc274ec8a026a91cdce63355bfd2447cf0d2ea0c3048c636` | `tar -tzf` OK; `sha256sum -c` OK |
| Unified `manifest.env` | — | — | `BACKUP_STATUS=SUCCESS` |

Checksums are content-dependent and will differ for every new backup.

A failure-path check was also run with an unreachable database: `backup-all.sh` exited **1** and wrote `BACKUP_STATUS=FAILED` rather than reporting a partial backup as complete.

## 4. Restore drill

| Item | Value |
|---|---|
| Engine | Disposable `postgres:16-alpine` container |
| Isolation | Unique container name, `127.0.0.1:55433` only, no project volume |
| Source database | `phaseb_source` |
| Restore database | `phaseb_restore` (created empty, separate database) |
| Restore tool | `pg_restore --single-transaction --exit-on-error --no-owner --no-privileges` |
| Uploads restore destination | Separate temporary directory, not the source |

Restored row counts matched the source exactly:

| Entity | Source | Restored |
|---|---:|---:|
| users | 4 | 4 |
| veterinarian_profiles | 2 | 2 |
| pharmacy_branches | 2 | 2 |
| livestock_listings | 3 | 3 |
| livestock_listing_photos | 3 | 3 |
| provider_applications | 2 | 2 |
| moderation_actions | 2 | 2 |

Uploads verification:

- Source and restored file count: **4 / 4**.
- Per-file SHA-256 matched for every file.
- File modes and whole-second mtimes matched.
- A representative livestock photo (`livestock/<uuid>/photo1.png`) exists in the restored tree.
- The source uploads tree was hashed before and after the drill and was unchanged.

During the first drill attempt, host `pg_dump` 18 produced a dump that PostgreSQL 16 could not restore (`transaction_timeout`). The scripts now compare `pg_dump`/`pg_restore` and server major versions and fail early; the drill was rerun successfully with PostgreSQL 16 client binaries.

## 5. Retention

Policy defaults: `RETENTION_DAYS=7`, `MIN_VERIFIED_BACKUPS=7`.

| Check | Result |
|---|---|
| Default dry-run with 2 verified runs | Kept both (minimum 7); nothing listed |
| Dry-run with `--min-keep 1` | Listed only the expired synthetic verified run |
| Actual prune with `--min-keep 1` | Removed the expired synthetic run |
| Current verified run | Preserved |
| Synthetic `BACKUP_STATUS=FAILED` run | Preserved |
| File outside the backup directory | Preserved |

The retention script only considers `vetconnect-backup-*` directories with a `SUCCESS` manifest and validates the path prefix before deletion.

## 6. Validation

| Check | Result |
|---|---|
| Shell syntax (`bash -n` on all scripts) | **PASS** |
| `--help`/usage for all six entry points | **PASS** |
| PostgreSQL backup creation (isolated DB) | **PASS** |
| PostgreSQL backup integrity (`pg_restore --list`) | **PASS** |
| Uploads archive integrity (`tar -tzf`) | **PASS** |
| SHA-256 verification of both artifacts | **PASS** |
| Isolated PostgreSQL restore + row counts | **PASS** |
| Uploads restore + file checksums/modes/mtimes | **PASS** |
| Protected database refusal (`vetconnect`) | **PASS** (exit 1) |
| Protected port refusal (`5432`) | **PASS** (exit 1) |
| Original uploads destination refusal | **PASS** (exit 1) |
| Path-traversal archive rejection | **PASS** (exit 1, nothing written) |
| Missing uploads directory handling | **PASS** (exit 1) |
| Retention dry-run | **PASS** |
| Unified backup failure manifest | **PASS** (`FAILED`, exit 1) |
| `git diff --check` | **PASS** (exit 0) |

The frontend/backend test suites were not rerun because no application code was changed.

## 7. Safety confirmation

- **Development database:** not connected to, modified or migrated.
- **Production stack:** not started.
- **Existing volumes:** not removed; the drill container used no project volume.
- **Original uploaded files:** not modified (checksums before/after matched).
- **Secrets:** no password or secret is committed, logged or documented. The drill used a passwordless localhost-only trust container.
- **Git:** no files staged or committed.
- **Disposable resources:** the drill container and temporary directories were created only for this phase and removed afterwards.

## 8. Remaining risks

- No WAL archiving / point-in-time recovery; backups are consistent logical dumps.
- No built-in encryption or off-host transfer; operators must add an encrypted off-host copy.
- `UPLOADS_DIR` (and production volume/network names) must be discovered by the operator from the actual Compose configuration.
- PostgreSQL client major version must match the server; the scripts now enforce this when `psql` is available.
- No scheduler is installed; cron/systemd setup requires explicit approval.
- Retention is based on directory mtime.
- Backup/restore under heavy production write load has not been load-tested.

## Completion criteria

| Criterion | Status |
|---|---|
| PostgreSQL backup created and verified | PASS |
| Uploads backup created and verified | PASS |
| Both checksums validated | PASS |
| Real isolated PostgreSQL restore succeeded | PASS |
| Uploads restored into a separate directory | PASS |
| Restored records and files verified | PASS |
| Retention dry-run works | PASS |
| Operational documentation complete | PASS |
| No existing project data damaged | PASS |

---

## Addendum 2026-12-12 — current repository state

This report remains as originally written; no further changes were made by this milestone. The working tree since then contains uncommitted changes from later phases (M06.4.1, M06.6A/M06.6B, Phase C1, and the M06.6B frontend E2E files). No commit was created by this phase; nothing is staged.
