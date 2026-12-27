"""EXEC-ASSET-DERIVATIVES, the live service. Binance's messages in the form the streams gave on 2026-12-26; TradingView, the public spot address
and the daily files are played by `World`."""
import json
import os
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import psycopg
import pytest

import archive
import derivatives as d
import loader
import tv
import worker
from test_derivatives import Archive
from worker import DAY, HOUR, State, stamp

T = int(datetime(2026, 12, 27, 10, tzinfo=timezone.utc).timestamp())       # the hour under test opens here
D0 = T // DAY * DAY
PG = os.environ.get("TEST_DATABASE_URL")
needs_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL is not set")


def kline(t, volume=10.0, closed=False, at=None, symbol="XUSDT", close=1.0):
    return {"e": "kline", "E": int((at or t + HOUR) * 1000), "s": symbol, "k": {"t": t * 1000, "x": closed, "o": "1", "h": "1.1", "l": "0.9", "c": str(close), "v": str(volume),
            "q": str(volume), "n": 7, "V": str(volume * 0.6), "Q": str(volume * 0.6)}}


def mark(at, rate, following, symbol="XUSDT"):
    return {"e": "markPriceUpdate", "E": int(at * 1000), "s": symbol, "r": str(rate), "T": following * 1000}


def forced(at, side, amount, price, symbol="XUSDT"):
    return {"e": "forceOrder", "E": int(at * 1000), "o": {"s": symbol, "S": side, "z": str(amount), "ap": str(price), "T": int(at * 1000)}}


def hear(state, start, end, step=1):
    for t in range(int(start), int(end), step):
        state.take("F", 0, mark(t, 0.0001, D0 + 2 * DAY), t)


# ---- what the lines have seen ----

def test_the_close_seen_by_one_line_stays():
    s = State(T)
    s.take("F", 0, kline(T, 10, True, T + HOUR + 0.2), T + HOUR + 0.3)
    s.take("F", 0, kline(T, 9.9, False, T + HOUR + 0.9), T + HOUR + 1)      # the other line, later and not closed
    assert s.hour("F", "XUSDT", T)[0] and s.hour("F", "XUSDT", T)[2][4] == 10


def test_a_settlement_is_the_last_rate_before_its_time_once_for_both_lines():
    s, due = State(T), T + HOUR
    for at, rate, following in ((due - 2, 0.0001, due), (due - 1, 0.0002, due), (due - 1, 0.0002, due), (due + 1, 0.0009, due + 4 * HOUR), (due - 0.5, 0.0003, due),
                                (due + 2, 0.0008, due + 4 * HOUR)):
        s.take("F", 0, mark(at, rate, following), at)
    assert s.settled == {("XUSDT", due): (0.0002, 4)}


def test_a_settlement_nobody_heard_is_left_to_tradingview():
    s, due = State(T), T + HOUR
    s.take("F", 0, mark(due - 300, 0.0001, due), due - 300)
    s.take("F", 0, mark(due + 300, 0.0009, due + 8 * HOUR), due + 300)
    assert not s.settled
    assert worker.settlements(s, {"contract": "XUSDT"}, (due - 8 * HOUR, 8), due + 600) == [due]


def test_a_longer_interval_makes_no_settlement_of_its_own():
    """4 hours became 8: the stream shows the later time as the next one"""
    s = State(T)
    s.take("F", 0, mark(T + 1, 0.0001, T + 8 * HOUR), T + 1)
    assert worker.settlements(s, {"contract": "XUSDT"}, (T, 4), T + 5 * HOUR) == []
    assert worker.settlements(State(T), {"contract": "XUSDT"}, (T, 4), T + 9 * HOUR) == [T + 4 * HOUR, T + 8 * HOUR]


def test_an_hour_is_dark_only_when_no_line_heard():
    s = State(T - 100)
    hear(s, T - 100, T + 100)
    hear(s, T + 50, T + 200)                                                # one line stopped at 100, the other went on
    assert s.dark == {(0, T - HOUR)}                                        # the hour it began in
    hear(s, T + 220, T + 230)
    assert (0, T) in s.dark


