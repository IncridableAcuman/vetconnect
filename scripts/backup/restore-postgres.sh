#!/usr/bin/env bash
# Restores a verified PostgreSQL custom-format backup into an explicitly
# named, disposable target database.
#
# Safety: refuses known project databases and the standard PostgreSQL port by
# default. It never drops or recreates the target database.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Usage:
  restore-postgres.sh --target-db NAME --confirm (--manifest FILE | --backup FILE)
                      [--checksum SHA256] [--allow-non-empty]

Required environment:
  PGUSER, PGHOST, PGPORT (PGPASSWORD or PGPASSFILE if needed)

Safety:
  - Refuses vetconnect, vetconnect_e2e, vetconnect_test, postgres, template*.
  - Refuses port 5432 unless ALLOW_PROTECTED_PORT_RESTORE=1.
  - Requires --confirm.
  - Refuses a non-empty target unless --allow-non-empty (then pg_restore
    --clean --if-exists is used inside the existing database).
EOF
}

TARGET_DB=""
MANIFEST=""
BACKUP=""
CHECKSUM=""
CONFIRM=0
ALLOW_NON_EMPTY=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-db) TARGET_DB="${2:?missing value}"; shift 2 ;;
    --manifest) MANIFEST="${2:?missing value}"; shift 2 ;;
    --backup) BACKUP="${2:?missing value}"; shift 2 ;;
    --checksum) CHECKSUM="${2:?missing value}"; shift 2 ;;
    --confirm) CONFIRM=1; shift ;;
    --allow-non-empty) ALLOW_NON_EMPTY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_cmd pg_restore
require_cmd psql
require_cmd sha256sum
require_var TARGET_DB
require_var PGUSER
export PGHOST="${PGHOST:-127.0.0.1}"
export PGPORT="${PGPORT:-5432}"
if [[ -n "${PGPASSWORD:-}" ]]; then export PGPASSWORD; fi
if [[ -n "${PGPASSFILE:-}" ]]; then export PGPASSFILE; fi

(( CONFIRM == 1 )) || die "--confirm is required for a restore"

PROTECTED_DATABASES="${PROTECTED_DATABASES:-vetconnect,vetconnect_e2e,vetconnect_test,postgres,template0,template1}"
PROTECTED_DB_PORTS="${PROTECTED_DB_PORTS:-5432}"

IFS=',' read -ra protected <<< "$PROTECTED_DATABASES"
for name in "${protected[@]}"; do
  name="${name// /}"
  [[ -n "$name" ]] || continue
  if [[ "$TARGET_DB" == "$name" ]]; then
    die "refusing to restore into protected database: $TARGET_DB"
  fi
done
if [[ -n "${PGDATABASE:-}" && "$TARGET_DB" == "$PGDATABASE" ]]; then
  die "refusing to restore into the source database: $TARGET_DB"
fi
IFS=',' read -ra protected_ports <<< "$PROTECTED_DB_PORTS"
for port in "${protected_ports[@]}"; do
  port="${port// /}"
  if [[ -n "$port" && "$PGPORT" == "$port" && "${ALLOW_PROTECTED_PORT_RESTORE:-0}" != "1" ]]; then
    die "refusing to restore on protected port $PGPORT (set ALLOW_PROTECTED_PORT_RESTORE=1 only after review)"
  fi
done

if [[ -n "$MANIFEST" ]]; then
  [[ -f "$MANIFEST" ]] || die "manifest not found: $MANIFEST"
  manifest_dir="$(cd "$(dirname "$MANIFEST")" && pwd)"
  file_name="$(manifest_get DATABASE_BACKUP_FILE "$MANIFEST")"
  [[ -n "$file_name" ]] || die "manifest has no DATABASE_BACKUP_FILE"
  BACKUP="$manifest_dir/$file_name"
  [[ -n "$CHECKSUM" ]] || CHECKSUM="$(manifest_get DATABASE_SHA256 "$MANIFEST")"
fi

[[ -n "$BACKUP" ]] || die "--backup or --manifest is required"
[[ -f "$BACKUP" ]] || die "backup not found: $BACKUP"
if [[ -z "$CHECKSUM" && -f "${BACKUP}.sha256" ]]; then
  CHECKSUM="$(awk '{print $1}' "${BACKUP}.sha256")"
fi
[[ -n "$CHECKSUM" ]] || die "a SHA-256 checksum is required (--checksum, manifest or .sha256 sidecar)"
ACTUAL_SHA="$(sha256_file "$BACKUP")"
[[ "$ACTUAL_SHA" == "$CHECKSUM" ]] || die "checksum mismatch for $BACKUP"

log "verifying target database connection: $TARGET_DB on $PGHOST:$PGPORT"
psql --dbname="$TARGET_DB" --tuples-only --no-align --command='SELECT 1' >/dev/null \
  || die "cannot connect to target database: $TARGET_DB"

RESTORE_MAJOR="$(pg_restore --version | awk '{print $3}' | cut -d. -f1)"
SERVER_VERSION_NUM="$(psql --dbname="$TARGET_DB" --tuples-only --no-align \
  --command='SHOW server_version_num')" \
  || die "could not determine target PostgreSQL server version"
SERVER_MAJOR=$(( SERVER_VERSION_NUM / 10000 ))
[[ "$RESTORE_MAJOR" == "$SERVER_MAJOR" ]] \
  || die "pg_restore major ($RESTORE_MAJOR) must match target server major ($SERVER_MAJOR)"

EXISTING_OBJECTS="$(psql --dbname="$TARGET_DB" --tuples-only --no-align --command="
  SELECT count(*) FROM information_schema.tables
  WHERE table_schema NOT IN ('pg_catalog','information_schema');")"
EXISTING_OBJECTS="${EXISTING_OBJECTS//[[:space:]]/}"
if [[ "$EXISTING_OBJECTS" != "0" && "$ALLOW_NON_EMPTY" != "1" ]]; then
  die "target database is not empty (${EXISTING_OBJECTS} tables); rerun with --allow-non-empty only if it is disposable"
fi

RESTORE_ARGS=(--dbname="$TARGET_DB" --host="$PGHOST" --port="$PGPORT" --username="$PGUSER"
  --no-owner --no-privileges --exit-on-error --single-transaction)
if [[ "$EXISTING_OBJECTS" != "0" ]]; then
  log "target is non-empty and --allow-non-empty was given; using --clean --if-exists"
  RESTORE_ARGS+=(--clean --if-exists)
fi

log "restoring $BACKUP into $TARGET_DB"
pg_restore "${RESTORE_ARGS[@]}" "$BACKUP"

TABLE_COUNT="$(psql --dbname="$TARGET_DB" --tuples-only --no-align --command="
  SELECT count(*) FROM information_schema.tables
  WHERE table_schema NOT IN ('pg_catalog','information_schema');")"
log "restore finished; target now has ${TABLE_COUNT//[[:space:]]/} user tables"
