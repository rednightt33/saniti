"""EXEC-ASSET-DERIVATIVES, the step `derivatives`: the hourly history of the coins' perpetual contracts and the taker buy of their spot pairs,
from Binance's public archive. derivatives.json names the contract of each asset; everything else is read from the files:

  FUTURES_1H     1h candles (monthly files, the days they lack from the daily ones) with the open interest and ratios at each hour's close
  FUNDING        one row per settlement (monthly files only, so it ends with the last full month)
  SPOT_TAKER_1H  taker buy of the hours asset_price has from the asset's Binance pair

A contract's code can have belonged to another coin: the history before the last quiet spell of over a week that ends at a price more than 3
times away is cut. What is left must follow the asset's own daily closes, else the contract is held and nothing of it is stored. A spot hour is
stored only when its candle is the stored one, in the unit the stored one has. Each series is one transaction and replaces
what was there up to its last hour: the hours after it are the live service's (apps/asset-derivative-feed).
"""
from __future__ import annotations

import collections
import json
import multiprocessing
import os
import re
import time
import urllib.parse
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO

import psycopg
from psycopg.types.json import Jsonb

import archive
from archive import DAY, FORMER, Held

HOUR, UTC, VENUE = 3600, timezone.utc, "BINANCE"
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


def by_hour(minutes: dict[int, Candle]) -> dict[int, Candle]:
    out: dict[int, list] = {}
    for t, (o, h, low, c, *amounts) in sorted(minutes.items()):
        if amounts[0] > 0:
            g = out.setdefault(t // HOUR * HOUR, [o, h, low, c, 0.0, 0.0, 0, 0.0, 0.0])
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


def reading_rows(url: str) -> dict[int, tuple]:
    head, *rows = lines(url)
    at = [head.index(c) for c in READINGS]
    out = {}
    for x in rows:
        if x[0][13:] == ":00:00":
            out[int(datetime.fromisoformat(x[0]).replace(tzinfo=UTC).timestamp())] = tuple(float(x[i] or 0) or None if i < len(x) else None for i in at)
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
    conn.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, rows_written, first_time, last_time, facts, error, seconds) "
                 "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                 (run_id, item["asset_key"], name, item["pair"] if name == "SPOT_TAKER_1H" else item["contract"], cutoff, status, len(rows),
                  rows[0][0] if rows else None, rows[-1][0] if rows else None, Jsonb(facts), error, round(time.monotonic() - t0, 1)))
    return {"asset": item["asset_id"], "set": name, "status": status, "error": error, "rows": len(rows), "seconds": round(time.monotonic() - t0), **facts}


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
            out.append(load(conn, pool, name, item, run_id, cutoff))
    return out


def todo(conn, only: list[str] | None, cutoff: datetime) -> list[dict]:
    """The assets of derivatives.json that are active, with the data sets not loaded up to the cutoff. Writes the contracts."""
    with open(os.path.join(os.path.dirname(__file__), "derivatives.json"), encoding="utf-8") as f:
        contracts = json.load(f)["contracts"]
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany("INSERT INTO asset_derivative_contract (asset_key, venue, contract, quote_currency, multiplier) "
                        "SELECT asset_key, %s, %s, 'USDT', %s FROM asset_catalog WHERE asset_id = %s AND status = 'active' ON CONFLICT DO NOTHING",
                        [(VENUE, c["contract"], c["multiplier"], c["asset_id"]) for c in contracts])
    rows = conn.execute("""
        SELECT c.asset_id, c.asset_key, k.contract_key, k.contract, k.multiplier, v.venue_key, split_part(v.venue_symbol, ':', 2),
               ARRAY(SELECT d FROM unnest(%s::text[]) WITH ORDINALITY t(d, n) WHERE (d <> 'SPOT_TAKER_1H' OR v.venue_key IS NOT NULL) AND NOT EXISTS (
                   SELECT 1 FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = d AND l.status = 'SUCCESS' AND l.cutoff >= %s) ORDER BY n)
        FROM asset_derivative_contract k JOIN asset_catalog c USING (asset_key)
        LEFT JOIN asset_venue v ON v.asset_key = c.asset_key AND v.role = 'primary' AND v.venue = k.venue
        WHERE c.status = 'active' AND k.venue = %s ORDER BY c.asset_key""", (list(SETS), cutoff, VENUE)).fetchall()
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


def run(url: str, conn, run_id: str, cutoff: datetime) -> None:
    from loader import say
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x] or None
    workers, limit = int(os.environ.get("LOADER_WORKERS", "4")), float(os.environ.get("ARCHIVE_MAX_GB", "40")) * 1e9
    jobs = [(url, item, run_id, cutoff, limit) for item in todo(conn, only, cutoff)]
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
    quality(conn)
    for r in conn.execute("SELECT dataset, status, count(*), sum(hours_expected - hours) FROM asset_derivative_quality GROUP BY 1, 2 ORDER BY 1, 2"):
        say("derivatives_quality", dataset=r[0], status=r[1], months=r[2], hours_missing=r[3])
    say("derivatives_end", minutes=round((time.monotonic() - began) / 60, 1), **total)
