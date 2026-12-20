#!/usr/bin/env bash
# Read-only Liquibase migration verification against the running database.
#
# Reports changeset count, failed/unknown executions, duplicates, the Liquibase
# lock state and the latest execution time. Credentials are read inside the
# postgres container from its own environment and are never printed.
#
# Usage:
#   scripts/deploy/verify-migration.sh --env-file /etc/vetconnect/.env.production
#   scripts/deploy/verify-migration.sh --env-file /etc/vetconnect/staging.env --staging
#
# Exit status: 0 migrations consistent, 1 failed/duplicate/locked/missing table.

set -euo pipefail

ENV_FILE="/etc/vetconnect/.env.production"
STAGING=0
PROJECT_NAME=""

usage() { sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) ENV_FILE="${2:?missing value for --env-file}"; shift 2 ;;
    --staging) STAGING=1; shift ;;
    --project-name) PROJECT_NAME="${2:?missing value for --project-name}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "OK: $*"; }

[[ -f "$ENV_FILE" ]] || fail "env file not found: $ENV_FILE"
COMPOSE=(docker compose)
[[ -n "$PROJECT_NAME" ]] && COMPOSE+=(-p "$PROJECT_NAME")
COMPOSE+=(--env-file "$ENV_FILE" -f docker-compose.prod.yml)
if [[ "$STAGING" -eq 1 ]]; then
  COMPOSE+=(-f docker-compose.staging.yml)
fi

SQL="
SELECT 'changesets=' || count(*) FROM databasechangelog;
SELECT 'failed_or_unknown=' || count(*) FROM databasechangelog
  WHERE exectype NOT IN ('EXECUTED', 'MARK_RAN');
SELECT 'duplicates=' || count(*) FROM (
  SELECT id, author, filename FROM databasechangelog
  GROUP BY id, author, filename HAVING count(*) > 1
) d;
SELECT 'locked=' || locked FROM databasechangeloglock;
SELECT 'latest=' || coalesce(max(dateexecuted)::text, 'none') FROM databasechangelog;
"

out="$("${COMPOSE[@]}" exec -T postgres sh -c \
  'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"' sh "$SQL" 2>&1)" \
  || fail "could not query Liquibase tables (has the backend started?): $(echo "$out" | tail -1)"

echo "$out" | sed '/^$/d'
changesets="$(echo "$out" | sed -n 's/^changesets=//p')"
failed="$(echo "$out" | sed -n 's/^failed_or_unknown=//p')"
dups="$(echo "$out" | sed -n 's/^duplicates=//p')"
locked="$(echo "$out" | sed -n 's/^locked=//p')"

[[ -n "$changesets" && "$changesets" -gt 0 ]] || fail "no changesets found"
[[ "$failed" == "0" ]] || fail "$failed changeset(s) failed or have an unknown exectype"
[[ "$dups" == "0" ]] || fail "$dups duplicate changeset(s) found"
[[ "$locked" == "f" || "$locked" == "false" ]] || fail "Liquibase changelog lock is held"

ok "migration state consistent ($changesets changesets, lock released)"
