#!/usr/bin/env bash
# Provider-neutral encrypted offsite copy for VetConnect backup runs.
#
# Subcommands:
#   offsite.sh upload RUN_DIR     encrypt the run, upload it, verify the remote copy
#   offsite.sh fetch  OBJECT DIR  download + decrypt + extract into DIR
#   offsite.sh verify RUN_DIR     check that the recorded remote object matches
#
# Configuration (environment only; never written to the repository):
#   OFFSITE_ADAPTER=local|rclone|s3        default: local
#   OFFSITE_LOCAL_DIR=/path              local adapter destination (test/mock)
#   OFFSITE_REMOTE=remote:bucket/prefix  rclone destination (production)
#   OFFSITE_ENDPOINT/BUCKET/ACCESS_KEY_ID/SECRET_ACCESS_KEY/REGION
#                                        s3 adapter (S3-compatible, via
#                                        scripts/ops/offsite_backup.py)
#   ENCRYPTION_MODE=gpg|age|none         default: gpg
#   ENCRYPTION_KEY_FILE=/path           gpg passphrase file (mode 600)
#   ENCRYPTION_RECIPIENT=age1...        age recipient (age mode)
#
# The remote object is a tar of the run directory, encrypted before upload.
# No credential is printed or stored in the run manifest.
#
# Receipt contract (canonical for every adapter and every offsite tool):
#   <run>/offsite.env, written only after the remote copy was re-read and its
#   SHA-256 matched. Required keys: OFFSITE_STATUS=VERIFIED, RUN_ID,
#   OFFSITE_ADAPTER, OFFSITE_TIMESTAMP, OBJECT_COUNT and OBJECT_1_*
#   (NAME, KEY, SIZE, REMOTE_SHA256, LOCAL_SHA256, ENCRYPTED).
#   Legacy single-object keys OFFSITE_OBJECT/OFFSITE_SHA256 are still written
#   for older readers and are not sufficient on their own.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
source "$SCRIPT_DIR/lib.sh"

OFFSITE_ADAPTER="${OFFSITE_ADAPTER:-local}"
ENCRYPTION_MODE="${ENCRYPTION_MODE:-gpg}"

usage() {
  sed -n '2,30p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

encrypt_file() {
  local in="$1" out="$2"
  case "$ENCRYPTION_MODE" in
    gpg)
      require_cmd gpg
      require_var ENCRYPTION_KEY_FILE
      [[ -f "$ENCRYPTION_KEY_FILE" ]] || die "encryption key file not found: $ENCRYPTION_KEY_FILE"
      gpg --batch --yes --quiet --pinentry-mode loopback --symmetric --cipher-algo AES256 \
        --passphrase-file "$ENCRYPTION_KEY_FILE" --output "$out" "$in"
      ;;
    age)
      require_cmd age
      require_var ENCRYPTION_RECIPIENT
      age --encrypt --recipient "$ENCRYPTION_RECIPIENT" --output "$out" "$in"
      ;;
    none)
      die "ENCRYPTION_MODE=none is refused: offsite copies must be encrypted at rest"
      ;;
    *) die "unsupported ENCRYPTION_MODE: $ENCRYPTION_MODE" ;;
  esac
}

decrypt_file() {
  local in="$1" out="$2"
  case "$ENCRYPTION_MODE" in
    gpg)
      require_cmd gpg
      require_var ENCRYPTION_KEY_FILE
      gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
        --passphrase-file "$ENCRYPTION_KEY_FILE" --output "$out" "$in"
      ;;
    age)
      require_cmd age
      require_var ENCRYPTION_IDENTITY_FILE
      age --decrypt --identity "$ENCRYPTION_IDENTITY_FILE" --output "$out" "$in"
      ;;
    *) die "unsupported ENCRYPTION_MODE for decrypt: $ENCRYPTION_MODE" ;;
  esac
}

s3_transport() {
  # The Python module is the S3 transport (SigV4, TLS, retries). The shell
  # keeps the single workflow: one encrypted tar, one receipt contract.
  local python="$SCRIPT_DIR/../ops/offsite_backup.py"
  [[ -f "$python" ]] || die "S3 transport not found: $python"
  require_cmd python3
  python3 "$python" "$@"
}

