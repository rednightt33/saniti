#!/bin/bash
# scripts/strategy/ai_strategy_job.py on orc-test-runner, from the repository root: scripts/strategy/ai_strategy.sh '<params as JSON>' <log> [a folder the job reads, as past/ of PAST_FILE]
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; echo "$1" > "$T/params.json"; mkdir "$T/app"; cp apps/edge-bff/app/*.py "$T/app/"; python3 -c 'import json, sys; json.load(open(sys.argv[1]))' "$T/params.json"
RUN_JOB_EXTRA_VARS='INDICATOR_WORKER_KEY=${{asset-indicator-worker.INDICATOR_WORKER_KEY}}' scripts/onboarding/run_job.sh scripts/strategy/ai_strategy_job.py "$T/params.json" "$2" "$T/app" scripts/strategy/rules apps/edge-bff/catalog apps/edge-bff/requirements.txt "${@:3}"