def test_the_connections_stay_under_binances_limit_and_name_any_pair():
    items = [{"contract": f"C{i}USDT", "pair": "币安人生USDT" if i == 0 else None} for i in range(130)]
    got = worker.addresses(items)
    assert [(m, p) for m, p, _ in got] == [("F", 0), ("S", 0), ("F", 1), ("F", 2)] and [items[i]["part"] for i in (0, 60, 129)] == [0, 1, 2]
    assert all(len(u.split("streams=")[1].split("/")) <= 200 and u.isascii() for *_, u in got) and urllib.parse.unquote(got[1][2]).endswith("币安人生usdt@kline_1h")


def test_the_lines_renew_at_different_minutes_and_none_near_the_hour():
    a, b = worker.RENEW_AT.values()
    assert a != b and all(5 <= m <= 54 for m in (a, b)) and worker.RENEW_S < 23 * HOUR


def test_a_broken_connection_is_opened_again(monkeypatch):
    s, opened = State(T), []

    class Socket:
        def __init__(self, texts):
            self.texts = texts

        def recv(self):
            if not self.texts:
                raise ConnectionResetError
            return json.dumps({"stream": "x", "data": self.texts.pop(0)})

        def close(self):
            pass

    def connect(url, **k):
        opened.append(url)
        return Socket([kline(T, len(opened), at=T + len(opened))])
    monkeypatch.setattr(worker, "create_connection", connect)
    monkeypatch.setattr(worker.time, "sleep", lambda n: None)
    worker.listen(s, "A", "F", 0, "u", until=lambda: len(opened) == 3)
    assert len(opened) == 3 and s.lost == 2 and s.hour("F", "XUSDT", T)[2][4] == 2


def test_the_work_after_an_hour_reaches_past_both_readings():
    when = [t - T for t, whole, _ in worker.jobs(T) if whole]
    assert any(130 < t < 338 for t in when) and any(338 < t < 600 for t in when) and max(when) < HOUR and sum(f for *_, f in worker.jobs(T)) == 1


# ---- the database ----

class World(Archive):
    """TradingView's series by name, the public spot address and the archive's files"""

    def __init__(self):
        super().__init__()
        self.series, self.spot = {}, {}

    def fetch_bars(self, symbol, timeframe, since, **k):
        name = symbol.split(".P")[1]
        if name not in self.series:
            raise tv.SymbolError(symbol)
        return [(t, *b) for t, b in sorted(self.series[name].items())], "x"

    def __call__(self, url):
        if url.startswith(worker.SPOT_API):
            q = dict(urllib.parse.parse_qsl(url.split("?")[1]))
            return json.dumps([[t * 1000, *map(str, b[:5]), 0, str(b[5]), b[6], str(b[7]), str(b[8]), "0"] for t, b in sorted(self.spot.items())
                               if int(q["startTime"]) <= t * 1000 <= int(q["endTime"])]).encode()
        return super().__call__(url)


@pytest.fixture
def world(monkeypatch):
    w = World()
    monkeypatch.setattr(archive, "get", w)
    monkeypatch.setattr(tv, "fetch_bars", w.fetch_bars)
    monkeypatch.setenv("DATABASE_URL", PG or "")
    return w


def flat(value, volume=0.0):
    return (value, value, value, value, volume)


def bar(volume=10.0, close=1.0):
    return (1.0, 1.1, 0.9, close, volume, volume, 7, volume * 0.6, volume * 0.6)


@pytest.fixture
def conn():
    """Coin X, a contract of 1000 coins with a Binance spot pair; Binance's files are read up to the hour under test's day."""
    with psycopg.connect(PG, autocommit=True) as c:
        c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
        loader.migrate(c)
        c.execute("INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, status) VALUES ('CRYPTO:X','CRYPTO','X','X','24/7 UTC','active')")
        c.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) VALUES (1,'BINANCE','BINANCE:XUSDT','USDT','primary')")
        c.execute("INSERT INTO asset_derivative_contract (asset_key, venue, contract, quote_currency, multiplier, history_since, status) VALUES (1,'BINANCE','1000XUSDT','USDT',1000,'2025-01-01','active')")
        for name, last in (("FUTURES_1H", D0 - HOUR), ("SPOT_TAKER_1H", D0 - HOUR), ("FUNDING", D0 - 27 * DAY - 8 * HOUR)):
            c.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, last_time) VALUES ('h',1,%s,'x',%s,'SUCCESS',%s)", (name, stamp(D0), stamp(last)))
        c.execute("INSERT INTO asset_funding_rate VALUES (%s, 0.0001, now(), 1, 8)", (stamp(D0 + 8 * HOUR),))
        c.execute("SET ROLE asset_loader")
        yield c


