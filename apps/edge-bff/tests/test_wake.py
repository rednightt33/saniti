"""EXEC-U4-WORKERS (user go 2026-11-02): a sleeping worker is woken by the request that needs it (app/wake.py)."""
import asyncio
import json

import httpx
import pytest

from app import wake


class Script(httpx.BaseTransport, httpx.AsyncBaseTransport):
    """Answers from a list: an exception is raised, an int becomes a response with that status."""

    def __init__(self, steps):
        self.steps, self.seen = list(steps), []

    def _next(self, request):
        self.seen.append((request.method, request.url.path))
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        return httpx.Response(step, request=request)

    def handle_request(self, request):
        return self._next(request)

    async def handle_async_request(self, request):
        return self._next(request)


REFUSED = httpx.ConnectError('refused')


def sync_client(steps):
    inner = Script(steps)
    return httpx.Client(base_url='http://w', transport=wake.WakeTransport(inner, 'w', delays=(0, 0, 0), sleep=lambda s: None)), inner


def async_client(steps):
    inner = Script(steps)
    async def nap(s):
        return None
    return httpx.AsyncClient(base_url='http://w', transport=wake.AsyncWakeTransport(inner, 'w', delays=(0, 0, 0), sleep=nap)), inner


def test_warm_path_is_one_request():
    c, inner = sync_client([200])
    assert c.post('/v1/run').status_code == 200
    assert inner.seen == [('POST', '/v1/run')]


def test_refused_connection_wakes_then_sends_once_more_whatever_the_method():
    c, inner = sync_client([REFUSED, REFUSED, 200, 201])
    assert c.post('/v1/run').status_code == 201
    assert inner.seen == [('POST', '/v1/run'), ('GET', '/health'), ('GET', '/health'), ('POST', '/v1/run')]


def test_an_answered_request_is_never_repeated():
    c, inner = sync_client([500])
    assert c.post('/v1/run').status_code == 500           # the worker received it: returned as it is
    assert inner.seen == [('POST', '/v1/run')]
    c, inner = sync_client([502])
    assert c.post('/v1/run').status_code == 502           # a POST answered 502 is not sent twice
    assert len(inner.seen) == 1


def test_a_get_answered_502_is_repeated_after_the_wake():
    c, inner = sync_client([502, 200, 200])
    assert c.get('/v1/catalog').status_code == 200
    assert inner.seen == [('GET', '/v1/catalog'), ('GET', '/health'), ('GET', '/v1/catalog')]


def test_a_worker_that_never_answers_raises_the_connection_error():
    c, _ = sync_client([REFUSED, REFUSED, REFUSED, REFUSED])
    with pytest.raises(httpx.ConnectError):
        c.get('/v1/catalog')


def test_async_refused_then_woken():
    async def go():
        c, inner = async_client([REFUSED, 200, 200])
        r = await c.post('/v1/validate')
        return r.status_code, inner.seen
    status, seen = asyncio.run(go())
    assert status == 200 and seen == [('POST', '/v1/validate'), ('GET', '/health'), ('POST', '/v1/validate')]


def test_a_loading_screener_answers_as_it_always_does():
    async def go():
        c, inner = async_client([REFUSED, 503, 503])          # up, still loading its snapshot
        r = await c.get('/v1/catalog')
        return r.status_code, inner.seen
    status, seen = asyncio.run(go())
    assert status == 503 and seen == [('GET', '/v1/catalog'), ('GET', '/health'), ('GET', '/v1/catalog')]


def test_the_edge_bff_clients_use_the_wake_transport():
    from types import SimpleNamespace
    from app.backtest import WorkerClient
    from app.screener import ScreenerWorker
    s = SimpleNamespace(backtest_worker_url='http://backtest-worker.railway.internal:8080', backtest_worker_key='k',
                        screener_worker_url='http://screener-worker.railway.internal:8080')
    assert isinstance(WorkerClient(s).client._transport, wake.WakeTransport)
    assert isinstance(ScreenerWorker(s).connection()._transport, wake.AsyncWakeTransport)


def test_the_wake_line_reaches_the_log_without_any_logging_setup():
    """uvicorn sets up only its own loggers: without its own handler an INFO line of app.wake was dropped (live check
    2026-11-02, no downstream_wake line after a real wake). A fresh interpreter, as the service starts, must print it."""
    import subprocess, sys
    code = ("import httpx\nfrom app import wake\n"
            "class S(httpx.BaseTransport):\n"
            "    steps=[httpx.ConnectError('x'), 200, 200]\n"
            "    def handle_request(self, r):\n"
            "        s=self.steps.pop(0)\n"
            "        if isinstance(s, Exception): raise s\n"
            "        return httpx.Response(s, request=r)\n"
            "c=httpx.Client(base_url='http://w', transport=wake.WakeTransport(S(), 'w', delays=(0,), sleep=lambda s: None))\n"
            "c.get('/v1/catalog')\n")
    from pathlib import Path
    run = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True, timeout=60,
                         cwd=Path(__file__).resolve().parents[1])
    assert run.returncode == 0, run.stderr
    assert '"event": "downstream_wake"' in run.stderr and '"outcome": "WOKEN"' in run.stderr


# ---- UD203: the warm call when a page opens ------------------------------------------------------------------------------

def test_the_warmer_sends_once_per_part_a_minute_and_never_raises(caplog):
    import logging
    clock = [100.0]
    warmer = wake.Warmer('broker-pnl-worker', every=60, clock=lambda: clock[0])
    sent = []

    async def ok():
        sent.append('ok')
        return 200

    async def broken():
        raise httpx.ConnectError('refused')

    async def run():
        assert warmer.fire('broker_pnl', ok) is True
        assert warmer.fire('broker_pnl', ok) is False                     # within the minute
        assert warmer.fire('leaderboard', broken) is True                # another part has its own minute
        clock[0] += 60
        assert warmer.fire('broker_pnl', ok) is True
        await asyncio.gather(*list(warmer.tasks))
    with caplog.at_level(logging.INFO, logger='app.wake'):
        asyncio.run(run())
    assert sent == ['ok', 'ok'] and not warmer.tasks
    lines = [json.loads(r.getMessage()) for r in caplog.records if 'downstream_warm' in r.getMessage()]
    assert sorted(x['outcome'] for x in lines) == ['ConnectError', 'SENT', 'SENT']
    assert {x['part'] for x in lines} == {'broker_pnl', 'leaderboard'}
    # outside a running event loop nothing is started (and nothing raises)
    assert wake.Warmer('x').fire('broker_pnl', ok) is False
