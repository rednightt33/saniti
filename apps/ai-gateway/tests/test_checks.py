"""The settings, the door's pace and the checks of a decision, without a server."""
import asyncio

import pytest

from app import config
from app.checks import Refused, Wake, one_wake, trade
from app.door import CALLS, WRONG, Door, Pace
from fake_worker import OUTS

ENV = {'AI_GATEWAY_DATABASE_URL': 'postgresql://u:p@h/d', 'INDICATOR_WORKER_URL': 'http://asset-indicator-worker.railway.internal:8080', 'INDICATOR_WORKER_KEY': 'w' * 32, 'AI_TRADER_KEY_CLAUDE_1': 'a' * 43}
CATALOG = {'timeframes': ['5m', '1h'], 'indicators': [{'key': k, 'outs': v} for k, v in OUTS.items()]}
COINS = ['CRYPTO:BTC']


def test_the_settings_name_what_is_wrong_and_never_its_value():
    s = config.load(ENV)
    assert s.traders == (('claude-1', 'a' * 43),) and s.max_risk_pct == 1 and 'a' * 43 not in repr(s) and 'u:p' not in repr(s)
    for change, said in (({'AI_GATEWAY_DATABASE_URL': ''}, 'AI_GATEWAY_DATABASE_URL'), ({'INDICATOR_WORKER_URL': 'https://example.com'}, 'private'), ({'INDICATOR_WORKER_URL': 'http://evil.com/x.railway.internal'}, 'private'),
                         ({'INDICATOR_WORKER_KEY': 'secretvalue'}, 'INDICATOR_WORKER_KEY'), ({'AI_TRADER_KEY_CLAUDE_1': 'secretvalue'}, 'AI_TRADER_KEY_CLAUDE_1'), ({'AI_TRADER_KEY_CLAUDE_1': ''}, 'nobody'),
                         ({'AI_TRADER_KEY_CLAUDE_2': 'a' * 43}, 'of its own'), ({'AI_TRADER_MAX_RISK_PCT': '50'}, 'at most 5')):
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
    trade(**{**ok, 'action': 'wait', 'stop': None, 'fresh': False})
    for change, said in (({'fresh': False}, 'late'), ({'stop': None, 'risk_pct': None}, 'stop, risk_pct'), ({'strategy': None}, 'strategy'), ({'strategy': {**s, 'status': 'retired'}}, 'retired'), ({'stop': 101}, 'below'), ({'stop': 100}, 'below'),
                         ({'target': 99}, 'above'), ({'side': 'short'}, 'above'), ({'risk_pct': 1.5}, 'at most 1%'), ({'stop': 99.9}, 'cost')):
        with pytest.raises(Refused, match=said):
            trade(**{**ok, **change})


def test_a_wake_condition_is_one_the_indicators_can_answer():
    w = dict(ticker='CRYPTO:BTC', timeframe='1h', indicator='rsi', op='above', level=70)
    assert one_wake(Wake(**w), COINS, CATALOG)['output'] == 'rsi'
    assert one_wake(Wake(**{**w, 'indicator': 'price', 'level': 100}), COINS, CATALOG)['output'] is None
    assert one_wake(Wake(**{**w, 'indicator': 'macd', 'output': 'signal', 'of': 'percentile'}), COINS, CATALOG)['of'] == 'percentile'
    for change, said in (({'ticker': 'CRYPTO:NO'}, 'coin'), ({'timeframe': '2h'}, 'timeframe'), ({'indicator': 'nope'}, 'not an indicator'), ({'indicator': 'macd'}, 'macd, signal'), ({'output': 'x'}, 'output of rsi'),
                         ({'indicator': 'dv_bubbles'}, 'no value per candle'), ({'of': 'percentile', 'level': 130}, '0 to 100'), ({'indicator': 'price', 'of': 'percentile'}, 'no percentile')):
        with pytest.raises(Refused, match=said):
            one_wake(Wake(**{**w, **change}), COINS, CATALOG)