def rows(c, columns, table="asset_derivative_1h", since=D0):
    return {r[0]: r[1:] for r in c.execute(f"SELECT extract(epoch FROM bar_time)::bigint, {columns} FROM {table} WHERE bar_time >= %s ORDER BY 1", (stamp(since),))}


def one_hour(s, t=T):
    """a whole hour with both markets, heard every 5 seconds from before it"""
    hear(s, t - 60, t + HOUR + 5, 5)
    s.take("F", 0, kline(t, 10, True, symbol="1000XUSDT"), t + HOUR + 1)
    s.take("S", 0, kline(t, 20, True), t + HOUR + 1)


@needs_pg
def test_a_closed_hour_is_stored_per_coin_with_its_liquidations(conn, world):
    items, s = worker.scope(conn), State(T - 60)
    one_hour(s)
    for x in (forced(T + 5, "SELL", 2, 1.0, "1000XUSDT"), forced(T + 5, "SELL", 2, 1.0, "1000XUSDT"), forced(T + 9, "BUY", 3, 2.0, "1000XUSDT")):     # one twice: both lines
        s.take("F", 0, x, T + HOUR + 1)
    assert worker.write_closed(conn, s, items, T + HOUR + 12)["futures"] == 1
    assert rows(conn, "close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt") == {T: (0.001, 10000.0, 10.0, 7, 6000.0, 6.0)}
    assert rows(conn, "volume, taker_buy_volume, venue_key", "asset_taker_1h") == {T: (20.0, 12.0, 1)}
    assert rows(conn, "long_volume, short_volume, long_usdt, short_usdt", "asset_liquidation_1h") == {T: (2000.0, 3000.0, 2.0, 6.0)}
    assert conn.execute("SELECT liquidated_long_volume, liquidated_short_usdt FROM asset_derivative_view").fetchone() == (2000.0, 6.0)
    assert not any(worker.write_closed(conn, s, items, T + HOUR + 90).values())


@needs_pg
def test_an_hour_without_a_liquidation_is_a_row_of_zeros_and_one_not_heard_whole_is_none(conn, world):
    items, s = worker.scope(conn), State(T + 100)
    hear(s, T + 100, T + 2 * HOUR + 5, 5)
    worker.write_closed(conn, s, items, T + 2 * HOUR + 12)
    assert rows(conn, "long_volume, short_volume", "asset_liquidation_1h") == {T + HOUR: (0.0, 0.0)}


@needs_pg
def test_an_hour_still_open_is_not_stored(conn, world):
    items, s = worker.scope(conn), State(T)
    s.take("F", 0, kline(T, 10, False, T + 1800, "1000XUSDT"), T + 1800)
    assert worker.write_closed(conn, s, items, T + HOUR + 12)["futures"] == 0
    s.take("F", 0, kline(T, 10, True, symbol="1000XUSDT"), T + HOUR)
    assert worker.write_closed(conn, s, items, T + HOUR + 3)["futures"] == 0                 # the other line may still say more


@needs_pg
def test_open_interest_and_ratio_are_the_next_candles_open(conn, world):
    items, s = worker.scope(conn), State(T - 60)
    one_hour(s)
    world.series = {"": {}, "_OI": {T: (5, 5, 5, 99, 0), T + HOUR: (7, 9, 7, 9, 0)}, "_LSR": {T: flat(3)}, "_LQBUY": {}, "_LQSELL": {}, "_FR": {}}
    with ThreadPoolExecutor(2) as pool:
        worker.write_closed(conn, s, items, T + HOUR + 12)
        worker.fill(conn, pool, s, items, T + HOUR + 150)
        assert rows(conn, "open_interest, open_interest_usdt, global_account_ratio")[T] == (7000.0, 7.0, None)      # the ratio's candle has not come yet
        world.series["_LSR"][T + HOUR] = flat(1.5)
        assert worker.fill(conn, pool, s, items, T + HOUR + 390)["ratio"] == 1
    assert rows(conn, "open_interest, global_account_ratio")[T] == (7000.0, 1.5)
    assert conn.execute("SELECT global_short_pct FROM asset_derivative_view").fetchone()[0] == 40.0


