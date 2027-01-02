"""EXEC-STRATEGY-ENGINE UD1179: a person moves the stop and the target of an open paper trade (app/strategy.py `move`), and the two statistics, Original by the rule and Adjusted as it really ended. The engine is the fake worker of test_strategy.py,
which here follows each trade it is asked over candles moved by hand. Prices are made up."""
import dataclasses
import random

from fastapi.testclient import TestClient
import httpx
import pytest

from app import strategy as S
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import db
from test_edge import login
from test_strategy import HYPE, KEY, T0, Worker, real_worker, trades, watched_since
from test_strategy import engine, told  # noqa: F401 - fixtures

DAY = 86400


class Market(Worker):
    """The worker with candles: it ends what it is asked about at the first touch, the stop before the target, from `held.entry_t` on, as both engines do."""

    def __init__(self):
        super().__init__()
        self.bars, self.side, self.levels = {}, 'long', (1.0, 6.0)

    def bar(self, lo, hi, close=None):
        """One more closed candle; its price stands at `close`."""
        self.bars[self.candle + 300] = (lo, hi, close or (lo + hi) / 2)
        self.price = close or (lo + hi) / 2
        self.step()

    def ended(self, h):
        q = 1 if h['side'] == 'long' else -1
        for t, (lo, hi, close) in sorted(self.bars.items()):
            if t < h['entry_t']:
                continue
            bad, good = (lo, hi) if q > 0 else (hi, lo)
            if q * (bad - h['stop']) <= 0:
                return {'t': t + 300, 'price': h['stop'], 'why': 'stop'}
            if h['target'] is not None and q * (good - h['target']) >= 0:
                return {'t': t + 300, 'price': h['target'], 'why': 'target'}
            if t + 300 >= h['until']:
                return {'t': t + 300, 'price': close, 'why': 'time'}
        return None

    def handler(self, request):
        r = super().handler(request)
        if request.url.path != '/v1/exchange' or self.down or self.answer is not None:
            return r
        out = r.json()
        for a, t in zip(out['trades'], self.calls[-1][1]['trades']):
            q = 1 if self.side == 'long' else -1
            if e := a.get('entry'):
                p = self.opens.get(e['t'], e['price'])
                a['entry'] = e = {**e, 'price': p, 'stop': p * (1 - q * self.levels[0] / 100), 'target': p * (1 + q * self.levels[1] / 100), 'emergency': None, 'close_tf': 'touch'}
            h = t['held'] or e and {'side': self.side, 'entry_t': e['t'], 'stop': e['stop'], 'target': e['target'], 'until': e['until']}
            if h and (z := self.ended(h)):
                a['end'] = z
        return httpx.Response(200, json=out)

    opens = {}


@pytest.fixture
def worker():
    return Market()


def bought(engine, worker, setup='merah_a'):
    """A long at 100, stop 99, target 106, on the candle that is open now"""
    worker.signal(setup)
    engine.once()
    worker.opens = {**worker.opens, worker.candle + 300: 100.0}
    worker.bar(99.5, 100.5, 100.0)
    engine.once()
    t = trades(engine.keeper.store)[-1]
    assert (t['status'], t['entry'], t['stop'], t['target']) == ('open', 100, 99, 106)
    return t['trade_id']


def coin(price):
    return {'price': price, 'decimals': 2}


def move(engine, i, stop, target):
    t = engine.trades.move(i, (stop, target), next(t for t in engine.got['tickers'] if t['ticker'] == HYPE), engine.clock)
    engine.once()
    return t


def levels_written(engine, i, stop, target):
    return S.levels_of(engine.trades.move(i, (stop, target), coin(100.0), engine.clock))


def stats(engine, setup='merah_a'):
    return engine.trades.stats(HYPE, setup, 1)


def rule(store):
    return db(store, 'SELECT * FROM edge_bff.strategy_rule_trades ORDER BY trade_id')


