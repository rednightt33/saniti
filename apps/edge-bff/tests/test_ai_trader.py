"""The AI Trader tab in edge-bff (EXEC-AI-TRADER stage 3, app/ai_trader.py). The engine is a fake that says what the real one said on a made-up market (strategy_monitor/tests/look/ai_state.json; the
engine's own tests hold that file to its shape)."""
import asyncio
import copy
import dataclasses
import json
from pathlib import Path

from fastapi.testclient import TestClient
import httpx
import pytest

from app import ai_trader as A, telegram_alerts
from app.main import create_app
from app.strategy import BASE
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in

KEY = 'k' * 40
SAID = json.loads((Path(__file__).resolve().parents[1] / 'strategy_monitor/tests/look/ai_state.json').read_text())
ON = {'ai_trader_engine_url': 'http://engine', 'ai_trader_engine_key': KEY}


class Engine:
    def __init__(self):
        self.state, self.asked, self.fail, self.talk = copy.deepcopy(SAID), [], None, None

    def handler(self, r):
        assert r.headers[A.KEY_HEADER] == KEY
        self.asked.append((r.method, r.url.path, json.loads(r.content or b'null')))
        if self.fail == 'gone':
            raise httpx.ConnectError('refused')
        if self.fail:
            return httpx.Response(200, content=self.fail)
        if r.url.path == '/v1/bars':
            q = r.url.params
            return httpx.Response(200, json={'ticker': q['ticker'], 'step': 300, 'c': [1, 2, len(self.asked)]}) if q['ticker'] != 'CRYPTO:NO' else httpx.Response(404, json={'error': {'code': 'NO_CANDLES'}})
        if r.url.path == '/v1/talk':
            q = dict(r.url.params)
            return httpx.Response(200, json={'asked': q, 'now': len(self.asked), 'talks': [], 'talk': self.talk}) if q['trader'] == 'claude-1' else httpx.Response(422, json={'error': {'code': 'INVALID_INPUT', 'message': 'no'}})
        if r.url.path == '/v1/entry':
            return httpx.Response(404, json={'error': {'code': 'NO_TRADE'}}) if r.url.params['trade'] == '404' else httpx.Response(200, json={'how': None, 'asked': dict(r.url.params)})
        if r.url.path == '/v1/replay':
            q = dict(r.url.params)
            return httpx.Response(200, json={'asked': q, 'figures': None}) if q['name'] == 'push' else httpx.Response(404, json={'error': {'code': 'NO_STRATEGY', 'message': 'no'}})
        if r.url.path in ('/v1/limit', '/v1/call', '/v1/uncall', '/v1/say'):
            b = json.loads(r.content)
            return httpx.Response(200, json={**b, 'id': 5}) if b['trader'] == 'claude-1' else httpx.Response(409, json={'error': {'code': 'PAUSED', 'message': 'It is paused. Continue it first.'}})
        if r.url.path == '/v1/pause':
            b = json.loads(r.content)
            t = next((t for t in self.state['traders'] if t['trader'] == b['trader']), None)
            if t is None:
                return httpx.Response(422, json={'error': {'code': 'INVALID_INPUT', 'message': 'trader is one of the traders.'}})
            t['paused'] = b['paused']
            return httpx.Response(200, json=b)
        return httpx.Response(200, json=self.state)


@pytest.fixture
def engine():
    return Engine()


