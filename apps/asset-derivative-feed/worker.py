"""EXEC-ASSET-DERIVATIVES, the live service (design agreed by the user 2026-12-27): the hours of today of every loaded contract, in Postgres-Assets.

  Binance, two connections side by side   candle with taker buy (futures and spot), funding rate, liquidations
  TradingView, after each hour            open interest and the global long/short ratio, which Binance streams to nobody
  Binance's daily files, the day after    replace the day's hours and add the top trader ratios

One connection misses the close of an hour when it breaks across it; two break at different times. A candle message holds the whole hour so
far, so a break inside an hour loses nothing but liquidations. What both missed is asked for afterwards: a spot hour from Binance's public
data address, a futures hour and its liquidations from TradingView (no taker buy: empty until the daily file). The work list is read from the
database each time, so a stop of any length is made good by itself. An hour is written once; only the daily file changes it.
Which contracts: every active one in asset_derivative_contract, read at the start.
"""
from __future__ import annotations

import json
import math
import os
import sys
import threading
import time
import urllib.parse
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import psycopg
from psycopg.types.json import Jsonb
from websocket import create_connection

import archive
import derivatives as d
import tv
from archive import DAY

HOUR, UTC = 3600, timezone.utc
FUTURES_WS = os.environ.get("FUTURES_WS", "wss://fstream.binance.com/market/stream?streams=")
SPOT_WS = os.environ.get("SPOT_WS", "wss://data-stream.binance.vision/stream?streams=")
SPOT_API = os.environ.get("SPOT_API", "https://data-api.binance.vision/api/v3/klines")     # answers from the US, the futures one does not (451)
PER_SOCKET = 60                      # contracts per connection: three streams each, Binance allows 200
SILENT_S = 30                        # Binance's funding message comes every second, its ping on spot every 20 s
DARK_S = 5                           # no futures message on either line for this long: a liquidation may be missing
RENEW_S = 12 * HOUR                  # Binance ends a connection after 24 hours; each line renews itself before that, at a minute of its own
RENEW_AT = {"A": 20, "B": 40}
CLOSE_S = 10                         # the last candle came 3.1 s after the hour (test of 2026-12-26)
FILL_AT = (150, 390, 600, 1500, 2700)    # seconds after the hour: open interest is there after 41-127 s, long/short after 309-338 s
LOOK_BACK = 5 * DAY                  # how far back a missing hour is still looked for
KEEP_S = 8 * HOUR                    # closed hours kept in memory, for a database that is away
stamp = lambda t: datetime.fromtimestamp(t, UTC)   # noqa: E731


def say(event: str, **fields) -> None:
    print(json.dumps({"event": event, **fields}, default=str, ensure_ascii=False), flush=True)