def test_a_moved_stop_holds_from_the_next_candle_and_the_rule_is_followed_on(engine, worker, store, told):
    i = bought(engine, worker)
    worker.bar(100, 104, 103.0)
    engine.once()
    assert 'rule' not in engine.state()['running'][0] and stats(engine)['paper'] == [] and 'real' not in stats(engine)
    move(engine, i, 102.0, 108.0)
    o, = engine.state()['running']
    since = worker.candle + 600
    assert (o['stop'], o['target'], o['rule']) == (102, 108, {'stop': 99, 'target': 106, 'since': since}) and 'rule_over' not in o
    assert o['risk_usd'] == 0 and engine.state()['totals']['risk_usd'] == 0, 'the stop locks in a profit: nothing is lost where it is hit'
    assert round(o['result_r'], 6) == 2.8, 'its R is read from the stop of its rule'
    assert trades(store)[0]['stop'] == 99, "the trade's own row keeps the levels of its rule"
    asked = worker.calls[-1][1]['trades']
    assert [(a['held']['entry_t'], a['held']['stop'], a['held']['target']) for a in asked] == [(T0, 99, 106), (since, 102, 108), (T0, 99, 106)] and len({a['id'] for a in asked}) == 3
    worker.bar(101.0, 103.5, 103.0)                       # the candle the move was made in: its low lies under the new stop, which does not hold yet
    engine.once()
    assert trades(store)[0]['status'] == 'open'
    worker.bar(101.5, 103.0, 101.6)
    engine.once()
    t, = trades(store)
    assert (t['status'], t['ended_by'], t['exit'], round(t['result_pct'], 6), round(t['result_r'], 6)) == ('closed', 'stop', 102, 1.8, 1.8) and S.secs(t['ended_at']) == since + 300
    assert [p['name'] for _, p in told if 'closed' in p['name']] == ['Merah A closed, +1.80%']
    r, = rule(store)
    assert r['status'] == 'open'
    assert stats(engine) | {'since': 0, 'paper_from': 0} == {'since': 0, 'source': None, 'paper_from': 0, 'past': None, 'paper': [], 'real': [[T0, since + 300, 1.8, 'stop']], 'moved': 1, 'of': 1, 'half': 1}
    was = engine.state()['over']
    worker.bar(101.0, 106.5, 106.2)
    engine.once()
    got = stats(engine)
    assert got['paper'] == [[T0, worker.candle + 300, 5.8, 'target']] and got['real'] == [[T0, since + 300, 1.8, 'stop']] and (got['moved'], got['of'], got['half']) == (1, 1, 0)
    assert engine.state()['over'] != was, 'the page reads its Stats anew'
    assert round(engine.trades.record()['merah_a']['expectancy'], 6) == 5.8, 'against its backtest stands what the rule made'
    assert round(engine.state()['totals']['balance'], 2) == round(1000 + trades(store)[0]['size_usd'] * .018, 2), 'the account holds what really came of it'
    assert sum('closed' in p['name'] for _, p in told) == 1, 'the trade of the rule alone is told to nobody'
    worker.bar(90, 91, 90.5)
    engine.once()
    assert worker.calls[-1][1]['trades'] == [] and rule(store)[0]['ended_by'] == 'target'


def test_the_old_stop_holds_until_then(engine, worker, store):
    i = bought(engine, worker)
    move(engine, i, 95.0, 106.0)
    worker.bar(98.5, 100.2, 99.5)
    engine.once()
    t, = trades(store)
    assert (t['status'], t['exit']) == ('closed', 99), 'the old stop was touched in the candle the move was made in'
    got = stats(engine)
    assert got['paper'] == got['real'] and (got['moved'], got['half']) == (0, 0) and 'rule' not in S.trade_out(engine.trades.over()[0])


