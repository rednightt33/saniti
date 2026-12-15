#!/usr/bin/env python3
"""Update daily IDX OHLCV prices from TradingView into Railway PostgreSQL."""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import socket
import string
import sys
import threading
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from typing import Iterable
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlparse
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

import psycopg
from psycopg.types.json import Jsonb
from websocket import WebSocketTimeoutException, create_connection


WS_URL = "wss://data.tradingview.com/socket.io/websocket"
ORIGIN = "https://www.tradingview.com"
JAKARTA = ZoneInfo("Asia/Jakarta")
TIMEFRAME = "1d"
PRICE_TIMEFRAME = "Daily"
PRICE_TABLE = 'public."Price_Stock_Indonesia_IDX"'
UNIVERSE_TABLE = 'public."IDX_Stock_Universe"'
MONITORING_TABLE = 'public."Monitoring_Price_ALL"'
FEATURE04_MONITORING_TABLE = 'public."Monitoring_Feature04"'
PRINT_LOCK = threading.Lock()
RUN_LOCK_KEY = "saniti.idx-price-cron"
RECOVERY_WINDOW_START_MINUTE = 5 * 60 + 45
RECOVERY_WINDOW_END_MINUTE = 6 * 60 + 30
DAILY_WINDOW_START_MINUTE = 16 * 60 + 45
DAILY_WINDOW_END_MINUTE = 17 * 60 + 30
PRICE_COLUMNS = (
    "company_name",
    "ticker",
    "tradingview_symbol",
    "date",
    "open",
    "high",
    "low",
    "close",
    "volume",
    "source",
    "query_date",
    "timeframe",
    "market_code",
    "source_bar_time",
    "market_close_at",
    "is_final",
    "finalized_at",
)


# ERRORS M662 (EXEC-WAKE-FIXES, the user 2026-12-13: "(b) coba ulang ±3 menit di setiap pengirim"): telegram-monitor
# sleeps when idle and a request can be lost while it wakes; the waits between tries cover about 3 minutes (179 s), the
# same in every sender (scripts/tests/test_notify_retry.py). telegram-monitor keeps each execution_id once, so a try
# that reached it before its answer was lost is not sent twice.
NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)


def notify_telegram_monitor(
    execution_id: str,
    *,
    opener=urlopen,
    sleep_fn=time.sleep,
) -> bool:
    """Wake the separate notifier after monitoring data has been committed."""
    notify_url = os.environ.get("TELEGRAM_NOTIFY_URL", "").strip()
    notify_secret = os.environ.get("TELEGRAM_NOTIFY_SECRET", "").strip()
    if not notify_url or not notify_secret:
        print(
            json.dumps(
                {
                    "event": "telegram_notify_skipped",
                    "execution_id": execution_id,
                    "reason": "not_configured",
                }
            ),
            flush=True,
        )
        return False

    payload = json.dumps(
        {
            "source_table": "Monitoring_Price_ALL",
            "execution_id": execution_id,
        }
    ).encode("utf-8")
    attempts = len(NOTIFY_RETRY_DELAYS) + 1          # ERRORS M662: the tries come from the schedule
    timeout = max(1.0, float(os.environ.get("TELEGRAM_NOTIFY_TIMEOUT", "20")))
    last_error = "unknown error"

    for attempt in range(1, attempts + 1):
        request = Request(
            notify_url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-Notify-Secret": notify_secret,
            },
            method="POST",
        )
        try:
            with opener(request, timeout=timeout) as response:
                response.read()
                if 200 <= response.status < 300:
                    print(
                        json.dumps(
                            {
                                "event": "telegram_notify_accepted",
                                "execution_id": execution_id,
                                "attempt": attempt,
                            }
                        ),
                        flush=True,
                    )
                    return True
                last_error = f"HTTP {response.status}"
        except HTTPError as exc:
            last_error = f"HTTP {exc.code}"
            if 400 <= exc.code < 500 and exc.code not in {408, 429}:
                break
        except (URLError, TimeoutError, OSError) as exc:
            last_error = f"{type(exc).__name__}: {exc}"

        if attempt < attempts:
            sleep_fn(NOTIFY_RETRY_DELAYS[attempt - 1])

    print(
        json.dumps(
            {
                "event": "telegram_notify_failed",
                "execution_id": execution_id,
                "attempts": attempts,
                "error": last_error[:500],
            }
        ),
        flush=True,
    )
    return False


@dataclass(frozen=True)
class Symbol:
    ordinal: int
    company_name: str
    ticker: str
    tradingview_symbol: str
    exchange: str
    asset_type: str


@dataclass(frozen=True)
class FetchOutcome:
    symbol: Symbol
    row: dict | None
    latest_date: date | None
    error: str | None
    answered: bool = False   # TradingView answered without a bar on the target date (P2: no trade, not a failure)
    closes: tuple = ()       # (date, close) of every bar TradingView answered, for the scale check (ERRORS M668)


@dataclass(frozen=True)
class MarketSchedule:
    market_code: str
    timezone_name: str
    session_close_local: object
    finality_delay_minutes: int
    correction_lookback_sessions: int

    @property
    def timezone(self) -> ZoneInfo:
        return ZoneInfo(self.timezone_name)


def session_id(prefix: str) -> str:
    suffix = "".join(random.choice(string.ascii_lowercase) for _ in range(12))
    return prefix + suffix


def frame(method: str, params: list) -> str:
    payload = json.dumps({"m": method, "p": params}, separators=(",", ":"))
    return f"~m~{len(payload)}~m~{payload}"


def parse_frames(raw: str | bytes) -> tuple[list[dict], list[str]]:
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8", errors="replace")
    objects: list[dict] = []
    heartbeats: list[str] = []
    position = 0
    while True:
        start = raw.find("~m~", position)
        if start < 0:
            break
        marker_end = raw.find("~m~", start + 3)
        if marker_end < 0:
            break
        try:
            size = int(raw[start + 3 : marker_end])
        except ValueError:
            position = marker_end + 3
            continue
        payload_start = marker_end + 3
        payload = raw[payload_start : payload_start + size]
        position = payload_start + size
        if payload.startswith("~h~"):
            heartbeats.append(f"~m~{len(payload)}~m~{payload}")
        elif payload.startswith("{"):
            try:
                objects.append(json.loads(payload))
            except json.JSONDecodeError:
                continue
    return objects, heartbeats


def proxy_options(disable_proxy: bool) -> dict:
    if disable_proxy:
        return {"http_no_proxy": ["data.tradingview.com"]}
    proxy_url = (
        os.environ.get("WSS_PROXY")
        or os.environ.get("HTTPS_PROXY")
        or os.environ.get("https_proxy")
        or os.environ.get("HTTP_PROXY")
        or os.environ.get("http_proxy")
    )
    if not proxy_url:
        return {}
    if "://" not in proxy_url:
        proxy_url = "http://" + proxy_url
    parsed = urlparse(proxy_url)
    if not parsed.hostname:
        raise ValueError("Proxy URL is invalid")
    options: dict = {
        "http_proxy_host": parsed.hostname,
        "http_proxy_port": parsed.port or 80,
        "proxy_type": "http",
    }
    if parsed.username:
        options["http_proxy_auth"] = (
            unquote(parsed.username),
            unquote(parsed.password or ""),
        )
    return options


def open_socket(timeout: float, disable_proxy: bool):
    return create_connection(
        WS_URL,
        origin=ORIGIN,
        timeout=timeout,
        **proxy_options(disable_proxy),
    )


def start_chart_session(ws) -> str:
    chart_session = session_id("cs_")
    ws.send(frame("set_auth_token", ["unauthorized_user_token"]))
    ws.send(frame("chart_create_session", [chart_session, ""]))
    return chart_session


def as_decimal(value: object, field: str) -> Decimal:
    try:
        result = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ValueError(f"Invalid {field}: {value!r}") from exc
    if not result.is_finite() or result < 0:
        raise ValueError(f"Invalid {field}: {value!r}")
    return result


def validate_price_row(row: dict) -> dict:
    for field in ("open", "high", "low", "close", "volume"):
        if field == "volume" and row.get("security_type") == "index" and row[field] is None:
            continue
        row[field] = as_decimal(row[field], field)
    if not row["low"] <= row["open"] <= row["high"]:
        raise ValueError("OHLC validation failed for open")
    if not row["low"] <= row["close"] <= row["high"]:
        raise ValueError("OHLC validation failed for close")
    return row


def candle_for_target(rows: list[dict], target_date: date) -> dict | None:
    """Return only a candle whose TradingView timestamp resolves to target_date."""
    matching = [row for row in rows if row["date"] == target_date]
    if not matching:
        return None
    return validate_price_row(matching[-1])


