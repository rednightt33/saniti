"""EXEC-IDX-REDIS-PILOT tahap 1 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the live last
bar of the Terminal, read from idx-redis-worker's Redis (app/live_prices.py).

- the keys are the truth: a stream starts with a snapshot read from the keys, and every (re)subscribe of the process's
  subscriber sends a new one, so a bar changed while the subscriber was away is not lost (the silent pub/sub loss);
- a stream holds per bar only its newest change (seq), only for the series it asked for, and never a bar older than
  `since`; a change the snapshot already holds is not sent again; an unknown message shape is dropped and counted;
- the stream ends by itself (renew), when the session no longer holds the feature (signed_out) and when Redis cannot be
  read (unavailable);
- D-1 A: the setting names the worker's read-only user, never the default user, and the reads use no MULTI;
- the route (the approved plan, 1.4): the capability terminal.dataset:live at the lab stage (the beta only: 404 on the
  live site before any session), 404 without the setting, the plan's tickers and data sets checked as for the
  Terminal's data, 503 while Redis is away, 429 above the streams limit.
"""
import asyncio
import dataclasses
import json
from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import live_prices
from app.config import Settings, live_redis_problem
from app.live_prices import CHANNEL, HEARTBEAT_KEY, LiveHub, Stream, bar_key, index_key
from app.main import create_app
from app.security import password_verifier
from conftest import FakeOrc
from test_beta_live_site import live_of
from test_edge import ORIGIN, login
from test_principal import db, make_user, on, sign_in, workers  # noqa: F401 - the fixtures
from test_terminal_access import subscribe

URL = 'redis://edge-reader:reader-password@localhost:6379/0'


# ---- a Redis that keeps hashes, sorted sets and one channel -----------------------------------------------------------

class FakePubSub:
    def __init__(self, redis):
        self.redis, self.queue, self.closed = redis, asyncio.Queue(), False

    async def subscribe(self, channel):
        assert channel == CHANNEL
        if self.redis.down:
            raise ConnectionError('Redis is away')
        self.redis.subscribers.append(self)

    async def get_message(self, ignore_subscribe_messages=True, timeout=1.0):
        try:
            data = await asyncio.wait_for(self.queue.get(), timeout)
        except asyncio.TimeoutError:
            return None
        if isinstance(data, Exception):
            raise data
        return {'type': 'message', 'channel': CHANNEL, 'data': data}

    async def aclose(self):
        self.closed = True
        if self in self.redis.subscribers:
            self.redis.subscribers.remove(self)


class FakePipeline:
    def __init__(self, redis):
        self.redis, self.calls = redis, []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    def zrevrangebyscore(self, key, high, low, start=None, num=None):
        self.calls.append(('zrevrangebyscore', key, high, low, start, num))

    def hgetall(self, key):
        self.calls.append(('hgetall', key))

    def hmget(self, key, fields):
        self.calls.append(('hmget', key, fields))

    async def execute(self):
        if self.redis.reads_fail:
            raise ConnectionError('Redis is away')
        out = []
        for call in self.calls:
            if call[0] == 'hgetall':
                out.append(dict(self.redis.hashes.get(call[1], {})))
            elif call[0] == 'hmget':
                out.append([self.redis.hashes.get(call[1], {}).get(field) for field in call[2]])
            else:
                _, key, high, low, start, num = call
                members = sorted(self.redis.zsets.get(key, {}).items(), key=lambda kv: -kv[1])
                members = [m for m, score in members if float(low) <= score <= float(high)]
                out.append(members[start:start + num])
        return out


class FakeRedis:
    def __init__(self):
        self.hashes, self.zsets, self.subscribers = {}, {}, []
        self.down = self.reads_fail = False
        self.pubsubs = 0

    def bar(self, tf, ticker, b, close, seq, status='live', volume='100', delay='600', at=None):
        self.hashes[bar_key(tf, ticker, b)] = {
            'open': str(close - 1), 'high': str(close + 1), 'low': str(close - 2), 'close': str(close),
            'volume': volume, 'seq': str(seq), 'status': status, 'feed_delay_s': delay,
            **({'received_at_ms': str(at)} if at else {})}
        self.zsets.setdefault(index_key(tf, ticker), {})[str(b)] = b

    async def hgetall(self, key):
        if self.reads_fail:
            raise ConnectionError('Redis is away')
        return dict(self.hashes.get(key, {}))

    def pipeline(self, transaction=True):
        assert transaction is False, 'the read-only user has no MULTI: reads go in a plain pipeline'
        return FakePipeline(self)

    def pubsub(self, ignore_subscribe_messages=False):
        self.pubsubs += 1
        return FakePubSub(self)

    def publish(self, bars):
        for subscriber in list(self.subscribers):
            subscriber.queue.put_nowait(json.dumps(bars))

    def drop(self):
        for subscriber in list(self.subscribers):
            subscriber.queue.put_nowait(ConnectionError('connection lost'))

    async def aclose(self):
        pass


def message(tf, ticker, b, close, seq, st='live', v=100.0):
    return {'tf': tf, 't': ticker, 'b': b, 'o': close - 1, 'h': close + 1, 'l': close - 2, 'c': close, 'v': v,
            'st': st, 'seq': seq}


def parsed(text):
    event, data, event_id = None, None, None
    for line in text.strip().split('\n'):
        name, _, value = line.partition(': ')
        if name == 'event':
            event = value
        elif name == 'data':
            data = json.loads(value)
        elif name == 'id':
            event_id = value
    return event, data, event_id


async def until(check, seconds=3.0):
    loop = asyncio.get_running_loop()
    end = loop.time() + seconds
    while not check():
        assert loop.time() < end, 'timed out'
        await asyncio.sleep(0.005)


async def allowed():
    return True


@pytest.fixture
def quick(monkeypatch):
    monkeypatch.setattr(live_prices, 'BACKOFF_START_SECONDS', 0.01)
    monkeypatch.setattr(live_prices, 'WORKER_EVERY_SECONDS', 0)


def run(scenario):
    asyncio.run(asyncio.wait_for(scenario(), 10))


# ---- the shapes -------------------------------------------------------------------------------------------------------

