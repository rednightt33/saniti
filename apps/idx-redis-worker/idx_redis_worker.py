"""Read the IDX universe from Postgres and write TradingView 15m candle updates to Redis (pilot).

Source: the user's package idx_redis_pilot (2026-12-07), adapted to the repository's price crons
(apps/idx-price-cron/price_update.py): the scope and the per-type rules come from public."IDX_Stock_Universe",
not from a list in code.
- A row is keyed by its "Ticker"; "TradingView Symbol" is only what is sent to TradingView (IHSG -> IDX:COMPOSITE).
- "Security Type" = 'index' rows are requested without split adjustment and may arrive without volume, as in the
  daily cron; a stock bar still needs a nonnegative volume.
- A universe row with an empty or unsupported TradingView symbol is skipped and counted in the log, not fatal.
"""

import argparse
import asyncio
import json
import logging
import math
import os
import re
import secrets
import time
from collections.abc import Awaitable, Callable, Iterable, Iterator
from dataclasses import dataclass
from datetime import datetime
from heapq import nlargest
from typing import Any
from zoneinfo import ZoneInfo

from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import WebSocketException

SOCKET_URL = "wss://data.tradingview.com/socket.io/websocket?from=chart&type=chart"
ORIGIN = "https://www.tradingview.com"
KEY_PREFIX = "idx:ohlcv:15m"
NO_VALUE = "null"
FRAME_HEADER = re.compile(r"~m~(\d+)~m~")
TV_SYMBOL_PATTERN = re.compile(r"IDX:[A-Z0-9][A-Z0-9._-]*")
TICKER_PATTERN = re.compile(r"[A-Z0-9][A-Z0-9._-]*")
LOG = logging.getLogger("idx-redis-worker")

UNIVERSE_SQL = """
    SELECT "Ticker", "TradingView Symbol", "Security Type"
    FROM public."IDX_Stock_Universe"
    ORDER BY "Ticker"
"""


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
    """IDX_PILOT_TICKERS: a comma list of universe tickers, or ALL."""
    if wanted.strip().upper() == "ALL":
        return list(universe)
    names = sorted({ticker_name(item) for item in wanted.split(",") if item.strip()})
    if not names:
        raise ValueError("Set IDX_PILOT_TICKERS to an IDX ticker list or ALL.")
    by_ticker = {symbol.ticker: symbol for symbol in universe}
    missing = [name for name in names if name not in by_ticker]
    if missing:
        raise ValueError(f"Pilot tickers not usable in IDX_Stock_Universe: {', '.join(missing)}")
    return [by_ticker[name] for name in names]


def load_symbols() -> tuple[list[Symbol], int, list[str]]:
    import psycopg

    url = required_env("DATABASE_URL")
    try:
        with psycopg.connect(
            url, connect_timeout=8,
            options="-c default_transaction_read_only=on -c statement_timeout=10000",
        ) as connection:
            rows = connection.execute(UNIVERSE_SQL).fetchall()
    except psycopg.Error as exc:
        raise ValueError(
            f"Postgres read failed ({type(exc).__name__}). Check DATABASE_URL and SELECT access to "
            'public."IDX_Stock_Universe" ("Ticker", "TradingView Symbol", "Security Type").'
        ) from None

    universe, skipped = parse_universe(rows)
    if not universe:
        raise ValueError("IDX_Stock_Universe returned no usable symbols.")
    if skipped:
        LOG.warning("universe_skipped count=%d tickers=%s", len(skipped), ",".join(skipped[:20]))
    return select_symbols(universe, os.getenv("IDX_PILOT_TICKERS", "BBCA")), len(universe), skipped


@dataclass
class Session:
    symbol: Symbol
    delay_s: int | None = None
    latest_open_s: int | None = None


@dataclass(frozen=True)
class Candle:
    ticker: str
    bar_open_s: int
    opening: float
    high: float
    low: float
    close: float
    volume: float | None
    received_at_ms: int
    feed_delay_s: int | None
    ws_event: str

    @property
    def key(self) -> str:
        return f"{KEY_PREFIX}:{self.ticker}:{self.bar_open_s}"

    def redis_fields(self) -> dict[str, str | int | float]:
        return {
            "bar_open_s": self.bar_open_s,
            "open": self.opening,
            "high": self.high,
            "low": self.low,
            "close": self.close,
            "volume": self.volume if self.volume is not None else NO_VALUE,
            "received_at_ms": self.received_at_ms,
            "feed_delay_s": self.feed_delay_s if self.feed_delay_s is not None else "unknown",
            "ws_event": self.ws_event,
        }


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
    """Same request shape as the daily cron: indexes without split adjustment."""
    return "=" + json.dumps({"symbol": symbol.tv_symbol, "adjustment": "none" if symbol.is_index else "splits"})


