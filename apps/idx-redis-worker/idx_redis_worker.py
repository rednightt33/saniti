"""Read the IDX universe from Postgres and write TradingView candles (5m, 15m, 1h, 4h, D) to Redis.

EXEC-IDX-REDIS-PILOT, tahap 1 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"). Source: the user's
package idx_redis_pilot (2026-12-07), adapted to the repository's price crons.

Scope, derived from the data (the user 2026-12-10: "semua candle harian itu live untuk semua. Tapi kan ada yang bisa di zoom
in sampai 5 menit, 15 menit"):
- D: every usable row of public."IDX_Stock_Universe" (stocks, funds, indexes).
- 5m and 15m: the rows idx-intraday-cron keeps intraday bars for (apps/idx-price-cron/intraday_update.py, intraday_scope
  and intraday_indexes): every non-index row and the indexes that already have bars in price_stock_idx_intraday (IHSG).
- 1h and 4h: summed from the 15m bars of the ticker (open of the first, highest high, lowest low, close of the last, volume
  summed) in buckets counted from the session start TradingView reports for the symbol (0900 Asia/Bangkok). The 1h and 4h
  bars idx-intraday-cron stores from TradingView's own 60 and 240 equal these sums: 0 differences on 2026-12-10 (5,352 1h,
  1,675 4h) and 2026-12-04 (4,616, 1,674). D is TradingView's own daily series: a sum of the 15m bars differs from the
  stored daily bar (volume of 602 of 854 tickers, open of 262, on 2026-12-10).
The universe is read again every day at IDX_RELOAD_AT (Jakarta); a changed scope restarts the sockets.

Rows as in the price crons: a row is keyed by its "Ticker"; "TradingView Symbol" is only what is sent to TradingView (IHSG
-> IDX:COMPOSITE); an index is asked without split adjustment and may lack volume; a stock bar needs a nonnegative volume; an
unusable row is skipped and counted, not fatal. An anonymous chart session holds one series ("exceed limit of series in the
session" for a second one, 2026-12-10), so each (ticker, timeframe) is a chart session; TV_SERIES_PER_SOCKET share a socket.

Redis (the user's choices of 2026-12-10: A, Redis keeps the bars of REDIS_CANDLE_TTL_S and Postgres stays the archive
through idx-intraday-cron and idx-price-cron; X, a bar's hash is the last state TradingView sent). Nothing is written to
Postgres.
- idx:ohlcv:{tf}:{ticker}:{bar_open_s}: open, high, low, close, volume ("null" for an index without volume), seq,
  received_at_ms, feed_delay_s, ws_event, status (live/closed) and, when they apply, closed_at_ms, closed_by,
  revised_after_close_ms.
- idx:bars:{tf}:{ticker}: a sorted set of the bars held (member and score = bar_open_s), for readers that must not SCAN.
- channel idx:live: after the keys are written, one JSON list of the bars that changed, {tf, t, b, o, h, l, c, v, st, seq}.
  Pub/sub drops messages while a reader is away, so a reader loads the keys again after it reconnects (the keys are the
  truth) and keeps a bar's newest seq.
- idx:worker:heartbeat: the worker's counters every HEARTBEAT_S, expiring after three periods.
A bar is written only when a value changes, so the snapshot TradingView sends again after a reconnect writes nothing; seq
grows with every change (Unix microseconds, never repeated in this process), so a reader orders the changes of a bar. A bar
is closed when a later bar of its series arrives (next_bar), or when the clock passes its end plus the delay the feed
reports plus CLOSE_GRACE_S (clock): its end is its open plus its length, cut at the session's end (a D bar ends at 1630). A
change to a closed bar (the closing auction) lands and stamps revised_after_close_ms. At start the newest bars of every
series are read back from Redis, so a restart neither reopens a closed bar nor writes what Redis already holds.
"""

import argparse
import asyncio
import ctypes
import gc
import json
import logging
import math
import os
import re
import secrets
import time
from collections.abc import Awaitable, Callable, Iterable, Iterator
from dataclasses import dataclass, field
from datetime import date as Date
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import WebSocketException

SOCKET_URL = "wss://data.tradingview.com/socket.io/websocket?from=chart&type=chart"
ORIGIN = "https://www.tradingview.com"
CHANNEL = "idx:live"
HEARTBEAT_KEY = "idx:worker:heartbeat"
CLOSE_GRACE_S = 120
SWEEP_EVERY_S = 30
HEARTBEAT_S = 10
KEEP_BARS = 32          # newest bars per series kept in memory: more than a session's 15m bars (23)
WRITE_CHUNK = 1000      # bars per Redis transaction
NO_VALUE = "null"
FRAME_HEADER = re.compile(r"~m~(\d+)~m~")
TV_SYMBOL_PATTERN = re.compile(r"IDX:[A-Z0-9][A-Z0-9._-]*")
TICKER_PATTERN = re.compile(r"[A-Z0-9][A-Z0-9._-]*")
SESSION_RANGE = re.compile(r"(\d{2})(\d{2})-(\d{2})(\d{2})")
JAKARTA = ZoneInfo("Asia/Jakarta")
LOG = logging.getLogger("idx-redis-worker")


@dataclass(frozen=True)
class Feed:
    tf: str
    resolution: str     # what create_series asks TradingView for
    seconds: int
    history: int        # bars TradingView sends at subscribe: the 15m ones cover a session for the 1h and 4h sums


FEEDS = {feed.tf: feed for feed in (Feed("D", "1D", 86400, 2), Feed("15m", "15", 900, 24), Feed("5m", "5", 300, 2))}
INTRADAY_FEEDS = ("15m", "5m")
DERIVED_FROM = "15m"
DERIVED = {"1h": 3600, "4h": 14400}
TIMEFRAMES = ("5m", "15m", "1h", "4h", "D")

UNIVERSE_SQL = """
    SELECT "Ticker", "TradingView Symbol", "Security Type"
    FROM public."IDX_Stock_Universe"
    ORDER BY "Ticker"
"""
# The same statement as idx-intraday-cron's intraday_indexes: one primary-key lookup per universe index.
INDEX_HAS_INTRADAY_SQL = "SELECT EXISTS (SELECT 1 FROM public.price_stock_idx_intraday WHERE ticker = %s)"
READ_ONLY = "-c default_transaction_read_only=on -c statement_timeout=10000"


def required_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise ValueError(f"Set {name} on the worker service.")
    return value


def positive_env(name: str, default: int) -> int:
    raw = os.getenv(name, str(default)).strip()
    try:
        value = int(raw)
    except ValueError:
        raise ValueError(f"{name} must be a positive integer, got {raw!r}.") from None
    if value < 1:
        raise ValueError(f"{name} must be a positive integer.")
    return value


@dataclass(frozen=True)
class Symbol:
    ticker: str
    tv_symbol: str
    asset_type: str

    @property
    def is_index(self) -> bool:
        return self.asset_type == "index"


def ticker_name(value: str) -> str:
    """A user-written ticker ("bbca", "BBCA.JK", "IDX:BBCA") as the universe's "Ticker" form."""
    text = value.strip().upper()
    if text.endswith(".JK"):
        text = text[:-3]
    if text.startswith("IDX:"):
        text = text[4:]
    if TICKER_PATTERN.fullmatch(text) is None:
        raise ValueError(f"Unsupported IDX ticker: {value!r}")
    return text


def parse_universe(rows: Iterable[tuple[Any, Any, Any]]) -> tuple[list[Symbol], list[str]]:
    """Universe rows -> (usable symbols, skipped tickers). The first row of a ticker wins, as in read_universe."""
    symbols: list[Symbol] = []
    skipped: list[str] = []
    seen: set[str] = set()
    for ticker, tv_symbol, asset_type in rows:
        ticker_text = str(ticker or "").strip().upper()
        tv_text = str(tv_symbol or "").strip().upper()
        if not ticker_text or ticker_text in seen:
            continue
        seen.add(ticker_text)
        if TICKER_PATTERN.fullmatch(ticker_text) is None or TV_SYMBOL_PATTERN.fullmatch(tv_text) is None:
            skipped.append(ticker_text)
            continue
        symbols.append(Symbol(ticker_text, tv_text, str(asset_type or "").strip().lower() or "unspecified"))
    return symbols, skipped


