"""EXEC-STRATEGY-ENGINE UD1120: the strategies of the AI traders on the Setups table (app/strategy_added.py, and app/strategy.py with two engines). Both engines are fakes; the shape of the asset-indicator-worker's answers is held to the
real one in test_the_real_engine_and_edge_bff_agree. Prices and figures are made up."""
import dataclasses
import gzip
import importlib.util
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import sys
import threading
from types import ModuleType, SimpleNamespace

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
ENTRY = {'side': 'long', 'one_at_a_time': 'coin', 'timeframe': '4h', 'stop_atr': 2, 'target_atr': 10, 'conditions': [{'indicator': 'rvol', 'output': 'rvol', 'compare': 'value', 'op': 'above', 'level': 2}]}
SHORT = {**ENTRY, 'side': 'short', 'timeframe': '1h'}


def fig(n, low, sums=None):
    return {'since': T0 - 9e7, 'all': [n, 54.0, 6.0, -3.0, 1.8, low, 3.2, 2.2] if n >= 5 else [n, 50.0, 1.0, -1.0, 0.0, None, None, 1.0], 'sums': sums or [n, n * .5, n * .6, 200, 100]}


class Engine:
    """The asset-indicator-worker's answers, moved by hand beside the strategy-worker's."""

    def __init__(self, worker):
        self.worker, self.down, self.signals, self.ends, self.errors, self.calls, self.price, self.heard, self.counts, self.contract, self.quiet, self.broken, self.stuck, self.lost, self.figures = worker, False, [], {}, {}, [], 50.0, None, 0, 0, 0, {}, None, {}, {}
        self.fields, self.ends_told = [*A.FIELDS_BEFORE, 'window', 'trigger'], True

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
            return httpx.Response(200, json={'ticker': body['ticker'], 'timeframe': body['timeframe'], 'rules': [{'id': '1', 'since': T0 - 9e6, 'until': T0, 'fine': None, 'trades': [[T0 - 9000000 + i, v] for i, v in enumerate(net)], 'grid': [[None, v / 3] for v in net], **({'ends': [[T0 - 9000000 + i + 3600, 'target' if v > 0 else 'stop'] for i, v in enumerate(net)]} if body.get('ends') and self.ends_told else {})}]})
        if path != '/v1/setups':
            return httpx.Response(200, json={'path': path, **body})
        c, out, idle = self.stuck or self.worker.candle, [], {}         # `idle`: a pair nobody trades after its signal has no candle since, though its contract's feed goes on
        for t in body['trades']:
            a, rule = {'id': t['id'], **({} if t['held'] else {'by': t['signal_t'] + 300 + 3600})}, next((r for r in body['rules'] if r['id'] == t['setup']), None)
            if t['held'] is None and self.quiet >= 3600 and self.worker.now >= t['signal_t'] + 600 + self.quiet:
                a['none'] = True
            elif t['held'] is None and self.worker.now >= t['signal_t'] + 600 + self.quiet:            # the first candle that opens 5 minutes after the close, from its first moment (ERRORS M1928)
                u = -1 if rule['entry']['side'] == 'short' else 1
                a['entry'] = {'t': t['signal_t'] + 600 + self.quiet, 'price': self.price, 'stop': self.price * (1 - .01 * u), 'target': self.price * (1 + .05 * u), 'emergency': None, 'dist_pct': 1.0, 'too_far': False, 'until': t['signal_t'] + 600 + 48 * 3600, 'close_tf': 'touch'}
                a['entry'].update(self.broken.get(t['ticker'].split(':')[1], {}))
            elif t['held'] is None and self.quiet and not self.stuck:
                idle[t['ticker']] = t['signal_t']
            if t['ticker'].split(':')[1] in self.lost:
                a = {'id': t['id'], 'error': self.lost[t['ticker'].split(':')[1]]}
            elif t['setup'] in self.ends:
                a['end'] = self.ends[t['setup']]
            out.append(a)
        coins = {k for r in body['rules'] for k in r['coins']} | {t['ticker'] for t in body['trades']}
        rows = [{'ticker': k, 'setup': r['id'], 'name': r['name'], 'side': r['entry']['side'], 'order': 'together', 'stage': 0, 'score': 40, 'signal': False, 'left_s': None, 'conditions': [], 'scores': [], 'tf': r['entry']['timeframe'], 'hours': r['hours'], 'contracts': {k: self.figures.get(k.split(':')[1], c - self.contract)} if r['id'] == 'ai_336' else {},
                 'plan': {'price': self.price, 'stop': self.price * .98, 'dist_pct': 2.0, 'target': self.price * 1.1, 'emergency': None, 'too_far': False}} for r in body['rules'] for k in r['coins'] if f'{k}|{r["id"]}' not in self.errors]
        return httpx.Response(200, json={'tickers': [{'ticker': k, 'symbol': k.split(':')[1], 'name': k, 'pair': '', 'venue': 'Binance', 'decimals': 2, 'candle_t': idle.get(k, c), 'heard_t': self.heard or c, 'first_t': T0 - 40 * 86400, 'price': self.price, 'forming': None, 'live': True, 'error': None} for k in sorted(coins)],
                                         'rows': rows, 'signals': [s for s in self.signals if s.get('t', c) + 300 > body['since'] and f'{s["ticker"]}|{s["setup"]}' not in self.errors], 'trades': out, 'errors': self.errors, 'coins': [BTC, ETH, CVX, HYPE], **({'fields': self.fields} if self.fields else {})})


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
    # risk 2% of $1,000, lost at a stop 2% away with both fees: $909; the leverage holds the size at 3 x the balance
    assert round(s['rows'][0]['plan']['size_usd'], 2) == 909.09 and round(s['rows'][0]['plan']['risk_usd'], 6) == 20 and s['settings']['setups']['ai_354'] == {'mode': 'paper', 'risk_pct': 2, 'max_leverage': 3} and s['rows'][0]['trade'] is True
    b = {q['id']: q for q in s['setups']}['ai_354']
    assert b['backtest']['trades'] == 153 and b['backtest']['win_rate'] == 54 and b['backtest']['profit_factor'] == 2 and b['ai'] == {'trader': 'claude-1', 'key': 'tembus_20hari_ramai', 'version': 1}


def test_a_short_is_sold_five_minutes_after_the_close_and_ends_at_its_price(engine, worker, rules, store, told):
    rules.signal('ai_336', CVX, 'short')
    engine.once()
    t, = trades(store)
    assert (t['status'], t['side'], t['setup'], t['version']) == ('entering', 'short', 'ai_336', 1) and told == []
    engine.once()
    assert trades(store)[0]['status'] == 'entering' and told == [], 'the candle it goes in at has not opened: no message without a price'
    step(worker, engine)
    t, = trades(store)
    assert (t['status'], t['entry'], t['stop'], t['target'], t['emergency'], t['close_tf']) == ('open', 50, 50.5, 47.5, None, 'touch') and round(t['size_usd'], 2) == 1666.67 and round(t['risk_usd'], 6) == 20
    assert [p['name'] for _, p in told] == ['Long terjebak: sell short signal'] and told[0][1]['text'].startswith('Paper sold short at 50.00, 28 Dec 11:05 WIB\nStop 50.50 (+1.0%)\nTarget 47.50 (−5.0%)\nSize $1,667, risk $20\nTime limit ')
    rules.price = 49.0
    engine.once()
    o, = engine.state()['running']
    assert round(o['result_pct'], 6) == 1.8 and o['close_tf'] == 'touch'
    rules.ends['ai_336'] = {'t': worker.candle + 300, 'price': 47.5, 'why': 'target'}
    engine.once()
    t, = trades(store)
    assert (t['status'], t['ended_by'], round(t['result_pct'], 6), round(t['result_r'], 6)) == ('closed', 'target', 4.8, 4.0) and 'Sold short at 50.00, 28 Dec 11:05 WIB.' in told[-1][1]['text']


def test_a_trade_keeps_its_name_and_its_digits_when_its_strategy_leaves_the_table(engine, worker, rules, store, told):
    """ERRORS M1892: a coin under a cent was 0.00 and the strategy its number once nothing on the table watched them."""
    rules.signal('ai_354', ETH)
    engine.once()
    step(worker, engine)
    step(worker, engine)
    db(store, "UPDATE edge_bff.strategy_trades SET close = 0.000008303, entry = 0.000008303 RETURNING trade_id")
    db(store, "UPDATE edge_bff.strategy_added SET removed_at = now() WHERE setup = 'ai_354' RETURNING setup")
    engine.once()
    assert [(o['name'], o['decimals']) for o in engine.state()['running']] == [('Tembus 20 hari', 9)]
    db(store, "UPDATE edge_bff.strategy_trades SET status = 'closed', ended_at = now(), exit = entry, ended_by = 'time', result_pct = 0, result_r = 0, result_usd = 0 RETURNING trade_id")
    assert [(o['name'], o['decimals']) for o in map(S.trade_out, engine.trades.over())] == [('Tembus 20 hari', 9)]
    # the rule of the engine, for a coin no engine tells of
    assert [S.decimals_of(p) for p in (87600.5, 1000, 999.9, 2.919, .0236, .000008303)] == [2, 2, 3, 3, 5, 9]
    assert S.digits({'decimals': None}, .000008303) == 9 and S.digits(None, 64.65) == 3 and S.digits({'decimals': 2}, 64.65) == 2


