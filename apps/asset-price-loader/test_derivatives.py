"""EXEC-ASSET-DERIVATIVES: the perpetual contracts and the spot taker buy from Binance's archive. `Archive` plays the archive: its lists and
its zipped files by address, in the forms the real ones have (read on 2026-12-26)."""
import io
import json
import os
import urllib.parse
import zipfile
from datetime import datetime, timezone

import psycopg
import pytest

import archive
import derivatives
import loader

DAY, HOUR, UTC = 86400, 3600, timezone.utc
at = lambda s: int(datetime.fromisoformat(s).replace(tzinfo=UTC).timestamp())   # noqa: E731
START, CUTOFF = at("2025-01-30"), at("2025-03-04")
PG = os.environ.get("TEST_DATABASE_URL")
needs_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL is not set")
CONTRACTS = {c["asset_id"]: c for c in json.load(open(os.path.join(os.path.dirname(derivatives.__file__), "derivatives.json"), encoding="utf-8"))["contracts"]}


def hour(t, price=1.0, volume=10.0, buy=6.0):
    """open, high, low, close, volume, value, trades, taker buy, its value"""
    return (price, price * 1.1, price * 0.9, price, volume, volume * price, 7, buy, buy * price)


def series(a, b, price=1.0, **k):
    return {t: hour(t, price, **k) for t in range(a, b, HOUR)}


class Archive:
    """Folders of files. Candles: monthly files up to the last full month, daily ones for every day."""

    def __init__(self):
        self.files, self.asked = {}, []

    def put(self, key, text):
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w") as z:
            z.writestr("x.csv", text)
        self.files[key] = out.getvalue()

    def candles(self, market, symbol, rows, monthly_until="2025-03", lost=()):
        by = {}
        micro = market == derivatives.SPOT
        for t, b in rows.items():
            d = datetime.fromtimestamp(t, UTC).strftime("%Y-%m-%d")
            for period, kind in ((d[:7], "monthly"), (d, "daily")):
                if kind == "daily" or (period < monthly_until and d not in lost):
                    n = t * (10 ** 6 if micro else 1000)
                    by.setdefault((kind, period), []).append(",".join(map(str, (n, *b[:5], n + 1, b[5], b[6], b[7], b[8], 0))))
        head = "" if micro else "open_time,open,high,low,close,volume,close_time,quote_volume,count,taker_buy_volume,taker_buy_quote_volume,ignore\n"
        for (kind, period), x in by.items():
            self.put(f"{market}/{kind}/klines/{symbol}/1h/{symbol}-1h-{period}.zip", head + "\n".join(x))

    def metrics(self, symbol, a, b, reading):
        """5-minute rows, out of order and the first one twice; `reading(t)` gives the text of the six figures"""
        for d in range(a, b, DAY):
            rows = [f"{datetime.fromtimestamp(t, UTC):%Y-%m-%d %H:%M:%S},{symbol},{reading(t)}" for t in range(d, d + DAY, 300)]
            name = f"{datetime.fromtimestamp(d, UTC):%Y-%m-%d}"
            self.put(f"{derivatives.FUTURES}/daily/metrics/{symbol}/{symbol}-metrics-{name}.zip", "create_time,symbol,sum_open_interest,sum_open_interest_value,"
                     "count_toptrader_long_short_ratio,sum_toptrader_long_short_ratio,count_long_short_ratio,sum_taker_long_short_vol_ratio\n"
                     + "\n".join([*rows[::-1], rows[0]]))

    def funding(self, symbol, month, rows):
        self.put(f"{derivatives.FUTURES}/monthly/fundingRate/{symbol}/{symbol}-fundingRate-{month}.zip",
                 "calc_time,funding_interval_hours,last_funding_rate\n" + "\n".join(f"{ms},{h},{r}" for ms, h, r in rows))

    def __call__(self, url):
        if url.startswith(derivatives.LIST):
            q = dict(urllib.parse.parse_qsl(url.split("?")[1]))
            keys = sorted(k for k in self.files if k.startswith(q["prefix"]) and k > q.get("marker", ""))
            more = len(keys) > 20                               # short pages, so every list is read in parts
            return (f"<IsTruncated>{str(more).lower()}</IsTruncated>" + "".join(f"<Key>{k}</Key><Key>{k}.CHECKSUM</Key>" for k in keys[:20])).encode()
        key = urllib.parse.unquote(url.removeprefix(derivatives.FILES + "/"))
        self.asked.append(key)
        return self.files.get(key)


