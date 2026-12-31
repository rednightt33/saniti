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
- `event: snapshot`, data {tf, since, bars, delay_s: {ticker: seconds or null},
  at_ms: {ticker: when the feed gave its newest bar, or null}, worker, live, generation}: the bars Redis
  holds for the tickers from `since` on (at most SNAPSHOT_BARS a ticker, the newest);
- `event: bars`, data [bar, ...], `id` the newest seq sent;
- `event: ping`, data {worker, live}, after PING_SECONDS without bars;
- `event: end`, data {reason}: `renew` after STREAM_SECONDS (the page connects again and gets a snapshot), `signed_out`
  when the session no longer holds the feature, `unavailable` when Redis cannot be read.
EXEC-CRYPTO-PAGES T3 (the user 2026-12-25: "Kita fokus ke display harga live crypto di terminal"): the instruments of the asset
door (a code CLASS:CODE) are read the same way from a Redis of their own, Redis-Assets, which asset-redis-worker writes
(Settings.asset_redis_url, its own read-only user; AssetHub). One request may name both kinds: a coin added to a stock's
chart, and a stock added to a coin's. The first ticker is the chart's own: its source decides the timeframes, whether there
is a stream at all, and the status the page shows; a ticker of the other source is served when that source is there and
has the timeframe, and has no bars otherwise. An asset is served only to a principal holding terminal.dataset:assets.

`&for=tabs` (UD715, the user 2026-12-26): the daily bars of the tickers in EDGE's tabs that are not the one shown, one stream a
window (shared/strip-live.ts); counted apart from the charts' streams, by the same number. `&for=board`: the 5-minute bars of every ticker of the
Strategy Monitor's Indicators tab, one stream (BOARD).