# ERRORS M668 (user 2026-12-11: "60 bar, gabung saja dengan pesan telegram Basis harga lawan data broker"): every daily
# request asks SCALE_CHECK_BARS bars. Only the target date's candle is written, as before; the other bars are compared
# with the stored closes. A split, bonus share or rights issue that TradingView applies to its history, on the ex date or
# sessions later, is then found on the day it does, whatever its size (ERRORS D22). It is still one request per ticker;
# only the answer is longer.
SCALE_CHECK_BARS = 60
SCALE_CHECK_MAX_BARS = 4000       # an open break older than the window: bars asked to reach it again (TradingView ~5,000)
SCALE_BREAK_MIN_OLD = 3           # bars at one ratio before a break is named (one odd bar is a revision, not a scale)
SCALE_SAME = 1e-9                 # a ratio this close to 1 is the same close
SCALE_SPREAD = 1e-6               # relative spread of one ratio (intraday_update.scale_check's tolerance before M668)
SCALE_BREAK_TABLE = "public.price_scale_break"


@dataclass(frozen=True)
class ScaleVerdict:
    """scale_break's answer. BREAK: the stored bars up to `old_through` are on another scale (stored = source x ratio)
    and the stored bars after it equal the source: `old_bars` at the ratio, `new_bars` equal after it."""
    verdict: str                  # SAME, BREAK or REVISED
    ratio: float | None = None
    old_through: object = None
    old_bars: int = 0
    new_bars: int = 0
    differing: int = 0


def scale_break(stored: dict, fetched: dict) -> ScaleVerdict:
    """Compare stored closes with the source's on the bars both have (keys in time order: dates or bar times).
    BREAK when at least SCALE_BREAK_MIN_OLD bars differ by one ratio (the median of the differing ratios), they are at
    least half the differing bars, and no bar before the newest of them equals the source. The bars after it may equal
    the source (a window that holds the action, M668) or not exist (a window wholly before it, M667). REVISED: other
    differences (a corrected bar). SAME: none."""
    keys = sorted(k for k in stored if k in fetched and _positive(fetched[k]) and _positive(stored[k]))
    ratios = {k: float(stored[k]) / float(fetched[k]) for k in keys}
    differing = [k for k in keys if abs(ratios[k] - 1) > SCALE_SAME]
    if not differing:
        return ScaleVerdict("SAME", 1.0, new_bars=len(keys))
    ordered = sorted(ratios[k] for k in differing)
    middle = len(ordered) // 2
    ratio = ordered[middle] if len(ordered) % 2 else (ordered[middle - 1] + ordered[middle]) / 2
    old = [k for k in differing if abs(ratios[k] - ratio) <= SCALE_SPREAD * ratio]
    through = old[-1] if old else None
    differ = set(differing)
    equal_before = sum(1 for k in keys if through is not None and k < through and k not in differ)
    if len(old) >= SCALE_BREAK_MIN_OLD and 2 * len(old) >= len(differing) and not equal_before:
        new = sum(1 for k in keys if k > through and k not in differ)
        return ScaleVerdict("BREAK", round(ratio, 6), through, len(old), new, len(differing))
    return ScaleVerdict("REVISED", differing=len(differing))


def _positive(value) -> bool:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return False
    return math.isfinite(number) and number > 0


def open_break_reach(connection: psycopg.Connection) -> dict[str, int]:
    """Bars to ask, per ticker whose open daily break is older than the window, so that the check reaches it again (an
    unrepaired break stays visible, and a repaired one is seen as repaired). {} when none, or when the table is missing."""
    try:
        with connection.transaction():
            rows = connection.execute(
                f"""SELECT b.ticker, count(p.date)::int FROM {SCALE_BREAK_TABLE} b
                      JOIN {PRICE_TABLE} p ON p.ticker = b.ticker AND p.date >= b.old_through
                     WHERE b.timeframe = 'D' AND b.resolved_on IS NULL GROUP BY b.ticker"""
            ).fetchall()
    except psycopg.Error as exc:
        print(json.dumps({"event": "scale_check_reach_skipped", "error": type(exc).__name__}), flush=True)
        return {}
    reach = {ticker: n + SCALE_BREAK_MIN_OLD + 2 for ticker, n in rows}
    return {t: min(SCALE_CHECK_MAX_BARS, n) for t, n in reach.items() if n > SCALE_CHECK_BARS}


def scale_break_changes(verdicts: dict, open_breaks: dict, first_fetched: dict, run_date: date) -> dict:
    """The writes of one check: per ticker its verdict against the open break it may have ({ticker: old_through}).
    -> {"insert": [(ticker, verdict)], "update": [(ticker, verdict)], "resolve": [ticker]}. A SAME verdict resolves an open
    break only when the bars compared reach its old_through (else the check could not see it)."""
    out = {"insert": [], "update": [], "resolve": []}
    for ticker, verdict in sorted(verdicts.items()):
        if verdict.verdict == "BREAK":
            out["update" if ticker in open_breaks else "insert"].append((ticker, verdict))
        elif verdict.verdict == "SAME" and ticker in open_breaks and first_fetched[ticker] <= open_breaks[ticker]:
            out["resolve"].append(ticker)
    return out


def check_scale_breaks(connection: psycopg.Connection, outcomes: list[FetchOutcome], run_date: date,
                       write: bool = True) -> dict:
    """ERRORS M668: the stored daily closes of every answered ticker (indexes have no split adjustment) against the bars
    TradingView sent; the open breaks are kept in price_scale_break, which terminal-publisher reports in the daily
    "Basis harga lawan data broker" Telegram. Never fails the price run: an error is reported in the result."""
    fetched = {o.symbol.ticker: dict(o.closes) for o in outcomes if o.closes and o.symbol.asset_type != "index"}
    if not fetched:
        return {"checked": 0}
    try:
        first = min(min(closes) for closes in fetched.values())
        stored: dict[str, dict] = {}
        with connection.transaction():
            for ticker, day, close in connection.execute(
                f"SELECT ticker, date, close FROM {PRICE_TABLE} WHERE ticker = ANY(%s) AND date >= %s",
                (sorted(fetched), first),
            ).fetchall():
                stored.setdefault(ticker, {})[day] = close
            open_breaks = dict(connection.execute(
                f"SELECT ticker, old_through FROM {SCALE_BREAK_TABLE} WHERE timeframe = 'D' AND resolved_on IS NULL"
            ).fetchall())
            verdicts = {t: scale_break(stored.get(t, {}), closes) for t, closes in fetched.items()}
            changes = scale_break_changes(verdicts, open_breaks, {t: min(c) for t, c in fetched.items()}, run_date)
            if write:
                for ticker, v in changes["insert"]:
                    connection.execute(
                        f"""INSERT INTO {SCALE_BREAK_TABLE} (ticker, timeframe, ratio, old_through, old_bars, new_bars,
                                   first_seen, last_seen, source)
                            VALUES (%s, 'D', %s, %s, %s, %s, %s, %s, 'idx-price-cron')""",
                        (ticker, v.ratio, v.old_through, v.old_bars, v.new_bars, run_date, run_date),
                    )
                for ticker, v in changes["update"]:
                    connection.execute(
                        f"""UPDATE {SCALE_BREAK_TABLE} SET ratio = %s, old_through = %s, old_bars = %s, new_bars = %s,
                                   last_seen = %s, updated_at = now()
                             WHERE ticker = %s AND timeframe = 'D' AND resolved_on IS NULL""",
                        (v.ratio, v.old_through, v.old_bars, v.new_bars, run_date, ticker),
                    )
                for ticker in changes["resolve"]:
                    connection.execute(
                        f"""UPDATE {SCALE_BREAK_TABLE} SET resolved_on = %s, last_seen = %s, updated_at = now()
                             WHERE ticker = %s AND timeframe = 'D' AND resolved_on IS NULL""",
                        (run_date, run_date, ticker),
                    )
        if write:
            connection.commit()
    except psycopg.Error as exc:
        return {"checked": len(fetched), "error": type(exc).__name__}
    breaks = sorted((t, v.ratio, v.old_through.isoformat()) for t, v in verdicts.items() if v.verdict == "BREAK")
    return {"checked": len(fetched), "breaks": breaks[:50], "breaks_total": len(breaks),
            "new": [t for t, _ in changes["insert"]], "resolved": changes["resolve"],
            "revised": sum(1 for v in verdicts.values() if v.verdict == "REVISED"), "written": write}