def test_a_hash_and_a_message_become_the_same_bar_and_a_broken_one_none():
    fields = {'open': '6000', 'high': '6050', 'low': '5975', 'close': '6025', 'volume': '93600300', 'seq': '17',
              'status': 'closed'}
    assert live_prices.bar_of_hash('D', 'BBCA', 1796868000, fields) == live_prices.bar_of_message(
        {'tf': 'D', 't': 'BBCA', 'b': 1796868000, 'o': 6000, 'h': 6050, 'l': 5975, 'c': 6025, 'v': 93600300, 'st': 'closed',
         'seq': 17})
    index = live_prices.bar_of_hash('15m', 'IHSG', 1, {**fields, 'volume': 'null'})
    assert index['v'] is None and index['st'] == 'closed'
    assert live_prices.bar_of_hash('15m', 'BBCA', 1, {**fields, 'close': 'nan'}) is None
    assert live_prices.bar_of_hash('15m', 'BBCA', 1, {}) is None
    for broken in ({'tf': '2h'}, {**message('15m', 'BBCA', 1, 10, 1), 'b': '1'}, {**message('15m', 'BBCA', 1, 10, 1), 'seq': True},
                   {**message('15m', 'BBCA', 1, 10, 1), 'c': None}, ['not', 'a', 'bar']):
        assert live_prices.bar_of_message(broken) is None, broken
    # the link (solution B, ERRORS M667): the open of the bar before, the same from a hash and a message; None when unknown
    linked = live_prices.bar_of_hash('15m', 'BBCA', 1796868900, {**fields, 'prev_s': '1796868000'})
    assert linked['p'] == 1796868000 and linked == live_prices.bar_of_message(
        {**message('15m', 'BBCA', 1796868900, 6025, 17), 'o': 6000, 'h': 6050, 'l': 5975, 'v': 93600300, 'st': 'closed',
         'p': 1796868000})
    assert live_prices.bar_of_hash('15m', 'BBCA', 1, {**fields, 'prev_s': 'null'})['p'] is None
    assert all(live_prices.bar_of_message({**message('15m', 'BBCA', 1, 10, 1), 'p': bad})['p'] is None
               for bad in (None, True, 1.5, '-3', 'x'))
    # the bar's end (the countdown to the candle's close): the same from a hash and a message; None when unknown
    ending = live_prices.bar_of_hash('15m', 'BBCA', 1796868900, {**fields, 'end_s': '1796869800'})
    assert ending['e'] == 1796869800 and ending == live_prices.bar_of_message(
        {**message('15m', 'BBCA', 1796868900, 6025, 17), 'o': 6000, 'h': 6050, 'l': 5975, 'v': 93600300, 'st': 'closed',
         'e': 1796869800})
    assert live_prices.bar_of_hash('15m', 'BBCA', 1, {**fields, 'end_s': 'null'})['e'] is None
    assert live_prices.bar_of_hash('15m', 'BBCA', 1, fields)['e'] is None       # a bar written before the field existed
    assert all(live_prices.bar_of_message({**message('15m', 'BBCA', 1, 10, 1), 'e': bad})['e'] is None
               for bad in (None, True, 1.5, '-3', 'x'))
    assert live_prices.worker_of({}) is None
    assert live_prices.worker_of({'ts_ms': '5', 'rss_mb': '90', 'sockets_open': '56'}) == {
        'ts_ms': 5, 'last_frame_ms': None, 'sockets_open': 56, 'sockets_planned': None}       # rss_mb is not passed on


def test_a_stream_keeps_only_the_newest_change_of_each_bar_from_since_on():
    async def scenario():
        stream = Stream('o', '15m', ['BBCA'], since=100)
        stream.offer(message('15m', 'BBCA', 100, 10, seq=5))
        stream.offer(message('15m', 'BBCA', 100, 9, seq=3))                     # older: kept out
        stream.offer(message('15m', 'BBCA', 85, 8, seq=9))                      # before since
        stream.offer(message('15m', 'BBCA', 115, 11, seq=7))
        assert [(b['b'], b['seq']) for b in stream.take()] == [(100, 5), (115, 7)] and stream.take() == []
        stream.offer(message('15m', 'BBCA', 100, 12, seq=8))
        stream.offer(message('15m', 'BBCA', 115, 13, seq=12))
        stream.drop_seen([message('15m', 'BBCA', 100, 12, seq=8), message('15m', 'BBCA', 115, 11, seq=10)])
        assert [(b['b'], b['seq']) for b in stream.take()] == [(115, 12)]
    run(scenario)


def test_the_tickers_are_terminal_apis_names_without_repeats_and_at_most_eight():
    assert live_prices.tickers_of('BBCA,IHSG,BBCA') == ['BBCA', 'IHSG']
    for raw in ('', 'BBCA,', 'bbca', 'BB-CA', ','.join(f'T{i}' for i in range(9))):
        with pytest.raises(live_prices.Refusal) as refused:
            live_prices.tickers_of(raw)
        assert (refused.value.status, refused.value.code) == (422, 'INVALID_INPUT'), raw


def test_the_setting_names_the_read_only_user_never_the_default_one():
    assert live_redis_problem('redis://edge-reader:pw@redis.railway.internal:6379/0', 'dev') is None
    assert live_redis_problem(URL, 'local') is None
    assert 'read-only user' in live_redis_problem('redis://default:pw@redis.railway.internal:6379/0', 'dev')
    assert 'read-only user' in live_redis_problem('redis://:pw@redis.railway.internal:6379/0', 'dev')
    assert 'read-only user' in live_redis_problem('redis://edge-reader@redis.railway.internal:6379/0', 'dev')
    assert 'private endpoint' in live_redis_problem('redis://edge-reader:pw@redis.example.com:6379/0', 'dev')
    assert 'private endpoint' in live_redis_problem('redis://edge-reader:pw@redis.railway.internal/0', 'dev')
    assert 'redis://' in live_redis_problem('http://edge-reader:pw@redis.railway.internal:6379', 'dev')
    settings = Settings(database_url='postgresql://localhost/x', orc_url='http://orc.invalid', orc_key='k', owner='o',
                        login='owner', password_verifier=password_verifier('x'), session_secret='s' * 48, origin='http://testserver',
                        environment='local', live_redis_url='redis://default:pw@localhost:6379/0')
    with pytest.raises(ValueError, match='EDGE_LIVE_REDIS_URL must name the read-only user'):
        settings.validate()
    assert 'pw' not in repr(dataclasses.replace(settings, live_redis_url=URL))


