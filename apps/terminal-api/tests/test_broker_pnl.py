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
AGG_ROW = {'period_start': '2026-08-11', 'ticker': 'BBCA', 'sides': 6, 'n_uw': 2, 'n_pf': 3, 'uw_loss': -12345.6,
           'uw_cost': 99999.4, 'pf_gain': 1.5, 'pf_cost': 2.5, 'realized': 3.5, 'nearest_cost': 5747.2049, 'loss_d': -1.0,
           'loss_f': -12344.6, 'gain_d': 0.0, 'gain_f': 1.5, 'held_lots': 10.123456, 'held_cost': 7.0, 'unrealized': -12344.1,
           'group_net_lots': 4.0, 'net_value': 1e9, 'traded_value': 7.04e13, 'up_share': 0.6666666666, 'corr': float('nan'),
           'price_change': -0.164705882, 'last_close': 5325.0}
SIDE_ROW = {'period_start': '2026-08-11', 'ticker': 'BBCA', 'broker': 'YU', 'investor_type': 'F', 'inv_lots': 20.0,
            'avg_cost': 96.004, 'buy_lots': 28.0, 'buy_value': 272000.4, 'sell_lots': 8.0, 'sell_value': 100000.0,
            'realized_value': 20000.0, 'dip_buy': 72000.0, 'dip_sell': 0.0, 'rally_buy': 200000.0, 'rally_sell': 100000.0,
            'net_value': 172000.0, 'last_close': 90.0, 'status': 'uw', 'behaviour': 'rallyadd', 'unrealized_value': -12000.0,
            'day_index': [0, 1, 2], 'day_net_value': [200000.4, -100000.0, 72000.0]}
STOCK_ROW = {'ticker': 'BBCA', 'last_close': 90.0, 'price_change': -0.0526315789, 'traded_value': 735500.0,
             'daily_return': [0.0526315789, None, -0.1666666666], 'daily_traded_value': [100000.0, 360000.4, 0.0]}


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
        return self.version, ['2026-01-05', '2026-01-06', '2026-01-07'], [SIDE_ROW], [STOCK_ROW]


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


def test_the_aggregate_answers_the_gateway_columnar_and_rounded_then_from_the_cache():
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/aggregate', headers=GATEWAY, json=ASK)
    assert r.status_code == 200, r.text
    b = r.json()
    assert b['as_of'] == '2026-11-09' and b['period'] == '3M' and b['period_start'] == '2026-08-11' and not b['cached']
    assert b['filters'] == {'investor': 'all', 'show': 'all', 'brokers': ['CC-D', 'PD', 'YP'], 'behaviour': 'all'}
    row = dict(zip(b['columns'], b['rows'][0]))
    assert b['columns'][0] == 't' and row['t'] == 'BBCA' and row['uw_loss'] == -12346 and row['nearest_cost'] == 5747.2
    assert row['up_share'] == 0.666667 and row['corr'] is None and row['held_lots'] == 10.1235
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


def test_custom_answers_sessions_sides_with_their_days_and_stocks():
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2026-01-05', 'to': '2026-01-07'})
    assert r.status_code == 200, r.text
    b = r.json()
    assert b['sessions'] == ['2026-01-05', '2026-01-06', '2026-01-07'] and b['period_start'] == '2026-01-05'
    side = dict(zip(b['sides']['columns'], b['sides']['rows'][0]))
    assert side['day_index'] == [0, 1, 2] and side['day_net_value'] == [200000, -100000, 72000] and side['avg'] == 96.0
    stock = dict(zip(b['stocks']['columns'], b['stocks']['rows'][0]))
    assert stock['daily_return'] == [0.052632, None, -0.166667] and stock['daily_traded_value'] == [100000, 360000, 0]
    assert store.queries == [('custom', dt.date(2026, 1, 5), dt.date(2026, 1, 7))]
    assert client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json={'from': '2026-01-05', 'to': '2026-01-07'}).json()['cached']


@pytest.mark.parametrize('body', [{'from': '2024-12-31', 'to': '2025-01-31'}, {'from': '2026-02-01', 'to': '2026-01-01'},
                                  {'from': '2025-01-02', 'to': '2026-11-09'}, {'from': '2026-01-05'}])
def test_custom_refuses_a_range_outside_its_bounds(body):
    client, store = client_with()
    r = client.post(f'{API}/broker_pnl/custom', headers=GATEWAY, json=body)
    assert r.status_code == 400 and store.queries == []
