"""ERRORS M322 (user go 2026-11-01): a runner job is finished by the wrapper's marker, not by what the job prints.

The Dockerfiles' wrapper prints JOB_EXIT <exit code> after job.py and keeps the exit code (the runner restarts a failed
job, ON_FAILURE until 2026-11-01, now NEVER); run_job.sh's guard reads the log of the latest container start. No Railway
call is made here."""
import json
import os
import shutil
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

ONBOARDING = Path(__file__).resolve().parents[1] / 'onboarding'
GUARD = ONBOARDING / 'runner_guard.sh'
CALLERS = [ONBOARDING / 'run_job.sh', ONBOARDING.parents[1] / 'verification/screener/jobs/run_terminal_check.sh']


def is_finished(log: str) -> bool:
    script = f'. "{GUARD}"\nfinished && echo yes || echo no'
    return subprocess.run(['bash', '-c', script], input=log, capture_output=True, text=True, check=True).stdout.strip() == 'yes'


@pytest.mark.parametrize('log, done', [
    ('Starting Container\nOUT {"q": 1}\nJOB_EXIT 0\n', True),                      # a job that never prints JOB_DONE
    ('Starting Container\nOUT {"q": 1}\n', False),                                  # still running
    ('Starting Container\nTraceback (most recent call last):\nJOB_EXIT 1\n', True),   # failed: restart policy NEVER, finished
    ('Starting Container\nJOB_EXIT 1\nStarting Container\nOUT {"q": 1}\n', False),  # a later start (by hand) is running
    ('Starting Container\nJOB_EXIT 1\nStarting Container\nJOB_EXIT 0\n', True),     # the restart succeeded
    ('Starting Container\nMIG APPLY x\nJOB_DONE MIGRATION APPLY\n', True),          # a job from before the wrapper
    ('OTR {"event": "done"}\n', True),                                              # an orc-test-runner suite
    ('OUT 1\nJOB_EXIT 0\n', True),                                                  # no start line: the whole log
    ('Starting Container\nJOB_EXIT 10\n', True),                                    # any exit code ends the job
    ('Starting Container\nTraceback (most recent call last):\n', True),             # a job from before the wrapper that failed
    ('Starting Container\nOUT JOB_EXIT 0 later\n', False),                          # the marker is a whole line's end
    ('Starting Container\nOUT 1\nJOB_EXIT 0\nStarting Container\n', True),          # M341: a fast job's start logged late
    ('OUT 1\nJOB_EXIT 0\nStarting Container\n', True),                               # the same with no earlier start line
    ('Starting Container\nJOB_EXIT 0\nStarting Container\nOUT 1\n', False),         # a real later start is running
    ('Starting Container\nJOB_EXIT 0\nMIG x\nJOB_DONE X\nStarting Container\n', True),  # M415: one second, any order
    ('OUT 1\nJOB_EXIT 0\nOUT 2\nStarting Container\n', True),                       # the same with no earlier start line
    ('Starting Container\nOUT 1\nStarting Container\n', False),                     # no JOB_EXIT: a start, not late
])
def test_guard_reads_the_latest_start(log, done):
    assert is_finished(log) is done


@pytest.mark.parametrize('dockerfile', ['Dockerfile', 'Dockerfile.l2'])
@pytest.mark.parametrize('body, code', [
    ('print("OUT 1")', 0),                       # prints no marker of its own
    ('raise SystemExit(3)', 3),
    ('raise RuntimeError("boom")', 1),
])
def test_wrapper_prints_the_exit_code_and_keeps_it(tmp_path, dockerfile, body, code):
    cmd = next(line for line in (ONBOARDING / dockerfile).read_text().splitlines() if line.startswith('CMD '))
    argv = json.loads(cmd[len('CMD '):])
    (tmp_path / 'job.py').write_text(body + '\n')
    shutil.copy(ONBOARDING / 'declare_job.py', tmp_path / 'declare_job.py')     # run_job.sh stages it (EXEC-PG-EVICT)
    env = {k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}
    run = subprocess.run(argv, cwd=tmp_path, capture_output=True, text=True, env=env)
    assert run.returncode == code
    assert run.stdout.splitlines()[-1] == f'JOB_EXIT {code}'
    assert run.stdout.splitlines()[0] == 'JOB_NOT_DECLARED no DATABASE_URL'   # the job ran all the same