def test_a_level_is_moved_again_and_back(engine, worker, store):
    i = bought(engine, worker)
    move(engine, i, 98.0, 106.0)
    move(engine, i, 97.0, 107.0)
    assert [(m['stop'], m['target']) for m in db(store, 'SELECT * FROM edge_bff.strategy_moves')] == [(97, 107)], 'two in one candle are one'
    o, = engine.state()['running']
    assert (o['stop'], round(o['risk_usd'], 2)) == (97, 60), 'three times as far is three times the risk'
    worker.bar(99.2, 101, 100.0)
    engine.once()
    move(engine, i, 99.0, 106.0)
    o, = engine.state()['running']
    assert levels_written(engine, i, 98.0, 106.004) == (98, 106) and levels_written(engine, i, 99.003, 106.0) == (99, 106), 'a price typed as the page writes the one of its rule is that one'
    assert 'rule' not in o and (o['stop'], o['target'], round(o['risk_usd'], 6)) == (99, 106, 20), 'put back where its rule has it, it is its rule\'s again: adjusted no more (ERRORS M2091)'
    worker.bar(99.5, 101, 100.0)
    worker.bar(98.9, 101, 100.0)
    engine.once()
    got = stats(engine)
    assert got['paper'] == got['real'] and got['real'][0][3] == 'stop' and got['moved'] == 0
    with pytest.raises(S.LayoutError) as e:
        engine.trades.move(i, (98.0, 106.0), coin(100.0), engine.clock)
    assert e.value.status == 409 and 'is over' in e.value.error['message']


def test_put_back_after_its_rule_was_out_it_stays_adjusted(engine, worker, store):
    """Its levels are its rule's again, but by the rule it is over: it is another trade still, and the page and Stats say so."""
    i = bought(engine, worker)
    move(engine, i, 95.0, 106.0)
    worker.bar(99.5, 100.5, 100)
    worker.bar(98.5, 100.5, 100)
    engine.once()
    move(engine, i, 99.0, 106.0)
    o, = engine.state()['running']
    assert o['rule']['stop'] == o['stop'] == 99 and o['rule_over']
    worker.bar(99.5, 107, 106)
    engine.once()
    got = stats(engine)
    assert [q[3] for q in got['paper']] == ['stop'] and [q[3] for q in got['real']] == ['target'] and got['moved'] == 1


def test_an_answer_about_levels_that_were_moved_since_is_not_taken(engine, worker, store):
    i = bought(engine, worker)
    worker.bar(99.5, 103, 102.0)
    engine.once()
    move(engine, i, 101.0, 106.0)
    worker.bar(101.5, 103, 102.0)                         # the new stop holds from the next candle on; it is moved once more in that one, while the engine was asked with the stop at 101
    t = engine.trades.running()[0][0]
    asked = {a['id']: {'id': a['id']} for a in S.asks_of(t)}
    asked[S.asks_of(t)[1]['id']]['end'] = {'t': worker.candle + 600, 'price': 101.0, 'why': 'stop'}
    assert S.answer_of(t, asked)['end']['price'] == 101
    later = {**t, 'moves': [[t['moves'][0][0], 100.5, 106.0]]}
    assert 'end' not in S.answer_of(later, asked) and S.answer_of(later, {}) is None


def test_what_cannot_stand(engine, worker, store):
    i = bought(engine, worker)
    price = 100.0

    def refused(stop, target, at=price):
        with pytest.raises(S.LayoutError) as e:
            engine.trades.move(i, (stop, target), coin(at), engine.clock)
        return e.value.status, e.value.error['message']
    assert refused(100.0, 106) == (422, 'The price is 100.00. A stop of this trade stands under it.') and refused(101, 106)[0] == 422
    assert refused(99, 100) == (422, 'The price is 100.00. A target of this trade stands over it.')
    for bad in (None, 0, -1, True, '99', float('nan'), float('inf')):
        assert refused(bad, 106) == (422, 'Write a price.')
    assert refused(99, None)[0] == 422 and refused(98, 106, None)[0] == 503
    db(store, 'UPDATE edge_bff.strategy_trades SET emergency = 98 RETURNING 1')
    assert refused(98, 106) == (422, 'The emergency stop at 98.00 stays where it is: the stop stands between it and the price.')
    # a stop that waits for the close of its hour: the price lies under it for a while, and the target is moved all the same
    assert S.levels_of(engine.trades.move(i, (99, 107), coin(98.7), engine.clock)) == (99, 107)
    assert refused(98.8, 107, 98.7)[0] == 422 and db(store, 'SELECT count(*) AS n FROM edge_bff.strategy_moves')[0]['n'] == 1
    with pytest.raises(S.LayoutError) as e:
        engine.trades.move(999, (99, 107), coin(100.0), engine.clock)
    assert e.value.status == 404
    short = {'side': 'short', 'close': 100.0, 'stop': 101.0, 'target': 94.0, 'emergency': None, 'moves': None}
    S.checked_levels(short, (100.5, 99.0), coin(100.0))
    for put in ((99.9, 94.0), (101.0, 100.2)):
        with pytest.raises(S.LayoutError):
            S.checked_levels(short, put, coin(100.0))


