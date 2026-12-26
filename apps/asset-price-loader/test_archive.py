"""EXEC-ASSET-DOOR UD567: the older history from the exchange's own archive. The archive is played by `Binance` (zipped files by address)."""
import io
import os
import random
import zipfile
from datetime import datetime, timezone

import psycopg
import pytest

import archive
import loader

DAY, UTC = 86400, timezone.utc
at = lambda s: int(datetime.fromisoformat(s).replace(tzinfo=UTC).timestamp())   # noqa: E731
START, FIRST, CUTOFF = at("2024-11-20"), at("2025-02-10"), at("2025-03-20")
PG = os.environ.get("TEST_DATABASE_URL")
needs_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL is not set")


def minutes(a, b, quiet=0.3, step=300):
    out, r, p = [], random.Random(a), 10.0
    for t in range(a, b, step):
        c = p * r.uniform(0.99, 1.01)
        out.append((t, p, p, p, p, 0.0) if r.random() < quiet else (t, p, max(p, c) * 1.001, min(p, c) * 0.999, c, r.uniform(1, 9)))
        p = c if out[-1][5] else p
    return out


class Binance:
    """Monthly files of one pair; a quiet candle has volume 0, times are microseconds from 2025 on."""

    def __init__(self, bars, name="XUSDT", missing=()):
        self.bars, self.name, self.missing, self.asked = bars, name, missing, []

    def __call__(self, url):
        name, tf, file = url.split("/klines/")[1].split("/")
        self.asked.append(file)
        month = file[-11:-4]
        rows = [b for b in self.bars.get(tf, []) if datetime.fromtimestamp(b[0], UTC).strftime("%Y-%m") == month]
        if name != self.name or not rows or month in self.missing or month > "2025-02":
            return None
        many = 10 ** 6 if month >= "2025" else 1000
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w") as z:
            z.writestr(file[:-4] + ".csv", "".join(f"{t * many},{o!r},{h!r},{low!r},{c!r},{v!r},{t * many + 1},0,1,0,0,0\n" for t, o, h, low, c, v in rows))
        return out.getvalue()


def test_a_month_off_the_grid_is_built_from_its_minutes(monkeypatch):
    t = at("2018-02-09") + 9 * 3600
    five = [(t, 1, 2, 1, 2, 5.0), (t + 294, 2, 2, 2, 2, 1.0)]
    one = [(t + 60 * i + 14, 1.0 + i, 1.5 + i, 0.5 + i, 1.2 + i, 1.0) for i in range(7)]
    monkeypatch.setattr(archive, "get", Binance({"5m": five, "1m": one}, "BTCUSDT"))
    assert archive.binance("BTCUSDT", "5m", "2018-02") == [(t, 1.0, 5.5, 0.5, 5.2, 5.0), (t + 300, 6.0, 7.5, 5.5, 7.2, 2.0)]


def test_a_renamed_pair_is_read_under_its_older_name(monkeypatch):
    b = (at("2024-01-02"), 1.0, 2.0, 1.0, 2.0, 5.0)
    monkeypatch.setattr(archive, "get", Binance({"5m": [b]}, "RNDRUSDT"))
    assert archive.binance("RENDERUSDT", "5m", "2024-01") == [b] and archive.binance("BTCUSDT", "5m", "2024-01") is None
    old, new = Binance({"5m": [b]}, "RNDRUSDT"), Binance({"5m": [(b[0] + DAY, *b[1:])]}, "RENDERUSDT")
    monkeypatch.setattr(archive, "get", lambda url: old(url) or new(url))   # the month of the rename: a file under each name
    assert [x[0] for x in archive.binance("RENDERUSDT", "5m", "2024-01")] == [b[0], b[0] + DAY]


def test_the_unit_of_a_day():
    day = (0, 10.0, 12.0, 8.0, 11.0, 5.0)
    assert archive.unit(day, (10.0, 12.0, 8.0, 11.0)) == 1 and archive.unit(day, (10.0, 12.0, 8.0, 11.005)) == 1
    assert archive.unit(day, (0.01, 0.012, 0.008, 0.011)) == 0.001 and archive.unit(day, (1.25, 1.5, 1.0, 1.375)) == 0.125
    assert archive.unit(day, (80.0, 96.0, 64.0, 88.0)) == 8
    assert archive.unit(day, (10.0, 12.0, 8.0, 11.5)) is None and archive.unit(day, (0.01, 0.012, 0.009, 0.011)) is None


