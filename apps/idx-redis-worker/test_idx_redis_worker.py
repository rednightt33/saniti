"""Unit tests of the worker: the universe and its scope, bar parsing per security type, writing only what changed, the 1h
and 4h sums, closing by next bar and by clock, read-back after a restart, failed writes, and the Redis commands."""

import ast
import asyncio
import json
import sys
from datetime import datetime
from pathlib import Path

import pytest

import idx_redis_worker as w

ROWS = [
    ("BBCA", "IDX:BBCA", "stock"),
    ("BBRI", " idx:bbri ", "stock"),
    ("IHSG", "IDX:COMPOSITE", "index"),
    ("LQ45", "IDX:LQ45", "index"),
    ("XIIT", "IDX:XIIT", "fund"),
    ("BBCA", "IDX:OTHER", "stock"),        # duplicate ticker: the first row wins
    ("EMPT", "", "stock"),                 # no TradingView symbol: skipped
    ("NYSE", "NYSE:IBM", "stock"),         # other exchange: skipped, not fatal
    ("", "IDX:NOTICKER", "stock"),         # no ticker: ignored
]
INFO = {"session": "0900-1630", "timezone": "Asia/Bangkok", "delay": 600}   # symbol_resolved of IDX:BBCA, 2026-12-10
DAY = int(datetime(2026, 12, 10, tzinfo=w.JAKARTA).timestamp())              # 00:00 WIB
H = 3600


def at(hour, minute=0):
    return DAY + hour * H + minute * 60


def universe():
    return w.parse_universe(ROWS)


def symbol(ticker):
    return next(s for s in universe()[0] if s.ticker == ticker)


def scope(indexes_with_bars=frozenset({"IHSG"})):
    symbols, skipped = universe()
    return w.Scope(tuple(symbols), tuple(w.intraday_scope(symbols, set(indexes_with_bars))), len(symbols), tuple(skipped))


def test_parse_universe_keys_by_ticker_and_skips_unusable_rows():
    symbols, skipped = universe()
    assert [(s.ticker, s.tv_symbol, s.asset_type) for s in symbols] == [
        ("BBCA", "IDX:BBCA", "stock"), ("BBRI", "IDX:BBRI", "stock"), ("IHSG", "IDX:COMPOSITE", "index"),
        ("LQ45", "IDX:LQ45", "index"), ("XIIT", "IDX:XIIT", "fund")]
    assert skipped == ["EMPT", "NYSE"]


@pytest.mark.parametrize("written", ["BBCA", "bbca", "BBCA.JK", "IDX:BBCA", " BBCA , BBCA "])
def test_select_by_ticker_forms(written):
    symbols, _ = universe()
    assert [s.ticker for s in w.select_symbols(symbols, written)] == ["BBCA"]


def test_select_all_and_missing():
    symbols, _ = universe()
    assert len(w.select_symbols(symbols, "all")) == 5
    with pytest.raises(ValueError, match="EMPT"):
        w.select_symbols(symbols, "BBCA,EMPT")
    with pytest.raises(ValueError):
        w.select_symbols(symbols, " , ")


def test_index_asked_without_split_adjustment():
    assert '"adjustment": "none"' in w.symbol_definition(symbol("IHSG"))
    assert '"adjustment": "splits"' in w.symbol_definition(symbol("BBCA"))


def test_daily_for_every_row_intraday_for_rows_with_stored_bars():
    """The user 2026-12-10: daily live for all, intraday where storage has intraday bars (indexes: only IHSG)."""
    s = scope()
    assert [x.ticker for x in s.daily] == ["BBCA", "BBRI", "IHSG", "LQ45", "XIIT"]
    assert [x.ticker for x in s.intraday] == ["BBCA", "BBRI", "IHSG", "XIIT"]
    state = w.State()
    native = state.plan(s)
    assert sorted((x.tf, x.ticker) for x in native if x.ticker in ("LQ45", "IHSG")) == [
        ("15m", "IHSG"), ("5m", "IHSG"), ("D", "IHSG"), ("D", "LQ45")]
    assert ("1h", "IHSG") in state.series and ("4h", "IHSG") in state.series and ("1h", "LQ45") not in state.series
    assert len(native) == 5 + 2 * 4


def test_a_scope_reload_drops_series_out_of_scope_and_keeps_the_rest():
    state = w.State()
    state.plan(scope({"IHSG"}))
    kept = state.series[("15m", "BBCA")]
    state.plan(scope(set()))
    assert ("15m", "IHSG") not in state.series and ("1h", "IHSG") not in state.series
    assert ("D", "IHSG") in state.series and state.series[("15m", "BBCA")] is kept


def _cron_function(name):
    """A function of idx-intraday-cron (apps/idx-price-cron/intraday_update.py) run on its own: its module imports the
    cron's TradingView client, which the worker does not install."""
    path = Path(__file__).resolve().parents[1] / "idx-price-cron" / "intraday_update.py"
    tree = ast.parse(path.read_text())
    namespace = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(getattr(t, "id", None) == "TABLE" for t in node.targets):
            exec(compile(ast.Module([node], []), str(path), "exec"), namespace)
        if isinstance(node, ast.FunctionDef) and node.name == name:
            exec(compile(ast.Module([node], []), str(path), "exec"), namespace)
    return namespace[name], namespace


@pytest.mark.parametrize("indexes", [set(), {"IHSG"}, {"IHSG", "LQ45"}])
def test_intraday_scope_is_the_crons_rule(indexes):
    cron_scope, _ = _cron_function("intraday_scope")
    symbols, _ = universe()
    expected, _ = cron_scope(symbols, indexes, set())
    assert [s.ticker for s in w.intraday_scope(symbols, indexes)] == [s.ticker for s in expected]


def test_index_lookup_is_the_crons_statement():
    _, namespace = _cron_function("intraday_indexes")
    assert w.INDEX_HAS_INTRADAY_SQL == f"SELECT EXISTS (SELECT 1 FROM {namespace['TABLE']} WHERE ticker = %s)"