def test_futures_figures_that_stop_are_told_once_and_again_when_they_are_back(engine, worker, rules, store, told):
    """ERRORS M1897: the candles went on, the figures a strategy reads did not, and nobody heard that it gives no signal."""
    said = lambda: [(p['ticker'], p['name'], p['text']) for _, p in told]      # noqa: E731
    rules.contract = 600                                                    # they are of 10 minutes ago
    engine.once()
    assert told == [] and engine.state()['futures_late'] is None
    rules.contract = 1200
    engine.once()
    engine.once()
    assert said() == [('CVX, ETH', 'Futures figures stopped', 'The last ones came 28 Dec 10:40 WIB. No signal of Long terjebak until they come again. Open paper trades are still followed.')]
    assert engine.state()['futures_late'] == {'coins': ['CVX', 'ETH'], 'since': T0 - 1200}, 'BTC is on the table for a strategy that reads none'
    # its engine away: nothing is known of them, so nothing is back; an edge-bff that starts writes the same id
    rules.down = True
    engine.once()
    assert len(told) == 1
    rules.down = False
    n = restarted(engine)
    n.once()
    assert told[1] == told[0]
    rules.contract = 0
    engine.once()
    engine.once()
    assert said()[2:] == [('CVX, ETH', 'Futures figures are back', 'They had stopped 28 Dec 10:40 WIB.')]


def test_futures_figures_that_are_gone_altogether_are_not_back(engine, worker, rules, told):
    """ERRORS M1936: with no figure left to read, the owner was told that they are back, and the page's warning went."""
    rules.figures = {'ETH': None}                                           # a contract that never had them says nothing
    engine.once()
    assert told == [] and engine.state()['futures_late'] is None
    rules.figures = {'ETH': worker.candle - 1200}
    engine.once()
    assert [(p['ticker'], p['name']) for _, p in told] == [('ETH', 'Futures figures stopped')]
    rules.figures = {'ETH': None}
    engine.once()
    assert len(told) == 1
    rules.figures = {}
    engine.once()
    assert [(p['ticker'], p['name']) for _, p in told][1:] == [('ETH', 'Futures figures are back')]


def test_that_futures_figures_stopped_is_told_again_where_its_write_was_taken_back(engine, worker, rules, told):
    """ERRORS M1934: what was told was remembered before it was written; the next exchange took it for told."""
    rules.contract, own = 1200, engine.keeper.totals
    engine.keeper.totals = lambda *a: (_ for _ in ()).throw(psycopg.OperationalError('gone'))
    with pytest.raises(psycopg.OperationalError):
        engine.once()
    told.clear()                                                            # rolled back with it
    engine.keeper.totals = own
    engine.once()
    engine.once()
    assert [p['name'] for _, p in told] == ['Futures figures stopped']


def test_only_the_rule_whose_own_figures_stopped_is_named(told):
    """ERRORS M1935: one coin's contract, three rules: the accounts stopped, open interest later, funding goes on."""
    k, now = S.Keeper(None), T0
    setups = {i: {'name': i.title(), 'watched': [ETH, BTC]} for i in ('accounts', 'interest', 'funding')}
    row = lambda setup, at, ticker=ETH: {'ticker': ticker, 'setup': setup, 'contracts': {ETH: at}}      # noqa: E731
    got, notes = {'rows': [row('accounts', now - 3000), row('interest', now - 1500), row('interest', now - 1500, BTC), row('funding', now - 300)]}, []
    k.dull = k.contracts(got, setups, now, {'telegram': {'stopped': True}}, notes)
    assert [(n['ticker'], n['text'].split('No signal of ')[1].split(' until')[0]) for n in notes] == [('ETH', 'Accounts'), ('ETH', 'Interest')]
    assert S.contracts_late(got, now) == {(ETH, 'accounts'): now - 2700, (ETH, 'interest'): now - 1200}
    # one row not read right now, one engine away: they stay as they were, and one that left the table is let go of
    k.dull = k.contracts({'rows': got['rows'], 'unread': {(ETH, 'accounts')}, 'away': lambda setup: setup == 'interest'}, {**setups, 'funding': {'name': 'Funding', 'watched': []}}, now, {'telegram': {'stopped': True}}, notes)
    assert len(notes) == 2 and len(k.dull) == 2
    assert k.contracts({'rows': []}, {'interest': setups['interest']}, now, {'telegram': {'stopped': True}}, notes) == {(ETH, 'interest'): now - 1200} and len(notes) == 2


def test_setups_that_went_in_at_two_candles_each_say_their_price(told):
    """ERRORS M1893: Merah and a strategy of an AI trader on one candle of HYPE, both entries read in one answer."""
    trade = lambda price, minute, tf: {'entry': price, 'entry_at': S.when(1798700000 + 60 * minute), 'stop': price * .99, 'target': price * 1.06, 'side': 'long', 'close_tf': tf, 'size_usd': 1000, 'risk_usd': 20, 'until_at': S.when(1798800000), 'close': 31.46, 'setup': tf}      # noqa: E731
    d, two = {'symbol': 'HYPE', 'decimals': 2}, [(trade(31.46, 0, '1h'), 'Merah A', None), (trade(31.47, 5, 'touch'), 'Short bayar', None)]
    m = S.signal_message(d, HYPE, 1798699700, 'long', two)
    assert m['text'] == 'Buy signal at 31.46' and [p.split(',')[0] for _, p in m['parts']] == ['Paper bought at 31.46', 'Paper bought at 31.47']
    assert S.signal_message(d, HYPE, 1798699700, 'long', [two[0], (*two[0][:1], 'Merah E', None)])['text'].startswith('Paper bought at 31.46, ')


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
    n = restarted(engine)
    n.once()
    assert {r['ticker']: r['setups'] for r in db(store, 'SELECT ticker, setups FROM edge_bff.strategy_engine')} == since and n.state()['rows'] == []
    rules.down, worker.down = False, True
    engine.once()
    # it was away over the entry: a trade nobody could have gone in with is none (ERRORS M1901)
    t = trades(store)[1]
    assert (t['setup'], t['status'], t['skipped_for'], t['entry']) == ('ai_354', 'skipped', 'late', None)
    assert [p['text'] for _, p in told if p['name'] == 'Tembus 20 hari: buy signal'][-1] == 'Paper did not buy: its entry at 50.00, 28 Dec 11:05 WIB, was read more than 10 minutes late.'
    assert sorted(p['ticker'] for _, p in told if p['name'] == 'Strategy engine runs again') == ['BTC', 'CVX', 'ETH']


def restarted(e):
    n = S.Strategy(e.settings, e.keeper.store, transport=e.client.transport, rules_transport=e.rules.transport, clock=e.clock)
    n.keeper.enqueue, n.keeper.owner = e.keeper.enqueue, e.keeper.owner
    return n


@pytest.mark.parametrize('away', ['worker', 'rules'])
def test_a_coin_two_engines_read_stands_still_for_the_one_that_is_away(engine, worker, rules, store, told, away):
    """ERRORS M1899: Merah's engine was dead, the other one read HYPE too, and Telegram said the engine runs again."""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text WHERE setup = 'ai_354' RETURNING setup", HYPE)
    engine.once()
    said = lambda: [(p['name'], p['text'].split('WIB. ')[-1]) for _, p in told if p['ticker'] == 'HYPE']      # noqa: E731
    setattr(engine and {'worker': worker, 'rules': rules}[away], 'down', True)
    worker.step(4)
    engine.once()
    who = 'Merah A, Merah C, Merah D, Merah E' if away == 'worker' else 'Tembus 20 hari'
    stop = [('Strategy engine stopped', f'No new signal of {who} until its engine answers again; their open paper trades wait too.')]
    assert said() == stop and engine.state()['silent'] == [S.WHOSE['strategy-worker' if away == 'worker' else 'asset-indicator-worker']]
    n = restarted(engine)
    n.once()
    worker.step(2)
    n.once()
    assert said() == stop, 'an edge-bff that starts meanwhile hears HYPE from the other engine, and says nothing of its return'
    # what the living engine gives on the coin is taken all the same
    (rules.signal('ai_354', HYPE) if away == 'worker' else worker.signal('merah_a'))
    n.once()
    assert [t['status'] for t in trades(store)] == ['entering'] and n.state()['totals']['open'] == 1
    ({'worker': worker, 'rules': rules}[away]).down = False
    n.once()
    assert [a for a, _ in said()] == ['Strategy engine stopped', 'Strategy engine runs again'] and n.state()['silent'] == []


def test_a_switch_and_a_save_keep_what_an_engine_that_is_away_is_set_to(engine, worker, rules, store):
    """ERRORS M1900: a switch turned while one engine had not answered since the start erased its setups' settings; what was switched off traded again."""
    s = engine.state()['settings']
    s['setups']['merah_c'] = {'mode': 'signals', 'risk_pct': .5, 'max_leverage': 1}
    s['setups']['ai_354'] = {'mode': 'paper', 'risk_pct': .7, 'max_leverage': 2}
    engine.trades.save({k: v for k, v in s.items() if k not in ('sides', 'off')}, engine.state()['revision'])
    engine.once()
    engine.trades.switch(HYPE, 'merah_d', False, engine.got['setups'])
    engine.trades.switch(ETH, 'ai_354', False, engine.got['setups'])
    was = db(store, 'SELECT settings FROM edge_bff.strategy_settings')[0]['settings']
    assert was['off'] == [f'{ETH}|ai_354', f'{HYPE}|merah_d'] or set(was['off']) >= {f'{ETH}|ai_354'}
    for away, ticker, setup in ((worker, CVX, 'ai_336'), (rules, HYPE, 'merah_a')):
        away.down = True
        n = restarted(engine)
        n.once()
        n.trades.switch(ticker, setup, False, n.got['setups'])
        n.trades.switch(ticker, setup, True, n.got['setups'])
        shown = {'balance': 1000, 'max_open': 6, 'day_loss_pct': 5, 'telegram': was['telegram'], 'setups': {q['id']: n.kept['settings']['setups'][q['id']] for q in n.got['setups']}}
        n.trades.save(S.checked_settings(shown, n.got['setups']), db(store, 'SELECT revision FROM edge_bff.strategy_settings')[0]['revision'])
        now = db(store, 'SELECT settings FROM edge_bff.strategy_settings')[0]['settings']
        assert now['setups'] == was['setups'] and sorted(now['off']) == sorted(was['off'])
        away.down = False


