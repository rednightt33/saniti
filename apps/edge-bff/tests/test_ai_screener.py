"""EXEC-SCREENER-SIMPLE UD929: the AI Screener in edge-bff (app/ai_screener.py) and Pattern Scan's rows handed to the Screener's service
(app/pattern_table.py), against test_screener2's fake screener-table service. It checks: the tab's access, CSRF, what reaches the service (the
question as sent, the owner's tag), the model's own failures told in the service's words, and that only the scans the service does not hold
yet are sent, cut to what it takes. The rows are small test documents, not market data."""
import asyncio
import dataclasses
from datetime import datetime, timedelta, timezone
import gzip
import json
from pathlib import Path
import re
import threading
from urllib.parse import unquote_plus
import zlib

import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app import ai_screener, ai_screener_history, pattern_scan, pattern_table
from app.main import create_app
from app.screener import ScreenerWorker, WorkerUnavailable, owner_tag
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in
from test_screener2 import KEY, app, service, with_service      # noqa: F401 - fixtures

QUESTION = {'q': 'RSI di bawah 30', 'turns': [], 'model': 'deepseek/deepseek-v4.1-flash', 'level': 'low'}
ROUTES = (('GET', '/start', None, '/v1/ask'), ('GET', '/names', None, '/v1/ask/names'), ('GET', '/columns', None, '/v1/ask/columns'), ('POST', '/ask', QUESTION, '/v1/ask'), ('POST', '/screen', {'conds': [], 'uni': {}}, '/v1/ask/screen'))

PATTERN = '/patterns?p=daily,AAAA,bullish_flag,awaiting,1'


def call(c, method, path, body=None, headers=None):
    url = ai_screener.BASE + path
    return c.post(url, headers=headers, json=body) if method == 'POST' else c.get(url, headers=headers)


def test_a_question_reaches_the_service_as_it_was_asked(app, service):                      # noqa: F811
    for method, path, body, there in ROUTES:
        r = call(app, method, path, body, app.h)
        sent = service.calls[-1]
        assert r.status_code == 200 and r.json()['said'] == there, path
        assert (sent['method'], sent['path'], sent['body']) == (method, there, body)
        assert sent['headers']['x-screener-owner'] == owner_tag(KEY, app.app.state.auth.configured_owner()) or len(sent['headers']['x-screener-owner']) == 16
    n = len(service.calls)
    assert call(app, 'POST', '/ask', QUESTION, ORIGIN).status_code == 403 and len(service.calls) == n, 'a question costs money: CSRF first'


def test_the_models_failures_are_told_in_the_services_words(app, service):                  # noqa: F811
    for code, words in (('MODEL_KEY', 'its key is refused'), ('ASK_DISABLED', 'switched off here')):
        service.answers['/v1/ask'] = (424, {'error': {'code': code, 'message': f'The AI: {words}.'}}, {})
        r = call(app, 'POST', '/ask', QUESTION, app.h)
        assert (r.status_code, r.json()['error']['code']) == (503, code) and words in r.json()['error']['message']
    service.answers['/v1/ask'] = (429, {'error': {'code': 'RATE_LIMITED', 'message': '10 questions a minute at most.'}}, {})
    assert call(app, 'POST', '/ask', QUESTION, app.h).status_code == 429
    service.answers['/v1/ask'] = (400, {'error': {'code': 'INVALID_SCREEN', 'field': 'q', 'message': 'q must be the question.'}}, {})
    r = call(app, 'POST', '/ask', {'q': ''}, app.h)
    assert r.status_code == 400 and r.json()['error']['field'] == 'q'


def test_every_file_of_the_page_is_served_the_one_asked_for_later_too(app):
    """The cards (ai_screener/src/cards-load.ts) are named in the page's script, not in its document: the server gives them like the rest, and the page's policy lets them run."""
    folder = Path(ai_screener.__file__).resolve().parents[1] / 'static/ai_screener-app/assets'
    if not folder.is_dir():
        pytest.skip('the page is not built (cd apps/edge-bff/ai_screener && npm run build)')
    page, files = app.get('/ai_screener-app/'), sorted(f.name for f in folder.iterdir())
    assert page.status_code == 200 and "script-src 'self'" in page.headers['content-security-policy'] and any(f.startswith('cards-') for f in files)
    for f in files:
        got = app.get(f'/ai_screener-app/assets/{f}')
        assert got.status_code == 200 and got.content == (folder / f).read_bytes() and 'immutable' in got.headers['cache-control'], f


def test_no_file_of_the_page_goes_to_who_does_not_hold_the_tab(settings, store, service):  # noqa: F811
    """One of its files holds the lab's formulas (over-days.ts, UD1034), and the test of the public files passes them because of this (test_3f_public_bundles.py, ERRORS M1702)."""
    folder = Path(ai_screener.__file__).resolve().parents[1] / 'static/ai_screener-app/assets'
    if not folder.is_dir():
        pytest.skip('the page is not built (cd apps/edge-bff/ai_screener && npm run build)')
    beta = dataclasses.replace(with_service(settings, service), multiuser=True, code_secret='c' * 40, mfa_key='m' * 40)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        make_user(store, 'free1', 'free-password')
        for who in ('a stranger', 'a free account'):
            if who != 'a stranger':
                sign_in(c, 'free1', 'free-password')
            for f in ['', *(f'assets/{x.name}' for x in folder.iterdir())]:
                assert c.get(f'/ai_screener-app/{f}').status_code == 404, (who, f)


