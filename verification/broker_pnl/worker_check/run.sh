#!/bin/bash
# EXEC-BROKER-PNL BP-SVC: stage the broker-pnl-worker's modules as they sit in the repository (node runs them with type
# stripping, no bundler) and terminal-api's and the publisher's broker_pnl modules under the names job.py imports, then
#   verification/broker_pnl/worker_check/run.sh <log file>                      job.py on orc-test-runner (dev, read-only;
#                                                                                scripts/onboarding/run_job.sh, RUN_JOB_IMAGE=node)
#   verification/broker_pnl/worker_check/run.sh --local <DATABASE_URL> [params] job.py here (the rehearsal database)
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../.." && pwd); STAGE=$(mktemp -d)
T="$STAGE/tree"
for d in apps/broker-pnl-worker/src apps/edge-bff/backtest/src/core apps/edge-bff/terminal/src/calc; do mkdir -p "$T/$d"; cp -r "$ROOT/$d/." "$T/$d/"; done
for f in apps/edge-bff/broker_pnl/src/model.ts apps/edge-bff/broker_pnl/src/types.ts apps/edge-bff/shared/company-name.ts \
         apps/edge-bff/shared/chart-zoom.ts apps/screener-worker/src/broker.ts apps/screener-worker/src/log.ts \
         apps/backtest-worker/src/terminal.ts verification/broker_pnl/worker_check/check.ts; do
  mkdir -p "$T/$(dirname "$f")"; cp "$ROOT/$f" "$T/$f"
done
cp "$ROOT/apps/terminal-api/app/broker_pnl.py" "$STAGE/api_broker_pnl.py"
cp "$ROOT/apps/terminal-publisher/broker_pnl.py" "$STAGE/pub_broker_pnl.py"
if [ "${1:-}" = --local ]; then
  cp "$HERE/job.py" "$STAGE/"; cp "${3:-$HERE/params.json}" "$STAGE/params.json"
  (cd "$STAGE" && DATABASE_URL="$2" python3 job.py)
  rm -rf "$STAGE"
else
  RUN_JOB_IMAGE=node "$ROOT/scripts/onboarding/run_job.sh" "$HERE/job.py" "$HERE/params.json" "$1" "$T" "$STAGE/api_broker_pnl.py" "$STAGE/pub_broker_pnl.py"
fi
