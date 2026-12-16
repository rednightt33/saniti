"""Railway CLI calls scoped to this repository's project (ERRORS M603, EXEC-RAILWAY-CLI-SCOPE, UD143; the user
2026-12-06: "Ok kerjakan sekarang perbaikan UD143 - masukan exec dulu").

Every Python script of the repository calls the `railway` CLI through this module, never with a bare
`['railway', ...]` list (scripts/tests/test_railway_cli_scope.py fails on one):

- The scope. Without a project the CLI reads the project linked to the folder (`railway link`), which is the agent's
  local state, not the repository's: a session whose `railway link` is refused stopped at "No linked project" (M603).
  The CLI also reads the project and environment from RAILWAY_PROJECT_ID and RAILWAY_ENVIRONMENT_ID (the variables a
  Railway container carries), and that covers every subcommand, `railway config plan/apply` included, which has no
  `--project` flag. env() sets both to the IDs of PROJECT_CONTEXT.md; a flag the call passes itself (`-e dev`,
  `--service`) still wins.
- The credential (M589, M433). A session may hold both RAILWAY_TOKEN and RAILWAY_API_TOKEN, and the CLI uses
  RAILWAY_TOKEN as a project token when it is set. When Railway refuses it, run() drops it and makes the call once
  more with the session's own credential, says so on stderr (variable names only), and keeps it dropped for the run.

- Creating a service (ERRORS M810). `railway add --service <name>` creates the service and only then links the
  folder; without a linked folder it exits 1 after the service exists. Create a service with the Railway tool
  (create-service) or the API instead, and read the project's services before any retry.

Only names reach the output: run() returns what the CLI printed to the caller and prints nothing of it, and
variables() returns the values in memory only.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys

PROJECT_ID = '8aef1702-030b-49cb-9df7-5ac2e0a42691'       # PROJECT_CONTEXT.md, project lucid-patience
ENVIRONMENT_ID = '4d3e5af2-302b-4a2e-84e2-7d7476d6ff49'   # PROJECT_CONTEXT.md, environment dev (the only one)
# what the CLI prints when Railway refuses the credential it sent (M589: "Failed to get data from GraphQL response",
# the API's "Project Token not found"; M603: "Unauthorized")
REFUSED = ('failed to get data from graphql', 'project token not found', 'unauthorized', 'not authorized',
           'invalid token')
_state = {'token_refused': False}


def env(base: dict | None = None) -> dict:
    """The environment for the CLI: `base` (os.environ when None) scoped to this project and environment, without
    RAILWAY_TOKEN once Railway has refused it in this run."""
    out = dict(os.environ if base is None else base)
    out['RAILWAY_PROJECT_ID'] = PROJECT_ID
    out['RAILWAY_ENVIRONMENT_ID'] = ENVIRONMENT_ID
    out['_'] = shutil.which('railway') or 'railway'      # the CLI reads its own path from $_ (restart_postgres.py)
    if _state['token_refused']:
        out.pop('RAILWAY_TOKEN', None)
    return out


def refused(proc: subprocess.CompletedProcess) -> bool:
    """True when the CLI failed because Railway refused its credential."""
    text = f'{proc.stdout or ""}\n{proc.stderr or ""}'.lower()
    return proc.returncode != 0 and any(w in text for w in REFUSED)


def run(args: list[str], *, base_env: dict | None = None, cwd=None, check: bool = False, timeout: float | None = None,
        input: str | None = None) -> subprocess.CompletedProcess:
    """`railway <args>` scoped to this project, its output captured as text. A refused RAILWAY_TOKEN is dropped and the
    call made once more (a refused call changed nothing, so a write is safe to repeat). check=True raises
    CalledProcessError on a failure, as subprocess.run does."""
    cmd = ['railway', *args]

    def call():
        return subprocess.run(cmd, capture_output=True, text=True, env=env(base_env), cwd=cwd, timeout=timeout,
                              input=input)
    proc = call()
    if refused(proc) and not _state['token_refused'] and 'RAILWAY_TOKEN' in env(base_env):
        _state['token_refused'] = True
        print('railway_cli: Railway refused RAILWAY_TOKEN; using the session\'s own credential (ERRORS M589)',
              file=sys.stderr)
        proc = call()
    if check and proc.returncode != 0:
        raise subprocess.CalledProcessError(proc.returncode, cmd, proc.stdout, proc.stderr)
    return proc


def variables(service: str, environment: str | None = None, *, timeout: float | None = 60) -> dict:
    """A service's variables, names to values, in memory only (never print them)."""
    proc = run(['variable', 'list', '-s', service, '-e', environment or ENVIRONMENT_ID, '--json'], check=True,
               timeout=timeout)
    return json.loads(proc.stdout)
