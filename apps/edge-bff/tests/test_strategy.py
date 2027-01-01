"""EXEC-STRATEGY-ENGINE S1: the Strategy Monitor in edge-bff (app/strategy.py). The worker is a fake here (its answers' shape is held to the
real one in test_the_real_worker_and_edge_bff_agree, which starts apps/strategy-worker on made-up candles). Prices are made up."""
import asyncio
import contextlib
import copy
import dataclasses
from datetime import datetime, timedelta, timezone
import gzip
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import time

from fastapi.testclient import TestClient
import httpx
import pytest

from app import strategy as S
from app import telegram_alerts
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in

KEY, HYPE = 'w' * 40, 'CRYPTO:HYPE'
T0 = int(datetime(2026, 12, 28, 4, 0, tzinfo=timezone.utc).timestamp())        # 11:00 WIB
RISK = {'merah_a': 2, 'merah_c': 1, 'merah_d': 1, 'merah_e': 2}
SETUPS = [{'id': k, 'name': 'Merah ' + k[-1].upper(), 'version': 1, 'side': 'long', 'conditions': 4, 'overshoot': 1.75, 'max_pct': 2, 'watched': [HYPE], 'paper': {'risk_pct': v, 'max_leverage': 3},
           'backtest': {'trades': 50, 'win_rate': 52, 'avg_win': 4.03, 'avg_loss': -1.74, 'expectancy': 1.26, 'profit_factor': 2.51}} for k, v in RISK.items()]


class Worker:
    """The strategy-worker's answers, moved by hand: `now` the clock both sides read."""

    def __init__(self):
        self.now, self.candle, self.price, self.signals, self.ends, self.entries, self.calls, self.down, self.rows, self.setups, self.answer = T0, T0 - 300, 100.0, [], {}, {}, [], False, [], SETUPS, None

    def signal(self, setup, t=None, close=100.0, dist=1.0, too_far=False):
        s = {'ticker': HYPE, 'setup': setup, 'version': next(q['version'] for q in self.setups if q['id'] == setup), 'side': 'long', 't': t or self.candle, 'close': close, 'extreme': close * (1 - dist / 100), 'atr': None, 'dist_pct': dist, 'too_far': too_far,
             'facts': {'from': T0 - 9000, 'to': self.candle + 300, 'marks': [], 'segs': [], 'met': [{'name': 'Red dots 1h', 't': T0 - 3600}]}}
        self.signals.append(s)
        return s

    def handler(self, request):
        assert request.headers[S.KEY_HEADER] == KEY
        body = json.loads(request.content)
        self.calls.append((request.url.path, body))
        if self.down:
            raise httpx.ConnectError('refused')
        if request.url.path != '/v1/exchange':
            return httpx.Response(200, json={'ticker': body['ticker'], 'to': body['to'], 'setup': body.get('setup')})
        if self.answer is not None:
            return httpx.Response(200, json=self.answer)
        out = []
        for t in body['trades']:
            a = {'id': t['id']}
            if t['held'] is None and HYPE not in next((q['watched'] for q in self.setups if q['id'] == t['setup']), []):
                a['error'] = 'the setup is not watched'
            elif t['held'] is None and t['version'] != next(q['version'] for q in self.setups if q['id'] == t['setup']):
                a['error'] = 'the setup has other rules now'
            elif t['held'] is None and self.candle is not None and self.candle >= t['signal_t'] + 300:
                p = self.price
                a['entry'] = {'t': t['signal_t'] + 300, 'price': p, 'stop': p * .99, 'target': p * 1.06, 'emergency': p * .98, 'dist_pct': 1.0, 'too_far': False, 'until': t['signal_t'] + 300 + 86400, 'close_tf': '1h', **self.entries.get(t['setup'], {})}
            if t['setup'] in self.ends:
                a['end'] = self.ends[t['setup']]
            out.append(a)
        return httpx.Response(200, json={'at': self.now, 'setups': self.setups, 'rows': self.rows, 'signals': [s for s in self.signals if s['t'] >= body['since']], 'trades': out,
                                         'tickers': [{'ticker': HYPE, 'symbol': 'HYPE', 'name': 'Hyperliquid', 'pair': 'HYPEUSDT', 'venue': 'Binance', 'quote': 'USDT', 'decimals': 2, 'candle_t': self.candle, 'first_t': T0 - 40 * 86400, 'price': self.price, 'forming': None, 'live': True, 'error': None}]})

    def step(self, n=1):
        self.now += 300 * n
        self.candle += 300 * n


def watched_since(store, t):
    """The engine has watched its setups since `t` (UTC seconds)."""
    db(store, 'UPDATE edge_bff.strategy_engine SET started_at = to_timestamp(%s), setups = (SELECT jsonb_object_agg(k, %s::bigint) FROM jsonb_object_keys(setups) k)', t, t)


@pytest.fixture
def worker():
    return Worker()


@pytest.fixture
def told():
    return []


@pytest.fixture
def engine(settings, store, worker, told):
    """The strategy against the fake worker, its clock the worker's; its messages land in `told`."""
    e = S.Strategy(dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY), store, transport=httpx.MockTransport(worker.handler), clock=lambda: worker.now + 20)
    e.keeper.enqueue, e.keeper.owner = lambda c, owner, key, payload: told.append((key, payload)), lambda: 'admin'
    # the engine has watched the ticker since long before the signals of the test
    e.once()
    watched_since(store, T0 - 86400)
    return e


def restarted(e):
    """Another edge-bff on the same database, against the same worker: one that starts now."""
    n = S.Strategy(e.settings, e.keeper.store, transport=e.client.transport, clock=e.clock)
    n.keeper.enqueue, n.keeper.owner = e.keeper.enqueue, e.keeper.owner
    return n


def trades(store):
    return db(store, 'SELECT * FROM edge_bff.strategy_trades ORDER BY trade_id')