def test_every_job_image_runs_the_job_through_the_declaration():
    """EXEC-PG-EVICT (ERRORS M443): a run_job.sh job holds db_long_job while it runs, whatever image it uses, and every
    script that stages an image stages the wrapper too."""
    for name in ('Dockerfile', 'Dockerfile.l2', 'Dockerfile.node'):
        cmd = next(line for line in (ONBOARDING / name).read_text().splitlines() if line.startswith('CMD '))
        assert 'python -u declare_job.py' in cmd and 'job.py;' not in cmd.replace('declare_job.py;', ''), name
    root = ONBOARDING.parents[1]
    for script in [ONBOARDING / 'run_job.sh', *root.glob('verification/**/*.sh')]:
        text = script.read_text()
        if 'onboarding/Dockerfile' in text or '"$HERE/Dockerfile"' in text:
            assert 'declare_job.py' in text or 'run_job.sh' in text, script


FAKE_RAILWAY = """#!/bin/bash
# stands in for the Railway CLI: the deployment list and one deployment's log, from the test's environment
case "$1 $2" in
  "deployment list") printf '%s' "$FAKE_LIST" ;;
  "variable list") printf '%s' "$FAKE_VARS" ;;
  "service status") printf '%s' "$FAKE_STATUS" ;;
  logs*) printf '%s' "$FAKE_LOG" ;;
esac
"""


@pytest.mark.parametrize('status, log, free', [
    ('SUCCESS', 'Starting Container\nOUT 1\nJOB_EXIT 0\n', True),
    ('SUCCESS', 'Starting Container\nOUT 1\n', False),
    ('BUILDING', '', False),
    ('CRASHED', 'Starting Container\nJOB_EXIT 1\n', True),
])
def test_runner_free_reads_the_latest_deployment(tmp_path, status, log, free):
    (tmp_path / 'railway').write_text(FAKE_RAILWAY)
    (tmp_path / 'railway').chmod(0o755)
    env = {**os.environ, 'PATH': f'{tmp_path}:{os.environ["PATH"]}',
           'FAKE_LIST': json.dumps([{'id': 'dep-1', 'status': status}]), 'FAKE_LOG': log}
    run = subprocess.run(['bash', '-c', f'. "{GUARD}"; runner_free p e s'], env=env, capture_output=True, text=True)
    assert (run.returncode == 0) is free, run.stdout
    if not free:
        assert run.stdout.startswith('RUNNER_BUSY dep-1')


@pytest.mark.parametrize('said, free', [
    ({'deploymentId': 'dep-1', 'status': 'SUCCESS', 'stopped': True}, True),       # Railway dropped its end line; its container has stopped
    ({'deploymentId': 'dep-1', 'status': 'SUCCESS', 'stopped': False}, False),     # still running
    ({'deploymentId': 'dep-2', 'status': 'SUCCESS', 'stopped': True}, False),      # said of another deployment
    ({'deploymentId': 'dep-1', 'status': 'SUCCESS'}, False),                       # a CLI that does not tell
    (None, False),                                                                 # no answer
])
def test_a_job_whose_end_line_was_dropped_does_not_lock_the_runner(tmp_path, said, free):
    """ERRORS M1718: 05a7ee25 printed over 500 lines a second; its JOB_EXIT was dropped, and every session waited for over an hour."""
    (tmp_path / 'railway').write_text(FAKE_RAILWAY)
    (tmp_path / 'railway').chmod(0o755)
    env = {**os.environ, 'PATH': f'{tmp_path}:{os.environ["PATH"]}', 'FAKE_LIST': json.dumps([{'id': 'dep-1', 'status': 'SUCCESS'}]),
           'FAKE_LOG': 'Starting Container\nOUT line 1\n', 'FAKE_STATUS': json.dumps(said) if said else ''}
    run = subprocess.run(['bash', '-c', f'. "{GUARD}"; runner_free p e s'], env=env, capture_output=True, text=True)
    assert (run.returncode == 0) is free, run.stdout


def test_every_runner_script_uses_the_shared_guard():
    """M322 class: a second copy of the check went stale; every script that starts a runner job sources the one guard."""
    for script in CALLERS:
        text = script.read_text()
        assert 'runner_guard.sh' in text and 'runner_free $P $E $S' in text, script
        assert "grep -q 'JOB_DONE" not in text, script