def request_symbol(
    ws,
    chart_session: str,
    symbol: Symbol,
    bars_requested: int,
    timeout: float,
    query_date: date,
    *,
    resolution: str = "1D",
) -> list[dict]:
    """The series' bars at `resolution` (TradingView: "1D", or minutes such as "5", "15", "60", "240" for the intraday
    loader, EXEC-INTRADAY-IDX); each row carries its Asia/Jakarta date and source_bar_time."""
    alias = f"symbol_{symbol.ordinal}_{random.randrange(1_000_000)}"
    series_id = f"s{symbol.ordinal}"
    definition = "=" + json.dumps(
        {
            "symbol": symbol.tradingview_symbol,
            "adjustment": "none" if symbol.asset_type == "index" else "splits",
            "session": "regular",
        },
        separators=(",", ":"),
    )
    ws.send(frame("resolve_symbol", [chart_session, alias, definition]))
    ws.send(
        frame(
            "create_series",
            [chart_session, series_id, series_id, alias, resolution, bars_requested],
        )
    )

    received: dict[int, dict] = {}
    completed = False
    deadline = time.monotonic() + timeout
    while not completed and time.monotonic() < deadline:
        ws.settimeout(max(0.2, min(5.0, deadline - time.monotonic())))
        try:
            raw = ws.recv()
        except (WebSocketTimeoutException, socket.timeout):
            continue
        objects, heartbeats = parse_frames(raw)
        for heartbeat in heartbeats:
            ws.send(heartbeat)
        for obj in objects:
            method = obj.get("m")
            params = obj.get("p", [])
            if method == "timescale_update" and len(params) >= 2:
                series = params[1].get(series_id, {})
                for point in series.get("s", []):
                    values = point.get("v", [])
                    if len(values) < (5 if symbol.asset_type == "index" else 6) or not isinstance(values[0], (int, float)):
                        continue
                    timestamp = int(values[0])
                    local_date = datetime.fromtimestamp(
                        timestamp, timezone.utc
                    ).astimezone(JAKARTA).date()
                    received[timestamp] = {
                        "company_name": symbol.company_name,
                        "ticker": symbol.ticker,
                        "tradingview_symbol": symbol.tradingview_symbol,
                        "date": local_date,
                        "open": values[1],
                        "high": values[2],
                        "low": values[3],
                        "close": values[4],
                        "volume": values[5] if len(values) > 5 else None,
                        "security_type": symbol.asset_type,
                        "source": "TradingView",
                        "query_date": query_date,
                        "timeframe": PRICE_TIMEFRAME,
                        "source_bar_time": datetime.fromtimestamp(timestamp, timezone.utc),
                    }
            elif method == "series_completed" and series_id in params:
                completed = True
            elif method in {"critical_error", "series_error"}:
                raise RuntimeError(json.dumps(params, ensure_ascii=False))

    try:
        ws.send(frame("remove_series", [chart_session, series_id]))
    except Exception:
        pass
    if not completed:
        raise TimeoutError(f"Timed out after {timeout:g}s")
    return [received[key] for key in sorted(received)]


def read_universe(connection: psycopg.Connection) -> list[Symbol]:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT "Company Name", "Ticker", "TradingView Symbol",
                   "Exchange", "Security Type"
            FROM {UNIVERSE_TABLE}
            ORDER BY "Ticker"
            """
        )
        rows = cursor.fetchall()

    symbols: list[Symbol] = []
    seen_tickers: set[str] = set()
    for company_name, ticker, tv_symbol, exchange, asset_type in rows:
        ticker_text = str(ticker).strip().upper()
        tv_text = str(tv_symbol).strip().upper()
        if not ticker_text or not tv_text or ticker_text in seen_tickers:
            continue
        seen_tickers.add(ticker_text)
        symbols.append(
            Symbol(
                ordinal=len(symbols) + 1,
                company_name=str(company_name).strip(),
                ticker=ticker_text,
                tradingview_symbol=tv_text,
                exchange=str(exchange).strip() or "IDX",
                asset_type=str(asset_type).strip() or "UNSPECIFIED",
            )
        )
    if not symbols:
        raise RuntimeError("IDX_Stock_Universe contains no usable symbols")
    return symbols


def read_market_schedule(connection: psycopg.Connection) -> MarketSchedule:
    row = connection.execute(
        """
        SELECT market_code,timezone_name,session_close_local,
               finality_delay_minutes,correction_lookback_sessions
        FROM public."Equity_Market_Schedule"
        WHERE market_code='IDX' AND enabled
        """
    ).fetchone()
    if row is None:
        raise RuntimeError("Enabled IDX market schedule is absent")
    schedule = MarketSchedule(*row)
    _ = schedule.timezone
    return schedule


def market_close_at(schedule: MarketSchedule, session_date: date) -> datetime:
    return datetime.combine(
        session_date, schedule.session_close_local, schedule.timezone
    ).astimezone(timezone.utc)


def latest_completed_session(schedule: MarketSchedule, now: datetime) -> date:
    local_now = now.astimezone(schedule.timezone)
    candidate = local_now.date()
    while candidate.weekday() >= 5:
        candidate -= timedelta(days=1)
    final_after = datetime.combine(
        candidate, schedule.session_close_local, schedule.timezone
    ) + timedelta(minutes=schedule.finality_delay_minutes)
    if local_now < final_after:
        candidate = previous_weekday(candidate)
    return candidate


def partition(items: list[Symbol], count: int) -> list[list[Symbol]]:
    count = min(count, len(items))
    base, extra = divmod(len(items), count)
    chunks: list[list[Symbol]] = []
    start = 0
    for index in range(count):
        size = base + (1 if index < extra else 0)
        chunks.append(items[start : start + size])
        start += size
    return chunks


def fetch_worker(
    worker_id: int,
    assignments: list[Symbol],
    target_date: date,
    query_date: date,
    bars_requested: int,
    timeout: float,
    delay: float,
    disable_proxy: bool,
    bars_for: dict[str, int] | None = None,
) -> list[FetchOutcome]:
    outcomes: list[FetchOutcome] = []
    ws = None
    chart_session = None
    for index, symbol in enumerate(assignments, start=1):
        try:
            if ws is None:
                ws = open_socket(timeout, disable_proxy)
                chart_session = start_chart_session(ws)
            result = request_symbol(
                ws,
                chart_session,
                symbol,
                (bars_for or {}).get(symbol.ticker, bars_requested),
                timeout,
                query_date,
            )
            latest_date = max((row["date"] for row in result), default=None)
            closes = tuple((row["date"], row["close"]) for row in result if _positive(row.get("close")))
            row = candle_for_target(result, target_date)
            if row is not None:
                outcomes.append(FetchOutcome(symbol, row, latest_date, None, closes=closes))
            else:
                outcomes.append(
                    FetchOutcome(
                        symbol,
                        None,
                        latest_date,
                        f"No 1D candle for {target_date.isoformat()}",
                        answered=True,
                        closes=closes,
                    )
                )
        except Exception as exc:
            outcomes.append(
                FetchOutcome(symbol, None, None, f"{type(exc).__name__}: {exc}")
            )
            if ws is not None:
                try:
                    ws.close()
                except Exception:
                    pass
            ws = None
            chart_session = None

        if index % 50 == 0 or index == len(assignments):
            with PRINT_LOCK:
                print(
                    json.dumps(
                        {
                            "event": "worker_progress",
                            "worker": worker_id,
                            "processed": index,
                            "assigned": len(assignments),
                        }
                    ),
                    flush=True,
                )
        if delay:
            time.sleep(delay)

    if ws is not None:
        try:
            ws.close()
        except Exception:
            pass
    return outcomes


def fetch_all(
    symbols: list[Symbol],
    target_date: date,
    query_date: date,
    args: argparse.Namespace,
    bars_for: dict[str, int] | None = None,
) -> list[FetchOutcome]:
    chunks = partition(symbols, args.workers)
    outcomes: list[FetchOutcome] = []
    with ThreadPoolExecutor(max_workers=len(chunks)) as executor:
        futures = [
            executor.submit(
                fetch_worker,
                worker_id,
                chunk,
                target_date,
                query_date,
                args.request_bars,
                args.timeout,
                args.delay,
                args.no_proxy,
                bars_for,
            )
            for worker_id, chunk in enumerate(chunks, start=1)
        ]
        for future in as_completed(futures):
            outcomes.extend(future.result())
    outcomes.sort(key=lambda outcome: outcome.symbol.ordinal)
    return outcomes


def group_symbols(symbols: Iterable[Symbol]) -> dict[tuple[str, str], list[Symbol]]:
    grouped: dict[tuple[str, str], list[Symbol]] = {}
    for symbol in symbols:
        grouped.setdefault((symbol.exchange, symbol.asset_type), []).append(symbol)
    return grouped


def summarize_errors(outcomes: Iterable[FetchOutcome]) -> str | None:
    errors = [f"{item.symbol.ticker}: {item.error}" for item in outcomes if item.error]
    if not errors:
        return None
    shown = errors[:5]
    suffix = f"; plus {len(errors) - len(shown)} more" if len(errors) > len(shown) else ""
    return "; ".join(shown)[:3900] + suffix


def gap_text(gaps: list[dict]) -> str | None:
    if not gaps:
        return None
    shown = ", ".join(f"{g['ticker']} {g['date']}" for g in gaps[:10])
    more = f"; plus {len(gaps) - 10} more" if len(gaps) > 10 else ""
    return f"PRICE_GAP: traded on the Regular board (IDX_Broker_Summary) but no price bar: {shown}{more}"


NO_TRADE_LOOKBACK_DAYS = 30


def no_trade_contradictions(connection: psycopg.Connection, target_date: date) -> list[dict]:
    """EXEC-UNIVERSE-BROKER P2: earlier no-trade (date, ticker) pairs that IDX_Broker_Summary, loaded later the same
    evening, shows traded on the Regular board while the price table still has no row: a real gap. Each pair is
    reported once (pairs already in an earlier no_trade_contradicted are left out)."""
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH pairs AS (
                SELECT DISTINCT m.update_for_date AS d, t.ticker
                FROM {MONITORING_TABLE} m, jsonb_array_elements_text(m.no_trade_symbol_list) AS t(ticker)
                WHERE m.update_for_date >= %(target)s::date - {NO_TRADE_LOOKBACK_DAYS} AND m.update_for_date < %(target)s
            ),
            reported AS (
                SELECT (g->>'date')::date AS d, g->>'ticker' AS ticker
                FROM {MONITORING_TABLE} m, jsonb_array_elements(m.no_trade_contradicted) AS g
                WHERE m.update_for_date >= %(target)s::date - {NO_TRADE_LOOKBACK_DAYS}
            )
            SELECT p.d, p.ticker FROM pairs p
            WHERE NOT EXISTS (SELECT 1 FROM {PRICE_TABLE} x WHERE x.ticker = p.ticker AND x.date = p.d)
              AND NOT EXISTS (SELECT 1 FROM reported r WHERE r.d = p.d AND r.ticker = p.ticker)
              AND EXISTS (SELECT 1 FROM public."IDX_Broker_Summary" b WHERE b."Date" = p.d AND b."Symbol" = p.ticker
                          AND b."Market Board" = 'Regular' AND b."Buy Value" > 0)
            ORDER BY 1, 2
            """,
            {"target": target_date},
        )
        return [{"date": d.isoformat(), "ticker": ticker} for d, ticker in cursor.fetchall()]


