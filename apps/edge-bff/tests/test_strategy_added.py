"""EXEC-STRATEGY-ENGINE UD1120: the strategies of the AI traders on the Setups table (app/strategy_added.py, and app/strategy.py with two engines). Both engines are fakes; the shape of the asset-indicator-worker's answers is held to the
real one in test_the_real_engine_and_edge_bff_agree. Prices and figures are made up."""
import dataclasses
import importlib.util
import json
import os
from pathlib import Path
import random
import shutil
import subprocess
import sys
from types import SimpleNamespace

from fastapi.testclient import TestClient
import httpx
import psycopg
import pytest

from app import counted as C
from app import strategy as S
from app import strategy_added as A
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import db
from test_edge import ORIGIN, login
from test_strategy import HYPE, KEY, T0, Worker, trades, watched_since

ROOT = Path(__file__).resolve().parents[3]
ETH, BTC, CVX = 'CRYPTO:ETH', 'CRYPTO:BTC', 'CRYPTO:CVX'
ENTRY = {'side': 'long', 'timeframe': '4h', 'stop_atr': 2, 'target_atr': 10, 'conditions': [{'indicator': 'rvol', 'output': 'rvol', 'compare': 'value', 'op': 'above', 'level': 2}]}
SHORT = {**ENTRY, 'side': 'short', 'timeframe': '1h'}


def fig(n, low, sums=None):
    return {'since': T0 - 9e7, 'all': [n, 54.0, 6.0, -3.0, 1.8, low, 3.2, 2.2] if n >= 5 else [n, 50.0, 1.0, -1.0, 0.0, None, None, 1.0], 'sums': sums or [n, n * .5, n * .6, 200, 100]}


class Engine:
    """The asset-indicator-worker's answers, moved by hand beside the strategy-worker's."""

    def __init__(self, worker):
        self.worker, self.down, self.signals, self.ends, self.errors, self.calls, self.price, self.heard, self.counts = worker, False, [], {}, {}, [], 50.0, None, 0

    def signal(self, setup, ticker, side='long', t=None, version=1, dist=1.0):
        self.signals.append({'ticker': ticker, 'setup': setup, 'version': version, 'side': side, 't': t or self.worker.candle, 'close': self.price, 'extreme': self.price, 'atr': .5, 'dist_pct': dist, 'too_far': False,
                             'facts': {'from': None, 'to': None, 'marks': [], 'segs': [], 'met': [], 'active': ['RVOL 4h']}})

    def handler(self, request):
        assert request.headers[A.KEY_HEADER] == KEY
        body, path = json.loads(request.content), request.url.path
        self.calls.append((path, body))
        if self.down:
            raise httpx.ConnectError('refused')
        if path == '/v1/replay':
            self.counts += 1
            net = [6.0, -3.0, 5.0, -2.0, 7.0, 4.0, -3.0, 6.5]
            return httpx.Response(200, json={'ticker': body['ticker'], 'timeframe': body['timeframe'], 'rules': [{'id': '1', 'since': T0 - 9e6, 'until': T0, 'fine': None, 'trades': [[T0 - 9e6 + i, v] for i, v in enumerate(net)], 'grid': [[None, v / 3] for v in net]}]})
        if path != '/v1/setups':
            return httpx.Response(200, json={'path': path, **body})
        c, out = self.worker.candle, []
        for t in body['trades']:
            a, rule = {'id': t['id']}, next((r for r in body['rules'] if r['id'] == t['setup']), None)
            if t['held'] is None and c >= t['signal_t'] + 600:            # the first candle that opens 5 minutes after the close
                u = -1 if rule['entry']['side'] == 'short' else 1
                a['entry'] = {'t': t['signal_t'] + 600, 'price': self.price, 'stop': self.price * (1 - .01 * u), 'target': self.price * (1 + .05 * u), 'emergency': None, 'dist_pct': 1.0, 'too_far': False, 'until': t['signal_t'] + 600 + 48 * 3600, 'close_tf': 'touch'}
            if t['setup'] in self.ends:
                a['end'] = self.ends[t['setup']]
            out.append(a)
        coins = {k for r in body['rules'] for k in r['coins']} | {t['ticker'] for t in body['trades']}
        rows = [{'ticker': k, 'setup': r['id'], 'name': r['name'], 'side': r['entry']['side'], 'order': 'together', 'stage': 0, 'score': 40, 'signal': False, 'left_s': None, 'conditions': [], 'scores': [], 'tf': r['entry']['timeframe'], 'hours': r['hours'],
                 'plan': {'price': self.price, 'stop': self.price * .98, 'dist_pct': 2.0, 'target': self.price * 1.1, 'emergency': None, 'too_far': False}} for r in body['rules'] for k in r['coins'] if f'{k}|{r["id"]}' not in self.errors]
        return httpx.Response(200, json={'tickers': [{'ticker': k, 'symbol': k.split(':')[1], 'name': k, 'pair': '', 'venue': 'Binance', 'decimals': 2, 'candle_t': c, 'heard_t': self.heard or c, 'first_t': T0 - 40 * 86400, 'price': self.price, 'forming': None, 'live': True, 'error': None} for k in sorted(coins)],
                                         'rows': rows, 'signals': [s for s in self.signals if s['t'] + 300 > body['since'] and f'{s["ticker"]}|{s["setup"]}' not in self.errors], 'trades': out, 'errors': self.errors, 'coins': [BTC, ETH, CVX, HYPE]})


@pytest.fixture
def worker():
    return Worker()


@pytest.fixture
def rules(worker):
    return Engine(worker)


@pytest.fixture
def journal(store):
    """Two strategies of AI traders, as the view gives them"""
    with store.connect() as c:
        c.execute('DELETE FROM edge_bff.strategy_added; DELETE FROM ai_trader.replay; DELETE FROM ai_trader.strategy')
    db(store, "INSERT INTO ai_trader.strategy VALUES (354, 'claude-1', 'tembus_20hari_ramai', 1, 'active', %s, 48), (336, 'claude-4', 'short_long_baru', 1, 'active', %s, 168) ON CONFLICT DO NOTHING", json.dumps(ENTRY), json.dumps(SHORT))
    db(store, 'INSERT INTO ai_trader.replay VALUES (354, now(), %s), (336, now(), %s) ON CONFLICT (strategy_id) DO UPDATE SET figures = excluded.figures', json.dumps({'coins': {ETH: fig(79, .4), BTC: fig(74, -.6), CVX: fig(3, None), HYPE: {'error': 'no files'}}}), json.dumps({'coins': {CVX: fig(43, .1), ETH: fig(137, 0.0)}}))


@pytest.fixture
def told():
    return []


@pytest.fixture
def engine(settings, store, worker, rules, told, journal):
    e = S.Strategy(dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, indicator_worker_url='http://rules', indicator_worker_key=KEY), store, transport=httpx.MockTransport(worker.handler),
                   rules_transport=httpx.MockTransport(rules.handler), clock=lambda: worker.now + 20)
    e.keeper.enqueue, e.keeper.owner = lambda c, owner, key, payload: told.append((key, payload)), lambda: 'admin'
    for name, title, coins in (('tembus_20hari_ramai', 'Tembus 20 hari', [ETH, BTC]), ('short_long_baru', 'Long terjebak', [CVX, ETH])):
        rule, _, _, figures = e.rules.add({'trader': 'claude-1' if name[0] == 't' else 'claude-4', 'name': name, 'version': 1, 'coins': coins, 'title': title, 'mode': 'paper'})
        e.rules.store.put(rule, coins, title, figures)
    e.once()
    watched_since(store, T0 - 86400)
    return e


def step(worker, engine, n=1):
    for _ in range(n):
        worker.step()
        engine.once()


def test_they_stand_beside_the_engines_own_with_whose_they_are_and_what_was_counted(engine):
    s = engine.state()
    assert [(r['ticker'], r['setup'], r['name'], r['ai']['trader'], r['past']['all'][0]) for r in s['rows']] == [(ETH, 'ai_354', 'Tembus 20 hari', 'claude-1', 79), (BTC, 'ai_354', 'Tembus 20 hari', 'claude-1', 74), (CVX, 'ai_336', 'Long terjebak', 'claude-4', 43), (ETH, 'ai_336', 'Long terjebak', 'claude-4', 137)]
    assert {t['ticker'] for t in s['tickers']} == {HYPE, ETH, BTC, CVX} and s['reachable'] and s['settings']['max_open'] == 6
    # risk 2% of $1,000 over a stop 2% away: $1,000; the leverage holds the size at 3 x the balance
    assert s['rows'][0]['plan']['size_usd'] == 1000 and s['settings']['setups']['ai_354'] == {'mode': 'paper', 'risk_pct': 2, 'max_leverage': 3} and s['rows'][0]['trade'] is True
    b = {q['id']: q for q in s['setups']}['ai_354']
    assert b['backtest']['trades'] == 153 and b['backtest']['win_rate'] == 54 and b['backtest']['profit_factor'] == 2 and b['ai'] == {'trader': 'claude-1', 'key': 'tembus_20hari_ramai', 'version': 1}


def test_a_short_is_sold_five_minutes_after_the_close_and_ends_at_its_price(engine, worker, rules, store, told):
    rules.signal('ai_336', CVX, 'short')
    engine.once()
    t, = trades(store)
    assert (t['status'], t['side'], t['setup'], t['version']) == ('entering', 'short', 'ai_336', 1) and told == []
    step(worker, engine)
    assert trades(store)[0]['status'] == 'entering' and told == [], 'the candle it goes in at has not opened: no message without a price'
    step(worker, engine)
    t, = trades(store)
    assert (t['status'], t['entry'], t['stop'], t['target'], t['emergency'], t['close_tf']) == ('open', 50, 50.5, 47.5, None, 'touch') and t['size_usd'] == 2000 and t['risk_usd'] == 20
    assert [p['name'] for _, p in told] == ['Long terjebak: sell signal'] and told[0][1]['text'].startswith('Paper sold short at 50.00 (28 Dec 11:05 WIB)\nStop 50.50 (+1.0%)\nTarget 47.50 (−5.0%)\nSize $2,000, risk $20\nTime limit ')
    rules.price = 49.0
    engine.once()
    o, = engine.state()['running']
    assert round(o['result_pct'], 6) == 1.8 and o['close_tf'] == 'touch'
    rules.ends['ai_336'] = {'t': worker.candle + 300, 'price': 47.5, 'why': 'target'}
    engine.once()
    t, = trades(store)
    assert (t['status'], t['ended_by'], round(t['result_pct'], 6), round(t['result_r'], 6)) == ('closed', 'target', 4.8, 4.8) and 'sold short at 50.00' in told[-1][1]['text']


def test_one_engine_away_leaves_the_other_at_work(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    worker.signal('merah_a')
    engine.once()
    assert [t['setup'] for t in trades(store)] == ['merah_a', 'ai_354']
    since = {r['ticker']: r['setups'] for r in db(store, 'SELECT ticker, setups FROM edge_bff.strategy_engine')}
    rules.down = True
    step(worker, engine)
    s = engine.state()
    assert {t['setup']: t['status'] for t in trades(store)} == {'merah_a': 'open', 'ai_354': 'entering'} and not s['reachable'] and len(s['rows']) == 4, 'its rows stand as they were'
    assert not any(t['gone_at'] for t in trades(store)) and {r['ticker']: r['setups'] for r in db(store, 'SELECT ticker, setups FROM edge_bff.strategy_engine')} == since, 'nothing of it is gone, and it is watched since then'
    # its stop is told once for each of its coins, and that of the other is none of it
    worker.step(3)
    worker.price = 100
    engine.once()
    assert sorted(p['ticker'] for _, p in told if p['name'] == 'Strategy engine stopped') == ['BTC', 'CVX', 'ETH']
    # one that starts now, and never had an answer of it, tells the same and clears nothing
    n = S.Strategy(engine.settings, engine.keeper.store, transport=engine.client.transport, rules_transport=engine.rules.transport, clock=engine.clock)
    n.keeper.enqueue, n.keeper.owner = engine.keeper.enqueue, engine.keeper.owner
    n.once()
    assert {r['ticker']: r['setups'] for r in db(store, 'SELECT ticker, setups FROM edge_bff.strategy_engine')} == since and n.state()['rows'] == []
    rules.down, worker.down = False, True
    engine.once()
    # twenty minutes later its price has passed: not bought at it now, and said (ERRORS M1880)
    t = next(t for t in trades(store) if t['setup'] == 'ai_354')
    assert (t['status'], t['skipped_for'], t['entry']) == ('skipped', 'late', None) and [p['text'] for _, p in told if p['name'] == 'Tembus 20 hari: buy signal'][-1] == 'Paper did not buy: it was read more than 10 minutes late, its entry was at 28 Dec 11:05 WIB.'
    assert sorted(p['ticker'] for _, p in told if p['name'] == 'Strategy engine runs again') == ['BTC', 'CVX', 'ETH']


def test_a_coin_two_engines_read_follows_the_one_that_goes_on(engine, worker, rules, store, told):
    """The strategy-worker reads HYPE too: its silence froze the price of an AI trade of HYPE, said that it had stopped, and changed the digits HYPE is written with (ERRORS M1881)."""
    db(store, "UPDATE edge_bff.strategy_added SET coins = %s, figures = figures || %s WHERE setup = 'ai_354'", [HYPE, ETH], json.dumps({HYPE: fig(60, .2)}))
    engine.once()
    db(store, "UPDATE edge_bff.strategy_engine SET setups = setups || jsonb_build_object('ai_354:1', %s::bigint) WHERE ticker = %s", T0 - 86400, HYPE)
    rules.signal('ai_354', HYPE)
    engine.once()
    step(worker, engine, 2)
    hype = lambda: next(t for t in engine.state()['tickers'] if t['ticker'] == HYPE)      # noqa: E731
    first = hype()
    assert trades(store)[-1]['status'] == 'open' and first['price'] == 100 and not first['stopped'] and 'engines' not in first, 'the first engine tells of it while it answers'
    worker.down, rules.price = True, 55.0
    step(worker, engine)
    s = engine.state()
    assert hype()['price'] == 55 and s['running'][0]['price'] == 55 and round(s['running'][0]['result_pct'], 6) == 9.8 and hype()['decimals'] == first['decimals']
    step(worker, engine, 4)
    t = hype()
    assert t['stopped'] and t['waits'] == ['Merah A', 'Merah C', 'Merah D', 'Merah E'] and not next(t for t in engine.state()['tickers'] if t['ticker'] == ETH)['stopped']
    note, = [p for _, p in told if p['name'] == 'Strategy engine stopped']
    assert note['ticker'] == 'HYPE' and 'No new signal of Merah A, Merah C, Merah D, Merah E is read' in note['text']


def test_a_strategy_taken_off_keeps_its_name_and_its_digits_in_the_history(engine, worker, rules, store):
    rules.price = 3.9e-6
    rules.signal('ai_336', CVX, 'short', dist=1.0)
    engine.once()
    step(worker, engine, 2)
    engine.rules.store.remove('ai_336')
    engine.once()
    o, = engine.state()['running']
    assert (o['name'], o['setup']) == ('Long terjebak', 'ai_336')
    rules.ends['ai_336'] = {'t': worker.candle + 300, 'price': 3.7e-6, 'why': 'target'}
    engine.once()
    step(worker, engine)
    assert 'ai_336' not in {q['id'] for q in engine.got['setups']} and CVX not in {t['ticker'] for t in engine.got['tickers']} and engine.rules.store.titles()['ai_336'] == 'Long terjebak'
    t = S.trade_out(engine.trades.over()[0], engine.rules.store.titles(), {})
    assert t['name'] == 'Long terjebak' and t['decimals'] == 9 and [S.decimals_of(p) for p in (50000, 65.5, .7003, 3.9e-6)] == [2, 3, 4, 9]


def test_a_price_that_is_due_is_asked_for_at_once(engine, worker, rules):
    assert not engine.due()
    rules.signal('ai_354', ETH)
    engine.once()
    worker.now -= 20                                  # the clock of the engine stands 20 s after the worker's
    assert not engine.due(), 'five minutes to go'
    worker.now += 300
    assert engine.due()
    worker.now += 120
    assert not engine.due(), 'and not for ever'


def test_a_rule_that_cannot_be_read_takes_no_signal_back_and_a_quiet_pair_is_no_stop(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    rules.signal('ai_354', BTC)
    engine.once()
    rules.errors, rules.signals = {f'{ETH}|ai_354': 'ETH has no 4h candles right now.'}, []
    engine.once()
    assert {t['ticker']: t['gone_at'] is not None for t in trades(store)} == {ETH: False, BTC: True}
    # nobody traded the pair for half an hour, and its contract's feed goes on
    rules.heard = worker.candle + 1800
    worker.now += 1800
    engine.once()
    assert [p['ticker'] for _, p in told if p['name'] == 'Strategy engine stopped'] == ['HYPE']


def test_taken_off_the_table_its_open_trade_is_followed_to_its_end(engine, worker, rules, store):
    rules.signal('ai_354', ETH)
    rules.signal('ai_354', BTC)
    engine.once()
    step(worker, engine, 2)
    rules.signal('ai_336', ETH, 'short')
    engine.once()
    for setup in ('ai_354', 'ai_336'):
        engine.rules.store.remove(setup)
    engine.once()
    assert {(t['ticker'], t['setup']): (t['status'], t['skipped_for']) for t in trades(store)} == {(ETH, 'ai_354'): ('open', None), (BTC, 'ai_354'): ('open', None), (ETH, 'ai_336'): ('skipped', 'not_watched')}
    engine.once()
    assert engine.state()['rows'] == [] and [r['id'] for r in rules.calls[-1][1]['rules']] == ['ai_354']
    rules.ends['ai_354'] = {'t': worker.candle + 300, 'price': 49.5, 'why': 'stop'}
    engine.once()
    assert {t['status'] for t in trades(store)} == {'closed', 'skipped'}
    engine.once()
    assert rules.calls[-1][1]['rules'] == []
    # an old trade of it keeps its chart
    gz, _ = engine.candles('/v1/chart', None, '', trades(store)[0]['trade_id'])
    path, body = rules.calls[-1]
    assert path == '/v1/setups/chart' and body['ticker'] == ETH and body['rule']['id'] == 'ai_354' and body['trade'] is True and gz


def test_the_window_adds_changes_and_takes_off(settings, store, worker, rules, journal, monkeypatch):
    monkeypatch.setattr(A, 'WINDOW', True)
    s = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, indicator_worker_url='http://rules', indicator_worker_key=KEY)
    with TestClient(create_app(s, store, FakeOrc())) as c:
        e, at = c.app.state.strategy, lambda: worker.now + 20      # noqa: E731
        e.client.transport, e.rules.transport, e.clock, e.keeper.clock, e.rules.clock = httpx.MockTransport(worker.handler), httpx.MockTransport(rules.handler), at, at, at
        h = login(c)
        e.once()
        base, q = '/api/strategy/v1/added', 'trader=claude-1&name=tembus_20hari_ramai'
        o = c.get(f'{base}/offer?{q}').json()
        assert (o['on'], o['version'], o['title'], o['risk_pct'], o['mode'], o['side'], o['timeframe'], o['hours']) == (None, 1, 'Tembus 20hari', 2, 'paper', 'long', '4h', 48)
        assert {x['ticker']: x.get('tier') for x in o['coins']} == {BTC: 80, CVX: -1, ETH: 95, HYPE: None}
        # a coin EDGE has not counted is counted once, and kept for the window
        n = c.get(f'{base}/count?{q}&ticker={HYPE}').json()
        assert n['all'][0] == 8 and n['tier'] == 80 and c.get(f'{base}/count?{q}&ticker={HYPE}').json() == n and rules.counts == 1
        assert c.get(f'{base}/count?{q}&ticker=CRYPTO:NONE').status_code == 404 and c.get(f'{base}/offer?trader=claude-1&name=none').status_code == 404
        new = {'trader': 'claude-1', 'name': 'tembus_20hari_ramai', 'version': 1, 'coins': [ETH, HYPE], 'title': ' Tembus  20 hari ', 'risk_pct': 1.5, 'mode': 'paper'}
        assert c.post(base, json=new).status_code == 403, 'without the header of a write'
        for change, field in (({'coins': []}, 'coins'), ({'coins': [CVX]}, 'coins'), ({'coins': [ETH, ETH]}, 'coins'), ({'title': 'x' * 19}, 'title'), ({'mode': 'live'}, 'mode'), ({'risk_pct': 50}, 'risk_pct'), ({'risk_pct': True}, 'risk_pct')):
            r = c.post(base, json={**new, **change}, headers=h)
            assert r.status_code == 422 and r.json()['error']['field'] == field, change
        assert c.post(base, json={**new, 'version': 9}, headers=h).status_code == 409 and db(store, 'SELECT 1 FROM edge_bff.strategy_added') == []
        # the engine's memory is shared: no more rows than it can hold, the ones of a strategy that is changed counted once
        many, held = [{'setup': 'ai_1', 'coins': [ETH] * (A.MOST_ROWS - 1)}, {'setup': 'ai_354', 'coins': [ETH, BTC]}], e.rules.store.watched
        e.rules.store.watched = lambda: many
        r = c.post(base, json=new, headers=h)
        assert r.status_code == 422 and r.json()['error']['field'] == 'coins' and f'at most {A.MOST_ROWS} rows' in r.json()['error']['message'] and f'{A.MOST_ROWS - 1} others' in r.json()['error']['message']
        assert e.rules.add({**new, 'coins': [ETH]})[1] == [ETH]
        e.rules.store.watched = held
        assert c.post(base, json=new, headers=h).json() == {'setup': 'ai_354'}
        st = c.get('/api/strategy/v1/state').json()
        assert [(r['ticker'], r['name'], r['past']['all'][0]) for r in st['rows']] == [(ETH, 'Tembus 20 hari', 79), (HYPE, 'Tembus 20 hari', 8)] and st['settings']['setups']['ai_354'] == {'mode': 'paper', 'risk_pct': 1.5, 'max_leverage': 3}
        # its AI writes another version: what stands here keeps the one it was chosen with, and the window says there is another
        db(store, "INSERT INTO ai_trader.strategy VALUES (400, 'claude-1', 'tembus_20hari_ramai', 2, 'active', %s, 24)", json.dumps({**ENTRY, 'stop_atr': 3}))
        o = c.get(f'{base}/offer?{q}').json()
        assert (o['version'], o['newest'], o['stop_atr'], o['on'], o['title'], o['risk_pct']) == (1, 2, 2, [ETH, HYPE], 'Tembus 20 hari', 1.5)
        # the switch of a row outlives a change of the coins, and goes with its coin
        c.post('/api/strategy/v1/trade', json={'ticker': ETH, 'setup': 'ai_354', 'on': False}, headers=h)
        c.post(base, json={**new, 'coins': [ETH, BTC], 'mode': 'paper'}, headers=h)
        e.once()
        assert {(r['ticker'], r['trade']) for r in c.get('/api/strategy/v1/state').json()['rows']} == {(ETH, False), (BTC, True)}
        assert c.request('DELETE', f'{base}?setup=ai_354', headers=h).status_code == 200 and c.get('/api/strategy/v1/state').json()['rows'] == [] and c.request('DELETE', f'{base}?setup=ai_354', headers=h).status_code == 404
        assert c.get(f'{base}/offer?{q}').json()['version'] == 2, 'the newest one is offered now'
        db(store, "UPDATE ai_trader.strategy SET status = 'retired' WHERE strategy_id = 400")
        assert c.get(f'{base}/offer?{q}').status_code == 404
        db(store, 'DELETE FROM ai_trader.strategy WHERE strategy_id = 400')


def test_the_window_is_shut_until_its_phase_and_the_rows_go_on(settings, store, worker, rules, journal, engine):
    s = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, indicator_worker_url='http://rules', indicator_worker_key=KEY)
    with TestClient(create_app(s, store, FakeOrc())) as c:
        e, at = c.app.state.strategy, lambda: worker.now + 20      # noqa: E731
        e.client.transport, e.rules.transport, e.clock, e.keeper.clock, e.rules.clock = httpx.MockTransport(worker.handler), httpx.MockTransport(rules.handler), at, at, at
        h = login(c)
        e.once()
        st, before = c.get('/api/strategy/v1/state').json(), db(store, 'SELECT * FROM edge_bff.strategy_added ORDER BY setup')
        assert st['adds'] is False and len(st['rows']) == 4 and all(r['ai'] for r in st['rows'])
        base, q = '/api/strategy/v1/added', 'trader=claude-1&name=tembus_20hari_ramai'
        said = [c.get(f'{base}/offer?{q}'), c.get(f'{base}/count?{q}&ticker={ETH}'), c.post(base, json={}, headers=h), c.request('DELETE', f'{base}?setup=ai_354', headers=h)]
        assert [r.status_code for r in said] == [503] * 4 and db(store, 'SELECT * FROM edge_bff.strategy_added ORDER BY setup') == before


def test_an_agent_adds_changes_and_takes_off_by_the_same_rules(store, worker, rules, journal, capsys):
    """scripts/strategy/ai_strategy_job.py, the way in while the window is shut"""
    spec = importlib.util.spec_from_file_location('ai_strategy_job', ROOT / 'scripts/strategy/ai_strategy_job.py')
    job = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(job)
    R = A.Rules(SimpleNamespace(indicator_worker_url='http://rules', indicator_worker_key=KEY), store, httpx.MockTransport(rules.handler), lambda: worker.now + 20)
    on = lambda: [(r['setup'], r['title'], r['coins']) for r in R.store.watched()]      # noqa: E731
    who = {'trader': 'claude-1', 'name': 'tembus_20hari_ramai'}
    job.run({'mode': 'SHOW', **who}, R)
    shown = capsys.readouterr().out
    assert 'ETH    Strong' in shown and 'CVX    Too few' in shown and 'HYPE   Enough' in shown and on() == []
    new = {'mode': 'ADD', **who, 'version': 1, 'coins': ['ETH', 'HYPE'], 'title': 'Tembus 20 hari'}
    for change in ({'coins': ['CVX']}, {'version': 9}, {'title': ''}, {'name': 'none'}):
        with pytest.raises(A.LayoutError):
            job.run({**new, **change}, R)
    assert on() == []
    job.run(new, R)
    assert on() == [('ai_354', 'Tembus 20 hari', [ETH, HYPE])] and '2 rows judged' in capsys.readouterr().out
    job.run({**new, 'coins': ['ETH']}, R)
    job.run({'mode': 'LIST'}, R)
    assert on() == [('ai_354', 'Tembus 20 hari', [ETH])] and 'claude-1 tembus_20hari_ramai version 1 on ETH' in capsys.readouterr().out
    job.run({'mode': 'REMOVE', 'setup': 'ai_354'}, R)
    assert on() == []


def test_without_that_engine_the_setups_go_on_and_none_can_be_added(settings, store, worker):
    e = S.Strategy(dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY), store, transport=httpx.MockTransport(worker.handler), clock=lambda: worker.now + 20)
    e.once()
    assert e.state()['reachable'] and e.state()['rows'] == [] and not e.rules.ready
    with pytest.raises(ValueError, match='set together'):
        dataclasses.replace(settings, indicator_worker_url='http://rules').validate()


def test_the_figures_are_those_the_ai_trader_page_counts():
    spec = importlib.util.spec_from_file_location('replayed', ROOT / 'apps/ai-gateway/app/replayed.py')
    R = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(R)
    rng, seen = random.Random(4), set()
    for n in (0, 1, 4, 5, 8, 20, 60, 200):
        for shift in (-.6, 0, .2, .5, 1.2):
            net = [round(rng.gauss(shift, 2), 3) for _ in range(n)]
            r = [round(v / 1.7, 4) for v in net]
            s = C.sums(r, net)
            assert C.count(net) == R.count(net) and [round(v, 4) for v in s] == [round(v, 4) for v in R.sums([[None, v] for v in r], net)]
            assert C.meets(s) == (not R.unproven(R.proof(s) if n else None)), (n, shift)
            seen.add(C.tier(C.count(net), s))
    assert seen == {95, 80, 0, -1} and (R.LEAST_CI, R.LEAST_ABOVE, R.LEAST_FACTOR) == (C.LEAST_CI, C.LEAST_ABOVE, C.LEAST_FACTOR)


@pytest.mark.skipif(shutil.which('node') is None, reason='node runs the worker')
def test_the_migration_takes_a_strategy_that_moved_from_the_ai_it_is_at_now(store):
    """claude-4 rests since 2026-12-31 and its strategies are claude-7's: the row stands as that one's, with the same rule; one that is another rule, or whose own AI still has it, stays what was chosen"""
    sql = '\n'.join(q for q in (ROOT / 'database/migrations/20261231_150_edge_bff_strategy_added.sql').read_text().splitlines() if q not in ('BEGIN;', 'COMMIT;'))
    picked = [(366, 'claude-7', 'b14_long_short_menyerah', 2), (163, 'claude-9', 'pantulan4h_funding_negatif', 4), (354, 'claude-1', 'tembus_20hari_ramai', 2), (288, 'claude-8', 'long_short_bayar_di_dasar', 3), (336, 'claude-4', 'short_long_baru_eth_cvx', 2)]
    other = json.dumps({**ENTRY, 'stop_atr': 9})
    with psycopg.connect(os.environ['EDGE_TEST_POSTGRES_URL'].rsplit('/', 1)[0] + '/' + store.url.rsplit('/', 1)[1]) as c:
        c.execute('DROP TABLE edge_bff.strategy_added; DROP VIEW edge_bff.ai_trader_rules; DELETE FROM ai_trader.replay; DELETE FROM ai_trader.strategy')
        put = lambda i, trader, name, version, status='active', entry=json.dumps({**ENTRY, 'one_at_a_time': 'strategy'}): c.execute('INSERT INTO ai_trader.strategy VALUES (%s, %s, %s, %s, %s, %s, 48)', (i, trader, name, version, status, entry))      # noqa: E731
        for q in picked:
            put(*q)
        put(401, 'claude-4', 'short_long_baru_eth_cvx', 3, 'retired')
        put(402, 'claude-7', 'short_long_baru_eth_cvx', 1, entry=json.dumps({**ENTRY, 'one_at_a_time': 'coin'}))      # moved: the same rule
        put(403, 'claude-1', 'tembus_20hari_ramai', 3, 'retired')
        put(404, 'claude-2', 'tembus_20hari_ramai', 1, entry=other)                                                 # another rule of the same name
        put(405, 'claude-3', 'pantulan4h_funding_negatif', 1)                                                       # the same rule at another AI, while its own still has it
        c.execute(sql)
        rows = {r[0]: r[1:] for r in c.execute('SELECT setup, trader, version, title FROM edge_bff.strategy_added')}
        assert rows == {'ai_366': ('claude-7', 2, 'Short menyerah'), 'ai_163': ('claude-9', 4, 'Pantulan funding'), 'ai_354': ('claude-1', 2, 'Tembus 20 hari'), 'ai_288': ('claude-8', 3, 'Short bayar'), 'ai_402': ('claude-7', 1, 'Long terjebak')}
        c.rollback()


def test_the_job_starts_with_the_files_it_is_sent_with(tmp_path):
    """what scripts/strategy/ai_strategy.sh stages is all there is on the runner: the first run there missed the catalog"""
    line = next(q for q in (ROOT / 'scripts/strategy/ai_strategy.sh').read_text().splitlines() if 'run_job.sh' in q)
    shutil.copy(ROOT / 'scripts/strategy/ai_strategy_job.py', tmp_path / 'job.py')
    (tmp_path / 'app').mkdir()
    for f in (ROOT / 'apps/edge-bff/app').glob('*.py'):
        shutil.copy(f, tmp_path / 'app')
    for extra in line.split('"$T/app"')[1].split():
        (shutil.copytree if (ROOT / extra).is_dir() else shutil.copy)(ROOT / extra, tmp_path / Path(extra).name)
    r = subprocess.run([sys.executable, '-c', 'import job'], cwd=tmp_path, capture_output=True, text=True, env={'PATH': os.environ['PATH']})
    assert r.returncode == 0, r.stderr[-600:]


def test_the_engine_holds_as_many_rows_as_may_be_added():
    assert f'export const MOST_ROWS = {A.MOST_ROWS},' in (ROOT / 'apps/asset-indicator-worker/src/setups.ts').read_text()


