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

    def candles(self, market, symbol, rows, monthly_until="2025-03", lost=(), timeframe="1h"):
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
            self.put(f"{market}/{kind}/klines/{symbol}/{timeframe}/{symbol}-{timeframe}-{period}.zip", head + "\n".join(x))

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


def run(monkeypatch, conn, source, contract="XUSDT", multiplier=1, asset="CRYPTO:X", cutoff=CUTOFF, sets=derivatives.SETS):
    said = []
    monkeypatch.setattr(archive, "get", source)
    monkeypatch.setattr(loader, "say", lambda event, **f: said.append((event, f)))
    monkeypatch.setattr(derivatives.json, "load", lambda f: {"contracts": [{"asset_id": asset, "contract": contract, "multiplier": multiplier}]})
    monkeypatch.setenv("LOADER_WORKERS", "1")
    derivatives.run(PG, conn, "r", datetime.fromtimestamp(cutoff, UTC), sets)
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


# ---- per 5 minutes ----

FIVE = 300


def five(a, b, price=1.0, unit=1):
    """twelve candles whose sum is `hour`"""
    return {t: (price, price * 1.1, price * 0.9, price, 10.0 * unit / 12, 10.0 * unit * price / 12, 7, 6.0 * unit / 12, 6.0 * unit * price / 12) for t in range(a, b, FIVE)}


def witness(monkeypatch, spans=()):
    """the busiest contract's liquidations: when the source wrote none down at all"""
    monkeypatch.setattr(derivatives, "dark", lambda: tuple(spans))


@pytest.fixture
def tradingview(monkeypatch):
    series = {"_FR": [(CUTOFF - DAY, 0, 0, 0, 0.0001, 0), (CUTOFF - HOUR, 0, 0, 0, 0.0002, 0)], "_LQSELL": [(CUTOFF - DAY, 1, 1, 1, 1, 5.0)], "_LQBUY": [(CUTOFF - 2 * HOUR, 1, 1, 1, 1, 3.0)]}
    asked = []

    witness(monkeypatch)

    def fetch(symbol, timeframe, **k):
        asked.append((symbol, timeframe))
        if series.get(symbol.split(".P")[1]) is None:
            raise derivatives.tv.SymbolError(symbol)
        return series[symbol.split(".P")[1]], "x"
    monkeypatch.setattr(derivatives.tv, "fetch_bars", fetch)
    series["asked"] = asked
    return series


def loaded(source, monkeypatch, multiplier=1, price=1.0):
    """hours first, as the live database has them, then their 5 minutes"""
    source.candles(derivatives.FUTURES, "XUSDT", five(START, CUTOFF + 5 * HOUR, price), timeframe="5m")
    source.candles(derivatives.SPOT, "XUSDT", series(START, CUTOFF))
    source.candles(derivatives.SPOT, "XUSDT", five(START, CUTOFF), timeframe="5m")
    return source


