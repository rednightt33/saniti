#!/bin/bash
# The trial on orc-test-runner: run.sh <params.json> <log>; the files the trial loads are staged with the repository's layout. The key is a Railway reference, set for the run and removed after it (run_job.sh).
set -eu
ROOT=$(cd "$(dirname "$0")/../../.." && pwd); APP=$(mktemp -d)/app; mkdir -p "$APP"; cd "$ROOT"
for f in apps/screener-table/{catalog,topics}.json apps/screener-table/src apps/edge-bff/screener2/src/keys.ts apps/edge-bff/ai_screener/src/{names,table-words,without}.ts apps/edge-bff/pattern_scan/src/model.ts apps/edge-bff/pattern_scan/src/types.ts apps/edge-bff/shared/{candle-pack,company-name,fmt,lower-tf,screen-parts,table-sort}.ts verification/screener/ask_trial; do mkdir -p "$APP/$(dirname "$f")"; cp -r "$f" "$APP/$f"; done
echo '{"type": "module"}' > "$APP/package.json"
RUN_JOB_IMAGE=node RUN_JOB_EXTRA_VARS='OPENROUTER_API_KEY=${{market-ai-orc.OPENROUTER_API_KEY}}' scripts/onboarding/run_job.sh verification/screener/ask_trial/job.py "$1" "$2" "$APP"
