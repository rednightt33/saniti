#!/bin/bash
# Upload asset-derivative-feed from HEAD (not GitHub-connected), with the three modules it shares with asset-price-loader. An upload is a
# deploy: the user's confirmation first (AGENTS.md "Deploys"). Migration 010 of Postgres-Assets runs before it. Run from the repository root.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD apps/asset-derivative-feed apps/asset-price-loader | tar -x -C "$T"
cp "$T"/apps/asset-price-loader/{archive,derivatives,tv}.py "$T/apps/asset-derivative-feed/"
rm "$T"/apps/asset-derivative-feed/{test_*,conftest}.py
railway up "$T/apps/asset-derivative-feed" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-derivative-feed --environment dev --detach