@needs_pg
def test_what_a_stop_left_open_is_filled(conn, world):
    """nothing was heard since midnight: spot whole from Binance, futures from TradingView without the taker buy, the settled rate too"""
    hours = range(D0, T + HOUR, HOUR)
    world.spot = {t: bar(20.0) for t in hours} | {T + HOUR: bar(1.0)}
    world.series = {"": {t: (1.0, 1.1, 0.9, 1.0, 10.0) for t in hours if t != D0 + HOUR} | {D0 + HOUR: flat(1.0), T + HOUR: flat(1.0, 5.0)},
                    "_OI": {t: flat(7) for t in (*hours, T + HOUR)}, "_LSR": {t: flat(2) for t in (*hours, T + HOUR)},
                    "_LQBUY": {T: flat(1.0, 3.0)}, "_LQSELL": {T - HOUR: flat(1.0, 2.0)}, "_FR": {D0: flat(0.0005)}}
    conn.execute("DELETE FROM asset_funding_rate")
    conn.execute("INSERT INTO asset_funding_rate VALUES (%s, 0.0001, now(), 1, 8)", (stamp(D0),))
    items, s = worker.scope(conn), State(T + HOUR + 60)
    with ThreadPoolExecutor(2) as pool:
        worker.fill(conn, pool, s, items, T + HOUR + 400)
        assert not worker.fill(conn, pool, s, items, T + HOUR + 460)
    got = rows(conn, "close, volume, taker_buy_volume, trades, open_interest, global_account_ratio")
    assert got.keys() == set(hours) - {D0 + HOUR} and set(got.values()) == {(0.001, 10000.0, None, None, 7000.0, 2.0)}          # the hour without a trade has no row
    assert rows(conn, "volume, taker_buy_volume", "asset_taker_1h") == {t: (20.0, 12.0) for t in hours}
    forced = rows(conn, "long_volume, short_volume, long_usdt", "asset_liquidation_1h")
    assert forced[T] == (0.0, 3000.0, None) and forced[T - HOUR] == (2000.0, 0.0, None) and forced[D0] == (0.0, 0.0, None)
    assert conn.execute("SELECT extract(epoch FROM funding_time)::bigint, rate FROM asset_funding_rate ORDER BY 1").fetchall()[1:] == [(D0 + 8 * HOUR, 0.0005)]
    assert conn.execute("SELECT count(*), count(delta), max(cvd) FROM asset_cvd_view WHERE market = 'FUTURES'").fetchone() == (len(got), 0, None)


@needs_pg
def test_a_quiet_coin_whose_close_never_came_is_whole_when_the_volume_agrees(conn, world):
    items, s = worker.scope(conn), State(T)
    s.take("F", 0, kline(T, 10, False, T + 1800, "1000XUSDT"), T + 1800)
    s.take("F", 0, kline(T + HOUR, 10, False, T + HOUR + 1800, "1000XUSDT"), T + HOUR + 1800)
    world.series = {"": {T: (1.0, 1.1, 0.9, 1.0, 10.0), T + HOUR: (1.0, 1.1, 0.9, 1.0, 10.5)}}
    with ThreadPoolExecutor(2) as pool:
        worker.fill(conn, pool, s, items, T + 2 * HOUR + 150)
    assert rows(conn, "volume, taker_buy_volume") == {T: (10000.0, 6000.0), T + HOUR: (10500.0, None)}


@needs_pg
def test_no_answer_leaves_the_hour_for_the_next_time(conn, world):
    items, s = worker.scope(conn), State(T)
    with ThreadPoolExecutor(2) as pool:
        assert worker.fill(conn, pool, s, items, T + HOUR + 150) == {}
        world.series = {"_LQBUY": {}}                                       # one side alone says nothing of the hour
        assert worker.fill(conn, pool, s, items, T + HOUR + 390) == {}
    assert not rows(conn, "close") and not rows(conn, "long_volume", "asset_liquidation_1h")


