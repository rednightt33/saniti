"""The step `exact` (UD963, the user 2026-12-28: "Setuju semua saran, kerjakan"): a stored candle that differs in a price from the exchange's own is written as the exchange's.

TradingView's series of a pair's first years are not everywhere the exchange's (BTC, December 2017: 10 days by more than 0.1 %), so one coin's daily chart and its hourly chart tell two
closes. The witness is the exchange's answer today (its public klines address), not the archive's monthly files, some of which end an hour early (December 2021), and not our hours summed.

It runs for the assets named in LOADER_ONLY (`*`: every pair on an exchange in KLINES) and the timeframes in LOADER_EXACT_TF (default 1D); it writes only with
LOADER_EXACT_APPLY=true. Without it, it only tells: how many candles would change, per month, and the first few. An hour and longer are compared whole. Under an hour (millions of
candles) only the months are asked in which the stored candles do not add up to the stored hours: so the hours are made exact first. A candle whose volume alone differs stays. Weeks and months of a changed day are made again. A candle more than HUGE away is told and left: a crash's one trade, or the time before a coin's unit changed or a share token was split (SUN, SNDKB), which
TradingView shows in today's unit. A series is HELD, nothing written, when more than
MOST of its candles differ: another unit or another pair, not a correction. A candle the exchange has inside the stored span and we do not
(a cut file of the archive) is added; one that only we have is left. A later `backfill` of the same series brings TradingView's candles back: run this step after it.
"""
from __future__ import annotations

import collections
import json
import os
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import psycopg

import archive
import tv

UTC = timezone.utc
KLINES = {"BINANCE": os.environ.get("SPOT_API", "https://data-api.binance.vision/api/v3/klines")}
PAGE, FEWEST, MOST, SHOWN = 1000, 100, 0.05, 20
READERS, APART_S = 24, 0.025                                 # pages asked side by side (0.6 s each from Railway), 40 a second at most: Binance allows 3,000 a minute from one address
SAME = 5e-6             # SAME: a cent of a 8,683.92 candle is rounding, not another candle
HUGE = 0.5                                                   # LINK on 2020-03-12: Binance's own low is 0.0001, one trade that would flatten the chart; such a candle is told, never written


_gate, _free = threading.Lock(), [0.0]


def turn() -> None:
    """Waits until the next question may go."""
    with _gate:
        at = _free[0] = max(time.monotonic(), _free[0] + APART_S)
    time.sleep(max(0.0, at - time.monotonic()))


