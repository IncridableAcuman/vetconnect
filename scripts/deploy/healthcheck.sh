#!/usr/bin/env bash
# Read-only health verification for a running VetConnect stack.
#
# Checks container state/health, the backend actuator, PostgreSQL readiness and
# the proxy liveness probe. Optionally checks the public HTTPS URL.
#
# Usage:
#   scripts/deploy/healthcheck.sh --env-file /etc/vetconnect/.env.production
#   scripts/deploy/healthcheck.sh --env-file /etc/vetconnect/staging.env --staging \
#     --url https://staging.example.test
#
# Exit status: 0 all checks passed, 1 a check failed, 2 usage error.

set -euo pipefail

ENV_FILE="/etc/vetconnect/.env.production"
STAGING=0
PUBLIC_URL=""
PROJECT_NAME=""
CA_FILE=""
RESOLVE=""

usage() { sed -n '2,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) ENV_FILE="${2:?missing value for --env-file}"; shift 2 ;;
    --staging) STAGING=1; shift ;;
    --url) PUBLIC_URL="${2:?missing value for --url}"; shift 2 ;;
    --project-name) PROJECT_NAME="${2:?missing value for --project-name}"; shift 2 ;;
    --ca-file) CA_FILE="${2:?missing value for --ca-file}"; shift 2 ;;
    --resolve) RESOLVE="${2:?missing value for --resolve}"; shift 2 ;;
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

for service in postgres backend frontend proxy; do
  cid="$("${COMPOSE[@]}" ps -q "$service" 2>/dev/null || true)"
  [[ -n "$cid" ]] || fail "$service container is not created"
  state="$(docker inspect -f '{{.State.Status}}' "$cid")"
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid")"
  [[ "$state" == "running" ]] || fail "$service is $state, expected running"
  [[ "$health" == "healthy" ]] || fail "$service health is $health, expected healthy"
  ok "$service is running and healthy"
done

"${COMPOSE[@]}" exec -T backend wget -qO- http://127.0.0.1:8080/actuator/health \
  | grep -q '"status":"UP"' || fail "backend actuator health is not UP"
ok "backend actuator reports UP"

"${COMPOSE[@]}" exec -T postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  >/dev/null || fail "PostgreSQL is not ready"
ok "PostgreSQL accepts connections"

"${COMPOSE[@]}" exec -T proxy wget -qO- http://127.0.0.1:8080/healthz \
  | grep -q '^ok$' || fail "proxy /healthz did not return ok"
ok "proxy /healthz returns ok"

if [[ -n "$PUBLIC_URL" ]]; then
  curl_args=(-fsS --max-time 15)
  [[ -n "$CA_FILE" ]] && curl_args+=(--cacert "$CA_FILE")
  [[ -n "$RESOLVE" ]] && curl_args+=(--resolve "$RESOLVE")
  curl "${curl_args[@]}" "$PUBLIC_URL/healthz" | grep -q '^ok$' \
    || fail "public $PUBLIC_URL/healthz did not return ok"
  ok "public HTTPS /healthz returns ok"
fi

ok "health checks passed"