# Retry a transient local/rclone upload. The S3 transport already retries
# internally; this keeps the adapters behaviourally consistent.
retry_cmd() {
  local attempts="${OFFSITE_RETRIES:-3}" attempt=1
  [[ "$attempts" =~ ^[0-9]+$ ]] && (( attempts >= 1 )) || attempts=3
  until "$@"; do
    if (( attempt >= attempts )); then
      return 1
    fi
    log "offsite upload attempt $attempt failed; retrying"
    sleep "$(( attempt < 4 ? attempt : 4 ))"
    attempt=$(( attempt + 1 ))
  done
}

remote_put() {
  local local_file="$1" name="$2"
  case "$OFFSITE_ADAPTER" in
    local)
      require_var OFFSITE_LOCAL_DIR
      mkdir -p "$OFFSITE_LOCAL_DIR"
      retry_cmd cp -- "$local_file" "$OFFSITE_LOCAL_DIR/$name"
      ;;
    rclone)
      require_cmd rclone
      require_var OFFSITE_REMOTE
      retry_cmd rclone copyto -- "$local_file" "$OFFSITE_REMOTE/$name"
      ;;
    s3)
      s3_transport put "$local_file" "$name"
      ;;
    *) die "unsupported OFFSITE_ADAPTER: $OFFSITE_ADAPTER" ;;
  esac
}

remote_get() {
  local name="$1" out="$2"
  case "$OFFSITE_ADAPTER" in
    local)
      require_var OFFSITE_LOCAL_DIR
      cp -- "$OFFSITE_LOCAL_DIR/$name" "$out"
      ;;
    rclone)
      require_cmd rclone
      require_var OFFSITE_REMOTE
      rclone copyto -- "$OFFSITE_REMOTE/$name" "$out"
      ;;
    s3)
      s3_transport get "$name" "$out"
      ;;
    *) die "unsupported OFFSITE_ADAPTER: $OFFSITE_ADAPTER" ;;
  esac
}

remote_sha() {
  local name="$1"
  case "$OFFSITE_ADAPTER" in
    local)
      require_var OFFSITE_LOCAL_DIR
      sha256_file "$OFFSITE_LOCAL_DIR/$name"
      ;;
    rclone)
      require_cmd rclone
      require_var OFFSITE_REMOTE
      rclone cat -- "$OFFSITE_REMOTE/$name" | sha256sum | awk '{print $1}'
      ;;
    s3)
      s3_transport sha "$name"
      ;;
    *) die "unsupported OFFSITE_ADAPTER: $OFFSITE_ADAPTER" ;;
  esac
}

cmd_upload() {
  local run_dir="${1:-}"
  [[ -n "$run_dir" && -d "$run_dir" ]] || die "usage: offsite.sh upload RUN_DIR"
  local run_abs run_name work name sha run_id
  run_abs="$(cd "$run_dir" && pwd -P)"
  run_name="$(basename "$run_abs")"
  # Only a complete, verified run may leave the host. A partial or FAILED run
  # must never produce a VERIFIED receipt that retention would trust.
  [[ "$(manifest_get BACKUP_STATUS "$run_abs/manifest.env")" == "SUCCESS" ]] \
    || die "refusing to upload a run that is not SUCCESS: $run_abs"
  run_id="$(manifest_get BACKUP_ID "$run_abs/manifest.env")"
  [[ -n "$run_id" ]] || run_id="$run_name"
  work="$(mktemp -d)"
  trap "rm -rf '$work'" EXIT
  name="${run_name}.tar.enc"

  tar -C "$(dirname "$run_abs")" -cf "$work/run.tar" "$run_name"
  encrypt_file "$work/run.tar" "$work/$name"
  sha="$(sha256_file "$work/$name")"

  log "uploading encrypted backup to offsite adapter: $OFFSITE_ADAPTER"
  remote_put "$work/$name" "$name"

  local remote_sha
  remote_sha="$(remote_sha "$name")"
  [[ "$remote_sha" == "$sha" ]] || die "offsite copy verification failed (sha mismatch)"

  local size
  size="$(file_size "$work/$name")"
  {
    printf 'OFFSITE_STATUS=VERIFIED\n'
    printf 'OFFSITE_RECEIPT_VERSION=2\n'
    printf 'RUN_ID=%s\n' "$run_id"
    printf 'BACKUP_ID=%s\n' "$run_id"
    printf 'OFFSITE_ADAPTER=%s\n' "$OFFSITE_ADAPTER"
    printf 'OFFSITE_TIMESTAMP=%s\n' "$(iso_now)"
    printf 'OFFSITE_OBJECT=%s\n' "$name"
    printf 'OFFSITE_SHA256=%s\n' "$sha"
    printf 'OBJECT_COUNT=1\n'
    printf 'OBJECT_1_NAME=%s\n' "$name"
    printf 'OBJECT_1_KEY=%s\n' "$name"
    printf 'OBJECT_1_SIZE=%s\n' "$size"
    printf 'OBJECT_1_REMOTE_SHA256=%s\n' "$sha"
    printf 'OBJECT_1_LOCAL_SHA256=%s\n' "$(sha256_file "$work/run.tar")"
    printf 'OBJECT_1_ENCRYPTED=1\n'
    printf 'ENCRYPTION_MODE=%s\n' "$ENCRYPTION_MODE"
  } > "$run_abs/offsite.env"
  chmod 600 "$run_abs/offsite.env"

  log "offsite copy verified: $name"
  printf '%s\n' "$name"
}

