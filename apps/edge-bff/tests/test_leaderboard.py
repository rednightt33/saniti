"""EXEC-LEADERBOARD (the user's go 2026-12-07: "ok, sambil nunggu agen, mulai build Leaderboard"; the user 2026-12-07:
"Untuk leaderboard cukup di beta dulu for now"; verification/leaderboard/CONTRACT.md section 1): the Leaderboard page's
data through this gateway (app/leaderboard.py).

- /api/v1/leaderboard/index and /file/<name> relay terminal-api's family `leaderboard` (app/pages.py PageFiles: the
  gateway key, leaderboard.view before the caches, the publisher's two names);
- /api/v1/leaderboard/overview/index and /file/<name> serve the three Overview files the page reads under
  leaderboard.view (the Overview's own PageFiles), and no other Overview file;
- POST /api/v1/leaderboard/group and /custom check their body (the contract's group key, the dates), name every wrong
  field and what it takes, need CSRF, and relay the broker-pnl-worker's answer through client.public_data with its key
  and the owner's tag; without the worker configured they answer 503 LEADERBOARD_NOT_CONFIGURED;
- the tab is one of principal.BETA_ONLY_PAGES: on the live site the page, its app and every route answer 404 NOT_FOUND to
  everyone, the admin's '*' included, no one holds leaderboard.view, and auth/config names the tab in hidden_tabs;
- the migration 20261207_050: one flag, no plan row, refuses a second run; the tab is released in the release file;
  no plan holds leaderboard.view, so a paid account on the beta is refused.
The page itself (apps/edge-bff/leaderboard, built into static/leaderboard-app) has its own tests (vitest, tests/look)."""
import dataclasses
import gzip
import hashlib
import json
import types
from pathlib import Path

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from app import broker_pnl as bp, errors, leaderboard as lb, main, releases
from app.main import create_app
from app.principal import BETA_ONLY_PAGES, BETA_ONLY_TABS, Principal, beta_only
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, on, sign_in, workers  # noqa: F401 - the fixtures
from test_terminal_access import KEY, URL, FakeApi, api, terminal_calls  # noqa: F401 - the fixture

ROOT = Path(__file__).resolve().parents[3]
MIGRATION = ROOT / 'database/migrations/20261207_050_edge_bff_leaderboard_capability.sql'
PLANTED = 'planted-private-value-0123456789'
WORKER_URL, WORKER_KEY = 'http://broker-pnl-worker.test', 'w' * 40


def gz(doc):
    return gzip.compress(json.dumps(doc, separators=(',', ':')).encode(), mtime=0)


FAMILIES = {
    'leaderboard': {n: gz({'schema': 1, 'name': n}) for n in ('leaderboard-day', 'leaderboard-investor', 'leaderboard-nonreg', 'leaderboard-nonreg-recent')},
    'overview': {n: gz({'schema': 1, 'name': n}) for n in ('overview-meta', 'overview-series', 'overview-stocks', 'overview-day-2026-11-09')},
}


