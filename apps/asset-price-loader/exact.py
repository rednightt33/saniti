"""The step `exact` (UD963, the user 2026-12-28: "Setuju semua saran, kerjakan"): a stored candle that differs in a price from the exchange's own is written as the exchange's.

TradingView's series of a pair's first years are not everywhere the exchange's (BTC, December 2017: 10 days by more than 0.1 %), so one coin's daily chart and its hourly chart tell two
closes. The witness is the exchange's answer today (its public klines address), not the archive's monthly files, some of which end an hour early (December 2021), and not our hours summed.

It runs for the assets named in LOADER_ONLY and the timeframes in LOADER_EXACT_TF (default 1D), never for all by itself, and writes only with LOADER_EXACT_APPLY=true: without it
every candle that would change is logged. A candle whose volume alone differs stays. Weeks and months of a changed day are made again. A candle more than HUGE away is told and left. A series is HELD, nothing written, when more than
MOST of its candles differ: another unit or another pair, not a correction. A later `backfill` of the same series brings TradingView's candles back: run this step after it.
"""
from __future__ import annotations

import json
import os
import time
import urllib.parse
from datetime import datetime, timezone

import archive
import tv

UTC = timezone.utc
KLINES = {"BINANCE": os.environ.get("SPOT_API", "https://data-api.binance.vision/api/v3/klines")}
PAGE, FEWEST, MOST, SAME = 1000, 100, 0.05, 5e-6             # SAME: a cent of a 8,683.92 candle is rounding, not another candle
HUGE = 0.5                                                   # LINK on 2020-03-12: Binance's own low is 0.0001, one trade that would flatten the chart; such a candle is told, never written


def own(venue: str, symbol: str, tf: str, lo: int, hi: int) -> dict[int, archive.Bar]:
    """{open time: candle} of the exchange itself, from lo up to and without hi; a candle nobody traded in is left out, as TradingView does."""
    out: dict[int, archive.Bar] = {}
    while lo < hi:
        query = urllib.parse.urlencode({"symbol": symbol, "interval": tf.lower(), "startTime": lo * 1000, "endTime": hi * 1000 - 1, "limit": PAGE})
        packed = archive.get(f"{KLINES[venue]}?{query}")
        page = [(k[0] // 1000, *map(float, k[1:6])) for k in json.loads(packed or b"[]")]
        out |= {b[0]: b for b in page if archive.sound(b)}
        if len(page) < PAGE:
            break
        lo = page[-1][0] + 1
    return out


def changes(ours: dict[int, tuple], theirs: dict[int, archive.Bar]) -> list[archive.Bar]:
    """The exchange's candles whose open, high, low or close is not the stored one."""
    return [theirs[t] for t in sorted(ours.keys() & theirs.keys()) if archive.far(theirs[t][1:5], ours[t][:4], SAME)]


def series(conn, item: dict, tf: str, run_id: str, cutoff: datetime, write: bool) -> dict:
    from loader import say
    t0 = time.monotonic()
    ours = {r[0]: r[1:] for r in conn.execute(
        "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price WHERE asset_key = %s AND venue_key = %s AND timeframe = %s",
        (item["asset_key"], item["venue_key"], tf))}
    theirs = own(item["venue"], item["symbol"], tf, min(ours), max(ours) + tv.SECONDS[tf]) if ours else {}
    shared, new = len(ours.keys() & theirs.keys()), changes(ours, theirs)
    facts = {"asset": item["asset_id"], "tf": tf, "stored": len(ours), "shared": shared, "differ": len(new)}
    if shared < FEWEST or len(new) > MOST * shared:
        return {**facts, "status": "HELD", "why": "too few candles in common" if shared < FEWEST else "too many differ: another unit or pair"}
    wild = [b for b in new if archive.far(b[1:5], ours[b[0]][:4], HUGE)]
    new, facts["left"] = [b for b in new if b not in wild], len(wild)
    for b in new + wild:
        say("exact_left" if b in wild else "exact_candle", asset=item["asset_id"], tf=tf, at=f"{datetime.fromtimestamp(b[0], UTC):%Y-%m-%d %H:%M}", stored=list(ours[b[0]]), exchange=list(b[1:]))
    if not write or not new:
        return {**facts, "status": "CHECKED"}
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany("UPDATE asset_price SET open = %s, high = %s, low = %s, close = %s, volume = %s, ingestion_time = statement_timestamp() "
                        "WHERE asset_key = %s AND venue_key = %s AND timeframe = %s AND bar_time = to_timestamp(%s)",
                        [(*b[1:], item["asset_key"], item["venue_key"], tf, b[0]) for b in new])
        if cur.rowcount != len(new):
            raise RuntimeError(f"{cur.rowcount} candles written, {len(new)} meant")
        archive.save(conn, {"run_id": run_id, "mode": "exact", "asset_key": item["asset_key"], "venue_key": item["venue_key"], "timeframe": tf, "cutoff": cutoff,
                            "authenticated": False, "status": "SUCCESS", "stop_reason": None, "error": None},
                     {"written": len(new), "unsound": 0, "not_a_stored_day": 0}, [new[0][0], new[-1][0]], t0)
    return {**facts, "status": "WRITTEN", "first": new[0][0]}


def run(conn, run_id: str, cutoff: datetime) -> None:
    import loader
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x]
    if not only:
        raise SystemExit("the step exact needs LOADER_ONLY: it never changes every asset by itself")
    write = os.environ.get("LOADER_EXACT_APPLY") == "true"
    names = ("asset_id", "asset_key", "venue_key", "venue", "symbol")
    items = [dict(zip(names, r)) for r in conn.execute(
        "SELECT c.asset_id, c.asset_key, v.venue_key, v.venue, split_part(v.venue_symbol, ':', 2) FROM asset_catalog c JOIN asset_venue v USING (asset_key) "
        "WHERE c.asset_id = ANY (%s) AND v.role IN ('primary', 'prefix') AND v.venue = ANY (%s) ORDER BY 2, 3", (only, list(KLINES)))]
    loader.say("exact_start", pairs=len(items), write=write)
    for item in items:
        for tf in os.environ.get("LOADER_EXACT_TF", "1D").split(","):
            r = series(conn, item, tf, run_id, cutoff, write)
            loader.say("exact", **r)
            if r["status"] == "WRITTEN" and tf == "1D":
                loader.derive(conn, cutoff, loader.ts(r["first"]), [item["asset_key"]])