def test_the_tab_is_lab_and_held_by_no_plan(settings, store, service):                      # noqa: F811
    with TestClient(create_app(with_service(live_of(settings), service), store, FakeOrc())) as c:
        make_user(store, 'adm3', 'adm-password', role='admin')
        h = sign_in(c, 'adm3', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for method, path, body, _ in ROUTES:
            assert call(c, method, path, body, h).status_code == 404, path
        assert c.get(ai_screener.BASE + PATTERN).status_code == 404
        assert c.get('/ai_screener-app/').status_code == 404 and c.get('/ai_screener').status_code == 404
    beta = dataclasses.replace(with_service(settings, service), multiuser=True, code_secret='c' * 40, mfa_key='m' * 40)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        u = make_user(store, 'payer3', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer3', 'payer-password')
        for method, path, body, _ in ROUTES:
            assert call(c, method, path, body, h).status_code in (403, 404), path
        assert c.get(ai_screener.BASE + PATTERN).status_code in (403, 404)
    assert not [x for x in service.calls if x['path'].startswith('/v1/ask')]


# ---- Pattern Scan's rows -------------------------------------------------------------------------------------------

def pattern(ticker, stage, **over):
    return {'ticker': ticker, 'type': 'bullish_flag', 'stage': stage, 'breakout': 110, 'target': 130, 'to_breakout': 0.05, 'age_bars': 2, 'anchors': [1], 'name': 'long',
            't_start': '2026-12-01', 't_confirmed': None, 'lines': [{'role': 'upper', 'a': {'t': '2026-12-01', 'price': 110}, 'b': {'t': '2026-12-20', 'price': 108}, 'x': 1},
                                                                    {'role': 'box_low', 'a': {'t': '2026-12-01', 'price': 90}, 'b': {'t': '2026-12-20', 'price': 90}}], **over}


SHAPE = ['2026-12-01', None, [['upper', '2026-12-01', 110, '2026-12-20', 108]]]      # what the card of its chart draws; `box_low` is never drawn


class Store:
    """PatternStore's two reads."""
    def __init__(self):
        self.rows, self.reads = {}, 0

    def put(self, tf, rid, patterns):
        self.rows[tf] = {'result_id': rid, 'data_version': f'{rid:032x}', 'as_of': '2026-12-23', 'finished_at': datetime(2026, 12, 23, 13, 41, tzinfo=timezone.utc),
                         'gz': gzip.compress(json.dumps({'patterns': patterns}).encode())}

    def newest(self, tf, profile):
        assert profile == 'strict'
        return self.rows.get(tf)

    def result(self, rid):
        self.reads += 1
        return next((r['gz'] for r in self.rows.values() if r['result_id'] == rid), None)


def test_only_the_scans_the_service_does_not_hold_are_sent(settings, service, monkeypatch):  # noqa: F811
    held, puts = {}, []

    def take(fake, monkeypatch=monkeypatch):
        handler = fake.server.RequestHandlerClass

        def do_put(self):
            body = json.loads(self.rfile.read(int(self.headers['content-length'])))
            puts.append(body)
            held.update({'daily' if tf == '1D' else tf: x['version'] for tf, x in body.items()})
            data = b'{}'
            self.send_response(200 if self.headers.get('x-screener-table-key') == KEY else 401)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        handler.do_PUT = do_put
    take(service)
    store = Store()
    store.put('1D', 7, [pattern('AAAA', 'awaiting'), pattern('BBBB', 'failed'), pattern('CCCC', 'reached', to_breakout=None)])

    async def go():
        client = ScreenerWorker(with_service(settings, service), url=service.url, key=KEY, key_header='x-screener-table-key', service='screener-table')
        table = pattern_table.PatternTable(client, store)
        try:
            async def once():
                service.answers['/v1/patterns'] = (200, {'patterns': dict(held)}, {})
                return await table.once()
            assert await once() == ['1D']
            assert puts[0]['1D']['rows'] == [['AAAA', 'bullish_flag', 'awaiting', 110, 130, 0.05, 2, SHAPE], ['CCCC', 'bullish_flag', 'reached', 110, 130, None, 2, SHAPE]]
            assert puts[0]['1D']['finished_at'] == '2026-12-23T13:41:00Z' and puts[0]['1D']['version'] == f'{7:032x}:7'
            assert await once() == [] and store.reads == 1, 'held already: nothing read, nothing sent'
            store.put('4h', 9, [pattern('AAAA', 'forming')])
            assert await once() == ['4h'] and list(puts[-1]) == ['4h'], 'only the timeframe that is new'
            held.clear()
            assert await once() == ['1D', '4h'], 'a service made anew is given everything'
            service.answers['/v1/patterns'] = (404, {'error': {'code': 'NOT_FOUND', 'message': 'no'}}, {})
            n = len(puts)
            assert await table.once() == [] and len(puts) == n, 'a service of before this change is left alone'
        finally:
            await client.aclose()
    asyncio.run(go())


def test_the_service_is_asked_only_when_a_scan_or_a_publication_is_new(settings, service):  # noqa: F811
    """EXEC UD1183: a call wakes a service that sleeps. What is older than an hour at the start was handed over by the process before."""
    ago = lambda s: datetime.now(timezone.utc) - timedelta(seconds=s)  # noqa: E731
    store, at, held = Store(), [None], {}
    store.put('1D', 7, [pattern('AAAA', 'awaiting')])
    store.rows['1D']['finished_at'] = ago(7200)

    async def published():
        return at[0]
    calls = lambda: [(c['method'], c['path']) for c in service.calls if c['path'] == '/v1/patterns']  # noqa: E731

    async def go():
        client = ScreenerWorker(with_service(settings, service), url=service.url, key=KEY, key_header='x-screener-table-key', service='screener-table')
        new = lambda: pattern_table.PatternTable(client, store, published=published)  # noqa: E731
        try:
            async def look(table):
                service.answers['/v1/patterns'] = (200, {'patterns': dict(held)}, {})
                service.calls.clear()
                await table.once()
                return len(calls())
            table = new()
            assert await look(table) == 0, 'terminal-api was not read yet'
            at[0] = ago(7200).isoformat()
            assert await look(table) == 0, 'handed over by the process before'
            held['daily'] = f'{7:032x}:7'
            at[0] = ago(5).isoformat()
            assert [await look(table) for _ in range(3)] == [1, 0, 0], 'a new publication: told once, which wakes it'
            at[0] = None
            assert await look(table) == 0, 'terminal-api away: what was known stays'
            store.put('4h', 9, [pattern('AAAA', 'forming')])
            store.rows['4h']['finished_at'], held['4h'] = ago(60), f'{9:032x}:9'      # the other site handed it over meanwhile
            at[0] = ago(4000).isoformat()
            assert await look(new()) == 1, 'a scan may not have been handed over when this process started'
            table = new()
            service.answers['/v1/patterns'] = (503, {'error': {'code': 'X', 'message': 'no'}}, {})
            service.calls.clear()
            for _ in range(2):
                try:
                    await table.once()
                except WorkerUnavailable:
                    pass
            assert len(calls()) == 2, 'a service that did not answer is asked again'
        finally:
            await client.aclose()
    asyncio.run(go())


def test_the_lines_sent_are_those_pattern_scan_draws():
    ts = (Path(__file__).parents[1] / 'pattern_scan' / 'src' / 'model.ts').read_text()
    assert set(pattern_table.DRAWN) == set(re.findall(r"'(\w+)'", re.search(r'DRAWN_LINES[^=]*= new Set\(\[([^\]]*)\]', ts).group(1)))


def test_a_patterns_chart_is_its_lines_with_the_candles_of_the_same_scan(app, service):     # noqa: F811
    """UD957: the service's lines and, from memory, the candles Pattern Scan kept of that very result, for all the patterns a table
    shows in one answer; of another result none."""
    shape = {'from': '2026-12-01', 'broke': None, 'lines': [['upper', '2026-12-01', 110, '2026-12-20', 108]]}
    pack = {'t0': '2026-12-22', 'd': [1], 'k': 0, 'c': [100, 2], 'o': [0, 0], 'h': [1, 1], 'l': [-1, -1]}
    held = {'daily': 'a' * 32 + ':7', '1h': 'b' * 32 + ':9'}
    ps = ['daily,AAAA,bullish_flag,awaiting,110.5', 'daily,BBBB,double_top,confirmed,', '1h,AAAA,bullish_flag,awaiting,110.5', 'daily,CCCC,bullish_flag,awaiting,1']
    service.answers['/v1/patterns/shapes'] = (200, {'versions': held, 'shapes': [shape, shape, shape, None]}, {})
    kept = app.app.state.pattern_scan.candles
    kept.held[('1D', 'strict')] = (7, 'a' * 32, {'AAAA': zlib.compress(json.dumps(pack).encode())})
    ask = lambda xs=ps: app.get('/api/ai-screener/v1/patterns', params=[('p', x) for x in xs])  # noqa: E731
    r = ask()
    assert r.json() == [{'shape': shape, 'candles': pack}, {'shape': shape, 'candles': None}, {'shape': shape, 'candles': None}, None]
    assert r.headers['content-encoding'] == 'gzip' and r.headers['cache-control'] == 'private, no-store'
    assert unquote_plus(service.calls[-1]['path']) == '/v1/patterns/shapes?' + '&'.join(f'p={x}' for x in ps)
    kept.held[('1D', 'strict')] = (8, 'a' * 32, kept.held[('1D', 'strict')][2])
    assert ask().json()[0]['candles'] is None, 'candles of a newer scan are not put under the lines of this one'
    n = len(service.calls)
    for bad in ('1D,AAAA,bullish_flag,awaiting,1', 'daily,a b,bullish_flag,awaiting,1', 'daily,AAAA,X,awaiting,1', 'daily,AAAA,bullish_flag,failed,1', 'daily,AAAA,bullish_flag,awaiting,x', 'AAAA'):
        r = ask([ps[0], bad])
        assert r.status_code == 422 and r.json()['error']['field'] == 'p' and 'right: p=1h' in r.json()['error']['message'], bad
    assert ask([]).status_code == 422 and ask(ps * 16).status_code == 422 and len(service.calls) == n


def test_the_evening_scan_is_after_the_publishers_runs():
    """The user 2026-12-27: one more scheduled scan, so the patterns are of the evening's prices (19:00 and 19:30 WIB)."""
    assert pattern_scan.SCHEDULE_WIB == ('11:00', '15:00', '20:30')


# ---- the search history (UD938) ----
CHAT, OTHER = 'ais_' + 'a' * 32, 'ais_' + 'b' * 32
ASK = {'conds': [{'id': 'c1', 'i': 'I13', 'f': 'n1', 'op': 'lt', 'v': 30}], 'uni': {}}


def screen(n, *rows, **more):
    return (200, {'kind': 'screen', 'language': 'id', 'note': '', 'by': {'usd': .001}, 'ask': ASK, 'words': {'conds': [], **more},
                  'answer': {'match': n, 'rows': [{'t': t, 'adv': a, 'cells': {'c1': {'v': 1.5}}} for t, a in rows]}}, {})


def rows(store):
    return db(store, 'SELECT * FROM edge_bff.ai_screener_history ORDER BY history_id')


def test_a_question_answered_is_kept_and_shown_again_without_the_model(app, service, store):     # noqa: F811
    service.answers['/v1/ask'] = screen(4, ('AAAA', 5), ('BBBB', 50), ('CCCC', None), ('DDDD', 9))
    assert call(app, 'POST', '/ask', {**QUESTION, 'q': ' RSI di  bawah 30 ', 'chat': CHAT}, app.h).status_code == 200
    assert 'chat' not in service.calls[-1]['body'], 'the id is the history\'s, the service is not told'
    kept, = rows(store)
    turn, = kept['turns']
    assert {k: turn[k] for k in ('q', 'kind', 'language', 'ask', 'n', 'top')} == {
        'q': 'RSI di bawah 30', 'kind': 'screen', 'language': 'id', 'ask': ASK, 'n': 4, 'top': ['BBBB', 'DDDD', 'AAAA']}
    assert 'cells' not in json.dumps(kept['turns']) and 'usd' not in json.dumps(kept['turns']), 'no figure and no cost is kept'
    # what was left out of a question stays said when it is read again (ERRORS M1510)
    # a coin's answer (UD1045): what it is of is kept, never a figure; the chart works it out again
    coin = {'kind': 'days', 'stock': 'CRYPTO:BTC', 'coin': {'name': 'BTC'}, 'ask': {'conds': [], 'tf': '1h'}, 'read': {'conds': []}, 'figures': [{'id': 'c1'}]}
    assert [ai_screener_history.turn_of('x', {**coin, 'seek': s})['seek'] for s in ({'levels': 1}, {'now': 1}, {'big': 6, 'named': 1, 'x': 2}, {'big': 4, 'any': 1, 'from': '2026-11-03', 'to': '2026-11-03'})] == [{'levels': 1}, {'now': 1}, {'big': 6, 'named': 1}, {'big': 4, 'any': 1, 'from': '2026-11-03', 'to': '2026-11-03'}] and 'figures' not in ai_screener_history.turn_of('x', coin)
    assert ai_screener_history.turn_of('x', {'kind': 'screen', 'ask': ASK, 'need': {'n': 1}}) is None      # its page asks once more with what its chart has (UD1052)
    assert ai_screener_history.turn_of('x', {'kind': 'days', 'note': 'n' * 400, 'ask': ASK, 'stock': 'BBCA'})['note'] == 'n' * 300 and 'note' not in turn
    # the next question of the conversation; the stock the others are like is not one of those found
    service.answers['/v1/ask'] = screen(2, ('BBCA', 99), ('EEEE', 1), like={'t': 'BBCA'})
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'yang mirip BBCA', 'chat': CHAT}, app.h)
    service.answers['/v1/ask'] = (200, {'kind': 'stock', 'language': 'en', 'stock': 'WIIM', 'about': {}}, {})
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'WIIM?', 'chat': OTHER}, app.h)
    items = app.get(ai_screener.BASE + '/history').json()['items']
    assert [(i['id'], i['q'], i['more'], i['n'], i['top']) for i in items] == [
        (OTHER, 'WIIM?', '', None, ['WIIM']), (CHAT, 'RSI di bawah 30', 'yang mirip BBCA', 2, ['EEEE'])]
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'screen', 'ask': ASK}, {'kind': 'gone'}]}, {})
    again = app.get(f'{ai_screener.BASE}/history/{CHAT}').json()
    assert service.calls[-1]['path'] == '/v1/ask/again' and service.calls[-1]['body'] == {
        'turns': [{'kind': 'screen', 'ask': ASK}] * 2, 'charts': True}
    assert [(t['q'], t['n'], t['answer']['kind'], t['answer']['language']) for t in again['turns']] == [('RSI di bawah 30', 4, 'screen', 'id'), ('yang mirip BBCA', 2, 'gone', 'id')]


