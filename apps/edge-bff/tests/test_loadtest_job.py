"""scripts/onboarding/loadtest_job.py (EXEC-IDX-REDIS-PILOT tahap 2, SY16 A): the load test's account on the test
database through the app itself: it signs in on the live site in pre-launch mode, holds the 10-minute data and the
streams asked for, and after the take-down holds nothing and cannot sign in."""
import dataclasses
import importlib.util
import sys
from pathlib import Path

from fastapi.testclient import TestClient

from app import releases, security
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import live_of
from test_edge import ORIGIN
from test_principal import db

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'verification/live_prices/load_test'))
spec = importlib.util.spec_from_file_location('loadtest_job', ROOT / 'scripts/onboarding/loadtest_job.py')
job = importlib.util.module_from_spec(spec)
spec.loader.exec_module(job)


def test_the_jobs_verifier_is_edge_bffs():
    assert job.COST == security.COST
    assert security.verify_password('a pässword', job.verifier('a pässword'))
    assert not security.verify_password('another', job.verifier('a pässword'))


def test_the_account_signs_in_holds_the_streams_and_is_taken_down(settings, store, monkeypatch, tmp_path):
    current = releases.CURRENT
    entries = [{'kind': k, **x} for k in releases.KINDS for x in current.entries(k)
               if not (k == 'dataset' and x['id'] == 'live')]
    monkeypatch.setattr(releases, 'CURRENT', releases.Releases({'schema_version': releases.SCHEMA_VERSION,
                                                                 'tabs': [{'id': 'terminal', 'stage': 'released'}],
                                                                 'items': entries + [{'kind': 'dataset', 'id': 'live', 'stage': 'preview'}]}))
    user_id, username, password = job.make_account(settings.database_url, 1000, 'test')
    try:
        row = db(store, 'SELECT status, test_account, email FROM edge_bff.users WHERE user_id = %s', user_id)[0]
        assert row['status'] == 'active' and row['test_account'] and row['email'].endswith('@loadtest.invalid')
        live = dataclasses.replace(live_of(settings), prelaunch_enabled=True)
        with TestClient(create_app(live, store, FakeOrc())) as c:
            r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': username, 'password': password})
            assert r.status_code == 200, r.text                          # a test account signs in before the launch
            access = c.get('/api/v1/auth/session').json()['access']
            assert access['limits']['terminal.live_streams'] == 1000
            held = [e['id'] for e in c.get('/api/v1/catalog/dataset').json()['entries']]      # what the page reads (M819)
            assert 'live' in held and 'price' in held, held
        audits = db(store, "SELECT action FROM edge_bff.admin_audit WHERE target_user_id = %s ORDER BY 1", user_id)
        assert [a['action'] for a in audits] == ['account.override', 'account.override', 'account.test_mark']
    finally:
        out = job.take_down(settings.database_url, user_id, 'test done')
    assert out['overrides_deleted'] == 2 and out['status'] == 'disabled'
    row = db(store, 'SELECT status, test_account FROM edge_bff.users WHERE user_id = %s', user_id)[0]
    assert (row['status'], row['test_account']) == ('disabled', False)
    assert not db(store, 'SELECT 1 FROM edge_bff.user_capability_overrides WHERE user_id = %s', user_id)
    with TestClient(create_app(dataclasses.replace(live_of(settings), prelaunch_enabled=True), store, FakeOrc())) as c:
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': username, 'password': password})
        assert r.status_code in (401, 403), r.text