def select_symbols(universe: list[Symbol], wanted: str) -> list[Symbol]:
    """IDX_TICKERS: ALL (the default) or a comma list of universe tickers (a test)."""
    if wanted.strip().upper() == "ALL":
        return list(universe)
    names = sorted({ticker_name(item) for item in wanted.split(",") if item.strip()})
    if not names:
        raise ValueError("Set IDX_TICKERS to ALL or a comma list of IDX tickers.")
    by_ticker = {symbol.ticker: symbol for symbol in universe}
    missing = [name for name in names if name not in by_ticker]
    if missing:
        raise ValueError(f"Tickers not usable in IDX_Stock_Universe: {', '.join(missing)}")
    return [by_ticker[name] for name in names]


def intraday_scope(universe: Iterable[Symbol], indexes_with_bars: set[str]) -> list[Symbol]:
    """The rows with intraday bars: every non-index row and the indexes already holding bars, the rule of
    idx-intraday-cron's intraday_scope (a test holds the two equal), so Redis never offers intraday bars storage lacks."""
    return [s for s in universe if not s.is_index or s.ticker in indexes_with_bars]


@dataclass(frozen=True)
class Scope:
    daily: tuple[Symbol, ...]
    intraday: tuple[Symbol, ...]
    universe_count: int
    skipped: tuple[str, ...]


def load_scope() -> Scope:
    import psycopg

    try:
        with psycopg.connect(required_env("DATABASE_URL"), connect_timeout=8, options=READ_ONLY) as connection:
            universe, skipped = parse_universe(connection.execute(UNIVERSE_SQL).fetchall())
            selected = select_symbols(universe, os.getenv("IDX_TICKERS", "ALL"))
            indexes = {s.ticker for s in selected
                       if s.is_index and connection.execute(INDEX_HAS_INTRADAY_SQL, (s.ticker,)).fetchone()[0]}
    except psycopg.Error as exc:
        raise ValueError(
            f"Postgres read failed ({type(exc).__name__}). Check DATABASE_URL and SELECT access to "
            'public."IDX_Stock_Universe" ("Ticker", "TradingView Symbol", "Security Type") and '
            "public.price_stock_idx_intraday (ticker)."
        ) from None
    if not universe:
        raise ValueError("IDX_Stock_Universe returned no usable symbols.")
    if skipped:
        LOG.warning("universe_skipped count=%d tickers=%s", len(skipped), ",".join(skipped[:20]))
    return Scope(tuple(selected), tuple(intraday_scope(selected, indexes)), len(universe), tuple(skipped))


@dataclass(frozen=True)
class TradingHours:
    """The session TradingView reports for a symbol (symbol_resolved: "session" 0900-1630, "timezone" Asia/Bangkok)."""
    timezone: str
    start_min: int
    end_min: int
    # every part of the session string: (TradingView days, 1 = Sunday ... 7 = Saturday; its ranges in minutes), so a
    # lunch break and a day with other hours are known (in_session); () when the string held no part
    parts: tuple = ()

    def _at(self, t: int, minute: int) -> int:
        zone = ZoneInfo(self.timezone)
        day = datetime.fromtimestamp(t, zone).date()
        return int((datetime(day.year, day.month, day.day, tzinfo=zone) + timedelta(minutes=minute)).timestamp())

    def day_start(self, t: int) -> int:
        return self._at(t, self.start_min)

    def day_end(self, t: int) -> int:
        return self._at(t, self.end_min)


def trading_hours(info: dict[str, Any]) -> TradingHours | None:
    """The first range's start and the last range's end of the symbol's session; None when TradingView sends none."""
    ranges = SESSION_RANGE.findall(str(info.get("session") or ""))
    zone = info.get("timezone")
    if not ranges or not isinstance(zone, str):
        return None
    try:
        ZoneInfo(zone)
    except (ZoneInfoNotFoundError, ValueError):
        return None
    start = int(ranges[0][0]) * 60 + int(ranges[0][1])
    end = int(ranges[-1][2]) * 60 + int(ranges[-1][3])
    if not 0 <= start < end <= 24 * 60:
        return None
    parts = []
    for piece in str(info.get("session") or "").split("|"):
        spans, _, days = piece.partition(":")
        found = tuple((int(a) * 60 + int(b), int(c) * 60 + int(d)) for a, b, c, d in SESSION_RANGE.findall(spans))
        if found:
            parts.append((frozenset(int(x) for x in days if x in "1234567") or frozenset({2, 3, 4, 5, 6}), found))
    return TradingHours(zone, start, end, tuple(parts))


# EXEC-IDX-REDIS-PILOT tahap 2 (approved 2026-12-10: "peringatan Telegram (worker diam > 60 s di jam bursa)"): the
# worker tells telegram-monitor (source IDX_Redis_Watch) when no frame came for SILENT_S during a session of the
# exchange after frames had come that day, and again when they come back. A lunch break, a weekend and a holiday (no
# frame that day) send nothing. A worker that is down is Railway's restart (restartPolicy ALWAYS), not this watch.
SILENT_S = 60
WATCH_SOURCE = "IDX_Redis_Watch"


def in_session(hours: TradingHours | None, t: float) -> bool:
    """Whether `t` (Unix seconds) falls in a range of the session on its day, on the exchange's clock."""
    if hours is None or not hours.parts:
        return False
    local = datetime.fromtimestamp(t, ZoneInfo(hours.timezone))
    day = local.isoweekday() % 7 + 1                      # TradingView's day: 1 Sunday, 2 Monday ... 7 Saturday
    minute = local.hour * 60 + local.minute
    return any(day in days and any(a <= minute < b for a, b in spans) for days, spans in hours.parts)


def silence_event(hours: TradingHours | None, now_s: float, last_frame_ms: int,
                  silent_since: float | None) -> tuple[str | None, float | None]:
    """(the event to tell, if any: 'silent' or 'resumed'; the silence it leaves open). Silent: in a session, frames came
    earlier that day, none for SILENT_S. Resumed: frames come again after a silence told. A silence of a day before is
    dropped quietly."""
    last = last_frame_ms / 1000
    if silent_since is not None and hours is not None and (
            datetime.fromtimestamp(silent_since, ZoneInfo(hours.timezone)).date()
            != datetime.fromtimestamp(now_s, ZoneInfo(hours.timezone)).date()):
        silent_since = None
    if silent_since is not None and now_s - last <= SILENT_S:
        return "resumed", None
    if (silent_since is None and hours is not None and in_session(hours, now_s)
            and last >= hours.day_start(int(now_s)) and now_s - last > SILENT_S):
        return "silent", last
    return None, silent_since


Values = tuple[float, float, float, float, float | None]


@dataclass
class Bar:
    values: Values
    status: str = "live"
    prev: int | None = None  # the open of the bar before it in TradingView's sequence, when the worker received both


KEEP = object()  # update(): keep the link the bar holds (None for a bar not held)


@dataclass
class Line:
    """One socket: when it last said anything (its heartbeats count, every 10 s)."""
    heard_s: float = 0.0


@dataclass
class Series:
    symbol: Symbol
    tf: str
    seconds: int
    delay_s: int | None = None
    hours: TradingHours | None = None
    bars: dict[int, Bar] = field(default_factory=dict)
    latest_open_s: int | None = None
    restored: bool = False
    linked: bool = False    # the socket's first snapshot came: a new bar's predecessor is the newest bar received
    lost: dict[int, int | None] = field(default_factory=dict)   # links of bars a failed write dropped (State.forget)
    line: Line = field(default_factory=Line)                    # the socket the series is asked on

    @property
    def ticker(self) -> str:
        return self.symbol.ticker