# ---- the hub ----------------------------------------------------------------------------------------------------------

def test_a_stream_opens_with_the_keys_and_then_gets_only_its_own_bars(quick):
    async def scenario():
        redis = FakeRedis()
        redis.bar('15m', 'BBCA', 1000, close=10, seq=5, status='closed', at=1_000_700)
        redis.bar('15m', 'BBCA', 1900, close=11, seq=6, at=1_900_500)
        redis.bar('15m', 'IHSG', 1900, close=7000, seq=4, volume='null')
        redis.bar('15m', 'BBRI', 1900, close=4000, seq=3)
        redis.hashes[HEARTBEAT_KEY] = {'ts_ms': '123', 'last_frame_ms': '120', 'sockets_open': '56',
                                       'sockets_planned': '56', 'rss_mb': '99'}
        hub = LiveHub(URL, client_factory=lambda: redis)
        runner = asyncio.create_task(hub.run())
        await until(lambda: hub.connected)
        stream = hub.events('o', '15m', ['BBCA', 'IHSG'], 1500, allowed, seconds=5)
        assert await anext(stream) == 'retry: 2000\n\n'
        event, snap, _ = parsed(await anext(stream))
        assert event == 'snapshot' and snap['generation'] == 1 and snap['live'] is True
        assert [(b['t'], b['b'], b['c'], b['v']) for b in snap['bars']] == [('BBCA', 1900, 11.0, 100.0),
                                                                          ('IHSG', 1900, 7000.0, None)]
        assert snap['delay_s'] == {'BBCA': 600, 'IHSG': 600}
        assert snap['at_ms'] == {'BBCA': 1_900_500, 'IHSG': None}              # the newest bar's time (ERRORS M1098)
        assert snap['worker'] == {'ts_ms': 123, 'last_frame_ms': 120, 'sockets_open': 56, 'sockets_planned': 56}
        redis.publish([message('15m', 'BBCA', 1900, 12, seq=7), message('15m', 'BBRI', 1900, 4100, seq=8),
                       message('5m', 'BBCA', 1900, 12, seq=9), message('15m', 'BBCA', 1900, 13, seq=10),
                       message('15m', 'BBCA', 1000, 9, seq=11)])
        event, bars, event_id = parsed(await anext(stream))
        assert event == 'bars' and [(b['t'], b['b'], b['c'], b['seq']) for b in bars] == [('BBCA', 1900, 13.0, 10)]
        assert event_id == '10'
        redis.publish([{'tf': '15m', 't': 'BBCA'}])                                  # an unknown shape: dropped
        await until(lambda: hub.dropped == 1)
        await stream.aclose()
        assert hub.streams == set() and hub.by_series == {}
        runner.cancel()
        await asyncio.gather(runner, return_exceptions=True)
    run(scenario)


def test_after_a_lost_subscription_every_stream_reads_the_keys_again(quick):
    """The fourth gap (a silent pub/sub loss): the bar written while the subscriber was away reaches the page."""
    async def scenario():
        redis = FakeRedis()
        redis.bar('15m', 'BBCA', 1900, close=11, seq=6)
        hub = LiveHub(URL, client_factory=lambda: redis)
        runner = asyncio.create_task(hub.run())
        await until(lambda: hub.connected)
        stream = hub.events('o', '15m', ['BBCA'], 0, allowed, seconds=5)
        await anext(stream)
        assert parsed(await anext(stream))[1]['generation'] == 1
        redis.down = True
        redis.drop()                                                                 # the subscription is lost
        await until(lambda: not hub.connected)
        redis.bar('15m', 'BBCA', 1900, close=15, seq=20)                             # written while away: no message
        redis.down = False
        event, snap, _ = parsed(await anext(stream))
        assert event == 'snapshot' and snap['generation'] == 2 and snap['bars'][0]['c'] == 15.0
        assert redis.pubsubs >= 2                                                    # a new subscriber, never the old one
        await stream.aclose()
        runner.cancel()
        await asyncio.gather(runner, return_exceptions=True)
    run(scenario)


def test_a_stream_ends_to_renew_when_signed_out_and_when_redis_cannot_be_read(quick, monkeypatch):
    async def scenario(still, seconds, reads_fail=False):
        redis = FakeRedis()
        redis.bar('D', 'BBCA', 1796868000, close=6025, seq=1)
        hub = LiveHub(URL, client_factory=lambda: redis)
        runner = asyncio.create_task(hub.run())
        await until(lambda: hub.connected)
        redis.reads_fail = reads_fail
        texts = [text async for text in hub.events('o', 'D', ['BBCA'], 0, still, seconds=seconds)]
        runner.cancel()
        await asyncio.gather(runner, return_exceptions=True)
        assert hub.streams == set()
        return [parsed(text)[0] for text in texts[1:]], parsed(texts[-1])[1]

    async def refused():
        return False

    monkeypatch.setattr(live_prices, 'PING_SECONDS', 0.02)
    events, last = asyncio.run(scenario(allowed, 0.1))
    assert events[0] == 'snapshot' and 'ping' in events and events[-1] == 'end' and last == {'reason': 'renew'}
    monkeypatch.setattr(live_prices, 'RECHECK_SECONDS', 0)
    events, last = asyncio.run(scenario(refused, 5))
    assert events == ['snapshot', 'end'] and last == {'reason': 'signed_out'}
    events, last = asyncio.run(scenario(allowed, 5, reads_fail=True))
    assert events == ['end'] and last == {'reason': 'unavailable'}


# ---- the route --------------------------------------------------------------------------------------------------------

