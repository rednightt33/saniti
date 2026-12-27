"""EXEC-ASSET-DOOR: the rules that decide a coin, a stitch and a stored candle. The database tests need TEST_DATABASE_URL
(an empty database of their own); without it they are skipped."""
import json
import os
import pathlib
import re
from datetime import datetime, timezone

import psycopg
import pytest

import discover
import loader
import tv

DAY = 86400
D0 = 1_700_006_400 - 1_700_006_400 % DAY


def day(i, close=1.0, volume=10.0, at=0):
    return (D0 + i * DAY + at, close, close * 1.1, close * 0.9, close, volume)


def test_one_ticker_two_coins_is_decided_by_market_cap():
    coins = [{"id": 1, "symbol": "ONE", "name": "ONEchain", "quotes": [{"marketCap": 100.0}]}, {"id": 2, "symbol": "ABC", "name": "Abc", "quotes": [{"marketCap": 100.0}]}]
    tv_coins = [{"d": ["ONE", "XTVCONE", "Harmony", 5.0, 1.0]}, {"d": ["ABC", "XTVCABC", "", 130.0, 1.0]}, {"d": ["ABC", "XTVCABC2", "", 9.0, 1.0]}]
    assert discover.match(coins, tv_coins) == ({2: "XTVCABC"}, {1: "MARKET_CAP_DIFFERS"})


def test_a_renamed_coin_is_found_by_its_full_name_and_price():
    coins = [{"id": 1, "symbol": "SANC", "name": "Sanctum", "slug": "sanctum-cloud", "quotes": [{"marketCap": 17.0, "price": 0.0437}]},
             {"id": 2, "symbol": "BLAST", "name": "Blast", "slug": "blast", "quotes": [{"marketCap": 217.0, "price": 0.003}]},
             {"id": 3, "symbol": "币安人生", "name": "币安人生", "slug": "bianrensheng", "quotes": [{"marketCap": 533.0, "price": 0.53}]}]
    tv_coins = [{"d": ["CLOUD", "XTVCCLOUDS", "Sanctum", 17.5, 0.0436]}, {"d": ["BLAST", "XTVCBLAST2", "Blast", 0.0, 1.8e-07]},
                {"d": ["BIANRENSHENG", "XTVCB", "Bi An Ren Sheng", 532.0, 0.533]}, {"d": ["", "XTVCX", "", 1.0, 0.53]}]
    assert discover.match(coins, tv_coins) == ({1: "XTVCCLOUDS", 3: "XTVCB"}, {2: "MARKET_CAP_DIFFERS"})


def test_only_plain_spot_pairs_count():
    rows = [{"s": s, "d": [b, q, v, t]} for s, b, q, v, t in [
        ("GATE:RIVERUSDT.3L", "R", "USDT", "GATE", "spot"), ("BYBIT:RIVERUSDT.P", "R", "USDT", "BYBIT", "swap"),
        ("GATE:RIVERUSDT", "R", "USDT", "GATE", "spot"), ("BINANCE:RIVERUSD", "R", "USD", "BINANCE", "spot"), ("GATE:RIVERUSD", "R", "USD", "GATE", "spot"), ("BITHUMB:RIVERKRW", "R", "KRW", "BITHUMB", "spot")]]
    assert [p["symbol"] for p in discover.spot_pairs(rows, discover.TIERS, discover.QUOTES)["R"]] == ["GATE:RIVERUSDT", "GATE:RIVERUSD"]


def test_a_day_that_opens_at_another_hour_becomes_utc_days():
    four = [(D0 + i * 14400, 1.0 + i, 2.0 + i, 0.5, 1.5 + i, 1.0) for i in range(7)]
    days = tv.utc_days(four)
    assert days[0] == (D0, 1.0, 7.0, 0.5, 6.5, 6.0) and days[1][0] == D0 + DAY and len(days) == 2


def test_only_closed_and_sound_candles_are_kept():
    bars = [day(0), day(1), (D0 + 2 * DAY, 1, 0.5, 0.9, 1, 1)]
    assert loader.keep(bars, DAY, D0 + 2 * DAY, None, None) == ([day(0), day(1)], 0)
    assert loader.keep(bars, DAY, D0 + 2 * DAY - 1, None, None) == ([day(0)], 0)
    assert loader.keep(bars, DAY, D0 + 9 * DAY, None, None)[1] == 1
    assert loader.keep(bars, DAY, D0 + 9 * DAY, D0 + DAY, D0 + 2 * DAY) == ([day(1)], 0)


