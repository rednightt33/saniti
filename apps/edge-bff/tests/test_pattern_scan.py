"""EXEC-CHART-PATTERNS F3, CP55 B, CP56, CP57: Pattern Scan in edge-bff (app/pattern_scan.py; verification/pattern_scan/
CONTRACT.md sections 3-5) against a fake pattern-worker that is a real local HTTP server speaking the worker's routes
(apps/pattern-worker: one scan per timeframe, its result naming its data version) and answering terminal-api's GET /state
(the publication's xsection index the data versions are read from). It checks: the session, the tab's access (lab: the
live site 404, a plan without the tab 403, the beta's admin through), CSRF on the scan, the checks by field; a Screen of
the timeframes whose stored result is not of the newest data scanned at the worker one timeframe at a time and stored,
then answered at once from the stored results without the worker; GET /stored, which never reaches the worker (PS-R12:
opening the page wakes nothing, only a Screen does, and a Screen starts a sleeping worker through the wake transport); a
worker still loading answered 202 and asked again; the worker's refusals relayed; the scheduled scans (PS-R13: at 11:00
and 15:00 WIB on the exchange's days, every timeframe, Strict then Loose, only what is not of the newest data and engine,
once per data version with two instances, a slot missed while edge-bff restarted run once at start and never twice, where
the tab is served); the port's events (the patterns new since the previous scan, signed delivery, retry); the newest two
results kept; the migration's grants. The fake's answers are small test documents, not market data."""
import asyncio
import dataclasses
from datetime import datetime, timedelta, timezone
import gzip
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
import secrets
import threading
import time
import zlib
from urllib.parse import parse_qs, urlsplit

import psycopg
import pytest
from fastapi.testclient import TestClient

import httpx

from app import pattern_scan, store as store_module, wake
from app.main import create_app
from app.principal import Principal, switch_off_principal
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
ROUTES = (('POST', '/api/pattern-scan/v1/scan', {'timeframes': ['1D'], 'profile': 'strict'}),
          ('GET', '/api/pattern-scan/v1/scan/' + '0' * 32, None),
          ('GET', '/api/pattern-scan/v1/stored?timeframes=1D&profile=strict', None),
          ('GET', '/api/pattern-scan/v1/candles?profile=strict&1D=AAAA', None))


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

    def __init__(self, port=0):
        self.lock, self.calls, self.answers, self.running, self.ready, self.behind = threading.Lock(), [], {}, False, True, None
        self.candles = {}                                                # {tf: {ticker: pack}} its results carry (CP241)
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
                return self.send(404, {'error': {'code': 'NOT_FOUND', 'message': 'No such route.'}})

            def do_GET(self):
                self.handle_one('GET')

            def do_POST(self):
                self.handle_one('POST')

        self.keys = {}
        self.server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def result(self, tf, profile):
        st = self.behind or self.state
        x = st['xsection']
        return {'profile': profile, 'engine': self.engine, 'published_at': st['finished_at'],
                'timeframes': {tf: {'as_of': AS_OF[tf], 'stocks': 3, 'scanned': 3, 'skipped': [], 'finished_at': '2026-10-27T13:05:00.000Z',
                                    'data_version': pattern_scan.data_version(tf, x['price']['sha256'], None if tf == '1D' else x[f'intraday-{tf}']['sha256'])}},
                'patterns': self.rows[tf], **({'candles': {tf: self.candles[tf]}} if tf in self.candles else {})}

    def scans(self, path_prefix='/v1/patterns'):
        return [c for c in self.calls if c['path'].startswith(path_prefix)]

    def reached(self):
        """The calls that reached the worker (any route of it, /ready and /health included), not terminal-api's /state."""
        return [c for c in self.calls if not c['path'].startswith('/api/terminal/')]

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
    with psycopg.connect(database, autocommit=True) as c:
        c.execute('TRUNCATE edge_bff.pattern_scan_candles, edge_bff.pattern_scan_results, edge_bff.pattern_scan_events RESTART IDENTITY')
    yield


@pytest.fixture(autouse=True)
def build(monkeypatch):
    """CP212: the engine this build was made with is the fake worker's, as after every deploy of the two together."""
    monkeypatch.setattr(pattern_scan, 'built_engine', lambda: 'cp-0.1.0')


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
    assert set(first['timeframes'].values()) == {0.4}, 'each timeframe names its share (CP246)'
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
             c.get('/api/pattern-scan/v1/stored?timeframes=1D&profile=strict')]
    assert [r.status_code for r in seen] == [202, 200, 200, 200], [r.text for r in seen]
    assert any(x['path'] == '/api/terminal/v1/state' for x in worker.calls), 'the state was read'
    assert seen[1].json()['result']['timeframes']['1D']['data_version'] == pattern_scan.data_version('1D', PRICE, None)
    assert [r.request.url.path for r in seen if planted in r.text or 'railway.internal' in r.text] == []


def test_opening_the_page_never_reaches_the_worker_only_a_screen_does(app, worker):
    """PS-R12 (the user 2026-12-18: "visiting the pattern scan page harusnya tidak membangunkan worker. hanya melakukan klik
    screen now (1) yang akan membangunkan dan menjalankan screen"): GET /stored, the page's first request, reads PostgreSQL
    and terminal-api's /state only, never the worker (no /ready, no scan, not in the background either); a Screen of data
    not yet scanned reaches it; a Screen of data already scanned is answered from storage without it (CP72 (c), option 1)."""
    c, path = app, '/api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict'
    for _ in range(3):
        r = c.get(path)
        assert r.status_code == 200 and r.json()['state'] == 'none'
    time.sleep(0.3)                                      # a wake sent in the background would have reached the worker by now
    assert worker.reached() == [], 'opening the page wakes nothing'
    screen = {'timeframes': ['1D', '4h'], 'profile': 'strict'}
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json=screen).status_code == 200
    assert [(x['method'], x['path']) for x in worker.reached()] == [('POST', '/v1/patterns')] * 2, 'the Screen asks the worker'
    n = len(worker.reached())
    r = c.get(path)
    assert r.status_code == 200 and r.json()['state'] == 'done' and r.json()['stored']['4h']['fresh'] is True
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json=screen).status_code == 200
    time.sleep(0.3)
    assert len(worker.reached()) == n, 'the stored results answer the page and a Screen of the same data'
    assert not hasattr(pattern_scan, 'WARMER') and not hasattr(pattern_scan.PatternScan, 'warm')


def test_a_screen_starts_a_sleeping_worker_through_the_wake_transport(settings, store, worker, monkeypatch):
    """PS-R12: the Screen is what wakes the worker. A sleeping worker (Railway Serverless) refuses the connection; the
    client's wake transport (app/wake.py async_transport, used by the worker client of app/screener.py) probes its /health
    until it answers, then sends the Screen's call once more. Here the worker starts listening at the first wait before a
    probe, so only after the Screen's call was refused (ERRORS M945: a timer of half a second raced the app's start on a
    slow CI runner, and the worker was already up when the Screen called)."""
    import socket
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        port = probe.getsockname()[1]
    started = []

    async def first_wait_starts_it(delay):
        if not started:
            started.append(FakeWorker(port=port))
        await asyncio.sleep(delay)
    monkeypatch.setattr(wake, 'async_transport', lambda service, idle_close_s=None, **kw: wake.AsyncWakeTransport(
        httpx.AsyncHTTPTransport(**kw), service, delays=(0.2,) * 15, sleep=first_wait_starts_it))
    site = dataclasses.replace(with_worker(settings, worker), pattern_worker_url=f'http://127.0.0.1:{port}')
    try:
        with TestClient(create_app(site, store, FakeOrc())) as c:
            h = login(c)
            r = c.post('/api/pattern-scan/v1/scan', headers=h, json={'timeframes': ['1D'], 'profile': 'strict'})
            assert r.status_code == 200, r.text
            assert r.json()['result']['timeframes']['1D']['data_version'] == pattern_scan.data_version('1D', PRICE, None)
            (woken,) = started
            paths = [(x['method'], x['path']) for x in woken.calls]
            assert ('GET', '/health') in paths and paths[-1] == ('POST', '/v1/patterns'), paths
            assert worker.reached() == [], 'the awake fake served terminal-api only'
    finally:
        for w in started:
            w.close()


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


def test_a_key_this_process_does_not_hold_is_404(app, worker):
    c = app
    r = c.get('/api/pattern-scan/v1/scan/' + '0' * 32)
    assert r.status_code == 404 and (r.json()['error']['code'], r.json()['error']['field']) == ('NOT_FOUND', 'key')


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
    assert worker.scans() == []