class LbApi(FakeApi):
    """terminal-api's leaderboard and overview families and their bucket; the broker-pnl-worker's two routes."""
    worker_calls = []
    gzipped = True                                       # the worker gzips its answers (C1207-C01)
    refusals = {}                                        # a group key -> (status, body, headers) the worker answers

    def __init__(self, timeout=None, **kw):
        super().__init__(timeout)

    def answer(self, method, url, content):
        for fam, files in FAMILIES.items():
            if url.endswith(f'/api/terminal/v1/{fam}') and method == 'GET':
                return httpx.Response(200, json={'finished_at': '2026-12-07T01:00:00Z', 'files': {
                    n: {'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b), 'rows': 1, 'as_of': '2026-11-09'} for n, b in files.items()}})
            if url.endswith(f'/api/terminal/v1/{fam}') and method == 'POST':
                name = json.loads(content)['names'][0]
                b = files[name]
                return httpx.Response(200, json={'files': [{'name': name, 'url': f'https://bucket.example/{fam}/{name}',
                                                            'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b)}]})
        if url.startswith(WORKER_URL):
            body = json.loads(content)
            LbApi.worker_calls.append({'url': url, 'body': body})
            if body.get('group') in LbApi.refusals:
                status, doc, hdrs = LbApi.refusals[body['group']]
                return httpx.Response(status, json=doc, headers=hdrs)
            if body.get('group') == 'f|sel||ZZ|all':
                return httpx.Response(400, json={'error': 'invalid_request', 'message': 'unknown broker code ZZ'})
            return httpx.Response(200, json={'as_of': '2026-11-09', **body, 'api_key': PLANTED, 'note': 'http://terminal-api.railway.internal:8080/x'})
        return super().answer(method, url, content)

    def stream(self, method, url, params=None, headers=None, content=None):
        if url.startswith(WORKER_URL):
            # the worker's answer as it sends it (C1207-C01): its JSON gzipped when the caller takes gzip
            FakeApi.calls.append({'method': method, 'url': url, 'params': {}, 'body': content, 'headers': dict(headers or {})})
            answer = self.answer(method, url, content)
            gz = 'gzip' in (headers or {}).get('accept-encoding', '') and answer.status_code == 200 and LbApi.gzipped
            body = gzip.compress(answer.content, mtime=0) if gz else answer.content
            hdrs = httpx.Headers({**dict(answer.headers), **({'content-encoding': 'gzip'} if gz else {})})

            class Raw:
                status_code = answer.status_code
                headers = hdrs

                async def __aenter__(self):
                    return self

                async def __aexit__(self, *exc):
                    return False

                async def aiter_raw(self):
                    for k in range(0, len(body), 4096):
                        yield body[k:k + 4096]
            return Raw()
        if not url.startswith('https://bucket.example/'):
            return super().stream(method, url, params, headers, content)
        FakeApi.calls.append({'method': method, 'url': url, 'params': {}, 'body': None, 'headers': dict(headers or {})})
        fam, name = url.rsplit('/', 2)[1:]
        body = FAMILIES[fam][name]

        class Answer:
            status_code = 200
            headers = httpx.Headers({})

            async def __aenter__(self):
                return self

            async def __aexit__(self, *exc):
                return False

            async def aiter_bytes(self):
                yield body
        return Answer()


@pytest.fixture
def lb_api(api, monkeypatch):
    monkeypatch.setattr(httpx, 'AsyncClient', LbApi)
    LbApi.worker_calls, LbApi.gzipped, LbApi.refusals = [], True, {}
    bp.WARMER.last.clear()                       # UD203: each test opens the page afresh (one warm a minute per part)
    return LbApi


def beta(settings, worker=True):
    return dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY,
                               **({'broker_pnl_worker_url': WORKER_URL, 'broker_pnl_worker_key': WORKER_KEY} if worker else {}))


@pytest.fixture
def gw(settings, store, lb_api):
    """The beta's switch off: the configured owner holds '*'."""
    with TestClient(create_app(beta(settings), store, FakeOrc())) as c:
        yield c


# ---- the files ----------------------------------------------------------------------------------------------------------

def test_the_files_need_a_session_and_come_from_terminal_apis_family_with_the_gateway_key(gw):
    assert gw.get('/api/v1/leaderboard/index').status_code == 401
    login(gw)
    index = gw.get('/api/v1/leaderboard/index')
    assert index.status_code == 200 and set(index.json()['files']) == {'leaderboard-day', 'leaderboard-investor', 'leaderboard-nonreg', 'leaderboard-nonreg-recent'}
    sha = index.json()['files']['leaderboard-day']['sha256']
    r = gw.get(f'/api/v1/leaderboard/file/leaderboard-day?sha={sha}')
    assert r.status_code == 200 and r.json() == {'schema': 1, 'name': 'leaderboard-day'}
    sha = index.json()['files']['leaderboard-nonreg-recent']['sha256']       # the Nego + Cash tab's first read (3.1)
    r = gw.get(f'/api/v1/leaderboard/file/leaderboard-nonreg-recent?sha={sha}')
    assert r.status_code == 200 and r.json() == {'schema': 1, 'name': 'leaderboard-nonreg-recent'}
    assert all(x['headers']['x-terminal-proxy-key'] == KEY for x in terminal_calls())
    for name in ('leaderboard-meta', 'leaderboard-day-2026-11-09', 'overview-meta', 'sector-meta'):
        r = gw.get(f'/api/v1/leaderboard/file/{name}')
        assert r.status_code == 400 and r.json()['error']['code'] == 'LEADERBOARD_INVALID_NAME', name
        assert 'leaderboard-day, leaderboard-investor, leaderboard-nonreg, leaderboard-nonreg-recent' in r.json()['error']['message']


def test_the_overview_files_the_page_reads_come_under_its_own_capability_and_no_other(gw):
    assert gw.get('/api/v1/leaderboard/overview/index').status_code == 401
    login(gw)
    index = gw.get('/api/v1/leaderboard/overview/index')
    assert index.status_code == 200 and set(index.json()['files']) == {'overview-meta', 'overview-series', 'overview-stocks'}
    sha = index.json()['files']['overview-stocks']['sha256']
    r = gw.get(f'/api/v1/leaderboard/overview/file/overview-stocks?sha={sha}')
    assert r.status_code == 200 and r.json() == {'schema': 1, 'name': 'overview-stocks'}
    r = gw.get('/api/v1/leaderboard/overview/file/overview-day-2026-11-09')
    assert r.status_code == 400 and r.json()['error']['code'] == 'OVERVIEW_INVALID_NAME'
    # the Overview's own routes keep every file of the family
    assert 'overview-day-2026-11-09' in gw.get('/api/v1/overview/index').json()['files']


def test_the_published_names_are_the_publishers():
    for name in ('leaderboard-day', 'leaderboard-investor', 'leaderboard-nonreg', 'leaderboard-nonreg-recent'):
        assert lb.NAME.fullmatch(name)
    assert not lb.NAME.fullmatch('leaderboard-nonreg-recent-x') and not lb.NAME.fullmatch('leaderboard-recent')
    for name in ('overview-meta', 'overview-series', 'overview-stocks'):
        assert lb.OVERVIEW_NAME.fullmatch(name)
    pub = ROOT / 'apps/terminal-publisher/leaderboard.py'
    if pub.is_file():                                   # the data side's module (EXEC-LEADERBOARD LB-DATA), once merged
        import re
        found = re.search(r"^NAME = re\.compile\(r'([^']+)'\)", pub.read_text(), re.M)
        assert found and found.group(1) == lb.NAME.pattern, 'edge-bff\'s name rule is not the publisher\'s'


# ---- the worker routes ----------------------------------------------------------------------------------------------------

def test_the_group_route_checks_the_key_and_names_what_it_takes(gw):
    h = login(gw)
    for body in ({'group': 'all|all|||all'}, {'group': 'f|all||inst'}, {'group': 'f|sel||Y|all'}, {'group': 'f|sel||YP|inst'},
                 {'group': 'x|all|||inst'}, {'group': 'f|sel||' + 'AB' * 41 + '|all'}, {'group': 7}, {},
                 # UD162: a mixed group is chosen brokers each with D or F, at most 40 brokers
                 {'group': 'mix|sel||AKX|all'}, {'group': 'mix|all|||all'}, {'group': 'mix|sel||AKF|inst'}, {'group': 'mix|sel||AK|all'},
                 {'group': 'mix|sel||' + ''.join(f'{chr(65 + i // 26)}{chr(65 + i % 26)}{"DF"[i % 2]}' for i in range(41)) + '|all'}):
        r = gw.post('/api/v1/leaderboard/group', headers=h, json=body)
        assert r.status_code == 400 and r.json()['error']['details']['fields'] == ['group'], (body, r.text)
        assert '<inv>|<brk>||<codes>|<cls>' in r.json()['error']['details']['expected']['group']
    r = gw.post('/api/v1/leaderboard/group', headers=h, json=[])
    assert r.status_code == 400 and r.json()['error']['details']['fields'] == ['body']
    assert not LbApi.worker_calls


def test_the_group_route_needs_csrf_and_relays_the_workers_answer_without_private_keys(gw):
    h = login(gw)
    assert gw.post('/api/v1/leaderboard/group', headers=ORIGIN, json={'group': 'f|all|||inst'}).status_code == 403
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'd|sel||YPAKYP|all'})
    assert r.status_code == 200, r.text
    assert r.json()['group'] == 'd|sel||AKYP|all' and PLANTED not in r.text and 'railway.internal' not in r.text
    sent = LbApi.worker_calls[-1]
    assert sent['url'] == f'{WORKER_URL}/v1/leaderboard/group' and sent['body'] == {'group': 'd|sel||AKYP|all'}
    # UD162: a mixed group is sent canonical (sorted, once), and one investor type for every broker is the plain key
    assert gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'mix|sel||DXDBKFAKFAKDBKF|all'}).status_code == 200
    assert LbApi.worker_calls[-1]['body'] == {'group': 'mix|sel||AKDAKFBKFDXD|all'}
    assert gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'mix|sel||KZFAKF|all'}).status_code == 200
    assert LbApi.worker_calls[-1]['body'] == {'group': 'f|sel||AKKZ|all'}
    # UD951: the answer without the daily nets is asked with daily false; true is what an absent one means
    assert gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|all|||inst', 'daily': False}).status_code == 200
    assert LbApi.worker_calls[-1]['body'] == {'group': 'f|all|||inst', 'daily': False}
    assert gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|all|||inst', 'daily': True}).status_code == 200
    assert LbApi.worker_calls[-1]['body'] == {'group': 'f|all|||inst'}
    asked = len(LbApi.worker_calls)
    for daily in ('false', 0, None):
        bad = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|all|||inst', 'daily': daily})
        details = bad.json()['error']['details']
        assert bad.status_code == 400 and details['fields'] == ['daily'] and 'daily is true' in details['expected']['daily']
    assert len(LbApi.worker_calls) == asked
    headers = [x for x in FakeApi.calls if x['url'].startswith(WORKER_URL)][-1]['headers']
    assert headers['x-broker-pnl-worker-key'] == WORKER_KEY and len(headers['x-broker-pnl-owner']) == 16
    assert r.headers['cache-control'] == 'private, no-store'
    # the worker's refusal is relayed with its reason, never as the page's sign-in or plan
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|sel||ZZ|all'})
    assert r.status_code == 400 and r.json()['error']['code'] == 'INVALID_INPUT' and r.json()['error']['details']['reason'] == 'invalid_request'


RANGE_SAY = 'The range starts before 2025-08-13, the oldest broker date the Leaderboard holds. Pick a start on or after 2025-08-13.'


def test_a_worker_refusal_reaches_the_page_with_its_sentence_for_the_person(gw):
    """C1207-C02: the worker's `say` (the dates a range may take, the unknown broker code) is the refusal's reason and its
    message; its code moves to details.code. A sentence with markup, a quote or a name of the system is dropped (the code
    stays the reason, the message the generic one)."""
    h = login(gw)
    unknown = 'Unknown broker codes QQ, ZZ. Pick brokers from the broker list.'
    LbApi.refusals = {
        'f|sel||QQZZ|all': (400, {'error': 'invalid_request', 'message': 'Check the listed fields.', 'say': unknown,
                                  'fields': [{'field': 'group', 'problem': 'unknown broker code(s) QQ, ZZ: leaderboard-day brokers.code'}]}, {}),
        'd|sel||QQ|all': (400, {'error': 'invalid_request', 'say': 'Pick <b>codes</b> from leaderboard-day brokers.code.',
                                'fields': [{'field': 'group', 'problem': 'x'}]}, {}),
        'd|sel||QZ|all': (400, {'error': 'invalid_request', 'say': 'The worker holds 300 dates on http://x.railway.internal',
                                'fields': [{'field': 'group', 'problem': 'x'}]}, {}),
    }
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|sel||ZZQQ|all'})
    err = r.json()['error']
    assert r.status_code == 400 and err['code'] == 'INVALID_INPUT' and err['message'] == unknown
    assert err['details'] == {'reason': unknown, 'code': 'invalid_request', 'fields': ['group']}
    for key in ('d|sel||QQ|all', 'd|sel||QZ|all'):
        err = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': key}).json()['error']
        assert err['details'] == {'reason': 'invalid_request', 'fields': ['group']}, key
        assert err['message'] == 'Some fields are not valid. Check them and try again.'
    # the Custom route's range refusal the same way (the worker's oldest broker date)
    from app import terminal_access
    refused = terminal_access.refused_answer(400, {'error': 'invalid_request', 'say': RANGE_SAY, 'fields': [{'field': 'from'}]},
                                             {}, 'w', worker=True)
    assert refused.message == RANGE_SAY and refused.details == {'reason': RANGE_SAY, 'code': 'invalid_request', 'fields': ['from']}
    # terminal-api's prose never reaches the page, whatever field it is in
    plain = terminal_access.refused_answer(400, {'error': 'invalid_request', 'say': RANGE_SAY, 'fields': [{'field': 'from'}]}, {}, 't')
    assert plain.message is None and plain.details == {'reason': 'invalid_request', 'fields': ['from']}


def test_a_full_worker_queue_is_busy_with_its_wait_never_a_plan_limit(gw):
    """C1207-C01 and D03: the worker's 429 busy (its queue, or the account's lane) answers 429 BUSY with Retry-After and the
    wait in the message; never LIMIT_REACHED "your plan's limit ... upgrade". terminal-api's busy gate the same."""
    h = login(gw)
    LbApi.refusals = {'f|sel||AK|all': (429, {'error': 'busy', 'message': 'x', 'retry_after_s': 5, 'lane': 'account'}, {'retry-after': '5'}),
                      'd|sel||AK|all': (429, {'error': 'busy', 'message': 'x', 'retry_after_s': 7, 'lane': 'all'}, {'retry-after': '7'})}
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|sel||AK|all'})
    assert r.status_code == 429 and r.headers['retry-after'] == '5' and r.json()['error']['code'] == 'BUSY'
    assert r.json()['error']['message'] == 'Several of your requests are still being computed. Try again in 5 seconds.'
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'd|sel||AK|all'})
    assert r.json()['error']['message'] == 'Many requests are being computed right now. Try again in 7 seconds.'
    assert 'plan' not in r.text and 'upgrade' not in r.text
    from app import terminal_access
    gate = terminal_access.refused_answer(429, {'error': 'busy', 'retry_after_s': 10}, {}, 'terminal-api broker_pnl/custom')
    assert (gate.code, gate.details) == ('BUSY', {'retry_after_s': 10})
    quota = terminal_access.refused_answer(429, {'error': 'quota_exceeded', 'quota': 'files_per_hour', 'limit': 60, 'retry_after_s': 9}, {}, 't')
    assert quota.code == 'LIMIT_REACHED' and quota.details['limit'] == 'terminal.files_per_hour'   # a plan quota stays one


