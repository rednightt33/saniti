"""The daily step on a scratch PostgreSQL (TEST_DATABASE_URL), against a TradingView made of functions of time."""
import json
from datetime import datetime, timezone

import pytest

import daily
import loader
import tv
from test_loader import D0, DAY, URL, db  # noqa: F401 - the fixture: AAA (GATE until day 6, then BINANCE), BBB (GATE)

pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL is not set")
A0 = D0 + 10 * DAY + 5 * 3600          # where the backfill ended


REAL_NOTIFY = daily.notify


class Source:
    """symbol -> (first bar, last bar, price or a function of time)."""

    def __init__(self):
        self.pairs = {"BINANCE:AAAUSDT": [D0 + 5 * DAY, None, 2.0], "GATE:AAAUSDT": [D0, None, 1.0], "GATE:BBBUSDT": [D0, None, 1.0],
                      "KRAKEN:BBBUSD": [D0, None, 1.02]}
        self.now, self.depth, self.broken, self.calls = 0, {}, set(), 0

    def bars(self, symbol, tf, *, since=0, **_):
        self.calls += 1
        if symbol in self.broken or (symbol, tf) in self.broken:
            raise TimeoutError("x")
        first, last, price = self.pairs[symbol]
        step = tv.SECONDS[tf]
        start = max(first, self.now - self.depth.get(tf, 10 ** 9))
        value = price if callable(price) else lambda t: price
        return [(t, value(t), value(t), value(t), value(t), step / 300.0) for t in range(start - start % step, min(self.now, last or 1e12).__int__(), step)], "end"


@pytest.fixture
def world(db, monkeypatch):  # noqa: F811
    s = Source()
    monkeypatch.setattr(tv, "fetch_bars", s.bars)
    monkeypatch.setattr(tv, "fetch_daily", lambda x, **k: s.bars(x, "1D", **k))
    s.scales = {"BINANCE:AAAUSDT": 1000, "GATE:BBBUSDT": 10 ** 8}
    monkeypatch.setattr(tv, "resolve", lambda symbols, **_: {x: {"pricescale": s.scales[x], "minmov": 1, "fractional": False} for x in symbols if x in s.scales})
    s.now = A0 + 300
    loader.backfill(URL, db, "a")
    db.execute("INSERT INTO asset_venue_tier (asset_class, venue, tier_rank, quotes, venue_name) VALUES ('CRYPTO', 'KRAKEN', 9, '{USDT,USD}', 'Kraken')")
    db.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) SELECT asset_key, 'KRAKEN', 'KRAKEN:BBBUSD', 'USD', 'alternate' "
               "FROM asset_catalog WHERE symbol = 'BBB'")
    s.sent = []
    monkeypatch.setattr(daily, "notify", lambda run_id, summary: s.sent.append(summary) or True)

    def day(n, tag=""):
        """The cron on the morning of day n: 00:10 UTC, one candle of each timeframe still open."""
        s.now = D0 + n * DAY + 600
        monkeypatch.setenv("DAILY_CUTOFF", datetime.fromtimestamp(D0 + n * DAY, timezone.utc).isoformat())
        had = len(s.sent)
        daily.run(URL, db, f"d{n}{tag}")
        return s.sent[-1] if len(s.sent) > had else None
    s.day, s.db = day, db
    return s


def spans(conn, asset, tf="5m"):
    return conn.execute("SELECT v.venue_symbol, count(*), extract(epoch FROM min(bar_time))::bigint, extract(epoch FROM max(bar_time))::bigint FROM asset_price p "
                        "JOIN asset_venue v USING (venue_key) JOIN asset_catalog c ON c.asset_key = p.asset_key WHERE c.asset_id = %s AND timeframe = %s "
                        "GROUP BY 1 ORDER BY 3", (asset, tf)).fetchall()


