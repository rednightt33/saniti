#!/bin/bash
# entry_open.py on orc-test-runner, from the repository root: verification/strategy_monitor/check_20261231/run_entry_open.sh <log>
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; W=asset-indicator-worker
git archive HEAD $(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/$W/Dockerfile) | tar -x -C "$T"; mkdir -p "$T/verification/strategy_monitor/check_20261231"; cp verification/strategy_monitor/check_20261231/coins_memory.ts "$T/verification/strategy_monitor/check_20261231/"; echo '{}' > "$T/params.json"
RUN_JOB_IMAGE=node RUN_JOB_POLL_ROUNDS=90 RUN_JOB_EXTRA_VARS="INDICATOR_WORKER_KEY=\${{$W.INDICATOR_WORKER_KEY}} TERMINAL_URL=\${{$W.TERMINAL_URL}} TERMINAL_PROXY_KEY=\${{$W.TERMINAL_PROXY_KEY}} INDICATOR_FILE_ORIGIN=\${{$W.INDICATOR_FILE_ORIGIN}} ASSET_REDIS_URL=\${{$W.ASSET_REDIS_URL}}" \
  scripts/onboarding/run_job.sh verification/strategy_monitor/check_20261231/entry_open.py "$T/params.json" "$1" "$T/apps" "$T/verification"