def test_trading_hours_from_the_symbol():
    hours = w.trading_hours(INFO)
    assert (hours.start_min, hours.end_min) == (9 * 60, 16 * 60 + 30)
    assert hours.day_start(at(14)) == at(9) and hours.day_end(at(9, 15)) == at(16, 30)
    assert w.trading_hours({"session": "0900-1200,1330-1600:23456", "timezone": "Asia/Jakarta"}).end_min == 16 * 60
    assert w.trading_hours({"session": "", "timezone": "Asia/Bangkok"}) is None
    assert w.trading_hours({"session": "0900-1630", "timezone": "Mars/Base"}) is None
    assert w.trading_hours({"session": "1700-0900", "timezone": "Asia/Bangkok"}) is None


def test_stock_bar_needs_volume_and_index_bar_may_lack_it():
    assert w.values_of(symbol("BBCA"), [at(9), 1, 2, 0.5, 1.5]) is None
    assert w.values_of(symbol("IHSG"), [at(9), 7000, 7010, 6990, 7005]) == (at(9), (7000, 7010, 6990, 7005, None))
    assert w.values_of(symbol("BBCA"), [at(9), 1, 2, 0.5, 1.5, 100]) == (at(9), (1, 2, 0.5, 1.5, 100))


@pytest.mark.parametrize("values", [
    [0, 1, 2, 3, 4, 5], [1.5, 1, 2, 3, 4, 5], [1, 1, 2, 3, 4, -1], [1, float("nan"), 2, 3, 4, 5],
    [1, "1", 2, 3, 4, 5], [1, 2, 3],
])
def test_malformed_bars_are_dropped(values):
    assert w.values_of(symbol("BBCA"), values) is None


def test_frames_round_trip():
    packet = w.frame('{"m":"x"}') + w.frame("~h~1")
    assert list(w.messages(packet)) == ['{"m":"x"}', "~h~1"]
    with pytest.raises(ValueError):
        list(w.messages("~m~99~m~short"))


def planned(ticker="BBCA", indexes=frozenset({"IHSG"})):
    state = w.State()
    state.plan(scope(indexes))
    for tf in ("15m", "5m", "D"):
        if (tf, ticker) in state.series:
            state.resolved(state.series[(tf, ticker)], INFO)
    return state


def event(method, session_id, *bars):
    return {"m": method, "p": [session_id, {"sds_1": {"s": [{"v": list(b)} for b in bars]}}]}


def test_events_resolve_the_session_and_its_derived_series():
    state = w.State()
    state.plan(scope())
    s15 = state.series[("15m", "BBCA")]
    sessions = {"cs_1": s15}
    assert list(w.bars_of_event(state, {"m": "symbol_resolved", "p": ["cs_1", "symbol_1", INFO]}, sessions)) == []
    assert s15.delay_s == 600 and s15.hours.end_min == 990
    assert state.series[("4h", "BBCA")].hours == s15.hours and state.series[("1h", "BBCA")].delay_s == 600
    got = list(w.bars_of_event(state, event("du", "cs_1", (at(9), 1, 2, 0.5, 1.5, 10), (1,)), sessions))
    assert got == [(s15, at(9), (1, 2, 0.5, 1.5, 10), "du")]
    with pytest.raises(ValueError):
        list(w.bars_of_event(state, {"m": "critical_error", "p": ["cs_1", "exceed limit"]}, sessions))


def bar(t, o, h, l, c, v):
    return t, (o, h, l, c, v)


def feed(state, tf, ticker, bars, at_ms=1, now_s=None, method="du"):
    series = state.series[(tf, ticker)]
    received = [(series, t, values, method) for t, values in bars]
    return w.process(state, received, at_ms, now_s if now_s is not None else bars[-1][0] + 60)


def test_only_a_changed_value_is_written():
    state = planned()
    first = feed(state, "5m", "BBCA", [bar(at(9), 100, 101, 99, 100, 10)])
    assert [(c.tf, c.event, c.new) for c in first] == [("5m", "du", True)]
    assert feed(state, "5m", "BBCA", [bar(at(9), 100, 101, 99, 100, 10)], method="timescale_update") == []
    again = feed(state, "5m", "BBCA", [bar(at(9), 100, 102, 99, 101, 12)])
    assert [(c.new, c.values) for c in again] == [(False, (100, 102, 99, 101, 12))]
    assert again[0].seq > first[0].seq


def test_sequence_never_repeats():
    seq = w.Sequence()
    values = [seq.next() for _ in range(1000)]
    assert values == sorted(set(values))


def test_next_bar_closes_the_bar_before_it_and_its_closed_state_survives_a_resend():
    state = planned()
    feed(state, "5m", "BBCA", [bar(at(9), 100, 101, 99, 100, 10)])
    out = feed(state, "5m", "BBCA", [bar(at(9, 5), 100, 100, 100, 100, 1)])
    assert [(c.bar_open_s, c.event, c.closed_by) for c in out] == [(at(9, 5), "du", None), (at(9), "close", "next_bar")]
    # TradingView's snapshot after a reconnect sends both bars again: no value written, nothing reopened; the bars were
    # pushed before any snapshot (not linked), so the snapshot only links 09:05 to 09:00, once
    snapshot = [bar(at(9), 100, 101, 99, 100, 10), bar(at(9, 5), 100, 100, 100, 100, 1)]
    links = feed(state, "5m", "BBCA", snapshot, method="timescale_update")
    assert [(c.bar_open_s, c.event, c.prev, c.revised) for c in links] == [(at(9, 5), "link", at(9), False)]
    assert feed(state, "5m", "BBCA", snapshot, method="timescale_update") == []
    assert state.series[("5m", "BBCA")].bars[at(9)].status == "closed"


