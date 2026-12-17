"""EXEC-CHART-PATTERNS F3: Pattern Scan's routes in edge-bff (app/pattern_scan.py; verification/pattern_scan/CONTRACT.md
section 3) against a fake screener-worker that is a real local HTTP server speaking the worker's pattern routes
(apps/screener-worker/src/patterns.ts): the session, the tab's access (lab: the live site 404, a plan without the tab
403, the beta's admin through), CSRF on the scan, the body, key, ticker and timeframe checks by field, the owner tag, the
worker's answers relayed at their status (202 while a scan runs, 200 with its gzip bytes and ETag), and the worker's
refusals in the {error: {code, field, message}} shape. The fake's answers are small test documents, not market data."""
import dataclasses
import gzip
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

from app import pattern_scan
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in

KEY = 's' * 40
SCAN = '0123456789abcdef' * 2
RESULT = {'state': 'done', 'key': SCAN, 'result': {'profile': 'strict', 'engine': 'cp-0.1.0', 'published_at': '2026-10-27T13:03:23Z',
                                                   'timeframes': {'1D': {'as_of': '2026-10-27', 'stocks': 3, 'scanned': 3, 'skipped': []}},
                                                   'patterns': [{'ticker': 'AAAA', 'tf': '1D', 'type': 'double_bottom'}]}}
BARS = {'ticker': 'AAAA', 'tf': '1D', 't': ['2026-10-26', '2026-10-27'], 'o': [1, 2], 'h': [2, 3], 'l': [1, 1], 'c': [2, 2], 'v': [10, 20]}
ROUTES = (('POST', '/api/pattern-scan/v1/scan', {'timeframes': ['1D'], 'profile': 'strict'}),
          ('GET', f'/api/pattern-scan/v1/scan/{SCAN}', None), ('GET', '/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D', None))


class FakeWorker:
    """POST /v1/patterns, GET /v1/patterns/{key}, GET /v1/pattern-bars as the worker answers them; `answers` replaces
    a route's answer (path without query -> (status, body, headers)); `running` makes the scan routes answer 202."""

    def __init__(self):
        self.lock, self.calls, self.answers, self.running = threading.Lock(), [], {}, True
        worker = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, *args):
                pass

            def send(self, status, body=None, raw=None, headers=None, packed=False):
                data = raw if raw is not None else json.dumps(body).encode()
                tag = '"' + hashlib.sha256(data).hexdigest() + '"'
                if packed:
                    data = gzip.compress(data)
                self.send_response(status)
                self.send_header('Content-Type', 'application/json')
                if packed:
                    self.send_header('Content-Encoding', 'gzip')
                    self.send_header('ETag', tag)
                for k, v in (headers or {}).items():
                    self.send_header(k, v)
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def handle_one(self, method):
                length = int(self.headers.get('content-length') or 0)
                body = json.loads(self.rfile.read(length)) if length else None
                url = urlsplit(self.path)
                with worker.lock:
                    worker.calls.append({'method': method, 'path': url.path, 'query': parse_qs(url.query), 'body': body,
                                         'key': self.headers.get('x-screener-worker-key'),
                                         'owner': self.headers.get('x-screener-owner')})
                if self.headers.get('x-screener-worker-key') != KEY:
                    return self.send(401, {'error': {'code': 'UNAUTHORIZED'}})
                if url.path in worker.answers:
                    status, answer, headers = worker.answers[url.path]
                    return self.send(status, answer if not isinstance(answer, bytes) else None,
                                     raw=answer if isinstance(answer, bytes) else None, headers=headers)
                gz = 'gzip' in self.headers.get('accept-encoding', '')
                if url.path == '/v1/patterns' or url.path.startswith('/v1/patterns/'):
                    if worker.running:
                        return self.send(202, {'state': 'running', 'key': SCAN, 'progress': 0.37})
                    return self.send(200, RESULT, packed=gz)
                if url.path == '/v1/pattern-bars':
                    return self.send(200, BARS, packed=gz)
                return self.send(404, {'error': {'code': 'NOT_FOUND', 'message': 'No such route.'}})

            def do_GET(self):
                self.handle_one('GET')

            def do_POST(self):
                self.handle_one('POST')

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture
def worker():
    fake = FakeWorker()
    yield fake
    fake.close()


def with_worker(settings, worker):
    return dataclasses.replace(settings, screener_worker_url=worker.url, screener_worker_key=KEY, screener_timeout_seconds=20)


@pytest.fixture
def app(settings, store, worker):
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        yield c


def call(c, method, path, body=None, headers=None):
    return c.post(path, headers=headers, json=body) if method == 'POST' else c.get(path, headers=headers)


def owner_tag(owner):
    return hmac.new(KEY.encode(), owner.encode(), hashlib.sha256).hexdigest()[:16]


def test_the_scan_is_relayed_with_the_owner_tag_and_its_status(app, worker, settings):
    """202 while the scan runs, as the worker sent it; the body in the page's order; the key header and the owner tag."""
    c = app
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'profile': 'loose', 'timeframes': ['1h', '1D']})
    assert r.status_code == 202, r.text
    assert r.json() == {'state': 'running', 'key': SCAN, 'progress': 0.37}
    call_ = worker.calls[-1]
    assert (call_['method'], call_['path'], call_['body']) == ('POST', '/v1/patterns', {'timeframes': ['1D', '1h'], 'profile': 'loose'})
    assert call_['key'] == KEY and call_['owner'] == owner_tag(settings.owner)
    r = c.get(f'/api/pattern-scan/v1/scan/{SCAN}')
    assert r.status_code == 202 and r.json()['progress'] == 0.37
    assert worker.calls[-1]['path'] == f'/v1/patterns/{SCAN}' and worker.calls[-1]['owner'] == owner_tag(settings.owner)


def test_a_done_scan_and_the_bars_are_the_workers_gzip_bytes_with_its_etag(app, worker):
    c = app
    worker.running = False
    r = c.get(f'/api/pattern-scan/v1/scan/{SCAN}', headers={'Accept-Encoding': 'gzip'})
    assert r.status_code == 200 and r.headers['content-encoding'] == 'gzip'
    assert r.json() == RESULT
    assert r.headers['etag'] == '"' + hashlib.sha256(json.dumps(RESULT).encode()).hexdigest() + '"'
    assert r.headers['cache-control'] == 'private, no-store'
    plain = c.get(f'/api/pattern-scan/v1/scan/{SCAN}', headers={'Accept-Encoding': 'identity'})
    assert plain.status_code == 200 and 'content-encoding' not in plain.headers and plain.json() == RESULT
    b = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=4h')
    assert b.status_code == 200 and b.json() == BARS
    assert worker.calls[-1]['path'] == '/v1/pattern-bars' and worker.calls[-1]['query'] == {'ticker': ['AAAA'], 'tf': ['4h']}
    # a pattern's start (`from`) goes to the worker as given, so the chart reaches back to a pattern older than its year
    b = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=4h&from=2026-03-02%2009:00')
    assert b.status_code == 200 and worker.calls[-1]['query'] == {'ticker': ['AAAA'], 'tf': ['4h'], 'from': ['2026-03-02 09:00']}
    done = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    assert done.status_code == 200 and done.json() == RESULT


def test_the_session_and_csrf_are_required_and_no_refused_call_reaches_the_worker(app, worker):
    c = app
    writes = [r for r in c.app.routes if getattr(r, 'path', '').startswith('/api/pattern-scan/')
              and set(getattr(r, 'methods', ())) & {'POST', 'PUT', 'PATCH', 'DELETE'}]
    assert [r.path for r in writes] == ['/api/pattern-scan/v1/scan']
    writer = c.app.state.write_dependency

    def depends_on(dependant, call_):
        return any(d.call is call_ or depends_on(d, call_) for d in dependant.dependencies)
    assert depends_on(writes[0].dependant, writer)
    h = c.h
    body = {'timeframes': ['1D'], 'profile': 'strict'}
    assert c.post('/api/pattern-scan/v1/scan', headers=ORIGIN, json=body).status_code == 403                        # no token
    assert c.post('/api/pattern-scan/v1/scan', headers={'X-CSRF-Token': h['X-CSRF-Token']}, json=body).status_code == 403  # no Origin
    assert c.post('/api/pattern-scan/v1/scan', headers={**h, 'X-CSRF-Token': '0' * 64}, json=body).status_code == 403
    assert c.post('/api/pattern-scan/v1/scan', headers={**h, 'Origin': 'https://evil.example'}, json=body).status_code == 403
    c.cookies.clear()
    for method, path, payload in ROUTES:
        r = call(c, method, path, payload, h)
        assert r.status_code == 401 and r.json()['error']['code'] == 'UNAUTHENTICATED', (path, r.text)
    assert worker.calls == []


def test_bodies_keys_tickers_and_timeframes_are_refused_by_field_before_the_worker(app, worker):
    c = app
    for body, field in ((None, 'body'), ([], 'body'), ({'timeframes': ['1D']}, 'profile'),
                        ({'timeframes': ['1D'], 'profile': 'tight'}, 'profile'), ({'timeframes': [], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D', '1D'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['15m'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D', '4h', '1h', '1D'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': '1D', 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D'], 'profile': 'strict', 'score': 1}, 'score')):
        r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json=body)
        assert r.status_code == 422, (body, r.text)
        error = r.json()['error']
        assert (error['code'], error['field']) == ('INVALID_INPUT', field), (body, error)
        assert error['message']
    r = c.post('/api/pattern-scan/v1/scan', headers={**c.h, 'Content-Type': 'application/json'}, content=b'{"timeframes": NaN}')
    assert r.status_code == 422 and r.json()['error']['field'] == 'body'
    for key in ('XYZ', 'abc', 'A' * 32, '0' * 65):
        r = c.get(f'/api/pattern-scan/v1/scan/{key}')
        assert r.status_code == 422 and (r.json()['error']['code'], r.json()['error']['field']) == ('INVALID_INPUT', 'key'), key
    for query, field in (('tf=1D', 'ticker'), ('ticker=bbca&tf=1D', 'ticker'), ('ticker=BBCA', 'tf'), ('ticker=BBCA&tf=15m', 'tf'),
                         ('ticker=BBCA-W&tf=1D', 'ticker'), ('ticker=' + 'A' * 13 + '&tf=1D', 'ticker'),
                         ('ticker=BBCA&tf=1D&from=02/03/2026', 'from'), ('ticker=BBCA&tf=1D&from=2026-03-02T09:00', 'from')):
        r = c.get(f'/api/pattern-scan/v1/bars?{query}')
        assert r.status_code == 422 and (r.json()['error']['code'], r.json()['error']['field']) == ('INVALID_INPUT', field), query
    assert worker.calls == []


