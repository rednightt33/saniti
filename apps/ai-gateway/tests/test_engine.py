"""The engine on a made-up market that is moved candle by candle, with a real PostgreSQL and the engine's own login. The clock is the market's."""
import asyncio
import contextlib
import json
from datetime import datetime, timedelta, timezone

import httpx
import psycopg
import pytest
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from starlette.testclient import TestClient

from app.config import EngineSettings
from app.engine import main as M, state
from app.engine.caller import Caller
from app.pool import pool
from app.replayed import line_of
from app.worker import Unavailable
from fake_worker import CATALOG

A, B, KEY = 'CRYPTO:BTC', 'CRYPTO:HYPE', 'k' * 32
SECONDS = {'5m': 300, '1h': 3600}
T0 = int(datetime(2026, 12, 28, 3, 0, tzinfo=timezone.utc).timestamp())        # 10:00 WIB


class Market:
    """asset-indicator-worker's answers: closed 5-minute candles per coin, and sheets with the readings a test sets"""
    def __init__(self):
        self.longer, self.now, self.bars, self.readings, self.down, self.gone, self.rate = {}, T0, {}, {}, False, set(), None
        self.behind = {}                                   # {coin: seconds its newest close comes later}
        self.quiet = {}                                    # {coin nobody trades: when something of its contract came last, None: it comes with the candles of the others}
        self.live = {}                                     # {coin: its price at this moment}; else that of the candle that closed last
        self.unusual = {}                                  # {coin: what became very unusual at its newest 15-minute close}
        self.stuck = set()                                 # coins whose price feed stands still while their contract goes on
        self.rate_late, self.unlisted = 0, set()           # seconds a candle's funding rate comes after its price; coins that left the list
        for t in (A, B):
            self.bars[t] = [(T0 - 300 * i, 100., 100., 100., 100.) for i in range(3, 0, -1)]

    def clock(self):
        self.read = getattr(self, 'read', 0) + 1           # as a clock does, it goes on while a look is made: one that stood still hid that a new AI was never called (2026-12-28)
        return self.now + self.read * 1e-6

    def tick(self, o=None, h=None, l=None, c=None, ticker=A):
        """the next candle closes; the other coin stands still"""
        for t, b in self.bars.items():
            if t in self.quiet:
                continue
            p = b[-1][4]
            b.append((self.now, *((o or p, h or max(o or p, c or p), l or min(o or p, c or p), c or o or p) if t == ticker else (p,) * 4)))
        self.now += 300

    def ok(self, ticker):
        if self.down or ticker in self.gone:
            raise Unavailable('The indicator service does not answer.')

    async def history(self, ticker, tf, keys, candles=None):
        self.ok(ticker)
        b = self.bars[ticker][-candles:]
        return {'t': [x[0] for x in b], **{k: [x[i + 1] for x in b] for i, k in enumerate(('open', 'high', 'low', 'close'))}, 'columns': {'dv_funding.rate': [None if x[0] + 300 + self.rate_late > self.now else self.rate for x in b]}}

    async def price(self, ticker):
        self.ok(ticker)
        return self.live.get(ticker) or self.bars[ticker][-1][4]

    async def sheet(self, ticker, tfs):
        self.ok(ticker)
        b, s = self.bars[ticker], {'5m': 300, '1h': 3600}[tfs[0]]
        done = [x for x in b if x[0] + 300 <= self.now // s * s] or b[:1]
        return {'price': b[-1][4], 'frames': [{'tf': tfs[0], 'fresh': True, 'closed_at': self.now // s * s, 'candle': {'close': done[-1][4]}, 'readings': self.readings.get(ticker, {})}, *({'tf': tf, 'readings': self.longer.get(tf, {})} for tf in tfs[1:])]}

    async def catalog(self):
        self.ok(None)
        return CATALOG

    def judged(self, a, ticker):
        """the price against its level at the closes since `after`, as asset-indicator-worker answers (its tests/alarm-live.test.ts)"""
        tf, now = SECONDS[a['timeframe']], self.now - self.behind.get(ticker, 0)

        def at(when):
            p = [x[4] for x in self.bars[ticker] if x[0] + 300 <= when]
            each = [bool(p) and (p[-1] > c['level'] if c['op'].endswith('above') else p[-1] < c['level']) for c in a['conditions']]
            return each, p[-1] if p else None

        def close(when):
            (each, price), (before, _) = at(when), at(when - tf)
            crossed = [e and (not c['op'].startswith('crosses') or not b) for e, b, c in zip(each, before, a['conditions'])]
            met = all if a['match'] == 'all' else any
            return {'at': when, 'met': met(crossed), 'was': met(before), 'each': crossed, 'now': [price] * len(each)}
        newest = now // tf * tf
        return {'ticker': ticker, 'waits': newest < self.now // tf * tf, 'closes': [close(t) for t in range(newest - 5 * tf, newest + 1, tf) if t == newest or a.get('after') is not None and t > a['after']]}

    async def check(self, alarms):
        self.ok(None)
        return {a['id']: {'id': a['id'], 'coins': [], 'error': 'nope is not an output of the catalog.'} if a['conditions'][0]['indicator'] == 'nope' else
                {'id': a['id'], 'coins': [self.judged(a, t) for t in a['tickers'] or self.bars if t not in self.gone]} for a in alarms}

    async def became(self, tickers, tf):
        self.ok(None)
        return [{'ticker': t, 'waits': False, 'became': [], **self.unusual[t]} for t in tickers if t in self.unusual]

    async def replay(self, ticker, tf, rules, cost_pct, least_reward, grid=None):
        self.asked = [*getattr(self, 'asked', []), (ticker, tf, [(r['id'], r['hours']) for r in rules], cost_pct, least_reward)]
        self.last_entry = rules[-1]['entry']
        self.ok(ticker)
        return [{'id': r['id'], **self.said[ticker]} for r in rules]

    async def past(self, tickers, tf):
        return {t: {'tf': tf, 'past': 2160, 'first': T0 - 90 * 86400, 'reach': {'from': T0 - 400 * 86400, 'begins': {}}} for t in tickers}

    async def map(self):
        self.ok(None)
        return [{'ticker': t, 'error': 'not read yet'} if t in self.gone else
                {'ticker': t, 'price': b[-1][4], 'heard_at': (self.quiet[t] or max(x[-1][0] for x in self.bars.values()) + 300) if t in self.quiet else b[-1][0] + 300, 'change': {'24h': 1.5}, 'trend': [x[4] for x in b[-25:]], 'frames': [{'tf': '5m', 'closed_at': b[-1][0] + 300, 'fresh': t not in self.stuck}, {'tf': '1h', 'closed_at': 0, 'fresh': False}]} for t, b in self.bars.items() if t not in self.unlisted]

    async def close(self):
        pass


class Claude:
    """the scheduled task's address"""
    def __init__(self):
        self.calls, self.answer = [], lambda n: httpx.Response(200, json={'claude_code_session_url': f'https://claude.ai/code/session_{n}'})

    def handler(self, request):
        assert request.url == 'https://api.anthropic.com/v1/claude_code/routines/trig_0123456789/fire' and request.headers['authorization'] == 'Bearer ' + 't' * 30
        self.calls.append(json.loads(request.content)['text'])
        return self.answer(len(self.calls))


class Stand:
    def __init__(self, database, trader):
        self.db, self.trader, self.m, self.claude = database, trader, Market(), Claude()
        self.s = EngineSettings(database['engine'], 'http://w', 'w' * 32, KEY, (trader,), {trader: ('trig_0123456789', 't' * 30)})
        self.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason) VALUES (%s, 'idea', 1, 'active', 'rules of twenty letters', 'reason of twenty letters')", trader)
        self.strategy = self.rows('SELECT strategy_id FROM ai_trader.strategy WHERE trader = %s', trader)[0]['strategy_id']
        self.start()

    def start(self):
        """a new process on the same database"""
        self.e = M.Engine(self.s, worker=self.m, caller=Caller(self.s.tasks, httpx.MockTransport(self.claude.handler)), clock=self.m.clock)

    def rows(self, statement, *args):
        with psycopg.connect(self.db['owner'], row_factory=dict_row) as c:
            return c.execute(statement, args).fetchall()

    def sql(self, statement, *args):
        with psycopg.connect(self.db['owner'], autocommit=True) as c:
            c.execute(statement, args)

    def look(self):
        async def one():
            await self.e.prices(60)
            return await self.e.desk.look(self.trader, (await self.e.alarms()).get(self.trader, ()))
        return self.do(one)

    def study(self):
        self.do(lambda: self.e.desk.study.once())

    def do(self, what):
        async def run():
            await self.e.pool.open()
            try:
                return await what()
            finally:
                await self.e.pool.close()
                self.e.pool = self.e.desk.pool = pool(self.s.database_url, '')
        return asyncio.run(run())

    def decide(self, action, ticker=A, side=None, stop=None, target=None, risk=1.0, check=None, ago=0, by_rule=None, trade=None, near=(None, None), at=None, hours=None):
        """as the gateway writes one: a close or an adjust names its trade, the newest of the coin where the test names none"""
        price = self.m.bars[ticker][-1][4]
        alive = action != 'open' and self.rows("SELECT trade_id FROM ai_trader.trade WHERE trader = %s AND ticker = %s AND status IN ('entering', 'open') ORDER BY trade_id DESC LIMIT 1", self.trader, ticker)
        self.sql('INSERT INTO ai_trader.decision (trade_id, trader, created_at, action, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, reasons, next_check_minutes, by_rule, near_stop_pct, near_target_pct, enter_at, enter_until) VALUES (%s, %s, to_timestamp(%s), %s, %s, %s, %s, %s, '
                 'to_timestamp(%s), %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)', trade or (alive[0]['trade_id'] if alive else None), self.trader, self.m.now + 1 - ago, action, ticker, side, self.strategy if action == 'open' else None, price, self.m.now, stop, target, risk if action == 'open' else None,
                 'reasons of twenty letters', check, by_rule, *near, at, hours and datetime.fromtimestamp(self.m.now + 1 - ago + hours * 3600, timezone.utc))
        self.m.now += 2

    def hand(self, check=None, saw='Nothing stands out on any coin.', watch=()):
        """the end of a call: its handoff"""
        self.sql('INSERT INTO ai_trader.handoff (trader, created_at, saw, watch, next_check_minutes) VALUES (%s, to_timestamp(%s), %s, %s, %s)', self.trader, self.m.now + 1, saw, Jsonb(list(watch)), check)
        self.m.now += 2

    def alarm(self, name='near', level=105., op='above', tf='5m', coins=(A,), quiet=5, once=False, status='active', match='all', more=(), indicator='price'):
        self.sql('INSERT INTO ai_trader.alarm (trader, created_at, name, version, status, tickers, timeframe, match, conditions, quiet_minutes, once, reason, past) SELECT %s, to_timestamp(%s), %s, coalesce(max(version), 0) + 1, %s, %s::text[]::ai_trader.ticker[], '
                 '%s, %s, %s, %s, %s, %s, \'{"days": 93, "calls": 28, "per_day": 0.3}\' FROM ai_trader.alarm WHERE trader = %s AND name = %s', self.trader, self.m.now, name, status, list(coins) if coins else None, tf, match,
                 Jsonb([{'indicator': indicator, 'output': None, 'compare': 'value', 'op': op, 'level': x} for x in (level, *more)]), quiet, once, 'to look at it', self.trader, name)

    @contextlib.contextmanager
    def page(self):
        """what the owner's page asks: page(path, body?) -> (status, answer)"""
        with TestClient(M.create_app(self.s, engine=self.e, loop=False)) as c:
            def ask(path, body=None):
                r = c.get(path, headers={M.KEY_HEADER: KEY}) if body is None else c.post(path, headers={M.KEY_HEADER: KEY}, json=body)
                return r.status_code, r.json()
            yield ask
        self.start()

    def step(self, *a, n=1, **k):
        """to the next candle's close, and the engine looks"""
        got = None
        for _ in range(n):
            self.m.now = self.m.now // 300 * 300
            self.m.tick(*a, **k)
            self.m.now += 5
            got = self.look()
            if self.rows('SELECT 1 AS x FROM ai_trader.decision d WHERE d.trader = %s AND d.by_edge AND NOT EXISTS (SELECT 1 FROM ai_trader.handled h WHERE h.decision_id = d.decision_id)', self.trader):
                self.m.now += 10                            # its next look: what EDGE decided itself is made an order then, long before the next candle
                got = self.look() or got
        return got

    def taken(self):
        """the decision is seen, and the candle that runs while it is made closes: the next one is the trade's first"""
        self.look()
        return self.step()

    @property
    def trade(self):
        return self.rows('SELECT * FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id DESC LIMIT 1', self.trader)[0]

    @property
    def words(self):
        return self.rows('SELECT words FROM ai_trader.handled WHERE trader = %s ORDER BY decision_id DESC LIMIT 1', self.trader)[0]['words']

    def set(self, **k):
        for name, v in k.items():
            self.sql(f'UPDATE ai_trader.account SET {name} = %s WHERE trader = %s', v, self.trader)


@pytest.fixture
def stand(database, request):
    s = Stand(database, 't-' + str(abs(hash(request.node.name)) % 10 ** 9))
    assert s.look() == ['This is your first call']
    s.hand(check=10_000)
    s.look()
    s.claude.calls.clear()
    return s


RANG = 'Your alarm "near" rang at the 5m close of '


def test_an_alarm_rings_when_it_becomes_true_and_stays(stand):
    stand.alarm()
    assert stand.look() is None and stand.step(100, 104, 100, 104) is None
    [why] = stand.step(104, 107, 104, 106)
    assert why.startswith(RANG) and why.endswith('UTC: BTC Price 106') and why in stand.claude.calls[-1]
    stand.hand(check=10_000)
    assert stand.step(106, 108, 106, 107, n=3) is None, 'true all the while: not new'
    assert stand.step(107, 107, 104, 104) is None and stand.step(104, 109, 104, 109), 'false and true again: it rings again, with nobody setting it anew'
    rings = stand.rows('SELECT * FROM ai_trader.alarm_ring WHERE trader = %s ORDER BY ring_id', stand.trader)
    assert [r['run_id'] for r in rings] == [r['run_id'] for r in stand.rows("SELECT run_id FROM ai_trader.run WHERE trader = %s AND reasons::text LIKE '%%alarm%%' ORDER BY 1", stand.trader)] and len(rings) == 2


@pytest.mark.parametrize('table', ['account', 'strategy', 'trade'])
def test_a_table_that_changes_does_not_stop_the_engine(stand, table):
    """2026-12-29 (ERRORS M1697): the columns of a table changed while the engine held it open, and every look failed until it was started again"""
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()

    async def looks():
        see = lambda: stand.e.desk.look(stand.trader, ())                    # noqa: E731
        for _ in range(8):                                 # on one connection, as often as a driver needs to keep a statement on the server
            await see()
        stand.sql(f'ALTER TABLE ai_trader.{table} ADD COLUMN later integer')
        for _ in range(8):
            await see()
        stand.sql(f'ALTER TABLE ai_trader.{table} DROP COLUMN later')
        await see()
    stand.do(looks)


def test_no_text_is_too_long_for_a_call_or_a_stop(stand):
    """a second reading of 2026-12-28: ten rings of an alarm on eleven coins were longer than the column of a call's reasons, so nobody was called again, and at last no stop was followed"""
    for i in range(9):
        stand.m.bars[f'CRYPTO:COIN{i}'] = list(stand.m.bars[A])
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    stand.set(calls_per_day=1)                             # used up by the first call: the rings gather
    for i in range(10):
        stand.alarm(f'{i} ' + 'x' * 58, coins=None, level=100. + i / 100, more=[100. + i / 100] * 5)

    def every(p):
        stand.m.now = stand.m.now // 300 * 300
        for b in stand.m.bars.values():
            b.append((stand.m.now, p, p, p, p))
        stand.m.now += 305
        return stand.look()
    for _ in range(4):
        assert every(101.) is None and every(100.) is None
    assert len(stand.rows('SELECT 1 AS x FROM ai_trader.alarm_ring WHERE trader = %s AND run_id IS NULL', stand.trader)) == 40
    every(94.)
    assert stand.trade['ended_by'] == 'gap', 'the stop is followed whatever rings'
    with stand.page() as page:
        assert page('/v1/call', {'trader': stand.trader, 'message': 'é' * 1000})[0] == 200
    [owner, stop, before, *newest] = stand.look()
    assert owner.endswith('é' * 1000) and 'the stop was passed' in stop and before.startswith('Before that, while you could not be called: "') and 'rang 4 times' in before and 1 <= len(newest) <= 8 and all(x in stand.claude.calls[-1] for x in (owner, stop, before, *newest))
    assert stand.rows('SELECT 1 AS x FROM ai_trader.alarm_ring WHERE trader = %s AND run_id IS NULL', stand.trader) == []


def test_what_fails_beside_the_trades_leaves_them_alone(stand, monkeypatch):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)

    async def broken(*_):
        raise psycopg.errors.QueryCanceled('too slow')
    monkeypatch.setattr(stand.e.desk, 'ring', broken)
    monkeypatch.setattr(stand.e.desk, 'owner_calls', broken)
    assert 'the stop was reached' in stand.step(100, 100, 94, 94)[0] and stand.trade['status'] == 'closed'


def test_one_close_is_one_call_though_its_coins_come_one_after_another(stand):
    stand.alarm(coins=None)
    stand.look()
    stand.m.behind = {B: 60}
    stand.m.now = stand.m.now // 300 * 300
    for t in (A, B):
        stand.m.bars[t].append((stand.m.now, 100., 106., 100., 106.))
    stand.m.now += 320
    assert stand.look() is None, 'one coin of two has its close'
    stand.m.now += 60
    [why] = stand.look()
    assert why.endswith('BTC Price 106; HYPE Price 106')
    stand.hand(check=10_000)
    stand.step(106, 106, 100, 100)
    stand.m.behind = {B: 10_000}                           # stuck, not late: the other does not wait for it
    assert stand.step(100, 106, 100, 106), 'a coin that stopped holds up no other'


def test_a_crossing_while_the_engine_was_away_rings_when_it_is_back(stand):
    stand.alarm(op='crosses_above')
    stand.step(100, 101, 100, 101)
    stand.start()
    for p in (106, 107, 108):
        stand.m.now = stand.m.now // 300 * 300
        stand.m.tick(p, p, p, p)
    stand.m.now += 5
    [why] = stand.look()
    assert why.endswith('UTC: BTC Price 106')
    stand.hand(check=10_000)
    stand.start()
    assert stand.look() is None and len(stand.rows('SELECT 1 AS x FROM ai_trader.alarm_ring WHERE trader = %s', stand.trader)) == 1, 'and once'
    # the engine starts again while the indicator service is away: what it could not judge is judged later
    stand.step(100, 100, 100, 100)
    stand.m.down = True
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 106, 106)
    stand.start()
    assert stand.look() is None
    stand.m.down = False
    assert len(stand.look()) == 1


def test_one_that_rings_once_does_so_though_closes_are_caught_up(stand):
    stand.alarm(op='crosses_above', once=True)
    stand.step(100, 101, 100, 101)
    stand.start()
    for p in (106, 100, 106, 107):
        stand.m.now = stand.m.now // 300 * 300
        stand.m.tick(p, p, p, p)
    stand.m.now += 5
    assert len(stand.look()) == 1 and len(stand.rows('SELECT 1 AS x FROM ai_trader.alarm_ring WHERE trader = %s', stand.trader)) == 1


def test_a_session_that_still_works_after_its_decision_is_left_to_finish(stand):
    stand.alarm()
    [why] = stand.step(100, 106, 100, 106)
    stand.hand(check=10_000)
    with stand.page() as page:
        page('/v1/call', {'trader': stand.trader})
        stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'read_sheet', '{}', true, 5, 5)", stand.trader, stand.m.now)
        stand.m.now += 60
        assert page('/v1/state')[1]['traders'][0]['calls']['thinking'] is True
    assert stand.look() is None
    stand.m.now += 40
    assert stand.look() == ['Your owner asks for this call']
    # it reads past data and tests in its own shell: twenty minutes without a word are no silence yet
    stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'history.csv', '{}', true, 5, 5)", stand.trader, stand.m.now + 780)
    stand.step(106, 106, 100, 100)
    assert stand.step(100, 107, 100, 107) is None and stand.step(107, 107, 107, 107, n=5) is None
    stand.hand(check=10_000)
    stand.m.now += 95
    assert '"near"' in stand.look()[0]


def test_an_ai_without_its_task_gathers_no_rings(stand):
    from dataclasses import replace
    stand.alarm()
    stand.step(100, 101, 100, 101)
    stand.s = replace(stand.s, tasks={})
    stand.start()

    async def once():
        await stand.e.pool.open()
        try:
            return await stand.e.alarms()
        finally:
            await stand.e.pool.close()
    assert asyncio.run(once()) == {}


def test_what_is_true_when_an_alarm_is_set_is_not_new(stand):
    stand.step(100, 110, 100, 110)
    stand.alarm()
    assert stand.step(110, 111, 110, 111, n=2) is None and stand.step(111, 111, 100, 100) is None
    assert stand.step(100, 112, 100, 112)


def test_one_ring_for_all_coins_of_a_close_and_quiet_for_each(stand):
    stand.alarm(coins=None, quiet=30)
    stand.m.now = stand.m.now // 300 * 300
    for t in (A, B):
        stand.m.bars[t].append((stand.m.now, 100., 106., 100., 106.))
    stand.m.now += 305
    assert stand.look()[0].endswith('BTC Price 106; HYPE Price 106')
    stand.hand(check=10_000)
    stand.step(106, 106, 100, 100)
    assert stand.step(100, 106, 100, 106) is None, 'quiet for BTC'
    stand.step(106, 106, 100, 100)
    stand.step(100, 106, 100, 100, n=3)
    assert stand.step(100, 107, 100, 107), 'half an hour later it rings again'


def test_an_alarm_across_a_restart_and_a_look_that_failed(stand, monkeypatch):
    stand.alarm()
    stand.step(100, 101, 100, 101)
    stand.start()                                          # true while the engine was off: new when it is back, once
    stand.m.now = stand.m.now // 300 * 300
    stand.m.tick(101, 106, 101, 106)
    stand.m.tick(106, 107, 106, 107)
    stand.m.now += 5

    async def broken(*_):
        raise RuntimeError('the database went away')
    with monkeypatch.context() as m:
        m.setattr(stand.e.desk, 'trades', broken)
        with pytest.raises(RuntimeError):
            stand.look()
    assert stand.rows('SELECT 1 AS x FROM ai_trader.alarm_ring WHERE trader = %s', stand.trader) == []
    assert stand.look(), 'judged again'
    stand.hand(check=10_000)
    stand.start()
    assert stand.look() is None and stand.step(107, 108, 107, 108) is None


def test_an_alarm_that_rings_once_one_removed_and_one_nobody_can_read(stand):
    stand.alarm(once=True)
    stand.alarm('gone', status='active')
    stand.alarm('gone', status='removed')
    stand.alarm('broken', indicator='nope')
    [why] = stand.step(100, 106, 100, 106)
    assert '"near"' in why
    stand.hand(check=10_000)
    stand.step(106, 106, 100, 100)
    assert stand.step(100, 106, 100, 106) is None
    with stand.page() as page:
        [x] = page('/v1/state')[1]['traders'][0]['alarms']
        assert x['name'] == 'broken' and 'not an output' in x['error']


def test_a_ring_of_an_alarm_taken_away_since_is_no_reason_to_call(stand):
    """found 2026-12-29: the session that ran took its alarm away, and was called again for the ring that came before it did"""
    stand.alarm()
    stand.alarm('other', level=104.)
    held = lambda on: stand.sql("UPDATE ai_trader.engine SET hold_until = CASE WHEN %s THEN to_timestamp(%s) END WHERE trader = %s", on, stand.m.now + 3600, stand.trader)      # noqa: E731
    held(True)                                             # Claude takes no call now
    assert stand.step(100, 106, 100, 106) is None and len(stand.rows('SELECT 1 FROM ai_trader.alarm_ring WHERE trader = %s', stand.trader)) == 2
    stand.alarm(status='removed')
    held(False)
    told = ' '.join(stand.look())
    assert '"other"' in told and '"near"' not in told
    assert [x['run_id'] is None for x in stand.rows('SELECT r.run_id FROM ai_trader.alarm_ring r JOIN ai_trader.alarm a USING (alarm_id) WHERE r.trader = %s ORDER BY a.name', stand.trader)] == [True, False], 'nobody was told of it'
    # set again under its name, it rings anew and the old ring stays away
    stand.alarm()
    stand.hand(check=10_000)
    stand.m.now += 200
    assert stand.look() is None