def price_session_exists(connection: psycopg.Connection, target_date: date) -> bool:
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT EXISTS (SELECT 1 FROM {PRICE_TABLE} WHERE date = %s)", (target_date,))
        return bool(cursor.fetchone()[0])


# EXEC-MCAP: a run without a market value keeps the stored one (a recovery never erases it), unless the close changed:
# a market cap belongs to its close. Free float does not depend on the close. Value and source move together.
MARKET_UPDATES = """
    market_cap = CASE WHEN EXCLUDED.market_cap IS NOT NULL THEN EXCLUDED.market_cap
                      WHEN EXCLUDED.close IS DISTINCT FROM target.close THEN NULL ELSE target.market_cap END,
    market_cap_source = CASE WHEN EXCLUDED.market_cap IS NOT NULL THEN EXCLUDED.market_cap_source
                      WHEN EXCLUDED.close IS DISTINCT FROM target.close THEN NULL ELSE target.market_cap_source END,
    free_float_pct = CASE WHEN EXCLUDED.free_float_pct IS NOT NULL THEN EXCLUDED.free_float_pct
                          ELSE target.free_float_pct END,
    free_float_source = CASE WHEN EXCLUDED.free_float_pct IS NOT NULL THEN EXCLUDED.free_float_source
                             ELSE target.free_float_source END"""