@pytest.fixture
def fake_redis(monkeypatch):
    redis = FakeRedis()
    redis.bar('15m', 'BBCA', 1900, close=11, seq=6)
    redis.hashes[HEARTBEAT_KEY] = {'ts_ms': '1', 'last_frame_ms': '1', 'sockets_open': '1', 'sockets_planned': '1'}
    real = live_prices.LiveHub
    monkeypatch.setattr(live_prices, 'LiveHub', lambda url: real(url, client_factory=lambda: redis))
    monkeypatch.setattr(live_prices, 'STREAM_SECONDS', 0.2)
    monkeypatch.setattr(live_prices, 'BACKOFF_START_SECONDS', 0.01)
    return redis


def get_live(c, query='tf=15m&tickers=BBCA', wait=True):
    for _ in range(200):
        r = c.get(f'/api/v1/live/bars?{query}')
        if not wait or r.status_code != 503:
            return r
        asyncio.run(asyncio.sleep(0.01))
    return r


def test_the_beta_owner_gets_the_stream_and_the_input_is_checked(settings, store, fake_redis):
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        assert c.get('/api/v1/live/bars?tf=15m&tickers=BBCA').status_code == 401
        login(c)
        r = get_live(c)
        assert r.status_code == 200, r.text
        assert r.headers['content-type'].startswith('text/event-stream')
        assert 'no-store' in r.headers['cache-control'] and r.headers['x-accel-buffering'] == 'no'
        events = [parsed(part) for part in r.text.split('\n\n')[1:] if part.strip()]
        assert events[0][0] == 'snapshot' and events[0][1]['bars'][0]['c'] == 11.0
        assert events[-1][:2] == ('end', {'reason': 'renew'})
        for query, field in (('tf=2h&tickers=BBCA', 'tf'), ('tf=15m&tickers=', 'tickers'),
                             ('tf=15m&tickers=bbca', 'tickers'), ('tf=15m&tickers=BBCA&since=-1', 'since')):
            r = c.get(f'/api/v1/live/bars?{query}')
            assert r.status_code == 422 and r.json()['error']['details']['fields'] == [field], (query, r.text)


def test_the_strip_of_the_tabs_holds_a_stream_of_its_own_and_takes_no_charts_place(settings, store, fake_redis, monkeypatch):
    """UD715 (the user 2026-12-26: "harga di tab ... ini pasti tentu akan kita buat sama"): `for=tabs`, the daily bars of the tabs behind the one
    shown, is counted apart from the charts' streams, by the same number; it is that and nothing else."""
    hubs, real = [], live_prices.routes
    monkeypatch.setattr(live_prices, 'routes', lambda app, auth, hub, *more: (hubs.append(hub), real(app, auth, hub, *more))[1])
    monkeypatch.setattr(live_prices, 'MAX_STREAMS_PER_OWNER', 1)
    fake_redis.bar('D', 'BBCA', 1796868000, close=6025, seq=1)
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        assert get_live(c, 'tf=D&for=tabs&tickers=BBCA').status_code == 200
        kept = []
        for use, chart, tabs in ((live_prices.CHART, 429, 200), (live_prices.TABS, 200, 429)):
            owner = kept[0].owner if kept else None
            if owner is None:                                # the owner as the route names it
                seen, register = [], hubs[0].register
                monkeypatch.setattr(hubs[0], 'register', lambda stream, names=None: (seen.append(stream), register(stream, names))[1])
                get_live(c)
                owner = seen[0].owner
                assert seen[0].use == live_prices.CHART
            held = live_prices.Stream(owner, 'D', ['BBCA'], 0, use)
            hubs[0].streams.add(held); kept.append(held)
            assert (get_live(c, 'tf=D&tickers=BBCA').status_code, get_live(c, 'tf=D&for=tabs&tickers=BBCA').status_code) == (chart, tabs), use
            hubs[0].streams.discard(held)
        for query in ('tf=15m&for=tabs&tickers=BBCA', 'tf=D&for=x&tickers=BBCA'):
            r = c.get(f'/api/v1/live/bars?{query}')
            assert r.status_code == 422 and r.json()['error']['details']['fields'] == ['for'], (query, r.text)


def test_without_the_setting_or_redis_the_route_says_so(settings, store, fake_redis, monkeypatch):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        login(c)
        r = c.get('/api/v1/live/bars?tf=15m&tickers=BBCA')
        assert (r.status_code, r.json()['error']['code']) == (404, 'NOT_FOUND')
    fake_redis.down = True
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        r = get_live(c, wait=False)
        assert (r.status_code, r.json()['error']['code']) == (503, 'LIVE_UNAVAILABLE')
    fake_redis.down = False
    monkeypatch.setattr(live_prices, 'MAX_STREAMS_PER_OWNER', 0)
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        r = get_live(c)
        assert (r.status_code, r.json()['error']['code']) == (429, 'LIVE_STREAMS_LIMIT')
        assert int(r.headers['Retry-After']) == r.json()['error']['details']['retry_after_s'] == live_prices.LIMIT_RETRY_SECONDS


def test_the_live_site_answers_404_before_any_session(settings, store, fake_redis):
    """As the release file stands (kind dataset, id live): at lab the live site has no such route (404 before any
    session); at preview or released the route asks for a session (401). Every stage on a planted file:
    test_the_live_sites_answer_follows_the_release_file."""
    from app import releases
    want = (404, 'NOT_FOUND') if releases.stage_of('dataset', 'live') == releases.LAB else (401, 'UNAUTHENTICATED')
    with TestClient(create_app(dataclasses.replace(live_of(settings), live_redis_url=URL), store, FakeOrc())) as c:
        r = c.get('/api/v1/live/bars?tf=15m&tickers=BBCA')
        assert (r.status_code, r.json()['error']['code']) == want


@pytest.fixture
def live_plan(store):
    """A plan of this test only that holds live prices for one ticker and the daily data set alone: removed afterwards."""
    db(store, "INSERT INTO edge_bff.plans(plan_key, display_name) VALUES ('live_test', 'Live test')")
    db(store, '''INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES
        ('live_test', 'terminal.view', 'true'), ('live_test', 'terminal.dataset', '{"ids": ["price", "live"]}'),
        ('live_test', 'terminal.tickers', '["BBCA"]')''')
    try:
        yield 'live_test'
    finally:
        db(store, "DELETE FROM edge_bff.subscriptions WHERE plan_key = 'live_test'")
        db(store, "DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'live_test'")
        db(store, "DELETE FROM edge_bff.plans WHERE plan_key = 'live_test'")


