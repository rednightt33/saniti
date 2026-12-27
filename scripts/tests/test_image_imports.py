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


# a module's relative imports that load at run time (the rule of apps/pattern-worker/src/version.ts RUNTIME_IMPORTS: type-only ones load nothing)
RUNTIME = re.compile(r"""^\s*(?:import\s*|(?:import|export)\s+(?!type\b)[^'"`;]*?from\s*)['"](\.{1,2}/[^'"]+)['"]""", re.M)


def loads(module):
    code = re.sub(r'/\*.*?\*/', '', module.read_text(encoding='utf-8'), flags=re.S)
    code = re.sub(r'^\s*//.*$', '', code, flags=re.M)
    for spec in RUNTIME.findall(code):
        base = (module.parent / spec).resolve()
        found = next((p for p in (base, base.with_name(base.name + '.ts'), base / 'index.ts') if p.is_file()), None)
        if found and found.suffix == '.ts':
            yield found


def test_the_formula_modules_do_not_load_each_other_in_a_circle():
    """ERRORS M1496: the chart pattern engine reads the formula file, and the formula file was made to read the engine: which of the two a
    service loaded first decided whether it started ("Cannot access 'END_KINDS' before initialization"). No circle among the formulas and
    the engine, and the formula file loads nothing: the engines built from a short list of files load it."""
    edge = ROOT / 'apps' / 'edge-bff'
    todo, graph = [*(edge / 'terminal/src/calc').glob('*.ts'), *(edge / 'chartpatterns/src').rglob('*.ts')], {}
    while todo:
        m = todo.pop()
        if m not in graph:
            graph[m] = list(loads(m))
            todo += graph[m]
    assert graph[edge / 'terminal/src/calc/indicators.ts'] == []
    assert len(graph[edge / 'terminal/src/calc/edgeIndicators.ts']) >= 3      # the pattern above reads the imports

    def circle(m, path):
        if m in path:
            return [p.name for p in path[path.index(m):]]
        return next((c for n in graph[m] if (c := circle(n, [*path, m]))), None)
    found = {tuple(sorted(c)) for m in graph if (c := circle(m, []))}
    assert found == set(), found