def test_the_service_away_rings_nothing_and_loses_nothing(stand):
    stand.alarm()
    stand.step(100, 101, 100, 101)
    stand.m.down = True
    assert stand.step(101, 106, 101, 106) is None
    stand.m.down = False
    assert stand.look()


def test_a_page_is_told_what_a_condition_measures_by_the_catalog(stand):
    """its name, kind and unit: a page that guessed them from the words would be wrong for the next indicator"""
    from app.engine.state import measured
    out = lambda **k: {'k': 'x', 'note': '', **k}
    catalog = {'indicators': [{'key': 'ema', 'name': 'Exponential Moving Average', 'group': 'Overlap', 'unit': 'price', 'params': {'length': 20}, 'outs': [out(label='EMA', kind='line')]},
                              {'key': 'wr', 'name': 'Williams %R', 'group': 'Momentum', 'unit': 'index_minus100_0', 'params': {'length': 14}, 'outs': [out(label='%R', kind='figure')]},
                              {'key': 'roc', 'name': 'Rate of Change', 'group': 'Momentum', 'unit': 'percent_signed', 'params': {}, 'outs': [out(label='ROC', kind='figure')]},
                              {'key': 'band', 'name': 'EDGE SMA Band', 'group': 'EDGE', 'unit': 'price', 'params': {}, 'outs': [out(label='Distance from SMA (%)', kind='figure'), out(k='wt', label='WT1 (up)', kind='figure')]},
                              {'key': 'dv', 'name': 'Liquidations', 'group': 'Contract', 'unit': 'volume_derived', 'params': {}, 'outs': [out(label='Longs liquidated (USDT, written below zero)', kind='figure'), out(k='rate', label='Running funding rate (% a year)', kind='figure')]}]}
    said = lambda key, k='x', **c: (lambda m: (m['name'], m['kind'], m['unit'], m['below_zero']))(measured({'indicator': key, 'output': k, 'compare': 'value', 'op': 'above', 'level': 1.0, **c}, 2.0, catalog))
    assert [said('ema'), said('wr'), said('roc')] == [('EMA 20', 'line', '%', False), ('Williams %R 14', 'figure', '', False), ('ROC', 'figure', '%', False)]
    assert [said('band'), said('band', 'wt')] == [('EDGE SMA Band: distance from SMA', 'figure', '%', False), ('EDGE SMA Band: WT1 (up)', 'figure', '', False)]
    assert [said('dv'), said('dv', 'rate'), said('price', None)] == [('Longs liquidated', 'figure', 'USDT', True), ('Running funding rate', 'figure', '% a year', False), ('Price', 'price', '', False)]
    assert measured({'indicator': 'gone', 'output': 'x', 'compare': 'value', 'op': 'above', 'level': 1.0}, None, catalog) is None, 'the words of the engine stand'
    stand.alarm()
    stand.look()
    with stand.page() as page:
        assert page('/v1/state')[1]['traders'][0]['alarms'][0]['conditions'][0]['is'] == {'name': 'Price', 'kind': 'price', 'unit': '', 'below_zero': False, 'timeframe': None, 'compare': 'value', 'op': 'above', 'level': 105.0, 'value': 100.0}


def test_an_alarm_that_led_to_a_trade_is_known(stand):
    stand.alarm()
    assert stand.step(100, 106, 100, 106)
    stand.decide('open', side='long', stop=100., check=10_000)
    stand.taken()
    stand.step(106, 106, 104, 104)
    assert stand.step(104, 107, 104, 107)
    stand.hand(check=10_000)
    with stand.page() as page:
        [x] = page('/v1/state')[1]['traders'][0]['alarms']
    assert (x['rings'], x['trades'], x['last_coins'], x['coin'], x['met']) == (2, 1, [A], A, 1) and [{k: v for k, v in c.items() if k != 'is'} for c in x['conditions']] == [{'words': 'Price: above 105', 'met': True, 'coin': None, 'now': '107'}] and x['quiet_minutes'] == 5


def test_a_year_of_rings_is_read_quickly(stand):
    """every open page asks for the record of the alarms every few seconds"""
    import time
    from app import alarms
    stand.alarm()
    stand.sql("INSERT INTO ai_trader.run (trader, called_at, reasons, state) SELECT %s, '2026-12-01'::timestamptz - make_interval(hours => n), '[]', 'answered' FROM generate_series(1, 8000) n", stand.trader)
    stand.sql("""INSERT INTO ai_trader.decision (trader, created_at, action, ticker, side, strategy_id, price, candle_closed_at, stop, risk_pct, reasons) SELECT %s, '2026-12-01'::timestamptz - make_interval(hours => 2 * n) + interval '1 minute', 'open', 'CRYPTO:BTC', 'long', %s, 10,
        now(), 9, 1, 'reasons of twenty letters' FROM generate_series(1, 2000) n""", stand.trader, stand.strategy)
    stand.sql("""INSERT INTO ai_trader.trade (trader, decision_id, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, entry_at, entry, quantity, risk_usd, read_to, ended_at, exit, ended_by, result_usd, result_r) SELECT trader, decision_id, ticker, side,
        strategy_id, false, 'closed', 1, 9, 9, now(), 10, 1, 1, now(), now(), 9, 'stop', -1, -1 FROM ai_trader.decision WHERE trader = %s AND action = 'open'""", stand.trader)
    stand.sql("INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words, run_id) SELECT (SELECT max(alarm_id) FROM ai_trader.alarm WHERE trader = %s), %s, called_at, '{CRYPTO:BTC}', 'x', run_id FROM ai_trader.run WHERE trader = %s AND reasons = '[]'",
              stand.trader, stand.trader, stand.trader)

    async def ask(statement, args):
        return stand.rows(statement, *args)
    began = time.monotonic()
    [a] = asyncio.run(alarms.in_force(ask, stand.trader))
    took = time.monotonic() - began
    assert a['rings'] == 8000 and a['trades'] == 2000 and took < 1, took


def test_a_day_holds_only_so_many_of_its_own_calls(stand):
    """T0 is 10:00 WIB: the day ends 14 hours later"""
    stand.set(calls_per_day=4)                             # the first call is one of them
    n = 0
    stand.hand(check=5)
    while stand.m.now < T0 + 13.5 * 3600:
        if stand.step():
            n += 1
            assert f'{n + 1} of at most 4 today' in stand.claude.calls[-1]
            stand.hand(check=5)
    assert n == 3
    with stand.page() as page:
        t = page('/v1/state')[1]['traders'][0]
        assert (t['calls']['day'], t['calls']['owner'], t['limits']['calls_per_day']) == (4, 0, 4)
        assert page('/v1/call', {'trader': stand.trader, 'message': ' Lihat HYPE '})[0] == 200
    assert stand.look() == ['Your owner asks for this call: Lihat HYPE'], 'the owner is not held to it'
    assert 'uses none of your calls' in stand.claude.calls[-1]
    stand.hand(check=5)
    assert stand.step() is None
    stand.m.now = T0 + 14 * 3600 - 300
    assert stand.step(), 'a new day'
    assert '1 of at most 4 today' in stand.claude.calls[-1]


def test_the_owner_calls_now(stand):
    ask = {'trader': stand.trader}
    with stand.page() as page:
        assert page('/v1/call', ask)[0] == 200 and page('/v1/call', ask)[1]['error']['code'] == 'CALLED_ALREADY'
    stand.claude.answer = lambda n: httpx.Response(429, headers={'retry-after': '600'})
    assert stand.look() is None and len(stand.claude.calls) == 1, 'Claude did not take it'
    stand.claude.answer = lambda n: httpx.Response(200, json={})
    assert [w for w in (stand.step() for _ in range(3)) if w] == [['Your owner asks for this call']], 'it is made when Claude takes calls again, once'
    n = len(stand.claude.calls)
    with stand.page() as page:                             # it is thinking: another one goes to the session at work
        assert page('/v1/call', {**ask, 'message': 'lagi'})[0] == 200 and page('/v1/state')[1]['traders'][0]['owner_calls'][0]['message'] == 'lagi'
    assert stand.step() is None and len(stand.claude.calls) == n
    [x] = stand.rows('SELECT a.*, r.reasons FROM ai_trader.added a JOIN ai_trader.run r USING (run_id) WHERE r.trader = %s', stand.trader)
    assert (x['words'], x['owner'], x['told_at'], x['reasons'][-1]) == ('Your owner asks for this call: lagi', True, None, 'Your owner asks for this call: lagi')
    with stand.page() as page:
        assert not page('/v1/state')[1]['traders'][0]['owner_calls'], 'it is made, and not made again'
    # it handed over at that very moment and never saw it: the next call says it
    stand.hand(check=10_000)
    assert stand.look() == ['Your owner asks for this call: lagi']
    assert stand.rows('SELECT told_at FROM ai_trader.added WHERE added_id = %s', x['added_id'])[0]['told_at']
    stand.hand(check=10_000)
    stand.set(paused=True)
    with stand.page() as page:
        assert page('/v1/call', ask)[1]['error']['code'] == 'PAUSED'
        for wrong in ({'message': 'x' * 1001}, {'message': 5}, {'at': 5}, {'at': stand.m.now + 400 * 86400}, {'days': [1]}, {'at': stand.m.now + 60, 'days': [0]}, {'at': stand.m.now + 60, 'days': []}, {'at': True}):
            assert page('/v1/call', {**ask, **wrong})[0] == 422, wrong
        assert page('/v1/call', {'trader': 'nobody'})[0] == 422


def test_calls_the_owner_plans(stand):
    ask, soon = {'trader': stand.trader}, (T0 // 300 + 4) * 300                                  # 10:20 WIB on Monday 28 December 2026
    with stand.page() as page:
        once, week = page('/v1/call', {**ask, 'at': soon, 'message': 'sekali'})[1], page('/v1/call', {**ask, 'at': soon + 600, 'days': [1, 3], 'message': 'rutin'})[1]
        tuesday = page('/v1/call', {**ask, 'at': soon, 'days': [2]})[1]
        ahead = page('/v1/call', {**ask, 'at': soon + 6 * 86400, 'days': [5]})[1]
        assert ahead['due'] == soon + 11 * 86400 and page('/v1/uncall', {**ask, 'id': ahead['id']})[0] == 200, 'Sunday week, then the Friday after it'
        assert (once['due'], week['due'], tuesday['due']) == (soon, soon + 600, soon + 86400), 'a day it does not come on is passed over'
        assert page('/v1/uncall', {**ask, 'id': tuesday['id']})[0] == 200 and page('/v1/uncall', {**ask, 'id': tuesday['id']})[0] == 404 and page('/v1/uncall', {**ask, 'id': 'x'})[0] == 404
    got = []
    for _ in range(8):
        if why := stand.step():
            got.append((stand.m.now, why))
            stand.hand(check=10_000)
    assert [w for _, w in got] == [['Your owner asks for this call: sekali'], ['Your owner asks for this call: rutin']] and 0 <= got[0][0] - soon < 300
    left = stand.rows("SELECT due_at, message FROM ai_trader.owner_call WHERE trader = %s AND status = 'active'", stand.trader)
    assert [(int(r['due_at'].timestamp()), r['message']) for r in left] == [(soon + 600 + 2 * 86400, 'rutin')], 'on Wednesday at the same time'
    stand.m.now = soon + 600 + 2 * 86400 + 2 * 3600        # the engine was off when it was due
    stand.set(calls_per_day=1)
    assert not any('rutin' in w for w in stand.look() or []) and stand.rows("SELECT due_at FROM ai_trader.owner_call WHERE trader = %s AND status = 'active'", stand.trader)[0]['due_at'].timestamp() == soon + 600 + 7 * 86400


def test_the_owner_sets_the_day_and_an_empty_slot_is_nobody(stand):
    from dataclasses import replace
    stand.s = replace(stand.s, traders=(stand.trader, 'empty-slot'))
    stand.start()
    asyncio.run(run_once(stand.e))
    stand.start()
    assert stand.rows("SELECT 1 AS x FROM ai_trader.account WHERE trader = 'empty-slot'") == []
    with stand.page() as page:
        s = page('/v1/state')[1]
        assert [t['trader'] for t in s['traders']] == [stand.trader] and s['slots'] == 2
        assert page('/v1/limit', {'trader': stand.trader, 'calls_per_day': 12}) == (200, {'trader': stand.trader, 'calls_per_day': 12}) and page('/v1/state')[1]['traders'][0]['limits']['calls_per_day'] == 12
        for n in (0, 201, 1.5, True, '5', None):
            assert page('/v1/limit', {'trader': stand.trader, 'calls_per_day': n})[0] == 422, n
        for path in ('/v1/call', '/v1/limit', '/v1/pause', '/v1/uncall'):
            assert page(path, {'trader': 'empty-slot', 'paused': True, 'calls_per_day': 3})[1]['error']['code'] == 'EMPTY_SLOT'


async def run_once(engine):
    await engine.pool.open()
    try:
        await engine.once()
    finally:
        await engine.lock.close()
        await engine.pool.close()


def test_candles_for_the_page(stand):
    stand.step(100, 101, 99, 100.5)
    stand.m.bars[A].append((stand.m.now // 300 * 300 + 600, 101., 102., 100., 101.5))            # two candles nobody traded in
    with stand.page() as page:
        status, b = page(f'/v1/bars?ticker={A}&tf=5m')
        assert status == 200 and b['n'] == len(b['c']) == 5 and b['c'][-1] == 101.5 and b['decimals'] == 3 and b['skip'] == [[4, 2]]
        assert page('/v1/bars?ticker=' + A)[0] == 422 and page('/v1/bars?tf=1h')[0] == 422
        stand.m.gone.add(B)
        assert page(f'/v1/bars?ticker={B}&tf=5m')[1]['error']['code'] == 'NO_CANDLES'


def test_a_trade_from_the_decision_to_its_stop(stand):
    stand.decide('open', side='long', stop=98., target=106., check=10_000)
    assert stand.taken() is None and stand.trade['status'] == 'entering' and stand.words == 'Goes in at the open of the next 5-minute candle; closed after 168 hours at the latest.'
    stand.step(101, 102, 100.5, 101)                       # goes in at this candle's open, not at the price of the decision
    t = stand.trade
    assert t['status'] == 'open' and t['entry'] == 101 and t['entry_at'].timestamp() == stand.m.now // 300 * 300 - 300 and not t['tested']
    # 1 % was asked for and 1x would be 3.2 %: the most at risk, 3 %, wins over the least position
    assert (t['risk_usd'], t['risk_pct']) == (pytest.approx(300), pytest.approx(3)) and t['quantity'] == pytest.approx(300 / (3 + .001 * 199)) and t['leverage'] == pytest.approx(t['quantity'] * 101 / 10_000) and .9 < t['leverage'] < 1
    stand.step(101, 103, 100, 102)
    assert stand.trade['status'] == 'open' and stand.trade['price'] == 102
    called = stand.step(102, 102, 97, 97.5)
    t = stand.trade
    assert (t['status'], t['ended_by'], t['exit']) == ('closed', 'stop', 98) and t['result_usd'] == pytest.approx(-300) and t['result_r'] == pytest.approx(-1)
    assert called and 'the stop was reached, -$300.00 (-1.00 R)' in called[0] and 'BALANCE $9,700.00' in stand.claude.calls[-1] and 'OPEN POSITIONS 0' in stand.claude.calls[-1]
    assert stand.step() is None, 'told once'


def test_a_trade_carries_its_reasons_however_many_decisions_came_after_it(stand, monkeypatch):
    """what is told of its end needs them, and the list of decisions holds only the newest (state.DECISIONS)"""
    def told():
        with stand.page() as page:
            t = page('/v1/state')[1]['traders'][0]
        return [*t['open'], *t['closed']][0]['why'], t['decisions']

    def write(words, stood=None):
        stand.sql('UPDATE ai_trader.decision SET reasons = %s, confirmed_by = %s WHERE decision_id = (SELECT max(decision_id) FROM ai_trader.decision)', words, stood and Jsonb(stood))
    stand.decide('open', side='long', stop=98., target=110., check=10_000)
    write('Alasan masuk yang ditulis AI.', [{'indicator': 'rsi', 'output': 'rsi', 'timeframe': '1h', 'ticker': A, 'v': 31.0}])
    stand.taken()
    assert told()[0] == {'opened': 'Alasan masuk yang ditulis AI.', 'confirmed_by': ['RSI on 1h 31'], 'closed': None}, 'while it waits for its candle'
    stand.step(100, 104, 100, 104)
    stand.sql("INSERT INTO ai_trader.handoff (trader, created_at, saw) SELECT %s, to_timestamp(%s), 'What this call saw of the market.' FROM generate_series(1, 120)", stand.trader, stand.m.now + 1)
    why, decisions = told()
    assert why['opened'] == 'Alasan masuk yang ditulis AI.' and {d['action'] for d in decisions} == {'handoff'}
    stand.decide('close', check=10_000, by_rule=False)
    write('Alasan keluar yang ditulis AI.')
    stand.taken()
    assert stand.words == 'Closed at the open of the next 5-minute candle, outside the rules of its strategy.'
    stand.step(103, 104, 102, 104)
    assert stand.trade['by_rule'] is False
    assert stand.trade['ended_by'] == 'ai' and told()[0] == {'opened': 'Alasan masuk yang ditulis AI.', 'confirmed_by': ['RSI on 1h 31'], 'closed': 'Alasan keluar yang ditulis AI.'}
    stand.m.now += 3 * 86400
    assert told()[0]['closed'] == 'Alasan keluar yang ditulis AI.', 'the page opens it (the user 2026-12-30: "ketika klik posisi maka bisa liat strategi/ thesisnya")'
    monkeypatch.setattr(state, 'WHY_SHOWN', 0)
    assert told()[0] is None, 'long over, and not among the newest: its reasons stand in the journal'


def test_the_page_has_the_version_a_trade_went_in_by(stand):
    """8 of 11 trades of 2026-12-30 went in by a version that was replaced since: the rules of today are not theirs"""
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry, launched) VALUES (%s, 'other', 1, 'active', 'The rules of another one.', 'It was thought of too.', %s, true)", stand.trader, Jsonb({'side': 'short', 'coins': [A], 'timeframe': '4h'}))
    stand.decide('open', side='long', stop=98., target=110., check=10_000)
    stand.taken()
    stand.step(100, 104, 100, 104)

    def seen():
        with stand.page() as page:
            return page('/v1/state')[1]['traders'][0]
    t = seen()
    assert t['before'] == [] and [(s['name'], s['side'], s['coins'], s['timeframe']) for s in t['strategies']] == [('other', 'short', [A], '4h'), ('idea', None, None, None)]
    for v in (2, 3):
        stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason) VALUES (%s, 'idea', %s, 'active', %s, 'reason of twenty letters')", stand.trader, v, f'The rules of version {v}, changed.')
    t = seen()
    assert t['open'][0]['strategy'] == 'idea v1' and [(s['name'], s['version'], s['rules']) for s in t['before']] == [('idea', 1, 'rules of twenty letters')], 'version 2 opened nothing'
    assert [(s['name'], s['version']) for s in t['strategies']] == [('idea', 3), ('other', 1)]


def test_a_short_to_its_target_and_the_risk_follows_the_balance(stand):
    stand.set(start_balance=20_000)
    stand.decide('open', side='short', stop=102., target=95., risk=.5, check=10_000)
    stand.taken()
    assert stand.step(100, 100, 99, 99) is None and stand.trade['risk_usd'] == pytest.approx(440.4) and stand.trade['leverage'] == pytest.approx(1), 'half a percent would be worth 0.23x: the least position is 1x'
    stand.step(99, 99, 94, 94.5)
    t = stand.trade
    assert t['ended_by'] == 'target' and t['exit'] == 95 and t['result_r'] == pytest.approx((5 - .001 * 195) / (2 + .001 * 202))


def test_a_price_that_ran_away_is_not_entered(stand):
    stand.decide('open', side='long', stop=98., target=106., check=10_000)
    stand.taken()
    called = stand.step(97, 97.5, 96, 97)
    assert stand.trade['status'] == 'not_entered' and 'past the stop' in called[0]
    with stand.page() as page:
        d = page('/v1/state')[1]['traders'][0]['decisions'][0]
    assert d['trade'] == 'not_entered' and d['words'].startswith('Not entered: the candle after your decision opened at 97, past the stop')


def test_nothing_but_the_owners_list_stops_an_entry(stand):
    """2026-12-29, "Hanya syart ini ya": no most number of positions, not of one coin either, no daily loss; all of them together stay within 25x"""
    stand.set(paused=True)
    stand.decide('open', side='long', stop=90., check=10_000)
    stand.look()
    assert 'paused' in stand.words
    stand.set(paused=False)
    for n in range(12):
        stand.decide('open', side='long' if n % 3 else 'short', stop=99. if n % 3 else 101., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    mine = lambda: stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader)       # noqa: E731
    assert [t['status'] for t in mine()] == ['open'] * 12 and {round(t['leverage'], 2) for t in mine()} == {1}
    stand.step(100, 100, 98, 98)                           # eight longs lose 8 x 1.2 % at once
    assert [t['status'] for t in mine()].count('closed') == 8
    stand.decide('open', side='long', stop=97.7, risk=3, check=10_000)             # a stop 0.3 % away: 3 % at risk is about 6x
    stand.taken()
    stand.step(98, 98, 98, 98)
    assert stand.trade['status'] == 'open' and 5.5 < stand.trade['leverage'] < 6.5, 'a day that lost 10 % stops nothing'
    for _ in range(3):
        stand.decide('open', ticker=B, side='long', stop=99.7, risk=3, check=10_000)
    stand.taken()
    stand.step(n=2)
    last, balance = mine()[-3:], 10_000 + sum(t['result_usd'] or 0 for t in mine())
    used = sum(t['quantity'] * t['price'] for t in mine() if t['status'] == 'open')
    assert [t['status'] for t in last] == ['open'] * 3 and used <= balance * 25 * 1.001 and last[2]['leverage'] < last[1]['leverage'], 'the last one gets what is left of 25x'
    stand.decide('open', ticker=B, side='long', stop=99.7, risk=3, check=10_000)
    stand.taken()
    stand.step(n=2)
    assert stand.trade['not_entered'] == 'the open positions use the whole leverage of 25x already'


def test_its_ai_is_called_when_the_price_comes_as_near_as_it_asked_for(stand):
    """the user 2026-12-29: "dapat alertnya kalau seandainya harga sudah mendekati stop / TP by X%"; it follows a stop that is moved"""
    stand.decide('open', side='long', stop=97., target=110., near=(1., 2.), check=10_000)
    stand.taken()
    assert stand.step(100, 100, 100, 100) is None
    said = stand.step(100, 100, 97.5, 97.9)
    assert len(said) == 1 and said[0].startswith(f'Trade {stand.trade["trade_id"]}, your long in CRYPTO:BTC, is 0.92% from its stop at 97 (you asked to be called at 1%; again once it was 2% away): the price is 97.9, -0.'), said
    stand.hand(check=10_000)
    assert stand.step(98, 98, 97.2, 97.8) is None, 'once, while it stays there'
    stand.step(99, 99, 99, 99)
    assert 'from its stop at 97' in stand.step(98, 98, 97.6, 97.6)[0], 'and again when it comes back'
    stand.hand(check=10_000)
    stand.step(100, 100, 100, 100)
    stand.decide('adjust', stop=98.5, check=10_000)
    stand.look()
    assert 'You are called when the price is 1% from its stop. You are called when the price is 2% from its target.' in stand.words
    assert stand.step(100, 100, 100, 100) is None          # the candle that ran while it was moved
    assert 'from its stop at 98.5' in stand.step(100, 100, 99, 99.2)[0], 'where the stop was moved to'
    stand.hand(check=10_000)
    stand.decide('adjust', near=(0., None), check=10_000)
    stand.look()
    assert (stand.trade['stop'], stand.trade['near_stop_pct'], stand.trade['near_target_pct']) == (98.5, 0, 2)
    stand.step(101, 101, 101, 101)
    assert stand.step(99, 99, 99, 99) is None, 'it does not want to be called any more'
    assert 'from its target at 110' in stand.step(104, 108, 104, 108)[0]


def test_it_is_called_again_only_when_the_price_had_gone_twice_as_far(stand):
    """the user 2026-12-31: "EDGE baru memanggil lagi kalau harga sempat menjauh dua kali jarak itu": claude-6 was called at 05:20, 06:20 and 06:56 WIB for one short that went in and out of 0.4%"""
    stand.decide('open', side='long', stop=97., target=110., near=(1., 2.), check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    for level, inside, edge, far in (('stop at 97', 97.9, 98.3, 99.), ('target at 110', 108., 107., 105.)):
        assert f'from its {level}' in stand.step(inside, inside, inside, inside)[0]
        stand.hand(check=10_000)
        for x in (edge, inside, edge, inside):
            assert stand.step(x, x, x, x) is None, f'{x}: it only went over the edge and back'
        assert stand.step(far, far, far, far) is None
        assert f'from its {level}' in stand.step(inside, inside, inside, inside)[0], 'it had gone twice as far'
        stand.hand(check=10_000)
    stand.step(97.9, 97.9, 97.9, 97.9)
    stand.hand(check=10_000)
    stand.step(98.3, 98.3, 98.3, 98.3)
    stand.decide('adjust', stop=97.1, check=10_000)         # another stop is another place to be called at
    stand.step(98.3, 98.3, 98.3, 98.3)
    assert 'from its stop at 97.1' in stand.step(97.9, 97.9, 97.9, 97.9)[0]
    stand.hand(check=10_000)
    stand.decide('adjust', near=(1.5, None), check=10_000)
    assert [stand.step(x, x, x, x) for x in (97.9, 98.3)] == [None, None], 'asked for from farther away while it is there: it was told already'


def test_an_order_waits_for_its_price_beside_the_position_it_follows(stand):
    """the user 2026-12-30: "di ticker yang sama, dia juga buat limit sell di atas": long now, and a short that waits where the rise is to end"""
    stand.decide('open', side='long', stop=95., target=109.5, check=10_000)
    stand.decide('open', side='short', stop=112., target=94., at=110., check=10_000)
    stand.look()
    assert stand.words == 'Waits for 110 until you take it back; closed 168 hours after it went in at the latest.'
    stand.step()
    assert stand.step(100, 105, 100, 104) is None, 'the long goes in, the order waits'
    long, short = stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader)
    assert (long['status'], short['status'], short['enter_at'], short['price']) == ('open', 'entering', 110, 104) and short['read_to'].timestamp() == stand.m.now // 300 * 300
    with stand.page() as ask:
        [me] = ask('/v1/state')[1]['traders']
        order = next(t for t in me['open'] if t['status'] == 'entering')
        assert (order['enter_at'], order['enter_until'], order['price'], order['entry']) == (110, None, 104, None)
    called = stand.step(108, 111, 107, 110.5)               # the long at its target, the short at its price inside the candle
    long, short = stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader)
    assert (long['status'], long['ended_by'], long['exit']) == ('closed', 'target', 109.5) and (short['status'], short['entry'], short['stop'], short['target']) == ('open', 110, 112, 94)
    assert short['risk_pct'] == pytest.approx(3 if short['leverage'] < 1 else short['risk_pct']) and short['price'] == 110.5
    assert any(w.startswith(f'YOUR ORDER WENT IN, trade {short["trade_id"]}: short CRYPTO:BTC at 110, stop 112, target 94, ') and '(it waited for 110 since ' in w for w in called), called
    assert stand.rows('SELECT count(*) AS n FROM ai_trader.signal WHERE trader = %s', stand.trader)[0]['n'] == 1, 'the long alone was a chance of its moment'
    stand.hand(check=10_000)
    stand.step(110, 110, 93, 95)
    assert (stand.trade['ended_by'], stand.trade['exit']) == ('target', 94)


