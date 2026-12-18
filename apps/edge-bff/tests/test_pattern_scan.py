"""EXEC-CHART-PATTERNS F3, CP55 B, CP56, CP57: Pattern Scan in edge-bff (app/pattern_scan.py; verification/pattern_scan/
CONTRACT.md sections 3-5) against a fake pattern-worker that is a real local HTTP server speaking the worker's routes
(apps/pattern-worker: one scan per timeframe, its result naming its data version) and answering terminal-api's GET /state
(the publication's xsection index the data versions are read from). It checks: the session, the tab's access (lab: the
live site 404, a plan without the tab 403, the beta's admin through), CSRF on the scan, the checks by field; a Screen of
the timeframes whose stored result is not of the newest data scanned at the worker one timeframe at a time and stored,
then answered at once from the stored results without the worker; GET /stored; a worker still loading answered 202 and
asked again; the worker's refusals relayed; the hourly scan (only the timeframes whose data changed, Strict only, on the
exchange's days, once per data version with two instances, where the tab is served); the port's events (the patterns new
since the previous scan, signed delivery, retry); the newest two results kept; the migration's grants. The fake's answers
are small test documents, not market data."""
import asyncio
import dataclasses
from datetime import datetime, timedelta, timezone
import gzip
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import time
from urllib.parse import parse_qs, urlsplit

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import pattern_scan, store as store_module
from app.main import create_app
from app.principal import switch_off_principal
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, sign_in

KEY = 's' * 40
PROXY = 'p' * 40
EVENT_KEY = 'e' * 40
PRICE, H4, H1, M15 = 'a' * 64, 'b' * 64, 'c' * 64, 'd' * 64
AS_OF = {'1D': '2026-10-27', '4h': '2026-10-27 13:00', '1h': '2026-10-27 15:00', '15m': '2026-10-27 15:45'}
BARS = {'ticker': 'AAAA', 'tf': '1D', 't': ['2026-10-26', '2026-10-27'], 'o': [1, 2], 'h': [2, 3], 'l': [1, 1], 'c': [2, 2], 'v': [10, 20]}
ROUTES = (('POST', '/api/pattern-scan/v1/scan', {'timeframes': ['1D'], 'profile': 'strict'}),
          ('GET', '/api/pattern-scan/v1/scan/' + '0' * 32, None), ('GET', '/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D', None),
          ('GET', '/api/pattern-scan/v1/stored?timeframes=1D&profile=strict', None))


def row(ticker, tf, pid, stage, t_seen, t_confirmed=None):
    """One pattern row as the worker sends it (CONTRACT.md section 2 "Row"; the fields the port reads)."""
    return {'ticker': ticker, 'name': None, 'sector': None, 'tf': tf, 'id': pid, 'type': 'double_bottom', 'dir': 1, 'stage': stage,
            'textbook': False, 'lower_tf': False, 'box_bars': None, 'vol_ratio': None, 't_start': '2026-09-01', 't_seen': t_seen,
            't_complete': t_seen, 't_confirmed': t_confirmed, 't_outcome': None, 'close': 100, 'breakout': 110, 'target': 130,
            'invalidation': 90, 'height': 20, 'to_breakout': 0.1, 'to_target': 0.3, 'progress': None, 'rr': 3, 'age_bars': 1,
            'anchors': [], 'lines': [], 'value20': 1e9, 'rvol': 1}


class FakeWorker:
    """The pattern-worker's routes and terminal-api's GET /state on one local server. `state` is the publication; each
    scan answers 202 while `running`, else 200 with the timeframe's result of the publication (`behind`: of the one before);
    `rows[tf]` its patterns; `ready` False answers 503 SCREENER_NOT_READY; `answers` replaces a route's answer."""

    def __init__(self):
        self.lock, self.calls, self.answers, self.running, self.ready, self.behind = threading.Lock(), [], {}, False, True, None
        self.engine = 'cp-0.1.0'                                         # the engine version its results carry (CP60 B)
        self.state = publication()
        self.rows = {'1D': [row('AAAA', '1D', 'p1', 'forming', '2026-10-27')], '4h': [row('BBBB', '4h', 'q1', 'awaiting', '2026-10-27 09:00')],
                     '1h': [], '15m': [row('CCCC', '15m', 'r1', 'forming', '2026-10-27 15:30')]}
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
                                         'headers': {k.lower(): v for k, v in self.headers.items()}})
                if url.path == '/api/terminal/v1/state':
                    if self.headers.get('x-terminal-proxy-key') != PROXY or not self.headers.get('x-terminal-proxy-owner'):
                        return self.send(401, {'error': 'proxy_key_rejected'})
                    return self.send(200, worker.state)
                if url.path == '/ready':                                         # no key, as the worker's server.ts
                    return (self.send(200, {'ready': True}) if worker.ready else
                            self.send(503, {'error': {'code': 'SCREENER_NOT_READY', 'message': 'loading'}}, headers={'Retry-After': '1'}))
                if self.headers.get('x-pattern-worker-key') != KEY:
                    return self.send(401, {'error': {'code': 'UNAUTHORIZED'}})
                if url.path in worker.answers:
                    status, answer, headers = worker.answers[url.path]
                    return self.send(status, answer if not isinstance(answer, bytes) else None,
                                     raw=answer if isinstance(answer, bytes) else None, headers=headers)
                gz = 'gzip' in self.headers.get('accept-encoding', '')
                if not worker.ready:
                    return self.send(503, {'error': {'code': 'SCREENER_NOT_READY', 'message': 'loading', 'details': {'retry_after_seconds': 1}}},
                                     headers={'Retry-After': '1'})
                if url.path == '/v1/patterns' or url.path.startswith('/v1/patterns/'):
                    if url.path == '/v1/patterns':
                        tf, profile = body['timeframes'][0], body['profile']
                    else:
                        tf, profile = worker.keys[url.path.rsplit('/', 1)[1]]
                    key = hashlib.sha256(f'{tf}|{profile}'.encode()).hexdigest()[:32]
                    worker.keys[key] = (tf, profile)
                    if worker.running:
                        return self.send(202, {'state': 'running', 'key': key, 'progress': 0.4})
                    return self.send(200, {'state': 'done', 'key': key, 'result': worker.result(tf, profile)}, packed=gz)
                if url.path == '/v1/pattern-bars':
                    return self.send(200, BARS, packed=gz)
                return self.send(404, {'error': {'code': 'NOT_FOUND', 'message': 'No such route.'}})

            def do_GET(self):
                self.handle_one('GET')

            def do_POST(self):
                self.handle_one('POST')

        self.keys = {}
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def result(self, tf, profile):
        st = self.behind or self.state
        x = st['xsection']
        return {'profile': profile, 'engine': self.engine, 'published_at': st['finished_at'],
                'timeframes': {tf: {'as_of': AS_OF[tf], 'stocks': 3, 'scanned': 3, 'skipped': [], 'finished_at': '2026-10-27T13:05:00.000Z',
                                    'data_version': pattern_scan.data_version(tf, x['price']['sha256'], None if tf == '1D' else x[f'intraday-{tf}']['sha256'])}},
                'patterns': self.rows[tf]}

    def scans(self, path_prefix='/v1/patterns'):
        return [c for c in self.calls if c['path'].startswith(path_prefix)]

    def close(self):
        self.server.shutdown()
        self.server.server_close()


def publication(price=PRICE, h4=H4, h1=None, finished='2026-10-27T13:03:23Z', m15=None):
    entry = lambda sha: {'key': f'v1/xsection/x.{sha[:16]}.json.gz', 'sha256': sha, 'bytes': 10, 'rows': 1, 'as_of': None}
    x = {'price': entry(price), 'actions': entry('d' * 64)}
    if h4:
        x['intraday-4h'] = entry(h4)
    if h1:
        x['intraday-1h'] = entry(h1)
    if m15:
        x['intraday-15m'] = entry(m15)
    return {'finished_at': finished, 'price_through': '2026-10-27', 'broker_through': None, 'broker_behind_sessions': 0, 'xsection': x,
            'refs': None, 'intraday': None}


@pytest.fixture
def worker():
    fake = FakeWorker()
    yield fake
    fake.close()


@pytest.fixture(autouse=True)
def clean(database):
    pattern_scan.WARMER.last.clear()                 # each test opens the page afresh (one wake a minute)
    with psycopg.connect(database, autocommit=True) as c:
        c.execute('TRUNCATE edge_bff.pattern_scan_results, edge_bff.pattern_scan_events RESTART IDENTITY')
    yield


def with_worker(settings, worker, **over):
    return dataclasses.replace(settings, pattern_worker_url=worker.url, pattern_worker_key=KEY, terminal_url=worker.url,
                               terminal_proxy_key=PROXY, **over)


@pytest.fixture
def app(settings, store, worker):
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        yield c


def call(c, method, path, body=None, headers=None):
    return c.post(path, headers=headers, json=body) if method == 'POST' else c.get(path, headers=headers)


def rows_of(database, sql, args=()):
    with psycopg.connect(database) as c:
        return c.execute(sql, args).fetchall()


def run(coro):
    return asyncio.run(coro)


def test_the_data_version_rule_is_the_workers():
    """the vectors of apps/pattern-worker/tests/server.test.ts: both sides derive one version from one /state"""
    assert pattern_scan.data_version('1D', 'a' * 64, None) == '12b01414f0590d7c939fccde09a75100'
    assert pattern_scan.data_version('4h', 'a' * 64, 'b' * 64) == 'a3fa1e1e96375ba5a6370b6d5365cf6b'
    assert pattern_scan.data_version('1h', 'a' * 64, 'c' * 64) == 'c601b85dba1ceb9c3102bc29f42e19ce'
    assert pattern_scan.data_version('15m', 'a' * 64, 'd' * 64) == '0f783efa0a6d55c407c989a49d72e24c'
    assert pattern_scan.data_versions(publication(h1=H1)) == {'1D': '12b01414f0590d7c939fccde09a75100',
                                                             '4h': 'a3fa1e1e96375ba5a6370b6d5365cf6b', '1h': 'c601b85dba1ceb9c3102bc29f42e19ce'}
    # CP63: the 15m file is read as the others (the order: the daily, then the intraday from the longest)
    assert pattern_scan.data_versions(publication(h1=H1, m15=M15)) == {'1D': '12b01414f0590d7c939fccde09a75100',
        '4h': 'a3fa1e1e96375ba5a6370b6d5365cf6b', '1h': 'c601b85dba1ceb9c3102bc29f42e19ce', '15m': '0f783efa0a6d55c407c989a49d72e24c'}
    assert pattern_scan.TIMEFRAMES == ('1D', '4h', '1h', '15m')
    assert pattern_scan.data_versions({'xsection': None}) == {} and pattern_scan.data_versions(None) == {}


def test_a_screen_scans_each_stale_timeframe_at_the_worker_stores_it_and_then_answers_from_the_stored_results(app, worker, database):
    c = app
    worker.running = True
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'profile': 'strict', 'timeframes': ['4h', '1D']})
    assert r.status_code == 202, r.text
    first = r.json()
    assert first['state'] == 'running' and first['progress'] == 0.4 and len(first['key']) == 32
    posts = [x for x in worker.scans() if x['method'] == 'POST']
    assert [x['body'] for x in posts] == [{'timeframes': ['1D'], 'profile': 'strict'}, {'timeframes': ['4h'], 'profile': 'strict'}]
    assert all(x['headers']['x-pattern-worker-key'] == KEY and 'x-screener-owner' not in x['headers'] for x in posts)
    state_reads = [x for x in worker.calls if x['path'] == '/api/terminal/v1/state']
    assert state_reads and state_reads[0]['headers']['x-terminal-proxy-key'] == PROXY, 'the data versions come from terminal-api'
    assert c.get(f'/api/pattern-scan/v1/scan/{first["key"]}').json()['progress'] == 0.4
    worker.running = False
    done = c.get(f'/api/pattern-scan/v1/scan/{first["key"]}', headers={'Accept-Encoding': 'gzip'})
    assert done.status_code == 200 and done.headers['content-encoding'] == 'gzip' and done.headers['etag']
    body = done.json()
    assert body['state'] == 'done' and body['key'] == first['key']
    res = body['result']
    assert list(res['timeframes']) == ['1D', '4h'] and res['profile'] == 'strict' and res['engine'] == 'cp-0.1.0'
    assert [p['id'] for p in res['patterns']] == ['p1', 'q1']
    assert res['timeframes']['4h']['data_version'] == pattern_scan.data_version('4h', PRICE, H4)
    stored = rows_of(database, "SELECT timeframe, profile, state, source, site, as_of, patterns FROM edge_bff.pattern_scan_results ORDER BY timeframe")
    assert stored == [('1D', 'strict', 'done', 'screen', 'beta', '2026-10-27', 1), ('4h', 'strict', 'done', 'screen', 'beta', '2026-10-27 13:00', 1)]
    assert rows_of(database, 'SELECT count(*) FROM edge_bff.pattern_scan_events')[0][0] == 2
    # the next screen of the same data: at once from the stored results, the worker not asked
    n = len(worker.scans())
    again = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'})
    assert again.status_code == 200 and again.json()['result'] == res and len(worker.scans()) == n
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
    assert len(worker.scans()) == n
    # Loose is another stored result: scanned
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'loose'}).status_code == 200
    assert worker.scans()[-1]['body'] == {'timeframes': ['1D'], 'profile': 'loose'}
    # new 4h bars: only 4h is scanned again (after terminal-api's state is read again)
    worker.state = publication(h4='f' * 64, finished='2026-10-27T14:03:23Z')
    c.app.state.pattern_scan.state_at = -1e18
    n = len(worker.scans())
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'})
    assert r.status_code == 200 and [x['body'] for x in worker.scans()[n:]] == [{'timeframes': ['4h'], 'profile': 'strict'}]
    assert r.json()['result']['timeframes']['4h']['data_version'] == pattern_scan.data_version('4h', PRICE, 'f' * 64)


