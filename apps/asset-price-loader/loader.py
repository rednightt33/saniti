"""EXEC-ASSET-DOOR F1-F2: the loader of Postgres-Assets. LOADER_STEPS names the steps, run in order:

  migrate   database/asset_migrations/*.sql, each once, in one transaction (schema_migrations keeps its hash)
  seed      manifest.json.gz (discover.py) into the catalog, the exchange pairs and the CMC snapshot; once
  move      the coins the manifest gives another exchange (`moved_from`), history and all; then run derive
  backfill  every series not loaded yet up to LOADER_CUTOFF; LOADER_ONLY limits it to some asset ids
  archive   the candles older than TradingView gives, from the exchange's own public archive (archive.py)
  derivatives  the coins' perpetual contracts per hour and the taker buy of their spot pairs, from Binance's archive (derivatives.py)
  derive    1W and 1M from the stored 1D
  quality   one row per timeframe and day
  crosscheck  the built 1W and 1M of the 5 biggest unstitched assets against TradingView's own
  prepare   as the owner, for daily: next year's partition, the login of the Telegram buttons
  daily     the closed candles since the last stored one (daily.py, the cron)
  report    the acceptance checks per asset, one JSON line each

Only closed candles are stored: open time + length <= the cutoff. A series is one transaction (all or nothing) and an
upsert, so a stopped or repeated job neither loses nor doubles a candle; it continues from asset_load_log. The job stops
before the token expires and when TradingView gives a token session no more depth than an anonymous one, because such
an answer looks complete and is not.
"""
from __future__ import annotations

import base64
import collections
import contextlib
import gzip
import hashlib
import json
import os
import pathlib
import queue
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import psycopg

import tv

HERE = pathlib.Path(__file__).parent
MIGRATIONS = next(p for p in (HERE / "asset_migrations", HERE.parent.parent / "database" / "asset_migrations") if p.exists())
STEPS = ("5m", "15m", "30m", "1h", "4h", "1D")
FLAG_PCT, HOLD_PCT = 2.0, 50.0        # UD550 A, UD555
ANONYMOUS_5M_BARS = 9000              # BTCUSDT 5m: 6,975 bars anonymous, 21,087 with a token (2026-12-24)
UTC = timezone.utc


def say(event: str, **fields) -> None:
    print(tv.redact(json.dumps({"event": event, **fields}, default=str, separators=(",", ":"))), flush=True)


def ts(seconds: int | None) -> datetime | None:
    return None if seconds is None else datetime.fromtimestamp(seconds, UTC)


def token_expiry(value: str | None) -> float | None:
    """exp of the JWT, None without a token or a readable exp."""
    try:
        part = value.split(".")[1]
        return float(json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))["exp"])
    except Exception:  # noqa: BLE001 - never print what could not be read
        return None


def stitch_status(gap: float | None) -> str:
    return "unchecked" if gap is None else "held" if gap > HOLD_PCT else "flagged" if gap > FLAG_PCT else "ok"


CODE = re.compile(r"[A-Z0-9]{1,12}")    # the code of CLASS:CODE (apps/edge-bff/catalog/instrument_codes.json `asset`; migration 006)
# how an exchange writes its own name (asset_venue_tier.venue_name); one missing here stops the seed, so a page never shows a raw code
VENUE_NAMES = {"BINANCE": "Binance", "BYBIT": "Bybit", "KUCOIN": "KuCoin", "OKX": "OKX", "GATE": "Gate", "KRAKEN": "Kraken", "BITGET": "Bitget",
               "MEXC": "MEXC", "HTX": "HTX", "CRYPTOCOM": "Crypto.com", "COINBASE": "Coinbase"}


def asset_ids(assets: list[dict], asset_class: str) -> dict[int, str]:
    """CMC id -> asset_id, CLASS:CODE (EXEC-CRYPTO-PAGES D2). The highest ranked coin of a ticker keeps it; a coin whose ticker is
    taken, or is not 1 to 12 capital letters and digits, carries its CMC id (CRYPTO:CMC38590). symbol keeps the coin's own writing."""
    out, used = {}, set()
    for a in sorted(assets, key=lambda a: a["rank"]):
        symbol = a["symbol"].strip().upper()
        name = f"{asset_class}:{symbol}"
        if name in used or not CODE.fullmatch(symbol):
            name = f"{asset_class}:CMC{a['cmc_id']}"
        used.add(name)
        out[a["cmc_id"]] = name
    return out


def keep(bars: list[tuple], step: int, cutoff: int, start: int | None, end: int | None) -> tuple[list[tuple], int]:
    """The closed, sound bars with start <= open time < end, and how many unsound ones were left out."""
    out, bad = [], 0
    for b in bars:
        t, o, h, low, c, v = b
        if t + step > cutoff or (start is not None and t < start) or (end is not None and t >= end):
            continue
        if not (0 < low <= min(o, c) and max(o, c) <= h) or (v is not None and v < 0):
            bad += 1
            continue
        out.append(b)
    return out, bad


