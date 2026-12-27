"""EXEC-BROKER-PNL P4 (verification/broker_pnl/CONTRACT.md section 5): POST /broker_pnl/aggregate and /broker_pnl/custom,
the EDGE gateway key only, with a cache per refresh, a gate of queries at once (429 with the wait) and a statement
timeout (504). The SQL functions themselves are rehearsed on PostgreSQL (verification/broker_pnl/db/rehearsal)."""
import datetime as dt
import hashlib
import json
import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import broker_pnl as BP
from app import quota
from app.bucket import PAGE_FAMILIES
from app.config import Settings
from app.main import API, PAGE_FILE_SERVICES, ROUTE_ACCESS, XSECTION_SERVICES, create_app
from app.security import password_verifier
from test_api import (ADMIN, BACKTEST, BACKTEST_KEY, GATEWAY, LIMITS, NOW, ORIGIN, OVERVIEW, PRIVATE, PROXY_KEY, SCREENER,
                      SCREENER_KEY, SETTINGS, XSECTION, FakeBucket, FakeStore, services_client, sign_in)

VERSION = {'as_of': '2026-11-09', 'calculated_at': '2026-12-05 15:30:00+00'}
AGG_ROW = {'as_of': '2026-11-09', 'period_start': '2026-08-11', 'ticker': 'BBCA', 'sides': 6, 'n_uw': 2, 'n_pf': 3,
           'uw_loss': -12345.6, 'uw_cost': 99999.4, 'pf_gain': 1.5, 'pf_cost': 2.5, 'realized': 3.5,
           'nearest_cost': 5747.2049, 'loss_d': -1.0, 'loss_f': -12344.6, 'gain_d': 0.0, 'gain_f': 1.5,
           'held_lots': 10.123456, 'held_cost': 961.2345, 'unrealized': -12344.1, 'group_net_lots': 4.0, 'net_value': 1e9,
           'traded_value': 7.04e13, 'up_share': 0.6666666666, 'corr': float('nan'), 'price_change': -0.164705882,
           'last_close': 5325.0}
# the Custom rows as PostgreSQL writes them (CUSTOM_SIDES_SQL, CUSTOM_STOCKS_SQL; rehearsed on PostgreSQL)
SIDE_JSON = ('["2026-01-05", "BBCA", "YU", "F", 20, 96.004, 28, 272000, 8, 100000, 20000, 72000, 0, 200000, 100000, '
             '172000, 90, "uw", "rallyadd", -12000, [200000,-100000,72000]]')
STOCK_JSON = '["BBCA", 95, 90, [100, 95, 90], [100000, 360000, 0]]'


class PnlStore(FakeStore):
    def __init__(self):
        super().__init__()
        self.version, self.queries, self.hold, self.fail = dict(VERSION), [], None, None

    def broker_pnl_version(self, c):
        return self.version

    def broker_pnl_aggregate(self, c, period, investor, show, brokers, behaviour):
        self.queries.append(('aggregate', period, investor, show, tuple(brokers), behaviour))
        if self.hold:
            self.hold.wait(5)
        if self.fail:
            raise self.fail
        return self.version, [AGG_ROW]

    def broker_pnl_custom(self, c, lo, hi):
        self.queries.append(('custom', lo, hi))
        if self.fail:
            raise self.fail
        return self.version, ['2026-01-05', '2026-01-06', '2026-01-07'], [SIDE_JSON], [STOCK_JSON]


def client_with(store=None):
    store = store or PnlStore()
    settings = Settings(**{**SETTINGS.__dict__, 'proxy_key': PROXY_KEY, 'proxy_subscriber': 'sub@example.com'})
    client = TestClient(create_app(settings, store, FakeBucket()), base_url=PRIVATE)
    r = client.post(f'{API}/admin/subscribers', headers={**ADMIN, 'origin': ORIGIN}, json={
        'email': 'sub@example.com', 'display_name': 'Owner', 'password': 'correct horse battery',
        'expires_at': (NOW + dt.timedelta(days=30)).isoformat()})
    assert r.status_code == 201, r.text
    return client, store


