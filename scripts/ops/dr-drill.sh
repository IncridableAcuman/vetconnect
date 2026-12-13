#!/usr/bin/env bash
# Disaster recovery drill for VetConnect backup and restore scripts.
#
# Uses a disposable PostgreSQL 16 container on 127.0.0.1 and temporary
# directories only. It never connects to an existing project database and never
# mounts a project volume. The container and every temporary directory are
# removed when the script ends.
#
# Usage: dr-drill.sh [--keep] [--port PORT] [--report FILE]
#
# The drill verifies:
#   * a full backup run (database + uploads), manifest and checksums
#   * offline verification of the run (verify-backup.sh)
#   * PostgreSQL restore into an empty database, row counts, content hashes,
#     foreign-key orphans and Liquibase changelog rows
#   * uploads restore into a separate directory: count, SHA-256, modes, mtimes,
#     and that the source tree is unchanged
#   * refusal of a corrupted dump, a tampered checksum, a protected database
#     name, a protected port and a path-traversal archive
#   * that a failed restore leaves the target database untouched
#
# Exit status: 0 all checks passed, 1 at least one check failed.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=../backup/lib.sh
source "$SCRIPT_DIR/../backup/lib.sh"

KEEP=0
PORT="${DRILL_PORT:-55433}"
REPORT=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --keep) KEEP=1; shift ;;
    --port) PORT="${2:?missing value}"; shift 2 ;;
    --report) REPORT="${2:?missing value}"; shift 2 ;;
    -h|--help) sed -n '2,30p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

require_cmd docker
# The server is PostgreSQL 16, so the client tools must be 16 as well.
PG_BIN_DIR="${PG_BIN_DIR:-/usr/lib/postgresql/16/bin}"
if [[ -d "$PG_BIN_DIR" ]]; then
  PATH="$PG_BIN_DIR:$PATH"
fi
export PATH
require_cmd pg_dump
require_cmd pg_restore
require_cmd psql

DUMP_MAJOR="$(pg_dump --version | awk '{print $3}' | cut -d. -f1)"
[[ "$DUMP_MAJOR" == "16" ]] || die "drill needs PostgreSQL 16 client tools (found $DUMP_MAJOR)"

CONTAINER="vetconnect-c52-drill-$$-${RANDOM}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/vetconnect-drill.XXXXXX")"
BACKUP_DIR="$WORK/backups"
UPLOADS_DIR="$WORK/uploads"
RESTORE_DIR="$WORK/restored-uploads"
CHECKS=0
FAILURES=0

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  if [[ "$KEEP" == "1" ]]; then
    log "drill work directory kept: $WORK"
  else
    rm -rf "$WORK"
  fi
}
trap cleanup EXIT

pass() { CHECKS=$(( CHECKS + 1 )); log "PASS: $*"; }
fail() { CHECKS=$(( CHECKS + 1 )); FAILURES=$(( FAILURES + 1 )); log "FAIL: $*"; }
expect_fail() {
  local description="$1"; shift
  if "$@" >/dev/null 2>&1; then
    fail "$description (unexpected success)"
  else
    pass "$description"
  fi
}

q() {
  local db="$1" sql="$2"
  PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres PGDATABASE="$db" \
    psql --no-psqlrc --tuples-only --no-align --command="$sql"
}

q_stdin() {
  local db="$1"
  PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres PGDATABASE="$db" \
    psql --no-psqlrc --quiet --set ON_ERROR_STOP=1
}

table_counts() {
  local db="$1"
  q "$db" "SELECT table_name FROM information_schema.tables
           WHERE table_schema = 'public' ORDER BY table_name" \
    | while IFS= read -r table; do
        [[ -n "$table" ]] || continue
        printf '%s=%s\n' "$table" "$(q "$db" "SELECT count(*) FROM \"$table\"")"
      done
}

content_hash() {
  local db="$1" table="$2"
  q "$db" "SELECT coalesce(md5(string_agg(t::text, '|' ORDER BY t::text)), 'empty')
           FROM \"$table\" t"
}

now_ms() {
  date +%s%3N
}

seconds_between() {
  awk -v start="$1" -v end="$2" 'BEGIN { printf "%.2f", (end - start) / 1000 }'
}

wait_for_db() {
  local i
  for i in $(seq 1 60); do
    if PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres pg_isready -q 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  return 1
}

