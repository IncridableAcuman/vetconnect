#!/usr/bin/env bash
# Shared backup status contract for every backup entry point.
# Sourced, never executed directly.
#
# The status file is read by scripts/ops/collect-metrics.sh and by monitoring.
# It is written atomically so a reader never sees a half-written file, and it
# is marked RUNNING before any backup work so a crashed job cannot leave an old
# SUCCESS looking like a fresh one.
#
# Contract (KEY=value, one per line; no credentials are ever written):
#   BACKUP_STATUS=SUCCESS|FAILED|RUNNING
#   BACKUP_TIMESTAMP=<UTC ISO-8601>
#   BACKUP_RUN_ID=<manifest BACKUP_ID or empty>
#   BACKUP_RUN_DIR=<absolute run directory or empty>
#   OFFSITE_STATUS=VERIFIED|SKIPPED|FAILED|PENDING
#   VERIFY_STATUS=VERIFIED|FAILED|PENDING
#
# This is the only backup status contract. Every entry point writes it, and
# monitoring (check-health.sh, check-backup-health.sh, collect-metrics.sh)
# reads it. A missing file means "no run has ever completed".

# write_backup_status FILE STATUS RUN_ID RUN_DIR OFFSITE_STATUS [VERIFY_STATUS]
write_backup_status() {
  local file="$1" status="$2" run_id="${3:-}" run_dir="${4:-}" offsite="${5:-PENDING}"
  local verify="${6:-PENDING}"
  local dir tmp
  dir="$(dirname "$file")"
  mkdir -p "$dir"
  tmp="$(mktemp "${file}.tmp.XXXXXX")"
  {
    printf 'BACKUP_STATUS=%s\n' "$status"
    printf 'BACKUP_TIMESTAMP=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf 'BACKUP_RUN_ID=%s\n' "$run_id"
    printf 'BACKUP_RUN_DIR=%s\n' "$run_dir"
    printf 'OFFSITE_STATUS=%s\n' "$offsite"
    printf 'VERIFY_STATUS=%s\n' "$verify"
  } > "$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$file"
}
