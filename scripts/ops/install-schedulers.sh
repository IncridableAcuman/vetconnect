#!/usr/bin/env bash
# Renders and optionally installs the VetConnect systemd timers for the daily
# backup and the periodic health check.
#
# The schedule is configuration, not code: change BACKUP_SCHEDULE or
# MONITOR_SCHEDULE and re-run this script. Nothing is enabled or started unless
# --enable is given, and --enable requires root.
#
# Usage:
#   install-schedulers.sh [--output-dir DIR] [--check] [--enable]
#                         [--backup-schedule CALENDAR] [--monitor-schedule CALENDAR]
#                         [--user USER] [--group GROUP]
#
# Environment:
#   BACKUP_SCHEDULE        systemd OnCalendar, default "*-*-* 02:15:00"
#   BACKUP_RANDOM_DELAY    default 15m
#   MONITOR_SCHEDULE       default "*:0/5" (every five minutes)
#   MONITOR_RANDOM_DELAY   default 1m
#   RESTORE_VERIFY_SCHEDULE  default "Sun *-*-* 04:00:00" (weekly)
#   RESTORE_VERIFY_RANDOM_DELAY default 20m
#   JOB_TIMEOUT            backup TimeoutStartSec, default 21600 (6h)
#   MONITOR_TIMEOUT        monitor TimeoutStartSec, default 300
#   RESTORE_VERIFY_TIMEOUT restore verification TimeoutStartSec, default 7200
#   BACKUP_ROOT            rendered into the unit sandbox, default /var/backups/vetconnect
#   UPLOADS_DIR            rendered into the monitor sandbox
#
# Exit status: 0 rendered (and installed when requested), 1 otherwise.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=../backup/lib.sh
source "$SCRIPT_DIR/../backup/lib.sh"

TEMPLATE_DIR="$SCRIPT_DIR/systemd"
OUTPUT_DIR="${OUTPUT_DIR:-/etc/systemd/system}"
CHECK_ONLY=0
ENABLE=0
BACKUP_SCHEDULE="${BACKUP_SCHEDULE:-*-*-* 02:15:00}"
BACKUP_RANDOM_DELAY="${BACKUP_RANDOM_DELAY:-15m}"
MONITOR_SCHEDULE="${MONITOR_SCHEDULE:-*:0/5}"
MONITOR_RANDOM_DELAY="${MONITOR_RANDOM_DELAY:-1m}"
RESTORE_VERIFY_SCHEDULE="${RESTORE_VERIFY_SCHEDULE:-Sun *-*-* 04:00:00}"
RESTORE_VERIFY_RANDOM_DELAY="${RESTORE_VERIFY_RANDOM_DELAY:-20m}"
JOB_TIMEOUT="${JOB_TIMEOUT:-21600}"
MONITOR_TIMEOUT="${MONITOR_TIMEOUT:-300}"
RESTORE_VERIFY_TIMEOUT="${RESTORE_VERIFY_TIMEOUT:-7200}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/vetconnect}"
UPLOADS_DIR="${UPLOADS_DIR:-/var/lib/vetconnect/livestock-photos}"
RUN_USER="${RUN_USER:-}"
RUN_GROUP="${RUN_GROUP:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --output-dir) OUTPUT_DIR="${2:?missing value}"; shift 2 ;;
    --check) CHECK_ONLY=1; shift ;;
    --enable) ENABLE=1; shift ;;
    --backup-schedule) BACKUP_SCHEDULE="${2:?missing value}"; shift 2 ;;
    --monitor-schedule) MONITOR_SCHEDULE="${2:?missing value}"; shift 2 ;;
    --restore-schedule) RESTORE_VERIFY_SCHEDULE="${2:?missing value}"; shift 2 ;;
    --user) RUN_USER="${2:?missing value}"; shift 2 ;;
    --group) RUN_GROUP="${2:?missing value}"; shift 2 ;;
    -h|--help) sed -n '2,28p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

RUN_USER="${RUN_USER:-vetconnect}"
RUN_GROUP="${RUN_GROUP:-$RUN_USER}"

[[ -d "$TEMPLATE_DIR" ]] || die "template directory not found: $TEMPLATE_DIR"
[[ -x "$REPO_DIR/scripts/ops/backup-job.sh" || -f "$REPO_DIR/scripts/ops/backup-job.sh" ]] \
  || die "backup-job.sh not found in $REPO_DIR/scripts/ops"