@needs_pg
def test_five_minutes_carry_their_own_readings_and_what_only_tradingview_has(monkeypatch, tradingview):
    source = loaded(full(), monkeypatch)
    source.metrics("XUSDT", START, CUTOFF + DAY, lambda t: f"{t // FIVE}.0,2.0,1.5,1.25,0.8,1.1")
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        said, _ = run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        assert said["FUTURES_5M"]["status"] == said["SPOT_TAKER_5M"]["status"] == "SUCCESS" and "hours_off" not in said["FUTURES_5M"]
        got = rows(conn, "open_interest, top_account_ratio, funding_rate, liquidated_long_volume, liquidated_short_volume, liquidated_long_usdt", "asset_derivative_5m")
        assert sorted(got) == list(range(START, CUTOFF, FIVE)) == sorted(rows(conn, "volume", "asset_taker_5m"))
        assert all(r[:2] == (t // FIVE + 1, 1.5) for t, r in got.items())                        # the reading at the candle's close
        begin = CUTOFF - 2 * HOUR                                                                # both sides are known from here on
        assert got[begin - FIVE][2:] == (0.0001, None, None, None) and got[begin][2:] == (0.0001, 0.0, 3.0, None) and got[CUTOFF - FIVE][2:] == (0.0002, 0.0, 0.0, None)
        assert got[CUTOFF - DAY - FIVE][2] is None and len(rows(conn)) == (CUTOFF - START) // HOUR
        assert run(monkeypatch, conn, source, sets=derivatives.SETS_5M)[0] == {}                 # up to the cutoff already


@needs_pg
def test_a_reload_keeps_what_was_recorded_live_and_the_candles_after_the_archive(monkeypatch, tradingview):
    source = loaded(full(), monkeypatch)
    source.candles(derivatives.FUTURES, "XUSDT", series(START, CUTOFF + DAY))
    source.candles(derivatives.FUTURES, "XUSDT", five(START, CUTOFF + DAY), timeframe="5m")
    with database() as conn:
        run(monkeypatch, conn, source)
        run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        conn.execute("INSERT INTO asset_derivative_5m (bar_time, open, high, low, close, volume, contract_key, funding_rate, liquidated_long_volume, liquidated_short_volume, liquidated_long_usdt, liquidated_short_usdt) "
                     "SELECT to_timestamp(t), 1, 1, 1, 1, 9, 1, 0.5, 8, 0, 80, 0 FROM unnest(%s::bigint[]) t", ([CUTOFF, CUTOFF + DAY],))
        run(monkeypatch, conn, source, cutoff=CUTOFF + DAY)
        said, _ = run(monkeypatch, conn, source, cutoff=CUTOFF + DAY, sets=derivatives.SETS_5M)
        got = rows(conn, "trades, funding_rate, liquidated_long_volume, liquidated_long_usdt", "asset_derivative_5m")
        assert said["FUTURES_5M"]["status"] == "SUCCESS" and got[CUTOFF] == (7, 0.5, 8.0, 80.0) and got[CUTOFF + DAY] == (None, 0.5, 8.0, 80.0)


@needs_pg
def test_five_minutes_that_do_not_add_up_to_the_stored_hours_are_held(monkeypatch, tradingview):
    """and a series without hours, or with fewer rows than stored, changes nothing either"""
    source = loaded(full(), monkeypatch)
    source.candles(derivatives.FUTURES, "XUSDT", five(START, CUTOFF, unit=1.01), timeframe="5m")
    with database() as conn:
        assert run(monkeypatch, conn, source, sets=derivatives.SETS_5M)[0] == {}                 # no hours yet: the contract is not active
        run(monkeypatch, conn, source)
        said, _ = run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        assert said["FUTURES_5M"]["status"] == "HELD" and "do not add up" in said["FUTURES_5M"]["error"] and not rows(conn, "close", "asset_derivative_5m")


@needs_pg
def test_a_contract_of_a_thousand_and_a_spot_pair_that_changed_its_unit(monkeypatch, tradingview):
    """per one coin on both sides; the spot hours stored in today's unit are a thousand times the file's"""
    source = full()
    source.candles(derivatives.FUTURES, "XUSDT", five(START, CUTOFF), timeframe="5m")
    old = {t: hour(t, 1000.0, volume=0.01, buy=0.006) for t in range(START, CUTOFF, HOUR)}
    source.candles(derivatives.SPOT, "XUSDT", old)
    source.candles(derivatives.SPOT, "XUSDT", five(START, CUTOFF, 1000.0, unit=0.001), timeframe="5m")
    with database(closes=0.001, stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source, multiplier=1000)
        said, _ = run(monkeypatch, conn, source, multiplier=1000, sets=derivatives.SETS_5M)
        assert {x["status"] for x in said.values()} == {"SUCCESS"}
        assert rows(conn, "close, volume, open_interest", "asset_derivative_5m")[START] == (0.001, pytest.approx(10000 / 12), 1000000.0)
        assert rows(conn, "volume, volume_usdt", "asset_taker_5m")[START] == pytest.approx((10 / 12, 10 / 12))


@needs_pg
def test_a_series_tradingview_does_not_have_leaves_its_column_empty(monkeypatch, tradingview):
    tradingview["_FR"] = tradingview["_LQBUY"] = None
    with database() as conn:
        source = loaded(full(), monkeypatch)
        run(monkeypatch, conn, source)
        said, _ = run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        assert said["FUTURES_5M"]["status"] == "SUCCESS" and set(rows(conn, "funding_rate, liquidated_long_volume", "asset_derivative_5m").values()) == {(None, None)}


@needs_pg
def test_a_monthly_file_that_lacks_volume_gives_way_to_the_daily_one(monkeypatch, tradingview):
    """as RAYUSDT's of December 2021; a series whose daily files are wrong too is held whole, the good months before it included"""
    bad = {t: b for t, b in five(at("2025-02-10"), at("2025-02-12"), unit=0.9).items()}
    source = loaded(full(), monkeypatch)
    good = dict(source.files)
    source.candles(derivatives.SPOT, "XUSDT", five(START, CUTOFF) | bad, timeframe="5m")
    monthly = {k: v for k, v in source.files.items() if "/monthly/" in k}
    everything_bad = dict(source.files)
    for files, status in ((good | monthly, "SUCCESS"), (everything_bad, "HELD")):
        source.files = files
        with database(stored=series(START, CUTOFF)) as conn:
            run(monkeypatch, conn, source)
            said, _ = run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
            got = rows(conn, "volume", "asset_taker_5m")
            assert said["SPOT_TAKER_5M"]["status"] == status and len(got) == ((CUTOFF - START) // FIVE if status == "SUCCESS" else 0)
            assert status == "HELD" or said["SPOT_TAKER_5M"]["days_from_daily_files"] == 2 and set(got.values()) == {(10.0 / 12,)}


@needs_pg
def test_an_hour_stored_short_gives_way_to_two_daily_files_that_agree(monkeypatch, tradingview):
    """as CVXUSDT's of 25 December 2021: the monthly 1h file, and so the stored hour, has a thousandth of the volume"""
    short, stored = at("2025-02-10") + 5 * HOUR, series(START, CUTOFF)
    source = loaded(full(), monkeypatch)
    daily = {k: v for k, v in source.files.items() if "/daily/" in k}
    source.candles(derivatives.SPOT, "XUSDT", stored | {short: hour(short, volume=0.01, buy=0.006)})
    source.files |= daily
    with database(stored=stored) as conn:
        run(monkeypatch, conn, source)
        assert rows(conn, "volume", "asset_taker_1h")[short] == (0.01,)
        said, _ = run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        assert said["SPOT_TAKER_5M"]["status"] == "SUCCESS" and said["SPOT_TAKER_5M"]["hours_the_stored_one_is_short"] == 1
        assert rows(conn, "volume", "asset_taker_5m") == {t: (10.0 / 12,) for t in range(START, CUTOFF, FIVE)}


@needs_pg
def test_an_hour_the_source_itself_writes_two_ways_keeps_its_five_minutes(monkeypatch, tradingview):
    """as every contract's of 29 January 2025: no hole, and the count says how many"""
    odd = at("2025-02-10") + 5 * HOUR
    source = loaded(full(), monkeypatch)
    source.candles(derivatives.FUTURES, "XUSDT", five(START, CUTOFF) | five(odd, odd + HOUR, unit=0.8), timeframe="5m")
    with database() as conn:
        run(monkeypatch, conn, source)
        said, _ = run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        got = rows(conn, "volume", "asset_derivative_5m")
        assert said["FUTURES_5M"]["status"] == "SUCCESS" and said["FUTURES_5M"]["hours_off"] == 1 and len(got) == (CUTOFF - START) // FIVE and got[odd] == (pytest.approx(8.0 / 12),)
        assert rows(conn, "volume")[odd] == (10.0,)


# ---- the longer candles before the 5 minutes (ERRORS M1497) ----

def longer(step, rate_from, liquid_from, begin, off=0.0):
    """TradingView's candles of one length from `begin` to the cutoff: what the 5 minutes of `tradingview` below sum to where they are, else the candle's own figures"""
    fr = [(t, 0, 0, 0, 0.0003 if t + step <= rate_from else 0.0001 if t + step <= CUTOFF - HOUR else 0.0002, 0) for t in range(begin, CUTOFF, step)]
    side = lambda x: [(t, 1, 1, 1, 1, x * step / FIVE + (off if t >= liquid_from else 0)) for t in range(begin, CUTOFF, step)]
    return {"_FR": fr, "_LQSELL": side(2.0), "_LQBUY": side(1.0)}


@pytest.fixture
def longest(monkeypatch):
    """5 minutes: the rate from a day before the cutoff, the liquidations from 90 minutes later. Every longer length reaches further back."""
    rate_from, liquid_from = CUTOFF - DAY, CUTOFF - DAY + 5400
    witness(monkeypatch)
    state = {"off": 0.0, "begin": {"15m": CUTOFF - 3 * DAY, "30m": CUTOFF - 4 * DAY, "1h": CUTOFF - 5 * DAY, "4h": CUTOFF - 6 * DAY, "1D": CUTOFF - 8 * DAY}, "gone": ()}

    def fetch(symbol, timeframe, **k):
        series = symbol.split(".P")[1]
        if series in state["gone"]:
            raise derivatives.tv.SymbolError(symbol)
        if timeframe == "5m":
            each = lambda x: [(t, 1, 1, 1, 1, x) for t in range(liquid_from, CUTOFF, FIVE)]
            return {"_FR": [(rate_from, 0, 0, 0, 0.0001, 0), (CUTOFF - HOUR, 0, 0, 0, 0.0002, 0)], "_LQSELL": each(2.0), "_LQBUY": each(1.0)}[series], "x"
        return longer(derivatives.LONGER[timeframe], rate_from, liquid_from, state["begin"][timeframe], state["off"])[series], "x"
    monkeypatch.setattr(derivatives.tv, "fetch_bars", fetch)
    return state


@needs_pg
def test_the_longer_candles_end_where_the_five_minutes_begin(monkeypatch, longest):
    source = loaded(full(), monkeypatch)
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        assert run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)[0]["LONG_CANDLES"]["status"] == "HELD"            # no 5 minutes yet
        assert conn.execute("SELECT count(*) FROM asset_derivative_long").fetchone()[0] == 0
        conn.execute("DELETE FROM asset_derivative_log WHERE dataset = 'LONG_CANDLES'")
        run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        said = run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)[0]["LONG_CANDLES"]
        assert said["status"] == "SUCCESS" and said["compared"] > 100 and not said.get("differ"), said
        got = {(tf, int(t.timestamp())): r for tf, t, *r in conn.execute("SELECT timeframe, bar_time, funding_rate, liquidated_long_volume, liquidated_short_volume FROM asset_derivative_long")}
        for tf, step in derivatives.LONGER.items():
            mine = sorted(t for x, t in got if x == tf)
            begin, liquid = longest["begin"][tf], CUTOFF - DAY + 5400
            assert mine == list(range(begin, liquid, step)), tf                                  # the candle the liquidations begin in is there whole
            assert got[tf, begin] == [0.0003, 2.0 * step / FIVE, step / FIVE]
            assert all((r[0] is None) == (t >= CUTOFF - DAY) for (x, t), r in got.items() if x == tf)      # the rate has 5 minutes from a day before on
        # a later run, the source's reach moved on: what is stored stays
        longest["begin"] = {tf: CUTOFF - 2 * DAY for tf in derivatives.LONGER}
        conn.execute("DELETE FROM asset_derivative_log WHERE dataset = 'LONG_CANDLES'")
        assert run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)[0]["LONG_CANDLES"]["status"] == "SUCCESS"
        assert conn.execute("SELECT count(*) FROM asset_derivative_long").fetchone()[0] == len(got)


