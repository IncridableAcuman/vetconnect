#!/usr/bin/env bash
# Creates and verifies a PostgreSQL custom-format backup.
#
# Connection comes exclusively from libpq environment variables
# (PGHOST, PGPORT, PGDATABASE, PGUSER, optional PGPASSWORD/.pgpass).
# The password is never placed in arguments or logs.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Usage: backup-postgres.sh [--backup-dir DIR] [--label LABEL]

Required environment:
  PGDATABASE   database to dump
  PGUSER       database user
  PGHOST       database host (default: 127.0.0.1)
  PGPORT       database port (default: 5432)
  PGPASSWORD   optional; prefer ~/.pgpass or a protected env file

Optional environment:
  BACKUP_ROOT  default destination when --backup-dir is omitted
  PGPASSFILE   protected libpq password file

Output: absolute path of the verified .dump file on stdout.
EOF
}

BACKUP_DIR="${BACKUP_DIR:-}"
LABEL="${BACKUP_LABEL:-database}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="${2:?missing value}"; shift 2 ;;
    --label) LABEL="${2:?missing value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_cmd pg_dump
require_cmd pg_restore
require_cmd sha256sum
require_var PGDATABASE
require_var PGUSER
export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
export PGDATABASE PGUSER
if [[ -n "${PGPASSWORD:-}" ]]; then
  export PGPASSWORD
fi
if [[ -n "${PGPASSFILE:-}" ]]; then
  export PGPASSFILE
fi

# A newer pg_dump can emit SET options an older server cannot restore (for
# example transaction_timeout from PG18 into PG16). Require matching majors.
DUMP_MAJOR="$(pg_dump --version | awk '{print $3}' | cut -d. -f1)"
if command -v psql >/dev/null 2>&1; then
  SERVER_VERSION_NUM="$(psql --dbname="$PGDATABASE" --tuples-only --no-align \
    --command='SHOW server_version_num')" \
    || die "could not determine PostgreSQL server version"
  SERVER_MAJOR=$(( SERVER_VERSION_NUM / 10000 ))
  [[ "$DUMP_MAJOR" == "$SERVER_MAJOR" ]] \
    || die "pg_dump major ($DUMP_MAJOR) must match server major ($SERVER_MAJOR)"
else
  log "WARNING: psql not found; cannot verify pg_dump/server major compatibility"
fi

BACKUP_DIR="${BACKUP_DIR:-$(default_backup_root)}"
safe_mkdir "$BACKUP_DIR"
# Also frees the operator from a partially written dump when the disk is full.
require_free_space "$BACKUP_DIR" "${MIN_FREE_DISK_MB:-1024}"

# Canonical lock: a manual run must not overlap a scheduled run in the same
# backup root. A parent backup-all.sh already owns it and exports BACKUP_LOCK_HELD.
LOCK_FILE="$BACKUP_DIR/.backup.lock"
if [[ "${BACKUP_LOCK_HELD:-0}" == "1" ]]; then
  log "canonical backup lock already held by the parent process"
else
  acquire_lock "$LOCK_FILE" || exit 75
  export BACKUP_LOCK_HELD=1
fi

TIMESTAMP="$(utc_timestamp)"
BACKUP_ID="database-${TIMESTAMP}-${LABEL}"
OUT="$BACKUP_DIR/${BACKUP_ID}.dump"
TMP="${OUT}.partial"

[[ ! -e "$OUT" ]] || die "refusing to overwrite existing backup: $OUT"
trap 'rm -f "$TMP"' EXIT

log "creating PostgreSQL backup: database=$PGDATABASE host=$PGHOST port=$PGPORT"
pg_dump --format=custom --file="$TMP" --dbname="$PGDATABASE"

# Verification is separate from creation: a dump is not a backup until it can
# be listed by pg_restore.
log "verifying backup with pg_restore --list"
pg_restore --list "$TMP" >/dev/null || die "pg_restore could not read the generated dump"

mv "$TMP" "$OUT"
chmod 600 "$OUT"
SIZE="$(file_size "$OUT")"
SHA="$(sha256_file "$OUT")"
printf '%s  %s\n' "$SHA" "$(basename "$OUT")" > "${OUT}.sha256"
chmod 600 "${OUT}.sha256"

MANIFEST="${OUT}.manifest"
{
  printf 'BACKUP_FORMAT_VERSION=2\n'
  printf 'BACKUP_ID=%s\n' "$BACKUP_ID"
  # Binds this artifact to the unified run that produced it (standalone when
  # the script is used on its own).
  printf 'RUN_ID=%s\n' "${BACKUP_RUN_ID:-standalone}"
  printf 'BACKUP_KIND=postgresql\n'
  printf 'BACKUP_TIMESTAMP=%s\n' "$(iso_now)"
  printf 'DATABASE_NAME=%s\n' "$PGDATABASE"
  printf 'DATABASE_HOST=%s\n' "$PGHOST"
  printf 'DATABASE_PORT=%s\n' "$PGPORT"
  printf 'BACKUP_FILE=%s\n' "$(basename "$OUT")"
  printf 'SIZE_BYTES=%s\n' "$SIZE"
  printf 'SHA256=%s\n' "$SHA"
  printf 'STATUS=VERIFIED\n'
  printf 'BACKUP_STATUS=VERIFIED\n'
  printf 'VERIFIED_WITH=pg_restore --list\n'
} > "$MANIFEST"
chmod 600 "$MANIFEST"

log "PostgreSQL backup verified: $OUT (${SIZE} bytes)"
printf '%s\n' "$OUT"