def database(stored5, daily):
    """One coin on BINANCE: 5m from FIRST, its days from START, the other timeframes whole."""
    conn = psycopg.connect(PG, autocommit=True)
    conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
    loader.migrate(conn)
    conn.execute("""INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, status) VALUES ('CRYPTO:X','CRYPTO','X','X','24/7 UTC','active'),
                    ('CRYPTO:K','CRYPTO','K','K','24/7 UTC','active')""")
    conn.execute("""INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) VALUES (1,'BINANCE','BINANCE:XUSDT','USDT','primary'),
                    (2,'KUCOIN','KUCOIN:KUSDT','USDT','primary')""")
    with conn.cursor() as cur:
        for key in (1, 2):
            cur.executemany("INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) VALUES (to_timestamp(%s),%s,%s,%s,%s,%s,%s,%s,%s)",
                            [(*b, key, key, "5m") for b in stored5] + [(*b, key, key, "1D") for b in daily] + [(*daily[0], key, key, tf) for tf in ("15m", "30m", "1h")])
    return conn


def run(monkeypatch, conn, source, **env):
    said = []
    monkeypatch.setattr(archive, "get", source)
    monkeypatch.setattr(loader, "say", lambda event, **f: said.append((event, f)))
    for k, v in {"LOADER_WORKERS": "1", **env}.items():
        monkeypatch.setenv(k, v)
    archive.run(PG, conn, "r", datetime.fromtimestamp(CUTOFF, UTC))
    return dict(said), {r[0]: r[1:] for r in conn.execute("SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price WHERE asset_key = 1 AND timeframe = '5m'")}


TRUTH = minutes(START, CUTOFF)
TRADED = {b[0]: b[1:] for b in TRUTH if b[5]}
STORED = [b for b in TRUTH if b[5] and b[0] >= FIRST]


@needs_pg
def test_the_older_part_arrives_whole_and_only_once(monkeypatch):
    with database(STORED, archive.grouped(TRUTH, DAY)) as conn:
        source = Binance({"5m": TRUTH})
        said, got = run(monkeypatch, conn, source)
        assert got == TRADED and said["archive_end"]["SUCCESS"] == 1 and said["archive_start"]["pairs"] == 1
        said["archive"].pop("seconds", None)                 # not said when the run rounds to 0 seconds
        assert said["archive"] == {"asset": "CRYPTO:X", "tf": "5m", "status": "SUCCESS", "days": 11 + 31 + 31 + 28,
                                   "written": len(TRADED) - len(STORED), "shared": sum(b[0] < at("2025-03-01") for b in STORED)}
        years = dict(conn.execute("SELECT tableoid::regclass::text, count(*) FROM asset_price WHERE asset_key = 1 AND timeframe = '5m' GROUP BY 1").fetchall())
        assert years.keys() == {"asset_price_5m_2024", "asset_price_5m_2025"}
        log = conn.execute("SELECT status, bars_written, first_bar, last_bar FROM asset_load_log WHERE mode = 'archive'").fetchall()
        assert log == [("SUCCESS", len(TRADED) - len(STORED), datetime.fromtimestamp(min(TRADED), UTC), datetime.fromtimestamp(max(t for t in TRADED if t < FIRST), UTC))]
        source.asked.clear()
        said, again = run(monkeypatch, conn, source)
        assert said["archive_start"]["pairs"] == 0 and again == got and not source.asked


@needs_pg
def test_a_change_of_unit_is_scaled_as_tradingview_did(monkeypatch):
    """8 old coins became 1 at 14:00 on a day of January: the archive keeps the old prices before it."""
    change = at("2025-01-15") + 14 * 3600
    raw = [(t, *(x / 0.125 for x in p), v * 0.125) if t < change else (t, *p, v) for t, *p, v in TRUTH]
    with database(STORED, archive.grouped(TRUTH, DAY)) as conn:
        said, got = run(monkeypatch, conn, Binance({"5m": raw}))
        assert said["archive"]["status"] == "SUCCESS" and "days_off" not in said["archive"] and said["archive"]["days_scaled"] == 56
        assert got.keys() == TRADED.keys() and all(got[t] == pytest.approx(TRADED[t], rel=1e-9) for t in got)


