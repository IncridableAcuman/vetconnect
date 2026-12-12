#!/usr/bin/env bash
# Retention for verified VetConnect backup runs. Separate from backup creation.
# Only removes directories named vetconnect-backup-* whose manifest says SUCCESS.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Usage: prune-backups.sh [--backup-dir DIR] [--retention-days N]
                        [--min-keep N] [--dry-run]

Defaults:
  BACKUP_ROOT            /var/backups/vetconnect
  RETENTION_DAYS         7
  MIN_VERIFIED_BACKUPS   7
  Dry run                off

Safety:
  - only vetconnect-backup-* directories with BACKUP_STATUS=SUCCESS
  - always keeps the newest MIN_VERIFIED_BACKUPS
  - never deletes the only verified backup
  - never touches paths outside the backup directory
EOF
}

BACKUP_DIR="${BACKUP_ROOT:-$(default_backup_root)}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
MIN_KEEP="${MIN_VERIFIED_BACKUPS:-7}"
DRY_RUN="${DRY_RUN:-0}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="${2:?missing value}"; shift 2 ;;
    --retention-days) RETENTION_DAYS="${2:?missing value}"; shift 2 ;;
    --min-keep) MIN_KEEP="${2:?missing value}"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_positive_int RETENTION_DAYS "$RETENTION_DAYS"
require_positive_int MIN_KEEP "$MIN_KEEP"
[[ -d "$BACKUP_DIR" ]] || die "backup directory does not exist: $BACKUP_DIR"
BACKUP_ABS="$(realpath -m "$BACKUP_DIR")"
NOW="$(date -u +%s)"
CUTOFF=$(( NOW - RETENTION_DAYS * 86400 ))

mapfile -t RUNS < <(
  find "$BACKUP_ABS" -mindepth 1 -maxdepth 1 -type d -name 'vetconnect-backup-*' \
    -printf '%f\n' | sort
)

VERIFIED=()
for name in "${RUNS[@]}"; do
  manifest="$BACKUP_ABS/$name/manifest.env"
  [[ -f "$manifest" ]] || continue
  [[ "$(manifest_get BACKUP_STATUS "$manifest")" == "SUCCESS" ]] || continue
  VERIFIED+=("$name")
done

TOTAL="${#VERIFIED[@]}"
if (( TOTAL == 0 )); then
  log "no verified backups found in $BACKUP_ABS"
  exit 0
fi

KEEP_COUNT="$MIN_KEEP"
(( KEEP_COUNT <= TOTAL )) || KEEP_COUNT="$TOTAL"
log "verified backups: $TOTAL; keeping newest: $KEEP_COUNT; retention: ${RETENTION_DAYS}d"

for (( i = 0; i < TOTAL - KEEP_COUNT; i++ )); do
  name="${VERIFIED[$i]}"
  target="$BACKUP_ABS/$name"
  TARGET_ABS="$(realpath -m "$target")"
  [[ "$TARGET_ABS" == "$BACKUP_ABS/"* ]] || die "refusing path outside backup directory: $TARGET_ABS"
  mtime="$(stat -c %Y "$target")"
  if (( mtime >= CUTOFF )); then
    continue
  fi
  if [[ "$DRY_RUN" == "1" ]]; then
    log "[dry-run] would remove: $target"
  else
    log "removing expired backup: $target"
    rm -rf -- "$target"
  fi
done
