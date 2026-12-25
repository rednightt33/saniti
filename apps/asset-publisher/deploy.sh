#!/bin/bash
# Upload asset-publisher from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys").
# Run from the repository root.
# DEPLOY_REF=<commit>: upload that commit's folder instead of HEAD's, when HEAD holds a change that waits for something not
# deployed yet (a migration of database/asset_migrations the publisher reads: it would fail every run until then).
# `deploy.sh once`: the upload has no cron schedule, so it runs once now with the service's variables (a first load, a trial,
# a verify); without the word the service is the hourly cron of railway.json. The first upload with a schedule after a `once` one
# ran once when it was deployed (2026-12-25, RAILWAY_CHANGELOG): set ASSET_PUBLISH_MODE before uploading, never after.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive "${DEPLOY_REF:-HEAD}" apps/asset-publisher | tar -x -C "$T"
rm "$T"/apps/asset-publisher/test_*.py
if [ "${1:-}" = once ]; then python3 - "$T/apps/asset-publisher/railway.json" <<'PY'
import json, sys
config = json.load(open(sys.argv[1]))
config['deploy'].pop('cronSchedule')
json.dump(config, open(sys.argv[1], 'w'), indent=2)
PY
fi
railway up "$T/apps/asset-publisher" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-publisher --environment dev --detach
