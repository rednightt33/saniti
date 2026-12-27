#!/usr/bin/env python3
"""The step `daily` of loader.py (EXEC-ASSET-DOOR F3): the closed candles since the last stored one, for every active asset and
timeframe, up to 00:00 UTC of today, straight into asset_price. No token: an anonymous read gives the same candles.

One asset is one unit of work: its six series are read, checked together and written. Each read reaches back over the last stored
days, so a run after an outage closes its own hole. A series that changed its price scale is held with its whole asset, not
written. A coin that stays silent is reported with its evidence; only the user moves it to another exchange."""

from __future__ import annotations

import json
import os
import queue
import threading
import time
from datetime import datetime, timedelta, timezone
from statistics import median
from urllib.request import Request, urlopen

import psycopg
import psycopg.sql

import discover
import loader
import tv

UTC = timezone.utc
DAY = 86400
OVERLAP_DAYS = {"1D": 7}              # days read again behind the last stored candle; 2 for the others
SILENT_DAYS = 3                       # UD556: a coin is reported after this many full UTC days without a candle
ASK_AGAIN = 2                         # after "keep": asked again when the silence is this many times longer
LOG_DAYS = 90                         # daily rows of asset_load_log kept (3,180 a day)
ASK_MAX = 10                          # coins asked about in one message; the others follow the next day
LIST_MAX = 20                         # names per list in the message


def day0(now: datetime | None = None) -> datetime:
    if os.environ.get("DAILY_CUTOFF"):
        return datetime.fromisoformat(os.environ["DAILY_CUTOFF"].replace("Z", "+00:00"))
    return (now or datetime.now(UTC)).replace(hour=0, minute=0, second=0, microsecond=0)


def assets(conn) -> list[dict]:
    cols = ("asset_key", "asset_id", "asset_class", "since", "venue_key", "symbol", "venue", "from")
    return [dict(zip(cols, r)) for r in conn.execute(
        "SELECT c.asset_key, c.asset_id, c.asset_class, c.history_since, v.venue_key, v.venue_symbol, v.venue, v.used_from "
        "FROM asset_catalog c JOIN asset_venue v USING (asset_key) WHERE c.status = 'active' AND v.role = 'primary' ORDER BY 1")]