def test_a_clean_worker_answer_goes_on_as_its_bytes_never_parsed(gw, monkeypatch):
    """C1207-C01: the worker's gzip answer is not parsed, walked, written and compressed again on the event loop: its
    bytes reach the page as they came when they hold nothing public_data would change; an answer that holds one is
    parsed and filtered (in a thread)."""
    from app import client
    h = login(gw)
    seen = []
    real = client.page_json
    monkeypatch.setattr(lb, 'page_json', lambda raw, gz, *a: seen.append((raw, gz)) or real(raw, gz, *a))

    def no_parse(*a, **k):
        raise AssertionError('a clean answer was parsed')
    LbApi.refusals = {}
    original = LbApi.answer

    def clean(self, method, url, content):
        if url.startswith(WORKER_URL):
            LbApi.worker_calls.append({'url': url, 'body': json.loads(content)})
            return httpx.Response(200, json={'as_of': '2026-11-09', 'group': 'f|all|||inst', 'daily': {'fnet': {'BBCA': [1, None, -2]}}})
        return original(self, method, url, content)
    monkeypatch.setattr(LbApi, 'answer', clean)
    monkeypatch.setattr(client, 'json', types.SimpleNamespace(loads=no_parse, dumps=json.dumps))   # client.py's json only
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|all|||inst'})
    monkeypatch.undo()
    assert r.status_code == 200 and r.json()['daily'] == {'fnet': {'BBCA': [1, None, -2]}}
    raw, gz = seen[-1]
    assert gz is True and r.headers['content-encoding'] == 'gzip'
    # page_json hands back the very bytes it was given
    assert client.page_json(raw, True, 1 << 20, 0)[0] is raw
    plain = b'{"a":1}'
    assert client.page_json(plain, False, 1 << 20, 1 << 10) == (plain, False)
    for unsafe in (b'{"Token":"x","a":1}', b'{"a":"http://w.railway.internal:8080"}', b'{"a":"\\u0074oken"}'):
        body, packed = client.page_json(unsafe, False, 1 << 20, 1 << 10)
        assert body != unsafe and b'railway.internal' not in body and b'"Token"' not in body, unsafe
    assert client.page_json(b'[1]', False, 1 << 20, 0) is None and client.page_json(b'xx', True, 1 << 20, 0) is None
    assert client.page_json(gzip.compress(b'{"a":"' + b'x' * 5000 + b'"}'), True, 1000, 0) is None      # past the cap


def test_the_overview_files_refusals_name_this_route_and_its_names(gw):
    """C1207-C05 (b): the Overview files served under the Leaderboard name this route and its three names, never the
    Overview's own route or a name this route refuses."""
    login(gw)
    r = gw.get('/api/v1/leaderboard/overview/file/overview-day-2026-11-09')
    m = r.json()['error']['message']
    assert r.status_code == 400 and 'GET /api/v1/leaderboard/overview/index' in m and 'overview-day' not in m
    assert 'overview-meta, overview-series, overview-stocks' in m
    r = gw.get('/api/v1/leaderboard/overview/file/overview-meta?sha=' + 'a' * 64)
    assert r.status_code == 409 and '/api/v1/leaderboard/overview/index' in r.json()['error']['message']
    r = gw.get('/api/v1/leaderboard/overview/file/overview-meta?sha=xyz')
    assert r.status_code == 400 and '/api/v1/leaderboard/overview/index' in r.json()['error']['message']
    # the Overview's own route keeps its own texts
    r = gw.get('/api/v1/overview/file/overview-foo')
    assert r.status_code == 400 and 'GET /api/v1/overview/index' in r.json()['error']['message']


def test_the_custom_route_checks_its_dates_and_its_group(gw):
    h = login(gw)
    for body, bad in (({'from': '2015-12-31', 'to': '2026-11-09'}, ['from']), ({'from': '2026-11-09', 'to': '2026-10-01'}, ['to']),
                      ({'from': '2026-13-01', 'to': '2026-11-01'}, ['from', 'to']), ({'from': '2026-10-01', 'to': '2026-11-09', 'group': 'all|all|||all'}, ['group'])):
        r = gw.post('/api/v1/leaderboard/custom', headers=h, json=body)
        assert r.status_code == 400 and r.json()['error']['details']['fields'] == bad, (body, r.text)
    r = gw.post('/api/v1/leaderboard/custom', headers=h, json={'from': '2026-10-27', 'to': '2026-11-09', 'group': 'all|all|||niche'})
    assert r.status_code == 200 and LbApi.worker_calls[-1]['body'] == {'from': '2026-10-27', 'to': '2026-11-09', 'group': 'all|all|||niche'}
    assert LbApi.worker_calls[-1]['url'].endswith('/v1/leaderboard/custom')


