#!/bin/bash
# The check of engine.ts and job.py over the whole market, on orc-test-runner: run.sh <log> [commit to compare with]. The service's files are those its own Dockerfile copies, so one that the image would lack is lacking here as well.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../.." && pwd); LOG=$1; BEFORE=${2:-}; T=$(mktemp -d); trap 'rm -rf "$T"; [ -z "$BEFORE" ] || git -C "$ROOT" worktree remove --force "$T.old" 2>/dev/null || true' EXIT
put() { # the tree of a checkout, as the Dockerfile lays it
  python3 - "$1" "$2" <<'PY'
import pathlib, re, shutil, sys
root, to = map(pathlib.Path, sys.argv[1:3])
for line in (root / 'apps/screener-table/Dockerfile').read_text().splitlines():
    if not line.startswith('COPY '): continue
    *froms, dest = line.split()[1:]
    for f in froms:
        src, end = root / f, to / dest
        if src.is_dir(): shutil.copytree(src, end, dirs_exist_ok=True)
        else:
            if dest.endswith('/'): end = end / src.name
            end.parent.mkdir(parents=True, exist_ok=True); shutil.copy(src, end)
PY
}
mkdir -p "$T/new" "$T/old"; put "$ROOT" "$T/new"; cp "$HERE/params.json" "$T/params.json"
if [ -n "$BEFORE" ]; then git -C "$ROOT" worktree add -q --detach "$T.old" "$BEFORE"; put "$T.old" "$T/old"; else echo '{"old": false}' > "$T/params.json"; fi
cd "$ROOT"; RUN_JOB_IMAGE=node RUN_JOB_POLL_ROUNDS=${RUN_JOB_POLL_ROUNDS:-60} RUN_JOB_EXTRA_VARS='TERMINAL_URL=${{screener-table-beta.TERMINAL_URL}} TERMINAL_PROXY_KEY=${{screener-table-beta.TERMINAL_PROXY_KEY}} SCREENER_TABLE_FILE_ORIGIN=${{screener-table-beta.SCREENER_TABLE_FILE_ORIGIN}}' bash scripts/onboarding/run_job.sh "$HERE/job.py" "$T/params.json" "$LOG" "$HERE/engine.ts" "$T/new" "$T/old"
