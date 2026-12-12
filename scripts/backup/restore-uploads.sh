#!/usr/bin/env bash
# Restores an uploads backup into an explicit destination directory.
# Verifies the archive checksum, rejects traversal/symlink entries, and never
# restores over the configured original uploads directory.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

usage() {
  cat <<'EOF'
Usage:
  restore-uploads.sh --destination DIR --confirm (--manifest FILE | --archive FILE)
                     [--checksum SHA256] [--allow-non-empty]

Required environment: none (UPLOADS_DIR is checked when set).

Safety:
  - Refuses a destination equal to UPLOADS_DIR.
  - Refuses a non-empty destination unless --allow-non-empty.
  - Rejects absolute paths, "..", links and special files in the archive.
EOF
}

DEST=""
MANIFEST=""
ARCHIVE=""
CHECKSUM=""
CONFIRM=0
ALLOW_NON_EMPTY=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --destination) DEST="${2:?missing value}"; shift 2 ;;
    --manifest) MANIFEST="${2:?missing value}"; shift 2 ;;
    --archive) ARCHIVE="${2:?missing value}"; shift 2 ;;
    --checksum) CHECKSUM="${2:?missing value}"; shift 2 ;;
    --confirm) CONFIRM=1; shift ;;
    --allow-non-empty) ALLOW_NON_EMPTY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_cmd tar
require_cmd sha256sum
require_var DEST
(( CONFIRM == 1 )) || die "--confirm is required for a restore"

if [[ -n "$MANIFEST" ]]; then
  [[ -f "$MANIFEST" ]] || die "manifest not found: $MANIFEST"
  manifest_dir="$(cd "$(dirname "$MANIFEST")" && pwd)"
  file_name="$(manifest_get BACKUP_FILE "$MANIFEST")"
  [[ -n "$file_name" ]] || file_name="$(manifest_get UPLOADS_BACKUP_FILE "$MANIFEST")"
  [[ -n "$file_name" ]] || die "manifest has no uploads backup file"
  ARCHIVE="$manifest_dir/$file_name"
  if [[ -z "$CHECKSUM" ]]; then
    CHECKSUM="$(manifest_get SHA256 "$MANIFEST")"
    [[ -n "$CHECKSUM" ]] || CHECKSUM="$(manifest_get UPLOADS_SHA256 "$MANIFEST")"
  fi
fi

[[ -n "$ARCHIVE" ]] || die "--archive or --manifest is required"
[[ -f "$ARCHIVE" ]] || die "archive not found: $ARCHIVE"
if [[ -z "$CHECKSUM" && -f "${ARCHIVE}.sha256" ]]; then
  CHECKSUM="$(awk '{print $1}' "${ARCHIVE}.sha256")"
fi
[[ -n "$CHECKSUM" ]] || die "a SHA-256 checksum is required (--checksum, manifest or .sha256 sidecar)"
ACTUAL_SHA="$(sha256_file "$ARCHIVE")"
[[ "$ACTUAL_SHA" == "$CHECKSUM" ]] || die "checksum mismatch for $ARCHIVE"

DEST_ABS="$(realpath -m "$DEST")"
if [[ -n "${UPLOADS_DIR:-}" && -d "$UPLOADS_DIR" ]]; then
  ORIGINAL_ABS="$(cd "$UPLOADS_DIR" && pwd -P)"
  [[ "$DEST_ABS" != "$ORIGINAL_ABS" ]] || die "refusing to restore over the original uploads directory: $DEST_ABS"
fi

# Reject links/special files, then reject absolute or traversal paths.
while IFS= read -r line; do
  [[ -n "$line" ]] || continue
  type="${line:0:1}"
  [[ "$type" == "-" || "$type" == "d" ]] || die "unsupported archive entry type '$type': $line"
done < <(tar -tvzf "$ARCHIVE")

while IFS= read -r entry; do
  [[ -n "$entry" ]] || continue
  [[ "$entry" != /* ]] || die "absolute path in archive: $entry"
  clean="${entry#./}"
  IFS='/' read -r -a parts <<< "$clean"
  for part in "${parts[@]}"; do
    [[ "$part" != ".." ]] || die "path traversal in archive: $entry"
  done
done < <(tar -tzf "$ARCHIVE")

DEST_WAS_NON_EMPTY=0
if [[ -e "$DEST" ]]; then
  [[ -d "$DEST" ]] || die "destination exists and is not a directory: $DEST"
  if [[ -n "$(find "$DEST" -mindepth 1 -maxdepth 1 -print -quit)" ]]; then
    DEST_WAS_NON_EMPTY=1
    [[ "$ALLOW_NON_EMPTY" == "1" ]] || die "destination is not empty: $DEST (use --allow-non-empty only after review)"
  fi
else
  mkdir -p "$DEST"
fi

umask 022
tar -xzpf "$ARCHIVE" -C "$DEST" --no-same-owner --no-overwrite-dir

if [[ "$DEST_WAS_NON_EMPTY" == "0" ]]; then
  ARCHIVE_FILES="$(tar -tzf "$ARCHIVE" | grep -vc '/$' || true)"
  RESTORED_FILES="$(find "$DEST" -type f | wc -l)"
  [[ "$ARCHIVE_FILES" == "$RESTORED_FILES" ]] || die "file count mismatch: archive=$ARCHIVE_FILES restored=$RESTORED_FILES"
fi

if [[ "${VERIFY_CONTENTS:-1}" == "1" ]]; then
  log "verifying restored file contents against the archive"
  while IFS= read -r entry; do
    [[ -n "$entry" ]] || continue
    [[ "$entry" != */ ]] || continue
    clean="${entry#./}"
    [[ -f "$DEST/$clean" ]] || die "missing restored file: $clean"
    archive_sha="$(tar -xOzf "$ARCHIVE" "$entry" | sha256sum | awk '{print $1}')"
    restored_sha="$(sha256_file "$DEST/$clean")"
    [[ "$archive_sha" == "$restored_sha" ]] || die "content mismatch after restore: $clean"
  done < <(tar -tzf "$ARCHIVE")
fi

log "uploads restore verified into: $DEST"