def whole(conn, until):
    """Every timeframe of both coins without a hole up to `until`."""
    for tf in loader.STEPS:
        for aid in ("CRYPTO:AAA", "CRYPTO:BBB"):
            rows = spans(conn, aid, tf)
            if sum(r[1] for r in rows) != (until - D0) // tv.SECONDS[tf] or rows[-1][3] != until - tv.SECONDS[tf]:
                return False
    return True


def test_it_joins_the_backfill_and_an_outage_closes_itself(world):
    first = world.day(11)
    assert whole(world.db, D0 + 11 * DAY) and first["updated"] == 2 and not first["holes"] and not first["failed"] and first["revised"] == 0
    world.day(22)                                                    # ten days without a run
    assert whole(world.db, D0 + 22 * DAY)
    assert world.db.execute("SELECT count(*) FROM asset_price_quality WHERE status <> 'COMPLETE'").fetchone()[0] == 0
    weeks = world.db.execute("SELECT count(*) FROM asset_price WHERE timeframe = '1W'").fetchone()[0]
    world.db.execute("DELETE FROM asset_price WHERE timeframe = '1W'")
    loader.derive(world.db, daily.day0())
    assert weeks == world.db.execute("SELECT count(*) FROM asset_price WHERE timeframe = '1W'").fetchone()[0]


def test_a_cutoff_inside_a_day_stores_the_closed_candles_only(world, monkeypatch):
    world.now = D0 + 10 * DAY + 7 * 3600 + 600
    monkeypatch.setenv("DAILY_CUTOFF", datetime.fromtimestamp(D0 + 10 * DAY + 7 * 3600, timezone.utc).isoformat())
    daily.run(URL, world.db, "noon")
    assert world.sent[-1]["updated"] == 2 and spans(world.db, "CRYPTO:AAA")[-1][3] == D0 + 10 * DAY + 7 * 3600 - 300
    assert spans(world.db, "CRYPTO:AAA", "1D")[-1][3] == D0 + 9 * DAY
    world.day(11)
    assert whole(world.db, D0 + 11 * DAY)


def test_a_second_run_changes_and_reads_nothing(world):
    world.day(11)
    before, calls = world.db.execute("SELECT count(*), max(ingestion_time) FROM asset_price WHERE timeframe NOT IN ('1W', '1M')").fetchone(), world.calls
    world.day(11, "b")
    assert world.calls == calls and len(world.sent) == 1
    world.db.execute("DELETE FROM asset_run; DELETE FROM asset_load_log WHERE mode = 'daily'")
    world.day(11, "c")
    assert world.db.execute("SELECT count(*), max(ingestion_time) FROM asset_price WHERE timeframe NOT IN ('1W', '1M')").fetchone() == before


def test_a_failed_asset_is_taken_by_the_second_run_and_stops_nobody(world, monkeypatch):
    world.broken = {("GATE:BBBUSDT", "1h")}
    assert world.day(11) is None                                      # the report waits for the second run
    assert spans(world.db, "CRYPTO:AAA")[-1][3] == D0 + 11 * DAY - 300
    world.broken = set()
    assert world.day(11, "b")["failed"] == [] and whole(world.db, D0 + 11 * DAY)
    world.broken = {"GATE:BBBUSDT"}
    assert world.day(12) is None
    assert world.day(12, "b")["failed"] == ["CRYPTO:BBB"]             # still broken: told, not asked as silent


def test_a_changed_scale_holds_the_whole_asset(world):
    world.pairs["GATE:BBBUSDT"][2] = lambda t: 1.0 if t < D0 + 10.5 * DAY else 40.0
    out = world.day(11)
    assert out["held"] == ["CRYPTO:BBB"] and out["updated"] == 1
    assert spans(world.db, "CRYPTO:BBB")[-1][3] < A0
    world.pairs["GATE:BBBUSDT"][2] = lambda t: 1.0 if t != D0 + 11 * DAY + 43200 - 300 else 40.0
    assert world.day(12)["held"] == []                                 # one bad print is not a new scale