def test_no_private_value_or_internal_address_of_terminal_apis_state_reaches_a_page(app, worker):
    """ERRORS M852: these routes read terminal-api's /state for the data versions only (terminal_access.guard with
    relays=False, so tests/test_decisions_small.py's relay walk leaves them out): the private values and the internal
    address planted into /state, at the top and nested, reach no answer of any route, while the state is read and used."""
    planted, internal = 'planted-private-value-0123456789', 'http://terminal-api.railway.internal:8080/api/terminal/v1/state'
    state = publication()
    state.update(api_key=planted, where=internal)
    state['xsection']['price'].update(token=planted, note=internal)
    worker.state = state
    c, seen = app, []
    worker.running = True
    first = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    worker.running = False
    seen += [first, c.get(f'/api/pattern-scan/v1/scan/{first.json()["key"]}', headers={'Accept-Encoding': 'gzip'}),
             c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}),
             c.get('/api/pattern-scan/v1/stored?timeframes=1D&profile=strict'),
             c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D')]
    assert [r.status_code for r in seen] == [202, 200, 200, 200, 200], [r.text for r in seen]
    assert any(x['path'] == '/api/terminal/v1/state' for x in worker.calls), 'the state was read'
    assert seen[1].json()['result']['timeframes']['1D']['data_version'] == pattern_scan.data_version('1D', PRICE, None)
    assert [r.request.url.path for r in seen if planted in r.text or 'railway.internal' in r.text] == []


def ready_calls(worker, count=1, within=3.0):
    """The worker's GET /ready calls once there are `count` of them, waited for up to `within` seconds (the wake runs in
    the background)."""
    end = time.monotonic() + within
    while True:
        got = [x for x in worker.calls if x['path'] == '/ready']
        if len(got) >= count or time.monotonic() > end:
            return got
        time.sleep(0.02)


def test_opening_the_page_wakes_the_worker_in_the_background_once_a_minute_and_a_failed_wake_never_reaches_the_page(app, worker):
    """The user 2026-12-18 ("Pattern Scan saja"): the page's first request (GET /stored) wakes the worker (UD203's rule),
    so its chart and a screen that needs the worker do not wait for the worker's start."""
    c, path = app, '/api/pattern-scan/v1/stored?timeframes=1D&profile=strict'
    first = c.get(path)
    assert first.status_code == 200 and first.json()['state'] == 'none'
    (sent,) = ready_calls(worker)
    assert sent['method'] == 'GET' and 'x-pattern-worker-key' not in sent['headers']        # /ready takes no key
    assert worker.scans() == [] and worker.scans('/v1/pattern-bars') == []                # a wake, not a scan
    assert c.get(path).json() == first.json()
    time.sleep(0.2)
    assert len(ready_calls(worker, 2, 0)) == 1                                                 # within the minute: none
    # a worker still loading (503) or gone: the page's answer is the same, the wake only logged
    pattern_scan.WARMER.last.clear()
    worker.ready = False
    assert c.get(path).json() == first.json()
    assert len(ready_calls(worker, 2)) == 2
    # the scan and the bars do not wake it: they ask the worker themselves
    pattern_scan.WARMER.last.clear()
    worker.ready = True
    c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D')
    c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    time.sleep(0.2)
    assert len(ready_calls(worker, 3, 0)) == 2


def test_stored_answers_the_newest_stored_results_as_they_are_with_their_freshness(app, worker):
    c = app
    r = c.get('/api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict')
    assert r.status_code == 200 and r.json() == {'state': 'none', 'key': None, 'stored': {}, 'message': pattern_scan.MESSAGES['NOT_STORED']}
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
    n = len(worker.scans())
    r = c.get('/api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict')
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['state'] == 'done' and list(body['result']['timeframes']) == ['1D'] and body['stored']['1D']['fresh'] is True
    assert body['stored']['1D']['data_version'] == pattern_scan.data_version('1D', PRICE, None) and body['stored']['1D']['finished_at']
    assert len(worker.scans()) == n, 'never the worker'
    worker.state = publication(price='9' * 64, finished='2026-10-28T13:03:23Z')
    c.app.state.pattern_scan.state_at = -1e18
    assert c.get('/api/pattern-scan/v1/stored?timeframes=1D&profile=strict').json()['stored']['1D']['fresh'] is False
    for query, field in (('profile=strict', 'timeframes'), ('timeframes=1D,5m&profile=strict', 'timeframes'),
                         ('timeframes=1D,1D&profile=strict', 'timeframes'), ('timeframes=1D&profile=tight', 'profile')):
        r = c.get(f'/api/pattern-scan/v1/stored?{query}')
        assert r.status_code == 422 and r.json()['error']['field'] == field, query


def test_a_timeframe_the_publication_does_not_serve_is_refused_before_the_worker(app, worker):
    c = app
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '1h'], 'profile': 'strict'})
    assert r.status_code == 400
    assert r.json()['error'] == {'code': 'TIMEFRAME_UNAVAILABLE', 'field': 'timeframes',
                                 'message': 'This publication does not serve the 1h bars; choose among 1D, 4h.',
                                 'details': {'timeframes': ['1h'], 'served': ['1D', '4h']}}
    assert worker.scans() == []


def test_a_worker_still_loading_answers_202_and_is_asked_again_on_the_next_poll(app, worker):
    c = app
    worker.ready = False
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    assert r.status_code == 202 and r.json()['progress'] == 0
    worker.ready = True
    done = c.get(f'/api/pattern-scan/v1/scan/{r.json()["key"]}')
    assert done.status_code == 200 and done.json()['result']['timeframes']['1D']['as_of'] == '2026-10-27'
    # the bars of a worker loading: 503 with its wait
    worker.ready = False
    b = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D')
    assert b.status_code == 503 and b.headers['retry-after'] == '1' and b.json()['error']['code'] == 'SCREENER_NOT_READY'


def test_a_key_this_process_does_not_hold_is_404_and_the_bars_are_the_workers_bytes(app, worker):
    c = app
    r = c.get('/api/pattern-scan/v1/scan/' + '0' * 32)
    assert r.status_code == 404 and (r.json()['error']['code'], r.json()['error']['field']) == ('NOT_FOUND', 'key')
    b = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=4h&from=2026-03-02%2009:00', headers={'Accept-Encoding': 'gzip'})
    assert b.status_code == 200 and b.json() == BARS and b.headers['content-encoding'] == 'gzip'
    assert worker.calls[-1]['query'] == {'ticker': ['AAAA'], 'tf': ['4h'], 'from': ['2026-03-02 09:00']}
    plain = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=1D', headers={'Accept-Encoding': 'identity'})
    assert plain.status_code == 200 and 'content-encoding' not in plain.headers and plain.json() == BARS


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
    # a page-sent terminal header is refused before anything (terminal_access.guard: these routes read terminal-api)
    r = c.post('/api/pattern-scan/v1/scan', headers={**h, 'x-terminal-proxy-owner': 'x'}, json=body)
    assert r.status_code == 400
    c.cookies.clear()
    for method, path, payload in ROUTES:
        r = call(c, method, path, payload, h)
        assert r.status_code == 401 and r.json()['error']['code'] == 'UNAUTHENTICATED', (path, r.text)
    assert worker.scans() == [] and worker.scans('/v1/pattern-bars') == []


def test_bodies_keys_tickers_and_timeframes_are_refused_by_field_before_the_worker(app, worker):
    c = app
    for body, field in ((None, 'body'), ([], 'body'), ({'timeframes': ['1D']}, 'profile'),
                        ({'timeframes': ['1D'], 'profile': 'tight'}, 'profile'), ({'timeframes': [], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D', '1D'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['5m'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D', '4h', '1h', '15m', '1D'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D', '4h', '1h', '1D'], 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': '1D', 'profile': 'strict'}, 'timeframes'),
                        ({'timeframes': ['1D'], 'profile': 'strict', 'score': 1}, 'score')):
        r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json=body)
        assert r.status_code == 422, (body, r.text)
        error = r.json()['error']
        assert (error['code'], error['field']) == ('INVALID_INPUT', field), (body, error)
        assert error['message']
    # the refusal names the timeframes of TIMEFRAMES (CP63: 15m among them), derived, never a list of its own
    assert '1 to 4 different timeframes of 1D, 4h, 1h, 15m' in c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['5m'], 'profile': 'strict'}).json()['error']['message']
    assert c.get('/api/pattern-scan/v1/bars?ticker=BBCA&tf=5m').json()['error']['message'] == 'tf is one of 1D, 4h, 1h, 15m.'
    r = c.post('/api/pattern-scan/v1/scan', headers={**c.h, 'Content-Type': 'application/json'}, content=b'{"timeframes": NaN}')
    assert r.status_code == 422 and r.json()['error']['field'] == 'body'
    for key in ('XYZ', 'abc', 'A' * 32, '0' * 65):
        r = c.get(f'/api/pattern-scan/v1/scan/{key}')
        assert r.status_code == 422 and (r.json()['error']['code'], r.json()['error']['field']) == ('INVALID_INPUT', 'key'), key
    for query, field in (('tf=1D', 'ticker'), ('ticker=bbca&tf=1D', 'ticker'), ('ticker=BBCA', 'tf'), ('ticker=BBCA&tf=5m', 'tf'),
                         ('ticker=BBCA-W&tf=1D', 'ticker'), ('ticker=' + 'A' * 13 + '&tf=1D', 'ticker'),
                         ('ticker=BBCA&tf=1D&from=02/03/2026', 'from'), ('ticker=BBCA&tf=1D&from=2026-03-02T09:00', 'from')):
        r = c.get(f'/api/pattern-scan/v1/bars?{query}')
        assert r.status_code == 422 and (r.json()['error']['code'], r.json()['error']['field']) == ('INVALID_INPUT', field), query
    assert worker.scans() == [] and worker.scans('/v1/pattern-bars') == []


def test_the_workers_refusals_are_relayed_in_the_contract_shape(app, worker):
    c = app
    unavailable = {'code': 'TIMEFRAME_UNAVAILABLE', 'field': 'timeframes', 'message': 'This publication does not serve the 4h bars; choose among 1D.',
                   'details': {'timeframes': ['4h'], 'served': ['1D']}}
    worker.answers['/v1/patterns'] = (400, {'error': unavailable}, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['4h'], 'profile': 'strict'})
    assert r.status_code == 400 and r.json() == {'error': unavailable}
    unlisted = {'code': 'NOT_FOUND', 'field': 'ticker', 'message': 'ZZZZ is not a listed stock of this publication; look up a listed ticker instead.'}
    worker.answers['/v1/pattern-bars'] = (404, {'error': unlisted}, None)
    r = c.get('/api/pattern-scan/v1/bars?ticker=ZZZZ&tf=1D')
    assert r.status_code == 404 and r.json() == {'error': unlisted}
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
    # a finished scan that is not a stored result's shape (not one timeframe with its data version) is outside the API
    worker.answers.pop('/v1/patterns')
    worker.answers['/v1/patterns'] = (200, {'state': 'done', 'key': '1' * 32, 'result': {'profile': 'strict', 'timeframes': {}, 'patterns': []}}, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'loose'})
    assert r.status_code == 503 and r.json()['error']['code'] == 'PATTERN_SCAN_UNAVAILABLE'


