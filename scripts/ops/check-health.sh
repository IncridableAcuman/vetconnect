#!/usr/bin/env bash
# Minimal operational health check for VetConnect.
#
# Read-only: it never writes to the application, database or uploads. A failing
# check sends one alert through scripts/ops/notify.sh and exits non-zero, so a
# broken monitoring run cannot break the application.
#
# Checks (each one is reported as OK, WARNING, CRITICAL or SKIP):
#   backend_health   backend /actuator/health reports UP
#   database         psql SELECT 1 against PGDATABASE
#   disk             usage of DISK_PATHS below thresholds
#   backup_latest    newest verified backup age and status
#   uploads_storage  uploads directory is present and readable
#   containers       Docker health/restart state of MONITOR_CONTAINERS
#   nginx            proxy /healthz replies "ok" (NGINX_HEALTH_URL)
#   http_errors      5xx and 429 counts in an nginx access log tail
#
# Environment (all optional, sensible production defaults):
#   BACKEND_HEALTH_URL     default http://127.0.0.1:8080/actuator/health
#   NGINX_HEALTH_URL       e.g. http://127.0.0.1/healthz (skipped when unset)
#   NGINX_ACCESS_LOG       access log path (skipped when unset)
#   ACCESS_LOG_TAIL        lines sampled from the log tail (default 2000)
#   HTTP_5XX_WARN          default 10
#   HTTP_429_WARN          default 100
#   DISK_PATHS             comma list (default: BACKUP_ROOT,UPLOADS_DIR)
#   DISK_WARN_PERCENT      default 85
#   DISK_CRIT_PERCENT      default 95
#   BACKUP_ROOT            default /var/backups/vetconnect
#   MAX_BACKUP_AGE_HOURS   default 24 (the documented RPO; a backup interval of
#                          24h plus scheduler jitter may justify a small grace)
#   UPLOADS_DIR            uploads directory
#   MONITOR_CONTAINERS     comma list of container names (skipped when unset)
#   HTTP_TIMEOUT           seconds per HTTP request (default 5)
#   MONITOR_OUTPUT_FILE    optional copy of the summary
#
# Exit status: 0 when no check is CRITICAL, 1 when at least one is CRITICAL.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../backup/lib.sh
source "$SCRIPT_DIR/../backup/lib.sh"

case "${1:-}" in
  -h|--help)
    sed -n '2,42p' "${BASH_SOURCE[0]}"
    exit 0
    ;;
esac

ENV_FILE="${MONITOR_ENV_FILE:-/etc/vetconnect/monitor.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
fi

BACKEND_HEALTH_URL="${BACKEND_HEALTH_URL:-http://127.0.0.1:8080/actuator/health}"
NGINX_HEALTH_URL="${NGINX_HEALTH_URL:-}"
NGINX_ACCESS_LOG="${NGINX_ACCESS_LOG:-}"
ACCESS_LOG_TAIL="${ACCESS_LOG_TAIL:-2000}"
HTTP_5XX_WARN="${HTTP_5XX_WARN:-10}"
HTTP_429_WARN="${HTTP_429_WARN:-100}"
BACKUP_ROOT="${BACKUP_ROOT:-$(default_backup_root)}"
DISK_PATHS="${DISK_PATHS:-$BACKUP_ROOT,${UPLOADS_DIR:-}}"
DISK_WARN_PERCENT="${DISK_WARN_PERCENT:-85}"
DISK_CRIT_PERCENT="${DISK_CRIT_PERCENT:-95}"
MAX_BACKUP_AGE_HOURS="${MAX_BACKUP_AGE_HOURS:-24}"
UPLOADS_DIR="${UPLOADS_DIR:-}"
MONITOR_CONTAINERS="${MONITOR_CONTAINERS:-}"
HTTP_TIMEOUT="${HTTP_TIMEOUT:-5}"
NOTIFY="$SCRIPT_DIR/notify.sh"

LEVEL=0   # 0 OK, 1 WARNING, 2 CRITICAL
SUMMARY=()

report() {
  local name="$1" status="$2" detail="$3" rank=0
  case "$status" in
    OK|SKIP) rank=0 ;;
    WARNING) rank=1 ;;
    CRITICAL) rank=2 ;;
  esac
  if (( rank > LEVEL )); then
    LEVEL=$rank
  fi
  SUMMARY+=("$(printf '%-16s %-8s %s' "$name" "$status" "$detail")")
}

http_get() {
  curl --silent --show-error --fail --location \
    --max-time "$HTTP_TIMEOUT" --proto '=http,https' "$1" 2>/dev/null
}

check_backend() {
  local body
  if ! body="$(http_get "$BACKEND_HEALTH_URL")"; then
    report backend_health CRITICAL "endpoint unreachable"
    return 0
  fi
  if printf '%s' "$body" | grep -q '"status":"UP"'; then
    report backend_health OK "UP"
  else
    report backend_health CRITICAL "status is not UP"
  fi
}