def test_a_signal_is_bought_followed_and_closed(engine, worker, store, told):
    worker.signal('merah_a')
    engine.once()
    t, = trades(store)
    assert (t['status'], t['skipped_for'], t['close'], t['setup'], t['version']) == ('entering', None, 100, 'merah_a', 1) and t['entry'] is None and told == [], 'told with what paper did'
    engine.once()
    assert len(trades(store)) == 1, 'a signal is stored once, however often it is read'
    worker.step()
    engine.once()
    t, = trades(store)
    assert (t['status'], t['entry'], round(t['stop'], 6), t['close_tf']) == ('open', 100, 99, '1h')
    # risk 2% of $1,000 over a 1% stop that is overshot 1.75 times: $1,142.86, under 3 x the balance
    assert round(t['size_usd'], 2) == 1142.86 and t['risk_usd'] == 20
    assert [p['name'] for _, p in told] == ['Merah A: buy signal'] and told[0][1]['text'] == ('Paper bought at 100.00, 28 Dec 11:00 WIB\nStop 99.00 (−1.0%), if a 1h candle closes under it\nTarget 106.00 (+6.0%)\n'
                                                                                                'Size $1,143, risk $20\nTime limit 29 Dec 11:00 WIB')
    worker.price = 103.0
    engine.once()
    s = engine.state()
    o, = s['running']
    assert round(o['result_pct'], 6) == 2.8 and round(o['result_r'], 6) == 2.8 and round(o['result_usd'], 2) == 32 and s['totals']['risk_usd'] == 20 and round(s['totals']['balance'], 2) == 1000
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 106.0, 'why': 'target'}
    worker.step()
    engine.once()
    t, = trades(store)
    assert (t['status'], t['exit'], t['ended_by']) == ('closed', 106, 'target') and round(t['result_pct'], 6) == 5.8 and round(t['result_r'], 6) == 5.8 and round(t['result_usd'], 2) == 66.29
    assert round(engine.state()['totals']['balance'], 2) == 1066.29 and round(engine.state()['totals']['closed_today'], 2) == 66.29 and engine.state()['running'] == []
    r = engine.trades.record()['merah_a']
    assert (r['trades'], r['win_rate'], round(r['expectancy'], 6), r['avg_loss'], r['profit_factor']) == (1, 100, 5.8, None, None)
    assert [p['name'] for _, p in told] == ['Merah A: buy signal', 'Merah A closed, +5.80%'] and told[1][1]['text'].startswith('Ended by take profit at 106.00, 28 Dec 11:05 WIB. Bought at 100.00, 28 Dec 11:00 WIB.\n') and '+5.80R' in told[1][1]['text']


def test_a_signal_is_one_message_with_what_paper_did(engine, worker, store, told):
    """UD1003 (the user 2026-12-28: "Pakai B dan pasang"): the words of each way a signal can end, each told once."""
    said = lambda: [(p['name'], p['text']) for _, p in told]
    # no price within a minute: the signal alone, once, by an id of its own (an edge-bff that starts then writes the same id: the outbox keeps one)
    worker.signal('merah_a')
    engine.once()
    worker.now += 30
    engine.once()
    assert told == []
    worker.now += 30
    engine.once()
    engine.once()
    assert said() == [('Merah A: buy signal', 'Buy signal at 100.00.\nMerah A: stop 99.00, 1.0% away. Paper enters when the next 5-minute candle opens.')]
    restarted(engine).once()
    assert len(told) == 2 and told[0][0] == told[1][0] and told[0][0].endswith(':wait')
    # then its price came, and its end in the same answer: the signal is told before the end
    worker.now -= 60
    worker.ends['merah_a'] = {'t': worker.candle + 600, 'price': 106.0, 'why': 'target'}
    worker.step()
    engine.once()
    engine.once()
    assert [n for n, _ in said()[2:]] == ['Merah A: buy signal', 'Merah A closed, +5.80%'] and said()[2][1].startswith('Paper bought at 100.00, 28 Dec ') and told[2][0] + ':wait' == told[0][0]
    # sold short: the stop over the price, the target under it
    del told[:], worker.ends['merah_a']
    worker.signal('merah_c')['side'] = 'short'
    worker.entries['merah_c'] = {'stop': 101.5, 'target': 94.0, 'dist_pct': 1.5}
    engine.once()
    worker.step()
    engine.once()
    assert said() == [('Merah C: sell short signal', 'Paper sold short at 100.00, 28 Dec 11:05 WIB\nStop 101.50 (+1.5%), if a 1h candle closes over it\nTarget 94.00 (−6.0%)\nSize $381, risk $10\nTime limit 29 Dec 11:05 WIB')]
    # signals only: told at once, paper does nothing later
    del told[:]
    engine.trades.save({**engine.kept['settings'], 'setups': {**engine.kept['settings']['setups'], 'merah_d': {'mode': 'signals', 'risk_pct': 1, 'max_leverage': 3}}}, 0)
    worker.signal('merah_d')
    engine.once()
    worker.step()
    engine.once()
    assert said() == [('Merah D: buy signal', 'Buy signal at 100.00.\nMerah D: stop 99.00, 1.0% away. Signal only: no paper trade.')]
    # two on one candle, both bought: the price once, then each by its name
    del told[:]
    worker.signal('merah_a')
    worker.signal('merah_e')
    engine.once()
    worker.step()
    engine.once()
    assert said() == [('Merah A, Merah E: buy signal', 'Paper bought at 100.00, 28 Dec 11:15 WIB')] and [h for h, _ in told[0][1]['parts']] == ['Merah A', 'Merah E'] and all(x.startswith('Stop 99.00') for _, x in told[0][1]['parts'])
    text = telegram_alerts.compose([{**told[0][1], 'open': {'words': 'Open Strategy Monitor', 'path': '/strategy_monitor'}}], 'https://edge.test')[0]
    assert text.startswith('<b>HYPE · Merah A, Merah E: buy signal</b>\nPaper bought at 100.00, 28 Dec 11:15 WIB\n\n<b>Merah A</b>\nStop 99.00') and '\n\n<b>Merah E</b>\nStop' in text
    # messages of signals off: nothing of a signal, its end still told
    del told[:]
    now = engine.kept
    engine.trades.save({**now['settings'], 'telegram': {'signal': False, 'closed': True, 'stopped': True}, 'max_open': 9}, now['revision'])
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 106.0, 'why': 'target'}
    worker.step(2)
    engine.once()
    worker.signal('merah_a')
    engine.once()
    worker.step()
    engine.once()
    assert {n for n, _ in said()} == {'Merah A closed, +5.80%'}


