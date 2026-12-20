#!/usr/bin/env bash
# Scheduled restore verification for VetConnect.
#
# Runs the canonical disaster recovery drill (scripts/ops/dr-drill.sh) against a
# disposable PostgreSQL 16 container and records the result in the shared
# status file read by collect-metrics.sh and the Prometheus rules.
#
# It never connects to the production database or volumes. The drill uses
# 127.0.0.1 and temporary directories only, and removes them when it ends.
#
# Usage: restore-verify.sh [--port PORT]
#
# Environment (normally from /etc/vetconnect/restore-verify.env, mode 600):
#   BACKUP_ROOT                 default /var/backups/vetconnect
#   RESTORE_VERIFY_ENV_FILE     env file to source if it exists
#   RESTORE_VERIFY_REPORT       report file (default <BACKUP_ROOT>/.restore-verify-report.env)
#   PG_BIN_DIR                  PostgreSQL 16 client tools directory
#
# Exit status: 0 verification passed, 75 another run holds the lock, 1 failed.
# The systemd unit declares SuccessExitStatus=75 so an overlap is not a failure.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../backup/lib.sh
source "$SCRIPT_DIR/../backup/lib.sh"

case "${1:-}" in
  -h|--help)
    sed -n '2,26p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
esac

ENV_FILE="${RESTORE_VERIFY_ENV_FILE:-/etc/vetconnect/restore-verify.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
fi

PORT="${DRILL_PORT:-55433}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --port) PORT="${2:?missing value}"; shift 2 ;;
    *) die "unknown argument: $1" ;;
  esac
done

BACKUP_ROOT="${BACKUP_ROOT:-$(default_backup_root)}"
STATUS_FILE="$BACKUP_ROOT/.last-restore-verify.env"
REPORT="${RESTORE_VERIFY_REPORT:-$BACKUP_ROOT/.restore-verify-report.env}"
DRILL="$SCRIPT_DIR/dr-drill.sh"
NOTIFY="$SCRIPT_DIR/notify.sh"

[[ -x "$DRILL" || -f "$DRILL" ]] || die "drill script not found: $DRILL"
require_cmd docker
safe_mkdir "$BACKUP_ROOT"

write_status() {
  local status="$1" checks="${2:-0}" failures="${3:-0}" tmp
  tmp="$(mktemp "${STATUS_FILE}.tmp.XXXXXX")"
  {
    printf 'RESTORE_VERIFY_STATUS=%s\n' "$status"
    printf 'RESTORE_VERIFY_TIMESTAMP=%s\n' "$(iso_now)"
    printf 'RESTORE_VERIFY_CHECKS=%s\n' "$checks"
    printf 'RESTORE_VERIFY_FAILURES=%s\n' "$failures"
  } > "$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$STATUS_FILE"
}

if ! acquire_lock "$BACKUP_ROOT/.restore-verify.lock"; then
  log "another restore verification job is running; skipping"
  exit 75
fi

write_status RUNNING 0 0
log "restore verification start: port=$PORT report=$REPORT"

set +e
bash "$DRILL" --port "$PORT" --report "$REPORT" >>"${BACKUP_ROOT}/.restore-verify.log" 2>&1
DRILL_RC=$?
set -e

CHECKS="$(manifest_get DRILL_CHECKS "$REPORT" 2>/dev/null || true)"
FAILURES="$(manifest_get DRILL_FAILURES "$REPORT" 2>/dev/null || true)"
RESULT="$(manifest_get DRILL_RESULT "$REPORT" 2>/dev/null || true)"
CHECKS="${CHECKS:-0}"
FAILURES="${FAILURES:-0}"

if (( DRILL_RC == 0 )) && [[ "$RESULT" == "PASS" ]]; then
  write_status SUCCESS "$CHECKS" "$FAILURES"
  chmod 600 "$REPORT" 2>/dev/null || true
  log "restore verification PASS: checks=$CHECKS failures=$FAILURES"
  exit 0
fi

write_status FAILED "$CHECKS" "$FAILURES"
log "restore verification FAILED: rc=$DRILL_RC checks=$CHECKS failures=$FAILURES"
"$NOTIFY" CRITICAL "vetconnect-restore-verification-failed" \
  "rc=$DRILL_RC checks=$CHECKS failures=$FAILURES" >/dev/null 2>&1 || true
exit 1