def test_a_changed_closed_bar_is_a_revision_and_stays_closed():
    state = planned()
    feed(state, "5m", "BBCA", [bar(at(15, 55), 100, 101, 99, 100, 10), bar(at(16), 100, 100, 100, 100, 1)])
    (revision,) = feed(state, "5m", "BBCA", [bar(at(15, 55), 100, 101, 99, 100, 11)])
    assert revision.revised and revision.status == "closed"
    assert "revised_after_close_ms" in revision.fields() and "status" not in revision.fields()


def test_clock_closes_at_the_bar_end_plus_feed_delay_plus_grace():
    state = planned()
    s5 = state.series[("5m", "BBCA")]
    feed(state, "5m", "BBCA", [bar(at(11, 55), 100, 101, 99, 100, 10)])
    edge = at(12) + 600 + w.CLOSE_GRACE_S
    assert w.closable(s5, edge - 1) == [] and w.closable(s5, edge) == [(at(11, 55), "clock")]


def test_the_clock_closes_a_bar_only_as_far_as_the_feed_was_heard():
    """ERRORS M1751: while the feed is away a bar stays live; a derived one goes by the socket of the bars it is made of."""
    state, late = planned(), at(16)
    for tf in ("5m", w.DERIVED_FROM):
        feed(state, tf, "BBCA", [bar(at(h, m), 100, 101, 99, 100, 10) for h in (9, 10, 11) for m in (0, 15, 30, 45)])
    line = w.Line(at(11, 50))
    for tf in ("5m", w.DERIVED_FROM):
        state.series[(tf, "BBCA")].linked, state.series[(tf, "BBCA")].line = True, line
    known = lambda tf: w.closable(state.series[(tf, "BBCA")], w.known_to(state, state.series[(tf, "BBCA")], late))   # noqa: E731
    assert known("5m") == [] and known("1h") == [] and known("4h") == []
    line.heard_s = late
    assert known("5m") == [(at(11, 45), "clock")] and [by for _, by in known("1h")] == ["clock"]
    state.series[(w.DERIVED_FROM, "BBCA")].linked = False                               # its socket was opened again: what was missed is still to come
    assert known("1h") == [] and known("5m") != []


def test_a_daily_bar_ends_at_the_session_end():
    state = planned()
    d = state.series[("D", "BBCA")]
    feed(state, "D", "BBCA", [bar(at(9), 5875, 6025, 5875, 6025, 93600300)])
    edge = at(16, 30) + 600 + w.CLOSE_GRACE_S                     # 16:42 WIB, not 09:00 the next day
    assert w.closable(d, edge - 1) == [] and w.closable(d, edge) == [(at(9), "clock")]


def test_a_bar_carries_when_it_ends_for_a_reader_countdown():
    state = planned()
    (five,) = feed(state, "5m", "BBCA", [bar(at(11, 55), 100, 101, 99, 100, 10)])
    assert five.end == at(12) and five.fields()["end_s"] == at(12) and five.message()["e"] == at(12)
    (daily,) = feed(state, "D", "BBCA", [bar(at(9), 5875, 6025, 5875, 6025, 93600300)])
    assert daily.end == at(16, 30)                                 # the session's end, not the next midnight
    (closed,) = w.close_bars(state, state.series[("5m", "BBCA")], at(12) + 600 + w.CLOSE_GRACE_S, 1)
    assert closed.end == at(12) and closed.message()["e"] == at(12)
    # trading hours not sent: a bar shorter than a day keeps its own length, a daily bar's end is not known
    bare = w.State()
    bare.plan(scope())
    (short,) = feed(bare, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1)])
    (day,) = feed(bare, "D", "BBCA", [bar(at(9), 1, 1, 1, 1, 1)])
    assert short.end == at(9, 5) and day.end is None
    assert day.fields()["end_s"] == w.NO_VALUE and day.message()["e"] is None


def test_unknown_delay_never_closes_by_clock():
    state = w.State()
    state.plan(scope())
    feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1)])
    assert w.closable(state.series[("5m", "BBCA")], at(23)) == []


def test_1h_and_4h_are_sums_of_15m_bars_from_the_session_start():
    state = planned()
    bars15 = [bar(at(9, 0), 10, 12, 9, 11, 100), bar(at(9, 45), 11, 13, 10, 12, 50), bar(at(10), 12, 12, 8, 9, 30),
              bar(at(13, 30), 9, 10, 9, 10, 5), bar(at(16), 10, 10, 10, 10, 7)]
    feed(state, "15m", "BBCA", bars15, now_s=at(9))
    h1, h4 = state.series[("1h", "BBCA")], state.series[("4h", "BBCA")]
    assert {t: b.values for t, b in h1.bars.items()} == {
        at(9): (10, 13, 9, 12, 150), at(10): (12, 12, 8, 9, 30), at(13): (9, 10, 9, 10, 5), at(16): (10, 10, 10, 10, 7)}
    assert {t: b.values for t, b in h4.bars.items()} == {at(9): (10, 13, 8, 9, 180), at(13): (9, 10, 9, 10, 12)}
    # a push for 16:00 moves the 1h 16:00 and the 4h 13:00 bars, nothing else
    out = feed(state, "15m", "BBCA", [bar(at(16), 10, 11, 10, 11, 9)], now_s=at(16))
    assert sorted((c.tf, c.bar_open_s) for c in out if c.event != "close") == [
        ("15m", at(16)), ("1h", at(16)), ("4h", at(13))]
    assert h4.bars[at(13)].values == (9, 11, 9, 11, 14)


def test_an_index_sum_has_no_volume():
    state = planned("IHSG")
    feed(state, "15m", "IHSG", [bar(at(9), 7000, 7010, 6990, 7005, None), bar(at(9, 15), 7005, 7020, 7000, 7015, None)])
    assert state.series[("1h", "IHSG")].bars[at(9)].values == (7000, 7020, 6990, 7015, None)


