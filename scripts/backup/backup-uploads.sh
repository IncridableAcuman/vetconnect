#!/usr/bin/env bash
# Backs up the persistent livestock uploads directory as a verified tar.gz.
#
# UPLOADS_DIR must point at the actual configured upload directory (in Docker:
# the mounted /var/lib/vetconnect/livestock-photos volume). This script only
# reads the source directory.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Usage: backup-uploads.sh [--uploads-dir DIR] [--backup-dir DIR]

Required environment:
  UPLOADS_DIR  actual uploads directory (or pass --uploads-dir)

Optional environment:
  BACKUP_ROOT  default destination when --backup-dir is omitted

Output: absolute path of the verified .tar.gz archive on stdout.
EOF
}

UPLOADS_DIR="${UPLOADS_DIR:-}"
BACKUP_DIR="${BACKUP_DIR:-}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --uploads-dir) UPLOADS_DIR="${2:?missing value}"; shift 2 ;;
    --backup-dir) BACKUP_DIR="${2:?missing value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_cmd tar
require_cmd gzip
require_cmd sha256sum
require_var UPLOADS_DIR

[[ -d "$UPLOADS_DIR" ]] || die "uploads directory does not exist: $UPLOADS_DIR"
[[ -r "$UPLOADS_DIR" && -x "$UPLOADS_DIR" ]] || die "uploads directory is not readable: $UPLOADS_DIR"
UPLOADS_DIR="$(cd "$UPLOADS_DIR" && pwd)"

BACKUP_DIR="${BACKUP_DIR:-$(default_backup_root)}"
safe_mkdir "$BACKUP_DIR"
require_free_space "$BACKUP_DIR" "${MIN_FREE_DISK_MB:-1024}"

# Canonical lock (see backup-postgres.sh); parent runs pass the lock down.
LOCK_FILE="$BACKUP_DIR/.backup.lock"
if [[ "${BACKUP_LOCK_HELD:-0}" == "1" ]]; then
  log "canonical backup lock already held by the parent process"
else
  acquire_lock "$LOCK_FILE" || exit 75
  export BACKUP_LOCK_HELD=1
fi

TIMESTAMP="$(utc_timestamp)"
BACKUP_ID="uploads-${TIMESTAMP}"
OUT="$BACKUP_DIR/${BACKUP_ID}.tar.gz"
TMP="${OUT}.partial"

[[ ! -e "$OUT" ]] || die "refusing to overwrite existing backup: $OUT"
trap 'rm -f "$TMP"' EXIT

log "creating uploads backup from: $UPLOADS_DIR"
# -p preserves permissions, tar preserves mtimes by default.
tar -C "$UPLOADS_DIR" -czpf "$TMP" .

log "verifying uploads archive listing"
tar -tzf "$TMP" >/dev/null || die "archive could not be listed"

mv "$TMP" "$OUT"
chmod 600 "$OUT"
SIZE="$(file_size "$OUT")"
SHA="$(sha256_file "$OUT")"
FILE_COUNT="$(tar -tzf "$OUT" | grep -vc '/$' || true)"
printf '%s  %s\n' "$SHA" "$(basename "$OUT")" > "${OUT}.sha256"
chmod 600 "${OUT}.sha256"

MANIFEST="${OUT}.manifest"
{
  printf 'BACKUP_FORMAT_VERSION=2\n'
  printf 'BACKUP_ID=%s\n' "$BACKUP_ID"
  printf 'RUN_ID=%s\n' "${BACKUP_RUN_ID:-standalone}"
  printf 'BACKUP_KIND=uploads\n'
  printf 'BACKUP_TIMESTAMP=%s\n' "$(iso_now)"
  printf 'UPLOADS_SOURCE=%s\n' "$UPLOADS_DIR"
  printf 'BACKUP_FILE=%s\n' "$(basename "$OUT")"
  printf 'SIZE_BYTES=%s\n' "$SIZE"
  printf 'FILE_COUNT=%s\n' "$FILE_COUNT"
  printf 'SHA256=%s\n' "$SHA"
  printf 'STATUS=VERIFIED\n'
  printf 'BACKUP_STATUS=VERIFIED\n'
  printf 'VERIFIED_WITH=tar -tzf\n'
} > "$MANIFEST"
chmod 600 "$MANIFEST"

log "uploads backup verified: $OUT (${SIZE} bytes, ${FILE_COUNT} files)"
printf '%s\n' "$OUT"
