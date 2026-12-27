"""EXEC-BROKER-PNL P4 (the user's go 2026-12-05: "setuju UD126, go P0 sampai P6"; verification/broker_pnl/CONTRACT.md
sections 3 and 5): the Broker P&L page's data through this gateway (app/broker_pnl.py).

- /api/v1/broker_pnl/index and /file/<name> relay terminal-api's family `broker_pnl` (app/pages.py PageFiles: the
  gateway key, broker_pnl.view before the caches, the family's names and codes);
- POST /api/v1/broker_pnl/aggregate checks its body (period, investor, show, at most MAX_BROKERS (240, UD162) broker-side keys, behaviour),
  names every wrong field and what it takes, and relays terminal-api's answer through client.public_data;
- GET /api/v1/broker_pnl/stock/<ticker> asks terminal-api's /bundle for price, broker and events with the principal's
  headers, reads only the files its window needs, checks them against their sha256, keeps the Regular board, and cuts
  the window: from 2025-01-02 on the beta, 365 days back from the newest price on the live site (UD126 "1B");
- POST /api/v1/broker_pnl_lab/custom: behind broker_pnl_lab.custom, a family of principal.BETA_ONLY_TABS: 404 NOT_FOUND on
  the live site for everyone, the admin's '*' included; the public auth/config does not name it;
- the migration 20261206_050: two flags and the items family broker_pnl.criterion (the Accumulation criteria,
  tests/test_broker_pnl_criteria.py), no plan row, refuses a second run; the tab is released, the lab family is not
  a tab of the release file; the paid plan opens it since 20261227_040 (EXEC-LIVE-PARITY stage 3), its Custom periods of the main page stay the beta's.
The page itself (apps/edge-bff/broker_pnl, built into static/broker_pnl-app) has its own tests (vitest, tests/look)."""
import asyncio
import dataclasses
import gzip
import time
import hashlib
import json
from pathlib import Path

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from app import broker_pnl as bp, errors, main, releases
from app.config import LIVE
from app.main import create_app
from app.principal import BETA_ONLY_PAGES, BETA_ONLY_TABS, beta_only
from conftest import FakeOrc
from test_beta_live_site import db, live_of
from test_edge import ORIGIN, login
from test_plan_catalog import subscribe
from test_principal import make_user, on, sign_in, workers  # noqa: F401 - the fixtures
from test_terminal_access import KEY, URL, FakeApi, api, terminal_calls  # noqa: F401 - the fixture

ROOT = Path(__file__).resolve().parents[3]
MIGRATION = ROOT / 'database/migrations/20261206_050_edge_bff_broker_pnl_capability.sql'
PLANTED = 'planted-private-value-0123456789'


def gz(doc):
    return gzip.compress(json.dumps(doc, separators=(',', ':')).encode(), mtime=0)


def price(dates, close):
    return {'schema_version': 1, 'dataset': 'price', 'columns': ['d', 'o', 'h', 'l', 'c', 'v'], 'd': dates,
            'o': close, 'h': close, 'l': close, 'c': close, 'v': [1] * len(dates)}


def broker(rows):
    cols = ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf']
    return {'schema_version': 1, 'dataset': 'broker', 'columns': cols, **{c: [r[k] for r in rows] for k, c in enumerate(cols)}}


# the bucket: yearly files of 2024 (outside every window), 2025 and 2026, the broker archive, the events file with a basis
FILES = {
    'price-2024': gz(price(['2024-12-30', '2024-12-31'], [900, 905])),
    'price-2025': gz(price(['2025-01-02', '2025-06-02', '2025-11-20', '2025-12-30'], [910, 950, 1000, 1010])),
    'price-2026': gz(price(['2026-01-02', '2026-11-09', '2026-11-20'], [1020, 1100, 1110])),
    'broker-archive': gz(broker([['2024-12-30', 'XA', 'Domestic', 'Regular', 1e6, 0, 10, 0, 1, 0]])),
    'broker-2025': gz(broker([['2025-01-02', 'XA', 'Domestic', 'Regular', 910000, 0, 10, 0, 1, 0],
                              ['2025-06-02', 'XA', 'Domestic', 'Negotiated', 9e6, 0, 100, 0, 1, 0],
                              ['2025-06-02', 'XB', 'Foreign', 'Regular', 0, 95000, 0, 1, 0, 1],
                              ['2025-11-20', 'XB', 'Foreign', 'Regular', 50000, 50000, 1, 1, 1, 1]])),
    'broker-2026': gz(broker([['2026-11-09', 'XA', 'Domestic', 'Regular', 0, 110000, 0, 1, 0, 1]])),
    'events': gz({'schema_version': 1, 'dataset': 'events', 'columns': ['d'], 'd': [],
                  'basis': {'columns': ['ex', 'type', 'factor', 'status'], 'ex': ['2024-06-03', '2025-09-01'],
                            'type': ['STOCK_SPLIT', 'RIGHT_ISSUE'], 'factor': [5, 1.25], 'status': ['terms', 'terms']}}),
}
INDEX = {n: gz({'schema_version': 1, 'as_of': '2026-11-09'}) for n in ('broker_pnl-meta', 'broker_pnl-stocks-3m', 'broker_pnl-sides-3m',
                                                                    'broker_pnl-returns')}


def entry(name, year=None, pack=None):
    b = FILES[name]
    return {'year': year, 'url': f'https://bucket.example/{name}', 'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b),
            'rows': 1, **({'pack': pack} if pack else {})}


