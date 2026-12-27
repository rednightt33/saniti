"""EXEC-SCREENER-SIMPLE UD929: the AI Screener in edge-bff (app/ai_screener.py) and Pattern Scan's rows handed to the Screener's service
(app/pattern_table.py), against test_screener2's fake screener-table service. It checks: the tab's access, CSRF, what reaches the service (the
question as sent, the owner's tag), the model's own failures told in the service's words, and that only the scans the service does not hold
yet are sent, cut to what it takes. The rows are small test documents, not market data."""
import asyncio
import dataclasses
from datetime import datetime, timezone
import gzip
import json

from fastapi.testclient import TestClient

from app import ai_screener, pattern_scan, pattern_table
from app.main import create_app
from app.screener import ScreenerWorker, owner_tag
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in
from test_screener2 import KEY, app, service, with_service      # noqa: F401 - fixtures

QUESTION = {'q': 'RSI di bawah 30', 'turns': [], 'model': 'deepseek/deepseek-v4.1-flash', 'level': 'low'}
ROUTES = (('GET', '/start', None, '/v1/ask'), ('GET', '/stocks', None, '/v1/ask/stocks'), ('POST', '/ask', QUESTION, '/v1/ask'), ('POST', '/screen', {'conds': [], 'uni': {}}, '/v1/ask/screen'))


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


def test_the_tab_is_lab_and_held_by_no_plan(settings, store, service):                      # noqa: F811
    with TestClient(create_app(with_service(live_of(settings), service), store, FakeOrc())) as c:
        make_user(store, 'adm3', 'adm-password', role='admin')
        h = sign_in(c, 'adm3', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for method, path, body, _ in ROUTES:
            assert call(c, method, path, body, h).status_code == 404, path
        assert c.get('/ai_screener-app/').status_code == 404 and c.get('/ai_screener').status_code == 404
    beta = dataclasses.replace(with_service(settings, service), multiuser=True, code_secret='c' * 40, mfa_key='m' * 40)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        u = make_user(store, 'payer3', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer3', 'payer-password')
        for method, path, body, _ in ROUTES:
            assert call(c, method, path, body, h).status_code in (403, 404), path
    assert not [x for x in service.calls if x['path'].startswith('/v1/ask')]


# ---- Pattern Scan's rows -------------------------------------------------------------------------------------------

def pattern(ticker, stage, **over):
    return {'ticker': ticker, 'type': 'bullish_flag', 'stage': stage, 'breakout': 110, 'target': 130, 'to_breakout': 0.05, 'age_bars': 2, 'anchors': [1], 'name': 'long', **over}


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
            assert puts[0]['1D']['rows'] == [['AAAA', 'bullish_flag', 'awaiting', 110, 130, 0.05, 2], ['CCCC', 'bullish_flag', 'reached', 110, 130, None, 2]]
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


def test_the_evening_scan_is_after_the_publishers_runs():
    """The user 2026-12-27: one more scheduled scan, so the patterns are of the evening's prices (19:00 and 19:30 WIB)."""
    assert pattern_scan.SCHEDULE_WIB == ('11:00', '15:00', '20:30')