def migrate(conn) -> None:
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, sha256 text NOT NULL, "
                 "applied_at timestamptz NOT NULL DEFAULT statement_timestamp())")
    done = dict(conn.execute("SELECT name, sha256 FROM schema_migrations").fetchall())
    for path in sorted(MIGRATIONS.glob("*.sql")):
        sha = hashlib.sha256(path.read_bytes()).hexdigest()
        if path.name in done:
            assert done[path.name] == sha, f"{path.name} changed after it was applied"
            continue
        with conn.transaction():
            conn.execute(path.read_text())
            conn.execute("INSERT INTO schema_migrations (name, sha256) VALUES (%s, %s)", (path.name, sha))
        say("migrated", name=path.name, sha256=sha)


def drop(conn, key: int) -> int:
    """Takes a coin out: its catalog row stays as skipped. Returns the candles removed."""
    gone = clear(conn, key)
    for table in ("asset_derivative_quality", "asset_derivative_log", "asset_derivative_contract"):   # the contract's hours and funding go with it
        conn.execute(f"DELETE FROM {table} WHERE asset_key = %s", (key,))
    conn.execute("UPDATE asset_catalog SET status = 'skipped', status_reason = 'DROPPED' WHERE asset_key = %s", (key,))
    return gone


def clear(conn, key: int) -> int:
    """The candles, pairs, load log and questions of a coin go. Returns the candles removed."""
    gone = conn.execute("DELETE FROM asset_price WHERE asset_key = %s", (key,)).rowcount
    for table in ("asset_taker_1h", "asset_taker_5m", "asset_load_log", "asset_silence", "asset_venue"):
        conn.execute(f"DELETE FROM {table} WHERE asset_key = %s", (key,))
    conn.execute("DELETE FROM asset_derivative_log WHERE asset_key = %s AND dataset LIKE 'SPOT%%'", (key,))   # the new pair's is loaded again
    return gone


def insert_venues(conn, key: int, a: dict) -> None:
    stitch = stitch_status(a["gap_pct"]) if any(p["role"] == "prefix" for p in a["pairs"]) else None
    for p in a["pairs"]:
        prefix = p["role"] == "prefix"
        # a held prefix is not loaded: the primary then keeps its whole history, not only the part after the switch
        start = p["own_from"] if p["role"] == "primary" and stitch == "held" else p["from"]
        conn.execute(
            "INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role, first_daily_bar, used_from, used_to, "
            "stitch_gap_pct, stitch_overlap_days, stitch_status) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
            (key, p["venue"], p["symbol"], p["quote"], p["role"], ts(p["first"]), ts(start), ts(p["to"]),
             a["gap_pct"] if prefix else None, a["overlap_days"] if prefix else None, stitch if prefix else None))


def seed(conn, manifest: dict) -> None:
    """The first time everything; later only the coins the manifest found a price for that were skipped before, and the ones the
    user dropped. Any other active coin is never changed here."""
    cls = manifest["asset_class"]
    with conn.transaction():
        before = {r[0]: r[1:] for r in conn.execute("SELECT cmc_id, asset_key, status FROM asset_catalog WHERE asset_class = %s", (cls,))}
        if not before:
            with conn.cursor() as cur:
                cur.executemany("INSERT INTO asset_venue_tier (asset_class, venue, tier_rank, quotes, venue_name) VALUES (%s, %s, %s, %s, %s)",
                                [(cls, v, i + 1, manifest["quotes"][v], VENUE_NAMES[v]) for i, v in enumerate(manifest["tiers"])])
                cur.executemany("INSERT INTO crypto_cmc_snapshot VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                                [(manifest["taken_at"], c["id"], c["cmcRank"], c["symbol"], c["name"], c.get("slug"), c.get("tags") or [],
                                  c["quotes"][0]["price"], c["quotes"][0]["marketCap"], c.get("circulatingSupply"),
                                  "coinmarketcap data-api v3 listing") for c in manifest["cmc"]])
        ids = asset_ids(manifest["assets"], cls)
        added, dropped = [], {}
        for a in manifest["assets"]:
            if a["cmc_id"] in before:
                key, status = before[a["cmc_id"]]
                if status == "active" and a["skip"] == "DROPPED":
                    dropped[a["symbol"]] = drop(conn, key)
                    continue
                if status == "active" or a["skip"]:
                    continue
                conn.execute("UPDATE asset_catalog SET status = 'active', status_reason = NULL, tv_id = %s WHERE asset_key = %s", (a["tv_id"], key))
            else:
                key = conn.execute(
                    "INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, categories, calendar, tv_id, cmc_id, history_since, "
                    "status, status_reason) VALUES (%s,%s,%s,%s,%s,'24/7 UTC',%s,%s,%s,%s,%s) RETURNING asset_key",
                    (ids[a["cmc_id"]], cls, a["symbol"], a["name"], a["tags"], a["tv_id"], a["cmc_id"], ts(manifest["since"]),
                     "skipped" if a["skip"] else "active", a["skip"])).fetchone()[0]
            added.append(ids[a["cmc_id"]])
            insert_venues(conn, key, a)
    say("seeded", added=len(added), first=added[:20], dropped=dropped, **dict(conn.execute("SELECT status, count(*) FROM asset_catalog GROUP BY 1").fetchall()))


