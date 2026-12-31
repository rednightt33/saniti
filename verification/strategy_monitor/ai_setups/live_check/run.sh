#!/bin/bash
# The check before UD1120's deploy (job.py) on orc-test-runner, from the repository root: verification/strategy_monitor/ai_setups/live_check/run.sh <log> [cost.py or why.py; why.py with CASES and OLD in the environment]. The log holds real market figures: it stays out of Git.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; H=verification/strategy_monitor/ai_setups/live_check
paths=$(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/asset-indicator-worker/Dockerfile)
git archive HEAD $paths | tar -x -C "$T"
mkdir "$T/old"; [ -z "${OLD:-}" ] || git archive "$OLD" $paths | tar -x -C "$T/old"
echo "${CASES:-{\}}" > "$T/params.json"; W=asset-indicator-worker
RUN_JOB_IMAGE=node RUN_JOB_POLL_ROUNDS=90 RUN_JOB_EXTRA_VARS="INDICATOR_WORKER_KEY=\${{$W.INDICATOR_WORKER_KEY}} TERMINAL_URL=\${{$W.TERMINAL_URL}} TERMINAL_PROXY_KEY=\${{$W.TERMINAL_PROXY_KEY}} INDICATOR_FILE_ORIGIN=\${{$W.INDICATOR_FILE_ORIGIN}} ASSET_REDIS_URL=\${{$W.ASSET_REDIS_URL}}" \
  scripts/onboarding/run_job.sh $H/${2:-job.py} "$T/params.json" "$1" "$T/apps" "$T/old" database/migrations/20261231_150_edge_bff_strategy_added.sql apps/asset-indicator-worker/tests/setups_rules.json