log "drill start: container=$CONTAINER port=$PORT work=$WORK"
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=drill \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -e POSTGRES_DB=drill_source \
  -p "127.0.0.1:${PORT}:5432" \
  postgres:16-alpine >/dev/null
wait_for_db || die "disposable PostgreSQL did not become ready"

# --- synthetic dataset ------------------------------------------------------
log "creating synthetic dataset"
q postgres "CREATE DATABASE drill_restore" >/dev/null
q postgres "CREATE DATABASE drill_restore_fail" >/dev/null
q_stdin drill_source >/dev/null <<'SQL'
CREATE TABLE users (
  id uuid PRIMARY KEY,
  phone_number varchar(32) UNIQUE NOT NULL,
  role varchar(32) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE veterinarian_profiles (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  clinic_name text NOT NULL
);
CREATE TABLE livestock_listings (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id),
  title text NOT NULL,
  status varchar(16) NOT NULL
);
CREATE TABLE livestock_listing_photos (
  id uuid PRIMARY KEY,
  listing_id uuid NOT NULL REFERENCES livestock_listings(id) ON DELETE CASCADE,
  storage_key text NOT NULL
);
CREATE TABLE pharmacy_branches (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL
);
CREATE TABLE provider_applications (
  id uuid PRIMARY KEY,
  applicant_id uuid NOT NULL REFERENCES users(id),
  kind varchar(32) NOT NULL,
  status varchar(32) NOT NULL
);
CREATE TABLE moderation_actions (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES users(id),
  target_kind varchar(32) NOT NULL,
  reason text NOT NULL
);
CREATE TABLE databasechangelog (
  id varchar(255) NOT NULL,
  author varchar(255) NOT NULL,
  filename varchar(255) NOT NULL,
  dateexecuted timestamptz NOT NULL,
  orderexecuted integer NOT NULL,
  exectype varchar(10) NOT NULL,
  md5sum varchar(35),
  description varchar(255),
  comments text,
  tag varchar(255),
  liquibase varchar(20),
  contexts varchar(255),
  labels varchar(255),
  deployment_id varchar(10)
);
INSERT INTO users (id, phone_number, role, created_at) VALUES
  ('11111111-1111-1111-1111-111111111111', '+998900000001', 'USER', '2026-12-01T10:00:00Z'),
  ('22222222-2222-2222-2222-222222222222', '+998900000002', 'VETERINARIAN', '2026-12-02T10:00:00Z'),
  ('33333333-3333-3333-3333-333333333333', '+998900000003', 'PHARMACY', '2026-12-03T10:00:00Z'),
  ('44444444-4444-4444-4444-444444444444', '+998900000004', 'ADMIN', '2026-12-04T10:00:00Z');
