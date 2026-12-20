#!/usr/bin/env bash
# Offline test suite for the Phase C5.2 backup, restore, offsite and monitoring
# tooling.
#
# It uses one disposable PostgreSQL 16 container on 127.0.0.1 and an in-process
# S3 stand-in. No project database, volume, credential or production endpoint is
# touched, and everything is removed when the run ends.
#
# Usage: run-tests.sh [--keep] [--port PORT]
# Exit status: 0 all tests passed, 1 at least one test failed.

set -uo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OPS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_DIR="$(cd "$OPS_DIR/../.." && pwd)"
BACKUP_SCRIPTS="$REPO_DIR/scripts/backup"

KEEP=0
PGPORT="${TEST_PGPORT:-55440}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --keep) KEEP=1; shift ;;
    --port) PGPORT="${2:?missing value}"; shift 2 ;;
    -h|--help) sed -n '2,10p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

PG_BIN_DIR="${PG_BIN_DIR:-/usr/lib/postgresql/16/bin}"
if [[ -d "$PG_BIN_DIR" ]]; then
  PATH="$PG_BIN_DIR:$PATH"
fi
export PATH

PASS=0
FAIL=0
MOCK_PIDS=()
CONTAINER="vetconnect-c52-tests-$$-${RANDOM}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/vetconnect-c52-tests.XXXXXX")"
BACKUPS="$WORK/backups"
UPLOADS="$WORK/uploads"
mkdir -p "$BACKUPS" "$UPLOADS/livestock/a" "$UPLOADS/livestock/b"
printf 'photo-one\n' > "$UPLOADS/livestock/a/photo1.png"
printf 'photo-two\n' > "$UPLOADS/livestock/b/photo2.png"
printf 'notes\n' > "$UPLOADS/README.txt"
chmod 640 "$UPLOADS/livestock/a/photo1.png"

cleanup() {
  local pid
  for pid in "${MOCK_PIDS[@]:-}"; do
    kill "$pid" >/dev/null 2>&1 || true
  done
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  if [[ "$KEEP" == "1" ]]; then
    echo "test work directory kept: $WORK"
  else
    rm -rf "$WORK"
  fi
}
trap cleanup EXIT

pass() { PASS=$(( PASS + 1 )); printf 'PASS  %s\n' "$*"; }
fail() { FAIL=$(( FAIL + 1 )); printf 'FAIL  %s\n' "$*"; }
ok_if() {
  local description="$1"; shift
  if "$@" >"$WORK/last.out" 2>&1; then pass "$description"
  else fail "$description (see output below)"; sed -n '1,5p' "$WORK/last.out"; fi
}
bad_if() {
  local description="$1"; shift
  if "$@" >"$WORK/last.out" 2>&1; then fail "$description (unexpected success)"
  else pass "$description"; fi
}