@pytest.mark.parametrize('status, gone', [('REMOVED', True), ('SUCCESS', False), ('CRASHED', False)])
def test_a_job_another_deployment_replaced_is_seen(tmp_path, status, gone):
    """ERRORS M1501: two sessions started within three seconds; the first job never ran and its script waited on."""
    (tmp_path / 'railway').write_text(FAKE_RAILWAY)
    (tmp_path / 'railway').chmod(0o755)
    env = {**os.environ, 'PATH': f'{tmp_path}:{os.environ["PATH"]}',
           'FAKE_LIST': json.dumps([{'id': 'dep-2', 'status': 'SUCCESS'}, {'id': 'dep-1', 'status': status}])}
    run = subprocess.run(['bash', '-c', f'. "{GUARD}"; replaced p e s dep-1'], env=env, capture_output=True, text=True)
    assert (run.returncode == 0) is gone


def test_every_runner_script_looks_for_a_replaced_job():
    for script in CALLERS:
        assert 'replaced $P $E $S "$id"' in script.read_text(), script


@pytest.mark.parametrize('minutes, names, free', [
    (1, ['DATABASE_URL', 'OTHER'], False),          # the last job ended, its script has not cleaned up yet
    (1, ['TERMINAL_PROXY_KEY'], False),
    (1, ['OTHER'], True),
    (60, ['DATABASE_URL'], True),                   # left over from a script that was stopped
])
def test_a_job_waits_for_the_clean_up_of_the_one_before(tmp_path, minutes, names, free):
    """ERRORS M1501: the script of the job before took DATABASE_URL off the runner after the next job had set it."""
    (tmp_path / 'railway').write_text(FAKE_RAILWAY)
    (tmp_path / 'railway').chmod(0o755)
    made = (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat().replace('+00:00', 'Z')
    env = {**os.environ, 'PATH': f'{tmp_path}:{os.environ["PATH"]}', 'FAKE_LOG': 'Starting Container\nJOB_EXIT 0\n',
           'FAKE_LIST': json.dumps([{'id': 'dep-1', 'status': 'SUCCESS', 'createdAt': made}]),
           'FAKE_VARS': json.dumps({n: 'a-secret' for n in names})}
    run = subprocess.run(['bash', '-c', f'. "{GUARD}"; runner_free p e s'], env=env, capture_output=True, text=True)
    assert (run.returncode == 0) is free, run.stdout
    assert 'a-secret' not in run.stdout + run.stderr


def test_a_job_that_prints_a_lot_is_handed_on_slowly_and_whole(tmp_path):
    """ERRORS M1870: Railway drops what goes beyond 500 lines a second, the job's end line with it, and the runner then looked busy for good"""
    import sys
    import time
    run = lambda code: subprocess.run([sys.executable, '-u', str(ONBOARDING / 'declare_job.py'), sys.executable, '-u', '-c', code], capture_output=True, text=True, timeout=60, env={'PATH': os.environ['PATH']})  # noqa: E731
    at = time.monotonic()
    r = run('import sys\nfor i in range(1000): print("line", i)\nprint("the last", file=sys.stderr); sys.exit(7)')
    took, lines = time.monotonic() - at, r.stdout.splitlines()
    assert r.returncode == 7 and [x for x in lines if x.startswith('line')] == [f'line {i}' for i in range(1000)] and lines[-1] == 'the last'
    assert 2.9 <= took < 15, 'three pauses of a second at 300 lines each'
    at = time.monotonic()
    r = run('import subprocess, sys\nsubprocess.Popen([sys.executable, "-c", "import time; time.sleep(40)"])\nprint("done")')
    assert r.returncode == 0 and 'done' in r.stdout and time.monotonic() - at < 20, 'something the job left running holds nobody up'


def test_the_mark_that_holds_the_next_job_back_is_taken_off_last(tmp_path):
    """ERRORS M1873: DATABASE_URL went first; the next job set its variables, and the rest of the clean-up took them off."""
    text = (ONBOARDING / 'run_job.sh').read_text()
    code = text[text.index('NAMES='):text.index('# ERRORS M210/M227/M322: the runner must be free')]
    calls, stub = tmp_path / 'calls', tmp_path / 'railway'
    stub.write_text(f'#!/bin/bash\n[ "$2" = delete ] && echo "$3" >> {calls}\n[ "$2" = list ] && echo "{{}}"\nexit 0\n')
    stub.chmod(0o755)
    env = {**os.environ, 'PATH': f'{tmp_path}:{os.environ["PATH"]}'}
    out = subprocess.run(['bash', '-c', f'P=p; E=e; S=s; STAGE={tmp_path}/stage; EXTRA="A_KEY=\\${{{{x.A}}}} B_URL=\\${{{{x.B}}}}"; {code}\ncleanup'], capture_output=True, text=True, env=env)
    assert calls.read_text().split() == ['A_KEY', 'B_URL', 'DATABASE_URL'] and 'VAR_REMOVED' in out.stdout, out.stderr