def test_the_real_engine_and_edge_bff_agree(engine, worker, rules, store):
    """The asset-indicator-worker's own answers on a made-up market, through the keeper and into what the page reads."""
    at = ROOT / 'apps/asset-indicator-worker'
    body = {'rules': [A.rule_of(q) for q in engine.rules.store.watched()], 'trades': []}
    run = subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '--import', '../backtest-worker/loader/register.mjs', 'tests/setups_say.ts'], cwd=at, input=json.dumps({'coins': [BTC, ETH, CVX], 'body': body, 'chart': ['ai_354', ETH]}), capture_output=True, text=True, timeout=60)
    assert run.returncode == 0, run.stderr[-600:]
    real = json.loads(run.stdout)
    engine.rules.transport = httpx.MockTransport(lambda q: httpx.Response(200, json=real['exchange' if q.url.path == '/v1/setups' else 'bars' if q.url.path.endswith('bars') else 'chart']))
    worker.now, worker.candle = real['now'] - 20, int(real['now'] // 300 * 300 - 300)
    engine.once()
    s = engine.state()
    assert engine.reachable and {(r['ticker'], r['setup']) for r in s['rows']} == {(ETH, 'ai_354'), (BTC, 'ai_354'), (CVX, 'ai_336'), (ETH, 'ai_336')} and real['exchange']['errors'] == {}
    fake = {k for k in json.loads(rules.handler(httpx.Request('POST', 'http://rules/v1/setups', headers={A.KEY_HEADER: KEY}, json={**body, 'since': 0})).content)}
    assert set(real['exchange']) == fake and set(real['exchange']['tickers'][0]) == {'ticker', 'symbol', 'name', 'pair', 'venue', 'decimals', 'candle_t', 'heard_t', 'first_t', 'price', 'forming', 'live', 'error'}
    r = s['rows'][0]
    assert r['conditions'] and r['plan']['size_usd'] > 0 and r['past'] and all(t['stopped'] is False for t in s['tickers'] if t['ticker'] != HYPE)
    assert json.loads(__import__('gzip').decompress(engine.candles('/v1/chart', ETH, 'ai_354', None)[0]))['panes']


@pytest.mark.parametrize('away', ['asset-indicator-worker', 'strategy-worker'])
def test_what_an_engine_that_is_away_has_set_is_not_lost_by_a_save(engine, worker, rules, store, away):
    """ERRORS M1884: EDGE starts while one engine is away; the settings window is saved and a switch is turned; the engine comes back to what the owner had set."""
    engine.trades.save({**engine.kept['settings'], 'setups': {**engine.kept['settings']['setups'], 'ai_336': {'mode': 'signals', 'risk_pct': .5, 'max_leverage': 2}, 'merah_a': {'mode': 'signals', 'risk_pct': .7, 'max_leverage': 2}}}, 0)
    engine.once()
    engine.trades.switch(ETH, 'ai_354', False, engine.got['setups'])
    n = S.Strategy(engine.settings, engine.keeper.store, transport=engine.client.transport, rules_transport=engine.rules.transport, clock=engine.clock)
    n.keeper.enqueue, n.keeper.owner = engine.keeper.enqueue, engine.keeper.owner
    gone, other = (rules, 'merah_d') if away == 'asset-indicator-worker' else (worker, 'ai_354')
    gone.down = True
    n.once()
    seen = [q for q in n.got['setups'] if q['watched']]
    n.trades.save(S.checked_settings({**n.kept['settings'], 'balance': 2000}, seen), n.kept['revision'])
    n.once()
    n.trades.switch(BTC if other == 'ai_354' else HYPE, other, False, n.got['setups'])
    gone.down = False
    n.once()
    now = n.kept['settings']
    assert now['balance'] == 2000 and now['setups']['ai_336'] == {'mode': 'signals', 'risk_pct': .5, 'max_leverage': 2} and now['setups']['merah_a'] == {'mode': 'signals', 'risk_pct': .7, 'max_leverage': 2}
    on = {(r['ticker'], r['setup']): r['trade'] for r in n.state()['rows']}
    assert not on[ETH, 'ai_354'] and not on[CVX, 'ai_336'] and on[BTC, 'ai_354'] is (other != 'ai_354')


def test_a_new_version_waits_for_the_trade_of_the_one_before_it(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    engine.once()
    step(worker, engine, 2)
    engine.rules.store.remove('ai_354')
    with store.connect() as c:
        c.execute("INSERT INTO edge_bff.strategy_added(setup, trader, name, version, title, side, timeframe, hold_hours, entry, coins, figures) SELECT 'ai_355', trader, name, 2, title, side, timeframe, hold_hours, entry, coins, figures FROM edge_bff.strategy_added WHERE setup = 'ai_354'")
    engine.once()
    db(store, "UPDATE edge_bff.strategy_engine SET setups = setups || jsonb_build_object('ai_355:2', %s::bigint)", T0 - 86400)
    worker.step()
    rules.signal('ai_355', ETH, version=2)
    engine.once()
    assert [(t['setup'], t['status'], t['skipped_for']) for t in trades(store)] == [('ai_354', 'open', None), ('ai_355', 'skipped', 'already_open')] and 'this strategy still has an open trade on this coin' in told[-1][1]['text']


def test_a_signal_the_engine_cannot_follow_gives_its_place_back(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    engine.once()
    real = rules.handler
    engine.rules.transport = httpx.MockTransport(lambda q: httpx.Response(200, json={**json.loads(real(q).content), 'trades': [{'id': t['id'], 'error': 'its 5-minute candles are not there'} for t in json.loads(q.content)['trades']]}))
    step(worker, engine, 2)
    assert trades(store)[0]['status'] == 'entering'
    step(worker, engine, 2)
    t, = trades(store)
    assert (t['status'], t['skipped_for']) == ('skipped', 'late') and told[-1][1]['text'] == 'Paper did not buy: no price of its entry at 28 Dec 11:05 WIB could be read.' and engine.state()['totals']['open'] == 0


# ---- the check of 2026-12-31, agent 4 (ERRORS M1885 to M1887) ----

def answers(engine, rules, edit):
    """The asset-indicator-worker's answer as `edit` leaves it."""
    def handler(request):
        r = rules.handler(request)
        if request.url.path != '/v1/setups':
            return r
        got = json.loads(r.content)
        edit(got)
        return httpx.Response(200, json=got)
    engine.rules.transport = httpx.MockTransport(handler)


def statuses(store):
    return {t['setup']: (t['status'], t['skipped_for']) for t in trades(store)}


def test_figures_the_table_refuses_cost_no_other_trade_no_signal_and_no_message(engine, worker, rules, store, told):
    def under_zero(got):
        for a in got['trades']:
            if a.get('entry'):
                a['entry']['target'] = -1.0
    worker.signal('merah_a')
    engine.once()
    step(worker, engine)
    rules.signal('ai_336', CVX, 'short')
    engine.once()
    answers(engine, rules, under_zero)
    worker.step(2)
    worker.ends['merah_a'] = {'t': worker.candle, 'price': 106.0, 'why': 'target'}
    worker.signal('merah_c')
    engine.once()
    assert statuses(store) == {'merah_a': ('closed', None), 'ai_336': ('entering', None), 'merah_c': ('entering', None)}
    assert 'Merah A closed' in ' '.join(p['name'] for _, p in told)
    step(worker, engine, 3)                                     # it holds no place among the open trades for ever, and it is said
    assert statuses(store)['ai_336'] == ('skipped', 'late') and any(p['ticker'] == 'CVX' and 'Paper did not sell' in p['text'] for _, p in told)


def test_a_signal_that_is_not_whole_costs_only_itself(engine, worker, rules, store):
    rules.signal('ai_354', BTC)
    engine.once()
    worker.step()
    worker.signal('merah_a')
    rules.signals[:] = [{'ticker': BTC, 'setup': 'ai_354', 'version': 1, 't': worker.candle}]
    engine.once()
    assert statuses(store) == {'merah_a': ('entering', None), 'ai_354': ('entering', None)} and engine.reachable
    assert all(t['gone_at'] is None for t in trades(store))     # nor is the one that was stored whole taken for withdrawn


def test_the_engine_of_a_coin_another_goes_on_reading_is_told_to_have_stopped_after_edge_started_anew(engine, worker, rules, store, told):
    engine.rules.store.put(engine.rules.store.one('ai_354'), [ETH, HYPE], 'Tembus 20 hari', {})        # HYPE is read by both
    engine.once()
    new = S.Strategy(engine.settings, engine.keeper.store, transport=engine.client.transport, rules_transport=engine.rules.transport, clock=engine.clock)
    new.keeper.enqueue, new.keeper.owner = engine.keeper.enqueue, engine.keeper.owner
    worker.down = True
    told.clear()
    step(worker, new, 2)
    assert not told and not next(t for t in new.state()['tickers'] if t['ticker'] == HYPE)['stopped']
    step(worker, new, 3)
    hype = next(t for t in new.state()['tickers'] if t['ticker'] == HYPE)
    assert [p['name'] for _, p in told if p['ticker'] == 'HYPE'] == ['Strategy engine stopped'] and hype['stopped'] and hype['waits']
    worker.down = False
    step(worker, new)
    assert [p['name'] for _, p in told if p['ticker'] == 'HYPE'][-1] == 'Strategy engine runs again' and 'waits' not in next(t for t in new.state()['tickers'] if t['ticker'] == HYPE)


def test_a_strategy_taken_off_before_it_was_bought_is_not_bought_by_an_engine_that_comes_back(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    engine.once()
    rules.down = True
    step(worker, engine)
    engine.rules.store.remove('ai_354')
    worker.step()
    rules.down = False
    engine.once()
    assert statuses(store)['ai_354'] == ('skipped', 'not_watched')


def test_a_message_rolled_back_is_sent_by_the_next_exchange(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    engine.once()
    rules.errors = {}
    answers(engine, rules, lambda got: [a.pop('entry', None) for a in got['trades']])
    worker.step()
    worker.now += 60 + 300
    totals, engine.keeper.totals = engine.keeper.totals, lambda *a: (_ for _ in ()).throw(psycopg.OperationalError('gone'))
    told.clear()
    with pytest.raises(psycopg.OperationalError):
        engine.once()
    assert not engine.reachable                                 # a database that is away: the page does not say that all is well
    engine.keeper.totals = totals
    told.clear()
    engine.once()
    assert [k.endswith(':wait') for k, _ in told] == [True] and 'waited' not in told[0][1] and engine.reachable
    engine.once()
    assert len(told) == 1


def test_a_row_the_engine_cannot_read_yet_stands_with_its_last_figures(engine, rules):
    before = [(r['ticker'], r['setup'], r['score']) for r in engine.state()['rows']]
    rules.errors = {f'{ETH}|ai_354': 'it is not read right now'}
    engine.once()
    assert sorted((r['ticker'], r['setup'], r['score']) for r in engine.state()['rows']) == sorted(before)


def test_the_end_of_a_trade_is_told_with_its_moment(engine, worker, rules, store, told):
    rules.signal('ai_354', ETH)
    engine.once()
    step(worker, engine, 2)
    rules.ends['ai_354'] = {'t': worker.candle, 'price': 49.5, 'why': 'stop'}
    at = worker.candle
    worker.step(12)
    engine.once()
    assert f'at 49.50 ({S.moment(S.when(at))}), bought at' in told[-1][1]['text']


def test_the_chart_of_a_row_and_of_a_trade_are_kept_apart(engine, worker, rules, store):
    rules.signal('ai_354', ETH)
    engine.once()
    one = trades(store)[0]['trade_id']
    a, b = engine.candles('/v1/chart', ETH, 'ai_354', None), engine.candles('/v1/chart', '', 'ai_354', one)
    assert json.loads(__import__('gzip').decompress(a[0]))['trade'] is False and json.loads(__import__('gzip').decompress(b[0]))['trade'] is True