def test_the_switch_of_a_row_and_of_a_direction(engine, worker, store, told):
    """UD1005 (the user 2026-12-28: "Setuju, bangun & pasang"): off, a signal is told and stored and opens no trade; what is open goes on; on again, the next one is taken."""
    PUMP = 'CRYPTO:PUMP'
    last = lambda: (trades(store)[-1]['setup'], trades(store)[-1]['status'], trades(store)[-1]['skipped_for'])
    row = lambda setup: next(r['trade'] for r in engine.state()['rows'] if r['setup'] == setup)
    worker.rows = [{'ticker': HYPE, 'setup': k, 'side': 'long', 'signal': False, 'plan': None} for k in RISK]
    worker.signal('merah_a')
    engine.once()
    worker.step()
    engine.once()
    got = engine.trades.switch(HYPE, 'merah_a', False, engine.got['setups'])
    engine.once()
    # one ticker: the row's switch is the setup's mode, as the settings window shows it; the open trade stays
    assert got['settings']['setups']['merah_a'] == {'mode': 'signals', 'risk_pct': 2, 'max_leverage': 3} and got['settings']['off'] == [] and not row('merah_a') and row('merah_c')
    assert trades(store)[0]['status'] == 'open'
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 106.0, 'why': 'target'}
    worker.step()
    engine.once()
    worker.ends = {}
    del told[:]
    worker.signal('merah_a')
    engine.once()
    worker.step()
    engine.once()
    assert last() == ('merah_a', 'skipped', 'signals_only') and [p['text'] for _, p in told] == ['Buy signal at 100.00.\nMerah A: stop 99.00, 1.0% away. Signal only: no paper trade.']
    engine.trades.switch(HYPE, 'merah_a', True, engine.got['setups'])
    worker.step()
    engine.once()
    assert len(trades(store)) == 2 and row('merah_a'), 'the signal that was left out is not bought later'
    worker.signal('merah_a')
    engine.once()
    assert last() == ('merah_a', 'entering', None)
    # a direction: long closed, short open; the rows keep their own switches
    a = engine.trades.pause(True, engine.kept['settings'], 'long')
    worker.signal('merah_c')
    worker.signal('merah_d')['side'] = 'short'
    engine.once()
    assert a['paused'] is False and engine.state()['sides'] == {'long': False, 'short': True} and row('merah_c')
    assert {t['setup']: t['skipped_for'] for t in trades(store)[-2:]} == {'merah_c': 'paused', 'merah_d': None}
    # both closed is the pause of before; one opened again leaves the other closed; the settings window keeps both switches
    a = engine.trades.pause(True, engine.kept['settings'], 'short')
    assert a['paused'] is True and S.sides_of(a['settings'], True) == {'long': False, 'short': False}
    a = engine.trades.pause(False, engine.kept['settings'], 'short')
    assert (a['paused'], S.sides_of(a['settings'], a['paused'])) == (False, {'long': False, 'short': True})
    kept, rev = engine.trades.save(S.checked_settings(copy.deepcopy(engine.kept['settings']), SETUPS), a['revision'])
    assert kept['sides'] == {'long': False, 'short': True} and rev == a['revision'] + 1
    with pytest.raises(S.LayoutError):
        engine.trades.save(kept, a['revision'])
    assert S.sides_of({}, True) == {'long': False, 'short': False} and S.sides_of({}, False) == {'long': True, 'short': True}, 'settings stored before the switches'
    # a setup on two tickers: one row turns alone, and the mode follows only when both are off
    two = [{**q, 'watched': [HYPE, PUMP]} for q in SETUPS]
    s = S.settings_with_defaults(None, two)
    s = S.switched(s, HYPE, 'merah_a', False, [HYPE, PUMP])
    assert s['off'] == [HYPE + '|merah_a'] and s['setups']['merah_a']['mode'] == 'paper' and not S.trades_row(s, HYPE, 'merah_a') and S.trades_row(s, PUMP, 'merah_a')
    s = S.switched(s, PUMP, 'merah_a', False, [HYPE, PUMP])
    assert s['off'] == [] and s['setups']['merah_a']['mode'] == 'signals'
    s = S.switched(s, PUMP, 'merah_a', True, [HYPE, PUMP])
    assert s['off'] == [HYPE + '|merah_a'] and S.trades_row(s, PUMP, 'merah_a') and not S.trades_row(s, HYPE, 'merah_a')
    assert S.tidy({**s, 'setups': {**s['setups'], 'merah_a': {**s['setups']['merah_a'], 'mode': 'signals'}}})['off'] == [], 'set to signals in the window: every row is off, none by name'


def test_the_words_of_a_trade():
    e = lambda d: {'price': 74.3, 'stop': 72.64, 'dist_pct': d}
    assert S.too_far_words({'side': 'long'}, e(2.2342), 2, 2) == 'Paper did not buy at 74.30: the stop at 72.64 is 2.2% away, over the 2% limit.'
    assert '2.004% away, over the 2% limit' in S.too_far_words({'side': 'long'}, e(2.0041), 2, 2) and 'did not sell short' in S.too_far_words({'side': 'short'}, e(3), 2.5, 2)
    assert S.too_far_words({'side': 'long'}, e(2.2342), None, 2).endswith('is 2.2% away, over the limit.'), 'an engine before UD1003 names no limit'
    assert [S.dollars(v) for v in (697.5, 20, 19.996, 7.4, 1142.86)] == ['$698', '$20', '$20', '$7.40', '$1,143']
    assert set(S.SKIP_WORDS) == {*S.AT_SIGNAL, *S.AT_ENTRY, 'late', 'stop_too_far'} and S.skip_words('paused', 'short') == 'Paper did not sell short: new trades are paused.'


def test_the_size_never_passes_the_leverage(engine, worker, store):
    engine.trades.save({**S.settings_with_defaults(None, SETUPS), 'setups': {k: {'mode': 'paper', 'risk_pct': 10, 'max_leverage': 2} for k in RISK}}, 0)
    worker.signal('merah_a')
    engine.once()
    worker.step()
    engine.once()
    t, = trades(store)
    # 2x the balance over a 1% stop overshot 1.75 times loses $35, not the 10% that the size could not carry (P5)
    assert (t['size_usd'], round(t['risk_usd'], 6), t['leverage']) == (2000, 35, 2) and round(engine.state()['totals']['risk_usd'], 6) == 35
    engine.trades.save({**engine.kept['settings'], 'balance': 5000}, engine.kept['revision'])
    engine.once()
    assert engine.state()['running'][0]['leverage'] == 2, 'the leverage of a trade is the one it was entered with (P9)'


def test_a_stop_farther_than_allowed_at_the_price_it_buys(engine, worker, store, told):
    worker.signal('merah_a', dist=1.99)
    engine.once()
    worker.entries['merah_a'] = {'dist_pct': 2.03, 'too_far': True}
    worker.step()
    engine.once()
    t, = trades(store)
    assert (t['status'], t['skipped_for'], t['dist_pct'], t['entry']) == ('skipped', 'stop_too_far', 2.03, None)
    (_, m), = told                       # one message, and a stop just over the limit is not written as the limit
    assert (m['name'], m['text']) == ('Merah A: buy signal', 'Paper did not buy at 100.00: the stop at 99.00 is 2.03% away, over the 2% limit.')


