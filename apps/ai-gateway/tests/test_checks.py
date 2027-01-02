"""The settings, the door's pace and the checks of a decision, without a server."""
import asyncio
import json
from datetime import timedelta

import httpx
import psycopg
import pytest
from psycopg.rows import dict_row

from app import config
from app import alarms
from app.alarms import Condition, Level
from app.checks import LEAST_REWARD, Refused, laid, trade
from app.door import CALLS, WRONG, Door, Pace
from app.worker import Unavailable, Worker
from fake_worker import CATALOG

ENV = {'AI_GATEWAY_DATABASE_URL': 'postgresql://u:p@h/d', 'INDICATOR_WORKER_URL': 'http://asset-indicator-worker.railway.internal:8080', 'INDICATOR_WORKER_KEY': 'w' * 32, 'AI_TRADER_KEY_CLAUDE_1': 'a' * 43}


def test_the_settings_name_what_is_wrong_and_never_its_value():
    s = config.load(ENV)
    assert s.longest == '4h' and config.load({**ENV, 'AI_TRADER_LONGEST_TIMEFRAME': '1D'}).longest == '1D', 'the way back to the daily candle is a variable'
    assert config.load({**ENV, 'AI_TRADER_KEY_CLAUDE_2': 'empty', 'AI_TRADER_KEY_CLAUDE_3': ''}).traders == s.traders, 'a slot to be filled later'
    assert s.traders == (('claude-1', 'a' * 43),) and s.max_risk_pct == 3 and 'a' * 43 not in repr(s) and 'u:p' not in repr(s)
    for change, said in (({'AI_GATEWAY_DATABASE_URL': ''}, 'AI_GATEWAY_DATABASE_URL'), ({'INDICATOR_WORKER_URL': 'https://example.com'}, 'private'), ({'INDICATOR_WORKER_URL': 'http://evil.com/x.railway.internal'}, 'private'),
                         ({'INDICATOR_WORKER_KEY': 'secretvalue'}, 'INDICATOR_WORKER_KEY'), ({'AI_TRADER_KEY_CLAUDE_1': 'secretvalue'}, 'AI_TRADER_KEY_CLAUDE_1'), ({'AI_TRADER_KEY_CLAUDE_1': ''}, 'nobody'),
                         ({'AI_TRADER_KEY_CLAUDE_2': 'a' * 43}, 'of its own'), ({'AI_TRADER_MAX_RISK_PCT': '50'}, 'at most 5'), ({'AI_TRADER_LONGEST_TIMEFRAME': 'a day'}, 'AI_TRADER_LONGEST_TIMEFRAME'),
                         ({'AI_TRADER_LONGEST_TIMEFRAME': 'far'}, 'AI_TRADER_LONGEST_TIMEFRAME')):
        with pytest.raises(ValueError, match=said) as e:
            config.load({**ENV, **change})
        assert 'secretvalue' not in str(e.value) and 'aaaa' not in str(e.value)


def ask(door, headers, path='/mcp'):
    out = []

    async def send(m):
        out.append(m)
    asyncio.run(door({'type': 'http', 'path': path, 'headers': headers, 'client': ('9.9.9.9', 1)}, None, send))
    return out[0]['status']


async def inside(scope, receive, send):
    await send({'type': 'http.response.start', 'status': 200, 'headers': []})
    await send({'type': 'http.response.body', 'body': b''})


def test_the_door_lets_in_a_known_key_alone_and_slows_down_guessing():
    now = [0.0]
    door, good = Door(inside, [('claude-1', 'a' * 43)], clock=lambda: now[0]), [(b'authorization', b'Bearer ' + b'a' * 43)]
    assert ask(door, good) == 200 and ask(door, [], '/health') == 200
    for bad in ([], [(b'authorization', b'a' * 43)], [(b'authorization', b'Bearer ')], [(b'authorization', b'Basic ' + b'a' * 43)], good + good, [(b'x-api-key', b'a' * 43)]):
        assert ask(door, bad) == 401
    for _ in range(WRONG - 6):
        assert ask(door, []) == 401
    assert ask(door, []) == 429 and ask(door, good) == 200                       # the one who guesses is slowed down, a right key is not
    now[0] = 61
    assert ask(door, []) == 401
    assert [ask(door, good) for _ in range(CALLS + 1)].count(429) == 1
    now[0] = 130
    assert ask(door, good) == 200


def test_a_web_socket_does_not_go_around_the_key():
    out, reached = [], []

    async def send(m):
        out.append(m)

    async def app(*_):
        reached.append(1)
    asyncio.run(Door(app, [('claude-1', 'a' * 43)])({'type': 'websocket', 'path': '/health', 'headers': []}, None, send))
    assert not reached and out == [{'type': 'websocket.close', 'code': 1008}]


