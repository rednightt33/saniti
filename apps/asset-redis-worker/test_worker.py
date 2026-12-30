"""EXEC-ASSET-DOOR F4: the live worker against a real Redis (TEST_REDIS_URL), a TradingView played by a local WebSocket server, and
Postgres-Assets' own migrations (TEST_DATABASE_URL)."""
import asyncio
import json
import os
import random
from pathlib import Path

import pytest

import worker as w

DAY = w.DAY
D0 = 20_000 * DAY                                          # a day start
REDIS, PG = os.environ.get("TEST_REDIS_URL"), os.environ.get("TEST_DATABASE_URL")
needs_redis = pytest.mark.skipif(not REDIS, reason="TEST_REDIS_URL is not set")
needs_pg = pytest.mark.skipif(not PG, reason="TEST_DATABASE_URL is not set")


def bar(t, seed=0):
    r = random.Random(t * 31 + seed)
    o, c = r.uniform(9, 11), r.uniform(9, 11)
    return t, (o, max(o, c) + r.random(), min(o, c) - r.random(), c, r.uniform(1, 99))


def bars(a, b, seed=0):
    return [bar(t, seed) for t in range(a, b, 300)]


def truth(points, tf):
    """TradingView's own bar of the timeframe: written apart from the worker's code."""
    out = {}
    for t, (o, h, low, c, v) in sorted(points):
        b = out.setdefault(t // w.TF[tf] * w.TF[tf], [o, h, low, c, 0.0])
        b[1], b[2], b[3], b[4] = max(b[1], h), min(b[2], low), c, b[4] + v
    return out


def started(points, now):
    a = w.Asset("CRYPTO:X", "BINANCE:XUSDT")
    rows, first, _ = w.snapshot(a, points[-w.HISTORY:], now)
    a.ready = a.linked = True
    assert first
    return a, rows


def table(rows):
    out = {}
    for r in rows:
        out[(r.tf, r.t)] = r
    return out


def test_the_first_snapshot_holds_today_and_two_whole_days_and_no_half_bar():
    now = D0 + 10 * 3600 + 100
    points = bars(D0 - 9 * DAY, now)
    a, rows = started(points, now)
    got = table(rows)
    for tf, length in w.TF.items():
        want = {t: v for t, v in truth(points, tf).items() if t >= D0 - 2 * DAY}
        mine = {t: r for (f, t), r in got.items() if f == tf}
        assert mine.keys() == want.keys(), tf
        for t, v in want.items():
            assert mine[t].values == pytest.approx(tuple(v)), (tf, t)
            assert mine[t].closed == (t + length <= now // 300 * 300), (tf, t)
            assert mine[t].prev == t - length
    assert min(a.bars) == D0 and a.before == D0 - 300


def test_a_page_that_starts_inside_a_day_leaves_that_days_sums_out(monkeypatch):
    monkeypatch.setattr(w, "HISTORY", 600)                 # 50 h: shorter than the window
    now = D0 + 23 * 3600
    a, rows = started(bars(D0 - 9 * DAY, now), now)
    oldest = now - 600 * 300                               # D0 - 27 h
    opens = {tf: min(r.t for r in rows if r.tf == tf) for tf in w.TF}
    assert opens["1D"] == D0 - DAY and all(opens[tf] > oldest for tf in w.TF)


def test_a_young_coin_keeps_its_first_partial_day():
    now = D0 + 5 * 3600
    a, rows = started(bars(D0 - DAY + 7 * 3600, now), now)
    got = table(rows)
    assert ("1D", D0 - DAY) in got and got[("1D", D0 - DAY)].prev is None


def test_pushes_over_midnight_equal_the_source_and_close_once():
    now = D0 + DAY - 1500
    points = dict(bars(D0 - 3 * DAY, now))
    a, rows = started(sorted(points.items()), now)
    redis = table(rows)
    for t in range(now // 300 * 300, D0 + DAY + 2 * 3600, 300):
        for k in range(3):                                 # the bar moves three times
            v = bar(t, k)[1]
            points[t] = v
            for r in w.push(a, [(t, v)], t + k * 90):
                redis[(r.tf, r.t)] = r
    for tf in w.TF:
        want = {t: v for t, v in truth(points.items(), tf).items() if t >= D0 - 2 * DAY}
        for t, v in want.items():
            r = redis[(tf, t)]
            assert r.values == pytest.approx(tuple(v)), (tf, t)
            assert r.closed == (t + w.TF[tf] <= max(points)), (tf, t)
    assert a.start == D0 + DAY and min(a.bars) == D0 + DAY and a.before == D0 + DAY - 300


def test_a_late_correction_of_yesterday_lands_within_the_hour():
    now = D0 + 600
    points = dict(bars(D0 - 3 * DAY, now))
    a, _ = started(sorted(points.items()), now)
    t = D0 - 300
    o, h, low, c, v = points[t]
    rows = table(w.push(a, [(t, (o, h + 5, low, c, v))], now + 60))
    assert rows[("1D", D0 - DAY)].values[1] == pytest.approx(max(h + 5, max(p[1] for k, p in points.items() if D0 - DAY <= k < D0)))
    assert rows[("5m", t)].closed and rows[("1D", D0 - DAY)].closed


def test_a_quiet_coin_is_closed_by_the_clock():
    now = D0 + 7 * 3600 + 30
    a, _ = started(bars(D0 - DAY, now), now)
    assert ("5m", D0 + 7 * 3600) in a.live
    assert w.rows_of(a, a.bars, (), D0 + 7 * 3600 + 300 + w.GRACE_S - 1, a.start) == []
    rows = w.rows_of(a, a.bars, (), D0 + 7 * 3600 + 300 + w.GRACE_S, a.start)
    assert [(r.tf, r.t, r.closed) for r in rows] == [("5m", D0 + 7 * 3600, True)]
    assert ("5m", D0 + 7 * 3600) not in a.live and ("15m", D0 + 7 * 3600) in a.live
    rows = table(w.push(a, [bar(D0 + 9 * 3600)], D0 + 9 * 3600 + 5))   # two hours without a trade
    assert rows[("5m", D0 + 9 * 3600)].prev == D0 + 7 * 3600 and rows[("1h", D0 + 7 * 3600)].closed


def test_the_clock_closes_a_candle_only_as_far_as_the_feed_was_heard():
    """ERRORS M1771: a feed away from 10:20 on; at 11:02 the hour stood closed at the last price that had come, 101 for a true 98."""
    now = D0 + 7 * 3600 + 30
    a, _ = started(bars(D0 - DAY, now), now)
    late = D0 + 8 * 3600 + w.GRACE_S + 60
    a.linked, a.line = True, w.Line(D0 + 7 * 3600 + 290)
    assert w.rows_of(a, a.bars, (), a.known_to(late), a.start) == [] and ("1h", D0 + 7 * 3600) in a.live
    a.linked = False                                                                    # a new socket: heard, and what was missed is still to come
    a.line = w.Line(late)
    assert w.rows_of(a, a.bars, (), a.known_to(late), a.start) == []
    a.linked = True
    assert ("1h", D0 + 7 * 3600, True) in [(r.tf, r.t, r.closed) for r in w.rows_of(a, a.bars, (), a.known_to(late), a.start)]


def test_a_reconnect_fills_what_was_missed_and_counts_what_was_wrong():
    now = D0 + 12 * 3600
    points = dict(bars(D0 - 4 * DAY, now))
    a, rows = started(sorted(points.items()), now)
    redis = table(rows)
    later = now + 5 * 3600
    points |= dict(bars(now, later))
    wrong = D0 + 3600
    points[wrong] = (*points[wrong][:3], points[wrong][3] + 1e-3, points[wrong][4])
    rows, first, audit = w.snapshot(a, sorted(points.items())[-w.HISTORY:], later)
    assert not first and audit == {"checked": 155 - 12, "missed": 0, "price": 1, "volume": 0}
    redis |= table(rows)
    for tf in w.TF:
        for t, v in truth(points.items(), tf).items():
            if t >= D0 - 2 * DAY:
                assert redis[(tf, t)].values == pytest.approx(tuple(v)), (tf, t)


def test_what_is_not_a_bar_is_refused():
    good = [D0, 1, 2, 0.5, 1.5, 9]
    assert w.point(good) == (D0, (1.0, 2.0, 0.5, 1.5, 9.0))
    assert w.point(good[:5])[1][4] is None
    for bad in ([D0 + 1, *good[1:]], [D0, 1, 2, 0, 1, 9], [D0, 1, 1.2, 0.5, 1.5, 9], [D0, None, 2, 1, 1, 1], [D0, 1, float("nan"), 1, 1, 1], []):
        assert w.point(bad) is None, bad


def test_compare_names_each_kind():
    good = (1.0, 2.0, 0.5, 1.5, 9.0)
    live = lambda v=good, closed=1: [*v, closed, 1, None]   # noqa: E731
    result = w.compare({1: good, 2: good, 3: good, 4: good, 5: good},
                       {1: live(), 2: live((1.0, 2.0, 0.5, 1.6, 9.0)), 3: live(closed=0), 5: live((1.0, 2.0, 0.5, 1.5, 9.5)), 6: live()})
    assert result == {"differing": 1, "missing_in_redis": 1, "missing_in_postgres": 1, "not_closed": 1, "volume_only": 1, "bars": 6}


class TradingView:
    """A local WebSocket server that answers create_series with its bars, pushes what `feed` puts, and can drop its sockets."""

    def __init__(self, series):
        self.series, self.open, self.beats = series, {}, 0
        self.deaf, self.asked, self.deleted = {}, [], []    # symbol -> how many of its next questions get no answer
        self.delays = {}                                    # symbol -> the seconds it is held back (TradingView names none at 0)

    async def __call__(self, ws):
        names = {}
        try:
            async for packet in ws:
                for m in w.messages(packet):
                    if m.startswith("~h~"):
                        self.beats += 1
                        continue
                    m = json.loads(m)
                    if m["m"] == "resolve_symbol":
                        symbol = names[m["p"][0]] = json.loads(m["p"][2][1:])["symbol"]
                        info = {"delay": self.delays[symbol]} if symbol in self.delays else {}
                        await ws.send(w.frame(json.dumps({"m": "symbol_resolved", "p": [m["p"][0], "sym", info]})))
                    elif m["m"] == "chart_delete_session":
                        self.deleted.append(names[m["p"][0]])
                    elif m["m"] == "create_series":
                        name = m["p"][0]
                        symbol, n = names[name], m["p"][5]
                        self.asked.append(symbol)
                        if self.deaf.get(symbol, 0) > 0:
                            self.deaf[symbol] -= 1
                            continue
                        self.open[symbol] = (ws, name)
                        await self.send(ws, "timescale_update", name, sorted(self.series[symbol].items())[-n:])
        except Exception:  # noqa: BLE001 - the worker left
            pass

    async def send(self, ws, method, name, points):
        body = json.dumps({"m": method, "p": [name, {"s1": {"s": [{"v": [t, *v]} for t, v in points]}}]})
        await ws.send(w.frame(body) + w.frame("~h~1"))

    async def trade(self, symbol, t, v, method="du"):
        self.series[symbol][t] = v
        await self.send(*[(ws, method, name) for ws, name in [self.open[symbol]]][0], [(t, v)])


async def until(what, seconds=8):
    for _ in range(int(seconds * 50)):
        if await what():
            return
        await asyncio.sleep(0.02)
    raise AssertionError("did not happen")


@needs_redis
def test_the_whole_way_with_a_drop_an_empty_redis_and_a_move(monkeypatch):
    from redis.asyncio import Redis
    from redis.exceptions import RedisError
    from websockets.asyncio.server import serve

    monkeypatch.setattr(w, "HEARTBEAT_S", 0.2)
    now = {"t": D0 + 12 * 3600 + 10}
    tv = TradingView({s: dict(bars(D0 - 5 * DAY, D0 + 12 * 3600, i)) for i, s in enumerate(("BINANCE:AUSDT", "OKX:BUSDT", "GATE:BUSDT"))})
    tv.delays["OKX:BUSDT"] = 600
    scope = [("CRYPTO:A", "BINANCE:AUSDT"), ("CRYPTO:B", "OKX:BUSDT")]

    async def same(client, asset_id, symbol):
        for tf in w.TF:
            want = {t: v for t, v in truth(tv.series[symbol].items(), tf).items() if t >= D0 - 2 * DAY}
            got = {int(t): json.loads(v) for t, v in (await client.hgetall(w.key(tf, asset_id))).items()}
            if got.keys() != want.keys() or any(got[t][:5] != pytest.approx(want[t]) for t in want):
                return False
        return True

    async def main():
        async with serve(tv, "127.0.0.1", 0) as server, Redis.from_url(REDIS, decode_responses=True) as client:
            await client.flushdb()
            monkeypatch.setattr(w, "URL", f"ws://127.0.0.1:{server.sockets[0].getsockname()[1]}")
            news = client.pubsub()
            await news.subscribe(w.CHANNEL)
            await news.get_message(timeout=1)              # the answer to the subscription itself
            worker = w.Worker(client, RedisError, clock=lambda: now["t"])

            async def forever():
                while True:
                    await worker.feeds(lambda: list(scope))
            task = asyncio.create_task(forever())
            try:
                both = lambda: same(client, "CRYPTO:A", "BINANCE:AUSDT")   # noqa: E731
                await until(both)
                await until(lambda: same(client, "CRYPTO:B", "OKX:BUSDT"))
                assert await client.hgetall(w.VENUES) == dict(scope)
                assert await client.hgetall(w.DELAY) == {"CRYPTO:A": "0", "CRYPTO:B": "600"}
                # a push, and the new bar that TradingView sends as a one-bar timescale_update (ERRORS M670)
                t = D0 + 12 * 3600
                await tv.trade("BINANCE:AUSDT", t, bar(t)[1], "timescale_update")
                await tv.trade("BINANCE:AUSDT", t, bar(t, 5)[1])
                await until(both)
                heard = []
                while m := await news.get_message(ignore_subscribe_messages=True, timeout=0.2):
                    heard += json.loads(m["data"])
                assert {"t": "CRYPTO:A", "reload": 1} in heard
                pushed = [x for x in heard if x.get("tf") == "1D" and x["t"] == "CRYPTO:A"]
                assert pushed[-1]["b"] == D0 and pushed[-1]["e"] == D0 + DAY and pushed[-1]["st"] == "live" and pushed[-1]["p"] == D0 - DAY
                # the socket drops, three bars trade meanwhile
                for k in (1, 2, 3):
                    tv.series["BINANCE:AUSDT"][t + 300 * k] = bar(t + 300 * k)[1]
                now["t"] = t + 1000
                await tv.open["BINANCE:AUSDT"][0].close()
                await until(both)
                assert worker.stats["reconnects"] == 1 and tv.beats > 0
                # Redis comes back empty
                await client.flushdb()
                await until(both)
                await until(lambda: same(client, "CRYPTO:B", "OKX:BUSDT"))
                assert await client.hgetall(w.DELAY) == {"CRYPTO:A": "0", "CRYPTO:B": "600"}
                # the cron moved B to another exchange, and A was dropped
                scope[:] = [("CRYPTO:B", "GATE:BUSDT")]
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
                task2 = asyncio.create_task(forever())
                try:
                    await until(lambda: same(client, "CRYPTO:B", "GATE:BUSDT"))
                    assert await client.keys("asset:bars:*:CRYPTO:A") == [] and await client.hgetall(w.VENUES) == dict(scope)
                    assert await client.hgetall(w.DELAY) == {"CRYPTO:B": "0"}      # the new exchange's own
                    # an hour after midnight the oldest day leaves
                    now["t"] = D0 + DAY + 3700
                    await worker.prune(now["t"])
                    assert min(map(int, await client.hkeys(w.key("5m", "CRYPTO:B")))) == D0 - DAY
                    # the check: equal to the store, then one price off
                    day = D0 - DAY
                    store = {(tf, "CRYPTO:B"): {t: tuple(v) for t, v in truth(tv.series["GATE:BUSDT"].items(), tf).items() if day <= t < D0} for tf in w.TF}
                    report, worth = await w.check(worker, day, lambda ids, d: store)
                    assert report["bars"] == 463 and not any(report[k] for k in w.KINDS) and report["volume_only"] == 0 and not worth
                    store[("1h", "CRYPTO:B")][day] = (1.0, 2.0, 0.5, 1.5, 3.0)
                    report, _ = await w.check(worker, day, lambda ids, d: store)
                    assert report["differing"] == 1 and report["examples"] == [{"asset": "CRYPTO:B", "tf": "1h", "kind": "differing"}]
                finally:
                    task2.cancel()
                    await asyncio.gather(task2, return_exceptions=True)
            finally:
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
                await news.aclose()
    asyncio.run(main())


@needs_redis
def test_a_coin_without_an_answer_is_asked_again_alone(monkeypatch, caplog):
    """ERRORS M1133: 44 coins had no answer after a reconnect; nothing asked again and nothing named them."""
    from redis.asyncio import Redis
    from redis.exceptions import RedisError
    from websockets.asyncio.server import serve

    monkeypatch.setattr(w, "ASK_AGAIN_S", 0.3)
    now = D0 + 12 * 3600 + 10
    tv = TradingView({s: dict(bars(D0 - 5 * DAY, D0 + 12 * 3600, i)) for i, s in enumerate(("BINANCE:AUSDT", "OKX:BUSDT"))})
    tv.deaf["OKX:BUSDT"] = 2

    async def main():
        async with serve(tv, "127.0.0.1", 0) as server, Redis.from_url(REDIS, decode_responses=True) as client:
            await client.flushdb()
            monkeypatch.setattr(w, "URL", f"ws://127.0.0.1:{server.sockets[0].getsockname()[1]}")
            worker = w.Worker(client, RedisError, clock=lambda: now)
            a, b = (w.Asset("CRYPTO:A", "BINANCE:AUSDT"), w.Asset("CRYPTO:B", "OKX:BUSDT"))
            worker.assets = {x.asset_id: x for x in (a, b)}
            task = asyncio.create_task(worker.socket([a, b], 60))
            try:
                async def answered():                      # the others trade on: the socket itself is not silent
                    if a.ready:
                        await tv.trade("BINANCE:AUSDT", D0 + 12 * 3600, bar(D0 + 12 * 3600)[1])
                    return b.ready
                await until(answered)
                assert await client.hlen(w.key("5m", "CRYPTO:B")) == 2 * 288 + 144
                assert tv.asked == ["BINANCE:AUSDT"] + ["OKX:BUSDT"] * 3 and tv.deleted == ["OKX:BUSDT"] * 2
                assert worker.stats["asked_again"] == 2 and worker.stats["sockets_open"] == 1
                t = D0 + 12 * 3600                         # pushes reach the coin through its new session
                await tv.trade("OKX:BUSDT", t, bar(t)[1])

                async def pushed():
                    return await client.hexists(w.key("5m", "CRYPTO:B"), str(t))
                await until(pushed)
                await asyncio.sleep(1.5)
                assert len(tv.asked) == 4                  # all answered: nothing more is asked
            finally:
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
    with caplog.at_level("WARNING"):
        asyncio.run(main())
    assert "unanswered assets=1 CRYPTO:B" in caplog.text


@pytest.mark.parametrize("off, told", [({}, False), ({"CRYPTO:C1": 9}, False), ({"CRYPTO:C1": 10}, True),
                                       ({f"CRYPTO:C{i}": 1 for i in range(28)}, False), ({f"CRYPTO:C{i}": 1 for i in range(30)}, True)])
def test_the_daily_check_tells_only_above_its_limits(off, told):
    """UD563 A: 200 coins of 288 bars = 57,600; 0.05 % is 28.8."""
    good, wrong, day = (1.0, 2.0, 0.5, 1.5, 9.0), (1.0, 2.0, 0.5, 1.6, 9.0), D0

    class Pipe:
        def __init__(self): self.keys = []
        async def __aenter__(self): return self
        async def __aexit__(self, *_): pass
        def hgetall(self, k): self.keys.append(k)
        async def execute(self):
            return [{str(day + 300 * i): json.dumps([*good, 1, 1, None]) for i in range(288)} if ":5m:" in k else {} for k in self.keys]

    class Client:
        def pipeline(self, transaction): return Pipe()
    worker = w.Worker(Client(), OSError)
    worker.assets = {f"CRYPTO:C{i}": None for i in range(200)}
    read = lambda ids, d: {("5m", a): {day + 300 * i: wrong if i < off.get(a, 0) else good for i in range(288)} for a in ids}   # noqa: E731
    report, worth = asyncio.run(w.check(worker, day, read))
    assert report["bars"] == 57_600 and report["differing"] == sum(off.values()) and worth is told


class Keys:
    """a Redis that knows only which keys exist"""
    names: set = set()

    async def exists(self, name):
        return int(name in self.names)


def test_telegram_monitor_accepts_what_the_worker_sends(monkeypatch):
    """The two services meet in one fixed shape: the worker's own request goes through telegram-monitor's parser."""
    import importlib.util
    import sys
    path = Path(__file__).parents[1] / "telegram-monitor/telegram_monitor.py"
    spec = importlib.util.spec_from_file_location("telegram_monitor", path)
    monitor = sys.modules["telegram_monitor"] = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(monitor)
    sent = []

    class Reply:
        __enter__ = lambda self: self   # noqa: E731
        __exit__ = lambda *a: False   # noqa: E731
    monkeypatch.setattr(w.urllib.request, "urlopen", lambda request, timeout: sent.append(json.loads(request.data)) or Reply())
    monkeypatch.setenv("TELEGRAM_NOTIFY_URL", "http://monitor/notify")
    monkeypatch.setenv("TELEGRAM_NOTIFY_SECRET", "s")
    clock, worker = {"t": D0 + 1000.0}, w.Worker(Keys(), OSError, clock=lambda: clock["t"])

    async def sleep(_, real=asyncio.sleep):
        clock["t"] += 10
        if clock["t"] > D0 + 1300:
            worker.stats["last_write_ms"] = int(clock["t"] * 1000)
        if clock["t"] > D0 + 1400:
            raise w.Stop
        await real(0)
    monkeypatch.setattr(w.asyncio, "sleep", sleep)
    with pytest.raises(w.Stop):
        asyncio.run(worker.watch())
    assert w.notify("check", D0, {**dict.fromkeys((*w.KINDS, "volume_only", "bars"), 1), "assets": 1, "error": None, "day": "2026-12-24",
                                  "examples": [{"asset": "CRYPTO:X", "tf": tf, "kind": k} for tf, k in zip(w.TF, w.KINDS)]})
    assert [x["details"]["event"] for x in sent] == ["silent", "resumed", "check"]
    for x in sent:
        assert x["source_table"] in monitor.SUPPORTED_SOURCES
        assert monitor.build_asset_live_message(monitor.parse_asset_live(x["execution_id"], x["details"]))
    sent.clear()
    assert w.notify("silent", D0, {"what": "service", "at": "2026-12-27 14:05", "silent_s": 310}, "Asset_Derivatives_Live", "asset-derivatives-service")
    assert sent[0]["source_table"] in monitor.SUPPORTED_SOURCES and monitor.build_asset_derivatives_message(monitor.parse_asset_derivatives(sent[0]["execution_id"], sent[0]["details"]))


@needs_redis
def test_a_window_fits_the_compact_form():
    """docs: Redis-Assets runs with --hash-max-listpack-entries 1024 --hash-max-listpack-value 256; beyond them a hash costs 4 times more."""
    now = D0 + DAY + w.LATE_S - 1                          # the longest window
    _, rows = started(bars(D0 - 9 * DAY, now), now)
    assert max(sum(r.tf == tf for r in rows) for tf in w.TF) == 876 <= w.HISTORY < 1024
    big = w.Row("5m", "CRYPTO:X", now, (1.2345678901234567e-06,) * 4 + (123456789012.12345,), True, w.next_seq(), now)
    assert len(big.stored()) < 256


@pytest.mark.parametrize("quiet, told", [("", ["silent", "resumed"]), ("OKX", ["silent", "resumed"]), ("KRAKEN", [])])
def test_silence_is_told_once_and_its_end_once(monkeypatch, quiet, told):
    clock, sent = {"t": 1000.0}, []
    worker = w.Worker(Keys(), OSError, clock=lambda: clock["t"])
    worker.assets = {f"{v}{i}": w.Asset(f"{v}{i}", f"{v}:X{i}") for v, n in (("OKX", 5), ("KRAKEN", 4), ("BINANCE", 9)) for i in range(n)}
    monkeypatch.setattr(w, "notify", lambda event, now, d: sent.append((event, d["venue"])))

    async def sleep(_, real=asyncio.sleep):
        clock["t"] += 10
        mute = 3000 < clock["t"] < 6000
        for v in ("OKX", "KRAKEN", "BINANCE"):
            if not (mute and quiet in ("", v)):
                worker.pushed[v] = clock["t"]
                worker.stats["last_write_ms"] = clock["t"] * 1000
        if clock["t"] > 8000:
            raise w.Stop
        await real(0)
    monkeypatch.setattr(w.asyncio, "sleep", sleep)
    with pytest.raises(w.Stop):
        asyncio.run(worker.watch())
    assert [e for e, _ in sent] == told and {v for _, v in sent} <= {quiet or None}


def test_the_derivatives_service_gone_is_told_once_and_its_return_too(monkeypatch):
    """asset-derivative-feed cannot tell it is gone; one that never ran here, a short restart and an emptied Redis are no news"""
    clock, sent, keys = {"t": 0}, [], Keys()
    worker = w.Worker(keys, OSError, clock=lambda: clock["t"])
    monkeypatch.setattr(w, "notify", lambda event, now, details, source, prefix: sent.append((event, details["what"], details["silent_s"], source, prefix)))

    async def pass_time(names, seconds):
        keys.names = names
        for _ in range(seconds // 10):
            clock["t"] += 10
            await worker.watch_feed(clock["t"])
    both, gone = {f"{w.FEED}:heartbeat", f"{w.FEED}:epoch"}, {f"{w.FEED}:epoch"}

    async def main():
        await pass_time(set(), 1000)
        await pass_time(both, 100)
        await pass_time(gone, 290)
        await pass_time(both, 100)
        assert not sent
        await pass_time(gone, 1000)
        await pass_time(both, 100)
        await pass_time(set(), 1000)
    asyncio.run(main())
    assert sent == [("silent", "service", 310, "Asset_Derivatives_Live", "asset-derivatives-service"), ("resumed", "service", 1010, "Asset_Derivatives_Live", "asset-derivatives-service")]


@needs_pg
def test_scope_and_day_are_read_with_the_reader_role(monkeypatch):
    import psycopg
    root = Path(__file__).parents[2] / "database/asset_migrations"
    with psycopg.connect(PG, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
        for f in sorted(root.glob("*.sql")):
            conn.execute(f.read_text())
        # a class is named before its assets (migration 007: asset_catalog.asset_class must be a row of asset_class)
        conn.execute("INSERT INTO asset_class (asset_class, class_name) VALUES ('FX', 'Currencies')")
        conn.execute("""INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, calendar, status, status_reason) VALUES
            ('CRYPTO:A','CRYPTO','A','A','24/7 UTC','active',NULL), ('CRYPTO:B','CRYPTO','B','B','24/7 UTC','skipped','DROPPED'),
            ('FX:EURUSD','FX','EURUSD','E','FX 24/5','active',NULL)""")
        conn.execute("""INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) SELECT asset_key, 'BINANCE', 'BINANCE:' || symbol, 'USDT', r
            FROM asset_catalog, unnest(ARRAY['primary']) r""")
        conn.execute("INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role) SELECT asset_key, 'OKX', 'OKX:A', 'USDT', 'alternate' FROM asset_catalog WHERE symbol = 'A'")
        conn.execute("""INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe)
            SELECT to_timestamp(%s), 1, 2, 0.5, 1.5, 7, 1, 1, tf FROM unnest(ARRAY['5m','1D','1W']) tf""", (D0,))
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = 'live_test'").fetchone():
            conn.execute("CREATE ROLE live_test LOGIN IN ROLE asset_reader")
    monkeypatch.setenv("DATABASE_URL", PG.replace("postgres@", "live_test@"))
    assert w.read_scope() == [("CRYPTO:A", "BINANCE:A")]
    assert w.read_day(["CRYPTO:A"], D0) == {("5m", "CRYPTO:A"): {D0: (1, 2, 0.5, 1.5, 7)}, ("1D", "CRYPTO:A"): {D0: (1, 2, 0.5, 1.5, 7)}}
    assert w.read_day(["CRYPTO:A"], D0 + DAY) == {}
    with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        with w.pg() as conn:
            conn.execute("DELETE FROM asset_price")


def test_the_readers_name_and_password_are_whole_or_absent():
    good = "x" * 24
    assert w.reader_of({}) is None and w.reader_of({"REDIS_READER_USER": "site", "REDIS_READER_PASSWORD": good}) == ("site", good)
    for user, password in (("site", ""), ("", good), ("site", "short"), ("default", good), ("a b", good), ("a>b", good)):
        with pytest.raises(ValueError):
            w.reader_of({"REDIS_READER_USER": user, "REDIS_READER_PASSWORD": password})


@needs_redis
def test_the_sites_user_reads_these_keys_and_nothing_else(monkeypatch):
    """The user the worker makes reads what edge-bff reads, is refused everything else, and comes back after Redis forgot it."""
    from redis.asyncio import Redis
    from redis.exceptions import NoPermissionError, RedisError

    monkeypatch.setattr(w, "HEARTBEAT_S", 0.02)
    password = "p" * 32

    async def main():
        async with Redis.from_url(REDIS, decode_responses=True) as owner:
            await owner.flushdb()
            await owner.set(w.EPOCH, 1)
            await owner.hset(w.key("1D", "CRYPTO:A"), mapping={"1": "[]"})
            await owner.set("other", 1)
            worker = w.Worker(owner, RedisError, reader=("site", password))
            beat = asyncio.create_task(worker.heartbeat())
            known = lambda: owner.execute_command("ACL", "GETUSER", "site")   # noqa: E731
            try:
                await until(known)
                await owner.execute_command("ACL", "DELUSER", "site")          # what a restart does
                await until(known)
            finally:
                beat.cancel()
                await asyncio.gather(beat, return_exceptions=True)
            async with Redis.from_url(REDIS, username="site", password=password, decode_responses=True) as site:
                assert await site.hgetall(w.key("1D", "CRYPTO:A")) == {"1": "[]"} and await site.hgetall(w.HEARTBEAT)
                news = site.pubsub()
                await news.subscribe(w.CHANNEL)
                assert (await news.get_message(timeout=1))["type"] == "subscribe"
                await news.subscribe(w.FEED)
                assert (await news.get_message(timeout=1))["channel"] == w.FEED
                await news.aclose()
                for refused in (("HSET", w.VENUES, "a", "b"), ("DEL", w.VENUES), ("PUBLISH", w.CHANNEL, "x"), ("HGETALL", "other"), ("GET", w.EPOCH),
                                ("KEYS", "*"), ("FLUSHDB",), ("ACL", "LIST"), ("CONFIG", "GET", "*"), ("SUBSCRIBE", "idx:live")):
                    with pytest.raises(NoPermissionError):
                        await site.execute_command(*refused)
            await owner.execute_command("ACL", "DELUSER", "site")
    asyncio.run(main())