def day_files(w, start, volume=10.0, quiet=()):
    hours = {t: bar(0.0 if t in quiet else volume) for t in range(start, start + DAY, HOUR)}
    w.candles(d.FUTURES, "1000XUSDT", hours, "2000-01")
    w.candles(d.SPOT, "XUSDT", hours, "2000-01")
    w.metrics("1000XUSDT", start, start + DAY, lambda t: "8.0,8.0,1.5,1.25,2.5,1.1")


@needs_pg
def test_the_daily_file_replaces_the_live_hours_and_adds_the_top_traders(conn, world):
    items, now = worker.scope(conn), D0 + DAY + 9 * HOUR
    live = [worker.futures_row(items[0], t, bar(9.0)) for t in range(D0, D0 + DAY + 2 * HOUR, HOUR)]
    worker.many(conn, worker.INSERT_1H, live)
    conn.execute("UPDATE asset_derivative_1h SET open_interest = 4000, global_account_ratio = 2")
    with ThreadPoolExecutor(2) as pool:
        assert worker.correct(conn, pool, items, now) == 0                  # no file yet
        day_files(world, D0, quiet=(D0 + 5 * HOUR,))
        assert worker.correct(conn, pool, items, now) == 2                  # futures and spot
        got = rows(conn, "volume, open_interest, global_account_ratio, top_account_ratio, top_position_ratio")
        assert got[D0] == (10000.0, 8000.0, 2.5, 1.5, 1.25) and D0 + 5 * HOUR not in got
        assert got[D0 + DAY - HOUR] == (10000.0, 4000.0, 2.0, None, None)   # its reading is the first line of the next day's file
        assert got[D0 + DAY] == (9000.0, 4000.0, 2.0, None, None)           # today stays live
        facts = conn.execute("SELECT facts FROM asset_derivative_log WHERE dataset = 'FUTURES_1H' ORDER BY load_id DESC LIMIT 1").fetchone()[0]
        assert facts["hours"] == facts["hours_live"] == 23 and facts["volume_off_pct"] == 10.0 and facts["open_interest_off_pct"] == 50.0
        assert len(rows(conn, "volume", "asset_taker_1h")) == 23
        assert worker.correct(conn, pool, worker.scope(conn), now) == 0     # read back from the log: nothing twice
        day_files(world, D0 + DAY)
        worker.correct(conn, pool, items, now + DAY)
    assert rows(conn, "top_account_ratio")[D0 + DAY - HOUR] == (1.5,)
    assert conn.execute("SELECT count(*) FROM asset_derivative_quality").fetchone()[0] == 2


@needs_pg
def test_a_months_funding_file_replaces_the_live_rates(conn, world):
    """December's file on 1 January: 8-hour settlements where the live ones had another rate and one too many"""
    items, january = worker.scope(conn), int(datetime(2027, 1, 1, tzinfo=timezone.utc).timestamp())
    december = int(datetime(2026, 12, 1, tzinfo=timezone.utc).timestamp())
    conn.execute("DELETE FROM asset_funding_rate")
    with conn.cursor() as cur:
        cur.executemany("INSERT INTO asset_funding_rate VALUES (%s, 0.5, now(), 1, 8)", [(stamp(t),) for t in range(december, january + 9 * HOUR, 8 * HOUR)] + [(stamp(D0 + HOUR),)])
    items[0]["until"] = items[0]["spot_until"] = january
    with ThreadPoolExecutor(2) as pool:
        assert worker.correct(conn, pool, items, january + 7 * HOUR) == 0
        world.funding("1000XUSDT", "2026-12", [(t * 1000 + 3, 8, 0.0001) for t in range(december, january, 8 * HOUR)])
        assert worker.correct(conn, pool, items, january + 8 * HOUR) == 1 and worker.correct(conn, pool, items, january + 9 * HOUR) == 0
    assert conn.execute("SELECT count(*), count(*) FILTER (WHERE rate = 0.5), min(funding_time) FILTER (WHERE rate = 0.5) FROM asset_funding_rate").fetchone() == (95, 2, stamp(january))