def oi(t):
    """open interest = the hour of its time, so a wrong hour is seen"""
    n = (t - START) // HOUR + 1000
    return f"{n}.0,{n * 2}.0,1.5,1.25,0.8,1.1"


def database(asset="X", pair="BINANCE:XUSDT", closes=1.0, start=START, stored=None):
    conn = psycopg.connect(PG, autocommit=True)
    conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
    loader.migrate(conn)
    conn.execute("INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, status) VALUES (%s,'CRYPTO',%s,%s,'24/7 UTC','active')", (f"CRYPTO:{asset}", asset, asset))
    conn.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) VALUES (1,%s,%s,'USDT','primary')", (pair.split(":")[0], pair))
    with conn.cursor() as cur:
        insert = "INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) VALUES (to_timestamp(%s),%s,%s,%s,%s,%s,1,1,%s)"
        cur.executemany(insert, [(t, *hour(t, closes)[:5], "1D") for t in range(start, CUTOFF, DAY)])
        cur.executemany(insert, [(t, *b[:5], "1h") for t, b in (stored or {}).items()] or [(START, *hour(0)[:5], "1h")])
    return conn


def run(monkeypatch, conn, source, contract="XUSDT", multiplier=1, asset="CRYPTO:X", cutoff=CUTOFF):
    said = []
    monkeypatch.setattr(archive, "get", source)
    monkeypatch.setattr(loader, "say", lambda event, **f: said.append((event, f)))
    monkeypatch.setattr(derivatives.json, "load", lambda f: {"contracts": [{"asset_id": asset, "contract": contract, "multiplier": multiplier}]})
    monkeypatch.setenv("LOADER_WORKERS", "1")
    derivatives.run(PG, conn, "r", datetime.fromtimestamp(cutoff, UTC))
    return {f["set"]: f for e, f in said if e == "derivatives"}, dict(said)


def rows(conn, columns="*", table="asset_derivative_1h"):
    return {r[0]: r[1:] for r in conn.execute(f"SELECT extract(epoch FROM bar_time)::bigint, {columns} FROM {table}")}


def full(monthly_until="2025-03", lost=()):
    a = Archive()
    a.candles(derivatives.FUTURES, "XUSDT", series(START, CUTOFF + 5 * HOUR), monthly_until, lost)
    a.metrics("XUSDT", START, CUTOFF + DAY, oi)
    return a