def test_the_last_conversation_beside_a_chart_is_found_by_its_ticker(app, service, store):        # noqa: F811
    """UD1057: the Terminal opens on the last chat of its ticker. The chart is the history's word alone: the service is not told of it."""
    service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
    on = {'t': 'INDY', 'tf': 'daily', 'shown': []}
    call(app, 'POST', '/ask', {**QUESTION, 'chat': CHAT, 'on': {**on, 'over': {'t': 'INDY', 'tf': '1h', 'from': '2026-12-01', 'to': '2026-12-17', 'x': 1}}}, app.h)
    assert service.calls[-1]['body']['on'] == on
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'lagi', 'chat': CHAT, 'on': {**on, 't': 'ADRO', 'over': {'t': 'CRYPTO:BTC', 'tf': '1h', 'from': 'x', 'to': '2026-12-17'}}}, app.h)
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'lain', 'chat': OTHER}, app.h)                    # the AI Screener's own page: beside no chart
    assert [[t.get('on') for t in r['turns']] for r in sorted(rows(store), key=lambda r: r['history_id'] != CHAT)] == [[{'t': 'INDY', 'tf': '1h', 'from': '2026-12-01', 'to': '2026-12-17'}, {'t': 'CRYPTO:BTC', 'tf': '1h'}], [None]]
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'screen', 'ask': ASK}] * 2}, {})
    last = lambda t: app.get(f'{ai_screener.BASE}/history/last', params={'on': t})                 # noqa: E731
    for t in ('INDY', 'CRYPTO:BTC'):                                                              # any question of it, the last one or not
        x = last(t).json()
        assert (x['id'], [y['q'] for y in x['turns']], x['turns'][0]['on']['tf']) == (CHAT, [QUESTION['q'], 'lagi'], '1h')
    assert service.calls[-1]['body']['turns'][0]['on']['tf'] == '1h'                               # its candles go with it: days of an hour are read on hours again
    assert last('ADRO').json() == {'id': None, 'earlier': 0, 'turns': []} and last('a b').status_code == 422
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'baru', 'chat': OTHER, 'on': {'over': {'t': 'INDY', 'tf': 'daily'}}}, app.h)
    assert 'on' not in service.calls[-1]['body'] and last('INDY').json()['id'] == OTHER           # the one asked in last
    db(store, "UPDATE edge_bff.ai_screener_history SET owner_key = 'someone' WHERE history_id = %s", OTHER)
    assert last('INDY').json()['id'] == CHAT                                                      # one's own alone
    app.delete(f'{ai_screener.BASE}/history/{CHAT}', headers=app.h)
    assert last('INDY').json()['id'] is None


