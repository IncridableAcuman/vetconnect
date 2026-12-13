#!/usr/bin/env bash
# Shared helpers for VetConnect backup/restore scripts.
# This file is sourced, never executed directly.

set -euo pipefail
umask 077

log() {
  printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2
}

die() {
  log "ERROR: $*"
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "required command not found: $1"
}

require_var() {
  local name="$1"
  [[ -n "${!name:-}" ]] || die "$name is required"
}

utc_timestamp() {
  date -u +%Y%m%dT%H%M%SZ
}

iso_now() {
  date -u +%Y-%m-%dT%H:%M:%SZ
}

file_size() {
  stat -c %s "$1"
}

sha256_file() {
  sha256sum "$1" | awk '{print $1}'
}

# Reads a KEY=value line from a manifest without executing it.
manifest_get() {
  local key="$1" file="$2"
  [[ -f "$file" ]] || return 0
  grep -E "^${key}=" "$file" | head -1 | cut -d= -f2- || true
}

default_backup_root() {
  printf '%s\n' "${BACKUP_ROOT:-/var/backups/vetconnect}"
}

safe_mkdir() {
  mkdir -p "$1"
  chmod 700 "$1"
}

require_positive_int() {
  local name="$1" value="$2"
  [[ "$value" =~ ^[0-9]+$ ]] && (( value > 0 )) || die "$name must be a positive integer"
}

# Exclusive lock on fd 9. The lock is released when the process exits, so a
# crashed or killed job never leaves a stale lock behind. Returns 75 (EX_TEMPFAIL)
# when another job already holds it, so a timer overlap is not reported as a
# backup failure.
acquire_lock() {
  local lock_file="$1"
  local lock_dir
  lock_dir="$(dirname "$lock_file")"
  mkdir -p "$lock_dir"
  chmod 700 "$lock_dir" 2>/dev/null || true
  exec 9>"$lock_file" || die "cannot open lock file: $lock_file"
  if ! flock -n 9; then
    log "another backup job holds the lock: $lock_file"
    return 75
  fi
  printf 'pid=%s started=%s\n' "$$" "$(iso_now)" >&9 || true
  return 0
}

# Fail closed when the target filesystem cannot hold another backup.
# MIN_FREE_DISK_MB is a floor that must stay free after the backup is written.
require_free_space() {
  local dir="$1"
  local min_mb="${2:-${MIN_FREE_DISK_MB:-1024}}"
  local avail_kb
  [[ "$min_mb" =~ ^[0-9]+$ ]] || die "free space requirement must be an integer number of MiB"
  mkdir -p "$dir"
  avail_kb="$(df -Pk "$dir" | awk 'NR==2 {print $4}')"
  [[ -n "$avail_kb" && "$avail_kb" =~ ^[0-9]+$ ]] \
    || die "could not determine free space for: $dir"
  if (( avail_kb / 1024 < min_mb )); then
    die "insufficient free space in $dir: $(( avail_kb / 1024 )) MiB available, ${min_mb} MiB required"
  fi
}