UPSERT = """
INSERT INTO asset_price AS t (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe)
SELECT to_timestamp(bar), open, high, low, close, volume, %s, %s, %s FROM stage
ON CONFLICT (asset_key, timeframe, bar_time) DO UPDATE SET open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low,
  close = EXCLUDED.close, volume = EXCLUDED.volume, venue_key = EXCLUDED.venue_key, ingestion_time = statement_timestamp()
WHERE (t.open, t.high, t.low, t.close, t.volume, t.venue_key) IS DISTINCT FROM
      (EXCLUDED.open, EXCLUDED.high, EXCLUDED.low, EXCLUDED.close, EXCLUDED.volume, EXCLUDED.venue_key)"""


def write_series(conn, log: dict, bars: list[tuple]) -> None:
    with conn.transaction():
        if bars:
            conn.execute("CREATE TEMP TABLE IF NOT EXISTS stage (bar bigint, open float8, high float8, low float8, close float8, volume float8) "
                         "ON COMMIT DROP")
            conn.execute("TRUNCATE stage")
            with conn.cursor().copy("COPY stage FROM STDIN") as copy:
                for b in bars:
                    copy.write_row(b)
            conn.execute(UPSERT, (log["asset_key"], log["venue_key"], log["timeframe"]))
        cols = list(log)
        conn.execute(f"INSERT INTO asset_load_log ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})", [log[c] for c in cols])


def series_todo(conn, only: list[str] | None, cutoff: datetime) -> list[dict]:
    """One item per asset and timeframe: its pairs in use, less what a finished load at this cutoff already holds."""
    rows = conn.execute(
        "SELECT c.asset_id, c.asset_key, c.history_since, v.venue_key, v.venue_symbol, v.role, v.used_from, v.used_to "
        "FROM asset_catalog c JOIN asset_venue v USING (asset_key) WHERE c.status = 'active' AND (v.role = 'primary' OR "
        "(v.role = 'prefix' AND v.stitch_status <> 'held')) ORDER BY c.asset_key, v.role").fetchall()
    done = {(k, v, t) for k, v, t in conn.execute(
        "SELECT asset_key, venue_key, timeframe FROM asset_load_log WHERE mode = 'backfill' AND cutoff = %s AND status <> 'FAILED'", (cutoff,))}
    assets: dict = collections.OrderedDict()
    for aid, key, since, vkey, sym, role, a, b in rows:
        if only and aid not in only:
            continue
        assets.setdefault(key, {"asset_id": aid, "asset_key": key, "since": since})[role] = {
            "venue_key": vkey, "symbol": sym, "from": a, "to": b}
    return [{**a, "timeframe": t, "done": {r for r in ("primary", "prefix") if r in a and (key, a[r]["venue_key"], t) in done}}
            for key, a in assets.items() for t in STEPS
            if not all((key, a[r]["venue_key"], t) in done for r in ("primary", "prefix") if r in a)]


def fetch(symbol: str, timeframe: str, since: int, attempts: int = 4, **options):
    for attempt in range(1, attempts + 1):
        try:
            return (*(tv.fetch_daily(symbol, since=since, **options) if timeframe == "1D" else tv.fetch_bars(symbol, timeframe, since=since, **options)), None)
        except (tv.AuthError, tv.SymbolError):
            raise
        except Exception as e:  # noqa: BLE001
            error = f"{type(e).__name__}: {e}"[:300]
            time.sleep(min(30, 3 * attempt))
    return [], None, error


def full_history() -> tuple[bool, float | None]:
    """(with a token, the time to stop before it expires); refuses to load without the account's longer history."""
    auth = tv.token() is not None
    if not auth and os.environ.get("LOADER_ALLOW_ANONYMOUS") != "true":
        raise SystemExit("TV_AUTH_TOKEN is missing: an anonymous backfill would store a shorter history")
    expiry = token_expiry(tv.token())
    stop_at = expiry - 180 if expiry else None
    if auth:
        assert stop_at and time.time() < stop_at, "the token has expired or has no readable expiry"
        depth = len(fetch("BINANCE:BTCUSDT", "5m", 0)[0])
        say("token_depth_check", bars=depth)
        assert depth > ANONYMOUS_5M_BARS, "the token gives no more history than an anonymous session"
    return auth, stop_at