def test_the_days_marked_on_a_chart_are_kept_by_their_names(app, service, store):                # noqa: F811
    """EXEC UD1164: ten marks and a period go with the question, the answer's days come back with their names, and the same are asked for again."""
    marks = [{'n': n, 'from': f'2026-12-{k + 1:02d}', 'to': f'2026-12-{k + 1:02d}'} for k, n in enumerate([*(f'S{k}' for k in range(1, 11)), 'B'])]
    over, on = ','.join(f"{m['n']}={m['from']}..{m['to']}" for m in marks), {'t': 'INDY', 'tf': 'daily', 'marks': marks}
    service.answers['/v1/ask'] = (200, {'kind': 'stock', 'language': 'id', 'note': '', 'stock': 'INDY', 'part': 'brokers', 'over': over, 'facts': {'brokers': {'marks': marks, 'buy': [{'c': 'NI', 'v': 958.4}]}}}, {})
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'siapa yang beli?', 'chat': CHAT, 'on': {**on, 'over': {'t': 'INDY', 'tf': 'daily'}}}, app.h)
    assert service.calls[-1]['body']['on'] == on
    kept, = rows(store)
    assert kept['turns'][0]['over'] == over and kept['turns'][0]['on'] == {'t': 'INDY', 'tf': 'daily'} and '958' not in json.dumps(kept['turns'])
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'stock', 'stock': 'INDY', 'part': 'brokers', 'over': over}]}, {})
    assert app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns'][0]['answer']['over'] == over and service.calls[-1]['body']['turns'][0]['over'] == over


def test_a_table_is_kept_by_what_was_asked_and_asked_again_whole(app, service, store):            # noqa: F811
    """UD989 phase 2: the request of a table and the stocks it names first, never its figures."""
    table = {'shape': 'time', 'figures': [{'i': 'fnet', 'f': 'n1', 'last': 5}], 'count': {'op': 'above', 'v': 0}}
    data = {'shape': 'time', 'rows': [{'t': t, 'name': t, 'v': [1.5], 'end': 1} for t in ('BBCA', 'BBRI', 'BMRI', 'BBNI')]}
    turn = ai_screener_history.turn_of('net asing bank per hari', {'kind': 'table', 'language': 'id', 'note': '', 'ask': ASK, 'table': table, 'data': data})
    assert turn == {'q': 'net asing bank per hari', 'kind': 'table', 'language': 'id', 'ask': ASK, 'table': table, 'top': ['BBCA', 'BBRI', 'BMRI']}
    top = lambda **x: ai_screener_history.named(x)
    assert top(shape='groups', rows=[{'name': 'Energy', 'first': [['MEDC', 1], ['PTBA', 2]]}]) == ['MEDC', 'PTBA'] and top(shape='groups', rows=[{'name': 'Energy'}]) == [] and top(shape='groups', rows=[]) == []
    assert top(shape='months', names=['ASII'], months=[]) == ['ASII'] and top(shape='unusual', stocks=[{'t': 'ADMF'}], rare=[]) == ['ADMF']
    service.answers['/v1/ask'] = (200, {'kind': 'table', 'language': 'id', 'note': '', 'ask': ASK, 'table': table, 'data': data}, {})
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'table', 'ask': ASK, 'table': table, 'data': data}]}, {})
    assert call(app, 'POST', '/ask', {**QUESTION, 'q': 'net asing bank', 'chat': CHAT}, app.h).status_code == 200
    kept, = rows(store)
    assert '1.5' not in json.dumps([{k: v for k, v in t.items() if k != 'at'} for t in kept['turns']]), 'no figure is kept'       # a time may read 41.518543
    got, = app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns']
    assert got['answer']['kind'] == 'table' and got['n'] is None
    assert service.calls[-1]['body'] == {'turns': [{'kind': 'table', 'ask': ASK, 'table': table}], 'charts': True}