def test_a_new_version_of_a_strategy_holds_no_second_trade_beside_the_old_ones(engine, worker, rules, store):
    """ERRORS M1903"""
    rules.signal('ai_354', ETH)
    engine.once()
    step(worker, engine)
    assert trades(store)[0]['status'] == 'open'
    db(store, "UPDATE edge_bff.strategy_added SET removed_at = now() WHERE setup = 'ai_354' RETURNING setup")
    db(store, """INSERT INTO edge_bff.strategy_added(setup, trader, name, version, title, side, timeframe, hold_hours, entry, coins, figures)
        SELECT 'ai_500', trader, name, 2, title, side, timeframe, hold_hours, entry, coins, figures FROM edge_bff.strategy_added WHERE setup = 'ai_354' RETURNING setup""")
    engine.once()
    db(store, "UPDATE edge_bff.strategy_engine SET setups = (SELECT jsonb_object_agg(k, to_jsonb(0)) FROM jsonb_object_keys(setups) k) WHERE setups <> '{}' RETURNING ticker")
    rules.signal('ai_500', ETH, version=2)
    rules.signal('ai_500', BTC, version=2)
    engine.once()
    assert {(t['setup'], t['ticker']): t['skipped_for'] for t in trades(store)} == {('ai_354', ETH): None, ('ai_500', ETH): 'already_open', ('ai_500', BTC): None}


def test_an_engine_that_takes_long_holds_the_other_up_no_longer_than_an_exchange_waits(engine, worker, rules, store, monkeypatch):
    """ERRORS M1904: an answer that took longer than edge-bff waited was thrown away, and asked for again."""
    monkeypatch.setattr(S, 'ANSWER_SECONDS', .2)
    gate, asked, own = threading.Event(), [], engine.rules.exchange
    engine.rules.exchange = lambda since, running: (asked.append(1), gate.wait(20), own(since, running))[2]
    rules.signal('ai_354', ETH)
    worker.signal('merah_a')
    engine.once()
    engine.once()
    assert [t['setup'] for t in trades(store)] == ['merah_a'] and len(asked) == 1 and engine.state()['silent'] == ['the strategies of the AI traders and your own']
    gate.set()
    engine.flying['asset-indicator-worker'][0].result(5)
    engine.once()
    assert [t['setup'] for t in trades(store)] == ['merah_a', 'ai_354'] and engine.state()['reachable']


def test_one_trade_a_coin_of_an_ai_whose_rule_says_so(engine, worker, rules, store, told):
    """ERRORS M1910: "one at a time, a coin" is one trade of that AI on the coin, whichever of its strategies; paper held a long and a short of claude-7 on ETH."""
    db(store, "UPDATE edge_bff.strategy_added SET trader = 'claude-7' RETURNING setup")
    engine.once()
    rules.signal('ai_354', ETH)
    rules.signal('ai_336', ETH, 'short')
    rules.signal('ai_336', CVX, 'short')
    engine.once()
    assert {(t['setup'], t['ticker']): t['skipped_for'] for t in trades(store)} == {('ai_354', ETH): None, ('ai_336', ETH): 'coin_held', ('ai_336', CVX): None}
    assert [p['text'].split('away. ')[-1] for _, p in told] == ['Paper did not sell short: another strategy of the same trader has a trade open on this coin, and the rule allows one a coin.']
    # a rule that says one a strategy, or nothing, leaves the other strategies of its AI alone
    db(store, "UPDATE edge_bff.strategy_added SET entry = entry || '{\"one_at_a_time\": \"strategy\"}' RETURNING setup")
    db(store, 'DELETE FROM edge_bff.strategy_trades RETURNING trade_id')
    engine.once()
    assert {(t['setup'], t['ticker']): t['skipped_for'] for t in trades(store)} == {('ai_354', ETH): None, ('ai_336', ETH): None, ('ai_336', CVX): None}


def test_a_signal_its_candles_take_back_before_the_entry_is_not_bought(engine, worker, rules, store, told):
    """ERRORS M1911"""
    rules.signal('ai_354', ETH)
    engine.once()
    rules.signals = []                                                      # the candles were corrected: there was none
    step(worker, engine)
    t, = trades(store)
    assert (t['status'], t['skipped_for'], t['entry']) == ('skipped', 'taken_back', None) and t['gone_at'] is not None
    assert [p['text'] for _, p in told] == ['Paper did not buy: the candles were corrected and no longer give this signal.']


def test_what_paper_declined_does_not_wait_for_the_price_of_another(engine, worker, rules, store, told):
    """ERRORS M1912: Merah declined on the candle a strategy of an AI trader was taken on: its reason came with that one's price five minutes later, or hours later where the engine died."""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text RETURNING setup", HYPE)
    engine.once()
    watched_since(store, T0 - 86400)
    engine.trades.switch(HYPE, 'merah_a', False, engine.got['setups'])
    engine.trades.switch(HYPE, 'ai_336', False, engine.got['setups'])
    engine.once()
    worker.signal('merah_a')
    rules.signal('ai_354', HYPE)
    engine.once()
    assert [(p['name'], p['text'].split('away. ')[-1]) for _, p in told] == [('Merah A: buy signal', 'Signal only: no paper trade.')]
    assert {t['setup']: t['skipped_for'] for t in trades(store)} == {'merah_a': 'signals_only', 'ai_354': None}
    # two of one moment: the one that is declined is told at once, whatever becomes of the engine the other waits for
    told.clear()
    db(store, "UPDATE edge_bff.strategy_added SET side = 'long' RETURNING setup")
    rules.signal('ai_336', ETH)
    rules.signal('ai_354', ETH)
    engine.trades.switch(ETH, 'ai_336', False, engine.got['setups'])
    engine.once()
    said = lambda: [(p['name'], p['text'].splitlines()[-1].split(' at ')[0].split('away. ')[-1]) for _, p in told if p['ticker'] == 'ETH']      # noqa: E731
    assert said() == [('Long terjebak: buy signal', 'Signal only: no paper trade.')]
    step(worker, engine)
    assert said()[1:] and said()[1][0] == 'Tembus 20 hari: buy signal' and 'Long terjebak' not in told[-1][1]['text'], 'and not twice'


def test_a_coin_nobody_trades_after_its_signal_is_not_bought_hours_later(engine, worker, rules, store, told):
    """ERRORS M1913: the count of the past leaves out an entry later than one candle of the rule; paper took the first price however late it came."""
    rules.signal('ai_336', CVX, 'short')
    rules.quiet = 3 * 3600                                                  # its first candle after the signal opens three hours later
    engine.once()
    for _ in range(14):
        step(worker, engine)
    t, = trades(store)
    assert (t['status'], t['skipped_for'], t['entry']) == ('skipped', 'no_price', None)
    assert [p['text'] for _, p in told][-1] == 'Paper did not sell short: nobody traded CVX in the hour after its signal, so there was no price to go in at.'
    n = len(told)
    for _ in range(30):
        step(worker, engine)
    assert len(told) == n and trades(store)[0]['status'] == 'skipped'


def test_a_feed_that_stops_after_a_signal_is_not_a_coin_nobody_trades(engine, worker, rules, store, told):
    """ERRORS M1933: the candles of both engines stood still, and the owner was told that nobody traded the coin"""
    rules.signal('ai_336', CVX, 'short')
    worker.signal('merah_a')
    engine.once()
    rules.quiet, rules.stuck = 9e9, worker.candle                           # both answer, and no candle comes any more
    for _ in range(16):
        worker.now += 300
        engine.once()
    assert {t['setup']: (t['status'], t['skipped_for']) for t in trades(store)} == {'ai_336': ('skipped', 'late'), 'merah_a': ('skipped', 'late')}
    said = [p['text'] for _, p in told if 'Paper did not' in p['text']]
    assert sorted(t.split(':')[0] for t in said) == ['Paper did not buy', 'Paper did not sell short'] and all('no price of its entry at' in t and 'nobody traded' not in t for t in said)


def test_figures_the_table_refuses_cost_no_other_trade_no_signal_and_no_message(engine, worker, rules, store, told):
    """ERRORS M1914: one trade or one signal with broken figures stopped every strategy of both engines, and the page said that all is well."""
    rules.signal('ai_354', ETH)
    rules.signal('ai_354', BTC)
    engine.once()
    rules.broken = {'ETH': {'target': -5.0}}
    rules.signals.append({'ticker': CVX, 'setup': 'ai_336'})                # not whole
    rules.signals.append({**rules.signals[0], 'ticker': CVX, 'setup': 'ai_336', 'side': 'short', 't': worker.candle + 300, 'close': -1.0})
    step(worker, engine)
    rules.signal('ai_336', ETH, 'short')
    engine.once()
    assert {(t['setup'], t['ticker']): t['status'] for t in trades(store)} == {('ai_354', ETH): 'entering', ('ai_354', BTC): 'open', ('ai_336', ETH): 'entering'}
    assert 'Tembus 20 hari: buy signal' in [p['name'] for _, p in told]
    worker.step(3)
    engine.once()
    t = next(t for t in trades(store) if t['ticker'] == ETH and t['setup'] == 'ai_354')
    assert (t['status'], t['skipped_for']) == ('skipped', 'late'), 'it gives its place back'