def test_a_bucket_older_than_the_bars_held_is_not_summed():
    state = planned()
    s15 = state.series[("15m", "BBCA")]
    feed(state, "15m", "BBCA", [bar(at(13, 45), 1, 1, 1, 1, 1)])        # the 13:30 bar of this bucket is not held
    assert at(13) not in state.series[("4h", "BBCA")].bars
    assert w.derive(state, s15, [at(13, 45)], 1) == []


def test_without_session_hours_nothing_is_summed():
    state = w.State()
    state.plan(scope())
    feed(state, "15m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1)])
    assert state.series[("1h", "BBCA")].bars == {}


def test_memory_keeps_only_the_newest_bars():
    state = planned()
    feed(state, "5m", "BBCA", [bar(at(9) + 300 * i, 1, 1, 1, 1, i) for i in range(w.KEEP_BARS + 5)])
    s5 = state.series[("5m", "BBCA")]
    assert len(s5.bars) == w.KEEP_BARS and min(s5.bars) == at(9) + 300 * 5


def test_a_failed_write_is_forgotten_so_it_is_sent_again():
    state = planned()
    changes = feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1), bar(at(9, 5), 2, 2, 2, 2, 2)])
    state.forget(changes)
    s5 = state.series[("5m", "BBCA")]
    assert s5.bars == {}
    again = feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1), bar(at(9, 5), 2, 2, 2, 2, 2)])
    assert len([c for c in again if c.event != "close"]) == 2
    closes = w.close_bars(state, s5, at(20), 1)
    assert [(c.bar_open_s, c.closed_by) for c in closes] == [(at(9, 5), "clock")]
    state.forget(closes)
    assert s5.bars[at(9, 5)].status == "live" and w.closable(s5, at(20)) == [(at(9, 5), "clock")]


def test_deliver_forgets_on_failure():
    state = planned()
    changes = feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1)])

    async def broken(_):
        raise OSError("redis down")

    with pytest.raises(OSError):
        asyncio.run(w.deliver(state, broken, changes))
    assert state.series[("5m", "BBCA")].bars == {}


def test_capacity_guard():
    native = w.State().plan(scope())
    assert [len(s) for s in w.plan_shards(native, 10, 2)] == [10, 3]
    with pytest.raises(ValueError, match="require 2 sockets"):
        w.plan_shards(native, 10, 1)


def test_positive_env(monkeypatch):
    monkeypatch.setenv("X_N", "abc")
    with pytest.raises(ValueError, match="positive integer"):
        w.positive_env("X_N", 1)
    monkeypatch.setenv("X_N", "0")
    with pytest.raises(ValueError):
        w.positive_env("X_N", 1)


def test_reload_time_and_next_reload():
    assert w.reload_time("8:30") == (8, 30)
    with pytest.raises(ValueError):
        w.reload_time("25:00")
    before = datetime(2026, 12, 11, 8, 0, tzinfo=w.JAKARTA)
    after = datetime(2026, 12, 11, 9, 0, tzinfo=w.JAKARTA)
    assert w.seconds_to_next(before, (8, 30)) == 1800
    assert w.seconds_to_next(after, (8, 30)) == 23.5 * 3600


def test_reader_account(monkeypatch):
    monkeypatch.delenv("REDIS_READER_USER", raising=False)
    monkeypatch.delenv("REDIS_READER_PASSWORD", raising=False)
    assert w.reader_account() is None
    monkeypatch.setenv("REDIS_READER_USER", "edge-reader")
    with pytest.raises(ValueError, match="both"):
        w.reader_account()
    monkeypatch.setenv("REDIS_READER_PASSWORD", "x")
    assert w.reader_account() == ("edge-reader", "x")
    monkeypatch.setenv("REDIS_READER_USER", "bad user")
    with pytest.raises(ValueError):
        w.reader_account()


class FakePipeline:
    def __init__(self, client, transaction):
        self.client, self.transaction, self.calls = client, transaction, []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    def __getattr__(self, name):
        def call(*args, **kwargs):
            self.calls.append((name, args, kwargs))
        return call

    async def execute(self):
        self.client.log.append(("exec", self.transaction, self.calls))
        return [self.client.answer(name, args) for name, args, _ in self.calls]


class FakeRedis:
    def __init__(self, data=None):
        self.log, self.data = [], data or {}

    def pipeline(self, transaction):
        return FakePipeline(self, transaction)

    async def publish(self, channel, message):
        self.log.append(("publish", channel, json.loads(message)))

    def answer(self, name, args):
        if name == "zrevrange":
            return self.data.get(args[0], [])
        if name == "hmget":
            return self.data.get(args[0], [None] * len(args[1]))
        if name == "zrangebyscore":
            return [m for m in self.data.get(args[0], []) if args[1] <= int(m) <= args[2]]
        if name == "hgetall":
            return self.data.get(args[0], {})
        return None


def test_write_then_publish_new_bar_and_close():
    state = planned()
    client = FakeRedis()
    feed(state, "5m", "BBCA", [bar(at(9), 1, 2, 0.5, 1.5, 100)])
    changes = feed(state, "5m", "BBCA", [bar(at(9, 5), 1, 1, 1, 1, 1)])
    asyncio.run(w.write_changes(client, changes, 172800, now_s=at(9, 6)))
    (_, transaction, calls), publish = client.log
    assert transaction is True and publish[0] == "publish" and publish[1] == w.CHANNEL
    new_key, old_key = "idx:ohlcv:5m:BBCA:" + str(at(9, 5)), "idx:ohlcv:5m:BBCA:" + str(at(9))
    names = [(name, args[0]) for name, args, _ in calls]
    assert names == [("hset", new_key), ("hsetnx", new_key), ("expire", new_key), ("zadd", "idx:bars:5m:BBCA"),
                     ("zremrangebyscore", "idx:bars:5m:BBCA"), ("expire", "idx:bars:5m:BBCA"),
                     ("hset", old_key), ("hsetnx", old_key), ("hsetnx", old_key)]
    assert calls[1][1] == (new_key, "status", "live")
    assert calls[4][1] == ("idx:bars:5m:BBCA", "-inf", f"({at(9, 6) - 172800}")
    assert calls[6][2]["mapping"]["status"] == "closed" and calls[7][1][1] == "closed_at_ms"
    assert [(m["tf"], m["t"], m["b"], m["st"]) for m in publish[2]] == [
        ("5m", "BBCA", at(9, 5), "live"), ("5m", "BBCA", at(9), "closed")]
    assert all(m["seq"] for m in publish[2])