render() {
  local template="$1" target="$2"
  sed \
    -e "s|@PROJECT_DIR@|$REPO_DIR|g" \
    -e "s|@RUN_USER@|$RUN_USER|g" \
    -e "s|@RUN_GROUP@|$RUN_GROUP|g" \
    -e "s|@BACKUP_ROOT@|$BACKUP_ROOT|g" \
    -e "s|@UPLOADS_DIR@|$UPLOADS_DIR|g" \
    -e "s|@BACKUP_SCHEDULE@|$BACKUP_SCHEDULE|g" \
    -e "s|@BACKUP_RANDOM_DELAY@|$BACKUP_RANDOM_DELAY|g" \
    -e "s|@MONITOR_SCHEDULE@|$MONITOR_SCHEDULE|g" \
    -e "s|@MONITOR_RANDOM_DELAY@|$MONITOR_RANDOM_DELAY|g" \
    -e "s|@RESTORE_VERIFY_SCHEDULE@|$RESTORE_VERIFY_SCHEDULE|g" \
    -e "s|@RESTORE_VERIFY_RANDOM_DELAY@|$RESTORE_VERIFY_RANDOM_DELAY|g" \
    -e "s|@JOB_TIMEOUT@|$JOB_TIMEOUT|g" \
    -e "s|@MONITOR_TIMEOUT@|$MONITOR_TIMEOUT|g" \
    -e "s|@RESTORE_VERIFY_TIMEOUT@|$RESTORE_VERIFY_TIMEOUT|g" \
    "$template" > "$target"
  if grep -q '@[A-Z_]*@' "$target"; then
    die "unrendered placeholder in $target: $(grep -o '@[A-Z_]*@' "$target" | sort -u | tr '\n' ' ')"
  fi
}

mkdir -p "$OUTPUT_DIR"
UNITS=(
  vetconnect-backup.service
  vetconnect-backup.timer
  vetconnect-monitor.service
  vetconnect-monitor.timer
  vetconnect-restore-verify.service
  vetconnect-restore-verify.timer
)
for unit in "${UNITS[@]}"; do
  template="$TEMPLATE_DIR/${unit}.template"
  [[ -f "$template" ]] || die "missing template: $template"
  render "$template" "$OUTPUT_DIR/$unit"
  chmod 644 "$OUTPUT_DIR/$unit"
  log "rendered $OUTPUT_DIR/$unit"
done

if command -v systemd-analyze >/dev/null 2>&1; then
  if systemd-analyze verify "$OUTPUT_DIR"/vetconnect-*.service "$OUTPUT_DIR"/vetconnect-*.timer; then
    log "systemd-analyze verify: OK"
  else
    die "systemd-analyze verify failed for the rendered units"
  fi
else
  log "WARNING: systemd-analyze not available; unit syntax was not verified"
fi

if [[ "$CHECK_ONLY" == "1" ]]; then
  log "check mode: nothing installed"
  exit 0
fi

if [[ "$ENABLE" == "1" ]]; then
  (( EUID == 0 )) || die "--enable requires root"
  systemctl daemon-reload
  systemctl enable --now vetconnect-backup.timer vetconnect-monitor.timer vetconnect-restore-verify.timer
  systemctl list-timers 'vetconnect-*' --no-pager || true
else
  cat <<EOF
Units rendered into $OUTPUT_DIR.

Before enabling, the operator must:
  1. Create /etc/vetconnect/backup.env (mode 600) with the database and uploads settings.
  2. Create the service account (user '$RUN_USER') and grant access to $BACKUP_ROOT
     and read access to $UPLOADS_DIR.
  3. Install the units:  sudo systemctl daemon-reload
  4. Enable the timers:  sudo systemctl enable --now vetconnect-backup.timer vetconnect-monitor.timer vetconnect-restore-verify.timer
  5. Confirm the first run: systemctl list-timers 'vetconnect-*'; journalctl -u vetconnect-backup
     and the log in BACKUP_JOB_LOG (default /var/log/vetconnect/backup.log).

A configured timer is not proof that backups work. Verify one real run and one
restore drill first (docs/operations/DISASTER_RECOVERY.md).
EOF
fi
