#!/usr/bin/env bash
# Fails when the latest backup is missing, failed, or older than the RPO.
#
# Environment:
#   BACKUP_ROOT   default /var/backups/vetconnect
#   RPO_HOURS     default 24 (initial operational target, see the C5.2 report)
#
# Exit: 0 healthy, 1 unhealthy. Prints `key=value` lines for humans/CI.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

BACKUP_ROOT="${BACKUP_ROOT:-$(default_backup_root)}"
RPO_HOURS="${RPO_HOURS:-24}"
STATUS_FILE="$BACKUP_ROOT/.last-backup.env"

STATUS="MISSING"
RUN_DIR=""
STAMP=""
if [[ -f "$STATUS_FILE" ]]; then
  STATUS="$(manifest_get BACKUP_STATUS "$STATUS_FILE")"
  RUN_DIR="$(manifest_get BACKUP_RUN_DIR "$STATUS_FILE")"
  STAMP="$(manifest_get BACKUP_TIMESTAMP "$STATUS_FILE")"
fi

LATEST_TS=0
# The canonical timestamp comes from the status file. A directory mtime is
# misleading because the offsite receipt is written inside the run.
if [[ -n "$STAMP" ]]; then
  LATEST_TS="$(date -u -d "$STAMP" +%s 2>/dev/null || echo 0)"
fi
if (( LATEST_TS == 0 )) && [[ -n "$RUN_DIR" && -d "$RUN_DIR" ]]; then
  LATEST_TS="$(stat -c %Y "$RUN_DIR")"
elif (( LATEST_TS == 0 )) && [[ -d "$BACKUP_ROOT" ]]; then
  latest="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name 'vetconnect-backup-*' -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2 || true)"
  if [[ -n "$latest" ]]; then
    LATEST_TS="$(stat -c %Y "$latest")"
    RUN_DIR="$latest"
  fi
fi

NOW="$(date -u +%s)"
if (( LATEST_TS > 0 )); then
  AGE=$(( NOW - LATEST_TS ))
else
  AGE=-1
fi
RPO_SECONDS=$(( RPO_HOURS * 3600 ))

printf 'backup_status=%s\n' "${STATUS:-MISSING}"
printf 'backup_run_dir=%s\n' "$RUN_DIR"
printf 'backup_age_seconds=%s\n' "$AGE"
printf 'rpo_seconds=%s\n' "$RPO_SECONDS"

if [[ "$STATUS" != "SUCCESS" ]]; then
  printf 'result=UNHEALTHY reason=last_status_%s\n' "${STATUS:-MISSING}"
  exit 1
fi
if (( AGE < 0 || AGE > RPO_SECONDS )); then
  printf 'result=UNHEALTHY reason=older_than_rpo\n'
  exit 1
fi

printf 'result=HEALTHY\n'