def test_without_the_worker_the_two_routes_say_so_and_the_files_still_come(settings, store, lb_api):
    with TestClient(create_app(beta(settings, worker=False), store, FakeOrc())) as c:
        h = login(c)
        for path, body in (('/api/v1/leaderboard/group', {'group': 'f|all|||inst'}), ('/api/v1/leaderboard/custom', {'from': '2026-10-27', 'to': '2026-11-09'})):
            r = c.post(path, headers=h, json=body)
            assert r.status_code == 503 and r.json()['error']['code'] == 'LEADERBOARD_NOT_CONFIGURED', r.text
            assert 'not available on this server right now' in r.json()['error']['message']
        assert c.get('/api/v1/leaderboard/index').status_code == 200
        assert not LbApi.worker_calls


# ---- the beta only (the user 2026-12-07: "Untuk leaderboard cukup di beta dulu for now") ----------------------------------

def test_the_tab_is_a_beta_only_page():
    assert 'leaderboard' in BETA_ONLY_PAGES and 'leaderboard' in BETA_ONLY_TABS
    assert beta_only('leaderboard.view') and not beta_only('broker_pnl.view')
    admin = Principal(user_id=1, owner_key='o', username='a', role='admin', plan_key='admin', status='active',
                      expires_at=None, mfa_ok=True, capabilities=frozenset({'*'}))
    assert admin.can('leaderboard.view')                                             # the beta: the admin opens it
    assert not dataclasses.replace(admin, live=True).can('leaderboard.view')         # the live site: no one, '*' included