@pytest.mark.parametrize('side, at, stop, target, candle, went', [
    ('short', 110., 112., 94., (113, 114, 110, 111), None),                                     # a candle that opens past its stop: it is not entered
    ('short', 110., 115., 94., (113, 113.5, 112, 113), ('open', 113, None)),                    # past its price: at the open, a better price
    ('short', 110., 112., 94., (108, 112.5, 107, 108), ('closed', 110, 'stop')),                # through its price and on to its stop
    ('short', 110., 112., 105., (104, 110, 103, 109), ('open', 110, None)),                     # the target was met on the way up, before it went in
    ('short', 110., 112., 105., (109, 110, 104, 104), ('closed', 110, 'target')),               # it closed past the target: that came after
    ('long', 90., 88., 95., (96, 97, 89, 91), ('open', 90, None)),                              # below: a pullback; the high was before it
    ('long', 90., 88., 95., (92, 92, 87, 91), ('closed', 90, 'stop')),
    ('long', 110., 107., 120., (109, 111, 106, 111), ('closed', 110, 'stop')),                  # a break: the low may have come after, so it counts against it
    ('long', 110., 107., 115., (106, 116, 105, 114), ('closed', 110, 'target')),                # opened below its stop, so the low was before; the high came after for certain
    ('short', 90., 93., 80., (94, 95, 89, 90), ('open', 90, None)),                             # a break downwards from above its stop
])
def test_the_candle_an_order_goes_in_at(stand, side, at, stop, target, candle, went):
    stand.decide('open', side=side, stop=stop, target=target, at=at, check=10_000)
    stand.taken()
    called = stand.step(*candle)
    t = stand.trade
    if went is None:
        assert t['status'] == 'not_entered' and t['not_entered'] == 'a candle opened at 113, past the stop' and called
    else:
        assert (t['status'], t['entry'], t['ended_by']) == went and called


def test_an_order_is_over_after_its_time_or_when_it_is_taken_back(stand):
    stand.decide('open', side='long', stop=85., target=100., at=90., hours=.5, check=10_000)
    stand.look()
    assert ' UTC; closed 168 hours after it went in at the latest.' in stand.words and stand.words.startswith('Waits for 90 until ')
    assert stand.step(100, 100, 100, 100, n=7) is None and stand.trade['status'] == 'entering'        # the last candle that opened within its half hour
    said = stand.step(100, 100, 89, 90)
    assert (stand.trade['status'], stand.trade['not_entered']) == ('not_entered', 'the price did not come to 90 in the time you gave it') and said == [f'Trade {stand.trade["trade_id"]}, your long in CRYPTO:BTC, was not entered: the price did not come to 90 in the time you gave it']
    stand.hand(check=10_000)
    stand.decide('open', side='long', stop=85., target=100., at=88., check=10_000)
    stand.taken()
    stand.decide('adjust', stop=86., check=10_000)
    stand.look()
    assert stand.words == 'Stop 86, target 100, from the open of the next 5-minute candle.' and stand.trade['stop'] == 86, 'the price of now is past its target: what counts is the price it waits for'
    stand.decide('adjust', stop=89., check=10_000)
    stand.look()
    assert 'at a price of 88 that stop or target is passed already' in stand.words and stand.trade['stop'] == 86
    stand.hand(check=10_000)
    stand.decide('close', check=10_000)
    stand.look()
    assert stand.words == 'Taken back: from the next 5-minute candle on it waits for 88 no longer.'
    assert stand.step(90, 90, 89, 90) is None and stand.step(90, 90, 80, 80) is None and (stand.trade['status'], stand.trade['not_entered']) == ('not_entered', 'taken back by the AI')
    # its stop and target moved while it waits hold from its first candle, and its risk is counted to them
    stand.decide('open', side='long', stop=70., target=90., at=78., check=10_000)
    stand.taken()
    stand.decide('adjust', stop=76., target=84., check=10_000)
    stand.taken()
    stand.step(80, 80, 77, 79)
    assert (stand.trade['status'], stand.trade['entry'], stand.trade['stop'], stand.trade['first_stop'], stand.trade['target']) == ('open', 78, 76, 76, 84)
    stand.step(80, 85, 80, 84)
    assert (stand.trade['ended_by'], stand.trade['exit']) == ('target', 84)
    stand.hand(check=10_000)
    stand.step(80, 80, 80, 80)
    # touched in the candle that ran while it was taken back: it went in, and is closed at the next open
    stand.decide('open', side='long', stop=70., target=90., at=78., check=10_000)
    stand.taken()
    stand.decide('close', check=10_000)
    stand.look()
    stand.step(80, 80, 77, 79)
    assert (stand.trade['status'], stand.trade['entry']) == ('open', 78)
    stand.step(79, 79, 79, 79)
    assert (stand.trade['status'], stand.trade['ended_by'], stand.trade['exit']) == ('closed', 'ai', 79)


def test_the_owners_list_holds_when_an_order_goes_in(stand):
    """Pause, and 25x all together, are asked when its price comes, not when it is placed; its distances in ATR stand from the price it goes in at; a call names what waits"""
    stand.decide('open', side='short', stop=112., target=94., at=110., check=10_000)
    stand.taken()
    stand.set(paused=True)
    stand.step(109, 111, 109, 110)
    assert (stand.trade['status'], stand.trade['not_entered']) == ('not_entered', 'trading is paused by the owner')
    stand.set(paused=False)
    stand.hand(check=10_000)
    stand.decide('open', side='short', stop=122., target=104., at=120., check=10_000)
    stand.sql('UPDATE ai_trader.decision SET stop_distance = 2, target_distance = 16 WHERE trader = %s AND enter_at = 120', stand.trader)
    stand.decide('open', side='long', stop=100., target=130., near=(20., None), check=10_000)
    stand.taken()
    stand.step(110, 110, 110, 110)
    assert 'OPEN POSITIONS 1' in stand.claude.calls[-1] and f'ORDERS THAT WAIT 1: trade {stand.rows("SELECT min(trade_id) AS n FROM ai_trader.trade WHERE trader = %s AND enter_at = 120", stand.trader)[0]["n"]}, short CRYPTO:BTC at 120' in stand.claude.calls[-1]
    stand.hand(check=10_000)
    stand.step(121, 121.5, 121, 121)
    order = stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s AND enter_at = 120', stand.trader)[0]
    assert (order['status'], order['entry'], order['first_stop'], order['target']) == ('open', 121, 123, 105)