# --- static checks ----------------------------------------------------------
echo "== static checks =="
SYNTAX_OK=1
for script in "$BACKUP_SCRIPTS"/*.sh "$OPS_DIR"/*.sh "$SCRIPT_DIR"/*.sh; do
  bash -n "$script" || { SYNTAX_OK=0; echo "syntax error: $script"; }
done
[[ "$SYNTAX_OK" == "1" ]] && pass "bash -n on all shell scripts" || fail "bash -n found syntax errors"

if python3 - "$OPS_DIR/offsite_backup.py" "$SCRIPT_DIR/mock_s3.py" "$SCRIPT_DIR/mock_http.py" \
    2>"$WORK/py.err" <<'PY'
import sys
for path in sys.argv[1:]:
    with open(path, "r", encoding="utf-8") as handle:
        compile(handle.read(), path, "exec")
PY
then
  pass "python modules compile"
else
  fail "python compile failed"; sed -n '1,5p' "$WORK/py.err"
fi

# Only the entry points owned by this phase are checked: other work streams
# keep files under scripts/backup/ and scripts/ops/ too.
MISSING_EXEC=""
for script in "$BACKUP_SCRIPTS/backup-all.sh" "$BACKUP_SCRIPTS/backup-postgres.sh" \
              "$BACKUP_SCRIPTS/backup-uploads.sh" "$BACKUP_SCRIPTS/restore-postgres.sh" \
              "$BACKUP_SCRIPTS/restore-uploads.sh" "$BACKUP_SCRIPTS/prune-backups.sh" \
              "$BACKUP_SCRIPTS/verify-backup.sh" "$OPS_DIR/backup-job.sh" \
              "$OPS_DIR/check-health.sh" "$OPS_DIR/dr-drill.sh" \
              "$OPS_DIR/install-schedulers.sh" "$SCRIPT_DIR/run-tests.sh"; do
  [[ -x "$script" ]] || MISSING_EXEC+="$script "
done
[[ -z "$MISSING_EXEC" ]] && pass "all C5.2 entry points are executable" \
  || fail "not executable: $MISSING_EXEC"

for entry in backup-all.sh backup-postgres.sh backup-uploads.sh restore-postgres.sh \
             restore-uploads.sh prune-backups.sh verify-backup.sh; do
  ok_if "$entry --help works" "$BACKUP_SCRIPTS/$entry" --help
done
ok_if "backup-job.sh --help works" "$OPS_DIR/backup-job.sh" --help

# --- disposable database ----------------------------------------------------
echo "== disposable PostgreSQL 16 =="
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=tests \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -e POSTGRES_DB=testsrc \
  -p "127.0.0.1:${PGPORT}:5432" \
  postgres:16-alpine >/dev/null || { echo "cannot start the test container"; exit 1; }

READY=0
for _ in $(seq 1 60); do
  if PGPORT="$PGPORT" pg_isready -h 127.0.0.1 -U postgres -q 2>/dev/null; then READY=1; break; fi
  sleep 1
done
[[ "$READY" == "1" ]] || { echo "disposable PostgreSQL did not start"; exit 1; }
pass "disposable PostgreSQL 16 is ready"

psql_q() {
  local db="$1" sql="$2"
  PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
    psql --no-psqlrc --tuples-only --no-align --dbname="$db" --command="$sql"
}

psql_q testsrc "CREATE TABLE items (id serial PRIMARY KEY, label text NOT NULL);
                INSERT INTO items (label) VALUES ('alpha'), ('beta'), ('gamma');" >/dev/null
psql_q postgres "CREATE DATABASE testsrc_restore;" >/dev/null
pass "synthetic source data created"

run_backup_all() {
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres PGDATABASE=testsrc \
      UPLOADS_DIR="$UPLOADS" MIN_FREE_DISK_MB="${TEST_MIN_FREE:-1}" \
      "$BACKUP_SCRIPTS/backup-all.sh" --backup-dir "$BACKUPS" --label ci "$@"
}

# --- backup and verification ------------------------------------------------
echo "== backup and verification =="
RUN_DIR="$(run_backup_all 2>"$WORK/backup.err")"
[[ -n "$RUN_DIR" && -d "$RUN_DIR" ]] && pass "unified backup run created" \
  || { fail "unified backup run not created"; sed -n '1,10p' "$WORK/backup.err"; }

MANIFEST="$RUN_DIR/manifest.env"
[[ -f "$MANIFEST" ]] && grep -qx 'BACKUP_STATUS=SUCCESS' "$MANIFEST" \
  && pass "manifest reports SUCCESS" || fail "manifest is missing or not SUCCESS"
grep -qx 'BACKUP_FORMAT_VERSION=2' "$MANIFEST" && pass "manifest format version recorded" \
  || fail "manifest format version missing"
grep -qx "RUN_ID=$(basename "$RUN_DIR")" "$MANIFEST" \
  && pass "manifest carries the run id" || fail "manifest run id mismatch"
grep -qx 'BACKUP_COMPONENTS=postgresql,uploads' "$MANIFEST" \
  && pass "manifest lists both components" || fail "manifest component list missing"

PERM_RUN="$(stat -c %a "$RUN_DIR")"
[[ "$PERM_RUN" == "700" ]] && pass "run directory mode is 700" || fail "run directory mode is $PERM_RUN"
DUMP_FILE="$(grep '^DATABASE_BACKUP_FILE=' "$MANIFEST" | cut -d= -f2)"
UPLOADS_FILE="$(grep '^UPLOADS_BACKUP_FILE=' "$MANIFEST" | cut -d= -f2)"
[[ "$(stat -c %a "$RUN_DIR/$DUMP_FILE")" == "600" ]] && pass "dump mode is 600" \
  || fail "dump mode is $(stat -c %a "$RUN_DIR/$DUMP_FILE")"
[[ "$(stat -c %a "$RUN_DIR/$UPLOADS_FILE")" == "600" ]] && pass "uploads archive mode is 600" \
  || fail "uploads archive mode is $(stat -c %a "$RUN_DIR/$UPLOADS_FILE")"

ok_if "verify-backup.sh accepts the run" "$BACKUP_SCRIPTS/verify-backup.sh" "$RUN_DIR"

DB_SHA="$(grep '^DATABASE_SHA256=' "$MANIFEST" | cut -d= -f2)"
[[ "$(sha256sum "$RUN_DIR/$DUMP_FILE" | awk '{print $1}')" == "$DB_SHA" ]] \
  && pass "database SHA-256 matches the manifest" || fail "database SHA-256 mismatch"
pg_restore --list "$RUN_DIR/$DUMP_FILE" >/dev/null 2>&1 \
  && pass "dump is readable by pg_restore" || fail "dump is not readable by pg_restore"
tar -tzf "$RUN_DIR/$UPLOADS_FILE" >/dev/null 2>&1 \
  && pass "uploads archive is readable by tar" || fail "uploads archive is not readable"

# --- lock behaviour ---------------------------------------------------------
echo "== lock behaviour =="
( flock -n 9 || exit 1; sleep 4 ) 9>"$BACKUPS/.backup.lock" &
LOCK_HOLDER=$!
sleep 0.5
RUNS_BEFORE="$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d | wc -l)"
run_backup_all >/dev/null 2>&1
LOCK_RC=$?
RUNS_AFTER="$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d | wc -l)"
[[ "$LOCK_RC" == "75" ]] && pass "concurrent backup exits 75 (already running)" \
  || fail "concurrent backup exited $LOCK_RC, expected 75"
[[ "$RUNS_BEFORE" == "$RUNS_AFTER" ]] && pass "concurrent backup created no run directory" \
  || fail "concurrent backup created a run directory"
wait "$LOCK_HOLDER" 2>/dev/null || true
rm -f "$BACKUPS/.backup.lock"

# --- disk space guard -------------------------------------------------------
echo "== disk space guard =="
RUNS_BEFORE="$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d | wc -l)"
TEST_MIN_FREE=999999999 run_backup_all >/dev/null 2>&1
DISK_RC=$?
RUNS_AFTER="$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d | wc -l)"
[[ "$DISK_RC" != "0" ]] && pass "insufficient disk space fails the backup" \
  || fail "insufficient disk space was accepted"
[[ "$RUNS_BEFORE" == "$RUNS_AFTER" ]] && pass "disk space failure leaves no run directory" \
  || fail "disk space failure created a run directory"

# --- failure path -----------------------------------------------------------
echo "== failure path =="
env PGHOST=127.0.0.1 PGPORT=55999 PGUSER=postgres PGDATABASE=testsrc \
    UPLOADS_DIR="$UPLOADS" MIN_FREE_DISK_MB=1 \
    "$BACKUP_SCRIPTS/backup-all.sh" --backup-dir "$BACKUPS" --label failing >/dev/null 2>&1
FAIL_RC=$?
[[ "$FAIL_RC" != "0" ]] && pass "unreachable database fails the backup" \
  || fail "unreachable database did not fail the backup"
FAIL_MANIFEST="$(find "$BACKUPS" -mindepth 2 -maxdepth 2 -name manifest.env -print | sort | tail -1)"
grep -qx 'BACKUP_STATUS=FAILED' "$FAIL_MANIFEST" \
  && pass "failed run records BACKUP_STATUS=FAILED" || fail "failed run has no FAILED status"

# --- restore ----------------------------------------------------------------
echo "== PostgreSQL restore =="
if env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
    "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$MANIFEST" \
    --target-db testsrc_restore --confirm >"$WORK/restore.out" 2>&1; then
  pass "restore into an empty disposable database"
else
  fail "restore failed"; sed -n '1,10p' "$WORK/restore.out"
fi
RESTORED_ROWS="$(psql_q testsrc_restore 'SELECT count(*) FROM items' 2>/dev/null)"
[[ "$RESTORED_ROWS" == "3" ]] && pass "restored row count matches (3)" \
  || fail "restored row count is $RESTORED_ROWS"
RESTORED_LABELS="$(psql_q testsrc_restore "SELECT string_agg(label, ',' ORDER BY id) FROM items" 2>/dev/null)"
[[ "$RESTORED_LABELS" == "alpha,beta,gamma" ]] && pass "restored content matches" \
  || fail "restored content differs: $RESTORED_LABELS"

bad_if "restore refuses the project database name" \
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$MANIFEST" --target-db vetconnect --confirm
bad_if "restore refuses port 5432 by default" \
  env PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$MANIFEST" --target-db testsrc_restore --confirm
bad_if "restore refuses the source database" \
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres PGDATABASE=testsrc \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$MANIFEST" --target-db testsrc --confirm
bad_if "restore requires --confirm" \
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$MANIFEST" --target-db testsrc_restore
bad_if "restore refuses a non-empty target without --allow-non-empty" \
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$MANIFEST" --target-db testsrc_restore --confirm

# --- corruption handling ----------------------------------------------------
echo "== corruption handling =="
TAMPERED="$WORK/tampered"
cp -a "$RUN_DIR" "$TAMPERED"
printf 'x' >> "$TAMPERED/$DUMP_FILE"
bad_if "modified dump fails verify-backup.sh" "$BACKUP_SCRIPTS/verify-backup.sh" "$TAMPERED"
bad_if "modified dump fails the restore" \
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$TAMPERED/manifest.env" \
  --target-db testsrc_restore --confirm --allow-non-empty

CORRUPT="$WORK/corrupt"
cp -a "$RUN_DIR" "$CORRUPT"
head -c 120 "$RUN_DIR/$DUMP_FILE" > "$CORRUPT/$DUMP_FILE"
NEW_SHA="$(sha256sum "$CORRUPT/$DUMP_FILE" | awk '{print $1}')"
sed -i "s/^DATABASE_SHA256=.*/DATABASE_SHA256=${NEW_SHA}/" "$CORRUPT/manifest.env"
printf '%s  %s\n' "$NEW_SHA" "$DUMP_FILE" > "$CORRUPT/${DUMP_FILE}.sha256"
sed -i "s/^SHA256=.*/SHA256=${NEW_SHA}/" "$CORRUPT/${DUMP_FILE}.manifest"
bad_if "truncated dump fails offline verification" "$BACKUP_SCRIPTS/verify-backup.sh" "$CORRUPT"
psql_q postgres "CREATE DATABASE testsrc_fail;" >/dev/null
bad_if "truncated dump fails the restore even with a matching checksum" \
  env PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres \
  "$BACKUP_SCRIPTS/restore-postgres.sh" --manifest "$CORRUPT/manifest.env" \
  --target-db testsrc_fail --confirm
FAIL_TABLES="$(psql_q testsrc_fail "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'" 2>/dev/null)"
[[ "$FAIL_TABLES" == "0" ]] && pass "failed restore left the target database empty" \
  || fail "failed restore left $FAIL_TABLES table(s)"

# --- uploads restore --------------------------------------------------------
echo "== uploads restore =="
RESTORE_DIR="$WORK/restored-uploads"
if UPLOADS_DIR="$UPLOADS" "$BACKUP_SCRIPTS/restore-uploads.sh" --manifest "$MANIFEST" \
    --destination "$RESTORE_DIR" --confirm >"$WORK/uploads.out" 2>&1; then
  pass "uploads restore into a separate directory"
else
  fail "uploads restore failed"; sed -n '1,8p' "$WORK/uploads.out"
