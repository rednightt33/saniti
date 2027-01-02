"""EXEC-VISITOR-LIVE (the user 2027-01-02): a plan with the data set `broker_closed` reads a ticker's broker data and events with no broker named (app/closed.py), and only so: as the plan's own cut, from 2025-09-01 on, with the broker list's kinds
and classes and no name; every other way to the same data stays closed."""
import datetime as dt
import gzip
import json

import pytest

from app import closed
from app.closed import Names
from app.entitlements import parse_capabilities
from app.main import API, DATASETS, REF_FILES
from test_api import PROXY_KEY
from test_phase3c import CutBucket, caps, gz, make, owner

BROKERS = {'YP': ('Mirae Asset Sekuritas', 'Foreign', 'Retail-heavy'), 'CC': ('Mandiri Sekuritas', 'Domestic', 'Mixed'), 'AK': ('UBS Sekuritas', 'Foreign', 'Institutional-heavy')}
ASKED = {'ticker': 'BBCA', 'datasets': ['price', 'broker', 'events'], 'packs': True, 'references': ['brokers']}


class Bucket(CutBucket):
    def __init__(self):
        super().__init__()
        rows = [('2025-08-29', 'YP', 'Foreign'), ('2025-09-01', 'AK', 'Foreign'), ('2025-09-01', 'CC', 'Domestic'), ('2025-09-01', 'YP', 'Foreign'), ('2026-11-17', 'AK', 'Foreign'), ('2026-11-17', 'QQ', 'Domestic')]
        n = len(rows)
        doc = {'dataset': 'broker', 'year': 2026, 'columns': ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'], 'd': [r[0] for r in rows], 'b': [r[1] for r in rows], 'i': [r[2] for r in rows], 'm': ['Regular'] * n,
               **{c: [float(k + 1) for k in range(n)] for c in ('bv', 'sv', 'bl', 'sl', 'bf', 'sf')}, 'gap': []}
        sets = self.manifests['BBCA']['datasets']
        sets['broker']['files'] = {'2026': self.put('v1/broker/BBCA/2026', doc, '2025-08-29', '2026-11-17')}
        events = {'dataset': 'events', 'columns': ['d', 'role', 'title', 'broker', 'detail'], 'd': ['2026-11-02', '2026-11-03'], 'role': ['TRADE', 'EX_DATE'], 'title': ['Director buys', 'Cash dividend'],
                  'broker': ['AK', None], 'detail': [[['Broker', 'UBS Sekuritas', 'text'], ['Shares', 100, 'number']], [['Dividend', 25, 'idr_per_share']]]}
        sets['events']['files'] = {'all': self.put('v1/events/BBCA/all', events, '2026-11-02', '2026-11-03')}
        codes = sorted(BROKERS)
        self.objects[REF_FILES['brokers']] = gz({'schema_version': 1, 'columns': ['code', 'name', 'type', 'classification'], 'code': codes, 'name': [BROKERS[c][0] for c in codes], 'type': [BROKERS[c][1] for c in codes],
                                                 'classification': [BROKERS[c][2] for c in codes]})[0]


CLOSED = owner(capabilities=caps(datasets=['price', 'broker_closed']))


def read(client, answer, name):
    f, = answer['datasets'][name]['files']
    r = client.get(f['url'], headers=CLOSED)
    assert r.status_code == 200, r.text
    return json.loads(gzip.decompress(r.content))


def says(doc):
    """Every broker, by its code or its name, that stands anywhere in a document."""
    text = json.dumps(doc)
    return {c for c, (name, *_) in BROKERS.items() if f'"{c}"' in text or name in text} | ({'QQ'} if '"QQ"' in text else set())


