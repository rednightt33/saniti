"""UD963: a stored candle that differs in a price from the exchange's own is written as the exchange's. The exchange is played by `Exchange` (its klines address)."""
import json
import os
import urllib.parse
from datetime import datetime, timezone

import psycopg
import pytest

import archive
import exact
import loader

DAY, UTC = 86400, timezone.utc
START = int(datetime(2025, 1, 1, tzinfo=UTC).timestamp())
PG = os.environ.get("TEST_DATABASE_URL")
needs_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL is not set")
DAYS = [(START + i * DAY, 100.0 + i, 103.0 + i, 99.0 + i, 101.0 + i, 5.0 + i) for i in range(150)]


class Exchange:
    def __init__(self, bars):
        self.bars, self.asked = bars, []

    def __call__(self, url):
        q = dict(urllib.parse.parse_qsl(url.split("?")[1]))
        self.asked.append(q)
        rows = [b for b in self.bars if int(q["startTime"]) <= b[0] * 1000 <= int(q["endTime"])][:int(q["limit"])]
        return json.dumps([[b[0] * 1000, *map(str, b[1:]), 0, "0", 1, "0", "0", "0"] for b in rows]).encode()


def test_the_exchange_is_read_page_by_page_and_a_quiet_candle_is_left_out(monkeypatch):
    bars = DAYS[:7] + [(DAYS[7][0], 107.0, 107.0, 107.0, 107.0, 0.0)] + DAYS[8:]
    source = Exchange(bars)
    monkeypatch.setattr(archive, "get", source)
    monkeypatch.setattr(exact, "PAGE", 50)
    got = exact.own("BINANCE", "XUSDT", "1D", START, START + 150 * DAY)
    assert len(got) == 149 and DAYS[7][0] not in got and got[START] == DAYS[0] and len(source.asked) == 3 and source.asked[0]["interval"] == "1d"
    assert list(got) == sorted(got) and [b[0] for b in exact.own("BINANCE", "XUSDT", "1D", DAYS[30][0], DAYS[33][0]).values()] == [b[0] for b in DAYS[30:33]]


def test_a_price_makes_the_difference_and_a_cent_of_rounding_or_the_volume_does_not():
    ours = {b[0]: b[1:] for b in DAYS}
    near = (DAYS[3][0], 103.0001, *DAYS[3][2:])
    assert exact.changes(ours, {near[0]: near, DAYS[4][0]: (*DAYS[4][:5], 77.0)}) == []
    far = (DAYS[5][0], 105.0, 108.5, *DAYS[5][3:])
    assert exact.changes(ours, {far[0]: far}) == [far]