def test_restore_reads_the_newest_bars_back():
    state = planned()
    key = "idx:ohlcv:5m:BBCA:"
    client = FakeRedis({
        "idx:bars:5m:BBCA": [str(at(9, 5)), str(at(9))],
        key + str(at(9, 5)): ["1.0", "1.0", "1.0", "1.0", "1.0", "live", str(at(9))],
        key + str(at(9)): ["1.0", "2.0", "0.5", "1.5", "100.0", "closed"],
        "idx:bars:5m:IHSG": [str(at(9))],
        "idx:ohlcv:5m:IHSG:" + str(at(9)): ["7000.0", "7010.0", "6990.0", "7005.0", "null", "closed"],
    })
    held = asyncio.run(w.restore(client, list(state.series.values())))
    s5 = state.series[("5m", "BBCA")]
    assert held == 3 and s5.latest_open_s == at(9, 5) and s5.bars[at(9)].status == "closed"
    assert state.series[("5m", "IHSG")].bars[at(9)].values == (7000.0, 7010.0, 6990.0, 7005.0, None)
    assert all(s.restored for s in state.series.values())
    # the snapshot after the restart sends the same values: nothing is written, the closed bar stays closed
    snapshot = [bar(at(9), 1.0, 2.0, 0.5, 1.5, 100.0), bar(at(9, 5), 1.0, 1.0, 1.0, 1.0, 1.0)]
    assert feed(state, "5m", "BBCA", snapshot, method="timescale_update") == []
    assert asyncio.run(w.restore(client, list(state.series.values()))) == 0


def test_each_bar_carries_the_open_of_the_bar_before_it():
    """Solution B (ERRORS M667): a bar's link (prev_s, message field p) lets a reader prove no bar is missing."""
    state = planned()
    snap = feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1), bar(at(9, 5), 1, 1, 1, 1, 1)], method="timescale_update")
    assert [(c.bar_open_s, c.prev) for c in snap if c.event != "close"] == [(at(9), None), (at(9, 5), at(9))]
    (push, _) = feed(state, "5m", "BBCA", [bar(at(9, 10), 1, 1, 1, 1, 1)])
    assert push.prev == at(9, 5) and push.fields()["prev_s"] == at(9, 5) and push.message()["p"] == at(9, 5)
    assert snap[0].fields()["prev_s"] == w.NO_VALUE and snap[0].message()["p"] is None
    # a change of the live bar keeps its link
    (tick,) = feed(state, "5m", "BBCA", [bar(at(9, 10), 1, 2, 1, 2, 3)])
    assert tick.prev == at(9, 5) and tick.event == "du"


def test_a_new_bar_sent_as_a_one_bar_snapshot_links_to_the_bar_before_it():
    """ERRORS M670 (the market test 2026-12-11): TradingView sends a new bar of a running socket as a one-bar
    timescale_update as often as a du; it follows the newest bar like a push, and the next push keeps that link."""
    state = planned()
    s5 = state.series[("5m", "BBCA")]
    feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1), bar(at(9, 5), 1, 1, 1, 1, 1)], method="timescale_update")
    out = feed(state, "5m", "BBCA", [bar(at(9, 10), 1, 1, 1, 1, 1)], method="timescale_update")
    assert {c.bar_open_s: c.prev for c in out if c.event != "close"} == {at(9, 10): at(9, 5)}
    (tick,) = feed(state, "5m", "BBCA", [bar(at(9, 10), 1, 2, 1, 2, 3)])
    assert tick.prev == at(9, 5)
    # the first snapshot of a new socket still links nothing it cannot prove
    s5.linked = False
    out = feed(state, "5m", "BBCA", [bar(at(9, 30), 1, 1, 1, 1, 1)], method="timescale_update")
    assert {c.bar_open_s: c.prev for c in out if c.event != "close"} == {at(9, 30): None}


def test_a_reconnect_after_a_gap_leaves_the_first_new_bar_unlinked():
    state = planned()
    s5 = state.series[("5m", "BBCA")]
    feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1), bar(at(9, 5), 1, 1, 1, 1, 1)], method="timescale_update")
    feed(state, "5m", "BBCA", [bar(at(9, 10), 1, 1, 1, 1, 1)])
    s5.linked = False                                        # the socket ended; a new one is subscribing
    (early, *_) = feed(state, "5m", "BBCA", [bar(at(9, 30), 1, 1, 1, 1, 1)])
    assert early.prev is None                                # pushed before the snapshot: bars may have come between
    out = feed(state, "5m", "BBCA", [bar(at(9, 25), 1, 1, 1, 1, 1), bar(at(9, 30), 1, 1, 1, 1, 1)],
               method="timescale_update")
    links = {c.bar_open_s: c.prev for c in out if c.event != "close"}
    assert links == {at(9, 25): None, at(9, 30): at(9, 25)}  # 09:15 and 09:20 may be missing: 09:25 has no link
    # a reconnect whose snapshot reaches back to bars held keeps every link and writes nothing
    s5.linked = False
    assert feed(state, "5m", "BBCA", [bar(at(9, 25), 1, 1, 1, 1, 1), bar(at(9, 30), 1, 1, 1, 1, 1)],
                method="timescale_update") == []
    assert s5.bars[at(9, 25)].prev is None and s5.bars[at(9, 30)].prev == at(9, 25)