def test_the_plan_reads_the_figures_and_no_broker():
    client, _, bucket = make(Bucket())
    answer = client.post(f'{API}/bundle', json=ASKED, headers={**CLOSED, 'origin': 'https://terminal-api.railway.internal'}).json()
    assert 'locked' not in answer['datasets']['broker'] and 'locked' not in answer['datasets']['events']
    b = read(client, answer, 'broker')
    assert set(b['d']) == {'2025-09-01', '2026-11-17'} and len(b['d']) == 5, 'the data begins on closed.FROM'
    assert sorted(b['bv']) == [2.0, 3.0, 4.0, 5.0, 6.0]
    r = client.get(answer['references']['brokers']['url'], headers=CLOSED)
    listed = json.loads(gzip.decompress(r.content))
    assert set(listed['name']) == {''} and listed['code'] == sorted(listed['code'])
    kinds = {c: (t, k) for c, t, k in zip(listed['code'], listed['type'], listed['classification'])}
    # one broker, one code, in the data and in the list: what the panels count by kind and class stays true
    other = Names(BROKERS, PROXY_KEY)
    assert kinds == {other.of(c): BROKERS[c][1:] for c in BROKERS}
    assert sorted(x for d, x in zip(b['d'], b['b']) if d == '2025-09-01') == sorted(other.of(c) for c in ('AK', 'CC', 'YP'))
    for day in set(b['d']):
        codes = [x for d, x in zip(b['d'], b['b']) if d == day]
        assert codes == sorted(codes), 'the order of the rows tells no broker'
    # the same day for every data set, and for the files themselves: the 2025 price file begins before it, 2026's does not
    assert read(client, answer, 'price')['d'] == ['2025-12-30', '2026-01-02', '2026-11-16', '2026-11-17']
    asked = lambda y: client.post(f'{API}/files', json={'ticker': 'BBCA', 'dataset': 'price', 'years': [y]}, headers={**CLOSED, 'origin': 'https://terminal-api.railway.internal'}).status_code
    assert (asked(2025), asked(2026)) == (403, 200) and list(client.get(f'{API}/manifest/BBCA', headers=CLOSED).json()['datasets']['price']['years']) == ['2026']
    e = read(client, answer, 'events')
    assert e['broker'] == [None, None] and e['detail'] == [[['Shares', 100, 'number']], [['Dividend', 25, 'idr_per_share']]]
    # the brokers of the exchange, by name, tied to no row: in the order of their codes, which is not the rows'
    assert list(listed.pop('known').items()) == [(c, BROKERS[c][0]) for c in sorted(BROKERS)]
    for doc in (b, e, listed, answer):
        assert not says(doc), says(doc)


def test_the_intraday_bars_begin_on_the_same_day():
    client, *_ = make(Bucket())
    who = owner(capabilities=caps(datasets=['price', 'intraday', 'broker_closed']))
    answer = client.post(f'{API}/bundle', json={**ASKED, 'timeframe': '5m'}, headers={**who, 'origin': 'https://terminal-api.railway.internal'}).json()
    assert answer['datasets']['intraday']['cut']['after'] == '2025-08-31' and answer['datasets']['intraday']['first'] == '2026-10-30T08:55:00+00:00'


@pytest.mark.parametrize('method, path, body', [('post', '/files', {'ticker': 'BBCA', 'dataset': 'broker', 'years': [2026]}), ('post', '/files', {'ticker': 'BBCA', 'dataset': 'events'}),
                                                ('get', '/history/broker?ticker=BBCA&from=2026-01-01&to=2026-12-31', None)])
def test_no_other_way_leads_to_the_data(method, path, body):
    client, *_ = make(Bucket())
    r = getattr(client, method)(API + path, headers={**CLOSED, 'origin': 'https://terminal-api.railway.internal'}, **({'json': body} if body else {}))
    assert r.status_code == 403, r.text
    assert client.get(f'{API}/manifest/BBCA', headers=CLOSED).json()['datasets']['broker'] == {'locked': True, 'capability': 'terminal.dataset:broker'}


def test_it_is_a_cut_or_nothing():
    client, *_ = make(Bucket())
    whole = owner(capabilities=caps(datasets=['price', 'broker_closed'], history_days=None))
    answer = client.post(f'{API}/bundle', json=ASKED, headers={**whole, 'origin': 'https://terminal-api.railway.internal'}).json()
    assert answer['datasets']['broker'] == {'locked': True, 'capability': 'terminal.dataset:broker'}, 'without a window the files would go whole'
    # who holds the data set itself reads it as before, the names with it
    own = owner(capabilities=caps(datasets=['price', 'broker', 'broker_closed']))
    answer = client.post(f'{API}/bundle', json={**ASKED, 'datasets': ['broker']}, headers={**own, 'origin': 'https://terminal-api.railway.internal'}).json()
    f, = answer['datasets']['broker']['files']
    assert set(json.loads(gzip.decompress(client.get(f['url'], headers=own).content))['b']) == {'YP', 'AK', 'CC', 'QQ'}


def test_an_older_service_leaves_the_data_set_out():
    known = [d for d in DATASETS if d != closed.DATASET]
    got = parse_capabilities(caps(datasets=['price', 'broker_closed']), known)
    assert got.ignored == ('broker_closed',) and not got.closed_ok('broker')


def test_the_other_codes_are_no_brokers_and_do_not_follow_the_real_ones():
    codes = [a + b for a in 'ABCDEFGHIJ' for b in 'KLMNOPQRST']
    names = Names(codes, 'key')
    other = [names.of(c) for c in codes]
    assert len(set(other)) == len(codes) and not set(other) & set(codes)
    assert other != sorted(other) and [Names(codes, 'key').of(c) for c in codes] == other and [Names(codes, 'another').of(c) for c in codes] != other
    assert names.of('??') not in codes and names.of('??') not in other and names.of(None) is None
    assert closed.FROM == dt.date(2025, 9, 1)
