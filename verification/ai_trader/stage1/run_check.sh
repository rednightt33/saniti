#!/bin/bash
# The stage 1 check (check_job.py) on orc-test-runner, from the repository root: verification/ai_trader/stage1/run_check.sh <log>
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; H=verification/ai_trader/stage1
paths=$(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/asset-indicator-worker/Dockerfile)
git archive HEAD $paths | tar -x -C "$T"
echo '{"tickers": ["CRYPTO:BTC", "CRYPTO:HYPE", "CRYPTO:PEPE", "CRYPTO:XMR"], "whole": ["CRYPTO:BTC", "CRYPTO:HYPE", "CRYPTO:PEPE"]}' > "$T/params.json"
RUN_JOB_IMAGE=node RUN_JOB_EXTRA_VARS='INDICATOR_WORKER_KEY=${{asset-indicator-worker.INDICATOR_WORKER_KEY}} ASSET_DB_URL=${{asset-publisher.DATABASE_URL}}' \
  scripts/onboarding/run_job.sh $H/check_job.py "$T/params.json" "$1" "$T/apps" $H/check.ts