cmd_fetch() {
  local name="${1:-}" dest="${2:-}"
  [[ -n "$name" && -n "$dest" ]] || die "usage: offsite.sh fetch OBJECT DEST_DIR"
  local work
  work="$(mktemp -d)"
  trap "rm -rf '$work'" EXIT

  remote_get "$name" "$work/$name"
  decrypt_file "$work/$name" "$work/run.tar"
  mkdir -p "$dest"
  tar -C "$dest" -xf "$work/run.tar"
  log "offsite backup fetched and extracted into: $dest"
}

cmd_verify() {
  local run_dir="${1:-}"
  [[ -n "$run_dir" && -d "$run_dir" ]] || die "usage: offsite.sh verify RUN_DIR"
  local marker="$run_dir/offsite.env"
  [[ -f "$marker" ]] || die "no offsite marker in $run_dir"
  [[ "$(manifest_get OFFSITE_STATUS "$marker")" == "VERIFIED" ]] || die "offsite copy is not VERIFIED"
  local run_id name sha count index key expected
  run_id="$(manifest_get BACKUP_ID "$run_dir/manifest.env")"
  [[ -n "$run_id" ]] || run_id="$(basename "$(cd "$run_dir" && pwd -P)")"
  [[ "$(manifest_get RUN_ID "$marker")" == "$run_id" ]] \
    || die "offsite marker belongs to a different run"
  # Contract v2 lists every object; older receipts carry one object.
  count="$(manifest_get OBJECT_COUNT "$marker")"
  if [[ "$count" =~ ^[0-9]+$ ]] && (( count > 0 )); then
    for (( index = 1; index <= count; index++ )); do
      key="$(manifest_get "OBJECT_${index}_KEY" "$marker")"
      expected="$(manifest_get "OBJECT_${index}_REMOTE_SHA256" "$marker")"
      [[ -n "$key" && -n "$expected" ]] || die "offsite receipt object $index is incomplete"
      [[ "$(remote_sha "$key")" == "$expected" ]] \
        || die "remote object does not match the recorded checksum: $key"
    done
    name="$(manifest_get OBJECT_1_NAME "$marker")"
  else
    name="$(manifest_get OFFSITE_OBJECT "$marker")"
    sha="$(manifest_get OFFSITE_SHA256 "$marker")"
    [[ -n "$name" && -n "$sha" ]] || die "offsite marker is incomplete"
    [[ "$(remote_sha "$name")" == "$sha" ]] \
      || die "remote object does not match the recorded checksum"
  fi
  log "offsite copy verified: $name"
}

COMMAND="${1:-}"
shift || true
case "$COMMAND" in
  upload) cmd_upload "$@" ;;
  fetch) cmd_fetch "$@" ;;
  verify) cmd_verify "$@" ;;
  -h|--help|help) usage ;;
  *) die "unknown command: ${COMMAND:-none} (expected upload|fetch|verify)" ;;
esac