def test_the_tab_reads_and_pauses(settings, store, engine):
    now = [float(SAID['now'])]
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        a = c.app.state.ai_trader
        a.transport, a.clock = httpx.MockTransport(engine.handler), lambda: now[0]
        assert c.get(BASE + '/ai').status_code == 401 and engine.asked == []
        h = login(c)
        r = c.get(BASE + '/ai')
        assert r.status_code == 200 and r.json() == engine.state and r.headers['cache-control'] == 'private, no-cache'
        for _ in range(5):
            c.get(BASE + '/ai')
        assert len(engine.asked) == 1, 'an answer serves everybody for a moment'
        now[0] += 5
        engine.state['now'] += 5
        engine.state['coins_at'] += 5
        assert c.get(BASE + '/ai', headers={'If-None-Match': r.headers['etag']}).status_code == 304, 'the clock alone is no news'
        now[0] += 5
        engine.state['traders'][0]['value'] += 1
        assert c.get(BASE + '/ai', headers={'If-None-Match': r.headers['etag']}).status_code == 200
        # the pause
        body = {'trader': 'claude-1', 'paused': True}
        assert c.post(BASE + '/ai/pause', headers=ORIGIN, json=body).status_code == 403, 'a write needs the CSRF header'
        assert c.post(BASE + '/ai/pause', headers=h, json=body).json() == body and c.get(BASE + '/ai').json()['traders'][0]['paused'] is True, 'shown at once'
        for bad in ({}, {'paused': True}, {'trader': 'claude-1', 'paused': True, 'balance': 5}, {'trader': 7, 'paused': True}, {'trader': 'x' * 40, 'paused': True}, [], {'trader': 'nobody', 'paused': True}):
            assert c.post(BASE + '/ai/pause', headers=h, json=bad).status_code == 422, bad


def test_the_owner_calls_plans_and_limits(settings, store, engine):
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        c.app.state.ai_trader.transport = httpx.MockTransport(engine.handler)
        h = login(c)
        for name, body in (('limit', {'calls_per_day': 12}), ('call', {'message': 'Lihat HYPE'}), ('call', {'at': 1_800_000_000, 'days': [1, 5]}), ('uncall', {'id': 5}), ('say', {'message': 'Halo'}), ('say', {'message': 'Halo', 'talk': 3}), ('say', {'message': 'Halo', 'about': {'kind': 's', 'id': 'idea'}})):
            said = {'trader': 'claude-1', **body}
            assert c.post(f'{BASE}/ai/{name}', headers=ORIGIN, json=said).status_code == 403 and c.post(f'{BASE}/ai/{name}', headers=h, json=said).json()['id'] == 5 and engine.asked[-1] == ('POST', f'/v1/{name}', said)
        r = c.post(BASE + '/ai/call', headers=h, json={'trader': 'claude-2'})
        assert r.status_code == 409 and r.json()['error'] == {'code': 'PAUSED', 'message': 'It is paused. Continue it first.'}, 'the refusal in the engine\'s words'
        assert c.get(BASE + '/ai/talk?trader=claude-1').json()['asked'] == {'trader': 'claude-1'} and c.get(BASE + '/ai/talk?trader=claude-1&talk=0').json()['asked'] == {'trader': 'claude-1', 'talk': '0'}
        assert c.get(BASE + '/ai/talk?trader=claude-9').status_code == 422 and c.get(BASE + '/ai/talk?trader=x%26talk=3').status_code == 422
        engine.fail = 'gone'
        assert c.get(BASE + '/ai/talk?trader=claude-1').status_code == 503
        assert c.post(BASE + '/ai/limit', headers=h, json={'trader': 'claude-1', 'calls_per_day': 3}).status_code == 503


def test_a_talk_is_sent_again_only_when_something_was_said(settings, store, engine):
    """an open talk is asked for every few seconds; the whole of it went out each time, though nothing was new (the user 2026-12-30: "ini ada biaya tambahan nggak ya dari sisi Railway?")"""
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        c.app.state.ai_trader.transport = httpx.MockTransport(engine.handler)
        login(c)
        engine.talk = {'id': 1, 'said': [{'id': i, 'text': 'halo ' * 40} for i in range(60)]}
        ask = BASE + '/ai/talk?trader=claude-1'
        r = c.get(ask, headers={'accept-encoding': 'gzip'})
        assert r.json()['talk'] == engine.talk and r.headers['content-encoding'] == 'gzip' and r.headers['cache-control'] == 'private, no-cache'
        again = c.get(ask, headers={'if-none-match': r.headers['etag']})
        assert again.status_code == 304 and again.content == b'', 'the clock of the engine alone is no news'
        engine.talk['said'].append({'id': 61, 'text': 'baru'})
        new = c.get(ask, headers={'if-none-match': r.headers['etag']})
        assert new.status_code == 200 and new.json()['talk']['said'][-1]['text'] == 'baru' and new.headers['etag'] != r.headers['etag']