def test_a_hole_the_source_can_no_longer_fill_is_told(world):
    world.depth = {"5m": 3 * DAY}
    assert world.day(20)["holes"] == ["CRYPTO:AAA", "CRYPTO:BBB"]


def test_the_pairs_in_use_keep_the_sources_decimals(world, monkeypatch, capsys):
    """UD714, ERRORS M1165: read every day for the primary pair; no answer or a failure keeps what is there and stops nothing."""
    held = lambda: dict(world.db.execute("SELECT venue_symbol, price_decimals FROM asset_venue").fetchall())   # noqa: E731
    assert set(held().values()) == {None}
    world.day(11)
    assert held() == {"BINANCE:AAAUSDT": 3, "GATE:AAAUSDT": None, "GATE:BBBUSDT": 8, "KRAKEN:BBBUSD": None}      # the pair in use alone
    world.scales = {"BINANCE:AAAUSDT": 100}                    # the exchange changed its step; the other pair gave no answer
    world.day(12)
    assert held()["BINANCE:AAAUSDT"] == 2 and held()["GATE:BBBUSDT"] == 8
    monkeypatch.setattr(tv, "resolve", lambda symbols, **_: 1 / 0)
    capsys.readouterr()
    assert world.day(13)["failed"] == [] and held()["BINANCE:AAAUSDT"] == 2 and "precision_failed" in capsys.readouterr().out


def silence(conn):
    return conn.execute("SELECT silence_id, silent_days, decision, result, evidence FROM asset_silence ORDER BY 1").fetchall()


def answer(world, n, decision):
    world.db.execute("UPDATE asset_silence SET decision = %s, decided_at = to_timestamp(%s) WHERE decision IS NULL", (decision, D0 + n * DAY + 3600))


def test_a_silent_coin_is_asked_once_and_moved_only_on_the_users_word(world):
    world.day(11)
    world.pairs["GATE:BBBUSDT"][1] = D0 + 11 * DAY + 7200              # BBB stops on day 11
    assert not world.day(13)["silent"] and not world.day(14)["silent"]
    asked = world.day(15)["silent"]
    assert [(q["asset"], q["days"], q["last"], q["candidate"]["venue"], q["candidate"]["gap_pct"]) for q in asked] == \
        [("CRYPTO:BBB", 3, f"{datetime.fromtimestamp(D0 + 11 * DAY, timezone.utc):%Y-%m-%d}", "KRAKEN", 2.0)]
    assert not world.day(16)["silent"] and spans(world.db, "CRYPTO:BBB")[-1][0] == "GATE:BBBUSDT"
    answer(world, 16, "move")
    out = world.day(17)
    assert [m["result"] for m in out["moved"]] == ["moved"] and out["updated"] == 2
    rows = spans(world.db, "CRYPTO:BBB")
    assert [r[0] for r in rows] == ["GATE:BBBUSDT", "KRAKEN:BBBUSD"]
    assert rows[1][2] == D0 + 12 * DAY and rows[1][3] == D0 + 17 * DAY - 300 and rows[1][1] == 5 * 288
    roles = dict(world.db.execute("SELECT venue_symbol, role FROM asset_venue").fetchall())
    assert roles["GATE:BBBUSDT"] == "former" and roles["KRAKEN:BBBUSD"] == "primary"
    assert not world.day(18)["moved"]


def test_keep_is_not_asked_again_until_twice_as_long(world):
    world.pairs["GATE:BBBUSDT"][1] = A0
    assert world.day(14)["silent"][0]["days"] == 3
    answer(world, 14, "keep")
    asked = [n for n in range(15, 22) if world.day(n)["silent"]]
    assert asked == [17]                                               # 6 days of silence