def test_the_pace_holds_a_bounded_number_of_addresses():
    p = Pace(1)
    for i in range(10_500):
        p.add(str(i))
    assert len(p.seen) <= 10_000


def test_a_trade_that_could_not_be_carried_out_is_refused_in_words():
    s, ok = {'name': 'a', 'status': 'active'}, dict(action='open', side='long', strategy={'name': 'a', 'status': 'active'}, stop=98, target=105, risk_pct=1, price=100, fresh=True, max_risk_pct=1)
    trade(**ok)
    trade(**{**ok, 'side': 'short', 'stop': 102, 'target': 95})
    trade(**{**ok, 'target': 102.4})
    trade(**{**ok, 'target': 9000})                       # there is no most
    trade(**{**ok, 'action': 'close', 'stop': None, 'fresh': False})
    for change, said in (({'fresh': False}, 'late'), ({'stop': None, 'risk_pct': None}, 'stop, risk_pct'), ({'strategy': None}, 'strategy'), ({'strategy': {**s, 'status': 'retired'}}, 'retired'), ({'stop': 101}, 'below'), ({'stop': 100}, 'below'),
                         ({'target': 99}, 'above'), ({'side': 'short'}, 'above'), ({'risk_pct': 1.5}, 'at most 1%'), ({'stop': 99.9}, 'cost'),
                         ({'target': None}, 'give: target'), ({'target': 101}, 'Risk Reward is 0.50: at 100 the target is 1.00% away and the stop 2.00%. It is at least 1.2'), ({'target': 102.38}, 'at least 1.2')):
        with pytest.raises(Refused, match=said):
            trade(**{**ok, **change})


def test_a_stop_and_a_target_stand_at_a_line_where_it_is_nearer():
    """the user 2026-12-29, on a long in a downtrend whose target stood above the last swing high: "A", its AI chooses by strategy"""
    at = lambda lines, side='long', price=100, **more: laid({'side': side, 'stop_atr': 2, 'target_atr': 4, **more}, price, 1, lines)          # noqa: E731
    assert at({}) == at({'target': None}) == ({'stop': 2, 'target': 4}, [], True), 'none is named, or it has no reading'
    assert at({'target': 103}) == ({'stop': 2, 'target': 3}, ['target'], True) and at({'target': 103}, target_at={'gap_atr': .5}) == ({'stop': 2, 'target': 2.5}, ['target'], True)
    assert at({'target': 105}) == at({'target': 99}) == at({}), 'farther than its ATR, and passed already'
    assert at({'target': 97}, 'short') == ({'stop': 2, 'target': 3}, ['target'], True) and at({'target': 101}, 'short') == at({})
    # 1.2 times the stop is the least: exactly there it goes in, below it is followed by the target in ATR
    assert at({'target': 102.4})[1:] == (['target'], True) and at({'target': 102.3}) == ({'stop': 2, 'target': 4}, [], False) == at({'target': 100.1}, target_at={'gap_atr': .5})
    # a stop behind a line, which makes the room a target needs
    assert at({'stop': 99}) == ({'stop': 1, 'target': 4}, ['stop'], True) and at({'stop': 99}, stop_at={'gap_atr': .5})[0] == {'stop': 1.5, 'target': 4} and at({'stop': 97}) == at({'stop': 101}) == at({})
    assert at({'stop': 99, 'target': 102}) == ({'stop': 1, 'target': 2}, ['stop', 'target'], True) and at({'stop': 101, 'target': 98}, 'short')[0] == {'stop': 1, 'target': 2}
    # never nearer than what going in and out costs, 0.2 % of the price; a target in ATR is not thrown far away by it
    assert at({'stop': 99.99})[0] == {'stop': .2, 'target': 4} and at({}, stop_atr=.05, target_atr=.1)[0] == {'stop': .2, 'target': .4}


def test_a_line_is_one_that_is_drawn_on_the_price():
    level = lambda **k: alarms.level(Level(**k), CATALOG, '1h')              # noqa: E731
    assert level(indicator='sma') == {'indicator': 'sma', 'output': 'sma', 'timeframe': '1h'} and level(indicator='sma', timeframe='5m', gap_atr=.3) == {'indicator': 'sma', 'output': 'sma', 'timeframe': '5m', 'gap_atr': .3}, 'of a shorter timeframe too'
    for k, said in ((dict(indicator='rsi'), 'rsi.rsi is not a price line'), (dict(indicator='price'), 'not at the price'), (dict(indicator='nothing'), 'not an indicator'), (dict(indicator='sma', output='x'), 'not a output of sma'), (dict(indicator='sma', timeframe='7h'), 'not a timeframe')):
        with pytest.raises(Refused, match=said):
            level(**k)


