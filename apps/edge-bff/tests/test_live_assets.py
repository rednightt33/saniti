"""EXEC-CRYPTO-PAGES T3 (the user 2026-12-25: "Kita fokus ke display harga live crypto di terminal"): the live bars of the asset
door in the Terminal's stream (app/live_prices.py AssetHub), beside the IDX's.

- the rows and messages of asset-redis-worker's own code become the page's bars; the names of its keys are read from it;
- a snapshot holds every bar the worker keeps (a 5m chart's whole three days: they must join the stored prices), each
  ticker's delay as TradingView gave it, and the moment of its newest bar; `reload` reads the hashes again;
- one stream may name both kinds (ERRORS M1161: a coin added to a stock's chart had the whole request refused): the chart's
  own source decides the timeframes and the status, the other one's bars join when it is there;
- an asset is served only to a holder of terminal.dataset:assets, and never on the live site while that is lab.
"""
import asyncio
import dataclasses
import importlib.util
import json
import re
import sys
import types
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import live_prices
from app.config import Settings
from app.live_prices import AssetHub, LiveHub, asset_key, events
from app.main import create_app
from app.security import password_verifier
from conftest import FakeOrc
from test_beta_live_site import live_of
from test_edge import login
from test_live_prices import URL, FakeRedis, allowed, get_live, live_plan, message, parsed, quick, run, until  # noqa: F401
from test_principal import make_user, on, sign_in, workers  # noqa: F401 - the fixtures
from test_terminal_access import subscribe

WORKER = Path(__file__).resolve().parents[2] / 'asset-redis-worker' / 'worker.py'
DAY = 86400
D0 = 20_000 * DAY


@pytest.fixture(scope='module')
def writer():
    """asset-redis-worker's own module (its WebSocket library is not one of edge-bff's: a stand-in, never called)."""
    names = {'websockets': {}, 'websockets.asyncio': {}, 'websockets.asyncio.client': {'connect': None},
             'websockets.exceptions': {'WebSocketException': type('WebSocketException', (Exception,), {})}}
    had = {name: sys.modules.get(name) for name in [*names, 'asset_redis_worker']}
    for name, members in names.items():
        sys.modules[name] = types.ModuleType(name)
        for member, value in members.items():
            setattr(sys.modules[name], member, value)
    try:
        spec = importlib.util.spec_from_file_location('asset_redis_worker', WORKER)
        module = importlib.util.module_from_spec(spec)
        sys.modules['asset_redis_worker'] = module               # dataclasses look their module up by name
        spec.loader.exec_module(module)
        yield module
    finally:
        for name, module in had.items():
            if module is None:
                sys.modules.pop(name, None)
            else:
                sys.modules[name] = module


class AssetRedis(FakeRedis):
    """Redis-Assets, written with the worker's own rows."""

    def __init__(self, writer):
        super().__init__()
        self.writer = writer
        self.hashes[writer.HEARTBEAT] = {'ts_ms': '123', 'sockets_open': '10', 'sockets_planned': '10'}

    def bars(self, tf, ticker, opens, close=10.0, seq=1_798_000_000_000_000, delay=0):
        length, rows = self.writer.TF[tf], []
        for k, b in enumerate(opens):
            rows.append(self.writer.Row(tf, ticker, b, (close, close + 1, close - 1, close + k / 1000, 5.0), k < len(opens) - 1, seq + k,
                                        b - length))
            self.hashes.setdefault(self.writer.key(tf, ticker), {})[str(b)] = rows[-1].stored()
        self.hashes.setdefault(self.writer.DELAY, {})[ticker] = str(delay)
        return rows


def hubs(idx, assets):
    a, b = LiveHub(URL, client_factory=lambda: idx), AssetHub(URL, client_factory=lambda: assets)
    return a, b, [asyncio.create_task(a.run()), asyncio.create_task(b.run())]


async def end(stream, runners):
    await stream.aclose()
    for one in runners:
        one.cancel()
    await asyncio.gather(*runners, return_exceptions=True)


# the fake's channel is the IDX's; the asset hub subscribes its own
@pytest.fixture(autouse=True)
def any_channel(monkeypatch):
    import test_live_prices

    async def subscribe_to(self, channel):
        assert channel in (live_prices.CHANNEL, live_prices.ASSET_CHANNEL)
        if self.redis.down:
            raise ConnectionError('Redis is away')
        self.redis.subscribers.append(self)
    monkeypatch.setattr(test_live_prices.FakePubSub, 'subscribe', subscribe_to)