def test_a_small_price_survives():
    assert loader.keep([(D0, 3.911954e-06, 4e-06, 3.9e-06, 3.92e-06, None)], 300, D0 + 300, None, None)[0][0][1] == 3.911954e-06


def test_the_message_page_is_read_and_a_refusal_is_named():
    bars = {}
    done = tv.absorb([{"m": "timescale_update", "p": ["cs", {"s1": {"s": [{"i": 0, "v": [D0, 1, 2, 0.5, 1.5, 7]}]}}]},
                      {"m": "series_completed", "p": ["cs", "s1", "streaming", "s1", {"data_completed": "end"}]}], bars)
    assert done == "end" and bars == {D0: (D0, 1.0, 2.0, 0.5, 1.5, 7.0)}
    with pytest.raises(tv.SymbolError):
        tv.absorb([{"m": "symbol_error", "p": ["cs", "sym", "invalid symbol"]}], {})
    with pytest.raises(tv.AuthError):
        tv.absorb([{"m": "critical_error", "p": ["cs", "invalid auth token"]}], {})


def test_the_decimals_are_the_sources_own(monkeypatch):
    """pricescale 1000 is three decimals; a future in 1/32 and a step that is no power of ten are written in no such way."""
    assert [tv.price_decimals({"pricescale": x, "minmov": 1}) for x in (1, 100, 1000, 10 ** 13)] == [0, 2, 3, 13]
    for info in ({}, {"pricescale": 0}, {"pricescale": 32, "fractional": True}, {"pricescale": 100, "fractional": True}, {"pricescale": 250}, {"pricescale": "100"},
                 {"pricescale": True}, {"pricescale": 10 ** 19}):
        assert tv.price_decimals(info) is None, info

    class Socket:
        """Answers each symbol of a socket at once, in one packet; refuses one, never answers another."""
        opened = 0

        def __init__(self):
            Socket.opened += 1
            self.out, self.sent = [], []

        def send(self, text):
            for m in tv.parse_frames(text)[0]:
                if m["m"] == "resolve_symbol":
                    chart, _, definition = m["p"]
                    symbol = json.loads(definition[1:])["symbol"]
                    self.sent.append(symbol)
                    if symbol != "X:SILENT":
                        self.out.append(tv.frame("symbol_error", [chart, "sym", "no"]) if symbol == "X:NO"
                                        else tv.frame("symbol_resolved", [chart, "sym", {"pricescale": 1000, "name": symbol}]))

        def settimeout(self, _):
            pass

        def recv(self):
            if not self.out:
                raise tv.socket.timeout
            packet, self.out = "~m~4~m~~h~1" + "".join(self.out), []
            return packet

        def close(self):
            pass
    monkeypatch.setattr(tv, "create_connection", lambda *a, **k: Socket())
    symbols = [f"X:S{i}" for i in range(5)] + ["X:NO", "X:SILENT"]
    found = tv.resolve(symbols, timeout=0.3, per_socket=3)
    assert sorted(found) == [f"X:S{i}" for i in range(5)] and all(found[s]["name"] == s for s in found) and Socket.opened == 3


def test_the_token_never_reaches_a_message(monkeypatch, capsys):
    monkeypatch.setenv("TV_AUTH_TOKEN", "aaa.bbb.ccc")
    loader.say("x", error="refused aaa.bbb.ccc")
    assert "aaa.bbb.ccc" not in capsys.readouterr().out