def test_with_accounts_the_plan_decides_the_capability_the_tickers_and_the_data_set(on, store, fake_redis, live_plan):
    """The approved plan (1.4): terminal.dataset:live, then the Terminal's own rules for each ticker and the timeframe's
    data set (D: price, 5m to 4h: intraday)."""
    fake_redis.bar('D', 'BBCA', 1796868000, close=6025, seq=1)
    make_user(store, 'pat', 'pat-password-1', role='user')                   # the default plan: no live data set
    lia = make_user(store, 'lia', 'lia-password-1', role='user')
    subscribe(store, lia, live_plan)
    with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
        sign_in(c, 'pat', 'pat-password-1')
        r = c.get('/api/v1/live/bars?tf=D&tickers=BBCA')
        assert (r.status_code, r.json()['error']['code']) == (403, 'CAPABILITY_REQUIRED'), r.text
        assert r.json()['error']['details']['capability'] == 'terminal.dataset:live'
    with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
        sign_in(c, 'lia', 'lia-password-1')
        r = get_live(c, 'tf=D&tickers=BBCA')
        assert r.status_code == 200 and parsed(r.text.split('\n\n')[1])[1]['bars'][0]['c'] == 6025.0, r.text
        for query, capability in (('tf=15m&tickers=BBCA', 'terminal.dataset:intraday'),
                                  ('tf=D&tickers=BBCA,BBRI', 'terminal.tickers')):
            r = c.get(f'/api/v1/live/bars?{query}')
            assert (r.status_code, r.json()['error']['details']['capability']) == (403, capability), (query, r.text)


@pytest.fixture
def all_plan(store):
    """A plan of this test only holding every data set by {"all": true}, as the Paid plan does: removed afterwards."""
    db(store, "INSERT INTO edge_bff.plans(plan_key, display_name) VALUES ('live_all', 'Live all')")
    db(store, '''INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES
        ('live_all', 'terminal.view', 'true'), ('live_all', 'terminal.dataset', '{"all": true}')''')
    try:
        yield 'live_all'
    finally:
        db(store, "DELETE FROM edge_bff.subscriptions WHERE plan_key = 'live_all'")
        db(store, "DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'live_all'")
        db(store, "DELETE FROM edge_bff.plans WHERE plan_key = 'live_all'")


@pytest.mark.parametrize('stage', ['lab', 'preview', 'released'])
def test_the_live_sites_answer_follows_the_release_file(stage, settings, store, fake_redis, live_plan, all_plan,
                                                        monkeypatch, tmp_path):
    """UD215 (answered "UD215 ok" 2026-12-16, option A): the stage of the live prices is the release file's entry
    (kind dataset, id live), not code. On the live site: lab answers 404 before any session; preview is held only by a
    grant naming live (an id list; the admin's '*'), never by {"all": true} (EXEC UD28); released by both."""
    from app import releases
    current = releases.CURRENT
    entries = [e for kind in releases.KINDS for e in
               ({'kind': kind, **x} for x in current.entries(kind)) if not (kind == 'dataset' and e['id'] == 'live')]
    planted = tmp_path / 'releases.json'
    planted.write_text(json.dumps({'schema_version': releases.SCHEMA_VERSION,
                                   'tabs': [{'id': t, 'stage': current.tab_stage(t)} for t in ('terminal',)],
                                   'items': entries + [{'kind': 'dataset', 'id': 'live', 'stage': stage}]}))
    monkeypatch.setattr(releases, 'CURRENT', releases.load(planted))
    fake_redis.bar('D', 'BBCA', 1796868000, close=6025, seq=1)
    named = make_user(store, 'nia', 'nia-password-1', role='user')
    every = make_user(store, 'evi', 'evi-password-1', role='user')
    subscribe(store, named, live_plan)
    subscribe(store, every, all_plan)
    # after the launch (prelaunch off): any account signs in, so the plan alone decides
    live = dataclasses.replace(live_of(settings), live_redis_url=URL, prelaunch_enabled=False)
    with TestClient(create_app(live, store, FakeOrc())) as c:
        r = c.get('/api/v1/live/bars?tf=D&tickers=BBCA')
        if stage == 'lab':
            assert (r.status_code, r.json()['error']['code']) == (404, 'NOT_FOUND')
            return
        assert r.status_code in (401, 403), r.text                   # a visitor: the route exists, no session
    want = {'preview': {'nia': 200, 'evi': 403}, 'released': {'nia': 200, 'evi': 200}}[stage]
    for name, password in (('nia', 'nia-password-1'), ('evi', 'evi-password-1')):
        with TestClient(create_app(live, store, FakeOrc())) as c:
            sign_in(c, name, password)
            if want[name] == 200:
                r = get_live(c, 'tf=D&tickers=BBCA')
                assert r.status_code == 200 and parsed(r.text.split('\n\n')[1])[1]['bars'][0]['c'] == 6025.0, r.text
            else:
                r = c.get('/api/v1/live/bars?tf=D&tickers=BBCA')
                assert (r.status_code, r.json()['error']['details']['capability']) == (403, 'terminal.dataset:live'), r.text


# ---- EXEC-SYNC-15DES SY1b: today's daily candle once an hour, more than 10 minutes behind -----------------------------
DAY = 1796868000                  # a day bar's open (a whole hour)


def hourly_redis(redis, day=DAY, bars=36, prev_day=True):
    """The day bar (open 6000, its end 24 h later) and `bars` 5m bars from its open, closes 6001, 6002, ...; with
    prev_day, the last 5m bar of the day before too (never part of the candle)."""
    redis.hashes[bar_key('D', 'BBCA', day)] = {'open': '6000', 'high': '7000', 'low': '5000', 'close': '6500',
                                               'volume': '1', 'seq': '1', 'status': 'live', 'prev_s': str(day - 86400),
                                               'end_s': str(day + 86400)}
    redis.zsets.setdefault(index_key('D', 'BBCA'), {})[str(day)] = day
    for k in range(bars):
        redis.bar('5m', 'BBCA', day + 300 * k, close=6001 + k, seq=k)
    if prev_day:
        redis.bar('5m', 'BBCA', day - 300, close=9999, seq=1)


