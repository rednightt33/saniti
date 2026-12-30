"""EXEC-CRYPTO-PAGES T2 (user go 2026-12-25): the asset shelf. An instrument that is not an IDX security is named
CLASS:CODE; its files stand under the prefix assets/v1 of the same bucket (apps/asset-publisher), with a state.json,
manifests, reference files and logos of their own. terminal-api reads that shelf for such a code and for the two lists
`assets` and `asset_logos`, to a caller that holds the data set `assets` (lab on EDGE); an IDX code is read as before."""
import gzip
import hashlib
import json

import pytest
from fastapi.testclient import TestClient

from app.bucket import ASSET, ASSETS_PREFIX, PREFIX, Bucket, refs_index
from app.config import Settings
from app.main import API, ASSET_DATASET, DATASETS, INSTRUMENT, create_app
from test_api import PRIVATE, PROXY_KEY, SETTINGS
from test_phase3c import ADMIN_CAPS, OwnerStore, CutBucket, caps, make, owner

SHA = lambda c: c * 64
BTC = {
    'ticker': 'CRYPTO:BTC', 'kind': 'asset', 'generated_at': '2026-12-25T03:39:10+00:00',
    'instrument': {'asset_class': 'CRYPTO', 'symbol': 'BTC', 'name': 'Bitcoin', 'calendar': '24/7 UTC', 'venue': 'Binance',
                   'pair': 'BTCUSDT', 'quote': 'USDT', 'rank': 1},
    'datasets': {'price': {'data_through': '2026-12-24', 'first_year': 2025, 'files': {
        str(y): {'key': f'{ASSETS_PREFIX}/price/CRYPTO/BTC/{y}.{c * 16}.json.gz', 'sha256': SHA(c), 'bytes': 9000, 'rows': 365,
                 'first': f'{y}-01-01', 'last': f'{y}-12-24'} for y, c in ((2025, 'a'), (2026, 'b'))}}},
    'intraday': {'1h': {
        'files': {'archive': {'key': f'{ASSETS_PREFIX}/intraday/CRYPTO/BTC/1h/2025-01.{"c" * 16}.json.gz', 'sha256': SHA('c'), 'bytes': 300_000, 'rows': 8760,
                              'first': '2025-01-01T00:00:00+00:00', 'last': '2025-12-31T23:00:00+00:00'},
                  'current': {'key': f'{ASSETS_PREFIX}/intraday/CRYPTO/BTC/1h/2026-01.{"d" * 16}.json.gz', 'sha256': SHA('d'), 'bytes': 290_000, 'rows': 8590,
                              'first': '2026-01-01T00:00:00+00:00', 'last': '2026-12-24T23:00:00+00:00'}},
        'older': [{'key': f'{ASSETS_PREFIX}/intraday/CRYPTO/BTC/1h/2024-01.{"e" * 16}.json.gz', 'sha256': SHA('e'), 'bytes': 1, 'rows': 1}],
        'empty': [], 'period': '12 months', 'months': 12, 'current': '2026-01', 'bars_per_year': 8760, 'timezone': 'UTC',
        'utc_offset_seconds': 0, 'first': '2025-01-01T00:00:00+00:00', 'last': '2026-12-24T23:00:00+00:00', 'rows': 17350}},
}


def ref(name, c):
    return {'key': f'{ASSETS_PREFIX}/ref/{name}.{c * 16}.json.gz', 'sha256': SHA(c), 'bytes': 4000, 'rows': 486}


class AssetShelf:
    """The asset shelf as a Bucket of its prefix answers (the stand-in of the tests)."""
    prefix = ASSETS_PREFIX

    def __init__(self):
        self.manifests = {'CRYPTO:BTC': BTC}
        self.state_doc = {'finished_at': '2026-12-25T03:39:10+00:00', 'price_through': '2026-12-24',
                          'refs': {'assets': ref('assets', '1'), 'logos': ref('logos', '2')}}

    def manifest(self, ticker):
        return self.manifests.get(ticker)

    def state(self):
        return self.state_doc

    def logo(self, ticker):
        return (b'<svg>btc</svg>', 'image/svg+xml', SHA('9')) if ticker == 'CRYPTO:BTC' else None


def client_with(shelf=AssetShelf):
    bucket, store = CutBucket(), OwnerStore()
    settings = Settings(**{**SETTINGS.__dict__, 'proxy_key': PROXY_KEY, 'proxy_subscriber': 'sub@example.com'})
    client = TestClient(create_app(settings, store, bucket, shelf() if shelf else None), base_url=PRIVATE)
    make_account, _, _ = make(bucket, store)                    # the gateway's account, in the same store
    return client, store


