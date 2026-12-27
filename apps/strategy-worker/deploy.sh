#!/bin/bash
# Upload strategy-worker from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys"),
# from a commit that contains the latest origin/main. The files are the paths its Dockerfile copies. Run from the repository root.
set -eu
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
paths=$(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/strategy-worker/Dockerfile)
git archive HEAD apps/strategy-worker/Dockerfile $paths | tar -x -C "$T"
railway up "$T" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service strategy-worker --environment dev --detach