def test_bodies_keys_and_timeframes_are_refused_by_field_before_the_worker(app, worker):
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
    r = c.post('/api/pattern-scan/v1/scan', headers={**c.h, 'Content-Type': 'application/json'}, content=b'{"timeframes": NaN}')
    assert r.status_code == 422 and r.json()['error']['field'] == 'body'
    for key in ('XYZ', 'abc', 'A' * 32, '0' * 65):
        r = c.get(f'/api/pattern-scan/v1/scan/{key}')
        assert r.status_code == 422 and (r.json()['error']['code'], r.json()['error']['field']) == ('INVALID_INPUT', 'key'), key
    assert worker.scans() == []


def test_the_workers_refusals_are_relayed_in_the_contract_shape(app, worker):
    c = app
    unavailable = {'code': 'TIMEFRAME_UNAVAILABLE', 'field': 'timeframes', 'message': 'This publication does not serve the 4h bars; choose among 1D.',
                   'details': {'timeframes': ['4h'], 'served': ['1D']}}
    worker.answers['/v1/patterns'] = (400, {'error': unavailable}, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['4h'], 'profile': 'strict'})
    assert r.status_code == 400 and r.json() == {'error': unavailable}
    # the worker's own 504 TIMEOUT at its status
    screen = {'timeframes': ['1D'], 'profile': 'strict'}
    worker.answers['/v1/patterns'] = (504, {'error': {'code': 'TIMEOUT', 'message': 'The request took longer than the 20000 ms limit.'}}, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json=screen)
    assert r.status_code == 504 and r.json()['error']['code'] == 'TIMEOUT'
    # anything outside the worker's API: 503 PATTERN_SCAN_UNAVAILABLE, naming the way out
    for answer in ((500, {'error': {'code': 'INTERNAL_ERROR', 'message': 'The worker failed; the error is in its log.'}}, None),
                   (418, {'error': {'code': 'TEAPOT', 'message': 'no'}}, None), (422, {'error': {'code': 'LIMIT_EXCEEDED'}}, None),
                   (200, b'{"state": NaN', None), (401, {'error': {'code': 'UNAUTHORIZED'}}, None)):
        worker.answers['/v1/patterns'] = answer
        r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json=screen)
        assert r.status_code == 503 and r.json() == {'error': {'code': 'PATTERN_SCAN_UNAVAILABLE',
                                                               'message': pattern_scan.MESSAGES['PATTERN_SCAN_UNAVAILABLE']}}, (answer, r.text)
    # a finished scan that is not a stored result's shape (not one timeframe with its data version) is outside the API
    worker.answers.pop('/v1/patterns')
    worker.answers['/v1/patterns'] = (200, {'state': 'done', 'key': '1' * 32, 'result': {'profile': 'strict', 'timeframes': {}, 'patterns': []}}, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'loose'})
    assert r.status_code == 503 and r.json()['error']['code'] == 'PATTERN_SCAN_UNAVAILABLE'


def test_without_a_worker_the_scan_is_switched_off_and_the_stored_results_stay_readable(settings, store, worker, database):
    with TestClient(create_app(dataclasses.replace(settings, terminal_url=worker.url, terminal_proxy_key=PROXY), store, FakeOrc())) as c:
        h = login(c)
        for method, path, body in ROUTES[:2]:
            r = call(c, method, path, body, h)
            want = 404 if '/scan/' in path else 503
            assert r.status_code == want, (path, r.text)
            if want == 503:
                assert r.json() == {'error': {'code': 'PATTERN_SCAN_DISABLED', 'message': pattern_scan.MESSAGES['PATTERN_SCAN_DISABLED']}}
        assert c.app.state.pattern_scan.start_loop() is None, 'no loop without a worker'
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


def test_on_the_live_site_the_tab_is_a_plans_and_its_scans_run(settings, store, worker):
    """Released (EXEC-LIVE-PARITY stage 3): the live site serves the tab, so its loop runs (a slot the other site handled is left, by the table), and
    a visitor and an account without the tab are refused before the worker is asked."""
    site = dataclasses.replace(with_worker(live_of(settings), worker), prelaunch_enabled=False)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        assert c.app.state.pattern_scan.served() is True
        make_user(store, 'free', 'free-password')
        h = sign_in(c, 'free', 'free-password')
        before = len(worker.calls)
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code == 403 and r.json()['error']['details']['capability'] == 'pattern_scan.view', (path, r.status_code, r.text)
        assert len(worker.calls) == before


def test_on_the_beta_a_plan_without_the_tab_is_refused_and_the_admin_reaches_it(settings, store, worker):
    beta = with_worker(dataclasses.replace(settings, multiuser=True, code_secret='c' * 40, mfa_key='m' * 40), worker)
    with TestClient(create_app(beta, store, FakeOrc())) as c:
        assert c.app.state.pattern_scan.served() is True
        u = make_user(store, 'payer', 'payer-password')                              # the default plan
        h = sign_in(c, 'payer', 'payer-password')
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', (path, r.text)
        assert worker.scans() == []
        subscribe(store, u['user_id'], 'paid')                                       # 20261227_070: the paid plan opens it
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code in (200, 202) or (r.status_code == 404 and '/scan/' in path), (path, r.status_code, r.text)
        c.cookies.clear()
        make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for method, path, body in ROUTES:
            r = call(c, method, path, body, h)
            assert r.status_code in (200, 202) or (r.status_code == 404 and '/scan/' in path), (path, r.status_code, r.text)


# ---- the scheduled scans (PS-R13; CP56 (b)) ---------------------------------------------------------------------------

def at(day, hour, minute=0, second=30):
    """A moment of December 2026 in WIB (the 14th is a Monday; the 19th a Saturday). Every one is before the database's own
    clock, which writes claimed_at, so a row written in a test is claimed after every slot here (ran_at moves it back)."""
    return datetime(2026, 12, day, hour, minute, second, tzinfo=pattern_scan.WIB)


def ran_at(database, when):
    """Every row as if it had been claimed or marked at `when` (a slot's run), so a later slot finds it handled before it."""
    with psycopg.connect(database, autocommit=True) as c:
        c.execute('UPDATE edge_bff.pattern_scan_results SET claimed_at = %s', (when,))


def posts(worker, since=0):
    return [x['body'] for x in worker.scans()[since:] if x['method'] == 'POST']


def scans_of(settings, store, worker, **over):
    s = pattern_scan.PatternScan(with_worker(settings, worker, **over), store)
    s.owner = lambda: switch_off_principal(settings, settings.owner)
    return s


def test_the_schedule_is_its_times_wib_on_exchange_days_and_a_slot_of_an_earlier_day_is_never_due():
    """PS-R13, CP72 (a) (the user 2026-12-18: "setiap jam 11 dan setiap jam 3", "yes"; 20:30 since 2026-12-27, UD929): the slot
    due is the latest of 11:00, 15:00 and 20:30 WIB that has passed today, Monday to Friday; none before 11:00 (yesterday's last is not caught up) and
    none on a weekend."""
    assert pattern_scan.SCHEDULE_WIB == ('11:00', '15:00', '20:30')
    due = pattern_scan.due_slot
    assert due(at(17, 10, 59, 59)) is None
    assert due(at(17, 11, 0, 0)) == at(17, 11, 0, 0) and due(at(17, 14, 59)) == at(17, 11, 0, 0)
    assert due(at(17, 15, 0, 0)) == at(17, 15, 0, 0) and due(at(17, 20, 29)) == at(17, 15, 0, 0)
    assert due(at(17, 20, 30, 0)) == at(17, 20, 30, 0) and due(at(17, 23, 59)) == at(17, 20, 30, 0)
    assert due(at(19, 12)) is None and due(at(20, 16)) is None, 'Saturday, Sunday'
    assert due(at(21, 9)) is None, "Monday before 11:00: Friday's last is not due"
    assert due(datetime(2026, 12, 17, 4, 0, tzinfo=timezone.utc)) == at(17, 11, 0, 0), 'the WIB clock decides'