fi
SRC_SUM="$(cd "$UPLOADS" && find . -type f -print0 | sort -z | xargs -0 sha256sum)"
DST_SUM="$(cd "$RESTORE_DIR" && find . -type f -print0 | sort -z | xargs -0 sha256sum)"
[[ -n "$SRC_SUM" && "$SRC_SUM" == "$DST_SUM" ]] && pass "uploads content matches (3 files)" \
  || fail "uploads content differs"
[[ "$(stat -c %a "$RESTORE_DIR/livestock/a/photo1.png")" == "640" ]] \
  && pass "restored uploads keep file modes" || fail "restored uploads lost file modes"

bad_if "uploads restore refuses the original uploads directory" \
  env UPLOADS_DIR="$UPLOADS" "$BACKUP_SCRIPTS/restore-uploads.sh" --manifest "$MANIFEST" \
  --destination "$UPLOADS" --confirm --allow-non-empty
bad_if "uploads restore refuses a non-empty destination without --allow-non-empty" \
  env UPLOADS_DIR="$UPLOADS" "$BACKUP_SCRIPTS/restore-uploads.sh" --manifest "$MANIFEST" \
  --destination "$RESTORE_DIR" --confirm
mkdir -p "$WORK/no-checksum"
cp "$RUN_DIR/$UPLOADS_FILE" "$WORK/no-checksum/$UPLOADS_FILE"
bad_if "uploads restore refuses an archive without any checksum" \
  "$BACKUP_SCRIPTS/restore-uploads.sh" --archive "$WORK/no-checksum/$UPLOADS_FILE" \
  --destination "$WORK/new-dir" --confirm

TRAVERSAL="$WORK/traversal.tar.gz"
python3 - "$TRAVERSAL" <<'PY'
import io, sys, tarfile
with tarfile.open(sys.argv[1], "w:gz") as archive:
    payload = b"escape\n"
    info = tarfile.TarInfo("../escape.txt")
    info.size = len(payload)
    archive.addfile(info, io.BytesIO(payload))
PY
bad_if "path-traversal archive is rejected" \
  "$BACKUP_SCRIPTS/restore-uploads.sh" --archive "$TRAVERSAL" \
  --checksum "$(sha256sum "$TRAVERSAL" | awk '{print $1}')" \
  --destination "$WORK/traversal-out" --confirm
[[ ! -e "$WORK/escape.txt" ]] && pass "traversal archive wrote nothing outside the destination" \
  || fail "traversal archive escaped the destination"

# --- retention --------------------------------------------------------------
echo "== retention =="
OLD_OK="$BACKUPS/vetconnect-backup-20200101T000000Z"
OLD_FAILED="$BACKUPS/vetconnect-backup-20200102T000000Z"
mkdir -p "$OLD_OK" "$OLD_FAILED"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=2020-01-01T00:00:00Z\n' > "$OLD_OK/manifest.env"
printf 'BACKUP_STATUS=FAILED\nBACKUP_TIMESTAMP=2020-01-02T00:00:00Z\n' > "$OLD_FAILED/manifest.env"
touch -d '2020-01-01 00:00:00' "$OLD_OK"
touch -d '2020-01-02 00:00:00' "$OLD_FAILED"
printf 'outside\n' > "$BACKUPS/keep-me.txt"

ok_if "retention dry-run succeeds" \
  "$BACKUP_SCRIPTS/prune-backups.sh" --backup-dir "$BACKUPS" --retention-days 1 \
  --min-keep 1 --dry-run
[[ -d "$OLD_OK" ]] && pass "dry-run does not delete anything" || fail "dry-run deleted a backup"

ok_if "retention applies with --min-keep 1" \
  "$BACKUP_SCRIPTS/prune-backups.sh" --backup-dir "$BACKUPS" --retention-days 1 --min-keep 1
[[ ! -d "$OLD_OK" ]] && pass "expired verified run removed" || fail "expired verified run kept"
[[ -d "$OLD_FAILED" ]] && pass "FAILED run preserved by retention" || fail "FAILED run was removed"
[[ -f "$BACKUPS/keep-me.txt" ]] && pass "file outside backup runs preserved" || fail "outside file removed"
[[ -d "$RUN_DIR" ]] && pass "newest verified run preserved" || fail "newest verified run removed"

# --- offsite workflow (canonical) ------------------------------------------
echo "== offsite workflow =="
S3_ROOT="$WORK/s3"
S3_OUT="$WORK/s3.out"
python3 "$SCRIPT_DIR/mock_s3.py" --root "$S3_ROOT" --fail-first 1 >"$S3_OUT" 2>&1 &
MOCK_PIDS+=($!)
for _ in $(seq 1 50); do [[ -s "$S3_OUT" ]] && break; sleep 0.1; done
S3_PORT="$(sed -n 's/^LISTENING=//p' "$S3_OUT" | head -1)"
[[ -n "$S3_PORT" ]] && pass "local S3 stand-in listening on 127.0.0.1:$S3_PORT" \
  || fail "local S3 stand-in did not start"

SECRET_CANARY="c52-offsite-secret-canary"
PASSPHRASE="$WORK/passphrase.txt"
printf 'drill-passphrase\n' > "$PASSPHRASE"
chmod 600 "$PASSPHRASE"

# Encryption is mandatory: 'none' is refused before anything is written.
bad_if "offsite.sh refuses ENCRYPTION_MODE=none (no plaintext upload)" \
  env OFFSITE_ADAPTER=local OFFSITE_LOCAL_DIR="$WORK/offsite-plain" \
      ENCRYPTION_MODE=none "$BACKUP_SCRIPTS/offsite.sh" upload "$RUN_DIR"
PLAIN_OBJECTS="$(find "$WORK/offsite-plain" -type f 2>/dev/null | wc -l)"
[[ "$PLAIN_OBJECTS" == "0" ]] && pass "refused plaintext upload wrote no object" \
  || fail "plaintext upload wrote $PLAIN_OBJECTS object(s)"

s3_offsite() {
  env OFFSITE_ADAPTER=s3 OFFSITE_ENDPOINT="http://127.0.0.1:${S3_PORT}" OFFSITE_BUCKET=backups \
      OFFSITE_ACCESS_KEY_ID=test-access-key OFFSITE_SECRET_ACCESS_KEY="$SECRET_CANARY" \
      OFFSITE_REGION=us-east-1 OFFSITE_RETRIES=3 OFFSITE_TIMEOUT=10 \
      OFFSITE_ALLOW_INSECURE=1 OFFSITE_PREFIX=backups \
      ENCRYPTION_MODE=gpg ENCRYPTION_KEY_FILE="$PASSPHRASE" \
      "$BACKUP_SCRIPTS/offsite.sh" "$@"
}

ok_if "offsite upload succeeds (retries an injected HTTP 500)" s3_offsite upload "$RUN_DIR"
REMOTE_FILES="$(find "$S3_ROOT/backups" -type f | wc -l)"
[[ "$REMOTE_FILES" -eq 1 ]] && pass "remote copy contains one encrypted workflow object" \
  || fail "remote copy has $REMOTE_FILES object(s)"
REMOTE_OBJECT="$(find "$S3_ROOT/backups" -type f | head -1)"
grep -q 'BACKUP_STATUS=SUCCESS' "$REMOTE_OBJECT" 2>/dev/null \
  && fail "the remote object contains plaintext manifest data" \
  || pass "the remote object is encrypted (no plaintext manifest)"
ok_if "offsite verify re-downloads and re-checks the object" s3_offsite verify "$RUN_DIR"

RECEIPT="$RUN_DIR/offsite.env"
cp "$RECEIPT" "$WORK/receipt.good" 2>/dev/null || true
[[ -f "$RECEIPT" ]] && pass "offsite receipt written inside the run directory (canonical contract)" \
  || fail "canonical offsite receipt missing"
[[ "$(stat -c %a "$RECEIPT" 2>/dev/null)" == "600" ]] && pass "receipt mode is 600" \
  || fail "receipt mode is $(stat -c %a "$RECEIPT" 2>/dev/null)"
