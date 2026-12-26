#!/bin/bash
# Upload asset-publisher from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys").
# Run from the repository root.
# DEPLOY_REF=<commit>: upload that commit's folder instead of HEAD's, when HEAD holds a change that waits for something not
# deployed yet (a migration of database/asset_migrations the publisher reads: it would fail every run until then).
# The hourly schedule (35 * * * *) and the restart policy NEVER are the service's own settings on Railway, not this folder's
# railway.json: a service made after Railway ended config-as-code for new services does not read that file (ERRORS M1156: the
# first "cron" upload ran once and had no schedule). With the schedule set, an upload does not start a run.
# A run in another mode: set the variables (deploys skipped), upload (the new deployment carries them), Run Now, then set the
# variables back and upload again. README.md, "Modes".
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive "${DEPLOY_REF:-HEAD}" apps/asset-publisher | tar -x -C "$T"
rm "$T"/apps/asset-publisher/test_*.py
railway up "$T/apps/asset-publisher" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-publisher --environment dev --detach