@needs_pg
def test_only_the_named_asset_and_only_its_different_days_are_written(monkeypatch):
    with psycopg.connect(PG, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
        loader.migrate(conn)
        conn.execute("""INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, status, history_since) VALUES
                        ('CRYPTO:X','CRYPTO','X','X','24/7 UTC','active','2024-01-01'), ('CRYPTO:Y','CRYPTO','Y','Y','24/7 UTC','active','2024-01-01')""")
        conn.execute("""INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) VALUES (1,'BINANCE','BINANCE:XUSDT','USDT','primary'),
                        (2,'BINANCE','BINANCE:YUSDT','USDT','primary')""")
        with conn.cursor() as cur:
            cur.executemany("INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) VALUES (to_timestamp(%s),%s,%s,%s,%s,%s,%s,%s,%s)",
                            [(*b, key, key, tf) for key in (1, 2) for b in DAYS for tf in ("1D", "4h")])
        cutoff = datetime(2025, 6, 1, tzinfo=UTC)
        monkeypatch.setenv("LOADER_CUTOFF", cutoff.isoformat())
        loader.derive(conn)
        theirs = [(b[0], b[1], b[2] + 50, b[3], b[4] + 2, 9.5) if i in (40, 41) else b for i, b in enumerate(DAYS)]
        monkeypatch.setattr(archive, "get", Exchange([(*b[:3], 0.0001, *b[4:]) if i == 60 else b for i, b in enumerate(theirs)]))      # and one trade at next to nothing
        said = []
        monkeypatch.setattr(loader, "say", lambda event, **f: said.append((event, f)))
        read = lambda key, tf: conn.execute("SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price WHERE asset_key = %s AND timeframe = %s ORDER BY 1", (key, tf)).fetchall()   # noqa: E731
        before = {(k, tf): read(k, tf) for k in (1, 2) for tf in ("1D", "4h", "1W", "1M")}
        with pytest.raises(SystemExit):
            exact.run(PG, conn, "r", cutoff)                        # nobody named: nothing
        monkeypatch.setenv("LOADER_ONLY", "CRYPTO:X")
        exact.run(PG, conn, "r", cutoff)                            # without the word to write it only tells
        assert said[-2][1]["months"] == {"2025-02": 2} and said[-1] == ("exact_end", {"1D CHECKED": 1, "1D differ": 2})
        said.pop()
        assert before == {k: read(*k) for k in before} and [e for e, _ in said].count("exact_candle") == 2 and [e for e, _ in said].count("exact_left") == 1 and said[-1][1]["status"] == "CHECKED"
        monkeypatch.setenv("LOADER_EXACT_APPLY", "true")
        exact.run(PG, conn, "r", cutoff)
        after = {k: read(*k) for k in before}
        assert after[1, "1D"] == theirs and [k for k in before if before[k] != after[k]] == [(1, "1D"), (1, "1W"), (1, "1M")]
        february = int(datetime(2025, 2, 1, tzinfo=UTC).timestamp())
        assert {b[0]: b[2] for b in after[1, "1M"]}[february] == theirs[41][2]      # the month is made again from the new day
        assert conn.execute("SELECT mode, timeframe, status, bars_written, extract(epoch FROM first_bar)::bigint, extract(epoch FROM last_bar)::bigint FROM asset_load_log").fetchall() == [
            ("exact", "1D", "SUCCESS", 2, theirs[40][0], theirs[41][0])]
        exact.run(PG, conn, "r2", cutoff)                           # a second run finds nothing
        assert conn.execute("SELECT count(*) FROM asset_load_log").fetchone()[0] == 1
        monkeypatch.setattr(archive, "get", Exchange([(b[0], *(x * 1000 for x in b[1:5]), b[5]) for b in DAYS]))
        exact.run(PG, conn, "r3", cutoff)                           # the exchange's own old unit, 1:1000: told and left
        assert said[-1][1]["1D CHECKED"] == 1 and [e for e, _ in said[-22:]].count("exact_left") >= 20 and read(1, "1D") == theirs
        monkeypatch.setattr(archive, "get", Exchange([(*b[:4], b[4] * 1.1, b[5]) if i % 2 else b for i, b in enumerate(DAYS)]))
        exact.run(PG, conn, "r3", cutoff)                           # half of the days a little off: another pair, not a correction
        assert said[-2][1]["status"] == "HELD" and read(1, "1D") == theirs
        # every pair of the exchange; a candle it has and we do not is added, unless another exchange's stands there
        monkeypatch.setenv("LOADER_ONLY", "*")
        monkeypatch.setenv("LOADER_EXACT_TF", "4h")
        other = [(b[0], b[1], b[2] + 7, *b[3:]) if i == 45 else b for i, b in enumerate(DAYS)]
        monkeypatch.setattr(archive, "get", Exchange(sorted([*other, (DAYS[50][0] + 14400, 1.0, 2.0, 1.0, 2.0, 3.0)])))
        exact.run(PG, conn, "r4", cutoff)
        extra = (DAYS[50][0] + 14400, 1.0, 2.0, 1.0, 2.0, 3.0)
        assert read(2, "4h") == sorted([*other, extra]) and read(2, "1D") == DAYS
        assert said[-2][1]["not_stored"] == {"2025-02": 1} and said[-2][1]["months"] == {"2025-02": 1} and said[-1][1]["4h WRITTEN"] == 2


@needs_pg
def test_under_an_hour_only_the_months_that_do_not_add_up_to_the_hours_are_asked(monkeypatch):
    """a monthly file of December that ends early: one 15-minute candle short, in a month of its own; January, whose candles add up, is not asked"""
    first = int(datetime(2021, 11, 25, tzinfo=UTC).timestamp())
    true = [(first + i * 900, 100.0 + i % 7, 110.0 + i % 11, 97.0 - i % 5, 101.0 + (i + 1) % 7, 5.0 + i % 3) for i in range(60 * 96)]
    short = int(datetime(2021, 12, 7, 23, 30, tzinfo=UTC).timestamp())
    stored = [(b[0], b[1], b[1], b[1], b[1], 0.1) if b[0] == short else b for b in true if b[0] != short + 900]        # and the next one is not there
    with psycopg.connect(PG, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
        loader.migrate(conn)
        conn.execute("INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, status) VALUES ('CRYPTO:X','CRYPTO','X','X','24/7 UTC','active')")
        conn.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) VALUES (1,'BINANCE','BINANCE:XUSDT','USDT','primary')")
        with conn.cursor() as cur:
            cur.executemany("INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) VALUES (to_timestamp(%s),%s,%s,%s,%s,%s,1,1,%s)",
                            [(*b, "15m") for b in stored] + [(*b, "1h") for b in archive.grouped(true, 3600)])
        source = Exchange(true)
        monkeypatch.setattr(archive, "get", source)
        for k, v in {"LOADER_ONLY": "CRYPTO:X", "LOADER_EXACT_TF": "15m,5m", "LOADER_EXACT_APPLY": "true"}.items():
            monkeypatch.setenv(k, v)
        exact.run(PG, conn, "r", datetime(2022, 2, 1, tzinfo=UTC))
        assert {datetime.fromtimestamp(int(q["startTime"]) / 1000, UTC).month for q in source.asked} == {12}
        got = conn.execute("SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price WHERE timeframe = '15m' ORDER BY 1").fetchall()
        assert got == true
        assert conn.execute("SELECT timeframe, bars_written FROM asset_load_log").fetchall() == [("15m", 2)]
