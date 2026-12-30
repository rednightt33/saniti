"""app/aside.py and app/pattern_parts.py (ERRORS M1713): a large answer is read in a process of its own that ends, so the server keeps nothing of it."""
import asyncio
import json
import os

import pytest

from app import aside, pattern_parts, strict_json
from test_pattern_scan import app, build, login, worker  # noqa: F401 - fixtures


def children():
    return [c for t in os.listdir('/proc/self/task') for c in open(f'/proc/self/task/{t}/children').read().split()]


def test_a_message_comes_back_as_it_was_and_a_cut_one_is_refused():
    whole = strict_json.frame({'a': 'é'}, [b'', b'\n\x00', b'xyz'])
    assert strict_json.unframe(whole) == ({'a': 'é'}, [b'', b'\n\x00', b'xyz'])
    with pytest.raises(ValueError):
        strict_json.unframe(whole[:-1])


def test_what_the_job_refuses_is_a_value_error_and_a_process_that_fails_or_hangs_an_aside_error():
    before = children()
    with pytest.raises(ValueError, match='broken gzip stream') as e:
        asyncio.run(aside.run('rows', {'answer_bytes': 99}, [b'no gzip']))
    assert not isinstance(e.value, aside.AsideError)
    with pytest.raises(aside.AsideError, match='nothing ended with 1: KeyError'):
        asyncio.run(aside.run('nothing', {}))
    with pytest.raises(aside.AsideError, match='did not end in'):
        asyncio.run(aside.run('rows', {'answer_bytes': 99}, [b'x'], seconds=0.0001))
    assert children() == before, 'no process is left behind'


def test_the_process_is_handed_none_of_edges_variables(monkeypatch):
    seen = {}

    async def start(*args, **kw):
        seen.update(kw['env'], args=args)
        raise OSError('not started')
    monkeypatch.setenv('EDGE_SESSION_SECRET', 'a-secret')
    monkeypatch.setattr(asyncio, 'create_subprocess_exec', start)
    with pytest.raises(OSError):
        asyncio.run(aside.run('rows', {}))
    assert set(seen) <= {'args', 'PATH', 'LD_LIBRARY_PATH', 'PYTHONDONTWRITEBYTECODE'} and '-S' in seen['args']


def test_the_server_itself_never_reads_a_scans_answer(app, worker, monkeypatch):  # noqa: F811
    """A screen, its storing and the page's opening: every large JSON of them is parsed beside the server, not in it."""
    def here(*_):
        raise AssertionError('parsed in the server process')
    for name in ('loads', 'dumps', 'result_of', 'merged_result', 'packs_of'):
        monkeypatch.setattr(pattern_parts, name, here)
    done = app.post('/api/pattern-scan/v1/scan', headers=app.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'})
    for _ in range(40):
        if done.status_code != 202:
            break
        done = app.get(f"/api/pattern-scan/v1/scan/{done.json()['key']}", headers=app.h)
    assert done.status_code == 200 and set(done.json()['result']['timeframes']) == {'1D', '4h'}, done.text[:200]
    opened = app.get('/api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict', headers=app.h)
    assert opened.status_code == 200 and json.dumps(opened.json()['result']) == json.dumps(done.json()['result'])