def test_without_a_worker_the_scan_and_bars_are_switched_off_and_the_stored_results_stay_readable(settings, store, worker, database):
    with TestClient(create_app(dataclasses.replace(settings, terminal_url=worker.url, terminal_proxy_key=PROXY), store, FakeOrc())) as c:
        h = login(c)
        for method, path, body in ROUTES[:3]:
            r = call(c, method, path, body, h)
            want = 404 if '/scan/' in path else 503
            assert r.status_code == want, (path, r.text)
            if want == 503:
                assert r.json() == {'error': {'code': 'PATTERN_SCAN_DISABLED', 'message': pattern_scan.MESSAGES['PATTERN_SCAN_DISABLED']}}
        assert c.app.state.pattern_scan.start_loop() is None, 'no loop without a worker'
        assert c.app.state.pattern_scan.warm() is False, 'nothing to wake without a worker'
        # a result stored by the beta's scan is read here, and answers a screen of the same data without any worker
        result = worker.result('1D', 'strict')
        gz = gzip.compress(json.dumps(result).encode())
        with psycopg.connect(database, autocommit=True) as conn:
            conn.execute('''INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site, finished_at, engine,
                published_at, as_of, stocks, scanned, patterns, bytes, result) VALUES ('1D', 'strict', %s, 'done', 'hourly', 'beta', now(),
                'cp-0.1.0', %s, '2026-10-27', 3, 3, 1, %s, %s)''', (result['timeframes']['1D']['data_version'], result['published_at'], len(gz), gz))
        assert c.get('/api/pattern-scan/v1/stored?timeframes=1D&profile=strict').json()['result']['patterns'] == result['patterns']
        r = c.post('/api/pattern-scan/v1/scan', headers=h, json={'timeframes': ['1D'], 'profile': 'strict'})
        assert r.status_code == 200 and r.json()['result']['patterns'] == result['patterns']
    assert worker.scans() == []