def test_a_signal_passed_over_for_a_moved_trade_is_counted_in_original(engine, worker, store, told):
    i = bought(engine, worker)
    move(engine, i, 90.0, 106.0)
    worker.bar(99.5, 100.5, 100)
    worker.bar(98.5, 100.5, 99.5)                         # by the rule it is over here
    engine.once()
    assert rule(store)[0]['status'] == 'closed' and trades(store)[0]['status'] == 'open' and engine.state()['running'][0]['rule_over']
    worker.signal('merah_a', close=99.5)
    engine.once()
    a, b = trades(store)
    assert (b['status'], b['skipped_for']) == ('skipped', 'already_open') and [r['status'] for r in rule(store)] == ['closed', 'entering']
    worker.opens = {**worker.opens, worker.candle + 300: 100.0}
    worker.bar(99.5, 103, 102)
    engine.once()
    r = rule(store)[1]
    assert (r['status'], r['entry'], r['stop'], r['target'], round(r['size_usd'], 2)) == ('open', 100, 99, 106, round(trades(store)[0]['size_usd'], 2))
    worker.bar(102, 107, 106.5)
    engine.once()
    got = stats(engine)
    assert [q[2:] for q in got['paper']] == [[-1.2, 'stop'], [5.8, 'target']] and [q[2:] for q in got['real']] == [[5.8, 'target']]
    assert (got['moved'], got['of'], got['half']) == (1, 2, 0)
    assert not any('closed' in p['name'] and '-' in p['name'] for _, p in told) and sum(p['name'].endswith('buy signal') for _, p in told) == 2


def test_a_trade_paper_took_only_because_the_one_before_was_cut_short_is_in_adjusted_alone(engine, worker, store):
    i = bought(engine, worker)
    worker.bar(99.5, 103, 102)
    engine.once()
    move(engine, i, 101.0, 106.0)
    worker.bar(101.5, 103, 102)
    worker.bar(100.5, 102.5, 101.5)
    engine.once()
    assert trades(store)[0]['status'] == 'closed'
    worker.signal('merah_a', close=101.5)
    engine.once()
    assert [r['status'] for r in rule(store)] == ['open', 'skipped'] and trades(store)[1]['status'] == 'entering'
    worker.opens = {**worker.opens, worker.candle + 300: 102.0}
    worker.bar(101.8, 103, 102.5)
    engine.once()
    j = trades(store)[1]['trade_id']
    move(engine, j, 101.5, 109.0)                          # moved itself: by the rule there is no such trade all the same
    worker.bar(102, 106.5, 106.2)
    worker.bar(106, 110, 109.5)
    engine.once()
    got = stats(engine)
    assert [q[3] for q in got['paper']] == ['target'] and [q[3] for q in got['real']] == ['stop', 'target'] and (got['moved'], got['of'], got['half']) == (2, 2, 0)


