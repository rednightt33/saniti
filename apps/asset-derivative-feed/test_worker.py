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
from worker import DAY, HOUR, STEP, State, stamp

T = int(datetime(2026, 12, 27, 10, tzinfo=timezone.utc).timestamp())       # the candle under test opens here
D0 = T // DAY * DAY
PG, REDIS = os.environ.get("TEST_DATABASE_URL"), os.environ.get("TEST_REDIS_URL")
needs_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL is not set")


def kline(t, volume=10.0, closed=False, at=None, symbol="XUSDT", close=1.0):
    return {"e": "kline", "E": int((at or t + STEP) * 1000), "s": symbol, "k": {"t": t * 1000, "x": closed, "o": "1", "h": "1.1", "l": "0.9", "c": str(close), "v": str(volume),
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
    s.take("F", 0, kline(T, 10, True, T + STEP + 0.2), T + STEP + 0.3)
    s.take("F", 0, kline(T, 9.9, False, T + STEP + 0.9), T + STEP + 1)      # the other line, later and not closed
    assert s.candle("F", "XUSDT", T)[0] and s.candle("F", "XUSDT", T)[2][4] == 10


def test_a_settlement_is_the_last_rate_before_its_time_once_for_both_lines():
    s, due = State(T), T + HOUR
    for at, rate, following in ((due - 2, 0.0001, due), (due - 1, 0.0002, due), (due - 1, 0.0002, due), (due + 1, 0.0009, due + 4 * HOUR), (due - 0.5, 0.0003, due),
                                (due + 2, 0.0008, due + 4 * HOUR)):
        s.take("F", 0, mark(at, rate, following), at)
    assert s.settled == {("XUSDT", due): (0.0002, 4)}


def test_a_settlement_is_for_the_hours_before_it_and_not_for_those_after():
    """8 hours became 4 (check round 2026-12-30, B3-3): the last payment of 8 hours was written as one of 4, twice its yearly rate"""
    s, first = State(T), T + HOUR
    for due, following, rate in ((first, first + 8 * HOUR, 0.0001), (first + 8 * HOUR, first + 12 * HOUR, 0.0001), (first + 12 * HOUR, first + 16 * HOUR, 0.00005)):
        s.take("F", 0, mark(due - 1, rate, due), due - 1)
        s.take("F", 0, mark(due + 1, rate, following), due + 1)
    assert [s.settled["XUSDT", first + h * HOUR] for h in (0, 8, 12)] == [(0.0001, 8), (0.0001, 8), (0.00005, 4)]
    q = State(T)                                                # away over a settlement: how long the next one is for is only known from the one after it
    q.take("F", 0, mark(first - 600, 0.0001, first), first - 600)
    q.take("F", 0, mark(first + 600, 0.0001, first + 4 * HOUR), first + 600)
    q.take("F", 0, mark(first + 4 * HOUR - 1, 0.0002, first + 4 * HOUR), first + 4 * HOUR - 1)
    q.take("F", 0, mark(first + 4 * HOUR + 1, 0.0002, first + 8 * HOUR), first + 4 * HOUR + 1)
    assert q.settled == {("XUSDT", first + 4 * HOUR): (0.0002, 4)}
    s.funding["XUSDT"] |= {"next": first + 16 * HOUR, "since": first + 13 * HOUR}
    assert worker.settlements(s, {"contract": "XUSDT"}, (first + 8 * HOUR, 8), first + 13 * HOUR) == []
    s.funding["XUSDT"] |= {"next": first + 12 * HOUR, "since": first + 20 * HOUR}
    assert worker.settlements(s, {"contract": "XUSDT"}, (first + 8 * HOUR, 8), first + 13 * HOUR) == [first + 12 * HOUR]      # the shorter interval is seen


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


def test_a_candle_is_dark_only_when_no_line_heard():
    s = State(T - 100)
    hear(s, T - 100, T + 100)
    hear(s, T + 50, T + 200)                                                # one line stopped at 100, the other went on
    assert s.dark == {(0, T - STEP)}                                        # the candle it began in
    hear(s, T + 220, T + 230)
    assert (0, T) in s.dark


def test_the_connections_stay_under_binances_limit_and_name_any_pair():
    items = [{"contract": f"C{i}USDT", "pair": "币安人生USDT" if i == 0 else None} for i in range(130)]
    got = worker.addresses(items)
    assert [(m, p) for m, p, _ in got] == [("F", 0), ("S", 0), ("F", 1), ("F", 2)] and [items[i]["part"] for i in (0, 60, 129)] == [0, 1, 2]
    assert all(len(u.split("streams=")[1].split("/")) <= 200 and u.isascii() for *_, u in got) and urllib.parse.unquote(got[1][2]).endswith("币安人生usdt@kline_5m")


def test_the_lines_renew_at_different_minutes_and_none_near_a_close():
    a, b = worker.RENEW_AT.values()
    assert a != b and all(2 <= m % 5 <= 3 for m in (a, b)) and worker.RENEW_S < 23 * HOUR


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
    assert len(opened) == 3 and s.lost == 2 and s.candle("F", "XUSDT", T)[2][4] == 2


def test_the_readings_are_asked_for_after_every_candle_and_the_files_once_an_hour():
    assert [t - T for t, *_ in worker.jobs(T)] == [12, 35, 70, 130] and [asks for _, asks, _ in worker.jobs(T)] == [False, False, False, True]
    assert sum(deep for k in range(12) for *_, deep in worker.jobs(T + k * STEP)) == 1


def test_tradingviews_held_series_are_read_from_its_own_messages(monkeypatch):
    """two series on one connection, by their chart session; a refusal of one leaves the other"""
    s, sent, rounds = State(T), [], []

    class Socket:
        def __init__(self):
            self.texts = None

        def send(self, text):
            sent.append(text)

        def recv(self):
            charts = [json.loads(x.split("~m~")[2])["p"][0] for x in sent if "create_series" in x][-2:]
            if self.texts is None:
                self.texts = ["~m~4~m~~h~1", *(tv.frame(*x) for x in (("timescale_update", [charts[0], {"s1": {"s": [{"v": [T, 5, 6, 5, 6, 0]}, {"v": [T + STEP, 7, 7, 7, 7, 0]}]}}]),
                              ("series_error", [charts[1], "s1"]), ("du", [charts[0], {"s1": {"s": [{"v": [T + STEP, 7, 9, 7, 9, 0]}]}}]), ("du", ["other", {"s1": {"s": [{"v": [T, 1, 1, 1, 1, 0]}]}}])))]
            if not self.texts:
                rounds.append(1)
                raise ConnectionResetError
            return self.texts.pop(0)

        def close(self):
            pass
    monkeypatch.setattr(worker, "create_connection", lambda *a, **k: Socket())
    monkeypatch.setattr(worker.time, "sleep", lambda n: None)
    worker.follow(s, [("XUSDT", "_OI"), ("XUSDT", "_LSR")], 0, until=lambda: len(rounds) == 2)
    assert s.readings == {("XUSDT", "_OI"): {T: (5.0, 6.0), T + STEP: (7.0, 9.0)}} and s.close_of("XUSDT", "_OI", T) == 7 and s.close_of("XUSDT", "_OI", T + STEP) is None
    assert "~m~4~m~~h~1" in sent and s.lost == 2


def test_what_stops_is_told_once_and_its_end_too():
    s, told = State(T), {}
    hear(s, T, T + 10)
    s.read_at = s.written = T
    assert worker.watch(s, told, T + 100) == []
    assert worker.watch(s, told, T + 200) == [("binance", "silent", T + 9)] and worker.watch(s, told, T + 300) == []
    assert {x[:2] for x in worker.watch(s, told, T + 1300)} == {("readings", "silent"), ("database", "silent")}
    hear(s, T + 1300, T + 1301)
    s.written = T + 1300
    assert worker.watch(s, told, T + 1310) == [("binance", "resumed", T + 9), ("database", "resumed", T)] and told == {"readings": T}


def test_one_group_that_stands_still_is_not_hidden_by_the_others():
    """the alarm and the page's "late" follow the connection that is quiet the longest (ERRORS M1523); a spot line speaks only when something is traded"""
    s, told = State(T), {}
    s.read_at = s.written = T + 5000
    for at in range(T, T + 400, 20):
        s.take("F", 0, {"e": "markPriceUpdate", "s": "A", "r": "0.0001", "T": (T + DAY) * 1000, "E": at * 1000}, at)
        if at < T + 100:
            s.take("F", 1, {"e": "markPriceUpdate", "s": "B", "r": "0.0001", "T": (T + DAY) * 1000, "E": at * 1000}, at)
    assert s.last_heard() == T + 80 and worker.watch(s, told, T + 390) == [("binance", "silent", T + 80)]
    q = State(T)
    q.read_at = q.written = T + 5000
    q.take("S", 0, kline(T, 10, False, T + 10), T + 10)
    q.take("F", 0, {"e": "markPriceUpdate", "s": "A", "r": "0.0001", "T": (T + DAY) * 1000, "E": T * 1000}, T + 700)
    assert worker.watch(q, {}, T + 710) == [] and q.last_heard() == T + 610
    q.take("F", 0, {"e": "markPriceUpdate", "s": "A", "r": "0.0001", "T": (T + DAY) * 1000, "E": T * 1000}, T + 760)
    assert worker.watch(q, {}, T + 760) == [("binance", "silent", T + 610)]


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
        return [(t, *b) for t, b in sorted(self.series[name].items()) if t % tv.SECONDS[timeframe] == 0], "x"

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
        for name, last in (("FUTURES_5M", D0 - STEP), ("SPOT_TAKER_5M", D0 - STEP), ("FUTURES_1H", D0 - HOUR), ("SPOT_TAKER_1H", D0 - HOUR), ("FUNDING", D0 - 27 * DAY - 8 * HOUR)):
            c.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, last_time) VALUES ('h',1,%s,'x',%s,'SUCCESS',%s)", (name, stamp(D0), stamp(last)))
        c.execute("INSERT INTO asset_funding_rate VALUES (%s, 0.0001, now(), 1, 8)", (stamp(D0 + 8 * HOUR),))
        c.execute("SET ROLE asset_loader")
        yield c


def rows(c, columns, table="asset_derivative_5m", since=D0):
    return {r[0]: r[1:] for r in c.execute(f"SELECT extract(epoch FROM bar_time)::bigint, {columns} FROM {table} WHERE bar_time >= %s ORDER BY 1", (stamp(since),))}


def candles(s, start=T, n=1, volume=10):
    """n whole candles with both markets, heard every 2 seconds from before them"""
    hear(s, start - 60, start + n * STEP + 5, 2)
    for t in range(start, start + n * STEP, STEP):
        s.take("F", 0, kline(t, volume, True, symbol="1000XUSDT"), t + STEP + 1)
        s.take("S", 0, kline(t, 2 * volume, True), t + STEP + 1)


FORCED = "liquidated_long_volume, liquidated_short_volume, liquidated_long_usdt, liquidated_short_usdt"


@needs_pg
def test_a_closed_candle_is_stored_per_coin_with_its_liquidations_and_rate(conn, world):
    items, s = worker.scope(conn), State(T - 60)
    candles(s)
    for x in (forced(T + 5, "SELL", 2, 1.0, "1000XUSDT"), forced(T + 5, "SELL", 2, 1.0, "1000XUSDT"), forced(T + 9, "BUY", 3, 2.0, "1000XUSDT"),      # one twice: both lines
              mark(T + 298, 0.0003, D0 + 2 * DAY, "1000XUSDT"), mark(T + 299, 0.0004, D0 + 2 * DAY, "1000XUSDT"), mark(T + 301, 0.0005, D0 + 2 * DAY, "1000XUSDT")):
        s.take("F", 0, x, T + STEP + 1)
    assert worker.write_closed(conn, s, items, T + STEP + 12)["futures"] == 1
    assert rows(conn, "close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, funding_rate") == {T: (0.001, 10000.0, 10.0, 7, 6000.0, 6.0, 0.0004)}
    assert rows(conn, FORCED) == {T: (2000.0, 3000.0, 2.0, 6.0)}
    assert rows(conn, "volume, taker_buy_volume, venue_key", "asset_taker_5m") == {T: (20.0, 12.0, 1)}
    assert not any(worker.write_closed(conn, s, items, T + STEP + 90).values())


@needs_pg
def test_no_liquidation_is_zero_and_a_candle_not_heard_whole_says_nothing(conn, world):
    items, s = worker.scope(conn), State(T + 100)
    hear(s, T + 100, T + 2 * STEP + 5, 2)
    for t in (T, T + STEP):
        s.take("F", 0, kline(t, 10, True, symbol="1000XUSDT"), t + STEP + 1)
    worker.write_closed(conn, s, items, T + 2 * STEP + 12)
    assert rows(conn, "liquidated_long_volume, liquidated_short_volume") == {T: (None, None), T + STEP: (0.0, 0.0)}


@needs_pg
def test_a_candle_still_open_is_not_stored(conn, world):
    items, s = worker.scope(conn), State(T)
    s.take("F", 0, kline(T, 10, False, T + 200, "1000XUSDT"), T + 200)
    assert worker.write_closed(conn, s, items, T + STEP + 12)["futures"] == 0
    s.take("F", 0, kline(T, 10, True, symbol="1000XUSDT"), T + STEP)
    assert worker.write_closed(conn, s, items, T + STEP + 3)["futures"] == 0                 # the other line may still say more


@needs_pg
def test_open_interest_and_ratio_are_where_the_next_candle_opens(conn, world):
    """held series first; each reading is written once, when its candle has come"""
    items, s = worker.scope(conn), State(T - 60)
    candles(s)
    s.reading("1000XUSDT", "_OI", [(T, 5, 99), (T + STEP, 7, 9)], T + STEP + 11)
    worker.write_closed(conn, s, items, T + STEP + 12)
    assert rows(conn, "open_interest, open_interest_usdt, global_account_ratio")[T] == (7000.0, 7.0, None)      # the ratio's candle has not come yet
    s.reading("1000XUSDT", "_LSR", [(T + STEP, 1.5, 1.5)], T + STEP + 30)
    assert worker.write_closed(conn, s, items, T + STEP + 35)["readings"] == 1
    assert worker.write_closed(conn, s, items, T + STEP + 70)["readings"] == 0
    assert rows(conn, "open_interest, global_account_ratio")[T] == (7000.0, 1.5)


@needs_pg
def test_an_hour_is_the_sum_of_its_twelve_candles_and_waits_for_them(conn, world):
    items, s = worker.scope(conn), State(T - 60)
    candles(s, T, 12)
    s.reading("1000XUSDT", "_OI", [(T + k * STEP, k, k) for k in range(1, 13)], T)
    worker.write_closed(conn, s, items, T + HOUR + 12)
    conn.execute("DELETE FROM asset_derivative_5m WHERE bar_time = %s", (stamp(T + STEP),))
    worker.roll(conn, items, T, T + HOUR)
    assert not rows(conn, "close", "asset_derivative_1h") and rows(conn, "volume, trades", "asset_taker_1h") == {T: (240.0, 84)}
    s.stored.clear()
    worker.write_closed(conn, s, items, T + HOUR + 35)
    worker.roll(conn, items, T, T + HOUR)
    assert rows(conn, "open, high, low, close, volume, taker_buy_volume, trades, open_interest", "asset_derivative_1h")[T] == pytest.approx((0.001, 0.0011, 0.0009, 0.001, 120000.0, 72000.0, 84, 12000.0))
    assert rows(conn, "long_volume, short_usdt", "asset_liquidation_1h") == {T: (0.0, 0.0)}


@needs_pg
def test_an_hour_stored_whole_before_is_not_replaced_by_one_without_taker_buy(conn, world):
    """the service that wrote the hours before this one had their taker buy; their 5 minutes come from TradingView, which has none"""
    items = worker.scope(conn)
    conn.execute("INSERT INTO asset_derivative_1h (bar_time, open, high, low, close, volume, volume_usdt, trades, taker_buy_volume, taker_buy_usdt, contract_key) VALUES (%s,1,1,1,1,120,120,9,60,60,1)", (stamp(T),))
    worker.many(conn, worker.INSERT_FILE, [(stamp(t), 1, 1, 1, 1, 10, None, None, None, None, 1) for t in range(T, T + 2 * HOUR, STEP)])
    worker.roll(conn, items, T, T + 2 * HOUR)
    assert rows(conn, "volume, taker_buy_volume", "asset_derivative_1h") == {T: (120.0, 60.0), T + HOUR: (120.0, None)}


@needs_pg
def test_what_a_stop_left_open_is_filled(conn, world):
    """nothing was heard since midnight: spot whole from Binance, futures from TradingView without the taker buy, the settled rate too"""
    every, end = range(D0, T + HOUR, STEP), T + HOUR
    none = {D0 + STEP}
    world.spot = {t: bar(0.0 if t in none else 20.0) for t in every} | {end: bar(1.0)}
    world.series = {"": {t: (1.0, 1.1, 0.9, 1.0, 10.0) for t in every if t not in none} | {end: flat(1.0, 5.0)},
                    "_OI": {t: flat(7) for t in (*every, end)}, "_LSR": {t: flat(2) for t in (*every, end)},
                    "_LQBUY": {T: flat(1.0, 3.0)}, "_LQSELL": {T - HOUR: flat(1.0, 2.0)}, "_FR": {D0: flat(0.0005), T: flat(0.0007)}}
    conn.execute("DELETE FROM asset_funding_rate")
    conn.execute("INSERT INTO asset_funding_rate VALUES (%s, 0.0001, now(), 1, 8)", (stamp(D0),))
    items, s = worker.scope(conn), State(end + 60)
    with ThreadPoolExecutor(2) as pool:
        worker.fill(conn, pool, s, items, end + 130, worker.LOOK_BACK)
        assert not worker.fill(conn, pool, s, items, end + 200, worker.LOOK_BACK)
    got = rows(conn, "close, volume, taker_buy_volume, trades, open_interest, global_account_ratio")
    assert got.keys() == set(every) - none and set(got.values()) == {(0.001, 10000.0, None, None, 7000.0, 2.0)}          # the candle without a trade has no row
    assert rows(conn, "volume, taker_buy_volume", "asset_taker_5m") == {t: (20.0, 12.0) for t in every if t not in none}
    f = rows(conn, FORCED)
    assert f[T] == (0.0, 3000.0, None, None) and f[T - HOUR] == (2000.0, 0.0, None, None) and f[D0] == (0.0, 0.0, None, None)
    assert {r[0] for t, r in rows(conn, "funding_rate").items() if t < T} == {0.0005} and rows(conn, "funding_rate")[T] == (0.0007,)
    assert conn.execute("SELECT extract(epoch FROM funding_time)::bigint, rate FROM asset_funding_rate ORDER BY 1").fetchall()[1:] == [(D0 + 8 * HOUR, 0.0005)]
    hours = rows(conn, "volume, open_interest", "asset_derivative_1h")
    assert hours.keys() == set(range(D0, end, HOUR)) and hours[D0] == (110000.0, 7000.0) and hours[T] == (120000.0, 7000.0)         # the first hour lacks a candle that had no trade
    assert rows(conn, "volume", "asset_taker_1h")[D0] == (220.0,) and rows(conn, "short_volume", "asset_liquidation_1h")[T] == (3000.0,)


@needs_pg
def test_a_quiet_coin_whose_close_never_came_is_whole_when_the_volume_agrees(conn, world):
    items, s = worker.scope(conn), State(T)
    s.take("F", 0, kline(T, 10, False, T + 100, "1000XUSDT"), T + 100)
    s.take("F", 0, kline(T + STEP, 10, False, T + STEP + 100, "1000XUSDT"), T + STEP + 100)
    world.series = {"": {T: (1.0, 1.1, 0.9, 1.0, 10.0), T + STEP: (1.0, 1.1, 0.9, 1.0, 10.5)}}
    with ThreadPoolExecutor(2) as pool:
        worker.fill(conn, pool, s, items, T + 2 * STEP + 130, worker.LOOK_SHORT)
    assert rows(conn, "volume, taker_buy_volume") == {T: (10000.0, 6000.0), T + STEP: (10500.0, None)}


@needs_pg
def test_no_answer_leaves_the_candle_for_the_next_time(conn, world):
    items, s = worker.scope(conn), State(T)
    with ThreadPoolExecutor(2) as pool:
        assert worker.fill(conn, pool, s, items, T + STEP + 130, worker.LOOK_SHORT) == {}
        world.series = {"": {T: (1.0, 1.1, 0.9, 1.0, 10.0)}, "_LQBUY": {}}                         # one side alone says nothing of the candle
        worker.fill(conn, pool, s, items, T + 2 * STEP + 130, worker.LOOK_SHORT)
        assert rows(conn, "liquidated_long_volume") == {T: (None,)} and not s.answered             # the newest candle may only be late


@needs_pg
def test_no_liquidation_is_zero_only_where_the_source_went_on_writing(conn, world, monkeypatch):
    """the busiest contract is the witness: nothing of it later, or a quarter of a day without any, says nothing of another coin (ERRORS M1525)"""
    monkeypatch.setattr(d, "WITNESS", "1000XUSDT")
    H = HOUR
    every, end = range(D0, T + H, STEP), T + H
    world.series = {"": {t: (1.0, 1.1, 0.9, 1.0, 10.0) for t in every} | {end: flat(1.0, 5.0)}, "_LQSELL": {}, "_LQBUY": {t: flat(1.0, 3.0) for t in (D0, D0 + H, T, T + H // 2)}}
    items, s = worker.scope(conn), State(end + 60)
    with ThreadPoolExecutor(2) as pool:
        worker.fill(conn, pool, s, items, end + 130, worker.LOOK_BACK)
    f = {t: r[0] for t, r in rows(conn, "liquidated_short_volume").items()}
    assert T - D0 - H > d.DARK_S and f[D0] == 3000.0 and f[D0 + STEP] == 0.0 and f[T + STEP] == 0.0
    assert f[D0 + H + STEP] is None and f[T - STEP] is None                                    # the source was dark
    assert f[T + H // 2] == 3000.0 and f[T + H - STEP] is None                                 # nothing later yet: asked again the next time


@needs_pg
def test_a_day_binance_never_published_is_not_waited_for_for_ever(conn, world):
    """XMR's readings of 17 December 2023 are in no file: the later days were never read (ERRORS M1526)"""
    items, now = worker.scope(conn), D0 + 2 * DAY + 9 * HOUR
    worker.many(conn, worker.INSERT_FILE, [worker.candle_row(items[0], t, bar(9.0)) for t in range(D0, D0 + DAY, STEP)])
    with ThreadPoolExecutor(2) as pool:
        assert worker.correct(conn, pool, items, D0 + DAY + 9 * HOUR) == set() and items[0]["until"] == D0          # it may only be late
        assert worker.correct(conn, pool, items, now) == set() and items[0]["until"] == D0                          # nor is any later day's there
        day_files(world, D0 + DAY)
        world.metrics("1000XUSDT", D0, D0 + DAY, lambda t: "8.0,8.0,1.5,1.25,2.5,1.1")                              # its readings are, its candles are not (XMR, 28 December 2026: B3-2)
        assert worker.correct(conn, pool, items, now) and items[0]["until"] == D0 + 2 * DAY
        got = rows(conn, "volume, taker_buy_volume, top_position_ratio")
        assert got[D0 + DAY][1] == 6000.0 and got[D0] == (9000.0, 5400.0, 1.25)                                     # the day after waits no longer; of the day itself what there is
        again = worker.scope(conn)                                                                                  # known after a restart too, and asked for until it comes
        assert again[0]["left"] == items[0]["left"] == {"futures": [D0], "spot": [D0]} and worker.correct(conn, pool, again, now + HOUR) == set()
        day_files(world, D0)
        assert worker.correct(conn, pool, again, now + 2 * HOUR) == {"CRYPTO:X"} and rows(conn, "volume")[D0] == (10000.0,)
        assert again[0]["left"] == worker.scope(conn)[0]["left"] == {"futures": [], "spot": []} and again[0]["until"] == worker.scope(conn)[0]["until"] == D0 + 2 * DAY


def day_files(w, start, volume=10.0, quiet=()):
    five = {t: bar(0.0 if t in quiet else volume) for t in range(start, start + DAY, STEP)}
    w.candles(d.FUTURES, "1000XUSDT", five, "2000-01", timeframe="5m")
    w.candles(d.SPOT, "XUSDT", five, "2000-01", timeframe="5m")
    w.metrics("1000XUSDT", start, start + DAY, lambda t: "8.0,8.0,1.5,1.25,2.5,1.1")


@needs_pg
def test_the_daily_file_replaces_the_live_candles_and_adds_the_top_traders(conn, world):
    items, now, quiet = worker.scope(conn), D0 + DAY + 9 * HOUR, D0 + 5 * HOUR
    live = range(D0, D0 + DAY + 2 * HOUR, STEP)
    worker.many(conn, worker.INSERT_FILE, [worker.candle_row(items[0], t, bar(9.0)) for t in live])
    conn.execute("UPDATE asset_derivative_5m SET open_interest = 4000, global_account_ratio = 2, funding_rate = 0.5, liquidated_long_volume = 3, liquidated_short_volume = 0")
    worker.roll(conn, items, D0, D0 + DAY + 2 * HOUR)
    with ThreadPoolExecutor(2) as pool:
        assert not worker.correct(conn, pool, items, now)                   # no file yet
        day_files(world, D0, quiet=(quiet, *range(D0 + 7 * HOUR, D0 + 8 * HOUR, STEP)))
        assert worker.correct(conn, pool, items, now) == {"CRYPTO:X"}
        five = rows(conn, "volume, open_interest, global_account_ratio, top_account_ratio, top_position_ratio, funding_rate, liquidated_long_volume")
        assert five[D0] == (10000.0, 8000.0, 2.5, 1.5, 1.25, 0.5, 3.0) and quiet not in five
        assert five[D0 + DAY - STEP] == (10000.0, 4000.0, 2.0, None, None, 0.5, 3.0)   # its reading is the first line of the next day's file
        assert five[D0 + DAY] == (9000.0, 4000.0, 2.0, None, None, 0.5, 3.0)           # today stays live
        got = rows(conn, "volume, open_interest, global_account_ratio, top_account_ratio", "asset_derivative_1h")
        assert got[D0] == (120000.0, 8000.0, 2.5, 1.5) and got[quiet][0] == 110000.0 and D0 + 7 * HOUR not in got and got[D0 + DAY][0] == 108000.0
        facts = conn.execute("SELECT facts FROM asset_derivative_log WHERE dataset = 'FUTURES_5M' ORDER BY load_id DESC LIMIT 1").fetchone()[0]
        assert facts["candles"] == facts["candles_live"] == 288 - 13 and facts["volume_off_pct"] == 10.0 and facts["open_interest_off_pct"] == 50.0
        assert len(rows(conn, "volume", "asset_taker_5m")) == 288 - 13 and len(rows(conn, "volume", "asset_taker_1h")) == 23
        assert not worker.correct(conn, pool, worker.scope(conn), now)      # read back from the log: nothing twice
        day_files(world, D0 + DAY)
        worker.correct(conn, pool, items, now + DAY)
    assert rows(conn, "top_account_ratio")[D0 + DAY - STEP] == (1.5,) and rows(conn, "top_account_ratio", "asset_derivative_1h")[D0 + DAY - HOUR] == (1.5,)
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
        assert not worker.correct(conn, pool, items, january + 7 * HOUR)
        world.funding("1000XUSDT", "2026-12", [(t * 1000 + 3, 8, 0.0001) for t in range(december, january, 8 * HOUR)])
        worker.correct(conn, pool, items, january + 8 * HOUR)
        worker.correct(conn, pool, items, january + 9 * HOUR)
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
        assert worker.correct(conn, pool, items + [dict(items[0])], int(datetime(2027, 1, 2, tzinfo=timezone.utc).timestamp())) == set()
    assert all(u.isascii() for u in seen) and sum("fundingRate" in u for u in seen) == 2


INSERT_HOUR = worker.INSERT_FILE.replace("_5m", "_1h")


@needs_pg
def test_the_quality_of_the_touched_months_equals_a_whole_count(conn, world):
    start = int(datetime(2026, 11, 20, 5, tzinfo=timezone.utc).timestamp())
    item = worker.scope(conn)[0]
    hours = [t for t in range(start, D0 + 9 * HOUR, HOUR) if t not in (D0 - 30 * DAY, D0 - DAY, int(datetime(2026, 12, 1, tzinfo=timezone.utc).timestamp()))]
    worker.many(conn, INSERT_HOUR, [worker.candle_row(item, t, bar()) for t in hours])
    worker.many(conn, worker.INSERT_SPOT.replace("_5m", "_1h"), [worker.spot_row(item, t, bar()) for t in hours])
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
    candles(s)
    monkeypatch.setenv("DATABASE_URL", "postgresql://nobody@127.0.0.1:1/none")
    with ThreadPoolExecutor(2) as pool:
        with pytest.raises(psycopg.Error):
            worker.tick(s, items, pool, T + STEP + 12, False, False)
        assert not s.stored
        monkeypatch.setenv("DATABASE_URL", PG)
        worker.tick(s, items, pool, T + 3 * HOUR, False, False)
    assert T in rows(conn, "taker_buy_volume")


@needs_pg
def test_a_coin_without_history_or_binance_spot_is_left_alone(conn, world):
    conn.execute("DELETE FROM asset_derivative_log WHERE dataset = 'SPOT_TAKER_5M'")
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
    candles(s, T, 12)
    day_files(world, D0)
    with ThreadPoolExecutor(2) as pool:
        worker.tick(s, items, pool, D0 + DAY + 9 * HOUR, True, True)
    assert rows(conn, "top_account_ratio")[T] == (1.5,) and conn.execute("SELECT count(*) FROM asset_derivative_quality").fetchone()[0] == 2


# ---- Redis ----

@pytest.fixture
def mirror():
    if not REDIS:
        pytest.skip("TEST_REDIS_URL is not set")
    client = worker.redis.Redis.from_url(REDIS, decode_responses=True)
    client.flushdb()
    yield worker.Mirror(client)
    client.close()


def held(m, market="F"):
    return {int(t): json.loads(v) for t, v in m.client.hgetall(worker.name_of(market, "CRYPTO:X")).items()}


@pytest.fixture
def clock(monkeypatch):
    now = [T + STEP + 20]
    monkeypatch.setattr(worker.time, "time", lambda: now[0])
    return now


@needs_pg
def test_the_running_candle_is_there_at_once_and_the_closed_one_is_the_databases(conn, world, mirror, clock):
    items, s = worker.scope(conn), State(T - 60)
    listener = mirror.client.pubsub()
    listener.subscribe(worker.CHANNEL)
    listener.get_message(timeout=1)
    mirror.closed(conn, items, D0)
    candles(s)
    s.take("F", 0, kline(T + STEP, 4, False, T + STEP + 10, "1000XUSDT"), T + STEP + 10)
    s.reading("1000XUSDT", "_OI", [(T + STEP, 7, 8)], T + STEP + 15)
    mirror.running(s, items)
    got = held(mirror)
    assert got[T] == [0.001, 0.0011, 0.0009, 0.001, 10000.0, 10.0, 7, 6000.0, 6.0, 7000.0, 7.0, None, None, 0.0, 0.0, 0.0, 0.0, 0]
    assert got[T + STEP][4] == 4000.0 and got[T + STEP][9:12] == [8000.0, 8.0, None] and got[T + STEP][-1] == 0      # the latest reading, and no ratio before the close
    assert held(mirror, "S")[T] == [20.0, 20.0, 7, 12.0, 12.0, 0]
    news = [json.loads(m["data"]) for m in iter(lambda: listener.get_message(timeout=1), None)]
    assert news[0] == [{"t": "CRYPTO:X", "reload": 1}] and {(n["m"], n["b"]) for n in news[1]} == {("F", T), ("S", T), ("F", T + STEP)}
    worker.write_closed(conn, s, items, T + STEP + 12)
    mirror.closed(conn, items, T)
    s.take("F", 0, kline(T, 9, False, T + STEP - 1, "1000XUSDT"), T + STEP + 20)
    mirror.running(s, items)
    assert held(mirror)[T][4] == 10000.0 and held(mirror)[T][-1] == 1 and held(mirror, "S")[T][-1] == 1


@needs_pg
def test_an_emptied_redis_is_written_anew_and_an_old_day_leaves(conn, world, mirror, clock):
    items, s = worker.scope(conn), State(T - 60)
    first = D0 - worker.WINDOW_DAYS * DAY
    worker.many(conn, worker.INSERT_FILE, [worker.candle_row(items[0], t, bar()) for t in (first - STEP, first, T)])
    mirror.closed(conn, items, T)
    assert held(mirror).keys() == {first, T}
    mirror.client.flushdb()
    mirror.beat(s, items)
    assert mirror.whole and mirror.client.hget(worker.HEARTBEAT, "contracts") == "1"
    mirror.closed(conn, items, T)
    assert held(mirror).keys() == {first, T} and not mirror.whole
    paid = [(worker.stamp(t), 0.0001, 8, items[0]["contract_key"]) for t in (first - 8 * HOUR, first, D0)]     # the settlements of the same days, for the paid rate
    worker.many(conn, "INSERT INTO asset_funding_rate (funding_time, rate, interval_hours, contract_key) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING", paid)
    mirror.closed(conn, items, T)
    settled = mirror.client.hgetall("asset:funding:CRYPTO:X")
    assert settled[str(first)] == settled[str(D0)] == "0.0001" and min(map(int, settled)) == first
    clock[0] += DAY
    mirror.closed(conn, items, T)
    assert held(mirror).keys() == {T}


@needs_pg
def test_redis_away_stops_nothing_and_ends_with_the_whole_window(conn, world, mirror, clock, monkeypatch):
    items, s, real = worker.scope(conn), State(T - 60), mirror.client
    mirror.closed(conn, items, D0)
    mirror.client = worker.redis.Redis(port=1, socket_connect_timeout=1)
    candles(s)
    mirror.running(s, items)
    worker.write_closed(conn, s, items, T + STEP + 12)
    mirror.closed(conn, items, T + STEP)
    assert mirror.whole
    mirror.client = real
    monkeypatch.setenv("DATABASE_URL", PG)
    worker.refill(items, mirror)                                            # without waiting for the next candle
    assert held(mirror).keys() == {T} and not mirror.whole
    mirror.client.flushdb()
    worker.refill(items, mirror)                                            # nothing known of it yet
    assert not held(mirror)


def test_a_row_stays_in_rediss_compact_form():
    """a hash is compact while each value has at most 256 bytes (Redis-Assets, as asset-redis-worker's)"""
    r = (0.00000388123, 0.00000390123, 0.00000387123, 0.00000389123, 4599431785123.0, 17908081.56892512, 1407511, 3029603091823.0, 11803457.63631234, 14859968123456.0,
         23590702.900537, 2.6613, 0.00012195, 1234567890.0, 2345678901.0, 12345.678912, 23456.789123)
    assert len(json.dumps(worker.futures_fields(r, 1), separators=(",", ":"))) <= 256