def test_the_workers_refusals_are_relayed_in_the_contract_shape(app, worker):
    c = app
    unavailable = {'code': 'TIMEFRAME_UNAVAILABLE', 'field': 'timeframes', 'message': 'This publication does not serve the 4h bars; choose among 1D, 1h.',
                   'details': {'timeframes': ['4h'], 'served': ['1D', '1h']}}
    worker.answers['/v1/patterns'] = (400, {'error': unavailable}, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'})
    assert r.status_code == 400 and r.json() == {'error': unavailable}
    gone = {'code': 'NOT_FOUND', 'field': 'key', 'message': 'This worker holds no scan with this key (a new publication or a restart); post the scan again.'}
    worker.answers[f'/v1/patterns/{SCAN}'] = (404, {'error': gone}, None)
    r = c.get(f'/api/pattern-scan/v1/scan/{SCAN}')
    assert r.status_code == 404 and r.json() == {'error': gone}
    unlisted = {'code': 'NOT_FOUND', 'field': 'ticker', 'message': 'ZZZZ is not a listed stock of this publication; look up a listed ticker instead.'}
    worker.answers['/v1/pattern-bars'] = (404, {'error': unlisted}, None)
    r = c.get('/api/pattern-scan/v1/bars?ticker=ZZZZ&tf=1D')
    assert r.status_code == 404 and r.json() == {'error': unlisted}
    # the worker loading its data: 503 with Retry-After; its deadline: 504 with its error
    worker.answers['/v1/pattern-bars'] = (503, {'error': {'code': 'SCREENER_NOT_READY', 'message': 'The 1h bars are being prepared on this server; retry in 5 s.',
                                                          'details': {'retry_after_seconds': 5, 'timeframes': ['1h']}}}, {'Retry-After': '5'})
    r = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1h')
    assert r.status_code == 503 and r.headers['retry-after'] == '5' and r.json()['error']['code'] == 'SCREENER_NOT_READY'
    worker.answers['/v1/pattern-bars'] = (504, {'error': {'code': 'TIMEOUT', 'message': 'The request took longer than the 20000 ms limit.'}}, None)
    r = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D')
    assert r.status_code == 504 and r.json()['error']['code'] == 'TIMEOUT'
    # anything outside the worker's API: 503 PATTERN_SCAN_UNAVAILABLE, naming the way out
    for answer in ((500, {'error': {'code': 'INTERNAL_ERROR', 'message': 'The worker failed; the error is in its log.'}}, None),
                   (418, {'error': {'code': 'TEAPOT', 'message': 'no'}}, None), (422, {'error': {'code': 'LIMIT_EXCEEDED'}}, None),
                   (200, b'{"state": NaN', None), (401, {'error': {'code': 'UNAUTHORIZED'}}, None)):
        worker.answers['/v1/pattern-bars'] = answer
        r = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D')
        assert r.status_code == 503 and r.json() == {'error': {'code': 'PATTERN_SCAN_UNAVAILABLE',
                                                               'message': pattern_scan.MESSAGES['PATTERN_SCAN_UNAVAILABLE']}}, (answer, r.text)


def test_without_a_worker_every_route_is_switched_off(settings, store):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        h = login(c)
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code == 503 and r.json() == {'error': {'code': 'PATTERN_SCAN_DISABLED',
                                                                   'message': pattern_scan.MESSAGES['PATTERN_SCAN_DISABLED']}}, path


def test_the_tab_is_lab_the_live_site_has_no_route(settings, store, worker):
    """pattern_scan is not in catalog/releases.json: lab, so the live site answers 404 to everyone, the admin included."""
    site = with_worker(live_of(settings), worker)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for headers in (h, ORIGIN):
            for method, path, body in ROUTES:
                r = call(c, method, path, body, headers)
                assert r.status_code == 404 and r.json()['error']['code'] == 'NOT_FOUND', (path, r.status_code, r.text)
    assert worker.calls == []


def test_on_the_beta_a_plan_without_the_tab_is_refused_and_the_admin_reaches_it(settings, store, worker):
    beta = with_worker(dataclasses.replace(settings, multiuser=True, code_secret='c' * 40, mfa_key='m' * 40), worker)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        u = make_user(store, 'payer', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer', 'payer-password')
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', (path, r.text)
        assert worker.calls == []
        c.cookies.clear()
        admin = make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code in (200, 202), (path, r.status_code, r.text)
        assert {x['owner'] for x in worker.calls} == {owner_tag(admin['owner_key'])}