def test_a_bar_dropped_by_a_failed_write_comes_back_with_its_link():
    state = planned()
    feed(state, "5m", "BBCA", [bar(at(9), 1, 1, 1, 1, 1)], method="timescale_update")
    (new, *_) = feed(state, "5m", "BBCA", [bar(at(9, 5), 1, 1, 1, 1, 1)])
    state.forget([new])
    (again, *_) = feed(state, "5m", "BBCA", [bar(at(9, 5), 1, 1, 1, 1, 1)])
    assert again.new and again.prev == at(9)


def test_1h_and_4h_links_follow_their_15m_bars():
    state = planned()
    day = [bar(at(9, 0), 10, 12, 9, 11, 100), bar(at(9, 45), 11, 13, 10, 12, 50), bar(at(10), 12, 12, 8, 9, 30),
           bar(at(13, 30), 9, 10, 9, 10, 5)]
    feed(state, "15m", "BBCA", day, now_s=at(9), method="timescale_update")
    h1 = state.series[("1h", "BBCA")]
    assert {t: b.prev for t, b in h1.bars.items()} == {at(9): None, at(10): at(9), at(13): at(10)}
    # a 15m bar after a gap has no link: its 1h bucket has none either, the next bucket links to it
    state.series[("15m", "BBCA")].linked = False
    feed(state, "15m", "BBCA", [bar(at(14, 15), 9, 9, 9, 9, 1), bar(at(15), 9, 9, 9, 9, 1)], now_s=at(15),
         method="timescale_update")
    assert h1.bars[at(14)].prev is None and h1.bars[at(15)].prev == at(14)


def test_bar_from_redis_reads_the_link():
    assert w.bar_from_redis(["1", "1", "1", "1", "1", "live", "1796868000"]).prev == 1796868000
    assert w.bar_from_redis(["1", "1", "1", "1", "1", "live", "null"]).prev is None
    assert w.bar_from_redis(["1", "1", "1", "1", "1", "live", None]).prev is None


def test_bar_from_redis_rejects_partial_rows():
    assert w.bar_from_redis([None] * 6) is None
    assert w.bar_from_redis(["1", "1", "x", "1", "1", "live"]) is None
    assert w.bar_from_redis(["1", "1", "1", "1", "1", None]).status == "live"


def test_compare_bars_reports_matches_gaps_and_differences():
    T = at(9)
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


def redis_bar(o, h, l, c, v, status="closed"):
    return {"open": str(o), "high": str(h), "low": str(l), "close": str(c), "volume": str(v), "status": status}


def test_the_daily_check_reads_redis_through_the_bar_index_in_pipelines():
    day = datetime(2026, 12, 10).date()
    client = FakeRedis({
        "idx:bars:15m:BBCA": [str(at(9)), str(at(9, 15)), str(at(9) - 86400)],   # the day before is not read
        "idx:ohlcv:15m:BBCA:" + str(at(9)): redis_bar(1, 2, 0.5, 1.5, 10),
        "idx:ohlcv:15m:BBCA:" + str(at(9, 15)): redis_bar(1, 2, 0.5, 1.5, 10, "live"),
    })
    found = asyncio.run(w.redis_session_bars(client, "15m", ["BBCA", "BBRI"], day, chunk=1))
    assert set(found) == {"BBCA"} and sorted(found["BBCA"]) == [at(9), at(9, 15)]
    assert all(transaction is False for _, transaction, _ in client.log)      # the reader account has no MULTI


class FakeConnection:
    def __init__(self, rows):
        self.rows, self.calls = rows, []

    def execute(self, sql, params):
        self.calls.append((sql, params))
        return self

    def fetchall(self):
        return self.rows


def test_the_daily_check_reads_postgres_once_per_timeframe_for_the_scope():
    day = datetime(2026, 12, 10).date()
    connection = FakeConnection([("BBCA", at(9), 1, 2, 0.5, 1.5, 10), ("BBCA", None, 1, 1, 1, 1, 1)])
    found = w.postgres_session_bars(connection, "15m", ["BBCA", "BBRI"], day)
    (sql, params), = connection.calls
    assert "ticker = ANY(%s)" in sql and "timeframe = %s" in sql and params[:2] == ("15m", ["BBCA", "BBRI"])
    assert params[2].timestamp() == DAY and params[3].timestamp() == DAY + 86400
    assert found == {"BBCA": {at(9): dict(open=1, high=2, low=0.5, close=1.5, volume=10)}}   # a row without a bar time
    connection = FakeConnection([])
    w.postgres_session_bars(connection, "D", ["BBCA"], day)
    assert '"Price_Stock_Indonesia_IDX" WHERE date = %s' in connection.calls[0][0]
    assert connection.calls[0][1] == (day, ["BBCA"])


