#!/bin/bash
# Upload asset-indicator-worker from HEAD (not GitHub-connected). An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys"),
# from a commit that contains the latest origin/main. The files are the paths its Dockerfile copies. Run from the repository root.
set -eu
# stops here when main moved since the merge (2026-12-28: an upload went out five commits behind; none was in its image)
git fetch -q origin main; git merge-base --is-ancestor FETCH_HEAD HEAD || { echo 'origin/main is ahead of HEAD: merge it first'; exit 3; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
paths=$(awk '$1 == "COPY" { for (i = 2; i < NF; i++) if ($i !~ /^--/) print $i }' apps/asset-indicator-worker/Dockerfile)
git archive HEAD apps/asset-indicator-worker/Dockerfile $paths | tar -x -C "$T"
railway up "$T" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service asset-indicator-worker --environment dev --detach