def test_the_hourly_cut_is_the_last_whole_hour_at_least_twenty_minutes_back():
    from app.live_prices import HOURLY_LAG_SECONDS, hourly_cutoff
    assert HOURLY_LAG_SECONDS > 10 * 60                                   # BEI: 10 minutes or less is real-time
    assert hourly_cutoff(DAY + 2 * 3600 + 1199) == DAY + 3600
    assert hourly_cutoff(DAY + 2 * 3600 + 1200) == DAY + 2 * 3600
    for now in range(DAY, DAY + 3 * 3600, 37):                             # what is shown is 20 to 80 minutes old
        assert HOURLY_LAG_SECONDS <= now - hourly_cutoff(now) < 3600 + HOURLY_LAG_SECONDS


def test_the_hourly_candle_takes_the_days_open_and_the_5m_bars_ended_by_the_cut(settings, store, fake_redis,
                                                                                 monkeypatch):
    hourly_redis(fake_redis)
    now = DAY + 2 * 3600 + 1300                                           # cut DAY + 2 h: 24 bars ended by then
    monkeypatch.setattr(live_prices, 'wall_clock', lambda: now)
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        r = c.get('/api/v1/live/hourly?tickers=BBCA')
        assert r.status_code == 200, r.text
        body = r.json()
        assert (body['tf'], body['as_of'], body['next_at']) == ('D', DAY + 7200, DAY + 7200 + 3600 + 1200)
        bar = body['bars'][0]
        assert (bar['b'], bar['o'], bar['h'], bar['l'], bar['c'], bar['v']) == (DAY, 6000.0, 6025.0, 5999.0, 6024.0, 2400.0)
        assert (bar['p'], bar['e'], bar['seq']) == (DAY - 86400, DAY + 86400, DAY + 7200)
        age = int(r.headers['cache-control'].split('max-age=')[1])
        assert r.headers['cache-control'].startswith('private') and age == body['next_at'] - now
        # one read of Redis a cut: the same answer while the bars change, a new one at the next cut
        fake_redis.bar('5m', 'BBCA', DAY + 300, close=1, seq=99)
        assert c.get('/api/v1/live/hourly?tickers=BBCA').json()['bars'][0]['l'] == 5999.0
        monkeypatch.setattr(live_prices, 'wall_clock', lambda: now + 3600)
        assert c.get('/api/v1/live/hourly?tickers=BBCA').json()['bars'][0]['l'] == -1.0
        r = c.get('/api/v1/live/hourly?tickers=bbca')
        assert r.status_code == 422, r.text
        monkeypatch.setattr(live_prices, 'wall_clock', lambda: DAY + 1100)  # before the first cut of the day: no bar
        assert c.get('/api/v1/live/hourly?tickers=BBCA').json()['bars'] == []
        fake_redis.reads_fail = True
        monkeypatch.setattr(live_prices, 'wall_clock', lambda: now + 7200)
        r = c.get('/api/v1/live/hourly?tickers=BBCA')
        assert (r.status_code, r.json()['error']['code']) == (503, 'LIVE_UNAVAILABLE'), r.text


@pytest.mark.parametrize('stage', ['lab', 'released'])
def test_a_visitor_gets_the_hourly_candle_only_when_released_and_granted(stage, settings, store, fake_redis,
                                                                        monkeypatch, tmp_path):
    """The live site: at lab the route answers 404 before any session; released, the guest plan's principal holds it
    when the plan grants live_hourly (data, a migration), for its own tickers only, and never the live stream."""
    from app import releases
    current = releases.CURRENT
    entries = [{'kind': kind, **x} for kind in releases.KINDS for x in current.entries(kind)
               if not (kind == 'dataset' and x['id'] == 'live_hourly')]
    planted = tmp_path / 'releases.json'
    planted.write_text(json.dumps({'schema_version': releases.SCHEMA_VERSION,
                                   'tabs': [{'id': 'terminal', 'stage': 'released'}],
                                   'items': entries + [{'kind': 'dataset', 'id': 'live_hourly', 'stage': stage}]}))
    monkeypatch.setattr(releases, 'CURRENT', releases.load(planted))
    hourly_redis(fake_redis)
    monkeypatch.setattr(live_prices, 'wall_clock', lambda: DAY + 2 * 3600 + 1300)
    before = db(store, "SELECT value::text FROM edge_bff.plan_capabilities WHERE plan_key = 'guest' "
                       "AND capability_key = 'terminal.dataset'")
    db(store, "UPDATE edge_bff.plan_capabilities SET value = '{\"ids\": [\"price\", \"live_hourly\"]}' "
              "WHERE plan_key = 'guest' AND capability_key = 'terminal.dataset'")
    try:
        live = dataclasses.replace(live_of(settings), live_redis_url=URL, guests_enabled=True)
        with TestClient(create_app(live, store, FakeOrc())) as c:
            c.headers.update({'x-forwarded-for': '203.0.113.7, 152.233.40.1'})   # a visitor through the edge (test_guest)
            r = c.get('/api/v1/live/hourly?tickers=BBCA')
            if stage == 'lab':
                assert (r.status_code, r.json()['error']['code']) == (404, 'NOT_FOUND'), r.text
                return
            assert r.status_code == 200 and r.json()['bars'][0]['c'] == 6024.0, r.text
            r = c.get('/api/v1/live/hourly?tickers=BBRI')
            assert (r.status_code, r.json()['error']['details']['capability']) == (403, 'terminal.tickers'), r.text
            r = c.get('/api/v1/live/bars?tf=D&tickers=BBCA')
            assert r.status_code in (401, 403, 404), r.text                  # never the live stream
    finally:
        db(store, "UPDATE edge_bff.plan_capabilities SET value = %s::jsonb WHERE plan_key = 'guest' "
                  "AND capability_key = 'terminal.dataset'", next(iter(before[0].values())) if isinstance(before[0], dict)
           else before[0][0])


