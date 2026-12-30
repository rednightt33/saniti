"""EXEC-ASSET-DERIVATIVES, the live service: today's derivatives of every loaded contract per 5 minutes, in Postgres-Assets and Redis-Assets
(design agreed by the user 2026-12-27; per 5 minutes since "Mulai data 5 menit").

  Binance, two connections side by side   candle with taker buy (futures and spot), funding rate, liquidations
  TradingView, one held connection        open interest and the global long/short ratio, which Binance streams to nobody
  Binance's daily files, the day after    replace the day's candles and add the top trader ratios

One connection misses the close of a candle when it breaks across it; two break at different times. A candle message holds the whole candle so
far, so a break inside one loses nothing but liquidations. What both missed is asked for afterwards: a spot candle from Binance's public
data address, a futures candle, its liquidations and funding rate from TradingView (no taker buy: empty until the daily file). The work list is
read from the database each time, so a stop of any length up to 5 days is made good by itself. A candle is written once; only the daily file
changes it. The hours of the 1h tables are summed from the 5 minutes, live and after a file.
Which contracts: every active one whose 5 minutes are loaded (the loader's step `derivatives_5m`), read at the start.

Redis (REDIS_URL; without it only the database is written). The database is the truth for closed candles, memory for the running one:
- asset:derivatives:5m:{asset_id}  hash, bar_open_s -> JSON [open, high, low, close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt,
  open_interest, open_interest_usdt, global_account_ratio, funding_rate, liquidated_long_volume, liquidated_short_volume, liquidated_long_usdt,
  liquidated_short_usdt, closed 0/1], today and the two UTC days before. null: not known (yet). Of the running candle the open interest is the latest
  reading and the ratio null: both are read at a close, and come 13 to 60 s after it (measured 2026-12-27).
- asset:spot_taker:5m:{asset_id}   hash, bar_open_s -> JSON [volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, closed 0/1].
- asset:funding:{asset_id}         hash, settlement time -> the settled funding rate, of the same days
- asset:derivatives:heartbeat      counters every 10 s, gone 60 s after the last. asset:derivatives:epoch: gone when Redis started empty.
- channel asset:derivatives        JSON list of {t: asset_id, m: "F" | "S", b, v: the row}, or {t, reload: 1}: read the hashes again.
"""
from __future__ import annotations

import json
import math
import os
import sys
import threading
import time
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import psycopg
import redis
from psycopg.types.json import Jsonb
from websocket import create_connection

import archive
import derivatives as d
import tv
from archive import DAY

HOUR, STEP, UTC = 3600, 300, timezone.utc
FUTURES_WS = os.environ.get("FUTURES_WS", "wss://fstream.binance.com/market/stream?streams=")
SPOT_WS = os.environ.get("SPOT_WS", "wss://data-stream.binance.vision/stream?streams=")
SPOT_API = os.environ.get("SPOT_API", "https://data-api.binance.vision/api/v3/klines")     # answers from the US, the futures one does not (451)
TV_WS = os.environ.get("TV_WS", "wss://data.tradingview.com/socket.io/websocket")
PER_SOCKET = 60                      # contracts per connection: three streams each, Binance allows 200
SERIES_PER_SOCKET = 50               # as asset-redis-worker holds them
READINGS = ("_OI", "_LSR")           # the series held on TradingView
HELD_BARS = 100                      # 5-minute readings asked at every connect: 8 hours
SILENT_S = 30                        # Binance's funding message comes every second, its ping on spot every 20 s
DARK_S = 5                           # no futures message on either line for this long: a liquidation may be missing
RENEW_S = 12 * HOUR                  # Binance ends a connection after 24 hours; each line renews itself before that, at a minute of its own
RENEW_AT = {"A": 22, "B": 42}        # two minutes into a candle
CLOSE_S = 10                         # the last candle came 3.1 s after its end (test of 2026-12-26)
WRITE_AT = (CLOSE_S + 2, 35, 70)     # seconds after a candle: written, then with the readings that came
FILL_AT = 130                        # what is still lacking is asked for
FILES_AT = 2700                      # once an hour, at the candle that opens there: 5 days back, and Binance's files
LOOK_BACK, LOOK_SHORT = 5 * DAY, 2 * HOUR    # how far back a missing candle is looked for: hourly and at the start; after every candle
KEEP_S = 8 * HOUR                    # closed candles kept in memory, for a database that is away
WINDOW_DAYS = 5                      # full UTC days in Redis before today: two the files may be late, three of the positions still open (the page's `trapped`)
CHANNEL, HEARTBEAT, EPOCH = "asset:derivatives", "asset:derivatives:heartbeat", "asset:derivatives:epoch"
LATE_S = {"binance": 120, "readings": 1200, "database": 900}      # Telegram: nothing from Binance, no new reading, nothing stored for this long
SPOT_QUIET_S = 600                     # a spot connection speaks only when something is traded: it may be silent this much longer than a futures one, which has the price every second
stamp = lambda t: datetime.fromtimestamp(t, UTC)   # noqa: E731


def say(event: str, **fields) -> None:
    print(json.dumps({"event": event, **fields}, default=str, ensure_ascii=False), flush=True)