@needs_pg
def test_longer_candles_that_are_not_their_five_minutes_are_held(monkeypatch, longest):
    source = loaded(full(), monkeypatch)
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        longest["off"] = 0.5
        said = run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)[0]["LONG_CANDLES"]
        assert said["status"] == "HELD" and "not those of their 5 minutes" in said["error"] and conn.execute("SELECT count(*) FROM asset_derivative_long").fetchone()[0] == 0


@needs_pg
def test_a_coin_without_liquidations_there_still_gets_its_rate(monkeypatch, longest):
    source = loaded(full(), monkeypatch)
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        longest["gone"] = ("_LQBUY",)
        said = run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)[0]["LONG_CANDLES"]
        assert said["status"] == "SUCCESS" and conn.execute("SELECT count(*) FILTER (WHERE liquidated_long_volume IS NULL) = count(*) AND max(bar_time) < to_timestamp(%s) FROM asset_derivative_long",
                                                            (CUTOFF - DAY,)).fetchone()[0]


def test_a_time_the_source_wrote_nothing_down_is_dark_and_a_quiet_hour_is_not(monkeypatch):
    """28 June to 1 July 2025: no liquidation of any contract at TradingView (ERRORS M1525)"""
    H, now = derivatives.HOUR, 1000 * derivatives.HOUR
    assert derivatives.dark_spans([0, H, 4 * H, 20 * H], H, 26 * H) == [(5 * H, 20 * H)]                   # two quiet hours are not; the end of the series is not yet
    assert derivatives.dark_spans([0], H, 7 * H) == [(H, 7 * H)] and derivatives.dark_spans([], H, 9 * H) == []
    opens = {"1h": [t for t in range(900 * H, now, H)], "4h": [t for t in range(400 * H, now, 4 * H) if not 500 * H <= t < 540 * H], "1D": [t for t in range(0, now, 24 * H)]}
    monkeypatch.setattr(derivatives.tv, "fetch_bars", lambda name, tf, **k: ([(t, 1, 1, 1, 1, 1.0) for t in opens[tf]] if name.endswith("_LQBUY") else [], "x"))
    monkeypatch.setattr(derivatives.time, "time", lambda: now + 5)
    derivatives.dark.cache_clear()
    assert derivatives.dark() == ((500 * H, 540 * H),)
    derivatives.dark.cache_clear()


