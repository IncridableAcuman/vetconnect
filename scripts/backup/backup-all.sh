#!/usr/bin/env bash
# Unified backup entry point: PostgreSQL + uploads, both verified, one manifest.
#
# Any component failure marks the whole run FAILED and exits non-zero.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Usage: backup-all.sh [--backup-dir DIR] [--uploads-dir DIR] [--label LABEL]

Required environment:
  PGDATABASE, PGUSER           PostgreSQL connection
  UPLOADS_DIR                  actual uploads directory
  PGHOST, PGPORT               optional (default 127.0.0.1:5432)
  PGPASSWORD / PGPASSFILE      optional, never logged

Optional environment:
  BACKUP_ROOT                  default destination root
  MIN_FREE_DISK_MB             free space that must remain after the backup (1024)
  BACKUP_LOCK_HELD=1           set by a parent entry point that owns the lock

Output: the created run directory on stdout.
EOF
}

BACKUP_DIR="${BACKUP_DIR:-}"
UPLOADS_DIR="${UPLOADS_DIR:-}"
LABEL="${BACKUP_LABEL:-manual}"
MIN_FREE_DISK_MB="${MIN_FREE_DISK_MB:-1024}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="${2:?missing value}"; shift 2 ;;
    --uploads-dir) UPLOADS_DIR="${2:?missing value}"; shift 2 ;;
    --label) LABEL="${2:?missing value}"; shift 2 ;;
    --min-free-mb) MIN_FREE_DISK_MB="${2:?missing value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_cmd pg_restore
require_cmd tar
require_cmd sha256sum
require_var PGDATABASE
require_var PGUSER
require_var UPLOADS_DIR
export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGDATABASE PGUSER UPLOADS_DIR
if [[ -n "${PGPASSWORD:-}" ]]; then export PGPASSWORD; fi
if [[ -n "${PGPASSFILE:-}" ]]; then export PGPASSFILE; fi

BACKUP_DIR="${BACKUP_DIR:-$(default_backup_root)}"
safe_mkdir "$BACKUP_DIR"
require_free_space "$BACKUP_DIR" "$MIN_FREE_DISK_MB"

# One run at a time per backup directory, using the canonical lock shared by
# every entry point (scripts/ops/backup-job.sh, run-scheduled-backup.sh) and by
# manual invocations. A parent entry point that already holds the lock exports
# BACKUP_LOCK_HELD=1, so the child does not deadlock against its own parent.
# The lock path is fixed: an environment override could silently split mutual
# exclusion between the scheduled job and a manual run.
LOCK_FILE="$BACKUP_DIR/.backup.lock"
if [[ "${BACKUP_LOCK_HELD:-0}" == "1" ]]; then
  log "canonical backup lock already held by the parent process"
else
  acquire_lock "$LOCK_FILE" || exit 75
  export BACKUP_LOCK_HELD=1
fi

TIMESTAMP="$(utc_timestamp)"
BACKUP_ID="vetconnect-backup-${TIMESTAMP}"
RUN_DIR="$BACKUP_DIR/$BACKUP_ID"
MANIFEST="$RUN_DIR/manifest.env"
DB_FILE=""
UPLOADS_FILE=""
STATUS="FAILED"
MANIFEST_WRITTEN=0