def backfill(url: str, conn, run_id: str) -> None:
    cutoff = datetime.fromisoformat(os.environ["LOADER_CUTOFF"].replace("Z", "+00:00"))
    only = [x for x in os.environ.get("LOADER_ONLY", "").split(",") if x] or None
    workers = int(os.environ.get("LOADER_WORKERS", "4"))
    auth, stop_at = full_history()
    todo = series_todo(conn, only, cutoff)
    say("backfill_start", run_id=run_id, series=len(todo), workers=workers, authenticated=auth, cutoff=cutoff)
    items: queue.Queue = queue.Queue()
    for item in todo:
        items.put(item)
    halt, fatal, lock = threading.Event(), [], threading.Lock()
    total = collections.Counter()
    began = time.monotonic()

    def load(db, item, role, start_floor):
        pair, tf, step = item[role], item["timeframe"], tv.SECONDS[item["timeframe"]]
        t0 = time.monotonic()
        lo = pair["from"].timestamp() if pair["from"] else None
        hi = pair["to"].timestamp() if pair["to"] else None
        log = {"run_id": run_id, "mode": "backfill", "asset_key": item["asset_key"], "venue_key": pair["venue_key"], "timeframe": tf,
               "cutoff": cutoff, "status": "FAILED", "authenticated": auth}
        try:
            raw, reason, error = fetch(pair["symbol"], tf, start_floor)
        except tv.SymbolError as e:
            raw, reason, error = [], None, str(e)[:300]
        bars, bad = keep(raw, step, int(cutoff.timestamp()), max(start_floor, lo or 0), hi)
        log |= {"status": "FAILED" if error else "SUCCESS" if bars else "EMPTY", "bars_fetched": len(raw), "bars_written": len(bars),
                "bars_invalid": bad, "first_bar": ts(bars[0][0]) if bars else None, "last_bar": ts(bars[-1][0]) if bars else None,
                "stop_reason": reason, "error": error, "seconds": round(time.monotonic() - t0, 1)}
        write_series(db, log, bars)
        with lock:
            total[log["status"]] += 1
            total["bars"] += len(bars)
            total["invalid"] += bad
        if error:
            say("series_failed", asset=item["asset_id"], timeframe=tf, symbol=pair["symbol"], error=error)
        return raw

    def work():
        with psycopg.connect(url, autocommit=True) as db:
            db.execute("SET ROLE asset_loader")
            db.execute("SET synchronous_commit = off")
            while not halt.is_set():
                if stop_at and time.time() > stop_at:
                    halt.set()
                    return
                try:
                    item = items.get_nowait()
                except queue.Empty:
                    return
                try:
                    floor = int(item["since"].timestamp())
                    raw = load(db, item, "primary", floor)
                    if "prefix" in item:
                        # the source keeps about the same depth on every exchange: when the primary's own history does not
                        # reach the switch, the prefix has nothing older to give and is logged EMPTY by its own fetch only then
                        switch = item["prefix"]["to"].timestamp()
                        if raw and raw[0][0] <= switch + 2 * 86400:
                            load(db, item, "prefix", floor)
                        else:
                            write_series(db, {"run_id": run_id, "mode": "backfill", "asset_key": item["asset_key"],
                                              "venue_key": item["prefix"]["venue_key"], "timeframe": item["timeframe"], "cutoff": cutoff,
                                              "status": "EMPTY" if raw else "FAILED", "authenticated": auth,
                                              "stop_reason": "switch_older_than_source_depth" if raw else "primary_failed"}, [])
                except tv.AuthError as e:
                    fatal.append(str(e)[:200])
                    halt.set()
                    return
                except Exception as e:  # noqa: BLE001
                    say("item_error", asset=item["asset_id"], timeframe=item["timeframe"], error=f"{type(e).__name__}: {e}"[:300])

    threads = [threading.Thread(target=work) for _ in range(workers)]
    [t.start() for t in threads]
    while any(t.is_alive() for t in threads):
        time.sleep(30)
        say("progress", left=items.qsize(), minutes=round((time.monotonic() - began) / 60, 1), **total)
    left = len(series_todo(conn, only, cutoff))
    say("backfill_end", run_id=run_id, left=left, minutes=round((time.monotonic() - began) / 60, 1), stopped_early=halt.is_set(), fatal=fatal, **total)
    if fatal:
        raise SystemExit("TradingView refused the token; the rest is untouched and continues with a new token")