def test_the_live_site_hides_the_tab_and_refuses_every_leaderboard_route(settings, store, lb_api, monkeypatch, tmp_path):
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text('<!doctype html><title>leaderboard</title>')
    (tmp_path / 'assets' / 'index-abc123.js').write_text('void 0')
    monkeypatch.setattr(main, 'LEADERBOARD_APP', tmp_path)
    site = dataclasses.replace(live_of(settings), terminal_url=URL, terminal_proxy_key=KEY, broker_pnl_worker_url=WORKER_URL,
                               broker_pnl_worker_key=WORKER_KEY)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        assert 'leaderboard' in c.get('/api/v1/auth/config').json()['hidden_tabs']
        make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        for headers in (h, ORIGIN):
            for method, path, body in (('GET', '/api/v1/leaderboard/index', None), ('GET', '/api/v1/leaderboard/file/leaderboard-day', None),
                                       ('GET', '/api/v1/leaderboard/overview/index', None), ('GET', '/api/v1/leaderboard/overview/file/overview-meta', None),
                                       ('POST', '/api/v1/leaderboard/group', {'group': 'f|all|||inst'}),
                                       ('POST', '/api/v1/leaderboard/custom', {'from': '2026-10-27', 'to': '2026-11-09'}),
                                       ('GET', '/leaderboard', None), ('GET', '/leaderboard-app/', None), ('GET', '/leaderboard-app/assets/index-abc123.js', None)):
                r = c.post(path, headers=headers, json=body) if method == 'POST' else c.get(path, headers=headers)
                assert r.status_code == 404 and r.json()['error']['code'] == 'NOT_FOUND', (path, r.status_code, r.text)
        assert not LbApi.worker_calls and not [x for x in terminal_calls() if '/leaderboard' in x['url']]
        held = c.get('/api/v1/auth/session', headers=h).json()['access']['capabilities']
        assert 'leaderboard.view' not in held
        # the Overview's own files stay on the live site (another tab)
        assert c.get('/api/v1/overview/index', headers=h).status_code == 200