def test_a_setup_taken_off_or_raised_to_a_new_version(engine, worker, store, told):
    worker.signal('merah_a')
    worker.signal('merah_c')
    engine.once()
    worker.step()
    engine.once()
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 106.0, 'why': 'target'}
    engine.once()
    # A rises to version 2 and gives the same candle again; it, and a setup added now, start now (P2)
    worker.setups = [{**q, 'version': 2} if q['id'] == 'merah_a' else q for q in SETUPS] + [{**SETUPS[0], 'id': 'beli_2', 'name': 'Beli 2'}]
    first = worker.signals[0]['t']
    worker.signals = [{**worker.signals[0], 'version': 2}, worker.signals[1]]
    worker.signal('beli_2', t=first)
    engine.once()
    assert [(t['setup'], t['version'], t['status']) for t in trades(store)] == [('merah_a', 1, 'closed'), ('merah_c', 1, 'open')]
    worker.step()
    worker.signal('merah_a')
    engine.once()
    assert (trades(store)[-1]['version'], trades(store)[-1]['status']) == (2, 'entering')
    # its rules changed between the signal and its entry: the new rules do not price the old signal (B6)
    worker.setups = [{**q, 'version': 3} if q['id'] == 'merah_a' else q for q in worker.setups]
    worker.signals = []
    worker.step()
    engine.once()
    assert (trades(store)[-1]['status'], trades(store)[-1]['skipped_for']) == ('skipped', 'not_watched')
    assert told[-1][1]['text'] == 'Paper did not buy: the setup was changed or taken off before the next candle.', 'a signal is never left without its message'
    worker.step()
    worker.signal('merah_a')
    engine.once()
    assert (trades(store)[-1]['version'], trades(store)[-1]['status']) == (3, 'entering')
    # taken off between the signal and its entry: nothing will ever buy it (P4)
    worker.setups = [q for q in worker.setups if q['id'] != 'merah_a']
    worker.signals = []
    worker.step()
    engine.once()
    t = trades(store)[-1]
    assert (t['status'], t['skipped_for']) == ('skipped', 'not_watched') and engine.state()['totals']['open'] == 1
    # its trades keep a chart: the engine is asked for the candles without the setup's panes (B7)
    engine.candles('/v1/chart', None, '', t['trade_id'])
    assert worker.calls[-1][1] == {'ticker': HYPE, 'to': None, 'setup': 'merah_a', 'trade': True}