def test_the_scheduled_scan_scans_every_timeframe_strict_then_loose_only_what_changed_and_only_at_its_times(settings, store, worker, database, monkeypatch):
    """PS-R13 (the user 2026-12-18: "Scan juga bukan dilakukan per jam, tapi dilakukan setiap jam 11 dan setiap jam 3");
    CP72 (b) "seluruh", confirmed "yes": every timeframe the publication serves, Strict and Loose (Strict first); a
    (timeframe, profile) whose newest result is of the newest data and engine is not asked of the worker, so a slot whose
    data did not change wakes nothing (an exchange holiday)."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert await s.scheduled(at(19, 11, 30)) == {'skipped': 'not_an_exchange_day'}
            assert await s.scheduled(at(16, 10, 59)) == {'skipped': 'outside_schedule'}
            assert worker.calls == [], 'neither terminal-api nor the worker outside the schedule'
            worker.running = True
            threading.Timer(0.3, lambda: setattr(worker, 'running', False)).start()
            assert await s.scheduled(at(16, 11)) == {'slot': '2026-12-16 11:00', 'failed': [],
                                                      'scanned': ['1D/strict', '4h/strict', '1D/loose', '4h/loose']}
            assert [p['profile'] for p in posts(worker)] == ['strict', 'strict', 'loose', 'loose'], 'Strict first'
            assert sorted((p['timeframes'][0], p['profile']) for p in posts(worker)) == [('1D', 'loose'), ('1D', 'strict'), ('4h', 'loose'), ('4h', 'strict')]
            assert rows_of(database, "SELECT timeframe, profile, source, state FROM edge_bff.pattern_scan_results ORDER BY timeframe, profile") == \
                [('1D', 'loose', 'hourly', 'done'), ('1D', 'strict', 'hourly', 'done'), ('4h', 'loose', 'hourly', 'done'), ('4h', 'strict', 'hourly', 'done')]
            # the same slot again (a restart, another instance): handled, read from the table; the worker not asked
            n = len(worker.scans())
            assert await s.scheduled(at(16, 11, 40)) == {'slot': '2026-12-16 11:00', 'scanned': [], 'failed': [],
                                                          'already': ['1D/strict', '4h/strict', '1D/loose', '4h/loose']}
            # the next slot with nothing changed: terminal-api is read, the worker is not asked
            ran_at(database, at(16, 11, 1))
            assert await s.scheduled(at(16, 15)) == {'slot': '2026-12-16 15:00', 'scanned': [], 'failed': []}
            assert len(worker.scans()) == n and worker.calls[-1]['path'] == '/api/terminal/v1/state'
            # a new 1h file: only 1h, both profiles
            ran_at(database, at(16, 15, 1))
            worker.state = publication(h1=H1, finished='2026-10-27T15:03:23Z')
            assert await s.scheduled(at(17, 11)) == {'slot': '2026-12-17 11:00', 'scanned': ['1h/strict', '1h/loose'], 'failed': []}
            assert posts(worker, n) == [{'timeframes': ['1h'], 'profile': 'strict'}, {'timeframes': ['1h'], 'profile': 'loose'}]
        finally:
            await s.aclose()
    run(go())


def test_a_slot_missed_while_edge_bff_restarted_runs_once_at_start_and_a_restart_never_runs_a_slot_twice(settings, store, worker, database, monkeypatch):
    """PS-R13, the missed-run rule: the loop that starts after a slot runs it once; whether a (timeframe, profile) was run
    for the slot is read from the table (a result claimed or marked since the slot began, or a live claim), never from the
    process, so a restart after the slot ran asks the worker nothing, even when the data changed after the slot (that data
    is the next slot's), also when the slot found every result fresh (each one marked for it)."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    worker.state = publication(h4=None)                  # 1D only: (1D, strict) and (1D, loose)

    async def go():
        s, clock = scans_of(settings, store, worker), [at(16, 10, 30)]

        async def start_and_tick():
            loop = pattern_scan.PatternScanLoop(s, clock=lambda: clock[0])   # a process that has just started
            task = await loop.once()
            if task is not None:
                await task
            return loop
        try:
            assert (await start_and_tick()).task is None and worker.calls == [], 'before 11:00: nothing'
            # edge-bff restarted over 11:00: the loop that starts at 11:20 runs the missed slot once
            clock[0] = at(16, 11, 20)
            loop = await start_and_tick()
            assert sorted((p['timeframes'][0], p['profile']) for p in posts(worker)) == [('1D', 'loose'), ('1D', 'strict')]
            n = len(worker.scans())
            clock[0] = at(16, 11, 25)
            assert await loop.once() is loop.task and len(worker.scans()) == n, 'the next tick of the same slot: nothing'
            # new data after the slot, and edge-bff restarts again: the slot is not run twice, the new data waits for 15:00
            worker.state = publication(price='7' * 64, h4=None, finished='2026-10-28T13:03:23Z')
            s.state_at = -1e18
            clock[0] = at(16, 11, 40)
            await start_and_tick()
            assert len(worker.scans()) == n, 'handled since 11:00, read from the table'
            # 15:00: the new data, once
            ran_at(database, at(16, 11, 21))
            clock[0] = at(16, 15, 0, 20)
            await start_and_tick()
            assert len(posts(worker, n)) == 2
            n = len(worker.scans())
            # the next slot finds every result fresh: each one marked for the slot, the worker not asked; new data at 11:30
            # and a restart at 11:40 do not scan it either
            ran_at(database, at(16, 15, 1))
            clock[0] = at(17, 11, 0, 20)
            await start_and_tick()
            assert len(worker.scans()) == n
            worker.state = publication(price='8' * 64, h4=None, finished='2026-10-29T13:03:23Z')
            s.state_at = -1e18
            clock[0] = at(17, 11, 40)
            await start_and_tick()
            assert len(worker.scans()) == n, 'the slot found them fresh and marked them'
        finally:
            await s.aclose()
    run(go())


def test_the_loop_runs_each_slot_once_in_a_task_of_its_own_while_the_port_keeps_its_tick():
    """The slot's scan runs in a task of its own, so the port's delivery goes on every tick while it runs (a run of
    both profiles can take many minutes); one slot's run at a time; a stopped loop stops a running one."""
    ticks = []

    class Scans:
        class candles:                                          # CP241: filled at the tick, beside the slot's scan
            @staticmethod
            async def refresh():
                ticks.append('candles')

        settings = dataclasses.make_dataclass('S', [('site', str)])('beta')

        def __init__(self):
            self.delivered, self.runs, self.gate = 0, [], asyncio.Event()

        async def deliver(self):
            self.delivered += 1

        async def scheduled(self, now):
            self.runs.append(now)
            await self.gate.wait()
            return {'slot': pattern_scan.due_slot(now).strftime('%Y-%m-%d %H:%M'), 'scanned': [], 'failed': []}

    async def go():
        scans, clock = Scans(), [at(16, 10, 59)]
        loop = pattern_scan.PatternScanLoop(scans, clock=lambda: clock[0])
        assert await loop.once() is None and scans.runs == []
        clock[0] = at(16, 11, 0, 5)
        first = await loop.once()
        await asyncio.sleep(0)
        assert scans.runs == [at(16, 11, 0, 5)] and not first.done()
        clock[0] = at(16, 15, 0, 5)                       # the 11:00 run still going at 15:00: one run at a time
        assert await loop.once() is first and len(scans.runs) == 1 and scans.delivered == 3
        scans.gate.set()
        await first
        second = await loop.once()                        # the 15:00 slot now
        await second
        assert scans.runs == [at(16, 11, 0, 5), at(16, 15, 0, 5)] and scans.delivered == 4
        assert await loop.once() is second and len(scans.runs) == 2
        # a shutdown stops a running slot's scan with the loop
        scans.gate.clear()
        clock[0] = at(17, 11, 0, 5)
        runner = asyncio.create_task(loop.run())
        await asyncio.sleep(0.05)
        assert len(scans.runs) == 3 and not loop.task.done()
        loop.stop()
        runner.cancel()
        await asyncio.gather(runner, return_exceptions=True)
        assert loop.task.cancelled()
    run(go())


def test_15m_is_a_timeframe_of_the_scan_and_the_scheduled_scans(app, settings, store, worker, database, monkeypatch):
    """EXEC-CHART-PATTERNS PS-R3, CP63 (the user 2026-12-18: "15"; decided: the worker loads intraday-15m, the scheduled
    scans scan 15m too): a publication with an intraday-15m file serves 15m; a Screen of it is the worker's 15m scan,
    stored (migration 20261218_020); /stored takes it; the scheduled scan scans it when its file changes."""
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
    # the scheduled scan: 1h and 15m Strict stored by the Screen within the slot (handled), the rest scanned; a new 15m file:
    # only 15m again, at the next slot

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert await s.scheduled(at(16, 11)) == {'slot': '2026-12-16 11:00', 'failed': [], 'already': ['1h/strict', '15m/strict'],
                                                      'scanned': ['1D/strict', '4h/strict', '1D/loose', '4h/loose', '1h/loose', '15m/loose']}
            n = len(worker.scans())
            ran_at(database, at(16, 11, 1))
            worker.state = publication(h1=H1, m15='9' * 64, finished='2026-10-27T15:48:00Z')
            assert await s.scheduled(at(16, 15)) == {'slot': '2026-12-16 15:00', 'scanned': ['15m/strict', '15m/loose'], 'failed': []}
            assert posts(worker, n) == [{'timeframes': ['15m'], 'profile': 'strict'}, {'timeframes': ['15m'], 'profile': 'loose'}]
        finally:
            await s.aclose()
    run(go())


def test_before_the_15m_migration_the_scheduled_scan_leaves_15m_out_and_scans_the_others(settings, store, worker, database, monkeypatch):
    """Migration 20261218_020 widens the tables' timeframe CHECK; until it is applied a 15m claim is refused by the database
    (CheckViolation): the scheduled scan logs pattern_scan_timeframe_not_storable and scans every other timeframe."""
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
            assert await s.scheduled(at(16, 11)) == {'slot': '2026-12-16 11:00', 'failed': [], 'not_storable': ['15m'],
                                                      'scanned': ['1D/strict', '4h/strict', '1h/strict', '1D/loose', '4h/loose', '1h/loose']}
        finally:
            await s.aclose()
    run(go())


def test_a_new_engine_makes_the_stored_results_of_the_old_one_stale_and_they_are_scanned_again(settings, store, worker, database, monkeypatch):
    """CP60 B (the user 2026-12-17: "Setuju CP58 sampai CP61"): a stored result counts as fresh only while its data and its
    engine are the newest; the engine the worker reported last decides, so the first scan after a new engine (here a new 1h
    file) makes the other results stale, and the same scheduled run scans them again on the same data (Loose at once, after
    the Strict scan reported it; Strict in the run's second look). Without the build's own identity (CP212: its file not
    read) that is the one way a new engine is learnt."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    monkeypatch.setattr(pattern_scan, 'built_engine', lambda: '')

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert (await s.scheduled(at(16, 11)))['scanned'] == ['1D/strict', '4h/strict', '1D/loose', '4h/loose']
            n = len(worker.scans())
            worker.engine = 'cp-0.2.0'
            ran_at(database, at(16, 11, 1))
            assert await s.scheduled(at(16, 15)) == {'slot': '2026-12-16 15:00', 'scanned': [], 'failed': []}, \
                'the engine is learnt from a scan, not guessed'
            ran_at(database, at(16, 15, 1))
            worker.state = publication(h1=H1, finished='2026-10-27T15:03:23Z')
            got = await s.scheduled(at(17, 11))
            assert got['failed'] == [] and got['scanned'] == ['1h/strict', '1D/loose', '4h/loose', '1h/loose', '1D/strict', '4h/strict']
            assert sorted((p['timeframes'][0], p['profile']) for p in posts(worker, n)) == \
                sorted((tf, p) for tf in ('1D', '4h', '1h') for p in ('strict', 'loose'))
            # one finished row per data version and engine: the 1D and 4h data are scanned twice, once by each engine
            assert rows_of(database, """SELECT timeframe, profile, engine FROM edge_bff.pattern_scan_results WHERE state='done'
                ORDER BY timeframe, profile, result_id""") == [
                ('1D', 'loose', 'cp-0.1.0'), ('1D', 'loose', 'cp-0.2.0'), ('1D', 'strict', 'cp-0.1.0'), ('1D', 'strict', 'cp-0.2.0'),
                ('1h', 'loose', 'cp-0.2.0'), ('1h', 'strict', 'cp-0.2.0'),
                ('4h', 'loose', 'cp-0.1.0'), ('4h', 'loose', 'cp-0.2.0'), ('4h', 'strict', 'cp-0.1.0'), ('4h', 'strict', 'cp-0.2.0')]
            ran_at(database, at(17, 11, 1))
            assert await s.scheduled(at(17, 15)) == {'slot': '2026-12-17 15:00', 'scanned': [], 'failed': []}
        finally:
            await s.aclose()
    run(go())


def test_a_screen_answers_from_a_stored_result_only_of_the_engine_the_worker_reported_last(app, worker, database):
    """CP60 B: Screen takes a stored result of the newest data but of an older engine for stale, and asks the worker. The build
    (CP212) knows another engine than the worker here, and the process has run longer than a deploy takes."""
    app.app.state.pattern_scan.started -= timedelta(hours=1)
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


def test_the_engine_a_result_must_be_of():
    """CP212, engine_now: the build's engine, until a scan that ended after the deploy window says what the worker runs."""
    t0, now = datetime(2026, 12, 25, 14, 41, tzinfo=timezone.utc), pattern_scan.engine_now
    last = lambda engine, minutes: {'engine': engine, 'finished_at': t0 + timedelta(minutes=minutes)}
    assert now(None, 'cp-new', t0) == 'cp-new' and now(None, '', t0) == ''
    assert now(last('cp-old', -400), 'cp-new', t0) == 'cp-new', 'a deploy of a changed engine: known before its first scan'
    assert now(last('cp-new', 5), 'cp-new', t0) == 'cp-new'
    assert now(last('cp-old', 1), 'cp-new', t0) == 'cp-new', 'the old worker answered while the deploy replaced it'
    assert now(last('cp-old', 16), 'cp-new', t0) == 'cp-old', 'the worker runs another engine than this build: its word counts'
    assert now(last('cp-old', -400), '', t0) == 'cp-old', 'no identity in the build: learnt from the last scan (CP60 B)'


def test_the_build_names_its_engine_from_the_generated_file(tmp_path, monkeypatch):
    """CP212: catalog/chart_patterns.json (scripts/build_chart_patterns_identity.mjs); one that cannot be read names none."""
    monkeypatch.undo()
    assert re.fullmatch(r'cp-[0-9a-f]{16}', pattern_scan.built_engine())
    for text in ('', '[]', '{"engine": "cp-0.2.0"}', '{"engine": 5}', '{}'):
        (tmp_path / 'x.json').write_text(text)
        assert pattern_scan.built_engine(tmp_path / 'x.json') == ''
    assert pattern_scan.built_engine(tmp_path / 'none.json') == ''


def test_after_a_deploy_of_a_changed_engine_the_first_screen_scans_again_on_the_same_data(settings, store, worker, monkeypatch):
    """CP212, ERRORS M1338: every stored result is of the newest data and of the old engine; the page opens with them, not
    fresh and without asking the worker; the first Screen scans again; the next one is answered from storage."""
    body, path = {'timeframes': ['1D', '4h'], 'profile': 'strict'}, '/api/pattern-scan/v1/stored?timeframes=1D,4h&profile=strict'
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        assert call(c, 'POST', '/api/pattern-scan/v1/scan', body, c.h).json()['result']['engine'] == 'cp-0.1.0'
        assert {k: v['fresh'] for k, v in call(c, 'GET', path, None, c.h).json()['stored'].items()} == {'1D': True, '4h': True}
    worker.engine = 'cp-0.2.0'                                                          # the deploy: worker and build
    monkeypatch.setattr(pattern_scan, 'built_engine', lambda: 'cp-0.2.0')
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        n = len(worker.scans())
        opened = call(c, 'GET', path, None, c.h).json()
        assert opened['result']['engine'] == 'cp-0.1.0' and {k: v['fresh'] for k, v in opened['stored'].items()} == {'1D': False, '4h': False}
        assert len(worker.scans()) == n, 'opening the page asks nothing of the worker'
        got = call(c, 'POST', '/api/pattern-scan/v1/scan', body, c.h)
        assert got.status_code == 200 and got.json()['result']['engine'] == 'cp-0.2.0'
        assert sorted(p['timeframes'][0] for p in posts(worker, n)) == ['1D', '4h']
        n = len(worker.scans())
        assert call(c, 'POST', '/api/pattern-scan/v1/scan', body, c.h).json()['result']['engine'] == 'cp-0.2.0'
        assert len(worker.scans()) == n, 'answered from the stored results of the new engine'


def test_the_next_slot_after_a_deploy_of_a_changed_engine_scans_everything_once(settings, store, worker, database, monkeypatch):
    """CP212: the schedule needs no first scan to learn the engine: every (timeframe, profile) once, no second look."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            assert (await s.scheduled(at(16, 11)))['scanned'] == ['1D/strict', '4h/strict', '1D/loose', '4h/loose']
        finally:
            await s.aclose()
        ran_at(database, at(16, 11, 1))
        n, worker.engine = len(worker.scans()), 'cp-0.2.0'
        monkeypatch.setattr(pattern_scan, 'built_engine', lambda: 'cp-0.2.0')
        s = scans_of(settings, store, worker)
        try:
            assert await s.scheduled(at(16, 15)) == {'slot': '2026-12-16 15:00', 'scanned': ['1D/strict', '4h/strict', '1D/loose', '4h/loose'], 'failed': []}
            assert len(posts(worker, n)) == 4
        finally:
            await s.aclose()
    run(go())


def test_a_site_whose_build_is_of_another_engine_than_the_worker_does_not_scan_at_every_screen(settings, store, worker):
    """CP212: the live site on older code beside the shared worker: once the worker has answered after the deploy window, its
    engine is the one that counts, and a Screen of the same data is answered from storage."""
    worker.engine = 'cp-0.9.0'
    body = {'timeframes': ['1D'], 'profile': 'strict'}
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        c.app.state.pattern_scan.started -= timedelta(hours=1)
        assert call(c, 'POST', '/api/pattern-scan/v1/scan', body, c.h).json()['result']['engine'] == 'cp-0.9.0'
        n = len(worker.scans())
        assert call(c, 'POST', '/api/pattern-scan/v1/scan', body, c.h).json()['result']['engine'] == 'cp-0.9.0'
        assert len(worker.scans()) == n


def test_a_copy_of_the_worker_tried_on_the_beta_is_not_felt_on_the_live_site(settings, store, worker, database):
    """EXEC-LIVE-PARITY stage 4 ("Satu mesin dikunci"): both sites read one table. While both ask the shared pattern-worker they share its results;
    a site that asks a copy of its own (pattern-worker-beta) stores, reads, claims and counts apart, with the same engine or a new one, and its scans
    are no news of the port. What a copy left behind goes a week later."""
    shared, own = 'http://pattern-worker.railway.internal:8080', 'http://pattern-worker-beta.railway.internal:8080'
    assert [pattern_scan.lane_of(u, s) for u, s in ((shared, 'beta'), (shared, 'live'), ('', 'beta'), (own, 'beta'), (own, 'live'), (worker.url, 'beta'))] == ['', '', '', 'beta:', '', '']
    live, beta, copy = (pattern_scan.PatternStore(store, site, lane) for site, lane in (('live', ''), ('beta', ''), ('beta', 'beta:')))

    def scan(where, engine, sha, finished):
        worker.engine, worker.state = engine, publication(price=sha, finished=finished)
        result = worker.result('1D', 'strict')
        return where.save(result, gzip.compress(json.dumps(result).encode()), 'screen', where.newest('1D', 'strict'), [], 0, [('AAAA', zlib.compress(b'{}'))])

    first, event = scan(live, 'cp-1', PRICE, '2026-10-27T13:00:00Z')
    assert event and beta.newest('1D', 'strict')['result_id'] == first and copy.newest('1D', 'strict') is None and copy.last_engine() is None
    # the copy: the same engine on the same data, then a new one on newer data, twice
    assert scan(copy, 'cp-1', PRICE, '2026-10-27T13:00:00Z')[1] == 0
    for engine, sha, day in (('cp-2', '7' * 64, 28), ('cp-2', '8' * 64, 29)):
        mine = scan(copy, engine, sha, f'2026-10-{day}T13:00:00Z')[0]
    assert (copy.newest('1D', 'strict')['result_id'], copy.newest('1D', 'strict')['engine'], copy.last_engine()['engine']) == (mine, 'cp-2', 'cp-2')
    for site in (live, beta):
        assert (site.newest('1D', 'strict')['result_id'], site.newest('1D', 'strict')['engine'], site.last_engine()['engine']) == (first, 'cp-1', 'cp-1')
        assert [x[2] for x in site.candles_newer({})] == [first] and site.newest('1D', 'strict', 1) is None
    assert [x[2] for x in copy.candles_newer({})] == [mine]
    assert rows_of(database, "SELECT count(*) FROM edge_bff.pattern_scan_events")[0][0] == 1
    # a slot handled by one is not handled for the other, and both may hold a claim of the same data
    version = pattern_scan.data_version('1D', '9' * 64, None)
    slot = datetime.now(timezone.utc) - timedelta(minutes=1)
    assert copy.claim('4h', 'loose', version, 'hourly', 'cp-2') and ('4h', 'loose') not in live.handled(slot) and ('4h', 'loose') in copy.handled(slot)
    assert live.claim('4h', 'loose', version, 'hourly', 'cp-1') and beta.claim('4h', 'loose', version, 'hourly', 'cp-1') is None
    # the live site's next scan keeps the copy's newest, until a week after the copy's last
    second = scan(live, 'cp-1', '9' * 64, '2026-10-30T13:00:00Z')[0]
    assert live.newest('1D', 'strict')['result_id'] == second and copy.newest('1D', 'strict')['result_id'] == mine
    db(store, "UPDATE edge_bff.pattern_scan_results SET finished_at = now() - interval '8 days'")
    third = scan(live, 'cp-1', 'f' * 64, '2026-10-31T13:00:00Z')[0]
    assert copy.newest('1D', 'strict') is None and [live.newest('1D', 'strict', k)['result_id'] for k in (0, 1)] == [third, second]


def test_a_claim_after_another_instance_stored_the_version_is_refused(settings, store, worker, database):
    """ERRORS M962 (CI run 50462112904): an instance that found no stored result, then lost the race to another that
    stored it (the other's claim row became the result, freeing the claim's key), must not claim and scan the same version
    again; a new engine's scan of the same version still claims."""
    worker.state = publication(h4=None)
    version = pattern_scan.data_version('1D', PRICE, None)
    a, b = scans_of(settings, store, worker), scans_of(settings, store, worker, site='live')
    first = a.results.claim('1D', 'strict', version, 'hourly', 'cp-1')
    assert first is not None and b.results.claim('1D', 'strict', version, 'hourly', 'cp-1') is None   # held
    # the other instance's scan ends: its claim row becomes the stored result of engine cp-1
    db(store, f"""UPDATE edge_bff.pattern_scan_results SET state='done', engine='cp-1', finished_at=now(), published_at=now(),
        as_of='2026-10-27', stocks=1, scanned=1, patterns=0, bytes=1, result='\\x00'::bytea WHERE result_id={first}""")
    assert b.results.claim('1D', 'strict', version, 'hourly', 'cp-1') is None, 'the version of this engine is stored'
    assert rows_of(database, "SELECT count(*) FROM edge_bff.pattern_scan_results WHERE state='running'")[0][0] == 0
    assert b.results.claim('1D', 'strict', version, 'hourly', 'cp-2') is not None, 'a new engine scans the version again'


def test_a_scheduled_scan_runs_once_per_data_version_across_instances_and_takes_over_a_stale_claim(settings, store, worker, database, monkeypatch):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    worker.state = publication(h4=None)
    version = pattern_scan.data_version('1D', PRICE, None)

    async def go():
        beta, live = scans_of(settings, store, worker), scans_of(settings, store, worker, site='live')
        try:
            # another instance holds a fresh claim of Strict: this one leaves it and scans Loose
            assert beta.results.claim('1D', 'strict', version, 'hourly') is not None
            assert await live.scheduled(at(16, 11)) == {'slot': '2026-12-16 11:00', 'scanned': ['1D/loose'], 'failed': [], 'already': ['1D/strict']}
            assert posts(worker) == [{'timeframes': ['1D'], 'profile': 'loose'}]
            # a claim no result followed for CLAIM_STALE_MINUTES (its instance stopped) is taken over within the slot
            db(store, "UPDATE edge_bff.pattern_scan_results SET claimed_at = now() - interval '31 minutes' WHERE state = 'running'")
            assert await live.scheduled(at(16, 11, 40)) == {'slot': '2026-12-16 11:00', 'scanned': ['1D/strict'], 'failed': [], 'already': ['1D/loose']}
            assert rows_of(database, 'SELECT profile, site, state FROM edge_bff.pattern_scan_results ORDER BY profile') == [('loose', 'live', 'done'), ('strict', 'live', 'done')]
            # both at once at the next slot on a new version: one scan per profile, one stored result, one event each
            ran_at(database, at(16, 11, 41))
            worker.state = publication(price='9' * 64, h4=None, finished='2026-10-28T13:03:23Z')
            worker.running = True
            threading.Timer(0.3, lambda: setattr(worker, 'running', False)).start()
            n = len(posts(worker))
            a, b = await asyncio.gather(beta.scheduled(at(16, 15)), live.scheduled(at(16, 15)))
            assert sorted(a['scanned'] + b['scanned']) == ['1D/loose', '1D/strict'] and a['failed'] == b['failed'] == []
            assert len(posts(worker)) == n + 2, 'one scan for the new version of each profile'
            assert rows_of(database, 'SELECT count(*) FROM edge_bff.pattern_scan_events')[0][0] == 4
            assert rows_of(database, "SELECT profile FROM edge_bff.pattern_scan_results WHERE data_version = %s ORDER BY profile",
                           (pattern_scan.data_version('1D', '9' * 64, None),)) == [('loose',), ('strict',)]
        finally:
            await beta.aclose()
            await live.aclose()
    run(go())


def test_a_failed_scheduled_scan_gives_its_claim_back_and_a_worker_behind_is_asked_again(settings, store, worker, database, monkeypatch):
    """A scan that fails gives its claim back (a restart within the slot runs it again; else the next slot); a worker that
    still holds the publication before the one terminal-api names is asked again until it has the new one."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    worker.state = publication(h4=None)

    async def go():
        s = scans_of(settings, store, worker)
        try:
            worker.answers['/v1/patterns'] = (500, {'error': {'code': 'INTERNAL_ERROR'}}, None)
            assert await s.scheduled(at(16, 11)) == {'slot': '2026-12-16 11:00', 'scanned': [], 'failed': [
                {'timeframe': '1D', 'profile': 'strict', 'error': 'PatternScanError'}, {'timeframe': '1D', 'profile': 'loose', 'error': 'PatternScanError'}]}
            assert rows_of(database, 'SELECT count(*) FROM edge_bff.pattern_scan_results')[0][0] == 0, 'the claims given back'
            worker.answers.clear()
            old = publication(h4=None)
            worker.state = publication(price='9' * 64, h4=None, finished='2026-10-28T13:03:23Z')
            worker.behind = old
            threading.Timer(0.3, lambda: setattr(worker, 'behind', None)).start()
            assert await s.scheduled(at(16, 11, 40)) == {'slot': '2026-12-16 11:00', 'scanned': ['1D/strict', '1D/loose'], 'failed': []}
            assert rows_of(database, 'SELECT DISTINCT data_version FROM edge_bff.pattern_scan_results') == [(pattern_scan.data_version('1D', '9' * 64, None),)]
        finally:
            await s.aclose()
    run(go())


def test_the_loop_runs_where_the_tab_is_served_with_its_switch(settings, store, worker):
    assert scans_of(settings, store, worker).start_loop() is not None
    assert scans_of(settings, store, worker, pattern_scan_loop_enabled=False).start_loop() is None
    assert scans_of(settings, store, worker, site='live').start_loop() is not None, 'released: the live site too'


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
            assert await s.scheduled(at(16, 11)) == {'slot': '2026-12-16 11:00', 'scanned': ['1D/strict', '1D/loose'], 'failed': []}
            assert await off.deliver() == 0 and consumer.got == [], 'no consumer configured: stored only'
            consumer.status = 503
            assert await s.deliver() == 0 and len(consumer.got) == 2
            attempts = rows_of(database, 'SELECT attempts, next_attempt_at > now(), last_error FROM edge_bff.pattern_scan_events ORDER BY event_id')
            assert attempts == [(1, True, 'status 503')] * 2
            assert await s.deliver() == 0 and len(consumer.got) == 2, 'not before its backoff'
            db(store, 'UPDATE edge_bff.pattern_scan_events SET next_attempt_at = now()')
            consumer.status = 204
            assert await s.deliver() == 2
            headers, body = consumer.got[-1]
            stamp, eid = headers['x-edge-event-timestamp'], headers['x-edge-event-id']
            want = 'v1=' + hmac.new(EVENT_KEY.encode(), f'{eid}.{stamp}.'.encode() + body, hashlib.sha256).hexdigest()
            assert headers['x-edge-event-signature'] == want and headers['content-type'] == 'application/json'
            sent = json.loads(body)
            assert sent['event_id'] == int(eid) and sent['kind'] == 'pattern_scan.finished' and sent['scan']['timeframe'] == '1D'
            assert sent['scan']['source'] == 'hourly' and sent['scan']['profile'] == 'loose', 'the scheduled scan, Loose after Strict'
            assert rows_of(database, 'SELECT delivered_at IS NOT NULL, last_error FROM edge_bff.pattern_scan_events') == [(True, None)] * 2
            assert await s.deliver() == 0 and len(consumer.got) == 4, 'once'
        finally:
            await s.aclose()
            await off.aclose()
    try:
        run(go())
    finally:
        consumer.close()


PACK = {'t0': '2026-10-26', 'd': [1], 'k': 0, 'c': [100, 2], 'o': [0, -2], 'h': [1, 1], 'l': [-1, -3]}


def test_the_candles_of_a_scan_are_kept_beside_the_newest_result_and_answered_for_the_stocks_asked(app, worker, database):
    """CP241: a scan's candles never reach the page's result or the stored one; they are answered by stock, of the newest result
    only, without the worker or terminal-api; a stock without a pack is left out."""
    c, url = app, '/api/pattern-scan/v1/candles?profile=strict&1D='
    assert c.get(url + 'AAAA', headers=c.h).json() == {'profile': 'strict', 'versions': {}, 'candles': {}}, 'nothing stored yet'
    worker.candles = {'4h': {'BBBB': PACK}, '1D': {'AAAA': PACK, 'BBBB': {**PACK, 't0': '2026-10-01'}, 'bad code': PACK, 'CCCC': 'no pack', 'DDDD': {'x': secrets.token_hex(2 * pattern_scan.CANDLE_BYTES)}}}
    res = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'}).json()['result']
    assert 'candles' not in res and [p['id'] for p in res['patterns']] == ['p1', 'q1']
    stored = rows_of(database, 'SELECT result FROM edge_bff.pattern_scan_results')[0][0]
    assert 'candles' not in json.loads(gzip.decompress(bytes(stored)))
    calls = len(worker.calls)
    r = c.get(url + 'BBBB,AAAA,ZZZZ,CCCC,DDDD&4h=BBBB,AAAA', headers={**c.h, 'Accept-Encoding': 'gzip'})
    assert r.status_code == 200 and r.headers['content-encoding'] == 'gzip' and r.headers['cache-control'] == 'private, no-store'
    assert r.json()['candles'] == {'1D': {'AAAA': PACK, 'BBBB': {**PACK, 't0': '2026-10-01'}}, '4h': {'BBBB': PACK}} and len(worker.calls) == calls, 'neither the worker nor terminal-api'
    assert r.json()['versions'] == {tf: res['timeframes'][tf]['data_version'] for tf in ('1D', '4h')}, 'the scan the page shows'
    assert c.get(url.replace('strict', 'loose') + 'AAAA', headers=c.h).json()['candles'] == {}, 'another profile is another result'
    # a newer scan takes the place of the candles before it, a worker without candles leaves none, and the results stay two
    worker.state = publication(price='9' * 64, finished='2026-10-28T13:03:23Z')
    c.app.state.pattern_scan.state_at = -1e18                 # the publication read again
    worker.candles = {'1D': {'AAAA': {**PACK, 'c': [200, 1]}}}
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
    assert rows_of(database, "SELECT count(*) FROM edge_bff.pattern_scan_results WHERE state='done' AND timeframe='1D'")[0][0] == 2
    kept = [(t, json.loads(zlib.decompress(bytes(x)))['c']) for t, x in rows_of(database, 'SELECT ticker, pack FROM edge_bff.pattern_scan_candles ORDER BY ticker')]
    assert kept == [('AAAA', [200, 1]), ('BBBB', [100, 2])], "the other timeframe's stay"
    assert c.get(url + 'AAAA,BBBB', headers=c.h).json()['candles'] == {'1D': {'AAAA': {**PACK, 'c': [200, 1]}}}


def until(ok, seconds=6):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if ok():
            return True
        time.sleep(0.02)
    return False


def stored_now(database):
    return sorted(rows_of(database, "SELECT timeframe, profile FROM edge_bff.pattern_scan_results WHERE state='done'"))


def test_a_screen_whose_page_went_is_brought_to_its_end_and_stored(app, worker, database, monkeypatch):
    """CP250 (the user 2026-12-26: "Buatkan", to a screen that stays stored when its page is closed): the page posts, asks no more, and
    the finished timeframes are stored with their candles; then nothing is asked of the worker any more."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.05)
    c, scans = app, app.app.state.pattern_scan
    worker.running, worker.candles = True, {'1D': {'AAAA': PACK}}
    first = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'loose'})
    assert first.status_code == 202 and len(scans.finishing) == 1
    n = len(worker.scans())
    assert until(lambda: len(worker.scans()) > n + 3), 'the worker is asked on, which keeps it awake'
    assert stored_now(database) == []
    worker.running = False
    assert until(lambda: stored_now(database) == [('1D', 'loose'), ('4h', 'loose')] and not scans.finishing)
    n = len(worker.scans()); time.sleep(0.3)
    assert len(worker.scans()) == n, 'a finished screen is not asked again'
    # the page opened again, by anyone: the result is there, and Screen answers from it
    assert c.get('/api/pattern-scan/v1/stored?timeframes=1D%2C4h&profile=loose', headers=c.h).json()['state'] == 'done'
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'loose'}).status_code == 200 and len(worker.scans()) == n
    assert c.get('/api/pattern-scan/v1/candles?profile=loose&1D=AAAA', headers=c.h).json()['candles'] == {'1D': {'AAAA': PACK}}