def test_the_statistics_of_a_strategy(settings, store, engine):
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        c.app.state.ai_trader.transport = httpx.MockTransport(engine.handler)
        ask = BASE + '/ai/replay?trader=claude-1&name=push&version=2'
        assert c.get(ask).status_code == 401 and engine.asked == []
        login(c)
        r = c.get(ask)
        assert r.json() == {'asked': {'trader': 'claude-1', 'name': 'push', 'version': '2'}, 'figures': None} and c.get(ask, headers={'if-none-match': r.headers['etag']}).status_code == 304
        assert c.get(BASE + '/ai/replay?trader=claude-1&name=gone&version=1').json()['error']['code'] == 'NO_STRATEGY'
        for q in ('trader=claude-1&name=push', 'trader=claude-1&name=Push&version=1', 'trader=claude-1&name=push&version=0', 'trader=claude-1&name=push%26x&version=1'):
            assert c.get(f'{BASE}/ai/replay?{q}').status_code == 422, q
        engine.fail = 'gone'
        assert c.get(ask).json()['error']['code'] == 'AI_TRADER_NOT_READY'


def test_what_the_way_a_trade_went_in_made_before(settings, store, engine):
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        c.app.state.ai_trader.transport = httpx.MockTransport(engine.handler)
        ask = BASE + '/ai/entry?trader=claude-1&trade=7'
        assert c.get(ask).status_code == 401 and engine.asked == []
        login(c)
        assert c.get(ask).json() == {'how': None, 'asked': {'trader': 'claude-1', 'trade': '7'}}
        assert c.get(BASE + '/ai/entry?trader=claude-1&trade=404').json()['error']['code'] == 'NO_TRADE'
        for q in ('trader=claude-1', 'trader=claude-1&trade=x', 'trader=Claude&trade=1', 'trader=claude-1&trade=0'):
            assert c.get(f'{BASE}/ai/entry?{q}').status_code == 422, q
        engine.fail = 'gone'
        assert c.get(ask).json()['error']['code'] == 'AI_TRADER_NOT_READY'


def test_the_candles_of_a_coin(settings, store, engine):
    now = [float(SAID['now'])]
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        a = c.app.state.ai_trader
        a.transport, a.clock = httpx.MockTransport(engine.handler), lambda: now[0]
        ask = BASE + '/ai/bars?ticker=CRYPTO:BTC&tf=1h'
        assert c.get(ask).status_code == 401
        login(c)
        r = c.get(ask)
        n = len(engine.asked)
        assert r.json()['ticker'] == 'CRYPTO:BTC' and c.get(ask, headers={'if-none-match': r.headers['etag']}).status_code == 304 and len(engine.asked) == n, 'kept for everybody who asks'
        now[0] += A.BARS_SECONDS + 1
        assert c.get(ask).json() != r.json()
        for q, status in (('ticker=CRYPTO:NO', 404), ('ticker=btc', 422), ('ticker=CRYPTO:BTC&tf=2h', 422), ('ticker=CRYPTO:BTC%26x=1', 422), ('', 422)):
            assert c.get(f'{BASE}/ai/bars?{q}').status_code == status, q
        engine.fail = 'gone'
        assert c.get(BASE + '/ai/bars?ticker=CRYPTO:ETH').json()['error']['code'] == 'AI_TRADER_NOT_READY'


