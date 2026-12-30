"""EXEC-ASSET-DERIVATIVES, the step `derivatives`: the hourly history of the coins' perpetual contracts and the taker buy of their spot pairs,
from Binance's public archive. derivatives.json names the contract of each asset; everything else is read from the files:

  FUTURES_1H     1h candles (monthly files, the days they lack from the daily ones) with the open interest and ratios at each hour's close
  FUNDING        one row per settlement (monthly files only, so it ends with the last full month)
  SPOT_TAKER_1H  taker buy of the hours asset_price has from the asset's Binance pair

A contract's code can have belonged to another coin: the history before the last quiet spell of over a week that ends at a price more than 3
times away is cut. What is left must follow the asset's own daily closes, else the contract is held and nothing of it is stored. A spot hour is
stored only when its candle is the stored one, in the unit the stored one has. Each series is one transaction and replaces
what was there up to its last hour: the hours after it are the live service's (apps/asset-derivative-feed).

The step `derivatives_5m` adds the same per 5 minutes for coins whose hours are loaded, month by month:

  FUTURES_5M     5m candles and every 5-minute reading; the running funding rate and the liquidations as far back as TradingView has them
  SPOT_TAKER_5M  taker buy of the 5 minutes inside the hours of SPOT_TAKER_1H

The hours are the proof: a day whose candles do not add up to the stored hours is read again from its daily file, and a series that still does
not (over 0.5 % of a month's hours) is held, nothing of it stored.

The step `derivatives_long`, for coins whose 5 minutes are loaded, adds what lies before them of the two figures only TradingView has:

  LONG_CANDLES   the running funding rate and the liquidations per 15 minutes, 30 minutes, hour, 4 hours and day (asset_derivative_long). The source gives
                 a bounded number of candles per timeframe, so each longer one reaches further back (ERRORS M1497)

Its proof is the time both have: a longer candle must be the sum (liquidations) or the last value (funding rate) of its 5 minutes.
"""
from __future__ import annotations

import bisect
import collections
import functools
import json
import math
import multiprocessing
import os
import re
import statistics
import time
import urllib.parse
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO

import psycopg
from psycopg.types.json import Jsonb

import archive
import tv
from archive import DAY, FORMER, Held

HOUR, FIVE, UTC, VENUE = 3600, 300, timezone.utc, "BINANCE"
FILES = os.environ.get("ARCHIVE_BASE", "https://data.binance.vision")
LIST = os.environ.get("ARCHIVE_LIST", "https://s3-ap-northeast-1.amazonaws.com/data.binance.vision")
FUTURES, SPOT = "data/futures/um", "data/spot"
# a pair the archive names otherwise than TradingView (asset_venue.venue_symbol)
ARCHIVE_NAME = {"BIANRENSHENGUSDT": "币安人生USDT"}
TV_NAME = {there: ours for ours, there in ARCHIVE_NAME.items()}
QUIET_DAYS, JUMP = 7, 3.0                          # another coin under the same code (ERRORS M1038)
OFF, OFF_SHARE = 0.10, 0.05                        # a day's close this far from the asset's own; the share of such days that holds a contract
SAME_SHARE = 0.995                                 # spot hours that equal the stored candle
READINGS = ("sum_open_interest", "sum_open_interest_value", "count_long_short_ratio", "count_toptrader_long_short_ratio", "sum_toptrader_long_short_ratio")
Candle = tuple[float, float, float, float, float, float, int, float, float]    # open, high, low, close, volume, value, trades, taker buy, its value


def files(folder: str) -> dict[str, str]:
    """period (2026-11 or 2026-11-30) -> address of every file of a folder. A name without a date is left out (TRBUSDT-metrics-1993.zip)."""
    out, marker = {}, ""
    while True:
        page = archive.get(f"{LIST}?{urllib.parse.urlencode({'prefix': folder, 'marker': marker})}") or b""
        keys = re.findall(r"<Key>([^<]+)</Key>", page.decode())
        for key in keys:
            if m := re.search(r"-(\d{4}-\d\d(?:-\d\d)?)\.zip$", key):
                out[m[1]] = f"{FILES}/{urllib.parse.quote(key)}"
        if b"<IsTruncated>true" not in page or not keys:
            return out
        marker = keys[-1]


def lines(url: str) -> list[list[str]]:
    """The rows of a file, a header included when it has one."""
    packed = archive.get(url)
    if packed is None:
        raise FileNotFoundError(f"not there: {url.rsplit('/', 1)[1]}")
    with zipfile.ZipFile(BytesIO(packed)) as z:                 # checks the CRC
        return [x.replace('"', "").split(",") for x in z.read(z.namelist()[0]).decode().splitlines() if x]


