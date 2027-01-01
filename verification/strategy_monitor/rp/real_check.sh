#!/bin/bash
# real_check.py on orc-test-runner with the code of this commit, from the repository root: verification/strategy_monitor/rp/real_check.sh <log>
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; W=asset-indicator-worker
git archive HEAD $(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/$W/Dockerfile) | tar -x -C "$T"; mkdir "$T/app"; git show HEAD:apps/edge-bff/app/counted.py > "$T/app/counted.py"; echo '{"only": "'"${2:-all}"'"}' > "$T/params.json"
RUN_JOB_IMAGE=node RUN_JOB_POLL_ROUNDS=90 RUN_JOB_EXTRA_VARS="INDICATOR_WORKER_KEY=\${{$W.INDICATOR_WORKER_KEY}} TERMINAL_URL=\${{$W.TERMINAL_URL}} TERMINAL_PROXY_KEY=\${{$W.TERMINAL_PROXY_KEY}} INDICATOR_FILE_ORIGIN=\${{$W.INDICATOR_FILE_ORIGIN}} ASSET_REDIS_URL=\${{$W.ASSET_REDIS_URL}} STRATEGY_WORKER_KEY=\${{strategy-worker.STRATEGY_WORKER_KEY}} STRATEGY_WORKER_URL=\${{edge-bff.STRATEGY_WORKER_URL}}" \
  scripts/onboarding/run_job.sh verification/strategy_monitor/rp/real_check.py "$T/params.json" "$1" "$T/apps" "$T/app" scripts/strategy/rules