ASK = {'period': '3M', 'investor': 'all', 'show': 'all', 'brokers': ['YP', 'CC-D', 'PD'], 'behaviour': 'all'}


STOCK_FILE_COLUMNS = ['ticker', 'investor_key', 'show_key', 'corr', 'up_share', 'net_value', 'traded_value', 'price_change',
                      'last_close', 'n_uw', 'n_pf', 'uw_loss', 'uw_cost', 'pf_gain', 'pf_cost', 'realized', 'nearest_cost',
                      'loss_d', 'loss_f', 'gain_d', 'gain_f', 'held_lots', 'held_cost', 'unrealized', 'group_net_lots']


def test_the_aggregate_answers_the_gateway_in_the_stocks_file_columns_then_from_the_cache():
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json={**ASK, 'investor': 'F', 'show': 'uw'})
    assert r.status_code == 200, r.text
    b = r.json()
    assert b['as_of'] == '2026-11-09' and b['period'] == '3M' and b['period_start'] == '2026-08-11' and not b['cached']
    assert b['filters'] == {'investor': 'F', 'show': 'uw', 'brokers': ['CC-D', 'PD', 'YP'], 'behaviour': 'all'}
    # CONTRACT 5.1: the stocks file's columns (section 3) in its order, then `sides`
    assert b['columns'] == STOCK_FILE_COLUMNS + ['sides']
    row = dict(zip(b['columns'], b['rows'][0]))
    assert row['ticker'] == 'BBCA' and row['investor_key'] == 'F' and row['show_key'] == 'uw'
    assert row['uw_loss'] == -12346 and row['nearest_cost'] == 5747.2 and row['held_cost'] == 961.23
    assert row['up_share'] == 0.666667 and row['corr'] is None and row['held_lots'] == 10.1235 and row['sides'] == 6
    store.queries.clear()
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK)
    assert r.status_code == 200 and not r.json()['cached']
    assert store.queries == [('aggregate', '3M', 'all', 'all', ('YP', 'CC-D', 'PD'), 'all')]
    # the same question (brokers in another order) is the cache's until the next refresh
    again = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json={**ASK, 'brokers': ['PD', 'YP', 'CC-D']})
    assert again.status_code == 200 and again.json()['cached'] and len(store.queries) == 1
    store.version = {**VERSION, 'calculated_at': '2026-12-06 15:30:00+00'}               # a new refresh: asked again
    assert not client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK).json()['cached']
    assert len(store.queries) == 2


@pytest.mark.parametrize('bad', [{'period': '2W'}, {'investor': 'domestic'}, {'show': 'flat'}, {'behaviour': 'dip'},
                                 {'brokers': ['yp']}, {'brokers': ['YP-X']}, {'brokers': [f'B{i:03d}' for i in range(BP.MAX_BROKERS + 1)]},
                                 {'extra': 1}])
def test_the_aggregate_refuses_a_request_outside_its_shape(bad):
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json={**ASK, **bad})
    assert r.status_code == 400 and r.json()['error'] == 'invalid_request' and store.queries == []


def test_both_queries_are_for_the_gateway_key_only():
    client, store, _ = services_client()
    for path, body in (('aggregate', ASK), ('custom', {'from': '2026-01-05', 'to': '2026-01-30'})):
        r = client.post(f'{API}/broker_pnl/{path}', headers=SCREENER, json=body)
        assert r.status_code == 403 and r.json()['error'] == 'gateway_only' and 'Fix:' in r.json()['message']
        r = client.post(f'{API}/broker_pnl/{path}', headers={'x-terminal-proxy-key': 'x' * 40}, json=body)
        assert r.status_code == 401 and r.json()['error'] == 'proxy_key_rejected'
    direct = TestClient(client.app, base_url=PRIVATE, headers={'origin': ORIGIN})
    assert sign_in(direct).status_code == 200
    assert direct.post(f'{API}/broker_pnl/aggregate', json=ASK).json()['error'] == 'gateway_only'
    assert ROUTE_ACCESS['/broker_pnl/aggregate'] == ROUTE_ACCESS['/broker_pnl/custom'] == 'page-query'