ADMIN = owner(capabilities=ADMIN_CAPS)
EVERY = sorted(DATASETS)


def test_the_code_rules_are_the_instrument_code_rules():
    """One rule, written in apps/edge-bff/catalog/instrument_codes.json; this service's copy is held equal to it."""
    import pathlib
    rules = json.loads((pathlib.Path(__file__).resolve().parents[2] / 'edge-bff/catalog/instrument_codes.json').read_text())
    assert ASSET.pattern == rules['asset'] and INSTRUMENT == f"^(?:{rules['idx'][1:-1]}|{rules['asset'][1:-1]})$"
    assert ASSET_DATASET in DATASETS


def test_an_assets_bundle_is_read_from_the_asset_shelf_in_the_shape_of_a_stocks():
    client, store = client_with()
    r = client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'CRYPTO:BTC', 'datasets': ['price', 'broker', 'events', 'yield'],
                                                          'packs': True, 'timeframe': '1h'})
    assert r.status_code == 200, r.text
    b = r.json()
    assert b['ticker'] == 'CRYPTO:BTC' and b['kind'] == 'asset' and b['instrument']['pair'] == 'BTCUSDT'
    price = b['datasets']['price']
    assert [f['year'] for f in price['files']] == [2025, 2026] and price['data_through'] == '2026-12-24'
    assert all(f'/{ASSETS_PREFIX}/price/CRYPTO/BTC/' in f['url'] and f['sha256'] and f['bytes'] == 9000 for f in price['files'])
    # an asset has no broker, events or yield files: answered without files, never as an error
    assert all(b['datasets'][n]['files'] == [] for n in ('broker', 'events', 'yield'))
    day = b['datasets']['intraday']
    assert [f['part'] for f in day['files']] == ['archive', 'current'] and day['utc_offset_seconds'] == 0 and day['bars_per_year'] == 8760
    assert not [f for f in day['files'] if '2024-01' in f['url']]              # the parts before `archive` are not opened with
    assert b['timeframes'] == {'1h': {'first': BTC['intraday']['1h']['first'], 'last': BTC['intraday']['1h']['last'], 'rows': 17350, 'bars_per_year': 8760}}
    # the audit row names the asset by its code (terminal.access_log's ticker rule takes it: migration 20261225_030)
    assert store.access[-1]['ticker'] == 'CRYPTO:BTC' and store.access[-1]['files'] == 4
    # an IDX code beside it is read from the stock shelf, as before
    stock = client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'BBCA', 'datasets': ['price']}).json()
    assert stock['kind'] == 'equity' and all(f'/{PREFIX}/' in f['url'] for f in stock['datasets']['price']['files'])


def test_an_asset_needs_the_data_set_assets_and_the_ticker():
    client, _ = client_with()
    ask = {'ticker': 'CRYPTO:BTC', 'datasets': ['price']}
    # a plan without `assets`: refused, with the capability a relay can read
    r = client.post(f'{API}/bundle', headers=owner(capabilities=caps(tickers='*', datasets=['price', 'reference'], history_days=None)), json=ask)
    assert r.status_code == 403 and r.json()['capability'] == 'terminal.dataset:assets', r.text
    # `assets` but a ticker list without the code: the ticker rule refuses, as for an IDX code outside the plan
    r = client.post(f'{API}/bundle', headers=owner(capabilities=caps(tickers=['BBCA'], datasets=['price', 'assets'], history_days=None)), json=ask)
    assert r.status_code == 403 and r.json()['capability'] == 'terminal.tickers', r.text
    # every ticker and `assets`: read
    r = client.post(f'{API}/bundle', headers=owner(capabilities=caps(tickers='*', datasets=['price', 'assets'], history_days=None)), json=ask)
    assert r.status_code == 200 and len(r.json()['datasets']['price']['files']) == 2, r.text
    # the manifest route keeps the same two rules
    assert client.get(f'{API}/manifest/CRYPTO:BTC', headers=owner(capabilities=caps(tickers='*', datasets=['price'], history_days=None))).status_code == 403
    assert client.get(f'{API}/manifest/CRYPTO:BTC', headers=ADMIN).status_code == 200


@pytest.mark.parametrize('code', ['crypto:BTC', 'CRYPTO:', ':BTC', 'C:BTC', 'CRYPTO:BTC:X', 'CRYPTO/BTC', 'CRYPTO:btc', 'CRYPTO BTC', 'CRYPTO:' + 'A' * 13])
def test_a_code_outside_both_rules_is_refused_before_anything_is_read(code):
    client, store = client_with()
    r = client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': code, 'datasets': ['price']})
    assert r.status_code == 400 and r.json()['fields'][0]['field'] == 'ticker', r.text
    assert not [a for a in store.access if a['ticker'] == code]