def test_a_close_or_a_move_is_of_the_trade_it_names(stand):
    for stop in (90., 95.):
        stand.decide('open', side='long', stop=stop, target=120., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    first, second = (t['trade_id'] for t in stand.rows('SELECT trade_id FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader))
    stand.decide('adjust', stop=97., trade=first, check=10_000)
    stand.decide('close', trade=second, check=10_000)
    stand.taken()
    stand.step(101, 101, 101, 101)
    got = {t['trade_id']: (t['status'], t['stop'], t['ended_by']) for t in stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s', stand.trader)}
    assert got == {first: ('open', 97, None), second: ('closed', 95, 'ai')}
    stand.decide('close', trade=second, check=10_000)
    stand.look()
    assert f'trade {second} is over already' in stand.words


def test_a_trade_is_closed_when_its_time_is_over(stand):
    stand.set(hold_hours=2)
    stand.sql('UPDATE ai_trader.strategy SET hold_hours = 1 WHERE strategy_id = %s', stand.strategy)
    stand.decide('open', side='long', stop=90., target=130., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    stand.step(101, 101, 101, 101, n=11)
    assert stand.trade['status'] == 'open'
    said = stand.step(102, 103, 80, 90)
    t = stand.trade
    assert (t['ended_by'], t['exit'], t['ended_at'] - t['entry_at']) == ('time', 102, timedelta(hours=1)) and 'its 1 hours were over, $' in said[0], 'at the open, before what the candle did'
    stand.sql('UPDATE ai_trader.strategy SET hold_hours = 720 WHERE strategy_id = %s', stand.strategy)
    stand.decide('open', side='long', stop=70., target=130., check=10_000)
    stand.look()
    assert stand.trade['hold_hours'] == 2, 'never longer than the account allows'


def test_a_strategy_that_was_tested_marks_its_trades(stand):
    stand.sql("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, 'hypothesis of twenty letters', 'rules of twenty letters', '{CRYPTO:BTC}', '1h', '{}')", stand.trader)
    n = stand.rows('SELECT experiment_id AS n FROM ai_trader.experiment WHERE trader = %s', stand.trader)[0]['n']
    stand.sql("INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, note) VALUES (%s, %s, 'supported', 40, 'a note of twenty letters')", n, stand.trader)
    held = lambda rule, verdict, ticker: stand.sql("INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct) VALUES (%s, %s, %s, %s, %s, 40, 60, 1)", n, stand.trader, rule, ticker, verdict)  # noqa: E731
    held('A', 'supported', 'CRYPTO:BTC'), held('B', 'rejected', 'CRYPTO:BTC'), held('B', 'supported', 'CRYPTO:HYPE')
    stand.sql("UPDATE ai_trader.strategy SET experiments = %s, experiment_rules = '{B}' WHERE trader = %s", [n], stand.trader)
    stand.decide('open', side='long', stop=98., check=10_000)
    stand.look()
    assert stand.trade['tested'] is False, 'what held was another rule of that test, and another coin'
    stand.sql("UPDATE ai_trader.strategy SET experiment_rules = '{A}' WHERE trader = %s", stand.trader)
    stand.decide('open', side='long', stop=98., check=10_000)
    stand.look()
    assert stand.trade['tested'] is True


def test_the_page_is_told_of_a_strategy_on_its_own_coins_and_of_every_rule_of_a_test(stand):
    """a test tries more coins than the strategy runs on, and its own figures are those of its first rule (ERRORS M1720)"""
    stand.sql("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, 'hypothesis of twenty letters', 'rules of twenty letters', '{CRYPTO:BTC,CRYPTO:HYPE,CRYPTO:XMR}', '1h', '{}')", stand.trader)
    n = stand.rows('SELECT experiment_id AS n FROM ai_trader.experiment WHERE trader = %s', stand.trader)[0]['n']
    stand.sql("INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, note) VALUES (%s, %s, 'supported', 100, 'a note of twenty letters')", n, stand.trader)
    for rule, ticker, verdict, trades, won, net, none, best in (('A', 'BTC', 'rejected', 100, 40, -1, 0, -2), ('B', 'BTC', 'supported', 40, 60, 2, .5, 1), ('B', 'HYPE', 'unclear', 10, 50, 1, None, .5), ('B', 'XMR', 'rejected', 500, 10, -5, 0, -6)):
        stand.sql('INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct, without_signal_pct, ci_low_pct) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)', n, stand.trader, rule, 'CRYPTO:' + ticker, verdict, trades, won, net, none, best)
    stand.sql("UPDATE ai_trader.strategy SET experiments = %s, experiment_rules = '{B}', entry = jsonb_build_object('coins', jsonb_build_array('CRYPTO:BTC', 'CRYPTO:HYPE')) WHERE trader = %s", [n], stand.trader)
    with stand.page() as page:
        told = lambda: page('/v1/state')[1]['traders'][0]  # noqa: E731
        t = told()
        # one that names no coin runs on every coin, and one whose rule was never tried on its coins has no figures
        stand.sql("UPDATE ai_trader.strategy SET entry = '{}' WHERE trader = %s", stand.trader)
        every = told()['strategies'][0]['own']
        stand.sql("""UPDATE ai_trader.strategy SET entry = '{"coins": ["CRYPTO:PEPE"]}' WHERE trader = %s""", stand.trader)
        elsewhere = told()['strategies'][0]['own']
    [own] = t['strategies'][0]['own']
    assert (own['trades'], own['win_rate_pct'], own['average_net_pct'], own['coins'], own['passed']) == (50, 58, pytest.approx(1.8), 2, 1) and own['without_signal_pct'] == .5 and own['ci_low_pct'] == pytest.approx(.9)
    assert t['experiments'][0]['grid'] == [['A', [[100, 40, -1, 0, 0, -2], 0, 0]], ['B', [[40, 60, 2, 1, .5, 1], [10, 50, 1, 0, None, .5], [500, 10, -5, 0, 0, -6]]]]
    assert every[0]['trades'] == 550 and elsewhere == []


def test_the_ai_closes_and_moves_stop_and_target(stand):
    stand.decide('open', side='long', stop=98., target=110., check=10_000)
    stand.taken()
    stand.step(100, 104, 100, 104)
    # 1x with a stop 2 % away is 2.2 % at risk; it may stand farther away until 3 % would be lost (the user 2026-12-29: "tetap berlaku 3%")
    stand.decide('adjust', stop=97., check=10_000)
    stand.look()
    assert stand.words == 'Not done: at a stop of 97 it would lose more than 3% of the balance; the farthest is 97.1972.' and stand.trade['stop'] == 98
    stand.decide('adjust', stop=97.2, target=150., check=10_000)
    stand.look()
    assert stand.words == 'Stop 97.2, target 150, from the open of the next 5-minute candle.' and (stand.trade['stop'], stand.trade['target']) == (97.2, 150)
    stand.set(start_balance=5_000)                         # a balance that fell since: towards the price it still moves
    stand.decide('adjust', stop=97.5, check=10_000)
    stand.look()
    assert stand.trade['stop'] == 97.5
    stand.decide('adjust', stop=101., target=108., check=10_000)
    stand.look()
    assert (stand.trade['stop'], stand.trade['target'], stand.trade['first_stop']) == (101, 108, 98)
    stand.decide('close', check=10_000)
    stand.taken()
    assert stand.trade['status'] == 'open'
    assert stand.step(103, 104, 102, 104) is None, 'its own close is no news to it'
    assert (stand.trade['ended_by'], stand.trade['exit']) == ('ai', 103) and stand.trade['result_r'] > 0
    stand.decide('close', check=10_000)
    stand.look()
    assert 'no open position' in stand.words


def test_a_moved_stop_or_target_holds_from_the_next_candle_never_for_prices_before_it(stand):
    """five readers of 2026-12-28, two of them alone: a target set at 108 after a spike to 112 was "reached", a stop set at 104 was "passed" by the open of 100 before it"""
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    # in this candle: down to 97, up to 112, back to 105, and only then the decision
    stand.decide('adjust', stop=99., target=108., check=10_000)
    stand.look()
    assert stand.words == 'Stop 99, target 108, from the open of the next 5-minute candle.' and stand.trade['stop'] == 99
    assert stand.step(100, 112, 97, 105) is None and stand.trade['status'] == 'open'
    assert 'the target was reached' in stand.step(105, 108, 104, 107)[0] and stand.trade['exit'] == 108


def test_two_moves_and_an_outage_keep_each_level_to_its_own_candles(stand):
    stand.decide('open', side='short', stop=110., target=90., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    stand.m.down = True
    stand.decide('adjust', stop=106., check=10_000)
    stand.step(100, 107, 99, 100)                          # 107 is within the old stop, which still holds in this candle
    stand.decide('adjust', stop=103., check=10_000)
    stand.step(100, 105, 99, 100)                          # and 105 within 106
    stand.m.down = False
    assert stand.look() is None and stand.trade['status'] == 'open'
    assert 'the stop was reached' in stand.step(100, 104, 100, 104)[0] and (stand.trade['exit'], stand.trade['stop'], stand.trade['first_stop']) == (103, 103, 110)


def test_the_stop_that_ended_a_trade_is_the_one_written_down(stand):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    stand.decide('adjust', stop=99., check=10_000)
    assert 'the stop was reached' in stand.step(100, 100, 94, 100)[0] and (stand.trade['exit'], stand.trade['stop']) == (95, 95)


def test_an_entry_that_has_begun_cannot_be_taken_back_for_nothing(stand):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.look()
    stand.step()                                           # its candle is open now, and falls
    stand.decide('close', check=10_000)
    stand.look()
    assert stand.words == 'Closed at the open of the next 5-minute candle.'
    stand.step(100, 100, 97, 97)
    stand.step(97, 97, 97, 97)
    assert (stand.trade['entry'], stand.trade['exit'], stand.trade['ended_by']) == (100, 97, 'ai') and stand.trade['result_usd'] < -50


def test_what_changed_before_its_candle_stops_an_entry(stand):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.look()
    stand.set(paused=True)
    stand.step()
    stand.step(100, 100, 100, 100)
    assert stand.trade['status'] == 'not_entered' and stand.trade['not_entered'] == 'trading is paused by the owner'


def test_a_loss_that_came_after_an_entry_does_not_undo_it(stand):
    """read candle by candle it goes in; read at once, after an outage, the older trade's later stop came first"""
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    stand.decide('open', ticker=B, side='long', stop=90., check=10_000)
    stand.look()
    stand.m.down = True
    stand.step()
    stand.step(100, 100, 100, 100)
    stand.step(100, 100, 94, 94)
    stand.m.down = False
    stand.look()
    assert [t['status'] for t in stand.rows('SELECT status FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader)] == ['closed', 'open']


@pytest.mark.parametrize('what', [{'stop': float('inf'), 'side': 'short'}, {'stop': 95., 'side': 'long', 'risk': 5e-324}, {'stop': 95., 'side': 'long', 'target': float('nan')}])
def test_figures_that_cannot_be_traded_fall_alone(stand, what):
    """the gateway refuses them; were one in the journal, it froze the whole account and no stop was followed any more (2026-12-28)"""
    stand.decide('open', ticker=B, side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100, ticker=B)
    stand.decide('open', check=10_000, **what)
    stand.taken()
    called = stand.step(100, 100, 94, 94, ticker=B)
    with stand.page() as page:
        assert page('/v1/state')[0] == 200
    first = stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id LIMIT 1', stand.trader)[0]
    assert (first['status'], first['ended_by']) == ('closed', 'stop') and any('the stop was reached' in x for x in called or stand.claude.calls)


def test_a_trade_that_cannot_be_followed_holds_up_no_other_and_the_owner_is_told(stand, monkeypatch):
    for t in (A, B):
        stand.decide('open', ticker=t, side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    whole = type(stand.e.desk).follow

    async def follow(self, c, acc, t, *more):
        if t['ticker'] == A:
            raise ValueError('a bug')
        await whole(self, c, acc, t, *more)
    monkeypatch.setattr(type(stand.e.desk), 'follow', follow)
    stand.step(100, 100, 94, 94, ticker=B)
    assert stand.rows("SELECT ticker::text FROM ai_trader.trade WHERE trader = %s AND status = 'closed'", stand.trader) == [{'ticker': B}]
    stand.step(n=4)
    with stand.page() as page:
        late = page('/v1/state')[1]['traders'][0]['prices_late']
    assert late['tickers'] == [A]


def test_a_coin_nobody_trades_for_a_while_is_not_late_and_a_feed_that_stands_still_is(stand):
    """2026-12-29: "prices stopped" was told 15 times in a day, for CVX without a trade in 15 minutes"""
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    late = lambda: stand.e.late({A})                       # noqa: E731
    stand.m.quiet = {A: None}
    stand.step(ticker=B, n=8)
    assert late() is None and stand.trade['status'] == 'open'
    stand.m.quiet = {A: stand.m.now // 300 * 300}
    stand.step(ticker=B, n=5)
    assert late()['tickers'] == [A]
    stand.m.quiet = {}
    assert 'the stop was reached' in stand.step(100, 100, 94, 94)[0] and late() is None


def test_a_funding_rate_that_comes_after_its_candle_is_not_lost(stand):
    """it comes from 12 seconds after a close, the engine looks every 10: most candles were charged nothing"""
    stand.m.rate, stand.m.rate_late = 8760., 30
    stand.decide('open', side='long', stop=90., check=10_000)
    stand.taken()
    stand.step(n=13)
    assert stand.trade['funding_usd'] == pytest.approx(stand.trade['quantity'] * 100 * .01 * 13 / 12)


def test_a_coin_that_left_the_list_can_be_closed(stand):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.step(100, 102, 100, 102)
    stand.m.gone, stand.m.unlisted = {A}, {A}
    stand.step(n=2)
    stand.decide('close', check=10_000)
    stand.step(n=2)
    assert stand.trade['status'] == 'open', 'it may come back'
    said = [stand.step() for _ in range(8)]
    assert any(x and 'closed at the last price known, 102' in x[0] for x in said) and (stand.trade['ended_by'], stand.trade['exit']) == ('ai', 102)


def test_one_that_waits_for_its_candle_waits_until_the_coin_leaves_the_list(stand):
    """a coin nobody trades for a while has no candle; it goes in at the first that comes"""
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.look()
    stand.m.gone = {A}
    stand.step(n=12)
    assert stand.trade['status'] == 'entering'
    stand.m.gone = set()
    stand.look()
    assert stand.trade['status'] == 'open'
    stand.decide('open', ticker=B, side='long', stop=95., check=10_000)
    stand.look()
    stand.m.gone, stand.m.unlisted = {B}, {B}
    stand.step(n=9)
    assert (stand.trade['status'], stand.trade['not_entered']) == ('not_entered', 'the coin is not read any more')


def test_a_coin_that_is_read_late_after_a_restart_still_rings(stand):
    stand.alarm(coins=None, op='crosses_above')
    stand.step()
    stand.m.tick(100, 106, 100, 106, ticker=B)
    stand.m.tick(106, 106, 100, 100, ticker=B)
    stand.m.now += 5
    stand.start()
    stand.m.gone = {B}                                     # listed, and not read yet
    assert stand.look() is None
    stand.m.gone = set()
    stand.m.now += 20
    [why] = stand.look()
    assert why.startswith(RANG) and 'HYPE Price 106' in why


def test_a_decision_taken_back_before_its_candle(stand):
    stand.decide('open', side='long', stop=98., check=10_000)
    stand.decide('close', check=10_000)
    stand.look()
    assert stand.trade['status'] == 'not_entered' and 'Taken back' in stand.words


def test_funding_is_part_of_the_result(stand):
    stand.m.rate = 8760.                                  # 1% an hour, so that it can be seen
    stand.decide('open', side='long', stop=90., check=10_000)
    stand.taken()
    stand.step(n=13)
    assert stand.trade['funding_usd'] == pytest.approx(stand.trade['quantity'] * 100 * .01 * 13 / 12)


def test_a_handoff_ends_a_call_and_a_call_need_not_decide(stand):
    """the user 2026-12-28: "tidak perlu setiap pemanggilan AI menghasilkan keputusan" """
    stand.hand(check=60)
    assert stand.step(n=12) == ['60 minutes have passed since your last call']
    stand.hand(check=30, saw='PUMP fell on no volume.', watch=[{'ticker': B, 'timeframe': '1h', 'indicator': 'rsi', 'output': 'rsi', 'v': 31.0, 'pct': 4}])
    assert stand.step() is None
    assert {r['state'] for r in stand.rows('SELECT state FROM ai_trader.run WHERE trader = %s', stand.trader)} == {'answered'}
    stand.decide('open', side='long', stop=95.)            # one that decides and breaks off has answered as well
    with stand.page() as page:
        d, h, first = page('/v1/state')[1]['traders'][0]['decisions'][:3]
    assert (d['action'], h['action'], h['coin'], first['coin']) == ('open', 'handoff', B, None) and h['decision_id'] < 0 and h['next_check_minutes'] == 30 and h['woke'] == ['60 minutes have passed since your last call']
    assert h['reasons'] == 'What it saw: PUMP fell on no volume.\nFigures: RSI of HYPE on 1h 31'
    stand.hand(check=10_000)
    assert stand.step(n=4) is None, 'the newest one says when: not the thirty minutes before it, nor the decision without a time'


def test_positions_either_way_and_the_oldest_files_make_room(stand, monkeypatch):
    from app.engine import desk
    stand.look()
    acc = stand.rows('SELECT risk_pct, least_leverage, max_leverage, hold_hours, calls_per_day, rest_minutes, must_confirm FROM ai_trader.account WHERE trader = %s', stand.trader)
    assert acc == [{'risk_pct': 3, 'least_leverage': 1, 'max_leverage': 25, 'hold_hours': 168, 'calls_per_day': 30, 'rest_minutes': 120, 'must_confirm': True}]
    stand.hand(check=10_000)
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.decide('open', ticker=B, side='short', stop=105., check=10_000)
    stand.taken()
    stand.step()
    assert [(t['side'], t['status'], t['not_entered']) for t in stand.rows('SELECT side, status, not_entered FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader)] == [('long', 'open', None), ('short', 'open', None)]
    monkeypatch.setattr(desk, 'FILES_ROOM', 25)
    for n in range(4):
        stand.sql("INSERT INTO ai_trader.file (trader, name, about, body) VALUES (%s, %s, 'ten bytes', '0123456789')", stand.trader, f'f{n}.txt')
    stand.sql("INSERT INTO ai_trader.file (trader, name, about, body) VALUES ('somebody-else', 'theirs.txt', 'ten bytes', '0123456789')")
    stand.step(n=13)
    assert [f['name'] for f in stand.rows("SELECT name FROM ai_trader.file WHERE trader IN (%s, 'somebody-else') ORDER BY file_id", stand.trader)] == ['f2.txt', 'f3.txt', 'theirs.txt']


def test_no_hour_holds_a_call_back(stand):
    n = 0
    stand.hand(check=5)
    for i in range(24):
        if stand.step():
            n += 1
            stand.hand(check=5)
    called = [r['called_at'] for r in stand.rows("SELECT called_at FROM ai_trader.run WHERE trader = %s ORDER BY 1", stand.trader)]
    assert n == len(stand.claude.calls) and max(sum(1 for b in called if a <= b < a + timedelta(hours=1)) for a in called) > 5


def test_no_answer_and_a_call_that_is_not_taken(stand):
    stand.hand(check=5)
    assert stand.step()
    assert [stand.step() for _ in range(11)] == [None] * 11, 'nothing is sent while it may still think, nor right after'
    assert stand.rows('SELECT state FROM ai_trader.run WHERE trader = %s ORDER BY run_id DESC LIMIT 1', stand.trader)[0]['state'] == 'silent'
    assert stand.step() == ['Your last call ended without a handoff']
    assert [stand.step() for _ in range(23)] == [None] * 23 and stand.step() == ['Your last call ended without a handoff'], 'twice as long after the second'
    with stand.page() as page:
        t = page('/v1/state')[1]['traders'][0]
    assert t['silent'] == 2 and t['trouble'] == 'its last 2 calls ended without a handoff'
    # the subscription's limit: the reasons are kept, and it is asked again when Claude said so
    stand.hand(check=5)
    stand.claude.answer = lambda n: httpx.Response(429, headers={'retry-after': '1200'})
    before = len(stand.claude.calls)
    stand.step(n=4)
    e = stand.rows('SELECT trouble, hold_until FROM ai_trader.engine WHERE trader = %s', stand.trader)[0]
    assert 'limit' in e['trouble'] and len(stand.claude.calls) == before + 1
    stand.claude.answer = lambda n: httpx.Response(200, json={})
    assert stand.step() is None and stand.step() is not None and stand.rows('SELECT trouble FROM ai_trader.engine WHERE trader = %s', stand.trader)[0]['trouble'] is None


def test_a_call_whose_account_is_not_opened_is_told_after_three_minutes(stand):
    """two AIs were given the connector of a third: they were called, and never opened their own account (the user 2026-12-31: "Ok pasang", to a word on Telegram after 3 minutes)"""
    def used(who=stand.trader):
        stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'read_journal', '{}', true, 5, 5)", who, stand.m.now)
    def told(seconds=0):
        stand.m.now += seconds
        with stand.page() as page:
            return page('/v1/state')[1]['traders'][0]['unopened']
    assert told() is None, 'nobody was called yet'
    used()
    heard = int(stand.m.now)
    stand.m.now += 100
    with stand.page() as page:
        page('/v1/call', {'trader': stand.trader})
    assert stand.look()
    called = int(stand.m.now)
    used('claude-another')                                  # what another account is asked is no word of this one
    assert told(170) is None, 'its session may still be starting'
    assert told(20) == {'since': called, 'last': heard}
    assert told(40 * 60) == {'since': called, 'last': heard}, 'the same outage while it lasts'
    stand.m.now += 30 * 60
    assert stand.look() and len(stand.claude.calls) == 2, 'it is called again an hour later'
    assert told(200) == {'since': called, 'last': heard}, 'a further call that is not opened begins no other outage'
    with stand.page() as page:
        page('/v1/pause', {'trader': stand.trader, 'paused': True})
        paused = page('/v1/state')[1]['traders'][0]['unopened']
        page('/v1/pause', {'trader': stand.trader, 'paused': False})
    assert paused is None, 'nobody waits for a paused one'
    used()
    again = int(stand.m.now)
    assert told(3600) is None, 'it opened its account, and may work for as long as it takes'
    stand.hand(check=5)
    stand.m.now += 3600
    assert stand.look()
    called = int(stand.m.now)
    assert told(181) == {'since': called, 'last': again}, 'the next outage is another'


def test_what_a_silent_call_was_for_is_told_again(stand):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    with stand.page() as page:
        page('/v1/call', {'trader': stand.trader, 'message': 'w' * 900 + ' look at HYPE'})
    [owner, stop] = stand.step(100, 100, 94, 94)
    assert owner.endswith('look at HYPE')
    for hours in (1, 2):                                   # and as long as nobody looked at it
        said = [x for x in (stand.step() for _ in range(12 * hours + 1)) if x]
        assert said == [['Your last call ended without a handoff', f'You were called for: {owner}', f'You were called for: {stop}']]
    stand.step(n=4)
    with stand.page() as page:
        t = page('/v1/state')[1]['traders'][0]
        page('/v1/pause', {'trader': stand.trader, 'paused': True})
        paused = page('/v1/state')[1]['traders'][0]
        page('/v1/pause', {'trader': stand.trader, 'paused': False})
    assert t['silent'] >= 2 and 'ended without' in t['trouble'] and paused['trouble'] is None, 'nobody calls a paused one: it cannot answer'
    stand.hand(check=5)
    stand.step(n=2)
    assert not any('You were called for' in x for x in stand.claude.calls[-1:])


@pytest.mark.parametrize('failure', [httpx.ConnectError, httpx.ConnectTimeout])
def test_a_call_that_never_left_is_made_again(stand, failure):
    def away(n):
        raise failure('away')
    stand.hand(check=5)
    stand.claude.answer = away
    stand.step(n=2)
    stand.claude.answer = lambda n: httpx.Response(200, json={})
    assert stand.step(n=2) or len(stand.claude.calls) > 1


def test_a_call_whose_fate_is_unknown_is_never_sent_twice(stand):
    def lost(n):
        raise httpx.ReadTimeout('lost')
    stand.hand(check=5)
    stand.claude.answer = lost
    stand.step(n=2)
    stand.start()
    stand.step(n=6)
    assert len(stand.claude.calls) == 1


def test_stops_work_while_claude_does_not(stand):
    stand.claude.answer = lambda n: httpx.Response(401)
    stand.decide('open', side='long', stop=98., check=5)
    stand.taken()
    stand.step()
    stand.step(99, 99, 97, 97)
    assert stand.trade['ended_by'] == 'stop' and 'not valid' in stand.rows('SELECT trouble FROM ai_trader.engine WHERE trader = %s', stand.trader)[0]['trouble']


def test_the_service_away_and_back_reads_every_candle_it_missed(stand):
    stand.decide('open', side='long', stop=98., target=120., check=10_000)
    stand.taken()
    stand.step()
    stand.m.gone = {A}
    stand.step(100, 101, 97, 101)                         # the stop is touched while nobody can read it
    assert stand.trade['status'] == 'open'
    stand.m.gone, stand.m.down = set(), True
    with contextlib.suppress(Unavailable):
        stand.step(101, 119, 101, 119)
    stand.m.down = False
    stand.start()
    stand.step(119, 119, 118, 119)
    assert (stand.trade['ended_by'], stand.trade['exit']) == ('stop', 98)


def test_prices_that_stop_coming_are_told_whatever_stopped_them(stand):
    """found by eye 2026-12-28: with the indicator service away the engine looked on, and said it was well"""
    def late(tickers):
        asyncio.run(stand.e.prices(0))
        return stand.e.late(tickers)
    stand.step()
    last = stand.m.now // 300 * 300
    assert late({A, B}) is None and late(()) is None
    stand.m.now += 700
    assert late({A}) is None, 'one candle overdue is no outage'
    stand.m.now += 300                                     # everything answers, and no new candle came
    assert late({A}) == {'since': last, 'tickers': [A]} and late(()) == {'since': last, 'tickers': []}
    for _ in range(5):                                     # one coin alone
        stand.m.gone = {A}
        stand.m.now = stand.m.now // 300 * 300
        stand.m.tick()
    assert late({A, B})['tickers'] == [A] and late({B}) is None and late(()) is None
    stand.m.gone, stand.m.down = set(), True               # the service
    stand.m.now += 1000
    assert late({B})['tickers'] == [B] and late(()) is not None
    stand.start()                                          # and an engine that begins while it is away
    assert late({A}) is None
    stand.m.now += 1000
    assert late({A})['tickers'] == [A]
    stand.m.down = False
    stand.m.now = stand.m.now // 300 * 300
    stand.m.tick()
    assert late({A, B}) is None


def test_one_coin_that_cannot_be_read_does_not_hold_up_the_other(stand):
    for t in (A, B):
        stand.decide('open', ticker=t, side='long', stop=98., check=10_000)
    stand.taken()
    stand.step()
    stand.m.gone = {A}
    assert any('ended at 97' in w for w in stand.step(97, 97, 97, 97, ticker=B))


def test_an_engine_that_was_off_goes_in_where_the_trade_would_have(stand):
    """no entry is lost for being late: its candle is read when the engine is back"""
    stand.decide('open', side='long', stop=98., target=110., check=10_000)
    stand.m.now = stand.m.now // 300 * 300
    for p in (100, 101, 102, 103, 104, 105, 106, 107):
        stand.m.tick(p, p, p, p)
    stand.look()
    assert (stand.trade['status'], stand.trade['entry'], stand.trade['price']) == ('open', 101, 107)


def test_the_books_balance_over_many_trades(stand):
    import random
    rnd = random.Random(3)
    for i in range(60):
        if rnd.random() < .4:
            p, d = stand.m.bars[A][-1][4], rnd.choice([1, -1])
            stand.decide('open', side='long' if d > 0 else 'short', stop=p * (1 - .01 * d), target=p * (1 + .015 * d), check=10_000)
        else:
            stand.hand(check=10_000)
        p = stand.m.bars[A][-1][4]
        c = p * (1 + rnd.gauss(0, .008))
        stand.step(p, max(p, c) * 1.002, min(p, c) * .998, c)
    closed = stand.rows("SELECT * FROM ai_trader.trade WHERE trader = %s AND status = 'closed'", stand.trader)
    assert len(closed) > 8 and all(t['result_r'] >= -1 - 1e-9 for t in closed)
    with TestClient(M.create_app(stand.s, engine=stand.e, loop=False)) as c:
        s = c.get('/v1/state', headers={M.KEY_HEADER: KEY}).json()['traders'][0]
    assert s['balance'] == pytest.approx(10_000 + sum(t['result_usd'] for t in closed)) and s['record']['trades'] == len(closed) == len(s['closed'])
    assert s['value'] == pytest.approx(s['balance'] + sum(t['result_usd'] for t in s['open'] if t['status'] == 'open')) and len(s['points']) >= 5


def test_the_page_is_told_everything_and_can_pause(stand):
    stand.decide('open', side='long', stop=98., target=106., check=90)
    stand.taken()
    stand.step()
    with TestClient(M.create_app(stand.s, engine=stand.e, loop=False)) as c:
        h = {M.KEY_HEADER: KEY}
        assert c.get('/v1/state').status_code == 401 and c.post('/v1/pause', json={}).status_code == 401 and c.get('/v1/state', headers={M.KEY_HEADER: 'x' * 32}).status_code == 401
        assert c.get('/health').json()['ok']
        s = c.get('/v1/state', headers=h).json()
        assert [x['ticker'] for x in s['coins']] == [A, B] and s['coins'][0]['change'] == 1.5
        t = s['traders'][0]
        assert t['open'][0]['strategy'] == 'idea v1'
        assert t['next_check'] - t['decisions'][0]['at'] == 5400 and t['decisions'][0]['done'] and 'Goes in' in t['decisions'][0]['words'] and t['connected'] and t['limits']['hold_hours'] == 168
        assert c.post('/v1/pause', headers=h, json={'trader': 'nobody', 'paused': True}).status_code == 422 and c.post('/v1/pause', headers=h, content=b'x').status_code == 422
        assert c.post('/v1/pause', headers=h, json={'trader': stand.trader, 'paused': True}).json()['paused'] is True
        assert c.get('/v1/state', headers=h).json()['traders'][0]['paused'] is True


def test_paused_calls_nobody_and_the_stop_still_works(stand):
    stand.decide('open', side='long', stop=98., check=60)
    stand.taken()
    stand.step()
    stand.set(paused=True)
    assert stand.step(n=14) is None
    stand.step(97, 97, 97, 97)
    assert stand.trade['ended_by'] == 'gap' and stand.claude.calls == []
    stand.set(paused=False)
    assert 'passed at the open' in stand.look()[0]


def test_an_ai_that_rests_asks_nothing_of_the_services(stand):
    """the user 2027-01-01, of five of the ten: its ideas stay as they are, launched ones too, and nothing is judged or counted for them until it goes on"""
    armed(stand, hold=9)
    stand.m.said = {A: GOOD, B: GOOD}
    stand.step(100, 100, 100, 100)
    assert stand.trader in stand.do(stand.e.alarms)
    stand.set(paused=True)
    assert stand.trader not in stand.do(stand.e.alarms) and not [a for a in stand.e.desk.checked if int(a) in {r['alarm_id'] for r in stand.rows('SELECT alarm_id FROM ai_trader.alarm WHERE trader = %s', stand.trader)}]
    assert replayed(stand) == 0 and stand.m.asked == [], 'no count of the day either'
    stand.step(100, 106, 100, 106)
    assert signals(stand) == [] and stand.rows("SELECT status, launched FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader) == [{'status': 'active', 'launched': True}]
    stand.step(106, 106, 106, 106)
    stand.set(paused=False)
    stand.step(106, 106, 106, 106)
    assert {g['answer'] for g in signals(stand)} <= {'passed'} and not stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader), 'true since it rested: no new signal'
    assert stand.do(stand.e.replay.once) == 1, 'counted as soon as it goes on'
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    assert signals(stand)[-1]['answer'] == 'taken'


def test_two_engines_do_not_work_at_once(database, stand):
    async def run():
        one, two = stand.e, M.Engine(stand.s, worker=stand.m, caller=stand.e.caller, clock=stand.m.clock)
        got = [await one.alone(), await two.alone(), await one.alone()]
        await one.lock.close()
        one.lock = None
        got.append(await two.alone())
        await two.lock.close()
        return got
    assert asyncio.run(run()) == [True, False, True, True]


def test_the_only_copy_does_not_look_like_a_job_and_waits_for_the_version_before(database, stand):
    """ERRORS M1592: the engine's lock, held for life, kept Postgres's memory from being given back."""
    async def run():
        one, plain = stand.e, "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted AND objsubid = 1"
        async with await psycopg.AsyncConnection.connect(database['engine'], autocommit=True) as before:
            await before.execute('SELECT pg_advisory_lock(hashtext(%s))', (M.LOCK,))                  # as the version before held it
            got = [await one.alone()]
        got.append(await one.alone())
        got.append((await (await one.lock.execute(plain)).fetchone())[0])
        await one.lock.close()
        one.lock = None
        return got
    assert asyncio.run(run()) == [False, True, 0]


def test_the_engine_cannot_touch_the_journal_nor_the_gateway_the_books(database, stand):
    for url, statements in ((database['engine'], ("INSERT INTO ai_trader.note (trader, kind, text) VALUES ('x', 'plan', 'abcdef')", 'UPDATE ai_trader.decision SET stop = 1', 'DELETE FROM ai_trader.trade', 'UPDATE ai_trader.handled SET done = true', "UPDATE ai_trader.alarm SET status = 'removed'")),
                            (database['url'], ('UPDATE ai_trader.account SET risk_pct = 5', 'UPDATE ai_trader.account SET calls_per_day = 200', 'SELECT * FROM ai_trader.owner_call', 'UPDATE ai_trader.alarm_ring SET run_id = NULL', 'UPDATE ai_trader.alarm SET quiet_minutes = 5', "INSERT INTO ai_trader.account (trader) VALUES ('x')", 'UPDATE ai_trader.trade SET result_usd = 9', 'UPDATE ai_trader.engine SET pending = NULL', 'INSERT INTO ai_trader.run (trader, reasons) VALUES (\'x\', \'[]\')'))):
        with psycopg.connect(url, autocommit=True) as c:
            for s in statements:
                with pytest.raises(psycopg.errors.InsufficientPrivilege):
                    c.execute(s)


def shape(v):
    """names and kinds of a value; a list by its first entry, and nothing said of an empty one or of a null"""
    return {k: shape(x) for k, x in v.items()} if isinstance(v, dict) else [shape(v[0])] if isinstance(v, list) and v else None if v is None or v == [] else 'number' if isinstance(v, (int, float)) and not isinstance(v, bool) else type(v).__name__


def fits(a, b, at=''):
    if a is None or b is None:
        return
    if isinstance(a, dict):
        assert isinstance(b, dict) and a.keys() == b.keys(), f'{at}: {sorted(a)} and {sorted(b)}'
        for k in a:
            fits(a[k], b[k], f'{at}.{k}')
    elif isinstance(a, list):
        fits(a[0], b[0], at + '[]')
    else:
        assert a == b, f'{at}: {a} and {b}'


def test_the_sample_is_what_the_engine_says(stand):
    """edge-bff's tests and the page's look check stand on tests/sample.py's answer: it still has the engine's shape"""
    from pathlib import Path
    sample = json.loads((Path(__file__).resolve().parents[2] / 'edge-bff/strategy_monitor/tests/look/ai_state.json').read_text())
    stand.decide('open', side='long', stop=98., target=104., check=5)
    stand.taken()
    stand.step()
    stand.alarm(level=105.5)
    with stand.page() as page:
        assert page('/v1/call', {'trader': stand.trader, 'at': stand.m.now + 90_000, 'days': [1], 'message': 'cek'})[0] == 200
    stand.step(104, 105, 104, 105)
    stand.decide('open', side='long', stop=98., check=90)
    stand.taken()
    stand.step()
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry) SELECT trader, name, 2, status, rules, reason, %s FROM ai_trader.strategy WHERE trader = %s AND name = 'idea' LIMIT 1", Jsonb({'side': 'long', 'coins': [A], 'timeframe': '1h'}), stand.trader)
    with TestClient(M.create_app(stand.s, engine=stand.e, loop=False)) as c:
        fits(shape(sample), shape(c.get('/v1/state', headers={M.KEY_HEADER: KEY}).json()))


def test_a_trade_that_ended_is_measured_then_and_three_days_later(stand):
    """the user 2026-12-29: "Perlu ada pemantauan yang gagal, kenapa gagal": the readings at the entry and the exit, the way between them, and what the price did after a stop that stood too near"""
    m, asked = stand.m, []
    stand.sql("INSERT INTO ai_trader.trade_moment (trade_id, moment, at, figures) SELECT trade_id, m, now(), '{}' FROM ai_trader.trade, unnest(ARRAY['entry', 'exit', 'after']) m WHERE status = 'closed' ON CONFLICT DO NOTHING")      # those of the other tests
    stand.sql('INSERT INTO ai_trader.ring_after (ring_id, ticker, high_pct, low_pct) SELECT ring_id, tickers[1], 0, 0 FROM ai_trader.alarm_ring ON CONFLICT DO NOTHING')

    async def then(ticker, at, tfs):
        m.ok(ticker)
        asked.append((ticker, at, tfs))
        return {'frames': [{'tf': '1h', 'readings': {'rsi': {'rsi': {'kind': 'figure', 'v': 71.5, 'pct': 96.0}}, 'sma': {'sma': {'kind': 'line', 'v': 99., 'away': 1.5, 'pct': 80.0}},
                                                     'dv_liquidations': {'bar_l': {'kind': 'flag', 'on': True, 'ago': 1}}, 'supertrend': {'direction': {'kind': 'state', 'v': 1}}}}]}
    m.then, said = then, []
    stand.e.desk.log = lambda event, **f: said.append((event, f['moment']))
    stand.decide('open', side='long', stop=98, target=106)
    stand.taken()
    stand.step(100, 101, 99.5, 101)
    stand.step(101, 101, 97, 97.5)
    [t] = stand.rows('SELECT * FROM ai_trader.trade WHERE trader = %s', stand.trader)
    assert t['status'] == 'closed' and t['ended_by'] == 'stop'
    moments = lambda: {x['moment']: x['figures'] for x in stand.rows('SELECT moment, figures FROM ai_trader.trade_moment WHERE trade_id = %s', t['trade_id'])}  # noqa: E731
    m.gone.add(A)
    stand.study()
    assert moments() == {} and said == [('trade_not_measured', 'exit')], 'what cannot be read is read later'
    m.gone.clear()
    stand.study()
    assert moments() == {} and not asked, 'not at every look'
    m.now += 601
    stand.study()
    assert asked == [(A, t['entry_at'].timestamp(), ('5m', '15m', '1h', '4h')), (A, t['ended_at'].timestamp(), ('5m', '15m', '1h', '4h'))]
    got = moments()
    assert got['entry'] == {'frames': {'1h': {'rsi.rsi': {'v': 71.5, 'pct': 96.0}, 'sma.sma': {'v': 1.5, 'pct': 80.0}, 'dv_liquidations.bar_l': {'on': True}, 'supertrend.direction': {'v': 1}}}}
    way = got['exit']['way']
    assert round(way['best_r'], 3) == .5 and round(way['worst_r'], 3) == -1.5 and way['others_pct'] == 0 and round(way['coin_pct'], 3) == -2
    stand.study()
    assert set(moments()) == {'entry', 'exit'}, 'the three days are not over'
    for i in range(3 * 288 + 2):
        m.tick(**({'o': 98, 'h': 106.5, 'l': 98, 'c': 104} if i == 100 else {}))
    stand.study()
    after = moments()['after']
    assert round(after['best_r'], 2) == 3.25 and after['target_hours'] is not None and 7 < after['target_hours'] < 10 and round(after['h72'], 2) == round(100 * (104 / 98 - 1), 2)
    n = len(asked)
    stand.study()
    assert len(asked) == n and len(moments()) == 3, 'once'


def test_what_the_price_did_after_a_ring_is_measured_whether_it_was_traded_or_not(stand):
    """the user 2026-12-29: "audit lagi, ada celah apa saja": an alarm that rang and was left taught nobody anything"""
    m, said = stand.m, []
    stand.sql("INSERT INTO ai_trader.trade_moment (trade_id, moment, at, figures) SELECT trade_id, m, now(), '{}' FROM ai_trader.trade, unnest(ARRAY['entry', 'exit', 'after']) m WHERE status = 'closed' ON CONFLICT DO NOTHING")
    stand.sql('INSERT INTO ai_trader.ring_after (ring_id, ticker, high_pct, low_pct) SELECT ring_id, tickers[1], 0, 0 FROM ai_trader.alarm_ring ON CONFLICT DO NOTHING')
    stand.e.desk.log = lambda event, **f: said.append(event)
    stand.alarm()
    stand.step(100, 104, 100, 104)
    stand.step(104, 107, 104, 106)
    [ring] = stand.rows('SELECT ring_id FROM ai_trader.alarm_ring WHERE trader = %s', stand.trader)
    after = lambda: stand.rows('SELECT ticker::text, h24_pct, h72_pct, high_pct, low_pct FROM ai_trader.ring_after WHERE ring_id = %s', ring['ring_id'])  # noqa: E731
    stand.study()
    assert after() == [] and said == [], 'its 72 hours are not over'
    for i in range(3 * 288 + 4):
        m.tick(**({'o': 100, 'h': 127.2, 'l': 53, 'c': 116.6} if i == 100 else {}))
    m.gone.add(A)
    stand.study()
    assert after() == [] and said == ['ring_not_measured'], 'what cannot be read is read later'
    m.gone.clear()
    stand.study()
    assert after() == [], 'not at every look'
    m.now += 601
    stand.study()
    [x] = after()
    assert x['ticker'] == A and round(x['high_pct']) == 20 and round(x['low_pct']) == -50 and round(x['h24_pct']) == round(x['h72_pct']) == 10
    stand.study()
    assert len(after()) == 1, 'once'


def test_a_call_says_when_a_position_of_before_has_been_held_long_enough(stand):
    """the trades that were open when the engine began to close them itself have no such hour: their AI closes them"""
    stand.sql('UPDATE ai_trader.strategy SET hold_hours = 1 WHERE strategy_id = %s', stand.strategy)
    stand.look()
    stand.decide('open', side='long', stop=90, target=130)
    stand.taken()
    stand.step()
    stand.sql('UPDATE ai_trader.trade SET hold_hours = NULL WHERE trader = %s', stand.trader)
    stand.hand(check=5)
    [_] = stand.step(n=2)
    assert 'OPEN POSITIONS 1' in stand.claude.calls[-1] and 'ITS TIME IS OVER' not in stand.claude.calls[-1]
    stand.hand(check=60)
    stand.step(n=14)
    assert 'ITS TIME IS OVER: its strategy holds 1 hours at most' in stand.claude.calls[-1] and stand.trade['status'] == 'open'


def test_the_owner_sets_its_theme_and_what_each_theme_made_is_kept_apart(stand):
    """the user 2026-12-29: "tambah juga fitur atur tema di EDGE, liat historical tema" """
    theme = lambda page, **b: page('/v1/theme', {'trader': stand.trader, 'name': 'Momentum', 'words': 'Follow those who are forced out.', **b})  # noqa: E731
    mine = lambda page: page('/v1/state')[1]['traders'][0]  # noqa: E731
    stand.look()
    stand.alarm()
    with stand.page() as page:
        assert mine(page)['themes'] == [] and mine(page)['sub_agents'] is False
        for wrong in ({'name': 'x'}, {'name': 'n' * 41}, {'name': None}, {'words': 'short'}, {'words': 'w' * 2001}, {'words': 7}, {'retire': 'yes'}):
            assert theme(page, **wrong)[0] == 422, wrong
        assert page('/v1/theme', {'trader': 'nobody', 'name': 'Momentum', 'words': 'w' * 20})[0] == 422
        assert theme(page, name='  Free   choice ')[1] == {'trader': stand.trader, 'name': 'Free choice', 'retired': 0} and theme(page, name='Free choice')[0] == 409
    stand.m.now += 5
    stand.decide('open', side='long', stop=98, target=106)
    stand.taken()
    stand.step(100, 107, 100, 107)
    stand.m.now += 5
    with stand.page() as page:
        assert len(mine(page)['alarms']) == 1
        assert theme(page, retire=True)[1]['retired'] == 2, 'its strategy and its alarm'
        a = mine(page)
        assert a['alarms'] == [] and [s['status'] for s in a['strategies']] == ['retired'] and 'Free choice' in a['strategies'][0]['reason']
        assert [(t['name'], t['record']['trades'], t['end'] is None) for t in a['themes']] == [('Momentum', 0, True), ('Free choice', 1, False)] and a['themes'][1]['record']['won'] == 1
        assert {'Free choice', 'Momentum', 'Short covering'} <= {t['name'] for t in page('/v1/state')[1]['themes']}, 'chosen from every theme any AI had'


def test_a_long_research_is_no_silence_and_its_answer_counts(stand):
    """sub-agents work one after another and ask one another, an hour without a word, for all ten the same (the user 2026-12-29); an answer belongs to the call before it, however late, unless another call was made since"""
    state = lambda: [r['state'] for r in stand.rows('SELECT state FROM ai_trader.run WHERE trader = %s ORDER BY run_id', stand.trader)]  # noqa: E731
    used = lambda: stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'history.csv', '{}', true, 5, 5)", stand.trader, stand.m.now)  # noqa: E731
    def call():
        with stand.page() as page:
            assert page('/v1/call', {'trader': stand.trader})[0] == 200
        assert stand.look()
    call()
    used()
    stand.m.now += 55 * 60
    stand.look()
    assert state() == ['answered', 'called'], 'it may work for an hour'
    stand.hand(check=10_000)
    stand.look()
    assert state()[1] == 'answered', 'however late'
    call()
    used()
    stand.m.now += 61 * 60
    stand.look()
    assert state()[2:] == ['silent', 'called'], 'after a silence of an hour it is called again'
    stand.m.now += 60
    stand.hand(check=10_000)
    stand.look()
    assert state() == ['answered', 'answered', 'silent', 'answered'], 'the answer belongs to the newest call before it'


PLAN = {'side': 'long', 'timeframe': '5m', 'coins': [A, B], 'stop_atr': 2, 'target_atr': 3, 'conditions': [{'indicator': 'price', 'output': None, 'compare': 'value', 'op': 'above', 'level': 105}]}


def armed(stand, hold=1, launched=True, **more):
    """a strategy whose entry rule EDGE judges and its AI launched, as the gateway saves one"""
    stand.m.readings = {t: {'atr': {'atr': {'kind': 'figure', 'v': 2.0, 'pct': 50.0}}} for t in (A, B)}
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, hold_hours, entry, launched) VALUES (%s, 'push', 1, 'active', 'rules of twenty letters', 'reason of twenty letters', %s, %s, %s)", stand.trader, hold, Jsonb({**PLAN, **more}), launched)
    stand.alarm(name='push', coins=(A, B))
    stand.sql("UPDATE ai_trader.alarm a SET strategy_id = s.strategy_id FROM ai_trader.strategy s WHERE s.trader = a.trader AND s.name = 'push' AND a.name = 'push' AND a.trader = %s", stand.trader)


def signals(stand):
    return stand.rows('SELECT * FROM ai_trader.signal WHERE trader = %s ORDER BY signal_id', stand.trader)


def test_the_engine_goes_in_by_itself_when_the_entry_rule_comes_true(stand):
    """the user 2026-12-29: "Kalau Edge sudah mendeteksi syaratnya dipakai oleh AI, nanti langsung masuk", then the AI is called"""
    armed(stand)
    stand.step(100, 100, 100, 100)
    stand.claude.calls.clear()
    stand.m.live = {A: 108}                                 # the price of that moment, not the 106 its candle closed at
    called = stand.step(100, 106, 100, 106)
    [g] = signals(stand)
    assert (g['ticker'], g['side'], g['timeframe'], g['at'].timestamp(), g['hold_hours'], g['answer'], g['stop_distance'], g['target_distance']) == (A, 'long', '5m', stand.m.now // 300 * 300, 1, 'taken', 4, 6) and g['ring_id'] and g['decision_id']
    assert g['checks'] == [{'words': 'Price: above 105', 'met': True, 'now': 106.0, 'beside': None}]
    [d] = stand.rows("SELECT * FROM ai_trader.decision WHERE trader = %s AND by_edge", stand.trader)
    assert (d['action'], d['signal_id'], d['stop'], d['target'], d['risk_pct']) == ('open', g['signal_id'], 104, 114, 3) and d['price'] == 108 and d['reasons'].startswith('EDGE went in by itself: every condition of push v1 was true at the 5m close of ') and 'Price: above 105 (106)' in d['reasons']
    # it goes in at once (the user 2026-12-31: "EDGE langsung masuk"), seconds after the close and not at the open of the next candle
    t = stand.trade
    assert (t['status'], t['entry'], t['stop'], t['first_stop'], t['target'], t['hold_hours']) == ('open', 108, 104, 104, 114, 1) and t['entry_at'] == d['created_at'] and 0 < t['entry_at'].timestamp() % 300 < 60 and t['read_to'].timestamp() % 300 == 0
    assert len(called) == 1 and called[0].startswith(f'EDGE WENT IN FOR YOU, trade {t["trade_id"]}: long CRYPTO:BTC at 108, stop 104, target 114, 3.0% at risk, 0.8x, Risk Reward 1.50 from there, the stop 3.70% away, by push v1 (its rule came true at the 5m close of ')
    with stand.page() as page:
        told = page('/v1/state')[1]['traders'][0]
    assert [d for d in told['decisions'] if d['by_edge']][0]['woke'] is None and told['open'][0]['why']['opened'].startswith('EDGE went in by itself')
    stand.m.live = {}
    stand.step(108, 113.9, 108, 113)
    assert stand.trade['status'] == 'open', 'the target from the close, 112, is not the one that holds'


@pytest.mark.parametrize('candle, ended', [((107, 114.5, 106, 109), None), ((107, 114.5, 106, 114.2), ('target', 114)), ((107, 109, 103.9, 108), ('stop', 104)), ((107, 109, 104.1, 108), None)])
def test_the_candle_it_went_in_while_it_ran_counts_for_it_only_what_is_certain(stand, candle, ended):
    """its high may have been before the entry, its close was not; its low is taken to have come after"""
    armed(stand)
    stand.step(100, 100, 100, 100)
    stand.m.live = {A: 108}
    stand.step(100, 106, 100, 106)
    assert (stand.trade['status'], stand.trade['stop'], stand.trade['target']) == ('open', 104, 114)
    stand.step(*candle)
    t = stand.trade
    assert (t['ended_by'], t['exit']) == ended if ended else (t['status'], t['price'], t['read_to'].timestamp()) == ('open', candle[3], stand.m.now // 300 * 300)
    if not ended:
        stand.step(108, 114, 108, 110)
        assert (stand.trade['ended_by'], stand.trade['exit']) == ('target', 114), 'from the next one on it is a candle as every other'


def test_a_price_that_is_a_minute_old_is_not_gone_in_at(stand):
    """the engine was away between what it decided and carrying it out: the next candle is waited for, as before"""
    armed(stand, hold=9)
    stand.step(100, 100, 100, 100)
    stand.start()
    dark(stand, 106)
    stand.look()                                            # decided
    stand.m.now += 61
    stand.look()
    assert stand.trade['status'] == 'entering'
    stand.step(107, 107, 107, 107)
    stand.step(107, 107, 107, 107)
    t = stand.trade
    assert (t['status'], t['entry'], t['stop'], t['entry_at'].timestamp() % 300) == ('open', 107, 103, 0)


def test_a_strategy_its_ai_has_not_launched_is_followed_and_never_traded(stand):
    """the user 2026-12-29: "strategi itu harus AI yang menentukan boleh diluncurkan atau tidak ... Kalau kondisinya masih ragu ya jangan dijalankan" """
    armed(stand, launched=False)
    stand.step(100, 100, 100, 100)
    stand.claude.calls.clear()
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 106, 106)
    [g] = signals(stand)
    assert (g['answer'], g['why_not'], g['decision_id'], g['stop_distance']) == ('passed', 'not_launched', None, 4) and not stand.claude.calls
    assert not stand.rows('SELECT 1 FROM ai_trader.decision WHERE trader = %s AND action = %s', stand.trader, 'open')
    # its AI agrees while the rule is true: that is no new signal, and the engine waits for the next one (the user 2026-12-30: "Ok gas")
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry, launched) SELECT trader, name, 2, status, rules, reason, entry, true FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)
    stand.alarm(name='push', coins=(A, B))
    stand.sql("UPDATE ai_trader.alarm a SET strategy_id = s.strategy_id FROM ai_trader.strategy s WHERE s.trader = a.trader AND s.name = 'push' AND s.version = 2 AND a.version = 2 AND a.name = 'push' AND a.trader = %s", stand.trader)
    stand.step(106, 106, 106, 106)
    assert [(g['answer'], g['why_not']) for g in signals(stand)] == [('passed', 'not_launched'), ('passed', 'not_new')] and not stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader)
    stand.step(106, 106, 100, 100)
    stand.step(100, 106, 100, 106)
    assert signals(stand)[-1]['answer'] == 'taken'


def test_an_entry_of_the_engine_is_no_answer_of_the_ai(stand):
    armed(stand)
    stand.step(100, 100, 100, 100)
    with stand.page() as page:
        assert page('/v1/call', {'trader': stand.trader})[0] == 200
    assert stand.look() == ['Your owner asks for this call']
    stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'read_journal', '{}', true, 5, 5)", stand.trader, stand.m.now)
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 106, 106)
    stand.step(106, 106, 106, 106)
    assert [r['state'] for r in stand.rows('SELECT state FROM ai_trader.run WHERE trader = %s ORDER BY run_id', stand.trader)][-1] == 'called', 'the call is still being answered'
    [x] = stand.rows('SELECT a.* FROM ai_trader.added a JOIN ai_trader.run r USING (run_id) WHERE r.trader = %s', stand.trader)
    assert 'EDGE WENT IN FOR YOU' in x['words'] and not x['owner'] and len(stand.claude.calls) == 1, 'what came during the call goes to the session that answers it'
    stand.sql('UPDATE ai_trader.added SET told_at = now() WHERE added_id = %s', x['added_id'])
    stand.hand(check=10_000)
    assert stand.step(106, 106, 106, 106) is None, 'and is no reason for another'


def test_a_session_is_at_work_until_it_hands_over(stand):
    """the user 2026-12-30, after two sessions of claude-6 worked side by side: "Beresin aja di 1 sesi" """
    state = lambda: [r['state'] for r in stand.rows('SELECT state FROM ai_trader.run WHERE trader = %s ORDER BY run_id', stand.trader)][1:]  # noqa: E731
    used = lambda: stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'read_sheet', '{}', true, 5, 5)", stand.trader, stand.m.now)  # noqa: E731
    stand.alarm()
    stand.alarm('higher', level=107.)
    assert len(stand.step(100, 106, 100, 106)) == 1
    used()
    stand.decide('open', side='long', stop=90.)            # a decision ends nothing: half an hour later its session is still the one that is told
    stand.m.now += 1800
    assert stand.step(106, 108, 106, 108) is None and state() == ['called'] and len(stand.claude.calls) == 1
    assert ['"higher" rang' in x['words'] for x in stand.rows('SELECT a.words FROM ai_trader.added a JOIN ai_trader.run r USING (run_id) WHERE r.trader = %s', stand.trader)] == [True]
    assert not stand.rows('SELECT 1 FROM ai_trader.alarm_ring WHERE trader = %s AND run_id IS NULL', stand.trader)
    # an hour without a word: it broke off, and a decision it made is its answer
    stand.m.now += 3700
    stand.look()
    assert state()[0] == 'answered' and '"higher" rang' in ' '.join(stand.claude.calls[-1:]), 'what it never saw goes with the next call'
    # one that is given up and heard of again is at work after all: no second one beside it
    stand.m.now += 1000
    stand.look()
    assert state()[1] == 'silent'
    stand.m.now += 60
    used()
    stand.m.now += 200
    stand.look()
    assert state()[1] == 'called'
    stand.m.now += 2400
    assert stand.look() is None and len(state()) == 2
    stand.hand(check=10_000)
    stand.look()
    assert state() == ['answered', 'answered']


@pytest.mark.parametrize('mode, went', [(None, 4), ('strategy', 2), ('coin', 1)])
def test_an_ai_may_have_one_position_at_a_time(stand, mode, went):
    """claude-6 and claude-8 measured what stacking costs (2026-12-29): theirs to choose, no rule of EDGE's"""
    armed(stand, hold=40, stop_atr=9, target_atr=12, one_at_a_time=mode)
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, hold_hours, entry, launched) SELECT trader, 'twin', 1, status, rules, reason, hold_hours, entry, launched FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)
    stand.alarm(name='twin', coins=(A, B))
    stand.sql("UPDATE ai_trader.alarm a SET strategy_id = s.strategy_id FROM ai_trader.strategy s WHERE s.trader = a.trader AND s.name = 'twin' AND a.name = 'twin' AND a.trader = %s", stand.trader)
    stand.step(100, 100, 100, 100)
    for close in (106, 106, 100, 106, 106, 106):           # both rules come true at the same close, twice
        stand.step(close, close, close, close)
    assert len(stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader)) == went
    left = [g for g in signals(stand) if g['answer'] == 'passed']
    assert len(signals(stand)) == 4 and [g['why_not'] for g in left] == ['held'] * (4 - went) and all(g['stop_distance'] == 18 for g in left), 'written down and followed'


SWING = {'indicator': 'alpha_price_structure_v2', 'output': 'swing_high', 'timeframe': '1h'}


def test_a_target_stands_before_the_swing_high_of_the_timeframe_its_ai_named(stand):
    """found by the user 2026-12-29: a long in a downtrend whose target, so many ATR away, stood above the last swing high"""
    armed(stand, hold=9, target_at={**SWING, 'gap_atr': .25})
    stand.m.longer = {'1h': {'alpha_price_structure_v2': {'swing_high': {'kind': 'line', 'v': 111.5, 'away': -5.}}}}
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    [g], [d] = signals(stand), stand.rows('SELECT * FROM ai_trader.decision WHERE trader = %s AND by_edge', stand.trader)
    assert (g['answer'], g['stop_distance'], g['target_distance'], d['target'], d['stop_distance'], d['target_distance']) == ('taken', 4, 5, 111, 4, None) and 'The target stands at ' in d['reasons'] and 'on 1h, 111.5.' in d['reasons']
    t = stand.trade
    assert (t['status'], t['entry'], t['stop'], t['target']) == ('open', 106, 102, 111), 'the stop keeps its distance from the price it went in at, the target its place'
    stand.step(106, 107, 106, 107)                          # the candle it went in while it ran
    stand.step(107, 111, 107, 110)
    assert (stand.trade['ended_by'], stand.trade['exit']) == ('target', 111)


@pytest.mark.parametrize('launched', [True, False])
def test_without_room_before_the_line_edge_stays_out_and_follows_what_it_left(stand, launched):
    armed(stand, hold=9, launched=launched, target_at=SWING)
    stand.m.longer = {'1h': {'alpha_price_structure_v2': {'swing_high': {'kind': 'line', 'v': 110., 'away': -4.}}}}
    stand.step(100, 100, 100, 100)
    stand.claude.calls.clear()
    stand.step(100, 106, 100, 106)                        # 4 to the line, 4 to the stop: Risk Reward 1
    stand.step(106, 106, 106, 106)
    [g] = signals(stand)
    assert (g['answer'], g['why_not'], g['decision_id'], g['stop_distance'], g['target_distance']) == ('passed', 'no_room', None, 4, 6) and not stand.claude.calls
    assert not stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader)
    # the price has passed the line: nothing stands in the way any more, and the target in ATR holds alone
    stand.m.longer['1h']['alpha_price_structure_v2']['swing_high']['v'] = 105.
    stand.step(106, 106, 100, 100)
    stand.step(100, 106, 100, 106)
    assert [(g['why_not'], g['target_distance']) for g in signals(stand)] == [('no_room', 6), (None if launched else 'not_launched', 6)]


def test_edge_goes_in_only_on_the_coins_a_strategy_is_launched_on(stand):
    """the user 2026-12-31: "itulah yg eligible untuk di launch, for that coin"; on the others its signals are followed as those of a draft, and its AI is not called for them"""
    armed(stand, hold=9)
    stand.sql("UPDATE ai_trader.strategy SET launched_on = %s WHERE trader = %s AND launched", [B], stand.trader)
    stand.step(100, 100, 100, 100)
    stand.claude.calls.clear()
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 106, 106)
    assert [(g['ticker'], g['answer'], g['why_not']) for g in signals(stand)] == [(A, 'passed', 'not_launched')] and not stand.claude.calls
    stand.step(ticker=B, o=107, h=107, l=107, c=107)
    assert [(g['ticker'], g['answer']) for g in signals(stand)][-1] == (B, 'taken')
    # the page tells those that were not traded, and of a strategy that runs on every coin nothing (the user 2026-12-31: "tampilkan juga sinyal koin yang tidak lolos di tab Strategies")
    told = lambda: stand.do(lambda: replay_shown_of(stand))          # noqa: E731
    [one] = told()['aside']
    assert (one['ticker'], one['ended_by'], one['r'], one['over']) == (A, None, None, None) and one['at'] == int(signals(stand)[0]['at'].timestamp())
    stand.sql("UPDATE ai_trader.signal SET ended_by = 'target', entry = 106, exit = 112, best_r = 1.6, worst_r = -.2, result_r = 1.5822, ended_at = at + interval '3 hours', read_to = at + interval '3 hours' WHERE signal_id = %s", signals(stand)[0]['signal_id'])
    [one] = told()['aside']
    assert (one['ended_by'], one['r'], one['over'] - one['at']) == ('target', 1.58, 10_800)
    stand.sql('UPDATE ai_trader.strategy SET launched_on = NULL WHERE trader = %s', stand.trader)
    stand.sql("UPDATE ai_trader.signal SET why_not = 'edge_late' WHERE trader = %s AND why_not = 'not_launched'", stand.trader)
    assert 'aside' not in told()


async def replay_shown_of(stand, name='push', version=1):
    from app.engine.replay import shown
    async with stand.e.pool.connection() as c:
        return await shown(c, stand.trader, name, version)


def test_the_page_is_told_what_all_coins_of_a_strategy_make_together(stand):
    """the user 2026-12-31: "another section yang mana strateginya apabila di-apply on all coins ekspektasi bad/ tidak sesuai kriteria kita": by the rule a launch is judged by, and with the coins that meet it by themselves"""
    armed(stand, hold=9)
    n = stand.rows("SELECT strategy_id FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)[0]['strategy_id']
    keep = lambda a, b, at: stand.sql('INSERT INTO ai_trader.replay (strategy_id, tried_at, counted_at, figures) VALUES (%s, now(), to_timestamp(%s), %s) ON CONFLICT (strategy_id) DO UPDATE SET counted_at = excluded.counted_at, figures = excluded.figures', n, at, Jsonb({'coins': {A: {'sums': a}, B: {'sums': b}}}))      # noqa: E731
    def told():
        with stand.page() as page:
            s = page('/v1/state')[1]
        return s, {x['name']: x['whole'] for t in s['traders'] if t['trader'] == stand.trader for x in t['strategies']}
    s, got = told()
    assert set(got.values()) == {None} and s['needs'].startswith('an average above 0 after costs, with at least 80%'), 'none is counted yet'
    keep([40, 12, 40, 60, 30], [40, -14, 40, 30, 60], T0)
    _, got = told()
    assert got['push'] == {'trades': 80, 'mean': -.025, 'above': got['push']['above'], 'factor': 1, 'coins': 2, 'short': ['mean'], 'lacks': ['the expectancy is not above 0'], 'met': [A]} and 40 < got['push']['above'] < 50
    keep([40, 12, 40, 60, 30], [40, 14, 40, 60, 30], T0 + 9)
    _, got = told()
    assert got['push']['short'] == got['push']['lacks'] == [] and got['push']['met'] == [A, B], 'counted again: read again'
    keep([2, 1, 1, 3, 1], None, T0 + 10)
    assert told()[1]['push']['lacks'] == ['2 trades, too few for an interval (5 at least)'] and told()[1]['push']['coins'] == 1


def test_the_page_is_told_who_holds_a_strategy_and_what_it_would_have_made(stand):
    """the user 2027-01-02: "AI menahan, tapi harus ada 2 hitungan. Assume bahwa strategi itu memang indeed di launch, berapa returnnya. Kemudian harus di-remark bahwa strategi ini di hold oleh AI atau tidak" """
    armed(stand, hold=9, launched=False)
    of = lambda what: stand.sql(f"UPDATE ai_trader.strategy SET {what} WHERE trader = %s AND name = 'push'", stand.trader)          # noqa: E731
    n = stand.rows("SELECT strategy_id FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)[0]['strategy_id']
    stand.sql('INSERT INTO ai_trader.replay (strategy_id, tried_at, counted_at, figures) VALUES (%s, now(), now(), %s)', n, Jsonb({'coins': {A: {'sums': [40, 14, 40, 60, 30]}, B: {'sums': [40, -14, 40, 30, 60]}}}))
    for ticker, why, r in ((A, 'not_launched', 2.), (A, 'not_launched', -1.), (A, 'not_launched', None), (A, 'not_new', 5.), (B, 'not_launched', -1.)):
        stand.sql("""INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, stop_distance, target_distance, hold_hours, answer, why_not, answered_at, entry, exit, ended_at, ended_by, result_r)
            VALUES (%s, %s, %s, 'long', '5m', now(), 1, 2, 9, 'passed', %s, now(), 100, %s, %s, %s, %s)""", stand.trader, n, ticker, why, *((101, datetime.fromtimestamp(T0, timezone.utc), 'target', r) if r is not None else (None,) * 4))
    def told():
        with stand.page() as page:
            s = page('/v1/state')[1]
        x = next(x for t in s['traders'] if t['trader'] == stand.trader for x in t['strategies'] if x['name'] == 'push')
        return x['stands'], x['held_because'], x['no_extreme'], x['if_launched'], x['actual']
    stand.sql('UPDATE ai_trader.account SET must_extreme = false WHERE trader = %s', stand.trader)
    of("held_by = 'ai', held_because = 'Mungkin kebetulan: p 0,31.'")
    none = {'n': 0, 'ended': 0, 'won': 0, 'sum_r': 0}
    assert told() == ('held', 'Mungkin kebetulan: p 0,31.', False, {'n': 3, 'ended': 2, 'won': 1, 'sum_r': 1.}, none), 'the signals EDGE passed for it alone, on the coin it passes on'
    both = {'test': None, 'at': {}, 'all': None, 'since': None, 'coins': {k: {'sums': x, 'all': None, 'since': None} for k, x in ((A, [40, 14, 40, 60, 30]), (B, [40, -14, 40, 30, 60]))}}
    stand.sql('UPDATE ai_trader.replay SET figures = %s WHERE strategy_id = %s', Jsonb(both), n)
    with stand.page() as page:
        window = page(f'/v1/replay?trader={stand.trader}&name=push&version=1')[1]['aside']
    assert [(x['ticker'], x['ended_by'], x['r']) for x in window] == [(A, None, None), (A, 'target', -1), (A, 'target', 2)], 'its window lists the very signals of the count, the newest first'
    of("held_by = 'owner', held_because = 'Stopped by you.'")
    assert told()[0] == 'stopped' and told()[3]['n'] == 3
    of('held_by = NULL, held_because = NULL')
    assert told()[:2] == ('held', None), 'one from before the reason was asked for'
    stand.sql('UPDATE ai_trader.account SET must_extreme = true WHERE trader = %s', stand.trader)
    assert told()[0] == 'not_passed' and told()[2] is True, 'it passes and holds no extreme, which a launch asks for'
    stand.sql('UPDATE ai_trader.replay SET figures = %s WHERE strategy_id = %s', Jsonb({'coins': {A: {'sums': [40, -14, 40, 30, 60]}, B: {'sums': [40, -14, 40, 30, 60]}}}), n)
    assert told() == ('not_passed', None, False, {'n': 4, 'ended': 3, 'won': 1, 'sum_r': 0.}, none), 'it passes on no coin: every coin of it is counted'
    of('launched = true')
    assert told()[0] == 'launched' and told()[3] is None
    of("launched = false, status = 'retired'")
    assert told()[0] == 'retired' and told()[3] is None


def test_the_same_rule_goes_in_again_and_the_risk_is_the_rules(stand):
    """no quiet between two signals and a second position of the coin; 0.5 % for one coin, 2 % for the others, and a stop nearer than the costs is laid at them"""
    armed(stand, hold=9, risk_pct=2., risks={B: .5}, stop_atr=.05, target_atr=.1, near_stop_pct=.1)
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 104, 104)
    stand.step(104, 106, 104, 106)
    assert [(g['ticker'], g['answer']) for g in signals(stand)] == [(A, 'taken')] * 2
    d = stand.rows('SELECT * FROM ai_trader.decision WHERE trader = %s AND by_edge ORDER BY decision_id', stand.trader)
    assert [x['risk_pct'] for x in d] == [2, 2] and d[0]['near_stop_pct'] == .1 and [(round(x['stop_distance'], 6), round(x['target_distance'], 6)) for x in d] == [(.212, .424)] * 2, '0.05 ATR is 0.1, and going in and out costs 0.2 % of 106'
    stand.step(ticker=B, o=107, h=107, l=107, c=107)
    [x] = stand.rows('SELECT * FROM ai_trader.decision WHERE trader = %s AND by_edge AND ticker = %s', stand.trader, B)
    assert x['risk_pct'] == .5


def test_what_is_true_when_a_strategy_is_saved_is_written_down_unless_its_version_before_said_it(stand):
    stand.step(100, 106, 100, 106)
    armed(stand)
    stand.step(106, 106, 106, 106)
    assert [(g['ticker'], g['at'].timestamp(), g['why_not']) for g in signals(stand)] == [(A, stand.m.now // 300 * 300, 'not_new')]
    # a new version with the same rule, saved while it is true: the same signal, not another
    armed_again = lambda level: (stand.alarm(name='push', level=level, coins=(A, B)),                    # noqa: E731
                                 stand.sql("UPDATE ai_trader.alarm a SET strategy_id = s.strategy_id FROM ai_trader.strategy s WHERE s.trader = a.trader AND s.name = 'push' AND a.name = 'push' AND a.trader = %s", stand.trader))
    armed_again(104.)
    stand.step(106, 106, 106, 106)
    assert len(signals(stand)) == 1
    stand.step(106, 106, 100, 100)
    stand.step(100, 106, 100, 106)
    assert len(signals(stand)) == 2, 'over, and true anew'


def test_a_signal_without_an_atr_is_told(stand):
    armed(stand)
    stand.step(100, 100, 100, 100)
    stand.m.readings = {}
    said = stand.step(100, 106, 100, 106)
    assert 'came true at the 5m close of' in said[0] and 'long BTC. No stop could be laid: there is no ATR' in said[0] and signals(stand)[0]['answer'] is None


def test_a_chance_that_is_left_is_a_signal_too_and_ends_no_call(stand):
    stand.m.now += 10
    stand.sql("INSERT INTO ai_trader.decision (trader, created_at, action, ticker, side, price, candle_closed_at, reasons, why_not, timeframe, stop_distance, target_distance) VALUES (%s, to_timestamp(%s), 'pass', %s, 'short', 100, to_timestamp(%s), 'reasons of twenty letters', 'ran', '1h', 2, 3)",
              stand.trader, stand.m.now, A, stand.m.now // 300 * 300)
    before = stand.rows('SELECT count(*) AS n FROM ai_trader.ended WHERE trader = %s', stand.trader)
    stand.look()
    [g] = signals(stand)
    assert (g['answer'], g['why_not'], g['side'], g['timeframe'], g['stop_distance'], g['target_distance'], g['strategy_id'], g['checks']) == ('passed', 'ran', 'short', '1h', 2, 3, None, []) and stand.words == 'Written down as left.'
    assert stand.rows('SELECT count(*) AS n FROM ai_trader.ended WHERE trader = %s', stand.trader) == before
    with stand.page() as page:
        assert all(d['action'] != 'pass' for d in page('/v1/state')[1]['traders'][0]['decisions'])


def test_a_signal_is_photographed_and_followed_to_its_end_whatever_the_ai_did(stand):
    m, asked = stand.m, []
    stand.sql("UPDATE ai_trader.signal SET figures = coalesce(figures, '{}'), stop_distance = NULL WHERE trader <> %s", stand.trader)

    async def then(ticker, at, tfs):
        m.ok(ticker)
        asked.append((ticker, at, tfs))
        return {'frames': [{'tf': tf, 'readings': {'atr': {'atr': {'kind': 'figure', 'v': 1.5, 'pct': 40.0}}, 'rsi': {'rsi': {'kind': 'figure', 'v': 71.5, 'pct': 96.0}}}} for tf in tfs]}
    m.then = then
    look = lambda: stand.do(lambda: stand.e.desk.study.signals())          # noqa: E731
    armed(stand)
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    at = signals(stand)[0]['at'].timestamp()
    look()
    assert not asked, 'the last figures of its close are waited for'
    stand.step(104, 108, 104, 107)
    stand.set(paused=True)
    look()
    assert not asked and signals(stand)[0]['figures'] is None, 'nothing is done for an AI that rests'
    stand.set(paused=False)
    look()
    [g] = signals(stand)
    assert asked == [(A, at, ('5m', '15m', '1h', '4h'))] and g['figures']['frames']['1h']['rsi.rsi'] == {'v': 71.5, 'pct': 96.0} and 'btc' not in g['figures'], 'BTC is its own neighbour'
    assert (g['stop_distance'], g['target_distance'], g['ended_by']) == (4, 6, None), 'laid by the ATR of its own candles'
    for _ in range(12):
        stand.step(107, 107.5, 106.5, 107)
    stand.set(paused=True)
    look()
    assert signals(stand) == [g], 'nor is what it had begun followed (the user 2027-01-01: "Hentikan juga 40 sinyal lama itu")'
    stand.set(paused=False)                                 # it goes on from where it stood
    look()
    [g] = signals(stand)
    assert g['ended_by'] == 'time' and g['entry'] == 107 and g['ended_at'].timestamp() == at + 3900 and -.1 < g['result_r'] < 0 and g['best_r'] > 0, 'its strategy holds one hour, from the candle a trade goes in at: 5 minutes after the close'
    n = len(asked)
    look()
    assert len(asked) == n and signals(stand) == [g], 'once'


def test_a_rule_ends_at_its_stop_or_target_with_costs_taken_off():
    from app.engine.study import by_rule
    g = {'side': 'short', 'stop_distance': 2., 'target_distance': 3.}
    way = lambda *bars: [{'t': 300 * i, 'open': o, 'high': h, 'low': l, 'close': c} for i, (o, h, l, c) in enumerate(bars)]      # noqa: E731
    out = by_rule(g, way((100, 100.5, 99, 99), (99, 99, 96.5, 97)), 10 ** 9)
    assert (out['ended_by'], out['exit'], out['ended_at']) == ('target', 97, 600) and round(out['result_r'], 2) == round((3 - .197) / 2.202, 2)
    assert by_rule(g, way((100, 102.5, 96, 99)), 10 ** 9)['ended_by'] == 'stop', 'a candle that touches both is the stop'
    out = by_rule(g, way((100, 100.5, 99, 99)), 10 ** 9)
    assert 'ended_by' not in out and out['entry'] == 100
    stands = by_rule(g, way((99, 99.5, 98, 98), (98, 101.5, 98, 101)), 10 ** 9, {'stop': 102, 'target': 97})
    assert 'ended_by' not in stands and by_rule(g, way((99, 99.5, 98, 98), (98, 101.5, 98, 101)), 10 ** 9)['exit'] == 101, 'a stop at a line stands where it stands; one in ATR is laid from the entry'
    assert by_rule(g, way((102.5, 104.6, 101, 101)), 10 ** 9, {'stop': 102, 'target': 97})['exit'] == 104.5, 'the line was passed when it went in: its distance counts'


def test_which_stop_and_target_of_a_signal_stand_at_a_price():
    from app.engine.study import fixed
    g = {'side': 'long', 'timeframe': '1h', 'stop_distance': 1.5, 'target_distance': 6., 'decided': None, 'figures': {'frames': {'1h': {'atr.atr': {'v': 2., 'pct': 50.}}}},
         'rule': {'side': 'long', 'stop_atr': 2, 'target_atr': 3, 'stop_at': {'indicator': 'price', 'output': 'low'}, 'target_at': {'indicator': 'price', 'output': 'high'}}}
    assert fixed(g, 100) == {'stop': 98.5}, 'the line of the stop was nearer than its ATR, that of the target was not'
    assert fixed({**g, 'side': 'short', 'rule': {**g['rule'], 'side': 'short'}}, 100) == {'stop': 101.5}
    assert fixed({**g, 'rule': {**g['rule'], 'stop_at': None}}, 100) == fixed(g, None) == fixed({**g, 'figures': None}, 100) == fixed({**g, 'rule': None}, 100) == {}
    assert fixed({**g, 'decided': {'stop': 98., 'stop_distance': None, 'target': 106., 'target_distance': 6.}}, 100) == {'stop': 98.}, 'a price an AI named, and a line EDGE went in with'


def test_the_owner_talks_with_an_ai(stand):
    """the owner 2026-12-30, "E2 ok": one session for a talk. It is opened for the first words, given the next ones by the gateway, and followed by another when it is gone"""
    said = lambda: stand.rows('SELECT s.* FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id) WHERE t.trader = %s ORDER BY said_id', stand.trader)      # noqa: E731
    at = lambda: datetime.fromtimestamp(stand.m.now, timezone.utc)      # noqa: E731
    def page(*ask):
        with stand.page() as p:
            return p(*ask)
    for wrong, code in (({'message': ' '}, 422), ({'message': 'x' * 4001}, 422), ({'message': 'Halo', 'talk': 10 ** 9}, 404), ({'message': 'Halo', 'talk': 'a'}, 422)):
        assert page('/v1/say', {'trader': stand.trader, **wrong})[0] == code, wrong
    page('/v1/pause', {'trader': stand.trader, 'paused': True})
    assert page('/v1/say', {'trader': stand.trader, 'message': 'Halo'})[1]['error']['code'] == 'PAUSED'
    page('/v1/pause', {'trader': stand.trader, 'paused': False})
    assert page(f'/v1/talk?trader={stand.trader}')[1]['talk'] is None
    n, out = len(stand.claude.calls), page('/v1/say', {'trader': stand.trader, 'message': 'Kenapa M3 tidak\ndiluncurkan? ' + 'x' * 100})[1]
    view = page(f'/v1/talk?trader={stand.trader}')[1]
    assert view['talk']['state'] == 'opening' and view['talk']['title'].startswith('Kenapa M3 tidak diluncurkan? xx') and len(view['talk']['title']) == 80 and view['talk']['said'][0]['waits']
    assert stand.look() is not None and len(stand.claude.calls) == n + 1
    text = stand.claude.calls[-1]
    assert 'uses none of your calls' in text and f'YOUR OWNER TALKS WITH YOU, talk {out["talk"]}' in text and 'YOUR OWNER SAYS: Kenapa M3 tidak' in text and 'SAID BEFORE' not in text
    [first] = said()
    run = stand.rows('SELECT * FROM ai_trader.run WHERE run_id = %s', first['run_id'])[0]
    assert abs((first['read_at'] - at()).total_seconds()) < 1 and run['owner'] and 'Your owner talks with you: Kenapa' in run['reasons'][0]
    # it answers and waits: thinking no more, and no silence however long, while it is heard
    stand.m.now += 30
    stand.sql("INSERT INTO ai_trader.said (talk_id, at, by, words, run_id, did, about) VALUES (%s, %s, 'ai', 'Karena belum terbukti.', %s, '[[\"read_journal\", \"\"]]', '[{\"kind\": \"e\", \"id\": \"193\"}]')", out['talk'], at(), run['run_id'])
    for _ in range(25):
        stand.m.now += 170
        stand.sql('UPDATE ai_trader.run SET waits_at = %s WHERE run_id = %s', at(), run['run_id'])
        stand.look()
    view, me = page(f'/v1/talk?trader={stand.trader}&talk={out["talk"]}')[1]['talk'], page('/v1/state')[1]['traders'][0]
    assert view['state'] == 'yours' and view['said'][1]['took'] == 30 and view['said'][1]['did'] == [['read_journal', '']] and me['calls']['thinking'] is False and me['talk']['waiting'] and me['talk']['said'] == view['said'][1]['at']
    # what comes meanwhile goes to it, and is seen in the talk; the owner's next words open no second session
    stand.alarm()
    assert page('/v1/say', {'trader': stand.trader, 'talk': out['talk'], 'message': 'Oke, cari short.'})[0] == 200
    n = len(stand.claude.calls)
    stand.sql('UPDATE ai_trader.run SET waits_at = %s WHERE run_id = %s', at() + timedelta(seconds=300), run['run_id'])      # a step takes five minutes
    stand.look()
    assert stand.step(104, 107, 104, 106) is None and len(stand.claude.calls) == n and said()[-1]['read_at'] is None
    view = page(f'/v1/talk?trader={stand.trader}')[1]['talk']
    assert view['state'] == 'working' and any(x['by'] == 'edge' and 'Your alarm "near" rang' in x['text'] for x in view['said']) and [x['text'] for x in view['said'] if x.get('waits')] == ['Oke, cari short.']
    # what they have open goes with their words, in words of EDGE's own; what is not there (any more) keeps nothing back
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, rules, reason, status, launched) VALUES (%s, 'k1_short', 6, 'rules of twenty letters.', 'reasons of twenty letters.', 'active', false)", stand.trader)
    for about, want in (({'kind': 's', 'id': 'k1_short'}, [{'kind': 's', 'id': 'k1_short', 'said': 'your strategy "k1_short" v6, not launched'}]), ({'kind': 't', 'id': '999999999'}, [])):
        assert page('/v1/say', {'trader': stand.trader, 'talk': out['talk'], 'message': 'Strategi ini kenapa?', 'about': about})[0] == 200 and said()[-1]['about'] == want
    for wrong in ('k1_short', {'kind': 'x', 'id': '1'}, {'kind': 's'}, {'kind': 's', 'id': 5}, {'kind': 's', 'id': 'x' * 101}):
        assert page('/v1/say', {'trader': stand.trader, 'message': 'Halo', 'about': wrong})[0] == 422, wrong
    # its session is gone: not heard for three minutes. The words open a new one, with what was said before
    stand.m.now += 400
    assert stand.look() is not None and len(stand.claude.calls) == n + 1
    text = stand.claude.calls[-1]
    assert text.index('SAID BEFORE') < text.index('- owner, ') < text.index('- you, ') < text.index('YOUR OWNER SAYS: Oke, cari short.') and 'near' in text
    assert 'YOUR OWNER SAYS (open on their page: your strategy "k1_short" v6, not launched): Strategi ini kenapa?' in text and 'YOUR OWNER SAYS: Strategi ini kenapa?' in text
    assert stand.rows('SELECT state FROM ai_trader.run WHERE run_id = %s', run['run_id'])[0]['state'] == 'answered'
    stand.hand(check=10_000)
    stand.look()
    view = page(f'/v1/talk?trader={stand.trader}')[1]
    assert view['talk']['state'] == 'over' and view['talks'][0]['n'] == 5 and page(f'/v1/talk?trader={stand.trader}&talk=0')[1]['talk'] is None


# ---- what EDGE counts of every strategy (engine/replay.py), beside what its AI counted

D = 86400


def wins(n, won, first=T0 - 100 * D):
    """n trades, one a day: +2% and -1%"""
    return {'since': first - 5 * D, 'until': T0, 'trades': [[first + i * D, 2. if i < won else -1.] for i in range(n)]}


def counted(stand):
    return {r['name'] + str(r['version']): r for r in stand.rows('SELECT s.name, s.version, r.* FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE s.trader = %s', stand.trader)}


def own_test(stand, coins, handed, rule='A'):
    """its AI's own test of `push`: {coin: (trades, won %, a trade %)}, on the pasts `handed` to it: (coin, what the gateway wrote down)"""
    stand.sql("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, 'an idea of twenty letters', 'rules of twenty letters', %s, '5m', '{}')", stand.trader, list(coins))
    n = stand.rows('SELECT max(experiment_id) AS n FROM ai_trader.experiment WHERE trader = %s', stand.trader)[0]['n']
    stand.sql("INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, note) VALUES (%s, %s, 'unclear', 1, 'a note of twenty letters')", n, stand.trader)
    for t, (trades, won, net) in coins.items():
        stand.sql("INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct) VALUES (%s, %s, %s, %s, 'unclear', %s, %s, %s)", n, stand.trader, rule, t, trades, won, net)
    for t, asked in handed:
        stand.sql("INSERT INTO ai_trader.call (trader, created_at, name, asked, ok, ms, characters) VALUES (%s, to_timestamp(%s), 'history.csv', %s, true, 1, 1)", stand.trader, T0, Jsonb({'experiment': str(n), 'ticker': t, **asked}))
    stand.sql("UPDATE ai_trader.strategy SET experiments = %s, experiment_rules = %s WHERE trader = %s AND name = 'push'", [n], [rule], stand.trader)
    return n


def replayed(stand):
    stand.sql('UPDATE ai_trader.strategy SET entry = NULL, launched = false WHERE trader <> %s', stand.trader)          # those of the other tests are not asked about
    stand.look()
    stand.m.asked = []
    return stand.do(stand.e.replay.once)


def test_edge_counts_every_strategy_beside_its_ai_on_the_same_dates(stand):
    armed(stand, hold=30)
    n = own_test(stand, {A: (50, 60, .8), B: (31, 50, .5)}, [(A, {'begins': T0 - 50 * D}), (B, {'from': '2026-12-01', 'to': '2026-12-20'})])
    stand.m.said = {A: wins(100, 60), B: wins(80, 40)}
    assert replayed(stand) == 1
    assert [(t, tf, [h for _, h in r], cost, least) for t, tf, r, cost, least in stand.m.asked] == [(A, '5m', [30], .1, 1.2), (B, '5m', [30], .1, 1.2)]
    f = counted(stand)['push1']['figures']
    assert f['test'] == [n, 'A'] and f['coins'][A]['all'][:5] == [100, 60, 2, -1, .8] and f['coins'][A]['all'][7] == 3 and f['all'][0] == 180 and f['since'] == T0 - 105 * D
    low, high = f['coins'][A]['all'][5:7]
    assert low < .8 < high and round(high - .8, 2) == round(.8 - low, 2) == .29, 'the interval of the mean of 100 trades'
    assert (f['coins'][A]['same'][0], f['coins'][A]['from']) == (50, T0 - 50 * D), 'the last fifty: where its test began'
    # a past of some days: from the first of them (its trades end on the 7th) to the end of the last
    assert f['coins'][B]['same'][0] == 7 and f['same'][0] == 57
    with stand.page() as page:
        got = page(f'/v1/replay?trader={stand.trader}&name=push&version=1')[1]
        assert page(f'/v1/replay?trader={stand.trader}&name=push&version=2')[0] == 404 and page(f'/v1/replay?trader={stand.trader}&name=push')[0] == 422 and page('/v1/replay?trader=nobody&name=push&version=1')[0] == 422
    assert got['timeframe'] == '5m' and got['counted_at'] and got['wrong'] is None
    f = got['figures']
    assert f['coins'][A]['own'] == [50, 60, .8] and f['coins'][A]['match'] == {'edge': 50, 'own': 50, 'differ': False}
    assert f['coins'][B]['match'] == {'edge': 7, 'own': 31, 'differ': True} and {k: f['match'][k] for k in ('edge', 'own', 'differ', 'apart')} == {'edge': 57, 'own': 81, 'differ': True, 'apart': [B]}
    assert f['own'][0] == 81 and round(f['own'][2], 3) == round((50 * .8 + 31 * .5) / 81, 3)


def test_what_a_strategy_made_on_the_dates_its_first_test_had_not_seen(stand):
    """rules picked on dates they had won on lost on the others (the audit of 2026-12-30): both are told, side by side"""
    armed(stand, hold=30)
    n = own_test(stand, {A: (50, 60, .8)}, [(A, {'begins': T0 - 50 * D})])
    stand.m.said = {A: wins(100, 60), B: wins(80, 40)}
    replayed(stand)
    f = counted(stand)['push1']['figures']
    first = f['first']
    assert (first['tests'], first['changed'], first['from']) == ([n], False, T0 - 50 * D) and first['in'][0] == 50 and first['out'][0] == 50 + 80, 'a coin its test did not have is outside altogether'
    assert set(f['at']) == {A, B} and len(f['at'][A]) == 100
    with stand.page() as page:
        assert 'at' not in page(f'/v1/replay?trader={stand.trader}&name=push&version=1')[1]['figures'], 'the page is not sent when each trade was'
    # a later version, tested again on all there is: the dates of the first test stay
    stand.sql("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, 'an idea of twenty letters', 'rules of twenty letters', %s, '5m', '{}')", stand.trader, [A])
    m = stand.rows('SELECT max(experiment_id) AS n FROM ai_trader.experiment WHERE trader = %s', stand.trader)[0]['n']
    stand.sql("INSERT INTO ai_trader.call (trader, name, asked, ok, ms, characters, created_at) VALUES (%s, 'history.csv', %s, true, 1, 1, to_timestamp(%s))", stand.trader, Jsonb({'experiment': str(m), 'ticker': A, 'begins': T0 - 400 * D}), stand.m.now)
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry, launched, experiments, experiment_rules) SELECT trader, name, 2, status, rules, reason, entry || '{\"stop_atr\": 3}', launched, ARRAY[%s]::bigint[], ARRAY['A'] FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", m, stand.trader)
    replayed(stand)
    second = counted(stand)['push2']['figures']['first']
    assert (second['tests'], second['changed'], second['in'][0], second['out'][0]) == ([n], True, 50, 130)


def test_a_strategy_that_came_from_another_ai_keeps_the_dates_its_test_had_seen(stand):
    """those of claude-4 went to claude-7 with the tests they stand on (the user 2026-12-31): the pasts of a test are those handed to the AI that made it"""
    armed(stand, hold=30)
    stand.sql("INSERT INTO ai_trader.account (trader) VALUES ('claude-gone') ON CONFLICT DO NOTHING")
    mine, stand.trader = stand.trader, 'claude-gone'
    n = own_test(stand, {A: (50, 60, .8)}, [(A, {'begins': T0 - 50 * D})])
    stand.trader = mine
    stand.sql("UPDATE ai_trader.strategy SET experiments = %s, experiment_rules = '{A}' WHERE trader = %s AND name = 'push'", [n], mine)
    stand.m.said = {A: wins(100, 60), B: wins(80, 40)}
    replayed(stand)
    f = counted(stand)['push1']['figures']
    assert f['test'] == [n, 'A'] and f['coins'][A]['same'][0] == 50 and (f['first']['tests'], f['first']['from'], f['first']['in'][0], f['first']['out'][0]) == ([n], T0 - 50 * D, 50, 50 + 80)


def test_what_a_test_was_given_before_its_dates_were_written_down(stand):
    """the pasts handed out before 2026-12-30 say the day they were asked from, or nothing where it was the usual one"""
    armed(stand)
    own_test(stand, {A: (90, 60, .8), B: (100, 50, .5)}, [(A, {}), (B, {'from': '2020-01-01'})])
    stand.m.said = {A: wins(100, 60), B: wins(100, 40)}
    replayed(stand)
    f = counted(stand)['push1']['figures']
    assert f['coins'][A]['same'][0] == 90 and f['coins'][B]['same'][0] == 100 and f['coins'][B]['from'] == T0 - 105 * D, 'from the first candle its rule can be judged at, where the past begins before'


def test_a_strategy_is_counted_when_it_is_saved_and_once_a_day(stand):
    armed(stand)
    stand.m.said = {A: wins(10, 6), B: wins(2, 1)}
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry) VALUES (%s, 'gone', 1, 'retired', 'rules of twenty letters', 'reason of twenty letters', %s)", stand.trader, Jsonb(PLAN))
    assert replayed(stand) == 1 and set(counted(stand)) == {'push1'}, 'neither a retired one nor one without an entry rule'
    assert counted(stand)['push1']['figures']['coins'][B]['all'] == [2, 50, 2, -1, .5, None, None, 2], 'too few for an interval'
    assert 'same' not in counted(stand)['push1']['figures'] and counted(stand)['push1']['figures']['test'] is None
    assert replayed(stand) == 0 and stand.m.asked == []
    # a new version alone; the one before is not in use, and no trade went in by it
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry) SELECT trader, name, 2, status, rules, reason, entry || '{\"coins\": null}' FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)
    stand.m.now += 86400
    assert replayed(stand) == 1 and [a[0] for a in stand.m.asked] == [A, B] and set(counted(stand)) == {'push1', 'push2'}, 'every coin that is read'
    assert replayed(stand) == 0, 'the one before is out of use'
    stand.m.now += 86400
    assert replayed(stand) == 1 and len(stand.m.asked) == 2


