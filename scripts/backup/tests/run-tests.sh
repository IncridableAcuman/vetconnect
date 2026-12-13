#!/usr/bin/env bash
# DEPRECATED (Phase C4.3): compatibility wrapper.
#
# There is exactly one backup/ops test suite:
#   scripts/ops/tests/run-tests.sh
#
# The unique checks from this suite (offsite local adapter round trip,
# --require-offsite retention, receipt run-ID binding, lock-skip status) were
# merged into the canonical suite. Running this file runs that suite, so the
# two paths can never drift.
#
# The canonical suite starts one disposable PostgreSQL 16 container and local
# HTTP/S3 stand-ins, and removes everything when it ends.

set -euo pipefail
TEST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUITE="$TEST_DIR/../../ops/tests/run-tests.sh"

[[ -f "$SUITE" ]] || { echo "canonical test suite not found: $SUITE" >&2; exit 1; }

echo "NOTE: scripts/backup/tests/run-tests.sh is a compatibility wrapper." >&2
echo "      Canonical suite: scripts/ops/tests/run-tests.sh" >&2

exec bash "$SUITE" "$@"