def test_the_beta_serves_the_page_and_its_app(gw, monkeypatch, tmp_path):
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text('<!doctype html><title>leaderboard</title>')
    (tmp_path / 'assets' / 'index-abc123.js').write_text('void 0')
    monkeypatch.setattr(main, 'LEADERBOARD_APP', tmp_path)
    login(gw)
    assert gw.get('/leaderboard').status_code == 200
    r = gw.get('/leaderboard-app/')
    assert r.status_code == 200 and 'leaderboard' in r.text
    assert "connect-src 'self'" in r.headers['content-security-policy']
    assert gw.get('/leaderboard-app/assets/index-abc123.js').status_code == 200
    assert gw.get('/api/v1/auth/session').json()['capabilities']['leaderboard'] is True


# ---- the capability -----------------------------------------------------------------------------------------------------

def test_the_migration_adds_one_flag_no_plan_holds_and_refuses_a_second_run(database):
    with psycopg.connect(database) as c:
        rows = c.execute("SELECT capability_key, kind, data_scope, display_name FROM edge_bff.capabilities "
                         "WHERE capability_key LIKE 'leaderboard%' AND capability_key NOT LIKE '%.teaser' ORDER BY 1").fetchall()
        assert rows == [('leaderboard.view', 'flag', None, 'Leaderboard')]
        # the tab's lock page is a right of its own since 20261215_051 (tests/test_tab_states.py): no plan opens the tab
        assert not c.execute("SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'leaderboard%' "
                             "AND capability_key NOT LIKE '%.teaser'").fetchall()
    with psycopg.connect(database) as c, pytest.raises(psycopg.errors.RaiseException, match='ran already'):
        c.execute(MIGRATION.read_text())
    text = MIGRATION.read_text()
    assert '-- Rollback' in text and 'DELETE FROM edge_bff.capabilities' in text