grep -qx 'OFFSITE_STATUS=VERIFIED' "$RECEIPT" 2>/dev/null \
  && pass "receipt records VERIFIED" || fail "receipt has no VERIFIED marker"
grep -qx "RUN_ID=$(basename "$RUN_DIR")" "$RECEIPT" 2>/dev/null \
  && pass "receipt records the run ID" || fail "receipt run ID missing or wrong"
grep -qx 'OBJECT_1_ENCRYPTED=1' "$RECEIPT" 2>/dev/null \
  && pass "receipt records that the object is encrypted" || fail "receipt does not record encryption"
grep -q "$SECRET_CANARY" "$RECEIPT" && fail "receipt leaked the secret key" \
  || pass "receipt contains no credentials"

sed -i 's/^RUN_ID=.*/RUN_ID=some-other-run/' "$RECEIPT" 2>/dev/null || true
bad_if "offsite verify rejects a receipt from another run" s3_offsite verify "$RUN_DIR"
cp "$WORK/receipt.good" "$RECEIPT" 2>/dev/null || true

OBJECT_NAME="$(grep '^OBJECT_1_NAME=' "$RECEIPT" | cut -d= -f2)"
ok_if "offsite fetch downloads, decrypts and extracts a run" s3_offsite fetch "$OBJECT_NAME" "$WORK/offsite-fetched"
[[ "$(sha256sum "$RUN_DIR/manifest.env" | awk '{print $1}')" == \
   "$(sha256sum "$WORK/offsite-fetched/$(basename "$RUN_DIR")/manifest.env" 2>/dev/null | awk '{print $1}')" ]] \
  && pass "fetched content matches the backup" || fail "fetched content differs"

# A wrong encryption key must never decrypt a backup.
WRONG_KEY="$WORK/wrong.key"
printf 'wrong-passphrase\n' > "$WRONG_KEY"
chmod 600 "$WRONG_KEY"
bad_if "offsite fetch fails with the wrong encryption key" \
  env OFFSITE_ADAPTER=s3 OFFSITE_ENDPOINT="http://127.0.0.1:${S3_PORT}" OFFSITE_BUCKET=backups \
      OFFSITE_ACCESS_KEY_ID=test-access-key OFFSITE_SECRET_ACCESS_KEY="$SECRET_CANARY" \
      OFFSITE_REGION=us-east-1 OFFSITE_RETRIES=1 OFFSITE_TIMEOUT=10 \
      OFFSITE_ALLOW_INSECURE=1 OFFSITE_PREFIX=backups \
      ENCRYPTION_MODE=gpg ENCRYPTION_KEY_FILE="$WRONG_KEY" \
      "$BACKUP_SCRIPTS/offsite.sh" fetch "$OBJECT_NAME" "$WORK/offsite-wrong-key"

printf 'tamper' >> "$REMOTE_OBJECT"
bad_if "offsite verify detects a corrupted remote object" s3_offsite verify "$RUN_DIR"
s3_offsite upload "$RUN_DIR" >/dev/null 2>&1 || true

# The Python module is transport only; the deprecated commands are gone.
bad_if "deprecated per-artifact upload command is gone" \
  env OFFSITE_ENDPOINT="http://127.0.0.1:${S3_PORT}" OFFSITE_BUCKET=b \
  OFFSITE_ACCESS_KEY_ID=k OFFSITE_SECRET_ACCESS_KEY=s OFFSITE_ALLOW_INSECURE=1 \
  python3 "$OPS_DIR/offsite_backup.py" upload "$RUN_DIR"
python3 "$OPS_DIR/offsite_backup.py" --help >"$WORK/pyhelp" 2>&1 || true
if grep -qw 'upload\|verify' "$WORK/pyhelp" || ! grep -q '{put,get,sha}' "$WORK/pyhelp"; then
  fail "transport CLI still exposes deprecated commands"
else
  pass "transport CLI exposes only put/get/sha"
fi

bad_if "plaintext http endpoint refused without an override" \
  env OFFSITE_ENDPOINT="http://127.0.0.1:${S3_PORT}" OFFSITE_BUCKET=b \
  OFFSITE_ACCESS_KEY_ID=k OFFSITE_SECRET_ACCESS_KEY=s \
  python3 "$OPS_DIR/offsite_backup.py" put "$RUN_DIR/manifest.env" probe
bad_if "missing credentials refused" \
  env -u OFFSITE_ACCESS_KEY_ID OFFSITE_ENDPOINT="http://127.0.0.1:${S3_PORT}" \
  OFFSITE_BUCKET=b OFFSITE_SECRET_ACCESS_KEY=s OFFSITE_ALLOW_INSECURE=1 \
  python3 "$OPS_DIR/offsite_backup.py" put "$RUN_DIR/manifest.env" probe
bad_if "non-local endpoint refused without OFFSITE_ALLOW_REMOTE" \
  env OFFSITE_ENDPOINT="https://storage.provider.example" OFFSITE_BUCKET=b \
  OFFSITE_ACCESS_KEY_ID=k OFFSITE_SECRET_ACCESS_KEY=s \
  python3 "$OPS_DIR/offsite_backup.py" put "$RUN_DIR/manifest.env" probe
bad_if "offsite upload refuses a non-SUCCESS run" \
  env OFFSITE_ADAPTER=local OFFSITE_LOCAL_DIR="$WORK/offsite-fail" \
  ENCRYPTION_MODE=gpg ENCRYPTION_KEY_FILE="$PASSPHRASE" \
  "$BACKUP_SCRIPTS/offsite.sh" upload "$(dirname "$FAIL_MANIFEST")"
[[ ! -f "$(dirname "$FAIL_MANIFEST")/offsite.env" ]] \
  && pass "failed offsite upload writes no receipt" || fail "failed offsite upload wrote a receipt"

# --- monitoring -------------------------------------------------------------
echo "== monitoring and alerting =="
CHECK_UP_OUT="$WORK/health-up.out"
python3 "$SCRIPT_DIR/mock_http.py" --body '{"status":"UP"}' >"$WORK/up.out" 2>&1 &
MOCK_PIDS+=($!)
python3 "$SCRIPT_DIR/mock_http.py" --body '{"status":"DOWN"}' >"$WORK/down.out" 2>&1 &
MOCK_PIDS+=($!)
CAPTURE="$WORK/webhook.log"
python3 "$SCRIPT_DIR/mock_http.py" --capture "$CAPTURE" >"$WORK/hook.out" 2>&1 &
MOCK_PIDS+=($!)
for _ in $(seq 1 50); do
  [[ -s "$WORK/up.out" && -s "$WORK/down.out" && -s "$WORK/hook.out" ]] && break
  sleep 0.1
done
UP_PORT="$(sed -n 's/^LISTENING=//p' "$WORK/up.out" | head -1)"
DOWN_PORT="$(sed -n 's/^LISTENING=//p' "$WORK/down.out" | head -1)"
HOOK_PORT="$(sed -n 's/^LISTENING=//p' "$WORK/hook.out" | head -1)"
[[ -n "$UP_PORT" && -n "$DOWN_PORT" && -n "$HOOK_PORT" ]] && pass "mock health and webhook servers started" \
  || fail "mock servers did not start"

monitor() {
  local url="$1"; shift
  env MONITOR_ENV_FILE="$WORK/no-monitor.env" BACKEND_HEALTH_URL="$url" \
      BACKUP_ROOT="$BACKUPS" UPLOADS_DIR="$UPLOADS" DISK_PATHS="$BACKUPS,$UPLOADS" \
      ALERT_LOG="$WORK/alerts.log" ALERT_WEBHOOK_URL="http://127.0.0.1:${HOOK_PORT}/hook" \
      HTTP_TIMEOUT=3 "$@" "$OPS_DIR/check-health.sh"
}

ok_if "monitor passes with a healthy backend" monitor "http://127.0.0.1:${UP_PORT}/actuator/health"
monitor "http://127.0.0.1:${UP_PORT}/actuator/health" MONITOR_CONTAINERS="$CONTAINER" >/dev/null 2>&1
[[ $? -eq 0 ]] && pass "monitor accepts a running container" || fail "monitor rejected a running container"

