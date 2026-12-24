#!/bin/bash
# Upload the code from HEAD to asset-price-loader, or to the service named as the argument (asset-price-cron). A CLI upload, not
# GitHub-connected: this folder plus the migrations of Postgres-Assets.
# Each upload runs the steps in the service's LOADER_STEPS once and ends. An upload is a deploy: the user's confirmation first
# (AGENTS.md "Deploys"). Run from the repository root.
set -eu
SERVICE=${1:-asset-price-loader}
T=$(mktemp -d)
git archive HEAD apps/asset-price-loader database/asset_migrations | tar -x -C "$T"
cp -r "$T/database/asset_migrations" "$T/apps/asset-price-loader/asset_migrations"
rm "$T"/apps/asset-price-loader/test_*.py
railway up "$T/apps/asset-price-loader" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service "$SERVICE" --environment dev --detach
rm -rf "$T"