def test_while_the_page_asks_the_server_adds_no_question_and_a_second_screen_adds_no_task(app, worker, database, monkeypatch):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.4)
    c, scans = app, app.app.state.pattern_scan
    worker.running = True
    key = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).json()['key']
    n, asked, end = len(worker.scans()), 0, time.monotonic() + 1.4
    while time.monotonic() < end:
        assert c.get(f'/api/pattern-scan/v1/scan/{key}', headers=c.h).status_code == 202
        asked += 1; time.sleep(0.05)
    assert len(worker.scans()) == n + asked, 'only the page asked'
    assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 202 and len(scans.finishing) == 1
    worker.running = False
    r = c.get(f'/api/pattern-scan/v1/scan/{key}', headers=c.h)
    assert r.status_code == 200 and r.json()['state'] == 'done' and len(rows_of(database, 'SELECT 1 FROM edge_bff.pattern_scan_results')) == 1
    assert until(lambda: not scans.finishing)


def test_a_timeframe_that_fails_keeps_no_other_from_being_stored_and_is_given_up_with_a_word(app, worker, database, monkeypatch, caplog):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.03)
    c, scans = app, app.app.state.pattern_scan
    worker.running = True
    with caplog.at_level('WARNING', logger='edge_bff.pattern_scan'):
        assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'}).status_code == 202
        bad = next(k for k, v in worker.keys.items() if v == ('1D', 'strict'))
        worker.answers[f'/v1/patterns/{bad}'] = (500, {'error': {'code': 'INTERNAL', 'message': 'broken'}}, {})
        worker.running = False
        assert until(lambda: not scans.finishing)
    assert stored_now(database) == [('4h', 'strict')]
    said = [json.loads(x.getMessage()) for x in caplog.records if 'pattern_scan_left_unfinished' in x.getMessage()]
    assert len(said) == 1 and said[0]['timeframes'] == ['1D'] and said[0]['profile'] == 'strict' and said[0]['error']
    assert len([x for x in worker.scans() if x['path'].endswith(bad)]) <= pattern_scan.FINISH_TRIES + 1


