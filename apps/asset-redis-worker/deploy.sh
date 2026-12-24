#!/bin/bash
# Upload asset-redis-worker from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys").
# Run from the repository root.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD apps/asset-redis-worker | tar -x -C "$T"
rm "$T"/apps/asset-redis-worker/test_*.py
railway up "$T/apps/asset-redis-worker" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-redis-worker --environment dev --detach