def test_an_engine_that_does_not_answer(settings, store, engine):
    now = [float(SAID['now'])]
    with TestClient(create_app(dataclasses.replace(settings, **ON), store, FakeOrc())) as c:
        a = c.app.state.ai_trader
        a.transport, a.clock = httpx.MockTransport(engine.handler), lambda: now[0]
        h = login(c)
        for fail in ('gone', b'<html>', b'{}', b'[]', b'{"traders": 5}'):
            engine.fail, now[0] = fail, now[0] + 10
            r = c.get(BASE + '/ai')
            assert r.status_code == 503 and r.json()['error']['code'] == 'AI_TRADER_NOT_READY' and r.headers['retry-after'] == '5', fail
        engine.fail = 'gone'
        r = c.post(BASE + '/ai/pause', headers=h, json={'trader': 'claude-1', 'paused': True})
        assert r.status_code == 503 and 'nothing was changed' in r.json()['error']['message']


def test_who_may_see_it(settings, store, engine):
    with TestClient(create_app(settings, store, FakeOrc())) as c:                # a server without the engine
        h = login(c)
        assert c.get(BASE + '/ai').json()['error']['message'].startswith('The AI Trader is not set up') and c.post(BASE + '/ai/pause', headers=h, json={'trader': 'a', 'paused': True}).status_code == 503
        assert c.app.state.ai_trader.start_loop() is False
    with TestClient(create_app(dataclasses.replace(live_of(settings), **ON), store, FakeOrc())) as c:
        make_user(store, 'admai', 'adm-password', role='admin')
        h = sign_in(c, 'admai', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        assert c.get(BASE + '/ai').status_code == 404 and c.app.state.ai_trader.start_loop() is False, 'the live site neither shows nor tells it'
    beta = dataclasses.replace(settings, multiuser=True, code_secret='c' * 40, mfa_key='m' * 40, **ON)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        u = make_user(store, 'payai', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payai', 'payer-password')
        assert c.get(BASE + '/ai').status_code in (403, 404) and c.post(BASE + '/ai/pause', headers=h, json={'trader': 'claude-1', 'paused': True}).status_code in (403, 404)


def test_the_messages(engine):
    s, t = engine.state, engine.state['traders'][0]
    last = t['closed'][0]
    now = last['ended_at'] + 60
    keys = dict(A.messages(s, now))
    assert f'ai:claude-1:out:{last["trade_id"]}' in keys and all(k.split(':')[2] != 'out' or now - next(x['ended_at'] for x in t['closed'] if x['trade_id'] == int(k.split(':')[3])) < A.TELL_WITHIN for k in keys)
    m = keys[f'ai:claude-1:out:{last["trade_id"]}']
    assert m['ticker'] == last['ticker'].split(':')[1] and ('profit' if last['result_usd'] > 0 else 'loss') in m['name'] and 'paper' in m['name'] and ' R).' in m['text']
    if t['open'] and t['open'][0]['status'] == 'open':
        m = dict(A.messages(s, t['open'][0]['entry_at'] + 60))[f'ai:claude-1:in:{t["open"][0]["trade_id"]}']
        assert 'at risk' in m['text'] and 'tested' not in m['text']
    t['read_at'] = now + 10 * 86400                         # the engine is at work: what is left out is old, not unseen
    assert A.messages(s, now + 10 * 86400) == [], 'nothing old is told by an edge-bff that starts'
    t['trouble'], t['hold_until'] = 'Claude takes no more calls now', now + 600
    [(k, m)] = [(k, m) for k, m in A.messages(s, now) if ':trouble:' in k]
    assert 'cannot be called' in m['name'] and 'keep their stop' in m['text'] and k == dict([(k2, 1) for k2, _ in A.messages(s, now + 30) if ':trouble:' in k2]).popitem()[0], 'told once a day'


def test_what_leaves_a_trade_without_its_stop_is_told(engine):
    t, now = engine.state['traders'][0], SAID['now']
    keys = lambda at: [(k, m) for k, m in A.messages(engine.state, at) if k.split(':')[2] in ('prices', 'still')]
    assert keys(now) == []
    t['prices_late'] = {'since': now - 1000, 'tickers': ['CRYPTO:HYPE', 'CRYPTO:PEPE']}
    [(k, m)] = keys(now)
    assert 'HYPE, PEPE since' in m['text'] and 'not followed' in m['text'] and keys(now + 9000)[0][0] == k, 'once per outage'
    # one coin that two AI traders hold is one message
    engine.state['traders'].append({**t, 'trader': 'claude-2', 'prices_late': {'since': now - 1000, 'tickers': ['CRYPTO:PEPE']}})
    assert [k2 for k2, _ in keys(now)] == [k]
    engine.state['traders'].pop()
    t['prices_late'] = {'since': now - 1000, 'tickers': []}
    assert 'any coin' in keys(now)[0][1]['text']
    t['prices_late'] = None
    assert keys(t['read_at'] + 800) == [] and 'engine stopped' in keys(t['read_at'] + 1000)[0][1]['name']


def test_an_ai_that_does_not_open_its_account_is_told_once_an_outage(engine):
    t, now = engine.state['traders'][0], SAID['now']
    said = lambda: [(k, m) for k, m in A.messages(engine.state, now) if k.split(':')[2] == 'unopened']      # noqa: E731
    t.pop('unopened', None)
    assert said() == [], 'an engine from before it told this'
    t['unopened'] = None
    assert said() == []
    t['unopened'] = {'since': 1798716826, 'last': 1798695219}
    [(k, m)] = said()
    assert 'claude-1 did not open its account' in m['name'] and 'called at 18:33 WIB' in m['text'] and 'connector' in m['text'] and 'keep their stop' in m['text']
    t['unopened'] = {'since': 1798720426, 'last': 1798695219}
    assert said()[0][0] == k, 'the call after it, of the same outage, sends nothing more'
    t['unopened'] = {'since': 1798720426, 'last': 1798720000}
    assert said()[0][0] != k
    t['unopened'] = {'since': 1798720426, 'last': None}
    assert said()[0][0] == 'ai:claude-1:unopened:0', 'one that never opened it'


def test_an_engine_that_is_gone_is_told(settings, store, engine):
    sent, now = [], [1000000.]

    class Bot:
        ready = True

        class store:
            enqueue = staticmethod(lambda c, owner, key, note: sent.append(key) or 'sent')
    a = A.AiTrader(dataclasses.replace(settings, **ON), store, Bot, lambda: 'owner', httpx.MockTransport(engine.handler), lambda: now[0])
    engine.fail = 'gone'
    for wait, told in ((0, 0), (600, 0), (400, 1), (60, 1)):
        now[0] += wait
        with pytest.raises(A.LayoutError):
            asyncio.run(a.state())
        a.tell(None)
        assert len(set(sent)) == told, wait
    engine.fail = None
    now[0] += 60
    asyncio.run(a.state())
    a.tell(None)
    assert a.since is None and len(set(sent)) == 1


def test_the_loop_tells_through_the_outbox(settings, store, engine):
    sent = []

    class Bot:
        ready = True

        class store:
            enqueue = staticmethod(lambda c, owner, key, note: sent.append((owner, key, note['open']['path'])) or 'sent')
    a = A.AiTrader(dataclasses.replace(settings, **ON), store, Bot, lambda: 'owner', httpx.MockTransport(engine.handler), lambda: float(engine.state['traders'][0]['closed'][0]['ended_at'] + 60))
    assert a.start_loop() and A.AiTrader(dataclasses.replace(settings, **ON), store, None).start_loop() is False
    a.tell(engine.state)
    assert sent and {(o, p) for o, _, p in sent} == {('owner', '/strategy_monitor')}


def test_the_settings(settings):
    dataclasses.replace(settings, **ON).validate()
    for bad, said in (({'ai_trader_engine_url': 'http://engine'}, 'together'), ({**ON, 'ai_trader_engine_key': 'short'}, '32'), ({**ON, 'environment': 'beta'}, None)):
        if said:
            with pytest.raises(ValueError, match=said):
                dataclasses.replace(settings, **bad).validate()


def test_a_message_is_right_for_any_coin_and_for_a_trade_found_late(engine):
    """3.712e-06 is no price for a person, a loss from 48,000 to 48,500 needs its side, and a stop found after an outage was never told (2026-12-28)"""
    state = copy.deepcopy(engine.state)
    t, now = state['traders'][0], state['now']
    x = {**t['closed'][0], 'trade_id': 9001, 'side': 'short', 'ticker': 'CRYPTO:PEPE', 'entry': 3.712e-06, 'exit': 3.76e-06, 'ended_by': 'stop', 'result_usd': -101.2, 'result_r': -1.01, 'ended_at': now - 5 * 3600}
    t['closed'] = [x]
    said = dict(A.messages(state, now))
    assert said['ai:claude-1:out:9001']['text'].startswith('Short, 0.000003712 to 0.00000376, the stop: ')
    t.update(trouble='its last 2 calls ended without a decision', silent=2, hold_until=None)
    assert any(k.startswith('ai:claude-1:silent:') and 'Its last 2 calls' in v['text'] for k, v in A.messages(state, now))


def test_a_message_says_why(engine):
    """the user 2026-12-28: "reasoningnya boleh ditaruh di sini": the AI's own words, at the entry, at its own close, and those of the entry where the stop or the target ended it"""
    state = copy.deepcopy(engine.state)
    t, now = state['traders'][0], state['now']
    x = {**t['closed'][0], 'side': 'long', 'entry_at': now - 60, 'ended_at': now - 60, 'why': {'opened': 'Short terjebak di bawah.\nFunding negatif.', 'confirmed_by': ['RSI on 1h 31', 'EMA 20 on 1h 48,600'], 'closed': None}}
    t['open'], t['closed'] = [{**x, 'trade_id': 1, 'status': 'open'}], [{**x, 'trade_id': 2, 'ended_by': 'stop'}, {**x, 'trade_id': 3, 'ended_by': 'ai', 'why': {**x['why'], 'closed': 'Pembeli spot berhenti.'}}, {**x, 'trade_id': 4, 'why': None}]
    said = {k.split(':', 2)[2]: m for k, m in A.messages(state, now)}
    assert said['in:1']['more'] == [['Why', 'Short terjebak di bawah. Funding negatif.'], ['Confirmed by', 'RSI on 1h 31\nEMA 20 on 1h 48,600']]
    assert said['out:2']['more'] == [['Why it was opened', 'Short terjebak di bawah. Funding negatif.']] and said['out:3']['more'] == [['Why the AI closed it', 'Pembeli spot berhenti.']]
    assert 'more' not in said['out:4'], 'an engine from before it told them'
    long = 'Kalimat pertama yang cukup panjang untuk dibaca. ' * 40
    assert len(A.cut(long)) <= A.WHY_MOST + 2 and A.cut(long).endswith('dibaca. …') and A.cut('x' * 4000)[-3:] == 'x …' and A.cut('pendek') == 'pendek'


def test_many_messages_at_once_leave_out_reasons_never_trades(engine):
    note = lambda i: {'ticker': f'C{i}', 'name': 'AI Trader claude-1: bought (paper)', 'text': f'In at {i}.', 'more': [['Why', 'a' * 600]], 'open': {'words': 'Open Strategy Monitor', 'path': '/strategy_monitor'}}
    few, many = (telegram_alerts.compose([note(i) for i in range(n)], 'https://edge.test')[0] for n in (3, 12))
    assert few.count('<b>Why</b>') == 3 and many.count('<b>Why</b>') == 0
    assert all(f'In at {i}.' in many for i in range(12)) and 'more in EDGE' not in many and max(len(few), len(many)) <= telegram_alerts.TEXT_MAX
    assert '<b>Why</b>' in telegram_alerts.compose([note(1)], 'https://edge.test')[0]