def test_why_paper_does_not_buy(engine, worker, store, told):
    def reasons():
        return {t['setup'] + str(int((t['signal_at'].timestamp() - T0) // 300)): t['skipped_for'] for t in trades(store)}
    now = engine.state()
    engine.trades.save({**now['settings'], 'max_open': 3}, now['revision'])
    # the stop is too far: stored, and told at once (the user 2026-12-31: every reason is kept and told; ERRORS M1898)
    worker.signal('merah_a', dist=2.4, too_far=True)
    engine.once()
    assert reasons() == {'merah_a-1': 'stop_too_far'} and [p['text'] for _, p in told] == ['Buy signal at 100.00.\nMerah A: stop 97.60, 2.4% away. Paper did not buy: that is farther than this setup allows.']
    told.clear()
    # A, C, D and E on one candle: three are bought, the fourth is one too many; one message for all four
    worker.step()
    for k in RISK:
        worker.signal(k)
    engine.once()
    assert [reasons()[k + '0'] for k in RISK] == [None, None, None, 'max_open'] and told == []
    worker.entries['merah_d'] = {'target': None}
    engine.once()
    worker.now += 5
    worker.candle += 300                 # the next candle opened
    engine.once()
    (_, m), = told
    assert (m['name'], m['text'], [h for h, _ in m['parts']]) == ('Merah A, Merah C, Merah D, Merah E: buy signal', 'Buy signal at 100.00', ['Merah A', 'Merah C', 'Merah D', 'Merah E'])
    parts = dict(m['parts'])
    assert parts['Merah A'].startswith('Paper bought at 100.00, 28 Dec 11:05 WIB\nStop 99.00') and '\nNo target\n' in parts['Merah D'] and parts['Merah E'] == 'Paper did not buy: the most open trades is reached.'
    worker.candle -= 300
    worker.now -= 5
    # the same setup again while its trade runs
    worker.step(3)
    worker.signal('merah_a')
    engine.once()
    assert reasons()['merah_a3'] == 'already_open' or reasons()['merah_a4'] == 'already_open'
    # the day's loss: every running trade closes far down
    for k in ('merah_a', 'merah_c', 'merah_d'):
        worker.ends[k] = {'t': worker.candle + 300, 'price': 97.0, 'why': 'emergency'}
    worker.step()
    engine.once()
    assert engine.state()['totals']['closed_today'] < -50
    worker.ends = {}
    worker.step()
    worker.signal('merah_e')
    engine.once()
    assert trades(store)[-1]['skipped_for'] == 'day_loss'
    # tomorrow (WIB) it buys again, unless paused, or set to signals only
    worker.step(12 * 24)
    engine.trades.pause(True, engine.kept['settings'])
    worker.signal('merah_c')
    engine.once()
    assert trades(store)[-1]['skipped_for'] == 'paused'
    rev = engine.trades.pause(False, engine.kept['settings'])['revision']
    set_ = copy.deepcopy(engine.kept['settings'])
    set_['setups']['merah_d']['mode'] = 'signals'
    engine.trades.save(set_, rev)
    worker.step()
    worker.signal('merah_d')
    worker.signal('merah_c')
    engine.once()
    assert {t['setup']: t['skipped_for'] for t in trades(store)[-2:]} == {'merah_c': None, 'merah_d': 'signals_only'}


def test_the_page_is_told_what_paper_did_with_the_signal(engine, worker, store):
    """H1: the row that signals carries paper's decision, so the page does not say "buys" of a signal it did not take."""
    worker.rows = [{'ticker': HYPE, 'setup': k, 'signal': k != 'merah_e', 'plan': None} for k in RISK]
    engine.trades.save({**engine.kept['settings'], 'setups': {**engine.kept['settings']['setups'], 'merah_c': {'mode': 'signals', 'risk_pct': 1, 'max_leverage': 3}}}, 0)
    for k in ('merah_a', 'merah_c'):
        worker.signal(k)
    engine.once()
    rows = {r['setup']: r for r in engine.state()['rows']}
    assert rows['merah_a']['skipped_for'] is None and rows['merah_c']['skipped_for'] == 'signals_only'
    assert 'skipped_for' not in rows['merah_d'] and 'skipped_for' not in rows['merah_e'], 'not written yet, and no signal'


def test_a_signal_seen_late_or_from_before_the_start_is_not_bought(engine, worker, store, told):
    worker.signal('merah_a', t=T0 - 2 * 86400)                              # before the engine watched: not a signal of this engine
    engine.once()
    assert trades(store) == []
    worker.signal('merah_c')
    worker.step(4)                                                          # edge-bff was away for 20 minutes
    engine.once()
    t, = trades(store)
    # that nothing was read meanwhile is told too, for nobody else could (ERRORS M1921)
    assert told.pop(0)[1] == {'ticker': 'EDGE', 'name': 'Strategy Monitor was away', 'text': 'EDGE read no candle from 28 Dec 11:00 WIB to 28 Dec 11:20 WIB. Signals of that time are not bought; the stops and targets of open paper trades are caught up now.', 'open': {'words': 'Open Strategy Monitor', 'path': '/strategy_monitor'}}
    assert (t['status'], t['skipped_for']) == ('skipped', 'late') and [p['text'].split('away. ')[1] for _, p in told] == ['Paper did not buy: the signal was read more than 10 minutes after its candle closed.']
    engine.once()
    assert len(told) == 1


def test_a_signal_the_candles_no_longer_give_stands_and_is_marked(engine, worker, store):
    worker.signal('merah_a')
    engine.once()
    worker.step()
    engine.once()
    worker.signals = []                                                     # TradingView corrected a candle
    engine.once()
    t, = trades(store)
    assert t['status'] == 'open' and t['gone_at'] is not None
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 98.9, 'why': 'stop'}
    engine.once()
    assert trades(store)[0]['status'] == 'closed', 'its trade is followed from its own prices'
    worker.signal('merah_a', t=int(trades(store)[0]['signal_at'].timestamp()))
    engine.once()
    assert trades(store)[0]['gone_at'] is None and len(trades(store)) == 1


def test_a_silent_or_stopped_engine_is_told_once(engine, worker, store, told):
    worker.now += 1300
    engine.once()
    engine.once()
    assert [p['name'] for _, p in told] == ['Strategy engine stopped'] and engine.state()['tickers'][0]['stopped'] is True
    worker.candle = worker.now - 300
    engine.once()
    assert [p['name'] for _, p in told][-1] == 'Strategy engine runs again' and len(told) == 2
    # the worker itself gone: its last candle ages
    worker.down = True
    engine.once()
    assert engine.state()['reachable'] is False and engine.state()['tickers'][0]['stopped'] is False and len(told) == 2
    worker.now += 1300
    engine.once()
    engine.once()
    assert len(told) == 3 and engine.state()['tickers'][0]['stopped'] is True
    worker.down = False
    worker.candle = worker.now - 300
    engine.once()
    assert engine.state()['reachable'] is True and len(told) == 4


def test_the_stop_is_told_by_an_edge_bff_that_started_after_it(engine, worker, store, told):
    """P1: what is known of the candles is the database's, not the memory of the process that read them."""
    worker.down = True
    e = restarted(engine)
    e.once()
    assert told == []
    worker.now += 1300
    e.once()
    restarted(engine).once()
    assert [p['name'] for _, p in told] == ['Strategy engine stopped'] and told[0][1]['ticker'] == 'HYPE'
    # the worker is back but reads no candle: still stopped, told once
    worker.down, worker.candle = False, None
    e.once()
    assert len(told) == 1 and e.state()['tickers'][0]['stopped'] is True
    worker.candle = worker.now - 300
    e.once()
    assert [p['name'] for _, p in told][-1] == 'Strategy engine runs again' and len(told) == 2
    # a worker that never read its files since it started: the last candle read before counts
    worker.candle = None
    worker.now += 1300
    restarted(engine).once()
    assert [p['name'] for _, p in told][-1] == 'Strategy engine stopped' and len(told) == 3
    # no longer watched: nothing more to tell of it
    worker.answer = {'at': worker.now, 'setups': [], 'rows': [], 'signals': [], 'trades': [], 'tickers': []}
    e.once()
    worker.answer, worker.down = None, True
    worker.now += 86400
    restarted(engine).once()
    assert len(told) == 3 and db(store, 'SELECT setups FROM edge_bff.strategy_engine')[0]['setups'] == {}


def test_an_answer_that_cannot_be_read_is_no_answer(engine, worker, store, told):
    """P7: nothing of it is written, and the engine's stop is told all the same."""
    for answer in ({'ok': True}, [], {'setups': SETUPS, 'tickers': [{'ticker': HYPE}], 'signals': [], 'trades': [], 'rows': []}):
        worker.answer = answer
        engine.once()
        assert engine.state()['reachable'] is False
    worker.now += 1300
    engine.once()
    assert [p['name'] for _, p in told] == ['Strategy engine stopped']


def test_the_day_moves_on_while_the_worker_is_silent(engine, worker, store):
    """P6: the loss of yesterday is not today's."""
    worker.signal('merah_a')
    engine.once()
    worker.step()
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 97.0, 'why': 'emergency'}
    engine.once()
    assert engine.state()['totals']['closed_today'] < 0
    worker.down = True
    worker.now += 86400
    engine.once()
    assert engine.state()['totals']['closed_today'] == 0


def test_after_a_stop_of_days_every_signal_of_it_is_listed(engine, worker, store):
    engine.once()
    worker.signal('merah_a', t=worker.candle + 600)
    worker.step(5 * 288)
    engine.once()
    t, = trades(store)
    assert (t['status'], t['skipped_for']) == ('skipped', 'late')
    engine.once()
    assert worker.calls[-1][1]['since'] == worker.now + 20 - S.LOOK_BACK_SECONDS


def test_two_edge_bff_write_a_signal_and_its_end_once(engine, worker, store, settings, told):
    other = S.Strategy(engine.settings, store, transport=httpx.MockTransport(worker.handler), clock=engine.clock)
    other.keeper.enqueue, other.keeper.owner = engine.keeper.enqueue, engine.keeper.owner
    worker.signal('merah_a')
    for e in (engine, other, engine):
        e.once()
    worker.step()
    for e in (other, engine):
        e.once()
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 98, 'why': 'emergency'}
    for e in (other, engine):
        e.once()
    assert len(trades(store)) == 1 and trades(store)[0]['status'] == 'closed' and len({k for k, _ in told}) == len(told) == 2
    # while one holds the lock the other writes nothing and keeps its last answer
    with store.connect() as c:
        c.execute("SELECT pg_advisory_xact_lock(hashtext('edge_bff.strategy'))")
        assert engine.keeper.keep(engine.got, T0) is None


