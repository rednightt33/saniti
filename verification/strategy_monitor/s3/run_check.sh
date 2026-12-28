#!/bin/bash
# The S3 check (check_job.py) on orc-test-runner, from the repository root: verification/strategy_monitor/s3/run_check.sh <log>
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; H=verification/strategy_monitor/s3
paths=$(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/strategy-worker/Dockerfile)
git archive HEAD $paths apps/strategy-worker/tests/made-up.ts | tar -x -C "$T"
echo '{"ticker": "CRYPTO:HYPE"}' > "$T/params.json"
RUN_JOB_IMAGE=node RUN_JOB_EXTRA_VARS='STRATEGY_WORKER_KEY=${{strategy-worker.STRATEGY_WORKER_KEY}} ASSET_DB_URL=${{asset-publisher.DATABASE_URL}}' \
  scripts/onboarding/run_job.sh $H/check_job.py "$T/params.json" "$1" "$T/apps" $H/check.ts
