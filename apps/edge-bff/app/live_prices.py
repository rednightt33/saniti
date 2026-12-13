"""EXEC-IDX-REDIS-PILOT tahap 1 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the Terminal's
live last bar, read from the Redis that idx-redis-worker writes (apps/idx-redis-worker/README.md).

D-1 A: edge-bff reads Redis directly, read-only. Settings.live_redis_url names the worker's read-only user (keys idx:*,
the channel idx:live, read commands only; config.py refuses the default user), so nothing here can write to Redis.

One subscriber per process (LiveHub.run, started with the loops): it hears idx:live and hands each bar to the streams that
asked for its (timeframe, ticker). Pub/sub drops what is sent while the subscriber is away, so every (re)subscribe raises
the hub's generation and every stream then sends a fresh snapshot read from the keys (the keys are the truth). After an
error the subscriber is made anew (redis-py's own PubSub would subscribe again silently on its next read, and the loss
would go unseen). A stream keeps per bar only the newest change since its last send (by seq), so a slow page never
holds a queue.

The stream (GET /api/v1/live/bars, main.py), text/event-stream:
- `retry: 2000`;
- `event: snapshot`, data {tf, since, bars, delay_s: {ticker: seconds or null}, worker, live, generation}: the bars Redis
  holds for the tickers from `since` on (at most SNAPSHOT_BARS a ticker, the newest);
- `event: bars`, data [bar, ...], `id` the newest seq sent;
- `event: ping`, data {worker, live}, after PING_SECONDS without bars;
- `event: end`, data {reason}: `renew` after STREAM_SECONDS (the page connects again and gets a snapshot), `signed_out`
  when the session no longer holds the feature, `unavailable` when Redis cannot be read.
A bar is {tf, t, b, o, h, l, c, v, st, seq, p, e} as the worker publishes it (v null for an index without volume; st live
or closed; p the bar's link and e its end on the exchange's clock, each null when not known). The page keeps each bar's highest seq and takes from Redis only the bars newer than the newest stored bar of the
ticker (the hand-off rule: storage wins).
"""
import asyncio
import json
import logging
import math
import time

from fastapi import Depends
from fastapi.responses import StreamingResponse

from . import terminal_access
from .config import LIVE
from .errors import Refusal
from .principal import Principal, not_on_this_site

CAPABILITY = 'terminal.dataset:live'   # the approved plan's capability (EXEC-IDX-REDIS-PILOT 1.4)
CHANNEL = 'idx:live'
HEARTBEAT_KEY = 'idx:worker:heartbeat'
TIMEFRAMES = ('5m', '15m', '1h', '4h', 'D')
# the timeframe's dataset in the plan's terminal.dataset values (terminal_access.DATASET_IDS)
DATASET_OF = {'5m': 'intraday', '15m': 'intraday', '1h': 'intraday', '4h': 'intraday', 'D': 'price'}
MAX_TICKERS = 8              # the chart's ticker and its compare lines
MAX_SINCE = 10 ** 10
MAX_STREAMS_PER_OWNER = 6    # a few browser tabs; each stream is one held connection
STREAM_SECONDS = 600         # a held connection ends and is made again (a snapshot each time)
LIMIT_RETRY_SECONDS = 30     # LIVE_STREAMS_LIMIT's Retry-After: a closed tab frees its stream at once (CONTRACT.md section 3)
PING_SECONDS = 15
RECHECK_SECONDS = 60         # the session is read again this often, never on every bar
WORKER_EVERY_SECONDS = 10    # the worker's heartbeat is read once for every stream
SNAPSHOT_BARS = 400          # a ticker's newest bars in a snapshot (2 days of 5m bars are about 200)
RETRY_MS = 2000
BACKOFF_START_SECONDS = 1
BACKOFF_MAX_SECONDS = 30
WORKER_FIELDS = ('ts_ms', 'last_frame_ms', 'sockets_open', 'sockets_planned')
NO_VALUE = 'null'

log = logging.getLogger('edge_bff.live')


def bar_key(tf, ticker, bar_open_s):
    return f'idx:ohlcv:{tf}:{ticker}:{bar_open_s}'


def index_key(tf, ticker):
    return f'idx:bars:{tf}:{ticker}'


def _finite(value):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(value)
    return number


def bar_of_hash(tf, ticker, bar_open_s, fields):
    """A bar from its Redis hash, in the shape of the worker's message; None when a price is missing or not a number."""
    if not fields:
        return None
    try:
        o, h, l, c = (_finite(fields[k]) for k in ('open', 'high', 'low', 'close'))
        volume = fields.get('volume')
        v = None if volume in (None, NO_VALUE) else _finite(volume)
        seq = int(fields.get('seq') or 0)
    except (KeyError, TypeError, ValueError):
        return None
    return {'tf': tf, 't': ticker, 'b': bar_open_s, 'o': o, 'h': h, 'l': l, 'c': c, 'v': v,
            'st': 'closed' if fields.get('status') == 'closed' else 'live', 'seq': seq, 'p': link(fields.get('prev_s')),
            'e': link(fields.get('end_s'))}