INSERT INTO veterinarian_profiles VALUES
  ('aaaaaaaa-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'Dr. Drill Clinic');
INSERT INTO livestock_listings VALUES
  ('bbbbbbbb-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Drill bull', 'ACTIVE'),
  ('bbbbbbbb-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Drill sheep', 'ACTIVE'),
  ('bbbbbbbb-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333', 'Drill goat', 'HIDDEN');
INSERT INTO livestock_listing_photos VALUES
  ('cccccccc-1111-1111-1111-111111111111', 'bbbbbbbb-1111-1111-1111-111111111111', 'livestock/photo1.png'),
  ('cccccccc-2222-2222-2222-222222222222', 'bbbbbbbb-2222-2222-2222-222222222222', 'livestock/photo2.png');
INSERT INTO pharmacy_branches VALUES
  ('dddddddd-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Drill Pharmacy');
INSERT INTO provider_applications VALUES
  ('eeeeeeee-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'VETERINARIAN', 'APPROVED'),
  ('eeeeeeee-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'PHARMACY', 'PENDING');
INSERT INTO moderation_actions VALUES
  ('ffffffff-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', 'LIVESTOCK', 'spam'),
  ('ffffffff-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444', 'USER', 'abuse');
INSERT INTO databasechangelog VALUES
  ('00000000000000-0001', 'vetconnect', 'db/changelog/001-initial.yaml', '2026-11-01T09:00:00Z', 1, 'EXECUTED', '9:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'create users', NULL, NULL, '4.29.2', NULL, NULL, NULL),
  ('00000000000000-0002', 'vetconnect', 'db/changelog/002-livestock.yaml', '2026-11-02T09:00:00Z', 2, 'EXECUTED', '9:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'create livestock', NULL, NULL, '4.29.2', NULL, NULL, NULL);
SQL

mkdir -p "$UPLOADS_DIR/livestock/11111111-1111-1111-1111-111111111111"
mkdir -p "$UPLOADS_DIR/livestock/33333333-3333-3333-3333-333333333333"
printf 'drill-photo-one\n' > "$UPLOADS_DIR/livestock/11111111-1111-1111-1111-111111111111/photo1.png"
printf 'drill-photo-two\n' > "$UPLOADS_DIR/livestock/11111111-1111-1111-1111-111111111111/photo2.png"
printf 'drill-photo-three\n' > "$UPLOADS_DIR/livestock/33333333-3333-3333-3333-333333333333/photo1.png"
printf 'drill-metadata\n' > "$UPLOADS_DIR/README.txt"
chmod 640 "$UPLOADS_DIR/livestock/11111111-1111-1111-1111-111111111111/photo1.png"
chmod 600 "$UPLOADS_DIR/README.txt"
touch -d '2026-12-01 10:11:12 UTC' "$UPLOADS_DIR/README.txt"
touch -d '2026-12-01 10:11:13 UTC' "$UPLOADS_DIR/livestock/11111111-1111-1111-1111-111111111111/photo1.png"

UPLOADS_BEFORE="$(cd "$UPLOADS_DIR" && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum)"
SOURCE_COUNTS="$(table_counts drill_source)"

# --- backup -----------------------------------------------------------------
log "running unified backup"
BACKUP_START=$(now_ms)
RUN_DIR="$(PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres PGDATABASE=drill_source \
  UPLOADS_DIR="$UPLOADS_DIR" MIN_FREE_DISK_MB=1 \
  "$REPO_DIR/scripts/backup/backup-all.sh" --backup-dir "$BACKUP_DIR" --label drill)"
BACKUP_SECONDS="$(seconds_between "$BACKUP_START" "$(now_ms)")"
[[ -d "$RUN_DIR" ]] && pass "backup run created (${BACKUP_SECONDS}s)" || fail "backup run not created"
[[ "$(manifest_get BACKUP_STATUS "$RUN_DIR/manifest.env")" == "SUCCESS" ]] \
  && pass "manifest reports SUCCESS" || fail "manifest is not SUCCESS"
[[ "$(stat -c %a "$RUN_DIR")" == "700" ]] && pass "run directory is mode 700" \
  || fail "run directory mode is $(stat -c %a "$RUN_DIR")"
for artifact in "$RUN_DIR"/database-*.dump "$RUN_DIR"/uploads-*.tar.gz; do
  [[ "$(stat -c %a "$artifact")" == "600" ]] && pass "$(basename "$artifact") is mode 600" \
    || fail "$(basename "$artifact") mode is $(stat -c %a "$artifact")"
done

"$REPO_DIR/scripts/backup/verify-backup.sh" "$RUN_DIR" >/dev/null 2>&1 \
  && pass "verify-backup.sh accepts the run" || fail "verify-backup.sh rejected the run"

# --- PostgreSQL restore -----------------------------------------------------
log "restoring database into disposable target"
RESTORE_START=$(now_ms)
if PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres \
    "$REPO_DIR/scripts/backup/restore-postgres.sh" \
    --manifest "$RUN_DIR/manifest.env" --target-db drill_restore --confirm >/dev/null; then
  RESTORE_SECONDS="$(seconds_between "$RESTORE_START" "$(now_ms)")"
  pass "database restore succeeded (${RESTORE_SECONDS}s)"
else
  RESTORE_SECONDS=-1
  fail "database restore failed"
fi

RESTORED_COUNTS="$(table_counts drill_restore)"
if [[ "$SOURCE_COUNTS" == "$RESTORED_COUNTS" ]]; then
  pass "table row counts match source"
else
  fail "row counts differ"
  diff <(printf '%s\n' "$SOURCE_COUNTS") <(printf '%s\n' "$RESTORED_COUNTS") || true
fi

for table in users veterinarian_profiles livestock_listings livestock_listing_photos \
             pharmacy_branches provider_applications moderation_actions databasechangelog; do
  if [[ "$(content_hash drill_source "$table")" == "$(content_hash drill_restore "$table")" ]]; then
    pass "content hash matches for $table"
  else
    fail "content hash differs for $table"
  fi
done

ORPHANS="$(q drill_restore "
  SELECT (SELECT count(*) FROM veterinarian_profiles v LEFT JOIN users u ON u.id = v.user_id WHERE u.id IS NULL)
       + (SELECT count(*) FROM livestock_listings l LEFT JOIN users u ON u.id = l.owner_id WHERE u.id IS NULL)
       + (SELECT count(*) FROM livestock_listing_photos p LEFT JOIN livestock_listings l ON l.id = p.listing_id WHERE l.id IS NULL)
       + (SELECT count(*) FROM pharmacy_branches b LEFT JOIN users u ON u.id = b.owner_id WHERE u.id IS NULL)
       + (SELECT count(*) FROM provider_applications a LEFT JOIN users u ON u.id = a.applicant_id WHERE u.id IS NULL)
       + (SELECT count(*) FROM moderation_actions m LEFT JOIN users u ON u.id = m.actor_id WHERE u.id IS NULL)")"
[[ "$ORPHANS" == "0" ]] && pass "no foreign-key orphans after restore" \
  || fail "foreign-key orphans found: $ORPHANS"

CHANGELOG_ROWS="$(q drill_restore "SELECT count(*) FROM databasechangelog")"
CHANGELOG_MD5="$(q drill_restore "SELECT count(*) FROM databasechangelog WHERE md5sum IS NOT NULL")"
[[ "$CHANGELOG_ROWS" == "2" && "$CHANGELOG_MD5" == "2" ]] \
  && pass "Liquibase changelog rows restored (${CHANGELOG_ROWS}, md5 present)" \
  || fail "Liquibase changelog incomplete (rows=$CHANGELOG_ROWS md5=$CHANGELOG_MD5)"

# --- uploads restore --------------------------------------------------------
log "restoring uploads into a separate directory"
if UPLOADS_DIR="$UPLOADS_DIR" "$REPO_DIR/scripts/backup/restore-uploads.sh" \
    --manifest "$RUN_DIR/manifest.env" --destination "$RESTORE_DIR" --confirm >/dev/null; then
  pass "uploads restore succeeded"
else
  fail "uploads restore failed"
fi

if [[ -d "$RESTORE_DIR" ]]; then
  SOURCE_FILES="$(cd "$UPLOADS_DIR" && find . -type f -print0 | sort -z | xargs -0 sha256sum)"
  RESTORED_FILES="$(cd "$RESTORE_DIR" && find . -type f -print0 | sort -z | xargs -0 sha256sum)"
  [[ "$SOURCE_FILES" == "$RESTORED_FILES" ]] && pass "uploads content and file count match" \
    || fail "uploads content differs"
  [[ "$(stat -c '%a' "$RESTORE_DIR/README.txt")" == "600" ]] \
    && pass "restored file mode preserved (600)" || fail "restored file mode differs"
  [[ "$(stat -c '%a' "$RESTORE_DIR/livestock/11111111-1111-1111-1111-111111111111/photo1.png")" == "640" ]] \
    && pass "restored file mode preserved (640)" || fail "restored photo mode differs"
  SRC_MTIME="$(stat -c '%Y' "$UPLOADS_DIR/README.txt")"
  DST_MTIME="$(stat -c '%Y' "$RESTORE_DIR/README.txt")"
  [[ "$SRC_MTIME" == "$DST_MTIME" ]] && pass "restored mtime preserved" \
    || fail "mtime differs ($SRC_MTIME vs $DST_MTIME)"
fi

UPLOADS_AFTER="$(cd "$UPLOADS_DIR" && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum)"
[[ "$UPLOADS_BEFORE" == "$UPLOADS_AFTER" ]] && pass "source uploads unchanged by backup and restore" \
  || fail "source uploads were modified"

# --- negative tests ---------------------------------------------------------
log "negative tests"
expect_fail "restore refuses the project database name" \
  env PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres \
  "$REPO_DIR/scripts/backup/restore-postgres.sh" --manifest "$RUN_DIR/manifest.env" \
  --target-db vetconnect --confirm
expect_fail "restore refuses the standard port 5432" \
  env PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres \
  "$REPO_DIR/scripts/backup/restore-postgres.sh" --manifest "$RUN_DIR/manifest.env" \
  --target-db drill_restore --confirm
expect_fail "restore refuses the source database" \
  env PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres PGDATABASE=drill_source \
  "$REPO_DIR/scripts/backup/restore-postgres.sh" --manifest "$RUN_DIR/manifest.env" \
  --target-db drill_source --confirm

TAMPERED="$WORK/tampered"
cp -a "$RUN_DIR" "$TAMPERED"
DB_NAME="$(manifest_get DATABASE_BACKUP_FILE "$RUN_DIR/manifest.env")"
printf 'x' >> "$TAMPERED/$DB_NAME"
expect_fail "tampered dump is rejected by verify-backup.sh" \
  "$REPO_DIR/scripts/backup/verify-backup.sh" "$TAMPERED"
expect_fail "tampered dump checksum blocks the restore" \
  env PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres \
  "$REPO_DIR/scripts/backup/restore-postgres.sh" --manifest "$TAMPERED/manifest.env" \
  --target-db drill_restore_fail --confirm --allow-non-empty

CORRUPT="$WORK/corrupt"
cp -a "$RUN_DIR" "$CORRUPT"
head -c 200 "$RUN_DIR/$DB_NAME" > "$CORRUPT/$DB_NAME"
NEW_SHA="$(sha256_file "$CORRUPT/$DB_NAME")"
sed -i "s/^DATABASE_SHA256=.*/DATABASE_SHA256=${NEW_SHA}/" "$CORRUPT/manifest.env"
printf '%s  %s\n' "$NEW_SHA" "$DB_NAME" > "${CORRUPT}/${DB_NAME}.sha256"
sed -i "s/^SHA256=.*/SHA256=${NEW_SHA}/" "${CORRUPT}/${DB_NAME}.manifest"
expect_fail "truncated dump fails offline verification" \
  "$REPO_DIR/scripts/backup/verify-backup.sh" "$CORRUPT"
expect_fail "truncated dump fails the restore with a matching checksum" \
  env PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres \
  "$REPO_DIR/scripts/backup/restore-postgres.sh" --manifest "$CORRUPT/manifest.env" \
  --target-db drill_restore_fail --confirm
FAIL_TABLES="$(q drill_restore_fail "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")"
[[ "$FAIL_TABLES" == "0" ]] && pass "failed restore left the target database empty" \
  || fail "failed restore left ${FAIL_TABLES} table(s) in the target"

TRAVERSAL="$WORK/traversal.tar.gz"
python3 - "$TRAVERSAL" <<'PY'
import sys, tarfile
path = sys.argv[1]
with tarfile.open(path, "w:gz") as archive:
    payload = b"escape\n"
    info = tarfile.TarInfo("../escape.txt")
    info.size = len(payload)
    import io
    archive.addfile(info, io.BytesIO(payload))
PY
expect_fail "path-traversal archive is rejected" \
  "$REPO_DIR/scripts/backup/restore-uploads.sh" --archive "$TRAVERSAL" \
  --checksum "$(sha256_file "$TRAVERSAL")" --destination "$WORK/traversal-out" --confirm
[[ ! -e "$WORK/escape.txt" ]] && pass "traversal archive wrote nothing outside the destination" \
  || fail "traversal archive escaped the destination"
expect_fail "uploads restore refuses the original uploads directory" \
  env UPLOADS_DIR="$UPLOADS_DIR" "$REPO_DIR/scripts/backup/restore-uploads.sh" \
  --manifest "$RUN_DIR/manifest.env" --destination "$UPLOADS_DIR" --confirm --allow-non-empty

# --- summary ----------------------------------------------------------------
SUMMARY="$(printf 'checks=%d failures=%d backup_s=%s restore_s=%s run=%s' \
  "$CHECKS" "$FAILURES" "$BACKUP_SECONDS" "$RESTORE_SECONDS" "$(basename "$RUN_DIR")")"
log "$SUMMARY"
if [[ -n "$REPORT" ]]; then
  {
    printf 'DRILL_DATE=%s\n' "$(iso_now)"
    printf 'DRILL_CHECKS=%d\n' "$CHECKS"
    printf 'DRILL_FAILURES=%d\n' "$FAILURES"
    printf 'DRILL_BACKUP_SECONDS=%s\n' "$BACKUP_SECONDS"
    printf 'DRILL_RESTORE_SECONDS=%s\n' "$RESTORE_SECONDS"
    printf 'DRILL_RUN_DIR=%s\n' "$(basename "$RUN_DIR")"
    printf 'DRILL_RESULT=%s\n' "$([[ "$FAILURES" -eq 0 ]] && echo PASS || echo FAIL)"
  } > "$REPORT"
fi
(( FAILURES == 0 )) || exit 1
exit 0