def test_the_tab_is_lab_the_live_site_has_no_route_and_no_loop(settings, store, worker):
    """pattern_scan is lab in catalog/releases.json: the live site answers 404 to everyone, the admin included, and runs
    no hourly scan (the tab is served there to nobody)."""
    site = with_worker(live_of(settings), worker)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        assert c.app.state.pattern_scan.served() is False and c.app.state.pattern_scan.start_loop() is None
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
        assert c.app.state.pattern_scan.served() is True
        u = make_user(store, 'payer', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer', 'payer-password')
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', (path, r.text)
        assert worker.scans() == []
        c.cookies.clear()
        make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code in (200, 202) or (r.status_code == 404 and '/scan/' in path), (path, r.status_code, r.text)


# ---- the hourly scan (CP56 (b)) --------------------------------------------------------------------------------------

WEEKDAY = datetime(2026, 12, 17, 10, 0, tzinfo=pattern_scan.WIB)       # a Thursday
SATURDAY = datetime(2026, 12, 19, 10, 0, tzinfo=pattern_scan.WIB)


def scans_of(settings, store, worker, **over):
    s = pattern_scan.PatternScan(with_worker(settings, worker, **over), store)
    s.owner = lambda: switch_off_principal(settings, settings.owner)
    return s


def test_the_hourly_scan_scans_only_the_timeframes_whose_data_changed_strict_only_on_the_exchange_days(settings, store, worker, database, monkeypatch):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert await s.hourly(SATURDAY) == {'skipped': 'not_an_exchange_day'}
            assert worker.calls == [], 'neither terminal-api nor the worker on a weekend'
            worker.running = True
            threading.Timer(0.3, lambda: setattr(worker, 'running', False)).start()
            assert await s.hourly(WEEKDAY) == {'scanned': ['1D', '4h'], 'failed': []}
            assert sorted(x['body']['timeframes'][0] for x in worker.scans() if x['method'] == 'POST') == ['1D', '4h']
            assert {x['body']['profile'] for x in worker.scans() if x['method'] == 'POST'} == {'strict'}
            assert rows_of(database, "SELECT timeframe, source, state FROM edge_bff.pattern_scan_results ORDER BY timeframe") == \
                [('1D', 'hourly', 'done'), ('4h', 'hourly', 'done')]
            # nothing changed: terminal-api is read, the worker is not asked
            n = len(worker.scans())
            assert await s.hourly(WEEKDAY) == {'scanned': [], 'failed': []}
            assert len(worker.scans()) == n and worker.calls[-1]['path'] == '/api/terminal/v1/state'
            # a new 1h file: only 1h
            worker.state = publication(h1=H1, finished='2026-10-27T15:03:23Z')
            assert await s.hourly(WEEKDAY) == {'scanned': ['1h'], 'failed': []}
            assert [x['body'] for x in worker.scans()[n:] if x['method'] == 'POST'] == [{'timeframes': ['1h'], 'profile': 'strict'}]
        finally:
            await s.aclose()
    run(go())


def test_15m_is_a_timeframe_of_the_scan_the_bars_and_the_hourly_scan(app, settings, store, worker, database, monkeypatch):
    """EXEC-CHART-PATTERNS PS-R3, CP63 (the user 2026-12-18: "15"; decided: the worker loads intraday-15m, the hourly scan
    scans 15m too): a publication with an intraday-15m file serves 15m; a Screen of it is the worker's 15m scan, stored
    (migration 20261218_020); /stored and /bars take it; the hourly scan scans it when its file changes."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    c = app
    worker.state = publication(h1=H1, m15=M15)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['15m', '1h'], 'profile': 'strict'})
    assert r.status_code == 200, r.text
    res = r.json()['result']
    assert list(res['timeframes']) == ['1h', '15m'], 'the fixed order'
    assert res['timeframes']['15m']['data_version'] == pattern_scan.data_version('15m', PRICE, M15) and [p['id'] for p in res['patterns']] == ['r1']
    assert [x['body'] for x in worker.scans() if x['method'] == 'POST'] == [{'timeframes': ['1h'], 'profile': 'strict'}, {'timeframes': ['15m'], 'profile': 'strict'}]
    assert rows_of(database, "SELECT timeframe, as_of FROM edge_bff.pattern_scan_results WHERE timeframe='15m'") == [('15m', '2026-10-27 15:45')]
    assert rows_of(database, "SELECT timeframe FROM edge_bff.pattern_scan_events WHERE timeframe='15m'") == [('15m',)]
    stored = c.get('/api/pattern-scan/v1/stored?timeframes=15m&profile=strict')
    assert stored.status_code == 200 and stored.json()['stored']['15m']['fresh'] is True
    b = c.get('/api/pattern-scan/v1/bars?ticker=AAAA&tf=15m&from=2026-10-27%2009:15')
    assert b.status_code == 200 and worker.calls[-1]['query'] == {'ticker': ['AAAA'], 'tf': ['15m'], 'from': ['2026-10-27 09:15']}
    # the hourly scan: 1D and 4h first stored here, 1h and 15m by the Screen; a new 15m file: only 15m again

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert await s.hourly(WEEKDAY) == {'scanned': ['1D', '4h'], 'failed': []}
            n = len(worker.scans())
            worker.state = publication(h1=H1, m15='9' * 64, finished='2026-10-27T15:48:00Z')
            assert await s.hourly(WEEKDAY) == {'scanned': ['15m'], 'failed': []}
            assert [x['body'] for x in worker.scans()[n:] if x['method'] == 'POST'] == [{'timeframes': ['15m'], 'profile': 'strict'}]
        finally:
            await s.aclose()
    run(go())


def test_before_the_15m_migration_the_hourly_scan_leaves_15m_out_and_scans_the_others(settings, store, worker, database, monkeypatch):
    """Migration 20261218_020 widens the tables' timeframe CHECK; until it is applied a 15m claim is refused by the database
    (CheckViolation): the hourly scan logs pattern_scan_timeframe_not_storable and scans every other timeframe."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    claim = pattern_scan.PatternStore.claim

    def old_table(self, tf, *args):
        if tf == '15m':
            raise psycopg.errors.CheckViolation('new row for relation "pattern_scan_results" violates check constraint')
        return claim(self, tf, *args)
    monkeypatch.setattr(pattern_scan.PatternStore, 'claim', old_table)
    worker.state = publication(h1=H1, m15=M15)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert await s.hourly(WEEKDAY) == {'scanned': ['1D', '4h', '1h'], 'failed': [], 'not_storable': ['15m']}
        finally:
            await s.aclose()
    run(go())


def test_a_new_engine_makes_the_stored_results_of_the_old_one_stale_and_they_are_scanned_again(settings, store, worker, database, monkeypatch):
    """CP60 B (the user 2026-12-17: "Setuju CP58 sampai CP61"): a stored result counts as fresh only while its data and its
    engine are the newest; the engine the worker reported last decides, so the first scan after a new engine (here a new 1h
    file) makes the other timeframes' results stale, and the same hourly run scans them again on the same data."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert await s.hourly(WEEKDAY) == {'scanned': ['1D', '4h'], 'failed': []}
            n = len(worker.scans())
            worker.engine = 'cp-0.2.0'
            assert await s.hourly(WEEKDAY) == {'scanned': [], 'failed': []}, 'the engine is learnt from a scan, not guessed'
            worker.state = publication(h1=H1, finished='2026-10-27T15:03:23Z')
            got = await s.hourly(WEEKDAY)
            assert got['failed'] == [] and sorted(got['scanned']) == ['1D', '1h', '4h']
            assert sorted(x['body']['timeframes'][0] for x in worker.scans()[n:] if x['method'] == 'POST') == ['1D', '1h', '4h']
            # one finished row per data version and engine: the 1D and 4h data are scanned twice, once by each engine
            assert rows_of(database, """SELECT timeframe, engine FROM edge_bff.pattern_scan_results WHERE state='done'
                ORDER BY timeframe, result_id""") == [('1D', 'cp-0.1.0'), ('1D', 'cp-0.2.0'), ('1h', 'cp-0.2.0'), ('4h', 'cp-0.1.0'), ('4h', 'cp-0.2.0')]
            assert await s.hourly(WEEKDAY) == {'scanned': [], 'failed': []}
        finally:
            await s.aclose()
    run(go())


def test_a_screen_answers_from_a_stored_result_only_of_the_engine_the_worker_reported_last(app, worker, database):
    """CP60 B: Screen takes a stored result of the newest data but of an older engine for stale, and asks the worker."""
    r = call(app, 'POST', '/api/pattern-scan/v1/scan', {'timeframes': ['1D'], 'profile': 'strict'}, app.h)
    assert r.status_code == 200
    asked = len(worker.scans())
    assert call(app, 'POST', '/api/pattern-scan/v1/scan', {'timeframes': ['1D'], 'profile': 'strict'}, app.h).status_code == 200
    assert len(worker.scans()) == asked, 'fresh: answered from the stored result'
    with psycopg.connect(database, autocommit=True) as c:          # a newer engine reported by another timeframe's scan
        c.execute("""INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site, finished_at, engine,
            published_at, as_of, stocks, scanned, patterns, bytes, result) SELECT '4h', profile, data_version, 'done', 'screen', site,
            now() + interval '1 minute', 'cp-0.2.0', published_at, '2026-10-27 09:00', stocks, scanned, patterns, bytes, result
            FROM edge_bff.pattern_scan_results WHERE timeframe='1D'""")
    worker.engine = 'cp-0.2.0'
    assert call(app, 'POST', '/api/pattern-scan/v1/scan', {'timeframes': ['1D'], 'profile': 'strict'}, app.h).status_code in (200, 202)
    assert len(worker.scans()) > asked, 'the 1D result of the old engine is stale'


def test_the_hourly_scan_runs_once_per_data_version_across_instances_and_takes_over_a_stale_claim(settings, store, worker, database, monkeypatch):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    worker.state = publication(h4=None)
    version = pattern_scan.data_version('1D', PRICE, None)

    async def go():
        beta, live = scans_of(settings, store, worker), scans_of(settings, store, worker, site='live')
        try:
            # another instance holds a fresh claim: this one scans nothing
            assert beta.results.claim('1D', 'strict', version, 'hourly') is not None
            assert await live.hourly(WEEKDAY) == {'scanned': [], 'failed': []} and worker.scans() == []
            # a claim no result followed for CLAIM_STALE_MINUTES is taken over
            db(store, "UPDATE edge_bff.pattern_scan_results SET claimed_at = now() - interval '31 minutes'")
            assert await live.hourly(WEEKDAY) == {'scanned': ['1D'], 'failed': []}
            assert rows_of(database, 'SELECT site, state FROM edge_bff.pattern_scan_results') == [('live', 'done')]
            # both at once on a new version: one scan, one stored result, one event
            worker.state = publication(price='9' * 64, h4=None, finished='2026-10-28T13:03:23Z')
            worker.running = True
            threading.Timer(0.3, lambda: setattr(worker, 'running', False)).start()
            n = len([x for x in worker.scans() if x['method'] == 'POST'])
            a, b = await asyncio.gather(beta.hourly(WEEKDAY), live.hourly(WEEKDAY))
            assert sorted(a['scanned'] + b['scanned']) == ['1D']
            assert len([x for x in worker.scans() if x['method'] == 'POST']) == n + 1, 'one scan for the new version'
            assert rows_of(database, 'SELECT count(*) FROM edge_bff.pattern_scan_events')[0][0] == 2
            assert rows_of(database, "SELECT count(*) FROM edge_bff.pattern_scan_results WHERE data_version = %s",
                           (pattern_scan.data_version('1D', '9' * 64, None),))[0][0] == 1
        finally:
            await beta.aclose()
            await live.aclose()
    run(go())


def test_a_failed_hourly_scan_gives_its_claim_back_and_a_worker_behind_is_asked_again(settings, store, worker, database, monkeypatch):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    worker.state = publication(h4=None)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            worker.answers['/v1/patterns'] = (500, {'error': {'code': 'INTERNAL_ERROR'}}, None)
            assert await s.hourly(WEEKDAY) == {'scanned': [], 'failed': [{'timeframe': '1D', 'error': 'PatternScanError'}]}
            assert rows_of(database, 'SELECT count(*) FROM edge_bff.pattern_scan_results')[0][0] == 0, 'the claim given back'
            worker.answers.clear()
            # the worker still holds the publication before the one terminal-api names: asked again until it has the new one
            old = publication(h4=None)
            worker.state = publication(price='9' * 64, h4=None, finished='2026-10-28T13:03:23Z')
            worker.behind = old
            threading.Timer(0.3, lambda: setattr(worker, 'behind', None)).start()
            assert await s.hourly(WEEKDAY) == {'scanned': ['1D'], 'failed': []}
            assert rows_of(database, 'SELECT data_version FROM edge_bff.pattern_scan_results')[0][0] == pattern_scan.data_version('1D', '9' * 64, None)
        finally:
            await s.aclose()
    run(go())


def test_the_loop_runs_where_the_tab_is_served_with_its_switch(settings, store, worker):
    assert scans_of(settings, store, worker).start_loop() is not None
    assert scans_of(settings, store, worker, pattern_scan_loop_enabled=False).start_loop() is None
    assert scans_of(settings, store, worker, site='live').start_loop() is None, 'a lab tab: the beta only'


# ---- the port (CP57) and what is kept ---------------------------------------------------------------------------------

def test_new_patterns_are_those_first_seen_or_confirmed_after_the_previous_scans_newest_bar():
    rows = [row('A', '1D', 'a', 'forming', '2026-10-27'), row('B', '1D', 'b', 'forming', '2026-10-26'),
            row('C', '1D', 'c', 'confirmed', '2026-10-20', '2026-10-27'), row('D', '1D', 'd', 'reached', '2026-10-10', '2026-10-27'),
            row('E', '1D', 'e', 'failed', '2026-10-27', '2026-10-27'), row('F', '1D', 'f', 'awaiting', '2026-10-27'),
            row('G', '1D', 'g', 'expired', '2026-10-27'), row('H', '1D', 'h', 'confirmed', '2026-10-01', '2026-10-26')]
    got = pattern_scan.new_patterns(rows, '2026-10-27', '2026-10-26')
    assert [(x['change'], x['ticker']) for x in got] == [('forming', 'A'), ('confirmed', 'C'), ('confirmed', 'D'), ('forming', 'F')]
    assert set(got[0]) == {'change', *pattern_scan.NEW_FIELDS}
    # the first scan: those of its newest bar
    assert [x['ticker'] for x in pattern_scan.new_patterns(rows, '2026-10-27', None)] == ['A', 'C', 'D', 'F']
    # intraday keys compare as text
    assert [x['ticker'] for x in pattern_scan.new_patterns([row('I', '1h', 'i', 'forming', '2026-10-27 10:00')], '2026-10-27 10:00', '2026-10-27 09:00')] == ['I']


def test_every_stored_scan_writes_its_event_and_the_newest_two_results_are_kept(app, worker, database):
    c = app
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
    ev = rows_of(database, 'SELECT event_id, result_id, previous_result_id, timeframe, profile, new_count, event FROM edge_bff.pattern_scan_events')
    assert len(ev) == 1
    event = ev[0][6]
    assert (ev[0][3], ev[0][4], ev[0][2]) == ('1D', 'strict', None)
    assert event['kind'] == 'pattern_scan.finished' and event['schema_version'] == 1 and event['previous'] is None
    scan = event['scan']
    assert scan['id'] == f'ps_{ev[0][1]}' and scan['timeframe'] == '1D' and scan['profile'] == 'strict' and scan['source'] == 'screen'
    assert scan['data_version'] == pattern_scan.data_version('1D', PRICE, None) and scan['as_of'] == '2026-10-27'
    assert scan['result'] == {'table': 'edge_bff.pattern_scan_results', 'result_id': ev[0][1],
                              'route': '/api/pattern-scan/v1/stored?timeframes=1D&profile=strict'}
    assert [(x['change'], x['ticker'], x['tf'], x['type'], x['dir'], x['stage'], x['breakout'], x['target'], x['invalidation'], x['t_seen'])
            for x in event['new']] == [('forming', 'AAAA', '1D', 'double_bottom', 1, 'forming', 110, 130, 90, '2026-10-27')]
    # two more publications: each its event against the one before; only the newest two results stay
    for k, (price, day) in enumerate((('7' * 64, '2026-10-28'), ('8' * 64, '2026-10-29'))):
        worker.state = publication(price=price, finished=f'{day}T13:03:23Z')
        AS_OF['1D'] = day
        worker.rows['1D'] = [row('AAAA', '1D', 'p1', 'forming', '2026-10-27'), row('NEW', '1D', f'n{k}', 'forming', day),
                             row('CNF', '1D', f'c{k}', 'confirmed', '2026-10-20', day)]
        c.app.state.pattern_scan.state_at = -1e18
        assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
    AS_OF['1D'] = '2026-10-27'
    kept = rows_of(database, "SELECT as_of FROM edge_bff.pattern_scan_results WHERE state='done' ORDER BY as_of")
    assert kept == [('2026-10-28',), ('2026-10-29',)]
    last = rows_of(database, 'SELECT previous_result_id, event FROM edge_bff.pattern_scan_events ORDER BY event_id DESC LIMIT 1')[0]
    assert last[1]['previous']['as_of'] == '2026-10-28'
    assert [(x['change'], x['ticker']) for x in last[1]['new']] == [('forming', 'NEW'), ('confirmed', 'CNF')], 'AAAA is not new'
    store = c.app.state.pattern_scan.results
    assert [e['event_id'] for e in store.events(after=1)] == [2, 3] and store.events(after=3) == []


class Consumer:
    """A consumer of the port: answers `status`, keeps what it received."""

    def __init__(self):
        self.got, self.status = [], 200
        consumer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get('content-length') or 0))
                consumer.got.append(({k.lower(): v for k, v in self.headers.items()}, body))
                self.send_response(consumer.status)
                self.send_header('Content-Length', '0')
                self.end_headers()
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}/pattern-events'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()


def test_the_port_sends_each_event_once_signed_and_retries_a_failure(settings, store, worker, database):
    consumer = Consumer()

    async def go():
        s = scans_of(settings, store, worker, pattern_scan_event_url=consumer.url, pattern_scan_event_key=EVENT_KEY)
        off = scans_of(settings, store, worker)
        try:
            worker.state = publication(h4=None)
            assert await s.hourly(WEEKDAY) == {'scanned': ['1D'], 'failed': []}
            assert await off.deliver() == 0 and consumer.got == [], 'no consumer configured: stored only'
            consumer.status = 503
            assert await s.deliver() == 0 and len(consumer.got) == 1
            attempts, due, error = rows_of(database, 'SELECT attempts, next_attempt_at > now(), last_error FROM edge_bff.pattern_scan_events')[0]
            assert (attempts, due, error) == (1, True, 'status 503')
            assert await s.deliver() == 0 and len(consumer.got) == 1, 'not before its backoff'
            db(store, 'UPDATE edge_bff.pattern_scan_events SET next_attempt_at = now()')
            consumer.status = 204
            assert await s.deliver() == 1
            headers, body = consumer.got[-1]
            stamp, eid = headers['x-edge-event-timestamp'], headers['x-edge-event-id']
            want = 'v1=' + hmac.new(EVENT_KEY.encode(), f'{eid}.{stamp}.'.encode() + body, hashlib.sha256).hexdigest()
            assert headers['x-edge-event-signature'] == want and headers['content-type'] == 'application/json'
            sent = json.loads(body)
            assert sent['event_id'] == int(eid) and sent['kind'] == 'pattern_scan.finished' and sent['scan']['timeframe'] == '1D'
            assert rows_of(database, 'SELECT delivered_at IS NOT NULL, last_error FROM edge_bff.pattern_scan_events')[0] == (True, None)
            assert await s.deliver() == 0 and len(consumer.got) == 2, 'once'
        finally:
            await s.aclose()
            await off.aclose()
    try:
        run(go())
    finally:
        consumer.close()


def test_the_migration_grants_the_runtime_role_its_work_and_the_housekeeping_purges_old_events(store, database):
    with psycopg.connect(database, autocommit=True) as c:
        for t in ('edge_bff.pattern_scan_results', 'edge_bff.pattern_scan_events'):
            assert c.execute("SELECT has_table_privilege('edge_bff_runtime', %s, 'SELECT, INSERT, UPDATE, DELETE')", (t,)).fetchone()[0]
            assert not c.execute("SELECT has_table_privilege('edge_bff_runtime', %s, 'TRUNCATE')", (t,)).fetchone()[0]
        with pytest.raises(psycopg.errors.CheckViolation):
            c.execute("INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site) VALUES ('1D', 'strict', 'XYZ', 'running', 'hourly', 'beta')")
        with pytest.raises(psycopg.errors.CheckViolation):     # 20261218_020: 1D, 4h, 1h and 15m, nothing else
            c.execute("INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site) VALUES ('5m', 'strict', %s, 'running', 'hourly', 'beta')", ('0' * 32,))
        for t in ('pattern_scan_results', 'pattern_scan_events'):
            assert "'15m'" in c.execute("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = %s", (f'{t}_timeframe_check',)).fetchone()[0]
        with pytest.raises(psycopg.errors.CheckViolation):     # a done row carries its result
            c.execute("INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site) VALUES ('1D', 'strict', %s, 'done', 'hourly', 'beta')", ('0' * 32,))
        c.execute("INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site) VALUES ('1D', 'strict', %s, 'running', 'hourly', 'beta')", ('0' * 32,))
        with pytest.raises(psycopg.errors.UniqueViolation):     # one row per data version: the hourly scan's claim
            c.execute("INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site) VALUES ('1D', 'strict', %s, 'running', 'hourly', 'live')", ('0' * 32,))
        for age in (100, 1):
            c.execute('''INSERT INTO edge_bff.pattern_scan_events (created_at, result_id, timeframe, profile, data_version, as_of, published_at,
                source, site, new_count, event) VALUES (now() - make_interval(days => %s), 1, '1D', 'strict', %s, '2026-10-27', now(), 'hourly',
                'beta', 0, '{}')''', (age, '0' * 32))
    assert 'pattern_scan_events' in store_module.PURGES
    assert store.purge('pattern_scan_events', 100) == 1
    assert rows_of(database, "SELECT count(*) FROM edge_bff.pattern_scan_events")[0][0] == 1


def test_the_settings_the_worker_and_the_port_need_are_checked(settings):
    """PATTERN_WORKER_URL / PATTERN_WORKER_KEY and PATTERN_SCAN_EVENT_URL / PATTERN_SCAN_EVENT_KEY are set together or not
    at all, each key at least 32 characters; the consumer's address is http(s) with a host and no credentials (the worker's
    address is held to the site's private pattern-worker outside local by config.backend_problem, the other workers' rule).
    Each error names the variable, never its value."""
    ok = dataclasses.replace(settings, pattern_worker_url='http://pattern-worker.railway.internal:8080', pattern_worker_key=KEY,
                             pattern_scan_event_url='https://consumer.example/pattern-events', pattern_scan_event_key=EVENT_KEY)
    ok.validate()
    for over, words in (({'pattern_worker_key': ''}, 'PATTERN_WORKER_URL and PATTERN_WORKER_KEY are set together'),
                        ({'pattern_worker_key': 'short'}, 'PATTERN_WORKER_KEY must be at least 32'),
                        ({'pattern_scan_event_key': ''}, 'PATTERN_SCAN_EVENT_URL and PATTERN_SCAN_EVENT_KEY are set together'),
                        ({'pattern_scan_event_key': 'short'}, 'PATTERN_SCAN_EVENT_KEY must be at least 32'),
                        ({'pattern_scan_event_url': 'ftp://consumer.example/x'}, 'PATTERN_SCAN_EVENT_URL must be an http or https'),
                        ({'pattern_scan_event_url': 'https://u:p@consumer.example/x'}, 'must not hold a user name or password'),
                        ({'pattern_scan_event_url': '${{consumer.URL}}'}, 'did not resolve')):
        with pytest.raises(ValueError, match=words) as e:
            dataclasses.replace(ok, **over).validate()
        assert KEY not in str(e.value) and EVENT_KEY not in str(e.value)
