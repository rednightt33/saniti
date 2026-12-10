"""ERRORS M405 and M624: every Node service image built from a fixed list of COPY lines holds every module its start
command loads. M405 added scripts/check_image_imports.mjs and ran it from two services' own suites (screener-worker,
backtest-worker); the broker-pnl-worker, built later on the same pattern, had no such test, so an import added to
apps/edge-bff/broker_pnl/src/model.ts (UD162: shared/broker-picker.ts) passed every test while its image would have
stopped at start (ERR_MODULE_NOT_FOUND). This test derives the services from the Dockerfiles themselves (every
apps/*/Dockerfile whose start command runs node on a module of the repository), so a new Node service is covered
without a list here."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
CHECK = ROOT / 'scripts' / 'check_image_imports.mjs'


def node_services():
    """the Dockerfiles whose CMD or ENTRYPOINT starts node on a .ts/.js/.mjs module"""
    out = []
    for df in sorted(ROOT.glob('apps/*/Dockerfile')):
        for line in df.read_text().splitlines():
            m = re.match(r'\s*(CMD|ENTRYPOINT)\s+(\[.*\])\s*$', line)
            if not m:
                continue
            cmd = json.loads(m.group(2))
            if cmd and cmd[0] == 'node' and any(re.search(r'\.(m?[jt]s)$', a) and not a.startswith('-') for a in cmd[1:]):
                out.append(df.relative_to(ROOT).as_posix())
    return out


def test_the_node_services_are_found():
    found = node_services()
    # the three known today; a fourth is covered by the derivation, not by this list
    assert {'apps/backtest-worker/Dockerfile', 'apps/screener-worker/Dockerfile', 'apps/broker-pnl-worker/Dockerfile'} <= set(found), found


@pytest.mark.skipif(not shutil.which('node'), reason='node is not installed')
@pytest.mark.parametrize('dockerfile', node_services())
def test_every_module_the_start_command_loads_is_in_the_image(dockerfile):
    run = subprocess.run(['node', str(CHECK), dockerfile], cwd=ROOT, capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr
