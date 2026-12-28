"""EXEC-SCREENER-SIMPLE stage 3 (the user 2026-12-26: "Mulai sambungkan data"): the screener-table service reads with its own service account
(migration 20261226_011): the publication's state, every cross-sectional file (prices, broker days, intraday, trade flow) and the files of the
pages whose figures are its indicators: the Radar, and since UD943 (2026-12-27) Broker P&L, the Leaderboard and Sector Analysis; no other page
family, no page query, no person's route."""
import datetime as dt
import json
import pathlib

from fastapi.testclient import TestClient

from app import quota
from app.security import password_verifier
from app.config import SERVICE_ACCOUNT_MIGRATIONS, Settings, service_variable
from app.main import create_app
from test_api import (ADMIN, API, NOW, ORIGIN, PRIVATE, PROXY_KEY, RADAR, SETTINGS, XSECTION, FakeBucket, FakeStore)

KEY = 'T' * 40
SERVICE = {'x-terminal-proxy-key': KEY}


def service_client():
    bucket = FakeBucket()
    bucket.state_doc = {**FakeBucket.state_doc, 'xsection': json.loads(json.dumps(XSECTION)), 'radar': json.loads(json.dumps(RADAR))}
    store = FakeStore()
    settings = Settings(**{**SETTINGS.__dict__, 'proxy_key': PROXY_KEY, 'proxy_subscriber': 'sub@example.com', 'service_keys': (('screener-table', KEY),)})
    settings.validate()
    client = TestClient(create_app(settings, store, bucket), base_url=PRIVATE)
    r = client.post(f'{API}/admin/subscribers', headers={**ADMIN, 'origin': ORIGIN}, json={
        'email': 'sub@example.com', 'display_name': 'Owner', 'password': 'correct horse battery', 'expires_at': (NOW + dt.timedelta(days=30)).isoformat()})
    assert r.status_code == 201, r.text
    store.subs[2] = {'email': 'screener-table@terminal.local', 'name': 'Screener table (service account)', 'kind': 'service',
                     'hash': password_verifier('a service never signs in'), 'active': True, 'expires_at': NOW + dt.timedelta(days=365 * 70)}
    return client, store


def test_the_service_reads_the_state_the_market_files_and_the_radar_on_its_own_account():
    client, store = service_client()
    assert client.get(f'{API}/state', headers=SERVICE).status_code == 200
    r = client.post(f'{API}/xsection', headers=SERVICE, json={'names': ['price']})
    assert r.status_code == 200 and (store.access[-1]['sid'], store.access[-1]['ticker'], store.access[-1]['dataset']) == (2, quota.REF, 'xsection'), r.text
    r = client.get(f'{API}/radar', headers=SERVICE)
    assert r.status_code == 200 and sorted(r.json()['files']) == sorted(RADAR), r.text
    r = client.post(f'{API}/radar', headers=SERVICE, json={'names': ['radar-meta']})
    assert r.status_code == 200 and store.access[-1]['dataset'] == 'radar' and store.access[-1]['sid'] == 2, r.text


def test_it_reads_no_other_family_and_no_persons_route():
    client, store = service_client()
    before = len(store.access)
    for path, body in (('aggregate', {'period': '3m', 'investor': 'all', 'show': 'all', 'brokers': ['YP-D'], 'behaviour': 'all'}), ('custom', {'from': '2026-01-05', 'to': '2026-01-30'})):
        r = client.post(f'{API}/broker_pnl/{path}', headers=SERVICE, json=body)
        assert r.status_code == 403 and r.json()['error'] == 'gateway_only', r.text
    for family in ('overview', 'watchlist', 'corp_actions'):
        r = client.get(f'{API}/{family}', headers=SERVICE)
        assert r.status_code == 403 and r.json()['error'] == 'gateway_only' and 'Fix:' in r.json()['message'], (family, r.text)
    r = client.get(f'{API}/history/broker', headers=SERVICE, params={'ticker': 'BBCA', 'from': '2019-01-01', 'to': '2019-02-01'})
    assert r.status_code == 403 and r.json()['error'] == 'not_for_service_accounts'
    assert len(store.access) == before


def test_its_account_has_a_migration_that_can_be_run_again():
    name = SERVICE_ACCOUNT_MIGRATIONS['screener-table']
    sql = (pathlib.Path(__file__).resolve().parents[3] / 'database/migrations' / name).read_text()
    assert service_variable('screener-table') == 'TERMINAL_SERVICE_KEY_SCREENER_TABLE' in sql
    assert "'screener-table@terminal.local'" in sql and 'ON CONFLICT (email) DO NOTHING' in sql and 'UPDATE ' not in sql.replace("'UPDATE'", '')