def bulk_upsert_prices(
    connection: psycopg.Connection,
    rows: Iterable[dict],
    target_date: date,
) -> int:
    deduplicated = {(row["ticker"], row["date"]): row for row in rows}
    if not deduplicated:
        return 0

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            CREATE TEMP TABLE price_stock_stage
            (LIKE {PRICE_TABLE} INCLUDING DEFAULTS)
            ON COMMIT DROP
            """
        )
        written = PRICE_COLUMNS + MARKET_COLUMNS
        columns_sql = ", ".join(written)
        with cursor.copy(f"COPY price_stock_stage ({columns_sql}) FROM STDIN") as copy:
            for row in deduplicated.values():
                copy.write_row(tuple(row.get(column) if column in MARKET_COLUMNS else row[column]
                                     for column in written))

        updates = ", ".join(
            f"{column} = EXCLUDED.{column}"
            for column in PRICE_COLUMNS
            if column not in {"ticker", "date"}
        )
        updates = f"{updates}, ingestion_time = EXCLUDED.ingestion_time, {MARKET_UPDATES}"
        cursor.execute(
            f"""
            INSERT INTO {PRICE_TABLE} AS target ({columns_sql}, ingestion_time)
            SELECT {columns_sql}, statement_timestamp()
            FROM price_stock_stage
            ON CONFLICT (ticker, date) DO UPDATE SET {updates}
            """
        )
        cursor.execute(
            f"""
            SELECT COUNT(DISTINCT ticker)
            FROM {PRICE_TABLE}
            WHERE date = %s
              AND ticker = ANY(%s)
            """,
            (target_date, [key[0] for key in deduplicated]),
        )
        verified = cursor.fetchone()[0]
    if verified != len(deduplicated):
        raise RuntimeError(
            f"Database verification failed: expected {len(deduplicated)}, found {verified}"
        )
    return verified


# EXEC-MCAP M2 (the user 2026-12-14: "Go B tapi free float tidak usah aktif dulu di screener. Data freefloat ini good to
# have saja dulu." and "1A 2A 3A 4A Jalankan."; EXEC.md EXEC-MCAP). After the candles, one TradingView quote session (the
# same socket and framing) gives each written stock's share count and float shares of the day, and its quarter/year
# histories. The price row keeps only what a split leaves unchanged (market_cap in IDR, free_float_pct); the share counts
# go to IDX_Shares_History. A snapshot only exists "now", so it is kept only for the session it belongs to: its
# regular_close_time is the target date and its regular close is the candle's close (no older value is labelled today).
# The quote step never fails the price run: on an error the values stay NULL and the run log says why.
MARKET_COLUMNS = ("market_cap", "market_cap_source", "free_float_pct", "free_float_source")
SHARES_TABLE = 'public."IDX_Shares_History"'
QUOTE_NOW_FIELDS = (
    "total_shares_outstanding_calculated", "total_shares_outstanding", "float_shares_outstanding",
    "market_cap_calc", "regular_close", "regular_close_time", "currency_code",
)
QUOTE_HISTORY_FIELDS = (
    "total_shares_outstanding_fq_h", "total_shares_outstanding_fy_h", "float_shares_outstanding_fy_h",
    "fiscal_period_end_fq_h", "fiscal_period_end_fy_h",
)
QUOTE_GROUP = 50
QUOTE_WAIT_SECONDS = 40.0
MARKET_CAP_QUANTUM = Decimal(1)            # whole rupiah
FREE_FLOAT_QUANTUM = Decimal("0.0001")     # percent, four decimals


def fetch_quotes(tv_symbols: list[str], disable_proxy: bool, *, group: int = QUOTE_GROUP,
                 wait: float = QUOTE_WAIT_SECONDS, connect=None) -> dict[str, dict]:
    """TradingView quote values per symbol (upper case), groups of `group` symbols on one socket."""
    connect = connect or (lambda: open_socket(30, disable_proxy))
    got: dict[str, dict] = {}
    ws = connect()
    try:
        ws.send(frame("set_auth_token", ["unauthorized_user_token"]))
        for start in range(0, len(tv_symbols), group):
            part = tv_symbols[start:start + group]
            quote_session = session_id("qs_")
            ws.send(frame("quote_create_session", [quote_session]))
            ws.send(frame("quote_set_fields", [quote_session, *QUOTE_NOW_FIELDS, *QUOTE_HISTORY_FIELDS]))
            ws.send(frame("quote_add_symbols", [quote_session, *part]))
            done: set[str] = set()
            deadline = time.monotonic() + wait
            while len(done) < len(part) and time.monotonic() < deadline:
                ws.settimeout(max(0.2, min(5.0, deadline - time.monotonic())))
                try:
                    raw = ws.recv()
                except (WebSocketTimeoutException, socket.timeout):
                    continue
                objects, heartbeats = parse_frames(raw)
                for heartbeat in heartbeats:
                    ws.send(heartbeat)
                for obj in objects:
                    params = obj.get("p") or []
                    if obj.get("m") == "qsd" and len(params) >= 2 and isinstance(params[1], dict):
                        name = str(params[1].get("n", "")).upper()
                        values = params[1].get("v")
                        # re-check agents_20261215-mcap-r1 R5-N4: one symbol's values that are not a mapping are
                        # skipped (that symbol has no quote), not a failure of every symbol's quote
                        if isinstance(values, dict):
                            got.setdefault(name, {}).update(values)
                    elif obj.get("m") == "quote_completed" and len(params) >= 2:
                        done.add(str(params[1]).upper())
            ws.send(frame("quote_delete_session", [quote_session]))
    finally:
        try:
            ws.close()
        except Exception:
            pass
    return got


def _amount(value) -> Decimal | None:
    """A positive finite number as Decimal, else None."""
    if isinstance(value, bool) or not _positive(value):
        return None
    return Decimal(str(value))


def _session_date(timestamp) -> date | None:
    if isinstance(timestamp, bool) or not isinstance(timestamp, (int, float)) or not math.isfinite(timestamp):
        return None
    return datetime.fromtimestamp(timestamp, timezone.utc).astimezone(JAKARTA).date()


def free_float_percent(float_shares, shares) -> Decimal | None:
    """float / shares x 100 when it lies in (0, 100], else None (a 0 or more than all shares is not a free float)."""
    floated, total = _amount(float_shares), _amount(shares)
    if floated is None or total is None:
        return None
    percent = (floated / total * 100).quantize(FREE_FLOAT_QUANTUM)
    return percent if Decimal(0) < percent <= Decimal(100) else None


def daily_market_values(quote: dict | None, row: dict, target_date: date) -> tuple[dict, dict | None, str | None]:
    """The day's values for one price row: (the MARKET_COLUMNS values, the DAILY IDX_Shares_History row or None, the
    reason the market cap is left out or None)."""
    empty = dict.fromkeys(MARKET_COLUMNS)
    if not quote:
        return empty, None, "no_quote"
    if _session_date(quote.get("regular_close_time")) != target_date:
        return empty, None, "other_session"
    close = _amount(row.get("close"))
    regular_close = _amount(quote.get("regular_close"))
    if close is None or regular_close is None or regular_close != close:
        return empty, None, "close_differs"
    field = next((name for name in ("total_shares_outstanding_calculated", "total_shares_outstanding")
                  if _amount(quote.get(name)) is not None), None)
    shares = _amount(quote.get(field)) if field else None
    floated = _amount(quote.get("float_shares_outstanding"))
    if quote.get("float_shares_outstanding") == 0:
        floated = None
    if shares is None and floated is None:
        return empty, None, "no_shares"
    values = dict(empty)
    if shares is not None:
        values.update(market_cap=(close * shares).quantize(MARKET_CAP_QUANTUM), market_cap_source="TV_DAILY")
        percent = free_float_percent(floated, shares)
        if percent is not None:
            values.update(free_float_pct=percent, free_float_source="TV_DAILY")
    snapshot = {
        "ticker": row["ticker"], "period_type": "DAILY", "period_end": target_date,
        "shares_outstanding": shares, "float_shares": floated, "shares_field": field if shares is not None else None,
        "close_price": regular_close, "market_cap": _amount(quote.get("market_cap_calc")),
    }
    return values, snapshot, None if shares is not None else "no_shares"


def history_rows(ticker: str, quote: dict | None) -> list[dict]:
    """The quarter (FQ) and year (FY) share counts and year float shares of one quote, one row per period end."""
    if not quote:
        return []
    rows: dict[tuple[str, date], dict] = {}
    for period_type, ends_field, shares_field, float_field in (
        ("FQ", "fiscal_period_end_fq_h", "total_shares_outstanding_fq_h", None),
        ("FY", "fiscal_period_end_fy_h", "total_shares_outstanding_fy_h", "float_shares_outstanding_fy_h"),
    ):
        ends = quote.get(ends_field) or []
        shares = quote.get(shares_field) or []
        floats = (quote.get(float_field) or []) if float_field else []
        for index, end in enumerate(ends):
            if isinstance(end, bool) or not isinstance(end, (int, float)) or not math.isfinite(end):
                continue
            period_end = datetime.fromtimestamp(end, timezone.utc).date()
            count = _amount(shares[index]) if index < len(shares) else None
            floated = _amount(floats[index]) if index < len(floats) else None
            if count is None and floated is None:
                continue
            rows[(period_type, period_end)] = {
                "ticker": ticker, "period_type": period_type, "period_end": period_end,
                "shares_outstanding": count, "float_shares": floated,
                "shares_field": shares_field if count is not None else None,
                "close_price": None, "market_cap": None,
            }
    return list(rows.values())


SHARES_COLUMNS = ("ticker", "period_type", "period_end", "shares_outstanding", "float_shares", "shares_field",
                  "close_price", "market_cap")


def write_shares_history(connection: psycopg.Connection, rows: list[dict], fetched_on: date,
                         execution_id: str) -> int:
    """Insert each period whose values differ from its newest stored version (or that has none); a rerun on the same
    day updates that day's version. Returns the rows written."""
    if not rows:
        return 0
    columns = ", ".join(SHARES_COLUMNS)
    with connection.cursor() as cursor:
        cursor.execute(
            f"CREATE TEMP TABLE shares_stage ON COMMIT DROP AS SELECT {columns} FROM {SHARES_TABLE} WITH NO DATA"
        )
        with cursor.copy(f"COPY shares_stage ({columns}) FROM STDIN") as copy:
            for row in rows:
                copy.write_row(tuple(row[column] for column in SHARES_COLUMNS))
        cursor.execute(
            f"""
            INSERT INTO {SHARES_TABLE} ({columns}, fetched_on, source, execution_id)
            SELECT s.ticker, s.period_type, s.period_end, s.shares_outstanding, s.float_shares, s.shares_field,
                   s.close_price, s.market_cap, %s, 'TradingView', %s
            FROM shares_stage s
            LEFT JOIN LATERAL (
                SELECT h.shares_outstanding, h.float_shares, h.fetched_on FROM {SHARES_TABLE} h
                WHERE h.ticker = s.ticker AND h.period_type = s.period_type AND h.period_end = s.period_end
                ORDER BY h.fetched_on DESC LIMIT 1
            ) latest ON true
            WHERE latest.fetched_on IS NULL OR latest.fetched_on = %s
               OR latest.shares_outstanding IS DISTINCT FROM s.shares_outstanding
               OR latest.float_shares IS DISTINCT FROM s.float_shares
            ON CONFLICT (ticker, period_type, period_end, fetched_on) DO UPDATE SET
                shares_outstanding = EXCLUDED.shares_outstanding, float_shares = EXCLUDED.float_shares,
                shares_field = EXCLUDED.shares_field, close_price = EXCLUDED.close_price,
                market_cap = EXCLUDED.market_cap, execution_id = EXCLUDED.execution_id, written_at = now()
            """,
            (fetched_on, execution_id, fetched_on),
        )
        return cursor.rowcount


@dataclass
class MarketStep:
    """What the quote step gave a run: the DAILY and FQ/FY share rows to store, and counts for the log."""
    shares_rows: list
    reasons: dict
    error: str | None = None
    examples: dict = field(default_factory=dict)   # up to 30 tickers per reason a value was left out, for the log


def attach_market_values(rows: list[dict], target_date: date, disable_proxy: bool, *, fetch=fetch_quotes) -> MarketStep:
    """Fill MARKET_COLUMNS on every price row (NULL where nothing applies) and collect the share rows. Never raises."""
    for row in rows:
        row.update(dict.fromkeys(MARKET_COLUMNS))
    stocks = [row for row in rows if row.get("security_type") == "stock"]
    if not stocks:
        return MarketStep([], {})
    try:
        quotes = fetch(sorted({row["tradingview_symbol"].upper() for row in stocks}), disable_proxy)
    except Exception as exc:  # noqa: BLE001  (prices are written without market values)
        return MarketStep([], {"quote_failed": len(stocks)}, f"{type(exc).__name__}: {exc}"[:300])
    shares_rows: list[dict] = []
    reasons: dict[str, int] = {}
    examples: dict[str, list] = {}

    def count(reason, ticker, tally=True):
        if tally:                     # one reason per stock: `reasons` adds up to the stocks (R5-N5)
            reasons[reason] = reasons.get(reason, 0) + 1
        if reason != "market_cap" and len(examples.setdefault(reason, [])) < 30:
            examples[reason].append(ticker)

    # EXEC-MCAP check A-02 (ERRORS M725): the guard covers the parsing of every quote, not only the fetch. A value the
    # parsing cannot take (a count of 1e30, a timestamp out of range, a scalar where a list is due) leaves that stock's
    # market columns NULL ("bad_value") or its period rows out ("bad_history"); the prices are written either way.
    for row in stocks:
        try:
            quote = quotes.get(row["tradingview_symbol"].upper())
        except Exception:  # noqa: BLE001  (a quotes mapping that is not one)
            quote = None
        try:
            values, snapshot, reason = daily_market_values(quote, row, target_date)
        except Exception:  # noqa: BLE001
            values, snapshot, reason = dict.fromkeys(MARKET_COLUMNS), None, "bad_value"
        row.update(values)
        if snapshot is not None:
            shares_rows.append(snapshot)
        try:
            shares_rows.extend(history_rows(row["ticker"], quote))
        except Exception:  # noqa: BLE001
            count("bad_history", row["ticker"], tally=False)     # named in examples; its day's reason is counted below
        count(reason or "market_cap", row["ticker"])
    return MarketStep(shares_rows, reasons, examples=examples)


