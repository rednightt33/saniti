#!/bin/bash
# Upload ai-gateway from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys"), from a commit that contains the latest origin/main.
# Run from the repository root.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD:apps/ai-gateway Dockerfile requirements.txt app | tar -x -C "$T"
railway up "$T" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service ai-gateway --environment dev --detach