def test_expiry_and_ids():
    import base64
    body = base64.urlsafe_b64encode(json.dumps({"exp": 123}).encode()).decode().rstrip("=")
    assert loader.token_expiry(f"h.{body}.s") == 123 and loader.token_expiry("nonsense") is None and loader.token_expiry(None) is None
    assets = [{"cmc_id": 9, "rank": 2, "symbol": "frax"}, {"cmc_id": 5, "rank": 1, "symbol": "FRAX"}]
    assert loader.asset_ids(assets, "CRYPTO") == {5: "CRYPTO:FRAX", 9: "CRYPTO:CMC9"}
    # EXEC-CRYPTO-PAGES D2: an id is CLASS:CODE, 1 to 12 capital letters and digits; a ticker outside that carries the source's id
    odd = [{"cmc_id": 38590, "rank": 1, "symbol": "币安人生"}, {"cmc_id": 7, "rank": 2, "symbol": "a.b"}, {"cmc_id": 8, "rank": 3, "symbol": "ABCDEFGHIJKLM"},
           {"cmc_id": 1, "rank": 4, "symbol": " btc "}]
    ids = loader.asset_ids(odd, "CRYPTO")
    assert ids == {38590: "CRYPTO:CMC38590", 7: "CRYPTO:CMC7", 8: "CRYPTO:CMC8", 1: "CRYPTO:BTC"}
    rule = json.loads((pathlib.Path(__file__).resolve().parents[1] / "edge-bff" / "catalog" / "instrument_codes.json").read_text())["asset"]
    assert all(re.fullmatch(rule[1:-1], i) for i in ids.values()) and rule.endswith(":" + loader.CODE.pattern + "$")
    assert [loader.stitch_status(x) for x in (None, 1, 3, 51)] == ["unchecked", "ok", "flagged", "held"]


# ---- the loader against a real database, TradingView replaced by a table of bars ----

URL = os.environ.get("TEST_DATABASE_URL")
needs_db = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL is not set")


def venue(symbol, quote="USDT", first=D0, last=D0 + 9 * DAY):
    return {"symbol": symbol, "quote": quote, "first": first, "last": last}


@pytest.fixture
def db(monkeypatch, tmp_path):
    import psycopg
    conn = psycopg.connect(URL, autocommit=True)
    conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
    loader.migrate(conn)
    loader.migrate(conn)
    cut = D0 + 10 * DAY + 5 * 3600
    monkeypatch.setenv("LOADER_CUTOFF", datetime.fromtimestamp(cut, timezone.utc).isoformat())
    monkeypatch.setenv("LOADER_ALLOW_ANONYMOUS", "true")
    monkeypatch.setenv("LOADER_WORKERS", "3")
    monkeypatch.delenv("TV_AUTH_TOKEN", raising=False)
    monkeypatch.delenv("LOADER_ONLY", raising=False)
    monkeypatch.setattr(loader.time, "sleep", lambda s: None)
    cmc = [{"id": i, "cmcRank": i, "symbol": s, "name": s, "slug": s, "tags": ["memes"], "circulatingSupply": 5,
            "quotes": [{"price": 1.0, "marketCap": 5}]} for i, s in ((1, "AAA"), (2, "BBB"), (3, "CCC"))]
    base = {"tags": ["memes"], "price": 1.0, "skip": None}
    manifest = {"taken_at": "2026-12-24T00:00:00+00:00", "asset_class": "CRYPTO", "tiers": ["BINANCE", "GATE"], "quotes": {"BINANCE": ["USDT"], "GATE": ["USDT", "USD"]},
                "since": D0 - 100 * DAY, "cmc": cmc, "assets": [
        {**base, "cmc_id": 1, "rank": 1, "symbol": "AAA", "name": "A", "tv_id": "A", "pairs": [
            {**venue("BINANCE:AAAUSDT", first=D0 + 5 * DAY), "venue": "BINANCE", "role": "primary", "from": D0 + 6 * DAY, "to": None, "own_from": None},
            {**venue("GATE:AAAUSDT"), "venue": "GATE", "role": "prefix", "from": None, "to": D0 + 6 * DAY, "own_from": None}], "gap_pct": 3.0, "overlap_days": 4},
        {**base, "cmc_id": 2, "rank": 2, "symbol": "BBB", "name": "B", "tv_id": "B", "pairs": [
            {**venue("GATE:BBBUSDT"), "venue": "GATE", "role": "primary", "from": None, "to": None, "own_from": None}], "gap_pct": None, "overlap_days": None},
        {**base, "cmc_id": 3, "rank": 3, "symbol": "CCC", "name": "C", "tv_id": None, "pairs": [], "skip": "NOT_ON_TRADINGVIEW", "gap_pct": None,
         "overlap_days": None}]}
    loader.seed(conn, manifest)
    loader.seed(conn, manifest)

    def bars(symbol, tf, **_):
        step, first = tv.SECONDS[tf], D0 + (5 * DAY if symbol.startswith("BINANCE") else 0)
        price = 2.0 if symbol.startswith("BINANCE") else 1.0
        return [(t, price, price, price, price, step / 300.0) for t in range(first, cut + step, step)], "end"
    monkeypatch.setattr(tv, "fetch_bars", bars)
    monkeypatch.setattr(tv, "fetch_daily", lambda s, **k: bars(s, "1D"))
    yield conn
    conn.close()