async def subscribe(socket: ClientConnection, sessions: dict[str, Session]) -> None:
    await send(socket, "set_auth_token", ["unauthorized_user_token"])
    for session_id, session in sessions.items():
        await send(socket, "chart_create_session", [session_id, ""])
        await send(socket, "resolve_symbol", [session_id, "symbol_1", symbol_definition(session.symbol)])
        await send(socket, "create_series", [session_id, "sds_1", "s1", "symbol_1", "15", 2, ""])


def _number(value: Any) -> bool:
    return type(value) in (int, float) and math.isfinite(value)


def candle_from_values(session: Session, values: list[Any], received_at_ms: int, event: str) -> Candle | None:
    """A bar [time, open, high, low, close, volume]. An index bar may lack volume (stored as NO_VALUE)."""
    values = list(values)[:6]
    if len(values) < 5 or not all(_number(value) for value in values[:5]):
        return None
    stamp, opening, high, low, close = values[:5]
    if stamp <= 0 or int(stamp) != stamp:
        return None
    volume = values[5] if len(values) == 6 else None
    if volume is not None and (not _number(volume) or volume < 0):
        return None
    if volume is None and not session.symbol.is_index:
        return None
    return Candle(session.symbol.ticker, int(stamp), opening, high, low, close, volume,
                  received_at_ms, session.delay_s, event)


def candles_from_event(event: dict[str, Any], sessions: dict[str, Session], received_at_ms: int) -> Iterator[Candle]:
    method = event.get("m")
    params = event.get("p", [])
    if method in {"critical_error", "protocol_error"}:
        raise ValueError(f"TradingView returned {method}.")
    if not params:
        return

    session = sessions.get(params[0])
    if session is None:
        return
    if method in {"symbol_error", "series_error"}:
        LOG.warning("ticker=%s event=%s", session.symbol.ticker, method)
        return
    if method == "symbol_resolved" and len(params) > 2 and isinstance(params[2], dict):
        delay = params[2].get("delay")
        if type(delay) is int and delay >= 0:
            session.delay_s = delay
        LOG.info("ticker=%s tv_symbol=%s feed_delay_s=%s", session.symbol.ticker, session.symbol.tv_symbol,
                 session.delay_s)
        return
    if method not in {"du", "timescale_update"} or len(params) < 2 or not isinstance(params[1], dict):
        return

    series = params[1].get("sds_1") or {}
    dropped = 0
    for bar in series.get("s", []):
        candle = candle_from_values(session, bar.get("v") or [], received_at_ms, method)
        if candle is None:
            dropped += 1
            continue
        yield candle
    if dropped:
        LOG.warning("bar_dropped ticker=%s count=%d event=%s", session.symbol.ticker, dropped, method)


async def read_socket(symbols: list[Symbol], write_candles: Callable[[list[Candle]], Awaitable[None]]) -> None:
    sessions = {"cs_" + secrets.token_hex(6): Session(symbol) for symbol in symbols}
    by_ticker = {session.symbol.ticker: session for session in sessions.values()}
    async with connect(
        SOCKET_URL, origin=ORIGIN, open_timeout=10, close_timeout=5,
        max_queue=8, max_size=512 * 1024,
    ) as socket:
        LOG.info("socket_connected tickers=%d", len(symbols))
        await subscribe(socket, sessions)
        snapshots = pushes = 0
        last_log = 0.0
        while True:
            packet = await asyncio.wait_for(socket.recv(), timeout=60)
            received_at_ms = time.time_ns() // 1_000_000
            pending: dict[str, Candle] = {}
            for message in messages(packet):
                if message.startswith("~h~"):
                    await socket.send(frame(message))
                    continue
                for candle in candles_from_event(json.loads(message), sessions, received_at_ms):
                    pending[candle.key] = candle

            if not pending:
                continue
            await write_candles(list(pending.values()))

            for candle in pending.values():
                session = by_ticker[candle.ticker]
                if candle.ws_event == "du":
                    pushes += 1
                else:
                    snapshots += 1
                if session.latest_open_s is None or candle.bar_open_s > session.latest_open_s:
                    LOG.info(
                        "bar_written key=%s close=%s volume=%s event=%s delay_s=%s",
                        candle.key, candle.close, candle.volume, candle.ws_event, candle.feed_delay_s,
                    )
                    session.latest_open_s = candle.bar_open_s

            now = time.monotonic()
            if now - last_log >= 30:
                LOG.info("scope_tickers=%d redis_snapshots=%d redis_pushes=%d", len(symbols), snapshots, pushes)
                last_log = now