def link(value):
    """A whole number of seconds or None: a bar's link (the worker's prev_s, message field p: the open of the bar before
    it) and its end (end_s, field e: when the bar ends on the exchange's clock); None when not known."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    try:
        return int(value) if isinstance(value, str) and value.isdigit() else None
    except ValueError:
        return None


def bar_of_message(item):
    """A bar of the worker's message, checked: None for anything else (a stream never forwards an unknown shape)."""
    if not isinstance(item, dict):
        return None
    tf, ticker, b, seq = item.get('tf'), item.get('t'), item.get('b'), item.get('seq')
    if tf not in TIMEFRAMES or not isinstance(ticker, str) or not all(
            isinstance(n, int) and not isinstance(n, bool) for n in (b, seq)):
        return None
    try:
        o, h, l, c = (_finite(item[k]) for k in ('o', 'h', 'l', 'c'))
        v = None if item.get('v') is None else _finite(item['v'])
    except (KeyError, TypeError, ValueError):
        return None
    return {'tf': tf, 't': ticker, 'b': b, 'o': o, 'h': h, 'l': l, 'c': c, 'v': v,
            'st': 'closed' if item.get('st') == 'closed' else 'live', 'seq': seq, 'p': link(item.get('p')),
            'e': link(item.get('e'))}


def worker_of(fields):
    """The worker's heartbeat as the page may see it (counts and times only), or None when there is none."""
    if not fields:
        return None
    out = {}
    for name in WORKER_FIELDS:
        try:
            out[name] = int(float(fields[name]))
        except (KeyError, TypeError, ValueError):
            out[name] = None
    return out


def sse(event, data, event_id=None):
    head = f'id: {event_id}\n' if event_id is not None else ''
    return f'{head}event: {event}\ndata: {json.dumps(data, separators=(",", ":"), ensure_ascii=False)}\n\n'


class Stream:
    """One page's stream: the series it asked for and the newest change of each bar not sent yet."""

    def __init__(self, owner, tf, tickers, since):
        self.owner, self.tf, self.tickers, self.since = owner, tf, tuple(tickers), since
        self.pending = {}
        self.wake = asyncio.Event()

    def series(self):
        return [(self.tf, ticker) for ticker in self.tickers]

    def offer(self, bar):
        if bar['b'] < self.since:
            return
        key = (bar['t'], bar['b'])
        held = self.pending.get(key)
        if held is None or bar['seq'] >= held['seq']:
            self.pending[key] = bar
            self.wake.set()

    def take(self):
        bars = sorted(self.pending.values(), key=lambda bar: bar['seq'])
        self.pending = {}
        return bars

    def drop_seen(self, bars):
        """After a snapshot: a change it already holds (same bar, seq not newer) is not sent again."""
        seen = {(bar['t'], bar['b']): bar['seq'] for bar in bars}
        self.pending = {k: bar for k, bar in self.pending.items() if bar['seq'] > seen.get(k, -1)}