def move(conn, manifest: dict, run_id: str) -> None:
    """UD565: the coins the manifest gives another exchange (`moved_from`: the pair they leave). Everything is read first; then the old
    candles go and the new ones come in one transaction, so a coin is never half moved. A coin that already left that pair, by an
    earlier run or by the user's button, is not touched. `derive` then builds its weeks and months again."""
    now = {r[0]: r[1:] for r in conn.execute("SELECT c.cmc_id, v.venue_symbol, v.used_from FROM asset_catalog c JOIN asset_venue v USING (asset_key) "
                                             "WHERE c.status = 'active' AND v.role = 'primary'")}
    goal = lambda a: next((p["symbol"], ts(p["from"])) for p in a["pairs"] if p["role"] == "primary")  # noqa: E731
    todo = [a for a in manifest["assets"] if a.get("moved_from") and now.get(a["cmc_id"], [None])[0] == a["moved_from"] and now[a["cmc_id"]] != goal(a)]
    if not todo:
        return say("move_end", moved=0, kept={})
    auth, stop_at = full_history()
    cutoff, since = cutoff_env(), manifest["since"]
    kept, moved, workers = {}, 0, int(os.environ.get("LOADER_WORKERS", "4"))

    def read():                                                  # a few coins at a time: one holds about 130,000 candles
        with ThreadPoolExecutor(workers) as pool:
            for i in range(0, len(todo), workers):
                part = todo[i:i + workers]
                yield from zip(part, list(pool.map(lambda a: read_coin(a, since, int(cutoff.timestamp()), stop_at), part)))

    with contextlib.closing(read()) as coins:
        for a, (series, why) in coins:
            key, first = conn.execute("SELECT c.asset_key, (SELECT extract(epoch FROM min(bar_time))::bigint FROM asset_price p WHERE p.asset_key = c.asset_key "
                                      "AND timeframe = '1D') FROM asset_catalog c WHERE cmc_id = %s", (a["cmc_id"],)).fetchone()
            if not why and first is not None and min(s["bars"][0][0] for s in series if s["timeframe"] == "1D" and s["bars"]) > first + 2 * 86400:
                why = "shorter_history"
            if why:
                kept[a["symbol"]] = why
                continue
            with conn.transaction():
                gone = clear(conn, key)
                insert_venues(conn, key, a)
                venues = dict(conn.execute("SELECT venue_symbol, venue_key FROM asset_venue WHERE asset_key = %s", (key,)).fetchall())
                for s in series:
                    write_series(conn, {"run_id": run_id, "mode": "backfill", "asset_key": key, "venue_key": venues[s["symbol"]], "timeframe": s["timeframe"],
                                        "cutoff": cutoff, "status": "SUCCESS" if s["bars"] else "EMPTY", "authenticated": auth, "bars_fetched": s["fetched"],
                                        "bars_written": len(s["bars"]), "bars_invalid": s["bad"], "first_bar": ts(s["bars"][0][0]) if s["bars"] else None,
                                        "last_bar": ts(s["bars"][-1][0]) if s["bars"] else None, "stop_reason": s["reason"]}, s["bars"])
            moved += 1
            say("moved", asset=a["symbol"], old=a["moved_from"], new=next(p["symbol"] for p in a["pairs"] if p["role"] == "primary"),
                removed=gone, written=sum(len(s["bars"]) for s in series))
    say("move_end", moved=moved, kept=kept)


def read_coin(a: dict, since: int, cutoff: int, stop_at: float | None) -> tuple[list[dict], str | None]:
    """Every series of a coin's pairs in use, and why they cannot be used."""
    out, held = [], stitch_status(a["gap_pct"]) == "held"
    pair = {p["role"]: p for p in a["pairs"] if p["role"] != "alternate"}
    for tf in STEPS:
        for role in ("primary", "prefix"):
            if role not in pair or (role == "prefix" and (held or raw[0][0] > pair["prefix"]["to"] + 2 * 86400)):
                continue                                          # as in backfill: a primary that does not reach the switch leaves a hole
            if stop_at and time.time() > stop_at:
                return [], "token_expired"
            p = pair[role]
            start = p["own_from"] if held else p["from"]
            try:
                raw, reason, error = fetch(p["symbol"], tf, since)
            except tv.SymbolError as e:
                raw, reason, error = [], None, str(e)[:100]
            bars, bad = keep(raw, tv.SECONDS[tf], cutoff, max(since, start or 0), p["to"])
            if error or (role == "primary" and not bars):
                return [], f"{tf} {error or 'empty'}"
            if role == "primary" and reason == "server_end" and raw[0][0] > max(since, start or p["first"]) + 3 * 86400:
                return [], f"{tf} starts late"                    # a hole between the exchanges, or a shorter history
            out.append({"timeframe": tf, "symbol": p["symbol"], "bars": bars, "bad": bad, "reason": reason, "fetched": len(raw)})
    return out, None


DERIVE = """
INSERT INTO asset_price AS t (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe)
SELECT b, (array_agg(open ORDER BY bar_time))[1], max(high), min(low), (array_agg(close ORDER BY bar_time DESC))[1], sum(volume),
       asset_key, (array_agg(venue_key ORDER BY bar_time DESC))[1], %(tf)s
FROM (SELECT p.*, date_trunc(%(unit)s, bar_time AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS b, c.history_since
      FROM asset_price p JOIN asset_catalog c USING (asset_key)
      WHERE timeframe = '1D' AND bar_time >= date_trunc(%(unit)s, %(floor)s::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
        AND (%(only)s::integer[] IS NULL OR asset_key = ANY (%(only)s::integer[]))) d
WHERE ((b AT TIME ZONE 'UTC') + %(len)s::interval) AT TIME ZONE 'UTC' <= %(cutoff)s
  -- a week or month the 10-year limit cuts open would show a false open, high and volume
  AND b >= history_since
GROUP BY asset_key, b
ON CONFLICT (asset_key, timeframe, bar_time) DO UPDATE SET open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low,
  close = EXCLUDED.close, volume = EXCLUDED.volume, venue_key = EXCLUDED.venue_key, ingestion_time = statement_timestamp()"""