# ---- EXEC-SYNC-15DES SY15 ("Opsi A"): the streams an account may hold are a right of its plan ------------------------
class Holder:
    def __init__(self, limits):
        self.limits = limits

    def limit(self, capability, default=None):
        return self.limits.get(capability, default)


def test_the_streams_allowed_are_the_plans_number_within_the_codes_ceiling():
    from app.live_prices import LIVE_STREAMS, MAX_STREAMS_PER_OWNER, STREAMS_CEILING, streams_allowed
    assert streams_allowed(Holder({})) == MAX_STREAMS_PER_OWNER == 6                  # no row: the code's default
    assert streams_allowed(Holder({LIVE_STREAMS: 2})) == 2
    assert streams_allowed(Holder({LIVE_STREAMS: 0})) == 0                            # none
    assert streams_allowed(Holder({LIVE_STREAMS: 1000})) == 1000 == STREAMS_CEILING   # the load test's override
    assert streams_allowed(Holder({LIVE_STREAMS: 5000})) == STREAMS_CEILING           # never above the ceiling
    for wrong in (True, -1, '7', 2.5, None):
        assert streams_allowed(Holder({LIVE_STREAMS: wrong})) == MAX_STREAMS_PER_OWNER, wrong


def test_the_migration_gives_every_plan_of_accounts_six_streams_and_visitors_none(store):
    rows = db(store, """SELECT p.plan_key, p.for_guests, c.value FROM edge_bff.plans p
        LEFT JOIN edge_bff.plan_capabilities c ON c.plan_key = p.plan_key AND c.capability_key = 'terminal.live_streams'
        WHERE NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*')
        ORDER BY 1""")
    assert rows and all((r['value'] is None) == r['for_guests'] for r in rows), rows
    assert {r['value'] for r in rows if not r['for_guests']} == {6}


def test_an_accounts_number_of_streams_is_its_plans_and_the_refusal_names_it(on, store, fake_redis, live_plan):
    fake_redis.bar('D', 'BBCA', 1796868000, close=6025, seq=1)
    lia = make_user(store, 'lim', 'lim-password-1', role='user')
    subscribe(store, lia, live_plan)
    db(store, "INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES ('live_test', 'terminal.live_streams', '0')")
    try:
        with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
            sign_in(c, 'lim', 'lim-password-1')
            r = c.get('/api/v1/live/bars?tf=D&tickers=BBCA')
            assert (r.status_code, r.json()['error']['code']) == (429, 'LIVE_STREAMS_LIMIT'), r.text
            assert r.json()['error']['details']['limit'] == 0 and r.headers['retry-after']
        db(store, "UPDATE edge_bff.plan_capabilities SET value = '2' WHERE plan_key = 'live_test' AND capability_key = 'terminal.live_streams'")
        with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
            sign_in(c, 'lim', 'lim-password-1')
            assert get_live(c, 'tf=D&tickers=BBCA').status_code == 200                 # within the plan's 2
    finally:
        db(store, "DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'live_test' AND capability_key = 'terminal.live_streams'")


def test_an_audited_override_raises_one_accounts_streams_for_the_load_test(on, store, fake_redis, live_plan):
    """SY15 A: the load test's account takes an override of terminal.live_streams (user_capability_overrides, with a
    reason), read by the route; the plan's other accounts keep the plan's number."""
    from test_phase3a_gates import override
    one = make_user(store, 'ldt', 'ldt-password-1', role='user')
    other = make_user(store, 'oth', 'oth-password-1', role='user')
    subscribe(store, one, live_plan)
    subscribe(store, other, live_plan)
    db(store, "INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES ('live_test', 'terminal.live_streams', '0')")
    try:
        override(store, one['user_id'] if isinstance(one, dict) else one, 'terminal.live_streams', '1000')
        for name, password, want in (('ldt', 'ldt-password-1', 200), ('oth', 'oth-password-1', 429)):
            with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
                sign_in(c, name, password)
                r = get_live(c, 'tf=D&tickers=BBCA') if want == 200 else c.get('/api/v1/live/bars?tf=D&tickers=BBCA')
                assert r.status_code == want, (name, r.text)
    finally:
        db(store, "DELETE FROM edge_bff.user_capability_overrides WHERE capability_key = 'terminal.live_streams'")
        db(store, "DELETE FROM edge_bff.plan_capabilities WHERE plan_key = 'live_test' AND capability_key = 'terminal.live_streams'")


# ---- EXEC-TERMINAL-ALERTS A7 (UD327 A, UD334 B): a list's quotes ------------------------------------------------------

def quote_redis(redis):
    """BBCA: today's bar linking to yesterday's, both in Redis; BBRI: today's bar linking to a day Redis no longer holds
    (after a weekend); TLKM: no daily bar at all."""
    redis.hashes[bar_key('D', 'BBCA', DAY)] = {'open': '6000', 'high': '6100', 'low': '5950', 'close': '6050',
                                               'volume': '10', 'seq': '7', 'status': 'live', 'prev_s': str(DAY - 86400),
                                               'received_at_ms': str(DAY * 1000 + 3_600_000), 'feed_delay_s': '600'}
    redis.hashes[bar_key('D', 'BBCA', DAY - 86400)] = {'open': '5900', 'high': '6000', 'low': '5900', 'close': '6000',
                                                       'volume': '9', 'seq': '3', 'status': 'closed'}
    redis.zsets.setdefault(index_key('D', 'BBCA'), {}).update({str(DAY): DAY, str(DAY - 86400): DAY - 86400})
    redis.hashes[bar_key('D', 'BBRI', DAY)] = {'open': '4000', 'high': '4100', 'low': '3990', 'close': '4080',
                                               'volume': '5', 'seq': '2', 'status': 'live',
                                               'prev_s': str(DAY - 3 * 86400), 'feed_delay_s': 'unknown'}
    redis.zsets.setdefault(index_key('D', 'BBRI'), {})[str(DAY)] = DAY


