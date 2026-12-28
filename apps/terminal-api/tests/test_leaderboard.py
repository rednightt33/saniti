"""EXEC-LEADERBOARD: the Leaderboard family's files (terminal-publisher leaderboard.py) relayed by the page-files routes,
as the Broker P&L's: GET /leaderboard lists them and POST /leaderboard presigns them, for the EDGE gateway key and the
own keys of the broker-pnl-worker (its Leaderboard module) and screener-table (UD943; PAGE_FILE_SERVICES), never another service,
a subscriber session, or /state (verification/leaderboard/CONTRACT.md section 1)."""
import json

from app import quota
from app.bucket import PAGE_FAMILIES, STATE_FIELDS
from app.main import API, PAGE_FILE_SERVICES, PAGE_LABELS, ROUTE_ACCESS
from test_api import BACKTEST, GATEWAY, SCREENER, FakeBucket, s3_bucket
from test_broker_pnl import WORKER, worker_client

SHA_DAY, SHA_NONREG = '8' * 64, '9' * 64
LB_FILES = {   # state.json `leaderboard`, the family's index
    'leaderboard-day': {'key': f'v1/leaderboard/leaderboard-day.{SHA_DAY[:16]}.json.gz', 'sha256': SHA_DAY,
                        'bytes': 120_000, 'rows': 844, 'as_of': '2026-11-09'},
    'leaderboard-nonreg': {'key': f'v1/leaderboard/leaderboard-nonreg.{SHA_NONREG[:16]}.json.gz', 'sha256': SHA_NONREG,
                           'bytes': 1_400_000, 'rows': 36_000, 'as_of': '2026-11-09'}}
STATE = {'leaderboard': LB_FILES, 'leaderboard_stamp': ['x'], 'leaderboard_carry': {'main': ['x']}}


def test_the_family_is_a_page_family_with_a_label_and_the_page_access():
    assert 'leaderboard' in PAGE_FAMILIES and PAGE_LABELS['leaderboard'] == 'the Leaderboard'
    assert ROUTE_ACCESS['/leaderboard'] == 'page'
    assert PAGE_FILE_SERVICES['leaderboard'] == frozenset({'broker-pnl-worker', 'screener-table'})   # the new Screener's (UD943)


def test_the_gateway_and_the_worker_list_and_presign_the_files_and_no_other_service(monkeypatch):
    # worker_client copies FakeBucket.state_doc: the publication of this test indexes the Leaderboard's files too
    monkeypatch.setattr(FakeBucket, 'state_doc', {**FakeBucket.state_doc, **json.loads(json.dumps(STATE))})
    client, store = worker_client()
    for headers, sid in ((GATEWAY, 1), (WORKER, 4)):
        r = client.get(f'{API}/leaderboard', headers=headers)
        assert r.status_code == 200, r.text
        assert r.json()['files'] == {n: {k: e[k] for k in ('sha256', 'bytes', 'rows', 'as_of')} for n, e in LB_FILES.items()}
        r = client.post(f'{API}/leaderboard', headers=headers, json={'names': ['leaderboard-day']})
        assert r.status_code == 200, r.text
        assert r.json()['files'][0]['url'] == f'https://bucket.example/{LB_FILES["leaderboard-day"]["key"]}?X-Amz-Expires=120&sig=x'
        row = store.access[-1]
        assert (row['sid'], row['ticker'], row['dataset'], row['files']) == (sid, quota.REF, 'leaderboard', 1)
    r = client.post(f'{API}/leaderboard', headers=GATEWAY, json={'names': ['broker_pnl-meta']})   # another family's
    assert r.status_code == 404 and r.json()['error'] == 'leaderboard_not_published'
    assert f'GET {API}/leaderboard lists' in r.json()['message']
    for headers, name in ((SCREENER, 'screener-worker'), (BACKTEST, 'backtest-worker')):
        for r in (client.get(f'{API}/leaderboard', headers=headers),
                  client.post(f'{API}/leaderboard', headers=headers, json={'names': ['leaderboard-day']})):
            m = r.json()['message']
            assert r.status_code == 403 and r.json()['error'] == 'gateway_only', r.text
            assert 'the Leaderboard' in m and '/api/v1/leaderboard' in m and f'the service key of {name} cannot' in m
            assert 'the EDGE gateway key and the service key of broker-pnl-worker, screener-table only' in m
            assert 'Fix:' in m and 'Example:' in m
    assert {a['sid'] for a in store.access} == {1, 4}


def test_state_never_shows_the_leaderboard_index_its_stamp_or_its_carry():
    hidden = set(STATE)
    assert not hidden & set(STATE_FIELDS)
    b = s3_bucket({**FakeBucket.state_doc, **STATE})
    assert not hidden & set(b.state())
    assert b.page('leaderboard')[1] == LB_FILES