def test_the_routes(settings, store, worker):
    beta = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        e = c.app.state.strategy
        e.client.transport, e.clock = httpx.MockTransport(worker.handler), lambda: worker.now + 20
        e.keeper.clock = e.clock
        e.got = e.kept = None
        h = login(c)
        r = c.get(S.BASE + '/state')
        assert r.status_code == 503 and r.json()['error']['code'] == 'STRATEGY_NOT_READY' and r.headers['retry-after'] == '3'
        worker.rows = [{'ticker': HYPE, 'setup': 'merah_a', 'score': 55, 'plan': {'price': 100, 'stop': 99, 'dist_pct': 1, 'target': None, 'emergency': 98, 'too_far': False}},
                       {'ticker': HYPE, 'setup': 'merah_c', 'score': 20, 'plan': {'price': 100, 'stop': 97, 'dist_pct': 3, 'target': None, 'emergency': 94, 'too_far': True}}]
        e.once()
        r = c.get(S.BASE + '/state')
        s = r.json()
        assert r.status_code == 200 and round(s['rows'][0]['plan']['size_usd'], 2) == 1142.86 and 'size_usd' not in s['rows'][1]['plan'] and s['revision'] == 0
        assert s['settings'] == {'balance': 1000, 'max_open': 6, 'day_loss_pct': 5, 'telegram': {'signal': True, 'closed': True, 'stopped': True}, 'sides': {'long': True, 'short': True}, 'off': [],
                                 'setups': {k: {'mode': 'paper', 'risk_pct': v, 'max_leverage': 3} for k, v in RISK.items()}} and [q['trade'] for q in s['rows']] == [True] * len(s['rows'])
        assert c.get(S.BASE + '/state', headers={'if-none-match': r.headers['etag']}).status_code == 304
        assert c.get(S.BASE + '/trades').json() == {'trades': [], 'record': {}}
        # the candles: asked of the worker once per candle
        n = len(worker.calls)
        for _ in range(2):
            assert c.get(S.BASE + f'/bars?ticker={HYPE}').json() == {'ticker': HYPE, 'to': None, 'setup': None}
        assert c.get(S.BASE + f'/chart?ticker={HYPE}&setup=merah_a').json()['setup'] == 'merah_a' and len(worker.calls) == n + 2
        for q in ('/bars?ticker=CRYPTO:NONE', f'/chart?ticker={HYPE}&setup=gone', f'/chart?ticker={HYPE}', '/bars?trade=99'):
            assert c.get(S.BASE + q).status_code == 404, q
        # the settings: CSRF, each wrong figure named, a second tab's old revision refused
        new = {**s['settings'], 'balance': 2500}
        assert c.put(S.BASE + '/settings', headers=ORIGIN, json={'settings': new, 'revision': 0}).status_code == 403
        for field, change in (('balance', {'balance': 5}), ('max_open', {'max_open': 2.5}), ('day_loss_pct', {'day_loss_pct': True}), ('telegram.closed', {'telegram': {'signal': True}}),
                              ('setups.merah_a.mode', {'setups': {**new['setups'], 'merah_a': {**new['setups']['merah_a'], 'mode': 'live'}}}), ('setups.merah_e.risk_pct', {'setups': {**new['setups'], 'merah_e': {**new['setups']['merah_e'], 'risk_pct': 11}}})):
            r = c.put(S.BASE + '/settings', headers=h, json={'settings': {**new, **change}, 'revision': 0})
            assert (r.status_code, r.json()['error']['field']) == (422, field) and r.json()['error']['message'], field
        assert c.put(S.BASE + '/settings', headers=h, json={'settings': new, 'revision': 0}).json()['revision'] == 1
        assert c.get(S.BASE + '/state').json()['settings']['balance'] == 2500, 'shown at once, before the next exchange'
        assert c.put(S.BASE + '/settings', headers=h, json={'settings': new, 'revision': 0}).status_code == 409
        assert c.post(S.BASE + '/pause', headers=ORIGIN, json={'paused': True}).status_code == 403 and c.post(S.BASE + '/pause', headers=h, json={'paused': 1}).status_code == 422
        r = c.post(S.BASE + '/pause', headers=h, json={'paused': True}).json()
        assert (r['paused'], r['sides'], r['revision']) == (True, {'long': False, 'short': False}, 2)
        r = c.post(S.BASE + '/pause', headers=h, json={'paused': False, 'side': 'short'}).json()
        assert (r['paused'], r['sides'], r['revision']) == (False, {'long': False, 'short': True}, 3) and c.get(S.BASE + '/state').json()['sides'] == r['sides'], 'shown at once'
        assert c.post(S.BASE + '/pause', headers=h, json={'paused': True, 'side': 'up'}).status_code == 422
        off = {'ticker': HYPE, 'setup': 'merah_d', 'on': False}
        assert c.post(S.BASE + '/trade', headers=ORIGIN, json=off).status_code == 403
        r = c.post(S.BASE + '/trade', headers=h, json=off).json()
        assert r['settings']['setups']['merah_d']['mode'] == 'signals' and r['sides'] == {'long': False, 'short': True} and c.get(S.BASE + '/state').json()['revision'] == r['revision'] == 4
        assert [c.post(S.BASE + '/trade', headers=h, json={**off, **x}).status_code for x in ({'on': 1}, {'setup': 'moon'}, {'ticker': 'CRYPTO:BTC'}, {'setup': None}, {'ticker': [1]})] == [422, 404, 404, 422, 422]
        assert c.post(S.BASE + '/trade', headers=h, json={**off, 'on': True}).json()['settings']['setups']['merah_d']['mode'] == 'paper'
        e.now_with(paused=True, revision=3)
        assert c.get(S.BASE + '/state').json()['paused'] is False, 'an older save that comes back later is not shown'
        e.once()
        s = c.get(S.BASE + '/state').json()
        assert (s['paused'], s['sides'], s['revision']) == (False, {'long': False, 'short': True}, 5), 'read back from the database, not from memory'


def test_an_old_trade_asks_for_its_own_days(engine, worker, store):
    worker.signal('merah_a')
    engine.once()
    worker.step()
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 98, 'why': 'emergency'}
    engine.once()
    t, = trades(store)
    engine.candles('/v1/chart', '', 'merah_a', t['trade_id'])
    assert worker.calls[-1][1]['to'] is None
    worker.step(25 * 288)
    engine.once()
    engine.candles('/v1/bars', '', None, t['trade_id'])
    assert worker.calls[-1] == ('/v1/bars', {'ticker': HYPE, 'to': int(t['ended_at'].timestamp()) + 86400})