class State:
    """What the lines have seen. Both lines write here; the same message from the second one changes nothing."""

    def __init__(self, now: float):
        self.lock = threading.Lock()
        self.candles: dict[tuple, tuple] = {}                   # (market, symbol, hour) -> (closed, Binance's time in ms, candle)
        self.liquidations: dict[tuple, set] = {}                # (symbol, hour) -> {(side, time in ms, amount, price)}
        self.funding: dict[str, dict] = {}                      # symbol -> rate, next settlement, since when that one is next, last seen
        self.settled: dict[tuple, tuple] = {}                   # (symbol, time) -> (rate, hours)
        self.seen: dict[int, float] = {}                        # part -> its last futures message
        self.dark: set[tuple] = set()                           # (part, hour) with a moment no line heard
        self.began, self.lost = now, 0

    def heard(self, part: int, now: float) -> None:
        last = self.seen.get(part)
        if last is None or now - last > DARK_S:                 # the first message: the hour before it was not heard
            start = int(last if last is not None else self.began) // HOUR * HOUR
            self.dark |= {(part, h) for h in range(start, int(now) + 1, HOUR)}
        self.seen[part] = now

    def take(self, market: str, part: int, x: dict, now: float) -> None:
        with self.lock:
            if market == "F":
                self.heard(part, now)
            if x["e"] == "kline":
                k = x["k"]
                key, new = (market, x["s"], k["t"] // 1000), (k["x"], x["E"])
                if key not in self.candles or new > self.candles[key][:2]:
                    self.candles[key] = (*new, (*(float(k[f]) for f in "ohlcvq"), int(k["n"]), float(k["V"]), float(k["Q"])))
            elif x["e"] == "forceOrder":
                o = x["o"]
                self.liquidations.setdefault((o["s"], o["T"] // 1000 // HOUR * HOUR), set()).add((o["S"], o["T"], float(o["z"]), float(o["ap"])))
            elif x["e"] == "markPriceUpdate":
                self.rate(x["s"], float(x["r"]), x["T"] // 1000, x["E"] / 1000)

    def rate(self, symbol: str, rate: float, following: int, at: float) -> None:
        f = self.funding.get(symbol)
        if f and at < f["at"]:                                  # the slower line
            return
        if f and following > f["next"] and f["next"] - f["at"] < 60:      # the rate settled is the last one before its time
            self.settled[symbol, f["next"]] = (f["rate"], round((following - f["next"]) / HOUR))
        self.funding[symbol] = {"rate": rate, "next": following, "at": at, "since": f["since"] if f and f["next"] == following else at}

    def forget(self, now: float) -> None:
        with self.lock:
            old = now - KEEP_S
            self.candles = {k: v for k, v in self.candles.items() if k[2] > old}
            self.liquidations = {k: v for k, v in self.liquidations.items() if k[1] > old}
            self.settled = {k: v for k, v in self.settled.items() if k[1] > old}
            self.dark = {k for k in self.dark if k[1] > old}

    def hour(self, market: str, symbol: str, t: int) -> tuple | None:
        with self.lock:
            return self.candles.get((market, symbol, t))


def addresses(items: list[dict]) -> list[tuple[str, int, str]]:
    """(market, part, address) of every connection of a line. `part` of an item is its futures connection."""
    out = []
    for n, i in enumerate(range(0, len(items), PER_SOCKET)):
        part = items[i:i + PER_SOCKET]
        for x in part:
            x["part"] = n
        streams = [f"{x['contract'].lower()}@{s}" for x in part for s in ("kline_1h", "markPrice@1s", "forceOrder")]
        out.append(("F", n, FUTURES_WS + urllib.parse.quote("/".join(streams), safe="/@")))
        if spot := [f"{x['pair'].lower()}@kline_1h" for x in part if x["pair"]]:
            out.append(("S", n, SPOT_WS + urllib.parse.quote("/".join(spot), safe="/@")))
    return out


def listen(state: State, line: str, market: str, part: int, url: str, until=lambda: False) -> None:
    wait = 1
    while not until():
        try:
            ws, opened = create_connection(url, timeout=SILENT_S, **tv._proxy()), time.time()
            try:
                while not until():
                    if (x := json.loads(ws.recv()).get("data")) and "e" in x:
                        state.take(market, part, x, time.time())
                        wait = 1
                    if time.time() - opened > RENEW_S and time.time() % HOUR // 60 == RENEW_AT[line]:
                        break
            finally:
                ws.close()
        except Exception as e:  # noqa: BLE001 - whatever ends a connection, the next one starts
            state.lost += 1
            say("lost", line=line, market=market, part=part, error=f"{type(e).__name__}: {e}"[:120])
            time.sleep(wait)
            wait = min(wait * 2, 30)


# ---- the database ----

INSERT_1H = ("INSERT INTO asset_derivative_1h (bar_time, open, high, low, close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, contract_key) "
             "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)")
INSERT_SPOT = ("INSERT INTO asset_taker_1h (bar_time, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, asset_key, venue_key) "
               "VALUES (%s,%s,%s,%s,%s,%s,%s,%s)")
INSERT_LIQUIDATION = ("INSERT INTO asset_liquidation_1h (bar_time, long_volume, short_volume, long_usdt, short_usdt, contract_key) VALUES (%s,%s,%s,%s,%s,%s) "
                      "ON CONFLICT DO NOTHING")
KEEP = " ON CONFLICT DO NOTHING"
REPLACE_1H = (" ON CONFLICT (contract_key, bar_time) DO UPDATE SET (open, high, low, close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, ingestion_time) = "
              "(EXCLUDED.open, EXCLUDED.high, EXCLUDED.low, EXCLUDED.close, EXCLUDED.volume, EXCLUDED.volume_usdt, EXCLUDED.trades, EXCLUDED.taker_buy_volume, "
              "EXCLUDED.taker_buy_usdt, statement_timestamp())")
REPLACE_SPOT = (" ON CONFLICT (asset_key, bar_time) DO UPDATE SET (volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, venue_key, ingestion_time) = "
                "(EXCLUDED.volume, EXCLUDED.volume_usdt, EXCLUDED.trades, EXCLUDED.taker_buy_volume, EXCLUDED.taker_buy_usdt, EXCLUDED.venue_key, statement_timestamp())")


def database():
    conn = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, connect_timeout=10, options="-c statement_timeout=120000")
    conn.execute("SET ROLE asset_loader")
    return conn


def scope(conn) -> list[dict]:
    """The contracts that are loaded and their spot pair on Binance, with the time up to which each has Binance's files."""
    rows = conn.execute("""
        SELECT c.asset_id, c.asset_key, k.contract_key, k.contract, k.multiplier, v.venue_key, split_part(v.venue_symbol, ':', 2),
               (SELECT extract(epoch FROM max(cutoff))::bigint FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'FUTURES_1H' AND l.status = 'SUCCESS'),
               (SELECT extract(epoch FROM max(cutoff))::bigint FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'SPOT_TAKER_1H' AND l.status = 'SUCCESS'),
               (SELECT extract(epoch FROM max(last_time))::bigint FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'FUNDING' AND l.status = 'SUCCESS')
        FROM asset_derivative_contract k JOIN asset_catalog c USING (asset_key)
        LEFT JOIN asset_venue v ON v.asset_key = c.asset_key AND v.role = 'primary' AND v.venue = k.venue
        WHERE c.status = 'active' AND k.venue = %s AND k.status = 'active'
          AND EXISTS (SELECT 1 FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'FUTURES_1H' AND l.status = 'SUCCESS') ORDER BY c.asset_key""", (d.VENUE,)).fetchall()
    out = [dict(zip(("asset_id", "asset_key", "contract_key", "contract", "multiplier", "venue_key", "pair", "until", "spot_until", "funding_until"), r)) for r in rows]
    for x in out:
        x["part"] = 0
        x["pair"] = x["pair"] and d.ARCHIVE_NAME.get(x["pair"], x["pair"])
        if x["spot_until"] is None:                             # no spot history of this coin, so no live hours that would stand alone
            x["pair"] = None
    return out


def futures_row(x: dict, t: int, b: tuple) -> tuple:
    o, h, low, c, volume, value, trades, buy, buy_value = d.per_coin(b, x["multiplier"])
    return stamp(t), o, h, low, c, volume, value, trades, buy, buy_value, x["contract_key"]


def spot_row(x: dict, t: int, b: tuple) -> tuple:
    return stamp(t), b[4], b[5], b[6], b[7], b[8], x["asset_key"], x["venue_key"]


def many(conn, sql: str, rows: list[tuple]) -> int:
    if not rows:
        return 0
    with conn.cursor() as cur:
        cur.executemany(sql, rows)
        return max(cur.rowcount, 0)


def write_closed(conn, state: State, items: list[dict], now: float) -> dict:
    """Every closed hour the lines saw whole, settled funding included. Hours already stored stay as they are."""
    end = int(now - CLOSE_S) // HOUR * HOUR
    with state.lock:
        candles = {k: v[2] for k, v in state.candles.items() if v[0] and v[2][4] > 0}
        settled, dark = dict(state.settled), set(state.dark)
        liquidations = {k: set(v) for k, v in state.liquidations.items()}
        seen = dict(state.seen)
    futures, spot, forced = [], [], []
    for x in items:
        for t in range(max(end - KEEP_S, int(state.began) // HOUR * HOUR), end, HOUR):
            if b := candles.get(("F", x["contract"], t)):
                futures.append(futures_row(x, t, b))
            if x["pair"] and (b := candles.get(("S", x["pair"], t))):
                spot.append(spot_row(x, t, b))
            if (x["part"], t) not in dark and seen.get(x["part"], 0) >= t + HOUR:
                side = {s: [(z, z * p) for s2, _, z, p in liquidations.get((x["contract"], t), ()) if s2 == s] for s in ("SELL", "BUY")}
                amount = lambda s: d.scaled(math.fsum(z for z, _ in side[s]), x["multiplier"])   # noqa: B023, E731
                value = lambda s: math.fsum(v for _, v in side[s])   # noqa: B023, E731
                forced.append((stamp(t), amount("SELL"), amount("BUY"), value("SELL"), value("BUY"), x["contract_key"]))    # a forced sell closes a long
    keys = {x["contract"]: x["contract_key"] for x in items}
    with conn.transaction():
        return {"futures": many(conn, INSERT_1H + KEEP, futures), "spot": many(conn, INSERT_SPOT + KEEP, spot), "liquidations": many(conn, INSERT_LIQUIDATION, forced),
                "funding": many(conn, "INSERT INTO asset_funding_rate (funding_time, rate, interval_hours, contract_key) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                                [(stamp(t), rate, hours, keys[s]) for (s, t), (rate, hours) in settled.items() if s in keys and hours > 0])}


# ---- what the lines missed, and what Binance does not stream ----

def bars(x: dict, series: str, since: int) -> dict[int, tuple] | None:
    """An hourly series of TradingView, time -> (open, high, low, close, volume); None when it did not answer or has no such series."""
    name = d.TV_NAME.get(x["contract"], x["contract"])
    try:
        return {b[0]: b[1:] for b in tv.fetch_bars(f"BINANCE:{name}.P{series}", "1h", since=since, page=max(10, min(2000, int(time.time() - since) // HOUR + 5)), timeout=30)[0]}
    except Exception as e:  # noqa: BLE001 - no such series, no connection, no answer: the next time
        say("no_series", asset=x["asset_id"], series=series or "price", error=type(e).__name__)
        return None


def spot_hours(x: dict, since: int, end: int) -> dict[int, tuple]:
    query = urllib.parse.urlencode({"symbol": x["pair"], "interval": "1h", "startTime": since * 1000, "endTime": end * 1000 - 1, "limit": 1000})
    raw = archive.get(f"{SPOT_API}?{query}")
    return {k[0] // 1000: (*map(float, k[1:6]), float(k[7]), int(k[8]), float(k[9]), float(k[10])) for k in json.loads(raw or b"[]")}


def lacking(conn, x: dict, end: int) -> dict:
    """The hours of this coin that are not there or not whole, since Binance's last file."""
    since = max(x["until"], end - LOOK_BACK)
    hours = set(range(since, end, HOUR))
    have = {r[0]: r[1:] for r in conn.execute("SELECT extract(epoch FROM bar_time)::bigint, open_interest, global_account_ratio, close FROM asset_derivative_1h "
                                              "WHERE contract_key = %s AND bar_time >= %s", (x["contract_key"], stamp(since)))}
    forced = {r[0] for r in conn.execute("SELECT extract(epoch FROM bar_time)::bigint FROM asset_liquidation_1h WHERE contract_key = %s AND bar_time >= %s",
                                         (x["contract_key"], stamp(end - LOOK_BACK)))}
    spot = set()
    if x["pair"]:
        first = max(x["spot_until"], end - LOOK_BACK)
        spot = set(range(first, end, HOUR)) - {r[0] for r in conn.execute("SELECT extract(epoch FROM bar_time)::bigint FROM asset_taker_1h WHERE asset_key = %s AND bar_time >= %s",
                                                                          (x["asset_key"], stamp(first)))}
    last = conn.execute("SELECT extract(epoch FROM funding_time)::bigint, interval_hours FROM asset_funding_rate WHERE contract_key = %s ORDER BY funding_time DESC LIMIT 1",
                        (x["contract_key"],)).fetchone()
    return {"hours": hours - have.keys(), "open_interest": {t for t, r in have.items() if r[0] is None}, "ratio": {t for t, r in have.items() if r[1] is None},
            "closes": {t: r[2] for t, r in have.items()}, "liquidations": set(range(end - LOOK_BACK, end, HOUR)) - forced, "spot": spot, "funding": last}


def fill(conn, pool, state: State, items: list[dict], now: float) -> dict:
    """Asks for what is lacking and writes it. An answer without the hour leaves it for the next time."""
    end = int(now - CLOSE_S) // HOUR * HOUR
    done = dict.fromkeys(("futures", "spot", "open_interest", "ratio", "liquidations", "funding"), 0)
    work = [(x, lacking(conn, x, end)) for x in items]

    def ask(job: tuple) -> tuple:
        x, need = job
        due = settlements(state, x, need["funding"], now)
        got = {name: bars(x, series, min(when) - HOUR) if when else None for name, series, when in (
            ("price", "", need["hours"]), ("open_interest", "_OI", need["open_interest"] | need["hours"]), ("ratio", "_LSR", need["ratio"] | need["hours"]),
            ("short", "_LQBUY", need["liquidations"]), ("long", "_LQSELL", need["liquidations"]), ("rate", "_FR", due))}
        try:
            got["spot"] = spot_hours(x, min(need["spot"]), end) if need["spot"] else {}
        except (OSError, ValueError) as e:
            say("no_series", asset=x["asset_id"], series="spot", error=type(e).__name__)
            got["spot"] = {}
        return x, need, due, got

    for x, need, due, got in pool.map(ask, work):
        m, k = x["multiplier"], x["contract_key"]
        rows, closes = [], need["closes"]
        for t in sorted(need["hours"]):
            b = (got["price"] or {}).get(t)
            if not b or not b[4]:                               # no trade in that hour, or no answer
                continue
            mine = state.hour("F", x["contract"], t)            # a quiet coin: nothing traded after the last state we saw, so it is whole
            whole = mine and math.isclose(mine[2][4], b[4], rel_tol=1e-9) and mine[2][3] == b[3]
            rows.append(futures_row(x, t, mine[2]) if whole else (stamp(t), *(d.scaled(v, 1 / m) for v in b[:4]), d.scaled(b[4], m), None, None, None, None, k))
            closes[t] = rows[-1][4]
        oi = [(d.scaled(b[0], m), d.scaled(b[0], m) * closes[t], k, stamp(t)) for t in closes if (t in need["open_interest"] or t in need["hours"])
              and (b := (got["open_interest"] or {}).get(t + HOUR)) and b[0] > 0]                   # the reading at the close = the next candle's open
        ratio = [(b[0], k, stamp(t)) for t in closes if (t in need["ratio"] or t in need["hours"]) and (b := (got["ratio"] or {}).get(t + HOUR)) and b[0] > 0]
        forced = []
        if got["long"] is not None and got["short"] is not None:
            forced = [(stamp(t), *(d.scaled((got[s].get(t) or (0,) * 5)[4] or 0.0, m) for s in ("long", "short")), None, None, k) for t in need["liquidations"]]
        rates = [(stamp(t), r, need["funding"][1], k) for t in due if (r := rate_at(got["rate"], t)) is not None]
        with conn.transaction():
            done["futures"] += many(conn, INSERT_1H + KEEP, rows)
            done["spot"] += many(conn, INSERT_SPOT + KEEP, [spot_row(x, t, b) for t, b in got["spot"].items() if t in need["spot"] and b[4] > 0])
            done["open_interest"] += many(conn, "UPDATE asset_derivative_1h SET open_interest = %s, open_interest_usdt = %s WHERE contract_key = %s AND bar_time = %s AND open_interest IS NULL", oi)
            done["ratio"] += many(conn, "UPDATE asset_derivative_1h SET global_account_ratio = %s WHERE contract_key = %s AND bar_time = %s AND global_account_ratio IS NULL", ratio)
            done["liquidations"] += many(conn, INSERT_LIQUIDATION, forced)
            done["funding"] += many(conn, "INSERT INTO asset_funding_rate (funding_time, rate, interval_hours, contract_key) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING", rates)
    return {k: v for k, v in done.items() if v}


def settlements(state: State, x: dict, last: tuple | None, now: float) -> list[int]:
    """The settlements since the last stored one, by its interval. None that the stream says were none: it showed a later one as the next."""
    if not last:
        return []
    f = state.funding.get(x["contract"])
    stop = min(now - 180, f["since"] - 1) if f else now - 180
    return list(range(last[0] + last[1] * HOUR, int(stop) + 1, last[1] * HOUR))


def rate_at(series: dict[int, tuple] | None, t: int) -> float | None:
    """TradingView writes only the hours in which the rate changed: the last value before the settlement holds."""
    before = [b for b in (series or {}) if b < t]
    return series[max(before)][3] if before else None


# ---- the day after: Binance's own files ----

def off(pairs: list[tuple]) -> float | None:
    """The largest difference between live and file in percent; None: no live value to compare."""
    each = [abs(a / b - 1) * 100 for a, b in pairs if a is not None and b]
    return round(max(each), 4) if each else None


def log(conn, x: dict, dataset: str, source: str, start: int, rows: int, facts: dict) -> None:
    conn.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, rows_written, first_time, last_time, facts) "
                 "VALUES (%s,%s,%s,%s,%s,'SUCCESS',%s,%s,%s,%s)",
                 (f"live-{stamp(start):%Y%m%d}", x["asset_key"], dataset, source, stamp(start + DAY), rows, stamp(start), stamp(start + DAY - HOUR), Jsonb(facts)))


def only_file(conn, table: str, owner: str, key: int, start: int, candles: dict, rows: list[tuple]) -> None:
    """An hour of a whole day's file without a trade has no row, whatever was seen live."""
    if len(candles) == 24:
        conn.execute(f"DELETE FROM {table} WHERE {owner} = %s AND bar_time >= %s AND bar_time < %s AND bar_time <> ALL(%s)",
                     (key, stamp(start), stamp(start + DAY), [r[0] for r in rows]))


def correct_futures(conn, x: dict, start: int) -> dict:
    """One day of a contract. Its readings file holds 00:00 to 23:55, so it ends the hour before the day and not the day's last one."""
    name, day = x["contract"], f"{stamp(start):%Y-%m-%d}"
    candles = d.candle_rows(f"{d.FILES}/{d.FUTURES}/daily/klines/{name}/1h/{name}-1h-{day}.zip")
    readings = d.reading_rows(f"{d.FILES}/{d.FUTURES}/daily/metrics/{name}/{name}-metrics-{day}.zip")
    rows = [futures_row(x, t, b) for t, b in candles.items() if b[4] > 0]
    had = {r[0]: r[1:] for r in conn.execute("SELECT bar_time, close, volume, taker_buy_volume, open_interest, global_account_ratio FROM asset_derivative_1h "
                                             "WHERE contract_key = %s AND bar_time >= %s AND bar_time < %s", (x["contract_key"], stamp(start - HOUR), stamp(start + DAY)))}
    both = [(had[r[0]], r) for r in rows if r[0] in had]
    read = {stamp(t - HOUR): (r[0] and d.scaled(r[0], x["multiplier"]), *r[1:]) for t, r in readings.items()}
    facts = {"hours": len(rows), "hours_live": len(both), "close_off_pct": off([(a[0], b[4]) for a, b in both]), "volume_off_pct": off([(a[1], b[5]) for a, b in both]),
             "taker_off_pct": off([(a[2], b[8]) for a, b in both]), "open_interest_off_pct": off([(had[t][3], r[0]) for t, r in read.items() if t in had]),
             "ratio_off_pct": off([(had[t][4], r[2]) for t, r in read.items() if t in had])}
    with conn.transaction():
        only_file(conn, "asset_derivative_1h", "contract_key", x["contract_key"], start, candles, rows)
        many(conn, INSERT_1H + REPLACE_1H, rows)
        many(conn, "UPDATE asset_derivative_1h SET open_interest = coalesce(%s, open_interest), open_interest_usdt = coalesce(%s, open_interest_usdt), "
                   "global_account_ratio = coalesce(%s, global_account_ratio), top_account_ratio = coalesce(%s, top_account_ratio), "
                   "top_position_ratio = coalesce(%s, top_position_ratio) WHERE contract_key = %s AND bar_time = %s", [(*r, x["contract_key"], t) for t, r in read.items()])
        log(conn, x, "FUTURES_1H", name, start, len(rows), facts)
    return facts


def correct_spot(conn, x: dict, start: int) -> dict:
    name, day = x["pair"], f"{stamp(start):%Y-%m-%d}"
    url = f"{d.FILES}/{d.SPOT}/daily/klines/{name}/1h/{name}-1h-{day}.zip"
    candles = d.candle_rows(url)
    rows = [spot_row(x, t, b) for t, b in candles.items() if b[4] > 0]
    had = {r[0]: r[1:] for r in conn.execute("SELECT bar_time, volume, taker_buy_volume FROM asset_taker_1h WHERE asset_key = %s AND bar_time >= %s AND bar_time < %s",
                                             (x["asset_key"], stamp(start), stamp(start + DAY)))}
    both = [(had[r[0]], r) for r in rows if r[0] in had]
    facts = {"hours": len(rows), "hours_live": len(both), "volume_off_pct": off([(a[0], b[1]) for a, b in both]), "taker_off_pct": off([(a[1], b[4]) for a, b in both])}
    with conn.transaction():
        only_file(conn, "asset_taker_1h", "asset_key", x["asset_key"], start, candles, rows)
        many(conn, INSERT_SPOT + REPLACE_SPOT, rows)
        log(conn, x, "SPOT_TAKER_1H", name, start, len(rows), facts)
    return facts


def correct(conn, pool, items: list[dict], now: float) -> int:
    """Every day whose files are out since the last one read, day by day and per coin; a month's funding once its file is out."""
    today, n, since = int(now) // DAY * DAY, 0, now
    for x in items:
        for kind, column, run in (("futures", "until", correct_futures), ("spot", "spot_until", correct_spot)):
            while (kind == "futures" or x["pair"]) and x[column] + DAY <= today:
                start = x[column] // DAY * DAY
                try:
                    facts = run(conn, x, start)
                except FileNotFoundError:
                    break
                except (OSError, ValueError, LookupError, zipfile.BadZipFile) as e:
                    say("file_failed", asset=x["asset_id"], kind=kind, day=stamp(start).date(), error=type(e).__name__)
                    break
                say("corrected", asset=x["asset_id"], kind=kind, day=stamp(start).date(), **facts)
                x[column], n, since = start + DAY, n + 1, min(since, start - HOUR)              # its first reading belongs to the hour before
        last, name = stamp(stamp(today).replace(day=1).timestamp() - DAY), x["contract"]
        try:
            if x["funding_until"] and x["funding_until"] < last.timestamp() and archive.get(f"{d.FILES}/{d.FUTURES}/monthly/fundingRate/{name}/{name}-fundingRate-{last:%Y-%m}.zip"):
                result = d.load(conn, pool, "FUNDING", x, f"live-{last:%Y%m}", stamp(int(now) // HOUR * HOUR))
                say("corrected", kind="funding", **result)
                x["funding_until"] = conn.execute("SELECT extract(epoch FROM max(last_time))::bigint FROM asset_derivative_log WHERE asset_key = %s AND dataset = 'FUNDING' AND status = 'SUCCESS'",
                                                  (x["asset_key"],)).fetchone()[0]
                n += 1
        except (OSError, ValueError) as e:                      # this coin the next time; the others go on
            say("file_failed", asset=x["asset_id"], kind="funding", day=last.date(), error=type(e).__name__)
    if n:
        d.quality(conn, stamp(since))
    return n


def tick(state: State, items: list[dict], pool, now: float, whole: bool, files: bool) -> None:
    with database() as conn:
        report = write_closed(conn, state, items, now)
        if whole:
            report |= {f"filled_{k}": v for k, v in fill(conn, pool, state, items, now).items()}
        if files:
            report["corrected"] = correct(conn, pool, items, now)
    state.forget(now)
    say("tick", hour=stamp(int(now - CLOSE_S) // HOUR * HOUR - HOUR), lost=state.lost, **report)


def jobs(top: float) -> list[tuple[float, bool, bool]]:
    """What is done after the hour `top`: (when, with what was missed, with Binance's files)"""
    return [(top + CLOSE_S + 2, False, False), *((top + s, True, s == FILL_AT[-1]) for s in FILL_AT)]


def main() -> None:
    for attempt in range(10):                                   # private DNS needs a few seconds after a start
        try:
            with database() as conn:
                items = scope(conn)
            break
        except psycopg.OperationalError:
            if attempt == 9:
                raise SystemExit("the database cannot be reached") from None
            time.sleep(3)
    if not items:
        raise SystemExit("no active contract")
    state = State(time.time())
    parts = addresses(items)
    say("start", contracts=len(items), spot=sum(bool(x["pair"]) for x in items), connections=2 * len(parts))
    for line in "AB":
        for market, part, url in parts:
            threading.Thread(target=listen, args=(state, line, market, part, url), daemon=True).start()
    todo: list[tuple[float, bool, bool]] = [(time.time() + 30, True, True)]                      # once at the start: what a stop left open
    with ThreadPoolExecutor(4) as pool:
        while True:
            now = time.time()
            if not any(t > now for t, *_ in todo):
                todo += [j for top in (now // HOUR * HOUR, (now // HOUR + 1) * HOUR) for j in jobs(top) if j[0] > now]
            due = [j for j in todo if j[0] <= now]
            if not due:
                time.sleep(1)
                continue
            todo = [j for j in todo if j[0] > now]
            try:
                tick(state, items, pool, now, any(j[1] for j in due), any(j[2] for j in due))
            except (psycopg.Error, OSError) as e:               # the next one does it: nothing is kept but in the database and in memory
                say("tick_failed", error=f"{type(e).__name__}: {e}"[:200])


if __name__ == "__main__":
    sys.exit(main())