def test_an_open_trade_nobody_can_follow_is_told_after_a_quarter_of_an_hour(engine, worker, rules, store, told):
    """ERRORS M1914: its stop and target were watched by nobody, and only the log said so"""
    rules.signal('ai_354', ETH)
    engine.once()
    step(worker, engine)
    told.clear()
    rules.lost = {'ETH': 'its 5-minute candles are not there'}
    for _ in range(6):
        step(worker, engine)
    assert [(p['name'], p['text'].split(':')[-1]) for _, p in told] == [('Tembus 20 hari: open trade not followed', ' its 5-minute candles are not there. It is caught up as soon as they are read again.')]
    # followed again, and lost once more the next day: told again, for the outbox keeps one message of an id (ERRORS M1938)
    rules.lost = {}
    step(worker, engine, 3)
    rules.lost = {'ETH': 'its 5-minute candles are not there'}
    step(worker, engine, 6)
    assert [p['name'] for _, p in told] == ['Tembus 20 hari: open trade not followed'] * 2 and len({k for k, _ in told}) == 2
    rules.lost, rules.ends['ai_354'] = {}, {'t': worker.candle, 'price': 49.5, 'why': 'stop'}
    step(worker, engine)
    assert trades(store)[0]['status'] == 'closed'


def test_a_message_of_a_transaction_that_was_taken_back_is_not_lost(engine, worker, rules, store, told):
    """ERRORS M1915: the note that a signal was told alone was kept before the write, and the write failed."""
    rules.signal('ai_354', ETH)
    engine.once()
    rules.quiet = 7200
    step(worker, engine)
    worker.now += 70
    own = engine.keeper.totals
    engine.keeper.totals = lambda *a: (_ for _ in ()).throw(psycopg.OperationalError('gone'))
    with pytest.raises(psycopg.OperationalError):
        engine.once()
    told.clear()                                                            # rolled back with it
    engine.keeper.totals = own
    engine.once()
    assert [p['name'] for _, p in told] == ['Tembus 20 hari: buy signal']


def test_a_strategy_taken_off_while_its_engine_was_away_is_not_bought_when_it_is_back(engine, worker, rules, store, told):
    """ERRORS M1915"""
    rules.signal('ai_354', ETH)
    engine.once()
    rules.down = True
    step(worker, engine)
    db(store, "UPDATE edge_bff.strategy_added SET removed_at = now() WHERE setup = 'ai_354' RETURNING setup")
    rules.down = False
    engine.once()
    assert [(t['status'], t['skipped_for']) for t in trades(store)] == [('skipped', 'not_watched')]


def test_two_strategies_of_one_name_have_a_message_each(engine, worker, rules, store, told):
    """ERRORS M1916: the id of a message was made of the names, and the outbox keeps one of an id"""
    db(store, "UPDATE edge_bff.strategy_added SET title = 'Kembar', side = 'long' RETURNING setup")
    rules.signal('ai_354', ETH)
    rules.signal('ai_336', ETH)
    engine.once()
    engine.trades.switch(ETH, 'ai_336', False, engine.got['setups'])        # one is declined at once in the next round, the other bought: two messages of one name and moment
    db(store, 'DELETE FROM edge_bff.strategy_trades RETURNING trade_id')
    engine.once()
    step(worker, engine)
    ids = [k for k, p in told if p['name'] == 'Kembar: buy signal']
    assert len(ids) == len(set(ids)) == 2


def test_the_risk_of_a_trade_is_the_one_its_ai_chose_for_that_coin(engine, worker, rules, store):
    """ERRORS M1920: the entry rule names the risk of a strategy, and another one for a coin; paper took 2% for all."""
    db(store, "UPDATE edge_bff.strategy_added SET entry = entry || %s WHERE setup = 'ai_354' RETURNING setup", json.dumps({'risk_pct': 2.0, 'risks': {ETH: 2.5, HYPE: 9}}))
    db(store, "UPDATE edge_bff.strategy_added SET entry = entry || %s WHERE setup = 'ai_336' RETURNING setup", json.dumps({'risk_pct': 1.5}))
    engine.once()
    s = engine.state()
    risk = lambda s: {(r['setup'], r['ticker']): round(r['plan']['risk_usd'], 6) for r in s['rows']}      # noqa: E731
    assert risk(s) == {('ai_354', ETH): 25, ('ai_354', BTC): 20, ('ai_336', CVX): 15, ('ai_336', ETH): 15}
    assert s['settings']['setups']['ai_336']['risk_pct'] == 1.5 and {q['id']: q['risks'] for q in s['setups'] if q['id'][:2] == 'ai'} == {'ai_354': {ETH: 1.25}, 'ai_336': {}}
    # what the owner sets stands: half of it is half of it on every coin
    engine.trades.save({**s['settings'], 'setups': {**s['settings']['setups'], 'ai_354': {'mode': 'paper', 'risk_pct': 1, 'max_leverage': 3}}}, s['revision'])
    engine.once()
    assert risk(engine.state()) == {('ai_354', ETH): 12.5, ('ai_354', BTC): 10, ('ai_336', CVX): 15, ('ai_336', ETH): 15}
    rules.signal('ai_354', ETH)
    rules.signal('ai_336', CVX, 'short')
    engine.once()
    step(worker, engine)
    assert {t['setup']: round(t['risk_usd'], 6) for t in trades(store)} == {'ai_354': 12.5, 'ai_336': 15}
    # the share the page counts with is the AI's own, whatever the setting is: cut by the most of a setting it said too little of a lower one (ERRORS M1939)
    s = engine.state()
    engine.trades.save({**s['settings'], 'setups': {**s['settings']['setups'], 'ai_354': {'mode': 'paper', 'risk_pct': 9, 'max_leverage': 3}}}, s['revision'])
    engine.once()
    assert next(q['risks'] for q in engine.state()['setups'] if q['id'] == 'ai_354') == {ETH: 1.25}


def test_paper_counts_in_the_same_r_as_the_past_beside_it(engine, worker, rules, store):
    """ERRORS M1919: a stopped trade of an AI strategy was -1.2R in paper and -1.0R in the count of its past, which has both fees in its R, as its AI's risk has."""
    rules.signal('ai_354', ETH)
    worker.signal('merah_a', dist=1.0)
    engine.once()
    step(worker, engine)
    t = next(t for t in trades(store) if t['setup'] == 'ai_354')
    rules.ends['ai_354'] = {'t': worker.candle + 300, 'price': t['stop'], 'why': 'stop'}
    worker.ends['merah_a'] = {'t': worker.candle + 300, 'price': 99.0, 'why': 'stop'}
    engine.once()
    r = {t['setup']: (round(t['result_r'], 6), round(t['result_usd'] / t['risk_usd'], 6)) for t in trades(store)}
    assert r['ai_354'] == (-1.0, -1.0), 'what the stop costs is the risk, in dollars and in R'
    assert r['merah_a'][0] == -1.2, 'its book counts the distance alone, in its backtest too'
    # the same trade by the count of the past (replay.ts `walked`: what it made over the distance of its stop and both costs)
    assert engine.trades.record()['ai_354']['expectancy'] == pytest.approx((-1.0 - .2) / (1.0 + .2))


def test_an_engine_whose_candles_stand_still_is_told_though_the_other_reads_the_coin(engine, worker, rules, store, told):
    """ERRORS M1917: it answers, and its candles do not come: the coin was followed by whichever engine stood first"""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text WHERE setup = 'ai_354' RETURNING setup", HYPE)
    engine.once()
    assert engine.state()['behind'] == []
    told.clear()
    rules.stuck = worker.candle                                             # the AI strategies' engine answers with the candle of now for an hour
    for _ in range(5):
        step(worker, engine)
    s = engine.state()
    assert s['behind'] == ['Tembus 20 hari'] and next(t for t in s['tickers'] if t['ticker'] == HYPE)['stopped'] is False
    hype = [p for _, p in told if p['ticker'] == 'HYPE']
    assert [p['name'] for p in hype] == ['Strategy engine stopped'] and 'No new signal of Tembus 20 hari until' in hype[0]['text']
    rules.stuck = None
    step(worker, engine)
    assert engine.state()['behind'] == [] and [p['name'] for _, p in told if p['ticker'] == 'HYPE'][1:] == ['Strategy engine runs again']


def test_an_engine_that_answers_without_a_candle_stands_where_it_stood(engine, worker, rules, store, told):
    """ERRORS M1931 and M1932: Merah's engine had started again and read nothing yet. The other one's candle of HYPE was taken for its own: its signals of three days were marked as taken back, and that it stands still was never told."""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text WHERE setup = 'ai_354' RETURNING setup", HYPE)
    engine.once()
    watched_since(store, T0 - 86400)
    worker.signal('merah_a')
    rules.signal('ai_354', HYPE)
    engine.once()
    step(worker, engine)
    was, worker.signals = worker.signals, []
    told.clear()
    real, worker.candle = worker.candle, None
    own = lambda n: [setattr(worker, 'now', worker.now + 300), setattr(rules, 'stuck', real + 300 * n), engine.once()]      # noqa: E731
    own(1)
    assert {t['setup']: t['gone_at'] for t in trades(store)} == {'merah_a': None, 'ai_354': None} and told == []
    for n in range(2, 6):
        own(n)
    assert [t['gone_at'] for t in trades(store)] == [None, None]
    assert [(p['ticker'], p['name']) for _, p in told] == [('HYPE', 'Strategy engine stopped')] and 'No new signal of Merah A, Merah C' in told[0][1]['text']
    worker.candle, rules.stuck, worker.signals = real + 1500, None, was
    engine.once()
    assert [p['name'] for _, p in told] == ['Strategy engine stopped', 'Strategy engine runs again']
    # a signal its own engine's candles no longer give is marked all the same
    worker.signals = []
    engine.once()
    assert {t['setup']: t['gone_at'] is not None for t in trades(store)} == {'merah_a': True, 'ai_354': False}