def test_a_failing_timeframe_does_not_end_the_screen_of_the_others(app, worker, database, monkeypatch, caplog):
    """E5-1 (check round 2026-12-26): 1D fails for good while 4h needs many more rounds than FINISH_TRIES; the page's polls stay 202
    while 4h goes on, and the server, asked by nobody, stores 4h when it ends and gives up 1D alone."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.03)
    c, scans = app, app.app.state.pattern_scan
    worker.running = True
    with caplog.at_level('WARNING', logger='edge_bff.pattern_scan'):
        key = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'}).json()['key']
        bad = next(k for k, v in worker.keys.items() if v == ('1D', 'strict'))
        worker.answers[f'/v1/patterns/{bad}'] = (500, {'error': {'code': 'INTERNAL', 'message': 'broken'}}, {})
        assert c.get(f'/api/pattern-scan/v1/scan/{key}', headers=c.h).status_code == 202, 'the others go on: no error yet'
        n = len(worker.scans())
        assert until(lambda: len(worker.scans()) > n + 6 * pattern_scan.FINISH_TRIES), 'asked on, long after 1D was given up'
        assert len(scans.finishing) == 1 and stored_now(database) == []
        worker.running = False
        assert until(lambda: stored_now(database) == [('4h', 'strict')] and not scans.finishing)
    said = [json.loads(x.getMessage()) for x in caplog.records if 'pattern_scan_left_unfinished' in x.getMessage()]
    assert [x['timeframes'] for x in said] == [['1D']]
    assert c.get(f'/api/pattern-scan/v1/scan/{key}', headers=c.h).status_code == 503, 'only the failing one is left: said to the page'


def test_a_timeframe_refused_at_the_press_does_not_keep_the_others_from_being_scanned(app, worker, database, monkeypatch):
    """E5-2: the first ask of 1D fails, 4h is taken: the screen runs, and is finished without its page."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.03)
    c, scans, real = app, app.app.state.pattern_scan, app.app.state.pattern_scan.ask
    worker.running = True

    async def ask(method, path, body=None):
        if body and body['timeframes'] == ['1D']:
            raise pattern_scan.failure('PATTERN_SCAN_UNAVAILABLE', 503)
        return await real(method, path, body)
    monkeypatch.setattr(scans, 'ask', ask)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D', '4h'], 'profile': 'strict'})
    assert r.status_code == 202 and set(r.json()['timeframes']) == {'1D', '4h'}
    worker.running = False
    assert until(lambda: stored_now(database) == [('4h', 'strict')] and not scans.finishing)
    # nothing goes on at all: refused at the press, nothing held
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    assert r.status_code == 503 and not scans.finishing