@needs_db
def test_a_backfill_stitches_stops_at_the_cutoff_and_repeats_without_change(db):
    loader.backfill(URL, db, "r1")
    count = lambda: db.execute("SELECT count(*), max(ingestion_time) FROM asset_price").fetchone()  # noqa: E731
    rows = dict(db.execute("SELECT venue_symbol, count(*) FROM asset_price_view WHERE asset_id = 'CRYPTO:AAA' AND timeframe = '1D' GROUP BY 1").fetchall())
    assert rows == {"GATE:AAAUSDT": 6, "BINANCE:AAAUSDT": 4}
    last = dict(db.execute("SELECT timeframe, extract(epoch FROM max(bar_time))::bigint FROM asset_price GROUP BY 1").fetchall())
    cut = D0 + 10 * DAY + 5 * 3600
    assert all(last[tf] + tv.SECONDS[tf] <= cut < last[tf] + 2 * tv.SECONDS[tf] for tf in loader.STEPS)
    before = count()
    loader.backfill(URL, db, "r2")
    db.execute("DELETE FROM asset_load_log")
    loader.backfill(URL, db, "r3")
    assert count() == before


@needs_db
def test_a_failed_series_leaves_nothing_and_is_taken_again(db, monkeypatch):
    good = tv.fetch_bars
    monkeypatch.setattr(tv, "fetch_bars", lambda s, tf, **k: (_ for _ in ()).throw(TimeoutError("x")) if tf == "5m" else good(s, tf))
    loader.backfill(URL, db, "r1")
    assert db.execute("SELECT count(*) FROM asset_price WHERE timeframe = '5m'").fetchone()[0] == 0
    assert db.execute("SELECT count(*) FROM asset_load_log WHERE status = 'FAILED' AND timeframe = '5m'").fetchone()[0] == 3
    monkeypatch.setattr(tv, "fetch_bars", good)
    loader.backfill(URL, db, "r2")
    assert db.execute("SELECT count(DISTINCT asset_key) FROM asset_price WHERE timeframe = '5m'").fetchone()[0] == 2


@needs_db
def test_weeks_months_quality_and_report(db, capsys):
    loader.backfill(URL, db, "r1")
    loader.derive(db)
    weeks = db.execute("SELECT count(*), bool_and(extract(isodow FROM bar_time AT TIME ZONE 'UTC') = 1) FROM asset_price WHERE timeframe = '1W'").fetchone()
    assert weeks[0] > 0 and weeks[1]
    loader.quality(db)
    assert db.execute("SELECT count(*) FROM asset_price_quality WHERE status <> 'COMPLETE'").fetchone()[0] == 0
    capsys.readouterr()
    loader.report(db)
    out = [json.loads(x) for x in capsys.readouterr().out.splitlines()]
    assert {o["id"]: o["v"] for o in out if o["event"] == "asset"} == {"CRYPTO:AAA": "FAIL", "CRYPTO:BBB": "PASS"}   # AAA closes at 2.0, CMC says 1.0


@needs_db
def test_a_bad_token_stops_everything_without_failing_a_series(db, monkeypatch):
    monkeypatch.setattr(tv, "fetch_bars", lambda *a, **k: (_ for _ in ()).throw(tv.AuthError("no")))
    monkeypatch.setattr(tv, "fetch_daily", tv.fetch_bars)
    with pytest.raises(SystemExit):
        loader.backfill(URL, db, "r1")
    assert db.execute("SELECT count(*) FROM asset_load_log").fetchone()[0] == 0


def pair(symbol, quote="USDT"):
    return {"symbol": symbol, "venue": symbol.split(":")[0], "quote": quote}