def market_monitoring(connection: psycopg.Connection, universe: list[Symbol], target_date: date) -> dict:
    """Per (exchange, asset_type) group after the write: symbols with a market cap and a free float on the target date,
    and the tickers that had a market cap on their previous stored session but none now."""
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT p.ticker, p.market_cap IS NOT NULL, p.free_float_pct IS NOT NULL, prev.market_cap IS NOT NULL
            FROM {PRICE_TABLE} p
            LEFT JOIN LATERAL (
                SELECT q.market_cap FROM {PRICE_TABLE} q
                WHERE q.ticker = p.ticker AND q.date < p.date ORDER BY q.date DESC LIMIT 1
            ) prev ON true
            WHERE p.date = %s
            """,
            (target_date,),
        )
        found = cursor.fetchall()
    group_of = {symbol.ticker: (symbol.exchange, symbol.asset_type) for symbol in universe}
    stats: dict[tuple[str, str], dict] = {}
    for ticker, has_cap, has_float, had_cap in found:
        group = group_of.get(ticker)
        if group is None:
            continue
        item = stats.setdefault(group, {"market_cap_symbols": 0, "free_float_symbols": 0, "market_cap_lost_list": []})
        item["market_cap_symbols"] += int(bool(has_cap))
        item["free_float_symbols"] += int(bool(has_float))
        if had_cap and not has_cap:
            item["market_cap_lost_list"].append(ticker)
    for item in stats.values():
        item["market_cap_lost_list"].sort()
    return stats


def store_market_step(connection: psycopg.Connection, market: MarketStep, universe: list[Symbol], records: list[dict],
                      target_date: date, fetched_on: date, execution_id: str) -> None:
    """After the price upsert, in a savepoint of the same transaction: the share rows and the monitoring counts. A
    failure here rolls back only this step (the prices stand) and leaves the counts NULL."""
    try:
        with connection.transaction():
            written = write_shares_history(connection, market.shares_rows, fetched_on, execution_id)
            stats = market_monitoring(connection, universe, target_date)
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"event": "market_store_failed", "error": f"{type(exc).__name__}: {exc}"[:300]}), flush=True)
        return
    for record in records:
        record.update(stats.get((record["exchange"], record["asset_type"]),
                                {"market_cap_symbols": 0, "free_float_symbols": 0, "market_cap_lost_list": []}))
    print(json.dumps({"event": "market_stored", "shares_rows_written": written,
                      "market_cap_symbols": sum(item["market_cap_symbols"] for item in stats.values()),
                      "lost": [t for item in stats.values() for t in item["market_cap_lost_list"]][:50]}), flush=True)


def prepare_feature04_monitoring(
    connection: psycopg.Connection,
    records: list[dict],
    execution_id: str,
) -> None:
    """Open the Feature04 run and bind price triggers to it in this transaction."""
    first = records[0]
    feature_execution_id = f"f04-{execution_id}"
    connection.execute(
        f"""
        INSERT INTO {FEATURE04_MONITORING_TABLE}(
          execution_id,source_execution_id,run_type,trigger_source,update_for_date,
          price_notification_required,eligible_tickers,status,started_at,updated_at)
        VALUES(%s,%s,%s,%s,%s,true,0,'OPEN',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
        ON CONFLICT(execution_id) DO NOTHING
        """,
        (
            feature_execution_id, execution_id, first["run_type"], first["trigger_source"],
            first["update_for_date"],
        ),
    )
    connection.execute(
        "SELECT set_config('saniti.feature04_execution_id',%s,true)",
        (feature_execution_id,),
    )


def seal_feature04_monitoring(connection: psycopg.Connection, execution_id: str) -> None:
    feature_execution_id = f"f04-{execution_id}"
    connection.execute(
        f"""
        UPDATE {FEATURE04_MONITORING_TABLE} AS monitor SET
          eligible_tickers=members.total,
          status=CASE WHEN members.total=0 THEN 'SKIPPED' ELSE 'READY' END,
          sealed_at=CURRENT_TIMESTAMP,
          finished_at=CASE WHEN members.total=0 THEN CURRENT_TIMESTAMP ELSE NULL END,
          updated_at=CURRENT_TIMESTAMP
        FROM (
          SELECT count(*)::int AS total
          FROM public."Monitoring_Feature04_Ticker" WHERE execution_id=%s
        ) members
        WHERE monitor.execution_id=%s
        """,
        (feature_execution_id, feature_execution_id),
    )


def write_monitoring_rows(
    connection: psycopg.Connection,
    records: list[dict],
) -> None:
    sql = f"""
        INSERT INTO {MONITORING_TABLE} (
            execution_id, trigger_source, query_time,
            exchange, asset_type, timeframe, run_type,
            expected_symbols, queried_symbols, updated_symbols, missing_symbols,
            missing_symbol_list, no_trade_symbols, no_trade_symbol_list, no_trade_contradicted,
            update_for_date, run_time, finished_at,
            attempt_count, status, last_error,
            market_cap_symbols, free_float_symbols, market_cap_lost_list, updated_at
        )
        VALUES (
            %(execution_id)s, %(trigger_source)s, %(query_time)s,
            %(exchange)s, %(asset_type)s, %(timeframe)s, %(run_type)s,
            %(expected_symbols)s, %(queried_symbols)s, %(updated_symbols)s,
            %(missing_symbols)s, %(missing_symbol_list)s, %(no_trade_symbols)s,
            %(no_trade_symbol_list)s, %(no_trade_contradicted)s, %(update_for_date)s,
            %(run_time)s, %(finished_at)s, %(attempt_count)s, %(status)s,
            %(last_error)s, %(market_cap_symbols)s, %(free_float_symbols)s, %(market_cap_lost_list)s,
            CURRENT_TIMESTAMP
        )
        ON CONFLICT (execution_id, exchange, asset_type, timeframe)
        DO UPDATE SET
            expected_symbols = EXCLUDED.expected_symbols,
            queried_symbols = EXCLUDED.queried_symbols,
            updated_symbols = EXCLUDED.updated_symbols,
            missing_symbols = EXCLUDED.missing_symbols,
            missing_symbol_list = EXCLUDED.missing_symbol_list,
            no_trade_symbols = EXCLUDED.no_trade_symbols,
            no_trade_symbol_list = EXCLUDED.no_trade_symbol_list,
            no_trade_contradicted = EXCLUDED.no_trade_contradicted,
            query_time = EXCLUDED.query_time,
            run_time = EXCLUDED.run_time,
            finished_at = EXCLUDED.finished_at,
            attempt_count = EXCLUDED.attempt_count,
            status = EXCLUDED.status,
            last_error = EXCLUDED.last_error,
            market_cap_symbols = EXCLUDED.market_cap_symbols,
            free_float_symbols = EXCLUDED.free_float_symbols,
            market_cap_lost_list = EXCLUDED.market_cap_lost_list,
            updated_at = CURRENT_TIMESTAMP
    """
    with connection.cursor() as cursor:
        cursor.executemany(
            sql,
            [
                {
                    **record,
                    "missing_symbol_list": Jsonb(record["missing_symbol_list"]),
                    "no_trade_symbols": record.get("no_trade_symbols", 0),
                    "no_trade_symbol_list": Jsonb(record.get("no_trade_symbol_list", [])),
                    "no_trade_contradicted": Jsonb(record.get("no_trade_contradicted", [])),
                    # EXEC-MCAP: NULL for a run that wrote no price (and before the market step existed)
                    "market_cap_symbols": record.get("market_cap_symbols"),
                    "free_float_symbols": record.get("free_float_symbols"),
                    "market_cap_lost_list": None if record.get("market_cap_lost_list") is None
                    else Jsonb(record["market_cap_lost_list"]),
                }
                for record in records
            ],
        )


# EXEC-PUBLISH-FLOW (user go 2026-11-05: "publisher harus dijalankan setelah proses pengisian table selesai"): a run that
# writes holds this advisory lock (shared) on its connection until the connection closes; terminal-publisher waits until
# no loader holds it (apps/terminal-publisher/publisher.py WRITE_LOCK, the same name). Shared: loaders never wait on each
# other, only the publisher's exclusive try sees them.
PUBLISH_WRITE_LOCK = "terminal_publish_write"


def hold_publish_write_lock(connection) -> None:
    """Hold the publisher's write lock (shared) for the rest of this connection."""
    connection.execute("SELECT pg_advisory_lock_shared(hashtext(%s))", (PUBLISH_WRITE_LOCK,))


def release_publish_write_lock(connection) -> None:
    """Release it before work the publisher does not read (e.g. the intraday feature step)."""
    connection.execute("SELECT pg_advisory_unlock_shared(hashtext(%s))", (PUBLISH_WRITE_LOCK,))


def commit_monitoring_and_notify(
    connection: psycopg.Connection,
    records: list[dict],
    execution_id: str,
) -> None:
    """Persist monitoring first; notification failure must not undo price data."""
    write_monitoring_rows(connection, records)
    connection.commit()
    notify_telegram_monitor(execution_id)


def monitoring_records(
    universe: list[Symbol],
    queried: list[Symbol],
    outcomes: list[FetchOutcome],
    run_type: str,
    target_date: date,
    started_at: datetime,
    finished_at: datetime,
    execution_id: str,
    trigger_source: str,
    query_time: datetime,
    forced_status: str | None = None,
    forced_error: str | None = None,
    session_exists: bool | None = None,
    contradicted: list[dict] | None = None,
) -> list[dict]:
    """EXEC-UNIVERSE-BROKER P2: a symbol TradingView answered without a bar on the target date is "no trade", not
    missing, when the session exists at the provider (another symbol got that date's bar in this run, or the price
    table already holds the date: session_exists). Only failures (errors, timeouts) are missing and make a run PARTIAL.
    contradicted: earlier no-trade pairs IDX_Broker_Summary shows traded on the Regular board (a real gap)."""
    universe_groups = group_symbols(universe)
    if session_exists is None:
        session_exists = any(outcome.row is not None for outcome in outcomes)
    contradicted = contradicted or []
    group_of = {(symbol.ticker): (symbol.exchange, symbol.asset_type) for symbol in universe}
    queried_groups = group_symbols(queried)
    outcome_groups: dict[tuple[str, str], list[FetchOutcome]] = {}
    for outcome in outcomes:
        key = (outcome.symbol.exchange, outcome.symbol.asset_type)
        outcome_groups.setdefault(key, []).append(outcome)

    records: list[dict] = []
    for (exchange, asset_type), expected_group in sorted(universe_groups.items()):
        group_outcomes = outcome_groups.get((exchange, asset_type), [])
        updated = [item for item in group_outcomes if item.row is not None]
        no_trade = [item for item in group_outcomes if item.row is None and item.answered and session_exists]
        no_trade_ids = {id(item) for item in no_trade}
        missing = [item for item in group_outcomes if item.row is None and id(item) not in no_trade_ids]
        gaps = [pair for pair in contradicted if group_of.get(pair["ticker"]) == (exchange, asset_type)]
        queried_count = len(queried_groups.get((exchange, asset_type), []))

        if forced_status:
            status = forced_status
        elif not queried_count:
            status = "SKIPPED"
        elif not missing and not gaps:
            status = "SUCCESS"
        elif not updated and not no_trade and missing:
            status = "FAILED" if run_type == "DAILY" else "NEEDS_REVIEW"
        else:
            status = "PARTIAL" if run_type == "DAILY" else "NEEDS_REVIEW"

        records.append(
            {
                "execution_id": execution_id,
                "trigger_source": trigger_source,
                "query_time": query_time,
                "exchange": exchange,
                "asset_type": asset_type,
                "timeframe": TIMEFRAME,
                "run_type": run_type,
                "expected_symbols": len(expected_group),
                "queried_symbols": queried_count,
                "updated_symbols": len(updated),
                "missing_symbols": len(missing),
                "missing_symbol_list": [item.symbol.ticker for item in missing],
                "no_trade_symbols": len(no_trade),
                "no_trade_symbol_list": [item.symbol.ticker for item in no_trade],
                "no_trade_contradicted": gaps,
                "update_for_date": target_date,
                "run_time": started_at,
                "finished_at": finished_at,
                "attempt_count": 1 if run_type == "DAILY" else 2,
                "status": status,
                "last_error": forced_error or summarize_errors(missing) or gap_text(gaps),
            }
        )
    return records


def get_recovery_symbols(
    connection: psycopg.Connection,
    universe: list[Symbol],
    target_date: date,
) -> list[Symbol]:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH latest_scheduled_daily AS (
                SELECT execution_id
                FROM {MONITORING_TABLE}
                WHERE update_for_date = %s
                  AND run_type = 'DAILY'
                  AND trigger_source = 'SCHEDULED'
                ORDER BY run_time DESC
                LIMIT 1
            )
            SELECT status, missing_symbol_list, no_trade_symbol_list
            FROM {MONITORING_TABLE}
            WHERE execution_id = (SELECT execution_id FROM latest_scheduled_daily)
            """,
            (target_date,),
        )
        rows = cursor.fetchall()

        if rows and all(status in {"SUCCESS", "SKIPPED"} for status, _, no_trade in rows) and not any(
            no_trade for _, _, no_trade in rows
        ):
            return []

        if rows:
            # P2: a no-trade symbol is asked once more by the recovery (a provider bar that came late is caught)
            requested = {
                str(ticker).strip().upper()
                for status, tickers, no_trade in rows
                for ticker in ((tickers or []) if status in {"PARTIAL", "FAILED"} else []) + list(no_trade or [])
            }
        else:
            # If the DAILY process died before it could write monitoring, every
            # universe ticker without a stored target-date row is unverified.
            requested = {symbol.ticker for symbol in universe}

        if not requested:
            return []
        cursor.execute(
            f"""
            SELECT DISTINCT ticker
            FROM {PRICE_TABLE}
            WHERE date = %s
              AND ticker = ANY(%s)
            """,
            (target_date, list(requested)),
        )
        already_present = {str(row[0]).strip().upper() for row in cursor.fetchall()}

    return [
        symbol
        for symbol in universe
        if symbol.ticker in requested and symbol.ticker not in already_present
    ]


def is_already_successful(
    connection: psycopg.Connection,
    target_date: date,
    run_type: str,
    trigger_source: str,
) -> bool:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH latest_execution AS (
                SELECT execution_id
                FROM {MONITORING_TABLE}
                WHERE update_for_date = %s
                  AND run_type = %s
                  AND trigger_source = %s
                ORDER BY run_time DESC
                LIMIT 1
            )
            SELECT COUNT(*) FILTER (WHERE status = 'SUCCESS'), COUNT(*)
            FROM {MONITORING_TABLE}
            WHERE execution_id = (SELECT execution_id FROM latest_execution)
            """,
            (target_date, run_type, trigger_source),
        )
        successful, total = cursor.fetchone()
    return total > 0 and successful == total