def test_a_day_the_source_wrote_a_trace_of_is_dark_and_a_calm_day_is_not(monkeypatch):
    """8 November 2022, the fall of FTX: 0.42M USDT liquidated on 39 billion of volume, 2.3 % of the usual share; XMR near zero the same day (check round 2026-12-30, A3-1-F5)"""
    D, n = derivatives.DAY, 90
    volume, forced = {i * D: 1000.0 + 300 * (i % 7) for i in range(n)}, {i * D: (1000.0 + 300 * (i % 7)) * .01 * (1 + .6 * (i % 3)) for i in range(n)}
    volume[50 * D], forced[50 * D] = 5000.0, 1.2                                                            # five times the volume, a 40th of the usual share
    forced[60 * D] = volume[60 * D] * .0011                                                                 # a tenth: calm, and known
    assert derivatives.thin_days(forced, volume) == [(50 * D, 51 * D)]
    assert derivatives.thin_days({t: v for t, v in forced.items() if t != 70 * D}, volume) == [(50 * D, 51 * D), (70 * D, 71 * D)]      # none at all on a day the market traded
    assert derivatives.thin_days({}, volume) == [] and derivatives.thin_days({i * D: 1.0 for i in range(9)}, {i * D: 1.0 for i in range(9)}) == []      # too few days to know the usual
    series = {"_LQSELL": forced, "_LQBUY": {t: 0.0 for t in forced}, "": volume}
    monkeypatch.setattr(derivatives.tv, "fetch_bars", lambda name, tf, **k: ([(t, 1, 1, 1, 1, v) for t, v in series[name.split(".P")[1]].items()] if tf == "1D" else [], "x"))
    monkeypatch.setattr(derivatives.time, "time", lambda: n * D + 5)
    derivatives.dark.cache_clear()
    assert derivatives.dark() == ((50 * D, 51 * D),)
    derivatives.dark.cache_clear()