def test_the_older_exchange_is_used_until_the_first_full_day_of_the_primary():
    daily = {"BINANCE:AUSDT": [day(i, 1.0) for i in range(5, 30)], "GATE:AUSDT": [day(i, 1.01) for i in range(8, 30)],
             "COINBASE:AUSDT": [day(i, 1.0) for i in range(20, 30)], "COINBASE:AUSD": [day(i, 1.03) for i in range(0, 30)]}
    plan = discover.plan_asset([pair("BINANCE:AUSDT"), pair("GATE:AUSDT"), pair("COINBASE:AUSDT"), pair("COINBASE:AUSD", "USD")], daily)
    role = {p["symbol"]: p for p in plan["pairs"]}
    assert role["COINBASE:AUSD"]["role"] == "prefix" and role["COINBASE:AUSD"]["to"] == role["BINANCE:AUSDT"]["from"] == D0 + 6 * DAY
    assert plan["gap_pct"] == 3.0 and role["GATE:AUSDT"]["role"] == "alternate"


def test_a_ticker_used_before_by_another_coin_is_cut_off():
    old = [day(i, 7.0) for i in range(0, 50)]
    assert discover.own_start(old + [day(i, 150.0) for i in range(60, 70)]) == D0 + 60 * DAY       # another coin after a hole
    assert discover.own_start(old + [day(i, 0.07) for i in range(50, 70)]) == D0 + 50 * DAY        # a redenomination
    assert discover.own_start(old + [day(i, 7.0) for i in range(145, 150)]) == D0 + 145 * DAY      # delisted for months
    carried = [(D0 + 50 * DAY, 7.0, 900.0, 7.0, 800.0, 1.0)] + [day(i, 800.0) for i in range(51, 70)]
    assert discover.own_start(old + carried) == D0 + 51 * DAY                                      # the open carries the old price
    crash = [(D0 + 50 * DAY, 7.0, 7.0, 0.001, 0.001, 1.0)] + [(D0 + i * DAY, 0.001, 0.001, 0.001, 0.001, 1.0) for i in range(51, 70)]
    assert discover.own_start(old + crash) is None                                                 # a traded collapse is history
    assert discover.own_start(old + [day(i, 6.0) for i in range(60, 70)]) is None                  # a quiet pair
    assert discover.own_start(old + [day(50, 0.003)] + [day(i, 7.0) for i in range(51, 70)]) is None   # one bad print


def test_a_long_hole_is_kept_when_nobody_else_has_the_days_and_the_coin_was_known():
    bars = [day(i, 7.0) for i in range(0, 200)] + [day(i, 7.0) for i in range(400, 420)]
    first = lambda added: discover.plan_asset([pair("HTX:TUSDT")], {"HTX:TUSDT": bars}, added)["pairs"][0]["first"]  # noqa: E731
    assert first(D0 - 5 * DAY) == D0 and first(D0 + 390 * DAY) == D0 + 400 * DAY


@needs_db
def test_a_dropped_coin_leaves_with_its_prices_and_does_not_come_back(db):
    """UD558: the user takes a coin out; the others keep every candle, and a later seed or backfill does not bring it back."""
    loader.backfill(URL, db, "r1")
    db.execute("INSERT INTO asset_silence (asset_key, venue_key, last_bar, silent_days, evidence) SELECT asset_key, venue_key, to_timestamp(0), 3, '{}' "
               "FROM asset_venue WHERE venue_symbol = 'GATE:BBBUSDT'")
    rest = db.execute("SELECT count(*), max(ingestion_time) FROM asset_price_view WHERE asset_id <> 'CRYPTO:BBB'").fetchone()
    manifest = {"asset_class": "CRYPTO", "since": D0, "assets": [{"tags": [], "price": 1.0, "gap_pct": None, "overlap_days": None, "cmc_id": 2, "rank": 2,
                                                                  "symbol": "BBB", "name": "B", "tv_id": "B", "skip": "DROPPED", "pairs": []}]}
    db.execute("SET ROLE asset_loader")
    loader.seed(db, manifest)
    db.execute("RESET ROLE")
    loader.seed(db, manifest)
    loader.backfill(URL, db, "r2")
    assert db.execute("SELECT status, status_reason FROM asset_catalog WHERE cmc_id = 2").fetchone() == ("skipped", "DROPPED")
    for table in ("asset_price", "asset_venue", "asset_load_log", "asset_silence"):
        assert db.execute(f"SELECT count(*) FROM {table} JOIN asset_catalog USING (asset_key) WHERE cmc_id = 2").fetchone()[0] == 0, table
    assert db.execute("SELECT count(*), max(ingestion_time) FROM asset_price_view").fetchone() == rest