def test_the_loss_of_the_day_is_each_worlds_own(engine, worker, store):
    """A moved stop lost what the rule would not have: Paper stops for the day, the rule goes on."""
    i = bought(engine, worker)
    move(engine, i, 94.0, 106.0)
    worker.bar(99.6, 100.5, 100)
    db(store, 'UPDATE edge_bff.strategy_rule_trades SET stop = 90 RETURNING 1')          # of a rule whose own stop lies farther
    worker.bar(93, 100, 95)
    engine.once()
    assert trades(store)[0]['result_usd'] < -50
    worker.signal('merah_c', close=95.0)
    engine.once()
    assert trades(store)[1]['skipped_for'] == 'day_loss' and rule(store)[1]['status'] == 'entering'


def test_a_loss_and_an_entry_read_together_are_taken_in_the_order_of_their_signals(engine, worker, store):
    """By the rule the first trade ends in the very exchange in which the second goes in, and its loss closes the day: there is no second one by the rules, as there would be none had nobody moved the first."""
    engine.trades.change(lambda settings, paused: ({**settings, 'day_loss_pct': 1}, paused), S.settings_with_defaults(None, engine.got['setups']))
    i = bought(engine, worker)
    move(engine, i, 90.0, 106.0)
    worker.bar(99.5, 100.5, 100)
    worker.signal('merah_c')
    worker.levels = (5.0, 6.0)
    engine.once()
    worker.opens = {**worker.opens, worker.candle + 300: 100.0}
    worker.bar(98.9, 100.5, 99.5)
    engine.once()
    assert [t['status'] for t in trades(store)] == ['open', 'open'] and [r['status'] for r in rule(store)] == ['closed', 'skipped']


def test_figures_that_cannot_be_written_cost_no_other_trade(engine, worker, store):
    i = bought(engine, worker)
    move(engine, i, 98.0, 106.0)
    asked = S.asks_of(engine.trades.running()[0][0])
    for bad in ({'end': {'t': 'x', 'price': 99, 'why': 'stop'}}, {'end': {'price': 99}}, {'end': {'t': T0 + 300, 'price': -1, 'why': 'stop'}}):
        worker.answer = {'at': worker.now, 'setups': worker.setups, 'rows': [], 'signals': [], 'tickers': engine.got['tickers'], 'trades': [{'id': a['id'], **bad} for a in asked] + [{'id': f'r{i}', **bad}, {'id': ['x']}, 7]}
        engine.once()
        assert trades(store)[0]['status'] == 'open' and rule(store)[0]['status'] == 'open'


@pytest.mark.parametrize('side', ['long', 'short'])
def test_moves_at_random_end_as_a_count_by_hand_ends_them(store, side):
    """Trades over a random walk, each moved at random moments; what is stored is what a plain walk over the candles gives, with the levels that held in each."""
    rng, q = random.Random(7 if side == 'long' else 8), 1 if side == 'long' else -1
    ends = set()
    for n in range(40):
        entry, t0 = 100.0, 1_767_000_000 // 300 * 300 + n * DAY
        t = {'trade_id': n, 'side': side, 'entry_at': S.when(t0), 'entry': entry, 'stop': entry * (1 - q * .01), 'target': entry * (1 + q * .02), 'emergency': None, 'close_tf': 'touch', 'until_at': S.when(t0 + 60 * 300), 'moves': [], 'setup': 'x',
             'version': 1, 'ticker': HYPE, 'signal_at': S.when(t0 - 300), 'extreme': 99, 'atr': None}
        market, p, by_hand, over = Market(), entry, None, None
        held = (t['stop'], t['target'])
        for k in range(60):
            at, lo, hi = t0 + k * 300, p * (1 - rng.random() * .004), p * (1 + rng.random() * .004)
            p = rng.uniform(lo, hi)
            market.bars[at] = (lo, hi, p)
            for since, stop, target in t['moves']:
                held = (stop, target) if since == at else held
            bad, good = (lo, hi) if q > 0 else (hi, lo)
            by_hand = by_hand or (('stop', held[0]) if q * (bad - held[0]) <= 0 else ('target', held[1]) if q * (good - held[1]) >= 0 else ('time', p) if k == 59 else None) and \
                (at + 300, *(('stop', held[0]) if q * (bad - held[0]) <= 0 else ('target', held[1]) if q * (good - held[1]) >= 0 else ('time', p)))
            a = S.answer_of(t, {x['id']: {'id': x['id'], **({'end': z} if (z := market.ended(x['held'])) else {})} for x in S.asks_of(t)})
            if a.get('end'):
                over = (a['end']['t'], a['end']['why'], a['end']['price'])
                break
            if rng.random() < .15:                                      # moved while the next candle runs: it holds from the one after
                t['moves'] = [*t['moves'], [at + 600, p * (1 - q * rng.uniform(.001, .02)), p * (1 + q * rng.uniform(.001, .03))]]
        assert over == by_hand, n
        ends.add((over[1], bool(t['moves'])))
    assert {('stop', True), ('target', True)} <= ends


