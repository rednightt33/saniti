"""EXEC-ASSET-DOOR UD567, the step `archive`: the candles older than TradingView's limit, from the exchange's own public archive.

A series is written only when it proves to be the one TradingView shows:
  1. it equals the stored candles where both exist (the first months after the oldest stored one);
  2. its days equal the stored 1D candles, which reach back to the start. A day that differs by one factor in all four prices is a
     change of the coin's unit (SUN 1:1000 in 2021): its candles are scaled as TradingView did.
Otherwise it is HELD: nothing of it is stored and asset_load_log says why. Candles without a trade are left out, as TradingView does.
Another exchange is another entry in SOURCES.
"""
from __future__ import annotations

import collections
import io
import math
import multiprocessing
import os
import string
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone

import psycopg

import tv

TIMEFRAMES = ("1h", "30m", "15m", "5m")
DAY = 86400
OVERLAP_MONTHS, OVERLAP_MIN = 3, 100      # stored months compared, and the fewest shared candles that prove anything
EQUAL_SHARE, DAYS_OFF_SHARE, DAYS_OFF_MIN = 0.995, 0.02, 3
UTC = timezone.utc
URL = os.environ.get("ARCHIVE_BASE", "https://data.binance.vision") + "/data/spot/monthly/klines/{s}/{tf}/{s}-{tf}-{m}.zip"
# pairs Binance renamed: TradingView shows one history, the archive keeps the older part under the older name. The two checks prove each.
FORMER = {"RENDERUSDT": "RNDRUSDT", "XNOUSDT": "NANOUSDT", "FRAXUSDT": "FXSUSDT",
          "BIANRENSHENGUSDT": "币安人生USDT"}                    # and the pair TradingView writes in Latin letters
Bar = tuple[int, float, float, float, float, float]


class Held(Exception):
    """The series did not pass a check: nothing of it is stored."""


def get(url: str) -> bytes | None:
    """The file, None when there is none. An address may name a pair in any script (币安人生USDT)."""
    url = urllib.parse.quote(url, safe=string.printable)
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "python"}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):                           # no such file; no such pair at the address of `exact`
                return None
            error = e
        except OSError as e:
            error = e
        time.sleep(2 ** attempt)
    raise ConnectionError(f"{type(error).__name__} {getattr(error, 'code', '')}")