def test_when_a_signal_goes_in_is_told_by_its_own_engines_candle(engine, worker, rules, store):
    """ERRORS M1932, the same mechanism on the page: the time of an entry moved on with the other engine's candle"""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text WHERE setup = 'ai_354' RETURNING setup", HYPE)
    engine.once()
    for part in engine.last.values():
        for r in part['rows']:
            r['signal'] = True
    rules.down, at = True, worker.candle
    step(worker, engine, 3)
    assert {r['ticker']: r.get('enters_t') for r in engine.state()['rows'] if r['setup'] == 'ai_354'}[HYPE] == at + 600
    rules.down = False
    engine.once()
    assert not any('enters_t' in r for r in engine.state()['rows']), 'only of a row that signals'


def test_two_added_at_once_never_pass_the_most_rows(engine, store, monkeypatch):
    """ERRORS M1925: each was counted against the table without the other; the engine then refuses the whole table"""
    monkeypatch.setattr(A, 'MOST_ROWS', 5)
    rows, said = engine.rules.store, []
    db(store, "INSERT INTO ai_trader.strategy VALUES (401, 'claude-2', 'a', 1, 'active', %s, 24), (402, 'claude-2', 'b', 1, 'active', %s, 24)", json.dumps(ENTRY), json.dumps(ENTRY))

    def put(n):
        try:
            rows.put({'setup': f'ai_{n}', 'trader': 'claude-2', 'name': 'ab'[n - 401], 'version': 1, 'entry': ENTRY, 'hold_hours': 24}, [ETH], 'Satu', {})
        except A.LayoutError as e:
            said.append(e)
    both = [threading.Thread(target=put, args=(n,)) for n in (401, 402)]
    [t.start() for t in both]
    [t.join(10) for t in both]
    assert len(said) == 1 and sum(len(q['coins']) for q in rows.watched()) == 5


def test_a_coin_counted_without_its_sums_leaves_the_profit_factor(engine):
    """the rows of 20261231_150 held one: the strategy stood without its figures beside paper"""
    f = {ETH: fig(40, .1, [40, 20.0, 24.0, 200.0, 100.0]), BTC: {**fig(20, .1), 'sums': None}}
    got = C.pooled(f, [ETH, BTC])
    assert got['expectancy'] is None and got['profit_factor'] == pytest.approx((200 + 20 * .54 * 6) / (100 + 20 * .46 * 3))


def test_that_edge_itself_was_away_is_told_once(engine, worker, rules, store, told):
    """ERRORS M1921: nobody tells a stop while EDGE is not there"""
    worker.step(12)
    engine.once()
    assert [p['name'] for _, p in told] == ['Strategy Monitor was away'] and ' to 28 Dec 12:00 WIB' in told[0][1]['text']
    step(worker, engine)
    assert len(told) == 1
    # one quiet coin that goes on again is none
    rules.stuck, rules.heard = worker.candle, worker.candle + 9000
    for _ in range(5):
        step(worker, engine)
    rules.stuck = rules.heard = None
    step(worker, engine)
    assert not any(p['name'] in ('Strategy Monitor was away', 'Strategy engine stopped') for _, p in told[1:])


def test_a_row_that_cannot_be_read_right_now_stands(engine, worker, rules, store):
    """ERRORS M1915: an engine that has just started answers before it has read every coin, and the rows were gone"""
    rows = lambda: [(r['ticker'], r['setup']) for r in engine.state()['rows']]      # noqa: E731
    was = rows()
    rules.errors = {f'{ETH}|ai_354': 'ETH is not read right now.'}
    engine.once()
    assert sorted(rows()) == sorted(was)
    # not for ever: after five minutes its figures are no longer shown as if they were of now, and the page is told which row is not read (ERRORS M1937)
    assert engine.state()['unread'] == []
    step(worker, engine)
    step(worker, engine)
    assert sorted(rows()) == sorted(k for k in was if k != (ETH, 'ai_354')) and engine.state()['unread'] == ['Tembus 20 hari on ETH']
    rules.errors = {}
    engine.once()
    assert sorted(rows()) == sorted(was) and engine.state()['unread'] == []
    rules.errors = {f'{ETH}|ai_354': 'ETH is not read right now.'}
    db(store, "UPDATE edge_bff.strategy_added SET removed_at = now() WHERE setup = 'ai_354' RETURNING setup")
    engine.once()
    assert not any(k == 'ai_354' for _, k in rows()) and engine.state()['unread'] == [], 'one taken off goes'


def test_the_database_away_is_no_answer(engine, worker):
    """ERRORS M1915: the page went on saying that all is well"""
    own = engine.keeper.keep
    engine.keeper.keep = lambda *a: (_ for _ in ()).throw(psycopg.OperationalError('gone'))
    with pytest.raises(psycopg.OperationalError):
        engine.once()
    assert engine.state()['reachable'] is False
    engine.keeper.keep = own
    engine.once()
    assert engine.state()['reachable'] is True


def test_the_loop_asks_at_once_while_a_price_is_due(engine, worker, rules):
    assert engine.due() is False
    rules.signal('ai_354', ETH)
    rules.quiet = 60
    engine.once()
    assert engine.due() is False, 'its candle opens in five minutes'
    step(worker, engine)
    assert engine.due() is True
    worker.now += 60
    engine.once()
    assert engine.due() is False


def test_a_coin_two_engines_read_is_shown_as_the_one_that_goes_on_reads_it(engine, worker, rules, store):
    """ERRORS M1917: Merah's engine silent, and the price, the result and the chart of an AI strategy's trade on HYPE stood still"""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text WHERE setup = 'ai_354' RETURNING setup", HYPE)
    engine.once()
    watched_since(store, T0 - 86400)
    rules.signal('ai_354', HYPE)
    engine.once()
    step(worker, engine)
    rules.price = 60.0
    worker.down = True
    step(worker, engine)
    hype = next(t for t in engine.state()['tickers'] if t['ticker'] == HYPE)
    assert (hype['price'], hype['candle_t'], hype['live']) == (60.0, worker.candle, True) and round(engine.state()['running'][0]['result_pct'], 6) == 19.8


def test_the_candles_of_a_coin_two_engines_read_come_from_the_one_that_goes_on(engine, worker, rules, store):
    """ERRORS M1930: with Merah's engine silent no chart of HYPE could be drawn, those of the AI strategies neither"""
    db(store, "UPDATE edge_bff.strategy_added SET coins = coins || %s::text WHERE setup = 'ai_354' RETURNING setup", HYPE)
    engine.once()
    got = lambda path, setup=None: json.loads(gzip.decompress(engine.candles(path, HYPE, setup, None)[0]))      # noqa: E731
    asked = lambda: (len(worker.calls), sum(p == '/v1/setups/bars' for p, _ in rules.calls))      # noqa: E731
    assert 'path' not in got('/v1/bars') and got('/v1/chart', 'merah_a')['setup'] == 'merah_a'
    worker.down = True
    step(worker, engine)
    n = asked()
    assert got('/v1/bars')['path'] == '/v1/setups/bars' and got('/v1/chart', 'ai_354')['path'] == '/v1/setups/chart'
    assert got('/v1/chart', 'merah_a')['setup'] == 'merah_a', 'its panes stand as its engine left them'
    assert asked() == (n[0], n[1] + 1), 'the silent one is not asked'
    # it answers no more, and that is not known yet: the other stands in at once
    worker.down = False
    step(worker, engine)
    worker.down = True
    assert got('/v1/bars')['path'] == '/v1/setups/bars'
    rules.down = True
    step(worker, engine)
    with pytest.raises(S.LayoutError):
        engine.candles('/v1/bars', BTC, None, None)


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


def own(n, **more):
    return {**json.loads((ROOT / f'scripts/strategy/rules/rp_{n}.json').read_text()), **more}


