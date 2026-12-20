#!/usr/bin/env bash
# Read-only production/staging deployment preflight.
#
# Validates the host, Compose configuration, env-file permissions and TLS
# material without printing any secret value and without changing anything.
#
# Usage:
#   scripts/deploy/preflight.sh --env-file /etc/vetconnect/.env.production
#   scripts/deploy/preflight.sh --env-file /etc/vetconnect/staging.env --staging
#
# Exit status: 0 all checks passed, 1 a check failed, 2 usage error.

set -euo pipefail

ENV_FILE="/etc/vetconnect/.env.production"
STAGING=0
MIN_FREE_GB=10

usage() {
  sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) ENV_FILE="${2:?missing value for --env-file}"; shift 2 ;;
    --staging) STAGING=1; shift ;;
    --min-free-gb) MIN_FREE_GB="${2:?missing value for --min-free-gb}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "OK: $*"; }

[[ -f "$ENV_FILE" ]] || fail "env file not found: $ENV_FILE"

perm="$(stat -c '%a' "$ENV_FILE")"
if (( (8#$perm & 077) != 0 )); then
  fail "env file permissions are $perm; require 600 (group/other access denied)"
fi
ok "env file exists with restrictive permissions ($perm)"

command -v docker >/dev/null 2>&1 || fail "docker not installed"
docker info >/dev/null 2>&1 || fail "Docker daemon is not reachable"
docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 plugin not available"
ok "Docker Engine and Compose plugin are available"

COMPOSE=(docker compose --env-file "$ENV_FILE" -f docker-compose.prod.yml)
if [[ "$STAGING" -eq 1 ]]; then
  COMPOSE+=(-f docker-compose.staging.yml)
fi

# Names-only validation: Compose prints the missing variable name, never values.
if ! "${COMPOSE[@]}" config -q >/dev/null 2>&1; then
  echo "FAIL: Compose configuration is invalid or a required variable is missing" >&2
  "${COMPOSE[@]}" config -q 2>&1 | head -3 >&2 || true
  exit 1
fi
if [[ "$STAGING" -eq 1 ]]; then
  ok "Compose configuration valid (staging overlay)"
else
  ok "Compose configuration valid"
fi

tls_dir="$(awk -F= '/^[[:space:]]*TLS_CERT_DIR=/{v=$2} END{print v}' "$ENV_FILE" | tr -d "\"'" | tr -d '[:space:]')"
[[ -n "$tls_dir" ]] || fail "TLS_CERT_DIR is not set in the env file"
[[ -d "$tls_dir" ]] || fail "TLS_CERT_DIR does not exist: $tls_dir"
for f in fullchain.pem privkey.pem; do
  [[ -r "$tls_dir/$f" ]] || fail "missing or unreadable TLS file: $tls_dir/$f"
done
ok "TLS certificate and private key are present and readable"

free_kb="$(df -Pk "$REPO_ROOT" | awk 'NR==2 {print $4}')"
free_gb=$(( free_kb / 1024 / 1024 ))
(( free_gb >= MIN_FREE_GB )) || fail "only ${free_gb}G free disk; require ${MIN_FREE_GB}G"
ok "free disk space ${free_gb}G (minimum ${MIN_FREE_GB}G)"

if git ls-files --error-unmatch .env.production >/dev/null 2>&1 \
   || git ls-files --error-unmatch .env.staging >/dev/null 2>&1; then
  fail "a production/staging env file is tracked by git"
fi
ok "no production/staging env file is tracked by git"

ok "preflight passed; no changes were made"