def test_an_asset_that_is_not_published_and_a_process_without_the_shelf_answer_unknown():
    client, _ = client_with()
    r = client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'CRYPTO:NOPE', 'datasets': ['price']})
    assert r.status_code == 404 and r.json()['error'] == 'unknown_ticker'
    bare, _ = client_with(shelf=None)
    r = bare.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'CRYPTO:BTC', 'datasets': ['price']})
    assert r.status_code == 404 and r.json()['error'] == 'unknown_ticker'
    assert bare.get(f'{API}/reference/assets', headers=ADMIN).status_code == 404


def test_the_asset_list_and_the_assets_logos_are_reference_files_of_the_asset_shelf():
    client, _ = client_with()
    for name, own in (('assets', 'assets'), ('asset_logos', 'logos')):
        r = client.get(f'{API}/reference/{name}', headers=ADMIN)
        assert r.status_code == 200, r.text
        a = r.json()
        assert f'/{ASSETS_PREFIX}/ref/{own}.' in a['url'] and a['rows'] == 486 and len(a['sha256']) == 64
    # the stock shelf's `logos` stays the stock shelf's
    assert f'/{PREFIX}/ref/logos' in client.get(f'{API}/reference/logos', headers=ADMIN).json()['url']
    # without `assets`: refused by its own route, and "unavailable" beside a ticker's files (the bundle is not refused)
    plain = owner(capabilities=caps(tickers='*', datasets=['price', 'reference'], history_days=None))
    r = client.get(f'{API}/reference/assets', headers=plain)
    assert r.status_code == 403 and r.json()['capability'] == 'terminal.dataset:assets'
    r = client.post(f'{API}/bundle', headers=plain, json={'ticker': 'BBCA', 'datasets': ['price'], 'references': ['tickers', 'assets', 'asset_logos']})
    assert r.status_code == 200, r.text
    refs = r.json()['references']
    assert refs['assets'] == {'unavailable': True} and refs['asset_logos'] == {'unavailable': True} and 'url' in refs['tickers']
    # with it, in one answer with the ticker's files
    r = client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'CRYPTO:BTC', 'datasets': ['price'], 'references': ['tickers', 'assets', 'asset_logos']})
    assert all('url' in r.json()['references'][n] for n in ('tickers', 'assets', 'asset_logos')), r.text
    # the names the stock shelf's refusal lists are unchanged (an asset list is not advertised to a caller without it)
    assert client.get(f'{API}/reference/nothing', headers=ADMIN).json()['message'].startswith('Reference files: brokers')
    assert 'asset' not in client.get(f'{API}/reference/nothing', headers=ADMIN).json()['message']


def test_an_assets_logo_comes_from_the_asset_shelf_with_the_data_set():
    client, _ = client_with()
    r = client.get(f'{API}/logo/CRYPTO:BTC', headers=ADMIN)
    assert r.status_code == 200 and r.content == b'<svg>btc</svg>' and r.headers['content-type'].startswith('image/svg+xml')
    assert 'sandbox' in r.headers['content-security-policy']
    assert client.get(f'{API}/logo/CRYPTO:ETH', headers=ADMIN).status_code == 404
    r = client.get(f'{API}/logo/CRYPTO:BTC', headers=owner(capabilities=caps(tickers='*', datasets=['price'], history_days=None)))
    assert r.status_code == 403 and r.json()['capability'] == 'terminal.dataset:assets'
    assert client.get(f'{API}/logo/BBCA', headers=ADMIN).status_code == 200          # a stock's logo, as before


def test_the_routes_that_read_postgres_or_yearly_files_by_name_stay_with_idx_codes():
    client, _ = client_with()
    assert client.post(f'{API}/files', headers=ADMIN, json={'ticker': 'CRYPTO:BTC', 'dataset': 'price', 'years': [2026]}).status_code == 400
    assert client.get(f'{API}/history/price', headers=ADMIN, params={'ticker': 'CRYPTO:BTC', 'from': '2026-01-01', 'to': '2026-01-31'}).status_code == 400


# ---- the Bucket of a shelf ----------------------------------------------------------------------------------------------
class S3:
    class exceptions:
        class NoSuchKey(Exception):
            pass

    def __init__(self, objects):
        self.objects, self.asked = objects, []

    def get_object(self, Bucket, Key):
        self.asked.append(Key)
        if Key not in self.objects:
            raise self.exceptions.NoSuchKey(Key)
        body = self.objects[Key]

        class Body:
            def read(self_inner):
                return body
        return {'Body': Body()}