@dataclass(frozen=True)
class Change:
    """One bar written: its new values, or its close (event "close")."""
    tf: str
    ticker: str
    bar_open_s: int
    values: Values
    status: str
    seq: int
    new: bool               # first held by this process (the key may exist in Redis already)
    revised: bool           # a value of a closed bar changed
    closed_by: str | None
    at_ms: int
    feed_delay_s: int | None
    event: str              # timescale_update (snapshot), du (push), derived (1h/4h), close, link (only prev_s changed)
    prev: int | None = None  # the bar's link (Bar.prev): its predecessor's open, None when not known
    end: int | None = None   # when the bar ends on the exchange's clock (known_end), None when not known

    @property
    def key(self) -> str:
        return bar_key(self.tf, self.ticker, self.bar_open_s)

    def fields(self) -> dict[str, str | int | float]:
        opening, high, low, close, volume = self.values
        out: dict[str, str | int | float] = {
            "bar_open_s": self.bar_open_s, "open": opening, "high": high, "low": low, "close": close,
            "volume": volume if volume is not None else NO_VALUE, "seq": self.seq,
            "prev_s": self.prev if self.prev is not None else NO_VALUE,
            "end_s": self.end if self.end is not None else NO_VALUE,
        }
        if self.event == "close":
            out["status"] = "closed"
        elif self.event != "link":
            out.update(received_at_ms=self.at_ms, ws_event=self.event,
                       feed_delay_s=self.feed_delay_s if self.feed_delay_s is not None else "unknown")
        if self.revised:
            out["revised_after_close_ms"] = self.at_ms
        return out

    def message(self) -> dict[str, Any]:
        opening, high, low, close, volume = self.values
        return {"tf": self.tf, "t": self.ticker, "b": self.bar_open_s, "o": opening, "h": high, "l": low, "c": close,
                "v": volume, "st": self.status, "seq": self.seq, "p": self.prev, "e": self.end}


def bar_key(tf: str, ticker: str, bar_open_s: int) -> str:
    return f"idx:ohlcv:{tf}:{ticker}:{bar_open_s}"


def index_key(tf: str, ticker: str) -> str:
    return f"idx:bars:{tf}:{ticker}"