check_database() {
  if [[ -z "${PGDATABASE:-}" ]]; then
    report database SKIP "PGDATABASE not configured"
    return 0
  fi
  if ! command -v psql >/dev/null 2>&1; then
    report database SKIP "psql not installed"
    return 0
  fi
  local out
  if PGCONNECT_TIMEOUT="${PGCONNECT_TIMEOUT:-5}" \
      out="$(timeout 15 psql --no-psqlrc --tuples-only --no-align \
        --dbname="$PGDATABASE" --command='SELECT 1' 2>/dev/null)"; then
    if [[ "${out//[[:space:]]/}" == "1" ]]; then
      report database OK "SELECT 1 (db=$PGDATABASE)"
    else
      report database CRITICAL "unexpected reply (db=$PGDATABASE)"
    fi
  else
    report database CRITICAL "connection failed (db=$PGDATABASE)"
  fi
}

check_disk() {
  local paths path pct checked=0
  IFS=',' read -r -a paths <<< "$DISK_PATHS"
  for path in "${paths[@]}"; do
    path="${path// /}"
    [[ -n "$path" ]] || continue
    checked=1
    if [[ ! -d "$path" ]]; then
      report disk CRITICAL "missing path $path"
      continue
    fi
    pct="$(df -P "$path" | awk 'NR==2 {gsub("%","",$5); print $5}')"
    if [[ -z "$pct" ]]; then
      report disk WARNING "cannot read usage for $path"
    elif (( pct >= DISK_CRIT_PERCENT )); then
      report disk CRITICAL "$path at ${pct}%"
    elif (( pct >= DISK_WARN_PERCENT )); then
      report disk WARNING "$path at ${pct}%"
    else
      report disk OK "$path at ${pct}%"
    fi
  done
  if (( checked == 0 )); then
    report disk SKIP "no paths configured"
  fi
}

check_backup() {
  if [[ ! -d "$BACKUP_ROOT" ]]; then
    report backup_latest CRITICAL "backup root missing: $BACKUP_ROOT"
    return 0
  fi
  local newest="" newest_ts="" failed=0 dir status ts ts_epoch age_hours
  while IFS= read -r dir; do
    [[ -f "$dir/manifest.env" ]] || continue
    status="$(manifest_get BACKUP_STATUS "$dir/manifest.env")"
    ts="$(manifest_get BACKUP_TIMESTAMP "$dir/manifest.env")"
    if [[ -z "$ts" ]]; then
      ts="$(date -u -r "$dir" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || true)"
    fi
    if [[ "$status" == "SUCCESS" ]]; then
      if [[ -z "$newest_ts" || "$ts" > "$newest_ts" ]]; then
        newest_ts="$ts"
        newest="$dir"
      fi
    else
      failed=$(( failed + 1 ))
    fi
  done < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name 'vetconnect-backup-*' 2>/dev/null | sort)

  # Canonical status contract written by the backup entry points. A FAILED
  # status is authoritative even when an older run still has SUCCESS.
  local status_file="$BACKUP_ROOT/.last-backup.env"
  local declared_status="" declared_ts="" declared_offsite="" declared_verify=""
  if [[ -f "$status_file" ]]; then
    declared_status="$(manifest_get BACKUP_STATUS "$status_file")"
    declared_ts="$(manifest_get BACKUP_TIMESTAMP "$status_file")"
    declared_offsite="$(manifest_get OFFSITE_STATUS "$status_file")"
    declared_verify="$(manifest_get VERIFY_STATUS "$status_file")"
  fi

  case "$declared_status" in
    RUNNING)
      report backup_latest WARNING "run in progress (status file)"
      return 0
      ;;
    FAILED)
      report backup_latest CRITICAL "last run FAILED (status file)"
      return 0
      ;;
  esac

  if [[ -z "$newest" ]]; then
    report backup_latest CRITICAL "no verified backup in $BACKUP_ROOT"
    return 0
  fi

  # Use the manifest/status timestamp, not the directory mtime: the offsite
  # receipt is written inside the run, which would make an old backup look new.
  local age_source="${declared_ts:-$newest_ts}"
  if ! ts_epoch="$(date -u -d "$age_source" +%s 2>/dev/null)"; then
    report backup_latest WARNING "cannot parse backup timestamp"
    return 0
  fi
  age_hours=$(( ( $(date -u +%s) - ts_epoch ) / 3600 ))
  if [[ "$declared_verify" == "FAILED" ]]; then
    report backup_latest CRITICAL "last run failed verification"
  elif (( age_hours > MAX_BACKUP_AGE_HOURS )); then
    report backup_latest CRITICAL "age ${age_hours}h > ${MAX_BACKUP_AGE_HOURS}h ($(basename "$newest"))"
  elif [[ "$declared_offsite" == "FAILED" ]]; then
    report backup_latest WARNING "age ${age_hours}h, offsite copy failed"
  elif (( failed > 0 )); then
    report backup_latest WARNING "age ${age_hours}h, ${failed} failed run(s) present"
  else
    report backup_latest OK "age ${age_hours}h ($(basename "$newest"))"
  fi
}