def parse(packed: bytes) -> list[Bar]:
    with zipfile.ZipFile(io.BytesIO(packed)) as z:             # zipfile checks the CRC
        lines = z.read(z.namelist()[0]).splitlines()
    out = []
    for line in lines:
        t, o, h, low, c, v, _ = line.split(b",", 6)
        if t.isdigit():                                       # milliseconds, microseconds since 2025; some files have a header
            out.append((int(t) // (10 ** 6 if len(t) > 13 else 10 ** 3), float(o), float(h), float(low), float(c), float(v)))
    return out


def binance(symbol: str, timeframe: str, month: str) -> list[Bar] | None:
    """The candles of a month, oldest first, on the grid. After an outage Binance opened candles off the grid (2018-02-09 09:28:14): such
    a month is built from its 1m candles."""
    found: dict[int, Bar] | None = None
    for name in (FORMER.get(symbol), symbol):                  # the month of a rename has both
        packed = name and get(URL.format(s=name, tf=timeframe, m=month))
        if packed:
            bars, step = parse(packed), tv.SECONDS[timeframe]
            if any(b[0] % step for b in bars):
                minutes = get(URL.format(s=name, tf="1m", m=month))
                bars = grouped(parse(minutes), step) if minutes else [b for b in bars if b[0] % step == 0]
            found = (found or {}) | {b[0]: b for b in bars}
    return found and sorted(found.values())


SOURCES = {"BINANCE": binance}


def grouped(bars: list[Bar], step: int) -> list[Bar]:
    out: dict[int, list] = {}
    for t, o, h, low, c, v in sorted(bars):
        if v <= 0:
            continue
        g = out.setdefault(t // step * step, [o, h, low, c, 0.0])
        g[1], g[2], g[3], g[4] = max(g[1], h), min(g[2], low), c, g[4] + v
    return [(t, *g) for t, g in out.items()]


def months(first: int, last: int) -> list[str]:
    a, b = (datetime.fromtimestamp(t, UTC) for t in (first, last))
    return [f"{m // 12}-{m % 12 + 1:02d}" for m in range(a.year * 12 + a.month - 1, b.year * 12 + b.month)]


def sound(b: Bar) -> bool:
    return b[5] > 0 and 0 < b[3] <= min(b[1], b[4]) and max(b[1], b[4]) <= b[2]


def far(a, b, by: float) -> bool:
    return any(abs(x / y - 1) > by for x, y in zip(a, b))


def unit(day: Bar, stored: tuple) -> float | None:
    """What the day's prices are multiplied with to equal the stored daily candle: 1, the factor of a changed unit, or None (they differ)."""
    if not far(day[1:5], stored[:4], 1e-3):
        return 1.0
    ratios = [y / x for x, y in zip(day[1:5], stored[:4])]
    k = ratios[3]
    if max(ratios) / min(ratios) - 1 > 2e-3 or 1 / 1.5 < k < 1.5:
        return None
    whole = 1 / round(1 / k) if k < 1 else float(round(k))      # 1:1000, 8:1: a whole number, not the day's rounding
    return whole if abs(k / whole - 1) < 2e-3 else k


def times(part: list[Bar], k: float) -> list[Bar]:
    return part if k == 1 else [(b[0], *(float(f"{x * k:.12g}") for x in b[1:5]), float(f"{b[5] / k:.12g}")) for b in part]


def fitted(bars: list[Bar], days: dict[int, tuple], k: float, n: collections.Counter):
    """(day, its candles in TradingView's unit, the factor) of each day of the month that TradingView has; `k`: the day before's factor."""
    by_day = collections.defaultdict(list)
    for b in bars:
        if b[5] > 0:
            if sound(b):
                by_day[b[0] // DAY].append(b)
            else:
                n["unsound"] += 1
    for d, part in by_day.items():
        if d not in days:
            n["not_a_stored_day"] += len(part)
            continue
        now = unit(grouped(part, DAY)[0], days[d])
        if now is None and k != 1:                             # the day the unit changed: the candles before the jump are in the old one
            cut = min(range(1, len(part)), key=lambda i: abs(math.log(part[i][1] / part[i - 1][4] / k)), default=1)
            mixed = times(part[:cut], k) + part[cut:]
            if unit(grouped(mixed, DAY)[0], days[d]) == 1:
                part, now = mixed, 1.0
        elif now not in (None, 1.0):
            part = times(part, now)
        n["days"] += 1
        n["days_off"] += now is None
        n["days_scaled"] += now not in (None, 1.0)
        k = now or 1.0
        yield d, part, k


def todo(conn, only: list[str] | None) -> list[dict]:
    """The pairs whose exchange has an archive, with the timeframes that begin later than the pair's own days."""
    rows = conn.execute("""
        SELECT c.asset_id, c.asset_key, v.venue_key, v.venue, split_part(v.venue_symbol, ':', 2), t.tf,
               (SELECT extract(epoch FROM min(bar_time))::bigint FROM asset_price p WHERE p.asset_key = c.asset_key AND p.timeframe = '1D' AND p.venue_key = v.venue_key),
               (SELECT extract(epoch FROM min(bar_time))::bigint FROM asset_price p WHERE p.asset_key = c.asset_key AND p.timeframe = t.tf AND p.venue_key = v.venue_key)
        FROM asset_catalog c JOIN asset_venue v USING (asset_key) CROSS JOIN unnest(%s::text[]) WITH ORDINALITY t(tf, n)
        WHERE c.status = 'active' AND v.role IN ('primary', 'prefix') AND v.venue = ANY (%s) AND NOT EXISTS (
            SELECT 1 FROM asset_load_log l WHERE l.asset_key = c.asset_key AND l.venue_key = v.venue_key AND l.timeframe = t.tf
              AND l.mode = 'archive' AND l.status = 'SUCCESS')
        ORDER BY c.asset_key, v.venue_key, t.n""", (list(TIMEFRAMES), list(SOURCES))).fetchall()
    out: dict = {}
    for aid, key, vkey, venue, symbol, tf, lo, first in rows:
        if (only and aid not in only) or lo is None or first is None or first < lo + DAY:
            continue
        out.setdefault((key, vkey), {"asset_id": aid, "asset_key": key, "venue_key": vkey, "venue": venue, "symbol": symbol, "from": lo, "series": {}})["series"][tf] = first
    return list(out.values())


def overlap(conn, item: dict, tf: str, first: int, days: dict, pages) -> dict:
    """Check 1. `pages`: the archive's months from the oldest stored candle on."""
    theirs, k, by = {}, 1.0, 1e-9
    for page in pages:
        for _, part, k in fitted(page or [], days, k, collections.Counter()):
            by = by if k == 1 else 1e-3                        # TradingView rounds what it scales
            theirs |= {b[0]: b for b in part if b[0] >= first}
    if not theirs:
        raise Held("the archive has none of the stored months")
    ours = {r[0]: r[1:] for r in conn.execute(
        "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close FROM asset_price WHERE asset_key = %s AND timeframe = %s "
        "AND bar_time >= to_timestamp(%s) AND bar_time <= to_timestamp(%s)", (item["asset_key"], tf, first, max(theirs)))}
    both = theirs.keys() & ours.keys()
    equal = sum(not far(theirs[t][1:5], ours[t], by) for t in both)
    out = {"shared": len(both), "unequal": len(both) - equal, "only_archive": len(theirs) - len(both), "only_stored": len(ours) - len(both)}
    if len(both) < OVERLAP_MIN:
        raise Held(f"only {len(both)} shared candles")
    if equal < EQUAL_SHARE * max(len(theirs), len(ours)):
        raise Held(f"differs from the stored candles: {out}")
    return out


def load(conn, item: dict, tf: str, run_id: str, cutoff: datetime) -> dict:
    source, first, lo, t0 = SOURCES[item["venue"]], item["series"][tf], item["from"], time.monotonic()
    log = {"run_id": run_id, "mode": "archive", "asset_key": item["asset_key"], "venue_key": item["venue_key"], "timeframe": tf, "cutoff": cutoff,
           "authenticated": False, "status": "FAILED", "stop_reason": None, "error": None}
    n: collections.Counter = collections.Counter()
    span: list[int] = []
    facts: dict = {}
    try:
        days = {r[0] // DAY: r[1:] for r in conn.execute(
            "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close FROM asset_price WHERE asset_key = %s AND venue_key = %s "
            "AND timeframe = '1D'", (item["asset_key"], item["venue_key"]))}
        with ThreadPoolExecutor(6) as pool, conn.transaction():
            page = lambda m: source(item["symbol"], tf, m)   # noqa: E731
            facts = overlap(conn, item, tf, first, days, pool.map(page, months(first, int(cutoff.timestamp()) - 1)[:OVERLAP_MONTHS]))
            seen: set[int] = set()
            clock = [f" {s // 3600:02d}:{s // 60 % 60:02d}+00\t" for s in range(0, DAY, tv.SECONDS[tf])]
            tail = f"\t{item['asset_key']}\t{item['venue_key']}\t{tf}\n"
            older, k = months(lo, first - 1), 1.0
            with conn.cursor().copy("COPY asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) FROM STDIN") as copy:
                for i in range(0, len(older), 6):             # a few months at a time in memory
                    for bars in pool.map(page, older[i:i + 6]):
                        if bars is None:
                            n["months_without_file"] += 1
                            continue
                        for d, part, k in fitted(bars, days, k, n):
                            part = [b for b in part if lo <= b[0] < first]
                            if not part:
                                continue
                            seen.add(d)
                            text = date.fromordinal(719163 + d).isoformat()
                            copy.write("".join(f"{text}{clock[b[0] % DAY // tv.SECONDS[tf]]}{b[1]!r}\t{b[2]!r}\t{b[3]!r}\t{b[4]!r}\t{b[5]!r}{tail}" for b in part))
                            n["written"] += len(part)
                            span[:] = [min([part[0][0], *span]), max([part[-1][0], *span])]
                        if n["days_off"] > max(DAYS_OFF_MIN, DAYS_OFF_SHARE * len(days)):
                            raise Held(f"{n['days_off']} of {n['days']} days differ from the stored daily candles")
            n["days_missing"] = len({d for d in days if d < first // DAY} - seen)
            log |= {"status": "SUCCESS" if n["written"] else "EMPTY", "stop_reason": "no_month" if not n["written"] else None}
            save(conn, log, n, span, t0)
    except Held as e:
        log |= {"status": "HELD", "error": str(e)[:300]}
    except (psycopg.Error, OSError, ValueError, zipfile.BadZipFile) as e:
        log |= {"status": "FAILED", "error": f"{type(e).__name__}: {e}"[:300]}
    if log["status"] in ("HELD", "FAILED"):
        n["written"], span = 0, []
        save(conn, log, n, span, t0)
    return {"asset": item["asset_id"], "tf": tf, "status": log["status"], "error": log["error"], "seconds": round(time.monotonic() - t0), **n, **facts}


def save(conn, log: dict, n: dict, span: list[int], t0: float) -> None:
    row = {**log, "bars_fetched": n["written"] + n["unsound"] + n["not_a_stored_day"], "bars_written": n["written"], "bars_invalid": n["unsound"],
           "first_bar": datetime.fromtimestamp(span[0], UTC) if span else None, "last_bar": datetime.fromtimestamp(span[1], UTC) if span else None,
           "seconds": round(time.monotonic() - t0, 1)}
    conn.execute(f"INSERT INTO asset_load_log ({', '.join(row)}) VALUES ({', '.join(['%s'] * len(row))})", list(row.values()))


def coin(job: tuple) -> list[dict]:
    """One pair, every timeframe, on a connection of its own (a process of its own when there are several workers)."""
    url, item, run_id, cutoff, limit = job
    out = []
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute("SET ROLE asset_loader")
        conn.execute("SET synchronous_commit = off")
        for tf in item["series"]:
            size = conn.execute("SELECT pg_database_size(current_database())").fetchone()[0]
            if size > limit:
                out.append({"asset": item["asset_id"], "tf": tf, "status": "DISK_LIMIT", "error": f"{size / 1e9:.1f} GB"})
                break
            try:
                out.append(load(conn, item, tf, run_id, cutoff))
            except Exception as e:  # noqa: BLE001 - one series never stops the others; without a log row it is taken again
                out.append({"asset": item["asset_id"], "tf": tf, "status": "FAILED", "error": f"{type(e).__name__}: {e}"[:300]})
    return out


def run(url: str, conn, run_id: str, cutoff: datetime) -> None:
    from loader import say
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x] or None
    workers, limit = int(os.environ.get("LOADER_WORKERS", "4")), float(os.environ.get("ARCHIVE_MAX_GB", "40")) * 1e9
    jobs = [(url, item, run_id, cutoff, limit) for item in todo(conn, only)]
    say("archive_start", pairs=len(jobs), series=sum(len(j[1]["series"]) for j in jobs), workers=workers)
    total: collections.Counter = collections.Counter()
    done, began = 0, time.monotonic()

    def count(results: list[dict]) -> None:
        nonlocal done
        done += 1
        for r in results:
            total[r["status"]] += 1
            total.update({k: v for k, v in r.items() if type(v) is int and k != "seconds"})
            say("archive", **{k: v for k, v in r.items() if v not in (None, 0)})
        if done % 10 == 0:
            say("progress", left=len(jobs) - done, minutes=round((time.monotonic() - began) / 60, 1), written=total["written"])
    if workers == 1:
        for j in jobs:
            count(coin(j))
    else:
        with multiprocessing.get_context("spawn").Pool(workers) as pool:
            for r in pool.imap_unordered(coin, jobs):
                count(r)
    say("archive_end", minutes=round((time.monotonic() - began) / 60, 1), **total)