@needs_pg
def test_a_pair_in_any_script_is_read_everywhere_and_one_bad_file_stops_nobody(conn, world, monkeypatch):
    """币安人生USDT: TradingView has its Latin name, Binance's address needs it percent encoded (it ended the service on the first of a month)"""
    asked, real, seen = [], world.fetch_bars, []
    conn.execute("UPDATE asset_derivative_contract SET contract = '币安人生USDT', multiplier = 1")
    items = worker.scope(conn)
    monkeypatch.setattr(tv, "fetch_bars", lambda symbol, *a, **k: asked.append(symbol) or real(symbol, *a, **k))
    worker.bars(items[0], "_OI", D0)
    assert asked == ["BINANCE:BIANRENSHENGUSDT.P_OI"]
    monkeypatch.undo()

    def urlopen(request, timeout):
        seen.append(request.full_url)
        raise UnicodeError if "fundingRate" in request.full_url else archive.urllib.error.HTTPError(request.full_url, 404, "", {}, None)
    monkeypatch.setattr(archive.urllib.request, "urlopen", urlopen)
    with ThreadPoolExecutor(2) as pool:
        assert worker.correct(conn, pool, items + [dict(items[0])], int(datetime(2027, 1, 2, tzinfo=timezone.utc).timestamp())) == 0
    assert all(u.isascii() for u in seen) and sum("fundingRate" in u for u in seen) == 2


@needs_pg
def test_the_quality_of_the_touched_months_equals_a_whole_count(conn, world):
    start = int(datetime(2026, 11, 20, 5, tzinfo=timezone.utc).timestamp())
    item = worker.scope(conn)[0]
    hours = [t for t in range(start, D0 + 9 * HOUR, HOUR) if t not in (D0 - 30 * DAY, D0 - DAY, int(datetime(2026, 12, 1, tzinfo=timezone.utc).timestamp()))]
    worker.many(conn, worker.INSERT_1H, [worker.futures_row(item, t, bar()) for t in hours])
    worker.many(conn, worker.INSERT_SPOT, [worker.spot_row(item, t, bar()) for t in hours])
    read = lambda: conn.execute("SELECT asset_key, dataset, month, hours_expected, hours, open_interest_hours, status, remark FROM asset_derivative_quality ORDER BY 1, 2, 3").fetchall()   # noqa: E731
    d.quality(conn)
    whole = read()
    assert len(whole) == 4
    conn.execute("UPDATE asset_derivative_quality SET hours = 1 WHERE month = '2026-12-01'")
    d.quality(conn, stamp(D0))
    assert read() == whole
    conn.execute("DELETE FROM asset_derivative_quality")
    d.quality(conn, stamp(start))
    assert read() == whole


@needs_pg
def test_a_tick_keeps_what_a_database_away_could_not_take(conn, world, monkeypatch):
    items, s = worker.scope(conn), State(T - 60)
    one_hour(s)
    monkeypatch.setenv("DATABASE_URL", "postgresql://nobody@127.0.0.1:1/none")
    with ThreadPoolExecutor(2) as pool:
        with pytest.raises(psycopg.Error):
            worker.tick(s, items, pool, T + HOUR + 12, False, False)
        monkeypatch.setenv("DATABASE_URL", PG)
        worker.tick(s, items, pool, T + 3 * HOUR, False, False)
    assert T in rows(conn, "taker_buy_volume")


@needs_pg
def test_a_coin_without_history_or_binance_spot_is_left_alone(conn, world):
    conn.execute("DELETE FROM asset_derivative_log WHERE dataset = 'SPOT_TAKER_1H'")
    assert worker.scope(conn)[0]["pair"] is None
    conn.execute("DELETE FROM asset_derivative_log")
    assert worker.scope(conn) == []


@needs_pg
def test_the_services_own_login_is_enough(conn, world, monkeypatch):
    """the login `prepare` makes writes a whole round, the daily files and the quality table included"""
    import daily
    monkeypatch.setenv("ASSET_FEED_PASSWORD", "q" * 32)
    conn.execute("RESET ROLE")
    daily.prepare(conn)
    monkeypatch.setenv("DATABASE_URL", psycopg.conninfo.make_conninfo(PG, user="asset_feed_login", password="q" * 32))
    items, s = worker.scope(conn), State(T - 60)
    one_hour(s)
    day_files(world, D0)
    with ThreadPoolExecutor(2) as pool:
        worker.tick(s, items, pool, D0 + DAY + 9 * HOUR, True, True)
    assert rows(conn, "top_account_ratio")[T] == (1.5,) and conn.execute("SELECT count(*) FROM asset_derivative_quality").fetchone()[0] == 2