def test_no_refresh_yet_is_404_with_its_fix():
    client, store = client_with()
    store.version = None
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK)
    assert r.status_code == 404 and r.json()['error'] == 'broker_pnl_not_refreshed' and 'Fix:' in r.json()['message']


def test_a_query_past_its_statement_timeout_is_504():
    class QueryCanceled(Exception):
        pass
    client, store = client_with()
    store.fail = QueryCanceled('canceling statement due to statement timeout')
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK)
    assert r.status_code == 504 and r.json()['error'] == 'broker_pnl_too_slow' and BP.AGGREGATE_TIMEOUT in r.json()['message']


def test_a_full_gate_answers_429_with_the_wait(monkeypatch):
    monkeypatch.setattr(BP, 'AGGREGATE_GATE', (1, 0, 1))                    # one query at once, nobody waits
    client, store = client_with()
    store.hold = threading.Event()
    first = {}
    t = threading.Thread(target=lambda: first.setdefault('r', client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK)))
    t.start()
    for _ in range(100):
        if store.queries:
            break
        time.sleep(0.02)
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json={**ASK, 'period': '6M'})
    store.hold.set()
    t.join(5)
    assert r.status_code == 429 and r.json()['error'] == 'busy' and r.json()['retry_after_s'] == 1
    assert r.headers['Retry-After'] == '1' and first['r'].status_code == 200


def test_the_gate_lets_queued_callers_wait_for_a_slot():
    gate = BP.Gate(1, 1, 2)
    order = []
    with gate.slot():
        t = threading.Thread(target=lambda: gate.slot().__enter__() or order.append('second'))
        t.start()
        time.sleep(0.05)
        with pytest.raises(BP.Busy):                                         # the queue of one is taken
            with gate.slot():
                pass
        order.append('first')
    t.join(3)
    assert order == ['first', 'second']


def test_the_cache_keeps_the_newest_answers():
    c = BP.Cache(size=2)
    c.put('a', 1), c.put('b', 2), c.get('a'), c.put('c', 3)
    assert c.get('b') is None and c.get('a') == 1 and c.get('c') == 3


SIDE_FILE_COLUMNS = ['period_start', 'ticker', 'broker', 'investor_type', 'inv_lots', 'avg_cost', 'buy_lots', 'buy_value',
                     'sell_lots', 'sell_value', 'realized_value', 'dip_buy', 'dip_sell', 'rally_buy', 'rally_sell',
                     'net_value', 'last_close', 'status', 'behaviour', 'unrealized_value']


def test_custom_answers_sessions_sides_with_one_value_per_session_and_stocks():
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2026-01-05', 'to': '2026-01-07'})
    assert r.status_code == 200, r.text
    assert r.headers['content-type'] == 'application/json'
    b = r.json()
    assert b['from'] == '2026-01-05' and b['to'] == '2026-01-07' and b['as_of'] == '2026-11-09' and not b['cached']
    assert b['sessions'] == ['2026-01-05', '2026-01-06', '2026-01-07'] and b['period_start'] == '2026-01-05'
    # CONTRACT 5.1: the sides file's columns + daily_net_value; stocks {ticker, prev_close, last_close, close, traded_value}
    assert b['columns'] == SIDE_FILE_COLUMNS + ['daily_net_value']
    side = dict(zip(b['columns'], b['rows'][0]))
    assert side['daily_net_value'] == [200000, -100000, 72000] and side['avg_cost'] == 96.004 and side['broker'] == 'YU'
    assert b['stocks']['columns'] == ['ticker', 'prev_close', 'last_close', 'close', 'traded_value']
    stock = dict(zip(b['stocks']['columns'], b['stocks']['rows'][0]))
    assert stock == {'ticker': 'BBCA', 'prev_close': 95, 'last_close': 90, 'close': [100, 95, 90],
                     'traded_value': [100000, 360000, 0]}
    assert store.queries == [('custom', dt.date(2026, 1, 5), dt.date(2026, 1, 7))]
    again = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2026-01-05', 'to': '2026-01-07'}).json()
    assert again['cached'] and again['rows'] == b['rows'] and len(store.queries) == 1