def test_the_tab_is_lab_and_held_by_no_plan(settings, store):
    routes = (('GET', '/state', None), ('GET', '/trades', None), ('GET', '/bars', None), ('GET', '/chart', None), ('PUT', '/settings', {}), ('POST', '/pause', {}), ('POST', '/trade', {}),
              ('GET', '/added/offer', None), ('GET', '/added/count', None), ('POST', '/added', {}), ('DELETE', '/added', None))
    ask = lambda c, h: {path: c.request(m, S.BASE + path, headers=h, json=b).status_code for m, path, b in routes}
    on = dict(strategy_worker_url='http://worker', strategy_worker_key=KEY)
    with TestClient(create_app(dataclasses.replace(live_of(settings), **on), store, FakeOrc())) as c:
        make_user(store, 'adms', 'adm-password', role='admin')
        h = sign_in(c, 'adms', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        assert set(ask(c, h).values()) == {404} and c.get('/strategy_monitor-app/').status_code == 404 and c.app.state.strategy.start_loop() is None, 'one engine: the live site neither shows nor runs it'
    beta = dataclasses.replace(settings, multiuser=True, code_secret='c' * 40, mfa_key='m' * 40, **on)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        u = make_user(store, 'payers', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        assert set(ask(c, sign_in(c, 'payers', 'payer-password')).values()) <= {403, 404}


def test_the_telegram_words():
    one = {'ticker': 'HYPE', 'name': 'Merah A, Merah C: buy signal', 'text': 'Buy signal at 74.13.\nMerah A: stop <b>72.64</b>', 'open': {'words': 'Open Strategy Monitor', 'path': '/strategy_monitor'}}
    text, words, link = telegram_alerts.compose([one], 'https://edge.test')
    assert text == '<b>HYPE · Merah A, Merah C: buy signal</b>\nBuy signal at 74.13.\nMerah A: stop &lt;b&gt;72.64&lt;/b&gt;' and (words, link) == ('Open Strategy Monitor', 'https://edge.test/strategy_monitor')
    text, words, link = telegram_alerts.compose([one, {**one, 'name': 'Merah D closed, −1.20%', 'text': 'Paper result −1.20R'}], 'https://edge.test')
    assert text.startswith('<b>2 messages</b>') and 'Paper result −1.20R' in text and link.endswith('/strategy_monitor')
    alert = {'ticker': 'BBCA', 'name': 'RSI', 'text': 'x', 'values': {'close': 100}}
    assert telegram_alerts.compose([one, alert], 'https://edge.test')[1:] == ('Open Alerts', 'https://edge.test/alerts')
    assert telegram_alerts.compose([alert], 'https://edge.test')[1:] == ('Open chart', 'https://edge.test/terminal?s=BBCA'), 'an alert\'s message is as it was'


def test_the_messages_reach_the_outbox(settings, store, worker):
    """The keeper writes through the alert bot's own outbox, to the configured owner's linked chat."""
    from test_principal import make_user as made
    token = '123456:' + 'a' * 40
    beta = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, telegram_alert_bot_token=token)
    tg = telegram_alerts.TelegramAlerts(beta, store)
    u = made(store, 'strat', 'strat-password', role='admin')
    owner = db(store, 'SELECT owner_key FROM edge_bff.users WHERE user_id = %s', u['user_id'])[0]['owner_key']
    e = S.Strategy(beta, store, tg, lambda: owner, transport=httpx.MockTransport(worker.handler), clock=lambda: worker.now + 20)
    e.once()
    watched_since(store, T0 - 86400)
    db(store, 'INSERT INTO edge_bff.telegram_links(owner_key, bot, chat_id) VALUES (%s, %s, 77)', owner, tg.bot)
    worker.signal('merah_a')
    e.once()
    worker.step()
    e.once()
    row, = db(store, "SELECT payload, status FROM edge_bff.telegram_outbox WHERE firing_id LIKE 'strategy:%%'")
    assert row['status'] == 'pending' and row['payload']['open']['path'] == '/strategy_monitor' and 'id' not in row['payload']


def test_the_signals_have_a_bot_of_their_own(settings, store, worker, caplog):
    """UD970: linked from the page, its own webhook and words, the messages in its own chat; the alert bot's chat and defaults untouched."""
    from test_telegram_alerts import Bot
    alert, own = '7000000001:' + 'x' * 35, '8000000002:' + 'y' * 35
    beta = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, telegram_alert_bot_token=alert, telegram_strategy_bot_token=own)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        e, bot = c.app.state.strategy, Bot()
        tg = e.telegram
        assert tg.purpose is telegram_alerts.SIGNALS and tg.bot == '8000000002' and c.app.state.alerts.telegram.bot == '7000000001'
        tg.transport, tg.username = httpx.MockTransport(bot), 'edge_signals_test_bot'
        e.client.transport, e.clock = httpx.MockTransport(worker.handler), lambda: worker.now + 20
        e.keeper.clock, e.got, e.kept = e.clock, None, None
        h = login(c)
        owner = e.keeper.owner()
        db(store, "INSERT INTO edge_bff.alert_settings(owner_key, settings) VALUES (%s, '{\"notify\": {\"telegram\": false}}')", owner)
        e.once()
        watched_since(store, T0 - 86400)
        said = lambda: c.get(S.BASE + '/state').json()['telegram']
        assert said() == 'none' and c.get(S.BASE + '/telegram').json() == {'available': True, 'link': None, 'bot': '@edge_signals_test_bot'}
        # a signal nobody gets is said, never lost in silence
        worker.signal('merah_a')
        with caplog.at_level('WARNING', 'edge_bff.strategy'):
            e.once()
            worker.step()
            e.once()
        assert 'strategy_message_not_sent' in caplog.text and 'telegram_not_linked' in caplog.text and not db(store, 'SELECT 1 FROM edge_bff.telegram_outbox')
        assert c.post(S.BASE + '/telegram/test', headers=h).json()['error']['code'] == 'TELEGRAM_NOT_LINKED'
        for call in (lambda x: c.post(S.BASE + '/telegram/link', headers=x), lambda x: c.post(S.BASE + '/telegram/test', headers=x), lambda x: c.delete(S.BASE + '/telegram', headers=x)):
            assert call(ORIGIN).status_code == 403, 'a write needs the CSRF header'
        # linked: Start in the signals' chat, by the signals' webhook only
        code = c.post(S.BASE + '/telegram/link', headers=h).json()['url'].split('t.me/edge_signals_test_bot?start=')[1]

        def update(text, path=telegram_alerts.SIGNALS.hook, token=own, chat=77):
            who = {'id': chat, 'type': 'private', 'first_name': 'Daniel', 'username': 'danielm'}
            return c.post(path, headers={'X-Telegram-Bot-Api-Secret-Token': telegram_alerts.webhook_secret(token)}, json={'message': {'chat': who, 'from': who, 'text': text}})
        assert update('/start ' + code, token=alert).status_code == 401 and update('/start ' + code, path=telegram_alerts.HOOK_PATH).status_code == 401
        assert 'expired' in update('/start ' + code, path=telegram_alerts.HOOK_PATH, token=alert).json()['text'], 'a code of this bot is nothing to the other'
        assert update('hello', chat=88).json()['text'] == telegram_alerts.NOT_LINKED, 'a stranger is told nothing of the page'
        assert 'Strategy signals for' in update('/start ' + code).json()['text'] and update('hello').json()['text'] == telegram_alerts.SIGNALS.one_way
        got = c.get(S.BASE + '/telegram').json()
        assert (got['link']['status'], got['link']['username'], 'chat_id' in got['link']) == ('linked', 'danielm', False) and said() == 'linked'
        assert c.get('/api/v1/alerts/telegram').json() == {'available': True, 'link': None}, 'the alert bot has its own link'
        assert db(store, 'SELECT settings FROM edge_bff.alert_settings WHERE owner_key = %s', owner)[0]['settings'] == {'notify': {'telegram': False}}
        # the messages go to it, a test too
        e.once()
        worker.step()
        worker.signal('merah_c')
        e.once()
        worker.step()
        e.once()
        row, = db(store, 'SELECT bot, payload FROM edge_bff.telegram_outbox')
        assert row['bot'] == '8000000002' and 'Merah C' in row['payload']['name']
        assert c.post(S.BASE + '/telegram/test', headers=h).json() == {'sent': True}
        assert bot.sent[-1]['chat_id'] == 77 and 'Your strategy signals arrive here.' in bot.sent[-1]['text'] and c.post(S.BASE + '/telegram/test', headers=h).status_code == 429
        # Telegram takes nothing for a while: a signal is tried until it is an hour old, not four times, and the page says what never came (ERRORS M1902)
        for i in range(6):
            db(store, "UPDATE edge_bff.telegram_outbox SET next_at = now() - interval '1 second' RETURNING outbox_id")
            bot.answers = [(502, 'Bad Gateway')]
            asyncio.run(tg.step())
        row, = db(store, 'SELECT status, attempts FROM edge_bff.telegram_outbox')
        assert (row['status'], row['attempts']) == ('pending', 6)
        e.once()
        assert e.state()['telegram_missed'] == 0
        db(store, "UPDATE edge_bff.telegram_outbox SET expires_at = now() - interval '1 second' RETURNING outbox_id")
        bot.answers = []
        asyncio.run(tg.step())
        e.once()
        assert db(store, 'SELECT status FROM edge_bff.telegram_outbox')[0]['status'] == 'expired' and e.state()['telegram_missed'] == 1
        # blocked in Telegram, then disconnected: the page says each
        tg.tested.clear()
        bot.answers = [(403, 'Forbidden: bot was blocked by the user')]
        r = c.post(S.BASE + '/telegram/test', headers=h)
        assert r.json()['error']['code'] == 'TELEGRAM_BLOCKED' and '@edge_signals_test_bot is blocked' in r.json()['error']['message']
        e.once()
        assert said() == 'blocked'
        assert c.delete(S.BASE + '/telegram', headers=h).json()['link'] is None and said() == 'none'


