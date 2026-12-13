#!/usr/bin/env bash
# Provider-neutral alert notification for backup and monitoring jobs.
#
# Destination is configured only through the environment:
#   ALERT_WEBHOOK_URL   optional HTTPS webhook (Slack/Teams/PagerDuty adapter)
#   ALERT_LOG           fallback log file (default: /var/log/vetconnect/alerts.log)
#
# Only severity, subject, a short message, hostname and UTC time are sent.
# Credentials, database URLs, tokens and file contents are never included.
#
# Usage: notify.sh SEVERITY SUBJECT [MESSAGE]
# Exit status is always 0: a notification failure must never mask the
# original job failure. Failures to notify are reported on stderr.

set -euo pipefail

SEVERITY="${1:?severity is required (INFO|WARNING|CRITICAL)}"
SUBJECT="${2:?subject is required}"
MESSAGE="${3:-}"
HOSTNAME_VALUE="$(hostname 2>/dev/null || echo unknown)"
TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
ALERT_LOG="${ALERT_LOG:-/var/log/vetconnect/alerts.log}"

line="[$TIMESTAMP] [$SEVERITY] host=$HOSTNAME_VALUE subject=$SUBJECT message=$MESSAGE"

# Local durable record first (never contains secrets).
if mkdir -p "$(dirname "$ALERT_LOG")" 2>/dev/null && touch "$ALERT_LOG" 2>/dev/null; then
  printf '%s\n' "$line" >> "$ALERT_LOG"
else
  printf '%s\n' "$line" >&2
fi

if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
  # Build the payload without making jq a hard dependency: a missing tool must
  # lose the alert, never abort notify.sh (which promises exit 0).
  if command -v jq >/dev/null 2>&1; then
    payload="$(jq -cn \
      --arg severity "$SEVERITY" \
      --arg subject "$SUBJECT" \
      --arg message "$MESSAGE" \
      --arg host "$HOSTNAME_VALUE" \
      --arg time "$TIMESTAMP" \
      '{severity:$severity,subject:$subject,message:$message,host:$host,time:$time}')"
  elif command -v python3 >/dev/null 2>&1; then
    payload="$(SEVERITY="$SEVERITY" SUBJECT="$SUBJECT" MESSAGE="$MESSAGE" \
      HOST_VALUE="$HOSTNAME_VALUE" TIME_VALUE="$TIMESTAMP" python3 -c \
      'import json,os; print(json.dumps({"severity":os.environ["SEVERITY"],"subject":os.environ["SUBJECT"],"message":os.environ["MESSAGE"],"host":os.environ["HOST_VALUE"],"time":os.environ["TIME_VALUE"]}))')"
  else
    payload=""
    printf '[%s] WARNING: neither jq nor python3 is available; webhook skipped for subject=%s\n' \
      "$TIMESTAMP" "$SUBJECT" >&2
  fi
  # Never echo the webhook URL (it can embed a token) on failure.
  if [[ -n "$payload" ]] && ! curl --fail --silent --max-time 10 \
      -H 'Content-Type: application/json' \
      --data "$payload" "$ALERT_WEBHOOK_URL" >/dev/null 2>&1; then
    printf '[%s] WARNING: webhook notification failed for subject=%s\n' "$TIMESTAMP" "$SUBJECT" >&2
  fi
fi

printf '%s\n' "$line"
