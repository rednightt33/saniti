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


# ---- ERRORS M1122: the connections kept to a sleeping worker are closed while it is awake --------------------------------

class Worker:
    """A worker on a real socket. Like the Node workers it ends an idle connection itself (keep_alive_s), which leaves
    edge-bff's side open; `ended` holds the moment edge-bff closed its side of each connection: that is the packet that
    starts a sleeping service."""

    def __init__(self, keep_alive_s=None, slow_s=0.0):
        self.keep_alive_s, self.slow_s = keep_alive_s, slow_s
        self.connections, self.ended = 0, []

    async def serve(self, reader, writer):
        self.connections += 1
        finished = False
        while True:
            try:
                head = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), None if finished else self.keep_alive_s)
            except asyncio.TimeoutError:
                writer.write_eof()                                         # the worker's own keep-alive ran out
                finished = True
                continue
            except asyncio.IncompleteReadError:
                self.ended.append(asyncio.get_running_loop().time())
                break
            assert head.startswith(b'GET ')
            writer.write(b'HTTP/1.1 200 OK\r\ncontent-length: 4\r\n\r\nok')
            await writer.drain()
            await asyncio.sleep(self.slow_s)
            writer.write(b'ok')
        writer.close()

    async def __aenter__(self):
        self.server = await asyncio.start_server(self.serve, '127.0.0.1', 0)
        self.url = 'http://127.0.0.1:%d' % self.server.sockets[0].getsockname()[1]
        return self

    async def __aexit__(self, *_):
        self.server.close()


def kept(url, idle_close_s):
    return httpx.AsyncClient(base_url=url, trust_env=False, transport=wake.async_transport('w', idle_close_s=idle_close_s))


async def until(true, seconds=3.0):
    for _ in range(int(seconds / 0.01)):
        if true():
            return True
        await asyncio.sleep(0.01)
    return False


def test_kept_connections_are_closed_after_a_quiet_time_and_not_at_the_end():
    async def go(idle_close_s):
        async with Worker(keep_alive_s=0.05) as worker:
            client = kept(worker.url, idle_close_s)
            await asyncio.gather(*(client.get('/v1/catalog') for _ in range(3)))
            assert worker.connections == 3
            closed_while_awake = await until(lambda: len(worker.ended) == 3, 1.0)
            before = len(worker.ended)
            await client.aclose()                                          # the deploy: edge-bff ends
            await asyncio.sleep(0.05)
            return closed_while_awake, len(worker.ended) - before
    assert asyncio.run(go(0.2)) == (True, 0)                               # nothing left to send at the deploy
    assert asyncio.run(go(None)) == (False, 3)                             # the defect: every one is closed at the deploy


def test_calls_within_the_quiet_time_keep_one_connection_and_a_later_call_works():
    async def go():
        async with Worker() as worker:
            client = kept(worker.url, 0.3)
            for _ in range(5):
                assert (await client.get('/v1/run')).text == 'okok'
                await asyncio.sleep(0.1)                                   # together longer than the quiet time
            assert (worker.connections, worker.ended) == (1, [])
            assert await until(lambda: len(worker.ended) == 1)
            assert (await client.get('/v1/run')).text == 'okok'            # the pool is used again after it was emptied
            assert worker.connections == 2
            await client.aclose()
    asyncio.run(go())


def test_an_answer_longer_than_the_quiet_time_is_never_cut():
    async def go():
        async with Worker(slow_s=0.4) as worker:
            client = kept(worker.url, 0.1)

            async def slow():
                return (await client.get('/v1/run')).text
            first = asyncio.create_task(slow())
            await asyncio.sleep(0.2)
            answers = [await first, *await asyncio.gather(slow(), slow())]
            assert answers == ['okok'] * 3 and client._transport.active == 0
            async with client.stream('GET', '/v1/run'):                    # an answer left unread ends its count too
                assert client._transport.active == 1
            assert client._transport.active == 0
            await client.aclose()
    asyncio.run(go())


def test_a_failed_call_ends_its_count_and_the_wake_still_works():
    async def nap(s):
        return None

    async def go():
        class Body(httpx.AsyncByteStream):                                 # an answer still to be read, as a real one is
            async def __aiter__(self):
                yield b'ok'

        class Streamed(Script):
            async def handle_async_request(self, request):
                return httpx.Response(self._next(request).status_code, stream=Body())
        inner = Streamed([REFUSED, 200, 201, REFUSED, REFUSED])
        transport = wake.AsyncWakeTransport(inner, 'w', delays=(0,), sleep=nap, idle_close_s=60)
        client = httpx.AsyncClient(base_url='http://w', transport=transport)
        assert (await client.post('/v1/run')).status_code == 201
        with pytest.raises(httpx.ConnectError):
            await client.post('/v1/run')
        assert transport.active == 0 and transport.quiet is not None
        await client.aclose()
        assert transport.quiet is None                                     # no timer is left behind
    asyncio.run(go())


def test_only_the_screener_workers_client_closes_its_kept_connections():
    """The user 2026-12-25: "Screener worker saja". The time is over the worker's own keep-alive (no reuse is lost) and
    under Railway's 5 minutes without outbound traffic (the worker is awake when they close)."""
    import re
    from pathlib import Path
    from types import SimpleNamespace
    from app.screener import ScreenerWorker
    s = SimpleNamespace(screener_worker_url='http://screener-worker.railway.internal:8080')
    assert ScreenerWorker(s).connection()._transport.idle_close_s == wake.IDLE_CLOSE_S
    # the new Screener's engine too, since it may sleep (EXEC UD1183)
    assert ScreenerWorker(s, url='http://screener-table', key='k', service='screener-table').connection()._transport.idle_close_s == wake.IDLE_CLOSE_S
    assert ScreenerWorker(s, url='http://pattern-worker', key='k', service='pattern-worker').connection()._transport.idle_close_s is None
    server = Path(__file__).parents[2] / 'screener-worker' / 'src' / 'server.ts'
    keep_alive_ms = int(re.search(r'server\.keepAliveTimeout = ([\d_]+);', server.read_text()).group(1).replace('_', ''))
    assert keep_alive_ms / 1000 < wake.IDLE_CLOSE_S < 300