@needs_pg
def test_open_interest_is_the_reading_at_the_close_of_the_hour(monkeypatch):
    with database() as conn:
        run(monkeypatch, conn, full())
        got = rows(conn, "open_interest, open_interest_usdt, global_account_ratio, top_account_ratio, top_position_ratio")
        assert sorted(got) == list(range(START, CUTOFF, HOUR))           # nothing after the cutoff, the running hours of its day left out
        assert all(r[0] == (t + HOUR - START) // HOUR + 1000 and r[1] == 2 * r[0] and r[2:] == (0.8, 1.5, 1.25) for t, r in got.items())


@needs_pg
def test_days_a_monthly_file_lacks_come_from_the_daily_files(monkeypatch):
    source = full(lost=("2025-02-26", "2025-02-27", "2025-02-28"))
    with database() as conn:
        run(monkeypatch, conn, source)
        assert sorted(rows(conn)) == list(range(START, CUTOFF, HOUR))
        daily = {k[-14:-4] for k in source.asked if "/daily/klines/" in k}
        assert daily == {"2025-02-26", "2025-02-27", "2025-02-28", "2025-03-01", "2025-03-02", "2025-03-03"}


@needs_pg
def test_an_empty_reading_stays_empty(monkeypatch):
    """blank, quoted blank and zero, as the files of 2022 have; a missing file of a day too"""
    source = full()
    source.metrics("XUSDT", at("2025-02-05"), at("2025-02-06"), lambda t: '5.0,10.0,"","",0.8,')
    source.metrics("XUSDT", at("2025-02-06"), at("2025-02-07"), lambda t: "0,0,,0.000,0.8,1")
    del source.files[f"{derivatives.FUTURES}/daily/metrics/XUSDT/XUSDT-metrics-2025-02-10.zip"]
    with database() as conn:
        run(monkeypatch, conn, source)
        got = rows(conn, "open_interest, open_interest_usdt, global_account_ratio, top_account_ratio, top_position_ratio")
        short = "SELECT global_short_pct, top_account_short_pct, top_position_short_pct FROM asset_derivative_view WHERE bar_time = to_timestamp(%s)"
        assert conn.execute(short, (START,)).fetchone() == pytest.approx((100 / 1.8, 40.0, 100 / 2.25))
        assert conn.execute(short, (at("2025-02-05"),)).fetchone()[1:] == (None, None)
        assert got[at("2025-02-05")] == (5.0, 10.0, 0.8, None, None) and got[at("2025-02-06")] == (None, None, 0.8, None, None)
        assert got[at("2025-02-10") - HOUR] == (None,) * 5 == got[at("2025-02-10") + 5 * HOUR] and got[at("2025-02-11") - HOUR][0]
        q = conn.execute("SELECT hours_expected, hours, open_interest_hours, top_trader_hours, status, remark FROM asset_derivative_quality WHERE month = '2025-02-01'").fetchone()
        assert q == (672, 672, 672 - 48, 672 - 72, "INCOMPLETE", "48 hours without open interest; 24 hours without the global ratio; 72 hours without the top trader ratios")


@needs_pg
def test_a_contract_of_a_thousand_coins_is_stored_per_coin(monkeypatch):
    source = Archive()
    source.candles(derivatives.FUTURES, "1000XUSDT", series(START, CUTOFF, 1.0))
    source.metrics("1000XUSDT", START, CUTOFF + DAY, oi)
    with database(closes=0.001) as conn:
        run(monkeypatch, conn, source, "1000XUSDT", 1000)
        r = rows(conn, "close, volume, volume_usdt, taker_buy_volume, taker_buy_usdt, trades, open_interest, open_interest_usdt")[START]
        assert r == (0.001, 10000.0, 10.0, 6000.0, 6.0, 7, 1001000.0, 2002.0)


@needs_pg
def test_the_history_of_another_coin_is_cut_and_a_long_stop_of_the_same_coin_is_not(monkeypatch):
    quiet = {t: hour(t, 1.0, 0.0, 0.0) for t in range(at("2025-02-05"), at("2025-02-15"), HOUR)}
    rest = series(at("2025-02-15"), CUTOFF)
    for old, first in ((8.0, at("2025-02-15")), (1.5, START)):
        source = Archive()
        source.candles(derivatives.FUTURES, "XUSDT", series(START, at("2025-02-05"), old) | quiet | rest)
        source.funding("XUSDT", "2025-02", [((at("2025-02-01") + i * 8 * HOUR) * 1000 + 3, 8, 0.0001) for i in range(84)])
        with database(start=at("2025-02-15")) as conn:
            run(monkeypatch, conn, source)
            got = rows(conn)
            assert min(got) == first and not set(quiet) & set(got)
            assert conn.execute("SELECT extract(epoch FROM history_since)::bigint, status FROM asset_derivative_contract").fetchone() == (first, "active")
            assert conn.execute("SELECT min(extract(epoch FROM funding_time)::bigint) FROM asset_funding_rate").fetchone()[0] == max(first, at("2025-02-01"))


@needs_pg
@pytest.mark.parametrize("closes, start", [(100.0, START), (1.0, at("2025-03-04"))])
def test_a_contract_that_is_not_this_coin_is_held(monkeypatch, closes, start):
    """another price on every day, and no day to compare with"""
    source = full()
    source.funding("XUSDT", "2025-02", [(at("2025-02-01") * 1000, 8, 0.0001)])
    with database(closes=closes, start=start) as conn:
        said, _ = run(monkeypatch, conn, source)
        assert said["FUTURES_1H"]["status"] == "HELD" and "FUNDING" not in said and not rows(conn)
        assert conn.execute("SELECT status, status_reason IS NOT NULL FROM asset_derivative_contract").fetchone() == ("held", True)


@needs_pg
def test_a_settlement_has_its_own_minute_and_interval(monkeypatch):
    source, t = full(), at("2025-02-01")
    source.funding("XUSDT", "2025-02", [(t * 1000 + 3, 8, 0.0001), ((t + 8 * HOUR) * 1000 - 4, 8, -0.0002), ((t + 12 * HOUR) * 1000, 4, 0.0003)])
    with database() as conn:
        run(monkeypatch, conn, source)
        assert conn.execute("SELECT extract(epoch FROM funding_time)::bigint, rate, interval_hours FROM asset_funding_rate ORDER BY 1").fetchall() == [
            (t, 0.0001, 8), (t + 8 * HOUR, -0.0002, 8), (t + 12 * HOUR, 0.0003, 4)]


@needs_pg
def test_spot_taker_is_stored_in_the_unit_of_the_stored_candle(monkeypatch):
    """1000 old coins became 1 in the middle of a day; an hour asset_price lacks is left out"""
    change = at("2025-02-10") + 14 * HOUR
    raw = series(START, change, 1.0) | series(change, CUTOFF, 0.001, volume=10000.0, buy=2000.0)
    source = full()
    source.candles(derivatives.SPOT, "XUSDT", raw)
    stored = {t: hour(t, 0.001, 10000.0) for t in raw if t != START + HOUR}
    with database(stored=stored) as conn:
        said, _ = run(monkeypatch, conn, source)
        got = rows(conn, "volume, taker_buy_volume, volume_usdt, taker_buy_usdt", "asset_taker_1h")
        assert got.keys() == stored.keys() and said["SPOT_TAKER_1H"]["hours_scaled"] == (change - START) // HOUR - 1
        assert got[START] == (10000.0, 6000.0, 10.0, 6.0) and got[change] == (10000.0, 2000.0, 10.0, 2.0)


@needs_pg
def test_a_spot_pair_that_is_not_the_stored_one_is_held(monkeypatch):
    source = full()
    source.candles(derivatives.SPOT, "XUSDT", series(START, CUTOFF, 1.05))
    with database(stored=series(START, CUTOFF)) as conn:
        said, _ = run(monkeypatch, conn, source)
        assert said["SPOT_TAKER_1H"]["status"] == "HELD" and not rows(conn, table="asset_taker_1h")


@needs_pg
def test_a_pair_the_archive_names_in_its_own_script(monkeypatch):
    source = full()
    source.candles(derivatives.SPOT, "币安人生USDT", series(START, CUTOFF))
    with database(pair="BINANCE:BIANRENSHENGUSDT", stored=series(START, CUTOFF)) as conn:
        assert run(monkeypatch, conn, source)[0]["SPOT_TAKER_1H"]["rows"] == (CUTOFF - START) // HOUR


@needs_pg
def test_cvd_is_the_running_sum_and_each_market_has_its_own(monkeypatch):
    source = full()
    source.candles(derivatives.SPOT, "XUSDT", series(START, CUTOFF, buy=1.0))
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        n = (CUTOFF - START) // HOUR
        assert conn.execute("SELECT market, count(*), max(abs(cvd)), sum(delta) FROM asset_cvd_view WHERE asset_id = 'CRYPTO:X' GROUP BY 1 ORDER BY 1").fetchall() == [
            ("FUTURES", n, 2.0 * n, 2.0 * n), ("SPOT", n, 8.0 * n, -8.0 * n)]
        assert conn.execute("SELECT taker_sell_volume, taker_sell_usdt FROM asset_derivative_view LIMIT 1").fetchone() == (4.0, 4.0)


@needs_pg
def test_a_second_run_reads_nothing_and_a_later_one_never_shortens(monkeypatch):
    source = full()
    source.candles(derivatives.SPOT, "XUSDT", series(START, CUTOFF))
    source.funding("XUSDT", "2025-02", [(at("2025-02-01") * 1000, 8, 0.0001)])
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        before, source.asked = rows(conn), []
        assert run(monkeypatch, conn, source)[1]["derivatives_start"]["assets"] == 0 and not source.asked
        short = Archive()
        short.candles(derivatives.FUTURES, "XUSDT", series(at("2025-02-20"), CUTOFF))
        said, _ = run(monkeypatch, conn, short, cutoff=CUTOFF + HOUR)
        assert said["FUTURES_1H"]["status"] == "HELD" and rows(conn) == before
        assert conn.execute("SELECT status FROM asset_derivative_contract").fetchone()[0] == "active"


@needs_pg
def test_a_reload_keeps_the_live_hours_after_the_archive(monkeypatch):
    """the hours apps/asset-derivative-feed wrote: replaced where the archive reaches now, kept after it, and no reason to hold"""
    source = full()
    source.funding("XUSDT", "2025-02", [((at("2025-02-01") + i * 8 * HOUR) * 1000, 8, 0.0001) for i in range(84)])
    with database() as conn:
        run(monkeypatch, conn, source)
        live = "INSERT INTO asset_derivative_1h (bar_time, open, high, low, close, volume, contract_key) SELECT t, 1, 1, 1, 1, 5, 1 FROM generate_series(%s::timestamptz, %s, '1 hour') t"
        conn.execute(live, (datetime.fromtimestamp(CUTOFF, UTC), datetime.fromtimestamp(CUTOFF + 9 * HOUR, UTC)))
        conn.execute("INSERT INTO asset_funding_rate VALUES ('2025-03-03 00:00+00', 0.5, now(), 1, 8)")
        said, _ = run(monkeypatch, conn, source, cutoff=CUTOFF + 5 * HOUR)
        assert said["FUTURES_1H"]["status"] == said["FUNDING"]["status"] == "SUCCESS"
        got = rows(conn, "volume, taker_buy_volume")
        assert got[CUTOFF + 4 * HOUR] == (10.0, 6.0) and got[CUTOFF + 5 * HOUR] == (5.0, None) == got[CUTOFF + 9 * HOUR]
        assert conn.execute("SELECT count(*), max(rate) FROM asset_funding_rate").fetchone() == (85, 0.5)


@needs_pg
def test_a_file_that_cannot_be_read_fails_its_series_only(monkeypatch):
    source = full()
    source.candles(derivatives.SPOT, "XUSDT", series(START, CUTOFF))
    source.files[f"{derivatives.FUTURES}/daily/metrics/XUSDT/XUSDT-metrics-2025-02-03.zip"] = b"not a zip"
    with database(stored=series(START, CUTOFF)) as conn:
        said, _ = run(monkeypatch, conn, source)
        assert said["FUTURES_1H"]["status"] == "FAILED" and said["SPOT_TAKER_1H"]["status"] == "SUCCESS" and not rows(conn)


@needs_pg
def test_a_dropped_coin_takes_its_derivatives_along_and_a_moved_one_keeps_its_contract(monkeypatch):
    source = full()
    source.candles(derivatives.SPOT, "XUSDT", series(START, CUTOFF))
    for gone, left in ((loader.clear, (CUTOFF - START) // HOUR), (loader.drop, 0)):
        with database(stored=series(START, CUTOFF)) as conn:
            run(monkeypatch, conn, source)
            gone(conn, 1)
            assert len(rows(conn)) == left and not rows(conn, table="asset_taker_1h")


def test_the_contracts_are_one_per_asset_and_their_multiplier_is_in_their_name():
    raw = json.load(open(os.path.join(os.path.dirname(derivatives.__file__), "derivatives.json"), encoding="utf-8"))["contracts"]
    assert len(raw) == len(CONTRACTS) == len({c["contract"] for c in raw}) == 322
    for c in raw:
        name = {10 ** 6: ("1M", "1000000"), 1000: ("1000",), 1: ("",)}[c["multiplier"]]
        assert c["contract"].startswith(name) and c["contract"].endswith("USDT")
        assert c["multiplier"] > 1 or not c["contract"].startswith(("1000", "1M"))