def test_the_daily_check_report_counts_every_kind_per_timeframe():
    day = datetime(2026, 12, 10).date()
    tickers = {tf: ["BBCA", "BBRI"] for tf in w.TIMEFRAMES}
    tickers["D"] = ["BBCA", "BBRI", "LQ45"]
    redis = {tf: {} for tf in w.TIMEFRAMES}
    pg = {tf: {} for tf in w.TIMEFRAMES}
    same = dict(open=1, high=2, low=0.5, close=1.5, volume=10)
    redis["D"] = {"BBCA": {at(9): redis_bar(1, 2, 0.5, 1.5, 10)}, "BBRI": {at(9): redis_bar(1, 2, 0.5, 1.6, 10)}}
    pg["D"] = {"BBCA": {at(9): same}, "BBRI": {at(9): same}, "LQ45": {at(9): same}}
    redis["15m"] = {"BBCA": {at(9): redis_bar(1, 2, 0.5, 1.5, 10), at(9, 15): redis_bar(1, 2, 0.5, 1.5, 10, "live"),
                             at(9, 30): redis_bar(1, 2, 0.5, 1.5, 10)}}
    pg["15m"] = {"BBCA": {at(9): same, at(9, 15): same}}
    report = w.check_report(day, tickers, redis, pg)
    assert report["session_date"] == "2026-12-10" and report["error"] is None and report["more_items"] == 0
    d, m15 = report["timeframes"]["D"], report["timeframes"]["15m"]
    assert (d["tickers"], d["postgres_bars"], d["matching"], d["differing"], d["missing_in_redis"]) == (3, 3, 1, 1, 1)
    assert (m15["matching"], m15["not_closed"], m15["missing_in_postgres"]) == (1, 1, 1)
    kinds = {(i["ticker"], i["tf"], i["kind"]): (i["count"], i["first"]) for i in report["items"]}
    assert kinds == {("BBRI", "D", "differing"): (1, "09:00"), ("LQ45", "D", "missing_in_redis"): (1, "09:00"),
                     ("BBCA", "15m", "not_closed"): (1, "09:15"), ("BBCA", "15m", "missing_in_postgres"): (1, "09:30")}
    assert w.check_problems(report) == 4
    clean = w.check_report(day, {tf: ["BBCA"] for tf in w.TIMEFRAMES},
                           {tf: {"BBCA": {at(9): redis_bar(1, 2, 0.5, 1.5, 10)}} for tf in w.TIMEFRAMES},
                           {tf: {"BBCA": {at(9): same}} for tf in w.TIMEFRAMES})
    assert w.check_problems(clean) == 0 and "D=1/1" in w.check_summary(clean)
    assert w.check_problems({**clean, "error": "OperationalError"}) == 1


def test_the_daily_check_report_keeps_the_largest_items():
    day = datetime(2026, 12, 10).date()
    names = [f"T{n:03d}" for n in range(40)]
    tickers = {tf: names for tf in w.TIMEFRAMES}
    pg = {tf: {name: {at(9) + i * 300: dict(open=1, high=1, low=1, close=1, volume=1) for i in range(n % 7 + 1)}
               for n, name in enumerate(names)} if tf == "5m" else {} for tf in w.TIMEFRAMES}
    report = w.check_report(day, tickers, {tf: {} for tf in w.TIMEFRAMES}, pg)
    assert len(report["items"]) == w.CHECK_ITEMS and report["more_items"] == 40 - w.CHECK_ITEMS
    assert [i["count"] for i in report["items"]] == sorted((i["count"] for i in report["items"]), reverse=True)
    assert report["timeframes"]["5m"]["missing_in_redis"] == sum(n % 7 + 1 for n in range(40))


def test_the_report_is_the_shape_telegram_monitor_accepts():
    """The worker's report against telegram-monitor's parser (source IDX_Redis_Check), so the two never drift apart."""
    import importlib.util
    pytest.importorskip("psycopg")
    path = Path(__file__).resolve().parent.parent / "telegram-monitor" / "telegram_monitor.py"
    spec = importlib.util.spec_from_file_location("telegram_monitor_contract", path)
    monitor = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = monitor                         # dataclasses look their module up by name
    spec.loader.exec_module(monitor)
    assert monitor.REDIS_CHECK_SOURCE == w.CHECK_SOURCE
    assert monitor.REDIS_CHECK_TIMEFRAMES == w.TIMEFRAMES and tuple(monitor.REDIS_CHECK_KINDS) == w.CHECK_KINDS
    day = datetime(2026, 12, 10).date()
    names = [f"T{n:03d}" for n in range(40)]
    pg = {tf: {name: {at(9): dict(open=1, high=1, low=1, close=1, volume=1)} for name in names} for tf in w.TIMEFRAMES}
    report = json.loads(json.dumps(w.check_report(day, {tf: names for tf in w.TIMEFRAMES},
                                                  {tf: {} for tf in w.TIMEFRAMES}, pg)))
    parsed = monitor.parse_redis_check(w.check_execution_id(day), report)
    assert len(parsed.items) == w.CHECK_ITEMS and parsed.more_items == 5 * 40 - w.CHECK_ITEMS
    manual = w.check_execution_id(day, datetime(2026, 12, 10, 21, 5, tzinfo=w.JAKARTA))
    failed = {**report, "error": "OperationalError", "timeframes": {}, "items": [], "more_items": 0}
    assert monitor.parse_redis_check(manual, failed).error == "OperationalError"


def test_the_check_ids():
    day = datetime(2026, 12, 10).date()
    assert w.check_execution_id(day) == "idx-redis-check-2026-12-10"
    assert w.check_execution_id(day, datetime(2026, 12, 10, 21, 5, tzinfo=w.JAKARTA)) == \
        "idx-redis-check-manual-2026-12-10-2105"
    with pytest.raises(ValueError, match="IDX_CHECK_AT"):
        w.reload_time("7", "IDX_CHECK_AT")


def test_reader_rules_read_and_listen_only():
    rules = " ".join(w.READER_RULES)
    assert "~idx:*" in rules and f"&{w.CHANNEL}" in rules and "-@all" in rules
    assert not any(r.lstrip("+").split("|")[0] in {"hset", "set", "del", "publish", "flushall", "config", "keys", "acl"}
                   for r in w.READER_RULES if r.startswith("+"))


def test_close_detail_names_who_closed_the_socket_and_its_code():
    from websockets.exceptions import ConnectionClosedError, ConnectionClosedOK
    from websockets.frames import Close
    assert w.close_detail(None) == "by=none code=none"
    assert w.close_detail(ConnectionClosedError(None, None)) == "by=none code=none"
    assert w.close_detail(ConnectionClosedError(Close(1011, "overloaded"), None)) == \
        "by=server code=1011 close_reason='overloaded'"
    assert w.close_detail(ConnectionClosedOK(None, Close(1000, ""))) == "by=worker code=1000 close_reason='-'"
    assert w.close_detail(TimeoutError()) == "by=none code=none"