def test_any_range_from_2025_passes_the_request_check_the_store_bounds_its_sessions():
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2025-01-02', 'to': '2026-11-09'})
    assert r.status_code == 200 and store.queries == [('custom', dt.date(2025, 1, 2), dt.date(2026, 11, 9))]


def test_a_custom_answer_past_its_bytes_is_refused_with_the_field_to_change():
    client, store = client_with()
    store.fail = BP.TooLarge(51234, 460)
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2025-01-02', 'to': '2026-11-09'})
    b = r.json()
    assert r.status_code == 400 and b['error'] == 'custom_range_too_large' and b['fields'][0]['field'] == 'from'
    assert '51234 broker-sides of 460 sessions' in b['message'] and 'Fix:' in b['message'] and 'Example:' in b['message']


def test_a_custom_range_past_its_sessions_is_refused_with_the_earliest_from():
    client, store = client_with()
    store.fail = BP.TooLong(440, '2025-11-06')
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2025-01-02', 'to': '2026-11-09'})
    b = r.json()
    assert r.status_code == 400 and b['error'] == 'custom_range_too_long' and b['fields'][0]['field'] == 'from'
    assert f'holds 440 sessions; one answer covers at most {BP.MAX_CUSTOM_SESSIONS}' in b['message']
    assert 'Example: {"from": "2025-11-06", "to": "2026-11-09"}' in b['message'] and 'Fix:' in b['message']


def test_owner_calls_get_the_applied_acknowledgement():
    from app.entitlements import APPLIED_HEADER, CAPS_HEADER, OWNER_HEADER
    from test_phase3c import OwnerStore, caps

    class OwnerPnl(OwnerStore, PnlStore):           # the owner rows of Phase 3c and the Broker P&L queries
        def __init__(self):
            OwnerStore.__init__(self)
            self.version, self.queries, self.hold, self.fail = dict(VERSION), [], None, None
    client, store = client_with(OwnerPnl())
    owner = {**GATEWAY, OWNER_HEADER: 'u_000000000000000000000001', CAPS_HEADER: caps()}
    for path, body in (('aggregate', ASK), ('custom', {'from': '2026-01-05', 'to': '2026-01-07'})):
        r = client.post(f'{API}/broker_pnl/{path}', headers=owner, json=body)
        assert r.status_code == 200 and r.headers.get(APPLIED_HEADER) == '1 db-0123456789ab', (path, r.text[:200])
        assert APPLIED_HEADER not in client.post(f'{API}/broker_pnl/{path}', headers=GATEWAY, json=body).headers


@pytest.mark.parametrize('body', [{'from': '2024-12-31', 'to': '2025-01-31'}, {'from': '2026-02-01', 'to': '2026-01-01'},
                                  {'from': '2026-01-05'}, {'from': '2026-01-05', 'to': '2026-01-07', 'brokers': []}])
def test_custom_refuses_a_range_outside_its_bounds(body):
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json=body)
    assert r.status_code == 400 and store.queries == []