def test_the_workers_names_rows_and_messages_are_read_as_it_writes_them(writer):
    assert {name: length for name, length in live_prices.ASSET_TIMEFRAMES.values()} == writer.TF
    assert (live_prices.ASSET_CHANNEL, live_prices.ASSET_HEARTBEAT, live_prices.ASSET_DELAY) == (writer.CHANNEL, writer.HEARTBEAT, writer.DELAY)
    assert live_prices.ASSET_SNAPSHOT_BARS > (writer.WINDOW_DAYS + 1) * DAY / 300 + writer.LATE_S / 300
    for tf, (name, length) in live_prices.ASSET_TIMEFRAMES.items():
        assert asset_key(tf, 'CRYPTO:BTC') == writer.key(name, 'CRYPTO:BTC')
        for volume, closed, before in ((3.5, True, D0 - length), (None, False, None)):
            row = writer.Row(name, 'CRYPTO:BTC', D0, (1.5, 2.0, 1.0, 1.75, volume), closed, 7, before)
            bar = live_prices.bar_of_row(tf, 'CRYPTO:BTC', str(D0), row.stored())
            assert bar == live_prices.bar_of_message(row.message(), live_prices.ASSET_TF_OF) == {
                'tf': tf, 't': 'CRYPTO:BTC', 'b': D0, 'o': 1.5, 'h': 2.0, 'l': 1.0, 'c': 1.75, 'v': volume,
                'st': 'closed' if closed else 'live', 'seq': 7, 'p': before, 'e': D0 + length}
    for text in ('', '[]', '{"o":1}', '[1,2,0.5,null,3,0,1,0]', '[1,2,0.5,1,3,0,"x",0]', '[1,2,0.5,NaN,3,0,1,0]'):
        assert live_prices.bar_of_row('D', 'CRYPTO:BTC', str(D0), text) is None, text
    # an IDX bar's names are not an asset's: the worker's own only
    assert live_prices.bar_of_message(message('D', 'CRYPTO:BTC', D0, 5, 1), live_prices.ASSET_TF_OF) is None