def walked(engine, worker, moving, rng):
    """Signals of four setups over a random walk, with at most two trades open at once; `moving`: now and then a trade that is open is moved. What the rules made of it, and what Paper did."""
    engine.trades.change(lambda settings, paused: ({**settings, 'max_open': 2, 'day_loss_pct': 2.5}, paused), S.settings_with_defaults(None, engine.got['setups']))
    hand, p, moves = random.Random(99), 100.0, 0
    for k in range(260):
        if rng.random() < .3:
            worker.signal(rng.choice(['merah_a', 'merah_c', 'merah_d', 'merah_e']), close=p)
        engine.once()
        lo, hi = p * (1 - rng.random() * .006), p * (1 + rng.random() * .006)
        worker.opens = {worker.candle + 300: p}
        p = rng.uniform(lo, hi)
        worker.bar(lo, hi, p)
        engine.once()
        for t in engine.kept['running'] if moving else ():
            if t['status'] == 'open' and hand.random() < .12:
                engine.trades.move(t['trade_id'], (p * (1 - hand.uniform(.002, .03)), p * (1 + hand.uniform(.002, .05))), coin(p), engine.clock)
                moves += 1
    return {k: stats(engine, k) for k in ('merah_a', 'merah_c', 'merah_d', 'merah_e')}, moves


def twice(engine, worker, store, seed):
    """The same market twice: once let be, once with trades moved at random: (what Stats says of each setup then, and then, how often was moved, the second engine, its worker)"""
    worker.levels = (1.0, 2.0)
    first, _ = walked(engine, worker, False, random.Random(seed))
    assert all('real' not in x for x in first.values()) and rule(store) == []
    db(store, 'TRUNCATE edge_bff.strategy_trades, edge_bff.strategy_engine, edge_bff.strategy_settings CASCADE; SELECT 1')
    again = Market()
    again.levels = (1.0, 2.0)
    e = S.Strategy(engine.settings, store, transport=httpx.MockTransport(again.handler), clock=lambda: again.now + 20)
    e.once()
    watched_since(store, T0 - DAY)
    second, moves = walked(e, again, True, random.Random(seed))
    return first, second, moves, again


@pytest.mark.parametrize('seed', [1, 2])
def test_original_is_paper_as_if_nobody_had_moved_anything(engine, worker, store, seed):
    """Original of the market in which trades were moved is Paper of the one in which none was, trade by trade: the signals one world passes over (a trade still open, two open at most, the loss of the day) and the other takes included."""
    first, second, moves, again = twice(engine, worker, store, seed)
    assert moves > 20 and {k: x['paper'] for k, x in second.items()} == {k: x['paper'] for k, x in first.items()} and sum(len(x['paper']) for x in first.values()) > 12
    assert any(x['real'] != x['paper'] for x in second.values()) and {r['status'] for r in rule(store)} >= {'closed', 'skipped'}
    asked = [a['id'] for a in again.calls[-1][1]['trades']]
    assert len(asked) == len(set(asked))