# ---- EXEC-BROKER-PNL UD132 (the user 2026-12-06: "B: buat kunci khusus dulu, sehingga service ini tertunda sedikit"):
# the broker-pnl-worker reads with its own service account (migration 20261206_100), never the gateway key -------------
BROKER_PNL_KEY = 'W' * 40
WORKER = {'x-terminal-proxy-key': BROKER_PNL_KEY}
SHA_BP_META, SHA_BP_STOCKS = '6' * 64, '7' * 64
BP_FILES = {   # state.json `broker_pnl`, the family's index (terminal-publisher broker_pnl.py)
    'broker_pnl-meta': {'key': f'v1/broker_pnl/broker_pnl-meta.{SHA_BP_META[:16]}.json.gz', 'sha256': SHA_BP_META,
                        'bytes': 60_000, 'rows': 440, 'as_of': '2026-11-09'},
    'broker_pnl-stocks': {'key': f'v1/broker_pnl/broker_pnl-stocks.{SHA_BP_STOCKS[:16]}.json.gz',
                          'sha256': SHA_BP_STOCKS, 'bytes': 900_000, 'rows': 4300, 'as_of': '2026-11-09'}}


def day_files(dates, size=300_000):
    """Broker day files `broker-YYYY-MM-DD` of the xsection index (P4_BROKER_DAYS.md), one sha256 per date."""
    out = {}
    for d in dates:
        sha = hashlib.sha256(d.encode()).hexdigest()
        out[f'broker-{d}'] = {'key': f'v1/xsection/broker-{d}.{sha[:16]}.json.gz', 'sha256': sha, 'bytes': size,
                              'rows': 24_000, 'as_of': d}
    return out


DAYS = day_files(['2026-11-06', '2026-11-09'])


def worker_client(days=DAYS):
    """terminal-api with the gateway (sub@example.com, id 1) and the service accounts of migrations 20261028_100 and
    20261206_100 (backtest-worker 2, screener-worker 3, broker-pnl-worker 4), each with its own key, over a publication
    that indexes the price file, the broker day files, the Broker P&L family's files and the Market Overview's."""
    bucket = FakeBucket()
    bucket.state_doc = {**FakeBucket.state_doc, 'xsection': {**json.loads(json.dumps(XSECTION)), **days},
                        'broker_pnl': json.loads(json.dumps(BP_FILES)), 'overview': json.loads(json.dumps(OVERVIEW))}
    store = PnlStore()
    settings = Settings(**{**SETTINGS.__dict__, 'proxy_key': PROXY_KEY, 'proxy_subscriber': 'sub@example.com',
                           'service_keys': (('backtest-worker', BACKTEST_KEY), ('broker-pnl-worker', BROKER_PNL_KEY),
                                            ('screener-worker', SCREENER_KEY))})
    settings.validate()
    client = TestClient(create_app(settings, store, bucket), base_url=PRIVATE)
    r = client.post(f'{API}/admin/subscribers', headers={**ADMIN, 'origin': ORIGIN}, json={
        'email': 'sub@example.com', 'display_name': 'Owner', 'password': 'correct horse battery',
        'expires_at': (NOW + dt.timedelta(days=30)).isoformat()})
    assert r.status_code == 201, r.text
    for sid, name in ((2, 'backtest-worker'), (3, 'screener-worker'), (4, 'broker-pnl-worker')):
        store.subs[sid] = {'email': f'{name}@terminal.local', 'name': f'{name} (service account)', 'kind': 'service',
                           'hash': password_verifier('a service never signs in'), 'active': True,
                           'expires_at': NOW + dt.timedelta(days=365 * 70)}
    return client, store