bad_if "monitor fails when the backend reports DOWN" \
  monitor "http://127.0.0.1:${DOWN_PORT}/actuator/health" MONITOR_CONTAINERS="$CONTAINER"
grep -q 'vetconnect-monitor' "$CAPTURE" 2>/dev/null \
  && pass "alert webhook received the monitor alert" || fail "alert webhook received nothing"
grep -q "$SECRET_CANARY" "$CAPTURE" 2>/dev/null \
  && fail "alert payload leaked a secret" || pass "alert payload contains no secrets"
grep -q 'CRITICAL' "$WORK/alerts.log" 2>/dev/null \
  && pass "alert was also recorded in the local alert log" || fail "local alert log has no entry"

bad_if "monitor fails when a watched container is missing" \
  monitor "http://127.0.0.1:${UP_PORT}/actuator/health" MONITOR_CONTAINERS="c52-missing-container,$CONTAINER"

mkdir -p "$WORK/empty-backups-age/vetconnect-backup-20200103T000000Z"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=2020-01-03T00:00:00Z\n' \
  > "$WORK/empty-backups-age/vetconnect-backup-20200103T000000Z/manifest.env"
bad_if "monitor reports a stale backup as CRITICAL" \
  env MONITOR_ENV_FILE="$WORK/no-monitor.env" BACKEND_HEALTH_URL="http://127.0.0.1:${UP_PORT}/actuator/health" \
  BACKUP_ROOT="$WORK/empty-backups-age" UPLOADS_DIR="$UPLOADS" ALERT_LOG="$WORK/alerts.log" \
  HTTP_TIMEOUT=3 MONITOR_CONTAINERS="$CONTAINER" "$OPS_DIR/check-health.sh"
bad_if "monitor fails when the backup root has no verified run" \
  env MONITOR_ENV_FILE="$WORK/no-monitor.env" BACKEND_HEALTH_URL="http://127.0.0.1:${UP_PORT}/actuator/health" \
  BACKUP_ROOT="$WORK/empty-backups-none" UPLOADS_DIR="$UPLOADS" ALERT_LOG="$WORK/alerts.log" \
  HTTP_TIMEOUT=3 MONITOR_CONTAINERS="$CONTAINER" "$OPS_DIR/check-health.sh"
mkdir -p "$WORK/empty-backups-none"

if env ALERT_LOG="$WORK/alerts2.log" ALERT_WEBHOOK_URL="http://127.0.0.1:1/hook" \
    "$OPS_DIR/notify.sh" CRITICAL test "unreachable webhook" \
    >/dev/null 2>"$WORK/notify.err"; then
  pass "notify.sh exits 0 when the webhook is unreachable"
else
  fail "notify.sh returned non-zero for an unreachable webhook"
fi
grep -q 'webhook notification failed' "$WORK/notify.err" \
  && pass "notify.sh reports the failed webhook on stderr" \
  || fail "notify.sh did not report the failed webhook"

# --- scheduler --------------------------------------------------------------
echo "== scheduler configuration =="
UNITS_DIR="$WORK/units"
ok_if "scheduler units render" \
  "$OPS_DIR/install-schedulers.sh" --output-dir "$UNITS_DIR" --check \
  --user "$(id -un)" --group "$(id -gn)" \
  --backup-schedule "*-*-* 03:30:00" --monitor-schedule "*:0/10"
grep -qx 'OnCalendar=\*-\*-\* 03:30:00' "$UNITS_DIR/vetconnect-backup.timer" \
  && pass "backup schedule came from configuration" || fail "backup OnCalendar not substituted"
grep -qx 'OnCalendar=\*:0/10' "$UNITS_DIR/vetconnect-monitor.timer" \
  && pass "monitor schedule came from configuration" || fail "monitor OnCalendar not substituted"
if grep -q '@[A-Z_]*@' "$UNITS_DIR"/vetconnect-*; then
  fail "rendered units still contain placeholders"
else
  pass "no unrendered placeholders"
fi
grep -qx 'Persistent=true' "$UNITS_DIR/vetconnect-backup.timer" \
  && pass "backup timer catches up after downtime" || fail "backup timer is not persistent"
grep -q 'EnvironmentFile=-/etc/vetconnect/backup.env' "$UNITS_DIR/vetconnect-backup.service" \
  && pass "backup unit loads the protected env file" || fail "backup unit does not load the env file"
grep -qx 'OnCalendar=Sun \*-\*-\* 04:00:00' "$UNITS_DIR/vetconnect-restore-verify.timer" \
  && pass "weekly restore verification timer rendered" || fail "restore verification timer missing"
ok_if "restore-verify.sh --help works" "$OPS_DIR/restore-verify.sh" --help
if command -v systemd-analyze >/dev/null 2>&1; then
  ok_if "systemd-analyze verify accepts the rendered units" \
    systemd-analyze verify "$UNITS_DIR/vetconnect-backup.service" "$UNITS_DIR/vetconnect-backup.timer" \
    "$UNITS_DIR/vetconnect-monitor.service" "$UNITS_DIR/vetconnect-monitor.timer"
else
  echo "SKIP  systemd-analyze not available"
fi

# --- job wrapper (end to end, no alerts) ------------------------------------
echo "== scheduled job wrapper =="
JOB_ROOT="$WORK/job-backups"
JOB_LOG="$WORK/job.log"
JOB_OUT="$WORK/job.out"
env BACKUP_ENV_FILE="$WORK/no-env-file" BACKUP_JOB_LOG="$JOB_LOG" ALERT_LOG="$WORK/alerts.log" \
    PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres PGDATABASE=testsrc \
    UPLOADS_DIR="$UPLOADS" BACKUP_ROOT="$JOB_ROOT" MIN_FREE_DISK_MB=1 \
    RETENTION_DAYS=7 MIN_VERIFIED_BACKUPS=1 BACKUP_LABEL=job \
    "$OPS_DIR/backup-job.sh" >"$JOB_OUT" 2>&1
JOB_RC=$?
[[ "$JOB_RC" == "0" ]] && pass "backup job succeeds" || fail "backup job exited $JOB_RC"
grep -q 'backup job SUCCESS' "$JOB_LOG" 2>/dev/null \
  && pass "job writes a success line to the log" || fail "job log has no success line"
JOB_RUN_DIR="$(tail -1 "$JOB_OUT")"
[[ -d "$JOB_RUN_DIR" ]] && pass "job reports the created run directory" || fail "job output has no run directory"
ok_if "job output passes verify-backup.sh" "$BACKUP_SCRIPTS/verify-backup.sh" "$JOB_RUN_DIR"
JOB_STATUS="$JOB_ROOT/.last-backup.env"
[[ -f "$JOB_STATUS" ]] && pass "job writes the shared status file" || fail "job wrote no status file"
grep -qx 'BACKUP_STATUS=SUCCESS' "$JOB_STATUS" 2>/dev/null \
  && pass "successful job records SUCCESS" || fail "successful job did not record SUCCESS"
grep -qx "BACKUP_RUN_ID=$(basename "$JOB_RUN_DIR")" "$JOB_STATUS" 2>/dev/null \
  && pass "status records the run ID" || fail "status run ID missing or wrong"
grep -qx "BACKUP_RUN_DIR=$JOB_RUN_DIR" "$JOB_STATUS" 2>/dev/null \
  && pass "status records the run directory" || fail "status run directory missing or wrong"
grep -qx 'OFFSITE_STATUS=SKIPPED' "$JOB_STATUS" 2>/dev/null \
  && pass "status records that offsite was skipped" || fail "status offsite value wrong"
grep -qx 'VERIFY_STATUS=VERIFIED' "$JOB_STATUS" 2>/dev/null \
  && pass "status records the verification result" || fail "status verify value wrong or missing"

JOB_FAIL_OUT="$WORK/job-fail.out"
env BACKUP_ENV_FILE="$WORK/no-env-file" BACKUP_JOB_LOG="$WORK/job-fail.log" \
    PGHOST=127.0.0.1 PGPORT=55999 PGUSER=postgres PGDATABASE=testsrc \
    UPLOADS_DIR="$UPLOADS" BACKUP_ROOT="$WORK/job-backups-fail" MIN_FREE_DISK_MB=1 \
    BACKUP_LABEL=jobfail ALERT_LOG="$WORK/alerts.log" \
    "$OPS_DIR/backup-job.sh" >"$JOB_FAIL_OUT" 2>&1
