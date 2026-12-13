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
                        [--min-keep N] [--require-offsite] [--dry-run]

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
  - --require-offsite skips runs without a VERIFIED offsite.env marker
  - age is taken from BACKUP_TIMESTAMP, not the directory mtime
EOF
}

BACKUP_DIR="${BACKUP_ROOT:-$(default_backup_root)}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
MIN_KEEP="${MIN_VERIFIED_BACKUPS:-7}"
DRY_RUN="${DRY_RUN:-0}"
REQUIRE_OFFSITE="${REQUIRE_OFFSITE:-0}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="${2:?missing value}"; shift 2 ;;
    --retention-days) RETENTION_DAYS="${2:?missing value}"; shift 2 ;;
    --min-keep) MIN_KEEP="${2:?missing value}"; shift 2 ;;
    --require-offsite) REQUIRE_OFFSITE=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

# Retention follows the deployment policy: if offsite copies are enabled, a
# run without a VERIFIED receipt must never be deleted, even when an operator
# forgets --require-offsite on a manual prune.
if [[ "${OFFSITE_ENABLED:-0}" == "1" && "$REQUIRE_OFFSITE" != "1" ]]; then
  log "OFFSITE_ENABLED=1: enabling --require-offsite for this prune"
  REQUIRE_OFFSITE=1
elif [[ "$REQUIRE_OFFSITE" != "1" ]]; then
  log "hint: pass --require-offsite (or set OFFSITE_ENABLED=1) when offsite copies are mandatory"
fi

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
  if [[ "$REQUIRE_OFFSITE" == "1" ]]; then
    offsite_marker="$BACKUP_ABS/$name/offsite.env"
    if [[ ! -f "$offsite_marker" || "$(manifest_get OFFSITE_STATUS "$offsite_marker")" != "VERIFIED" ]]; then
      log "keeping $name: no VERIFIED offsite copy"
      continue
    fi
    # The receipt must belong to this run. A stale or copied receipt from
    # another backup must never make this one eligible for deletion.
    run_identity="$(manifest_get BACKUP_ID "$manifest")"
    [[ -n "$run_identity" ]] || run_identity="$name"
    receipt_identity="$(manifest_get RUN_ID "$offsite_marker")"
    if [[ "$receipt_identity" != "$run_identity" ]]; then
      log "keeping $name: offsite receipt belongs to ${receipt_identity:-unknown}"
      continue
    fi
  fi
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
  # Age comes from the manifest timestamp. The canonical offsite receipt is
  # written inside the run directory after the backup, so a directory mtime
  # would silently extend retention every time an upload succeeded.
  run_ts="$(manifest_get BACKUP_TIMESTAMP "$target/manifest.env")"
  if [[ -n "$run_ts" ]]; then
    run_epoch="$(date -u -d "$run_ts" +%s 2>/dev/null || true)"
  else
    run_epoch=""
  fi
  if [[ -z "$run_epoch" ]]; then
    run_epoch="$(stat -c %Y "$target")"
  fi
  if (( run_epoch >= CUTOFF )); then
    continue
  fi
  if [[ "$DRY_RUN" == "1" ]]; then
    log "[dry-run] would remove: $target"
  else
    log "removing expired backup: $target"
    rm -rf -- "$target"
  fi
done