class LiveHub:
    """The process's one subscriber and its streams (module docstring)."""

    def __init__(self, url, client_factory=None):
        self.url = url
        self.client = None
        self._factory = client_factory
        self.generation = 0
        self.connected = False
        self.worker = None
        self._worker_read = 0.0
        self.by_series = {}
        self.streams = set()
        self.dropped = 0

    def _client(self):
        if self.client is None:
            if self._factory is not None:
                self.client = self._factory()
            else:
                from redis.asyncio import BlockingConnectionPool, Redis
                pool = BlockingConnectionPool.from_url(self.url, decode_responses=True, max_connections=16, timeout=5,
                                                       socket_timeout=5, socket_connect_timeout=5,
                                                       health_check_interval=30)
                self.client = Redis(connection_pool=pool)
        return self.client

    # ---- the streams ------------------------------------------------------------------------------------------------
    def open_for(self, owner):
        return sum(1 for stream in self.streams if stream.owner == owner)

    def register(self, stream):
        self.streams.add(stream)
        for key in stream.series():
            self.by_series.setdefault(key, set()).add(stream)

    def unregister(self, stream):
        self.streams.discard(stream)
        for key in stream.series():
            held = self.by_series.get(key)
            if held is not None:
                held.discard(stream)
                if not held:
                    del self.by_series[key]

    def _wake_all(self):
        for stream in self.streams:
            stream.wake.set()

    def dispatch(self, data):
        """One message of idx:live (a JSON list of bars) to the streams that asked for its series."""
        if not self.by_series:
            return
        try:
            items = json.loads(data)
        except (TypeError, ValueError):
            items = None
        if not isinstance(items, list):
            self._drop(1)
            return
        for item in items:
            bar = bar_of_message(item)
            if bar is None:
                self._drop(1)
                continue
            for stream in self.by_series.get((bar['tf'], bar['t']), ()):
                stream.offer(bar)

    def _drop(self, count):
        self.dropped += count
        if self.dropped == count or self.dropped % 1000 < count:
            log.warning(json.dumps({'event': 'live_message_dropped', 'dropped': self.dropped}))

    # ---- reads ------------------------------------------------------------------------------------------------------
    async def read_worker(self, force=False):
        now = time.monotonic()
        if force or now - self._worker_read >= WORKER_EVERY_SECONDS:
            self._worker_read = now
            try:
                self.worker = worker_of(await self._client().hgetall(HEARTBEAT_KEY))
            except Exception as e:                       # noqa: BLE001 - the subscriber's own read decides the state
                self.worker = None
                log.warning(json.dumps({'event': 'live_worker_read_failed', 'error': type(e).__name__}))
        return self.worker

    async def snapshot(self, tf, tickers, since):
        """The bars Redis holds for the tickers from `since` on, newest SNAPSHOT_BARS a ticker, and each ticker's feed
        delay (the newest bar's feed_delay_s). Two round trips, without MULTI (the read-only user has no MULTI)."""
        client = self._client()
        generation = self.generation
        async with client.pipeline(transaction=False) as pipe:
            for ticker in tickers:
                pipe.zrevrangebyscore(index_key(tf, ticker), '+inf', since, start=0, num=SNAPSHOT_BARS)
            opens = await pipe.execute()
        wanted = [(ticker, int(float(b))) for ticker, members in zip(tickers, opens) for b in members]
        rows = []
        if wanted:
            async with client.pipeline(transaction=False) as pipe:
                for ticker, b in wanted:
                    pipe.hgetall(bar_key(tf, ticker, b))
                rows = await pipe.execute()
        bars, delay = [], {ticker: None for ticker in tickers}
        newest = {}
        for (ticker, b), fields in zip(wanted, rows):
            bar = bar_of_hash(tf, ticker, b, fields)
            if bar is None:
                continue
            bars.append(bar)
            if b > newest.get(ticker, -1):
                newest[ticker] = b
                try:
                    delay[ticker] = int(fields['feed_delay_s'])
                except (KeyError, TypeError, ValueError):
                    delay[ticker] = None
        bars.sort(key=lambda bar: (bar['t'], bar['b']))
        return {'tf': tf, 'since': since, 'bars': bars, 'delay_s': delay, 'worker': await self.read_worker(force=True),
                'live': self.connected, 'generation': generation}

    # ---- the subscriber ---------------------------------------------------------------------------------------------
    async def run(self):
        backoff = BACKOFF_START_SECONDS
        while True:
            pubsub = None
            started = time.monotonic()
            try:
                pubsub = self._client().pubsub(ignore_subscribe_messages=True)
                await pubsub.subscribe(CHANNEL)
                self.generation += 1
                self.connected = True
                log.info(json.dumps({'event': 'live_subscribed', 'generation': self.generation}))
                self._wake_all()
                while True:
                    await self.read_worker()
                    message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                    if message is not None and message.get('type') == 'message':
                        self.dispatch(message.get('data'))
            except asyncio.CancelledError:
                raise
            except Exception as e:                       # noqa: BLE001 - logged by its class; made anew after a wait
                if time.monotonic() - started >= 60:
                    backoff = BACKOFF_START_SECONDS
                log.warning(json.dumps({'event': 'live_subscriber_failed', 'error': type(e).__name__,
                                        'retry_in_s': backoff}))
            finally:
                self.connected = False
                if pubsub is not None:
                    try:
                        await pubsub.aclose()
                    except Exception:                    # noqa: BLE001 - a broken connection is dropped anyway
                        pass
                self._wake_all()
            await asyncio.sleep(backoff)
            backoff = min(BACKOFF_MAX_SECONDS, backoff * 2)

    async def aclose(self):
        if self.client is not None:
            try:
                await self.client.aclose()
            except Exception:                            # noqa: BLE001 - shutting down
                pass
            self.client = None

    # ---- one page's stream ------------------------------------------------------------------------------------------
    async def events(self, owner, tf, tickers, since, still_allowed, seconds=None):
        """The text of one stream (module docstring). still_allowed: an async callable, True while the session holds
        the feature; read every RECHECK_SECONDS."""
        stream = Stream(owner, tf, tickers, since)
        self.register(stream)                            # before the snapshot: nothing published meanwhile is lost
        try:
            yield f'retry: {RETRY_MS}\n\n'
            began = checked = time.monotonic()
            deadline = began + (STREAM_SECONDS if seconds is None else seconds)
            sent = None
            while True:
                stream.wake.clear()
                if sent != self.generation and self.connected:
                    try:
                        snap = await self.snapshot(tf, stream.tickers, since)
                    except Exception as e:               # noqa: BLE001 - the page connects again later
                        log.warning(json.dumps({'event': 'live_snapshot_failed', 'error': type(e).__name__}))
                        yield sse('end', {'reason': 'unavailable'})
                        return
                    sent = snap['generation']
                    stream.drop_seen(snap['bars'])
                    yield sse('snapshot', snap)
                bars = stream.take()
                if bars:
                    yield sse('bars', bars, event_id=bars[-1]['seq'])
                now = time.monotonic()
                if now >= deadline:
                    yield sse('end', {'reason': 'renew'})
                    return
                if now - checked >= RECHECK_SECONDS:  # read at run time (a test shortens it)
                    checked = now
                    if not await still_allowed():
                        yield sse('end', {'reason': 'signed_out'})
                        return
                if stream.pending:
                    continue
                try:
                    await asyncio.wait_for(stream.wake.wait(), timeout=max(0.01, min(PING_SECONDS, deadline - now)))
                except asyncio.TimeoutError:
                    if time.monotonic() < deadline:
                        yield sse('ping', {'worker': self.worker, 'live': self.connected})
        finally:
            self.unregister(stream)


