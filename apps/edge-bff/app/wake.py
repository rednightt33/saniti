"""EXEC-U4-WORKERS (user go 2026-11-02: "Jalankan U4 sekarang"): a worker that sleeps when idle is woken by the request
that needs it. The rule is market-ai-orc's app/wake.py (EXEC-U4, 2026-10-29), for edge-bff's sync and async clients.

Railway puts a service with app sleeping to sleep about 10 minutes after its last outbound traffic and starts it again on
the next request over the private network; that first request can fail at the connection (telegram-monitor,
2026-10-27: URLError, the retry 4 s later passed). A request whose connection was refused never reached the service, so
it is safe to send again whatever its method: the transport asks GET `probe_path` (an unauthenticated route the worker
answers from memory) until any answer comes, then sends the request once more. A GET answered 502 is treated the same
way. Any other answer is returned as it is, so a request the worker received is never sent twice and the warm path costs
nothing. A worker that is up but still loading answers as it always does (screener: 503 SCREENER_NOT_READY)."""
from __future__ import annotations

import asyncio
import json
import logging
import math
import time

import httpx

from . import logs

logger = logging.getLogger(__name__)
# uvicorn sets up only its own loggers, so an INFO line here found no handler and was dropped (logging.lastResort writes
# WARNING and up): the downstream_wake lines never reached the log (EXEC-U4-WORKERS live check 2026-11-02). The rule of
# app/backtest.py: a handler to stderr when none is set up at import; a logging set-up made before is left alone.
if not logger.hasHandlers():
    _handler = logs.handler()                # Railway's level on each JSON line (app/logs.py, live checker F3)
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)

# Wake-ups seen on telegram-monitor: 0.2-9 s from Starting Container to the server answering; the waits add up to 23 s.
DELAYS = (1.0, 2.0, 4.0, 8.0, 8.0)
NOT_STARTED = (httpx.ConnectError, httpx.ConnectTimeout)
PROBE_TIMEOUT = httpx.Timeout(5.0)
# ERRORS M1122: how long a transport made with idle_close_s keeps its connections after its last answer. Closing one sends
# a packet to the service, and Railway starts a sleeping service on any packet: a connection kept until this process ends
# woke the worker at every deploy. It must stay well under the time a service is awake after a call (Railway: 5 minutes
# after its last outbound traffic) and over the service's own keep-alive (the workers: 5 s), so no reuse is lost.
IDLE_CLOSE_S = 60.0


def _probe_request(request: httpx.Request, probe_path: str) -> httpx.Request:
    return httpx.Request('GET', request.url.copy_with(path=probe_path, query=None),
                         extensions={'timeout': PROBE_TIMEOUT.as_dict()})


def _log(service, outcome, attempts, started, request):
    logger.info(json.dumps({'event': 'downstream_wake', 'service': service, 'outcome': outcome, 'attempts': attempts,
                            'seconds': round(time.monotonic() - started, 1), 'method': request.method,
                            'path': request.url.path}))


class WakeTransport(httpx.BaseTransport):
    """The sync transport (backtest WorkerClient.client, the job loop's calls in a thread)."""

    def __init__(self, inner: httpx.BaseTransport, service: str, probe_path: str = '/health',
                 delays: tuple[float, ...] = DELAYS, sleep=time.sleep) -> None:
        self.inner, self.service, self.probe_path, self.delays, self.sleep = inner, service, probe_path, delays, sleep

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        try:
            response = self.inner.handle_request(request)
        except NOT_STARTED:
            if not self._wake(request):
                raise
            return self.inner.handle_request(request)          # it never reached the worker: sent once more
        if response.status_code != 502 or request.method != 'GET':
            return response
        response.close()
        self._wake(request)
        return self.inner.handle_request(request)              # a GET, safe to repeat

    def _wake(self, request: httpx.Request) -> bool:
        started = time.monotonic()
        for attempts, delay in enumerate(self.delays, 1):
            self.sleep(delay)
            try:
                answer = self.inner.handle_request(_probe_request(request, self.probe_path))
                answer.close()
            except httpx.HTTPError:
                continue
            if answer.status_code != 502:
                _log(self.service, 'WOKEN', attempts, started, request)
                return True
        _log(self.service, 'NOT_READY', len(self.delays), started, request)
        return False

    def close(self) -> None:
        self.inner.close()


class _Answer(httpx.AsyncByteStream):
    """An answer's body that says once when it is closed (read to its end, or left)."""

    def __init__(self, stream: httpx.AsyncByteStream, closed) -> None:
        self.stream, self.closed = stream, closed

    async def __aiter__(self):
        async for part in self.stream:
            yield part

    async def aclose(self) -> None:
        closed, self.closed = self.closed, None
        try:
            await self.stream.aclose()
        finally:
            if closed:
                closed()