def test_without_a_bot_of_their_own_the_signals_go_by_the_alert_bot(settings, store):
    on = dict(strategy_worker_url='http://worker', strategy_worker_key=KEY)
    alert, own = '7000000001:' + 'x' * 35, '8000000002:' + 'y' * 35
    app = create_app(dataclasses.replace(settings, **on, telegram_alert_bot_token=alert), store, FakeOrc())
    assert app.state.strategy.telegram is app.state.alerts.telegram
    with TestClient(create_app(dataclasses.replace(settings, **on), store, FakeOrc())) as c:
        h = login(c)
        assert c.get(S.BASE + '/telegram').json() == {'available': False, 'link': None, 'bot': None}
        assert c.post(S.BASE + '/telegram/link', headers=h).json()['error']['code'] == 'TELEGRAM_OFF'
        assert c.post(telegram_alerts.SIGNALS.hook, headers={'X-Telegram-Bot-Api-Secret-Token': ''}, json={}).status_code == 401
    dataclasses.replace(settings, telegram_alert_bot_token=alert, telegram_strategy_bot_token=own).validate()
    for bad in ('nope', own + ' ', alert, '7000000001:' + 'z' * 35):
        with pytest.raises(ValueError, match='TELEGRAM_STRATEGY_BOT_TOKEN') as e:
            dataclasses.replace(settings, telegram_alert_bot_token=alert, telegram_strategy_bot_token=bad).validate()
        assert bad not in str(e.value) or bad == 'nope', 'the refusal never repeats the token'


# ---- with the real worker ---------------------------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parents[3]


@contextlib.contextmanager
def real_worker():
    """apps/strategy-worker itself on made-up candles (its tests/stand.ts): (port, the clock it starts at)."""
    if not shutil.which('node'):
        pytest.skip('needs node')
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    p = subprocess.Popen(['node', '--experimental-strip-types', '--no-warnings', '--import', '../backtest-worker/loader/register.mjs', 'tests/stand.ts', str(port), KEY],
                         cwd=ROOT / 'apps/strategy-worker', stdout=subprocess.PIPE, text=True, env={'PATH': os.environ['PATH']})
    try:
        yield port, json.loads(p.stdout.readline())['now']
    finally:
        p.send_signal(signal.SIGTERM)
        p.wait(10)


def test_the_real_worker_and_edge_bff_agree(settings, store):
    """Made-up candles read by the loop's one exchange: the shapes both sides write are one, a signal becomes a trade and the trade ends."""
    with real_worker() as (port, start):
        now = {'t': start}
        e = S.Strategy(dataclasses.replace(settings, strategy_worker_url=f'http://127.0.0.1:{port}', strategy_worker_key=KEY), store, clock=lambda: now['t'] + 20)
        told = []
        e.keeper.enqueue, e.keeper.owner = lambda c, owner, key, payload: told.append((key, payload)), lambda: 'admin'
        e.once()
        watched_since(store, start - 30 * 86400)
        assert {s['max_pct'] for s in e.got['setups']} == {2}
        while True:
            r = httpx.post(f'http://127.0.0.1:{port}/step', timeout=30).json()
            now['t'] = r['now']
            e.once()
            if r['end']:
                break
        rows = trades(store)
        closed = [t for t in rows if t['status'] == 'closed']
        assert len(rows) == r['signals'] and closed and all(t['gone_at'] is None for t in rows), (len(rows), r['signals'])
        for t in closed:
            assert t['entry_at'] == t['signal_at'] + timedelta(seconds=300) and t['ended_at'] > t['entry_at'] and abs(t['result_usd'] - t['size_usd'] * t['result_pct'] / 100) < 1e-9
        # each signal is in one message, what became of it in its words; each end in one
        names = {q['id']: q['name'] for q in e.got['setups']}
        signals = [p for k, p in told if k.startswith('strategy:signal:')]
        assert sorted(n for p in signals for n in p['name'].split(':')[0].split(', ')) == sorted(names[t['setup']] for t in rows)
        assert sum(k.startswith('strategy:closed:') for k, _ in told) == len(closed) and len({k for k, _ in told}) == len(told) and sum('Paper bought at' in json.dumps(p) for p in signals) > 0
        s = e.state()
        assert [x['setup'] for x in s['rows']] == list(RISK) and all(len(x['conditions']) == 4 and 0 <= x['score'] <= 100 and len(x['scores']) == 97 for x in s['rows'])
        g = json.loads(gzip.decompress(e.candles('/v1/chart', '', closed[0]['setup'], closed[0]['trade_id'])[0]))
        assert [q['n'] for q in g['panes']] == [1, 3] and json.loads(gzip.decompress(e.candles('/v1/bars', HYPE, None, None)[0]))['n'] > 1000