def test_a_condition_is_one_the_indicators_can_answer():
    def one(**k):
        return alarms.one(Condition(**{'indicator': 'rsi', 'op': 'above', 'level': 70, **k}), CATALOG, '1h', ['CRYPTO:BTC', 'CRYPTO:HYPE'])
    assert one() == {'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'above', 'level': 70}
    assert one(timeframe='4h', ticker='CRYPTO:BTC') == {'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'above', 'level': 70, 'timeframe': '4h', 'ticker': 'CRYPTO:BTC'} and 'timeframe' not in one(timeframe='1h')
    assert alarms.said(one(timeframe='4h', ticker='CRYPTO:BTC'), CATALOG) == 'RSI of BTC on 4h: above 70' and alarms.said(one(indicator='sma', timeframe='1D', level=2), CATALOG) == "SMA on 1D, the price's distance from it: above 2%"
    assert one(indicator='price', level=100)['output'] is None and one(indicator='macd', output='signal', compare='average', level=None)['level'] is None and one(indicator='dv_liquidations', output='bar_l', level=0)['compare'] == 'value'
    for change, said in (({'indicator': 'nope'}, 'not an indicator'), ({'indicator': 'macd'}, 'macd, signal'), ({'output': 'x'}, 'output of rsi'), ({'indicator': 'dv_bubbles'}, 'no value per candle'), ({'compare': 'percentile', 'level': 130}, '0 to 100'),
                         ({'indicator': 'price', 'compare': 'sd'}, 'compared by its value'), ({'indicator': 'price', 'level': 0}, 'above 0'), ({'compare': 'average'}, 'give none'), ({'level': None}, 'give a level'), ({'indicator': 'supertrend', 'compare': 'sd'}, 'is a state'),
                         ({'indicator': 'dv_liquidations', 'output': 'bar_l', 'compare': 'percentile'}, '1 is yes')):
        with pytest.raises(Refused, match=said):
            one(**change)


def test_a_condition_reads_as_a_person_says_it():
    c = {'indicator': 'dv_cvd_futures', 'output': 'delta', 'compare': 'sd', 'op': 'below', 'level': -2.0}
    assert alarms.said(c, CATALOG) == 'CVD Futures, taker buy minus sell, futures: below -2 standard deviations' and alarms.number(c, -2.31) == '-2.3 sd'
    assert alarms.said({**c, 'compare': 'percentile', 'op': 'above', 'level': 97.5}, CATALOG).endswith('above percentile 97.5') and alarms.number({**c, 'compare': 'percentile'}, 98.99) == 'p99'
    assert alarms.said({'indicator': 'rsi', 'output': 'rsi', 'compare': 'average', 'op': 'crosses_above', 'level': None}, CATALOG) == 'RSI: crosses above its average'
    price = {'indicator': 'price', 'output': None, 'compare': 'value', 'op': 'below', 'level': .00000379}
    assert alarms.said(price) == 'Price: below 0.00000379' and alarms.number(price, None) == 'no reading' and alarms.said(c) == 'dv_cvd_futures.delta: below -2 standard deviations', 'without the catalog an indicator goes by its key'


def test_what_the_indicator_service_says_of_alarms_as_the_engine_reads_it():
    """its own tests hold this shape (apps/asset-indicator-worker/tests/service.test.ts, the alarms' questions over the wire)"""
    coin = {'ticker': 'CRYPTO:BTC', 'waits': False, 'closes': [{'at': 1, 'met': True, 'was': False, 'each': [True], 'now': [2.3]}]}

    asked = []

    def answer(r):
        assert r.method == 'POST' and r.headers['x-indicator-worker-key'] == 'w' * 32
        asked.append(len(json.loads(r.content).get('alarms', ())))
        return httpx.Response(200, json={'alarms': [{'id': '7', 'coins': [coin]}, {'id': '8', 'coins': [], 'error': 'no such output'}]}) if r.url.path == '/v1/check' else httpx.Response(422, json={'error': {'message': 'Too many.'}})
    w = Worker('http://worker', 'w' * 32, transport=httpx.MockTransport(answer))
    assert asyncio.run(w.check([{}] * 450)) == {'7': {'id': '7', 'coins': [coin]}, '8': {'id': '8', 'coins': [], 'error': 'no such output'}} and asked == [200, 200, 50], 'an AI may have any number of them, and the service takes 200 at once'
    with pytest.raises(Unavailable, match='Too many'):
        asyncio.run(w.rehearse({}, 0))


ENGINE = {'AI_ENGINE_DATABASE_URL': 'postgresql://u:p@h/d', 'INDICATOR_WORKER_URL': 'http://w.railway.internal:8080', 'INDICATOR_WORKER_KEY': 'w' * 32, 'AI_ENGINE_KEY': 'e' * 32, 'AI_TRADERS': ','.join(f'claude-{n}' for n in range(1, 11)),
          'AI_TRADER_TASK_CLAUDE_1': 'trig_0123456789', 'AI_TRADER_FIRE_TOKEN_CLAUDE_1': 't' * 30}


def test_ten_slots_of_which_some_are_empty_or_half_filled():
    s = config.load_engine({**ENGINE, 'AI_TRADER_TASK_CLAUDE_2': 'empty', 'AI_TRADER_FIRE_TOKEN_CLAUDE_2': 'empty', 'AI_TRADER_TASK_CLAUDE_3': 'trig_0123456789', 'AI_TRADER_FIRE_TOKEN_CLAUDE_3': 'empty', 'AI_TRADER_TASK_CLAUDE_4': 'my task',
                            'AI_TRADER_FIRE_TOKEN_CLAUDE_4': 'secret-token-of-somebody'})
    assert len(s.traders) == 10 and list(s.tasks) == ['claude-1'], 'one that is not ready stops nobody else'
    assert s.unready == ('AI_TRADER_FIRE_TOKEN_CLAUDE_3', 'AI_TRADER_TASK_CLAUDE_4') and 'secret-token' not in repr(s)
    for change, said in (({'AI_TRADERS': ''}, 'AI_TRADERS'), ({'AI_TRADERS': 'Claude 1'}, 'AI_TRADERS'), ({'AI_ENGINE_KEY': 'short'}, 'AI_ENGINE_KEY')):
        with pytest.raises(ValueError, match=said):
            config.load_engine({**ENGINE, **change})


def full_journal():
    """a journal into which as much was written as each part of it takes"""
    from datetime import datetime, timezone
    t = datetime(2026, 12, 28, tzinfo=timezone.utc)
    s = lambda i, status: {'strategy_id': i, 'name': f'idea_{i}', 'version': 1, 'status': status, 'rules': 'r' * 6000, 'reason': 'w' * 2000, 'created_at': t, 'trades': list(range(20)), 'hold_hours': 48, 'entry': None, 'launched': False}      # noqa: E731
    d = {'decision_id': 1, 'created_at': t, 'action': 'open', 'side': 'long', 'ticker': 'CRYPTO:BTC', 'name': 'idea_1', 'version': 1, 'price': 100., 'stop': 95., 'target': None, 'risk_pct': 1., 'reasons': 'x' * 4000, 'words': 'Goes in at the open.', 'by_rule': None, 'ended_by_rule': None,
         'status': 'closed', 'entry': 100., 'entry_at': t, 'exit': 95., 'ended_by': 'stop', 'result_usd': -101.5, 'result_r': -1.015}
    e = {'experiment_id': 1, 'created_at': t, 'hypothesis': 'h' * 2000, 'rules': 'r' * 4000, 'tickers': ['CRYPTO:BTC'] * 11, 'timeframe': '1h', 'verdict': 'rejected', 'trades': 5, 'win_rate_pct': 1., 'average_net_pct': 1., 'note': 'n' * 4000, 'holds': 0, 'pairs': 132, 'by_name': [{'rule': 'x' * 40, 'trades': 9999, 'average_net_pct': -10.55, 'average_r': 99.99}] * 12}
    h = {'created_at': t, 'saw': 's' * 4000, 'positions': 'p' * 2500, 'waiting_for': 'w' * 2000, 'ruled_out': 'o' * 2000, 'watch': [{'ticker': 'CRYPTO:BTC', 'timeframe': '1h', 'indicator': 'rsi', 'output': 'rsi', 'v': 1., 'pct': 2}] * 12}
    more = {'handoffs': [h] * 6, 'owner': [{'at': t, 'text': 'm' * 1000}] * 10, 'talk': [{'at': t, 'by': 'owner', 'words': 'w' * 4000, 'talk_id': 1}] * 12, 'files': [{'created_at': t, 'name': 'n' * 80, 'about': 'a' * 300, 'size': 9}] * 50}
    j = {**more, 'strategies': [s(i, 'active' if i % 3 else 'retired') for i in range(300)], 'counts': {'all': 50, 'finished': 50, 'supported': 0}, 'experiments': [e] * 50, 'decisions': [d] * 50, 'notes': [{'note_id': 1, 'created_at': t, 'kind': 'lesson', 'ticker': None, 'text': 'n' * 4000}] * 50}
    way = {'hours': 71.5, 'best_r': 1., 'worst_r': -1., 'coin_pct': 1., 'others_pct': 1., 'btc_pct': 1.}
    coins = [f'CRYPTO:COIN{i}' for i in range(20)]
    held = {'experiment_id': 1000, 'rule': 'x' * 40, 'ticker': coins[0], 'timeframe': '15m', 'trades': 99, 'win_rate_pct': 55.5, 'average_net_pct': 1.5, 'without_signal_pct': .1, 'ci_low_pct': .2, 'average_win_pct': 4.5, 'average_loss_pct': -2.2}
    j['points'] = [{'point_id': 9, 'created_at': t, 'ticker': 'CRYPTO:COIN1', 'entry': {'side': 'long', 'timeframe': '1h', 'conditions': [{'indicator': 'price', 'output': None, 'compare': 'value', 'op': 'above', 'level': 1.}] * 8}, 'figures': None, 'wrong': 'w' * 1000}] * 8
    j.update(replayed={}, hold_hours=48, themes=[{'created_at': t, 'name': 'n' * 40, 'words': 'w' * 2000, 'retired': True}] * 2, tested={i: [{'rule': '', 'ticker': c, 'verdict': 'supported', 'trades': 10, 'average_net_pct': 1.} for c in coins] for i in range(300)}, traded={i: [{'ticker': c, 'trades': 9, 'average_r': 1.} for c in coins] for i in range(300)},
             holds=[held] * 20, almost=[{**held, 'trades': 12}] * 10, shared=[{'note_id': 10_000, 'created_at': t, 'trader': 'claude-10', 'kind': 'avoid', 'ticker': 'CRYPTO:COIN1', 'text': 'Paruh kedua rugi. ' + 'a' * 580}] * 500,
             milestones=[{'name': f'idea_{i}', 'version': 1, 'trades': 20, 'won': 9, 'average_r': .1, 'usd': 10.} for i in range(5)],
             to_judge=[{'trade_id': 1000, 'side': 'long', 'ticker': 'CRYPTO:COIN1', 'ended_by': 'ai', 'by_rule': False, 'result_r': -1., 'moments': {'exit': {'way': way}, 'after': {'h24': 1., 'h48': 1., 'h72': 1., 'best_r': 1., 'worst_r': 1., 'target_hours': 9.}}}] * 5)
    return j


def test_a_journal_can_be_read_whatever_was_written_into_it():
    """nothing in it can be deleted: 22 retired strategies made it longer than an answer may be, for good (2026-12-28)"""
    from app.tools import MOST_CHARACTERS, journal_text
    j = full_journal()
    text = journal_text(j, [(1., 2)] * 12, CATALOG, lambda f: 'https://gateway/data/file?' + 'x' * 200)
    assert len(text) < MOST_CHARACTERS and 'Trades to judge' in text and 'read_journal with strategy "idea_1"' in text and 'older ones are left out' in text and 'o' * 2000 in text, 'the last handoff is whole'
    assert 'older ones are left out: read_journal with find opens any of them' in text and text.count('10000 COIN1: Paruh kedua rugi.') > 1, 'the notes to avoid that do not fit are named, as many as there is room for'
    j['strategies'] = j['strategies'][:2]
    text = journal_text(j, [(1., 2)] * 12, CATALOG, lambda f: 'https://gateway/data/file?' + 'x' * 200)
    assert 'r' * 6000 in text and 'What became of it: in at 100, out at 95: stop, -$101.50 (-1.0' in text


@pytest.mark.parametrize('launched, watched, said', [(4, 40, 4000), (12, 26, 4000), (26, 30, 4000), (45, 40, 9000)])
def test_a_journal_full_of_rules_gives_way_from_its_least_part(launched, watched, said):
    """what EDGE runs by was never cut, so the more an AI launched and watched the longer its journal grew, until none of it was given: four could not open theirs, two worked without their theme (2026-12-31)"""
    from app.tools import MOST_CHARACTERS, journal_text
    j = full_journal()
    entry = {'side': 'long', 'coins': [f'CRYPTO:COIN{i}' for i in range(11)], 'timeframe': '1h', 'match': 'all', 'conditions': [{'indicator': 'rsi', 'output': 'rsi', 'compare': 'percentile', 'op': 'above', 'level': 95., 'within': 24}] * 7, 'stop_atr': 2., 'target_atr': 4., 'risk_pct': 1.}
    one = j['strategies'][1]
    j['strategies'] = [{**one, 'strategy_id': i, 'name': f'rule_{i}', 'status': 'active', 'entry': entry, 'launched': i < launched, 'launched_on': None, 'held_back': None, 'held_by': None, 'held_because': None} for i in range(launched + watched)] + [s for s in j['strategies'] if s['status'] == 'retired']
    j['handoffs'] = [{**h, 'saw': 's' * said} for h in j['handoffs']]
    text = journal_text(j, [(1., 2)] * 12, CATALOG, lambda f: 'https://gateway/data/file?' + 'x' * 200)
    assert len(text) < MOST_CHARACTERS
    assert 'w' * 2000 in text and 's' * said in text and 'o' * 2000 in text and '# What your owner told you' in text and 'Trades to judge' in text, 'the theme, the last handover, the owner and what is to be judged stand whole'
    assert all(f'- rule_{i} v1 (LAUNCHED' in text for i in range(launched)), 'every rule that runs has its row'
    assert 'The journal is full' not in text and '# Decisions, newest first\n- 1 ' in text and '# Notes, newest first\n- 1 ' in text and '# What the AI traders say to avoid' in text, 'and nothing else is left out for them (claude-2, 2027-01-02: 19 launched rules took the place of what the others say to avoid, of the tests and of the points)'
    assert launched > 12 or text.count('EDGE runs: long COIN0') >= launched
    assert 'read_journal with strategy "NAME" shows' in text and all(f'rule_{i} v1 (' in text or f'rule_{i}' in text.split('are in use and not launched')[-1] for i in range(launched + watched)), 'whatever finds no place stands by its name'


def test_many_rules_are_told_short_and_what_is_held_without_a_reason_is_asked_for():
    """the one with an open position stays whole; the oldest get short first, with what EDGE runs by and makes, then without the rule; of those that pass and are not launched each is named, whether it has a row or not"""
    from app.tools import MOST_CHARACTERS, journal_text
    j, one = full_journal(), None
    entry = {'side': 'long', 'coins': ['CRYPTO:COIN0', 'CRYPTO:COIN1'], 'timeframe': '1h', 'match': 'all', 'conditions': [{'indicator': 'rsi', 'output': 'rsi', 'compare': 'percentile', 'op': 'above', 'level': 95., 'within': 24}] * 5, 'stop_atr': 2., 'target_atr': 4., 'risk_pct': 1.}
    one = {**j['strategies'][1], 'status': 'active', 'entry': entry, 'launched_on': ['CRYPTO:COIN0'], 'held_back': None, 'held_by': None, 'held_because': None}
    now = one['created_at']
    for launched, whole in ((5, 5), (20, None), (50, None)):
        j['strategies'] = [{**one, 'strategy_id': i, 'name': f'rule_{i}', 'launched': i < launched, 'created_at': now - timedelta(hours=i), **({'entry': {**entry, 'one_at_a_time': 'coin'}} if i % 2 else {}), **({'held_by': 'ai', 'held_because': 'Mungkin kebetulan.'} if i == launched else {})} for i in range(launched + 14)]
        j['replayed'] = {i: ({'figures': {'coins': {'CRYPTO:COIN0': {'sums': [40, 12, 40, 60, 30]}, 'CRYPTO:COIN1': {'sums': [40, -14, 40, 30, 60]}}}, 'wrong': None, 'counted_at': now}, [], None) for i in range(launched + 14)}
        j['traded'], j['must_extreme'] = {f'rule_{launched - 1}': [{'ticker': 'CRYPTO:COIN0', 'trades': 2, 'average_r': .5, 'open': [7]}]}, False
        text = journal_text(j, [(1., 2)] * 12, CATALOG, lambda f: 'https://gateway/data/file?' + 'x' * 200)
        assert len(text) < MOST_CHARACTERS and 'The journal is full' not in text
        rows = {i: text.split(f'\n- rule_{i} v1 (LAUNCHED on COIN0, NOT on COIN1')[1].split('\n- rule_')[0].split('\n\n')[0] for i in range(launched)}
        assert 'Your words: ' in rows[launched - 1] and 'EDGE runs: ' in rows[launched - 1], 'its trade is open'
        told = sum('Your words: ' in r for r in rows.values())
        assert told == (whole or told) and (whole or told < launched and "EDGE's count: COIN0 +0.30 R in 40." in rows[launched - 2])
        assert launched < 50 or 'EDGE runs: ' not in rows[launched - 2] and 'long at the 1h close.' in rows[launched - 2]
        asked = text.split("# PASS BY EDGE'S COUNT, NOT LAUNCHED, AND NO REASON GIVEN\n")[1].split('\n\n')[0]
        assert all(f'rule_{i} (COIN0{"" if i % 2 else ", its positions stack"})' in asked for i in range(launched + 1, launched + 14)) and f'rule_{launched} (' not in asked
        assert 'count_entry takes one position at a time' in asked, 'claude-2 saw the same rule pass in one place and fail in the other (2027-01-02)'


def test_what_every_tool_refuses_is_not_offered():
    """an indicator that is known a day late stood among those not tried yet (claude-3, 2027-01-02); one with a figure in time stays"""
    from app.tools import untried_text
    out = lambda k, **more: {'k': k, 'kind': 'figure', 'label': k, **more}        # noqa: E731
    text = untried_text({'own': [], 'any': [], 'frames': None}, {'timeframes': ['1h'], 'indicators': [{'key': k, 'group': 'Contract', 'outs': o} for k, o in (('all_late', [out('a', late=True)]), ('half', [out('a', late=True), out('b')]), ('now', [out('a')]), ('none', []))]})
    assert 'Contract: half, now\n' in text and 'all_late' not in text


def test_what_lies_outside_of_a_test_is_told_by_its_side():
    """Claude 5, 2027-01-01: 13 trades of before September 2020 read as what the strategy had made since its test"""
    from app.replayed import count, outside_said, sides
    day, B, H = 86400, 'CRYPTO:BTC', 'CRYPTO:HYPE'
    def said(at, out, a=100, z=200):
        f = {'at': {t: [d * day for d in L] for t, L in at.items()}, 'first': {'out': count([1.] * out), 'from': a * day, 'to': z * day}}
        return outside_said({'first': f['first'], 'sides': sides(f)})
    assert said({B: [*range(13), 150]}, 13) == ', 13 of them before 11 Apr 1970 and 0 since 20 Jul 1970'
    assert said({B: [150, 199, 200, 260]}, 2) == ', 0 of them before 11 Apr 1970 and 2 since 20 Jul 1970', 'the first day it did not read is new'
    assert said({B: [50, 150], H: [120, 130, 210]}, 4) == ', 1 of them before 11 Apr 1970 and 1 since 20 Jul 1970, 2 on coins or days between that it left out', 'a coin the test did not have'
    assert said({B: [150]}, 0) == '' == said({}, 3) and sides({'first': {'tests': [7]}, 'at': {B: [1]}}) is sides({'first': None}) is None, 'none outside, no times kept, a test nobody knows the dates of, and none at all'


def test_a_number_that_is_none_is_no_argument():
    from pydantic import ValidationError

    from app.tools import build
    tool = build(None, None, 1, lambda: '', None)._tool_manager.get_tool('submit_decision')
    for wrong in ({'stop': float('inf')}, {'target': float('nan')}, {'risk_pct': float('inf')}, {'wake_when': []}):
        with pytest.raises(ValidationError):
            tool.fn_metadata.arg_model.model_validate({'action': 'close', 'ticker': 'CRYPTO:BTC', 'reasons': 'x' * 20, **wrong})
    assert tool.parameters['additionalProperties'] is False


def test_what_the_task_says_of_the_account_is_what_a_new_one_gets(database):
    from pathlib import Path
    said = ' '.join((Path(__file__).parents[1] / 'task' / 'common.md').read_text().split())
    with psycopg.connect(database['owner'], row_factory=dict_row) as c:
        a = c.execute("INSERT INTO ai_trader.account (trader) VALUES ('claude-new') RETURNING *").fetchone()
    for words in (f'Risiko paling banyak {a["risk_pct"]:g}% dari saldo', f'Leverage tiap posisi minimal {a["least_leverage"]:g}x', f'bersama-sama paling banyak {a["max_leverage"]:g}x', f'paling lambat {a["hold_hours"]} jam sesudah masuk', f'Panggilan paling banyak {a["calls_per_day"]} sehari'):
        assert words in said, words


def test_what_the_task_says_is_what_the_gateway_does():
    """the numbers stand in the text of the scheduled tasks and in the code: one that changes alone would tell the AI traders something else than happens to them"""
    from pathlib import Path

    said = ' '.join((Path(__file__).parents[1] / 'task' / 'common.md').read_text().split())
    s = config.load(ENV)
    comma = lambda v: f'{v:g}'.replace('.', ',')  # noqa: E731
    from app.checks import FEE_PCT
    for words in (f'Risk Reward minimal {comma(LEAST_REWARD)}:', f'sekurangnya {comma(LEAST_REWARD)} kali jarak stop', f'Risiko paling banyak {comma(s.max_risk_pct)}% dari saldo per trade', f'Stop minimal {comma(2 * FEE_PCT)}% dari harga', f'Candle paling panjang {s.longest[:-1]} jam',
                  'hitungan EDGE (count_entry), koin per koin, dalam R dan bukan persen', f'dengan stop 2% adalah +{comma(round(3 / (2 + 2 * FEE_PCT), 1))}R, dengan stop 5% hanya +{comma(round(3 / (5 + 2 * FEE_PCT), 1))}R', 'jangan membelahnya', 'isi by_rule saat menutup', 'hold_hours', 'Isi entry saat save_strategy', 'NOT LAUNCHED', '(ALMOST)', f'tidak lebih dari {comma(s.max_risk_pct)}% saldo', 'catat dengan pass_signals',
                  'Kendala sistem'):
        assert words in said, words
    from app.replayed import LEAST_ABOVE, LEAST_CI
    least = ' '.join((Path(__file__).parents[1] / 'task' / 'proof.md').read_text().split())
    assert f'minimal {LEAST_ABOVE}% dari lebar confidence interval 90%-nya di atas nol' in least and 'Profit factor minimal' not in least and f'Kurang dari {LEAST_CI} trade di sebuah koin' in least and 'tidak digabung' in least


def test_the_least_figures_are_asked_of_each_coin_by_itself():
    """the user 2026-12-31: an average above zero with at least 80% of its 90% interval above zero, "for that coin"; in place of the figures of all its coins together"""
    import random
    import statistics as st

    from app.replayed import Z90, coins_said, count, figures, proof, proof_said, student, unproven
    rnd = random.Random(3)
    made = {t: [2. if rnd.random() < p else -1. for _ in range(n)] for t, p, n in (('CRYPTO:A', .55, 60), ('CRYPTO:B', .5, 90))}
    f = figures({t: {'since': 1, 'trades': [[i, 1.5 * r] for i, r in enumerate(v)], 'grid': [[None, r] for r in v]} for t, v in made.items()}, None, {}, None, 1)
    for t, v in made.items():
        x, half = proof(f['coins'][t]['sums']), student(len(v) - 1, Z90) * st.stdev(v) / len(v)**.5
        assert x['trades'] == len(v) and abs(x['mean'] - st.mean(v)) < 1e-6 and abs(x['low'] - (st.mean(v) - half)) < 1e-6 and abs(x['high'] - (st.mean(v) + half)) < 1e-6 and abs(x['above'] - min(100, 50 + 50 * st.mean(v) / half)) < 1e-6
        assert abs(x['factor'] - 2 * sum(r > 0 for r in v) / sum(r < 0 for r in v)) < 1e-6 and round(x['low'], 2) == count(v, Z90)[5] == f['coins'][t]['r'][1], 'as the page and the journal tell it'
        assert not unproven(x) and proof_said(x).startswith('MET: expectancy +0.')
    of = lambda win, w, lost: proof([w + lost, win * w - lost, win * win * w + lost, 1.5 * win * w, 1.5 * lost])          # noqa: E731
    assert of(2., 40, 60)['low'] < 0 and round(of(2., 40, 60)['above']) == 91 and unproven(of(2., 40, 60)) == [], 'a little below zero is alright'
    assert unproven(of(2., 36, 64)) == ['66% of the interval is above 0, not 80%']
    assert unproven(of(1.2, 5400, 4600)) == [] and unproven(of(1.2, 5000, 5000)) == [], 'a small edge that many trades prove is enough since 2027-01-01 (the user: "C"); until then a profit factor of 1.3 was asked for'
    assert unproven(of(2., 30, 70))[0] == 'the expectancy is not above 0' and 'interval' not in str(unproven(of(2., 30, 70)))
    # "3.0, not 3" (claude-8, 2026-12-31): a figure short of what is asked is never rounded up to it. The mean stands .6 of half the interval above zero at 80%
    at = lambda share: proof([100, 100 * (m := (2 * share - 1) * student(99, Z90) / 10), 99 + 100 * m * m, 129.96, 100.])          # noqa: E731
    assert unproven(at(.7999)) == ['79% of the interval is above 0, not 80%'] and unproven(at(.8001)) == []
    assert unproven(of(2., 4, 0)) == ['4 trades, too few for an interval (5 at least)'] and unproven(of(2., 9, 0)) == [] and proof(None) is None and proof([]) is None
    assert 'have it counted again' in proof_said(None) and proof_said(of(2., 4, 0)).startswith('NOT MET: 4 trades, too few')
    assert coins_said({'CRYPTO:A': of(2., 40, 60), 'CRYPTO:B': of(2., 30, 70), 'CRYPTO:C': of(2., 1, 0)}).startswith('MET on A. NOT MET on B (the expectancy is not above 0); C (1 trade, too few')
