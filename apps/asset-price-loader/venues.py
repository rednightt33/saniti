"""EXEC-ASSET-DERIVATIVES, the step `venue_oi`: the open interest of the coins on Hyperliquid (venues.json), as far back as TradingView has it, into
asset_venue_open_interest. apps/asset-derivative-feed carries this file and goes on from there, live.

TradingView gives it in dollars: the reading at a candle's close is what the next candle opens with, divided by the price the next candle opens with, which is
Hyperliquid's own figure in coins (equal for all eight coins on 2026-12-27). A bounded number of candles per timeframe reaches back (ERRORS M1497), so each longer
one is asked by itself and kept only before the first 5 minutes.

A coin whose price there is not the asset's own is held (another coin under the same name), and so is one whose longer candles are not their 5 minutes."""
from __future__ import annotations

import collections
import json
import os
import statistics
import time
import urllib.request
from datetime import datetime, timezone

import psycopg

import tv
from archive import Held

UTC, STEPS = timezone.utc, {"5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "4h": 14400, "1D": 86400}
VENUE, SETS = "HYPERLIQUID", {"VENUE_OI": STEPS}
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "venues.json"), encoding="utf-8") as f:
    COINS = json.load(f)[VENUE]
API = os.environ.get("HYPERLIQUID_API", "https://api.hyperliquid.xyz/info")
OFF, SAME = 0.10, 0.005                            # a price this far from the asset's own is another coin's; a reading this near is the same one
INSERT = ("INSERT INTO asset_venue_open_interest (bar_time, open_interest, asset_key, venue, timeframe) VALUES (%s, %s, %s, %s, %s) "
          "ON CONFLICT (asset_key, venue, timeframe, bar_time) DO UPDATE SET open_interest = EXCLUDED.open_interest, ingestion_time = statement_timestamp()")
stamp = lambda t: datetime.fromtimestamp(t, UTC)   # noqa: E731


def scaled(x: float, by: float) -> float:
    return float(f"{x * by:.10g}")


def readings(coin: dict, timeframe: str, since: int, end: int, page: int = 5000) -> tuple[dict[int, float], dict[int, float]]:
    """{open of a closed candle: coins open at its close}, and the price of one coin beside each"""
    step, sym = STEPS[timeframe], f"{VENUE}:{coin['tv']}.P"
    dollars = {b[0]: b for b in tv.fetch_bars(sym + "_OI", timeframe, since=since, page=page)[0]}
    price = {b[0]: b for b in tv.fetch_bars(sym, timeframe, since=since, page=page)[0]}
    out, at = {}, {}
    for t in sorted(dollars):
        if t + step > end or t not in price:
            continue
        a, b = (dollars[t + step][1], price[t + step][1]) if t + step in dollars and t + step in price else (dollars[t][4], price[t][4])
        if a and b and a > 0 and b > 0:
            out[t], at[t] = scaled(a / b, coin["multiplier"]), b / coin["multiplier"]
    return out, at


def now_open() -> dict[str, float]:
    """asset -> coins open this moment, every coin in one answer of Hyperliquid itself"""
    ask = urllib.request.Request(API, b'{"type":"metaAndAssetCtxs"}', {"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(ask, timeout=8) as r:
        meta, state = json.loads(r.read())
    by = {u["name"]: s.get("openInterest") for u, s in zip(meta["universe"], state)}
    return {a: scaled(float(by[c["coin"]]), c["multiplier"]) for a, c in COINS.items() if float(by.get(c["coin"]) or 0) > 0}


def load(conn, item: dict, cutoff: datetime) -> tuple[list[tuple], dict]:
    coin, end, facts, out = COINS[item["asset_id"]], int(cutoff.timestamp()), collections.Counter(), []
    own = {int(t): c for t, c in conn.execute("SELECT extract(epoch FROM bar_time)::bigint, close FROM asset_price WHERE asset_key = %s AND timeframe = '1D' AND bar_time >= %s",
                                             (item["asset_key"], stamp(end - 60 * 86400)))}
    five, _ = readings(coin, "5m", end - 40 * 86400, end)
    if not five:
        raise Held("no open interest per 5 minutes")
    first = min(five)
    for timeframe, step in STEPS.items():
        rows, price = (five, {}) if timeframe == "5m" else readings(coin, timeframe, 1_600_000_000, end)
        if timeframe == "1D":
            off = [abs(price[t] / own[t] - 1) for t in price if t in own]
            if not off or statistics.median(off) > OFF:
                raise Held(f"its price there is not the asset's: {statistics.median(off):.0%} away" if off else "no day to compare its price on")
        for t, v in rows.items():
            last = t + step - 300                                  # the 5 minutes that close with this candle
            if timeframe != "5m" and last >= first:
                if last in five:
                    facts["compared"] += 1
                    facts["differ"] += abs(v / five[last] - 1) > SAME
                continue
            out.append((stamp(t), v, item["asset_key"], VENUE, timeframe))
            facts[timeframe] += 1
    if facts["differ"] > 0.01 * facts["compared"]:
        raise Held(f"{facts['differ']} of {facts['compared']} longer readings are not those of their 5 minutes")
    return out, dict(facts)


def run(conn, run_id: str, cutoff: datetime) -> None:
    """Every coin of venues.json that is active and has its Binance contract's 5 minutes; what a run before reached further back stays."""
    import derivatives
    from loader import say
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x]
    for asset_id, asset_key in conn.execute("SELECT DISTINCT c.asset_id, c.asset_key FROM asset_catalog c JOIN asset_derivative_log l USING (asset_key) WHERE c.status = 'active' "
                                            "AND l.dataset = 'FUTURES_5M' AND l.status = 'SUCCESS' AND c.asset_id = ANY(%s) ORDER BY 2", (list(COINS),)).fetchall():
        if only and asset_id not in only:
            continue
        item, began, rows, facts, status, error = {"asset_id": asset_id, "asset_key": asset_key, "contract": COINS[asset_id]["coin"], "pair": None}, time.monotonic(), [], {}, "SUCCESS", None
        try:
            rows, facts = load(conn, item, cutoff)
            with conn.transaction(), conn.cursor() as cur:
                cur.executemany(INSERT, rows)
        except Held as e:
            status, error, rows = "HELD", str(e), []
        except (psycopg.Error, OSError, ValueError, LookupError, tv.SymbolError) as e:
            status, error, rows = "FAILED", f"{type(e).__name__}: {e}"[:300], []
        times = [r[0] for r in rows]
        derivatives.write_log(conn, run_id, item, "VENUE_OI", cutoff, status, len(rows), min(times, default=None), max(times, default=None), facts, error, began)
        say("venue_oi", asset=asset_id, status=status, error=error, rows=len(rows), seconds=round(time.monotonic() - began), **facts)
