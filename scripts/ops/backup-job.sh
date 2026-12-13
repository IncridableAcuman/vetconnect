#!/usr/bin/env bash
# Scheduled backup job for VetConnect.
#
# One job = backup -> verify -> retention -> optional offsite copy -> alert.
# Every failure is logged and reported through scripts/ops/notify.sh; the
# script never prints credentials or file contents.
#
# Usage: backup-job.sh
#
# Environment (normally from /etc/vetconnect/backup.env, mode 600):
#   PGDATABASE, PGUSER, PGHOST, PGPORT, PGPASSWORD/PGPASSFILE   database
#   UPLOADS_DIR            uploads directory to archive
#   BACKUP_ROOT            backup destination (default /var/backups/vetconnect)
#   RETENTION_DAYS         default 7
#   MIN_VERIFIED_BACKUPS   default 7
#   MIN_FREE_DISK_MB       free space floor, default 1024
#   BACKUP_LABEL           label recorded in the manifest (default: nightly)
#   BACKUP_JOB_LOG         log file (default /var/log/vetconnect/backup.log)
#   BACKUP_ENV_FILE        env file to source if it exists
#   OFFSITE_ENABLED=1      run the offsite adapter after verification
#   NOTIFY_ON_SUCCESS=1    also send an INFO alert on success
#
# Exit status: 0 success, 75 another job holds the lock (skipped), 1 failure.
# The systemd unit declares SuccessExitStatus=75 so an overlap is not a failure.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../backup/lib.sh
source "$SCRIPT_DIR/../backup/lib.sh"
# shellcheck source=../backup/status.sh
source "$SCRIPT_DIR/../backup/status.sh"

case "${1:-}" in
  -h|--help)
    sed -n '2,30p' "${BASH_SOURCE[0]}"
    exit 0
    ;;
esac

ENV_FILE="${BACKUP_ENV_FILE:-/etc/vetconnect/backup.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
else
  log "no env file at $ENV_FILE; using the current environment"
fi

LABEL="${BACKUP_LABEL:-nightly}"
BACKUP_ROOT="${BACKUP_ROOT:-$(default_backup_root)}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
MIN_VERIFIED_BACKUPS="${MIN_VERIFIED_BACKUPS:-7}"
JOB_LOG="${BACKUP_JOB_LOG:-/var/log/vetconnect/backup.log}"
NOTIFY_ON_SUCCESS="${NOTIFY_ON_SUCCESS:-0}"
OFFSITE_ENABLED="${OFFSITE_ENABLED:-0}"
NOTIFY="$SCRIPT_DIR/notify.sh"
STATUS_FILE="$BACKUP_ROOT/.last-backup.env"

STEP="start"
RUN_DIR=""
RUN_ID=""
OFFSITE_STATUS="PENDING"
VERIFY_STATUS="PENDING"
# MIN_FREE_MB is the older name used by run-scheduled-backup.sh and the
# infrastructure env example; accept it as an alias of the canonical name.
MIN_FREE_DISK_MB="${MIN_FREE_DISK_MB:-${MIN_FREE_MB:-1024}}"
STARTED_AT="$(iso_now)"
START_EPOCH="$(date -u +%s)"
WARNINGS=0

job_log() {
  local line
  line="$(printf '[%s] %s' "$(iso_now)" "$*")"
  printf '%s\n' "$line" >&2
  if mkdir -p "$(dirname "$JOB_LOG")" 2>/dev/null && touch "$JOB_LOG" 2>/dev/null; then
    printf '%s\n' "$line" >> "$JOB_LOG" 2>/dev/null || true
  fi
}

# Alerting must never change the job outcome.
alert() {
  local severity="$1" subject="$2" message="$3"
  "$NOTIFY" "$severity" "$subject" "$message" >/dev/null 2>&1 || true
}

on_exit() {
  local rc=$?
  if (( rc != 0 )); then
    local offsite="$OFFSITE_STATUS"
    local verify="$VERIFY_STATUS"
    [[ "$STEP" == "offsite" ]] && offsite="FAILED"
    [[ "$STEP" == "verify" || "$STEP" == "backup" ]] && verify="FAILED"
    # A failed job must never leave the previous SUCCESS visible as current.
    write_backup_status "$STATUS_FILE" FAILED "$RUN_ID" "${RUN_DIR:-}" "$offsite" "$verify" || true
    job_log "backup job FAILED at step=$STEP rc=$rc run=${RUN_DIR:-none}"
    alert CRITICAL "vetconnect-backup-failed" \
      "step=$STEP rc=$rc label=$LABEL"
  elif (( WARNINGS > 0 )); then
    job_log "backup job finished with $WARNINGS warning(s)"
    alert WARNING "vetconnect-backup-warning" \
      "warnings=$WARNINGS run=${RUN_DIR:-none}"
  fi
  return "$rc"
}

