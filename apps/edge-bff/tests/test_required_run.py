"""ERRORS M774: where the environment says it holds everything (EDGE_TEST_REQUIRE_NODE=1: CI's edge-bff job, and an
author checking the tests of a change), a test that leaves itself out at run time fails with its own reason instead of
reading "skipped" (tests/conftest.py pytest_runtest_makereport). A skip set by a mark stays a skip, and without the
switch nothing changes."""
import os
import re
import subprocess
import sys
from pathlib import Path

TESTS = Path(__file__).resolve().parent
PROBE = '''import pytest

def test_in_the_body():
    pytest.skip('the Example page is not built')

@pytest.fixture
def tool():
    pytest.skip('needs node')

def test_in_a_fixture(tool):
    pass

@pytest.mark.skipif(True, reason='a measurement run by hand')
def test_by_a_mark():
    pass

def test_that_runs():
    pass
'''


def outcome(tmp_path, required):
    (tmp_path / 'test_probe.py').write_text(PROBE)
    env = {k: v for k, v in os.environ.items() if k not in ('EDGE_TEST_REQUIRE_NODE', 'EDGE_TEST_BROWSER_RERUNS')}
    if required:
        env['EDGE_TEST_REQUIRE_NODE'] = '1'
    env['PYTHONPATH'] = os.pathsep.join([str(TESTS), str(TESTS.parent), env.get('PYTHONPATH', '')])
    run = subprocess.run([sys.executable, '-m', 'pytest', '-q', '-p', 'conftest', '-p', 'no:cacheprovider', '-rfs', str(tmp_path)],
                         cwd=tmp_path, env=env, capture_output=True, text=True, timeout=120)
    counts = {word: int(n) for n, word in re.findall(r'(\d+) (passed|failed|skipped|error)', run.stdout.splitlines()[-1])}
    return counts, run.stdout


def test_a_test_that_leaves_itself_out_fails_where_everything_is_required(tmp_path):
    counts, text = outcome(tmp_path, required=True)
    # the one in a fixture is reported as an error of the test's setup: red either way
    assert counts == {'failed': 1, 'error': 1, 'passed': 1, 'skipped': 1}, text
    assert 'the Example page is not built (EDGE_TEST_REQUIRE_NODE=1' in text and 'needs node (EDGE_TEST_REQUIRE_NODE=1' in text
    assert 'a measurement run by hand' in text


def test_without_the_switch_a_skip_stays_a_skip(tmp_path):
    counts, text = outcome(tmp_path, required=False)
    assert counts == {'passed': 1, 'skipped': 3}, text