def tickers_of(raw):
    """The comma list of the request: each a ticker of terminal-api's rule, in order, without repeats; else 422."""
    names = []
    for part in (raw or '').split(','):
        name = part.strip()
        if not terminal_access.TICKER.fullmatch(name):
            raise terminal_access.invalid('tickers')
        if name not in names:
            names.append(name)
    if not 1 <= len(names) <= MAX_TICKERS:
        raise terminal_access.invalid('tickers')
    return names


def routes(app, auth, hub):
    """GET /api/v1/live/bars?tf=15m&tickers=BBCA,IHSG&since=<bar open, Unix seconds>.

    The approved plan (EXEC-IDX-REDIS-PILOT 1.4): the capability terminal.dataset:live, at the lab stage. Lab: the beta
    only, so the live site answers 404 before the session is read (as principal.not_on_this_site for a beta-only tab);
    catalog/releases.json has no kind for a dataset, so this stage is held here until the live release (tahap 2). On the
    beta (EDGE_MULTIUSER off) the owner's '*' holds it; with accounts a plan holds it by its terminal.dataset value (an id
    list naming live, or {"all": true}, as a lab item). The plan's own rules are then checked as for the Terminal's data
    (terminal_access: each ticker, and the dataset of the timeframe: price for D, intraday below). Visitors without an
    account are not served (D-3 open). With EDGE_LIVE_REDIS_URL unset the route answers 404."""
    gate = auth.need(CAPABILITY)
    lab = [Depends(not_on_this_site)] if auth.settings.site == LIVE else []

    async def still_allowed(p):
        try:
            found = await auth.resolve(p.token)
        except Exception:                                # noqa: BLE001 - fail closed: the stream ends
            return False
        return found is not None and found.owner_key == p.owner_key and found.can(CAPABILITY)

    @app.get('/api/v1/live/bars', dependencies=lab)
    async def live_bars(tf: str = '', tickers: str = '', since: int = 0, p: Principal = Depends(gate)):
        if hub is None:
            raise Refusal(404, 'NOT_FOUND')
        if tf not in TIMEFRAMES:
            raise terminal_access.invalid('tf')
        if not 0 <= since <= MAX_SINCE:
            raise terminal_access.invalid('since')
        names = tickers_of(tickers)
        if not terminal_access.admin(p):                 # as terminal_access.check: '*' holds every ticker and dataset
            caps = terminal_access.capabilities(p)
            terminal_access._dataset(p, caps, DATASET_OF[tf])
            for name in names:
                terminal_access._ticker(p, caps, name)
        if hub.open_for(p.owner_key) >= MAX_STREAMS_PER_OWNER:
            raise Refusal(429, 'LIVE_STREAMS_LIMIT', {'limit': MAX_STREAMS_PER_OWNER, 'retry_after_s': LIMIT_RETRY_SECONDS},
                          {'Retry-After': str(LIMIT_RETRY_SECONDS)})
        if not hub.connected:
            raise Refusal(503, 'LIVE_UNAVAILABLE')
        return StreamingResponse(hub.events(p.owner_key, tf, names, since, lambda: still_allowed(p)),
                                 media_type='text/event-stream',
                                 headers={'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no',
                                          'Content-Encoding': 'identity'})
