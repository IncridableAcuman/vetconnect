#!/usr/bin/env bash
# Minimal, dependency-free host metrics collector for the VetConnect MVP.
#
# Emits Prometheus text exposition format on stdout (or writes it atomically
# to --output FILE for a node_exporter textfile collector).
#
# Environment (all optional; a metric is exposed only when it can be measured):
#   BACKUP_ROOT           default /var/backups/vetconnect
#   RPO_HOURS             default 24
#   RESTORE_VERIFY_MAX_AGE_HOURS  default 168 (weekly restore verification)
#   UPLOADS_HOST_DIR      uploads directory on the host (availability)
#   DISK_MOUNTS           space-separated mounts (default: BACKUP_ROOT and uploads)
#   DOCKER_CONTAINERS     space-separated container names (restarts/health)
#   NGINX_ACCESS_LOG      nginx access log path (5xx/429/auth-failure counters)
#   NGINX_STATE_FILE      counter state file (default: next to the access log)
#   BACKEND_HEALTH_URL    e.g. http://127.0.0.1:8080/actuator/health
#   PGHOST/PGPORT/PGUSER/PGDATABASE  database connectivity via pg_isready
#
# Response time is NOT collected: the current nginx log format does not
# include $request_time. The metric below makes that gap explicit.

set -euo pipefail

OUTPUT=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --output) OUTPUT="${2:?missing value}"; shift 2 ;;
    -h|--help) sed -n '2,22p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/vetconnect}"
RPO_HOURS="${RPO_HOURS:-24}"
DISK_MOUNTS="${DISK_MOUNTS:-${BACKUP_ROOT}${UPLOADS_HOST_DIR:+ $UPLOADS_HOST_DIR}}"
NOW="$(date -u +%s)"
LINES=()

metric() { LINES+=("$1 $2"); }

# --- backup state -----------------------------------------------------------
STATUS_FILE="$BACKUP_ROOT/.last-backup.env"
STATUS="MISSING"
RUN_DIR=""
if [[ -f "$STATUS_FILE" ]]; then
  STATUS="$(grep -E '^BACKUP_STATUS=' "$STATUS_FILE" | head -1 | cut -d= -f2- || true)"
  RUN_DIR="$(grep -E '^BACKUP_RUN_DIR=' "$STATUS_FILE" | head -1 | cut -d= -f2- || true)"
fi
LATEST_TS=0
# Prefer the status timestamp: the offsite receipt lives inside the run, so a
# directory mtime is not the backup time. Fall back to the run mtime.
if [[ -f "$STATUS_FILE" ]] && STAMP="$(grep -E '^BACKUP_TIMESTAMP=' "$STATUS_FILE" | head -1 | cut -d= -f2-)"; then
  LATEST_TS="$(date -u -d "$STAMP" +%s 2>/dev/null || echo 0)"
fi
if (( LATEST_TS == 0 )) && [[ -n "$RUN_DIR" && -d "$RUN_DIR" ]]; then
  LATEST_TS="$(stat -c %Y "$RUN_DIR")"
fi
AGE=-1
(( LATEST_TS > 0 )) && AGE=$(( NOW - LATEST_TS ))
OFFSITE_VALUE=-1
VERIFY_VALUE=-1
if [[ -f "$STATUS_FILE" ]]; then
  OFFSITE_STATE="$(grep -E '^OFFSITE_STATUS=' "$STATUS_FILE" | head -1 | cut -d= -f2- || true)"
  VERIFY_STATE="$(grep -E '^VERIFY_STATUS=' "$STATUS_FILE" | head -1 | cut -d= -f2- || true)"
  [[ "$OFFSITE_STATE" == "VERIFIED" ]] && OFFSITE_VALUE=1
  [[ "$OFFSITE_STATE" == "FAILED" ]] && OFFSITE_VALUE=0
  [[ "$VERIFY_STATE" == "VERIFIED" ]] && VERIFY_VALUE=1
  [[ "$VERIFY_STATE" == "FAILED" ]] && VERIFY_VALUE=0
fi
metric 'vetconnect_backup_last_status' "$([[ "$STATUS" == "SUCCESS" ]] && echo 1 || echo 0)"
metric 'vetconnect_backup_last_success_timestamp_seconds' "$LATEST_TS"
metric 'vetconnect_backup_age_seconds' "$AGE"
metric 'vetconnect_backup_rpo_seconds' "$(( RPO_HOURS * 3600 ))"
metric 'vetconnect_backup_offsite_status' "$OFFSITE_VALUE"
metric 'vetconnect_backup_verify_status' "$VERIFY_VALUE"

# --- restore verification state --------------------------------------------
RESTORE_VERIFY_MAX_AGE_HOURS="${RESTORE_VERIFY_MAX_AGE_HOURS:-168}"
RV_STATUS_FILE="$BACKUP_ROOT/.last-restore-verify.env"
RV_STATUS="MISSING"
RV_TS=0
RV_VALUE=0
if [[ -f "$RV_STATUS_FILE" ]]; then
  RV_STATUS="$(grep -E '^RESTORE_VERIFY_STATUS=' "$RV_STATUS_FILE" | head -1 | cut -d= -f2- || true)"
  RV_STAMP="$(grep -E '^RESTORE_VERIFY_TIMESTAMP=' "$RV_STATUS_FILE" | head -1 | cut -d= -f2- || true)"
  if [[ "$RV_STATUS" == "SUCCESS" && -n "$RV_STAMP" ]]; then
    RV_TS="$(date -u -d "$RV_STAMP" +%s 2>/dev/null || echo 0)"
    (( RV_TS > 0 )) && RV_VALUE=1
  fi