def test_a_quote_is_the_newest_daily_bar_and_the_close_of_the_bar_it_links_to():
    from app.live_prices import quote_of, wib_day
    assert wib_day(DAY) == '2026-12-10' and wib_day(DAY - 86400) == '2026-12-09'
    today = {'open': '1', 'high': '2', 'low': '1', 'close': '2', 'seq': '1', 'status': 'live', 'prev_s': str(DAY - 86400),
             'received_at_ms': '5', 'feed_delay_s': '600'}
    q = quote_of('X', (DAY, today), (DAY - 86400, {'open': '1', 'high': '1', 'low': '1', 'close': '1.5', 'seq': '1'}))
    assert q == {'t': 'X', 'day': '2026-12-10', 'c': 2.0, 'st': 'live', 'prev_day': '2026-12-09', 'prev_c': 1.5,
                 'at_ms': 5, 'delay_s': 600}
    # the bar before in Redis is not the one linked to (a day missing between): no close from Redis, the day still named
    q = quote_of('X', (DAY, today), (DAY - 3 * 86400, {'open': '1', 'high': '1', 'low': '1', 'close': '1', 'seq': '1'}))
    assert (q['prev_day'], q['prev_c']) == ('2026-12-09', None)
    assert quote_of('X', (DAY, {'close': 'x'}), None) is None                  # a broken bar is no quote


def test_the_quotes_of_a_list_are_read_once_per_interval_checked_and_bounded(settings, store, fake_redis, monkeypatch):
    quote_redis(fake_redis)
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        assert c.get('/api/v1/live/quotes?tickers=BBCA').status_code == 401
        login(c)
        r = c.get('/api/v1/live/quotes?tickers=BBCA,BBRI,TLKM,BBCA')
        assert r.status_code == 200, r.text
        assert r.headers['cache-control'] == f'private, max-age={live_prices.QUOTE_SECONDS}'
        quotes = r.json()['quotes']
        assert [q['t'] for q in quotes] == ['BBCA', 'BBRI']                     # in order, no repeat, TLKM has no bar
        assert (quotes[0]['c'], quotes[0]['prev_c'], quotes[0]['prev_day'], quotes[0]['delay_s']) == (6050.0, 6000.0,
                                                                                                     '2026-12-09', 600)
        assert (quotes[1]['prev_c'], quotes[1]['prev_day'], quotes[1]['delay_s']) == (None, '2026-12-07', None)
        # one read of Redis per interval: a change inside it is not seen, after it it is
        fake_redis.hashes[bar_key('D', 'BBCA', DAY)]['close'] = '6075'
        assert c.get('/api/v1/live/quotes?tickers=BBCA').json()['quotes'][0]['c'] == 6050.0
        monkeypatch.setattr(live_prices, 'QUOTE_SECONDS', 0)
        assert c.get('/api/v1/live/quotes?tickers=BBCA').json()['quotes'][0]['c'] == 6075.0
        # a whole list in one request, never more than a list's hard limit
        from app.watchlist import PER_LIST
        names = [f'T{k:03d}' for k in range(PER_LIST + 1)]
        assert c.get('/api/v1/live/quotes?tickers=' + ','.join(names[:PER_LIST])).status_code == 200
        for query in ('tickers=' + ','.join(names), 'tickers=', 'tickers=bbca'):
            r = c.get(f'/api/v1/live/quotes?{query}')
            assert r.status_code == 422 and r.json()['error']['details']['fields'] == ['tickers'], (query, r.text)
        fake_redis.reads_fail = True
        r = c.get('/api/v1/live/quotes?tickers=BBRI')
        assert (r.status_code, r.json()['error']['code']) == (503, 'LIVE_UNAVAILABLE'), r.text


def test_the_quotes_follow_the_live_prices_right_the_tickers_and_the_daily_data_set(on, store, fake_redis, live_plan):
    quote_redis(fake_redis)
    make_user(store, 'pat', 'pat-password-1', role='user')                   # the default plan: no live data set
    lia = make_user(store, 'lia', 'lia-password-1', role='user')
    subscribe(store, lia, live_plan)                                          # live prices of BBCA only
    with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
        sign_in(c, 'pat', 'pat-password-1')
        r = c.get('/api/v1/live/quotes?tickers=BBCA')
        assert (r.status_code, r.json()['error']['details']['capability']) == (403, 'terminal.dataset:live'), r.text
    with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL), store, FakeOrc())) as c:
        sign_in(c, 'lia', 'lia-password-1')
        r = c.get('/api/v1/live/quotes?tickers=BBCA')
        assert r.status_code == 200 and r.json()['quotes'][0]['c'] == 6050.0, r.text
        r = c.get('/api/v1/live/quotes?tickers=BBCA,BBRI')
        assert (r.status_code, r.json()['error']['details']['capability']) == (403, 'terminal.tickers'), r.text


def test_without_the_setting_the_quotes_route_answers_404(settings, store):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        login(c)
        r = c.get('/api/v1/live/quotes?tickers=BBCA')
        assert (r.status_code, r.json()['error']['code']) == (404, 'NOT_FOUND'), r.text


def test_the_last_day_the_market_traded_is_the_day_of_the_indexs_newest_daily_bar():
    """ERRORS M1659 (app/table_health.py `late`): a holiday has no bar of the index, so its day stays the day before; Redis away raises."""
    monday = int(datetime(2026, 12, 28, 2, 0, tzinfo=timezone.utc).timestamp())                # 09:00 WIB

    class Redis:
        held, away = {index_key('D', 'IHSG'): [str(monday), str(monday - 3 * 86400)]}, False

        async def zrevrangebyscore(self, key, high, low, start, num):
            if self.away:
                raise ConnectionError('Redis is away')
            return self.held.get(key, [])[start:start + num]
    redis = Redis()
    hub = LiveHub('redis://x', client_factory=lambda: redis)
    assert asyncio.run(hub.market_day()) == date(2026, 12, 28)
    redis.held = {}
    assert asyncio.run(hub.market_day()) is None
    redis.away = True
    with pytest.raises(ConnectionError):
        asyncio.run(hub.market_day())
