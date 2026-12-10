"""Unit tests of the pilot worker: universe rules, bar parsing per security type, keys, capacity guard."""

import asyncio

import pytest

import idx_redis_worker as w

ROWS = [
    ("BBCA", "IDX:BBCA", "stock"),
    ("BBRI", " idx:bbri ", "stock"),
    ("IHSG", "IDX:COMPOSITE", "index"),
    ("BBCA", "IDX:OTHER", "stock"),        # duplicate ticker: the first row wins
    ("EMPT", "", "stock"),                 # no TradingView symbol: skipped
    ("NYSE", "NYSE:IBM", "stock"),         # other exchange: skipped, not fatal
    ("", "IDX:NOTICKER", "stock"),         # no ticker: ignored
]


def universe():
    return w.parse_universe(ROWS)


def test_parse_universe_keys_by_ticker_and_skips_unusable_rows():
    symbols, skipped = universe()
    assert [(s.ticker, s.tv_symbol, s.asset_type) for s in symbols] == [
        ("BBCA", "IDX:BBCA", "stock"), ("BBRI", "IDX:BBRI", "stock"), ("IHSG", "IDX:COMPOSITE", "index")]
    assert skipped == ["EMPT", "NYSE"]


@pytest.mark.parametrize("written", ["BBCA", "bbca", "BBCA.JK", "IDX:BBCA", " BBCA , BBCA "])
def test_select_by_ticker_forms(written):
    symbols, _ = universe()
    assert [s.ticker for s in w.select_symbols(symbols, written)] == ["BBCA"]


def test_select_index_by_its_ticker_uses_its_tradingview_symbol():
    symbols, _ = universe()
    (ihsg,) = w.select_symbols(symbols, "IHSG")
    assert ihsg.tv_symbol == "IDX:COMPOSITE" and ihsg.is_index
    assert '"adjustment": "none"' in w.symbol_definition(ihsg)
    (bbca,) = w.select_symbols(symbols, "BBCA")
    assert '"adjustment": "splits"' in w.symbol_definition(bbca)


def test_select_all_and_missing():
    symbols, _ = universe()
    assert len(w.select_symbols(symbols, "all")) == 3
    with pytest.raises(ValueError, match="EMPT"):
        w.select_symbols(symbols, "BBCA,EMPT")
    with pytest.raises(ValueError):
        w.select_symbols(symbols, " , ")


def session(ticker):
    symbols, _ = universe()
    return w.Session(next(s for s in symbols if s.ticker == ticker), delay_s=600)


def test_stock_bar_needs_volume_and_index_bar_may_lack_it():
    stock, index = session("BBCA"), session("IHSG")
    assert w.candle_from_values(stock, [1765000800, 1, 2, 0.5, 1.5], 1, "du") is None
    candle = w.candle_from_values(index, [1765000800, 7000, 7010, 6990, 7005], 1, "du")
    assert candle is not None and candle.redis_fields()["volume"] == w.NO_VALUE
    stock_candle = w.candle_from_values(stock, [1765000800, 1, 2, 0.5, 1.5, 100], 1, "du")
    assert stock_candle.redis_fields()["volume"] == 100
    assert stock_candle.redis_fields()["feed_delay_s"] == 600


@pytest.mark.parametrize("values", [
    [0, 1, 2, 3, 4, 5], [1.5, 1, 2, 3, 4, 5], [1, 1, 2, 3, 4, -1], [1, float("nan"), 2, 3, 4, 5],
    [1, "1", 2, 3, 4, 5], [1, 2, 3],
])
def test_malformed_bars_are_dropped(values):
    assert w.candle_from_values(session("BBCA"), values, 1, "du") is None


def test_key_uses_the_universe_ticker():
    candle = w.candle_from_values(session("IHSG"), [1765000800, 1, 1, 1, 1], 1, "du")
    assert candle.key == "idx:ohlcv:15m:IHSG:1765000800"


def test_event_parsing_and_delay():
    sess = w.Session(universe()[0][0])
    sessions = {"cs_1": sess}
    list(w.candles_from_event({"m": "symbol_resolved", "p": ["cs_1", "symbol_1", {"delay": 600}]}, sessions, 1))
    assert sess.delay_s == 600
    event = {"m": "du", "p": ["cs_1", {"sds_1": {"s": [{"v": [1765000800, 1, 2, 0.5, 1.5, 10]}, {"v": [1]}]}}]}
    (candle,) = w.candles_from_event(event, sessions, 5)
    assert (candle.ticker, candle.ws_event, candle.feed_delay_s) == ("BBCA", "du", 600)
    with pytest.raises(ValueError):
        list(w.candles_from_event({"m": "critical_error", "p": []}, sessions, 1))


def test_frames_round_trip():
    packet = w.frame('{"m":"x"}') + w.frame("~h~1")
    assert list(w.messages(packet)) == ['{"m":"x"}', "~h~1"]
    with pytest.raises(ValueError):
        list(w.messages("~m~99~m~short"))


def test_capacity_guard():
    symbols, _ = universe()
    assert [len(s) for s in w.plan_shards(symbols, 2, 2)] == [2, 1]
    with pytest.raises(ValueError, match="require 2 sockets"):
        w.plan_shards(symbols, 2, 1)