fi
RV_AGE=-1
(( RV_TS > 0 )) && RV_AGE=$(( NOW - RV_TS ))
metric 'vetconnect_restore_verify_status' "$RV_VALUE"
metric 'vetconnect_restore_verify_last_success_timestamp_seconds' "$RV_TS"
metric 'vetconnect_restore_verify_age_seconds' "$RV_AGE"
metric 'vetconnect_restore_verify_max_age_seconds' "$(( RESTORE_VERIFY_MAX_AGE_HOURS * 3600 ))"

# --- disk usage -------------------------------------------------------------
for mount in $DISK_MOUNTS; do
  [[ -d "$mount" ]] || continue
  read -r used_pct < <(df -P "$mount" | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
  [[ -n "${used_pct:-}" ]] && metric "vetconnect_disk_used_percent{mount=\"$mount\"}" "$used_pct"
done

# --- uploads availability ---------------------------------------------------
if [[ -n "${UPLOADS_HOST_DIR:-}" ]]; then
  avail=0
  [[ -d "$UPLOADS_HOST_DIR" && -r "$UPLOADS_HOST_DIR" && -w "$UPLOADS_HOST_DIR" ]] && avail=1
  metric 'vetconnect_uploads_available' "$avail"
fi

# --- database connectivity --------------------------------------------------
if [[ -n "${PGHOST:-}" && -n "${PGUSER:-}" ]] && command -v pg_isready >/dev/null 2>&1; then
  if pg_isready -q -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" -d "${PGDATABASE:-postgres}"; then
    metric 'vetconnect_database_up' 1
  else
    metric 'vetconnect_database_up' 0
  fi
fi

# --- backend health ---------------------------------------------------------
if [[ -n "${BACKEND_HEALTH_URL:-}" ]] && command -v curl >/dev/null 2>&1; then
  if curl --fail --silent --max-time 5 "$BACKEND_HEALTH_URL" | grep -q '"status":"UP"'; then
    metric 'vetconnect_backend_healthy' 1
  else
    metric 'vetconnect_backend_healthy' 0
  fi
fi

# --- container restarts / health -------------------------------------------
if [[ -n "${DOCKER_CONTAINERS:-}" ]] && command -v docker >/dev/null 2>&1; then
  for name in $DOCKER_CONTAINERS; do
    if docker inspect "$name" >/dev/null 2>&1; then
      restarts="$(docker inspect -f '{{.RestartCount}}' "$name")"
      health="$(docker inspect -f '{{if .State.Health}}{{if eq .State.Health.Status "healthy"}}1{{else}}0{{end}}{{else}}{{if .State.Running}}1{{else}}0{{end}}{{end}}' "$name")"
      metric "vetconnect_container_restarts_total{container=\"$name\"}" "$restarts"
      metric "vetconnect_container_healthy{container=\"$name\"}" "$health"
    else
      metric "vetconnect_container_healthy{container=\"$name\"}" 0
    fi
  done
fi

# --- nginx status counters --------------------------------------------------
# Counters are cumulative across runs so Prometheus can apply rate().
# Combined log format fields: $9 = status, $7 = "METHOD PATH PROTOCOL".
if [[ -n "${NGINX_ACCESS_LOG:-}" && -f "$NGINX_ACCESS_LOG" ]]; then
  STATE_FILE="${NGINX_STATE_FILE:-${NGINX_ACCESS_LOG}.vetconnect.state}"
  offset=0 c5xx=0 c429=0 cauth=0
  if [[ -f "$STATE_FILE" ]]; then
    # Parse KEY=value lines; never execute the state file as shell code.
    while IFS='=' read -r key value; do
      [[ "$value" =~ ^[0-9]+$ ]] || continue
      case "$key" in
        offset) offset="$value" ;;
        c5xx) c5xx="$value" ;;
        c429) c429="$value" ;;
        cauth) cauth="$value" ;;
      esac
    done < "$STATE_FILE"
  fi
  size="$(stat -c %s "$NGINX_ACCESS_LOG")"
  # Rotation: restart at the beginning but keep the cumulative counters.
  (( size < offset )) && offset=0
  if (( size > offset )); then
    read -r d5xx d429 dauth < <(tail -c +$(( offset + 1 )) "$NGINX_ACCESS_LOG" | awk '
      {
        status=$9; request=$7;
        if (status ~ /^5/) five++;
        if (status == "429") many++;
        if ((status == "401" || status == "403") && request ~ /\/api\/v1\/auth\//) auth++;
      }
      END { printf "%d %d %d\n", five, many, auth }')
    c5xx=$(( c5xx + d5xx )); c429=$(( c429 + d429 )); cauth=$(( cauth + dauth ))
    offset="$size"
  fi
  printf 'offset=%s c5xx=%s c429=%s cauth=%s\n' "$offset" "$c5xx" "$c429" "$cauth" > "$STATE_FILE"
  metric 'vetconnect_http_5xx_total' "$c5xx"
  metric 'vetconnect_http_429_total' "$c429"
  metric 'vetconnect_auth_failures_total' "$cauth"
else
  metric 'vetconnect_nginx_log_metrics_available' 0
fi

metric 'vetconnect_http_response_time_available' 0

if [[ -n "$OUTPUT" ]]; then
  tmp="${OUTPUT}.tmp.$$"
  mkdir -p "$(dirname "$OUTPUT")"
  printf '%s\n' "${LINES[@]}" > "$tmp"
  mv "$tmp" "$OUTPUT"
else
  printf '%s\n' "${LINES[@]}"
fi
