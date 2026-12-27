"""EXEC-SCREENER-SIMPLE stage 3: the new Screener in edge-bff (app/screener2.py) against a fake screener-table service that is a real local HTTP
server speaking its routes (apps/screener-table/CONTRACT.md). It checks: the tab's access (lab: the live site 404, a plan without the tab 403, the
beta's admin through), CSRF on every POST, what reaches the service (its key, the owner's tag and never the owner, the question as sent), the
service's answers byte for byte, its refusals relayed with their place and words, a service that is loading, gone, or not configured, the
configuration's own checks, and the migration. The answers are small test documents, not market data."""
import dataclasses
import gzip
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading

import pytest
from fastapi.testclient import TestClient

from app import screener2
from app.main import create_app
from app.screener import owner_tag
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in

KEY = 't' * 40
ASK = {'logic': 'all', 'need': 1, 'conds': [{'id': 'a', 'i': 'I02', 'f': 'n1', 'op': 'gt', 'v': 0, 'n': 1, 'p': {'period': 6}, 'tf': '15m'}], 'uni': {}}
ROUTES = (('GET', '/catalog', None), ('GET', '/meta?liquid=1', None), ('GET', '/find?q=bank+central', None), ('POST', '/screen', ASK),
          ('POST', '/counts', [ASK, ASK]), ('POST', '/why', {'ticker': 'AAAA', 'ask': ASK}))


class FakeService:
    def __init__(self):
        self.calls, self.answers = [], {}
        fake = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, *args):
                pass

            def one(self, method):
                n = int(self.headers.get('content-length') or 0)
                fake.calls.append({'method': method, 'path': self.path, 'body': json.loads(self.rfile.read(n)) if n else None,
                                   'headers': {k.lower(): v for k, v in self.headers.items()}})
                status, body, head = fake.answers.get(self.path.split('?')[0], (200, {'said': self.path, 'pad': 'x' * 3000}, {}))
                if self.headers.get('x-screener-table-key') != KEY:
                    status, body, head = 401, {'error': {'code': 'KEY_REJECTED', 'message': 'no'}}, {}
                data = json.dumps(body).encode()
                if status == 200 and 'gzip' in self.headers.get('accept-encoding', ''):
                    data, head = gzip.compress(data), {**head, 'Content-Encoding': 'gzip'}
                self.send_response(status)
                for k, v in {'Content-Type': 'application/json', 'Content-Length': str(len(data)), **head}.items():
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                self.one('GET')

            def do_POST(self):
                self.one('POST')

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture
def service():
    fake = FakeService()
    yield fake
    fake.close()


def with_service(settings, service):
    return dataclasses.replace(settings, screener_table_url=service.url, screener_table_key=KEY)


@pytest.fixture
def app(settings, store, service):
    with TestClient(create_app(with_service(settings, service), store, FakeOrc())) as c:
        c.h = login(c)
        yield c


def call(c, method, path, body=None, headers=None):
    url = screener2.BASE + path
    return c.post(url, headers=headers, json=body) if method == 'POST' else c.get(url, headers=headers)


def test_every_question_reaches_the_service_as_it_was_asked_and_its_answer_comes_back_whole(app, service):
    for method, path, body in ROUTES:
        r = call(app, method, path, body, app.h if method == 'POST' else None)
        sent = service.calls[-1]
        assert r.status_code == 200 and r.json()['said'] == sent['path'] == '/v1' + path, (path, r.text)
        assert (sent['method'], sent['body']) == (method, body)
        assert r.headers['cache-control'] == 'no-store' and r.headers['content-encoding'] == 'gzip', path
        # the service learns a tag of the owner, never the owner
        assert sent['headers']['x-screener-owner'] == owner_tag(KEY, 'local-test-owner') and 'local-test-owner' not in json.dumps(sent['headers'])
    plain = call(app, 'GET', '/catalog', headers={'accept-encoding': 'identity'})
    assert plain.json()['said'] == '/v1/catalog' and 'content-encoding' not in plain.headers
    assert call(app, 'GET', '/meta?liquid=nonsense').json()['said'] == '/v1/meta?liquid=0'
    # the Radar's result day goes with it only as a number of days back; anything else is the newest
    assert call(app, 'GET', '/meta?liquid=1&radar_day=3').json()['said'] == '/v1/meta?liquid=1&radar_day=3'
    for x in ('0', '-1', '100', '1.5', '2;x', ''):
        assert call(app, 'GET', f'/meta?liquid=0&radar_day={x}').json()['said'] == '/v1/meta?liquid=0'
    call(app, 'GET', '/find?q=' + 'b' * 500)
    assert len(service.calls[-1]['path']) == len('/v1/find?q=') + screener2.QUERY_MAX