def test_every_question_of_a_conversation_is_kept_and_stands_in_its_order(app, service, store):     # noqa: F811
    """ERRORS M1595: a question that found nothing, one asked back and one about a word were in no history; only answers with a request were."""
    used = {'ask': {'conds': [{'id': 'c1', 'br': ['AK']}]}, 'words': {'conds': [{'id': 'c1', 'text': 'RSI 14 below 30'}]}, 'how': [], 'not': []}
    told = [('cannot', {'missing': ['P/E'], 'note': 'x' * 400, 'next': {'id': ['RSI di bawah 30'], 'en': ['RSI di bawah 30']}}), ('stock', {'stock': 'BREN', 'part': 'brokers', 'over': '5', 'facts': {'brokers': {'buy': [{'c': 'NI', 'v': 958.4}]}}}),
            ('ask', {'question': 'Saham apa?', 'choices': [{'title': 'BBCA', 'detail': 'BCA'}]}), ('explain', {'items': [{'n': 'RSI', 'text': 'y' * 900}], 'plain': False, 'used': used}),
            ('test', {'ask': {**ASK, 'uni': {'only': ['BBCA']}}, 'test': {'least': 5}, 'found': {'signals': 8640}}), ('unread', {})]
    for kind, x in told:
        service.answers['/v1/ask'] = (200, {'kind': kind, 'language': 'id', **x}, {})
        assert call(app, 'POST', '/ask', {**QUESTION, 'q': f'q {kind}', 'chat': CHAT}, app.h).status_code == 200
    kept, = rows(store)
    assert '958.4' not in json.dumps(kept['turns']) and '8640' not in json.dumps(kept['turns']), 'no figure is kept'
    line, = app.get(ai_screener.BASE + '/history').json()['items']
    assert (line['q'], line['top'], line['n']) == ('q cannot', [], None)
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'stock', 'stock': 'BREN'}, {'kind': 'test'}]}, {})
    got = app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns']
    # the service works out those with a request; the others stand between them as they were said
    assert service.calls[-1]['body'] == {'turns': [{'kind': 'stock', 'stock': 'BREN', 'part': 'brokers', 'over': '5'}, {'kind': 'test', 'ask': {**ASK, 'uni': {'only': ['BBCA']}}, 'test': {'least': 5}}], 'charts': True}
    assert [(t['q'], t['answer']['kind']) for t in got] == [(f'q {kind}', kind) for kind, _ in told]
    cannot, _, back, word, _, unread = (t['answer'] for t in got)
    assert cannot == {'kind': 'cannot', 'missing': ['P/E'], 'note': 'x' * 300, 'next': {'id': ['RSI di bawah 30'], 'en': ['RSI di bawah 30']}, 'language': 'id'} and unread == {'kind': 'unread', 'language': 'id', 'note': ''}
    assert (back['question'], back['choices']) == ('Saham apa?', [{'title': 'BBCA', 'detail': 'BCA'}]) and len(word['items'][0]['text']) == 600 and word['used'] == used
    # a conversation of words alone asks the service nothing
    service.answers['/v1/ask'] = (200, {'kind': 'cannot', 'language': 'en', 'missing': [], 'note': ''}, {})
    call(app, 'POST', '/ask', {**QUESTION, 'chat': OTHER}, app.h)
    n = len(service.calls)
    assert [t['answer']['kind'] for t in app.get(f'{ai_screener.BASE}/history/{OTHER}').json()['turns']] == ['cannot'] and len(service.calls) == n


def test_an_answer_of_the_calculator_is_kept_by_its_parts_and_worked_out_again(app, service, store):     # noqa: F811
    """EXEC UD1087: the parts of the question alone, never a figure; opened again the service works it out, and a part changed goes to the service as it came."""
    parts = {'of': ['IHSG', 'BBTN'], 'fig': {'own': 'change'}, 'tell': 'length', 'per': 'period', 'which': None}
    service.answers['/v1/ask'] = (200, {'kind': 'measure', 'language': 'id', 'note': '', 'ask': ASK, 'measure': parts, 'names': [{'t': 'BBTN', 'm': {'all': 958.4}}], 'says': {'id': '<b>8 hari</b>', 'en': ''}}, {})
    assert call(app, 'POST', '/ask', {**QUESTION, 'chat': CHAT}, app.h).status_code == 200
    kept, = rows(store)
    assert '958.4' not in json.dumps(kept['turns']) and '8 hari' not in json.dumps(kept['turns']) and app.get(ai_screener.BASE + '/history').json()['items'][0]['top'] == ['BBTN']
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'measure', 'measure': parts}]}, {})
    got, = app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns']
    assert service.calls[-1]['body']['turns'] == [{'kind': 'measure', 'ask': ASK, 'measure': parts}] and got['answer']['kind'] == 'measure' and got['answer']['language'] == 'id'
    service.answers['/v1/ask/screen'] = (200, {'kind': 'measure'}, {})
    assert call(app, 'POST', '/screen', {'ask': ASK, 'measure': parts}, app.h).json() == {'kind': 'measure'} and service.calls[-1]['body'] == {'ask': ASK, 'measure': parts}