class State:
    """What the lines have seen. Both lines write here; the same message from the second one changes nothing."""

    def __init__(self, now: float):
        self.lock = threading.Lock()
        self.candles: dict[tuple, tuple] = {}                   # (market, symbol, open) -> (closed, Binance's time in ms, candle)
        self.liquidations: dict[tuple, set] = {}                # (symbol, open) -> {(side, time in ms, amount, price)}
        self.funding: dict[str, dict] = {}                      # symbol -> rate, next settlement, since when that one is next, last seen
        self.settled: dict[tuple, tuple] = {}                   # (symbol, time) -> (rate, hours)
        self.seen: dict[int, float] = {}                        # part -> its last futures message
        self.spot_seen: dict[int, float] = {}                   # part -> its last spot message
        self.dark: set[tuple] = set()                           # (part, open) with a moment no line heard
        self.rates: dict[tuple, float] = {}                     # (symbol, open) -> the funding rate at the end of that candle, so far
        self.readings: dict[tuple, dict] = {}                   # (contract, series) -> open -> (first, last value) on TradingView
        self.read_at = now                                      # when a candle opened last on TradingView
        self.stored: set[tuple] = set()                         # (market, symbol, open) the database has
        self.answered: set[tuple] = set()                       # (contract, open) TradingView has no candle of: nothing traded
        self.changed: set[tuple] = set()                        # (market, symbol, open) Redis has not
        self.began, self.lost, self.written = now, 0, now

    def heard(self, part: int, now: float) -> None:
        last = self.seen.get(part)
        if last is None or now - last > DARK_S:                 # the first message: the candle before it was not heard
            start = int(last if last is not None else self.began) // STEP * STEP
            self.dark |= {(part, h) for h in range(start, int(now) + 1, STEP)}
        self.seen[part] = max(now, last or now)

    def take(self, market: str, part: int, x: dict, now: float) -> None:
        with self.lock:
            if market == "F":
                self.heard(part, now)
            else:
                self.spot_seen[part] = now
            if x["e"] == "kline":
                k = x["k"]
                key, new = (market, x["s"], k["t"] // 1000), (k["x"], x["E"])
                if key not in self.candles or new > self.candles[key][:2]:
                    self.candles[key] = (*new, (*(float(k[f]) for f in "ohlcvq"), int(k["n"]), float(k["V"]), float(k["Q"])))
                    self.changed.add(key)
            elif x["e"] == "forceOrder":
                o = x["o"]
                self.liquidations.setdefault((o["s"], o["T"] // 1000 // STEP * STEP), set()).add((o["S"], o["T"], float(o["z"]), float(o["ap"])))
            elif x["e"] == "markPriceUpdate":
                self.rate(x["s"], float(x["r"]), x["T"] // 1000, x["E"] / 1000)

    def rate(self, symbol: str, rate: float, following: int, at: float) -> None:
        f = self.funding.get(symbol)
        if f and at < f["at"]:                                  # the slower line
            return
        before = f["before"] if f else None                     # the settlement before the next one, where it was heard
        if f and following > f["next"]:
            heard = f["next"] - f["at"] < 60
            if heard:                                           # the rate settled is the last one before its time, for the hours since the settlement before it: a contract that goes from 8 hours to 4 pays its last 8 (B3-3)
                self.settled[symbol, f["next"]] = (f["rate"], round((f["next"] - before if before else following - f["next"]) / HOUR))
            before = f["next"] if heard else None
        self.rates[symbol, int(at) // STEP * STEP] = rate
        self.funding[symbol] = {"rate": rate, "next": following, "before": before, "at": at, "since": f["since"] if f and f["next"] == following else at}

    def reading(self, contract: str, series: str, points: list[tuple[int, float, float]], now: float) -> None:
        with self.lock:
            held = self.readings.setdefault((contract, series), {})
            if points and max(p[0] for p in points) > max(held, default=0):
                self.read_at = now
            for t, first, last in points:
                held[t] = (first, last)
            self.changed.add(("F", contract, int(now) // STEP * STEP))

    def forget(self, now: float) -> None:
        with self.lock:
            old = now - KEEP_S
            self.candles = {k: v for k, v in self.candles.items() if k[2] > old}
            self.liquidations = {k: v for k, v in self.liquidations.items() if k[1] > old}
            self.settled = {k: v for k, v in self.settled.items() if k[1] > old}
            self.dark, self.answered = ({k for k in x if k[1] > old} for x in (self.dark, self.answered))
            self.rates = {k: v for k, v in self.rates.items() if k[1] > old}
            self.stored, self.changed = ({k for k in x if k[2] > old} for x in (self.stored, self.changed))
            self.readings = {k: {t: v for t, v in x.items() if t > old} for k, x in self.readings.items()}

    def last_heard(self) -> float:
        """When Binance was last heard on the connection that is quiet the longest: one group of contracts that stands still is not hidden by the others (ERRORS M1523)"""
        with self.lock:
            return min([*self.seen.values(), *(at + SPOT_QUIET_S for at in self.spot_seen.values())], default=self.began)

    def candle(self, market: str, symbol: str, t: int) -> tuple | None:
        with self.lock:
            return self.candles.get((market, symbol, t))

    def close_of(self, contract: str, series: str, t: int) -> float | None:
        """the reading at the end of the candle that opens at t: where TradingView's next one opens"""
        v = self.readings.get((contract, series), {}).get(t + STEP)
        return v[0] if v and v[0] > 0 else None

    def forced(self, x: dict, t: int) -> tuple:
        """long and short coins liquidated, then their values"""
        side = {s: [(z, z * p) for s2, _, z, p in self.liquidations.get((x["contract"], t), ()) if s2 == s] for s in ("SELL", "BUY")}     # a forced sell closes a long
        return (*(d.scaled(math.fsum(z for z, _ in side[s]), x["multiplier"]) for s in ("SELL", "BUY")), *(math.fsum(v for _, v in side[s]) for s in ("SELL", "BUY")))


def addresses(items: list[dict]) -> list[tuple[str, int, str]]:
    """(market, part, address) of every connection of a line. `part` of an item is its futures connection."""
    out = []
    for n, i in enumerate(range(0, len(items), PER_SOCKET)):
        part = items[i:i + PER_SOCKET]
        for x in part:
            x["part"] = n
        streams = [f"{x['contract'].lower()}@{s}" for x in part for s in ("kline_5m", "markPrice@1s", "forceOrder")]
        out.append(("F", n, FUTURES_WS + urllib.parse.quote("/".join(streams), safe="/@")))
        if spot := [f"{x['pair'].lower()}@kline_5m" for x in part if x["pair"]]:
            out.append(("S", n, SPOT_WS + urllib.parse.quote("/".join(spot), safe="/@")))
    return out


def forever(state: State, once, until, **name) -> None:
    """A connection that is opened again whatever ends it. `once(heard)` calls heard() when a message came."""
    wait = [1]

    def heard():
        wait[0] = 1
    while not until():
        try:
            once(heard)
        except Exception as e:  # noqa: BLE001 - whatever ends a connection, the next one starts
            state.lost += 1
            say("lost", **name, error=f"{type(e).__name__}: {e}"[:120])
            time.sleep(wait[0])
            wait[0] = min(wait[0] * 2, 30)


def listen(state: State, line: str, market: str, part: int, url: str, until=lambda: False) -> None:
    def once(heard):
        ws, opened = create_connection(url, timeout=SILENT_S, **tv._proxy()), time.time()
        try:
            while not until():
                if (x := json.loads(ws.recv()).get("data")) and "e" in x:
                    state.take(market, part, x, time.time())
                    heard()
                if time.time() - opened > RENEW_S and time.time() % HOUR // 60 == RENEW_AT[line]:
                    return
        finally:
            ws.close()
    forever(state, once, until, line=line, market=market, part=part)


def follow(state: State, wanted: list[tuple[str, str]], part: int, until=lambda: False) -> None:
    """The 5-minute series of TradingView that are held open. Every connect brings the last HELD_BARS again."""
    def once(heard):
        ws = create_connection(TV_WS, origin=tv.ORIGIN, timeout=60, **tv._proxy())
        try:
            ws.send(tv.frame("set_auth_token", ["unauthorized_user_token"]))
            sessions = {tv._id("cs_"): w for w in wanted}
            for chart, (contract, series) in sessions.items():
                definition = "=" + json.dumps({"symbol": f"BINANCE:{d.TV_NAME.get(contract, contract)}.P{series}", "adjustment": "splits", "session": "regular"}, separators=(",", ":"))
                ws.send(tv.frame("chart_create_session", [chart, ""]))
                ws.send(tv.frame("resolve_symbol", [chart, "sym", definition]))
                ws.send(tv.frame("create_series", [chart, "s1", "s1", "sym", tv.RESOLUTIONS["5m"], HELD_BARS]))
            while not until():
                objects, beats = tv.parse_frames(ws.recv())
                for beat in beats:
                    ws.send(beat)
                for x in objects:
                    method, params = x.get("m"), x.get("p") or [None]
                    if method in ("critical_error", "protocol_error"):
                        raise ConnectionError(str(params)[:100])
                    if not isinstance(params[0], str) or params[0] not in sessions:
                        continue
                    contract, series = sessions[params[0]]
                    if method in ("symbol_error", "series_error"):
                        say("no_series", contract=contract, series=series, error=method)
                    bars: dict[int, tuple] = {}
                    if method in ("timescale_update", "du"):
                        tv.absorb([x], bars)
                    if points := [(t, b[1], b[4]) for t, b in bars.items() if t % STEP == 0]:
                        state.reading(contract, series, points, time.time())
                        heard()
        finally:
            ws.close()
    forever(state, once, until, line="TradingView", part=part)


# ---- the database ----

CANDLE = "open, high, low, close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt"
SPOT_CANDLE = "volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt"
FORCED = "liquidated_long_volume, liquidated_short_volume, liquidated_long_usdt, liquidated_short_usdt"
KEEP = " ON CONFLICT DO NOTHING"
excluded = lambda columns: ", ".join("EXCLUDED." + c.strip() for c in columns.split(","))   # noqa: E731
INSERT_5M = (f"INSERT INTO asset_derivative_5m (bar_time, {CANDLE}, contract_key, open_interest, open_interest_usdt, global_account_ratio, funding_rate, {FORCED}) "
             "VALUES (" + ",".join(["%s"] * 19) + ")")
INSERT_FILE = f"INSERT INTO asset_derivative_5m (bar_time, {CANDLE}, contract_key) VALUES (" + ",".join(["%s"] * 11) + ")"
INSERT_SPOT = f"INSERT INTO asset_taker_5m (bar_time, {SPOT_CANDLE}, asset_key, venue_key) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)"
REPLACE_5M = f" ON CONFLICT (contract_key, bar_time) DO UPDATE SET ({CANDLE}, ingestion_time) = ({excluded(CANDLE)}, statement_timestamp())"
REPLACE_SPOT = f" ON CONFLICT (asset_key, bar_time) DO UPDATE SET ({SPOT_CANDLE}, venue_key, ingestion_time) = ({excluded(SPOT_CANDLE)}, EXCLUDED.venue_key, statement_timestamp())"
# an hour is written once its twelve candles are there, or when every one that is not is known to have had no trade (%(asked)s). A stored hour that has
# more than its 5 minutes (written before they were recorded) stays; a sum with a part missing is NULL.
whole = lambda column: f"CASE WHEN count({column}) = count(*) THEN sum({column}) END"   # noqa: E731
last_of = lambda column: f"max({column}) FILTER (WHERE extract(minute FROM bar_time) = 55)"   # noqa: E731
ROLL = f"""
INSERT INTO asset_derivative_1h (contract_key, bar_time, {CANDLE}, open_interest, open_interest_usdt, global_account_ratio)
SELECT contract_key, date_trunc('hour', bar_time, 'UTC') AS h, (array_agg(open ORDER BY bar_time))[1], max(high), min(low), (array_agg(close ORDER BY bar_time DESC))[1],
       sum(volume), {whole('volume_usdt')}, {whole('trades')}, {whole('taker_buy_volume')}, {whole('taker_buy_usdt')},
       {last_of('open_interest')}, {last_of('open_interest_usdt')}, {last_of('global_account_ratio')}
FROM asset_derivative_5m WHERE contract_key = ANY(%(keys)s) AND bar_time >= %(since)s AND bar_time < %(until)s GROUP BY 1, 2 HAVING count(*) = 12 OR %(asked)s
ON CONFLICT (contract_key, bar_time) DO UPDATE SET ({CANDLE}) = ({excluded(CANDLE)}), open_interest = coalesce(EXCLUDED.open_interest, asset_derivative_1h.open_interest),
  open_interest_usdt = coalesce(EXCLUDED.open_interest_usdt, asset_derivative_1h.open_interest_usdt), global_account_ratio = coalesce(EXCLUDED.global_account_ratio, asset_derivative_1h.global_account_ratio),
  ingestion_time = statement_timestamp()
WHERE EXCLUDED.taker_buy_volume IS NOT NULL OR asset_derivative_1h.taker_buy_volume IS NULL"""
ROLL_FORCED = f"""
INSERT INTO asset_liquidation_1h (contract_key, bar_time, long_volume, short_volume, long_usdt, short_usdt)
SELECT contract_key, date_trunc('hour', bar_time, 'UTC'), sum(liquidated_long_volume), sum(liquidated_short_volume), {whole('liquidated_long_usdt')}, {whole('liquidated_short_usdt')}
FROM asset_derivative_5m WHERE contract_key = ANY(%(keys)s) AND bar_time >= %(since)s AND bar_time < %(until)s GROUP BY 1, 2
HAVING (count(*) = 12 OR %(asked)s) AND count(liquidated_long_volume) = count(*) ON CONFLICT DO NOTHING"""
ROLL_SPOT = f"""
INSERT INTO asset_taker_1h (asset_key, bar_time, {SPOT_CANDLE}, venue_key)
SELECT asset_key, date_trunc('hour', bar_time, 'UTC'), sum(volume), sum(volume_usdt), sum(trades), sum(taker_buy_volume), sum(taker_buy_usdt), max(venue_key)
FROM asset_taker_5m WHERE asset_key = ANY(%(assets)s) AND bar_time >= %(since)s AND bar_time < %(until)s GROUP BY 1, 2 HAVING count(*) = 12 OR %(asked)s
ON CONFLICT (asset_key, bar_time) DO UPDATE SET ({SPOT_CANDLE}, venue_key, ingestion_time) = ({excluded(SPOT_CANDLE)}, EXCLUDED.venue_key, statement_timestamp())
WHERE asset_taker_1h.volume <= EXCLUDED.volume * (1 + 1e-9)"""


def database():
    conn = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, connect_timeout=10, options="-c statement_timeout=120000")
    conn.execute("SET ROLE asset_loader")
    return conn


def scope(conn) -> list[dict]:
    """The contracts whose 5 minutes are loaded and their spot pair on Binance, with the time up to which each has Binance's files."""
    rows = conn.execute("""
        SELECT c.asset_id, c.asset_key, k.contract_key, k.contract, k.multiplier, v.venue_key, split_part(v.venue_symbol, ':', 2),
               (SELECT extract(epoch FROM max(cutoff))::bigint FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'FUTURES_5M' AND l.status = 'SUCCESS'),
               (SELECT extract(epoch FROM max(cutoff))::bigint FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'SPOT_TAKER_5M' AND l.status = 'SUCCESS'),
               (SELECT extract(epoch FROM max(last_time))::bigint FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'FUNDING' AND l.status = 'SUCCESS')
        FROM asset_derivative_contract k JOIN asset_catalog c USING (asset_key)
        LEFT JOIN asset_venue v ON v.asset_key = c.asset_key AND v.role = 'primary' AND v.venue = k.venue
        WHERE c.status = 'active' AND k.venue = %s AND k.status = 'active'
          AND EXISTS (SELECT 1 FROM asset_derivative_log l WHERE l.asset_key = c.asset_key AND l.dataset = 'FUTURES_5M' AND l.status = 'SUCCESS') ORDER BY c.asset_key""", (d.VENUE,)).fetchall()
    out = [dict(zip(("asset_id", "asset_key", "contract_key", "contract", "multiplier", "venue_key", "pair", "until", "spot_until", "funding_until"), r)) for r in rows]
    left = {}
    for key, dataset, start in conn.execute(LEFT_SQL, (LEFT_DAYS,)).fetchall():
        left.setdefault((key, "futures" if dataset == "FUTURES_5M" else "spot"), []).append(start)
    for x in out:
        x["part"], x["left"] = 0, {kind: left.get((x["asset_key"], kind), []) for kind in ("futures", "spot")}
        x["pair"] = x["pair"] and d.ARCHIVE_NAME.get(x["pair"], x["pair"])
        if x["spot_until"] is None:                             # no spot history of this coin, so no live candles that would stand alone
            x["pair"] = None
    return out


def candle_row(x: dict, t: int, b: tuple) -> tuple:
    return stamp(t), *d.per_coin(b, x["multiplier"]), x["contract_key"]


def spot_row(x: dict, t: int, b: tuple) -> tuple:
    return stamp(t), *b[4:], x["asset_key"], x["venue_key"]


def many(conn, sql: str, rows: list[tuple]) -> int:
    if not rows:
        return 0
    with conn.cursor() as cur:
        cur.executemany(sql, rows)
        return max(cur.rowcount, 0)


def closed_end(now: float) -> int:
    return int(now - CLOSE_S) // STEP * STEP


def write_closed(conn, state: State, items: list[dict], now: float) -> dict:
    """Every closed candle the lines saw whole, settled funding included. Candles already stored stay as they are."""
    end = closed_end(now)
    futures, spot, keys = [], [], []
    with state.lock:
        settled = dict(state.settled)
        for x in items:
            for t in range(max(end - KEEP_S, int(state.began) // STEP * STEP), end, STEP):
                c = x["contract"]
                k = ("F", c, t)
                if k not in state.stored and (b := state.candles.get(k)) and b[0] and b[2][4] > 0:
                    row = candle_row(x, t, b[2])
                    oi = state.close_of(c, "_OI", t)
                    oi = oi and d.scaled(oi, x["multiplier"])
                    heard = (x["part"], t) not in state.dark and state.seen.get(x["part"], 0) >= t + STEP
                    futures.append((*row, oi, oi and oi * row[4], state.close_of(c, "_LSR", t), state.rates.get((c, t)), *(state.forced(x, t) if heard else (None,) * 4)))
                    keys.append(k)
                k = ("S", x["pair"], t)
                if x["pair"] and k not in state.stored and (b := state.candles.get(k)) and b[0] and b[2][4] > 0:
                    spot.append(spot_row(x, t, b[2]))
                    keys.append(k)
    contract = {x["contract"]: x["contract_key"] for x in items}
    with conn.transaction():
        out = {"futures": many(conn, INSERT_5M + KEEP, futures), "spot": many(conn, INSERT_SPOT + KEEP, spot),
               "funding": many(conn, "INSERT INTO asset_funding_rate (funding_time, rate, interval_hours, contract_key) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                               [(stamp(t), rate, hours, contract[s]) for (s, t), (rate, hours) in settled.items() if s in contract and hours > 0])}
    with state.lock:
        state.stored.update(keys)
    return out | {"readings": write_readings(conn, state, items, end)}


def write_readings(conn, state: State, items: list[dict], end: int) -> int:
    """Open interest and the ratio of stored candles that had none yet, from what TradingView's held series say now."""
    by = {x["contract_key"]: x for x in items}
    oi, ratio = [], []
    lack = conn.execute("SELECT contract_key, extract(epoch FROM bar_time)::bigint, close, open_interest IS NULL, global_account_ratio IS NULL FROM asset_derivative_5m "
                        "WHERE contract_key = ANY(%s) AND bar_time >= %s AND (open_interest IS NULL OR global_account_ratio IS NULL)", (list(by), stamp(end - KEEP_S))).fetchall()
    with state.lock:
        for key, t, close, no_oi, no_ratio in lack:
            x = by[key]
            if no_oi and (v := state.close_of(x["contract"], "_OI", t)):
                v = d.scaled(v, x["multiplier"])
                oi.append((v, v * close, key, stamp(t)))
            if no_ratio and (v := state.close_of(x["contract"], "_LSR", t)):
                ratio.append((v, key, stamp(t)))
    return fill_readings(conn, oi, ratio)


def fill_readings(conn, oi: list[tuple], ratio: list[tuple]) -> int:
    return (many(conn, "UPDATE asset_derivative_5m SET open_interest = %s, open_interest_usdt = %s WHERE contract_key = %s AND bar_time = %s AND open_interest IS NULL", oi)
            + many(conn, "UPDATE asset_derivative_5m SET global_account_ratio = %s WHERE contract_key = %s AND bar_time = %s AND global_account_ratio IS NULL", ratio))


def roll(conn, items: list[dict], since: int, until: int, asked: bool = False) -> None:
    """The hours of these contracts from their 5 minutes."""
    p = {"keys": [x["contract_key"] for x in items], "assets": [x["asset_key"] for x in items if x["pair"]], "since": stamp(since // HOUR * HOUR),
         "until": stamp(until // HOUR * HOUR), "asked": asked}
    if p["since"] < p["until"]:
        with conn.transaction():
            for sql in (ROLL, ROLL_FORCED, ROLL_SPOT):
                conn.execute(sql, p)


# ---- what the lines missed, and what Binance does not stream ----

def bars(x: dict, series: str, since: int, timeframe: str = "5m") -> dict[int, tuple] | None:
    """A series of TradingView, time -> (open, high, low, close, volume); None when it did not answer or has no such series."""
    name, step = d.TV_NAME.get(x["contract"], x["contract"]), tv.SECONDS[timeframe]
    try:
        return {b[0]: b[1:] for b in tv.fetch_bars(f"BINANCE:{name}.P{series}", timeframe, since=since, page=max(10, min(2000, int(time.time() - since) // step + 5)), timeout=30)[0]}
    except Exception as e:  # noqa: BLE001 - no such series, no connection, no answer: the next time
        say("no_series", asset=x["asset_id"], series=series or "price", error=type(e).__name__)
        return None


def spot_candles(x: dict, since: int, end: int) -> dict[int, tuple]:
    out: dict[int, tuple] = {}
    while since < end:                                          # 1,000 candles an answer
        query = urllib.parse.urlencode({"symbol": x["pair"], "interval": "5m", "startTime": since * 1000, "endTime": end * 1000 - 1, "limit": 1000})
        got = json.loads(archive.get(f"{SPOT_API}?{query}") or b"[]")
        out |= {k[0] // 1000: (*map(float, k[1:6]), float(k[7]), int(k[8]), float(k[9]), float(k[10])) for k in got}
        if len(got) < 1000:
            break
        since = got[-1][0] // 1000 + STEP
    return out


def lacking(conn, state: State, x: dict, end: int, look: int) -> dict:
    """The candles of this coin that are not there or not whole, since Binance's last file."""
    since = max(x["until"], end - look)
    have = {r[0]: r[1:] for r in conn.execute("SELECT extract(epoch FROM bar_time)::bigint, open_interest, global_account_ratio, liquidated_long_volume, funding_rate, close "
                                              "FROM asset_derivative_5m WHERE contract_key = %s AND bar_time >= %s", (x["contract_key"], stamp(end - look)))}
    spot = set()
    if x["pair"]:
        first = max(x["spot_until"], end - look)
        spot = {t for t in range(first, end, STEP) if (x["pair"], t) not in state.answered} - {r[0] for r in conn.execute(
            "SELECT extract(epoch FROM bar_time)::bigint FROM asset_taker_5m WHERE asset_key = %s AND bar_time >= %s", (x["asset_key"], stamp(first)))}
    last = conn.execute("SELECT extract(epoch FROM funding_time)::bigint, interval_hours FROM asset_funding_rate WHERE contract_key = %s ORDER BY funding_time DESC LIMIT 1",
                        (x["contract_key"],)).fetchone()
    return {"candles": {t for t in range(since, end, STEP) if (x["contract"], t) not in state.answered} - have.keys(), "closes": {t: r[4] for t, r in have.items()},
            "open_interest": {t for t, r in have.items() if r[0] is None}, "ratio": {t for t, r in have.items() if r[1] is None},
            "liquidations": {t for t, r in have.items() if r[2] is None}, "rate": {t for t, r in have.items() if r[3] is None}, "spot": spot, "funding": last}


def fill(conn, pool, state: State, items: list[dict], now: float, look: int) -> dict:
    """Asks for what is lacking and writes it. An answer without the candle leaves it for the next time, unless later ones are there: then nothing traded."""
    end = closed_end(now)
    done = dict.fromkeys(("futures", "spot", "readings", "liquidations", "rates", "funding"), 0)
    work = [(x, lacking(conn, state, x, end, look)) for x in items]

    def ask(job: tuple) -> tuple:
        x, need = job
        due, new = settlements(state, x, need["funding"], now), need["candles"]
        got = {name: bars(x, series, min(when) - STEP) if when else None for name, series, when in (
            ("price", "", new), ("open_interest", "_OI", need["open_interest"] | new), ("ratio", "_LSR", need["ratio"] | new),
            ("short", "_LQBUY", need["liquidations"] | new), ("long", "_LQSELL", need["liquidations"] | new), ("rate", "_FR", need["rate"] | new))}
        got["settled"] = bars(x, "_FR", min(due) - HOUR, "1h") if due else None
        try:
            got["spot"] = spot_candles(x, min(need["spot"]), end) if need["spot"] else {}
        except (OSError, ValueError) as e:
            say("no_series", asset=x["asset_id"], series="spot", error=type(e).__name__)
            got["spot"] = {}
        return x, need, due, got

    wanted = [t for _, need in work for t in need["liquidations"] | need["candles"]]
    witness = next((x for x in items if x["contract"] == d.WITNESS), None) if wanted else None
    heard = sorted({t for series in ("_LQSELL", "_LQBUY") for t in bars(witness, series, min(wanted) - d.DARK_S) or ()}) if witness else []
    silent = d.dark_spans(heard, STEP, end)

    def nobody(t: int) -> bool:
        """No liquidation in a candle means none only where the source went on writing: the busiest contract has one in it or later, and no quarter of a day without any there
        (ERRORS M1525). Else it is asked again the next time."""
        return bool(witness) and (not heard or heard[-1] < t or any(a <= t < b for a, b in silent))

    for x, need, due, got in pool.map(ask, work):
        m, k, closes, rows = x["multiplier"], x["contract_key"], need["closes"], []
        price, touched = got["price"] or {}, set(need["liquidations"] | need["open_interest"] | need["ratio"])
        for t in sorted(need["candles"]):
            b = price.get(t)
            if not b or not b[4]:
                if price and min(price) < t < max(price):       # its neighbours are there: this one had no trade
                    state.answered.add((x["contract"], t))
                continue
            mine = state.candle("F", x["contract"], t)          # a quiet coin: nothing traded after the last state we saw, so it is whole
            seen_whole = mine and math.isclose(mine[2][4], b[4], rel_tol=1e-9) and mine[2][3] == b[3]
            rows.append(candle_row(x, t, mine[2]) if seen_whole else (stamp(t), *(d.scaled(v, 1 / m) for v in b[:4]), d.scaled(b[4], m), None, None, None, None, k))
            closes[t] = rows[-1][4]
            touched.add(t)
        after = lambda name, t: v[0] if (v := (got[name] or {}).get(t + STEP)) and v[0] > 0 else None   # noqa: B023, E731 - the reading at the close = the next candle's open
        oi = [(d.scaled(v, m), d.scaled(v, m) * closes[t], k, stamp(t)) for t in closes if (t in need["open_interest"] or t in need["candles"]) and (v := after("open_interest", t))]
        ratio = [(v, k, stamp(t)) for t in closes if (t in need["ratio"] or t in need["candles"]) and (v := after("ratio", t))]
        forced = []
        if got["long"] is not None and got["short"] is not None:
            forced = [(*(d.scaled((got[s].get(t) or (0,) * 5)[4] or 0.0, m) for s in ("long", "short")), k, stamp(t)) for t in closes
                      if (t in need["liquidations"] or t in need["candles"]) and (t in got["long"] or t in got["short"] or not nobody(t))]
        rate = [(r, k, stamp(t)) for t in closes if (t in need["rate"] or t in need["candles"]) and (r := rate_at(got["rate"], t + STEP)) is not None]
        rates = [(stamp(t), r, need["funding"][1], k) for t in due if (r := rate_at(got["settled"], t)) is not None]
        spot = [spot_row(x, t, b) for t, b in got["spot"].items() if t in need["spot"] and b[4] > 0]
        if got["spot"]:                                         # the address gives a candle without a trade too
            state.answered |= {(x["pair"], t) for t, b in got["spot"].items() if t in need["spot"] and b[4] <= 0}
        with conn.transaction():
            done["futures"] += many(conn, INSERT_FILE + KEEP, rows)
            done["spot"] += many(conn, INSERT_SPOT + KEEP, spot)
            done["readings"] += fill_readings(conn, oi, ratio)
            done["liquidations"] += many(conn, "UPDATE asset_derivative_5m SET liquidated_long_volume = %s, liquidated_short_volume = %s WHERE contract_key = %s AND bar_time = %s "
                                               "AND liquidated_long_volume IS NULL", forced)
            done["rates"] += many(conn, "UPDATE asset_derivative_5m SET funding_rate = %s WHERE contract_key = %s AND bar_time = %s AND funding_rate IS NULL", rate)
            done["funding"] += many(conn, "INSERT INTO asset_funding_rate (funding_time, rate, interval_hours, contract_key) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING", rates)
        touched |= {int(r[0].timestamp()) for r in spot}
        if touched:                                             # only hours whose every candle was asked for and is there or had no trade
            whole_from = max(end - look, x["until"])
            whole_from += -whole_from % HOUR
            open_still = {t // HOUR * HOUR for t in need["candles"] if t not in closes and (x["contract"], t) not in state.answered}
            open_still |= {t // HOUR * HOUR for t in need["spot"] if t not in got["spot"]}
            for h in sorted({t // HOUR * HOUR for t in touched} - open_still):
                if whole_from <= h and h + HOUR <= end:
                    roll(conn, [x], h, h + HOUR, True)
    return {k: v for k, v in done.items() if v}


def settlements(state: State, x: dict, last: tuple | None, now: float) -> list[int]:
    """The settlements since the last stored one, by its interval. None that the stream says were none: it showed a later one as the next."""
    if not last:
        return []
    f = state.funding.get(x["contract"])
    stop = min(now - 180, f["since"] - 1) if f else now - 180
    step = min(last[1] * HOUR, f["next"] - last[0]) if f and f["next"] > last[0] else last[1] * HOUR      # the next one comes sooner than the last one's hours: a shorter interval began
    return list(range(last[0] + step, int(stop) + 1, step))


def rate_at(series: dict[int, tuple] | None, t: int) -> float | None:
    """TradingView writes only the candles in which the rate changed: the last value before the settlement holds."""
    before = [b for b in (series or {}) if b < t]
    return series[max(before)][3] if before else None


# ---- the day after: Binance's own files ----

def off(pairs: list[tuple]) -> float | None:
    """The largest difference between live and file in percent; None: no live value to compare."""
    each = [abs(a / b - 1) * 100 for a, b in pairs if a is not None and b]
    return round(max(each), 4) if each else None


def log(conn, x: dict, datasets: tuple, source: str, start: int, rows: int, facts: dict) -> None:
    many(conn, "INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, rows_written, first_time, last_time, facts) VALUES (%s,%s,%s,%s,%s,'SUCCESS',%s,%s,%s,%s)",
         [(f"live-{stamp(start):%Y%m%d}", x["asset_key"], name, source, stamp(start + DAY), rows, stamp(start), stamp(start + DAY - step), Jsonb(facts))
          for name, step in zip(datasets, (STEP, HOUR))])


def only_file(conn, table: str, owner: str, key: int, start: int, step: int, candles: dict) -> None:
    """A candle of a whole day's file without a trade has no row, whatever was seen live."""
    if len(candles) == DAY // STEP:
        traded = sorted({t // step * step for t, b in candles.items() if b[4] > 0})
        conn.execute(f"DELETE FROM {table} WHERE {owner} = %s AND bar_time >= %s AND bar_time < %s AND bar_time <> ALL(%s)",
                     (key, stamp(start), stamp(start + DAY), [stamp(t) for t in traded]))


GONE_S = DAY                           # Binance leaves a day's file out now and then (XMR's readings of 17 December 2023, its candles of 28 December 2026): waited for a day longer than usual, and longer while no later day's is out.
# What there is of the day is read then, the days after it wait no longer, and the day is asked for again for LEFT_DAYS (check round 2026-12-30, B3-2: three days of waiting held back three days of top traders)
LEFT_DAYS = 30
LEFT_SQL = """SELECT asset_key, dataset, extract(epoch FROM first_time)::bigint FROM asset_derivative_log l WHERE dataset IN ('FUTURES_5M', 'SPOT_TAKER_5M') AND status = 'SUCCESS' AND facts ->> 'left_out' = 'true'
AND cutoff > (SELECT max(cutoff) FROM asset_derivative_log) - make_interval(days => %s)
AND NOT EXISTS (SELECT 1 FROM asset_derivative_log n WHERE n.asset_key = l.asset_key AND n.dataset = l.dataset AND n.cutoff = l.cutoff AND n.status = 'SUCCESS' AND n.load_id > l.load_id) ORDER BY 3"""


def day_files(kind: str, x: dict, start: int) -> list[str]:
    day = f"{stamp(start):%Y-%m-%d}"
    if kind == "spot":
        return [f"{d.FILES}/{d.SPOT}/daily/klines/{x['pair']}/5m/{x['pair']}-5m-{day}.zip"]
    return [f"{d.FILES}/{d.FUTURES}/daily/klines/{x['contract']}/5m/{x['contract']}-5m-{day}.zip", f"{d.FILES}/{d.FUTURES}/daily/metrics/{x['contract']}/{x['contract']}-metrics-{day}.zip"]


def left_out(kind: str, x: dict, start: int, today: int) -> bool:
    """A later day has its files: this one is not only late"""
    return today - start > GONE_S and any(all(archive.get(u) for u in day_files(kind, x, day)) for day in range(start + DAY, min(today, start + 4 * DAY), DAY))


def day_file(read, gone: bool) -> dict:
    """What the day's file says; one that is not there is waited for (FileNotFoundError), until it is `gone`: then the day keeps what was heard live."""
    try:
        return read()
    except FileNotFoundError:
        if not gone:
            raise
        return {}


def correct_futures(conn, x: dict, start: int, gone: bool = False) -> dict:
    """One day of a contract. Its readings file holds 00:00 to 23:55, so it ends the candle before the day and not the day's last one."""
    name, key = x["contract"], x["contract_key"]
    prices, metrics = day_files("futures", x, start)
    candles, readings = day_file(lambda: d.candle_rows(prices), gone), day_file(lambda: d.reading_rows(metrics, STEP), gone)
    rows = [candle_row(x, t, b) for t, b in candles.items() if b[4] > 0]
    had = {r[0]: r[1:] for r in conn.execute("SELECT bar_time, close, volume, taker_buy_volume, open_interest, global_account_ratio FROM asset_derivative_5m "
                                             "WHERE contract_key = %s AND bar_time >= %s AND bar_time < %s", (key, stamp(start - STEP), stamp(start + DAY)))}
    both = [(had[r[0]], r) for r in rows if r[0] in had]
    read = {t: (r[0] and d.scaled(r[0], x["multiplier"]), *r[1:]) for t, r in readings.items()}
    live = [(had[stamp(t - STEP)], r) for t, r in read.items() if stamp(t - STEP) in had]
    facts = {"candles": len(rows), "candles_live": len(both), "close_off_pct": off([(a[0], b[4]) for a, b in both]), "volume_off_pct": off([(a[1], b[5]) for a, b in both]),
             "taker_off_pct": off([(a[2], b[8]) for a, b in both]), "open_interest_off_pct": off([(a[3], r[0]) for a, r in live]), "ratio_off_pct": off([(a[4], r[2]) for a, r in live])} | ({"left_out": True} if gone else {})
    with conn.transaction():
        only_file(conn, "asset_derivative_5m", "contract_key", key, start, STEP, candles)
        only_file(conn, "asset_derivative_1h", "contract_key", key, start, HOUR, candles)
        many(conn, INSERT_FILE + REPLACE_5M, rows)
        roll(conn, [x | {"pair": None}], start, start + DAY, True)
        for table, step in (("asset_derivative_5m", STEP), ("asset_derivative_1h", HOUR)):
            many(conn, f"UPDATE {table} SET open_interest = coalesce(%s, open_interest), open_interest_usdt = coalesce(%s, open_interest_usdt), "
                       "global_account_ratio = coalesce(%s, global_account_ratio), top_account_ratio = coalesce(%s, top_account_ratio), "
                       "top_position_ratio = coalesce(%s, top_position_ratio) WHERE contract_key = %s AND bar_time = %s", [(*r, key, stamp(t - step)) for t, r in read.items() if t % step == 0])
        log(conn, x, ("FUTURES_5M", "FUTURES_1H"), name, start, len(rows), facts)
    return facts


def correct_spot(conn, x: dict, start: int, gone: bool = False) -> dict:
    name = x["pair"]
    candles = day_file(lambda: d.candle_rows(day_files("spot", x, start)[0]), gone)
    rows = [spot_row(x, t, b) for t, b in candles.items() if b[4] > 0]
    had = {r[0]: r[1:] for r in conn.execute("SELECT bar_time, volume, taker_buy_volume FROM asset_taker_5m WHERE asset_key = %s AND bar_time >= %s AND bar_time < %s",
                                             (x["asset_key"], stamp(start), stamp(start + DAY)))}
    both = [(had[r[0]], r) for r in rows if r[0] in had]
    facts = {"candles": len(rows), "candles_live": len(both), "volume_off_pct": off([(a[0], b[1]) for a, b in both]), "taker_off_pct": off([(a[1], b[4]) for a, b in both])} | ({"left_out": True} if gone else {})
    with conn.transaction():
        only_file(conn, "asset_taker_5m", "asset_key", x["asset_key"], start, STEP, candles)
        conn.execute("DELETE FROM asset_taker_1h WHERE asset_key = %s AND bar_time >= %s AND bar_time < %s", (x["asset_key"], stamp(start), stamp(start + DAY)))
        many(conn, INSERT_SPOT + REPLACE_SPOT, rows)
        roll(conn, [x], start, start + DAY, True)
        log(conn, x, ("SPOT_TAKER_5M", "SPOT_TAKER_1H"), name, start, len(rows), facts)
    return facts


def correct(conn, pool, items: list[dict], now: float) -> set[str]:
    """Every day whose files are out since the last one read, day by day and per coin; a month's funding once its file is out. Returns the coins it changed."""
    today, since, touched = int(now) // DAY * DAY, now, set()
    for x in items:
        for kind, column, run in (("futures", "until", correct_futures), ("spot", "spot_until", correct_spot)):
            while (kind == "futures" or x["pair"]) and x[column] + DAY <= today:
                start = x[column] // DAY * DAY
                try:
                    try:
                        facts = run(conn, x, start)
                    except FileNotFoundError:
                        if not left_out(kind, x, start, today):
                            if today - start > DAY:                                             # later than ever before: seen in the log, not only by what is missing on a page
                                say("file_waited", asset=x["asset_id"], kind=kind, day=stamp(start).date())
                            break
                        facts = run(conn, x, start, True)
                        x["left"][kind].append(start)
                except (OSError, ValueError, LookupError, zipfile.BadZipFile) as e:
                    say("file_failed", asset=x["asset_id"], kind=kind, day=stamp(start).date(), error=type(e).__name__)
                    break
                say("corrected", asset=x["asset_id"], kind=kind, day=stamp(start).date(), **facts)
                x[column], since = start + DAY, min(since, start - HOUR)                        # its first reading belongs to the hour before
                touched.add(x["asset_id"])
            for start in list(x["left"][kind]):                 # a day left out whose files came after all
                try:
                    if (kind == "futures" or x["pair"]) and all(archive.get(u) for u in day_files(kind, x, start)):
                        say("corrected", asset=x["asset_id"], kind=kind, day=stamp(start).date(), late=True, **run(conn, x, start))
                        x["left"][kind].remove(start)
                        since = min(since, start - HOUR)
                        touched.add(x["asset_id"])
                except (OSError, ValueError, LookupError, zipfile.BadZipFile) as e:
                    say("file_failed", asset=x["asset_id"], kind=kind, day=stamp(start).date(), error=type(e).__name__)
        last, name = stamp(stamp(today).replace(day=1).timestamp() - DAY), x["contract"]
        try:
            if (x["funding_until"] or 0) < last.timestamp() and archive.get(f"{d.FILES}/{d.FUTURES}/monthly/fundingRate/{name}/{name}-fundingRate-{last:%Y-%m}.zip"):
                result = d.load(conn, pool, "FUNDING", x, f"live-{last:%Y%m}", stamp(int(now) // HOUR * HOUR))
                say("corrected", kind="funding", **result)
                x["funding_until"] = conn.execute("SELECT extract(epoch FROM max(last_time))::bigint FROM asset_derivative_log WHERE asset_key = %s AND dataset = 'FUNDING' AND status = 'SUCCESS'",
                                                  (x["asset_key"],)).fetchone()[0]
        except (OSError, ValueError) as e:                      # this coin the next time; the others go on
            say("file_failed", asset=x["asset_id"], kind="funding", day=last.date(), error=type(e).__name__)
    if touched:
        d.quality(conn, stamp(since))
    return touched


# ---- Redis ----

rounded = lambda v, n=2: None if v is None else round(v, n)   # noqa: E731
window_start = lambda now: (int(now) // DAY - WINDOW_DAYS) * DAY   # noqa: E731
name_of = lambda market, asset_id: f"asset:{'funding' if market == 'P' else ('derivatives' if market == 'F' else 'spot_taker') + ':5m'}:{asset_id}"   # noqa: E731


def futures_fields(r: tuple, closed: int) -> list:
    """open .. close, volume, volume_usdt, trades, taker buy, its value, open interest, its value, ratio, rate, long and short liquidated, their values"""
    return [*r[:5], rounded(r[5]), *r[6:8], rounded(r[8]), r[9], rounded(r[10]), *r[11:15], rounded(r[15]), rounded(r[16]), closed]


def spot_fields(r: tuple, closed: int) -> list:
    return [r[0], rounded(r[1]), *r[2:4], rounded(r[4]), closed]


class Mirror:
    """What the sites read. Closed candles come from the database, the running one from memory; the lock keeps an older picture from landing last."""

    def __init__(self, client):
        self.client, self.lock, self.whole, self.failed, self.refilled = client, threading.Lock(), True, 0.0, 0.0

    def guard(self, work, *args) -> None:
        """Redis away: the service goes on, and everything is written again once it is back."""
        try:
            with self.lock:
                work(*args)
        except redis.RedisError as e:
            self.whole = True
            if time.time() - self.failed > 60:
                self.failed = time.time()
                say("redis_failed", error=type(e).__name__)

    def closed(self, conn, items: list[dict], since: int, anew: set[str] = frozenset()) -> None:
        """The stored candles from `since` on; of the coins in `anew`, and of every coin after Redis was empty, the whole window."""
        self.guard(self._closed, conn, items, since, anew)

    def _closed(self, conn, items, since, anew) -> None:
        now = time.time()
        everything, floor = self.whole or not self.client.exists(EPOCH), window_start(now)
        news = []
        for x in items:
            fresh = everything or x["asset_id"] in anew
            start = floor if fresh else max(since, floor)
            rows = {"F": [(r[0], futures_fields(r[1:], 1)) for r in conn.execute(
                f"SELECT extract(epoch FROM bar_time)::bigint, {CANDLE}, open_interest, open_interest_usdt, global_account_ratio, funding_rate, {FORCED} FROM asset_derivative_5m "
                "WHERE contract_key = %s AND bar_time >= %s", (x["contract_key"], stamp(start)))]}
            if x["pair"]:
                rows["S"] = [(r[0], spot_fields(r[1:], 1)) for r in conn.execute(
                    f"SELECT extract(epoch FROM bar_time)::bigint, {SPOT_CANDLE} FROM asset_taker_5m WHERE asset_key = %s AND bar_time >= %s", (x["asset_key"], stamp(start)))]
            paid = {str(t): rate for t, rate in conn.execute(
                "SELECT extract(epoch FROM funding_time)::bigint, rate FROM asset_funding_rate WHERE contract_key = %s AND funding_time >= %s", (x["contract_key"], stamp(floor)))}
            with self.client.pipeline(transaction=True) as p:
                for market, found in rows.items():
                    name = name_of(market, x["asset_id"])
                    old = [] if fresh else [t for t in self.client.hkeys(name) if int(t) < floor]
                    if fresh:
                        p.delete(name)
                    elif old:
                        p.hdel(name, *old)
                    if found:
                        p.hset(name, mapping={t: json.dumps(v, separators=(",", ":")) for t, v in found})
                        p.expire(name, (WINDOW_DAYS + 2) * DAY)
                p.delete(name_of("P", x["asset_id"]))                 # a few settlements a day: written whole
                if paid:
                    p.hset(name_of("P", x["asset_id"]), mapping=paid)
                    p.expire(name_of("P", x["asset_id"]), (WINDOW_DAYS + 2) * DAY)
                p.execute()
            news += [{"t": x["asset_id"], "reload": 1}] if fresh else [{"t": x["asset_id"], "m": m, "b": t, "v": v} for m, found in rows.items() for t, v in found]
        if everything:
            self.client.set(EPOCH, 1)
            self.whole = False
        self.tell(news)

    def tell(self, news: list[dict]) -> None:
        if news:
            self.client.publish(CHANNEL, json.dumps(news, separators=(",", ":")))

    def running(self, state: State, items: list[dict]) -> None:
        """Every candle that moved since the last call and is not in the database yet."""
        self.guard(self._running, state, items)

    def _running(self, state, items) -> None:
        news, by = [], {("F", x["contract"]): x for x in items} | {("S", x["pair"]): x for x in items if x["pair"]}
        with state.lock:
            moved, state.changed = state.changed - state.stored, set()
            for market, symbol, t in sorted(moved, key=lambda k: k[2]):
                x, b = by.get((market, symbol)), state.candles.get((market, symbol, t))
                if not x or not b or b[2][4] <= 0:
                    continue
                if market == "S":
                    v = spot_fields(b[2][4:], 0)
                else:
                    held = state.readings.get((symbol, "_OI"), {})
                    r = d.per_coin(b[2], x["multiplier"])
                    oi = state.close_of(symbol, "_OI", t) or (held[max(held)][1] if held and max(held) == t else None)
                    oi = oi and d.scaled(oi, x["multiplier"])
                    v = futures_fields((*r, oi, oi and oi * r[3], state.close_of(symbol, "_LSR", t), state.rates.get((symbol, t)), *state.forced(x, t)), 0)
                news.append({"t": x["asset_id"], "m": market, "b": t, "v": v})
        if self.whole or not news:                              # after an outage the closed ones come first
            return
        with self.client.pipeline(transaction=True) as p:
            for n in news:
                p.hset(name_of(n["m"], n["t"]), n["b"], json.dumps(n["v"], separators=(",", ":")))
            p.execute()
        self.tell(news)

    def beat(self, state: State, items: list[dict]) -> None:
        self.guard(self._beat, state, items)

    def _beat(self, state, items) -> None:
        if not self.client.exists(EPOCH):
            self.whole = True
        with self.client.pipeline(transaction=True) as p:       # a hash: the sites' user may read those
            p.hset(HEARTBEAT, mapping={"at": int(min(state.last_heard(), time.time())), "contracts": len(items), "lost": state.lost, "stored_at": int(state.written)})
            p.expire(HEARTBEAT, 60)
            p.execute()


# ---- Telegram ----

NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)      # seconds between the tries: about 3 minutes, telegram-monitor's wake (ERRORS M662, one schedule in every sender)


def notify(what: str, event: str, now: float, since: float) -> None:
    """One message through telegram-monitor (it wakes from sleep: the waits cover about 3 minutes, ERRORS M662). Never the address or the secret in a log."""
    url, secret = os.environ.get("TELEGRAM_NOTIFY_URL", "").strip(), os.environ.get("TELEGRAM_NOTIFY_SECRET", "").strip()
    if not url or not secret:
        say("notice_skipped", what=what, notice=event)
        return
    body = {"source_table": "Asset_Derivatives_Live", "execution_id": f"asset-derivatives-{what}-{event}-{stamp(now):%Y%m%dT%H%M%S}",
            "details": {"event": event, "what": what, "at": f"{stamp(now) + timedelta(hours=7):%Y-%m-%d %H:%M}", "silent_s": int(now - since)}}
    for attempt in range(len(NOTIFY_RETRY_DELAYS) + 1):
        if attempt:
            time.sleep(NOTIFY_RETRY_DELAYS[attempt - 1])
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", "X-Notify-Secret": secret}), timeout=20) as r:
                if 200 <= r.status < 300:
                    return say("notified", what=what, notice=event)
        except Exception as e:  # noqa: BLE001 - the class only: the request holds the secret
            say("notify_failed", what=what, error=type(e).__name__)


def watch(state: State, told: dict[str, float], now: float) -> list[tuple[str, str, float]]:
    """What stopped or came back since the last look: (what, event, since when)."""
    last = {"binance": state.last_heard(), "readings": state.read_at, "database": state.written}
    out = []
    for what, at in last.items():
        if now - at > LATE_S[what] and what not in told:
            told[what] = at
            out.append((what, "silent", at))
        elif now - at <= LATE_S[what] and what in told:
            out.append((what, "resumed", told.pop(what)))
    return out


# ---- the rounds ----

def tick(state: State, items: list[dict], pool, now: float, asks: bool, deep: bool, mirror: Mirror | None = None) -> None:
    with database() as conn:
        report, anew = write_closed(conn, state, items, now), set()
        end = closed_end(now)
        roll(conn, items, max(end - LOOK_SHORT, int(state.began)), end)
        if asks:
            report |= {f"filled_{k}": v for k, v in fill(conn, pool, state, items, now, LOOK_BACK if deep else LOOK_SHORT).items()}
        if deep:
            anew = correct(conn, pool, items, now)
            report["corrected"] = len(anew)
            if any(k.startswith("filled_") for k in report):
                anew = {x["asset_id"] for x in items}
        state.written = time.time()
        if mirror:
            mirror.closed(conn, items, end - LOOK_SHORT if asks else end - 2 * STEP, anew)
    state.forget(now)
    if deep or report["futures"] or any(k.startswith("filled_") for k in report):
        say("tick", candle=stamp(closed_end(now) - STEP), lost=state.lost, **report)


def jobs(top: float) -> list[tuple[float, bool, bool]]:
    """What is done after the candle that ends at `top`: (when, asking for what was missed, 5 days back and with Binance's files)"""
    return [*((top + s, False, False) for s in WRITE_AT), (top + FILL_AT, True, top % HOUR == FILES_AT)]


def beside(state: State, items: list[dict], mirror: Mirror | None) -> None:
    """Every second the running candles to Redis; every 10 seconds the heartbeat and what stopped."""
    told: dict[str, float] = {}
    n = 0
    while True:
        time.sleep(1)
        n += 1
        try:
            if mirror:
                mirror.running(state, items)
                if n % 10 == 0:
                    mirror.beat(state, items)
            if n % 10 == 0:
                for what, event, since in watch(state, told, time.time()):
                    say("watch", what=what, notice=event, since=stamp(since))
                    threading.Thread(target=notify, args=(what, event, time.time(), since), daemon=True).start()
        except Exception as e:  # noqa: BLE001 - the next second
            say("beside_failed", error=f"{type(e).__name__}: {e}"[:200])


def refill(items: list[dict], mirror: Mirror | None) -> None:
    """Redis came back or was emptied between two rounds: the whole window at once, asked at most every 10 seconds."""
    if not mirror or not mirror.whole or time.time() - mirror.refilled < 10:
        return
    mirror.refilled = time.time()
    try:
        with database() as conn:
            mirror.closed(conn, items, 0)
    except (psycopg.Error, OSError) as e:
        say("tick_failed", error=f"{type(e).__name__}: {e}"[:200])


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
        raise SystemExit("no active contract with its 5 minutes loaded")
    state = State(time.time())
    parts = addresses(items)
    held = [(x["contract"], s) for x in items for s in READINGS]
    url = os.environ.get("REDIS_URL", "").strip()
    mirror = Mirror(redis.Redis.from_url(url, decode_responses=True, socket_timeout=10, socket_connect_timeout=10)) if url else None
    say("start", contracts=len(items), spot=sum(bool(x["pair"]) for x in items), connections=2 * len(parts), series=len(held), redis=bool(mirror))
    for line in "AB":
        for market, part, url in parts:
            threading.Thread(target=listen, args=(state, line, market, part, url), daemon=True).start()
    for n, i in enumerate(range(0, len(held), SERIES_PER_SOCKET)):
        threading.Thread(target=follow, args=(state, held[i:i + SERIES_PER_SOCKET], n), daemon=True).start()
    threading.Thread(target=beside, args=(state, items, mirror), daemon=True).start()
    todo: list[tuple[float, bool, bool]] = [(time.time() + 30, True, True)]                      # once at the start: what a stop left open
    with ThreadPoolExecutor(8) as pool:
        while True:
            now = time.time()
            if not any(t > now for t, *_ in todo):
                todo += [j for top in (now // STEP * STEP, (now // STEP + 1) * STEP) for j in jobs(top) if j[0] > now]
            due = [j for j in todo if j[0] <= now]
            if not due:
                time.sleep(1)
                refill(items, mirror)
                continue
            todo = [j for j in todo if j[0] > now]
            try:
                tick(state, items, pool, now, any(j[1] for j in due), any(j[2] for j in due), mirror)
            except (psycopg.Error, OSError) as e:               # the next one does it: nothing is kept but in the database and in memory
                say("tick_failed", error=f"{type(e).__name__}: {e}"[:200])


if __name__ == "__main__":
    sys.exit(main())