A bar is {tf, t, b, o, h, l, c, v, st, seq, p, e} as the worker publishes it (v null for an index without volume; st live
or closed; p the bar's link and e its end on the exchange's clock, each null when not known). The page keeps each bar's highest seq and takes from Redis only the bars newer than the newest stored bar of the
ticker (the hand-off rule: storage wins).
"""
import asyncio
import json
import logging
import math
import time
from datetime import date

from fastapi import Depends, Query
from fastapi.responses import JSONResponse, StreamingResponse

from . import terminal_access
from .errors import Refusal
from .principal import Principal

CAPABILITY = 'terminal.dataset:live'   # the approved plan's capability (EXEC-IDX-REDIS-PILOT 1.4)
# EXEC-SYNC-15DES SY1b (the user 2026-12-15: "Ok A saja."; ACCESS_MATRIX.md section 1): today's daily candle of a
# ticker updated once an hour, more than 10 minutes behind the exchange (BEI: data 10 minutes old or less counts as
# real-time, for signed-in users only), for a principal without the live prices (a visitor). Its own data set id, so
# which plan gets it, and its stage, are data (catalog/releases.json, the plans' terminal.dataset).
HOURLY_CAPABILITY = 'terminal.dataset:live_hourly'
HOURLY_STEP_SECONDS = 3600
# the candle holds the 5m bars that ended by the last whole hour at least HOURLY_LAG_SECONDS ago: the feed itself is
# about 10 minutes behind (feed_delay_s), so a bar ending at the hour is in Redis well before the hour + 20 minutes,
# and what is shown is 20 to 80 minutes old
HOURLY_LAG_SECONDS = 20 * 60
HOURLY_BAR_TF = '5m'
HOURLY_BARS_A_DAY = 120          # 5m bars of one session day (about 75 today), read at most
ASSETS_CAPABILITY = f'{terminal_access.DATASET}:{terminal_access.ASSETS}'
CHANNEL = 'idx:live'
HEARTBEAT_KEY = 'idx:worker:heartbeat'
TIMEFRAMES = ('5m', '15m', '1h', '4h', 'D')
# the timeframe's dataset in the plan's terminal.dataset values (terminal_access.DATASET_IDS)
DATASET_OF = {'5m': 'intraday', '15m': 'intraday', '30m': 'intraday', '1h': 'intraday', '4h': 'intraday', 'D': 'price'}
MAX_TICKERS = 8              # the chart's ticker and its compare lines
MAX_SINCE = 10 ** 10
MAX_STREAMS_PER_OWNER = 6    # a few browser tabs; each stream is one held connection: the default without a plan row
# EXEC-SYNC-15DES SY15 (the user 2026-12-16: "Opsi A"): the number is the plan's terminal.live_streams (migration
# 20261216_051, 6 on every plan of accounts), so the load test's one account takes an audited override; STREAMS_CEILING is
# the guarantee no plan or override raises (one process's held connections, CONTRACT.md section 3)
LIVE_STREAMS = 'terminal.live_streams'
STREAMS_CEILING = 1000


# UD715 (the user 2026-12-26: "harga di tab ... ini pasti tentu akan kita buat sama"): what a stream is for. The strip of EDGE's
# tabs holds one of its own for the prices of the tabs behind the one shown (shared/strip-live.ts, daily bars only); counted apart,
# so it never takes the place of a chart of the multi-chart, by the same number (one a window)
CHART, TABS = 'chart', 'tabs'
# EXEC-INDICATOR-BOARD (the user 2026-12-29, "Mulai tahap 0 dan 1", to two small changes of the live routes): the table of the Strategy Monitor's
# Indicators tab reads all of its tickers by one stream of their 5-minute bars, from which the page makes the longer ones, and by one request of
# their contracts. As many tickers as a list has at most (app/watchlist.py PER_LIST); its streams are counted apart, by the same number
BOARD, BOARD_TF = 'board', '5m'


def streams_allowed(p):
    """The streams this principal may hold at once: its plan's terminal.live_streams (an override's included), at most
    STREAMS_CEILING; MAX_STREAMS_PER_OWNER without a row (the beta's owner '*', a plan from before 20261216_051)."""
    value = p.limit(LIVE_STREAMS, MAX_STREAMS_PER_OWNER)
    if not isinstance(value, int) or isinstance(value, bool) or value < 0:
        return MAX_STREAMS_PER_OWNER
    return min(value, STREAMS_CEILING)
STREAM_SECONDS = 600         # a held connection ends and is made again (a snapshot each time)
LIMIT_RETRY_SECONDS = 30     # LIVE_STREAMS_LIMIT's Retry-After: a closed tab frees its stream at once (CONTRACT.md section 3)
PING_SECONDS = 15
RECHECK_SECONDS = 60         # the session is read again this often, never on every bar
WORKER_EVERY_SECONDS = 10    # the worker's heartbeat is read once for every stream
MARKET = 'IHSG'              # the index of the whole exchange, as the worker names it
SNAPSHOT_BARS = 400          # a ticker's newest bars in a snapshot (2 days of 5m bars are about 200)
# Redis-Assets (apps/asset-redis-worker/worker.py): the page's timeframe -> the worker's name of it and its length. A market
# that never closes has 288 5m bars a day and the worker keeps three days and an hour of them: all of them go out, since
# the bars must join the stored prices, which may end anywhere in those days (data/liveFeed.ts joinPart)
ASSET_TIMEFRAMES = {'5m': ('5m', 300), '15m': ('15m', 900), '30m': ('30m', 1800), '1h': ('1h', 3600), '4h': ('4h', 14400),
                    'D': ('1D', 86400)}
ASSET_TF_OF = {name: tf for tf, (name, _) in ASSET_TIMEFRAMES.items()}
ASSET_SNAPSHOT_BARS = 1000
ASSET_CHANNEL, ASSET_HEARTBEAT, ASSET_DELAY = 'asset:live', 'asset:worker:heartbeat', 'asset:delay'
# EXEC-ASSET-DERIVATIVES (the user 2026-12-27, "Ok" to building the indicators): a coin's perpetual contract, live (GET
# /api/v1/live/derivatives), from the hashes apps/asset-derivative-feed writes to Redis-Assets: 5-minute candles of today and
# the five days before, the running one included. The rows have the columns of the published files (apps/asset-publisher/
# derivatives.py) but their last, the top traders', which Binance gives a day later, so the page lays them over the file. The page asks again every DERIVATIVES_POLL_SECONDS while an
# indicator that reads them is on its chart and seen; `since` keeps an answer to the last few candles. A holder of one of the
# indicators is served (lab: the beta's owner; nobody on the live site)
DERIVATIVES_ITEMS = tuple(f'terminal.indicator:DV{n:02}' for n in range(1, 22))        # every id of app/lab/deriv/registry.json (tests/test_live_assets.py); not listed: lab
DERIVATIVES_COLUMNS = ('t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv')    # tp: never live
DERIVATIVES_POLL_SECONDS = 10
DERIVATIVES_DAY, DERIVATIVES_STEP, DERIVATIVES_DAYS = 86400, 300, 6      # the length of a candle; the most days the service keeps, today included
DERIVATIVES_HEARTBEAT = 'asset:derivatives:heartbeat'
# EXEC-TERMINAL-ALERTS A7 (UD327 A, UD334 B): a list's quotes (GET /api/v1/live/quotes): a ticker's newest daily bar and the
# one it links to, read from Redis at most once per QUOTE_SECONDS in a process whatever the number of pages asking; the
# page asks again every QUOTE_POLL_SECONDS while it is seen (apps/edge-bff/shared/live-quote.ts). At most the hard limit
# of a watchlist (app/watchlist.py PER_LIST), so a whole list is one request.
QUOTE_SECONDS = 5
QUOTE_MEMO_MAX = 5000        # tickers memoised at most (the market has about 950); past it the memo starts again
WIB_OFFSET_S = 7 * 3600      # a bar's day on the exchange's clock (WIB, UTC+7, no daylight saving)
RETRY_MS = 2000
BACKOFF_START_SECONDS = 1
BACKOFF_MAX_SECONDS = 30
WORKER_FIELDS = ('ts_ms', 'last_frame_ms', 'sockets_open', 'sockets_planned')
ASSET_QUIET_MS = 90_000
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


def asset_key(tf, ticker):
    return f'asset:bars:{ASSET_TIMEFRAMES[tf][0]}:{ticker}'


def bar_of_row(tf, ticker, bar_open_s, text):
    """A bar from its row in Redis-Assets, [open, high, low, close, volume, closed, seq, the open before it], in the shape of
    the message; None for anything else."""
    try:
        o, h, l, c, v, closed, seq, before = json.loads(text)
        b = int(bar_open_s)
        return {'tf': tf, 't': ticker, 'b': b, 'o': _finite(o), 'h': _finite(h), 'l': _finite(l), 'c': _finite(c),
                'v': None if v is None else _finite(v), 'st': 'closed' if closed else 'live', 'seq': int(seq),
                'p': link(before), 'e': b + ASSET_TIMEFRAMES[tf][1]}
    except (TypeError, ValueError):
        return None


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


def wib_day(seconds):
    """The day (YYYY-MM-DD) a bar that opens at `seconds` (Unix) belongs to on the exchange's clock."""
    return time.strftime('%Y-%m-%d', time.gmtime(int(seconds) + WIB_OFFSET_S))


def _int_or_none(value):
    try:
        number = int(float(value))
    except (TypeError, ValueError):
        return None
    return number if number >= 0 else None


def quote_of(ticker, newest, older):
    """A ticker's quote from its newest daily bar (b, fields) and the bar before it in Redis (b, fields) or None:
    {t, day, c, st, prev_day, prev_c, at_ms, delay_s}. prev_day is the day of the bar the newest one links to (its p);
    prev_c that bar's close only when Redis still holds that very bar (Redis keeps two days, so after a weekend it may be
    gone: the page then takes the published close when its date is prev_day, shared/live-quote.ts). None when the newest
    bar is not a whole bar (bar_of_hash)."""
    b, fields = newest
    bar = bar_of_hash('D', ticker, b, fields)
    if bar is None:
        return None
    prev_b, prev_c = bar['p'], None
    if older is not None and prev_b is not None and older[0] == prev_b:
        before = bar_of_hash('D', ticker, older[0], older[1])
        prev_c = before['c'] if before else None
    return {'t': ticker, 'day': wib_day(b), 'c': bar['c'], 'st': bar['st'],
            'prev_day': wib_day(prev_b) if prev_b is not None else None, 'prev_c': prev_c,
            'at_ms': _int_or_none(fields.get('received_at_ms')), 'delay_s': _int_or_none(fields.get('feed_delay_s'))}


def bar_of_message(item, timeframes=None):
    """A bar of the worker's message, checked: None for anything else (a stream never forwards an unknown shape).
    `timeframes`: the worker's names of them and the page's (IDX: the same names)."""
    if not isinstance(item, dict):
        return None
    tf, ticker, b, seq = item.get('tf'), item.get('t'), item.get('b'), item.get('seq')
    if timeframes is not None:
        tf = timeframes.get(tf) if isinstance(tf, str) else None
    if tf not in (TIMEFRAMES if timeframes is None else ASSET_TIMEFRAMES) or not isinstance(ticker, str) or not all(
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


def worker_of(fields, names=WORKER_FIELDS):
    """The worker's heartbeat as the page may see it (counts and times only), or None when there is none."""
    if not fields:
        return None
    out = {}
    for name in names:
        try:
            out[name] = int(float(fields[name]))
        except (KeyError, TypeError, ValueError):
            out[name] = None
    return out


def sse(event, data, event_id=None):
    head = f'id: {event_id}\n' if event_id is not None else ''
    return f'{head}event: {event}\ndata: {json.dumps(data, separators=(",", ":"), ensure_ascii=False)}\n\n'


def wall_clock():
    """The time of day the hourly cut is taken from (a function, so a test sets the hour)."""
    return time.time()


def hourly_cutoff(now_s):
    """The last whole hour at least HOURLY_LAG_SECONDS before now (Unix seconds; WIB is UTC+7, so an hour of the one is
    an hour of the other)."""
    return (int(now_s) - HOURLY_LAG_SECONDS) // HOURLY_STEP_SECONDS * HOURLY_STEP_SECONDS


def hourly_candle(ticker, day_open_s, day_fields, parts, cut):
    """The day's candle from its 5m bars that ended by `cut` (parts, in time order), the open from the day's own bar
    (the session's opening price) when it has one; None without a part. seq is the cut, so a later hour is newer."""
    day = bar_of_hash('D', ticker, day_open_s, day_fields)
    end = day['e'] if day else None
    # the day's own bars only (from its open to its end on the exchange's clock), ended by the cut
    parts = [x for x in parts if x['b'] >= day_open_s and (end is None or x['b'] < end) and x['b'] + 300 <= cut]
    if not parts:
        return None
    volumes = [x['v'] for x in parts if x['v'] is not None]
    return {'tf': 'D', 't': ticker, 'b': day_open_s, 'o': day['o'] if day else parts[0]['o'],
            'h': max(x['h'] for x in parts), 'l': min(x['l'] for x in parts), 'c': parts[-1]['c'],
            'v': sum(volumes) if volumes else None, 'st': 'live', 'seq': cut,
            'p': day['p'] if day else None, 'e': day['e'] if day else None}


class Stream:
    """One page's stream: the series it asked for and the newest change of each bar not sent yet."""

    def __init__(self, owner, tf, tickers, since, use=CHART):
        self.owner, self.tf, self.tickers, self.since, self.use = owner, tf, tuple(tickers), since, use
        self.pending = {}
        self.stale = set()                               # tickers whose bars are to be read from the keys again
        self.wake = asyncio.Event()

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
    """The process's one subscriber and its streams (module docstring): the IDX's. AssetHub is the asset door's."""
    channel, heartbeat, timeframes, worker_fields = CHANNEL, HEARTBEAT_KEY, TIMEFRAMES, WORKER_FIELDS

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
    def register(self, stream, tickers=None):
        """The stream, for its tickers of this hub (all of them without `tickers`)."""
        self.streams.add(stream)
        for ticker in stream.tickers if tickers is None else tickers:
            self.by_series.setdefault((stream.tf, ticker), set()).add(stream)

    def unregister(self, stream):
        self.streams.discard(stream)
        for key in [(stream.tf, ticker) for ticker in stream.tickers]:
            held = self.by_series.get(key)
            if held is not None:
                held.discard(stream)
                if not held:
                    del self.by_series[key]

    def _wake_all(self):
        for stream in self.streams:
            stream.wake.set()

    def dispatch(self, data):
        """One message of the channel (a JSON list of bars) to the streams that asked for its series."""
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
            self.take(item)

    def take(self, item):
        """One item of a message."""
        self.hand(bar_of_message(item))

    def hand(self, bar):
        if bar is None:
            self._drop(1)
            return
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
                self.worker = worker_of(await self._client().hgetall(self.heartbeat), self.worker_fields)
            except Exception as e:                       # noqa: BLE001 - the subscriber's own read decides the state
                self.worker = None
                log.warning(json.dumps({'event': 'live_worker_read_failed', 'error': type(e).__name__}))
        return self.worker

    async def written(self):
        """How many changes of a bar the worker has written since it started (its heartbeat's `changes`), None while it writes
        no heartbeat (it is gone). Raises when Redis cannot be read. For the alerts' watch (app/alert_health.py `look`)."""
        count = (await self._client().hgetall(self.heartbeat)).get('changes')
        return None if count is None else int(count)

    async def market_day(self):
        """The last day the market traded (a date): the day of the newest daily bar of the index, which has one for every day the exchange was open
        and none for a holiday. None while Redis holds none. Raises when Redis cannot be read. For the Screener's watch (app/table_health.py)."""
        opens = await self._client().zrevrangebyscore(index_key('D', MARKET), '+inf', '-inf', start=0, num=1)
        return date.fromisoformat(wib_day(int(float(opens[0])))) if opens else None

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
        bars, delay, at = [], {ticker: None for ticker in tickers}, {ticker: None for ticker in tickers}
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
                at[ticker] = _int_or_none(fields.get('received_at_ms'))
        bars.sort(key=lambda bar: (bar['t'], bar['b']))
        return {'tf': tf, 'since': since, 'bars': bars, 'delay_s': delay, 'at_ms': at, 'worker': await self.read_worker(force=True),
                'live': self.connected, 'generation': generation}

    async def hourly(self, tickers, now_s):
        """Today's daily candle of each ticker as it stood at hourly_cutoff(now_s), built from the 5m bars that ended by
        then (open from the day's own bar, the open of the session; high, low, close and volume from the 5m bars), or no
        bar for a ticker without a day bar or a 5m bar before the cut (before the session, a holiday). Memoised per
        (ticker, cut) in the process, so one cut costs one read of Redis whatever the number of visitors."""
        cut = hourly_cutoff(now_s)
        memo = getattr(self, '_hourly', None)
        if memo is None or memo.get('cut') != cut:
            memo = self._hourly = {'cut': cut, 'bars': {}}
        missing = [t for t in tickers if t not in memo['bars']]
        if missing:
            client = self._client()
            async with client.pipeline(transaction=False) as pipe:
                for ticker in missing:
                    pipe.zrevrangebyscore(index_key('D', ticker), cut, '-inf', start=0, num=1)
                days = await pipe.execute()
            day_of = {t: int(float(d[0])) for t, d in zip(missing, days) if d}
            async with client.pipeline(transaction=False) as pipe:
                for ticker in day_of:
                    pipe.hgetall(bar_key('D', ticker, day_of[ticker]))
                    pipe.zrevrangebyscore(index_key(HOURLY_BAR_TF, ticker), cut - 300, day_of[ticker], start=0,
                                          num=HOURLY_BARS_A_DAY)
                found = await pipe.execute()
            opens = {t: (found[2 * k], [int(float(b)) for b in found[2 * k + 1]]) for k, t in enumerate(day_of)}
            rows = {}
            wanted = [(t, b) for t, (_, bs) in opens.items() for b in bs]
            if wanted:
                async with client.pipeline(transaction=False) as pipe:
                    for ticker, b in wanted:
                        pipe.hgetall(bar_key(HOURLY_BAR_TF, ticker, b))
                    for (ticker, b), fields in zip(wanted, await pipe.execute()):
                        rows[(ticker, b)] = fields
            for ticker in missing:
                if ticker not in opens:
                    memo['bars'][ticker] = None
                    continue
                day_fields, bs = opens[ticker]
                parts = [bar_of_hash(HOURLY_BAR_TF, ticker, b, rows.get((ticker, b))) for b in sorted(bs)]
                memo['bars'][ticker] = hourly_candle(ticker, day_of[ticker], day_fields, [x for x in parts if x], cut)
        bars = [memo['bars'][t] for t in tickers if memo['bars'].get(t)]
        return {'tf': 'D', 'as_of': cut, 'next_at': cut + HOURLY_STEP_SECONDS + HOURLY_LAG_SECONDS, 'bars': bars}

    async def quotes(self, tickers, now=None):
        """The quote of each ticker (quote_of), in the order asked, the tickers without a daily bar left out. A ticker
        is read from Redis at most once per QUOTE_SECONDS (two round trips for the ones due, without MULTI)."""
        now = time.monotonic() if now is None else now
        memo = getattr(self, '_quotes', None)
        if memo is None or len(memo) > QUOTE_MEMO_MAX:
            memo = self._quotes = {}
        due = [t for t in tickers if t not in memo or now - memo[t][0] >= QUOTE_SECONDS]
        if due:
            client = self._client()
            async with client.pipeline(transaction=False) as pipe:
                for ticker in due:
                    pipe.zrevrangebyscore(index_key('D', ticker), '+inf', '-inf', start=0, num=2)
                opens = await pipe.execute()
            wanted = [(t, [int(float(b)) for b in members]) for t, members in zip(due, opens)]
            keys = [(t, b) for t, bs in wanted for b in bs]
            rows = {}
            if keys:
                async with client.pipeline(transaction=False) as pipe:
                    for ticker, b in keys:
                        pipe.hgetall(bar_key('D', ticker, b))
                    rows = dict(zip(keys, await pipe.execute()))
            for ticker, bs in wanted:
                found = [(b, rows.get((ticker, b))) for b in bs]
                memo[ticker] = (now, quote_of(ticker, found[0], found[1] if len(found) > 1 else None) if found else None)
        return [memo[t][1] for t in tickers if memo.get(t) and memo[t][1]]

    # ---- the subscriber ---------------------------------------------------------------------------------------------
    async def run(self):
        backoff = BACKOFF_START_SECONDS
        while True:
            pubsub = None
            started = time.monotonic()
            try:
                pubsub = self._client().pubsub(ignore_subscribe_messages=True)
                await pubsub.subscribe(self.channel)
                self.generation += 1
                self.connected = True
                log.info(json.dumps({'event': 'live_subscribed', 'channel': self.channel, 'generation': self.generation}))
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
                log.warning(json.dumps({'event': 'live_subscriber_failed', 'channel': self.channel,
                                        'error': type(e).__name__, 'retry_in_s': backoff}))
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
    def events(self, owner, tf, tickers, since, still_allowed, seconds=None, use=CHART):
        """The text of a stream whose tickers are all this hub's (events)."""
        return events([(self, tuple(tickers))], owner, tf, tickers, since, still_allowed, seconds, use)


class AssetHub(LiveHub):
    """The asset door's subscriber (Redis-Assets, apps/asset-redis-worker): its bars are rows of one hash per ticker and
    timeframe, and beside the bars it says `reload`: a ticker's hashes were written anew."""
    channel, heartbeat, timeframes, worker_fields = ASSET_CHANNEL, ASSET_HEARTBEAT, tuple(ASSET_TIMEFRAMES), (*WORKER_FIELDS, 'last_write_ms')

    async def read_worker(self, force=False):
        """A worker that lives and hears nothing gives no live prices: coins trade every second, so with no socket open, or nothing written
        for a minute and a half, the page says "paused" and not "Live" (ERRORS M1523)."""
        worker = await super().read_worker(force)
        if worker and (worker.get('sockets_open') == 0 or (worker.get('last_write_ms') and time.time() * 1000 - worker['last_write_ms'] > ASSET_QUIET_MS)):
            self.worker = worker = None
        return worker

    def take(self, item):
        if not (isinstance(item, dict) and item.get('reload')):
            self.hand(bar_of_message(item, ASSET_TF_OF))
            return
        for tf in ASSET_TIMEFRAMES:
            for stream in self.by_series.get((tf, item.get('t')), ()):
                stream.stale.add(item['t'])
                stream.wake.set()

    async def snapshot(self, tf, tickers, since):
        """As LiveHub.snapshot, in one round trip. A bar's seq is the microsecond the worker wrote it, so the newest one's
        says when the feed gave it; a ticker's delay is TradingView's own word for its pair (0: real time)."""
        client, generation = self._client(), self.generation
        async with client.pipeline(transaction=False) as pipe:
            for ticker in tickers:
                pipe.hgetall(asset_key(tf, ticker))
            pipe.hgetall(ASSET_DELAY)
            *rows, delays = await pipe.execute()
        bars, delay, at = [], {}, {}
        for ticker, fields in zip(tickers, rows):
            found = [bar_of_row(tf, ticker, b, text) for b, text in fields.items()]
            found = sorted((x for x in found if x and x['b'] >= since), key=lambda x: x['b'])[-ASSET_SNAPSHOT_BARS:]
            bars += found
            at[ticker] = max((x['seq'] for x in found), default=0) // 1000 or None
            delay[ticker] = _int_or_none(delays.get(ticker)) if found else None
        bars.sort(key=lambda bar: (bar['t'], bar['b']))
        return {'tf': tf, 'since': since, 'bars': bars, 'delay_s': delay, 'at_ms': at, 'worker': await self.read_worker(force=True),
                'live': self.connected, 'generation': generation}


    async def derivatives(self, tickers, since, now):
        """Each contract's 5-minute candles from `since` on, one round trip for all -> ({ticker: its rows and settled funding}, when the feed last heard)."""
        start = max(since, (now // DERIVATIVES_DAY - DERIVATIVES_DAYS + 1) * DERIVATIVES_DAY)
        opens = [str(t) for t in range(start - start % DERIVATIVES_STEP, now + 1, DERIVATIVES_STEP)]
        async with self._client().pipeline(transaction=False) as pipe:
            pipe.hgetall(DERIVATIVES_HEARTBEAT)
            for ticker in tickers:
                pipe.hgetall(f'asset:funding:{ticker}')
                for market in ('derivatives', 'spot_taker') if opens else ():
                    pipe.hmget(f'asset:{market}:5m:{ticker}', opens)
            beat, *found = await pipe.execute()
        each, out = 3 if opens else 1, {}
        for i, ticker in enumerate(tickers):
            settled, futures, spot = (*found[i * each:(i + 1) * each], (), ())[:3]
            rows = [derivatives_row(int(t), f, s) for t, f, s in zip(opens, futures, spot) if f or s]
            settled = sorted((int(t), float(rate)) for t, rate in settled.items())
            # `paid` is the settled funding, as the published files name it; written as a keyword, for no plan key stands in this app as text
            # (tests/test_plan_catalog.py)
            out[ticker] = dict(rows=[x for x in rows if x], paid={'t': [t for t, _ in settled], 'rate': [rate for _, rate in settled]})
            if len(tickers) > 1:
                await asyncio.sleep(0)                   # days of rows of many coins: the other requests go on between two of them
        return out, _int_or_none(beat.get('at'))


def derivatives_row(t, futures, spot):
    """One candle in DERIVATIVES_COLUMNS from the two rows apps/asset-derivative-feed keeps (its futures_fields and spot_fields); None
    when they cannot be read."""
    def net(bought, traded):
        return None if bought is None or traded is None else 2 * bought - traded
    try:
        f = json.loads(futures) if futures else [None] * 18
        s = json.loads(spot) if spot else [None] * 6
        return [t, f[3], net(f[7], f[4]), net(f[8], f[5]), net(s[3], s[0]), net(s[4], s[1]), f[9], f[11], f[12], f[13], f[14], None, f[5], s[1]]
    except (ValueError, TypeError, IndexError):
        return None


async def events(parts, owner, tf, tickers, since, still_allowed, seconds=None, use=CHART):
    """The text of one stream (module docstring). parts: [(hub, its tickers)], the chart's own source first: the status is
    that one's. A source that is away has no bars and joins when it is back (its generation rises). still_allowed: an
    async callable, True while the session holds the feature; read every RECHECK_SECONDS."""
    stream, own = Stream(owner, tf, tickers, since, use), parts[0][0]
    for hub, names in parts:                             # before the snapshot: nothing published meanwhile is lost
        hub.register(stream, names)
    try:
        yield f'retry: {RETRY_MS}\n\n'
        began = checked = time.monotonic()
        deadline = began + (STREAM_SECONDS if seconds is None else seconds)
        sent = {}
        while True:
            stream.wake.clear()
            due = [(hub, names) for hub, names in parts
                   if hub.connected and (sent.get(hub) != hub.generation or stream.stale.intersection(names))]
            if due:
                stream.stale = set()
                try:
                    snaps = [await hub.snapshot(tf, names, since) for hub, names in due]
                except Exception as e:                   # noqa: BLE001 - the page connects again later
                    log.warning(json.dumps({'event': 'live_snapshot_failed', 'error': type(e).__name__}))
                    yield sse('end', {'reason': 'unavailable'})
                    return
                sent.update((hub, snap['generation']) for (hub, _), snap in zip(due, snaps))
                snap = snaps[0]
                if len(snaps) > 1:
                    snap = {**snap, 'bars': sorted((bar for one in snaps for bar in one['bars']), key=lambda bar: (bar['t'], bar['b'])),
                            'delay_s': {k: v for one in snaps for k, v in one['delay_s'].items()},
                            'at_ms': {k: v for one in snaps for k, v in one['at_ms'].items()}}
                elif due[0][0] is not own:               # the other source alone (it came back): the status stays the chart's
                    snap = {**snap, 'worker': await own.read_worker(), 'live': own.connected}
                stream.drop_seen(snap['bars'])
                yield sse('snapshot', snap)
            bars = stream.take()
            if bars:
                yield sse('bars', bars, event_id=bars[-1]['seq'])
            now = time.monotonic()
            if now >= deadline:
                yield sse('end', {'reason': 'renew'})
                return
            if now - checked >= RECHECK_SECONDS:         # read at run time (a test shortens it)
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
                    yield sse('ping', {'worker': own.worker, 'live': own.connected})
    finally:
        for hub, _ in parts:
            hub.unregister(stream)


def is_asset(name):
    return terminal_access.ASSET.fullmatch(name) is not None


def tickers_of(raw, most=MAX_TICKERS, assets=False):
    """The comma list of the request: each a ticker of terminal-api's rule (with `assets` also an instrument of the asset
    door, CLASS:CODE), in order, without repeats, 1 to `most` of them; else 422."""
    names = []
    for part in (raw or '').split(','):
        name = part.strip()
        if not (terminal_access.TICKER.fullmatch(name) or assets and is_asset(name)):
            raise terminal_access.invalid('tickers')
        if name not in names:
            names.append(name)
    if not 1 <= len(names) <= most:
        raise terminal_access.invalid('tickers')
    return names


def routes(app, auth, hub, asset_hub=None):
    """GET /api/v1/live/bars?tf=15m&tickers=BBCA,IHSG&since=<bar open, Unix seconds>.

    The approved plan (EXEC-IDX-REDIS-PILOT 1.4): the capability terminal.dataset:live. Its stage is data in
    catalog/releases.json (kind dataset, id live; UD215 answered "UD215 ok" 2026-12-16, option A), read by auth.need:
    at lab the live site answers 404 before the session is read (principal.beta_only, as for a beta-only tab); at
    preview only a grant naming it (the admin's '*') holds it, on both sites; released, every plan whose
    terminal.dataset value holds it (an id list naming live, or {"all": true}). On the beta (EDGE_MULTIUSER off) the
    owner's '*' holds it. The plan's own rules are then checked as for the Terminal's data
    (terminal_access: each ticker, and the dataset of the timeframe: price for D, intraday below). Visitors without an
    account are not served (D-3 open). With EDGE_LIVE_REDIS_URL unset the route answers 404.

    An instrument of the asset door (CLASS:CODE) also asks terminal.dataset:assets, for every principal, as the asset shelf
    does (terminal_access._assets; lab: nobody holds it on the live site). Its source is asset_hub; without
    EDGE_ASSET_REDIS_URL a chart of one answers 503 and a stock's chart goes on without it."""
    gate = auth.need(CAPABILITY)              # lab: 404 on the live site before the session (releases.json)

    async def still_allowed(p, assets=False):
        try:
            found = await auth.resolve(p.token)
        except Exception:                                # noqa: BLE001 - fail closed: the stream ends
            return False
        return found is not None and found.owner_key == p.owner_key and found.can(CAPABILITY) \
            and (not assets or found.can(ASSETS_CAPABILITY))

    hourly_gate = auth.need(HOURLY_CAPABILITY, guests=True)

    @app.get('/api/v1/live/hourly')
    async def live_hourly(tickers: str = '', p: Principal = Depends(hourly_gate)):
        """Today's daily candle as it stood at the last hour + HOURLY_LAG_SECONDS (hourly_cutoff), for a principal
        holding terminal.dataset:live_hourly (a visitor too: the guest plan's principal). One answer for everyone of a
        cut, so no stream: the page asks again at next_at. The ticker rule and the daily data set as for the Terminal."""
        if hub is None:
            raise Refusal(404, 'NOT_FOUND')
        names = tickers_of(tickers)
        if not terminal_access.admin(p):
            caps = terminal_access.capabilities(p)
            terminal_access._dataset(p, caps, 'price')
            for name in names:
                terminal_access._ticker(p, caps, name)
        now = int(wall_clock())
        try:
            body = await hub.hourly(names, now)
        except Exception as e:                           # noqa: BLE001 - Redis away: the page keeps the stored prices
            log.warning(json.dumps({'event': 'live_hourly_read_failed', 'error': type(e).__name__}))
            raise Refusal(503, 'LIVE_UNAVAILABLE') from None
        age = max(60, min(HOURLY_STEP_SECONDS, body['next_at'] - now))
        return JSONResponse(body, headers={'Cache-Control': f'private, max-age={age}'})

    from .watchlist import PER_LIST as quote_tickers   # a whole list in one request (its hard limit)

    @app.get('/api/v1/live/quotes')
    async def live_quotes(tickers: str = '', p: Principal = Depends(gate)):
        """EXEC-TERMINAL-ALERTS A7 (UD327 A, UD334 B): the quotes of a list (quote_of) for the Terminal's Watchlist panel
        and the Watchlist page, for the principal holding the live prices (the same gate as /api/v1/live/bars: the
        capability, its stage, the daily data set and each ticker). Without it the pages keep the published daily
        closes. One JSON answer, no stream: the page asks again every QUOTE_POLL_SECONDS while it is seen."""
        if hub is None:
            raise Refusal(404, 'NOT_FOUND')
        names = tickers_of(tickers, quote_tickers)
        if not terminal_access.admin(p):
            caps = terminal_access.capabilities(p)
            terminal_access._dataset(p, caps, DATASET_OF['D'])
            for name in names:
                terminal_access._ticker(p, caps, name)
        try:
            quotes = await hub.quotes(names)
        except Exception as e:                           # noqa: BLE001 - Redis away: the page keeps the daily closes
            log.warning(json.dumps({'event': 'live_quotes_read_failed', 'error': type(e).__name__}))
            raise Refusal(503, 'LIVE_UNAVAILABLE') from None
        return JSONResponse({'quotes': quotes, 'live': hub.connected, 'worker': hub.worker},
                            headers={'Cache-Control': f'private, max-age={QUOTE_SECONDS}'})

    @app.get('/api/v1/live/derivatives')
    async def live_derivatives(ticker: str = '', tickers: str = '', since: int = 0, p: Principal = Depends(gate)):
        """EXEC-ASSET-DERIVATIVES: one coin's perpetual contract, live (AssetHub.derivatives). `tickers` (EXEC-INDICATOR-BOARD): several coins in
        one answer, {columns, poll_s, at, coins: {ticker: {rows, paid}}}, in place of `ticker`."""
        if not any(p.can(item) for item in DERIVATIVES_ITEMS):
            raise p.refusal(DERIVATIVES_ITEMS[0])
        names = tickers_of(tickers, quote_tickers, assets=True) if tickers else [ticker]
        if tickers and ticker or not all(is_asset(name) for name in names):
            raise terminal_access.invalid('tickers' if tickers else 'ticker')
        if not 0 <= since <= MAX_SINCE:
            raise terminal_access.invalid('since')
        if not p.can(ASSETS_CAPABILITY):
            raise p.refusal(ASSETS_CAPABILITY)
        if not terminal_access.admin(p):
            caps = terminal_access.capabilities(p)
            terminal_access._dataset(p, caps, DATASET_OF['5m'])
            for name in names:
                terminal_access._ticker(p, caps, name)
        if asset_hub is None:
            raise Refusal(503, 'LIVE_UNAVAILABLE')
        try:
            coins, at = await asset_hub.derivatives(names, since, int(wall_clock()))
        except Exception as e:                           # noqa: BLE001 - Redis away: the page keeps what it has
            log.warning(json.dumps({'event': 'live_derivatives_read_failed', 'error': type(e).__name__}))
            raise Refusal(503, 'LIVE_UNAVAILABLE') from None
        body = dict(columns=DERIVATIVES_COLUMNS, poll_s=DERIVATIVES_POLL_SECONDS, at=at)
        return JSONResponse({**body, 'coins': coins} if tickers else {'ticker': ticker, **body, **coins[ticker]}, headers={'Cache-Control': 'no-store'})

    @app.get('/api/v1/live/bars')
    async def live_bars(tf: str = '', tickers: str = '', since: int = 0, use: str = Query(CHART, alias='for'), p: Principal = Depends(gate)):
        if hub is None:
            raise Refusal(404, 'NOT_FOUND')
        if use not in (CHART, TABS, BOARD) or use == TABS and tf != 'D' or use == BOARD and tf != BOARD_TF:
            raise terminal_access.invalid('for')
        if tf not in ASSET_TIMEFRAMES:
            raise terminal_access.invalid('tf')
        if not 0 <= since <= MAX_SINCE:
            raise terminal_access.invalid('since')
        names = tickers_of(tickers, quote_tickers if use == BOARD else MAX_TICKERS, assets=True)
        assets = [name for name in names if is_asset(name)]
        if assets and not p.can(ASSETS_CAPABILITY):      # before the timeframe: what is not held is not described
            raise p.refusal(ASSETS_CAPABILITY)
        parts = [(hub, [name for name in names if name not in assets]), (asset_hub, assets)]
        if names[0] in assets:
            parts.reverse()
        own = parts[0][0]
        if tf not in (ASSET_TIMEFRAMES if names[0] in assets else TIMEFRAMES):
            raise terminal_access.invalid('tf')
        if not terminal_access.admin(p):                 # as terminal_access.check: '*' holds every ticker and dataset
            caps = terminal_access.capabilities(p)
            terminal_access._dataset(p, caps, DATASET_OF[tf])
            for name in names:
                terminal_access._ticker(p, caps, name)
        allowed = streams_allowed(p)
        held = {stream for one in (hub, asset_hub) if one is not None for stream in one.streams}   # a mixed one counts once
        if sum(stream.owner == p.owner_key and stream.use == use for stream in held) >= allowed:
            raise Refusal(429, 'LIVE_STREAMS_LIMIT', {'limit': allowed, 'retry_after_s': LIMIT_RETRY_SECONDS},
                          {'Retry-After': str(LIMIT_RETRY_SECONDS)})
        if own is None or not own.connected:
            raise Refusal(503, 'LIVE_UNAVAILABLE')
        parts = [(one, wanted) for one, wanted in parts if one is not None and wanted and tf in one.timeframes]
        return StreamingResponse(events(parts, p.owner_key, tf, names, since, lambda: still_allowed(p, bool(assets)), use=use),
                                 media_type='text/event-stream',
                                 headers={'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no',
                                          'Content-Encoding': 'identity'})