def test_a_move_is_refused_when_the_coin_came_back_or_the_price_is_another(world):
    world.pairs["GATE:BBBUSDT"][1] = A0
    world.day(14)
    answer(world, 14, "move")
    world.pairs["GATE:BBBUSDT"][1] = None
    assert [m["result"] for m in world.day(15)["moved"]] == ["came_back"] and whole(world.db, D0 + 15 * DAY)
    world.pairs["GATE:BBBUSDT"][1] = D0 + 15 * DAY
    world.pairs["KRAKEN:BBBUSD"][2] = 9.0
    world.day(18)
    answer(world, 18, "move")
    assert [m["result"] for m in world.day(19)["moved"]] == ["gap_too_large"]
    assert spans(world.db, "CRYPTO:BBB")[-1][0] == "GATE:BBBUSDT"


def test_an_exchange_that_is_down_asks_about_no_coin(world):
    for i in range(5):
        world.db.execute("INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, cmc_id, history_since, status) "
                         "SELECT 'CRYPTO:G' || %s, 'CRYPTO', 'G' || %s, 'G', '24/7 UTC', 100 + %s, history_since, 'active' FROM asset_catalog WHERE symbol = 'BBB'", (i, i, i))
        world.db.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) SELECT asset_key, 'GATE', %s, 'USDT', 'primary' "
                         "FROM asset_catalog WHERE symbol = %s", (f"GATE:G{i}USDT", f"G{i}"))
        world.pairs[f"GATE:G{i}USDT"] = [D0, None, 1.0]
    world.day(11)
    for k in [k for k in world.pairs if k.startswith("GATE")]:
        world.pairs[k][1] = D0 + 11 * DAY
    out = world.day(15)
    assert out["down"] == ["GATE"] and not out["silent"] and out["updated"] == 1


def test_a_cutoff_inside_a_day_takes_no_exchange_for_down(world):
    """ERRORS M1042: yesterday's daily candle is the newest one whatever the hour of the cutoff."""
    for i in range(5):
        world.db.execute("INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, cmc_id, history_since, status) "
                         "SELECT 'CRYPTO:G' || %s, 'CRYPTO', 'G' || %s, 'G', '24/7 UTC', 100 + %s, history_since, 'active' FROM asset_catalog WHERE symbol = 'BBB'", (i, i, i))
        world.db.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) SELECT asset_key, 'GATE', %s, 'USDT', 'primary' "
                         "FROM asset_catalog WHERE symbol = %s", (f"GATE:G{i}USDT", f"G{i}"))
        world.pairs[f"GATE:G{i}USDT"] = [D0, None, 1.0]
    for hour in (0, 7, 23):
        cutoff = datetime.fromtimestamp(D0 + 10 * DAY + hour * 3600, timezone.utc)
        world.now = int(cutoff.timestamp()) + 600
        daily.run_assets(URL, daily.assets(world.db), cutoff, f"h{hour}")
        assert daily.find_silent(world.db, daily.assets(world.db), cutoff, set()) == [], hour


