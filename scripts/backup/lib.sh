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