def test_a_screen_waits_for_the_publication_terminal_api_names_as_the_scheduled_scan_does(app, worker, database, monkeypatch):
    """E5-3: the worker still holds the publication before: its answer is not stored; once it has the new one, that is. A worker that
    stays behind is taken after BEHIND_SECONDS."""
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 1)          # 'at once' below is less than this: 0.05 passed by itself on a busy runner (run 53281068413)
    c = app
    worker.behind = publication()
    worker.state = publication(price='9' * 64, finished='2026-10-28T13:00:00Z')
    want = pattern_scan.data_version('1D', '9' * 64, None)
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    assert r.status_code == 202 and stored_now(database) == []
    n = len(worker.scans())
    assert c.get(f'/api/pattern-scan/v1/scan/{r.json()["key"]}', headers=c.h).status_code == 202 and len(worker.scans()) == n, 'not asked again at once'
    worker.behind = None
    assert until(lambda: c.get(f'/api/pattern-scan/v1/scan/{r.json()["key"]}', headers=c.h).status_code == 200)
    assert rows_of(database, 'SELECT data_version FROM edge_bff.pattern_scan_results') == [(want,)]
    monkeypatch.setattr(pattern_scan, 'BEHIND_SECONDS', 0)
    worker.behind = publication()
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'loose'})
    assert r.status_code == 200 and r.json()['result']['timeframes']['1D']['data_version'] != want


