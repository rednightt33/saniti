#!/bin/bash
# Upload asset-publisher from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys").
# Run from the repository root.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD apps/asset-publisher | tar -x -C "$T"
rm "$T"/apps/asset-publisher/test_*.py
railway up "$T/apps/asset-publisher" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-publisher --environment dev --detach
