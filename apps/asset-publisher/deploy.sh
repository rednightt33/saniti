#!/bin/bash
# Upload asset-publisher from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys").
# Run from the repository root.
# `deploy.sh once`: the upload has no cron schedule, so it runs once now with the service's variables (a first load, a trial,
# a verify); without the word the service is the hourly cron of railway.json, which does not run when it is deployed.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD apps/asset-publisher | tar -x -C "$T"
rm "$T"/apps/asset-publisher/test_*.py
if [ "${1:-}" = once ]; then python3 - "$T/apps/asset-publisher/railway.json" <<'PY'
import json, sys
config = json.load(open(sys.argv[1]))
config['deploy'].pop('cronSchedule')
json.dump(config, open(sys.argv[1], 'w'), indent=2)
PY
fi
railway up "$T/apps/asset-publisher" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-publisher --environment dev --detach
