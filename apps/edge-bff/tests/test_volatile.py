"""UD664: EDGE Volatile's bars are served to the holders of the indicator only, never with what they are computed from; the file of
every stock stays on the server (app/volatile.py)."""
import gzip
import hashlib
import json
import re
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import volatile as V
from app.errors import Refusal

DOC = {'schema_version': 1, 'name': 'volatile-levels',
       'd': ['2026-12-21', '2026-12-22', '2026-12-23'], 'up': [None, 1.5, 0.71], 'dn': [None, 0.0, 1.43], 'n': [12, 280, 280],
       'tickers': {'BBRI': {'from': '2026-12-21', 'v': [0, 3, 2, -5]}, 'AMRT': {'from': '2026-12-22', 'v': []}}}


class Source:
    """terminal-api and the bucket."""

    def __init__(self, doc=DOC):
        self.put(doc)
        self.grants, self.downloads, self.sent, self.status = 0, 0, [], 200

    def put(self, doc):
        self.body = gzip.compress(json.dumps(doc).encode())
        self.sha = hashlib.sha256(self.body).hexdigest()

    def __call__(self, request):
        self.sent.append((request.method, request.url.path, dict(request.headers)))
        entry = {'sha256': self.sha, 'bytes': len(self.body), 'rows': 3, 'as_of': '2026-12-23'}
        if request.url.host == 'bucket':
            self.downloads += 1
            return httpx.Response(200, content=self.body)
        if self.status != 200:
            return httpx.Response(self.status, json={'detail': {'code': 'x'}})
        if request.method == 'GET':
            return httpx.Response(200, json={'finished_at': 'now', 'files': {'volatile-levels': entry}})
        self.grants += 1
        return httpx.Response(200, json={'files': [{'name': 'volatile-levels', 'url': 'http://bucket/f', **entry}]})


@pytest.fixture
def site():
    asked, now, source = [], [1000.0], Source()

    def need(capability):
        asked.append(capability)

        async def holder():
            return SimpleNamespace(owner_key='owner-1', capabilities={'*'}, grants={}, guest=False, version=1, client='', user_id='u')
        return holder
    volatile = V.Volatile(SimpleNamespace(terminal_url='http://terminal', terminal_proxy_key='k' * 32, terminal_owner='owner-1', owner_key='owner-1'), clock=lambda: now[0])
    volatile.files.http = httpx.AsyncClient(transport=httpx.MockTransport(source))
    app = FastAPI()
    volatile.routes(app, SimpleNamespace(need=need))
    with TestClient(app) as client:
        yield SimpleNamespace(get=client.get, asked=asked, now=now, source=source, volatile=volatile)


def test_the_markets_shares(site):
    r = site.get('/api/v1/volatile/market')
    assert r.status_code == 200 and r.json() == {'through': '2026-12-23', 'd': DOC['d'], 'up': DOC['up'], 'dn': DOC['dn']}
    assert r.headers['cache-control'] == 'private, no-cache'
    again = site.get('/api/v1/volatile/market', headers={'if-none-match': r.headers['etag']})
    assert again.status_code == 304 and again.content == b''


def test_one_stocks_levels_and_no_other_stock(site):
    r = site.get('/api/v1/volatile/stock/BBRI')
    assert r.json() == {'ticker': 'BBRI', 'through': '2026-12-23', 'from': '2026-12-21', 'd': ['2026-12-21', '2026-12-23'], 'v': [3, -5]}
    assert site.get('/api/v1/volatile/stock/AMRT').json()['v'] == []
    none = site.get('/api/v1/volatile/stock/BTCUSDT')
    assert none.status_code == 404 and none.json()['error']['code'] == 'VOLATILE_NOT_MEASURED'
    assert site.get('/api/v1/volatile/stock/bbri').status_code == 400


def test_both_need_the_indicator_and_the_owners_headers_go_with_every_call(site):
    assert site.asked == ['terminal.indicator:I54']
    site.get('/api/v1/volatile/market')
    calls = [(m, path, h) for m, path, h in site.source.sent if path.startswith('/api/')]
    assert [(m, p) for m, p, _ in calls] == [('GET', '/api/terminal/v1/volatile'), ('POST', '/api/terminal/v1/volatile')]
    assert all('x-terminal-proxy-owner' in h and 'x-terminal-capabilities' in h for *_, h in calls)
    with pytest.raises(Refusal) as refused:                                      # a page may not send the headers the server sets
        site.get('/api/v1/volatile/market', headers={'x-terminal-proxy-key': 'x'})
    assert refused.value.code == 'HEADER_NOT_ALLOWED'


def test_the_file_is_read_once_per_publication(site):
    for _ in range(5):
        site.get('/api/v1/volatile/market')
        site.get('/api/v1/volatile/stock/BBRI')
    assert site.source.downloads == 1
    tag = site.get('/api/v1/volatile/market').headers['etag']
    site.source.put({**DOC, 'up': [None, 1.5, 9.0]})
    site.now[0] += 60
    r = site.get('/api/v1/volatile/market', headers={'if-none-match': tag})
    assert r.status_code == 200 and r.json()['up'][-1] == 9.0 and site.source.downloads == 2


def test_what_cannot_be_read_is_said_and_asked_again(site):
    site.source.status = 503
    r = site.get('/api/v1/volatile/market')
    assert r.status_code == 503 and r.json()['error']['code'] == 'VOLATILE_UNAVAILABLE'
    site.source.status = 200
    assert site.get('/api/v1/volatile/market').status_code == 200


def test_a_damaged_or_foreign_file_is_not_served(site):
    site.source.put({**DOC, 'up': [1.0]})
    assert site.get('/api/v1/volatile/market').status_code == 503
    site.source.put(DOC)
    site.source.sha = 'a' * 64
    site.now[0] += 60
    assert site.get('/api/v1/volatile/market').status_code == 502


def test_the_publisher_writes_the_file_this_reads():
    text = (Path(__file__).resolve().parents[2] / 'terminal-publisher' / 'volatile.py').read_text()
    assert re.search(r"^NAME = re\.compile\(r'([^']+)'\)", text, re.M).group(1) == V.NAME.pattern
    assert re.search(r"^FILE = '([^']+)'", text, re.M).group(1) == V.FILE and V.NAME.fullmatch(V.FILE)
