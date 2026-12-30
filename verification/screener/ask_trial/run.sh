#!/bin/bash
# The trial on orc-test-runner: run.sh <params.json> <log>; the files the trial loads are staged with the repository's layout. The key is a Railway reference, set for the run and removed after it (run_job.sh).
set -eu
ROOT=$(cd "$(dirname "$0")/../../.." && pwd); APP=$(mktemp -d)/app; mkdir -p "$APP"; cd "$ROOT"
# what the service is built from, read from its Dockerfile: a list of its own missed a file twice
for f in $(grep '^COPY' apps/screener-table/Dockerfile | tr ' ' '\n' | grep '^apps/' | sort -u) verification/screener/ask_trial; do mkdir -p "$APP/$(dirname "$f")"; cp -r "$f" "$APP/$f"; done
echo '{"type": "module"}' > "$APP/package.json"
RUN_JOB_IMAGE=node RUN_JOB_EXTRA_VARS='OPENROUTER_API_KEY=${{market-ai-orc.OPENROUTER_API_KEY}}' scripts/onboarding/run_job.sh verification/screener/ask_trial/job.py "$1" "$2" "$APP"