# ---- the silence watch (EXEC-IDX-REDIS-PILOT tahap 2: "worker diam > 60 s di jam bursa") ----------------------------
from datetime import datetime as _dt  # noqa: E402
from zoneinfo import ZoneInfo as _Zone  # noqa: E402

IDX_HOURS = w.trading_hours({"session": "0900-1200,1330-1550:2345|0900-1130,1400-1550:6", "timezone": "Asia/Jakarta"})


def jkt(text):
    """Unix seconds of a Jakarta time 'YYYY-MM-DD HH:MM:SS'."""
    return _dt.strptime(text, "%Y-%m-%d %H:%M:%S").replace(tzinfo=_Zone("Asia/Jakarta")).timestamp()


def test_the_session_parts_hold_the_breaks_and_fridays_own_hours():
    assert IDX_HOURS.start_min == 9 * 60 and IDX_HOURS.end_min == 15 * 60 + 50
    wed, fri, sat = "2026-12-16", "2026-12-18", "2026-12-19"
    assert w.in_session(IDX_HOURS, jkt(f"{wed} 10:00:00")) and w.in_session(IDX_HOURS, jkt(f"{wed} 14:00:00"))
    assert not w.in_session(IDX_HOURS, jkt(f"{wed} 12:30:00"))                     # the lunch break
    assert not w.in_session(IDX_HOURS, jkt(f"{fri} 13:00:00"))                     # Friday's longer break
    assert w.in_session(IDX_HOURS, jkt(f"{fri} 14:30:00"))
    assert not w.in_session(IDX_HOURS, jkt(f"{sat} 10:00:00"))                     # a weekend
    assert not w.in_session(IDX_HOURS, jkt(f"{wed} 16:00:00")) and not w.in_session(None, jkt(f"{wed} 10:00:00"))
    # a string without days reads Monday to Friday
    plain = w.trading_hours({"session": "0900-1600", "timezone": "Asia/Jakarta"})
    assert w.in_session(plain, jkt(f"{wed} 10:00:00")) and not w.in_session(plain, jkt(f"{sat} 10:00:00"))


def test_a_silence_in_a_session_is_told_once_and_its_end_once():
    day = "2026-12-16"
    last = int(jkt(f"{day} 10:00:00") * 1000)
    assert w.silence_event(IDX_HOURS, jkt(f"{day} 10:00:59"), last, None) == (None, None)      # within SILENT_S
    event, since = w.silence_event(IDX_HOURS, jkt(f"{day} 10:01:01"), last, None)
    assert event == "silent" and since == last / 1000
    assert w.silence_event(IDX_HOURS, jkt(f"{day} 10:05:00"), last, since) == (None, since)    # told once
    back = int(jkt(f"{day} 10:05:30") * 1000)
    assert w.silence_event(IDX_HOURS, jkt(f"{day} 10:05:31"), back, since) == ("resumed", None)


def test_no_notice_in_a_break_a_weekend_or_a_day_without_frames():
    wed = "2026-12-16"
    noon = int(jkt(f"{wed} 11:59:59") * 1000)
    assert w.silence_event(IDX_HOURS, jkt(f"{wed} 12:40:00"), noon, None) == (None, None)       # the lunch break
    yesterday = int(jkt("2026-12-15 15:49:00") * 1000)
    assert w.silence_event(IDX_HOURS, jkt(f"{wed} 10:00:00"), yesterday, None) == (None, None)  # a holiday: none today
    friday = int(jkt("2026-12-18 15:49:00") * 1000)
    assert w.silence_event(IDX_HOURS, jkt("2026-12-19 10:00:00"), friday, None) == (None, None)  # a Saturday
    # a silence left open from the day before is dropped, not told as resumed the next morning
    since = jkt("2026-12-15 15:00:00")
    assert w.silence_event(IDX_HOURS, jkt(f"{wed} 08:00:00"), yesterday, since) == (None, None)


def test_a_watch_notice_names_its_event_and_counts_only():
    stats = w.Stats()
    stats.sockets_open, stats.sockets_planned, stats.reconnects = 17, 18, 3
    execution_id, details = w.watch_details("silent", jkt("2026-12-16 10:01:01"), int(jkt("2026-12-16 10:00:00") * 1000), stats)
    assert execution_id == "idx-redis-watch-silent-2026-12-16-1001"
    assert details == {"event": "silent", "at": "2026-12-16 10:01:01", "last_frame": "10:00:00", "silent_s": 61,
                       "sockets_open": 17, "sockets_planned": 18, "reconnects": 3}


def test_a_notice_waits_out_the_monitors_wake_and_ends_after_it(monkeypatch):
    """ERRORS M1252: three tries within 14 s ended before telegram-monitor woke; the schedule every sender shares covers about 3 minutes."""
    import contextlib
    import urllib.request
    slept, sent = [], []

    def urlopen(request, timeout):
        sent.append(json.loads(request.data))
        if len(sent) <= answers_after:
            raise TimeoutError("asleep")
        return contextlib.nullcontext()
    monkeypatch.setenv("TELEGRAM_NOTIFY_URL", "http://monitor.invalid/notify")
    monkeypatch.setenv("TELEGRAM_NOTIFY_SECRET", "s")
    monkeypatch.setattr(urllib.request, "urlopen", urlopen)
    monkeypatch.setattr(w.time, "sleep", slept.append)
    answers_after = len(w.NOTIFY_RETRY_DELAYS)
    assert w.send_notice(w.CHECK_SOURCE, "idx-redis-check-2026-12-23", {"error": None})
    assert tuple(slept) == w.NOTIFY_RETRY_DELAYS
    assert all(x == {"source_table": "IDX_Redis_Check", "execution_id": "idx-redis-check-2026-12-23", "details": {"error": None}} for x in sent)
    slept.clear(), sent.clear()
    answers_after = 99
    assert not w.send_notice(w.WATCH_SOURCE, "x", {}) and tuple(slept) == w.NOTIFY_RETRY_DELAYS