def test_the_worker_key_reads_state_the_broker_days_and_the_familys_files_on_its_own_account():
    client, store = worker_client()
    r = client.get(f'{API}/state', headers=WORKER)
    assert r.status_code == 200 and {'price', *DAYS} <= set(r.json()['xsection'])
    names = ['price', *sorted(DAYS)]
    r = client.post(f'{API}/xsection', headers=WORKER, json={'names': names})
    assert r.status_code == 200, r.text
    assert [f['name'] for f in r.json()['files']] == names
    row = store.access[-1]
    assert (row['sid'], row['ticker'], row['dataset'], row['files']) == (4, quota.REF, 'xsection', 3)
    r = client.get(f'{API}/broker_pnl', headers=WORKER)                       # the index grants nothing
    assert r.status_code == 200 and sorted(r.json()['files']) == sorted(BP_FILES) and len(store.access) == 1
    r = client.post(f'{API}/broker_pnl', headers=WORKER, json={'names': ['broker_pnl-meta']})
    assert r.status_code == 200, r.text
    meta_key = BP_FILES['broker_pnl-meta']['key']
    assert r.json()['files'][0]['url'] == f'https://bucket.example/{meta_key}?X-Amz-Expires=120&sig=x'
    row = store.access[-1]
    assert (row['sid'], row['ticker'], row['dataset'], row['files']) == (4, quota.REF, 'broker_pnl', 1)
    # its own hourly counter (the service ceilings), its own lock; nothing on the gateway's account
    assert store.hours[(4, store.hour)] == {'hour_start': store.hour, 'grants': 2, 'files': 4,
                                            'bytes': 14_000_000 + 2 * 300_000 + 60_000}
    assert ('lock', 4) in store.events and ('lock', 1) not in store.events
    assert store.usage(None, 1) == quota.Usage(0, frozenset(), frozenset(), 0, 0)
    store.limits_value.update(files_per_hour=1, megabytes_per_day=1)          # a person's quotas never apply to it
    assert client.post(f'{API}/xsection', headers=WORKER, json={'names': names}).status_code == 200
    # an account the administrator turned off is refused at its next grant (T3: /state may answer from the 60 s account
    # cache), and one the migration has not added at once; the refusal names the migration that adds it
    store.subs[4]['active'] = False
    fresh, missing = worker_client()
    del missing.subs[4]
    for r in (client.post(f'{API}/broker_pnl', headers=WORKER, json={'names': ['broker_pnl-meta']}),
              client.post(f'{API}/xsection', headers=WORKER, json={'names': ['price']}),
              fresh.get(f'{API}/state', headers=WORKER)):
        m = r.json()['message']
        assert r.status_code == 401 and r.json()['error'] == 'service_account_inactive', r.text
        assert 'broker-pnl-worker@terminal.local' in m and '20261206_100_terminal_broker_pnl_worker_account.sql' in m
        assert 'Fix:' in m and 'Example:' in m


def test_the_workers_start_and_refresh_stay_within_the_service_ceilings():
    """README "Refresh and memory": a start reads the meta (POST /broker_pnl), the price file and the broker days in
    batches of 16 (POST /xsection); /state and GET /broker_pnl grant nothing. Every broker day since 2025-01-02 (440 on
    dev) at the worker's file cap (BROKER_PNL_MAX_FILE_BYTES 24 MB) under the ceilings of 20261028_100 (LIMITS:
    20,000 grants, 100,000 files, 100,000 MB an hour): 30 grants, 442 files, 10.6 GB; then a refresh's changed files."""
    weekdays = [dt.date(2025, 1, 2) + dt.timedelta(days=k) for k in range(640)]
    days = day_files([d.isoformat() for d in weekdays if d.weekday() < 5][:440], size=24_000_000)
    client, store = worker_client(days)
    assert client.get(f'{API}/state', headers=WORKER).status_code == 200
    assert client.get(f'{API}/broker_pnl', headers=WORKER).status_code == 200
    assert client.post(f'{API}/broker_pnl', headers=WORKER, json={'names': ['broker_pnl-meta']}).status_code == 200
    assert client.post(f'{API}/xsection', headers=WORKER, json={'names': ['price']}).status_code == 200
    names = sorted(days)
    for k in range(0, len(names), 16):
        r = client.post(f'{API}/xsection', headers=WORKER, json={'names': names[k:k + 16]})
        assert r.status_code == 200, (k, r.text[:300])
    used = store.hours[(4, store.hour)]
    assert (used['grants'], used['files']) == (30, 442)
    assert used['bytes'] == 440 * 24_000_000 + 14_000_000 + 60_000 <= LIMITS['service_megabytes_per_hour'] * 1_000_000
    assert used['grants'] * 600 < LIMITS['service_grants_per_hour'] and used['files'] * 200 < LIMITS['service_files_per_hour']
    # a refresh: the changed meta, the price file and the new day
    for route, batch in (('broker_pnl', ['broker_pnl-meta']), ('xsection', ['price']), ('xsection', names[-1:])):
        assert client.post(f'{API}/{route}', headers=WORKER, json={'names': batch}).status_code == 200
    assert store.hours[(4, store.hour)]['grants'] == 33
    assert {a['sid'] for a in store.access} == {4}