def test_the_route(settings, store, worker):
    with TestClient(create_app(dataclasses.replace(settings, strategy_worker_url='http://worker', strategy_worker_key=KEY), store, FakeOrc())) as c:
        e = c.app.state.strategy
        e.client.transport, e.clock = httpx.MockTransport(worker.handler), lambda: worker.now + 20
        e.keeper.clock, e.got, e.kept = e.clock, None, None
        put = lambda **body: c.post(S.BASE + '/levels', json=body, headers=h)      # noqa: E731
        h = login(c)
        assert put(id=1, stop=98, target=106).status_code == 503, 'nothing is read yet'
        e.once()
        watched_since(store, T0 - DAY)
        i = bought(e, worker)
        assert c.post(S.BASE + '/levels', json={'id': i, 'stop': 98, 'target': 106}).status_code == 403, 'without the token of the session'
        assert [put(id=x, stop=98, target=106).status_code for x in ('1', True, None, 999)] == [422, 422, 422, 404]
        r = put(id=i, stop=100.5, target=106)
        assert r.status_code == 422 and r.json()['error']['field'] == 'stop' and r.json()['error']['message'].startswith('The price is 100.00.')
        n = len(worker.calls)
        r = put(id=i, stop=98, target=107.5)
        assert r.status_code == 200 and r.json() == {'id': i, 'stop': 98, 'target': 107.5, 'since': worker.candle + 600}
        o, = c.get(S.BASE + '/state').json()['running']
        assert (o['stop'], o['target'], o['rule']['stop'], o['rule']['target']) == (98, 107.5, 99, 106) and len(worker.calls) == n, 'shown at once, before the next exchange'
        assert put(id=i, stop=98, target=107.5).json()['since'] == worker.candle + 600 and db(store, 'SELECT count(*) AS n FROM edge_bff.strategy_moves')[0]['n'] == 1
        worker.bar(99.2, 100, 99.5)
        worker.bar(97, 100, 99)
        e.once()
        got = c.get(S.BASE + '/stats', params={'ticker': HYPE, 'setup': 'merah_a'}).json()
        assert [x[2] for x in got['paper']] == [-1.2] and [x[2] for x in got['real']] == [-2.2] and got['moved'] == 1
        t, = c.get(S.BASE + '/trades').json()['trades']
        assert (t['stop'], t['rule']['stop'], t['status']) == (98, 99, 'closed')
        assert put(id=i, stop=97, target=107).status_code == 409


def test_with_the_real_worker(settings, store):
    """apps/strategy-worker on its made-up candles: the same walk let be, then with each open trade's stop and target drawn nearer once. Its own follow ends each pair of levels, and Original is the first walk again."""
    out = []
    for moving in (False, True):
        db(store, 'TRUNCATE edge_bff.strategy_trades, edge_bff.strategy_engine, edge_bff.strategy_settings CASCADE; SELECT 1')
        with real_worker() as (port, start):
            now, moved = {'t': start}, set()
            e = S.Strategy(dataclasses.replace(settings, strategy_worker_url=f'http://127.0.0.1:{port}', strategy_worker_key=KEY), store, clock=lambda: now['t'] + 20)  # noqa: B023
            e.once()
            watched_since(store, start - 30 * DAY)
            while True:
                r = httpx.post(f'http://127.0.0.1:{port}/step', timeout=30).json()
                now['t'] = r['now']
                e.once()
                for t in e.kept['running'] if moving else ():
                    shown = next(k for k in e.got['tickers'] if k['ticker'] == t['ticker'])
                    if t['status'] == 'open' and t['trade_id'] not in moved and t['stop'] < shown['price'] < (t['target'] or 1e9):
                        moved.add(t['trade_id'])
                        e.trades.move(t['trade_id'], ((t['stop'] + 3 * shown['price']) / 4, t['target'] and (t['target'] + 3 * shown['price']) / 4), shown, e.clock)
                if r['end']:
                    break
            out.append({s['id']: {**stats(e, s['id']), 'paper_from': None} for s in e.got['setups']})
    first, second = out
    assert {k: x['paper'] for k, x in second.items()} == {k: x['paper'] for k, x in first.items()} and any(x['paper'] for x in first.values())
    assert sum(x.get('moved', 0) for x in second.values()) > 0 and any(x.get('real') and x['real'] != x['paper'] for x in second.values())