def test_the_owners_own_come_from_their_files_and_trade_like_the_others(engine, worker, rules, store, told, capsys):
    """UD1170: counted, put on the table, each with a trade of its own on the one coin they share, and taken off and back"""
    spec = importlib.util.spec_from_file_location('ai_strategy_job', ROOT / 'scripts/strategy/ai_strategy_job.py')
    job = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(job)
    before, names = db(store, 'SELECT * FROM edge_bff.strategy_added ORDER BY setup'), [f'rp_{n}' for n in range(1, 11)]
    job.run({'mode': 'SHOW_OWN', 'files': ['rp_4']}, engine.rules)
    assert 'rp_4 RP Panik Sesaat HYPE   Enough   trades 8 won % 62.5' in capsys.readouterr().out and db(store, 'SELECT * FROM edge_bff.strategy_added ORDER BY setup') == before
    job.run({'mode': 'ADD_OWN', 'files': names}, engine.rules)
    said = capsys.readouterr().out
    assert '14 rows judged; cannot be judged: []' in said and 'rp_10 RP Dua Sisi Sapu: private research version 1 on HYPE' in said
    assert db(store, "SELECT * FROM edge_bff.strategy_added WHERE left(setup, 2) = 'ai' ORDER BY setup") == before, 'those that stood there stand as they stood'
    engine.once()
    s = engine.state()
    mine = [r for r in s['rows'] if r.get('own')]
    assert [r['setup'] for r in mine] == names or {r['setup'] for r in mine} == set(names)
    assert all('ai' not in r and r['past']['all'][0] == 8 and r['own'] == {'version': 1, 'remark': own(r['setup'][3:])['remark']} for r in mine) and all('own' not in r for r in s['rows'] if r.get('ai'))
    assert {q['id']: q.get('own', {}).get('version') for q in s['setups']}['rp_7'] == 1 and all(s['settings']['setups'][n] == {'mode': 'paper', 'risk_pct': 1, 'max_leverage': 3} for n in names)
    # two of them signal at one candle on the coin they share: each has its trade, for each keeps one of its own; the same one again while it is open has none
    watched_since(store, T0 - 86400)
    for n in ('rp_4', 'rp_6'):
        rules.signal(n, HYPE)
    engine.once()
    step(worker, engine, 2)
    got = {t['setup']: t for t in trades(store) if t['setup'].startswith('rp')}
    assert {k: (t['status'], t['skipped_for']) for k, t in got.items()} == {'rp_4': ('open', None), 'rp_6': ('open', None)} and abs(float(got['rp_4']['risk_usd']) - 10) < .01, '1% of 1,000'
    assert any('RP Panik Sesaat' in json.dumps(p) for _, p in told)
    rules.signal('rp_4', HYPE)
    engine.once()
    assert [t['skipped_for'] for t in trades(store) if t['setup'] == 'rp_4' and t['status'] == 'skipped'] == ['already_open']
    # taken off it holds no row and its trade goes on; it comes back as it was
    job.run({'mode': 'REMOVE', 'setup': 'rp_4'}, engine.rules)
    engine.once()
    assert 'rp_4' not in {r['setup'] for r in engine.state()['rows']} and 'rp_4' in {t['setup'] for t in engine.state()['running']}
    job.run({'mode': 'ADD_OWN', 'files': ['rp_4']}, engine.rules)
    engine.once()
    assert 'rp_4' in {r['setup'] for r in engine.state()['rows']}


def test_a_number_stands_for_one_rule_for_good(engine, rules):
    R, rule = engine.rules, own(4)
    R.store.put(*R.add_own(rule))
    changed = {**rule, 'entry': {**rule['entry'], 'stop_atr': 2}}
    for bad, words in ((changed, 'takes a new number'), ({**changed, 'version': 2}, 'takes a new number'), ({**rule, 'hold_hours': 24}, 'takes a new number'), ({**rule, 'setup': 'ai_4'}, 'The file of a strategy has'), ({**rule, 'setup': 'rp_x'}, 'The file of'), ({**rule, 'remark': ''}, 'The file of'),
                       ({**rule, 'remark': 'x' * 61}, 'The file of'), ({k: v for k, v in rule.items() if k != 'hold_hours'}, 'The file of'), ({**rule, 'label': 1}, 'The file of'), ({**rule, 'version': True}, 'The file of'), ({**rule, 'title': 'x' * 19}, 'name of 1 to 18'), ({**rule, 'coins': []}, 'Choose 1')):
        with pytest.raises(A.LayoutError) as e:
            R.add_own(bad)
        assert words in json.dumps(e.value.error), bad
    assert R.store.one('rp_4')['entry'] == rule['entry'] and R.store.put(*R.add_own({**rule, 'remark': 'Judged from today', 'title': 'RP Panik'}))['remark'] == 'Judged from today', 'its words may change'
    with pytest.raises(A.LayoutError, match='NOT_COUNTED|could not be counted') as e:
        rules.down = True
        R.add_own(own(5))
    rules.down = False
    with pytest.raises(psycopg.errors.CheckViolation):
        R.store.put({**rule, 'setup': 'xx_4'}, [HYPE], 'x', {})


def test_an_engine_that_does_not_know_a_field_of_a_rule_does_not_count_it(engine, rules, store):
    """its count would be of another rule, and stand on the card for good (ERRORS M2026)"""
    rules.fields, counts = None, rules.counts
    for fresh in (False, True):
        if fresh:
            engine.rules.fields = None                  # nobody asked that engine yet: it is asked first
        else:
            engine.rules.exchange(0, [])
        with pytest.raises(A.LayoutError) as e:
            engine.rules.add_own(own(4))
        assert e.value.error['code'] == 'ENGINE_TOO_OLD' and 'trigger' in e.value.error['message']
    assert rules.counts == counts and engine.rules.add_own(own(5))[0]['setup'] == 'rp_5', 'one it knows whole is counted'


def test_a_mistake_in_the_entry_of_a_file_is_refused_by_name(engine, rules):
    R, rule = engine.rules, own(4)
    assert A.RISK == S.LIMITS['risk_pct'][:2]
    for change, words in (({'one_at_a_tme': 'coin'}, 'one_at_a_tme'), ({'cooldown_hours': 24}, 'cooldown_hours'), ({'risk_pct': 50}, 'risk_pct'), ({'risk_pct': True}, 'risk_pct'), ({'risk_pct': None}, 'risk_pct'), ({'side': 'buy'}, 'side'), ({'timeframe': '2h'}, 'timeframe'),
                          ({'one_at_a_time': 'never'}, 'one_at_a_time'), ({'one_at_a_time': None}, 'one_at_a_time'), ({'stop_atr': 0}, 'stop_atr'), ({'target_atr': '3'}, 'target_atr')):
        with pytest.raises(A.LayoutError) as e:
            R.add_own({**rule, 'entry': {**rule['entry'], **change}})
        assert words in e.value.error['message'] and e.value.error['field'] == 'entry', change
    assert rules.counts == 0 and all(R.own(own(n)) for n in range(1, 11)), 'the ten as they are'


def rp(store):
    return [t for t in trades(store) if t['setup'].startswith('rp')]


def own_on_the_table(engine, store, *numbers):
    for n in numbers:
        engine.rules.store.put(*engine.rules.add_own(own(n)))
    engine.once()
    watched_since(store, T0 - 86400)


def test_a_signal_while_its_trade_was_still_open_is_left_out_though_read_after_its_end(engine, worker, rules, store):
    """ERRORS M2056: one position of a strategy at a time, by the close of the signal and not by the moment it is read; the count of the past has it so (replay.ts walked)"""
    own_on_the_table(engine, store, 4, 6)
    rules.signal('rp_4', HYPE)
    engine.once()
    step(worker, engine, 3)
    worker.step()
    close = worker.candle + 300
    rules.ends['rp_4'] = {'t': close + 100, 'price': 49.5, 'why': 'stop'}          # the running candle touches the stop, 100 s after the close
    rules.signal('rp_4', HYPE)
    rules.signal('rp_6', HYPE)
    engine.once()
    assert [(t['setup'], t['status'], t['skipped_for']) for t in rp(store)] == [('rp_4', 'closed', None), ('rp_4', 'skipped', 'already_open'), ('rp_6', 'entering', None)]
    # one that was over by the close holds nothing up
    worker.step()
    db(store, "UPDATE edge_bff.strategy_trades SET ended_at = to_timestamp(%s) WHERE setup = 'rp_4' AND status = 'closed' RETURNING 1", worker.candle + 300)
    rules.signal('rp_4', HYPE)
    engine.once()
    assert rp(store)[-1]['setup'] == 'rp_4' and rp(store)[-1]['status'] == 'entering'


def test_a_day_that_reaches_its_loss_between_a_signal_and_its_entry_buys_nothing(engine, worker, rules, store, told):
    """ERRORS M2056: five minutes lie between the two, and ten strategies on one coin may be stopped out in them"""
    own_on_the_table(engine, store, 4, 6)
    rules.signal('rp_4', HYPE)
    engine.once()
    step(worker, engine, 3)
    rules.signal('rp_6', HYPE)
    engine.once()
    db(store, "UPDATE edge_bff.strategy_trades SET size_usd = 9000 WHERE setup = 'rp_4' RETURNING 1")
    rules.ends['rp_4'] = {'t': worker.candle + 300, 'price': 49.5, 'why': 'stop'}
    step(worker, engine, 2)
    assert [(t['setup'], t['status'], t['skipped_for']) for t in rp(store)] == [('rp_4', 'closed', None), ('rp_6', 'skipped', 'day_loss')]
    assert any('daily loss limit is reached' in json.dumps(p) for _, p in told)


def test_the_chart_of_a_trade_is_asked_for_by_its_signal(engine, worker, rules, store):
    """ERRORS M2053: two trades of one strategy may come from two alternatives, so each has a chart of its own"""
    own_on_the_table(engine, store, 5)
    for _ in range(2):
        rules.signal('rp_5', HYPE)
        engine.once()
        step(worker, engine, 2)
        rules.ends['rp_5'] = {'t': worker.candle + 300, 'price': 52.0, 'why': 'target'}
        step(worker, engine, 2)
        rules.ends.pop('rp_5')
    a, b = rp(store)
    got = [json.loads(gzip.decompress(engine.candles('/v1/chart', None, 'rp_5', t['trade_id'])[0])) for t in (a, b)]
    assert [x['signal'] for x in got] == [int(t['signal_at'].timestamp()) + 300 for t in (a, b)] and 'signal' not in json.loads(gzip.decompress(engine.candles('/v1/chart', HYPE, 'rp_5', None)[0]))