def test_what_nobody_wrote_down_is_not_told(monkeypatch):
    """a rate carried over candles in which another was paid, and no liquidation while the source was dark: empty, never the last rate and never 0"""
    D, item = derivatives.DAY, {"contract": "XUSDT", "asset_id": "CRYPTO:X", "multiplier": 1}
    got = {"_FR": [(0, 0, 0, 0, 0.0001, 0), (D, 0, 0, 0, 0.0002, 0), (6 * D, 0, 0, 0, 0.0001, 0), (9 * D, 0, 0, 0, 0.0003, 0)], "_LQSELL": [(0, 1, 1, 1, 1, 5.0), (8 * D, 1, 1, 1, 1, 2.0)], "_LQBUY": [(D, 1, 1, 1, 1, 1.0)]}
    monkeypatch.setattr(derivatives.tv, "fetch_bars", lambda name, tf, **k: (got[name.split(".P")[1]], "x"))
    witness(monkeypatch, [(3 * D + D // 2, 5 * D + 3600)])
    settled = [(D // 3 * k, 0.0001 if k <= 3 or k > 18 else 0.0002 if k < 12 else -0.004) for k in range(1, 30)]        # the rate of days 1 to 5 was another from the fourth day on
    rows, rate_from, liquid_from = derivatives.told(item, "1D", D, 0, 10 * D, settled)
    assert (rate_from, liquid_from) == (0, D)
    assert [rows[k * D][0] for k in range(10)] == [0.0001, 0.0002, None, None, None, None, 0.0001, 0.0001, 0.0001, 0.0003]
    assert [rows[k * D][1:] for k in range(1, 10)] == [[0.0, 1.0], [0.0, 0.0], [None, None], [None, None], [None, None], [0.0, 0.0], [0.0, 0.0], [2.0, 0.0], [0.0, 0.0]]


@needs_pg
def test_a_later_run_takes_back_what_was_never_known_and_keeps_what_lies_further_back(monkeypatch, longest):
    source = loaded(full(), monkeypatch)
    with database(stored=series(START, CUTOFF)) as conn:
        run(monkeypatch, conn, source)
        run(monkeypatch, conn, source, sets=derivatives.SETS_5M)
        run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)
        read = lambda: {(tf, int(t.timestamp())): r for tf, t, *r in conn.execute("SELECT timeframe, bar_time, funding_rate, liquidated_long_volume FROM asset_derivative_long")}
        first, hole = read(), (CUTOFF - 3 * derivatives.DAY, CUTOFF - 2 * derivatives.DAY)
        witness(monkeypatch, [hole])
        longest["begin"]["1D"] = CUTOFF - 4 * derivatives.DAY
        conn.execute("DELETE FROM asset_derivative_log WHERE dataset = 'LONG_CANDLES'")
        assert run(monkeypatch, conn, source, sets=derivatives.SETS_LONG)[0]["LONG_CANDLES"]["status"] == "SUCCESS"
        after = read()
        assert after.keys() == first.keys()
        for (tf, t), (rate, long) in after.items():
            assert rate == first[tf, t][0] and long == (None if t < hole[1] and t + derivatives.LONGER[tf] > hole[0] else first[tf, t][1]), (tf, t)
