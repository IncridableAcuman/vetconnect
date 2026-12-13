#!/usr/bin/env bash
# Evaluates the metrics produced by collect-metrics.sh and sends alerts.
#
# Usage: collect-metrics.sh ... | check-alerts.sh
#        check-alerts.sh METRICS_FILE
#
# Thresholds (environment):
#   DISK_WARN_PCT=85  DISK_CRIT_PCT=95
#   CONTAINER_RESTART_WARN=3
#   RPO_HOURS=24
#
# HTTP 5xx / 429 / auth-failure rates are evaluated by Prometheus
# (infrastructure/monitoring/alerts.yml) because they need rate() over time.
# This script covers the stateful checks that must also work without Prometheus.
# Exit: 0 no critical alert, 1 at least one critical alert.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NOTIFY="$SCRIPT_DIR/notify.sh"

METRICS_FILE="${1:-}"
if [[ -n "$METRICS_FILE" ]]; then
  [[ -f "$METRICS_FILE" ]] || { echo "metrics file not found: $METRICS_FILE" >&2; exit 2; }
  METRICS="$(cat "$METRICS_FILE")"
else
  METRICS="$(cat)"
fi

DISK_WARN_PCT="${DISK_WARN_PCT:-85}"
DISK_CRIT_PCT="${DISK_CRIT_PCT:-95}"
CONTAINER_RESTART_WARN="${CONTAINER_RESTART_WARN:-3}"
RPO_HOURS="${RPO_HOURS:-24}"

value_of() { awk -v k="$1" '$1==k {print $2; exit}' <<< "$METRICS"; }
labeled_values() { awk -v k="$1" 'index($1,k"{")==1 {print $0}' <<< "$METRICS"; }

CRITICAL=0
alert() {
  local severity="$1" subject="$2" message="$3"
  "$NOTIFY" "$severity" "$subject" "$message" || true
}

backup_status="$(value_of vetconnect_backup_last_status)"
backup_age="$(value_of vetconnect_backup_age_seconds)"
if [[ -z "$backup_status" ]]; then
  alert WARNING "VetConnect monitoring: backup metric missing" "collect-metrics.sh produced no backup status"
elif [[ "$backup_status" != "1" ]]; then
  alert CRITICAL "VetConnect backup: last run FAILED" "status=$backup_status"
  CRITICAL=1
elif [[ "$backup_age" =~ ^[0-9]+$ ]] && (( backup_age > RPO_HOURS * 3600 )); then
  alert CRITICAL "VetConnect backup: older than RPO" "age_seconds=$backup_age rpo_hours=$RPO_HOURS"
  CRITICAL=1
fi

while read -r line; do
  [[ -n "$line" ]] || continue
  pct="${line##* }"
  mount="${line#*mount=\"}"; mount="${mount%%\"*}"
  if [[ "$pct" =~ ^[0-9]+$ ]]; then
    if (( pct >= DISK_CRIT_PCT )); then
      alert CRITICAL "VetConnect disk critical: $mount" "used=${pct}% threshold=${DISK_CRIT_PCT}%"
      CRITICAL=1
    elif (( pct >= DISK_WARN_PCT )); then
      alert WARNING "VetConnect disk warning: $mount" "used=${pct}% threshold=${DISK_WARN_PCT}%"
    fi
  fi
done < <(labeled_values vetconnect_disk_used_percent)

if [[ "$(value_of vetconnect_uploads_available)" == "0" ]]; then
  alert CRITICAL "VetConnect uploads storage unavailable" "uploads directory is missing or not writable"
  CRITICAL=1
fi
if [[ "$(value_of vetconnect_database_up)" == "0" ]]; then
  alert CRITICAL "VetConnect database unreachable" "pg_isready failed"
  CRITICAL=1
fi
if [[ "$(value_of vetconnect_backend_healthy)" == "0" ]]; then
  alert CRITICAL "VetConnect backend unhealthy" "actuator health is not UP"
  CRITICAL=1
fi

while read -r line; do
  [[ -n "$line" ]] || continue
  count="${line##* }"
  container="${line#*container=\"}"; container="${container%%\"*}"
  [[ "$count" =~ ^[0-9]+$ ]] || continue
  if (( count >= CONTAINER_RESTART_WARN )); then
    alert WARNING "VetConnect container restarted: $container" "restart_count=$count"
  fi
done < <(labeled_values vetconnect_container_restarts_total)

exit "$CRITICAL"