def test_the_version_an_open_trade_went_in_by_is_counted_too(stand):
    armed(stand)
    for bar in ((100, 100, 100, 100), (100, 106, 100, 106), (106, 106, 106, 106), (106, 107, 106, 107)):
        stand.step(*bar)
    assert stand.trade['status'] == 'open'
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry) SELECT trader, name, 2, 'retired', rules, reason, entry FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)
    stand.m.said = {A: wins(10, 6), B: wins(10, 6)}
    assert replayed(stand) == 1 and set(counted(stand)) == {'push1'}


def test_a_service_that_starts_or_is_away_costs_no_count(stand):
    """dev, 2026-12-30: the first round came while the coins were still being read, and each would have stood as failed for an hour"""
    armed(stand)
    stand.m.said = {A: wins(10, 6), B: wins(10, 6)}
    good, asked = stand.m.replay, []

    async def starting(ticker, *rest):
        asked.append(ticker)
        if len(asked) == 2:
            raise Unavailable('CRYPTO:HYPE is still being read, for the service has just started.', True)
        return await good(ticker, *rest)
    stand.m.replay = starting
    assert replayed(stand) == 0 and asked == [A, B] and counted(stand) == {}, 'nothing is written down of it'
    assert replayed(stand) == 1 and counted(stand)['push1']['wrong'] is None, 'the next look counts it'


def test_a_count_that_fails_says_why_is_tried_again_and_keeps_what_was_counted(stand):
    armed(stand)
    stand.m.said = {A: wins(10, 6), B: {'error': 'its contract has no published past'}}
    replayed(stand)
    r = counted(stand)['push1']
    assert r['wrong'] == 'HYPE: its contract has no published past' and r['figures']['all'][0] == 10 and r['figures']['coins'][B] == {'error': 'its contract has no published past'}
    assert replayed(stand) == 0, 'not before an hour'
    stand.m.now += 3700
    stand.m.gone = {A, B}
    assert replayed(stand) == 1
    again = counted(stand)['push1']
    assert again['wrong'].startswith('BTC: The indicator service does not answer') and again['figures'] == r['figures'] and again['counted_at'] == r['counted_at'] and again['tried_at'] > r['tried_at']
    stand.m.gone, stand.m.said = set(), {A: wins(10, 6), B: wins(10, 6)}
    stand.m.now += 3700
    assert replayed(stand) == 1 and counted(stand)['push1']['wrong'] is None and counted(stand)['push1']['figures']['all'][0] == 20
    # one that was never counted
    stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry) VALUES (%s, 'other', 1, 'active', 'rules of twenty letters', 'reason of twenty letters', %s)", stand.trader, Jsonb({**PLAN, 'coins': [A]}))
    stand.m.gone = {A}
    replayed(stand)
    with stand.page() as page:
        got = page(f'/v1/replay?trader={stand.trader}&name=other&version=1')[1]
    assert got == {'timeframe': '5m', 'counted_at': None, 'wrong': 'BTC: The indicator service does not answer.', 'figures': None, 'aside': []}


def in_r(won, lost, r=2.):
    """trades with what each made in R, as the indicator service tells them: `won` of them made `r`, `lost` lost 1"""
    return {**wins(won + lost, won), 'grid': [[r]] * won + [[-1.]] * lost}


GOOD = in_r(20, 16)


@pytest.mark.parametrize('worse', [in_r(1, 0), in_r(10, 20), in_r(0, 0)], ids=['one trade is left, as of CVX on 31 Dec 2026', 'as often and it loses, as after a revision', 'none is left'])
def test_a_launched_coin_that_no_longer_meets_the_least_figures_is_held_back_until_it_does(stand, worse):
    """the user 2026-12-31: "Ok, buat dan pasang pemeriksaan 20/80 harian": judged only at the launch, a coin whose count fell went on going in"""
    armed(stand, hold=9)
    stand.sql('UPDATE ai_trader.account SET must_prove = true WHERE trader = %s', stand.trader)
    stand.sql('UPDATE ai_trader.strategy SET launched_on = %s WHERE trader = %s AND launched', [A, B], stand.trader)

    def comes_true():
        """the rule at a new close of both coins -> how each was answered"""
        was = len(signals(stand))
        for t in (A, B):
            stand.step(ticker=t, o=100, h=100, l=100, c=100)
        stand.step(100, 106, 100, 106)
        stand.step(ticker=B, o=100, h=106, l=100, c=106)
        return {g['ticker']: (g['answer'], g['why_not']) for g in signals(stand)[was:]}

    def shown():
        with stand.page() as page:
            s = next(s for t in page('/v1/state')[1]['traders'] if t['trader'] == stand.trader for s in t['strategies'])
        stand.do(stand.e.replay.held_back)                  # a new process, which reads them first
        return s['launched'], s['launched_on']
    stand.m.said = {A: GOOD, B: GOOD}
    assert replayed(stand) == 1 and stand.e.desk.held_back == {} and shown() == (True, [A, B])
    assert comes_true() == {A: ('taken', None), B: ('taken', None)}
    # the next day's count
    stand.m.now += 86400
    stand.m.said = {A: worse, B: GOOD}
    assert replayed(stand) == 1 and [list(x) for x in stand.e.desk.held_back.values()] == [[A]] and shown() == (True, [B])
    stand.claude.calls.clear()
    got = comes_true()
    assert got[A] == ('passed', 'not_launched') and got[B][0] == 'taken', 'its signal is written down, the other coin goes on'
    assert [x['ticker'] for x in stand.do(lambda: replay_shown_of(stand))['aside']] == [A]
    # a count that fails changes nothing, on either
    stand.m.now += 86400
    stand.m.said = {A: {'error': 'a file of its past could not be read'}, B: {'error': 'a file of its past could not be read'}}
    replayed(stand)
    assert [list(x) for x in stand.e.desk.held_back.values()] == [[A]]
    stand.m.now += 86400
    stand.m.said = {A: {'error': 'a file of its past could not be read'}, B: GOOD}
    assert replayed(stand) == 1 and [list(x) for x in stand.e.desk.held_back.values()] == [[A]] and counted(stand)['push1']['figures']['coins'][A] == {'error': 'a file of its past could not be read'}
    # saved again with the same rule and another risk: not counted yet, and held back as it was; another rule is another thing
    again = "INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, hold_hours, entry, launched, launched_on) SELECT trader, name, version + 1, status, rules, reason, hold_hours, entry || %s, true, launched_on FROM ai_trader.strategy WHERE trader = %s AND name = 'push' ORDER BY version DESC LIMIT 1"
    newest = lambda: stand.rows("SELECT max(strategy_id) AS n FROM ai_trader.strategy WHERE trader = %s AND name = 'push'", stand.trader)[0]['n']      # noqa: E731
    stand.sql(again, Jsonb({'risk_pct': 1}), stand.trader)
    stand.do(stand.e.replay.held_back)
    assert {k: list(v) for k, v in stand.e.desk.held_back.items()} == {newest(): [A]}
    stand.sql(again, Jsonb({'stop_atr': 1.5}), stand.trader)
    stand.do(stand.e.replay.held_back)
    assert stand.e.desk.held_back == {}
    # it meets them again
    stand.sql('DELETE FROM ai_trader.strategy WHERE trader = %s AND version > 1', stand.trader)
    stand.m.now += 86400
    stand.m.said = {A: GOOD, B: GOOD}
    assert replayed(stand) == 1 and stand.e.desk.held_back == {} and shown() == (True, [A, B]) and comes_true()[A] == ('taken', None)


@pytest.mark.parametrize('now', [in_r(4, 0), in_r(0, 0)], ids=['four trades are left', 'none is left'])
def test_a_count_that_read_less_of_the_past_holds_no_coin_back_and_the_one_before_stands(stand, now):
    """2 Jan 2027: the files of 15 minutes lost July to September as the year turned, and three strategies that won were held back for "too few trades" (57 trades the evening before, 28 that morning, the same rule)"""
    armed(stand)
    stand.sql('UPDATE ai_trader.account SET must_prove = true WHERE trader = %s', stand.trader)
    stand.sql('UPDATE ai_trader.strategy SET launched_on = %s WHERE trader = %s AND launched', [A, B], stand.trader)
    stand.m.said = {A: GOOD, B: GOOD}
    assert replayed(stand) == 1
    good, began = counted(stand)['push1'], GOOD['since']
    for since in (began + 92 * D, None):                    # a quarter is gone; or what the rule reads is nowhere in it
        stand.m.now += D
        stand.m.said = {A: {**now, 'since': since}, B: GOOD}
        assert replayed(stand) == 1 and stand.e.desk.held_back == {}
        r = counted(stand)['push1']
        less = r['figures'].pop('less')
        assert r['figures'] == good['figures'] and r['counted_at'] == good['counted_at'] and r['tried_at'] > good['tried_at'] and r['wrong'] is None
        assert less == f"BTC {'nowhere' if since is None else 'from 2026-12-15'}, before from 2026-09-14", less
        assert 'this one stands, and no coin is held back for it' in line_of({**r, 'figures': {**r['figures'], 'less': less}}, ())
    stand.m.now += 3700
    assert replayed(stand) == 0, 'the files come once a day: it is not read again every hour'
    # a past of a fixed length moves on with the days, and one of more is a count like any other
    for moved in (4 * D, -400 * D):
        stand.m.now += D
        stand.m.said = {A: {**GOOD, 'since': began + moved}, B: GOOD}
        assert replayed(stand) == 1
        r = counted(stand)['push1']
        assert 'less' not in r['figures'] and r['figures']['coins'][A]['since'] == began + moved
    # what stays shorter is taken as it is when as many days went by as it lost, and is judged then
    stand.m.said = {A: {**now, 'since': began + 20 * D}, B: GOOD}
    stand.m.now += D
    assert replayed(stand) == 1 and stand.e.desk.held_back == {} and 'less' in counted(stand)['push1']['figures']
    stand.m.now += 420 * D
    assert replayed(stand) == 1 and [list(x) for x in stand.e.desk.held_back.values()] == [[A]]


def test_a_version_saved_since_the_counts_were_read_is_held_back_as_the_one_before(stand):
    """the round of the day takes half an hour: until its next count was kept, a coin that was held back went in again once its AI had changed the risk"""
    armed(stand, hold=9)
    stand.sql('UPDATE ai_trader.account SET must_prove = true WHERE trader = %s', stand.trader)
    stand.m.said = {A: in_r(1, 0), B: GOOD}
    assert replayed(stand) == 1

    def saved(**change):
        """as the gateway saves the next version, with its alarm -> how its next signal is answered"""
        stand.sql("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, hold_hours, entry, launched) SELECT trader, name, version + 1, status, rules, reason, hold_hours, entry || %s, true FROM ai_trader.strategy WHERE trader = %s AND name = 'push' ORDER BY version DESC LIMIT 1", Jsonb(change), stand.trader)
        stand.sql("UPDATE ai_trader.alarm SET strategy_id = (SELECT max(strategy_id) FROM ai_trader.strategy WHERE trader = %s AND name = 'push') WHERE trader = %s AND name = 'push'", stand.trader, stand.trader)
        stand.step(100, 100, 100, 100)
        stand.step(100, 106, 100, 106)
        return signals(stand)[-1]['answer'], signals(stand)[-1]['why_not']
    assert saved(risk_pct=1) == ('passed', 'not_launched') and signals(stand)[-1]['strategy_id'] not in stand.e.desk.held_back
    assert saved(stop_atr=1.5) == ('taken', None), 'another rule was judged by its own count when it was launched'


def test_a_strategy_held_back_on_every_coin_goes_in_nowhere_and_one_whose_owner_asks_for_nothing_goes_on(stand):
    armed(stand, hold=9)                                    # launched on every coin of its rule
    for bar in ((100, 100, 100, 100), (100, 106, 100, 106), (106, 106, 106, 106), (106, 107, 106, 107)):
        stand.step(*bar)
    assert stand.trade['status'] == 'open'
    stand.sql('UPDATE ai_trader.account SET must_prove = true WHERE trader = %s', stand.trader)
    stand.m.said = {A: in_r(1, 0), B: in_r(10, 20)}
    assert replayed(stand) == 1
    with stand.page() as page:
        s = next(s for t in page('/v1/state')[1]['traders'] if t['trader'] == stand.trader for s in t['strategies'])
    assert (s['launched'], s['launched_on']) == (True, []), 'launched all the same, and on no coin now: the page says so'
    # a new process reads them before it goes in for anything, also while another still holds the lock; what is open goes on
    assert stand.e.desk.held_back == {}

    async def begins():
        beside = asyncio.create_task(stand.e.replay.run(lambda: False))
        try:
            for _ in range(100):
                await asyncio.sleep(.02)
                if stand.e.desk.held_back:
                    return
        finally:
            beside.cancel()
    stand.do(begins)
    assert [set(x) for x in stand.e.desk.held_back.values()] == [{A, B}]
    stand.step(106, 107, 106, 107)
    assert stand.trade['status'] == 'open'
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    assert [(g['answer'], g['why_not']) for g in signals(stand)] == [('taken', None), ('passed', 'not_launched')]
    stand.sql('UPDATE ai_trader.account SET must_prove = false WHERE trader = %s', stand.trader)
    stand.do(stand.e.replay.held_back)
    assert stand.e.desk.held_back == {}


@pytest.mark.parametrize('how', ['it never answers', 'it answers rubbish', 'its table is locked', 'its table is away'])
def test_a_count_that_fails_holds_up_no_trade(stand, how):
    """the user 2026-12-30: "setiap error yang terjadi karena mesin edge tidak mampu menghitung statistik ... tidak boleh menghalangi trade" """
    armed(stand)
    asked = []

    async def replay(*_):
        asked.append(1)
        if how == 'it never answers':
            await asyncio.Event().wait()
        return 'rubbish' if how == 'it answers rubbish' else []
    stand.e.replay.worker = type('Worker', (), {'replay': staticmethod(replay)})()

    async def run():
        import app.engine.replay as R
        R_LOOK, R.LOOK_S = R.LOOK_S, .01
        await stand.e.pool.open()
        beside = asyncio.create_task(stand.e.replay.run(lambda: True))
        try:
            for bar in ((100, 100, 100, 100), (100, 106, 100, 106), (106, 106, 106, 106), (106, 107, 106, 107), (107, 113, 107, 113)):
                stand.m.now = stand.m.now // 300 * 300
                stand.m.tick(*bar)
                stand.m.now += 5
                await stand.e.once()
                await asyncio.sleep(.05)
                stand.m.now += 10
                await stand.e.once()
            assert not beside.done()
        finally:
            R.LOOK_S = R_LOOK
            beside.cancel()
            await stand.e.lock.close()
            stand.e.lock = None
            await stand.e.pool.close()
    with psycopg.connect(stand.db['owner']) as other:
        if how == 'its table is locked':
            other.execute('LOCK TABLE ai_trader.replay IN ACCESS EXCLUSIVE MODE')
        elif how == 'its table is away':
            other.execute('ALTER TABLE ai_trader.replay RENAME TO replay_away')
            other.commit()
        try:
            asyncio.run(run())
        finally:
            if how == 'its table is away':
                other.execute('ALTER TABLE ai_trader.replay_away RENAME TO replay')
                other.commit()
    assert asked or how.startswith('its table')
    t = stand.trade
    assert (t['status'], t['ended_by'], t['entry'], t['exit']) == ('closed', 'target', 106, 112), 'it went in, was followed, and came to its target'
    assert [g['answer'] for g in signals(stand)] == ['taken']


# ---- the gate of an entry EDGE makes by itself (the user 2026-12-30): what came true at this close, within 5 minutes of it, or not at all

def dark(stand, *closes):
    """candles that close while the engine is off"""
    for p in closes:
        stand.m.now = stand.m.now // 300 * 300
        stand.m.tick(p, p, p, p)


@pytest.mark.parametrize('after', [(106, 106, 106), (101, 99, 98)])
def test_a_signal_of_an_outage_is_written_down_and_not_traded(stand, after):
    """whether its rule is still true or not: the price of now is not the one the rule was tested at"""
    armed(stand, hold=9)
    stand.step(100, 100, 100, 100)
    stand.start()
    dark(stand, 106)
    true_at = stand.m.now
    dark(stand, *after)
    stand.m.now += 5
    for _ in range(3):
        assert stand.look() is None, 'nobody is called for it'
        stand.m.now += 10
    [g] = signals(stand)
    assert (g['answer'], g['why_not'], g['at'].timestamp()) == ('passed', 'edge_late', true_at) and g['stop_distance'] and not stand.rows('SELECT 1 FROM ai_trader.decision WHERE trader = %s', stand.trader)
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    assert signals(stand)[-1]['answer'] == 'taken', 'the next one is in time'


@pytest.mark.parametrize('seconds, went', [(280, True), (301, False)])
def test_five_minutes_after_the_close_is_the_last_moment(stand, seconds, went):
    armed(stand, hold=9)
    stand.step(100, 100, 100, 100)
    stand.start()
    dark(stand, 106)
    closed = stand.m.now
    stand.m.now += seconds
    stand.look()
    stand.m.now += 10
    stand.look()
    if went:
        stand.step(106, 106, 106, 106)
        stand.step(106, 106, 106, 106)
        assert closed + seconds <= stand.trade['entry_at'].timestamp() < closed + 300, 'at once, and never later than its tests go in, one 5-minute candle after the close'
    else:
        assert [g['why_not'] for g in signals(stand)] == ['edge_late'] and not stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader)


def test_an_engine_that_dies_between_the_signal_and_its_order_makes_none_later(stand):
    armed(stand, hold=9)
    stand.step(100, 100, 100, 100)
    dark(stand, 106)
    stand.m.now += 5
    stand.look()                                            # the signal and the decision; then nothing for seven minutes
    assert signals(stand)[0]['answer'] == 'taken'
    stand.start()
    dark(stand, 106)
    stand.m.now += 120
    assert stand.look() is None
    [g] = signals(stand)
    [h] = stand.rows('SELECT h.done, h.words FROM ai_trader.handled h JOIN ai_trader.decision d USING (decision_id) WHERE d.trader = %s AND d.by_edge', stand.trader)
    assert (g['answer'], g['why_not'], g['decision_id']) == ('passed', 'edge_late', None) and not h['done'] and 'within 5 minutes of the close' in h['words'] and not stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader)