def candle_rows(url: str) -> dict[int, Candle]:
    out = {}
    for x in lines(url):
        if x[0].isdigit():                                      # milliseconds, microseconds on spot since 2025
            out[int(x[0]) // (10 ** 6 if len(x[0]) > 13 else 1000)] = (*map(float, x[1:6]), float(x[7]), int(x[8]), float(x[9]), float(x[10]))
    return out


def by_hour(minutes: dict[int, Candle], step: int = HOUR) -> dict[int, Candle]:
    out: dict[int, list] = {}
    for t, (o, h, low, c, *amounts) in sorted(minutes.items()):
        if amounts[0] > 0:
            g = out.setdefault(t // step * step, [o, h, low, c, 0.0, 0.0, 0, 0.0, 0.0])
            g[1], g[2], g[3] = max(g[1], h), min(g[2], low), c
            g[4:] = [a + b for a, b in zip(g[4:], amounts)]
    return {t: tuple(g) for t, g in out.items()}


def candles(pool, market: str, symbol: str, end: int) -> dict[int, Candle]:
    """Every hour of a pair that closed by `end`, hours without a trade included."""
    def month(url: str) -> dict[int, Candle]:
        rows = candle_rows(url)
        if any(t % HOUR for t in rows):                         # after an outage Binance opened candles off the grid (2018-02-09)
            rows = by_hour(candle_rows(url.replace("/1h/", "/1m/").replace("-1h-", "-1m-")))
        return rows
    out: dict[int, Candle] = {}
    for name in filter(None, (FORMER.get(symbol) if market == SPOT else None, symbol)):
        for rows in pool.map(month, files(f"{market}/monthly/klines/{name}/1h/").values()):
            out |= rows
        have = collections.Counter(t // DAY for t in out)
        short = [url for d, url in files(f"{market}/daily/klines/{name}/1h/").items() if have[day(d)] < 24 and day(d) * DAY < end]
        for rows in pool.map(month, short):                     # the running month, and days a monthly file lacks (26-28 February 2022)
            out |= rows
    return {t: b for t, b in sorted(out.items()) if t + HOUR <= end}


def day(text: str) -> int:
    return int(datetime.fromisoformat(text).replace(tzinfo=UTC).timestamp()) // DAY


def own_since(rows: dict[int, Candle]) -> int | None:
    """The first hour of the coin that trades under this code now."""
    since = before = None
    for t, b in rows.items():
        if b[4] <= 0:
            continue
        if since is None or (t - before[0] > QUIET_DAYS * DAY and not 1 / JUMP < b[0] / before[1] < JUMP):
            since = t
        before = (t, b[3])
    return since


def reading_rows(url: str, step: int = HOUR) -> dict[int, tuple]:
    head, *rows = lines(url)
    at = [head.index(c) for c in READINGS]
    out = {}
    for x in rows:
        if (t := int(datetime.fromisoformat(x[0]).replace(tzinfo=UTC).timestamp())) % step == 0:
            out[t] = tuple(float(x[i] or 0) or None if i < len(x) else None for i in at)
    return out


def readings(pool, contract: str, since: int, end: int) -> dict[int, tuple]:
    """time -> open interest, its value, global, top account and top position ratio, on the hour. The files are not in order of time and some
    hold a row twice. An empty or zero reading is None."""
    out: dict[int, tuple] = {}
    wanted = [u for d, u in files(f"{FUTURES}/daily/metrics/{contract}/").items() if since // DAY <= day(d) <= end // DAY]
    for part in pool.map(reading_rows, wanted):
        out |= part
    return out


def scaled(x: float, by: float) -> float:
    return x if by == 1 else float(f"{x * by:.12g}")


def per_coin(b: Candle, m: int) -> Candle:
    return (*(scaled(x, 1 / m) for x in b[:4]), scaled(b[4], m), b[5], b[6], scaled(b[7], m), b[8])


def futures(conn, pool, item: dict, end: int) -> tuple[list[tuple], dict]:
    """The rows of a contract per one coin, checked against the asset's own daily closes."""
    m = item["multiplier"]
    rows = candles(pool, FUTURES, item["contract"], end)
    since = own_since(rows)
    if since is None:
        return [], {}
    bars = {t: per_coin(b, m) for t, b in rows.items() if t >= since and b[4] > 0}
    closes = {t // DAY: b[3] for t, b in bars.items()}          # the last hour of the day stays
    own = {r[0] // DAY: r[1] for r in conn.execute(
        "SELECT extract(epoch FROM bar_time)::bigint, close FROM asset_price WHERE asset_key = %s AND timeframe = '1D'", (item["asset_key"],))}
    both = [d for d in closes if d in own]
    off = sum(abs(closes[d] / own[d] - 1) > OFF for d in both)
    facts = {"days_compared": len(both), "days_off": off, "cut": since > next(t for t, b in rows.items() if b[4] > 0)}
    if not both or off > OFF_SHARE * len(both):
        raise Held(f"{off} of {len(both)} shared days are over {OFF:.0%} from the asset's own close")
    read = readings(pool, item["contract"], since, end)
    out, none = [], (None,) * 5
    for t, b in bars.items():
        r = read.get(t + HOUR, none)
        out.append((datetime.fromtimestamp(t, UTC), *b[:6], b[7], b[8], r[0] and scaled(r[0], m), *r[1:], item["contract_key"], b[6]))
    return out, facts | {"without_open_interest": sum(x[9] is None for x in out), "without_top_ratio": sum(x[12] is None for x in out)}


def funding(conn, pool, item: dict, end: int) -> tuple[list[tuple], dict]:
    since = conn.execute("SELECT extract(epoch FROM history_since)::bigint FROM asset_derivative_contract WHERE contract_key = %s",
                         (item["contract_key"],)).fetchone()[0]
    out = {}
    for part in pool.map(lines, files(f"{FUTURES}/monthly/fundingRate/{item['contract']}/").values()):
        for x in part:
            if x[0].isdigit():
                t = round(int(x[0]) / 60000) * 60               # a settlement is written some milliseconds after its time
                if since <= t <= end:
                    out[t] = (datetime.fromtimestamp(t, UTC), float(x[2]), item["contract_key"], int(x[1]))
    return [out[t] for t in sorted(out)], {}


def spot(conn, pool, item: dict, end: int) -> tuple[list[tuple], dict]:
    """The hours asset_price has from this pair, in its unit: a coin that changed its unit is scaled as its stored candle was."""
    stored = {r[0]: r[1:] for r in conn.execute(
        "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close FROM asset_price WHERE asset_key = %s AND venue_key = %s AND timeframe = '1h'",
        (item["asset_key"], item["venue_key"]))}
    out, n = [], collections.Counter()
    for t, b in candles(pool, SPOT, ARCHIVE_NAME.get(item["pair"], item["pair"]), end).items():
        if t not in stored or b[4] <= 0:
            continue
        k = archive.unit((t, *b[:5]), stored[t])
        n["compared"] += 1
        if k is None:
            n["hours_off"] += 1
            continue
        n["hours_scaled"] += k != 1
        out.append((datetime.fromtimestamp(t, UTC), scaled(b[4], 1 / k), scaled(b[7], 1 / k), b[5], b[8], item["asset_key"], item["venue_key"], b[6]))
    if len(out) < SAME_SHARE * n["compared"]:
        raise Held(f"{n['hours_off']} of {n['compared']} hours differ from the stored candles")
    return out, {**n, "stored_without_taker": len(stored) - len(out) - n["hours_off"]}


# data set: what reads it, its table, the column that owns its rows, its columns
SETS = {
    "FUTURES_1H": (futures, "asset_derivative_1h", "contract_key", "bar_time, open, high, low, close, volume, volume_usdt, taker_buy_volume, taker_buy_usdt, "
                   "open_interest, open_interest_usdt, global_account_ratio, top_account_ratio, top_position_ratio, contract_key, trades"),
    "FUNDING": (funding, "asset_funding_rate", "contract_key", "funding_time, rate, contract_key, interval_hours"),
    "SPOT_TAKER_1H": (spot, "asset_taker_1h", "asset_key", "bar_time, volume, taker_buy_volume, volume_usdt, taker_buy_usdt, asset_key, venue_key, trades"),
}


def write_log(conn, run_id: str, item: dict, name: str, cutoff: datetime, status: str, rows: int, first, last, facts: dict, error: str | None, began: float) -> None:
    conn.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, rows_written, first_time, last_time, facts, error, seconds) "
                 "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                 (run_id, item["asset_key"], name, item["pair"] if name.startswith("SPOT") else item["contract"], cutoff, status, rows, first, last,
                  Jsonb(facts), error, round(time.monotonic() - began, 1)))


def load(conn, pool, name: str, item: dict, run_id: str, cutoff: datetime) -> dict:
    read, table, owner, columns = SETS[name]
    t0, status, error, rows, facts = time.monotonic(), "FAILED", None, [], {}
    try:
        rows, facts = read(conn, pool, item, int(cutoff.timestamp()))
        status = "SUCCESS" if rows else "EMPTY"
        with conn.transaction():
            when = columns.split(",")[0]
            before = conn.execute("SELECT max(last_time) FROM asset_derivative_log WHERE asset_key = %s AND dataset = %s AND status = 'SUCCESS'",
                                  (item["asset_key"], name)).fetchone()[0]      # what the archive gave before; live rows are later
            had = conn.execute(f"SELECT count(*) FROM {table} WHERE {owner} = %s AND {when} <= %s", (item[owner], before)).fetchone()[0]
            now = sum(r[0] <= before for r in rows) if before else 0
            if now < had:
                raise Held(f"{now} rows where {had} are stored")
            if rows:
                conn.execute(f"DELETE FROM {table} WHERE {owner} = %s AND {when} <= %s", (item[owner], rows[-1][0]))
            if name == "FUTURES_1H" and rows:
                conn.execute("UPDATE asset_derivative_contract SET status = 'active', status_reason = NULL, history_since = %s WHERE contract_key = %s",
                             (rows[0][0], item["contract_key"]))
            with conn.cursor().copy(f"COPY {table} ({columns}) FROM STDIN") as copy:
                for r in rows:
                    copy.write_row(r)
    except Held as e:
        status, error, rows = "HELD", str(e), []
        if name == "FUTURES_1H":                                # a contract that is loaded already keeps its rows and its status
            conn.execute("UPDATE asset_derivative_contract SET status = 'held', status_reason = %s WHERE contract_key = %s AND status <> 'active'",
                         (error, item["contract_key"]))
    except (psycopg.Error, OSError, ValueError, LookupError, zipfile.BadZipFile) as e:
        status, error, rows = "FAILED", f"{type(e).__name__}: {e}"[:300], []
    write_log(conn, run_id, item, name, cutoff, status, len(rows), rows[0][0] if rows else None, rows[-1][0] if rows else None, facts, error, t0)
    return {"asset": item["asset_id"], "set": name, "status": status, "error": error, "rows": len(rows), "seconds": round(time.monotonic() - t0), **facts}


# ---- per 5 minutes ----

SETS_5M = {
    "FUTURES_5M": (FUTURES, "asset_derivative_5m", "contract_key", SETS["FUTURES_1H"][3], "asset_derivative_1h"),
    "SPOT_TAKER_5M": (SPOT, "asset_taker_5m", "asset_key", SETS["SPOT_TAKER_1H"][3], "asset_taker_1h"),
}
LIVE_ONLY = "funding_rate, liquidated_long_volume, liquidated_short_volume, liquidated_long_usdt, liquidated_short_usdt"


def months(pool, market: str, symbol: str, since: int, end: int):
    """(first second of the month, its 5-minute candles, the daily files' candles of given days), oldest first; a day a monthly file lacks comes from its daily one."""
    names = [n for n in (FORMER.get(symbol) if market == SPOT else None, symbol) if n]
    have = [(files(f"{market}/monthly/klines/{n}/5m/"), files(f"{market}/daily/klines/{n}/5m/")) for n in names]
    month = datetime.fromtimestamp(since, UTC).replace(day=1, hour=0, minute=0, second=0)
    while (start := int(month.timestamp())) < end:
        rows: dict[int, Candle] = {}
        mine = lambda got: {t: b for t, b in sorted(got.items()) if since <= t and t + FIVE <= end and b[4] > 0}   # noqa: E731
        for monthly, daily in have:
            if url := monthly.get(f"{month:%Y-%m}"):
                got = candle_rows(url)
                if any(t % FIVE for t in got):                  # after an outage Binance opened candles off the grid
                    got = by_hour(candle_rows(url.replace("/5m/", "/1m/").replace("-5m-", "-1m-")), FIVE)
                rows |= got
            full = collections.Counter(t // DAY for t in rows)
            for part in pool.map(candle_rows, [u for x, u in daily.items() if x[:7] == f"{month:%Y-%m}" and full[day(x)] < DAY // FIVE and day(x) * DAY < end]):
                rows |= part
        yield start, mine(rows), lambda days: mine({t: b for _, daily in have for part in pool.map(candle_rows, [u for x, u in daily.items() if day(x) in days]) for t, b in part.items()})
        month = datetime.fromtimestamp(start + 32 * DAY, UTC).replace(day=1)


def agree(rows: dict[int, Candle], hours: dict[int, tuple], m: int = 1) -> dict[int, float]:
    """hour -> its unit (1, or the power of ten the stored one was scaled by) for the hours whose 5 minutes add up to the stored one.
    `hours`: time -> (volume, value) as stored; `m`: coins per contract."""
    out = {}
    mine = by_hour(rows)
    for t, (volume, value) in hours.items():
        b = mine.get(t)
        k = volume / b[4] / m if b else 0
        unit = 10.0 ** round(math.log10(k)) if k > 0 else 0
        if b and math.isclose(k, unit, rel_tol=1e-9) and (value is None or math.isclose(value, b[5], rel_tol=1e-9)):
            out[t] = unit
    return out


def load_5m(conn, pool, name: str, item: dict, run_id: str, cutoff: datetime) -> dict:
    market, table, owner, columns, hourly = SETS_5M[name]
    t0, key, end, m = time.monotonic(), item[owner], int(cutoff.timestamp()), item["multiplier"] if market == FUTURES else 1
    pair = item["contract"] if market == FUTURES else ARCHIVE_NAME.get(item["pair"], item["pair"])
    written, first, last, before, facts, error, status = 0, None, None, None, collections.Counter(), None, "EMPTY"
    try:
        since = conn.execute(f"SELECT extract(epoch FROM min(bar_time))::bigint FROM {hourly} WHERE {owner} = %s", (key,)).fetchone()[0]
        if since is None:
            raise Held("its hours are not loaded")
        before = conn.execute("SELECT max(last_time) FROM asset_derivative_log WHERE asset_key = %s AND dataset = %s AND status = 'SUCCESS'", (item["asset_key"], name)).fetchone()[0]
        listed = files(f"{FUTURES}/daily/metrics/{pair}/") if market == FUTURES else {}
        hourly_files = files(f"{market}/daily/klines/{pair}/1h/")
        for start, rows, daily in months(pool, market, pair, since, end):
            stop = int(datetime.fromtimestamp(start + 32 * DAY, UTC).replace(day=1).timestamp())
            hours = {r[0]: r[1:] for r in conn.execute(f"SELECT extract(epoch FROM bar_time)::bigint, volume, volume_usdt FROM {hourly} WHERE {owner} = %s AND bar_time >= %s AND bar_time < %s",
                                                       (key, datetime.fromtimestamp(start, UTC), datetime.fromtimestamp(min(stop, end), UTC)))}
            unit = agree(rows, hours, m)
            if wrong := {t // DAY for t in hours.keys() - unit.keys()}:        # a monthly file can be short where the daily one is whole (RAYUSDT, December 2021)
                better = daily(wrong)
                if len(again := agree(better, {t: v for t, v in hours.items() if t // DAY in wrong}, m)) > sum(t // DAY in wrong for t in unit):
                    rows = dict(sorted(({t: b for t, b in rows.items() if t // DAY not in wrong} | better).items()))
                    unit = {t: k for t, k in unit.items() if t // DAY not in wrong} | again
                    facts["days_from_daily_files"] += len(wrong)
                for x in sorted({t // DAY for t in hours.keys() - unit.keys()}):              # the stored hour is the short one when both daily files say so (CVXUSDT, 25 December 2021)
                    if url := hourly_files.get(f"{datetime.fromtimestamp(x * DAY, UTC):%Y-%m-%d}"):
                        proof = {t: (b[4], b[5]) for t, b in candle_rows(url).items() if t in hours and t not in unit and b[4] > 0}
                        for t in agree(better, proof):
                            rows = {k: b for k, b in rows.items() if k // HOUR * HOUR != t} | {k: b for k, b in better.items() if k // HOUR * HOUR == t}
                            unit[t] = collections.Counter(unit.values()).most_common(1)[0][0] if unit else 1.0
                            facts["hours_the_stored_one_is_short"] += 1
                    rows = dict(sorted(rows.items()))
            off = len(hours) - len(unit)
            facts["hours"] += len(hours)
            facts["hours_off"] += off
            if off > (1 - SAME_SHARE) * len(hours):
                raise Held(f"{datetime.fromtimestamp(start, UTC):%Y-%m}: the 5 minutes of {off} of {len(hours)} hours do not add up to the stored hour")
            for t in hours.keys() - unit.keys():                # Binance's own 5m and 1h files differ there, daily and monthly (29 January 2025): no better source, and a hole would be worse
                unit[t] = collections.Counter(unit.values()).most_common(1)[0][0]
            read: dict[int, tuple] = {}
            for part in pool.map(lambda u: reading_rows(u, FIVE), [u for x, u in listed.items() if start // DAY <= day(x) <= min(stop, end) // DAY]):
                read |= part
            out, none = [], (None,) * 5
            for t, b in rows.items():
                if (k := unit.get(t // HOUR * HOUR)) is None:
                    continue
                if market == FUTURES:
                    b, r = per_coin(b, m), read.get(t + FIVE, none)
                    out.append((datetime.fromtimestamp(t, UTC), *b[:6], b[7], b[8], r[0] and scaled(r[0], m), *r[1:], key, b[6]))
                else:
                    out.append((datetime.fromtimestamp(t, UTC), scaled(b[4], k), scaled(b[7], k), b[5], b[8], key, item["venue_key"], b[6]))
            facts["without_open_interest"] += sum(x[9] is None for x in out) if market == FUTURES else 0
            with conn.transaction():
                span = (key, datetime.fromtimestamp(start, UTC), datetime.fromtimestamp(min(stop, end), UTC))
                had = conn.execute(f"SELECT count(*) FROM {table} WHERE {owner} = %s AND bar_time >= %s AND bar_time < %s AND bar_time <= %s", (*span, before)).fetchone()[0]
                if before and sum(r[0] <= before for r in out) < had:
                    raise Held(f"{datetime.fromtimestamp(start, UTC):%Y-%m}: fewer rows than the {had} stored")
                if market == FUTURES:                           # recorded live, in no file
                    conn.execute(f"CREATE TEMP TABLE kept ON COMMIT DROP AS SELECT bar_time, {LIVE_ONLY} FROM {table} WHERE {owner} = %s AND bar_time >= %s AND bar_time < %s "
                                 "AND (funding_rate IS NOT NULL OR liquidated_long_volume IS NOT NULL)", span)
                conn.execute(f"DELETE FROM {table} WHERE {owner} = %s AND bar_time >= %s AND bar_time < %s", span)
                with conn.cursor().copy(f"COPY {table} ({columns}) FROM STDIN") as copy:
                    for r in out:
                        copy.write_row(r)
                if market == FUTURES:
                    conn.execute(f"UPDATE {table} d SET ({LIVE_ONLY}) = (SELECT {LIVE_ONLY} FROM kept k WHERE k.bar_time = d.bar_time) WHERE {owner} = %s "
                                 "AND bar_time IN (SELECT bar_time FROM kept)", (key,))
            if out:
                written, first, last = written + len(out), first or out[0][0], out[-1][0]
        status = "SUCCESS" if written else "EMPTY"
        if written and market == FUTURES:
            facts.update(recent(conn, item, first))
    except Held as e:
        status, error = "HELD", str(e)
    except (psycopg.Error, OSError, ValueError, LookupError, zipfile.BadZipFile) as e:
        status, error = "FAILED", f"{type(e).__name__}: {e}"[:300]
    if status in ("HELD", "FAILED") and written and before is None:             # the months before the bad one: a first load is whole or not there
        written, first, last = 0, None, None
        conn.execute(f"DELETE FROM {table} WHERE {owner} = %s", (key,))
    write_log(conn, run_id, item, name, cutoff, status, written, first, last, dict(facts), error, t0)
    return {"asset": item["asset_id"], "set": name, "status": status, "error": error, "rows": written, "seconds": round(time.monotonic() - t0), **facts}


WITNESS, DARK_S = "BTCUSDT", 6 * HOUR               # Binance's busiest contract: never six hours without a liquidation of it while the source writes them down


def dark_spans(opens, step: int, until: int) -> list[tuple[int, int]]:
    """[from, to) of every stretch of DARK_S or more without a candle of `opens`"""
    t = sorted(set(opens))
    return [(a + step, b) for a, b in zip(t, t[1:] + [until]) if b - a - step >= DARK_S]


THIN, THIN_AROUND = 0.05, 30                        # a day of the witness under this part of its usual share, against the 30 days on either side


def thin_days(forced: dict[int, float], volume: dict[int, float]) -> list[tuple[int, int]]:
    """[from, to) of every day on which the source wrote down a trace of the liquidations and not the day: some hours of it, so it is not dark by `dark_spans`. BTC has two in 2,344 days, at 0.2 %
    and 2.3 % of its usual share of the volume, one of them the fall of FTX, which read as the calmest day of its year (check round 2026-12-30, A3-1-F5); the next lowest is over 5 %"""
    days = [(t, forced.get(t, 0.0) / v) for t, v in sorted(volume.items()) if v and t >= min(forced, default=math.inf)]
    out = []
    for i, (t, x) in enumerate(days):
        around = [y for _, y in days[max(0, i - THIN_AROUND):i] + days[i + 1:i + 1 + THIN_AROUND]]
        if len(around) >= THIN_AROUND and x < THIN * statistics.median(around):
            out.append((t, t + DAY))
    return out


@functools.lru_cache(maxsize=1)
def dark() -> tuple[tuple[int, int], ...]:
    """When TradingView wrote no liquidation down at all (28 June to 1 July 2025, every contract at once): no candle there says "nothing known" and not "nothing
    liquidated" (ERRORS M1525). Read of the busiest contract, in the lengths that reach back; no answer is an error, never "no such time"."""
    out, now = [], int(time.time())
    for timeframe in ("1h", "4h", "1D"):
        step = LONGER[timeframe]
        got = [b for series in ("_LQSELL", "_LQBUY") for b in tv.fetch_bars(f"BINANCE:{WITNESS}.P{series}", timeframe, since=0, page=5000)[0]]
        out += dark_spans([b[0] for b in got], step, now // step * step)
        if timeframe == "1D":                                   # the day that runs is not whole yet
            forced: dict[int, float] = {}
            for b in got:
                forced[b[0]] = forced.get(b[0], 0.0) + (b[5] or 0.0)
            out += thin_days(forced, {b[0]: b[5] for b in tv.fetch_bars(f"BINANCE:{WITNESS}.P", "1D", since=0, page=5000)[0] if b[0] + DAY <= now})
    return tuple(sorted(out))


def told(item: dict, timeframe: str, step: int, since: int, end: int, settled: list[tuple[int, float]]) -> tuple[dict[int, list], int | None, int | None]:
    """What only TradingView has, as far back as an anonymous session reaches: {open of a candle: [running funding rate, liquidated longs, shorts]}, and from when on it has the
    rate and the liquidations (None: that series did not answer). None where it is not known: a rate is carried over candles without one only while what was paid in them
    (`settled`: time, rate) is that rate (XMR, July 2020 to the end of 2021, had one rate carried over 535 days, ERRORS M1525); a stretch in which the source wrote no
    liquidation of any contract."""
    name, m, got = TV_NAME.get(item["contract"], item["contract"]), item["multiplier"], {}
    for series in ("_FR", "_LQSELL", "_LQBUY"):
        try:
            got[series] = tv.fetch_bars(f"BINANCE:{name}.P{series}", timeframe, since=since, page=5000)[0]
        except Exception as e:  # noqa: BLE001 - no such series, no connection
            got[series] = []
            print(json.dumps({"event": "no_series", "asset": item["asset_id"], "series": series, "timeframe": timeframe, "error": type(e).__name__}), flush=True)
    rows = {}
    for a, b in zip(got["_FR"], got["_FR"][1:] + [(end,)]):     # only the candles in which it changed are there: the last one holds
        paid = settled[bisect.bisect_right(settled, (a[0] + step, math.inf)):bisect.bisect_right(settled, (b[0], math.inf))]
        holds = all(abs(rate - a[4]) <= 5e-7 for _, rate in paid)
        rows |= {t: [a[4] if holds or t == a[0] else None, None, None] for t in range(a[0], b[0], step)}
    if got["_LQSELL"] and got["_LQBUY"]:                        # a forced sell closes a long; no candle there: nothing was liquidated
        begin = max(got["_LQSELL"][0][0], got["_LQBUY"][0][0])
        long, short = ({b[0]: scaled(b[5] or 0.0, m) for b in got[x]} for x in ("_LQSELL", "_LQBUY"))
        for t in range(begin, end, step):
            rows.setdefault(t, [None] * 3)[1:] = long.get(t, 0.0), short.get(t, 0.0)
        for a, b in dark():                                     # a candle that touches one is not whole either
            for t in range(max(begin, a // step * step), min(end, b), step):
                rows[t][1:] = None, None
    else:
        begin = None
    return rows, got["_FR"][0][0] if got["_FR"] else None, begin


def settled_rates(conn, key: int) -> list[tuple[int, float]]:
    return conn.execute("SELECT extract(epoch FROM funding_time)::bigint, rate FROM asset_funding_rate WHERE contract_key = %s ORDER BY 1", (key,)).fetchall()


def recent(conn, item: dict, first: datetime) -> dict:
    """What only TradingView has, into the 5 minutes; the live service asks for the last days again."""
    rows, *_ = told(item, "5m", FIVE, int(first.timestamp()), int(time.time()), settled_rates(conn, item["contract_key"]))
    with conn.transaction():                                    # what is recorded already stays
        conn.execute("CREATE TEMP TABLE told (bar_time timestamptz, rate double precision, long double precision, short double precision) ON COMMIT DROP")
        with conn.cursor().copy("COPY told FROM STDIN") as copy:
            for t, r in rows.items():
                copy.write_row((datetime.fromtimestamp(t, UTC), *r))
        conn.execute("ANALYZE told")
        conn.execute("UPDATE asset_derivative_5m d SET funding_rate = coalesce(d.funding_rate, t.rate), liquidated_long_volume = coalesce(d.liquidated_long_volume, t.long), "
                     "liquidated_short_volume = coalesce(d.liquidated_short_volume, t.short) FROM told t WHERE d.contract_key = %s AND d.bar_time = t.bar_time", (item["contract_key"],))
    r = conn.execute("SELECT count(funding_rate), count(liquidated_long_volume) FROM asset_derivative_5m WHERE contract_key = %s", (item["contract_key"],)).fetchone()
    return {"with_funding_rate": r[0], "with_liquidations": r[1]}


# ---- the longer candles before the 5 minutes ----

LONGER = {"15m": 900, "30m": 1800, "1h": HOUR, "4h": 4 * HOUR, "1D": DAY}
SETS_LONG = {"LONG_CANDLES": LONGER}


def differs(conn, key: int, step: int, rows: dict[int, list], rate_from: int, liquid_from: int, end: int) -> tuple[int, int]:
    """(figures compared, figures that differ) of the longer candles that lie whole in the stored 5 minutes."""
    low, near = min(rate_from, liquid_from), lambda a, b: a == b or a is not None and b is not None and math.isclose(a, b, rel_tol=1e-6, abs_tol=1e-12)
    seen = off = 0
    for t, rate, long, short in conn.execute(
            "SELECT extract(epoch FROM bar_time)::bigint / %s * %s AS t, (array_agg(funding_rate ORDER BY bar_time DESC) FILTER (WHERE funding_rate IS NOT NULL))[1], "
            "sum(liquidated_long_volume), sum(liquidated_short_volume) FROM asset_derivative_5m WHERE contract_key = %s AND bar_time >= %s AND bar_time < %s GROUP BY 1",
            (step, step, key, datetime.fromtimestamp(low, UTC), datetime.fromtimestamp(end, UTC))):
        if t not in rows or t + step > end:
            continue
        for since, ours, theirs in ((rate_from, (rate,), rows[t][:1]), (liquid_from, (long, short), rows[t][1:])):
            if t >= since and None not in theirs:
                seen += 1
                off += not all(near(a, b) for a, b in zip(ours, theirs))
    return seen, off


def load_long(conn, _pool, name: str, item: dict, run_id: str, cutoff: datetime) -> dict:
    t0, key, end, status, error, facts, out, reach = time.monotonic(), item["contract_key"], int(cutoff.timestamp()), "EMPTY", None, collections.Counter(), [], []
    try:
        first, *begins = conn.execute("SELECT extract(epoch FROM min(bar_time))::bigint, extract(epoch FROM min(bar_time) FILTER (WHERE funding_rate IS NOT NULL))::bigint, "
                                      "extract(epoch FROM min(bar_time) FILTER (WHERE liquidated_long_volume IS NOT NULL))::bigint FROM asset_derivative_5m WHERE contract_key = %s", (key,)).fetchone()
        if first is None:
            raise Held("its 5 minutes are not loaded")
        rate_from, liquid_from = (end if x is None else x for x in begins)
        settled = settled_rates(conn, key)
        for timeframe, step in LONGER.items():
            rows, *known = told(item, timeframe, step, first, end, settled)
            reach.append((timeframe, *(None if x is None else datetime.fromtimestamp(x, UTC) for x in known)))
            seen, off = differs(conn, key, step, rows, rate_from, liquid_from, end)
            facts["compared"] += seen
            facts["differ"] += off
            for t, (rate, long, short) in sorted(rows.items()):
                if t < first // step * step or t + step > end:
                    continue
                rate, (long, short) = rate if t < rate_from else None, (long, short) if t < liquid_from else (None, None)     # the candle the 5 minutes begin in is whole here only
                if rate is not None or long is not None:
                    out.append((datetime.fromtimestamp(t, UTC), rate, long, short, key, timeframe))
                    facts[timeframe] += 1
        if facts["differ"] > (1 - SAME_SHARE) * facts["compared"]:
            raise Held(f"{facts['differ']} of {facts['compared']} longer figures are not those of their 5 minutes")
        if out:
            status = "SUCCESS"
            columns = "bar_time, funding_rate, liquidated_long_volume, liquidated_short_volume, contract_key, timeframe"
            with conn.transaction():                            # what a run before had from further back than this one stays (the source's reach moves on every day); within its reach
                conn.execute("CREATE TEMP TABLE longer (LIKE asset_derivative_long INCLUDING DEFAULTS) ON COMMIT DROP")       # this one's word holds, an emptied figure too
                with conn.cursor().copy(f"COPY longer ({columns}) FROM STDIN") as copy:
                    for r in out:
                        copy.write_row(r)
                for timeframe, rate, liquid in reach:
                    conn.execute(f"INSERT INTO longer ({columns}) SELECT bar_time, CASE WHEN %(r)s::timestamptz IS NULL OR bar_time < %(r)s THEN funding_rate END, "
                                 "CASE WHEN %(l)s::timestamptz IS NULL OR bar_time < %(l)s THEN liquidated_long_volume END, CASE WHEN %(l)s::timestamptz IS NULL OR bar_time < %(l)s "
                                 "THEN liquidated_short_volume END, contract_key, timeframe FROM asset_derivative_long WHERE contract_key = %(k)s AND timeframe = %(t)s",
                                 {"r": rate, "l": liquid, "k": key, "t": timeframe})
                conn.execute("DELETE FROM asset_derivative_long WHERE contract_key = %s", (key,))
                conn.execute(f"INSERT INTO asset_derivative_long ({columns}) SELECT bar_time, max(funding_rate), max(liquidated_long_volume), max(liquidated_short_volume), contract_key, "
                             "timeframe FROM longer GROUP BY contract_key, timeframe, bar_time HAVING max(funding_rate) IS NOT NULL OR max(liquidated_long_volume) IS NOT NULL")
    except Held as e:
        status, error, out = "HELD", str(e), []
    except (psycopg.Error, OSError, ValueError, LookupError) as e:
        status, error, out = "FAILED", f"{type(e).__name__}: {e}"[:300], []
    times = [r[0] for r in out]
    write_log(conn, run_id, item, name, cutoff, status, len(out), min(times, default=None), max(times, default=None), dict(facts), error, t0)
    return {"asset": item["asset_id"], "set": name, "status": status, "error": error, "rows": len(out), "seconds": round(time.monotonic() - t0), **facts}


def coin(job: tuple) -> list[dict]:
    """One asset, on a connection of its own (a process of its own when there are several workers)."""
    url, item, run_id, cutoff, limit = job
    out = []
    with psycopg.connect(url, autocommit=True) as conn, ThreadPoolExecutor(int(os.environ.get("ARCHIVE_THREADS", "24"))) as pool:
        conn.execute("SET ROLE asset_loader")
        conn.execute("SET synchronous_commit = off")
        for name in item["sets"]:
            size = conn.execute("SELECT pg_database_size(current_database())").fetchone()[0]
            if size > limit:
                return [*out, {"asset": item["asset_id"], "status": "DISK_LIMIT", "error": f"{size / 1e9:.1f} GB"}]
            if name == "FUNDING" and not conn.execute("SELECT status = 'active' FROM asset_derivative_contract WHERE contract_key = %s",
                                                      (item["contract_key"],)).fetchone()[0]:
                continue                                        # held or failed: no funding of a contract that is not this coin's
            out.append((load_5m if name in SETS_5M else load_long if name in SETS_LONG else load)(conn, pool, name, item, run_id, cutoff))
    return out


def todo(conn, only: list[str] | None, cutoff: datetime, sets: dict = SETS) -> list[dict]:
    """The assets of derivatives.json that are active, with the data sets not loaded up to the cutoff. Writes the contracts."""
    with open(os.path.join(os.path.dirname(__file__), "derivatives.json"), encoding="utf-8") as f:
        contracts = json.load(f)["contracts"]
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany("INSERT INTO asset_derivative_contract (asset_key, venue, contract, quote_currency, multiplier) "
                        "SELECT asset_key, %s, %s, 'USDT', %s FROM asset_catalog WHERE asset_id = %s AND status = 'active' ON CONFLICT DO NOTHING",
                        [(VENUE, c["contract"], c["multiplier"], c["asset_id"]) for c in contracts])
    rows = conn.execute("""
        SELECT c.asset_id, c.asset_key, k.contract_key, k.contract, k.multiplier, v.venue_key, split_part(v.venue_symbol, ':', 2),
               ARRAY(SELECT d FROM unnest(%s::text[]) WITH ORDINALITY t(d, n) WHERE (d NOT LIKE 'SPOT%%' OR v.venue_key IS NOT NULL) AND NOT EXISTS (
                   SELECT 1 FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = d AND l.status = 'SUCCESS' AND l.cutoff >= %s) ORDER BY n)
        FROM asset_derivative_contract k JOIN asset_catalog c USING (asset_key)
        LEFT JOIN asset_venue v ON v.asset_key = c.asset_key AND v.role = 'primary' AND v.venue = k.venue
        WHERE c.status = 'active' AND k.venue = %s AND (NOT %s OR k.status = 'active') ORDER BY c.asset_key""", (list(sets), cutoff, VENUE, sets is not SETS)).fetchall()
    names = ("asset_id", "asset_key", "contract_key", "contract", "multiplier", "venue_key", "pair", "sets")
    return [r for r in (dict(zip(names, x)) for x in rows) if r["sets"] and (not only or r["asset_id"] in only)]


QUALITY = """
INSERT INTO asset_derivative_quality
SELECT asset_key, dataset, month, want, n, oi, global, top, CASE WHEN why = '' THEN 'COMPLETE' ELSE 'INCOMPLETE' END, nullif(why, ''), statement_timestamp()
FROM (SELECT *, concat_ws('; ', CASE WHEN n < want THEN want - n || ' hours without a trade or a file' END,
                          CASE WHEN oi < n THEN n - oi || ' hours without open interest' END, CASE WHEN global < n THEN n - global || ' hours without the global ratio' END,
                          CASE WHEN top < n THEN n - top || ' hours without the top trader ratios' END) AS why
      FROM (SELECT asset_key, dataset, m::date AS month, (extract(epoch FROM least(m + interval '1 month', hi + interval '1 hour') - greatest(m, lo)) / 3600)::int AS want, n, oi, global, top
            FROM (SELECT asset_key, dataset, CASE WHEN EXISTS (SELECT 1 FROM asset_derivative_quality q WHERE q.asset_key = month_count.asset_key AND q.dataset = month_count.dataset)
                         THEN %(since)s ELSE min(lo) END AS lo, max(hi) AS hi FROM month_count GROUP BY asset_key, dataset) s
            CROSS JOIN LATERAL generate_series(date_trunc('month', lo), hi, interval '1 month') m
            CROSS JOIN LATERAL (SELECT coalesce(sum(c.n), 0)::int AS n, sum(c.oi)::int AS oi, sum(c.global)::int AS global, sum(c.top)::int AS top
                                FROM month_count c WHERE c.asset_key = s.asset_key AND c.dataset = s.dataset AND c.m = m.m) x) y) z"""


def quality(conn, since: datetime | None = None) -> None:
    """One row per asset, data set and month, written again whole, or from the month of `since` on: the live service's days touch no older one."""
    since = since and since.astimezone(UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    with conn.transaction():
        conn.execute("SET LOCAL timezone = 'UTC'")
        conn.execute("SET LOCAL work_mem = '64MB'")
        conn.execute("""CREATE TEMP TABLE month_count ON COMMIT DROP AS
            SELECT k.asset_key, 'FUTURES_1H' AS dataset, date_trunc('month', bar_time) AS m, count(*) AS n, count(open_interest) AS oi, count(global_account_ratio) AS global,
                   count(*) FILTER (WHERE top_account_ratio IS NOT NULL AND top_position_ratio IS NOT NULL) AS top, min(bar_time) AS lo, max(bar_time) AS hi
            FROM asset_derivative_1h JOIN asset_derivative_contract k USING (contract_key) WHERE bar_time >= %(since)s GROUP BY 1, 3
            UNION ALL SELECT asset_key, 'SPOT_TAKER_1H', date_trunc('month', bar_time), count(*), NULL, NULL, NULL, min(bar_time), max(bar_time)
            FROM asset_taker_1h JOIN asset_catalog USING (asset_key) WHERE bar_time >= %(since)s GROUP BY 1, 3""", {"since": since or "-infinity"})
        conn.execute("DELETE FROM asset_derivative_quality WHERE month >= %s", (since or "-infinity",))
        conn.execute(QUALITY, {"since": since})             # a series with older months left counts this one from its start


def run(url: str, conn, run_id: str, cutoff: datetime, sets: dict = SETS) -> None:
    from loader import say
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x] or None
    workers, limit = int(os.environ.get("LOADER_WORKERS", "4")), float(os.environ.get("ARCHIVE_MAX_GB", "40")) * 1e9
    jobs = [(url, item, run_id, cutoff, limit) for item in todo(conn, only, cutoff, sets)]
    say("derivatives_start", assets=len(jobs), series=sum(len(j[1]["sets"]) for j in jobs), workers=workers, cutoff=cutoff)
    total, began = collections.Counter(), time.monotonic()

    def count(done: int, results: list[dict]) -> None:
        for r in results:
            total[r["status"]] += 1
            total["rows"] += r.get("rows", 0)
            say("derivatives", **{k: v for k, v in r.items() if v not in (None, 0, False)})
        if done % 20 == 0:
            say("progress", left=len(jobs) - done, minutes=round((time.monotonic() - began) / 60, 1), rows=total["rows"])
    if workers == 1:
        for i, j in enumerate(jobs, 1):
            count(i, coin(j))
    else:
        with multiprocessing.get_context("spawn").Pool(workers) as pool:
            for i, r in enumerate(pool.imap_unordered(coin, jobs), 1):
                count(i, r)
    if sets is SETS:
        quality(conn)
    for r in conn.execute("SELECT dataset, status, count(*), sum(hours_expected - hours) FROM asset_derivative_quality GROUP BY 1, 2 ORDER BY 1, 2"):
        say("derivatives_quality", dataset=r[0], status=r[1], months=r[2], hours_missing=r[3])
    say("derivatives_end", minutes=round((time.monotonic() - began) / 60, 1), **total)