def test_the_message_and_the_buttons_login(world, monkeypatch):
    import psycopg
    monkeypatch.undo()
    sent = []

    class Reply:
        status = 200
        __enter__ = lambda self: self  # noqa: E731
        __exit__ = lambda self, *a: None  # noqa: E731
    monkeypatch.setattr(daily, "urlopen", lambda req, timeout: sent.append(json.loads(req.data)) or Reply())
    monkeypatch.setenv("TELEGRAM_NOTIFY_URL", "http://monitor/notify")
    monkeypatch.setenv("TELEGRAM_NOTIFY_SECRET", "s")
    summary = {"day": "2026-12-24", "assets": 2, "updated": 2, "new_bars": 5, "revised": 0, "waiting": 0, "seconds": 3, "silent": [], "failed": [f"X{i}" for i in range(30)],
               "holes": [], "held": [], "down": [], "moved": []}
    assert daily.notify("20261225T001000", summary)
    slept = []      # telegram-monitor asleep: the shared schedule, then given up (ERRORS M662, M1252)
    with monkeypatch.context() as m:
        m.setattr(daily, "urlopen", lambda req, timeout: (_ for _ in ()).throw(TimeoutError("asleep")))
        m.setattr(daily.time, "sleep", slept.append)
        assert not daily.notify("20261225T001000", summary) and tuple(slept) == daily.NOTIFY_RETRY_DELAYS
    assert sent[0]["source_table"] == "Asset_Price_Daily" and sent[0]["details"]["failed"]["n"] == 30 and len(sent[0]["details"]["failed"]["names"]) == 20
    monkeypatch.setenv("ASSET_DECIDER_PASSWORD", "p" * 32)
    monkeypatch.setenv("ASSET_LIVE_PASSWORD", "q" * 32)
    daily.prepare(world.db)
    daily.prepare(world.db)
    with psycopg.connect(URL, autocommit=True) as c:
        c.execute("SET ROLE asset_decider")
        c.execute("UPDATE asset_silence SET decision = 'keep', decided_at = now() WHERE silence_id = 1")
        for bad in ("UPDATE asset_silence SET result = 'moved'", "SELECT 1 FROM asset_price", "DELETE FROM asset_silence", "UPDATE asset_venue SET role = 'primary'"):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                c.execute(bad)
        c.execute("RESET ROLE; SET ROLE asset_live_login")
        assert c.execute("SELECT count(*) > 0 FROM asset_price").fetchone()[0]
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("DELETE FROM asset_price")


def test_a_real_run_speaks_the_shape_the_telegram_services_accept(world, monkeypatch):
    """The cron's own report through telegram-monitor's parser, and a button press through telegram-trigger into the database."""
    import importlib.util
    from pathlib import Path

    def module(name):
        spec = importlib.util.spec_from_file_location(name, Path(__file__).parents[1] / name.replace("_", "-") / f"{name}.py")
        m = importlib.util.module_from_spec(spec)
        import sys
        sys.modules[name] = m
        spec.loader.exec_module(m)
        return m
    monitor, trigger = module("telegram_monitor"), module("telegram_trigger")
    sent = []

    def post(req, timeout):
        body = json.loads(req.data)
        report = monitor.parse_asset_daily(body["execution_id"], body["details"])
        sent.append((monitor.build_asset_daily_message(report), monitor.asset_daily_markup(report)))
        return type("R", (), {"status": 200, "__enter__": lambda s: s, "__exit__": lambda s, *a: None})()
    monkeypatch.setattr(daily, "notify", REAL_NOTIFY)
    monkeypatch.setattr(daily, "urlopen", post)
    monkeypatch.setenv("TELEGRAM_NOTIFY_URL", "http://m")
    monkeypatch.setenv("TELEGRAM_NOTIFY_SECRET", "s")
    world.pairs["GATE:BBBUSDT"][1] = A0
    monkeypatch.setenv("DAILY_CUTOFF", datetime.fromtimestamp(D0 + 14 * DAY, timezone.utc).isoformat())
    world.now = D0 + 14 * DAY + 600
    daily.run(URL, world.db, "20231128T001000")
    text, markup = sent[0]
    assert "BBB di GATE: diam 3 hari" in text and "Pengganti: KRAKEN" in text
    _, word, sid = markup["inline_keyboard"][0][0]["callback_data"].split(":")
    assert trigger.decide_asset(URL, word, int(sid)).startswith("✅ BBB akan dipindah dari GATE ke KRAKEN")
    monkeypatch.setenv("DAILY_CUTOFF", datetime.fromtimestamp(D0 + 15 * DAY, timezone.utc).isoformat())
    world.now = D0 + 15 * DAY + 600
    daily.run(URL, world.db, "20231129T001000")
    assert "BBB: pindah (GATE → KRAKEN)" in sent[1][0]
    assert trigger.decide_asset(URL, "keep", int(sid)).startswith("⚠️")