def test_an_answer_changed_by_hand_is_kept_as_it_stands_with_its_first_version(app, service, store):          # noqa: F811
    """EXEC UD1174, gap 6: a chip changed without the model. Opened again it is the version that stands, with what was changed and the first one for Reset; put back by hand, nothing of it is left. Other answers of the conversation stay."""
    service.answers['/v1/ask'] = screen(4, ('AAAA', 5))
    for q in ('satu', 'dua'):
        call(app, 'POST', '/ask', {**QUESTION, 'q': q, 'chat': CHAT}, app.h)
    first, now = {'ask': ASK}, {**ASK, 'conds': [{**ASK['conds'][0], 'v': 50}]}
    change, at = {'k': 'cond', 'v': 'c1', 'set': 'v', 'to': 50}, {'chat': CHAT, 'of': 'satu', 'later': ['dua']}
    status, body, more = screen(9, ('BBBB', 7))
    service.answers['/v1/ask/change'] = (status, {**body, 'ask': now, 'hand': [{'of': 'RSI', 't': 'below 30 → 50'}]}, more)
    done = call(app, 'POST', '/change', {**first, 'first': first, 'change': change, 'at': at}, app.h)
    assert done.status_code == 200 and done.json()['hand'][0]['of'] == 'RSI' and service.calls[-1]['body'] == {**first, 'first': first, 'change': change}, 'where it stands is the history\'s, the service is not told'
    one, two = rows(store)[0]['turns']
    assert (one['q'], one['ask'], one['n'], one['top'], one['hand'], one['under'], one['first']['ask'], one['first']['n']) == ('satu', now, 9, ['BBBB'], [{'of': 'RSI', 't': 'below 30 → 50'}], 1, ASK, 4)
    assert two['ask'] == ASK and 'hand' not in two
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'screen', 'ask': now}, {'kind': 'screen', 'ask': ASK}]}, {})
    a, b = (t['answer'] for t in app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns'])
    assert service.calls[-1]['body']['turns'][0]['ask'] == now and (a['hand'][0]['t'], a['first']['ask'], a['under']) == ('below 30 → 50', ASK, 1) and 'hand' not in b
    # changed once more: the first version stays the first; put back, it is as it was
    service.answers['/v1/ask/change'] = (status, {**body, 'ask': {**ASK, 'conds': []}, 'hand': [{'t': 'RSI below 30 taken off'}]}, more)
    call(app, 'POST', '/change', {'ask': now, 'first': first, 'change': change, 'at': at}, app.h)
    assert rows(store)[0]['turns'][0]['first']['ask'] == ASK
    service.answers['/v1/ask/change'] = (status, {**body, 'ask': ASK, 'hand': []}, more)
    call(app, 'POST', '/change', {**first, 'first': first, 'at': at}, app.h)
    one = rows(store)[0]['turns'][0]
    assert (one['ask'], one['n'], one['top']) == (ASK, 4, ['AAAA']) and not {'hand', 'first', 'under'} & set(one)
    # a conversation that is not there, one of another owner or one that went on in another tab is left alone, and the answer comes all the same
    before = rows(store)
    for where in ({**at, 'chat': OTHER}, {**at, 'later': []}, {**at, 'of': 'x'}, {'chat': CHAT}, {**at, 'chat': '../x'}, 'x'):
        service.answers['/v1/ask/change'] = (status, {**body, 'ask': now, 'hand': [{'t': 'x'}]}, more)
        assert call(app, 'POST', '/change', {**first, 'first': first, 'change': change, 'at': where}, app.h).status_code == 200
    assert rows(store) == before
    service.answers['/v1/ask/parts'] = (200, {'title': 'RSI', 'rows': []}, {})
    assert call(app, 'POST', '/parts', {'ask': ASK, 'part': {'k': 'cond', 'v': 'c1'}}, app.h).json()['title'] == 'RSI'
    assert call(app, 'POST', '/change', first).status_code in (401, 403), 'a write needs the token of the page'


def test_what_is_no_answer_and_what_has_no_conversation_is_not_kept(app, service, store):         # noqa: F811
    service.answers['/v1/ask'] = (429, {'error': {'code': 'RATE_LIMITED', 'message': 'Later.'}}, {})
    call(app, 'POST', '/ask', {**QUESTION, 'chat': CHAT}, app.h)
    service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
    for chat in (None, 5, 'x', 'ais_' + 'A' * 32, CHAT + '\n'):                                  # no id of a conversation: answered, not kept
        assert call(app, 'POST', '/ask', {**QUESTION, 'chat': chat}, app.h).status_code == 200
    assert rows(store) == []


def test_which_answer_one_went_on_from_and_its_other_reading_come_back_with_the_conversation(app, service, store):  # noqa: F811
    """EXEC UD1163: kept with the answer; a conversation longer than is shown again has its first answers left out, so the numbers would name others."""
    link = {'t': 'Only the new one', 'id': 'Hanya yang baru', 'en': 'Only the new one'}
    status, one, head = screen(1, ('AAAA', 5))
    service.answers['/v1/ask'] = (status, {**one, 'above': 1, 'other': {**link, 'x': 'y'}}, head)
    service.answers['/v1/ask/again'] = (200, {'answers': [one] * ai_screener_history.SHOWN}, {})
    H = f'{ai_screener.BASE}/history/{CHAT}'
    for k in range(ai_screener_history.SHOWN):
        call(app, 'POST', '/ask', {**QUESTION, 'q': f'tanya {k}', 'chat': CHAT}, app.h)
    back = app.get(H).json()
    assert back['earlier'] == 0 and [(x['answer']['above'], x['answer']['other']) for x in back['turns']] == [(1, link)] * ai_screener_history.SHOWN
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'satu lagi', 'chat': CHAT}, app.h)
    back = app.get(H).json()
    assert back['earlier'] == 1 and not any('above' in x['answer'] or 'other' in x['answer'] for x in back['turns'])
    for bad in (None, True, -1, 1.5, '1', 10_000):
        assert 'above' not in ai_screener_history.turn_of('x', {'kind': 'screen', 'ask': ASK, 'above': bad, 'other': link}), bad


def test_a_history_is_its_owners_alone_and_what_is_removed_can_be_put_back(app, service, store):  # noqa: F811
    service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
    for chat in (CHAT, OTHER):
        call(app, 'POST', '/ask', {**QUESTION, 'chat': chat}, app.h)
    db(store, "UPDATE edge_bff.ai_screener_history SET owner_key = 'someone' WHERE history_id = %s", OTHER)
    H = ai_screener.BASE + '/history'
    assert [i['id'] for i in app.get(H).json()['items']] == [CHAT]
    assert app.get(f'{H}/{OTHER}').status_code == 404 and app.delete(f'{H}/{OTHER}', headers=app.h).status_code == 404
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'lain', 'chat': OTHER}, app.h)                    # another's conversation is not written into
    assert [len(r['turns']) for r in rows(store)] == [1, 1]
    assert app.delete(f'{H}/{CHAT}', headers=ORIGIN).status_code == 403                          # CSRF
    assert app.delete(f'{H}/{CHAT}', headers=app.h).json() == {'removed': [CHAT]} and app.get(H).json()['items'] == []
    assert app.get(f'{H}/{CHAT}').status_code == 404
    assert app.post(H + '/restore', headers=app.h, json={'ids': [CHAT, OTHER]}).json() == {'restored': 1}
    assert app.delete(H, headers=app.h).json() == {'removed': [CHAT]}                             # all of one's own, nobody else's
    for bad in ({}, {'ids': 'x'}, {'ids': ['x']}, {'ids': [1]}, []):
        assert app.post(H + '/restore', headers=app.h, json=bad).status_code == 422, bad
    assert [r['removed_at'] is None for r in rows(store)] == [False, True]