def test_positive_env(monkeypatch):
    monkeypatch.setenv("X_N", "abc")
    with pytest.raises(ValueError, match="positive integer"):
        w.positive_env("X_N", 1)
    monkeypatch.setenv("X_N", "0")
    with pytest.raises(ValueError):
        w.positive_env("X_N", 1)


class FakePipeline:
    def __init__(self, log):
        self.log = log

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    def hset(self, key, field=None, value=None, mapping=None):
        if mapping is None:
            self.log.append(("hset_field", key, field, value))
        else:
            self.log.append(("hset", key, dict(mapping)))

    def hsetnx(self, key, field, value):
        self.log.append(("hsetnx", key, field, value))

    def expire(self, key, ttl):
        self.log.append(("expire", key, ttl))

    async def execute(self):
        self.log.append(("exec",))


class FakeRedis:
    def __init__(self):
        self.log = []

    def pipeline(self, transaction):
        assert transaction is True
        return FakePipeline(self.log)


def test_write_redis_one_batch_with_ttl():
    client = FakeRedis()
    candle = w.candle_from_values(session("BBCA"), [1765000800, 1, 2, 0.5, 1.5, 100], 7, "du")
    asyncio.run(w.write_redis(client, [candle], 86400))
    assert client.log[0][0:2] == ("hset", "idx:ohlcv:15m:BBCA:1765000800")
    assert client.log[1:] == [("hsetnx", "idx:ohlcv:15m:BBCA:1765000800", "status", "live"),
                              ("expire", "idx:ohlcv:15m:BBCA:1765000800", 86400), ("exec",)]


def bars(session_, *opens):
    return [w.candle_from_values(session_, [o, 1, 2, 0.5, 1.5, 10], 1, "du") for o in opens]


def test_next_bar_closes_the_bar_before_it():
    s = session("BBCA")
    T = 1765000800
    w.note_written(s, bars(s, T))
    assert w.closable(s, T + 60) == []
    w.note_written(s, bars(s, T + 900))
    assert w.closable(s, T + 960) == [(T, "next_bar")]


def test_clock_closes_the_last_bar_after_close_plus_feed_delay_plus_grace():
    s = session("BBCA")  # delay 600 from the feed
    T = 1765000800
    w.note_written(s, bars(s, T))
    edge = T + w.BAR_SECONDS + 600 + w.CLOSE_GRACE_S
    assert w.closable(s, edge - 1) == []
    assert w.closable(s, edge) == [(T, "clock")]


def test_unknown_delay_never_closes_by_clock():
    s = session("BBCA")
    s.delay_s = None
    w.note_written(s, bars(s, 1765000800))
    assert w.closable(s, 1765000800 + 10**6) == []


def test_a_write_to_a_closed_bar_is_a_revision_and_does_not_reopen_it():
    s = session("BBCA")
    T = 1765000800
    w.note_written(s, bars(s, T, T + 900))
    w.mark_closed(s, w.closable(s, T + 1000))
    assert T in s.closed_bars and T not in s.open_bars
    assert w.note_written(s, bars(s, T)) == [T]
    assert T not in s.open_bars


def test_compare_bars_reports_matches_gaps_and_differences():
    T = 1765000800
    redis = {
        T: {"status": "closed", "open": "1.0", "high": "2.0", "low": "0.5", "close": "1.5", "volume": "10.0"},
        T + 900: {"status": "closed", "open": "1", "high": "2", "low": "0.5", "close": "1.6", "volume": "10"},
        T + 1800: {"status": "live", "open": "1", "high": "2", "low": "0.5", "close": "1.5", "volume": "10"},
        T + 2700: {"status": "closed", "open": "1", "high": "1", "low": "1", "close": "1", "volume": "null"},
    }
    pg = {
        T: dict(open=1, high=2, low=0.5, close=1.5, volume=10),
        T + 900: dict(open=1, high=2, low=0.5, close=1.5, volume=10),
        T + 2700: dict(open=1, high=1, low=1, close=1, volume=None),
        T + 3600: dict(open=1, high=1, low=1, close=1, volume=1),
    }
    out = w.compare_bars(redis, pg)
    assert out["matching"] == 2 and len(out["differing"]) == 1
    assert out["differing"][0]["close"] == ["1.6", "1.5"]
    assert len(out["redis_not_closed"]) == 1 and len(out["missing_in_redis"]) == 1
    assert out["missing_in_postgres"] == []


def test_close_keeps_the_first_close():
    client = FakeRedis()
    asyncio.run(w.close_redis(client, [("BBCA", 1765000800, "next_bar")], 172800))
    key = "idx:ohlcv:15m:BBCA:1765000800"
    assert client.log[0] == ("hset_field", key, "status", "closed")
    assert client.log[1][:3] == ("hsetnx", key, "closed_at_ms")  # only when not set yet: the first close stands
    assert client.log[2] == ("hsetnx", key, "closed_by", "next_bar")
    assert client.log[3:] == [("expire", key, 172800), ("exec",)]
