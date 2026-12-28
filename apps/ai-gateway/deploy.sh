#!/bin/bash
# Upload one of the two services of this directory from HEAD (neither is GitHub-connected):  apps/ai-gateway/deploy.sh ai-gateway | ai-trader-engine
# An upload is a deploy: the user's confirmation first (AGENTS.md "Deploys"), from a commit that contains the latest origin/main. Run from the repository root.
set -eu
# stops here when main moved since the merge (2026-12-28: an upload went out five commits behind; none was in its image)
git fetch -q origin main; git merge-base --is-ancestor FETCH_HEAD HEAD || { echo 'origin/main is ahead of HEAD: merge it first'; exit 3; }
case "${1:-}" in
  ai-gateway) FILE=Dockerfile ;;
  ai-trader-engine) FILE=engine.Dockerfile ;;
  *) echo "usage: $0 ai-gateway | ai-trader-engine"; exit 2 ;;
esac
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git archive HEAD:apps/ai-gateway "$FILE" requirements.txt app | tar -x -C "$T"
[ "$FILE" = Dockerfile ] || mv "$T/$FILE" "$T/Dockerfile"
railway up "$T" --path-as-root -p 8aef1702-030b-49cb-9df7-5ac2e0a42691 --service "$1" --environment dev --detach