def test_the_tab_is_released_in_the_release_file():
    assert releases.CURRENT.tabs()['leaderboard'] == 'released'


def test_no_plan_holds_the_tab_so_a_paid_account_on_the_beta_is_refused(on, store, lb_api):
    with TestClient(create_app(beta(on), store, FakeOrc())) as c:
        u = make_user(store, 'payer', 'payer-password')
        subscribe(store, u['user_id'], 'paid')
        h = sign_in(c, 'payer', 'payer-password')
        for method, path, body in (('GET', '/api/v1/leaderboard/index', None), ('GET', '/api/v1/leaderboard/overview/index', None),
                                   ('POST', '/api/v1/leaderboard/group', {'group': 'f|all|||inst'}),
                                   ('POST', '/api/v1/leaderboard/custom', {'from': '2026-10-27', 'to': '2026-11-09'})):
            r = c.post(path, headers=h, json=body) if method == 'POST' else c.get(path, headers=h)
            assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', (path, r.text)
        assert not LbApi.worker_calls and not [x for x in terminal_calls() if '/leaderboard' in x['url']]


# ---- UD203: the worker sleeps when idle; the page wakes it and waits while it loads ---------------------------------------

def test_opening_the_page_wakes_the_workers_leaderboard_part_and_a_loading_worker_is_warming(gw):
    import time
    h = login(gw)
    assert gw.get('/api/v1/leaderboard/index', headers=h).status_code == 200
    end = time.monotonic() + 2
    while not LbApi.worker_calls and time.monotonic() < end:
        time.sleep(0.02)
    assert [(x['url'], x['body']) for x in LbApi.worker_calls] == [(f'{WORKER_URL}/v1/warm', {'part': 'leaderboard'})]
    # the Overview files the page reads under its path are not the page opening
    LbApi.worker_calls.clear(); bp.WARMER.last.clear()
    assert gw.get('/api/v1/leaderboard/overview/index', headers=h).status_code == 200
    time.sleep(0.1)
    assert not LbApi.worker_calls
    LbApi.refusals = {'f|sel||AK|all': (503, {'error': 'leaderboard_not_ready', 'message': 'loading', 'retry_after_s': 5}, {'retry-after': '5'})}
    r = gw.post('/api/v1/leaderboard/group', headers=h, json={'group': 'f|sel||AK|all'})
    assert r.status_code == 503 and r.headers['retry-after'] == '5', r.text
    assert r.json()['error']['code'] == 'WARMING' and r.json()['error']['details'] == {'reason': 'leaderboard_not_ready', 'retry_after_s': 5}
    assert r.json()['error']['message'] == errors.MESSAGES['WARMING']
