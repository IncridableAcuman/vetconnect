#!/usr/bin/env bash
# Re-verifies a completed backup run directory without touching the source.
#
# Checks:
#   - manifest.env has BACKUP_STATUS=SUCCESS
#   - database dump SHA-256 matches the manifest and is readable by pg_restore
#   - uploads archive SHA-256 matches the manifest and is listable by tar
#   - .sha256 sidecars (when present) match the artifacts
#
# Usage: verify-backup.sh RUN_DIR
# Exit: 0 verified, 1 failed.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

case "${1:-}" in
  -h|--help)
    cat <<'EOF'
Usage: verify-backup.sh RUN_DIR

Checks a completed backup run without touching the source: manifest status,
RUN_ID binding of both component manifests, SHA-256 of every artifact,
.sha256 sidecars, pg_restore readability and tar readability.

Exit status: 0 verified, 1 failed.
EOF
    exit 0
    ;;
esac

RUN_DIR="${1:-}"
[[ -n "$RUN_DIR" ]] || die "usage: verify-backup.sh RUN_DIR"
[[ -d "$RUN_DIR" ]] || die "backup run directory not found: $RUN_DIR"
RUN_ABS="$(cd "$RUN_DIR" && pwd -P)"
MANIFEST="$RUN_ABS/manifest.env"
[[ -f "$MANIFEST" ]] || die "manifest not found: $MANIFEST"

STATUS="$(manifest_get BACKUP_STATUS "$MANIFEST")"
[[ "$STATUS" == "SUCCESS" ]] || die "backup run is not SUCCESS: ${STATUS:-missing}"

RUN_ID="$(manifest_get RUN_ID "$MANIFEST")"
[[ -n "$RUN_ID" ]] || die "manifest has no RUN_ID"; 

DB_NAME="$(manifest_get DATABASE_BACKUP_FILE "$MANIFEST")"
UP_NAME="$(manifest_get UPLOADS_BACKUP_FILE "$MANIFEST")"
DB_SHA="$(manifest_get DATABASE_SHA256 "$MANIFEST")"
UP_SHA="$(manifest_get UPLOADS_SHA256 "$MANIFEST")"

[[ -n "$DB_NAME" && -f "$RUN_ABS/$DB_NAME" ]] || die "database artifact missing"
[[ -n "$UP_NAME" && -f "$RUN_ABS/$UP_NAME" ]] || die "uploads artifact missing"
[[ -n "$DB_SHA" && -n "$UP_SHA" ]] || die "manifest is missing checksums"

[[ "$(sha256_file "$RUN_ABS/$DB_NAME")" == "$DB_SHA" ]] || die "database checksum mismatch"
[[ "$(sha256_file "$RUN_ABS/$UP_NAME")" == "$UP_SHA" ]] || die "uploads checksum mismatch"

for sidecar in "$RUN_ABS"/*.sha256; do
  [[ -e "$sidecar" ]] || continue
  ( cd "$RUN_ABS" && sha256sum -c "$(basename "$sidecar")" >/dev/null ) \
    || die "sidecar checksum verification failed: $(basename "$sidecar")"
done

pg_restore --list "$RUN_ABS/$DB_NAME" >/dev/null || die "database dump is not readable by pg_restore"
tar -tzf "$RUN_ABS/$UP_NAME" >/dev/null || die "uploads archive is not readable by tar"

# If an offsite receipt exists it must be canonical and belong to this run.
OFFSITE_MARKER="$RUN_ABS/offsite.env"
if [[ -f "$OFFSITE_MARKER" ]]; then
  [[ "$(manifest_get OFFSITE_STATUS "$OFFSITE_MARKER")" == "VERIFIED" ]] \
    || die "offsite receipt is not VERIFIED"
  [[ "$(manifest_get RUN_ID "$OFFSITE_MARKER")" == "$RUN_ID" ]] \
    || die "offsite receipt belongs to a different run"
fi

# Component manifests must agree with the run they were found in.
for component in "${RUN_ABS}/${DB_NAME}.manifest" "${RUN_ABS}/${UP_NAME}.manifest"; do
  [[ -f "$component" ]] || continue
  [[ "$(manifest_get RUN_ID "$component")" == "$RUN_ID" ]] \
    || die "component manifest is bound to a different run: $(basename "$component")"
  [[ "$(manifest_get BACKUP_STATUS "$component")" == "VERIFIED" ]] \
    || die "component manifest is not VERIFIED: $(basename "$component")"
done

log "backup verified: $RUN_ABS (run_id=$RUN_ID)"