class Sequence:
    """Unix microseconds, one more than the last when two changes share a microsecond."""

    def __init__(self) -> None:
        self.last = 0

    def next(self) -> int:
        self.last = max(self.last + 1, time.time_ns() // 1000)
        return self.last


class State:
    """Every series of the process, kept across reconnects and scope reloads (a socket's end loses nothing)."""

    def __init__(self) -> None:
        self.series: dict[tuple[str, str], Series] = {}
        self.seq = Sequence()

    def _ensure(self, tf: str, symbol: Symbol, seconds: int) -> Series:
        series = self.series.get((tf, symbol.ticker))
        if series is None or series.symbol != symbol:
            series = Series(symbol, tf, seconds)
            self.series[(tf, symbol.ticker)] = series
        return series

    def plan(self, scope: Scope) -> list[Series]:
        """The native series to subscribe; the derived ones are created beside them. Series out of scope are dropped."""
        native = [self._ensure("D", s, FEEDS["D"].seconds) for s in scope.daily]
        keep = {("D", s.ticker) for s in scope.daily}
        for symbol in scope.intraday:
            for tf in INTRADAY_FEEDS:
                native.append(self._ensure(tf, symbol, FEEDS[tf].seconds))
                keep.add((tf, symbol.ticker))
            for tf, seconds in DERIVED.items():
                self._ensure(tf, symbol, seconds)
                keep.add((tf, symbol.ticker))
        for key in [k for k in self.series if k not in keep]:
            del self.series[key]
        return native

    def resolved(self, series: Series, info: dict[str, Any]) -> None:
        delay = info.get("delay")
        if type(delay) is int and delay >= 0:
            series.delay_s = delay
        series.hours = trading_hours(info) or series.hours
        if series.tf == DERIVED_FROM:
            for tf in DERIVED:
                derived = self.series.get((tf, series.ticker))
                if derived is not None:
                    derived.delay_s, derived.hours = series.delay_s, series.hours

    def forget(self, changes: list[Change]) -> None:
        """Changes Redis did not take: drop the bars (a value sent again is new again) and reopen the closes (the next
        sweep closes them again), so a failed write is retried, never lost."""
        for change in changes:
            series = self.series.get((change.tf, change.ticker))
            bar = series.bars.get(change.bar_open_s) if series is not None else None
            if bar is None:
                continue
            if change.event == "close":
                bar.status = "live"
            else:
                series.lost[change.bar_open_s] = bar.prev
                del series.bars[change.bar_open_s]


def update(state: State, series: Series, bar_open_s: int, values: Values, at_ms: int, event: str,
           prev: Any = KEEP) -> Change | None:
    """Hold a bar's values and its link (`prev`: its predecessor's open, None for not known, KEEP for the link held); a
    Change only when a value or the link differs from what the series holds (event "link" when only the link does)."""
    bar = series.bars.get(bar_open_s)
    held = bar.prev if bar is not None else series.lost.pop(bar_open_s, None)
    link = held if prev is KEEP else prev
    same = bar is not None and bar.values == values
    if same and link == bar.prev:
        return None
    new = bar is None
    status = "live" if new else bar.status
    series.bars[bar_open_s] = Bar(values, status, link)
    if series.latest_open_s is None or bar_open_s > series.latest_open_s:
        series.latest_open_s = bar_open_s
    if len(series.bars) > KEEP_BARS:
        for old in sorted(series.bars)[:-KEEP_BARS]:
            del series.bars[old]
        oldest = min(series.bars)
        for old in [t for t in series.lost if t < oldest]:
            del series.lost[old]
    return Change(series.tf, series.ticker, bar_open_s, values, status, state.seq.next(), new,
                  not same and not new and status == "closed", None, at_ms, series.delay_s,
                  "link" if same else event, link, known_end(series, bar_open_s))


def bucket_of(hours: TradingHours, period: int, t: int) -> int:
    start = hours.day_start(t)
    return start + (t - start) // period * period


def aggregate(parts: list[Values]) -> Values:
    """Bars in time order -> one bar: the first open, the highest high, the lowest low, the last close, the volume sum
    (None when a part has none, an index)."""
    volumes = [p[4] for p in parts]
    return (parts[0][0], max(p[1] for p in parts), min(p[2] for p in parts), parts[-1][3],
            None if any(v is None for v in volumes) else sum(volumes))


def derive(state: State, source: Series, opens: Iterable[int], at_ms: int) -> list[Change]:
    """The 1h and 4h buckets holding the changed 15m bars, summed again from the 15m bars held. A bucket that starts
    before the oldest 15m bar held is not summed (part of it is missing in memory; it was summed when it was whole)."""
    if source.hours is None or not source.bars:
        return []
    oldest = min(source.bars)
    changes = []
    for tf, period in DERIVED.items():
        series = state.series.get((tf, source.ticker))
        if series is None:
            continue
        for bucket in sorted({bucket_of(source.hours, period, t) for t in opens}):
            if bucket < oldest:
                continue
            keys = [t for t in sorted(source.bars) if bucket <= t < bucket + period]
            parts = [source.bars[t] for t in keys]
            # The bucket's link: the bucket of its first 15m bar's predecessor, when every 15m bar of it is linked to
            # the one before (a 15m gap inside or before the bucket leaves it unknown).
            first = parts[0].prev if parts else None
            whole = first is not None and all(parts[i].prev == keys[i - 1] for i in range(1, len(parts)))
            link = bucket_of(source.hours, period, first) if whole else None
            change = update(state, series, bucket, aggregate([p.values for p in parts]), at_ms, "derived",
                            link) if parts else None
            if change is not None:
                changes.append(change)
    return changes


def bar_end(series: Series, bar_open_s: int) -> int:
    end = bar_open_s + series.seconds
    if series.hours is not None:
        end = min(end, series.hours.day_end(bar_open_s))
    return end


def known_end(series: Series, bar_open_s: int) -> int | None:
    """When a bar ends on the exchange's clock, for a reader's countdown: bar_end, or None for a bar of a day or longer
    whose trading hours TradingView did not send (its end is the session's, not the next midnight)."""
    if series.hours is None and series.seconds >= 86400:
        return None
    return bar_end(series, bar_open_s)


def known_to(state: State, series: Series, now_s: float) -> float:
    """Until when everything that was traded is known, by the socket of the series (a derived one: of its source). The clock closes a
    bar up to there and no further: while the feed is away a bar stays live, for closed with the part that had come it was read as
    the bar's close by alerts that never read it again (the audit of 2026-12-30, ERRORS M1783)."""
    source = state.series.get((DERIVED_FROM, series.ticker)) if series.tf in DERIVED else series
    return min(now_s, source.line.heard_s) if source is not None and source.linked else 0.0


def closable(series: Series, now_s: float) -> list[tuple[int, str]]:
    """The live bars that are closed now: (bar_open_s, closed_by). With the delay unknown only next_bar closes."""
    out = []
    for t in sorted(series.bars):
        if series.bars[t].status != "live":
            continue
        if series.latest_open_s is not None and t < series.latest_open_s:
            out.append((t, "next_bar"))
        elif series.delay_s is not None and now_s >= bar_end(series, t) + series.delay_s + CLOSE_GRACE_S:
            out.append((t, "clock"))
    return out


def close_bars(state: State, series: Series, now_s: float, at_ms: int) -> list[Change]:
    changes = []
    for t, by in closable(series, now_s):
        bar = series.bars[t]
        bar.status = "closed"
        changes.append(Change(series.tf, series.ticker, t, bar.values, "closed", state.seq.next(), False, False, by,
                              at_ms, series.delay_s, "close", bar.prev, known_end(series, t)))
    return changes


def process(state: State, received: list[tuple[Series, int, Values, str]], at_ms: int, now_s: float) -> list[Change]:
    """The bars of one WebSocket frame -> the changes to write: the new values, the 1h and 4h sums they move, and the
    bars a newer bar closes (next_bar at once, not at the next sweep)."""
    changes: list[Change] = []
    touched: dict[tuple[str, str], tuple[Series, set[int]]] = {}
    snapshot: dict[tuple[str, str], int] = {}   # the last bar of each series' snapshot in this frame
    for series, t, values, event in received:
        key = (series.tf, series.ticker)
        # A timescale_update lists TradingView's newest bars in sequence: each bar's predecessor is the bar before it in
        # the same message. Its first bar, and a du push, follow one rule: a bar held keeps its link; a new bar after
        # this socket's first snapshot follows the newest bar (TradingView sends every bar of a running socket, and it
        # sends a new bar as a one-bar timescale_update as often as a du: ERRORS M670); otherwise it has none (after a
        # gap or a restart bars may have come between).
        if event == "timescale_update" and key in snapshot:
            prev = snapshot[key]
        elif t in series.bars or t in series.lost:
            prev = KEEP
        elif series.linked and series.latest_open_s is not None and t > series.latest_open_s:
            prev = series.latest_open_s
        else:
            prev = None
        if event == "timescale_update":
            snapshot[key] = t
            series.linked = True
        change = update(state, series, t, values, at_ms, event, prev)
        if change is not None:
            changes.append(change)
            touched.setdefault((series.tf, series.ticker), (series, set()))[1].add(t)
    closing = []
    for series, opens in touched.values():
        closing.append(series)
        if series.tf == DERIVED_FROM:
            changes += derive(state, series, opens, at_ms)
            closing += [state.series[(tf, series.ticker)] for tf in DERIVED if (tf, series.ticker) in state.series]
    for series in closing:
        changes += close_bars(state, series, now_s, at_ms)
    return changes


def frame(message: str) -> str:
    return f"~m~{len(message)}~m~{message}"


def messages(packet: str | bytes) -> Iterator[str]:
    if isinstance(packet, bytes):
        packet = packet.decode()
    offset = 0
    while offset < len(packet):
        header = FRAME_HEADER.match(packet, offset)
        if header is None:
            raise ValueError("Unexpected TradingView frame header.")
        start = header.end()
        offset = start + int(header[1])
        if offset > len(packet):
            raise ValueError("Incomplete TradingView frame.")
        yield packet[start:offset]


async def send(socket: ClientConnection, method: str, params: list[Any]) -> None:
    payload = json.dumps({"m": method, "p": params}, separators=(",", ":"))
    await socket.send(frame(payload))


def symbol_definition(symbol: Symbol) -> str:
    """Same request shape as the price crons: indexes without split adjustment."""
    return "=" + json.dumps({"symbol": symbol.tv_symbol, "adjustment": "none" if symbol.is_index else "splits"})


async def subscribe(socket: ClientConnection, sessions: dict[str, Series]) -> None:
    await send(socket, "set_auth_token", ["unauthorized_user_token"])
    for session_id, series in sessions.items():
        feed = FEEDS[series.tf]
        await send(socket, "chart_create_session", [session_id, ""])
        await send(socket, "resolve_symbol", [session_id, "symbol_1", symbol_definition(series.symbol)])
        await send(socket, "create_series", [session_id, "sds_1", "s1", "symbol_1", feed.resolution, feed.history, ""])


def _number(value: Any) -> bool:
    return type(value) in (int, float) and math.isfinite(value)


def values_of(symbol: Symbol, raw: list[Any]) -> tuple[int, Values] | None:
    """A bar [time, open, high, low, close, volume] -> (bar_open_s, values). An index bar may lack volume."""
    raw = list(raw)[:6]
    if len(raw) < 5 or not all(_number(value) for value in raw[:5]):
        return None
    stamp, opening, high, low, close = raw[:5]
    if stamp <= 0 or int(stamp) != stamp:
        return None
    volume = raw[5] if len(raw) == 6 else None
    if volume is not None and (not _number(volume) or volume < 0):
        return None
    if volume is None and not symbol.is_index:
        return None
    return int(stamp), (opening, high, low, close, volume)


def bars_of_event(state: State, event: dict[str, Any],
                  sessions: dict[str, Series]) -> Iterator[tuple[Series, int, Values, str]]:
    method = event.get("m")
    params = event.get("p", [])
    if method in {"critical_error", "protocol_error"}:
        raise ValueError(f"TradingView returned {method}: {str(params)[:200]}")
    if not params:
        return
    series = sessions.get(params[0])
    if series is None:
        return
    if method in {"symbol_error", "series_error"}:
        LOG.warning("ticker=%s tf=%s event=%s", series.ticker, series.tf, method)
        return
    if method == "symbol_resolved" and len(params) > 2 and isinstance(params[2], dict):
        state.resolved(series, params[2])
        return
    if method not in {"du", "timescale_update"} or len(params) < 2 or not isinstance(params[1], dict):
        return
    dropped = 0
    for bar in (params[1].get("sds_1") or {}).get("s", []):
        parsed = values_of(series.symbol, bar.get("v") or [])
        if parsed is None:
            dropped += 1
            continue
        yield series, parsed[0], parsed[1], method
    if dropped:
        LOG.warning("bar_dropped ticker=%s tf=%s count=%d event=%s", series.ticker, series.tf, dropped, method)


@dataclass
class Stats:
    started_ms: int = field(default_factory=lambda: time.time_ns() // 1_000_000)
    sockets_planned: int = 0
    sockets_open: int = 0
    reconnects: int = 0
    frames: int = 0
    changes: int = 0
    last_frame_ms: int = 0
    series: int = 0


Sink = Callable[[list[Change]], Awaitable[None]]


async def deliver(state: State, sink: Sink, changes: list[Change]) -> None:
    try:
        await sink(changes)
    except BaseException:
        state.forget(changes)
        raise


async def read_socket(state: State, shard: list[Series], sink: Sink, stats: Stats) -> None:
    sessions = {"cs_" + secrets.token_hex(6): series for series in shard}
    async with connect(SOCKET_URL, origin=ORIGIN, open_timeout=10, close_timeout=5, max_queue=8,
                       max_size=512 * 1024) as socket:
        stats.sockets_open += 1
        try:
            line = Line(time.time())
            for series in shard:
                series.line = line
                series.linked = False   # until this socket's snapshot: a bar pushed before it may follow a gap
            await subscribe(socket, sessions)
            last_rx = time.monotonic()
            while True:
                try:
                    packet = await asyncio.wait_for(socket.recv(), timeout=SWEEP_EVERY_S)
                except TimeoutError:
                    # TradingView sends a heartbeat about every 10 s: 60 s of silence means a stale socket.
                    if time.monotonic() - last_rx > 2 * SWEEP_EVERY_S:
                        raise
                    continue
                last_rx = time.monotonic()
                line.heard_s = time.time()
                at_ms = time.time_ns() // 1_000_000
                received: list[tuple[Series, int, Values, str]] = []
                for message in messages(packet):
                    if message.startswith("~h~"):
                        await socket.send(frame(message))
                        continue
                    received += bars_of_event(state, json.loads(message), sessions)
                stats.frames += 1
                stats.last_frame_ms = at_ms
                changes = process(state, received, at_ms, time.time()) if received else []
                if changes:
                    await deliver(state, sink, changes)
                    stats.changes += len(changes)
        finally:
            stats.sockets_open -= 1


def _malloc_trim() -> Callable[[int], int] | None:
    try:
        return ctypes.CDLL("libc.so.6").malloc_trim
    except (OSError, AttributeError):
        return None


MALLOC_TRIM = _malloc_trim()


def release_memory() -> None:
    """websockets' connection refers to itself (its LoggerAdapter carries the connection), so a closed socket is freed
    only by the cyclic collector's oldest generation, which runs seldom: in the trace of 2026-12-10 (400 pairs, 8 sockets
    cut every 70 s) closed sockets piled up to 56 (about 0.5 MB each: the TLS read buffer and the deflate state) before
    one collection, and the process kept 129 MB because the freed memory stayed with the allocator. So the worker
    collects once after sockets end and hands the free memory back (glibc malloc_trim)."""
    gc.collect()
    if MALLOC_TRIM is not None:
        MALLOC_TRIM(0)


async def reaper(ended: asyncio.Event) -> None:
    while True:
        await ended.wait()
        await asyncio.sleep(2)  # the sockets TradingView drops together end together: one collection for them
        ended.clear()
        release_memory()


def close_detail(exc: BaseException | None) -> str:
    """Who closed a socket and how, for the socket_retry line: the close frame received (TradingView's, or a proxy's) and
    the one sent; `code=none` when the connection dropped without one (code 1006 in the browser's terms)."""
    rcvd, sent = getattr(exc, "rcvd", None), getattr(exc, "sent", None)
    frame = rcvd or sent
    if frame is None:
        return "by=none code=none"
    return f"by={'server' if rcvd else 'worker'} code={frame.code} close_reason={(frame.reason or '-')[:80]!r}"


async def supervise(state: State, shard: list[Series], sink: Sink, redis_error: type[Exception], delay_s: float,
                    stats: Stats, ended: asyncio.Event) -> None:
    await asyncio.sleep(delay_s)
    backoff = 2
    while True:
        started = time.monotonic()
        reason, detail = "ended", close_detail(None)
        try:
            await read_socket(state, shard, sink, stats)
        except (OSError, TimeoutError, ValueError, WebSocketException, redis_error) as exc:
            reason, detail = type(exc).__name__, close_detail(exc)
        stats.reconnects += 1
        ended.set()
        lived_s = time.monotonic() - started
        if lived_s >= 60:
            backoff = 2
        LOG.warning("socket_retry series=%d first=%s reason=%s %s lived_s=%d retry_in_s=%d", len(shard),
                    f"{shard[0].symbol.ticker}:{shard[0].tf}" if shard else "-", reason, detail, lived_s, backoff)
        await asyncio.sleep(backoff)
        backoff = min(60, backoff * 2)


async def write_changes(client, changes: list[Change], ttl_s: int, now_s: float | None = None) -> None:
    """One transaction for the bars, then one message naming them (a reader that hears it finds the keys written)."""
    floor = int(now_s if now_s is not None else time.time()) - ttl_s
    async with client.pipeline(transaction=True) as pipeline:
        for change in changes:
            key = change.key
            pipeline.hset(key, mapping=change.fields())
            if change.event == "close":
                # The first close stands: closed_at_ms and closed_by are kept when the bar is closed again.
                pipeline.hsetnx(key, "closed_at_ms", change.at_ms)
                pipeline.hsetnx(key, "closed_by", change.closed_by)
            if change.new:
                # Status only when the key is new, so a restart never turns a closed bar back to live.
                index = index_key(change.tf, change.ticker)
                pipeline.hsetnx(key, "status", "live")
                pipeline.expire(key, ttl_s)
                pipeline.zadd(index, {str(change.bar_open_s): change.bar_open_s})
                pipeline.zremrangebyscore(index, "-inf", f"({floor}")
                pipeline.expire(index, ttl_s)
        await pipeline.execute()
    await client.publish(CHANNEL, json.dumps([c.message() for c in changes], separators=(",", ":")))


RESTORE_FIELDS = ("open", "high", "low", "close", "volume", "status", "prev_s")


def bar_from_redis(row: list[str | None] | None) -> Bar | None:
    if row is None or any(v is None for v in row[:5]):
        return None
    try:
        opening, high, low, close = (float(v) for v in row[:4])
        volume = None if row[4] == NO_VALUE else float(row[4])
    except ValueError:
        return None
    prev = row[6] if len(row) > 6 else None
    try:
        link = None if prev in (None, NO_VALUE) else int(prev)
    except ValueError:
        link = None
    return Bar((opening, high, low, close, volume), "closed" if row[5] == "closed" else "live", link)


async def restore(client, series_list: list[Series], chunk: int = 400) -> int:
    """Read the newest bars of each series not yet restored back from Redis (once per process)."""
    todo = [s for s in series_list if not s.restored]
    held = 0
    for start in range(0, len(todo), chunk):
        part = todo[start:start + chunk]
        async with client.pipeline(transaction=False) as pipeline:
            for series in part:
                pipeline.zrevrange(index_key(series.tf, series.ticker), 0, KEEP_BARS - 1)
            members = await pipeline.execute()
        pairs = [(series, int(m)) for series, opens in zip(part, members) for m in opens]
        rows: list[Any] = []
        if pairs:
            async with client.pipeline(transaction=False) as pipeline:
                for series, t in pairs:
                    pipeline.hmget(bar_key(series.tf, series.ticker, t), RESTORE_FIELDS)
                rows = await pipeline.execute()
        for (series, t), row in zip(pairs, rows):
            bar = bar_from_redis(row)
            if bar is not None and t not in series.bars:
                series.bars[t] = bar
                series.latest_open_s = max(series.latest_open_s or t, t)
                held += 1
        for series in part:
            series.restored = True
    return held


def plan_shards(series: list[Series], per_socket: int, max_sockets: int) -> list[list[Series]]:
    shards = [series[i:i + per_socket] for i in range(0, len(series), per_socket)]
    if len(shards) > max_sockets:
        raise ValueError(
            f"{len(series)} series at {per_socket} per socket require {len(shards)} sockets. "
            f"TV_MAX_SOCKETS={max_sockets}. Narrow IDX_TICKERS or raise the limits from measurements."
        )
    return shards


async def sweeper(state: State, sink: Sink, redis_error: type[Exception]) -> None:
    """Close by the clock the bars no later bar closes (the lunch break, the session's end, a quiet stock), as far as the feed was heard (known_to)."""
    while True:
        await asyncio.sleep(SWEEP_EVERY_S)
        at_ms, now_s = time.time_ns() // 1_000_000, time.time()
        changes = [c for series in list(state.series.values()) for c in close_bars(state, series, known_to(state, series, now_s), at_ms)]
        if changes:
            try:
                await deliver(state, sink, changes)
            except redis_error as exc:
                LOG.warning("sweep_failed reason=%s closes=%d", type(exc).__name__, len(changes))


def rss_mb() -> float | None:
    try:
        with open("/proc/self/status") as status:
            match = re.search(r"VmRSS:\s+(\d+)", status.read())
        return round(int(match[1]) / 1024, 1) if match else None
    except OSError:
        return None


def reader_account() -> tuple[str, str] | None:
    user = os.getenv("REDIS_READER_USER", "").strip()
    password = os.getenv("REDIS_READER_PASSWORD", "")
    if not user and not password:
        return None
    if not user or not password:
        raise ValueError("Set both REDIS_READER_USER and REDIS_READER_PASSWORD, or neither.")
    if re.fullmatch(r"[A-Za-z0-9._-]+", user) is None:
        raise ValueError("REDIS_READER_USER: letters, digits, dot, dash or underscore.")
    return user, password


# The sites' read-only user (D-1 A, the user 2026-12-10): read the idx keys, hear idx:live, nothing else.
READER_RULES = ("~idx:*", "resetchannels", f"&{CHANNEL}", "-@all", "+@connection", "+get", "+exists", "+ttl",
                "+type", "+hget", "+hmget", "+hgetall", "+zrange", "+zrevrange", "+zrangebyscore",
                "+zrevrangebyscore", "+zcard", "+subscribe", "+unsubscribe")


async def grant_reader(client, user: str, password: str) -> None:
    await client.execute_command("ACL", "SETUSER", user, "reset", "on", f">{password}", *READER_RULES)


async def heartbeat(client, stats: Stats, redis_error: type[Exception], reader: tuple[str, str] | None) -> None:
    beats = 0
    while True:
        record = {**vars(stats), "ts_ms": time.time_ns() // 1_000_000, "rss_mb": rss_mb() or 0}
        try:
            async with client.pipeline(transaction=True) as pipeline:
                pipeline.hset(HEARTBEAT_KEY, mapping=record)
                pipeline.expire(HEARTBEAT_KEY, 3 * HEARTBEAT_S)
                await pipeline.execute()
            if reader is not None and beats % 6 == 5:
                await grant_reader(client, *reader)  # again every minute: a Redis restart forgets the user
        except redis_error as exc:
            LOG.warning("heartbeat_failed reason=%s", type(exc).__name__)
        if beats % 6 == 0:
            LOG.info("stats %s", " ".join(f"{k}={v}" for k, v in record.items()))
        beats += 1
        await asyncio.sleep(HEARTBEAT_S)


class ScopeChanged(Exception):
    def __init__(self, scope: Scope) -> None:
        super().__init__("scope changed")
        self.scope = scope


def reload_time(text: str, name: str = "IDX_RELOAD_AT") -> tuple[int, int]:
    match = re.fullmatch(r"(\d{1,2}):(\d{2})", text.strip())
    if match is None or int(match[1]) > 23 or int(match[2]) > 59:
        raise ValueError(f"{name} must be HH:MM (Jakarta), got {text!r}.")
    return int(match[1]), int(match[2])


def seconds_to_next(now: datetime, at: tuple[int, int]) -> float:
    target = now.replace(hour=at[0], minute=at[1], second=0, microsecond=0)
    if target <= now:
        target += timedelta(days=1)
    return (target - now).total_seconds()


async def reload_scope(current: Scope, at: tuple[int, int]) -> None:
    """Read the universe again every day at IDX_RELOAD_AT; a changed scope ends the sockets and starts them anew."""
    while True:
        await asyncio.sleep(seconds_to_next(datetime.now(JAKARTA), at) + 1)
        try:
            fresh = await asyncio.to_thread(load_scope)
        except ValueError as exc:
            LOG.warning("scope_reload_failed reason=%s", exc)
            continue
        if fresh.daily != current.daily or fresh.intraday != current.intraday:
            raise ScopeChanged(fresh)
        LOG.info("scope_unchanged daily=%d intraday=%d", len(fresh.daily), len(fresh.intraday))


def chunks(items: list[Change], size: int) -> Iterator[list[Change]]:
    for start in range(0, len(items), size):
        yield items[start:start + size]


async def check_redis(client, ticker: str, tf: str) -> None:
    name = ticker_name(ticker)
    opens = await client.zrevrange(index_key(tf, name), 0, 1)
    if not opens:
        raise ValueError(f"No {tf} bar of {name} in Redis.")
    for member in opens:
        key = bar_key(tf, name, int(member))
        record = {"key": key, "bar_open_wib": datetime.fromtimestamp(int(member), JAKARTA).isoformat(),
                  "ttl_s": await client.ttl(key), **(await client.hgetall(key))}
        print(json.dumps(record, ensure_ascii=False))


COMPARE_FIELDS = ("open", "high", "low", "close", "volume")


def compare_bars(redis_bars: dict[int, dict[str, str]], pg_bars: dict[int, dict[str, Any]]) -> dict[str, Any]:
    """Closed Redis bars against the crons' rows, both keyed by bar open (Unix s). Values equal within 1e-9 relative
    (Redis keeps floats, Postgres numeric); an index volume is "null" in Redis and NULL in Postgres."""
    def same(a: Any, b: Any) -> bool:
        if a in (None, NO_VALUE) or b in (None, NO_VALUE):
            return a in (None, NO_VALUE) and b in (None, NO_VALUE)
        x, y = float(a), float(b)
        return abs(x - y) <= 1e-9 * max(1.0, abs(x), abs(y))

    closed = {bar: f for bar, f in redis_bars.items() if f.get("status") == "closed"}
    differing = []
    for bar in sorted(set(closed) & set(pg_bars)):
        diff = {k: [closed[bar].get(k), str(pg_bars[bar][k]) if pg_bars[bar][k] is not None else None]
                for k in COMPARE_FIELDS if not same(closed[bar].get(k), pg_bars[bar][k])}
        if diff:
            differing.append({"bar_open_wib": datetime.fromtimestamp(bar, JAKARTA).strftime("%H:%M"), **diff})
    wib = lambda bars: [datetime.fromtimestamp(b, JAKARTA).strftime("%H:%M") for b in sorted(bars)]
    return {
        "postgres_bars": len(pg_bars), "redis_bars": len(redis_bars), "redis_closed": len(closed),
        "redis_not_closed": wib(set(redis_bars) - set(closed)),
        "missing_in_redis": wib(set(pg_bars) - set(redis_bars)),
        "missing_in_postgres": wib(set(closed) - set(pg_bars)),
        "matching": len(set(closed) & set(pg_bars)) - len(differing), "differing": differing,
    }


def postgres_bars(connection, ticker: str, tf: str, session: Date) -> dict[int, dict[str, Any]]:
    """The crons' rows of a session keyed like Redis: the daily bar by TradingView's own bar time (source_bar_time)."""
    if tf == "D":
        rows = connection.execute(
            'SELECT extract(epoch FROM source_bar_time)::bigint, open, high, low, close, volume '
            'FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = %s AND date = %s', (ticker, session)).fetchall()
    else:
        rows = connection.execute(
            "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume "
            "FROM public.price_stock_idx_intraday WHERE ticker = %s AND timeframe = %s AND session_date = %s",
            (ticker, tf, session)).fetchall()
    return {r[0]: dict(zip(COMPARE_FIELDS, r[1:])) for r in rows}


async def compare(client, ticker: str, day: str, tf: str) -> dict[str, Any]:
    import psycopg

    name = ticker_name(ticker)
    session = Date.fromisoformat(day)
    start = int(datetime(session.year, session.month, session.day, tzinfo=JAKARTA).timestamp())
    redis_bars: dict[int, dict[str, str]] = {}
    for member in await client.zrangebyscore(index_key(tf, name), start, start + 86399):
        redis_bars[int(member)] = await client.hgetall(bar_key(tf, name, int(member)))
    with psycopg.connect(required_env("DATABASE_URL"), connect_timeout=8, options=READ_ONLY) as connection:
        pg = postgres_bars(connection, name, tf, session)
    return {"ticker": name, "timeframe": tf, "session_date": day, **compare_bars(redis_bars, pg)}


# The daily check (tahap 1, 1.6: "candle tutup di Redis dibandingkan dengan price_stock_idx_intraday dan
# Price_Stock_Indonesia_IDX; selisih dilaporkan ke Telegram"). One read per timeframe for the whole scope: the intraday
# rows through the primary key (ticker, timeframe, bar_time) with the scope's tickers (5m of 2026-12-10: 906 index
# searches, 4,184 buffers, 414 ms), the daily rows through the date index (898 rows, 0.4 ms).
CHECK_SOURCE = "IDX_Redis_Check"
CHECK_KINDS = ("differing", "missing_in_redis", "missing_in_postgres", "not_closed")
CHECK_ITEMS = 25
CHECK_TOTALS = ("tickers", "postgres_bars", "redis_closed", "matching", *CHECK_KINDS)
SESSION_INTRADAY_SQL = (
    "SELECT ticker, extract(epoch FROM bar_time)::bigint, open, high, low, close, volume "
    "FROM public.price_stock_idx_intraday "
    "WHERE timeframe = %s AND ticker = ANY(%s) AND bar_time >= %s AND bar_time < %s")
SESSION_DAILY_SQL = (
    'SELECT ticker, extract(epoch FROM source_bar_time)::bigint, open, high, low, close, volume '
    'FROM public."Price_Stock_Indonesia_IDX" WHERE date = %s AND ticker = ANY(%s)')


def session_window(session: Date) -> tuple[int, int]:
    start = int(datetime(session.year, session.month, session.day, tzinfo=JAKARTA).timestamp())
    return start, start + 86399


def scope_tickers(scope: Scope, tf: str) -> list[str]:
    return sorted(s.ticker for s in (scope.daily if tf == "D" else scope.intraday))


async def redis_session_bars(client, tf: str, tickers: list[str], session: Date,
                             chunk: int = 200) -> dict[str, dict[int, dict[str, str]]]:
    """Every bar of a session in Redis for the tickers, read through the bar index (never SCAN), in pipelines."""
    start, end = session_window(session)
    found: dict[str, dict[int, dict[str, str]]] = {}
    for first in range(0, len(tickers), chunk):
        names = tickers[first:first + chunk]
        pipe = client.pipeline(transaction=False)
        for name in names:
            pipe.zrangebyscore(index_key(tf, name), start, end)
        wanted = [(name, int(member)) for name, members in zip(names, await pipe.execute()) for member in members]
        if not wanted:
            continue
        pipe = client.pipeline(transaction=False)
        for name, bar in wanted:
            pipe.hgetall(bar_key(tf, name, bar))
        for (name, bar), row in zip(wanted, await pipe.execute()):
            if row:
                found.setdefault(name, {})[bar] = row
    return found


def postgres_session_bars(connection, tf: str, tickers: list[str],
                          session: Date) -> dict[str, dict[int, dict[str, Any]]]:
    if tf == "D":
        rows = connection.execute(SESSION_DAILY_SQL, (session, tickers)).fetchall()
    else:
        start, end = session_window(session)
        rows = connection.execute(SESSION_INTRADAY_SQL, (
            tf, tickers, datetime.fromtimestamp(start, JAKARTA), datetime.fromtimestamp(end + 1, JAKARTA))).fetchall()
    found: dict[str, dict[int, dict[str, Any]]] = {}
    for ticker, bar, *values in rows:
        if bar is not None:
            found.setdefault(str(ticker), {})[int(bar)] = dict(zip(COMPARE_FIELDS, values))
    return found


def check_report(session: Date, tickers_of: dict[str, list[str]],
                 redis_by_tf: dict[str, dict[str, dict[int, dict[str, str]]]],
                 pg_by_tf: dict[str, dict[str, dict[int, dict[str, Any]]]]) -> dict[str, Any]:
    """The check's report: totals per timeframe and the (ticker, timeframe, kind) items with a count and the first bar
    (HH:MM WIB), at most CHECK_ITEMS of them, largest counts first. Only closed Redis bars are compared (compare_bars)."""
    timeframes: dict[str, dict[str, int]] = {}
    items: list[dict[str, Any]] = []
    for tf in TIMEFRAMES:
        totals = dict.fromkeys(CHECK_TOTALS, 0)
        totals["tickers"] = len(tickers_of[tf])
        for name in tickers_of[tf]:
            result = compare_bars(redis_by_tf[tf].get(name, {}), pg_by_tf[tf].get(name, {}))
            totals["postgres_bars"] += result["postgres_bars"]
            totals["redis_closed"] += result["redis_closed"]
            totals["matching"] += result["matching"]
            found = {"differing": [d["bar_open_wib"] for d in result["differing"]],
                     "missing_in_redis": result["missing_in_redis"],
                     "missing_in_postgres": result["missing_in_postgres"], "not_closed": result["redis_not_closed"]}
            for kind in CHECK_KINDS:
                totals[kind] += len(found[kind])
                if found[kind]:
                    items.append({"ticker": name, "tf": tf, "kind": kind, "count": len(found[kind]),
                                  "first": min(found[kind])})
        timeframes[tf] = totals
    items.sort(key=lambda item: (-item["count"], TIMEFRAMES.index(item["tf"]), item["ticker"], item["kind"]))
    return {"session_date": session.isoformat(), "run_time": datetime.now(JAKARTA).strftime("%Y-%m-%d %H:%M"),
            "error": None, "timeframes": timeframes, "items": items[:CHECK_ITEMS],
            "more_items": max(0, len(items) - CHECK_ITEMS)}


def check_problems(report: dict[str, Any]) -> int:
    if report["error"] is not None:
        return 1
    return sum(totals[kind] for totals in report["timeframes"].values() for kind in CHECK_KINDS)


async def daily_check(client, scope: Scope, session: Date) -> dict[str, Any] | None:
    """The session's report, or None when Postgres holds no daily candle of that date (a weekend or a holiday)."""
    import psycopg

    tickers_of = {tf: scope_tickers(scope, tf) for tf in TIMEFRAMES}

    def read_postgres() -> dict[str, dict[str, dict[int, dict[str, Any]]]] | None:
        with psycopg.connect(required_env("DATABASE_URL"), connect_timeout=8, options=READ_ONLY) as connection:
            daily = postgres_session_bars(connection, "D", tickers_of["D"], session)
            if not daily:
                return None
            return {"D": daily, **{tf: postgres_session_bars(connection, tf, tickers_of[tf], session)
                                   for tf in TIMEFRAMES if tf != "D"}}

    pg_by_tf = await asyncio.to_thread(read_postgres)
    if pg_by_tf is None:
        return None
    redis_by_tf = {tf: await redis_session_bars(client, tf, tickers_of[tf], session) for tf in TIMEFRAMES}
    return check_report(session, tickers_of, redis_by_tf, pg_by_tf)


def check_execution_id(session: Date, manual_at: datetime | None = None) -> str:
    if manual_at is None:
        return f"idx-redis-check-{session.isoformat()}"
    return f"idx-redis-check-manual-{session.isoformat()}-{manual_at.strftime('%H%M')}"


NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)      # seconds between the tries: about 3 minutes, telegram-monitor's wake (ERRORS M662, one schedule in every sender)


def send_notice(source: str, execution_id: str, details: dict[str, Any]) -> bool:
    """One notice to telegram-monitor (`source`: the day's check, the watch); the URL and the secret are never printed."""
    import urllib.request

    url = os.environ.get("TELEGRAM_NOTIFY_URL", "").strip()
    secret = os.environ.get("TELEGRAM_NOTIFY_SECRET", "").strip()
    if not url or not secret:
        LOG.warning("notice_not_sent source=%s reason=not_configured", source)
        return False
    body = json.dumps({"source_table": source, "execution_id": execution_id, "details": details}).encode()
    for attempt in range(len(NOTIFY_RETRY_DELAYS) + 1):
        try:
            request = urllib.request.Request(url, data=body, method="POST",
                                             headers={"Content-Type": "application/json", "X-Notify-Secret": secret})
            with urllib.request.urlopen(request, timeout=20):
                LOG.info("notice_sent source=%s id=%s attempt=%d", source, execution_id, attempt + 1)
                return True
        except Exception as exc:  # noqa: BLE001 - the URL and the secret are never printed
            LOG.warning("notice_failed source=%s attempt=%d error=%s", source, attempt + 1, type(exc).__name__)
            if attempt < len(NOTIFY_RETRY_DELAYS):
                time.sleep(NOTIFY_RETRY_DELAYS[attempt])
    return False


def watch_details(event: str, now_s: float, last_frame_ms: int, stats: "Stats") -> tuple[str, dict[str, Any]]:
    """The execution id and the details of a watch notice (telegram-monitor parse_redis_watch reads exactly these)."""
    local = datetime.fromtimestamp(now_s, JAKARTA)
    last = datetime.fromtimestamp(last_frame_ms / 1000, JAKARTA)
    return (f"idx-redis-watch-{event}-{local.date().isoformat()}-{local.strftime('%H%M')}",
            {"event": event, "at": local.strftime("%Y-%m-%d %H:%M:%S"), "last_frame": last.strftime("%H:%M:%S"),
             "silent_s": max(0, int(now_s - last_frame_ms / 1000)), "sockets_open": stats.sockets_open,
             "sockets_planned": stats.sockets_planned, "reconnects": stats.reconnects})


async def silence_watch(state: "State", stats: "Stats", every_s: float = 10, clock=time.time) -> None:
    """Every `every_s` seconds, silence_event on the session of the first series that has one; a notice per event."""
    silent_since = None
    while True:
        await asyncio.sleep(every_s)
        hours = next((s.hours for s in state.series.values() if getattr(s, "hours", None)), None)
        now = clock()
        event, silent_since = silence_event(hours, now, stats.last_frame_ms, silent_since)
        if event:
            LOG.warning("watch_%s last_frame_ms=%d sockets_open=%d", event, stats.last_frame_ms, stats.sockets_open)
            execution_id, details = watch_details(event, now, stats.last_frame_ms, stats)
            await asyncio.to_thread(send_notice, WATCH_SOURCE, execution_id, details)


def check_summary(report: dict[str, Any]) -> str:
    return " ".join(f"{tf}={t['matching']}/{t['postgres_bars']}" + "".join(
        f",{kind}={t[kind]}" for kind in CHECK_KINDS if t[kind]) for tf, t in report["timeframes"].items())


async def check_loop(client, scope: Scope, at: tuple[int, int]) -> None:
    """Every day at IDX_CHECK_AT (Jakarta), after the crons (17:00, 17:30) and the publisher (19:00, 19:30): the session's
    check, logged; Telegram only when something differs or the check itself failed."""
    while True:
        await asyncio.sleep(seconds_to_next(datetime.now(JAKARTA), at) + 1)
        session = datetime.now(JAKARTA).date()
        try:
            report = await daily_check(client, scope, session)
        except Exception as exc:  # noqa: BLE001 - a failed check is reported, the feeds go on
            LOG.warning("check_failed session=%s error=%s", session, type(exc).__name__)
            report = {"session_date": session.isoformat(), "run_time": datetime.now(JAKARTA).strftime("%Y-%m-%d %H:%M"),
                      "error": type(exc).__name__, "timeframes": {}, "items": [], "more_items": 0}
        if report is None:
            LOG.info("check_skipped session=%s reason=no_daily_candles", session)
            continue
        problems = check_problems(report)
        LOG.info("check_done session=%s problems=%d %s", session, problems,
                 check_summary(report) if report["error"] is None else f"error={report['error']}")
        if problems:
            await asyncio.to_thread(send_notice, CHECK_SOURCE, check_execution_id(session), report)


async def run_feeds(url: str) -> None:
    from redis.asyncio import Redis
    from redis.exceptions import RedisError

    ttl_s = positive_env("REDIS_CANDLE_TTL_S", 2 * 86400)
    per_socket = positive_env("TV_SERIES_PER_SOCKET", 50)
    max_sockets = positive_env("TV_MAX_SOCKETS", 60)
    stagger_s = positive_env("TV_STAGGER_MS", 500) / 1000
    reload_at = reload_time(os.getenv("IDX_RELOAD_AT", "08:30"))
    check_at = reload_time(os.getenv("IDX_CHECK_AT", "20:30"), "IDX_CHECK_AT")
    reader = reader_account()
    scope = await asyncio.to_thread(load_scope)
    state, stats = State(), Stats()
    async with Redis.from_url(url, decode_responses=True, socket_timeout=5, socket_connect_timeout=5,
                              max_connections=max_sockets + 8) as client:
        await client.ping()
        if reader is not None:
            await grant_reader(client, *reader)

        async def sink(changes: list[Change]) -> None:
            for part in chunks(changes, WRITE_CHUNK):
                await write_changes(client, part, ttl_s)

        while True:
            native = state.plan(scope)
            shards = plan_shards(native, per_socket, max_sockets)
            held = await restore(client, list(state.series.values()))
            stats.sockets_planned, stats.series = len(shards), len(state.series)
            LOG.info("ready universe=%d skipped=%d daily=%d intraday=%d native_series=%d all_series=%d sockets=%d "
                     "restored_bars=%d ttl_s=%d reader=%s", scope.universe_count, len(scope.skipped), len(scope.daily),
                     len(scope.intraday), len(native), len(state.series), len(shards), held, ttl_s,
                     "on" if reader else "off")
            ended = asyncio.Event()
            try:
                async with asyncio.TaskGroup() as group:
                    for number, shard in enumerate(shards):
                        group.create_task(supervise(state, shard, sink, RedisError, number * stagger_s, stats, ended))
                    group.create_task(sweeper(state, sink, RedisError))
                    group.create_task(heartbeat(client, stats, RedisError, reader))
                    group.create_task(reaper(ended))
                    group.create_task(reload_scope(scope, reload_at))
                    group.create_task(check_loop(client, scope, check_at))
                    group.create_task(silence_watch(state, stats))
            except* ScopeChanged as changed:
                scope = changed.exceptions[0].scope
                LOG.info("scope_changed daily=%d intraday=%d", len(scope.daily), len(scope.intraday))
                release_memory()


async def run(args) -> None:
    if args.verify_universe:
        scope = await asyncio.to_thread(load_scope)
        native = State().plan(scope)
        per_socket = positive_env("TV_SERIES_PER_SOCKET", 50)
        print(json.dumps({
            "universe_count": scope.universe_count, "skipped_count": len(scope.skipped),
            "skipped_preview": list(scope.skipped[:10]), "daily": len(scope.daily), "intraday": len(scope.intraday),
            "intraday_indexes": sorted(s.ticker for s in scope.intraday if s.is_index),
            "daily_only_preview": sorted(s.ticker for s in set(scope.daily) - set(scope.intraday))[:10],
            "native_series": len(native), "sockets": math.ceil(len(native) / per_socket),
        }))
        return

    from redis.asyncio import Redis

    url = required_env("REDIS_URL")
    if args.daily_check:
        session = Date.fromisoformat(args.date) if args.date else datetime.now(JAKARTA).date()
        scope = await asyncio.to_thread(load_scope)
        async with Redis.from_url(url, decode_responses=True, socket_timeout=5, socket_connect_timeout=5) as client:
            report = await daily_check(client, scope, session)
        if report is None:
            raise ValueError(f"No daily candle of {session} in Price_Stock_Indonesia_IDX: nothing to check.")
        print(json.dumps(report, ensure_ascii=False))
        if args.send and not await asyncio.to_thread(
                send_notice, CHECK_SOURCE, check_execution_id(session, datetime.now(JAKARTA)), report):
            raise ValueError("The report was not sent to telegram-monitor (see the log line above).")
        return
    if args.check_redis or args.compare:
        if args.tf not in TIMEFRAMES:
            raise ValueError(f"--tf must be one of {', '.join(TIMEFRAMES)}.")
        async with Redis.from_url(url, decode_responses=True, socket_timeout=5, socket_connect_timeout=5) as client:
            if args.check_redis:
                await check_redis(client, args.check_redis, args.tf)
            else:
                day = args.date or datetime.now(JAKARTA).date().isoformat()
                print(json.dumps(await compare(client, args.compare, day, args.tf), ensure_ascii=False))
        return
    await run_feeds(url)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify-universe", action="store_true", help="Read the scope from Postgres and print its counts.")
    mode.add_argument("--check-redis", metavar="TICKER", help="Read back the two newest bars of a ticker in Redis.")
    mode.add_argument("--compare", metavar="TICKER", help="Compare a session's closed Redis bars with the crons' rows.")
    mode.add_argument("--daily-check", action="store_true",
                      help="The daily check of a session for the whole scope (every timeframe); prints the report.")
    parser.add_argument("--send", action="store_true",
                        help="With --daily-check: also send the report to telegram-monitor, clean or not.")
    parser.add_argument("--tf", default="15m", help="Timeframe for --check-redis and --compare (5m, 15m, 1h, 4h, D).")
    parser.add_argument("--date", metavar="YYYY-MM-DD",
                        help="Session for --compare and --daily-check (default: today in Jakarta).")
    args = parser.parse_args()
    try:
        asyncio.run(run(args))
    except KeyboardInterrupt:
        pass
    except (ImportError, ValueError) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