[[ $? -ne 0 ]] && pass "backup job fails when the backup fails" || fail "backup job hid a failure"
grep -q 'CRITICAL' "$WORK/alerts.log" 2>/dev/null \
  && pass "failed job sent a CRITICAL alert" || fail "failed job sent no alert"
FAIL_STATUS="$WORK/job-backups-fail/.last-backup.env"
[[ -f "$FAIL_STATUS" ]] && pass "failed job writes the status file" || fail "failed job wrote no status file"
grep -qx 'BACKUP_STATUS=FAILED' "$FAIL_STATUS" 2>/dev/null \
  && pass "failed job records FAILED (no stale SUCCESS)" || fail "failed job did not record FAILED"

# A second job must not start while the first holds the lock.
JOB_LOCK_ROOT="$WORK/job-backups-lock"
mkdir -p "$JOB_LOCK_ROOT"
( flock -n 9 || exit 1; sleep 3 ) 9>"$JOB_LOCK_ROOT/.backup.lock" &
JOB_LOCK_HOLDER=$!
sleep 0.5
env BACKUP_ENV_FILE="$WORK/no-env-file" BACKUP_JOB_LOG="$WORK/job-lock.log" \
    PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres PGDATABASE=testsrc \
    UPLOADS_DIR="$UPLOADS" BACKUP_ROOT="$JOB_LOCK_ROOT" MIN_FREE_DISK_MB=1 \
    "$OPS_DIR/backup-job.sh" >"$WORK/job-lock.out" 2>&1
JOB_LOCK_RC=$?
wait "$JOB_LOCK_HOLDER" 2>/dev/null || true
[[ "$JOB_LOCK_RC" == "75" ]] && pass "concurrent job exits 75 (EX_TEMPFAIL)" \
  || fail "concurrent job exited $JOB_LOCK_RC, expected 75"
[[ -z "$(find "$JOB_LOCK_ROOT" -mindepth 1 -maxdepth 1 -type d)" ]] \
  && pass "concurrent job created no backup run" || fail "concurrent job created a run"
[[ ! -f "$JOB_LOCK_ROOT/.last-backup.env" ]] \
  && pass "concurrent job did not write a false status" || fail "concurrent job wrote a status"
grep -q 'another backup job is running' "$WORK/job-lock.log" 2>/dev/null \
  && pass "concurrent job logs the skip" || fail "concurrent job did not log the skip"

# --- monitoring reads the shared status contract ----------------------------
echo "== monitoring status contract =="
METRICS_ROOT="$WORK/metrics-backups"
mkdir -p "$METRICS_ROOT"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_RUN_DIR=%s\nBACKUP_RUN_ID=%s\nOFFSITE_STATUS=VERIFIED\n' \
  "$JOB_RUN_DIR" "$(basename "$JOB_RUN_DIR")" > "$METRICS_ROOT/.last-backup.env"
BACKUP_ROOT="$METRICS_ROOT" "$OPS_DIR/collect-metrics.sh" > "$WORK/metrics-ok.prom" 2>"$WORK/metrics-ok.err"
grep -qx 'vetconnect_backup_last_status 1' "$WORK/metrics-ok.prom" \
  && pass "monitoring reads a SUCCESS status as healthy" || fail "monitoring did not read SUCCESS"
grep -qx 'vetconnect_backup_rpo_seconds 86400' "$WORK/metrics-ok.prom" \
  && pass "monitoring exposes the 24h RPO target" || fail "monitoring RPO metric missing"
printf 'BACKUP_STATUS=FAILED\nBACKUP_RUN_DIR=%s\nOFFSITE_STATUS=FAILED\nVERIFY_STATUS=FAILED\n' "$JOB_RUN_DIR" > "$METRICS_ROOT/.last-backup.env"
BACKUP_ROOT="$METRICS_ROOT" "$OPS_DIR/collect-metrics.sh" > "$WORK/metrics-fail.prom" 2>/dev/null
grep -qx 'vetconnect_backup_last_status 0' "$WORK/metrics-fail.prom" \
  && pass "monitoring reads FAILED as unhealthy" || fail "monitoring did not read FAILED"
grep -qx 'vetconnect_backup_offsite_status 0' "$WORK/metrics-fail.prom" \
  && pass "monitoring exposes offsite upload failure" || fail "offsite failure metric missing"
grep -qx 'vetconnect_backup_verify_status 0' "$WORK/metrics-fail.prom" \
  && pass "monitoring exposes verification failure" || fail "verify failure metric missing"
printf 'RESTORE_VERIFY_STATUS=FAILED\nRESTORE_VERIFY_TIMESTAMP=%s\nRESTORE_VERIFY_CHECKS=35\nRESTORE_VERIFY_FAILURES=1\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$METRICS_ROOT/.last-restore-verify.env"
BACKUP_ROOT="$METRICS_ROOT" "$OPS_DIR/collect-metrics.sh" > "$WORK/metrics-rv-fail.prom" 2>/dev/null
grep -qx 'vetconnect_restore_verify_status 0' "$WORK/metrics-rv-fail.prom" \
  && pass "monitoring exposes a failed restore verification" || fail "restore verify failure metric missing"
printf 'RESTORE_VERIFY_STATUS=SUCCESS\nRESTORE_VERIFY_TIMESTAMP=%s\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$METRICS_ROOT/.last-restore-verify.env"
BACKUP_ROOT="$METRICS_ROOT" "$OPS_DIR/collect-metrics.sh" > "$WORK/metrics-rv-ok.prom" 2>/dev/null
grep -qx 'vetconnect_restore_verify_status 1' "$WORK/metrics-rv-ok.prom" \
  && pass "monitoring exposes a passing restore verification" || fail "restore verify success metric missing"

# --- consolidation contracts (Phase C4.3) -----------------------------------
echo "== consolidation contracts =="

# 1. One scheduler definition in the repository.
[[ ! -e "$REPO_DIR/infrastructure/systemd/vetconnect-backup.service" ]] \
  && pass "duplicate systemd unit removed" || fail "duplicate systemd unit still present"
grep -q 'SuccessExitStatus=75' "$OPS_DIR/systemd/vetconnect-backup.service.template" \
  && pass "canonical unit treats a lock skip as success" \
  || fail "a lock skip would mark the unit failed"

# 2. The deprecated entrypoint shares the canonical lock and delegates.
WRAP_ROOT="$WORK/wrap-root"
mkdir -p "$WRAP_ROOT"
( flock -n 9 || exit 1; sleep 3 ) 9>"$WRAP_ROOT/.backup.lock" &
WRAP_HOLDER=$!
sleep 0.5
env BACKUP_ENV_FILE="$WORK/no-env-file" BACKUP_JOB_LOG="$WORK/wrap.log" \
    PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres PGDATABASE=testsrc \
    UPLOADS_DIR="$UPLOADS" BACKUP_ROOT="$WRAP_ROOT" MIN_FREE_MB=1 ALERT_LOG="$WORK/alerts.log" \
    bash "$BACKUP_SCRIPTS/run-scheduled-backup.sh" >"$WORK/wrap.out" 2>&1
WRAP_RC=$?
wait "$WRAP_HOLDER" 2>/dev/null || true
[[ "$WRAP_RC" == "75" ]] && pass "deprecated entrypoint shares the canonical lock" \
  || fail "deprecated entrypoint exited $WRAP_RC, expected 75"
[[ -z "$(find "$WRAP_ROOT" -mindepth 1 -maxdepth 1 -type d 2>/dev/null)" ]] \
  && pass "deprecated entrypoint created no run while the lock was held" \
  || fail "deprecated entrypoint created a run while locked"