def test_a_conversation_goes_back_to_an_answer_or_branches_from_it(app, service, store):        # noqa: F811
    """EXEC UD1150 (the user 2027-01-01: "Pasang & bangun mockup"): a rewind takes the questions after an answer away and Undo brings them back; a branch is a conversation of its own, and the one it is from stays whole."""
    service.answers['/v1/ask'], service.answers['/v1/ask/again'] = screen(1, ('AAAA', 5)), (200, {'answers': [{'kind': 'screen', 'ask': ASK}] * 3}, {})
    for q in ('satu', 'dua  kata', 'tiga'):
        call(app, 'POST', '/ask', {**QUESTION, 'q': q, 'chat': CHAT}, app.h)
    H, kept = ai_screener.BASE + '/history', lambda i=CHAT: [t['q'] for t in next(r for r in rows(store) if r['history_id'] == i)['turns']]
    cut = lambda how, body, i=CHAT: app.post(f'{H}/{i}/{how}', headers=app.h, json=body)           # noqa: E731
    undo = cut('rewind', {'of': 'satu', 'later': ['dua  kata', 'tiga']}).json()['undo']
    assert kept() == ['satu'] and [i['id'] for i in app.get(H).json()['items']] == [CHAT], 'what was taken away is in no list'
    assert cut('rewind', {'undo': undo}).json() == {} and kept() == ['satu', 'dua kata', 'tiga'] and len(rows(store)) == 1
    assert cut('rewind', {'undo': undo}).status_code == 409, 'once'
    # a question asked since: what was taken away does not come over it
    undo = cut('rewind', {'of': 'dua  kata', 'later': ['tiga']}).json()['undo']
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'empat', 'chat': CHAT}, app.h)
    assert cut('rewind', {'undo': undo}).status_code == 409 and kept() == ['satu', 'dua kata', 'empat']
    # another tab asked on: nothing is cut at the wrong place
    for how in ('rewind', 'branch'):
        for body in ({'of': 'dua kata', 'later': ['tiga']}, {'of': 'satu', 'later': ['empat']}, {'of': 'dua kata', 'later': []}):
            assert (cut(how, body).status_code, cut(how, body).json()['error']['code']) == (409, 'CHANGED'), body
        for bad in ({}, {'later': []}, {'of': 'x', 'later': 'x'}, {'of': 'x', 'later': [1]}, {'of': 'x', 'later': ['x'] * 42}, {'of': 'x', 'later': [], 'lost': 'x'}, []):
            assert cut(how, bad).status_code == 422, bad
        assert app.post(f'{H}/{CHAT}/{how}', headers=ORIGIN, json={'of': 'dua kata', 'later': ['empat']}).status_code == 403                 # CSRF
    assert cut('rewind', {'of': 'empat', 'later': []}).json() == {'undo': None} and kept() == ['satu', 'dua kata', 'empat'], 'nothing had to go'
    for i in (OTHER, 'x'):
        assert cut('branch', {'of': 'satu', 'later': []}, i).status_code == 404 and cut('rewind', {'of': 'satu', 'later': ['dua']}, i).json() == {'undo': None}, 'the history holds none of it: the page alone goes back'
    # a branch: called by its parent until something is asked in it, then by its own first question; opened again it says where it left
    new = cut('branch', {'of': 'dua kata', 'later': ['empat']}).json()
    assert new['from'] == 'satu' and kept(new['id']) == ['satu', 'dua kata'] and kept() == ['satu', 'dua kata', 'empat']
    line = lambda i: next(x for x in app.get(H).json()['items'] if x['id'] == i)                    # noqa: E731
    assert (line(new['id'])['of'], line(new['id'])['bare'], line(new['id'])['q']) == (CHAT, True, 'satu') and 'of' not in line(CHAT)
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'cabang', 'chat': new['id']}, app.h)
    assert (line(new['id'])['bare'], line(new['id'])['q'], line(new['id'])['more']) == (False, 'cabang', 'satu dua kata')
    assert [t.get('branch') for t in app.get(f"{H}/{new['id']}").json()['turns']] == [None, 'satu', None]
    far = cut('branch', {'of': 'cabang', 'later': []}, new['id']).json()
    assert far['from'] == 'cabang' and line(far['id'])['of'] == new['id'] and [t.get('branch') for t in app.get(f"{H}/{far['id']}").json()['turns']] == [None, None, 'cabang']
    db(store, "UPDATE edge_bff.ai_screener_history SET owner_key = 'someone' WHERE history_id = %s", new['id'])
    whole = kept(new['id'])
    assert cut('branch', {'of': 'cabang', 'later': []}, new['id']).status_code == 404 and cut('rewind', {'of': 'satu', 'later': ['dua kata', 'cabang']}, new['id']).json() == {'undo': None} and kept(new['id']) == whole, "another owner's"