def own(venue: str, symbol: str, tf: str, lo: int, hi: int) -> dict[int, archive.Bar]:
    """{open time: candle} of the exchange itself, from lo up to and without hi; a candle nobody traded in is left out, as TradingView does."""
    def page(name: str, at: int) -> list[archive.Bar]:
        turn()
        query = urllib.parse.urlencode({"symbol": name, "interval": tf.lower(), "startTime": at * 1000, "endTime": min(hi, at + span) * 1000 - 1, "limit": PAGE})
        return [(k[0] // 1000, *map(float, k[1:6])) for k in json.loads(archive.get(f"{KLINES[venue]}?{query}") or b"[]")]
    span = PAGE * tv.SECONDS[tf]
    with ThreadPoolExecutor(READERS) as pool:
        # a pair Binance renamed: the older part under its older name, where both have a candle the newer one's
        pages = [(name, at) for name in (archive.FORMER.get(symbol), symbol) if name for at in range(lo, hi, span)]
        found = {b[0]: b for bars in pool.map(lambda x: page(*x), pages) for b in bars if archive.sound(b)}
    return dict(sorted(found.items()))


def changes(ours: dict[int, tuple], theirs: dict[int, archive.Bar]) -> list[archive.Bar]:
    """The exchange's candles whose open, high, low or close is not the stored one."""
    return [theirs[t] for t in sorted(ours.keys() & theirs.keys()) if archive.far(theirs[t][1:5], ours[t][:4], SAME)]


SUSPECT = """
WITH s AS (SELECT date_trunc('hour', bar_time) AS t, max(high) AS h, min(low) AS l, sum(volume) AS v
           FROM asset_price WHERE asset_key = %(a)s AND venue_key = %(v)s AND timeframe = %(tf)s GROUP BY 1)
SELECT DISTINCT date_trunc('month', s.t AT TIME ZONE 'UTC') FROM s JOIN asset_price p ON p.asset_key = %(a)s AND p.venue_key = %(v)s AND p.timeframe = '1h' AND p.bar_time = s.t
WHERE abs(s.h / p.high - 1) > %(same)s OR abs(s.l / p.low - 1) > %(same)s OR abs(s.v / p.volume - 1) > 0.001
ORDER BY 1"""


def windows(conn, item: dict, tf: str, cutoff: datetime) -> list[tuple[datetime, datetime]]:
    """The spans to compare: everything, or under an hour the months whose candles do not add up to the hours."""
    if tv.SECONDS[tf] >= 3600:
        return [(datetime(1970, 1, 1, tzinfo=UTC), cutoff)]
    found = [r[0].replace(tzinfo=UTC) for r in conn.execute(SUSPECT, {"a": item["asset_key"], "v": item["venue_key"], "tf": tf, "same": SAME})]
    return [(m, min(cutoff, (m.replace(day=28) + timedelta(days=4)).replace(day=1))) for m in found]


def by_month(times) -> dict[str, int]:
    return dict(sorted(collections.Counter(f"{datetime.fromtimestamp(t, UTC):%Y-%m}" for t in times).items()))


def series(conn, item: dict, tf: str, run_id: str, cutoff: datetime, write: bool) -> dict:
    from loader import say
    t0 = time.monotonic()
    ours: dict[int, tuple] = {}
    theirs: dict[int, archive.Bar] = {}
    for window in windows(conn, item, tf, cutoff):
        part = {r[0]: r[1:] for r in conn.execute(
            "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price WHERE asset_key = %s AND venue_key = %s AND timeframe = %s "
            "AND bar_time >= %s AND bar_time < %s", (item["asset_key"], item["venue_key"], tf, *window))}
        ours |= part
        theirs |= own(item["venue"], item["symbol"], tf, min(part), max(part) + tv.SECONDS[tf]) if part else {}
    if not ours:
        return {"asset": item["asset_id"], "tf": tf, "differ": 0, "not_stored": {}, "status": "SAME"}
    shared, off = len(ours.keys() & theirs.keys()), changes(ours, theirs)
    wild = [b for b in off if archive.far(b[1:5], ours[b[0]][:4], HUGE)]
    new, gap = [b for b in off if b not in wild], sorted(theirs.keys() - ours.keys())
    facts = {"asset": item["asset_id"], "tf": tf, "stored": len(ours), "shared": shared, "differ": len(new), "left": len(wild), "months": by_month(b[0] for b in new),
             "not_stored": by_month(gap)}
    if shared < FEWEST or len(new) + len(gap) > MOST * shared:
        return {**facts, "status": "HELD", "why": "too few candles in common" if shared < FEWEST else "too many differ: another unit or pair"}
    for b in new[:SHOWN] + wild[:SHOWN]:
        say("exact_left" if b in wild else "exact_candle", asset=item["asset_id"], tf=tf, at=f"{datetime.fromtimestamp(b[0], UTC):%Y-%m-%d %H:%M}", stored=list(ours[b[0]]), exchange=list(b[1:]))
    if not write or not (new or gap):
        return {**facts, "status": "CHECKED"}
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany("UPDATE asset_price SET open = %s, high = %s, low = %s, close = %s, volume = %s, ingestion_time = statement_timestamp() "
                        "WHERE asset_key = %s AND venue_key = %s AND timeframe = %s AND bar_time = to_timestamp(%s)",
                        [(*b[1:], item["asset_key"], item["venue_key"], tf, b[0]) for b in new])
        if new and cur.rowcount != len(new):
            raise RuntimeError(f"{cur.rowcount} candles written, {len(new)} meant")
        cur.executemany("INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) VALUES (to_timestamp(%s), %s, %s, %s, %s, %s, %s, %s, %s) "
                        "ON CONFLICT DO NOTHING", [(*theirs[t], item["asset_key"], item["venue_key"], tf) for t in gap])      # another exchange's candle there stays
        times = sorted([*(b[0] for b in new), *gap])
        archive.save(conn, {"run_id": run_id, "mode": "exact", "asset_key": item["asset_key"], "venue_key": item["venue_key"], "timeframe": tf, "cutoff": cutoff,
                            "authenticated": False, "status": "SUCCESS", "stop_reason": None, "error": None},
                     {"written": len(times), "unsound": 0, "not_a_stored_day": 0}, [times[0], times[-1]], t0)
    return {**facts, "status": "WRITTEN", "first": times[0]}


def pair(url: str, item: dict, run_id: str, cutoff: datetime, write: bool) -> list[dict]:
    """Every timeframe of one pair, on a connection of its own."""
    import loader
    out = []
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("SET ROLE asset_loader")
        conn.execute("SET work_mem = '64MB'")
        for tf in os.environ.get("LOADER_EXACT_TF", "1D").split(","):
            r = series(conn, item, tf, run_id, cutoff, write)
            out.append(r)
            if r["differ"] or r["not_stored"] or r.get("left") or r["status"] == "HELD":
                loader.say("exact", **r)
            if r["status"] == "WRITTEN" and tf == "1D":
                loader.derive(conn, cutoff, loader.ts(r["first"]), [item["asset_key"]])
    return out


def run(url: str, conn, run_id: str, cutoff: datetime) -> None:
    import loader
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x]
    if not only:
        raise SystemExit("the step exact needs LOADER_ONLY: it never changes every asset by itself")
    write = os.environ.get("LOADER_EXACT_APPLY") == "true"
    total: collections.Counter = collections.Counter()
    names = ("asset_id", "asset_key", "venue_key", "venue", "symbol")
    items = [dict(zip(names, r)) for r in conn.execute(
        "SELECT c.asset_id, c.asset_key, v.venue_key, v.venue, split_part(v.venue_symbol, ':', 2) FROM asset_catalog c JOIN asset_venue v USING (asset_key) "
        "WHERE (c.asset_id = ANY (%s) OR %s) AND c.status = 'active' AND v.role IN ('primary', 'prefix') AND v.venue = ANY (%s) ORDER BY 2, 3", (only, only == ["*"], list(KLINES)))]
    loader.say("exact_start", pairs=len(items), write=write)
    with ThreadPoolExecutor(int(os.environ.get("LOADER_WORKERS", "4"))) as pool:      # they share one gate to Binance
        for results in pool.map(lambda item: pair(url, item, run_id, cutoff, write), items):
            for r in results:
                total.update({f"{r['tf']} {r['status']}": 1, f"{r['tf']} differ": r["differ"], f"{r['tf']} added": sum(r["not_stored"].values()) if r["status"] == "WRITTEN" else 0})
    loader.say("exact_end", **{k: v for k, v in total.items() if v})