WRAP_OUT="$WORK/wrap-run.out"
env BACKUP_ENV_FILE="$WORK/no-env-file" BACKUP_JOB_LOG="$WORK/wrap.log" \
    PGHOST=127.0.0.1 PGPORT="$PGPORT" PGUSER=postgres PGDATABASE=testsrc \
    UPLOADS_DIR="$UPLOADS" BACKUP_ROOT="$WRAP_ROOT" MIN_FREE_MB=1 ALERT_LOG="$WORK/alerts.log" \
    bash "$BACKUP_SCRIPTS/run-scheduled-backup.sh" >"$WRAP_OUT" 2>&1
WRAP_RUN_RC=$?
[[ "$WRAP_RUN_RC" == "0" ]] && pass "deprecated entrypoint delegates to the canonical job" \
  || fail "deprecated entrypoint failed with $WRAP_RUN_RC"
WRAP_RUN_DIR="$(tail -1 "$WRAP_OUT")"
[[ -d "$WRAP_RUN_DIR" ]] && pass "deprecated entrypoint produced a canonical run" \
  || fail "deprecated entrypoint produced no run"
grep -qx 'BACKUP_STATUS=SUCCESS' "$WRAP_ROOT/.last-backup.env" 2>/dev/null \
  && pass "deprecated entrypoint writes the canonical status file" \
  || fail "deprecated entrypoint wrote no status"

# 2b. No environment override can split the canonical lock.
if grep -rq 'BACKUP_LOCK_FILE' "$BACKUP_SCRIPTS" "$OPS_DIR" --include='*.sh' --exclude-dir=tests; then
  fail "a BACKUP_LOCK_FILE override still exists in the backup scripts"
else
  pass "no lock path override remains in the backup scripts"
fi
LOCK_OVERRIDE_ROOT="$WORK/lock-override"
mkdir -p "$LOCK_OVERRIDE_ROOT"
( flock -n 9 || exit 1; sleep 3 ) 9>"$LOCK_OVERRIDE_ROOT/.backup.lock" &
LO_HOLDER=$!
sleep 0.5
env BACKUP_LOCK_FILE="$WORK/decoy.lock" PGHOST=127.0.0.1 PGPORT="$PGPORT" \
    PGUSER=postgres PGDATABASE=testsrc UPLOADS_DIR="$UPLOADS" MIN_FREE_DISK_MB=1 \
    "$BACKUP_SCRIPTS/backup-all.sh" --backup-dir "$LOCK_OVERRIDE_ROOT" \
    --uploads-dir "$UPLOADS" --label lo >"$WORK/lock-override.out" 2>&1
LO_RC=$?
wait "$LO_HOLDER" 2>/dev/null || true
[[ "$LO_RC" == "75" ]] && pass "a decoy BACKUP_LOCK_FILE cannot bypass the canonical lock" \
  || fail "backup-all exited $LO_RC with a decoy lock, expected 75"

# 3. offsite.sh is the single offsite workflow (local adapter round trip).
SHELL_RUN="$WORK/shell-run"
mkdir -p "$SHELL_RUN"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_ID=shell-run\nRUN_ID=shell-run\nBACKUP_TIMESTAMP=%s\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$SHELL_RUN/manifest.env"
printf 'shell-artifact\n' > "$SHELL_RUN/database.dump"
SHELL_KEY="$WORK/shell.key"
printf 'shell-passphrase\n' > "$SHELL_KEY"
chmod 600 "$SHELL_KEY"
shell_offsite() {
  env OFFSITE_ADAPTER=local OFFSITE_LOCAL_DIR="$WORK/offsite-shell" \
      ENCRYPTION_MODE=gpg ENCRYPTION_KEY_FILE="$SHELL_KEY" \
      "$BACKUP_SCRIPTS/offsite.sh" "$@"
}
ok_if "offsite.sh local adapter upload" shell_offsite upload "$SHELL_RUN"
ok_if "offsite.sh verify accepts the receipt" shell_offsite verify "$SHELL_RUN"
grep -qx 'OBJECT_COUNT=1' "$SHELL_RUN/offsite.env" 2>/dev/null \
  && pass "receipt uses the contract object list" || fail "receipt has no OBJECT_COUNT"
grep -q '^OBJECT_1_REMOTE_SHA256=' "$SHELL_RUN/offsite.env" 2>/dev/null \
  && pass "receipt records the remote checksum" || fail "receipt has no remote checksum"
grep -qx 'RUN_ID=shell-run' "$SHELL_RUN/offsite.env" 2>/dev/null \
  && pass "receipt records the run ID" || fail "receipt run ID wrong"
cp "$SHELL_RUN/offsite.env" "$WORK/shell-receipt.good"
sed -i 's/^RUN_ID=.*/RUN_ID=someone-else/' "$SHELL_RUN/offsite.env"
bad_if "offsite.sh verify rejects a receipt from another run" shell_offsite verify "$SHELL_RUN"
cp "$WORK/shell-receipt.good" "$SHELL_RUN/offsite.env"
SHELL_OBJECT="$(grep '^OFFSITE_OBJECT=' "$SHELL_RUN/offsite.env" | cut -d= -f2)"
ok_if "offsite.sh fetch downloads and decrypts a run" shell_offsite fetch "$SHELL_OBJECT" "$WORK/shell-fetched"
[[ "$(sha256sum "$SHELL_RUN/database.dump" | awk '{print $1}')" == \
   "$(sha256sum "$WORK/shell-fetched/shell-run/database.dump" 2>/dev/null | awk '{print $1}')" ]] \
  && pass "fetched content matches the backup" || fail "fetched content differs"

# 4. The S3 adapter keeps one workflow: the Python module is only transport.
shell_s3() {
  env OFFSITE_ADAPTER=s3 OFFSITE_ENDPOINT="http://127.0.0.1:${S3_PORT}" OFFSITE_BUCKET=shell-bucket \
      OFFSITE_ACCESS_KEY_ID=shell-key OFFSITE_SECRET_ACCESS_KEY="$SECRET_CANARY" \
      OFFSITE_ALLOW_INSECURE=1 OFFSITE_REGION=us-east-1 OFFSITE_PREFIX=shell \
      ENCRYPTION_MODE=gpg ENCRYPTION_KEY_FILE="$SHELL_KEY" \
      "$BACKUP_SCRIPTS/offsite.sh" "$@"
}
ok_if "offsite.sh s3 adapter upload" shell_s3 upload "$SHELL_RUN"
ok_if "offsite.sh s3 adapter verify" shell_s3 verify "$SHELL_RUN"
[[ "$(find "$S3_ROOT/shell-bucket/shell" -type f 2>/dev/null | wc -l)" -eq 1 ]] \
  && pass "s3 adapter stored one encrypted object" || fail "s3 adapter object count wrong"
grep -qx 'OFFSITE_ADAPTER=s3' "$SHELL_RUN/offsite.env" 2>/dev/null \
  && pass "receipt records the adapter" || fail "receipt has no adapter"

# 5. Retention uses the manifest timestamp, not the directory mtime.
TS_ROOT="$WORK/ts-retention"
mkdir -p "$TS_ROOT/vetconnect-backup-20200101T000000Z" "$TS_ROOT/vetconnect-backup-20200102T000000Z"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_ID=vetconnect-backup-20200101T000000Z\nBACKUP_TIMESTAMP=2020-01-01T00:00:00Z\n' \
  > "$TS_ROOT/vetconnect-backup-20200101T000000Z/manifest.env"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_ID=vetconnect-backup-20200102T000000Z\nBACKUP_TIMESTAMP=%s\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$TS_ROOT/vetconnect-backup-20200102T000000Z/manifest.env"
touch "$TS_ROOT/vetconnect-backup-20200101T000000Z"
TS_OUT="$(bash "$BACKUP_SCRIPTS/prune-backups.sh" --backup-dir "$TS_ROOT" --retention-days 1 --min-keep 1 --dry-run 2>&1)"
grep -q 'would remove: .*20200101' <<< "$TS_OUT" \
  && pass "retention ignores a fresh mtime on an old backup" \
  || fail "a fresh directory mtime kept an old backup"