write_manifest() {
  local db_size="UNKNOWN" db_sha="UNKNOWN" up_size="UNKNOWN" up_sha="UNKNOWN"
  if [[ -n "$DB_FILE" && -f "$DB_FILE" ]]; then
    db_size="$(file_size "$DB_FILE")"
    db_sha="$(sha256_file "$DB_FILE")"
  fi
  if [[ -n "$UPLOADS_FILE" && -f "$UPLOADS_FILE" ]]; then
    up_size="$(file_size "$UPLOADS_FILE")"
    up_sha="$(sha256_file "$UPLOADS_FILE")"
  fi
  {
    printf 'BACKUP_FORMAT_VERSION=2\n'
    printf 'BACKUP_ID=%s\n' "$BACKUP_ID"
    printf 'RUN_ID=%s\n' "$BACKUP_ID"
    printf 'BACKUP_TIMESTAMP=%s\n' "$(iso_now)"
    printf 'BACKUP_STATUS=%s\n' "$STATUS"
    printf 'BACKUP_COMPONENTS=postgresql,uploads\n'
    printf 'DATABASE_NAME=%s\n' "$PGDATABASE"
    printf 'DATABASE_HOST=%s\n' "$PGHOST"
    printf 'DATABASE_PORT=%s\n' "$PGPORT"
    printf 'DATABASE_BACKUP_FILE=%s\n' "$(basename "${DB_FILE:-}")"
    printf 'DATABASE_SIZE_BYTES=%s\n' "$db_size"
    printf 'DATABASE_SHA256=%s\n' "$db_sha"
    printf 'UPLOADS_SOURCE=%s\n' "$UPLOADS_DIR"
    printf 'UPLOADS_BACKUP_FILE=%s\n' "$(basename "${UPLOADS_FILE:-}")"
    printf 'UPLOADS_SIZE_BYTES=%s\n' "$up_size"
    printf 'UPLOADS_SHA256=%s\n' "$up_sha"
  } > "$MANIFEST"
  chmod 600 "$MANIFEST"
  MANIFEST_WRITTEN=1
}

on_exit() {
  local rc=$?
  if (( rc != 0 )) && (( MANIFEST_WRITTEN == 0 )) && [[ -d "$RUN_DIR" ]]; then
    STATUS="FAILED"
    write_manifest
  fi
  return "$rc"
}
trap on_exit EXIT

[[ ! -e "$RUN_DIR" ]] || die "refusing to overwrite existing backup run: $RUN_DIR"
safe_mkdir "$RUN_DIR"

log "backup run: $RUN_DIR"
export BACKUP_RUN_ID="$BACKUP_ID"
DB_FILE="$(BACKUP_DIR="$RUN_DIR" BACKUP_LABEL="$LABEL" bash "$SCRIPT_DIR/backup-postgres.sh")"
UPLOADS_FILE="$(BACKUP_DIR="$RUN_DIR" bash "$SCRIPT_DIR/backup-uploads.sh")"

# Re-verify the combined artifacts before declaring the run complete.
log "re-verifying combined backup artifacts"
[[ -f "$DB_FILE" ]] || die "database artifact missing: $DB_FILE"
[[ -f "$UPLOADS_FILE" ]] || die "uploads artifact missing: $UPLOADS_FILE"
pg_restore --list "$DB_FILE" >/dev/null || die "database artifact failed pg_restore --list"
tar -tzf "$UPLOADS_FILE" >/dev/null || die "uploads artifact failed tar -tzf"

EXPECTED_DB_SHA="$(manifest_get SHA256 "${DB_FILE}.manifest")"
EXPECTED_UP_SHA="$(manifest_get SHA256 "${UPLOADS_FILE}.manifest")"
[[ "$(sha256_file "$DB_FILE")" == "$EXPECTED_DB_SHA" ]] || die "database checksum mismatch"
[[ "$(sha256_file "$UPLOADS_FILE")" == "$EXPECTED_UP_SHA" ]] || die "uploads checksum mismatch"

# Both artifacts must belong to this run: a database dump from one run and an
# uploads archive from another would restore to a mismatched state.
[[ "$(manifest_get RUN_ID "${DB_FILE}.manifest")" == "$BACKUP_ID" ]] \
  || die "database artifact does not belong to run $BACKUP_ID"
[[ "$(manifest_get RUN_ID "${UPLOADS_FILE}.manifest")" == "$BACKUP_ID" ]] \
  || die "uploads artifact does not belong to run $BACKUP_ID"
[[ "$(manifest_get BACKUP_STATUS "${DB_FILE}.manifest")" == "VERIFIED" ]] \
  || die "database artifact manifest is not VERIFIED"
[[ "$(manifest_get BACKUP_STATUS "${UPLOADS_FILE}.manifest")" == "VERIFIED" ]] \
  || die "uploads artifact manifest is not VERIFIED"

STATUS="SUCCESS"
write_manifest
trap - EXIT

log "backup complete and verified: $MANIFEST"
printf '%s\n' "$RUN_DIR"
