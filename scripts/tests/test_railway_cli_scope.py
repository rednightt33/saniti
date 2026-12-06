"""ERRORS M603 (EXEC-RAILWAY-CLI-SCOPE, UD143; the user 2026-12-06: "Ok kerjakan sekarang perbaikan UD143 - masukan exec
dulu"): every Railway CLI call in the repository names the project itself, so it works in a session that has no folder
linked with `railway link` (where `railway link` is refused, a call without the project stopped at "No linked project").

- Python calls the CLI only through scripts/railway_cli.py (it sets RAILWAY_PROJECT_ID and RAILWAY_ENVIRONMENT_ID, which
  covers `railway config`, a subcommand without --project, and drops a RAILWAY_TOKEN Railway refuses, M589).
- A shell or JavaScript call passes the project itself (`-p`, `--project`, or the two variables).
The helper's own behaviour is checked with a stand-in `railway` on PATH; no Railway call is made here.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import railway_cli  # noqa: E402

HELPER = 'scripts/railway_cli.py'
# a list or tuple that starts with 'railway' (subprocess argv), or a command string that starts with `railway `
PY_RAW = re.compile(r"""\[\s*(['"])railway\1\s*[,\]]|\(\s*(['"])railway\2\s*,|(?:subprocess\.\w+|os\.system|os\.popen)\(\s*f?(['"])railway\s""")
JS_CALL = re.compile(r"""(?:spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*(['"`])railway[\s'"`]""")
SCOPED = re.compile(r"(^|\s)(-p|--project)(\s|=)|RAILWAY_PROJECT_ID")
UNSCOPED_OK = {'--version', '-V', '--help', 'help', 'whoami', 'login', 'logout', 'link', 'unlink', 'completion'}


def tracked(*patterns):
    out = subprocess.run(['git', 'ls-files', '-z', *patterns], cwd=ROOT, capture_output=True, text=True, check=True)
    return [ROOT / p for p in out.stdout.split('\0') if p and 'node_modules/' not in p]


def logical_lines(text):
    """shell lines with their backslash continuations joined, and the 1-based number of their first line"""
    joined, start, buf = [], None, ''
    for n, line in enumerate(text.splitlines(), 1):
        if start is None:
            start = n
        if line.rstrip().endswith('\\'):
            buf += line.rstrip()[:-1] + ' '
            continue
        joined.append((start, buf + line))
        start, buf = None, ''
    return joined


def test_python_calls_the_cli_only_through_the_helper():
    found = []
    for path in tracked('*.py'):
        rel = path.relative_to(ROOT).as_posix()
        if rel == HELPER or rel == 'scripts/tests/test_railway_cli_scope.py':
            continue
        for n, line in enumerate(path.read_text(errors='replace').splitlines(), 1):
            if PY_RAW.search(line) and not line.lstrip().startswith('#'):
                found.append(f'{rel}:{n}: {line.strip()[:120]}')
    assert not found, ('call the Railway CLI through scripts/railway_cli.py (railway_cli.run([...]) or '
                       'railway_cli.variables(service)), so the call names the project (ERRORS M603):\n' + '\n'.join(found))


def test_shell_calls_name_the_project():
    found = []
    for path in tracked('*.sh', '*.bash'):
        rel = path.relative_to(ROOT).as_posix()
        for n, line in logical_lines(path.read_text(errors='replace')):
            code = line.split(' #', 1)[0]
            if code.lstrip().startswith('#'):
                continue
            for m in re.finditer(r'(?:^|[\s;&|(`$])railway\s+([a-z-][\w-]*)', code):   # not `command -v railway >...`
                if m.group(1) not in UNSCOPED_OK and not SCOPED.search(code):
                    found.append(f'{rel}:{n}: {code.strip()[:140]}')
    assert not found, ('pass -p <project> (and -e <environment>) to every Railway CLI call, as run_job.sh does '
                       '(ERRORS M603):\n' + '\n'.join(found))


def test_javascript_calls_name_the_project():
    found = []
    for path in tracked('*.js', '*.mjs', '*.cjs', '*.ts'):
        text = path.read_text(errors='replace')
        for n, line in enumerate(text.splitlines(), 1):
            if JS_CALL.search(line) and not SCOPED.search(line):
                found.append(f'{path.relative_to(ROOT).as_posix()}:{n}: {line.strip()[:120]}')
    assert not found, 'pass --project (or RAILWAY_PROJECT_ID) to every Railway CLI call (ERRORS M603):\n' + '\n'.join(found)


def test_the_guard_catches_the_forms_it_refuses():
    """a check that cannot fail proves nothing: the patterns catch the M603 shapes and pass the helper's"""
    assert PY_RAW.search("subprocess.run(['railway', 'variables', '--service', 'pgweb', '--json'])")
    assert PY_RAW.search('subprocess.run(["railway", "redeploy", "-s", s])')
    assert PY_RAW.search("subprocess.run('railway logs x', shell=True)")
    assert not PY_RAW.search("railway_cli.run(['config', 'plan'], cwd=ROOT)")
    assert not PY_RAW.search("shutil.which('railway')")
    assert JS_CALL.search("execFileSync('railway', ['up'])") and not JS_CALL.search("execFileSync('git', ['log'])")
    lines = dict(logical_lines('timeout 60 railway variable list -s x \\\n  -p $P --json\nrailway logs x\n'))
    assert SCOPED.search(lines[1]) and not SCOPED.search(lines[3])


FAKE = """#!/bin/bash
# stands in for the Railway CLI: refuses a RAILWAY_TOKEN when FAKE_REFUSE is set, else prints its scope as JSON
echo "$*" >> "$FAKE_CALLS"
if [ -n "$RAILWAY_TOKEN" ] && [ -n "$FAKE_REFUSE" ]; then echo 'Failed to get data from GraphQL response' >&2; exit 1; fi
if [ -n "$FAKE_OTHER_ERROR" ]; then echo 'Service not found' >&2; exit 1; fi
printf '{"P":"%s","E":"%s","token":"%s"}' "$RAILWAY_PROJECT_ID" "$RAILWAY_ENVIRONMENT_ID" "${RAILWAY_TOKEN:+set}"
"""


@pytest.fixture
def fake(tmp_path, monkeypatch):
    (tmp_path / 'railway').write_text(FAKE)
    (tmp_path / 'railway').chmod(0o755)
    calls = tmp_path / 'calls'
    calls.write_text('')
    monkeypatch.setenv('PATH', f'{tmp_path}:{os.environ["PATH"]}')
    monkeypatch.setenv('FAKE_CALLS', str(calls))
    monkeypatch.setenv('RAILWAY_TOKEN', 'stand-in')
    monkeypatch.delenv('RAILWAY_PROJECT_ID', raising=False)
    monkeypatch.delenv('RAILWAY_ENVIRONMENT_ID', raising=False)
    monkeypatch.setitem(railway_cli._state, 'token_refused', False)
    return lambda: calls.read_text().splitlines()


def test_every_call_is_scoped_to_the_project_without_a_linked_folder(fake):
    got = railway_cli.variables('pgweb')
    assert got == {'P': railway_cli.PROJECT_ID, 'E': railway_cli.ENVIRONMENT_ID, 'token': 'set'}
    assert fake() == [f'variable list -s pgweb -e {railway_cli.ENVIRONMENT_ID} --json']
    plan = json.loads(railway_cli.run(['config', 'plan']).stdout)       # a subcommand without --project
    assert plan['P'] == railway_cli.PROJECT_ID


def test_a_refused_project_token_is_dropped_and_the_call_made_once_more(fake, monkeypatch, capsys):
    monkeypatch.setenv('FAKE_REFUSE', '1')
    got = railway_cli.variables('edge-bff')
    assert got['token'] == '' and len(fake()) == 2
    assert 'RAILWAY_TOKEN' in capsys.readouterr().err                  # the variable's name, never a value
    railway_cli.variables('edge-bff')                                    # kept dropped for the run: one call
    assert len(fake()) == 3


def test_another_failure_is_not_repeated(fake, monkeypatch):
    monkeypatch.setenv('FAKE_OTHER_ERROR', '1')
    with pytest.raises(subprocess.CalledProcessError):
        railway_cli.variables('nope')
    assert len(fake()) == 1 and railway_cli._state['token_refused'] is False