# 6. --require-offsite protects runs that have no verified receipt.
RO="$WORK/req-offsite"
for name in vetconnect-backup-20200101T000000Z vetconnect-backup-20200102T000000Z vetconnect-backup-20990101T000000Z; do
  mkdir -p "$RO/$name"
  printf 'BACKUP_STATUS=SUCCESS\nBACKUP_ID=%s\nBACKUP_TIMESTAMP=2020-01-01T00:00:00Z\n' "$name" \
    > "$RO/$name/manifest.env"
done
printf 'OFFSITE_STATUS=VERIFIED\nRUN_ID=vetconnect-backup-20200102T000000Z\nOBJECT_COUNT=1\nOBJECT_1_KEY=k\nOBJECT_1_REMOTE_SHA256=dummy\n' \
  > "$RO/vetconnect-backup-20200102T000000Z/offsite.env"
printf 'OFFSITE_STATUS=VERIFIED\nRUN_ID=vetconnect-backup-20990101T000000Z\nOBJECT_COUNT=1\n' \
  > "$RO/vetconnect-backup-20990101T000000Z/offsite.env"
RO_OUT="$(bash "$BACKUP_SCRIPTS/prune-backups.sh" --backup-dir "$RO" --retention-days 1 --min-keep 1 --require-offsite --dry-run 2>&1)"
grep -q 'keeping .*20200101T000000Z: no VERIFIED offsite copy' <<< "$RO_OUT" \
  && pass "--require-offsite keeps a run without a verified receipt" \
  || fail "--require-offsite pruned a run without a receipt"
grep -q 'would remove: .*20200102' <<< "$RO_OUT" \
  && pass "--require-offsite prunes a verified, expired run" \
  || fail "--require-offsite kept a verified expired run"
printf 'OFFSITE_STATUS=VERIFIED\nRUN_ID=some-other-run\n' > "$RO/vetconnect-backup-20200102T000000Z/offsite.env"
RO_BAD="$(bash "$BACKUP_SCRIPTS/prune-backups.sh" --backup-dir "$RO" --retention-days 1 --min-keep 1 --require-offsite --dry-run 2>&1)"
grep -q 'would remove: .*20200102' <<< "$RO_BAD" \
  && fail "a receipt from another run authorized deletion" \
  || pass "a receipt from another run does not authorize deletion"

# 6b. Retention follows OFFSITE_ENABLED even without the explicit flag.
RP="$WORK/policy-offsite"
for name in vetconnect-backup-20200101T000000Z vetconnect-backup-20200102T000000Z vetconnect-backup-20200103T000000Z; do
  mkdir -p "$RP/$name"
  ts="${name#vetconnect-backup-}"
  printf 'BACKUP_STATUS=SUCCESS\nBACKUP_ID=%s\nBACKUP_TIMESTAMP=%s-%s-%sT00:00:00Z\n' \
    "$name" "${ts:0:4}" "${ts:4:2}" "${ts:6:2}" > "$RP/$name/manifest.env"
done
for name in vetconnect-backup-20200102T000000Z vetconnect-backup-20200103T000000Z; do
  printf 'OFFSITE_STATUS=VERIFIED\nRUN_ID=%s\nOBJECT_COUNT=1\n' "$name" > "$RP/$name/offsite.env"
done
RP_OUT="$(OFFSITE_ENABLED=1 bash "$BACKUP_SCRIPTS/prune-backups.sh" --backup-dir "$RP" \
  --retention-days 1 --min-keep 1 --dry-run 2>&1)"
grep -q 'keeping .*20200101T000000Z: no VERIFIED offsite copy' <<< "$RP_OUT" \
  && pass "OFFSITE_ENABLED=1 implies --require-offsite for a manual prune" \
  || fail "a manual prune ignored the offsite policy"
grep -q 'would remove: .*20200102' <<< "$RP_OUT" \
  && pass "policy-driven retention still prunes a verified run" \
  || fail "policy-driven retention kept a verified expired run"
grep -q 'would remove: .*20200103' <<< "$RP_OUT" \
  && fail "policy-driven retention removed the newest verified run" \
  || pass "policy-driven retention keeps the newest verified run"

# 7. Monitoring reads the canonical status contract.
MON_ROOT="$WORK/mon-backups"
mkdir -p "$MON_ROOT/vetconnect-backup-20261201T000000Z"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  > "$MON_ROOT/vetconnect-backup-20261201T000000Z/manifest.env"
monitor_at() {
  local root="$1" url="$2"; shift 2
  env MONITOR_ENV_FILE="$WORK/no-monitor.env" BACKEND_HEALTH_URL="$url" \
      BACKUP_ROOT="$root" UPLOADS_DIR="$UPLOADS" DISK_PATHS="$root,$UPLOADS" \
      ALERT_LOG="$WORK/alerts.log" HTTP_TIMEOUT=3 "$@" "$OPS_DIR/check-health.sh"
}
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=%s\nOFFSITE_STATUS=SKIPPED\nVERIFY_STATUS=VERIFIED\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$MON_ROOT/.last-backup.env"
ok_if "monitor accepts a fresh SUCCESS status" \
  monitor_at "$MON_ROOT" "http://127.0.0.1:${UP_PORT}/actuator/health"
printf 'BACKUP_STATUS=RUNNING\nBACKUP_TIMESTAMP=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  > "$MON_ROOT/.last-backup.env"
ok_if "monitor treats an in-progress run as a warning" \
  monitor_at "$MON_ROOT" "http://127.0.0.1:${UP_PORT}/actuator/health"
printf 'BACKUP_STATUS=FAILED\nBACKUP_TIMESTAMP=%s\nVERIFY_STATUS=FAILED\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$MON_ROOT/.last-backup.env"
bad_if "monitor reports a FAILED status over an older SUCCESS manifest" \
  monitor_at "$MON_ROOT" "http://127.0.0.1:${UP_PORT}/actuator/health"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=%s\nVERIFY_STATUS=FAILED\n' \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$MON_ROOT/.last-backup.env"
bad_if "monitor reports a failed verification" \
  monitor_at "$MON_ROOT" "http://127.0.0.1:${UP_PORT}/actuator/health"
rm -f "$MON_ROOT/.last-backup.env"

# The default backup-age threshold is the documented 24h RPO.
AGE_ROOT="$WORK/age-backups"
mkdir -p "$AGE_ROOT/vetconnect-backup-20261201T000000Z"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=%s\n' \
  "$(date -u -d '20 hours ago' +%Y-%m-%dT%H:%M:%SZ)" \
  > "$AGE_ROOT/vetconnect-backup-20261201T000000Z/manifest.env"
ok_if "monitor accepts a 20h old backup within the 24h RPO" \
  monitor_at "$AGE_ROOT" "http://127.0.0.1:${UP_PORT}/actuator/health"
printf 'BACKUP_STATUS=SUCCESS\nBACKUP_TIMESTAMP=%s\n' \
  "$(date -u -d '30 hours ago' +%Y-%m-%dT%H:%M:%SZ)" \
  > "$AGE_ROOT/vetconnect-backup-20261201T000000Z/manifest.env"
bad_if "monitor treats a 30h old backup as beyond the 24h RPO" \
  monitor_at "$AGE_ROOT" "http://127.0.0.1:${UP_PORT}/actuator/health"

# 8. The deprecated drill wrapper delegates to the canonical drill.
ok_if "deprecated drill wrapper passes through --help" \
  bash "$BACKUP_SCRIPTS/restore-drill.sh" --help
grep -q 'dr-drill.sh' "$BACKUP_SCRIPTS/restore-drill.sh" \
  && pass "drill wrapper points at the canonical drill" || fail "drill wrapper is not a wrapper"

# --- repository hygiene -----------------------------------------------------
echo "== repository hygiene =="
ok_if "git diff --check is clean" bash -c "cd '$REPO_DIR' && git diff --check"
ok_if "no backup artifacts are tracked" bash -c "cd '$REPO_DIR' && ! git ls-files --error-unmatch var/backups 2>/dev/null"

echo
echo "RESULT: tests=$(( PASS + FAIL )) passed=$PASS failed=$FAIL"
(( FAIL == 0 )) || exit 1
exit 0