def test_what_is_wrong_in_a_file_is_said_as_it_is(engine, rules, tmp_path):
    """ERRORS M2058: a key written twice, hours without an end, and a slip in a condition, which is no reason to deploy an engine"""
    spec = importlib.util.spec_from_file_location('ai_strategy_job', ROOT / 'scripts/strategy/ai_strategy_job.py')
    job = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(job)
    text = (ROOT / 'scripts/strategy/rules/rp_4.json').read_text()
    (tmp_path / 'rp_4.json').write_text(text.replace('"risk_pct": 1', '"risk_pct": 1, "risk_pct": 10', 1))
    assert text.count('"risk_pct": 1') == 1
    job.RULES = tmp_path
    with pytest.raises(SystemExit, match='risk_pct stands twice'):
        job.run({'mode': 'ADD_OWN', 'files': ['rp_4']}, engine.rules)
    for hours in (0, -5, 1e12, '24', None):
        with pytest.raises(A.LayoutError) as e:
            engine.rules.add_own(own(4, hold_hours=hours))
        assert 'hold_hours' in e.value.error['message'], hours
    slip = own(5)
    slip['entry']['conditions'][0]['levl'] = 1
    with pytest.raises(A.LayoutError) as e:
        engine.rules.add_own(slip)
    assert 'levl' in e.value.error['message'] and 'correct it in the file' in e.value.error['message'] and not engine.rules.store.one('rp_5')


def test_an_engine_that_does_not_know_a_field_of_a_rule_judges_it_not(engine, worker, rules, store):
    """the worker put back to the version before: it passes over `trigger` and `window`, and the rule would signal as another one (UD1170)"""
    R = engine.rules
    for n in (4, 5):
        R.store.put(*R.add_own(own(n)))
    assert A.fields_of(own(2)['entry']) >= {'trigger', 'window'} and not A.fields_of(own(5)['entry']) & {'trigger', 'window'} and 'within' in A.fields_of({'conditions': [], 'setup': {'conditions': [{'or': [{'within': 3}]}]}})
    engine.once()
    watched_since(store, T0 - 86400)
    rules.fields = None
    for n in ('rp_4', 'rp_5'):
        rules.signal(n, HYPE)
    worker.step()
    engine.once()
    assert [t['setup'] for t in trades(store) if t['setup'].startswith('rp')] == ['rp_5'], 'the one it knows whole goes on'
    got = R.exchange(0, [])
    assert got['unread'] == {(HYPE, 'rp_4')} and {r['setup'] for r in got['rows']} >= {'rp_5', 'ai_354'} and 'rp_4' not in {r['setup'] for r in got['rows']}
    rules.fields = [*A.FIELDS_BEFORE, 'window', 'trigger']
    assert R.exchange(0, [])['unread'] == set()


def test_without_that_engine_the_setups_go_on_and_none_can_be_added(settings, store, worker):
    e = S.Strategy(dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY), store, transport=httpx.MockTransport(worker.handler), clock=lambda: worker.now + 20)
    e.once()
    assert e.state()['reachable'] and e.state()['rows'] == [] and not e.rules.ready
    with pytest.raises(ValueError, match='set together'):
        dataclasses.replace(settings, indicator_worker_url='http://rules').validate()


def test_the_figures_are_those_the_ai_trader_page_counts():
    gateway = ModuleType('ai_gateway_app')          # its folder as a package of its own name: `app` is this service's, and replayed.py reads edge_stat.py beside it
    gateway.__path__ = [str(ROOT / 'apps/ai-gateway/app')]
    sys.modules['ai_gateway_app'] = gateway
    R = importlib.import_module('ai_gateway_app.replayed')
    rng, seen = random.Random(4), set()
    for n in (0, 1, 4, 5, 8, 20, 60, 200):
        for shift in (-.6, 0, .2, .5, 1.2):
            net = [round(rng.gauss(shift, 2), 3) for _ in range(n)]
            r = [round(v / 1.7, 4) for v in net]
            s = C.sums(r, net)
            assert C.count(net) == R.count(net) and [round(v, 4) for v in s] == [round(v, 4) for v in R.sums([[None, v] for v in r], net)]
            assert C.meets(s) == (not R.unproven(R.proof(s) if n else None)), (n, shift)
            seen.add(C.tier(C.count(net), s))
    assert seen == {95, 80, 0, -1} and (R.LEAST_CI, R.LEAST_ABOVE) == (C.LEAST_CI, C.LEAST_ABOVE)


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
        # the figures of the one whose rule lets trades overlap, counted again as paper trades it (ERRORS M1906)
        again = '\n'.join(q for q in (ROOT / 'database/migrations/20261231_160_edge_bff_strategy_figures_alone.sql').read_text().splitlines() if q not in ('BEGIN;', 'COMMIT;'))
        was = dict(c.execute('SELECT setup, figures FROM edge_bff.strategy_added'))
        c.execute(again)
        now = dict(c.execute('SELECT setup, figures FROM edge_bff.strategy_added'))
        assert {k for k in now if now[k] != was[k]} == {'ai_163'} and {t: f['all'][0] for t, f in now['ai_163'].items()} == {'CRYPTO:ETH': 45, 'CRYPTO:BTC': 25, 'CRYPTO:RAY': 12}
        assert all(f['tier'] == C.tier(f['all'], f['sums']) == 80 for f in now['ai_163'].values())
        # the one coin that was stored without its sums (ERRORS M1919): as on the beta, where the strategy is ai_457
        c.execute("UPDATE edge_bff.strategy_added SET setup = 'ai_457' WHERE setup = 'ai_402'")
        before = C.pooled(now['ai_402'], ['CRYPTO:CVX', 'CRYPTO:ETH', 'CRYPTO:RAY'])
        c.execute('\n'.join(q for q in (ROOT / 'database/migrations/20261231_180_edge_bff_strategy_figures_ray.sql').read_text().splitlines() if q not in ('BEGIN;', 'COMMIT;')))
        ray, = c.execute("SELECT figures FROM edge_bff.strategy_added WHERE setup = 'ai_457'").fetchone()
        after = C.pooled(ray, ['CRYPTO:CVX', 'CRYPTO:ETH', 'CRYPTO:RAY'])
        assert before['expectancy'] is None and round(after['expectancy'], 3) == .584 and after['profit_factor'] == pytest.approx(before['profit_factor'], rel=.01)
        assert C.tier(ray['CRYPTO:RAY']['all'], ray['CRYPTO:RAY']['sums']) == ray['CRYPTO:RAY']['tier'] == 80
        c.rollback()


def test_a_rule_that_lets_trades_overlap_is_counted_as_paper_trades_it(engine, rules, store):
    """ERRORS M1906: the figures its AI had counted held a second trade while the first was open; the table opens one a coin."""
    free = json.dumps({k: v for k, v in ENTRY.items() if k != 'one_at_a_time'})
    db(store, "INSERT INTO ai_trader.strategy VALUES (777, 'claude-9', 'bebas', 1, 'active', %s, 48) RETURNING strategy_id", free)
    db(store, 'INSERT INTO ai_trader.replay VALUES (777, now(), %s) RETURNING strategy_id', json.dumps({'coins': {ETH: fig(55, .5)}}))
    assert all(q['all'] is None for q in engine.rules.offer('claude-9', 'bebas', None)['coins'])
    engine.rules.count('claude-9', 'bebas', ETH)
    assert [q['ticker'] for q in engine.rules.offer('claude-9', 'bebas', None)['coins'] if q['all']] == [ETH] and rules.calls[-1][1]['rules'][0]['entry']['one_at_a_time'] == 'coin'


@pytest.mark.parametrize('how', ['switch', 'pause'])
def test_what_is_shut_while_a_trade_waits_for_its_entry_is_not_bought(engine, worker, rules, store, told, how):
    """ERRORS M1908: five minutes lie between a signal and its entry, and a pause in them bought all the same."""
    rules.signal('ai_354', ETH)
    engine.once()
    assert trades(store)[0]['status'] == 'entering'
    if how == 'switch':
        engine.trades.switch(ETH, 'ai_354', False, engine.got['setups'])
    else:
        engine.trades.pause(True, engine.kept['settings'], 'long')
    step(worker, engine)
    t, = trades(store)
    assert (t['status'], t['skipped_for'], t['entry']) == ('skipped', 'signals_only' if how == 'switch' else 'paused', None)
    assert [p['text'] for _, p in told] == ['Signal only: no paper trade.' if how == 'switch' else 'Paper did not buy: new trades are paused.']


def test_the_job_starts_with_the_files_it_is_sent_with(tmp_path):
    """what scripts/strategy/ai_strategy.sh stages is all there is on the runner: the first run there missed the catalog"""
    line = next(q for q in (ROOT / 'scripts/strategy/ai_strategy.sh').read_text().splitlines() if 'run_job.sh' in q)
    shutil.copy(ROOT / 'scripts/strategy/ai_strategy_job.py', tmp_path / 'job.py')
    (tmp_path / 'app').mkdir()
    for f in (ROOT / 'apps/edge-bff/app').glob('*.py'):
        shutil.copy(f, tmp_path / 'app')
    for extra in line.split('"$T/app"')[1].replace('"${@:3}"', '').split():         # and the folder a PAST_FILE is handed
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
    assert json.loads(gzip.decompress(engine.candles('/v1/chart', ETH, 'ai_354', None)[0]))['panes']


# ---- what a strategy made, trade by trade, and what it is in one sentence (UD1177) ----

def the_job():
    spec = importlib.util.spec_from_file_location('ai_strategy_job', ROOT / 'scripts/strategy/ai_strategy_job.py')
    job = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(job)
    return job