def test_the_worker_key_never_asks_the_page_queries_nor_another_familys_files():
    client, store = worker_client()
    for path, body in (('aggregate', ASK), ('custom', {'from': '2026-01-05', 'to': '2026-01-30'})):
        r = client.post(f'{API}/broker_pnl/{path}', headers=WORKER, json=body)
        m = r.json()['message']
        assert r.status_code == 403 and r.json()['error'] == 'gateway_only', r.text
        assert f'POST {API}/broker_pnl/{path} is a query of the Broker P&L' in m and 'EDGE gateway key only' in m
        assert 'the service key of broker-pnl-worker cannot ask it' in m and 'Fix:' in m and 'Example:' in m
        assert f'GET and POST {API}/broker_pnl' in m                          # what it reads instead
    assert store.queries == []
    others = [f for f in PAGE_FAMILIES if f not in PAGE_FILE_SERVICES]
    assert 'overview' in others and 'watchlist' in others and not {'radar', 'sector'} & set(others)   # the two are screener-table's
    for family in others:
        for r in (client.get(f'{API}/{family}', headers=WORKER),
                  client.post(f'{API}/{family}', headers=WORKER, json={'names': [f'{family}-meta']})):
            m = r.json()['message']
            assert r.status_code == 403 and r.json()['error'] == 'gateway_only', (family, r.text)
            assert 'EDGE gateway key only' in m and 'the service key of broker-pnl-worker cannot' in m, m
            assert 'PAGE_FILE_SERVICES (apps/terminal-api/app/main.py)' in m and 'Fix:' in m and 'Example:' in m
    # a person's routes stay closed to it, as to every service account
    r = client.get(f'{API}/history/broker', headers=WORKER, params={'ticker': 'BBCA', 'from': '2019-01-01',
                                                                    'to': '2019-02-01'})
    assert r.status_code == 403 and r.json()['error'] == 'not_for_service_accounts'
    assert store.access == [] and store.hours == {}


def test_the_broker_pnl_files_open_to_their_two_services_alone_and_the_gateway_keeps_files_and_queries():
    client, store = worker_client()
    for headers, name in ((SCREENER, 'screener-worker'), (BACKTEST, 'backtest-worker')):
        for r in (client.get(f'{API}/broker_pnl', headers=headers),
                  client.post(f'{API}/broker_pnl', headers=headers, json={'names': ['broker_pnl-meta']})):
            m = r.json()['message']
            assert r.status_code == 403 and r.json()['error'] == 'gateway_only', r.text
            assert 'the EDGE gateway key and the service key of broker-pnl-worker, screener-table only' in m
            assert f'the service key of {name} cannot' in m and 'PAGE_FILE_SERVICES' in m
            assert 'TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER' in m and 'Fix:' in m and 'Example:' in m
    # the backtest-worker is in no list: /xsection refuses it and names every service it admits
    r = client.post(f'{API}/xsection', headers=BACKTEST, json={'names': ['price']})
    m = r.json()['message']
    assert r.status_code == 403 and 'broker-pnl-worker, screener-table, screener-worker or the EDGE gateway key' in m
    assert '${{terminal-api.TERMINAL_SERVICE_KEY_BROKER_PNL_WORKER}} on broker-pnl-worker' in m and 'XSECTION_SERVICES' in m
    assert store.access == []
    # the gateway key as before: the family's index and files, both queries, cross-sectional files
    assert client.get(f'{API}/broker_pnl', headers=GATEWAY).status_code == 200
    assert client.post(f'{API}/broker_pnl', headers=GATEWAY, json={'names': ['broker_pnl-stocks']}).status_code == 200
    assert client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK).status_code == 200
    assert client.post(f'{API}/broker_pnl/custom', headers=GATEWAY,
                       json={'from': '2026-01-05', 'to': '2026-01-07'}).status_code == 200
    assert client.post(f'{API}/xsection', headers=GATEWAY, json={'names': ['price']}).status_code == 200
    assert {a['sid'] for a in store.access} == {1} and store.hours == {}


