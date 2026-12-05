#!/bin/bash
# Bundle the page's model for node, then run job.py on orc-test-runner (scripts/onboarding/run_job.sh, RUN_JOB_IMAGE=node).
# From the repository root: verification/broker_pnl/walk_check/run.sh <log file>
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../.." && pwd); STAGE=$(mktemp -d)
(cd "$ROOT/apps/edge-bff/broker_pnl" && npx esbuild src/model.ts --bundle --format=esm --platform=node --outfile="$STAGE/model.mjs" --log-level=warning)
cp "$HERE/check.mjs" "$STAGE/"
RUN_JOB_IMAGE=node "$ROOT/scripts/onboarding/run_job.sh" "$HERE/job.py" "$HERE/params.json" "$1" "$STAGE/model.mjs" "$STAGE/check.mjs"