class PnlApi(FakeApi):
    """terminal-api's broker_pnl family, /bundle, /broker_pnl/aggregate and /broker_pnl/custom, and the bucket."""
    bundle_locked = set()
    damaged = False
    delay, inflight, peak = 0.0, 0, 0    # a bucket read's wait (s), the reads in flight and their most at once
    custom_extra = {}                    # planted into the custom answer (the raw relay's test)

    def answer(self, method, url, content):
        if url.endswith('/api/terminal/v1/broker_pnl') and method == 'GET':
            return httpx.Response(200, json={'finished_at': '2026-11-20T11:00:00Z', 'files': {
                n: {'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b), 'rows': 1, 'as_of': '2026-11-09'} for n, b in INDEX.items()}})
        if url.endswith('/api/terminal/v1/broker_pnl') and method == 'POST':
            name = json.loads(content)['names'][0]
            b = INDEX[name]
            return httpx.Response(200, json={'files': [{'name': name, 'url': f'https://bucket.example/page/{name}',
                                                        'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b)}]})
        if url.endswith('/api/terminal/v1/bundle'):
            sets = {'price': {'data_through': '2026-11-20', 'files': [entry('price-2024', 2024), entry('price-2025', 2025), entry('price-2026', 2026)]},
                    'broker': {'data_through': '2026-11-09', 'files': [entry('broker-archive', pack='broker-archive'), entry('broker-2025', 2025), entry('broker-2026', 2026)]},
                    'events': {'data_through': '2026-11-09', 'files': [entry('events')]}}
            for n in PnlApi.bundle_locked:
                sets[n] = {'locked': True, 'capability': f'terminal.dataset:{n}'}
            return httpx.Response(200, json={'ticker': json.loads(content)['ticker'], 'datasets': sets, 'token': PLANTED})
        if url.endswith('/api/terminal/v1/broker_pnl/aggregate'):
            return httpx.Response(200, json={'as_of': '2026-11-09', 'columns': ['ticker', 'corr'], 'rows': [['AAAA', 0.25]],
                                             'api_key': PLANTED, 'note': 'http://terminal-api.railway.internal:8080/x'})
        if url.endswith('/api/terminal/v1/broker_pnl/custom'):
            asked = json.loads(content)
            return httpx.Response(200, json={**asked, 'sessions': [], 'columns': ['ticker'], 'rows': [], **PnlApi.custom_extra})
        return super().answer(method, url, content)

    def stream(self, method, url, params=None, headers=None, content=None):
        if not url.startswith('https://bucket.example/'):
            return super().stream(method, url, params, headers, content)
        FakeApi.calls.append({'method': method, 'url': url, 'params': {}, 'body': None, 'headers': dict(headers or {})})
        name = url.rsplit('/', 1)[1]
        body = INDEX.get(name) or FILES[name]
        if PnlApi.damaged and name == 'price-2026':
            body = body[:10] + bytes([body[10] ^ 0xFF]) + body[11:]      # one byte changed on the way

        class Answer:
            status_code = 200
            headers = httpx.Headers({})

            async def __aenter__(self):
                return self

            async def __aexit__(self, *exc):
                return False

            async def aiter_bytes(self):
                PnlApi.inflight += 1
                PnlApi.peak = max(PnlApi.peak, PnlApi.inflight)
                try:
                    if PnlApi.delay:
                        await asyncio.sleep(PnlApi.delay)
                    yield body
                finally:
                    PnlApi.inflight -= 1
        return Answer()


@pytest.fixture
def pnl_api(api, monkeypatch):
    monkeypatch.setattr(httpx, 'AsyncClient', PnlApi)
    PnlApi.bundle_locked, PnlApi.damaged, PnlApi.custom_extra = set(), False, {}
    PnlApi.delay, PnlApi.inflight, PnlApi.peak = 0.0, 0, 0
    bp.WARMER.last.clear()                       # UD203: each test opens the page afresh (one warm a minute per part)
    return PnlApi


@pytest.fixture
def gw(settings, store, pnl_api):
    """The beta's switch off: the configured owner holds '*'."""
    with TestClient(create_app(dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY), store, FakeOrc())) as c:
        yield c


def bucket_reads():
    return [x['url'].rsplit('/', 1)[1] for x in FakeApi.calls if x['url'].startswith('https://bucket.example/')]


# ---- the files ----------------------------------------------------------------------------------------------------------

def test_the_files_need_a_session_and_come_from_terminal_apis_family_with_the_gateway_key(gw):
    assert gw.get('/api/v1/broker_pnl/index').status_code == 401
    login(gw)
    index = gw.get('/api/v1/broker_pnl/index')
    assert index.status_code == 200 and set(index.json()['files']) == set(INDEX)
    sha = index.json()['files']['broker_pnl-meta']['sha256']
    r = gw.get(f'/api/v1/broker_pnl/file/broker_pnl-meta?sha={sha}')
    assert r.status_code == 200 and r.json() == {'schema_version': 1, 'as_of': '2026-11-09'}
    assert all(x['headers']['x-terminal-proxy-key'] == KEY for x in terminal_calls())


def test_a_name_outside_the_family_is_refused_naming_the_published_names(gw):
    login(gw)
    for name in ('broker_pnl-stocks-2y', 'broker_pnl-custom', 'sector-meta', 'broker_pnl-sides-3M', 'broker_pnl-returns-1w'):
        r = gw.get(f'/api/v1/broker_pnl/file/{name}')
        assert r.status_code == 400 and r.json()['error']['code'] == 'BROKER_PNL_INVALID_NAME', name
        assert 'broker_pnl-stocks-<20d|1m|3m|6m|ytd>' in r.json()['error']['message']
        assert 'broker_pnl-returns' in r.json()['error']['message']
    for name in ('broker_pnl-meta', 'broker_pnl-stocks-ytd', 'broker_pnl-sides-20d', 'broker_pnl-sides-1m', 'broker_pnl-stocks-6m',
                 'broker_pnl-returns'):
        assert bp.NAME.fullmatch(name), name


def test_the_returns_file_is_relayed_like_the_others_and_the_name_rule_is_the_publishers():
    """UD129: the publisher's broker_pnl-returns (the price returns to the newest price date) reaches the page by the same
    route; edge-bff's name rule takes exactly the publisher's names."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('pub_broker_pnl', ROOT / 'apps/terminal-publisher/broker_pnl.py')
    pub = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pub)
    names = ['broker_pnl-meta', pub.RETURNS_NAME, *(f'broker_pnl-{k}-{p.lower()}' for k in ('stocks', 'sides') for p in pub.PERIODS)]
    assert all(bp.NAME.fullmatch(n) and pub.NAME.fullmatch(n) for n in names)
    assert bp.NAME.pattern == pub.NAME.pattern.replace('stocks-(?:20d|1m|3m|6m|ytd)|sides-(?:20d|1m|3m|6m|ytd)',
                                                       '(?:stocks|sides)-(?:20d|1m|3m|6m|ytd)')


def test_the_returns_file_comes_through_the_file_route(gw):
    login(gw)
    sha = gw.get('/api/v1/broker_pnl/index').json()['files']['broker_pnl-returns']['sha256']
    r = gw.get(f'/api/v1/broker_pnl/file/broker_pnl-returns?sha={sha}')
    assert r.status_code == 200 and r.json() == {'schema_version': 1, 'as_of': '2026-11-09'}


# ---- the aggregate ------------------------------------------------------------------------------------------------------

def test_the_aggregate_checks_its_body_and_names_what_each_field_takes(gw):
    h = login(gw)
    for body, bad in (({'period': '2Y'}, ['period']), ({'period': '3M', 'investor': 'X', 'show': 'flat'}, ['investor', 'show']),
                      ({'period': '3M', 'brokers': ['YP']}, ['brokers']), ({'period': '3M', 'brokers': [f'B{i}-D' for i in range(bp.MAX_BROKERS + 1)]}, ['brokers']),
                      ({'period': '3M', 'behaviour': 'hold'}, ['behaviour']), ([], ['body'])):
        r = gw.post('/api/v1/broker_pnl/aggregate', headers=h, json=body)
        assert r.status_code == 400 and r.json()['error']['details']['fields'] == bad, (body, r.text)
        if bad != ['body']:
            assert set(r.json()['error']['details']['expected']) == set(bad)
    assert not [x for x in terminal_calls() if x['url'].endswith('/aggregate')]


def test_the_aggregate_needs_csrf_and_relays_terminal_apis_answer_without_private_keys(gw):
    h = login(gw)
    assert gw.post('/api/v1/broker_pnl/aggregate', headers=ORIGIN, json={'period': '3M'}).status_code == 403
    r = gw.post('/api/v1/broker_pnl/aggregate', headers=h, json={'period': '3M', 'show': 'uw', 'brokers': ['XB-F', 'XA-D', 'XA-D'], 'behaviour': 'dipadd'})
    assert r.status_code == 200, r.text
    assert r.json()['rows'] == [['AAAA', 0.25]] and PLANTED not in r.text and 'railway.internal' not in r.text
    sent = [x for x in terminal_calls() if x['url'].endswith('/api/terminal/v1/broker_pnl/aggregate')][-1]
    assert json.loads(sent['body']) == {'period': '3M', 'investor': 'all', 'show': 'uw', 'brokers': ['XA-D', 'XB-F'], 'behaviour': 'dipadd'}
    assert sent['headers']['x-terminal-proxy-key'] == KEY and 'x-terminal-capabilities' in sent['headers']


# ---- one stock ------------------------------------------------------------------------------------------------------------

def test_the_stock_window_reads_the_bundle_and_cuts_the_beta_window_from_2025_01_02(gw):
    login(gw)
    r = gw.get('/api/v1/broker_pnl/stock/aaaa')                 # any case: the ticker is the bundle's
    assert r.status_code == 200, r.text
    doc = r.json()
    assert doc['ticker'] == 'AAAA' and doc['site'] == 'beta' and doc['from'] == '2025-01-02'
    assert doc['price']['d'] == ['2025-01-02', '2025-06-02', '2025-11-20', '2025-12-30', '2026-01-02', '2026-11-09', '2026-11-20']
    assert doc['price']['columns'] == ['d', 'o', 'h', 'l', 'c'] and 'v' not in doc['price']
    # the Regular board only, the investor type as D/F; a row whose lots net to 0 stays (its buy value is traded value)
    assert doc['broker']['d'] == ['2025-01-02', '2025-06-02', '2025-11-20', '2026-11-09']
    assert doc['broker']['i'] == ['D', 'F', 'F', 'D'] and doc['broker']['b'] == ['XA', 'XB', 'XB', 'XA']
    assert doc['through'] == {'price': '2026-11-20', 'broker': '2026-11-09'}
    # the basis rows after the window's start only (an older action restates no row of the window)
    assert doc['basis']['ex'] == ['2025-09-01'] and doc['basis']['factor'] == [1.25]
    sent = [x for x in terminal_calls() if x['url'].endswith('/bundle')][-1]
    assert json.loads(sent['body']) == {'ticker': 'AAAA', 'datasets': ['price', 'broker', 'events'], 'packs': True}
    # no file of 2024 and no archive: the yearly files reach the window's start
    assert sorted(bucket_reads()) == ['broker-2025', 'broker-2026', 'events', 'price-2025', 'price-2026']
    assert PLANTED not in r.text and r.headers['cache-control'] == 'private, no-store'
    # opened again: no file is downloaded again (the bytes are kept by sha256)
    FakeApi.calls.clear()
    assert gw.get('/api/v1/broker_pnl/stock/AAAA').json() == doc and bucket_reads() == []


def test_a_cold_stock_reads_its_files_at_once_and_a_warm_one_sends_its_kept_gzip_answer(gw, monkeypatch):
    """The user 2026-12-06 ("klik ticker ... lama munculnya chart"): the beta's cold stock took 4 s, its files read one after
    the other. Five files of 0.3 s each: read at once, the answer comes in well under their sum; the answer is built and
    gzipped once (in a thread) and sent again as it is."""
    login(gw)
    PnlApi.delay = 0.3
    t0 = time.perf_counter()
    r = gw.get('/api/v1/broker_pnl/stock/AAAA')
    cold = time.perf_counter() - t0
    assert r.status_code == 200 and len(bucket_reads()) == 5, r.text
    assert PnlApi.peak == 5 and cold < 1.0, (PnlApi.peak, cold)        # one after the other: 1.5 s at least
    packed = []
    monkeypatch.setattr(bp.gzip, 'compress', lambda *a, **k: packed.append(1) or gzip.compress(*a, **k))
    FakeApi.calls.clear()
    again = gw.get('/api/v1/broker_pnl/stock/AAAA')
    assert again.content == r.content and again.json() == r.json() and bucket_reads() == [] and packed == []
    assert again.headers['content-encoding'] == 'gzip'


def test_a_file_that_fails_among_the_ones_read_at_once_still_names_its_cause(gw):
    login(gw)
    PnlApi.damaged = True
    r = gw.get('/api/v1/broker_pnl/stock/AAAA')
    assert r.status_code == 502 and r.json()['error']['code'].endswith('FILE_DAMAGED'), r.text


def test_the_live_site_cuts_the_stock_window_to_365_days_and_refuses_the_lab_family(settings, store, pnl_api):
    site = dataclasses.replace(live_of(settings), terminal_url=URL, terminal_proxy_key=KEY)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        make_user(store, 'adm', 'adm-password', role='admin')
        h = sign_in(c, 'adm', 'adm-password')
        db(store, 'UPDATE edge_bff.sessions SET mfa_passed_at = now() WHERE revoked_at IS NULL AND user_id IS NOT NULL')
        r = c.get('/api/v1/broker_pnl/stock/AAAA', headers=h)
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc['site'] == LIVE and doc['from'] == '2025-11-20'          # 2026-11-20 less 365 days
        assert doc['price']['d'][0] == '2025-11-20' and doc['broker']['d'] == ['2025-11-20', '2026-11-09']
        # the beta's Custom of the main page: no route on this site, for the admin's '*' too, before the session
        for headers in (h, ORIGIN):
            r = c.post('/api/v1/broker_pnl_lab/custom', headers=headers, json={'from': '2026-10-01', 'to': '2026-11-09'})
            assert r.status_code == 404 and r.json()['error']['code'] == 'NOT_FOUND', r.text
        assert not [x for x in terminal_calls() if x['url'].endswith('/custom')]
        held = c.get('/api/v1/auth/session', headers=h).json()['access']['capabilities']
        assert 'broker_pnl.view' in held and 'broker_pnl_lab.custom' not in held
        # the public answer names the shell's beta-only pages, never the lab family
        assert c.get('/api/v1/auth/config').json()['hidden_tabs'] == sorted(BETA_ONLY_PAGES)


def test_the_live_window_starts_365_days_before_the_newest_price_never_before_2025_01_02():
    assert bp.window_from('beta', '2026-11-20') == '2025-01-02'
    assert bp.window_from(LIVE, '2026-11-20') == '2025-11-20'
    assert bp.window_from(LIVE, '2025-06-01') == '2025-01-02'
    assert bp.window_from(LIVE, None) is None


def test_the_files_a_window_needs():
    yearly = [{'year': y, 'sha256': str(y)} for y in (2023, 2024, 2025, 2026)]
    archive = {'year': None, 'pack': 'broker-archive', 'sha256': 'a'}
    assert [f['sha256'] for f in bp.chosen([archive, *yearly[2:]], '2025-11-20')] == ['2025', '2026']
    assert [f['sha256'] for f in bp.chosen([archive, *yearly[2:]], '2024-03-01')] == ['a', '2025', '2026']   # 2024 is in the archive
    assert [f['sha256'] for f in bp.chosen([{'year': None, 'pack': 'cut', 'sha256': 'c'}], '2025-01-02')] == ['c']
    assert [f['sha256'] for f in bp.chosen(yearly, '2025-01-02')] == ['2025', '2026']


def test_a_damaged_file_or_a_locked_dataset_is_refused_with_its_reason(gw):
    login(gw)
    PnlApi.damaged = True
    r = gw.get('/api/v1/broker_pnl/stock/BBBB')
    assert r.status_code == 502 and r.json()['error']['code'] == 'BROKER_PNL_FILE_DAMAGED'
    PnlApi.damaged, PnlApi.bundle_locked = False, {'broker'}
    r = gw.get('/api/v1/broker_pnl/stock/CCCC')
    assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED'
    assert r.json()['error']['details']['capability'] == 'terminal.dataset:broker'
    PnlApi.bundle_locked = {'events'}
    r = gw.get('/api/v1/broker_pnl/stock/DDDD')
    assert r.status_code == 200 and r.json()['basis'] is None and r.json()['basis_locked'] is True
    assert gw.get('/api/v1/broker_pnl/stock/BB$C').status_code in (400, 404)


# ---- the beta's custom period -----------------------------------------------------------------------------------------------

def test_the_custom_period_is_the_betas_relayed_with_its_dates_checked(gw):
    h = login(gw)
    for body, bad in (({'from': '2024-12-31', 'to': '2025-02-01'}, ['from']), ({'from': '2026-10-01', 'to': '2026-09-01'}, ['to']),
                      ({'from': '2026-13-01', 'to': '2026-11-01'}, ['from', 'to'])):
        r = gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json=body)
        assert r.status_code == 400 and r.json()['error']['details']['fields'] == bad, (body, r.text)
    r = gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json={'from': '2026-10-01', 'to': '2026-11-09'})
    assert r.status_code == 200 and r.json()['from'] == '2026-10-01'
    assert 'broker_pnl_lab' in BETA_ONLY_TABS and beta_only('broker_pnl_lab.custom') and not beta_only('broker_pnl.view')


def test_the_custom_answer_is_relayed_as_its_bytes_unless_the_privacy_filter_would_change_it(gw, monkeypatch):
    """terminal-api's Custom answer (76 MB for YTD, dev job f0630e2c) is not parsed in edge-bff when nothing in it is what
    client.public_data removes: the page gets terminal-api's bytes. A private key in any case, an internal address or a
    \\u escape sends it through the parse and the filter, as every relay."""
    h = login(gw)
    parsed = []
    real = httpx.Response.json
    monkeypatch.setattr(httpx.Response, 'json', lambda self, **kw: parsed.append(1) or real(self, **kw))
    ask = {'from': '2026-10-01', 'to': '2026-11-09'}
    r = gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json=ask)
    assert r.status_code == 200 and r.headers['content-encoding'] == 'gzip' and r.headers['cache-control'] == 'private, no-store'
    sent = httpx.Response(200, json={**ask, 'sessions': [], 'columns': ['ticker'], 'rows': []}).content   # terminal-api's bytes
    assert r.content == sent and not parsed
    for extra in ({'Token': PLANTED}, {'note': 'http://terminal-api.railway.internal:8080/x'}, {'n\\u006fte': 'x'}):
        PnlApi.custom_extra = extra
        r = gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json=ask)
        body = r.json()
        assert r.status_code == 200 and PLANTED not in r.text and 'railway.internal' not in r.text, (extra, r.text)
        assert body['from'] == '2026-10-01' and 'Token' not in body and parsed, extra
        parsed.clear()


# ---- the capabilities -------------------------------------------------------------------------------------------------------

def test_the_migration_adds_two_flags_and_an_items_family_and_refuses_a_second_run(database):
    with psycopg.connect(database) as c:
        rows = c.execute("SELECT capability_key, kind, data_scope, display_name FROM edge_bff.capabilities "
                         "WHERE capability_key LIKE 'broker\\_pnl%' AND capability_key NOT LIKE '%.teaser' ORDER BY 1").fetchall()
        # sorted here: the database's collation orders '.' and '_' differently (CI's put broker_pnl_lab first)
        assert sorted(rows) == [('broker_pnl.criterion', 'items', None, 'Broker P&L criteria'), ('broker_pnl.view', 'flag', None, 'Broker P&L'),
                                ('broker_pnl_lab.custom', 'flag', None, 'Broker P&L custom period')]
        # the plans that open the page: 20261227_040 (tests/test_paid_opens_every_page.py); its Custom periods of the main page are no plan's
        assert not c.execute("SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key = 'broker_pnl_lab.custom'").fetchall()
    with psycopg.connect(database) as c, pytest.raises(psycopg.errors.RaiseException, match='ran already'):
        c.execute(MIGRATION.read_text())
    text = MIGRATION.read_text()
    assert '-- Rollback' in text and 'DELETE FROM edge_bff.capabilities' in text


def test_the_tab_is_released_and_its_lab_family_is_no_tab_of_the_release_file():
    assert releases.CURRENT.tabs()['broker_pnl'] == 'released'
    assert 'broker_pnl_lab' not in releases.CURRENT.tabs()


def test_a_plan_without_the_tab_is_refused_and_paid_opens_it_without_its_custom_periods(on, store, pnl_api):
    site = dataclasses.replace(on, terminal_url=URL, terminal_proxy_key=KEY)
    with TestClient(create_app(site, store, FakeOrc())) as c:
        u = make_user(store, 'payer', 'payer-password')
        h = sign_in(c, 'payer', 'payer-password')
        for method, path, body in (('GET', '/api/v1/broker_pnl/index', None), ('GET', '/api/v1/broker_pnl/stock/AAAA', None),
                                   ('POST', '/api/v1/broker_pnl/aggregate', {'period': '3M'}),
                                   ('POST', '/api/v1/broker_pnl_lab/custom', {'from': '2026-10-01', 'to': '2026-11-09'})):
            r = c.post(path, headers=h, json=body) if method == 'POST' else c.get(path, headers=h)
            assert r.status_code == 403 and r.json()['error']['code'] == 'CAPABILITY_REQUIRED', (path, r.text)
        assert not [x for x in terminal_calls() if '/broker_pnl' in x['url'] or x['url'].endswith('/bundle')]
        held = c.get('/api/v1/auth/session', headers=h).json()
        assert held['capabilities']['broker_pnl'] is True and 'broker_pnl.view' not in held['access']['capabilities']
        subscribe(store, u['user_id'], 'paid')
        assert c.get('/api/v1/broker_pnl/index', headers=h).status_code == 200
        got = c.get('/api/v1/broker_pnl/criteria', headers=h).json()['criteria']
        assert got and [x['id'] for x in got] == [e['id'] for e in releases.entries('broker_pnl_criterion') if e['stage'] == 'released']
        r = c.post('/api/v1/broker_pnl_lab/custom', headers=h, json={'from': '2026-10-01', 'to': '2026-11-09'})
        assert r.status_code == 403 and r.json()['error']['details']['capability'] == 'broker_pnl_lab.custom'


def test_the_page_app_is_served_with_the_corporate_actions_policy(gw, monkeypatch, tmp_path):
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text('<!doctype html><title>broker_pnl</title>')
    (tmp_path / 'assets' / 'index-abc123.js').write_text('void 0')
    monkeypatch.setattr(main, 'BROKER_PNL_APP', tmp_path)
    login(gw)
    r = gw.get('/broker_pnl-app/')
    assert r.status_code == 200 and 'broker_pnl' in r.text
    assert r.headers['content-security-policy'] == gw.get('/corp_actions-app/').headers['content-security-policy']
    # the issuer logos (the user 2026-12-06: "tambahkan company logo di ... broker P&L"): the Terminal's logo list is a
    # presigned bucket URL, so the page takes the Watchlist's policy, as the Radar and Corporate Actions do; the images
    # come from this origin
    assert r.headers['content-security-policy'] == main.WATCHLIST_CSP
    assert "connect-src 'self' https://*.t3.storageapi.dev;" in r.headers['content-security-policy']
    assert "img-src 'self' data: blob:;" in r.headers['content-security-policy']
    assert gw.get('/broker_pnl-app/assets/index-abc123.js').status_code == 200
    assert gw.get('/broker_pnl').status_code == 200


# ---- EXEC-BROKER-PNL BP-SVC: the broker-pnl-worker in terminal-api's place -------------------------------------------------
WORKER_URL, WORKER_KEY = 'http://broker-pnl-worker.test', 'k' * 40


class WorkerApi(PnlApi):
    """PnlApi plus the broker-pnl-worker's two routes (its client is made with a transport). `worker` answers them:
    (status, JSON, headers) by route."""
    worker = {}

    def __init__(self, timeout=None, **kw):
        super().__init__(timeout)

    def answer(self, method, url, content):
        if url.startswith(WORKER_URL):
            route = url[len(WORKER_URL):]
            status, data, headers = WorkerApi.worker.get(route, (200, None, {}))
            if data is None:
                data = ({'as_of': '2026-11-09', 'columns': ['ticker', 'corr'], 'rows': [['AAAA', 0.5]], 'api_key': PLANTED}
                        if route == '/v1/aggregate' else {**json.loads(content), 'sessions': [], 'columns': ['ticker'], 'rows': []})
            return httpx.Response(status, json=data, headers=headers)
        return super().answer(method, url, content)


@pytest.fixture
def worker_gw(settings, store, api, monkeypatch):
    monkeypatch.setattr(httpx, 'AsyncClient', WorkerApi)
    PnlApi.bundle_locked, PnlApi.damaged, PnlApi.custom_extra, WorkerApi.worker = set(), False, {}, {}
    conf = dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY, broker_pnl_worker_url=WORKER_URL,
                               broker_pnl_worker_key=WORKER_KEY)
    with TestClient(create_app(conf, store, FakeOrc())) as c:
        yield c


def worker_calls():
    return [x for x in FakeApi.calls if x['url'].startswith(WORKER_URL)]


def test_with_the_worker_set_the_aggregate_goes_to_it_with_its_key_and_the_owners_tag_not_to_terminal_api(worker_gw, settings):
    h = login(worker_gw)
    r = worker_gw.post('/api/v1/broker_pnl/aggregate', headers=h, json={'period': '3M', 'brokers': ['XB-F', 'XA-D'], 'behaviour': 'dipadd'})
    assert r.status_code == 200, r.text
    assert r.json()['rows'] == [['AAAA', 0.5]] and PLANTED not in r.text                 # client.public_data, as every relay
    (sent,) = worker_calls()
    assert sent['url'] == f'{WORKER_URL}/v1/aggregate'
    assert json.loads(sent['body']) == {'period': '3M', 'investor': 'all', 'show': 'all', 'brokers': ['XA-D', 'XB-F'], 'behaviour': 'dipadd'}
    assert sent['headers']['x-broker-pnl-worker-key'] == WORKER_KEY
    assert sent['headers']['x-broker-pnl-owner'] == bp.owner_tag(WORKER_KEY, settings.owner)    # the screener-worker's tag
    # no terminal-api header goes to the worker, and terminal-api is not asked
    assert not {'x-terminal-proxy-key', 'x-terminal-owner', 'x-terminal-capabilities'} & set(sent['headers'])
    assert not [x for x in terminal_calls() if '/broker_pnl/aggregate' in x['url']]


def test_with_the_worker_set_the_custom_answer_is_relayed_as_its_bytes_and_filtered_when_unsafe(worker_gw):
    h = login(worker_gw)
    ask = {'from': '2026-10-01', 'to': '2026-11-09'}
    r = worker_gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json=ask)
    assert r.status_code == 200 and r.headers['content-encoding'] == 'gzip', r.text
    assert r.content == httpx.Response(200, json={**ask, 'sessions': [], 'columns': ['ticker'], 'rows': []}).content
    assert [x['url'] for x in worker_calls()] == [f'{WORKER_URL}/v1/custom']
    WorkerApi.worker = {'/v1/custom': (200, {**ask, 'rows': [], 'Token': PLANTED}, {})}
    r = worker_gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json=ask)
    assert r.status_code == 200 and PLANTED not in r.text and 'Token' not in r.json()
    assert not [x for x in terminal_calls() if '/broker_pnl/custom' in x['url']]


def test_the_workers_compressed_answers_go_on_as_their_bytes_and_are_checked_once(worker_gw, monkeypatch):
    """C1207-C01 (the coordinator's evidence of 2026-12-07: a 25-30 MB Custom answer took 2.2-3.0 s even from the
    worker's cache, compressed again by edge-bff on every request): the worker sends its answer compressed once; edge-bff
    reads its bytes as sent and passes them on, in a thread (client.page_json), checking the same bytes only once (their
    digest is kept); the aggregate takes the same way."""
    from app import client
    h = login(worker_gw)
    client._passed.clear()
    doc = {'from': '2026-10-01', 'to': '2026-11-09', 'sessions': [], 'columns': ['ticker'], 'rows': [['AAAA']] * 3, 'cached': True}
    gz = gzip.compress(json.dumps(doc).encode())
    asked = []

    async def sent_gzip(client_, url, content, headers, cap):
        asked.append((url, headers.get('x-broker-pnl-worker-key')))
        return 200, httpx.Headers({'content-encoding': 'gzip'}), gz, True
    seen, inflated = [], []
    real_page, real_inflate = client.page_json, client.inflate
    monkeypatch.setattr(bp, 'post_raw', sent_gzip)
    monkeypatch.setattr(bp, 'page_json', lambda raw, gzd, *a: seen.append(raw) or real_page(raw, gzd, *a))
    monkeypatch.setattr(client, 'inflate', lambda raw, cap: inflated.append(1) or real_inflate(raw, cap))
    for _ in range(3):
        r = worker_gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json={'from': '2026-10-01', 'to': '2026-11-09'})
        assert r.status_code == 200 and r.json() == doc and r.headers['content-encoding'] == 'gzip', r.text
    assert len(seen) == 3 and all(x is gz for x in seen) and len(inflated) == 1          # the same bytes, checked once
    assert client.page_json(gz, True, 1 << 20, 0) == (gz, True)
    r = worker_gw.post('/api/v1/broker_pnl/aggregate', headers=h, json={'period': '3M'})
    assert r.status_code == 200 and r.json() == doc and seen[-1] is gz
    assert [u for u, _ in asked] == [f'{WORKER_URL}/v1/custom'] * 3 + [f'{WORKER_URL}/v1/aggregate'] and asked[0][1] == WORKER_KEY


def test_the_workers_refusals_reach_the_page_as_terminal_apis_would(worker_gw):
    h = login(worker_gw)
    # check C1207-C01: a full queue is BUSY with its wait, never "your plan's limit ... upgrade"; the page still waits it out
    WorkerApi.worker = {'/v1/aggregate': (429, {'error': 'busy', 'message': 'queue full', 'retry_after_s': 5, 'lane': 'account'},
                                          {'retry-after': '5'})}
    r = worker_gw.post('/api/v1/broker_pnl/aggregate', headers=h, json={'period': '3M'})
    assert r.status_code == 429 and r.json()['error']['code'] == 'BUSY' and r.headers['retry-after'] == '5'
    assert r.json()['error']['details'] == {'retry_after_s': 5, 'lane': 'account'}
    assert r.json()['error']['message'] == 'Several of your requests are still being computed. Try again in 5 seconds.'
    WorkerApi.worker = {'/v1/custom': (400, {'error': 'custom_range_too_long', 'message': 'at most 63',
                                             'fields': [{'field': 'from', 'problem': 'at most 63 sessions before `to`'}]}, {})}
    r = worker_gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json={'from': '2025-01-02', 'to': '2026-11-09'})
    assert r.status_code == 400 and r.json()['error']['details'] == {'reason': 'custom_range_too_long', 'fields': ['from']}
    # check C1207-C02: the worker's sentence for the person names the earliest start that fits; it is the reason and the
    # message, the code moves to details.code
    say = ('This period holds 300 sessions; one calculation covers at most 63 (3 months). Pick a start on or after '
           '2026-08-07, or an earlier end.')
    WorkerApi.worker = {'/v1/custom': (400, {'error': 'custom_range_too_long', 'message': 'at most 63', 'say': say,
                                             'fields': [{'field': 'from', 'problem': 'at most 63 sessions before `to`'}]}, {})}
    r = worker_gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json={'from': '2025-01-02', 'to': '2026-11-09'})
    assert r.status_code == 400 and r.json()['error']['details'] == {'reason': say, 'code': 'custom_range_too_long', 'fields': ['from']}
    assert r.json()['error']['message'] == say
    WorkerApi.worker = {'/v1/aggregate': (404, {'error': 'broker_pnl_not_refreshed', 'message': 'no files'}, {})}
    r = worker_gw.post('/api/v1/broker_pnl/aggregate', headers=h, json={'period': '3M'})
    assert r.status_code == 404 and r.json()['error']['details'] == {'reason': 'broker_pnl_not_refreshed'}
    for status, code in ((503, 'broker_pnl_not_ready'), (401, 'worker_key_rejected'), (504, 'broker_pnl_too_slow')):
        WorkerApi.worker = {'/v1/aggregate': (status, {'error': code, 'message': 'x'}, {})}
        r = worker_gw.post('/api/v1/broker_pnl/aggregate', headers=h, json={'period': '3M'})
        assert r.status_code == 503 and r.json()['error']['code'] == 'TERMINAL_UNAVAILABLE', (status, r.text)
    # UD203: the worker woke or is loading the page's data (503 with a wait of seconds): WARMING, the page asks again after
    # the wait; a long wait (a file not published yet, 600 s) stays unavailable
    for route, path, body in (('/v1/aggregate', '/api/v1/broker_pnl/aggregate', {'period': '3M'}),
                              ('/v1/custom', '/api/v1/broker_pnl_lab/custom', {'from': '2026-10-01', 'to': '2026-11-09'})):
        WorkerApi.worker = {route: (503, {'error': 'broker_pnl_not_ready', 'message': 'loading (loading)', 'retry_after_s': 5},
                                    {'retry-after': '5'})}
        r = worker_gw.post(path, headers=h, json=body)
        assert r.status_code == 503 and r.headers['retry-after'] == '5', r.text
        assert r.json()['error']['code'] == 'WARMING' and r.json()['error']['details'] == {'reason': 'broker_pnl_not_ready', 'retry_after_s': 5}
        assert r.json()['error']['message'] == errors.MESSAGES['WARMING']
    WorkerApi.worker = {'/v1/custom': (503, {'error': 'broker_days_missing', 'message': 'x', 'retry_after_s': 600}, {'retry-after': '600'})}
    r = worker_gw.post('/api/v1/broker_pnl_lab/custom', headers=h, json={'from': '2025-01-02', 'to': '2025-02-03'})
    assert r.status_code == 503 and r.json()['error']['code'] == 'TERMINAL_UNAVAILABLE', r.text


def warm_calls(within=2.0):
    """The worker's POST /v1/warm calls, waited for up to `within` seconds (the warm runs in the background)."""
    end = time.monotonic() + within
    while True:
        got = [x for x in FakeApi.calls if x['url'] == f'{WORKER_URL}/v1/warm']
        if got or time.monotonic() > end:
            return got
        time.sleep(0.02)


def test_opening_the_page_wakes_the_workers_broker_pnl_part_once_a_minute(worker_gw):
    """UD203 (the user 2026-12-11: "dibangunkan begitu halaman Broker P&L atau Leaderboard dibuka"): the page's index is
    the page opening; the worker's Broker P&L part is asked to load in the background, with the worker's key only."""
    h = login(worker_gw)
    assert worker_gw.get('/api/v1/broker_pnl/index', headers=h).status_code == 200
    (sent,) = warm_calls()
    assert json.loads(sent['body']) == {'part': 'broker_pnl'} and sent['method'] == 'POST'
    assert sent['headers']['x-broker-pnl-worker-key'] == WORKER_KEY
    assert not {'x-terminal-proxy-key', 'x-terminal-owner', 'x-broker-pnl-owner'} & set(sent['headers'])
    assert worker_gw.get('/api/v1/broker_pnl/index', headers=h).status_code == 200
    time.sleep(0.1)
    assert len(warm_calls(0)) == 1                                   # once a minute per part (wake.WARM_EVERY_S)
    # a refused or failed warm never reaches the page
    bp.WARMER.last.clear()
    WorkerApi.worker = {'/v1/warm': (503, {'error': 'x', 'message': 'x'}, {})}
    assert worker_gw.get('/api/v1/broker_pnl/index', headers=h).status_code == 200


def test_without_the_worker_opening_the_page_wakes_nothing(gw):
    h = login(gw)
    assert gw.get('/api/v1/broker_pnl/index', headers=h).status_code == 200
    time.sleep(0.1)
    assert not [x for x in FakeApi.calls if x['url'].endswith('/v1/warm')]


def test_the_worker_setting_is_set_with_its_key_on_the_private_host(settings):
    # outside EDGE_ENVIRONMENT=local every private address is checked: a dev configuration that passes the others
    dev = dataclasses.replace(settings, environment='dev', orc_url='http://market-ai-orc.railway.internal:8080',
                              database_url='postgresql://edge_bff_login@db.invalid/edge', secure_cookie=True, origin='https://edge.test')
    for over, why in (({'broker_pnl_worker_url': WORKER_URL}, 'set together'), ({'broker_pnl_worker_key': WORKER_KEY}, 'set together'),
                      ({'broker_pnl_worker_url': WORKER_URL, 'broker_pnl_worker_key': 'short'}, 'at least 32'),
                      ({'broker_pnl_worker_url': 'http://elsewhere:8080', 'broker_pnl_worker_key': WORKER_KEY}, 'private broker-pnl-worker')):
        with pytest.raises(ValueError, match=why):
            dataclasses.replace(dev, **over).validate()
    dataclasses.replace(dev, broker_pnl_worker_url='http://broker-pnl-worker.railway.internal:8080', broker_pnl_worker_key=WORKER_KEY).validate()