def test_every_strategy_of_the_repository_says_in_one_sentence_what_it_is():
    """the page gives it two lines, and names no indicator in it"""
    known = {q['id'] for q in json.loads((ROOT / 'apps/strategy-worker/setups.json').read_text())['setups']} | {f.stem for f in (ROOT / 'scripts/strategy/rules').glob('*.json')}
    assert known <= S.ABOUT.keys(), known - S.ABOUT.keys()
    assert all(k in known or re.fullmatch(r'ai:[a-z0-9_]+', k) for k in S.ABOUT), 'a sentence of a strategy that is not there'
    for k, w in S.ABOUT.items():
        assert 30 <= len(w) <= 130 and w.endswith('.') and not re.search(r'\b(EMA|SMA|SMI|ATR|Keltner|Bollinger|Stochastic|liquidation|percentile|funding|open interest)', w, re.I), (k, len(w), w)


def test_the_job_keeps_what_each_strategy_made_on_past_candles(engine, rules, store, capsys):
    job = the_job()
    kept = lambda: {(r['setup'], r['ticker']): r for r in db(store, 'SELECT * FROM edge_bff.strategy_past ORDER BY setup, ticker')}      # noqa: E731
    db(store, 'DELETE FROM edge_bff.strategy_past RETURNING setup')
    job.run({'mode': 'PAST', 'dry': True}, engine.rules)
    assert kept() == {} and "PAST ai_354 Tembus 20 hari ETH now [8, 62.5, 5.7, -2.67, 2.56]" in capsys.readouterr().out
    job.run({'mode': 'PAST'}, engine.rules)
    got = kept()
    assert got.keys() == {('ai_354', ETH), ('ai_354', BTC), ('ai_336', CVX), ('ai_336', ETH)}
    one = got['ai_354', ETH]
    assert one['version'] == 1 and len(one['trades']) == 8 and one['trades'][0] == [T0 - 9000000, T0 - 9000000 + 3600, 6.0, 'target'] and one['trades'][1][2:] == [-3.0, 'stop'] and one['until'].timestamp() == T0
    asked = [b for p, b in rules.calls if p == '/v1/replay' and b.get('ends')][-1]
    assert asked['cost_pct'] == A.COST_PCT and asked['rules'][0]['entry']['one_at_a_time'] == 'coin' and asked['rules'][0]['hours'] == 168, 'counted as the figures beside it are'
    # one of them alone, in place of what was there
    db(store, "UPDATE edge_bff.strategy_past SET trades = '[]' RETURNING setup")
    job.run({'mode': 'PAST', 'setups': ['ai_336']}, engine.rules)
    assert {k: len(r['trades']) for k, r in kept().items()} == {('ai_354', ETH): 0, ('ai_354', BTC): 0, ('ai_336', CVX): 8, ('ai_336', ETH): 8}
    # an engine from before tells no end: nothing is written
    rules.ends_told = False
    with pytest.raises(SystemExit, match='deploy the asset-indicator-worker first'):
        job.run({'mode': 'PAST', 'setups': ['ai_354']}, engine.rules)
    assert len(kept()['ai_354', ETH]['trades']) == 0
    rules.ends_told = True
    # one that is put on the table brings its past with it
    job.run({'mode': 'ADD_OWN', 'files': ['rp_4']}, engine.rules)
    assert len(kept()['rp_4', HYPE]['trades']) == 8


def test_a_strategy_of_the_own_research_has_its_thesis_and_its_ways_out_are_the_rules_own(settings, store, worker, rules, journal, engine):
    """the user 2027-01-02: "thesis ini hanya untuk strategy private ya": the tab stands on those alone, and what ends a trade is read from the rule that trades"""
    job = the_job()
    job.run({'mode': 'ADD_OWN', 'files': sorted(S.THESIS)}, engine.rules)
    s = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, indicator_worker_url='http://rules', indicator_worker_key=KEY)
    with TestClient(create_app(s, store, FakeOrc())) as c:
        e, at = c.app.state.strategy, lambda: worker.now + 20      # noqa: E731
        e.client.transport, e.rules.transport, e.clock, e.keeper.clock, e.rules.clock = httpx.MockTransport(worker.handler), httpx.MockTransport(rules.handler), at, at, at
        q = '/api/strategy/v1/thesis?setup='
        assert c.get(q + 'rp_6').status_code == 401
        login(c)
        assert c.get(q + 'rp_6').status_code == 503, 'no engine has answered yet'
        e.once()
        told = {x['id'] for x in c.get('/api/strategy/v1/state').json()['setups'] if x.get('thesis')}
        assert told == set(S.THESIS) and len(told) == 10
        for name in told:
            rule, got = json.loads((ROOT / f'scripts/strategy/rules/{name}.json').read_text()), c.get(q + name)
            assert got.status_code == 200 and got.json() == {**S.THESIS[name], 'outs': {'timeframe': rule['entry']['timeframe'], 'stop_atr': rule['entry']['stop_atr'], 'target_atr': rule['entry']['target_atr'], 'hours': rule['hold_hours']}}, name
        assert c.get(q + 'rp_6', headers={'if-none-match': c.get(q + 'rp_6').headers['etag']}).status_code == 304


def test_the_statistics_join_the_past_and_papers_own_trades(settings, store, worker, rules, journal, engine):
    """the past up to the moment Paper began with it, and every trade of Paper from then on, as soon as it is over; one that was open at that moment is in neither"""
    began = T0 - 86400
    watched_since(store, began)
    db(store, 'DELETE FROM edge_bff.strategy_past RETURNING setup')
    past = [[began - 900000, began - 800000, 5.1, 'target'], [began - 700000, began, -2, 'stop'], [began - 600, began + 600, 9, 'time'], [began + 7200, began + 9000, 9, 'target']]
    db(store, "INSERT INTO edge_bff.strategy_past(setup, version, ticker, since, until, trades, source) VALUES ('ai_354', 1, %s, to_timestamp(%s), to_timestamp(%s), %s, 'EDGE') RETURNING setup", ETH, began - 9e6, T0, json.dumps(past))
    rules.signal('ai_354', ETH)
    engine.once()
    step(worker, engine, 2)
    s = dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY, indicator_worker_url='http://rules', indicator_worker_key=KEY)
    with TestClient(create_app(s, store, FakeOrc())) as c:
        e, at = c.app.state.strategy, lambda: worker.now + 20      # noqa: E731
        e.client.transport, e.rules.transport, e.clock, e.keeper.clock, e.rules.clock = httpx.MockTransport(worker.handler), httpx.MockTransport(rules.handler), at, at, at
        q = f'/api/strategy/v1/stats?ticker={ETH}&setup=ai_354'
        assert c.get(q).status_code == 401
        login(c)
        e.once()
        got = c.get(q)
        assert got.status_code == 200 and got.json() == {'since': began - 9000000, 'source': 'EDGE', 'paper_from': began, 'past': past[:2], 'paper': []}, 'the one that is open is not over'
        assert c.get(q, headers={'if-none-match': got.headers['etag']}).status_code == 304
        rules.ends['ai_354'] = {'t': worker.candle + 300, 'price': 55.0, 'why': 'target'}
        step(worker, e)
        mine = c.get(q).json()['paper']
        assert len(mine) == 1 and mine[0][3] == 'target' and abs(mine[0][2] - 9.8) < .01 and mine[0][1] > mine[0][0] > began, mine
        # not counted on this coin yet; a strategy of Merah; what is not there
        assert c.get(f'/api/strategy/v1/stats?ticker={BTC}&setup=ai_354').json() == {'since': None, 'source': None, 'paper_from': began, 'past': None, 'paper': []}
        assert c.get(f'/api/strategy/v1/stats?ticker={HYPE}&setup=merah_a').json()['past'] is None
        for bad in (f'?ticker={ETH}&setup=ai_1', '?ticker=CRYPTO:NONE&setup=ai_354', '', f'?ticker={ETH}'):
            assert c.get('/api/strategy/v1/stats' + bad).status_code == 404, bad
        # its sentence comes with the strategy, a new version of it too; one without has none
        about = {q['id']: q.get('about') for q in c.get('/api/strategy/v1/state').json()['setups']}
        assert about['ai_354'] == S.ABOUT['ai:tembus_20hari_ramai'] and about['merah_a'] == S.ABOUT['merah_a'] and about['ai_336'] is None
        # the thesis: of the owner's own research alone
        assert not any(q.get('thesis') for q in c.get('/api/strategy/v1/state').json()['setups'])
        assert c.get('/api/strategy/v1/thesis?setup=ai_354').status_code == 404 and c.get('/api/strategy/v1/thesis?setup=merah_a').status_code == 404 and c.get('/api/strategy/v1/thesis').status_code == 404
        # the page before its table: the rest goes on
        db(store, 'ALTER TABLE edge_bff.strategy_past RENAME TO strategy_past_away')
        try:
            assert c.get(q).status_code == 503 and c.get('/api/strategy/v1/state').status_code == 200
        finally:
            db(store, 'ALTER TABLE edge_bff.strategy_past_away RENAME TO strategy_past')


def test_what_merah_made_comes_from_a_file(engine, store, tmp_path, monkeypatch, capsys):
    job = the_job()
    (tmp_path / 'merah.json').write_text(json.dumps([{'setup': 'merah_a', 'version': 1, 'ticker': HYPE, 'since': T0 - 9000000, 'until': T0 - 90000, 'source': 'KuCoin', 'trades': [[T0 - 800000, T0 - 790000, 4.2, 'target']]}]))
    monkeypatch.setattr(job, 'PAST_FILES', tmp_path)
    job.run({'mode': 'PAST_FILE', 'files': ['merah']}, engine.rules)
    assert 'PAST merah_a HYPE [1, 100.0, 4.2, None, 4.2]' in capsys.readouterr().out
    assert engine.trades.stats(HYPE, 'merah_a', 1)['past'] == [[T0 - 800000, T0 - 790000, 4.2, 'target']]