def read_series(symbol: str, tf: str, since: int):
    """(bars, stop reason, error) from the start of the UTC day `since` is in. An early page end is no error: the coin is young."""
    since -= since % DAY
    page = min(tv.PAGE, int((time.time() - since) // tv.SECONDS[tf]) + 10)
    raw, reason, error = loader.fetch(symbol, tf, since, attempts=3, page=max(page, 10), timeout=40)
    return [b for b in raw if b[0] >= since], reason, error


def load_asset(db, item: dict, cutoff: datetime, run_id: str) -> dict:
    """Reads, checks and writes the six series of one asset."""
    out = {"asset": item["asset_id"], "failed": 0, "held": False, "hole": False, "new": 0, "revised": 0, "first_1d": None}
    end = int(cutoff.timestamp())
    floor = int((item["from"] or item["since"]).timestamp())
    ready = []
    for tf in loader.STEPS:
        t0, step = time.monotonic(), tv.SECONDS[tf]
        newest = db.execute("SELECT extract(epoch FROM bar_time)::bigint FROM asset_price WHERE asset_key = %s AND timeframe = %s "
                            "ORDER BY bar_time DESC LIMIT 1", (item["asset_key"], tf)).fetchone()
        newest = newest[0] if newest else None
        since = floor if newest is None else max(floor, newest - OVERLAP_DAYS.get(tf, 2) * DAY)
        try:
            raw, reason, error = read_series(item["symbol"], tf, since)
        except tv.SymbolError as e:                  # the exchange took the pair away: no candle, seen by the silence check
            raw, reason, error = [], f"symbol_error: {e}"[:200], None
        bars, bad = loader.keep(raw, step, end, floor, None)
        stored = {} if newest is None else {r[0]: r for r in db.execute(
            "SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price WHERE asset_key = %s AND "
            "timeframe = %s AND bar_time >= to_timestamp(%s) ORDER BY bar_time", (item["asset_key"], tf, newest - 10 * DAY))}
        fresh = [b for b in bars if newest is None or b[0] > newest]
        if fresh and stored:
            start = discover.own_start([*stored.values(), *fresh], long_holes=False)
            out["held"] |= start is not None and start > newest
            # the source no longer reaches the last stored candle: whatever lies between is lost
            out["hole"] |= bool(raw) and raw[0][0] > newest and since <= newest
        out["revised"] += sum(b[0] in stored and tuple(b) != tuple(stored[b[0]]) for b in bars)
        out["failed"] += bool(error)
        ready.append(({"run_id": run_id, "mode": "daily", "asset_key": item["asset_key"], "venue_key": item["venue_key"], "timeframe": tf,
                       "cutoff": cutoff, "status": "FAILED" if error else "SUCCESS" if bars else "EMPTY", "authenticated": False,
                       "bars_fetched": len(raw), "bars_written": len(fresh), "bars_invalid": bad,
                       "first_bar": loader.ts(bars[0][0]) if bars else None, "last_bar": loader.ts(bars[-1][0]) if bars else None,
                       "stop_reason": reason, "error": error, "seconds": round(time.monotonic() - t0, 1)}, [] if error else bars, fresh))
    for log, bars, fresh in ready:
        if out["held"]:
            log |= {"status": "HELD", "bars_written": 0}
            bars = []
        else:
            out["new"] += len(fresh)
            if log["timeframe"] == "1D" and bars:
                out["first_1d"] = bars[0][0]
        loader.write_series(db, log, bars)
    if out["held"]:
        out["new"] = out["revised"] = 0
    return out


def run_assets(url: str, todo: list[dict], cutoff: datetime, run_id: str) -> list[dict]:
    items: queue.Queue = queue.Queue()
    for a in todo:
        items.put(a)
    results, lock = [], threading.Lock()

    def work():
        with psycopg.connect(url, autocommit=True) as db:
            db.execute("SET ROLE asset_loader")
            while True:
                try:
                    a = items.get_nowait()
                except queue.Empty:
                    return
                try:
                    r = load_asset(db, a, cutoff, run_id)
                except Exception as e:  # noqa: BLE001 - one asset never stops the others
                    r = {"asset": a["asset_id"], "failed": 6, "held": False, "hole": False, "new": 0, "revised": 0, "first_1d": None}
                    loader.say("asset_error", asset=a["asset_id"], error=f"{type(e).__name__}: {e}"[:300])
                with lock:
                    results.append(r)
                    if len(results) % 50 == 0:
                        loader.say("daily_progress", assets=len(results), of=len(todo), new=sum(x["new"] for x in results),
                                   failed=sum(bool(x["failed"]) for x in results))

    threads = [threading.Thread(target=work) for _ in range(int(os.environ.get("LOADER_WORKERS", "8")))]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return results


# ---- silent coins -----------------------------------------------------------------------------------------------------

def daily_times(conn, key: int, since: datetime) -> dict[int, float]:
    return {r[0]: r[1] for r in conn.execute("SELECT extract(epoch FROM bar_time)::bigint, close FROM asset_price WHERE asset_key = %s "
                                             "AND timeframe = '1D' AND bar_time >= %s ORDER BY bar_time", (key, since))}


def gap(ours: dict[int, float], theirs: dict[int, float]) -> tuple[float | None, int]:
    """The median difference in % of the daily close over the last 7 common days."""
    both = sorted(ours.keys() & theirs.keys())[-7:]
    return (round(median(abs(theirs[t] / ours[t] - 1) * 100 for t in both), 4) if both else None), len(both)


def candidate(conn, item: dict, ours: dict[int, float], last: int, cutoff: datetime) -> dict | None:
    """The first other exchange in the order of the class that traded on at least half of the silent days."""
    silent = int(cutoff.timestamp()) // DAY - last // DAY - 1
    for vkey, symbol, venue in conn.execute(
            "SELECT v.venue_key, v.venue_symbol, v.venue FROM asset_venue v JOIN asset_venue_tier t ON t.venue = v.venue AND t.asset_class = %s "
            "WHERE v.asset_key = %s AND v.role = 'alternate' ORDER BY t.tier_rank, array_position(t.quotes, v.quote_currency)",
            (item["asset_class"], item["asset_key"])).fetchall():
        try:
            raw = read_series(symbol, "1D", last - 10 * DAY)[0]
        except (tv.SymbolError, tv.AuthError):
            continue
        bars = [b for b in raw if b[0] < cutoff.timestamp()]
        after = [b for b in bars if b[0] > last]
        if len(after) * 2 < silent or not after:
            continue
        pct, days = gap(ours, {b[0]: b[4] for b in bars})
        return {"venue_key": vkey, "venue": venue, "symbol": symbol, "days_traded": len(after), "close": after[-1][4],
                "value": round(sum((b[5] or 0) * b[4] for b in after) / len(after)), "gap_pct": pct, "common_days": days}
    return None


def find_silent(conn, items: list[dict], cutoff: datetime, unread: set[str]) -> list[str]:
    """Records the coins to ask about; returns the exchanges that look down (no coin of theirs is asked about)."""
    end = int(cutoff.timestamp())
    last, active, total = {}, {}, {}
    for a in items:
        r = conn.execute("SELECT extract(epoch FROM bar_time)::bigint FROM asset_price WHERE asset_key = %s AND timeframe = '1D' "
                         "ORDER BY bar_time DESC LIMIT 1", (a["asset_key"],)).fetchone()
        last[a["asset_key"]] = r[0] if r else None
        total[a["venue"]] = total.get(a["venue"], 0) + 1
        active[a["venue"]] = active.get(a["venue"], 0) + bool(r and r[0] >= end - end % DAY - DAY)
    down = sorted(v for v, n in total.items() if n >= 5 and active[v] * 2 < n)
    for a in items:
        t = last[a["asset_key"]]
        silent = 0 if t is None else end // DAY - t // DAY - 1
        if silent < SILENT_DAYS or a["venue"] in down or a["asset_id"] in unread:
            continue
        before = conn.execute("SELECT extract(epoch FROM last_bar)::bigint, decision, extract(epoch FROM decided_at)::bigint, result FROM asset_silence "
                              "WHERE asset_key = %s AND venue_key = %s ORDER BY silence_id DESC LIMIT 1", (a["asset_key"], a["venue_key"])).fetchone()
        if before and before[0] == t:                 # the same silence: asked already
            if before[1] is None or (before[1] == "move" and before[3] is None):
                continue
            if silent < ASK_AGAIN * max(1, before[2] // DAY - t // DAY - 1):
                continue
        ours = daily_times(conn, a["asset_key"], cutoff - timedelta(days=180 + silent))
        times = sorted(ours)
        found = candidate(conn, a, ours, t, cutoff)
        evidence = {"last_close": ours.get(t), "longest_before": max([(y - x) // DAY - 1 for x, y in zip(times, times[1:])] or [0]),
                    "venue_active": active[a["venue"]], "venue_total": total[a["venue"]], "candidate": found}
        conn.execute("INSERT INTO asset_silence (asset_key, venue_key, last_bar, silent_days, candidate_key, evidence) VALUES (%s,%s,%s,%s,%s,%s)",
                     (a["asset_key"], a["venue_key"], loader.ts(t), silent, found and found["venue_key"], json.dumps(evidence)))
    return down


def apply_moves(conn, cutoff: datetime) -> list[dict]:
    """Carries out the user's "move" answers: the old pair keeps its candles as `former`, the new one is read from the next day on."""
    out = []
    for sid, key, aid, vkey, old, last, new_key, new in conn.execute(
            "SELECT s.silence_id, s.asset_key, c.asset_id, s.venue_key, v.venue_symbol, s.last_bar, s.candidate_key, n.venue_symbol FROM asset_silence s "
            "JOIN asset_catalog c USING (asset_key) JOIN asset_venue v ON v.venue_key = s.venue_key JOIN asset_venue n ON n.venue_key = s.candidate_key "
            "WHERE s.decision = 'move' AND s.applied_at IS NULL AND v.role = 'primary' ORDER BY 1").fetchall():
        t = int(last.timestamp())
        try:
            back = any(t < b[0] < cutoff.timestamp() for b in read_series(old, "1D", t)[0])
        except tv.SymbolError:
            back = False
        pct, days = None, 0
        if not back:
            theirs, _, error = read_series(new, "1D", t - 10 * DAY)
            if error:
                continue                              # taken again in the next run
            pct, days = gap(daily_times(conn, key, loader.ts(t - 10 * DAY)), {b[0]: b[4] for b in theirs})
        result = "came_back" if back else "no_common_day" if pct is None else "gap_too_large" if pct > loader.HOLD_PCT else "moved"
        switch = loader.ts(t - t % DAY + DAY)
        with conn.transaction():
            if result == "moved":
                conn.execute("UPDATE asset_venue SET role = 'former', used_to = %s, stitch_gap_pct = %s, stitch_overlap_days = %s, stitch_status = %s "
                             "WHERE venue_key = %s", (switch, pct, days, loader.stitch_status(pct), vkey))
                conn.execute("UPDATE asset_venue SET role = 'primary', used_from = %s, used_to = NULL WHERE venue_key = %s", (switch, new_key))
            conn.execute("UPDATE asset_silence SET applied_at = statement_timestamp(), result = %s WHERE silence_id = %s", (result, sid))
        out.append({"asset": aid, "from": old, "to": new, "result": result, "gap_pct": pct})
        loader.say("move", **out[-1])
    return out


# ---- the run ----------------------------------------------------------------------------------------------------------

def run(url: str, conn, run_id: str) -> None:
    cutoff, began = day0(), time.monotonic()
    if conn.execute("SELECT 1 FROM asset_run WHERE cutoff = %s AND notified_at IS NOT NULL", (cutoff,)).fetchone():
        loader.say("daily_done_before", cutoff=cutoff)
        return
    again = conn.execute("SELECT 1 FROM asset_run WHERE cutoff = %s", (cutoff,)).fetchone() is not None
    conn.execute("INSERT INTO asset_run (run_id, cutoff) VALUES (%s, %s)", (run_id, cutoff))
    moved = apply_moves(conn, cutoff)
    items = assets(conn)
    done = {}
    for key, vkey, tf in conn.execute("SELECT DISTINCT asset_key, venue_key, timeframe FROM asset_load_log WHERE mode = 'daily' AND cutoff = %s "
                                      "AND status <> 'FAILED'", (cutoff,)):
        done.setdefault((key, vkey), set()).add(tf)
    todo = [a for a in items if done.get((a["asset_key"], a["venue_key"]), set()) != set(loader.STEPS)]
    loader.say("daily_start", run_id=run_id, cutoff=cutoff, assets=len(items), todo=len(todo), again=again)
    results = run_assets(url, todo, cutoff, run_id)
    try:
        loader.precision(conn)                       # an exchange may change a pair's price step; a page writes prices by it
    except Exception as e:  # noqa: BLE001 - the prices are what this run is for: a day without it keeps yesterday's
        loader.say("precision_failed", error=f"{type(e).__name__}: {e}"[:200])
    failed = sorted(r["asset"] for r in results if r["failed"])
    first = min([r["first_1d"] for r in results if r["first_1d"] is not None], default=int(cutoff.timestamp()) - DAY)
    conn.execute("SET work_mem = '64MB'")
    loader.derive(conn, cutoff, loader.ts(first))
    loader.quality(conn, cutoff, loader.ts(first))
    down = find_silent(conn, items, cutoff, set(failed))
    conn.execute("DELETE FROM asset_load_log WHERE mode = 'daily' AND status <> 'HELD' AND cutoff < %s", (cutoff - timedelta(days=LOG_DAYS),))
    yesterday = cutoff.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=1)
    summary = {
        "day": f"{yesterday:%Y-%m-%d}", "assets": len(items),
        "updated": conn.execute("SELECT count(*) FROM asset_price p JOIN asset_catalog c USING (asset_key) WHERE p.timeframe = '1D' AND p.bar_time = %s "
                                "AND c.status = 'active'", (yesterday,)).fetchone()[0],
        "new_bars": sum(r["new"] for r in results), "revised": sum(r["revised"] for r in results),
        "failed": failed, "holes": sorted(r["asset"] for r in results if r["hole"]), "down": down, "moved": moved,
        "held": [r[0] for r in conn.execute("SELECT DISTINCT c.asset_id FROM asset_load_log l JOIN asset_catalog c USING (asset_key) "
                                            "WHERE l.mode = 'daily' AND l.cutoff = %s AND l.status = 'HELD' ORDER BY 1", (cutoff,))],
        "waiting": conn.execute("SELECT count(*) FROM asset_silence WHERE notified_at IS NOT NULL AND decision IS NULL "
                                "AND candidate_key IS NOT NULL").fetchone()[0],
        "seconds": round(time.monotonic() - began)}
    conn.execute("UPDATE asset_run SET finished_at = statement_timestamp(), summary = %s WHERE run_id = %s", (json.dumps(summary), run_id))
    loader.say("daily_end", **summary)
    if failed and not again:
        loader.say("report_waits", why="the second run takes the failed assets again")
        return
    silent = ask(conn)
    if notify(run_id, {**summary, "silent": silent}):
        with conn.transaction():
            conn.execute("UPDATE asset_run SET notified_at = statement_timestamp() WHERE run_id = %s", (run_id,))
            conn.execute("UPDATE asset_silence SET notified_at = statement_timestamp() WHERE silence_id = ANY(%s)", ([s["id"] for s in silent],))


def ask(conn) -> list[dict]:
    out = []
    for sid, aid, venue, last, days, e in conn.execute(
            "SELECT s.silence_id, c.asset_id, v.venue, s.last_bar, s.silent_days, s.evidence FROM asset_silence s JOIN asset_catalog c USING (asset_key) "
            "JOIN asset_venue v ON v.venue_key = s.venue_key WHERE s.notified_at IS NULL ORDER BY 1 LIMIT %s", (ASK_MAX,)).fetchall():
        c = e.get("candidate")
        out.append({"id": sid, "asset": aid, "venue": venue, "last": f"{last:%Y-%m-%d}", "days": days, "longest": e["longest_before"],
                    "active": e["venue_active"], "total": e["venue_total"],
                    "candidate": c and {k: c[k] for k in ("venue", "close", "value", "gap_pct")}})
    return out


NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)      # seconds between the tries: about 3 minutes, telegram-monitor's wake (ERRORS M662, one schedule in every sender)


def notify(run_id: str, summary: dict) -> bool:
    """One message a day through telegram-monitor (source Asset_Price_Daily, a fixed shape)."""
    target, secret = os.environ.get("TELEGRAM_NOTIFY_URL", "").strip(), os.environ.get("TELEGRAM_NOTIFY_SECRET", "").strip()
    if not target or not secret:
        loader.say("notify_skipped", why="not configured")
        return False
    details = {k: summary[k] for k in ("day", "assets", "updated", "new_bars", "revised", "waiting", "seconds", "silent")}
    details |= {k: {"n": len(summary[k]), "names": summary[k][:LIST_MAX]} for k in ("failed", "holes", "held", "down")}
    details["moved"] = [{k: m[k] for k in ("asset", "from", "to", "result")} for m in summary["moved"][:LIST_MAX]]
    body = json.dumps({"source_table": "Asset_Price_Daily", "execution_id": f"asset-daily-{run_id}", "details": details}).encode()
    for attempt in range(len(NOTIFY_RETRY_DELAYS) + 1):
        try:
            with urlopen(Request(target, data=body, method="POST", headers={"Content-Type": "application/json", "X-Notify-Secret": secret}),
                         timeout=20) as r:
                if 200 <= r.status < 300:
                    loader.say("notified")
                    return True
                error = f"HTTP {r.status}"
        except Exception as e:  # noqa: BLE001 - the class only: the request holds the secret
            error = type(e).__name__ + (f" {e.code}" if hasattr(e, "code") else "")
        loader.say("notify_failed", error=error)
        if attempt < len(NOTIFY_RETRY_DELAYS):
            time.sleep(NOTIFY_RETRY_DELAYS[attempt])
    return False


# the logins of other services, each made once its password is set: the Telegram buttons, and the live worker (reads only)
LOGINS = (("ASSET_DECIDER_PASSWORD", "asset_decider_login", "asset_decider"), ("ASSET_LIVE_PASSWORD", "asset_live_login", "asset_reader"),
          ("ASSET_PUBLISH_PASSWORD", "asset_publish_login", "asset_reader"),       # asset-publisher (EXEC-CRYPTO-PAGES T1)
          ("ASSET_FEED_PASSWORD", "asset_feed_login", "asset_loader"))             # asset-derivative-feed, which writes (EXEC-ASSET-DERIVATIVES)


def prepare(conn) -> None:
    """As the owner, before the run: next year's 5m partition, and LOGINS."""
    year = (datetime.now(UTC) + timedelta(days=31)).year
    if not conn.execute("SELECT to_regclass(%s)", (f"asset_price_5m_{year}",)).fetchone()[0]:
        conn.execute(f"CREATE TABLE asset_price_5m_{year} PARTITION OF asset_price_5m FOR VALUES FROM ('{year}-01-01 00:00+00') TO ('{year + 1}-01-01 00:00+00')")
        loader.say("partition_added", year=year)
    for variable, login, role in LOGINS:
        password = os.environ.get(variable, "")
        if not password:
            continue
        assert len(password) >= 24, f"{variable} is too short"
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (login,)).fetchone():
            conn.execute(f"CREATE ROLE {login} LOGIN IN ROLE {role} CONNECTION LIMIT 5")
        try:
            conn.execute(psycopg.sql.SQL(f"ALTER ROLE {login} PASSWORD {{}}").format(psycopg.sql.Literal(password)))
        except psycopg.Error as e:
            raise SystemExit(f"the login could not be set: {type(e).__name__}") from None   # the statement holds the password
        loader.say("login_ready", login=login)