def test_a_rewind_knows_what_the_page_has_no_answer_of_and_what_the_history_no_longer_holds(app, service, store):        # noqa: F811
    """ERRORS M2012: a question that was stopped is written down all the same and goes with the others; of a long conversation the history holds the last 40, and of one deleted and asked on in what came after it."""
    service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
    say = lambda *qs, chat=CHAT: [call(app, 'POST', '/ask', {**QUESTION, 'q': q, 'chat': chat}, app.h) for q in qs]           # noqa: E731
    H, kept = ai_screener.BASE + '/history', lambda i=CHAT: next(([t['q'] for t in r['turns']] for r in rows(store) if r['history_id'] == i and not r['removed_at']), None)
    cut = lambda how, of, later, lost=(), i=CHAT: app.post(f'{H}/{i}/{how}', headers=app.h, json={'of': of, 'later': list(later), 'lost': list(lost)})           # noqa: E731
    undo = lambda k: app.post(f'{H}/{CHAT}/rewind', headers=app.h, json={'undo': k}).status_code    # noqa: E731
    say('satu', 'dua', 'tiga')
    for of, later, lost, left in (('satu', ['dua'], ['tiga'], ['satu']), ('satu', ['tiga'], ['dua'], ['satu']), ('satu', [], ['dua', 'tiga', 'never sent'], ['satu']), ('dua', ['tiga'], ['satu'], ['satu', 'dua'])):
        new, back = cut('branch', of, later, lost).json()['id'], cut('rewind', of, later, lost).json()['undo']
        assert kept(new) == left and kept() == left and undo(back) == 200 and kept() == ['satu', 'dua', 'tiga'], (of, later, lost)
    assert cut('rewind', 'satu', ['dua']).status_code == 409, 'not said to be lost: another tab asked it'
    # the same words once more, stopped: the one that was answered stays
    say('tiga')
    assert cut('rewind', 'tiga', [], ['tiga']).json()['undo'] and kept() == ['satu', 'dua', 'tiga'] and cut('rewind', 'tiga', [], ['tiga']).json() == {'undo': None}
    # nothing of it is left in the history: the page goes back, Undo brings it again, and no branch can start there
    for later in (['x', 'satu', 'dua', 'tiga'], ['x'] * 38 + ['satu', 'dua', 'tiga']):
        r = cut('branch', 'nol', later)
        assert (r.status_code, r.json()['error']['code']) == (409, 'NOT_KEPT') and 'last 40 questions' in r.json()['error']['message']
        back = cut('rewind', 'nol', later).json()['undo']
        assert back == CHAT and kept() is None and CHAT not in [i['id'] for i in app.get(H).json()['items']] and undo(back) == 200 and kept() == ['satu', 'dua', 'tiga'] and undo(back) == 409
    back = cut('rewind', 'nol', ['satu', 'dua', 'tiga']).json()['undo']
    say('baru')
    assert kept() == ['baru'] and undo(back) == 409 and kept() == ['baru'], 'asked on in since'


def test_undo_waits_for_a_question_another_tab_is_writing_down(app, service, store):            # noqa: F811
    """ERRORS M2012: it looked at the conversation and wrote over it in two steps."""
    service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
    for q in ('satu', 'dua'):
        call(app, 'POST', '/ask', {**QUESTION, 'q': q, 'chat': CHAT}, app.h)
    H = f'{ai_screener.BASE}/history/{CHAT}/rewind'
    back, got = app.post(H, headers=app.h, json={'of': 'satu', 'later': ['dua']}).json()['undo'], []
    with store.connect() as c:
        c.execute("UPDATE edge_bff.ai_screener_history SET turns = turns || %s WHERE history_id = %s", (Jsonb([{'q': 'tiga', 'kind': 'screen', 'language': 'id'}]), CHAT))
        t = threading.Thread(target=lambda: got.append(app.post(H, headers=app.h, json={'undo': back}).status_code))
        t.start()
        t.join(.6)
        assert not got, 'it waits'
    t.join(5)
    assert got == [409] and [t['q'] for t in next(r for r in rows(store) if r['history_id'] == CHAT)['turns']] == ['satu', 'tiga']


def test_what_a_figure_says_of_a_stock_is_worked_out_again(app, service, store):                 # noqa: F811
    """EXEC UD1159: the history keeps the request of "untuk ARTO apa artinya" and no figure of it; opened again the service works it out."""
    of, own = {'c': {'i': 'FL23', 'f': 'n1', 'p': {'who': 0}}, 't': 'ARTO'}, {'t': 'ARTO', 'says': {'id': 'x 22,4%', 'en': 'x'}, 'u': '%', 'lo': {'v': 4.02, 'at': '2026-11-24'}}
    service.answers['/v1/ask'] = (200, {'kind': 'explain', 'language': 'id', 'items': [{'n': 'Built-up', 'text': 'Umum.'}], 'plain': False, 'own': {**own, 'of': of}}, {})
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'untuk ARTO apa artinya', 'chat': CHAT}, app.h)
    kept = rows(store)[0]['turns'][0]
    assert kept['own'] == of and '4.02' not in json.dumps(kept) and '22,4' not in json.dumps(kept)
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'explain', 'own': own}]}, {})
    got = app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns'][0]['answer']
    assert got['own'] == own and got['items'][0]['text'] == 'Umum.' and service.calls[-1]['body']['turns'] == [{'kind': 'explain', 'own': of}]
    service.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'gone'}]}, {})                              # its figure is no longer there: the words alone
    assert 'own' not in app.get(f'{ai_screener.BASE}/history/{CHAT}').json()['turns'][0]['answer']


def test_what_is_past_its_time_goes(app, service, store):                                        # noqa: F811
    service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
    ids = ['ais_' + f'{k:032x}' for k in range(4)]
    for chat in ids[:3]:
        call(app, 'POST', '/ask', {**QUESTION, 'chat': chat}, app.h)
    db(store, "UPDATE edge_bff.ai_screener_history SET asked_at = now() - interval '91 days' WHERE history_id = %s", ids[0])
    db(store, "UPDATE edge_bff.ai_screener_history SET removed_at = now() - interval '61 minutes' WHERE history_id = %s", ids[1])
    assert [i['id'] for i in app.get(ai_screener.BASE + '/history').json()['items']] == [ids[2]], 'not listed even before it is deleted'
    assert app.post(ai_screener.BASE + '/history/restore', headers=app.h, json={'ids': [ids[1]]}).json() == {'restored': 0}
    call(app, 'POST', '/ask', {**QUESTION, 'chat': ids[3]}, app.h)
    assert [r['history_id'] for r in rows(store)] == ids[2:]
    # a long conversation keeps its newest questions
    db(store, "UPDATE edge_bff.ai_screener_history SET turns = %s WHERE history_id = %s", Jsonb([rows(store)[-1]['turns'][0]] * 40), ids[3])
    call(app, 'POST', '/ask', {**QUESTION, 'q': 'terakhir', 'chat': ids[3]}, app.h)
    last = [r for r in rows(store) if r['history_id'] == ids[3]][0]['turns']
    assert len(last) == 40 and last[-1]['q'] == 'terakhir'


def test_an_answer_never_waits_for_its_history(app, service, store):                             # noqa: F811
    db(store, 'ALTER TABLE edge_bff.ai_screener_history RENAME TO ai_screener_history_away')
    try:
        service.answers['/v1/ask'] = screen(1, ('AAAA', 5))
        assert call(app, 'POST', '/ask', {**QUESTION, 'chat': CHAT}, app.h).json()['kind'] == 'screen'
        assert app.get(ai_screener.BASE + '/history').json() == {'items': []}                    # the migration not applied yet: an empty history
    finally:
        db(store, 'ALTER TABLE edge_bff.ai_screener_history_away RENAME TO ai_screener_history')