check_uploads() {
  if [[ -z "$UPLOADS_DIR" ]]; then
    report uploads_storage SKIP "UPLOADS_DIR not configured"
    return 0
  fi
  if [[ ! -d "$UPLOADS_DIR" ]]; then
    report uploads_storage CRITICAL "directory missing: $UPLOADS_DIR"
  elif [[ ! -r "$UPLOADS_DIR" || ! -x "$UPLOADS_DIR" ]]; then
    report uploads_storage CRITICAL "directory not readable: $UPLOADS_DIR"
  else
    local files
    files="$(find "$UPLOADS_DIR" -type f 2>/dev/null | wc -l)"
    report uploads_storage OK "readable, ${files} file(s)"
  fi
}

check_containers() {
  if [[ -z "${MONITOR_CONTAINERS// /}" ]]; then
    report containers SKIP "MONITOR_CONTAINERS not configured"
    return 0
  fi
  if ! command -v docker >/dev/null 2>&1; then
    report containers SKIP "docker not installed"
    return 0
  fi
  local names name state health restarts worst=0 details="" inspect
  IFS=',' read -r -a names <<< "$MONITOR_CONTAINERS"
  for name in "${names[@]}"; do
    name="${name// /}"
    [[ -n "$name" ]] || continue
    if ! inspect="$(timeout 10 docker inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}|{{.RestartCount}}' "$name" 2>/dev/null)"; then
      details+="${name}:missing "
      worst=2
      continue
    fi
    IFS='|' read -r state health restarts <<< "$inspect"
    if [[ "$state" != "running" || "$health" == "unhealthy" ]]; then
      details+="${name}:${state}/${health} "
      worst=2
    elif [[ "${restarts:-0}" =~ ^[0-9]+$ ]] && (( restarts > 0 )); then
      details+="${name}:restarts=${restarts} "
      if (( worst < 1 )); then worst=1; fi
    else
      details+="${name}:ok "
    fi
  done
  case "$worst" in
    2) report containers CRITICAL "$details" ;;
    1) report containers WARNING "$details" ;;
    *) report containers OK "$details" ;;
  esac
}

check_nginx() {
  if [[ -z "$NGINX_HEALTH_URL" ]]; then
    report nginx SKIP "NGINX_HEALTH_URL not configured"
    return 0
  fi
  local body
  if ! body="$(http_get "$NGINX_HEALTH_URL")"; then
    report nginx CRITICAL "proxy unreachable"
  elif printf '%s' "$body" | grep -q 'ok'; then
    report nginx OK "healthz ok"
  else
    report nginx WARNING "unexpected healthz body"
  fi
}

check_http_errors() {
  if [[ -z "$NGINX_ACCESS_LOG" ]]; then
    report http_errors SKIP "NGINX_ACCESS_LOG not configured"
    return 0
  fi
  if [[ ! -r "$NGINX_ACCESS_LOG" ]]; then
    report http_errors SKIP "access log not readable"
    return 0
  fi
  local counts err5 err429
  counts="$(tail -n "$ACCESS_LOG_TAIL" "$NGINX_ACCESS_LOG" 2>/dev/null \
    | awk '{for (i = 1; i <= NF; i++) if ($i ~ /^(5[0-9][0-9]|429)$/) { if ($i == 429) c429++; else if ($i ~ /^5[0-9][0-9]$/) c5++; }} END {printf "%d %d\n", c5+0, c429+0}')"
  read -r err5 err429 <<< "$counts"
  if (( err5 >= HTTP_5XX_WARN || err429 >= HTTP_429_WARN )); then
    report http_errors WARNING "5xx=${err5} 429=${err429} in last ${ACCESS_LOG_TAIL} lines"
  else
    report http_errors OK "5xx=${err5} 429=${err429} in last ${ACCESS_LOG_TAIL} lines"
  fi
}

check_backend
check_database
check_disk
check_backup
check_uploads
check_containers
check_nginx
check_http_errors

case "$LEVEL" in
  2) LEVEL_NAME=CRITICAL ;;
  1) LEVEL_NAME=WARNING ;;
  *) LEVEL_NAME=OK ;;
esac

HOSTNAME_VALUE="$(hostname 2>/dev/null || echo unknown)"
OUTPUT="$(printf 'monitor host=%s time=%s level=%s' \
  "$HOSTNAME_VALUE" "$(iso_now)" "$LEVEL_NAME")"
for line in "${SUMMARY[@]}"; do
  OUTPUT+=$'\n'"$line"
done
printf '%s\n' "$OUTPUT"
if [[ -n "${MONITOR_OUTPUT_FILE:-}" ]]; then
  printf '%s\n' "$OUTPUT" > "$MONITOR_OUTPUT_FILE" 2>/dev/null || true
fi

if (( LEVEL == 2 )); then
  FAILED_CHECKS=""
  for line in "${SUMMARY[@]}"; do
    if [[ "$line" == *" CRITICAL "* ]]; then
      FAILED_CHECKS+="$(printf '%s' "$line" | awk '{print $1}') "
    fi
  done
  "$NOTIFY" CRITICAL "vetconnect-monitor" \
    "failed=${FAILED_CHECKS:-unknown}" >/dev/null 2>&1 || true
  exit 1
fi
exit 0