def resolve_mode(requested_mode: str, now_jakarta: datetime) -> str:
    if requested_mode != "auto":
        return requested_mode
    minute_of_day = now_jakarta.hour * 60 + now_jakarta.minute
    if RECOVERY_WINDOW_START_MINUTE <= minute_of_day <= RECOVERY_WINDOW_END_MINUTE:
        return "recovery"
    if DAILY_WINDOW_START_MINUTE <= minute_of_day <= DAILY_WINDOW_END_MINUTE:
        return "daily"
    return "manual"


def resolve_trigger_source(mode: str, now_jakarta: datetime) -> str:
    """Infer Run now outside each service's narrow scheduled execution window."""
    minute_of_day = now_jakarta.hour * 60 + now_jakarta.minute
    if mode == "recovery":
        scheduled = RECOVERY_WINDOW_START_MINUTE <= minute_of_day <= RECOVERY_WINDOW_END_MINUTE
    else:
        scheduled = DAILY_WINDOW_START_MINUTE <= minute_of_day <= DAILY_WINDOW_END_MINUTE
    return "SCHEDULED" if scheduled else "MANUAL"


def previous_weekday(current_date: date) -> date:
    candidate = current_date - timedelta(days=1)
    while candidate.weekday() >= 5:
        candidate -= timedelta(days=1)
    return candidate


