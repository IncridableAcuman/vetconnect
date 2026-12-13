#!/usr/bin/env bash
# DEPRECATED (Phase C4.3): compatibility wrapper.
#
# There is exactly one disaster recovery drill:
#   scripts/ops/dr-drill.sh
#
# This wrapper maps the older variable names and delegates. The canonical drill
# also checks content hashes, foreign keys, the Liquibase changelog and the
# restore failure path, so nothing is lost by delegating.
#
# Legacy variables: PG16_BIN (client tools), DRILL_PORT (localhost port).
# Arguments are passed through (--keep, --report FILE).

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DRILL="$SCRIPT_DIR/../ops/dr-drill.sh"

[[ -f "$DRILL" ]] || { echo "canonical drill not found: $DRILL" >&2; exit 1; }

if [[ -n "${PG16_BIN:-}" && -z "${PG_BIN_DIR:-}" ]]; then
  export PG_BIN_DIR="$PG16_BIN"
fi

exec bash "$DRILL" --port "${DRILL_PORT:-55433}" "$@"