def precision(conn) -> None:
    """asset_venue.price_decimals of the pairs in use, from the source (migration 008). A pair without an answer keeps what it has."""
    rows = conn.execute("SELECT v.venue_key, v.venue_symbol, v.price_decimals FROM asset_venue v JOIN asset_catalog c USING (asset_key) "
                        "WHERE c.status = 'active' AND v.role = 'primary' ORDER BY 1").fetchall()
    found = tv.resolve([r[1] for r in rows])
    told = {key: tv.price_decimals(found[symbol]) for key, symbol, _ in rows if symbol in found}
    changed = [(told[key], key) for key, _, held in rows if key in told and told[key] != held]
    with conn.transaction(), conn.cursor() as cur:
        cur.executemany("UPDATE asset_venue SET price_decimals = %s WHERE venue_key = %s", changed)
    say("precision", pairs=len(rows), answered=len(told), changed=len(changed), without=sum(v is None for v in told.values()),
        unanswered=[symbol for _, symbol, _ in rows if symbol not in found][:20])


def cutoff_env() -> datetime:
    return datetime.fromisoformat(os.environ["LOADER_CUTOFF"].replace("Z", "+00:00"))


BEGINNING = datetime(1970, 1, 1, tzinfo=UTC)


def derive(conn, cutoff: datetime | None = None, floor: datetime = BEGINNING, only: list[int] | None = None) -> None:
    """The closed weeks and months up to the cutoff, from the one `floor` is in; of every asset, or of those in `only`."""
    for tf, unit, length in (("1W", "week", "7 days"), ("1M", "month", "1 month")):
        n = conn.execute(DERIVE, {"tf": tf, "unit": unit, "len": length, "cutoff": cutoff or cutoff_env(), "floor": floor, "only": only}).rowcount
        say("derived", timeframe=tf, rows=n)


def crosscheck(conn) -> None:
    rows = conn.execute("SELECT c.asset_id, c.asset_key, v.venue_symbol, c.history_since FROM asset_catalog c JOIN asset_venue v USING (asset_key) "
                        "WHERE c.status = 'active' AND v.role = 'primary' AND v.used_from IS NULL ORDER BY c.asset_key LIMIT 5").fetchall()
    for aid, key, symbol, since in rows:
        for tf in ("1W", "1M"):
            own = {int(r[0].timestamp()): r[1:] for r in conn.execute(
                "SELECT bar_time, open, high, low, close, volume FROM asset_price WHERE asset_key = %s AND timeframe = %s", (key, tf))}
            theirs = {b[0]: b[1:] for b in fetch(symbol, tf, int(since.timestamp()))[0]}
            both = own.keys() & theirs.keys()
            bad = [ts(t) for t in both if any(abs(a / b - 1) > 1e-6 for a, b in zip(own[t], theirs[t]) if a and b)]
            say("crosscheck", asset=aid, timeframe=tf, own=len(own), source=len(theirs), compared=len(both), different=len(bad), first_bad=sorted(bad)[:3])


QUALITY = """
INSERT INTO asset_price_quality (asset_class, timeframe, day, assets_expected, assets_with_bars, bars, bars_expected, status, remark)
WITH f AS (SELECT c.asset_class, c.asset_key, (p.bar_time AT TIME ZONE 'UTC')::date AS first FROM asset_catalog c
           CROSS JOIN LATERAL (SELECT bar_time FROM asset_price WHERE asset_key = c.asset_key AND timeframe = %(tf)s ORDER BY bar_time LIMIT 1) p
           WHERE c.calendar = '24/7 UTC'),
b AS (SELECT asset_key, (bar_time AT TIME ZONE 'UTC')::date AS day, count(*) AS n FROM asset_price
      WHERE timeframe = %(tf)s AND bar_time >= %(floor)s::date::timestamp AT TIME ZONE 'UTC' GROUP BY 1, 2),
days AS (SELECT asset_class, d::date AS day FROM (SELECT asset_class, min(first) AS first FROM f GROUP BY 1) m
         CROSS JOIN LATERAL generate_series(greatest(m.first, %(floor)s::date)::timestamp, %(last)s::timestamp, '1 day') d),
x AS (SELECT days.asset_class, days.day, count(f.asset_key) AS expected, count(b.asset_key) AS present, coalesce(sum(b.n), 0) AS bars
      FROM days LEFT JOIN f ON f.asset_class = days.asset_class AND f.first <= days.day
      LEFT JOIN b ON b.asset_key = f.asset_key AND b.day = days.day GROUP BY 1, 2)
SELECT asset_class, %(tf)s, day, expected, present, bars, expected * %(per_day)s, CASE WHEN present = expected THEN 'COMPLETE' ELSE 'INCOMPLETE' END,
       CASE WHEN present < expected THEN (expected - present) || ' of ' || expected || ' assets have no candle on this day' END
FROM x
ON CONFLICT (asset_class, timeframe, day) DO UPDATE SET assets_expected = EXCLUDED.assets_expected, assets_with_bars = EXCLUDED.assets_with_bars,
  bars = EXCLUDED.bars, bars_expected = EXCLUDED.bars_expected, status = EXCLUDED.status, remark = EXCLUDED.remark, checked_at = statement_timestamp()"""