def shelf_bucket(objects, prefix):
    b = Bucket.__new__(Bucket)
    b.name, b.prefix, b.s3, b.cache_seconds = 'b', prefix, S3(objects), 60
    b._cache, b._version, b._checked, b._state = {}, None, None, None
    from app.bucket import BODY_CACHE_BYTES, Bodies
    b._bodies = Bodies(BODY_CACHE_BYTES)
    return b


def test_a_bucket_of_the_asset_prefix_reads_only_that_shelf():
    logo = b'<svg>btc</svg>'
    logos = gzip.compress(json.dumps({'columns': ['ticker', 'file', 'sha256'], 'ticker': ['CRYPTO:BTC'], 'file': ['CRYPTO/BTC.svg'],
                                      'sha256': [hashlib.sha256(logo).hexdigest()]}).encode())
    state = {'finished_at': 'run-1', 'refs': {'assets': ref('assets', '1'), 'logos': ref('logos', '2'),
                                              'tickers': {'key': f'{PREFIX}/ref/tickers.{"3" * 16}.json.gz', 'sha256': SHA('3'), 'bytes': 1, 'rows': 1}}}
    objects = {f'{ASSETS_PREFIX}/state.json': json.dumps(state).encode(), f'{ASSETS_PREFIX}/manifest/CRYPTO/BTC.json': json.dumps(BTC).encode(),
               f'{ASSETS_PREFIX}/ref/logos.json.gz': logos, f'{ASSETS_PREFIX}/logo/CRYPTO/BTC.svg': logo,
               f'{PREFIX}/state.json': json.dumps({'finished_at': 'stock-run'}).encode()}
    b = shelf_bucket(objects, ASSETS_PREFIX)
    assert b.manifest('CRYPTO:BTC')['ticker'] == 'CRYPTO:BTC' and b.manifest('CRYPTO:NOPE') is None
    assert b.publication() == 'run-1'
    # the index holds the shelf's own keys: a key of the other shelf is left out, on either side
    assert sorted(b.state()['refs']) == ['assets', 'logos']
    assert refs_index(state['refs']) == {'tickers': state['refs']['tickers']}
    assert b.logo('CRYPTO:BTC') == (logo, 'image/svg+xml', hashlib.sha256(logo).hexdigest())
    assert all(k.startswith(ASSETS_PREFIX + '/') for k in b.s3.asked)
    # the stock shelf reads its own state and names a manifest as before
    stock = shelf_bucket(objects, PREFIX)
    assert stock.publication() == 'stock-run' and stock.manifest('BBCA') is None
    assert stock.s3.asked == [f'{PREFIX}/state.json', f'{PREFIX}/manifest/BBCA.json']


def test_a_coins_derivatives_come_with_its_bundle_for_the_unlimited_caller_only():
    """EXEC-ASSET-DERIVATIVES: the parts of the timeframe named, alone or with the candles, no file for a coin without a contract; lab: a
    limited plan is told the lock."""
    file = lambda tf, part: {'key': f'{ASSETS_PREFIX}/deriv/CRYPTO/BTC/{tf}-{part}.json.gz', 'sha256': SHA('a'), 'bytes': 9_000, 'rows': 500}
    held = {'contract': 'BTCUSDT', 'venue': 'BINANCE', 'spot': True, 'through': 1798329600,
            'files': {'1D': {'all': file('1D', 'all')}, 'board': {'all': file('board', 'all')}, '1h': {'archive': file('1h', '2025-01'), 'current': file('1h', '2026-01')}}}

    class WithContract(AssetShelf):
        def manifest(self, ticker):
            m = super().manifest(ticker)
            return m and {**m, **({'derivatives': held} if held else {})}
    client, _ = client_with(WithContract)
    ask = lambda headers, **body: client.post(f'{API}/bundle', headers=headers, json={'ticker': 'CRYPTO:BTC', 'datasets': [], **body})
    b = ask(ADMIN, derivatives='1h').json()
    d = b['datasets']['derivatives']
    assert 'intraday' not in b['datasets'] and b['perpetual'] == {'contract': 'BTCUSDT', 'venue': 'BINANCE', 'spot': True}
    assert (d['contract'], d['spot'], d['through'], d['timeframe']) == ('BTCUSDT', True, 1798329600, '1h') and [f['part'] for f in d['files']] == ['archive', 'current']
    assert all(f['url'] and f['sha256'] for f in d['files'])
    assert [f['part'] for f in ask(ADMIN, derivatives='1D', timeframe='1h').json()['datasets']['derivatives']['files']] == ['all']
    assert 'derivatives' not in ask(ADMIN, timeframe='1h').json()['datasets'] and ask(ADMIN).status_code == ask(ADMIN, derivatives='1W').status_code == 400
    # EXEC-INDICATOR-BOARD: the short file of the Indicators tab is asked by its name, one file, under the same lock
    short = ask(ADMIN, derivatives='board').json()['datasets']
    assert list(short) == ['derivatives'] and [(f['part'], bool(f['url'])) for f in short['derivatives']['files']] == [('all', True)]
    for asked in ('1h', 'board'):
        limited = ask(owner(capabilities=caps(tickers='*', datasets=['price', 'intraday', 'assets'], history_days=None)), derivatives=asked).json()['datasets']['derivatives']
        assert limited['locked'] is True and limited['capability'] == 'terminal.derivatives' and 'files' not in limited
    held.clear()
    assert ask(ADMIN, derivatives='1D').json()['datasets']['derivatives'] == {'timeframe': '1D', 'contract': None, 'venue': None, 'spot': None, 'through': None, 'files': []}