class AsyncWakeTransport(httpx.AsyncBaseTransport):
    """The async transport (screener ScreenerWorker, backtest WorkerClient.relay), awaited on the event loop.

    With idle_close_s, its connections are closed that long after the last answer ended (ERRORS M1122): the service is
    still awake then, and none is left to close when this process ends. A call that comes meanwhile keeps them, and one
    that comes later opens a new one."""

    def __init__(self, inner: httpx.AsyncBaseTransport, service: str, probe_path: str = '/health',
                 delays: tuple[float, ...] = DELAYS, sleep=asyncio.sleep, idle_close_s: float | None = None) -> None:
        self.inner, self.service, self.probe_path, self.delays, self.sleep = inner, service, probe_path, delays, sleep
        self.idle_close_s = idle_close_s
        self.active = 0                                        # requests whose answer is not read to its end yet
        self.quiet: asyncio.TimerHandle | None = None          # runs out idle_close_s after the last of them
        self.closing: asyncio.Task | None = None

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        if self.idle_close_s is None:
            return await self._send(request)
        self.active += 1
        self._stay()
        try:
            response = await self._send(request)
        except BaseException:
            self._ended()
            raise
        response.stream = _Answer(response.stream, self._ended)
        return response

    def _stay(self) -> None:
        if self.quiet:
            self.quiet.cancel()
            self.quiet = None

    def _ended(self) -> None:
        self.active -= 1
        if not self.active:
            self._stay()
            self.quiet = asyncio.get_running_loop().call_later(self.idle_close_s, self._close_later)

    def _close_later(self) -> None:
        self.quiet = None
        self.closing = asyncio.get_running_loop().create_task(self._close_kept())

    async def _close_kept(self) -> None:
        if self.active:
            return                                             # a call came at the last moment: its end starts the wait again
        try:
            await self.inner.aclose()                          # closes the pool's connections; the pool stays usable
        except Exception as e:                                 # a broken socket: nothing is kept either way
            logger.warning(json.dumps({'event': 'downstream_idle_close_failed', 'service': self.service, 'error': type(e).__name__}))

    async def _send(self, request: httpx.Request) -> httpx.Response:
        try:
            response = await self.inner.handle_async_request(request)
        except NOT_STARTED:
            if not await self._wake(request):
                raise
            return await self.inner.handle_async_request(request)
        if response.status_code != 502 or request.method != 'GET':
            return response
        await response.aclose()
        await self._wake(request)
        return await self.inner.handle_async_request(request)

    async def _wake(self, request: httpx.Request) -> bool:
        started = time.monotonic()
        for attempts, delay in enumerate(self.delays, 1):
            await self.sleep(delay)
            try:
                answer = await self.inner.handle_async_request(_probe_request(request, self.probe_path))
                await answer.aclose()
            except httpx.HTTPError:
                continue
            if answer.status_code != 502:
                _log(self.service, 'WOKEN', attempts, started, request)
                return True
        _log(self.service, 'NOT_READY', len(self.delays), started, request)
        return False

    async def aclose(self) -> None:
        self._stay()
        if self.closing and not self.closing.done():
            await asyncio.gather(self.closing, return_exceptions=True)
        await self.inner.aclose()


def transport(service: str, **kwargs) -> WakeTransport:
    return WakeTransport(httpx.HTTPTransport(**kwargs), service)


def async_transport(service: str, idle_close_s: float | None = None, **kwargs) -> AsyncWakeTransport:
    return AsyncWakeTransport(httpx.AsyncHTTPTransport(**kwargs), service, idle_close_s=idle_close_s)


# UD203: one warm call per worker part at most this often per edge-bff process (a page opened many times in a minute
# wakes its worker once)
WARM_EVERY_S = 60.0


class Warmer:
    """UD203 (the user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard
    dibuka"; ERRORS M656): a page that opens wakes the worker its later requests need, in the background, so the worker
    starts and loads while the person reads the page's default view (which needs no worker). One call per part at most
    every `every` seconds; it goes through the client's wake transport (a sleeping worker is started and asked again);
    its answer or its failure is logged (downstream_warm) and never reaches the page."""

    def __init__(self, service: str, every: float = WARM_EVERY_S, clock=time.monotonic) -> None:
        self.service, self.every, self.clock = service, every, clock
        self.last: dict[str, float] = {}
        self.tasks: set[asyncio.Task] = set()

    def fire(self, part: str, send) -> bool:
        """Start `send()` (a coroutine function answering the worker's HTTP status) unless this part was warmed less
        than `every` seconds ago; True when started. Never raises: the page's own request goes on."""
        now = self.clock()
        if now - self.last.get(part, -math.inf) < self.every:
            return False
        self.last[part] = now
        try:
            task = asyncio.get_running_loop().create_task(self._run(part, send))
        except RuntimeError:                                     # no running loop: nothing to warm from
            return False
        self.tasks.add(task)                                     # kept until done, so it is not collected while it runs
        task.add_done_callback(self.tasks.discard)
        return True

    async def _run(self, part: str, send) -> None:
        started = time.monotonic()
        try:
            status = await send()
            outcome = 'SENT' if 200 <= status < 300 else f'REFUSED_{status}'
        except Exception as e:                                   # noqa: BLE001 - logged, never raised to the page
            outcome = type(e).__name__
        logger.info(json.dumps({'event': 'downstream_warm', 'service': self.service, 'part': part, 'outcome': outcome,
                                'seconds': round(time.monotonic() - started, 1)}))