def try_acquire_run_lock(connection: psycopg.Connection) -> bool:
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(hashtext(%s))", (RUN_LOCK_KEY,))
        return bool(cursor.fetchone()[0])


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--mode", choices=("auto", "daily", "recovery", "manual"), default="auto"
    )
    parser.add_argument("--target-date", type=date.fromisoformat)
    parser.add_argument(
        "--reverify-all",
        action="store_true",
        help="Recovery mode: re-query the full eligible universe for the target session.",
    )
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--request-bars", type=int, default=SCALE_CHECK_BARS,
                        help="bars asked per ticker: the target date's is written, the rest feed the scale check")
    parser.add_argument("--timeout", type=float, default=45)
    parser.add_argument("--delay", type=float, default=0.10)
    parser.add_argument("--no-proxy", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()
    if not 1 <= args.workers <= 16:
        parser.error("--workers must be between 1 and 16")
    if args.request_bars < 1 or args.timeout <= 0 or args.delay < 0 or args.limit < 0:
        parser.error("invalid numeric argument")
    if args.limit and not args.dry_run:
        parser.error("--limit is allowed only with --dry-run")
    return args


def process_exit_code(statuses: Iterable[str]) -> int:
    """Treat reviewable data gaps as a completed cron, not a process failure."""
    return 1 if "FAILED" in statuses else 0


def main() -> int:
    args = parse_args()
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL is required")

    now = datetime.now(timezone.utc)
    now_jakarta = now.astimezone(JAKARTA)
    mode = resolve_mode(args.mode, now_jakarta)
    trigger_source = resolve_trigger_source(mode, now_jakarta)
    run_type = "RECOVERY" if mode == "recovery" else "DAILY"
    started_at = now
    query_date = now_jakarta.date()
    query_time = started_at
    execution_id = str(uuid.uuid4())

    with psycopg.connect(database_url) as connection:
        if not args.dry_run:
            hold_publish_write_lock(connection)
        schedule = read_market_schedule(connection)
        target_date = args.target_date or latest_completed_session(schedule, now)
        close_at = market_close_at(schedule, target_date)
        final_after = close_at + timedelta(minutes=schedule.finality_delay_minutes)
        if now < final_after:
            raise RuntimeError(
                f"Target session {target_date} is not final until {final_after.isoformat()}"
            )
        universe = read_universe(connection)
        if args.limit:
            universe = universe[: args.limit]

        print(
            json.dumps(
                {
                    "event": "run_started",
                    "mode": mode,
                    "trigger_source": trigger_source,
                    "execution_id": execution_id,
                    "target_date": target_date.isoformat(),
                    "market_close_at": close_at.isoformat(),
                    "universe_symbols": len(universe),
                    "scheduled_time_zone": "Asia/Jakarta",
                }
            ),
            flush=True,
        )

        if not try_acquire_run_lock(connection):
            records = monitoring_records(
                universe,
                [],
                [],
                run_type,
                target_date,
                started_at,
                datetime.now(timezone.utc),
                execution_id,
                trigger_source,
                query_time,
                forced_status="SKIPPED",
                forced_error="SKIPPED_BUSY: another IDX price update is still running",
            )
            if not args.dry_run:
                commit_monitoring_and_notify(connection, records, execution_id)
            print(json.dumps({"event": "run_skipped", "reason": "busy"}))
            return 0

        if target_date.weekday() >= 5:
            records = monitoring_records(
                universe,
                [],
                [],
                run_type,
                target_date,
                started_at,
                datetime.now(timezone.utc),
                execution_id,
                trigger_source,
                query_time,
                forced_status="SKIPPED",
                forced_error="Weekend: IDX daily prices were not queried",
            )
            if not args.dry_run:
                commit_monitoring_and_notify(connection, records, execution_id)
            print(json.dumps({"event": "run_skipped", "reason": "weekend"}))
            return 0

        if mode == "recovery" and not args.reverify_all and not args.dry_run and is_already_successful(
            connection, target_date, run_type, trigger_source
        ):
            print(json.dumps({"event": "run_skipped", "reason": "already_successful"}))
            return 0

        queried = (
            universe
            if mode in {"daily", "manual"} or args.reverify_all
            else get_recovery_symbols(connection, universe, target_date)
        )

        if not queried:
            records = monitoring_records(
                universe,
                [],
                [],
                run_type,
                target_date,
                started_at,
                datetime.now(timezone.utc),
                execution_id,
                trigger_source,
                query_time,
                forced_status="SKIPPED",
                forced_error="No missing symbols from the preceding DAILY run",
            )
            if not args.dry_run:
                commit_monitoring_and_notify(connection, records, execution_id)
            print(json.dumps({"event": "run_skipped", "reason": "no_missing_symbols"}))
            return 0

        query_time = datetime.now(timezone.utc)
        scale_checked = mode in {"daily", "manual"}
        reach = open_break_reach(connection) if scale_checked else {}
        outcomes = fetch_all(queried, target_date, query_date, args, reach)
        rows = [outcome.row for outcome in outcomes if outcome.row is not None]
        finalized_at = datetime.now(timezone.utc)
        for row in rows:
            row.update(
                market_code=schedule.market_code,
                market_close_at=close_at,
                is_final=True,
                finalized_at=finalized_at,
            )
        market = attach_market_values(rows, target_date, args.no_proxy)   # EXEC-MCAP M2; never raises
        print(json.dumps({"event": "market_step", "reasons": market.reasons, "shares_rows": len(market.shares_rows),
                          "error": market.error, "examples": market.examples}), flush=True)

        if mode in {"daily", "manual"} and not rows:
            valid_prior_bars = [
                outcome
                for outcome in outcomes
                if outcome.latest_date is not None and outcome.latest_date < target_date
            ]
            if len(valid_prior_bars) >= max(1, int(len(outcomes) * 0.90)):
                records = monitoring_records(
                    universe,
                    queried,
                    outcomes,
                    run_type,
                    target_date,
                    started_at,
                    datetime.now(timezone.utc),
                    execution_id,
                    trigger_source,
                    query_time,
                    forced_status="SKIPPED",
                    forced_error=(
                        "NO_CURRENT_CANDLE: TradingView returned no candle dated "
                        f"{target_date.isoformat()}; older candles were ignored"
                    ),
                )
                if not args.dry_run:
                    commit_monitoring_and_notify(connection, records, execution_id)
                print(json.dumps({"event": "run_skipped", "reason": "non_trading_day"}))
                return 0

        finished_at = datetime.now(timezone.utc)
        session_exists = bool(rows) or price_session_exists(connection, target_date)
        contradicted = no_trade_contradictions(connection, target_date) if mode in {"daily", "manual"} else []
        records = monitoring_records(
            universe,
            queried,
            outcomes,
            run_type,
            target_date,
            started_at,
            finished_at,
            execution_id,
            trigger_source,
            query_time,
            session_exists=session_exists,
            contradicted=contradicted,
        )

        if args.dry_run:
            print(
                json.dumps(
                    {
                        "event": "dry_run_completed",
                        "records": records,
                        "scale_check": check_scale_breaks(connection, outcomes, target_date, write=False)
                        if scale_checked else None,
                        "market_step": {"reasons": market.reasons, "shares_rows": len(market.shares_rows),
                                        "error": market.error},
                    },
                    default=str,
                )
            )
            return 0

        try:
            prepare_feature04_monitoring(connection, records, execution_id)
            verified = bulk_upsert_prices(connection, rows, target_date)
            store_market_step(connection, market, universe, records, target_date, query_date, execution_id)
            seal_feature04_monitoring(connection, execution_id)
            commit_monitoring_and_notify(connection, records, execution_id)
        except Exception as exc:
            connection.rollback()
            failure_records = monitoring_records(
                universe,
                queried,
                [FetchOutcome(symbol, None, None, "Database write failed") for symbol in queried],
                run_type,
                target_date,
                started_at,
                datetime.now(timezone.utc),
                execution_id,
                trigger_source,
                query_time,
                forced_status="FAILED",
                forced_error=f"{type(exc).__name__}: {exc}"[:4000],
            )
            commit_monitoring_and_notify(connection, failure_records, execution_id)
            raise

        if scale_checked:
            # ERRORS M668: after the prices are committed, while the publisher's write lock is still held
            print(json.dumps({"event": "scale_check", **check_scale_breaks(connection, outcomes, target_date)},
                             default=str), flush=True)

        statuses = sorted({record["status"] for record in records})
        summary = {
            "event": "run_completed",
            "mode": mode,
            "trigger_source": trigger_source,
            "execution_id": execution_id,
            "target_date": target_date.isoformat(),
            "expected_symbols": len(universe),
            "queried_symbols": len(queried),
            "updated_symbols": verified,
            "missing_symbols": len(queried) - verified,
            "market_cap_symbols": sum(record.get("market_cap_symbols") or 0 for record in records),
            "free_float_symbols": sum(record.get("free_float_symbols") or 0 for record in records),
            "statuses": statuses,
        }
        print(json.dumps(summary), flush=True)
        return process_exit_code(statuses)


def run_entrypoint(main_fn=main, exit_fn=os._exit) -> None:
    """Flush logs and terminate even if a library leaves background resources open."""
    exit_code = 1
    try:
        exit_code = main_fn()
    except SystemExit as exc:
        exit_code = exc.code if isinstance(exc.code, int) else 1
    except BaseException:
        traceback.print_exc()
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        exit_fn(exit_code)


def main_with_session_audit() -> int:
    """The scheduled recovery (`--mode recovery` without --target-date) is followed by the session audit of
    recovery_window.audit_sessions (EXEC-PRICE-GAP-0917 S7, ERRORS M238): short sessions of the correction window are
    recovered, older ones reported once. A run with --target-date (the audit's own runs) or --dry-run has no audit."""
    code = main()
    args = parse_args()
    if (resolve_mode(args.mode, datetime.now(timezone.utc).astimezone(JAKARTA)) == "recovery"
            and args.target_date is None and not args.dry_run):
        from recovery_window import audit_sessions
        code = max(code, audit_sessions(os.environ["DATABASE_URL"]))
    return code


if __name__ == "__main__":
    run_entrypoint(main_with_session_audit)