def test_the_newest_results_candles_are_taken_whatever_their_ids(app, database):
    """E5-4: a claim's row (made first, the smaller id) becomes the newest result after a Screen stored an older publication."""
    scans = app.app.state.pattern_scan
    st = scans.results

    def result(version, published):
        return {'profile': 'strict', 'engine': 'cp-0.1.0', 'published_at': published, 'patterns': [],
                'timeframes': {'1D': {'as_of': '2026-10-27', 'stocks': 1, 'scanned': 1, 'data_version': version}}}
    claim = st.claim('1D', 'strict', 'b' * 32, 'hourly', 'cp-0.1.0')
    old = st.save(result('a' * 32, '2026-10-27T01:00:00Z'), b'x', 'screen', None, [], 0, [('AAAA', zlib.compress(b'{"v":1}'))])
    run(scans.candles.refresh())
    assert old[0] > claim and scans.candles.held[('1D', 'strict')][0] == old[0]
    new = st.save(result('b' * 32, '2026-10-28T01:00:00Z'), b'x', 'hourly', None, [], 0, [('AAAA', zlib.compress(b'{"v":2}'))])
    run(scans.candles.refresh())
    held = scans.candles.held[('1D', 'strict')]
    assert new[0] < old[0] and held[0] == new[0] and zlib.decompress(held[2]['AAAA']) == b'{"v":2}'
    # what a scan puts here while the table is read stays
    real = st.candles_newer

    def newer(ids):
        rows = real({}); scans.candles.put('1D', 'strict', 99, 'c' * 32, {}); return rows
    st.candles_newer = newer
    run(scans.candles.refresh())
    assert scans.candles.held[('1D', 'strict')][0] == 99


