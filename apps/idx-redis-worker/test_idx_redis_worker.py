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

    def hset(self, key, mapping):
        self.log.append(("hset", key, dict(mapping)))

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
    assert client.log[1:] == [("expire", "idx:ohlcv:15m:BBCA:1765000800", 86400), ("exec",)]