# One backup at a time across every entry point (same lock as
# run-scheduled-backup.sh and manual runs). A second job exits 75 (EX_TEMPFAIL),
# without a false failure alert and without touching the status file.
if ! acquire_lock "$BACKUP_ROOT/.backup.lock"; then
  job_log "another backup job is running; skipping"
  exit 75
fi
trap on_exit EXIT
# The child scripts must reuse this lock instead of taking it again.
export BACKUP_LOCK_HELD=1

# Mark the job as in progress before doing any work. If the process is killed,
# monitoring sees RUNNING (not the previous SUCCESS).
write_backup_status "$STATUS_FILE" RUNNING "" "" PENDING PENDING

require_cmd pg_dump
require_cmd pg_restore
require_cmd tar
require_var PGDATABASE
require_var PGUSER
require_var UPLOADS_DIR

job_log "backup job start: label=$LABEL root=$BACKUP_ROOT"

STEP="backup"
CHILD_LOG="$(mktemp "${TMPDIR:-/tmp}/vetconnect-backup-job.XXXXXX")"
set +e
RUN_DIR="$(MIN_FREE_DISK_MB="$MIN_FREE_DISK_MB" \
  "$SCRIPT_DIR/../backup/backup-all.sh" --backup-dir "$BACKUP_ROOT" \
  --uploads-dir "$UPLOADS_DIR" --label "$LABEL" 2>"$CHILD_LOG")"
BACKUP_RC=$?
set -e
if [[ -s "$CHILD_LOG" ]]; then
  while IFS= read -r child_line; do
    job_log "backup-all: $child_line"
  done < "$CHILD_LOG"
fi
rm -f "$CHILD_LOG"

if (( BACKUP_RC == 75 )); then
  job_log "backup skipped: another backup job is already running"
  printf 'SKIPPED\n'
  exit 75
elif (( BACKUP_RC != 0 )); then
  die "backup-all.sh failed with exit code $BACKUP_RC"
fi
RUN_ID="$(basename "$RUN_DIR")"
job_log "backup created: $RUN_DIR"

STEP="verify"
if ! "$SCRIPT_DIR/../backup/verify-backup.sh" "$RUN_DIR" >>"${JOB_LOG:-/dev/null}" 2>&1; then
  die "verify-backup.sh failed for $RUN_DIR"
fi
VERIFY_STATUS="VERIFIED"
job_log "backup verified: $RUN_DIR"

if [[ "$OFFSITE_ENABLED" == "1" ]]; then
  STEP="offsite"
  # One offsite workflow for every adapter (local, rclone, s3).
  if ! "$SCRIPT_DIR/../backup/offsite.sh" upload "$RUN_DIR" >>"${JOB_LOG:-/dev/null}" 2>&1; then
    die "offsite upload failed for $RUN_DIR"
  fi
  if ! "$SCRIPT_DIR/../backup/offsite.sh" verify "$RUN_DIR" >>"${JOB_LOG:-/dev/null}" 2>&1; then
    die "offsite verification failed for $RUN_DIR"
  fi
  OFFSITE_STATUS="VERIFIED"
  job_log "offsite copy uploaded and verified"
else
  OFFSITE_STATUS="SKIPPED"
fi

# Retention runs only after the offsite copy is verified. With offsite enabled,
# --require-offsite refuses to delete any run without a valid canonical receipt.
STEP="retention"
PRUNE_ARGS=(--backup-dir "$BACKUP_ROOT")
if [[ "$OFFSITE_ENABLED" == "1" ]]; then
  PRUNE_ARGS+=(--require-offsite)
fi
if ! RETENTION_DAYS="$RETENTION_DAYS" MIN_VERIFIED_BACKUPS="$MIN_VERIFIED_BACKUPS" \
    "$SCRIPT_DIR/../backup/prune-backups.sh" "${PRUNE_ARGS[@]}" \
    >>"${JOB_LOG:-/dev/null}" 2>&1; then
  job_log "WARNING: retention failed; verified backups were kept"
  WARNINGS=$(( WARNINGS + 1 ))
fi

STEP="done"
FINISHED_AT="$(iso_now)"
DURATION=$(( $(date -u +%s) - START_EPOCH ))
write_backup_status "$STATUS_FILE" SUCCESS "$RUN_ID" "$RUN_DIR" "$OFFSITE_STATUS" "$VERIFY_STATUS"
job_log "backup job SUCCESS: run=$RUN_DIR duration=${DURATION}s warnings=$WARNINGS offsite=$OFFSITE_STATUS verify=$VERIFY_STATUS"
if [[ "$NOTIFY_ON_SUCCESS" == "1" ]]; then
  alert INFO "vetconnect-backup-success" \
    "run=$(basename "$RUN_DIR") duration_s=$DURATION started=$STARTED_AT finished=$FINISHED_AT"
fi
trap - EXIT
printf '%s\n' "$RUN_DIR"