def quality(conn, cutoff: datetime | None = None, floor: datetime = BEGINNING) -> None:
    last = ((cutoff or cutoff_env()) - timedelta(days=1)).date()                    # full days only
    for tf in STEPS:
        conn.execute(QUALITY, {"tf": tf, "last": last, "floor": floor.date(), "per_day": 86400 // tv.SECONDS[tf]})
    for row in conn.execute("SELECT timeframe, status, count(*), min(day), max(day) FROM asset_price_quality WHERE day >= %s GROUP BY 1, 2 ORDER BY 1, 2",
                            (floor.date(),)):
        say("quality", timeframe=row[0], status=row[1], days=row[2], first=row[3], last=row[4])


CHECK_SERIES = """
SELECT asset_key, timeframe, count(*), min(bar_time), max(bar_time),
       count(*) FILTER (WHERE extract(epoch FROM bar_time)::bigint %% %(step)s <> 0),
       (extract(epoch FROM max(bar_time) - min(bar_time)) / %(step)s)::bigint + 1 - count(*),
       count(DISTINCT venue_key)
FROM asset_price WHERE timeframe = %(tf)s GROUP BY 1, 2"""
# full UTC days with all 24 hourly candles, against the stored daily candle of the same exchange
CHECK_DAY = """
WITH h AS (SELECT asset_key, venue_key, date_trunc('day', bar_time AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS day, max(high) AS high, min(low) AS low,
                  (array_agg(close ORDER BY bar_time DESC))[1] AS close, sum(volume) AS volume, count(*) AS n
           FROM asset_price WHERE timeframe = '1h' GROUP BY 1, 2, 3)
SELECT d.asset_key, count(*), count(*) FILTER (WHERE abs(h.close / d.close - 1) > 0.001 OR abs(h.high / d.high - 1) > 0.001
         OR abs(h.low / d.low - 1) > 0.001), count(*) FILTER (WHERE d.volume > 0 AND abs(h.volume / d.volume - 1) > 0.01)
FROM h JOIN asset_price d ON d.timeframe = '1D' AND d.asset_key = h.asset_key AND d.bar_time = h.day AND d.venue_key = h.venue_key
WHERE h.n = 24 GROUP BY 1"""


def report(conn) -> None:
    cutoff = datetime.fromisoformat(os.environ["LOADER_CUTOFF"].replace("Z", "+00:00"))
    series: dict = collections.defaultdict(dict)
    for tf in STEPS:
        for key, _, n, first, last, off, missing, venues in conn.execute(CHECK_SERIES, {"tf": tf, "step": tv.SECONDS[tf]}):
            series[key][tf] = {"n": n, "first": first.strftime("%Y-%m-%d"), "last": last.strftime("%m-%dT%H:%M"), "off_grid": off,
                               "missing": missing, "venues": venues, "stale_h": round((cutoff - last).total_seconds() / 3600 - tv.SECONDS[tf] / 3600, 1)}
    days = {k: (n, price, vol) for k, n, price, vol in conn.execute(CHECK_DAY)}
    rows = conn.execute("""
        SELECT c.asset_key, c.asset_id, p.venue, x.venue, x.stitch_status, x.stitch_gap_pct, p.first_daily_bar, x.first_daily_bar, s.price_usd,
               (SELECT close FROM asset_price a WHERE a.asset_key = c.asset_key AND a.timeframe = '5m' ORDER BY bar_time DESC LIMIT 1),
               (SELECT count(*) FROM (SELECT DISTINCT ON (venue_key, timeframe) status FROM asset_load_log l WHERE l.asset_key = c.asset_key
                                      ORDER BY venue_key, timeframe, finished_at DESC) z WHERE status = 'FAILED'),
               (SELECT sum(bars_invalid) FROM asset_load_log l WHERE l.asset_key = c.asset_key), c.history_since
        FROM asset_catalog c JOIN asset_venue p ON p.asset_key = c.asset_key AND p.role = 'primary'
        LEFT JOIN asset_venue x ON x.asset_key = c.asset_key AND x.role = 'prefix'
        LEFT JOIN crypto_cmc_snapshot s ON s.cmc_id = c.cmc_id WHERE c.status = 'active' ORDER BY c.asset_key""").fetchall()
    verdicts = collections.Counter()
    for key, aid, venue, prefix, stitch, gap, first_p, first_x, cmc, last, failed, invalid, since in rows:
        if key not in series and os.environ.get("LOADER_ONLY"):
            continue
        s, fail, note = series.get(key, {}), [], []
        for tf in STEPS:
            if tf not in s:
                fail.append(f"no {tf}")
                continue
            if s[tf]["off_grid"]:
                fail.append(f"{tf} off grid {s[tf]['off_grid']}")
            if s[tf]["stale_h"] > (24 if tf != "1D" else 48):
                fail.append(f"{tf} ends {s[tf]['stale_h']}h before the cutoff")
            if s[tf]["missing"]:
                note.append(f"{tf} {s[tf]['missing']} missing")
        want = first_x if prefix and stitch != "held" else first_p
        if "1D" in s and want and s["1D"]["first"] != want.strftime("%Y-%m-%d"):
            fail.append(f"1D starts {s['1D']['first']}, the source {want:%Y-%m-%d}")
        n, price, vol = days.get(key, (0, 0, 0))
        if price:
            note.append(f"1h vs 1D price differs on {price} of {n} days")
        if vol:
            note.append(f"1h vs 1D volume differs on {vol} of {n} days")
        off = abs(last / cmc - 1) * 100 if last and cmc else None
        if off is not None and off > 10:
            fail.append(f"last price {off:.1f}% from CMC")
        if failed:
            fail.append(f"{failed} series failed")
        if invalid:
            note.append(f"{invalid} unsound bars left out")
        if stitch in ("flagged", "held", "unchecked"):
            note.append(f"stitch {stitch} {gap}")
        verdict = "FAIL" if fail else "NOTE" if note else "PASS"
        verdicts[verdict] += 1
        say("asset", id=aid, v=verdict, venue=venue, prefix=prefix, fail=fail, note=note, cmc_pct=off and round(off, 2),
            n={t: x["n"] for t, x in s.items()}, first={t: x["first"] for t, x in s.items()})
    size = conn.execute("SELECT pg_database_size(current_database())").fetchone()[0]
    parts = conn.execute("SELECT c.relname, pg_total_relation_size(c.oid), c.reltuples::bigint FROM pg_class c JOIN pg_partition_tree('asset_price') p "
                         "ON p.relid = c.oid WHERE p.isleaf ORDER BY 1").fetchall()
    exact = dict(conn.execute("SELECT timeframe, count(*) FROM asset_price GROUP BY 1").fetchall())
    say("report_end", verdicts=verdicts, database_mb=round(size / 1e6), rows=exact, partitions={r[0]: round(r[1] / 1e6, 1) for r in parts})


def evict(conn, wait: int = 600) -> None:
    """UD562 A: the page cache this run filled, dropped (evict_file_cache, migration 004). Twice, 75 s apart: autovacuum starts within a
    minute after a load and reads the tables again. Never fails a run: the data is stored already."""
    end, done = time.monotonic() + wait, 0
    try:
        if not conn.execute("SELECT to_regprocedure('public.evict_file_cache()')").fetchone()[0]:
            return
        while True:
            r = conn.execute("SELECT public.evict_file_cache()").fetchone()[0]
            say("cache", **r)
            done += r["evicted"]
            if done == 2 or time.monotonic() > end:
                return
            time.sleep(75 if r["evicted"] else 30)
    except psycopg.Error as e:
        say("cache_failed", error=type(e).__name__)


def main() -> None:
    import archive
    import daily                                                # they read this module
    import derivatives
    import exact

    steps = [s for s in os.environ.get("LOADER_STEPS", "").split(",") if s]
    if not steps:
        say("idle", why="LOADER_STEPS is empty")
        return
    run_id = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
    url = os.environ["DATABASE_URL"]
    for attempt in range(10):                                   # private DNS needs a few seconds after a start
        try:
            conn = psycopg.connect(url, autocommit=True, connect_timeout=10)
            break
        except psycopg.OperationalError:
            if attempt == 9:
                raise SystemExit("the database cannot be reached") from None
            time.sleep(3)
    with conn:
        for attempt in range(60):                               # an upload starts beside the run it replaces, which ends within a minute
            if conn.execute("SELECT pg_try_advisory_lock(hashtext('asset-price-loader'))").fetchone()[0]:
                break
            assert attempt < 59, "another loader runs"
            time.sleep(3)
        for step in steps:
            t0 = time.monotonic()
            if step == "migrate":
                migrate(conn)
            elif step == "prepare":
                daily.prepare(conn)
            else:
                conn.execute("SET ROLE asset_loader")
                if step == "seed":
                    seed(conn, json.load(gzip.open(HERE / "manifest.json.gz")))
                elif step == "move":
                    move(conn, json.load(gzip.open(HERE / "manifest.json.gz")), run_id)
                elif step == "backfill":
                    backfill(url, conn, run_id)
                elif step == "archive":
                    archive.run(url, conn, run_id, cutoff_env())
                elif step == "exact":
                    exact.run(url, conn, run_id, cutoff_env())
                elif step == "derivatives":
                    derivatives.run(url, conn, run_id, cutoff_env())
                elif step == "derivatives_5m":
                    derivatives.run(url, conn, run_id, cutoff_env(), derivatives.SETS_5M)
                elif step == "derivatives_long":
                    derivatives.run(url, conn, run_id, cutoff_env(), derivatives.SETS_LONG)
                elif step == "daily":
                    daily.run(url, conn, run_id)
                else:
                    conn.execute("SET work_mem = '64MB'")
                    {"derive": derive, "crosscheck": crosscheck, "quality": quality, "report": report, "precision": precision}[step](conn)
                conn.execute("RESET ROLE")
            say("step_done", step=step, seconds=round(time.monotonic() - t0, 1))
        evict(conn)
    say("JOB_DONE")


if __name__ == "__main__":
    import loader                                               # one copy of the module, shared with daily.py

    loader.main()
