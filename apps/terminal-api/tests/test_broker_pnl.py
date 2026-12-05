"""EXEC-BROKER-PNL P4 (verification/broker_pnl/CONTRACT.md section 5): POST /broker_pnl/aggregate and /broker_pnl/custom,
the EDGE gateway key only, with a cache per refresh, a gate of queries at once (429 with the wait) and a statement
timeout (504). The SQL functions themselves are rehearsed on PostgreSQL (verification/broker_pnl/db/rehearsal)."""
import datetime as dt
import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import broker_pnl as BP
from app.config import Settings
from app.main import API, ROUTE_ACCESS, create_app
from test_api import (ADMIN, GATEWAY, NOW, ORIGIN, PRIVATE, PROXY_KEY, SCREENER, SETTINGS, FakeBucket, FakeStore,
                      services_client, sign_in)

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
                                 {'brokers': ['yp']}, {'brokers': ['YP-X']}, {'brokers': [f'B{i:02d}' for i in range(21)]},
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