async def supervise(symbols, write_candles, redis_error, stagger_s):
    await asyncio.sleep(stagger_s)
    backoff = 2
    while True:
        started = time.monotonic()
        try:
            await read_socket(symbols, write_candles)
        except (OSError, TimeoutError, ValueError, WebSocketException, redis_error) as exc:
            if time.monotonic() - started >= 60:
                backoff = 2
            LOG.warning("shard_retry tickers=%d reason=%s retry_in_s=%d", len(symbols), type(exc).__name__, backoff)
            await asyncio.sleep(backoff)
            backoff = min(60, backoff * 2)


async def write_redis(client, candles: list[Candle], ttl_s: int) -> None:
    # One bounded batch per frame. HSET replaces the values of the same bar.
    async with client.pipeline(transaction=True) as pipeline:
        for candle in candles:
            pipeline.hset(candle.key, mapping=candle.redis_fields())
            pipeline.expire(candle.key, ttl_s)
        await pipeline.execute()


def plan_shards(symbols: list[Symbol], group_size: int, max_sockets: int) -> list[list[Symbol]]:
    shards = [symbols[i:i + group_size] for i in range(0, len(symbols), group_size)]
    if len(shards) > max_sockets:
        raise ValueError(
            f"{len(symbols)} symbols at {group_size} per socket require {len(shards)} sockets. "
            f"TV_MAX_SOCKETS={max_sockets}. Use a smaller pilot or set measured capacities."
        )
    return shards


async def check_redis(client, ticker: str) -> None:
    name = ticker_name(ticker)
    prefix = f"{KEY_PREFIX}:{name}:"
    latest: list[tuple[int, str]] = []
    async for key in client.scan_iter(match=f"{prefix}*", count=100):
        suffix = key.removeprefix(prefix)
        if suffix.isdigit():
            latest = nlargest(2, {*latest, (int(suffix), key)})
    if not latest:
        raise ValueError(f"No Redis candle found for {name}.")

    for stamp, key in latest:
        fields = await client.hgetall(key)
        record = {
            "key": key,
            "bar_open_wib": datetime.fromtimestamp(stamp, ZoneInfo("Asia/Jakarta")).isoformat(),
            "ttl_s": await client.ttl(key),
            **fields,
        }
        print(json.dumps(record, ensure_ascii=False))


async def run(args) -> None:
    if args.verify_universe:
        symbols, total, skipped = await asyncio.to_thread(load_symbols)
        print(json.dumps({
            "universe_count": total, "skipped_count": len(skipped), "skipped_preview": skipped[:10],
            "selected_count": len(symbols),
            "selected_preview": [f"{s.ticker}={s.tv_symbol}({s.asset_type})" for s in symbols[:10]],
        }))
        return

    from redis.asyncio import Redis
    from redis.exceptions import RedisError

    url = required_env("REDIS_URL")
    if args.check_redis:
        async with Redis.from_url(url, decode_responses=True, socket_timeout=5, socket_connect_timeout=5) as client:
            await check_redis(client, args.check_redis)
        return

    symbols, total, skipped = await asyncio.to_thread(load_symbols)
    ttl_s = positive_env("REDIS_CANDLE_TTL_S", 86400)
    shards = plan_shards(symbols, positive_env("TV_TICKERS_PER_SOCKET", 3), positive_env("TV_MAX_SOCKETS", 1))

    async with Redis.from_url(
        url, decode_responses=True, socket_timeout=5, socket_connect_timeout=5,
        max_connections=len(shards) + 1,
    ) as client:
        await client.ping()
        LOG.info("ready universe=%d skipped=%d selected=%d sockets=%d ttl_s=%d",
                 total, len(skipped), len(symbols), len(shards), ttl_s)

        async def write(candles: list[Candle]) -> None:
            await write_redis(client, candles, ttl_s)

        async with asyncio.TaskGroup() as group:
            for index, shard in enumerate(shards):
                group.create_task(supervise(shard, write, RedisError, index))


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify-universe", action="store_true", help="Read and validate the Postgres universe only.")
    mode.add_argument("--check-redis", metavar="TICKER", help="Read back up to two candles for an IDX ticker.")
    args = parser.parse_args()
    try:
        asyncio.run(run(args))
    except KeyboardInterrupt:
        pass
    except (ImportError, ValueError) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