def test_a_post_needs_the_write_token_and_a_body_that_is_json(app, service):
    before = len(service.calls)
    for method, path, body in ROUTES:
        if method == 'POST':
            assert call(app, method, path, body, {'origin': ORIGIN['Origin']} if 'Origin' in ORIGIN else ORIGIN).status_code == 403, path
    r = app.post(screener2.BASE + '/screen', headers={**app.h, 'content-type': 'application/json'}, content=b'{"conds": NaN}')
    assert r.status_code == 422 and r.json()['error']['code'] == 'INVALID_INPUT' and 'Send a screen' in r.json()['error']['message']
    assert len(service.calls) == before


def test_the_services_refusals_name_the_place_and_the_way_out(app, service):
    said = {'code': 'INVALID_SCREEN', 'field': 'conds[0].tf', 'message': 'Net Flow is read on the day\'s candles only. Send tf "daily" or leave it out.'}
    for status, code in ((400, 'INVALID_SCREEN'), (404, 'NOT_FOUND'), (409, 'CATALOG_CHANGED'), (413, 'REQUEST_TOO_LARGE')):
        service.answers['/v1/screen'] = (status, {'error': {**said, 'code': code}}, {})
        r = call(app, 'POST', '/screen', ASK, app.h)
        assert r.status_code == status and r.json()['error'] == {**said, 'code': code}, r.text
    # too many questions: the wait the service names is the answer's too
    service.answers['/v1/screen'] = (429, {'error': {'code': 'RATE_LIMITED', 'message': 'Try again in 7 seconds.', 'retry_after_seconds': 7}}, {'Retry-After': '7'})
    r = call(app, 'POST', '/screen', ASK, app.h)
    assert r.status_code == 429 and r.headers['retry-after'] == '7' and r.json()['error'] == {'code': 'RATE_LIMITED', 'message': 'Try again in 7 seconds.'}
    # why it has no figures is the service's to say: calculating, or not able to read the data
    service.answers['/v1/screen'] = (503, {'error': {'code': 'SCREENER_NOT_READY', 'message': 'The data could not be read. It tries again by itself.'}}, {'Retry-After': '30'})
    r = call(app, 'POST', '/screen', ASK, app.h)
    assert r.status_code == 503 and r.json()['error']['code'] == 'SCREENER_NOT_READY' and r.headers['retry-after'] == '30' and 'could not be read' in r.json()['error']['message']
    # anything else is not said to the person in the service's words
    for status, body in ((500, {'error': {'code': 'INTERNAL', 'message': 'secret place'}}), (400, {'odd': 'secret place'}), (409, {'error': {'code': 'X', 'message': 'secret place'}})):
        service.answers['/v1/screen'] = (status, body, {})
        r = call(app, 'POST', '/screen', ASK, app.h)
        assert r.status_code == 503 and r.json()['error']['code'] == 'SCREENER_UNAVAILABLE' and 'secret' not in r.text, (status, r.text)


def test_without_the_service_the_page_is_told(settings, store, service):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        login(c)
        r = call(c, 'GET', '/catalog')
        assert r.status_code == 503 and r.json()['error']['code'] == 'SCREENER_DISABLED'
    service.close()
    with TestClient(create_app(with_service(settings, service), store, FakeOrc())) as c:
        login(c)
        c.app.state.screener2.service.client = __import__('httpx').AsyncClient(base_url=service.url)      # no waking: nothing listens there
        r = call(c, 'GET', '/catalog')
        assert r.status_code == 503 and r.json()['error']['code'] == 'SCREENER_UNAVAILABLE' and 'Try again' in r.json()['error']['message']


def test_the_tab_is_lab_and_held_by_no_plan(settings, store, service):
    """The live site has no such route, the admin included; on the beta a plan without the tab is refused, a visitor signs in first."""
    with TestClient(create_app(with_service(live_of(settings), service), store, FakeOrc())) as c:
        make_user(store, 'adm2', 'adm-password', role='admin')
        h = sign_in(c, 'adm2', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for method, path, body in ROUTES:
            assert call(c, method, path, body, h).status_code == 404, path
        assert c.get('/screener2-app/').status_code == 404 and c.get('/screener2').status_code == 404
    beta = dataclasses.replace(with_service(settings, service), multiuser=True, code_secret='c' * 40, mfa_key='m' * 40)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        for method, path, body in ROUTES:
            assert call(c, method, path, body, ORIGIN).status_code in (401, 403), path
        u = make_user(store, 'payer2', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer2', 'payer-password')
        for method, path, body in ROUTES:
            assert call(c, method, path, body, h).status_code in (403, 404), path
    assert service.calls == []


def test_the_configuration_is_whole_and_private(settings):
    url = 'http://screener-table.railway.internal:8080'
    for bad, words in (({'screener_table_url': url}, 'together'), ({'screener_table_url': url, 'screener_table_key': 'short'}, '32 characters'),
                       ({'screener_table_url': 'https://screener.example.com', 'screener_table_key': KEY, 'environment': 'dev',
                         'orc_url': 'http://market-ai-orc.railway.internal:8080', 'origin': 'https://edge.example', 'secure_cookie': True,
                         'database_url': 'postgresql://edge_bff_login@db.invalid/edge'}, 'private screener-table')):
        with pytest.raises(ValueError, match=words):
            dataclasses.replace(settings, **bad).validate()