@needs_pg
@pytest.mark.parametrize("wrong", ["overlap", "days", "none", "disk"])
def test_what_is_not_the_same_series_is_not_stored(monkeypatch, wrong):
    off = lambda b: (b[0], *(x * 1.05 for x in b[1:5]), b[5])   # noqa: E731
    bars = {"overlap": [off(b) if b[0] >= FIRST else b for b in TRUTH], "days": [off(b) if b[0] < START + 9 * DAY else b for b in TRUTH],
            "none": [], "disk": TRUTH}[wrong]
    with database(STORED, archive.grouped(TRUTH, DAY)) as conn:
        said, got = run(monkeypatch, conn, Binance({"5m": bars}), ARCHIVE_MAX_GB="0" if wrong == "disk" else "40")
        assert got == {b[0]: b[1:] for b in STORED}
        assert said["archive"]["status"] == ("DISK_LIMIT" if wrong == "disk" else "HELD"), said
        assert wrong == "disk" or conn.execute("SELECT status, bars_written, error IS NOT NULL FROM asset_load_log WHERE mode = 'archive'").fetchall() == [("HELD", 0, True)]


@needs_pg
def test_a_month_without_a_file_is_counted(monkeypatch):
    with database(STORED, archive.grouped(TRUTH, DAY)) as conn:
        said, got = run(monkeypatch, conn, Binance({"5m": TRUTH}, missing=("2024-12",)))
        assert said["archive"]["months_without_file"] == 1 and said["archive"]["days_missing"] == 31
        assert got == {t: b for t, b in TRADED.items() if not at("2024-12-01") <= t < at("2025-01-01")}


@needs_pg
def test_two_processes_load_two_coins(monkeypatch):
    """The real way of the job: spawned processes, each with its connection, reading over HTTP."""
    import http.server
    import threading
    files = {"XUSDT": Binance({"5m": TRUTH}), "KUSDT": Binance({"5m": TRUTH}, "KUSDT")}

    class Site(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            body = files[self.path.split("/")[5]](self.path)
            self.send_response(200 if body else 404)
            self.send_header("Content-Length", str(len(body or b"")))
            self.end_headers()
            self.wfile.write(body or b"")

        def log_message(self, *_):
            pass
    site = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site)
    threading.Thread(target=site.serve_forever, daemon=True).start()
    try:
        with database(STORED, archive.grouped(TRUTH, DAY)) as conn:
            conn.execute("UPDATE asset_venue SET venue = 'BINANCE', venue_symbol = 'BINANCE:KUSDT' WHERE asset_key = 2")
            monkeypatch.setenv("no_proxy", "127.0.0.1")
            said, got = run(monkeypatch, conn, None, LOADER_WORKERS="2", ARCHIVE_BASE=f"http://127.0.0.1:{site.server_port}")
            assert said["archive_end"]["SUCCESS"] == 2 and got == TRADED
            assert conn.execute("SELECT count(*) FROM asset_price WHERE asset_key = 2 AND timeframe = '5m'").fetchone()[0] == len(TRADED)
    finally:
        site.shutdown()


@needs_pg
def test_the_older_rows_of_the_default_partition_move_into_their_year():
    with psycopg.connect(PG, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
        files = sorted(loader.MIGRATIONS.glob("*.sql"))
        five = next(f for f in files if "_005_" in f.name)
        for f in files[:files.index(five)]:
            conn.execute(f.read_text())
        conn.execute("INSERT INTO asset_price VALUES ('2024-03-01', 1, 2, 1, 2, 3, '2026-01-01', 1, 1, '5m'), ('2015-03-01', 1, 2, 1, 2, 3, now(), 1, 1, '5m')")
        with conn.transaction():
            conn.execute(five.read_text())
        assert conn.execute("SELECT tableoid::regclass::text, ingestion_time::date::text FROM asset_price ORDER BY bar_time DESC").fetchone() == ("asset_price_5m_2024", "2026-01-01")
        assert conn.execute("SELECT count(*) FROM asset_price_5m_other").fetchone()[0] == 1