def test_a_coins_chart_opens_with_everything_the_worker_keeps_and_reads_again_when_told(quick, writer):
    async def scenario():
        redis = AssetRedis(writer)
        whole = list(range(D0 - 2 * DAY, D0 + DAY, 300))                             # 864 bars: more than an IDX snapshot's 400
        rows = redis.bars('5m', 'CRYPTO:ETH', whole)
        redis.bars('5m', 'CRYPTO:BTC', whole[-2:], delay=600)
        redis.bars('1D', 'CRYPTO:ETH', [D0])
        _, hub, runners = hubs(FakeRedis(), redis)
        await until(lambda: hub.connected)
        stream = hub.events('o', '5m', ['CRYPTO:ETH', 'CRYPTO:BTC', 'CRYPTO:NEW'], 0, allowed, seconds=8)
        await anext(stream)
        event, snap, _ = parsed(await anext(stream))
        eth = [b for b in snap['bars'] if b['t'] == 'CRYPTO:ETH']
        assert event == 'snapshot' and [b['b'] for b in eth] == whole and all(b['p'] == b['b'] - 300 for b in eth)
        assert snap['delay_s'] == {'CRYPTO:ETH': 0, 'CRYPTO:BTC': 600, 'CRYPTO:NEW': None}   # TradingView's word for each pair
        assert snap['at_ms'] == {'CRYPTO:ETH': rows[-1].seq // 1000, 'CRYPTO:BTC': (1_798_000_000_000_000 + 1) // 1000, 'CRYPTO:NEW': None}
        assert snap['worker']['sockets_open'] == 10 and snap['live'] is True
        # a change of one timeframe reaches the stream of that timeframe alone, the newest of each bar once
        seq = rows[-1].seq + 10
        news = [writer.Row(tf, 'CRYPTO:ETH', whole[-1], (1, 2, .5, c, 9.0), False, seq + k, whole[-2]).message()
                for k, (tf, c) in enumerate((('5m', 1.1), ('1h', 1.2), ('5m', 1.3)))]
        redis.publish(news)
        event, bars, _ = parsed(await anext(stream))
        assert event == 'bars' and [(b['b'], b['c']) for b in bars] == [(whole[-1], 1.3)]
        # the hashes were written anew (a reconnect, another exchange): one message, one new snapshot
        redis.bars('5m', 'CRYPTO:ETH', whole, close=20.0, seq=seq + 100)
        redis.publish([{'t': 'CRYPTO:XRP', 'reload': 1}, {'t': 'CRYPTO:ETH', 'reload': 1}])
        event, snap, _ = parsed(await anext(stream))
        assert event == 'snapshot' and [b['o'] for b in snap['bars'] if b['t'] == 'CRYPTO:ETH'] == [20.0] * len(whole)
        assert hub.dropped == 0
        await end(stream, runners)
        assert hub.streams == set() and hub.by_series == {}
    run(scenario)


def test_a_worker_that_hears_nothing_is_not_called_live(quick, writer, monkeypatch):
    """its heartbeat goes on with every socket down: the badge said "Live" over an hour-old price (ERRORS M1523)"""
    async def scenario():
        redis = AssetRedis(writer)
        hub = live_prices.AssetHub('redis://x', client_factory=lambda: redis)
        now, seen = 1_798_000_000.0, []
        monkeypatch.setattr(live_prices.time, 'time', lambda: now)
        for fields in ({'sockets_open': '10'}, {'sockets_open': '10', 'last_write_ms': str(int(now * 1000) - 5000)}, {'sockets_open': '0', 'last_write_ms': str(int(now * 1000))},
                       {'sockets_open': '10', 'last_write_ms': str(int(now * 1000) - 95_000)}):
            redis.hashes[writer.HEARTBEAT] = {'ts_ms': '123', 'sockets_planned': '10', **fields}
            seen.append((await hub.read_worker(force=True) is not None, hub.worker is not None))
        assert seen == [(True, True), (True, True), (False, False), (False, False)]
    asyncio.run(scenario())


def test_a_chart_may_hold_both_kinds_and_one_source_away_leaves_the_other(quick, writer):
    async def scenario():
        idx, assets = FakeRedis(), AssetRedis(writer)
        idx.bar('15m', 'BBCA', D0, close=6000, seq=5)
        assets.bars('15m', 'CRYPTO:BTC', [D0 - 900, D0])
        assets.down = True
        a, b, runners = hubs(idx, assets)
        await until(lambda: a.connected)
        parts = [(a, ['BBCA', 'IHSG']), (b, ['CRYPTO:BTC'])]
        stream = events(parts, 'o', '15m', ['BBCA', 'IHSG', 'CRYPTO:BTC'], 0, allowed, seconds=8)
        await anext(stream)
        event, snap, _ = parsed(await anext(stream))
        assert event == 'snapshot' and {x['t'] for x in snap['bars']} == {'BBCA'} and snap['live'] is True
        assets.down = False                                                         # it comes back: its bars join
        event, snap, _ = parsed(await anext(stream))
        assert event == 'snapshot' and [x['b'] for x in snap['bars']] == [D0 - 900, D0] and snap['delay_s'] == {'CRYPTO:BTC': 0}
        assert snap['live'] is True and (snap['worker'] or {}).get('sockets_open') != 10   # the status stays the chart's own source's
        idx.publish([message('15m', 'BBCA', D0, 6100, seq=9)])
        assert [x['c'] for x in parsed(await anext(stream))[1]] == [6100.0]
        await end(stream, runners)
        assert a.streams == b.streams == set() and a.by_series == b.by_series == {}

        # both there from the start: one snapshot with both
        a, b, runners = hubs(idx, assets)
        await until(lambda: a.connected and b.connected)
        stream = events([(b, ['CRYPTO:BTC']), (a, ['BBCA'])], 'o', '15m', ['CRYPTO:BTC', 'BBCA'], 0, allowed, seconds=8)
        await anext(stream)
        snap = parsed(await anext(stream))[1]
        assert [(x['t'], x['b']) for x in snap['bars']] == [('BBCA', D0), ('CRYPTO:BTC', D0 - 900), ('CRYPTO:BTC', D0)]
        assert snap['delay_s'] == {'BBCA': 600, 'CRYPTO:BTC': 0} and snap['worker']['sockets_open'] == 10
        await end(stream, runners)
    run(scenario)


def test_a_reload_while_the_source_is_away_does_not_spin(quick, writer):
    """The stream sleeps until something comes; a reload it cannot follow yet waits for the reconnect's snapshot."""
    async def scenario():
        assets = AssetRedis(writer)
        assets.bars('1D', 'CRYPTO:BTC', [D0])
        _, hub, runners = hubs(FakeRedis(), assets)
        await until(lambda: hub.connected)
        stream = hub.events('o', 'D', ['CRYPTO:BTC'], 0, allowed, seconds=8)
        await anext(stream)
        assert parsed(await anext(stream))[0] == 'snapshot'
        assets.down = True
        assets.drop()
        await until(lambda: not hub.connected)
        hub.take({'t': 'CRYPTO:BTC', 'reload': 1})
        waiting = asyncio.create_task(anext(stream))
        turns, sleep = 0, asyncio.sleep
        for _ in range(20):
            await sleep(0.005)
            turns += 1
        assert not waiting.done() and turns == 20
        assets.down = False
        assert parsed(await waiting)[0] == 'snapshot'
        await end(stream, runners)
    run(scenario)


# ---- the route --------------------------------------------------------------------------------------------------------

@pytest.fixture
def two_redis(monkeypatch, writer):
    idx, assets = FakeRedis(), AssetRedis(writer)
    idx.bar('15m', 'BBCA', D0, close=6000, seq=5)
    idx.bar('D', 'BBCA', D0, close=6000, seq=5)
    for tf in writer.TF:
        assets.bars(tf, 'CRYPTO:BTC', [D0])
    real, real_assets = live_prices.LiveHub, live_prices.AssetHub
    monkeypatch.setattr(live_prices, 'LiveHub', type('Idx', (real,), {'__init__': lambda self, url: real.__init__(self, url, lambda: idx)}))
    monkeypatch.setattr(live_prices, 'AssetHub',
                        type('Assets', (real_assets,), {'__init__': lambda self, url: real_assets.__init__(self, url, lambda: assets)}))
    monkeypatch.setattr(live_prices, 'STREAM_SECONDS', 0.2)
    monkeypatch.setattr(live_prices, 'BACKOFF_START_SECONDS', 0.01)
    return idx, assets


def snapshot_of(r):
    assert r.status_code == 200, r.text
    return parsed(r.text.split('\n\n')[1])[1]


def test_the_beta_owner_gets_a_coin_a_stock_and_both(settings, store, two_redis):
    both = dataclasses.replace(settings, live_redis_url=URL, asset_redis_url=URL)
    with TestClient(create_app(both, store, FakeOrc())) as c:
        login(c)
        for tf in live_prices.ASSET_TIMEFRAMES:
            snap = snapshot_of(get_live(c, f'tf={tf}&tickers=CRYPTO:BTC'))
            assert [(b['tf'], b['t']) for b in snap['bars']] == [(tf, 'CRYPTO:BTC')]
        # ERRORS M1161: a coin beside a stock is served, not refused, in either order
        for first, second in (('BBCA', 'CRYPTO:BTC'), ('CRYPTO:BTC', 'BBCA')):
            assert {b['t'] for b in snapshot_of(get_live(c, f'tf=15m&tickers={first},{second}'))['bars']} == {'BBCA', 'CRYPTO:BTC'}
        # a timeframe the chart's own source has and the other has not: the other has no bars; the other way it is no timeframe
        assert {b['t'] for b in snapshot_of(get_live(c, 'tf=30m&tickers=CRYPTO:BTC,BBCA'))['bars']} == {'CRYPTO:BTC'}
        for query in ('tf=30m&tickers=BBCA', 'tf=30m&tickers=BBCA,CRYPTO:BTC', 'tf=1D&tickers=CRYPTO:BTC'):
            r = c.get(f'/api/v1/live/bars?{query}')
            assert (r.status_code, r.json()['error']['details']['fields']) == (422, ['tf']), query
        for path in ('/api/v1/live/quotes?tickers=CRYPTO:BTC', '/api/v1/live/hourly?tickers=CRYPTO:BTC',
                     '/api/v1/live/bars?tf=D&tickers=crypto:BTC', '/api/v1/live/bars?tf=D&tickers=CRYPTO:'):
            assert c.get(path).status_code == 422, path


def test_without_its_redis_a_coin_says_so_and_a_stock_goes_on(settings, store, two_redis):
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        r = get_live(c, 'tf=D&tickers=CRYPTO:BTC', wait=False)
        assert (r.status_code, r.json()['error']['code']) == (503, 'LIVE_UNAVAILABLE')
        assert {b['t'] for b in snapshot_of(get_live(c, 'tf=D&tickers=BBCA,CRYPTO:BTC'))['bars']} == {'BBCA'}


def test_a_coin_is_served_only_to_a_holder_of_the_asset_data_set(on, settings, store, two_redis, live_plan):  # noqa: F811
    from app import releases
    assert releases.stage_of('dataset', 'assets') == releases.LAB
    lia = make_user(store, 'lia', 'lia-password-1', role='user')
    subscribe(store, lia, live_plan)
    both = dict(live_redis_url=URL, asset_redis_url=URL)
    with TestClient(create_app(dataclasses.replace(on, **both), store, FakeOrc())) as c:
        sign_in(c, 'lia', 'lia-password-1')
        assert {b['t'] for b in snapshot_of(get_live(c, 'tf=D&tickers=BBCA'))['bars']} == {'BBCA'}
        for query in ('tf=D&tickers=CRYPTO:BTC', 'tf=D&tickers=BBCA,CRYPTO:BTC', 'tf=1D&tickers=CRYPTO:BTC'):
            r = c.get(f'/api/v1/live/bars?{query}')
            assert r.status_code in (403, 404, 422) and 'CRYPTO' not in r.text and 'bars' not in r.text, (query, r.text)


def test_the_live_sites_administrator_gets_no_coin_while_it_is_lab(settings, store, two_redis):
    live = dataclasses.replace(live_of(settings), live_redis_url=URL, asset_redis_url=URL, prelaunch_enabled=False)
    make_user(store, 'ada', 'ada-password-1', role='admin')
    with TestClient(create_app(live, store, FakeOrc())) as c:
        r = c.get('/api/v1/live/bars?tf=D&tickers=CRYPTO:BTC')
        assert r.status_code in (401, 404)


def test_the_setting_names_a_read_only_user_too():
    settings = Settings(database_url='postgresql://localhost/x', orc_url='http://orc.invalid', orc_key='k', owner='o',
                        login='owner', password_verifier=password_verifier('x'), session_secret='s' * 48, origin='http://testserver',
                        environment='local', asset_redis_url='redis://default:pw@localhost:6379/0')
    with pytest.raises(ValueError, match='EDGE_ASSET_REDIS_URL must name the read-only user'):
        settings.validate()
    assert 'reader-password' not in repr(dataclasses.replace(settings, asset_redis_url=URL))


# ---- a coin's perpetual contract (EXEC-ASSET-DERIVATIVES) -----------------------------------------------------------------

APPS = Path(__file__).resolve().parents[2]


def named(path, *names):
    """The named top-level definitions of another service's module, without its imports."""
    import ast
    tree = ast.parse((APPS / path).read_text())
    of = lambda n: getattr(n, 'name', None) or (getattr(n.targets[0], 'id', None) if isinstance(n, ast.Assign) else None)
    space = {'rounded': lambda v: v, 'futures': None}
    exec(compile(ast.Module([n for n in tree.body if of(n) in names], []), path, 'exec'), space)   # noqa: S102 - this repository's own code
    return space


@pytest.fixture
def contract(two_redis, monkeypatch):
    """BTC's contract as the feed writes it: two closed candles (the second without a spot trade) and the running one."""
    _, assets = two_redis
    feed = named('asset-derivative-feed/worker.py', 'futures_fields', 'spot_fields', 'name_of')
    now = D0 + 2 * 3600 + 120
    monkeypatch.setattr(live_prices, 'wall_clock', lambda: now)
    put = lambda market, t, row: assets.hashes.setdefault(feed['name_of'](market, 'CRYPTO:BTC'), {}).__setitem__(str(t), json.dumps(row))
    for k, t in enumerate((now - 720, now - 420, now - 120)):
        put('F', t, feed['futures_fields']((10, 12, 9, 11, 100, 1100, 7, 60, 650, 5000 + k, 55000, 1.5, 0.0001, 2, 3, None, None), 1))
    put('S', now - 720, feed['spot_fields']((50, 550, 5, 20, 230), 1))
    assets.hashes[feed['name_of']('P', 'CRYPTO:BTC')] = {str(D0): '0.0002', str(D0 - 28800): '-0.0001'}
    assets.hashes['asset:derivatives:heartbeat'] = {'at': str(now - 3)}
    return assets, now


def test_a_coins_contract_has_the_columns_of_its_files(settings, store, contract):
    assets, now = contract
    files, live = named('asset-publisher/derivatives.py', 'COLUMNS')['COLUMNS'], list(live_prices.DERIVATIVES_COLUMNS)
    # the top traders come from Binance's daily files only, and who opened and closed is read from the live rows by the page itself: last, so a live row keeps its places
    assert files == [*live, 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es']
    page = (APPS / 'edge-bff/terminal/src/data/derivativeRows.ts').read_text()                # and the page reads a live row by its place
    assert re.findall(r"'(\w+)'", re.search(r'export const COLUMNS = \[(.*?)\]', page)[1]) == files[1:]
    # a holder of any of the futures indicators is served: DV18 and DV19 were in none of the list (check round 2026-12-30)
    registry = json.loads((APPS / 'edge-bff/terminal/src/app/lab/deriv/registry.json').read_text(encoding='utf-8'))
    assert live_prices.DERIVATIVES_ITEMS == tuple(f'terminal.indicator:{r["id"]}' for r in registry)
    assert (live_prices.DERIVATIVES_DAYS - 1) == named('asset-derivative-feed/worker.py', 'WINDOW_DAYS')['WINDOW_DAYS']
    ask = lambda c, query: c.get(f'/api/v1/live/derivatives?{query}')
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL, asset_redis_url=URL), store, FakeOrc())) as c:
        assert ask(c, 'ticker=CRYPTO:BTC').status_code == 401
        login(c)
        r = ask(c, 'ticker=CRYPTO:BTC')
        assert r.status_code == 200 and r.headers['cache-control'] == 'no-store', r.text
        body = r.json()
        assert body['rows'] == [[now - 720, 11, 20, 200, -10, -90, 5000, 1.5, 0.0001, 2, 3, None, 1100, 550], [now - 420, 11, 20, 200, None, None, 5001, 1.5, 0.0001, 2, 3, None, 1100, None],
                                [now - 120, 11, 20, 200, None, None, 5002, 1.5, 0.0001, 2, 3, None, 1100, None]]
        assert body['paid'] == {'t': [D0 - 28800, D0], 'rate': [-0.0001, 0.0002]} and body['at'] == now - 3 and body['poll_s'] == 10
        assert [row[0] for row in ask(c, f'ticker=CRYPTO:BTC&since={now - 200}').json()['rows']] == [now - 420, now - 120]
        assert ask(c, 'ticker=CRYPTO:ETH').json()['rows'] == []                        # a coin without a contract
        assert [ask(c, q).status_code for q in ('ticker=BBCA', 'ticker=', 'ticker=CRYPTO:BTC&since=-1', 'ticker=CRYPTO:BTC,CRYPTO:ETH')] == [422] * 4
        assets.hashes['asset:derivatives:5m:CRYPTO:BTC'][str(now - 420)] = '[1,2'       # a row that cannot be read is left out
        assert [row[0] for row in ask(c, 'ticker=CRYPTO:BTC').json()['rows']] == [now - 720, now - 120]
        assets.reads_fail = True
        r = ask(c, 'ticker=CRYPTO:BTC')
        assert (r.status_code, r.json()['error']['code']) == (503, 'LIVE_UNAVAILABLE')