def test_the_exchange_that_really_trades_is_chosen():
    """UD565: neither the first of the order that hardly trades, nor empty candles, nor a bot's cents, nor an unproven venue."""
    now, week = D0 + 7 * DAY, discover.WEEK // 300
    bars = lambda every, value=100.0, price=1.0, empty=0: [(D0 + i * 300, price, price, price, price, 0.0 if i % 10 < empty else value)  # noqa: E731
                                                           for i in range(0, week, every)]
    w = {"KUCOIN:A": bars(20), "OKX:A": bars(1, value=0.001), "GATE:A": bars(1), "BITGET:A": bars(1, empty=6), "HTX:A": bars(1, value=1e6), "KRAKEN:A": bars(1)}
    pick = lambda order, current=None, **more: discover.traded(order, {**w, **more}, now, current)  # noqa: E731
    assert pick(["KUCOIN:A", "OKX:A", "GATE:A", "KRAKEN:A", "HTX:A"]) == "GATE:A"
    assert pick(["KUCOIN:A", "BITGET:A", "HTX:A"]) is None
    assert pick(["KUCOIN:A", "GATE:A", "KRAKEN:A", "HTX:A"], **{"GATE:A": bars(1, price=1.1)}) == "KRAKEN:A"          # its price is apart all week
    odd = bars(1)[:-1] + [(now - 300, 1.0, 1.2, 1.0, 1.2, 100.0)]
    assert pick(["GATE:A", "KRAKEN:A"], **{"GATE:A": odd}) == "GATE:A"                                              # one print proves nothing
    assert pick(["KUCOIN:A", "GATE:A"], "KUCOIN:A", **{"KUCOIN:A": bars(20, value=1e4)}) is None                     # it would trade less than now
    order = [pair("KUCOIN:A"), pair("GATE:A")]
    discover.prefer(order, "GATE:A")
    assert [p["symbol"] for p in order] == ["GATE:A", "KUCOIN:A"]


def test_an_exchange_is_used_from_where_its_intraday_history_begins():
    days, four = [day(i) for i in range(100)], [(D0 + 60 * DAY + 4 * 3600 * i, 1, 1, 1, 1, 1) for i in range(9)]
    assert discover.from_intraday(days, four, "server_end")[0][0] == D0 + 60 * DAY
    assert discover.from_intraday(days, four, "server_limit") == days                      # the source has more, it only gives no more
    assert discover.from_intraday(days, [day(2)], "server_end") == days


def moving(symbol="GATE:AAAUSDT", old="BINANCE:AAAUSDT"):
    return {"asset_class": "CRYPTO", "since": D0 - 100 * DAY, "assets": [
        {"cmc_id": 1, "symbol": "AAA", "skip": None, "gap_pct": None, "overlap_days": None, "moved_from": old, "pairs": [
            {**venue(symbol), "venue": symbol.split(":")[0], "role": "primary", "from": None, "to": None, "own_from": None},
            {**venue("BINANCE:AAAUSDT"), "venue": "BINANCE", "role": "alternate", "from": None, "to": None, "own_from": None}]}]}


@needs_db
def test_a_coin_moves_whole_and_only_once(db, monkeypatch):
    loader.backfill(URL, db, "r1")
    loader.derive(db)
    rest = db.execute("SELECT count(*), max(ingestion_time) FROM asset_price_view WHERE asset_id = 'CRYPTO:BBB'").fetchone()
    db.execute("SET ROLE asset_loader")
    loader.move(db, moving(), "m1")
    assert db.execute("SELECT count(*), max(ingestion_time) FROM asset_price_view WHERE asset_id = 'CRYPTO:BBB'").fetchone() == rest
    loader.derive(db)
    db.execute("RESET ROLE")
    rows = db.execute("SELECT timeframe, count(*), count(DISTINCT venue_symbol), min(venue_symbol), min(close), max(close) FROM asset_price_view "
                      "WHERE asset_id = 'CRYPTO:AAA' GROUP BY 1").fetchall()
    assert {r[0] for r in rows} == {*loader.STEPS, "1W"} and all(r[2:] == (1, "GATE:AAAUSDT", 1.0, 1.0) for r in rows)
    assert dict((r[0], r[1]) for r in rows)["1D"] == 10
    before = db.execute("SELECT count(*), max(ingestion_time) FROM asset_price").fetchone()
    monkeypatch.setattr(tv, "fetch_bars", lambda *a, **k: (_ for _ in ()).throw(AssertionError("read again")))
    loader.move(db, moving(), "m2")
    loader.move(db, moving("KRAKEN:AAAUSD", old="BYBIT:AAAUSDT"), "m3")           # the user's button moved it elsewhere since
    assert db.execute("SELECT count(*), max(ingestion_time) FROM asset_price").fetchone() == before