def test_a_test_on_the_past_gets_the_older_parts_of_the_span_it_names_and_a_chart_gets_what_it_got():
    """EXEC-AI-TRADER: `since` and `until` over the candles and the contract alike; a part is given where it holds a moment of the span."""
    def file(kind, year, c):
        return {'key': f'{ASSETS_PREFIX}/{kind}/CRYPTO/BTC/1h-{year}-01.{c * 16}.json.gz', 'sha256': SHA(c), 'bytes': 9_000, 'rows': 500, 'part': f'{year}-01',
                'from': f'{year}-01-01T00:00:00+00:00', 'to': '2026-12-25T00:00:00+00:00' if year == 2026 else f'{year + 1}-01-01T00:00:00+00:00'}

    def series(kind):
        return {'files': {'archive': file(kind, 2025, 'a'), 'current': file(kind, 2026, 'b')}, 'older': [file(kind, y, c) for y, c in ((2023, 'c'), (2024, 'd'))]}

    class Longer(AssetShelf):
        def manifest(self, ticker):
            m, contract = super().manifest(ticker), series('deriv')
            return m and {**m, 'intraday': {'1h': {**m['intraday']['1h'], **series('intraday'), 'history': {'published_from': '2023-01-01T00:00:00+00:00'}}},
                          'derivatives': {'contract': 'BTCUSDT', 'venue': 'BINANCE', 'spot': True, 'through': 1798329600, 'files': {'1h': contract['files'], '4h': contract['files']},
                                          'older': {'1h': contract['older']}, 'begins': {'1h': {'c': 1650000000, 'oi': 1700000000}, '15m': {'c': 1650000000}}}}
    client, _ = client_with(Longer)

    def ask(**body):
        r = client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'CRYPTO:BTC', 'datasets': [], 'timeframe': '1h', 'derivatives': '1h', **body})
        assert r.status_code == 200, r.text
        return r.json()['datasets']

    def parts(d):
        assert [f['part'] for f in d['intraday']['files']] == [f['part'] for f in d['derivatives']['files']]
        return [f['part'] for f in d['derivatives']['files']]
    assert parts(ask()) == ['archive', 'current'] and 'begins' not in ask()['derivatives']
    assert parts(ask(since='2020-01-01')) == ['2023-01', '2024-01', 'archive', 'current'] and ask(since='2020-01-01')['derivatives']['begins']['oi'] == 1700000000
    assert parts(ask(since='2024-06-30', until='2025-01-01')) == ['2024-01', 'archive'] and parts(ask(since='2024-01-01', until='2024-12-31')) == ['2024-01']
    assert parts(ask(since='2026-05-01')) == ['current'] and parts(ask(until='2023-05-01')) == ['archive', 'current']
    assert [f['part'] for f in ask(derivatives='4h', since='2020-01-01')['derivatives']['files']] == ['archive', 'current']      # none older published of it
    assert client.post(f'{API}/bundle', headers=ADMIN, json={'ticker': 'CRYPTO:BTC', 'derivatives': '1h', 'since': 'yesterday'}).status_code in (400, 422)
    # and the manifest says where the past of a timeframe begins: price and contract both there
    said = client.get(f'{API}/manifest/CRYPTO:BTC', headers=ADMIN).json()
    assert said['past'] == {'1h': {'from': 1672531200, 'price': 1672531200, 'begins': {'c': 1650000000, 'oi': 1700000000}}}