def test_a_coins_contract_is_the_beta_owners_while_its_indicators_are_lab(on, settings, store, contract, live_plan):  # noqa: F811
    lia = make_user(store, 'lia', 'lia-password-1', role='user')
    subscribe(store, lia, live_plan)
    with TestClient(create_app(dataclasses.replace(on, live_redis_url=URL, asset_redis_url=URL), store, FakeOrc())) as c:
        sign_in(c, 'lia', 'lia-password-1')
        r = c.get('/api/v1/live/derivatives?ticker=CRYPTO:BTC')
        assert r.status_code in (403, 404) and 'rows' not in r.text
    live = dataclasses.replace(live_of(settings), live_redis_url=URL, asset_redis_url=URL, prelaunch_enabled=False)
    with TestClient(create_app(live, store, FakeOrc())) as c:
        assert c.get('/api/v1/live/derivatives?ticker=CRYPTO:BTC').status_code in (401, 404)


def test_the_indicators_table_reads_every_coins_contract_in_one_answer_and_one_round_trip(settings, store, contract, monkeypatch):
    """EXEC-INDICATOR-BOARD (the user 2026-12-29): `tickers` in place of `ticker`; each coin's rows are those it gets alone."""
    assets, now = contract
    for market in ('derivatives:5m', 'spot_taker:5m', 'funding'):
        assets.hashes[f'asset:{market}:CRYPTO:ETH'] = dict(assets.hashes[f'asset:{market}:CRYPTO:BTC'])
    assets.hashes['asset:derivatives:5m:CRYPTO:ETH'].pop(str(now - 420))
    trips, pipeline = [], assets.pipeline
    monkeypatch.setattr(assets, 'pipeline', lambda *a, **k: (trips.append(1), pipeline(*a, **k))[1])
    ask = lambda c, query: c.get(f'/api/v1/live/derivatives?{query}')
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL, asset_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        names = ['CRYPTO:BTC', 'CRYPTO:ETH', 'CRYPTO:XMR']
        alone = {t: ask(c, f'ticker={t}').json() for t in names}
        trips.clear()
        body = ask(c, f'tickers={",".join(names)}').json()
        assert len(trips) == 1 and list(body['coins']) == names and body['at'] == now - 3 and body['poll_s'] == 10 and body['columns'] == alone[names[0]]['columns']
        assert body['coins'] == {t: {k: a[k] for k in ('rows', 'paid')} for t, a in alone.items()}
        assert [len(x['rows']) for x in body['coins'].values()] == [3, 2, 0]
        assert [[row[0] for row in x['rows']] for x in ask(c, f'tickers={",".join(names)}&since={now - 200}').json()['coins'].values()] == [[now - 420, now - 120], [now - 120], []]
        many = [f'CRYPTO:C{n}' for n in range(51)]
        assert ask(c, f'tickers={",".join(many[:50])}').status_code == 200                 # as many as a list has
        for query in (f'tickers={",".join(many)}', 'tickers=CRYPTO:BTC,BBCA', 'tickers=,', 'ticker=CRYPTO:BTC&tickers=CRYPTO:ETH'):
            r = ask(c, query)
            assert (r.status_code, r.json()['error']['details']['fields']) == (422, ['tickers']), query