def test_what_an_ai_decides_itself_is_not_held_to_the_gate(stand):
    stand.decide('open', side='long', stop=95., target=130., check=10_000)
    dark(stand, 100, 100, 100)
    stand.m.now += 5
    stand.look()
    stand.step(100, 100, 100, 100)
    assert stand.trade['status'] == 'open'


# ---- as if the orders went to an exchange (the audit of 2026-12-30)

def test_what_an_adjust_does_not_name_is_laid_where_the_trade_goes_in(stand):
    """stop 4 and target 6 from the entry; before the candle its AI only asks to be called near the stop: the row said a stop that the engine did not keep"""
    stand.decide('open', side='long', stop=96., target=106., check=10_000)
    stand.sql('UPDATE ai_trader.decision SET stop_distance = 4, target_distance = 6 WHERE trader = %s', stand.trader)
    stand.look()
    stand.decide('adjust', near=(1.0, None))
    stand.step(100, 100, 100, 100)
    stand.step(103, 103, 103, 103)
    t = stand.trade
    assert (t['entry'], t['stop'], t['first_stop'], t['target']) == (103, 99, 99, 109) and t['risk_usd'] == pytest.approx(300), 'its size is reckoned with that stop'
    stand.decide('adjust', target=112.)
    stand.step(103, 103, 103, 103)
    stand.step(103, 103, 103, 103)
    assert (stand.trade['stop'], stand.trade['target']) == (99, 112), 'the target alone was moved'
    stand.step(103, 103, 98, 100)
    assert (stand.trade['ended_by'], stand.trade['exit']) == ('stop', 99)


@pytest.mark.parametrize('what', ['sheet', 'check', 'map'])
def test_an_answer_that_cannot_be_read_holds_up_no_stop(stand, what):
    stand.alarm()
    stand.decide('open', side='long', stop=98., target=130., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)

    async def rubbish(*a, **k):
        raise ValueError('a 200 that is not JSON') if what != 'map' else KeyError('price')
    setattr(stand.m, what, rubbish)
    stand.m.now += 3600                                     # a new hour: the row of the account is due too
    stand.step(100, 100, 90, 91)
    assert (stand.trade['status'], stand.trade['ended_by']) == ('closed', 'stop')


@pytest.mark.parametrize('opens, said', [(101.8, 'Risk Reward 0.32 from there, the stop 3.73% away'), (98.1, 'Risk Reward 49.00 from there, the stop 0.10% away'), (100.1, None)])
def test_a_trade_that_went_in_far_from_where_it_was_decided_says_what_is_left_of_it(stand, opens, said):
    """a stop and a target given as prices stay where they are when the price moves before the candle"""
    stand.decide('open', side='long', stop=98., target=103., check=10_000)
    stand.taken()
    told = stand.step(opens, opens, opens, opens) or []
    told += stand.step(opens, opens, opens, opens) or []
    assert stand.trade['status'] == 'open' and (any(said in x and 'not at the 100 it was decided at' in x for x in told) if said else not told), told


def test_a_price_feed_that_stands_still_beside_its_contract_is_told(stand):
    stand.decide('open', side='long', stop=98., target=130., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    stand.m.quiet, stand.m.stuck = {A: None}, {A}
    stand.step(100, 100, 100, 100, ticker=B, n=5)
    assert stand.e.late({A})['tickers'] == [A]
    stand.m.stuck = set()                                   # nobody trades it, and the indicator service says so
    stand.step(100, 100, 100, 100, ticker=B)
    assert stand.e.late({A}) is None


def test_a_close_at_which_a_figure_is_missing_is_no_end_of_a_rule(stand):
    """one close without its open interest, and a rule that had stayed true rang again and opened a second position"""
    armed(stand, hold=48)
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    judged, gone = stand.m.judged, set()

    def with_a_hole(a, ticker):
        k = judged(a, ticker)
        return {**k, 'closes': [{**x, 'met': False, 'known': False} if x['at'] in gone else {**x, 'known': True} for x in k['closes']]}
    stand.m.judged = with_a_hole
    gone.add(stand.m.now // 300 * 300 + 300)
    for _ in range(4):
        stand.step(106, 106, 106, 106)
    assert len(signals(stand)) == 1 and len(stand.rows('SELECT 1 FROM ai_trader.trade WHERE trader = %s', stand.trader)) == 1
    stand.step(106, 106, 100, 100)                          # it ended, and comes back: another signal
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 106, 106)
    assert len(signals(stand)) == 2


def test_a_close_whose_figures_come_late_is_judged_when_they_are_there(stand):
    """open interest that came later than the two minutes it is waited for: the close was judged on what was not there, and never again"""
    judged, gone = stand.m.judged, set()

    def with_a_hole(a, ticker):
        k = judged(a, ticker)
        return {**k, 'closes': [{**x, 'met': False, 'known': False} if x['at'] in gone else {**x, 'known': True} for x in k['closes']]}
    stand.m.judged = with_a_hole
    armed(stand, hold=48)
    stand.step(100, 100, 100, 100)
    close = stand.m.now // 300 * 300 + 300
    gone.add(close)
    stand.step(100, 106, 100, 106)
    for _ in range(3):
        stand.m.now += 10
        stand.look()
    assert signals(stand) == []
    gone.clear()
    stand.m.now += 10
    stand.look()
    [g] = signals(stand)
    assert g['at'].timestamp() == close and g['answer'] == 'taken'
    # nothing was ever known of a rule at its first close: no state is made up for it
    stand.sql("DELETE FROM ai_trader.alarm_state WHERE alarm_id IN (SELECT alarm_id FROM ai_trader.alarm WHERE trader = %s)", stand.trader)
    gone.add(stand.m.now // 300 * 300 + 300)
    stand.step(106, 106, 106, 106)
    assert stand.rows('SELECT 1 FROM ai_trader.alarm_state s JOIN ai_trader.alarm a USING (alarm_id) WHERE a.trader = %s AND s.ticker = %s', stand.trader, A) == []


def test_the_reasons_of_an_entry_say_where_a_condition_was_true(stand):
    """"ROC below -4 at one of the last 16 candles (0.11)": the figure of the close beside a condition that was true seven candles before"""
    judged = stand.m.judged
    stand.m.judged = lambda a, ticker: {**(k := judged(a, ticker)), 'closes': [{**x, 'ago': [7] * len(x['each']), 'then': [[-4.52, None]] * len(x['each'])} for x in k['closes']]}
    armed(stand, hold=48)
    stand.step(100, 100, 100, 100)
    told = stand.step(100, 106, 100, 106)
    [d] = stand.rows('SELECT reasons, candle_closed_at FROM ai_trader.decision WHERE trader = %s AND by_edge', stand.trader)
    assert '(-4.52, 7 candles before)' in d['reasons'] and f'close of {d["candle_closed_at"]:%d %b %H:%M} UTC = ' in d['reasons'] and ' WIB. ' in d['reasons']
    assert any(' UTC, 0 minutes before)' in x for x in told), told


def test_a_decision_written_after_a_later_number_was_read_is_carried_out(stand):
    stand.decide('open', side='long', stop=98., target=130., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    with psycopg.connect(stand.db['owner']) as slow:
        slow.execute("INSERT INTO ai_trader.decision (trader, created_at, action, ticker, price, candle_closed_at, reasons, by_rule) VALUES (%s, to_timestamp(%s), 'close', %s, 100, now(), 'reasons of twenty letters', false)", (stand.trader, stand.m.now, A))
        stand.sql("INSERT INTO ai_trader.decision (trader, created_at, action, reasons) VALUES (%s, to_timestamp(%s), 'wait', 'reasons of twenty letters')", stand.trader, stand.m.now)
        stand.look()
        slow.commit()
    stand.step(n=2)
    assert (stand.trade['status'], stand.trade['ended_by']) == ('closed', 'ai')
    assert not stand.rows('SELECT 1 FROM ai_trader.decision d WHERE trader = %s AND NOT EXISTS (SELECT 1 FROM ai_trader.handled h WHERE h.decision_id = d.decision_id)', stand.trader)


def test_an_ai_that_wants_out_is_not_kept_waiting_while_candles_are_asked_for(stand):
    stand.decide('open', side='long', stop=90., target=130., check=10_000)
    stand.taken()
    stand.step(100, 100, 100, 100)
    tid, whole, got = stand.trade['trade_id'], stand.m.history, []

    def gateway():
        with psycopg.connect(stand.db['owner'], autocommit=True, options='-c lock_timeout=500') as c:
            c.execute("INSERT INTO ai_trader.decision (trade_id, trader, action, ticker, price, candle_closed_at, reasons, by_rule) VALUES (%s, %s, 'close', %s, 100, now(), 'get out of it now please', false)", (tid, stand.trader, A))
        got.append('written')

    async def slow(*a, **k):
        if not got:
            await asyncio.to_thread(gateway)
        return await whole(*a, **k)
    stand.m.history = slow
    stand.step(100, 100, 100, 100)
    assert got == ['written']


# ---- an unusual change of a coin that is held

def far(indicator, source='contract', **more):
    return {'indicator': indicator, 'output': indicator, 'source': source, 'value': 1, 'sd': 3.4, 'pct': 99.6, **more}


THREE = [far('rsi', 'price'), far('dv_trap'), far('dv_liquidations', sd=None, pct=None)]


def changes(stand, new, ticker=A, **more):
    """what the indicator service says of the 15-minute close that has just passed -> what its AI is called for"""
    stand.m.now = stand.m.now // 900 * 900 + 905
    while stand.m.bars[A][-1][0] + 300 < stand.m.now // 300 * 300:       # the candles its trade is followed on come too
        for b in stand.m.bars.values():
            b.append((b[-1][0] + 300, 100., 100., 100., 100.))
    stand.m.unusual = {ticker: {'at': stand.m.now // 900 * 900, 'became': new, **more}}
    stand.do(stand.e.shifted)
    return stand.look()


def test_no_change_of_a_coin_calls_an_ai_that_set_no_alarm_for_it(stand):
    """the user 2026-12-31: "Panggilan otomatis Edge. Dinonaktifkan dulu saja" """
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    assert changes(stand, [*THREE, *(far(f'dv_{i}') for i in range(9))]) is None and not stand.e.desk.shifted


@pytest.fixture
def shifts_on(monkeypatch):
    """the automatic call as it is when it is turned on again"""
    monkeypatch.setattr('app.engine.desk.SHIFT_ON', True)


def test_its_ai_is_called_when_a_coin_it_holds_changes_and_told_what_changed(stand, shifts_on):
    """the user 2026-12-30: "harus ensure setiap pemeriksaan itu triggernya jelas. Boleh masukkan kriteria tidak biasa sebagai trigger" """
    assert changes(stand, THREE) is None, 'nothing is held'
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    n = stand.trade['trade_id']
    assert changes(stand, THREE, ticker=B) is None, 'another coin'
    assert changes(stand, THREE[:2]) is None and changes(stand, [far('rsi', 'price'), far('macd', 'price'), far('dv_trap')]) is None, 'fewer than three, or one of the futures alone'
    assert changes(stand, THREE, waits=True) is None, 'its contract is not there yet'
    many = [*THREE, *(far(f'some_price_indicator_{i}', 'price') for i in range(9))]
    [why] = changes(stand, many)
    assert why.startswith(f'UNUSUAL CHANGE in {A} at the 15m close of ') and f'where you hold trade {n} (long): 12 indicators became very unusual there' in why and '; and 2 more. ' in why and why.endswith('What does it change for the idea of the trade, its target and its stop?')
    assert why.index('dv_trap') < why.index('dv_liquidations') < why.index('RSI') if 'RSI' in why else why.index('dv_trap') < why.index('rsi'), 'the futures first'
    assert '+3.4 sd, p99.6' in why and why in stand.claude.calls[-1] and len(why) > 400 and stand.rows('SELECT reasons FROM ai_trader.run WHERE trader = %s ORDER BY run_id DESC LIMIT 1', stand.trader)[0]['reasons'] == [why], 'kept whole'
    stand.hand(check=10_000)
    assert stand.look() is None, 'once for a close'
    for _ in range(7):
        assert changes(stand, THREE) is None, 'at most once in two hours'
    stand.start()                                          # a new process asks anew and tells nothing twice
    assert changes(stand, THREE), 'two hours after'


def test_a_change_is_told_once_for_all_trades_on_a_coin_and_none_that_came_later(stand, shifts_on):
    for _ in range(2):
        stand.decide('open', side='long', stop=95., check=10_000)
        stand.taken()
        stand.step(100, 100, 100, 100)
    a, b = (r['trade_id'] for r in stand.rows("SELECT trade_id FROM ai_trader.trade WHERE trader = %s ORDER BY 1", stand.trader))
    stand.sql("UPDATE ai_trader.trade SET entry_at = to_timestamp(%s) WHERE trade_id = %s", stand.m.now + 86400, b)
    [why] = changes(stand, THREE)
    assert f'trade {a} (long):' in why and f'trade {b}' not in why, 'one that went in after the close'
    assert [bool(r['shift_at']) for r in stand.rows('SELECT shift_at FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', stand.trader)] == [True, False]


def test_what_cannot_be_read_of_a_change_holds_up_no_trade(stand, shifts_on):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    stand.m.down = True
    stand.do(stand.e.shifted)                              # the service away: said once, and the look goes on
    assert stand.e.said['shifts']
    stand.m.down, stand.m.unusual = False, {A: {'at': stand.m.now, 'became': [{'nothing': 1}] * 3}}
    stand.do(stand.e.shifted)
    assert stand.e.said['shifts'] is None and 'the stop was reached' in stand.step(100, 100, 94, 94)[0] and stand.trade['status'] == 'closed'


def test_every_stop_and_target_is_counted_beside_the_rules_own(stand):
    from app.replayed import GRID, said
    armed(stand, hold=30)
    many = len(GRID['stops']) * len(GRID['times'])
    good = wins(40, 20)
    # the last but one pays best: 3 R twenty times, lost 1 R twenty times; the rule's own 1.5 for 1; one trade of a cell is not over yet
    row = lambda i: [None if i == 3 else -.5, *[-.2] * (many - 3), 3 if i % 2 else -1, .1, 1.5 if i % 2 else -1]      # noqa: E731
    stand.m.said = {A: {**good, 'grid': [row(i) for i in range(40)]}, B: {**wins(0, 0), 'grid': []}}
    assert replayed(stand) == 1 and replayed(stand) == 0, 'counted with the table: not due again'
    f = counted(stand)['push1']['figures']
    cells = f['grid']['cells']
    assert len(cells) == many + 1 and cells[0][0] == 39 and cells[-1] == [40, 50, 1.5, -1, .25, cells[-1][5]] and cells[-3][:5] == [40, 50, 3, -1, 1] and .4 < cells[-3][5] < .5, 'mean 1, deviation 2: one standard error of .32, 1.68 of them'
    line, whole = (said({'figures': f, 'wrong': None}, coins=w) for w in (False, True))
    assert f'Its way out: +0.25 R a trade, 50% won, average win 1.5x the average loss' in line and f'Best of {many} stops and targets on the same entries: stop {GRID["stops"][-1]} ATR, target {GRID["times"][-2]} times that: +1.00 R a trade' in line and 'Every stop' not in line
    assert whole.count('\n- stop ') == len(GRID['stops']) and f'target {GRID["times"][-2]}x +1.00* (50%, 3.0x)' in whole and 'looks better than it is' in whole
    stand.sql("UPDATE ai_trader.replay SET figures = figures - 'grid'")
    assert replayed(stand) == 1, 'one counted before there was a table is counted again'


def test_with_a_position_open_it_is_called_after_four_hours_at_the_latest(stand):
    """"Pemeriksaan nggak apa-apa 4 jam" (the user 2026-12-30)"""
    stand.hand(check=600)
    stand.m.now += 5 * 3600
    assert stand.look() is None, 'nothing is open: as it asked'
    stand.m.now -= 5 * 3600
    stand.decide('open', side='long', stop=95.)
    stand.taken()
    stand.step(100, 100, 100, 100)
    assert stand.trade['status'] == 'open'
    stand.hand(check=600)
    stand.m.now += 239 * 60
    assert stand.look() is None
    stand.m.now += 120
    assert stand.look() == ['240 minutes have passed since your last call']


# ---- the points an AI has counted, and what the page shows of an entry

def pointed(stand, ticker=A, hold=30, **more):
    """as the gateway writes one (tools.py count_entry)"""
    e = {'side': 'long', 'timeframe': '5m', 'coins': None, 'conditions': [{'indicator': 'price', 'output': None, 'compare': 'value', 'op': 'above', 'level': 105}], 'stop_atr': 1, 'target_atr': 3, **more}
    stand.sql('INSERT INTO ai_trader.point (trader, created_at, ticker, entry, hold_hours) VALUES (%s, to_timestamp(%s), %s, %s, %s)', stand.trader, stand.m.now, ticker, Jsonb(e), hold)
    return stand.rows('SELECT max(point_id) AS n FROM ai_trader.point WHERE trader = %s', stand.trader)[0]['n']


def test_a_point_is_counted_on_every_coin_its_own_first_and_again_while_its_trade_is_open(stand):
    from app.replayed import point_said
    stand.look()
    stand.m.asked = []
    n = pointed(stand, ticker=B, enter={'away_atr': 1, 'within': 3})
    made = lambda k, won, **more: {**wins(k, won), 'grid': [[2. if i < won else -1.] for i in range(k)], **more}       # noqa: E731
    stand.m.said = {A: made(20, 5, signals=50), B: made(4, 3, signals=9)}
    assert stand.do(stand.e.replay.points) == 1 and stand.do(stand.e.replay.points) == 0
    assert [(t, tf, r) for t, tf, r, *_ in stand.m.asked] == [(B, '5m', [('point', 30)]), (A, '5m', [('point', 30)])]
    assert stand.m.last_entry['one_at_a_time'] == 'coin', 'a moment that lasts is one case'
    p = stand.rows('SELECT *, ticker::text AS ticker FROM ai_trader.point WHERE point_id = %s', n)[0]
    f = p['figures']
    assert f['coins'][B]['all'][:5] == [4, 75, 2, -1, 1.25] and f['all'][:2] == [24, round(100 * 8 / 24, 2)] and (f['signals'], f['coins'][B]['signals']) == (59, 9) and f['after'][0] == 0 and p['wrong'] is None
    said = point_said(p)
    assert said.startswith('HYPE: 4 cases, 75% won (33% needed to break even), average win +2.00%, average loss -1.00% (2.0x), profit factor 6, +1.25% a trade (+1.25 R).') and 'It came true 9 times' in said and 'All 2 coins together: 24 cases, 33% won' in said and '90% interval' in said
    # a coin that cannot be counted is named, and the others stand
    m = pointed(stand)
    stand.m.said = {A: made(20, 5), B: {'error': 'its contract has no published past'}}
    stand.do(stand.e.replay.points)
    p = stand.rows('SELECT *, ticker::text AS ticker FROM ai_trader.point WHERE point_id = %s', m)[0]
    assert p['wrong'] == 'HYPE: its contract has no published past' and 'All 1 coins together: 20 cases' in point_said(p) and 'Not whole' in point_said(p)
    # the service away: it stays due, and nothing is written down of it
    away = pointed(stand)
    stand.m.down = True
    stand.do(stand.e.replay.points)
    assert stand.rows('SELECT figures FROM ai_trader.point WHERE point_id = %s', away)[0]['figures'] is None
    stand.m.down = False


def test_the_page_is_told_what_the_very_way_a_trade_went_in_made_before(stand):
    n, W = pointed(stand, hold=20), {'by': 'statistician', 'cases_needed': 40, 'why': 'The results swing widely.', 'tried': 840, 'verdict': 'Opened at its owner\'s word.'}
    stand.m.said = {t: {**wins(k, won), 'grid': [[1.] for _ in range(k)]} for t, k, won in ((A, 4, 2), (B, 20, 6))}
    stand.look()
    stand.do(stand.e.replay.points)
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.sql('UPDATE ai_trader.decision SET point_id = %s, hold_hours = 20, weighed = %s WHERE trader = %s', n, Jsonb(W), stand.trader)
    stand.taken()
    assert stand.trade['hold_hours'] == 20, 'the time of the point, not that of its strategy'
    k = stand.trade['trade_id']
    with stand.page() as page:
        got = page(f'/v1/entry?trader={stand.trader}&trade={k}')[1]
        assert (got['how'], got['timeframe'], got['words'], got['goes_in'], got['stop'], got['target'], got['hours'], got['coins']) == ('point', '5m', ['Price: above 105'], 'at the next candle', '1 ATR', '3 ATR', 20, 2)
        assert got['weighed'] == W and got['one']['made'][:2] == [4, 50] and got['all']['made'][0] == 24 and got['one']['after'][0] == 0 and got['one']['r'][0] == 1
        assert page(f'/v1/entry?trader={stand.trader}&trade=999999')[0] == 404 and page(f'/v1/entry?trader={stand.trader}&trade=x')[0] == 422
    # one from before entries were counted says that nothing is known of it
    stand.sql('UPDATE ai_trader.decision SET point_id = NULL WHERE trader = %s', stand.trader)
    with stand.page() as page:
        assert page(f'/v1/entry?trader={stand.trader}&trade={k}')[1] == {'how': None, 'lessons': []}


def test_the_page_is_told_what_an_ai_learned_of_a_trade_that_ended(stand):
    stand.decide('open', side='long', stop=95., check=10_000)
    stand.taken()
    k = stand.trade['trade_id']
    with stand.page() as page:
        now, read = (lambda: page('/v1/state')[1]['traders'][0]), (lambda: page(f'/v1/entry?trader={stand.trader}&trade={k}')[1]['lessons'])
        assert 'learned' not in now()['open'][0] and read() == []
    stand.step()
    stand.step(99, 99, 94, 94)
    with stand.page() as page:
        assert [(x['trade_id'], x['learned']) for x in now()['closed']] == [(k, None)], 'it ended, and nothing is written of it yet'
        write = lambda who, cause, text: stand.sql("INSERT INTO ai_trader.note (trader, kind, text, trade_id, cause) VALUES (%s, 'lesson', %s, %s, %s)", who, text, k, cause)  # noqa: E731
        write(stand.trader, 'direction', 'Arahnya salah, kata yang pertama.')
        # another AI may write of it as well: it is not what its own AI learned
        write('claude-99', 'luck', 'Kata AI yang lain.')
        first = now()['closed'][0]['learned']
        write(stand.trader, 'market', 'Dilihat lagi: seluruh pasar yang bergerak.')
        x = now()['closed'][0]['learned']
        assert first['cause'] == 'direction' and x['cause'] == 'market' and x['at'] >= first['at'] > 0
        assert [(q['cause'], q['text']) for q in read()] == [('direction', 'Arahnya salah, kata yang pertama.'), ('market', 'Dilihat lagi: seluruh pasar yang bergerak.')] and read()[1]['at'] == x['at']
        assert 'text' not in x, 'the list does not carry the words'


def test_a_trade_edge_opened_shows_the_count_of_its_rule(stand):
    armed(stand, hold=30)
    stand.m.said = {t: {**wins(40, 20), 'grid': [[1.5 if i < 20 else -1.] for i in range(40)]} for t in (A, B)}
    stand.sql("UPDATE ai_trader.strategy SET weighed = '{\"by\": \"myself\", \"cases_needed\": 30, \"why\": \"w\", \"tried\": 3, \"verdict\": \"v\"}' WHERE trader = %s AND name = 'push'", stand.trader)
    replayed(stand)
    stand.step(100, 100, 100, 100)
    stand.step(100, 106, 100, 106)
    stand.step(106, 106, 106, 106)
    k = stand.trade['trade_id']
    with stand.page() as page:
        got = page(f'/v1/entry?trader={stand.trader}&trade={k}')[1]
    assert got['how'] == 'rule' and got['one']['made'][0] == 40 and got['all']['made'][0] == 80 and got['one']['r'][0] == .25 and got['weighed']['tried'] == 3 and got['hours'] == 30