@needs_db
def test_a_coin_that_cannot_move_keeps_everything(db, monkeypatch, capsys):
    loader.backfill(URL, db, "r1")
    state = lambda: (db.execute("SELECT count(*), max(ingestion_time) FROM asset_price").fetchone(), db.execute("SELECT * FROM asset_venue ORDER BY 1").fetchall())  # noqa: E731
    before, good = state(), tv.fetch_bars
    monkeypatch.setattr(tv, "fetch_bars", lambda s, tf, **k: (_ for _ in ()).throw(TimeoutError("x")) if tf == "4h" else good(s, tf))
    loader.move(db, moving(), "m1")
    monkeypatch.setattr(tv, "fetch_bars", good)
    daily = tv.fetch_daily
    monkeypatch.setattr(tv, "fetch_daily", lambda s, **k: (daily(s)[0][4:], "end"))
    loader.move(db, moving(), "m2")
    monkeypatch.setattr(tv, "fetch_daily", daily)
    monkeypatch.setattr(tv, "fetch_bars", lambda s, tf, **k: (good(s, tf)[0][30 if tf == "4h" else 0:], "server_end"))
    loader.move(db, moving(), "m3")
    out = capsys.readouterr().out
    assert "TimeoutError" in out and "shorter_history" in out and "4h starts late" in out and state() == before
    monkeypatch.delenv("LOADER_ALLOW_ANONYMOUS")
    with pytest.raises(SystemExit):
        loader.move(db, moving(), "m4")
    assert state() == before


@needs_db
def test_a_coin_found_later_is_activated_and_the_rest_stays(db):
    before = db.execute("SELECT asset_key, asset_id FROM asset_catalog ORDER BY 1").fetchall()
    venues = db.execute("SELECT * FROM asset_venue ORDER BY 1").fetchall()
    base = {"tags": [], "price": 1.0, "gap_pct": None, "overlap_days": None}
    loader.seed(db, {"asset_class": "CRYPTO", "since": D0, "assets": [
        {**base, "cmc_id": 2, "rank": 2, "symbol": "BBB", "name": "B", "tv_id": None, "skip": "AMBIGUOUS", "pairs": []},
        {**base, "cmc_id": 3, "rank": 3, "symbol": "CCC", "name": "C", "tv_id": "OLDC", "skip": None, "pairs": [
            {**venue("GATE:OLDCUSDT"), "venue": "GATE", "role": "primary", "from": None, "to": None, "own_from": None}]}]})
    assert db.execute("SELECT asset_key, asset_id FROM asset_catalog ORDER BY 1").fetchall() == before
    assert db.execute("SELECT DISTINCT status, status_reason FROM asset_catalog").fetchall() == [("active", None)]
    after = db.execute("SELECT * FROM asset_venue ORDER BY 1").fetchall()
    assert after[:-1] == venues and after[-1][3] == "GATE:OLDCUSDT"


def test_the_cache_is_dropped_after_a_run_and_never_fails_it(db, monkeypatch, capsys):
    """UD562 A: twice when nothing works, waits while a job holds an advisory lock, and only the owner may call it."""
    waits, pause = [], loader.time.sleep
    monkeypatch.setattr(loader.time, "sleep", lambda s: (waits.append(s), pause(0.1)))   # 30: an autovacuum of the tests before it still works; that wait is the rule itself
    loader.evict(db)
    assert [w for w in waits if w != 30] == [75] and capsys.readouterr().out.count('"evicted":true') == 2
    with psycopg.connect(URL, autocommit=True) as job:
        job.execute("SELECT pg_advisory_lock(1)")
        loader.evict(db, wait=-1)
        assert '"reason":"job"' in capsys.readouterr().out
        job.execute("SET ROLE asset_loader")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            job.execute("SELECT public.evict_file_cache()")
        loader.evict(job)
    assert '"cache_failed"' in capsys.readouterr().out