def test_the_service_lists_name_known_families_and_service_accounts():
    """A typo in PAGE_FILE_SERVICES or XSECTION_SERVICES would open nothing and refuse the worker: every name is a page
    family (bucket.py PAGE_FAMILIES) and a service account a migration adds (config.py SERVICE_ACCOUNT_MIGRATIONS,
    which test_api.py derives from the migrations)."""
    from app.config import SERVICE_ACCOUNT_MIGRATIONS
    assert set(PAGE_FILE_SERVICES) <= set(PAGE_FAMILIES)
    assert set().union(*PAGE_FILE_SERVICES.values(), XSECTION_SERVICES) <= set(SERVICE_ACCOUNT_MIGRATIONS)
    assert PAGE_FILE_SERVICES == {'broker_pnl': frozenset({'broker-pnl-worker', 'screener-table'}),   # UD132, UD943
                                  'leaderboard': frozenset({'broker-pnl-worker', 'screener-table'}),  # EXEC-LEADERBOARD, UD943
                                  'radar': frozenset({'screener-table'}),            # EXEC-SCREENER-SIMPLE stage 3
                                  'sector': frozenset({'screener-table'})}           # UD943
    assert 'broker-pnl-worker' in XSECTION_SERVICES and 'backtest-worker' not in XSECTION_SERVICES


def test_the_worker_account_on_a_real_server():
    """Migration 20261206_100 on PostgreSQL (TERMINAL_TEST_POSTGRES_URL; conftest builds a disposable database from the
    terminal migrations, this one included): the row is the active service account Store.account reads, held to the
    service ceilings, which a start fits; applied again the migration changes nothing."""
    import os
    url = os.environ.get('TERMINAL_TEST_POSTGRES_URL')
    if not url:
        pytest.skip('TERMINAL_TEST_POSTGRES_URL is not set')
    import pathlib
    import psycopg
    from app.store import Store
    migration = (pathlib.Path(__file__).resolve().parents[3] / 'database' / 'migrations'
                 / '20261206_100_terminal_broker_pnl_worker_account.sql')
    email = 'broker-pnl-worker@terminal.local'
    store = Store(url, max_size=1)
    store.open()

    class Rollback(Exception):
        pass
    try:
        with store.tx() as c:
            row = store.account(c, email, 'service')
        if row is None:
            pytest.skip('the server has no row of migration 20261206_100')
        assert row['kind'] == 'service' and row['expires_at'].year == 2100
        try:
            with store.tx() as c:                       # the counter of a start, rolled back
                limits = store.limits(c, row['subscriber_id'])
                used = store.meter(c, row['subscriber_id'], 442, 442 * 24_000_000)
                assert used['grants'] >= 1 and used['files'] >= 442
                assert quota.check_service('broker-pnl-worker', limits, used) is None
                raise Rollback
        except Rollback:
            pass
        with psycopg.connect(url, autocommit=True) as c:
            c.execute(migration.read_text())
            n = c.execute('SELECT count(*) FROM terminal.subscriber WHERE email = %s', (email,)).fetchone()[0]
        assert n == 1
        with store.tx() as c:
            assert store.account(c, email, 'service')['subscriber_id'] == row['subscriber_id']
            assert store.account(c, email, 'person') is None
    finally:
        store.close()
