#!/usr/bin/env bash
# DEPRECATED (Phase C4.3): compatibility wrapper.
#
# There is exactly one scheduled backup entry point:
#   scripts/ops/backup-job.sh
#
# This wrapper exists because infrastructure/systemd/vetconnect-backup.service,
# older runbooks and operator habits referenced this path. It delegates to the
# canonical job, so both names share one lock, one status contract and one
# offsite receipt contract. Delete it only after every reference is updated.
#
# Exit codes are the canonical ones: 0 success, 75 another run holds the lock,
# 1 failure.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JOB="$SCRIPT_DIR/../ops/backup-job.sh"

[[ -f "$JOB" ]] || { echo "canonical backup job not found: $JOB" >&2; exit 1; }

# Legacy environment names from the pre-consolidation wrapper.
if [[ -n "${MIN_FREE_MB:-}" && -z "${MIN_FREE_DISK_MB:-}" ]]; then
  export MIN_FREE_DISK_MB="$MIN_FREE_MB"
fi
if [[ -n "${BACKUP_LOG_FILE:-}" && -z "${BACKUP_JOB_LOG:-}" ]]; then
  export BACKUP_JOB_LOG="$BACKUP_LOG_FILE"
fi

exec bash "$JOB" "$@"
