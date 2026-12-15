#!/bin/bash
# usage: run.sh <params> <log>  (retries while the shared runner is busy)
cd /home/user/saniti
export RAILWAY_PROJECT_ID=8aef1702-030b-49cb-9df7-5ac2e0a42691 RAILWAY_ENVIRONMENT_ID=4d3e5af2-302b-4a2e-84e2-7d7476d6ff49
for i in $(seq 1 12); do
  out=$(env -u RAILWAY_TOKEN bash scripts/onboarding/run_job.sh scripts/onboarding/migration_job.py "$1" "$2" 2>&1)
  if echo "$out" | grep -qE "RUNNER_BUSY|DEPLOYMENT_LIST_FAILED|SET_FAILED"; then echo "retry $i: $(echo "$out" | head -1 | cut -c1-80)"; sleep 45; continue; fi
  echo "$out" | tail -5; break
done