def test_the_indicators_table_holds_one_stream_of_every_ticker_and_takes_no_charts_place(settings, store, two_redis, monkeypatch):
    """EXEC-INDICATOR-BOARD: `for=board`, the 5-minute bars of up to a list's tickers; counted apart from the charts' streams, by the same number."""
    _, assets = two_redis
    names = ['CRYPTO:BTC'] + [f'CRYPTO:C{n}' for n in range(10)]
    for name in names[1:]:
        assets.bars('5m', name, [D0, D0 + 300])
    monkeypatch.setattr(live_prices, 'MAX_STREAMS_PER_OWNER', 1)
    made, real = [], live_prices.routes
    monkeypatch.setattr(live_prices, 'routes', lambda app, auth, hub, *more: (made.append((hub, *more)), real(app, auth, hub, *more))[1])
    with TestClient(create_app(dataclasses.replace(settings, live_redis_url=URL, asset_redis_url=URL), store, FakeOrc())) as c:
        login(c)
        snap = snapshot_of(get_live(c, f'tf=5m&for=board&tickers={",".join(names)}'))
        assert {b['t'] for b in snap['bars']} == set(names) and {b['tf'] for b in snap['bars']} == {'5m'} and len(snap['bars']) == 21
        hub, seen = made[0][1], []
        register = hub.register
        monkeypatch.setattr(hub, 'register', lambda stream, tickers=None: (seen.append(stream), register(stream, tickers))[1])
        get_live(c, 'tf=5m&tickers=CRYPTO:BTC')
        for use, chart, board in ((live_prices.CHART, 429, 200), (live_prices.BOARD, 200, 429)):
            held = live_prices.Stream(seen[0].owner, '5m', ['CRYPTO:BTC'], 0, use)
            hub.streams.add(held)
            assert (get_live(c, 'tf=5m&tickers=CRYPTO:BTC').status_code, get_live(c, 'tf=5m&for=board&tickers=CRYPTO:BTC').status_code) == (chart, board), use
            hub.streams.discard(held)
        for query, field in ((f'tf=5m&tickers={",".join(names)}', 'tickers'), ('tf=1h&for=board&tickers=CRYPTO:BTC', 'for'),
                             (f'tf=5m&for=board&tickers={",".join(f"CRYPTO:C{n}" for n in range(51))}', 'tickers')):
            r = c.get(f'/api/v1/live/bars?{query}')
            assert (r.status_code, r.json()['error']['details']['fields']) == (422, [field]), query