def test_a_slot_that_could_not_run_or_left_one_failed_is_tried_again(settings, store, worker, database, monkeypatch):
    """E5-5: terminal-api unreadable at 11:00: the slot runs at 11:05; a failed timeframe is scanned again, the others are not, and
    after SLOT_TRIES runs it waits for the next slot."""
    monkeypatch.setattr(pattern_scan, 'SLOT_AGAIN_SECONDS', 0)
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.01)
    now, down, out = [at(22, 11, 0)], [True], []

    async def go():
        s = scans_of(settings, store, worker)
        loop, ok, real, end = pattern_scan.PatternScanLoop(s, clock=lambda: now[0]), s.read_state, s.scheduled, s.scan_to_end

        async def state():
            return None if down[0] else await ok()

        async def scheduled(t):
            out.append(await real(t))
            return out[-1]

        async def to_end(tf, profile, *rest):
            if (tf, profile) == ('4h', 'strict'):
                raise pattern_scan.failure('PATTERN_SCAN_UNAVAILABLE', 503)
            return await end(tf, profile, *rest)
        s.read_state, s.scheduled, s.scan_to_end = state, scheduled, to_end
        try:
            await (await loop.once())
            down[0] = False; now[0] = at(22, 11, 5)
            for _ in range(6):
                await (await loop.once())
        finally:
            await s.aclose()
    run(go())
    assert out[0].get('skipped') == 'state_unreadable'
    assert '1D/strict' in out[1]['scanned'] and [x['timeframe'] for x in out[1]['failed']] == ['4h']
    assert out[2]['scanned'] == [] and [x['timeframe'] for x in out[2]['failed']] == ['4h'], 'the finished ones are left as they are'
    assert len(out) == pattern_scan.SLOT_TRIES, 'then the next slot'


def test_a_server_that_stops_takes_its_unfinished_screens_with_it(settings, store, worker, monkeypatch):
    monkeypatch.setattr(pattern_scan, 'POLL_SECONDS', 0.05)
    worker.running = True
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 202
        scans = c.app.state.pattern_scan
    assert not scans.finishing
    n = len(worker.scans()); time.sleep(0.3)
    assert len(worker.scans()) == n


def test_a_timeframe_larger_than_the_screeners_answers_is_read_and_stored(app, worker, database):
    """ERRORS M1430 (2026-12-26): 1D of Loose with every stock's candles is about 18 MB of JSON; read under the Screener's 16 MB it was
    refused at the end of the scan, 503, and nothing was stored. A pattern scan's answers have their own limit."""
    c = app
    big = {'ZZZZ': {**PACK, 'pad': 'x' * (17 * 1024 * 1024)}}
    worker.candles = {'1D': {'AAAA': PACK, **big}}
    r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'loose'})
    assert r.status_code == 200, r.text[:200]
    assert rows_of(database, "SELECT profile, timeframe, state FROM edge_bff.pattern_scan_results") == [('loose', '1D', 'done')]
    assert c.get('/api/pattern-scan/v1/candles?profile=loose&1D=AAAA', headers=c.h).json()['candles'] == {'1D': {'AAAA': PACK}}


def test_an_answer_over_the_limit_is_refused_and_said_in_the_log(app, worker, database, monkeypatch, caplog):
    c = app
    monkeypatch.setattr(pattern_scan, 'ANSWER_BYTES', 4096)
    worker.candles = {'1D': {'AAAA': {**PACK, 'pad': 'x' * 8192}}}
    with caplog.at_level('ERROR', logger='edge_bff.pattern_scan'):
        r = c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'})
    assert r.status_code == 503 and r.json()['error']['code'] == 'PATTERN_SCAN_UNAVAILABLE'
    said = [json.loads(x.getMessage()) for x in caplog.records if 'pattern_scan_answer_unreadable' in x.getMessage()]
    assert len(said) == 1 and said[0]['allowed'] == 4096 and said[0]['gzip_bytes'] > 0 and '4096' in said[0]['reason']


def test_no_request_reads_candles_from_the_database_a_restart_fills_the_memory_beside_them(settings, store, worker, database, monkeypatch):
    """PAGE_PERFORMANCE.md section 7.2, principle 1: a person's request never reads a price from the database. A new process holds
    nothing: its loop reads the stored packs beside the requests, the route itself only memory; a result another site stored is
    taken at the next tick."""
    worker.candles = {'1D': {'AAAA': PACK}}
    url = '/api/pattern-scan/v1/candles?profile=strict&1D=AAAA'
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h = login(c)
        assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
    with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
        c.h, scans = login(c), c.app.state.pattern_scan
        run(scans.candles.refresh())
        assert set(scans.candles.held) == {('1D', 'strict')}
        real, asked = scans.results.connect, []
        monkeypatch.setattr(scans.results, 'connect', lambda: asked.append(1) or real())
        assert c.get(url, headers=c.h).json()['candles'] == {'1D': {'AAAA': PACK}} and asked == [], 'the request read the database'
        # another site stored a newer result of the same timeframe
        with psycopg.connect(database, autocommit=True) as d:
            rid = d.execute("""INSERT INTO edge_bff.pattern_scan_results (timeframe, profile, data_version, state, source, site, finished_at, engine, published_at,
                as_of, stocks, scanned, patterns, bytes, result) SELECT timeframe, profile, %s, state, source, 'live', now(), engine, published_at + interval '1 day',
                as_of, stocks, scanned, patterns, bytes, result FROM edge_bff.pattern_scan_results WHERE timeframe='1D' LIMIT 1 RETURNING result_id""", ('e' * 32,)).fetchone()[0]
            d.execute('INSERT INTO edge_bff.pattern_scan_candles VALUES (%s, %s, %s)', (rid, 'AAAA', zlib.compress(json.dumps({**PACK, 'k': 1}).encode())))
        run(scans.candles.refresh())
        assert c.get(url, headers=c.h).json() == {'profile': 'strict', 'versions': {'1D': 'e' * 32}, 'candles': {'1D': {'AAAA': {**PACK, 'k': 1}}}}


def test_the_candles_route_refuses_what_it_cannot_answer_by_field(app):
    c = app
    many = ','.join(f'A{i}' for i in range(pattern_scan.CANDLE_TICKERS))
    for query, field in (('profile=strict&tickers=AAAA', 'tickers'), ('4H=AAAA&profile=strict', '4H'), ('4h=AAAA&profile=x', 'profile'), ('profile=strict', 'timeframes'),
                         ('4h=aaaa&profile=strict', '4h'), ('4h=&profile=strict', '4h'), ('4h=AAAA&4h=BBBB&profile=strict', '4h'), (f'4h={many}&1D=AAAA&profile=strict', 'timeframes')):
        r = c.get('/api/pattern-scan/v1/candles?' + query, headers=c.h)
        assert r.status_code == 422 and r.json()['error']['field'] == field, query


def test_the_kept_candles_are_no_wider_than_the_plan():
    """candles_of_plan: what terminal-api would cut or refuse is left out, so the page reads that stock through terminal-api"""
    def P(sets=(), caps=(), **limits):
        return Principal(1, 'u_x', 'x', 'user', 'paid', 'active', None, True, frozenset(caps), {f'terminal.{k}': v for k, v in limits.items()},
                         grants={'terminal.dataset': {'ids': list(sets)}}, kinds={'terminal.dataset': 'items'})
    of = pattern_scan.candles_of_plan
    both = ('price', 'intraday')
    assert of(P(both), '1D', ['AAAA', 'BBBB']) == ['AAAA', 'BBBB'] and of(P(both), '15m', ['AAAA']) == ['AAAA']
    assert of(P(('price',)), '4h', ['AAAA']) == [] and of(P(('price',)), '1D', ['AAAA']) == ['AAAA'] and of(P(('intraday',)), '1D', ['AAAA']) == []
    assert of(P(both, history_days=90), '1D', ['AAAA']) == [], 'a history window is cut by terminal-api, never here'
    assert of(P(both, tickers=['BBBB']), '1D', ['AAAA', 'BBBB']) == ['BBBB']
    assert of(P(caps='*'), '15m', ['AAAA']) == ['AAAA']


def test_before_the_candles_migration_a_scan_is_stored_and_its_candles_live_in_this_process_only(settings, store, worker, database):
    url = '/api/pattern-scan/v1/candles?profile=strict&1D=AAAA'
    with psycopg.connect(database, autocommit=True) as d:
        d.execute('ALTER TABLE edge_bff.pattern_scan_candles RENAME TO pattern_scan_candles_away')
        try:
            worker.candles = {'1D': {'AAAA': PACK}}
            with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
                c.h = login(c)
                assert c.post('/api/pattern-scan/v1/scan', headers=c.h, json={'timeframes': ['1D'], 'profile': 'strict'}).status_code == 200
                assert rows_of(database, "SELECT count(*) FROM edge_bff.pattern_scan_results WHERE state='done'")[0][0] == 1
                assert c.get(url, headers=c.h).json()['candles'] == {'1D': {'AAAA': PACK}}
            with TestClient(create_app(with_worker(settings, worker), store, FakeOrc())) as c:
                c.h = login(c)
                run(c.app.state.pattern_scan.candles.refresh())
                assert c.get(url, headers=c.h).json()['candles'] == {}
        finally:
            d.execute('ALTER TABLE edge_bff.pattern_scan_candles_away RENAME TO pattern_scan_candles')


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
