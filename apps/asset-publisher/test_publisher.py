"""EXEC-CRYPTO-PAGES T1: the display files of the asset door. The database tests need TEST_DATABASE_URL (an empty database:
its public schema is dropped), as the loader's; the bucket is a dictionary with the real key rule."""
import datetime as dt
import gzip
import hashlib
import importlib.util
import json
import math
import os
import sys
from pathlib import Path

import pytest

import publisher as P

ROOT = Path(__file__).resolve().parents[2]
URL = os.environ.get('TEST_DATABASE_URL')
needs_db = pytest.mark.skipif(not URL, reason='TEST_DATABASE_URL is not set')
UTC = dt.timezone.utc
ts = lambda *a: int(dt.datetime(*a, tzinfo=UTC).timestamp())
DAY = 86400


class MemoryStore:
    """Store without a bucket: the same key rule, every put and delete recorded."""

    def __init__(self):
        self.objects, self.puts, self.deleted, self.at = {}, [], [], dt.datetime(2026, 1, 1, tzinfo=UTC)

    key = staticmethod(P.Store.key)

    def put(self, key, body, content_type):
        self.objects[self.key(key)] = (bytes(body), content_type, self.at)
        self.puts.append(key)

    def get_raw(self, key):
        hit = self.objects.get(self.key(key))
        return hit[0] if hit else None

    def get_json(self, key):
        body = self.get_raw(key)
        return None if body is None else json.loads(gzip.decompress(body) if key.endswith('.gz') else body)

    def list(self, prefix=''):
        under = f'{P.PREFIX}/{prefix}'
        return {k[len(P.PREFIX) + 1:]: (v[2], len(v[0])) for k, v in self.objects.items() if k.startswith(under)}

    def delete(self, keys):
        for k in keys:
            self.objects.pop(self.key(k), None)
            self.deleted.append(k)
        return []

    def everything(self):
        for k, (body, _, at) in self.objects.items():
            yield k, len(body), hashlib.md5(body).hexdigest(), at


# ---- the bucket: what is asked again (ERRORS M1155) ---------------------------------------------------------------------

class Answer(Exception):
    """A failed answer of the bucket, the shape botocore's ClientError has."""

    def __init__(self, code, status):
        super().__init__(code)
        self.response = {'Error': {'Code': code, 'Message': 'x'}, **({} if status is None else {'ResponseMetadata': {'HTTPStatusCode': status}})}


def family(name, *bases):
    return type(name, bases or (Exception,), {})


def test_every_code_the_bucket_answered_in_passing_is_asked_again_and_so_is_one_nobody_listed():
    """What this bucket has answered in passing (ERRORS M263, the stock publisher's record): each code, whatever status it
    comes with, is asked again. The rule is one text in three services: scripts/tests/test_bucket_rule.py."""
    learned = {'RequestCanceled', 'RequestTimeout', 'RequestTimeoutException', 'InternalError', 'ServiceUnavailable', 'SlowDown', 'Throttling',
               '500', '502', '503', '504'}
    for code in sorted(learned) + ['ACodeNobodyHasSeenYet', '']:
        for status in (None, 400, 408, 409, 429, 499, 500, 502, 503, 504):
            if code.isdigit() and status is None:
                continue                                            # a status as the code: read below
            assert P.transient(Answer(code, status)), (code, status)
    assert P.transient(Answer('503', None)) and not P.transient(Answer('404', None)), 'a status given as the code'


def test_an_answer_about_the_request_itself_is_final():
    for code, status in (('NoSuchKey', 404), ('NoSuchBucket', 404), ('AccessDenied', 403), ('InvalidAccessKeyId', 403), ('SignatureDoesNotMatch', 403),
                         ('PreconditionFailed', 412), ('InvalidRange', 416), ('MethodNotAllowed', 405), ('NotImplemented', 501),
                         ('PermanentRedirect', 301), ('NotModified', 304), ('Unauthorized', 401)):
        assert not P.transient(Answer(code, status)), (code, status)
    assert P.FINAL_STATUS.isdisjoint({400, 408, 409, 425, 429, 499, 500, 502, 503, 504}), 'a passing status is never final'


def test_the_transport_is_asked_again_by_family_and_our_own_errors_never():
    base = family('BotoCoreError')
    http, conn = family('HTTPClientError', base), family('ConnectionError', base)
    for cls in (http, conn, family('ReadTimeoutError', http), family('ConnectionClosedError', http), family('ResponseStreamingError', http),
                family('ANewOneOfTheFamily', http), family('EndpointConnectionError', conn), family('ConnectTimeoutError', conn),
                family('ProxyConnectionError', conn), family('IncompleteReadError', base), ConnectionResetError, BrokenPipeError):
        assert P.transient(cls('x')), cls.__name__
    for cls in (family('ParamValidationError', base), family('NoCredentialsError', base), ValueError, KeyError, TypeError, RuntimeError):
        assert not P.transient(cls('x')), cls.__name__
    botocore = pytest.importorskip('botocore.exceptions', reason='the real classes are read where boto3 is installed (the service, CI)')
    for name in ('EndpointConnectionError', 'ConnectTimeoutError', 'ReadTimeoutError', 'ConnectionClosedError', 'ResponseStreamingError', 'IncompleteReadError'):
        assert any(c.__name__ in P.TRANSPORT for c in getattr(botocore, name).__mro__), name
    for name in ('ParamValidationError', 'NoCredentialsError'):
        assert not any(c.__name__ in P.TRANSPORT for c in getattr(botocore, name).__mro__), name
    real = botocore.ClientError({'Error': {'Code': 'RequestCanceled', 'Message': 'Request is canceled.'}, 'ResponseMetadata': {'HTTPStatusCode': 499}}, 'GetObject')
    assert P.transient(real) and P.answer_of(real) == ('RequestCanceled', 499)


def test_retried_waits_its_delays_then_gives_the_error_and_a_final_answer_at_once(capsys):
    slept, calls = [], []
    def twice():
        calls.append(1)
        if len(calls) < 3:
            raise Answer('RequestCanceled', 499)
        return 'ok'
    assert P.retried(twice, sleep=slept.append) == 'ok' and slept == list(P.RETRY_DELAYS[:2])
    lines = [json.loads(l) for l in capsys.readouterr().out.splitlines()]
    assert lines == [{'event': 'bucket_retry', 'error': 'Answer', 'code': 'RequestCanceled', 'status': 499, 'wait': w} for w in P.RETRY_DELAYS[:2]]
    slept.clear()
    with pytest.raises(Answer):
        P.retried(lambda: (_ for _ in ()).throw(Answer('SlowDown', 503)), sleep=slept.append)
    assert slept == list(P.RETRY_DELAYS), 'every delay once, then the error itself'
    slept.clear()
    for final in (Answer('NoSuchKey', 404), Answer('AccessDenied', 403), ValueError('ours')):
        with pytest.raises(type(final)):
            P.retried(lambda final=final: (_ for _ in ()).throw(final), sleep=slept.append)
    assert slept == [], 'a final answer and our own error are not asked again'


class FlakyS3:
    """A bucket whose every kind of request is canceled the first time it is made (the answer of 2026-12-25 07:42 UTC)."""

    class NoSuchKey(Answer):
        pass
    exceptions = type('Exceptions', (), {'NoSuchKey': NoSuchKey})

    def __init__(self):
        self.calls, self.objects = [], {}

    def once(self, op):
        self.calls.append(op)
        if self.calls.count(op) == 1:
            raise Answer('RequestCanceled', 499)

    def put_object(self, Bucket, Key, Body, **kw):
        self.once('put')
        self.objects[Key] = bytes(Body)

    def get_object(self, Bucket, Key):
        if Key not in self.objects:
            self.calls.append('missing')
            raise self.NoSuchKey('NoSuchKey', 404)
        self.once('get')
        body = self.objects[Key]
        return {'Body': type('Body', (), {'read': lambda self: body})()}

    def list_objects_v2(self, Bucket, Prefix='', ContinuationToken=None):
        self.once(f'list{ContinuationToken or ""}')
        keys = sorted(k for k in self.objects if k.startswith(Prefix))
        at = int(ContinuationToken or 0)
        return {'Contents': [{'Key': k, 'LastModified': dt.datetime(2026, 1, 1, tzinfo=UTC), 'Size': len(self.objects[k]), 'ETag': '"e"'} for k in keys[at:at + 2]],
                'IsTruncated': at + 2 < len(keys), 'NextContinuationToken': str(at + 2)}

    def delete_objects(self, Bucket, Delete):
        self.once('delete')
        for o in Delete['Objects']:
            self.objects.pop(o['Key'], None)
        return {}


def test_every_request_of_the_store_is_asked_again_after_a_canceled_answer(monkeypatch):
    """ERRORS M1155: one canceled read among a run's 486 ended the run. Put, get, each page of a listing and delete."""
    slept = []
    real = P.retried
    monkeypatch.setattr(P, 'retried', lambda call: real(call, sleep=slept.append))
    store = P.Store.__new__(P.Store)
    store.name, store.s3 = 'bucket', FlakyS3()
    for n in range(3):
        store.put(f'manifest/CRYPTO/A{n}.json', json.dumps({'n': n}).encode(), 'application/json')
    assert store.get_json('manifest/CRYPTO/A1.json') == {'n': 1} and store.get_raw('manifest/CRYPTO/NONE.json') is None
    assert sorted(store.list('manifest/')) == [f'manifest/CRYPTO/A{n}.json' for n in range(3)], 'both pages, each asked again'
    assert len(list(store.everything())) == 3
    assert store.delete(['manifest/CRYPTO/A0.json']) == [] and sorted(store.list()) == ['manifest/CRYPTO/A1.json', 'manifest/CRYPTO/A2.json']
    calls = store.s3.calls
    for op in ('put', 'get', 'list', 'list2', 'delete'):
        assert calls.count(op) >= 2, f'{op} was not asked again'
    assert calls.count('missing') == 1, 'a missing object is None at once'
    assert slept and set(slept) == {P.RETRY_DELAYS[0]}


def test_no_request_reaches_the_bucket_outside_retried():
    """The class stays closed: a request added to the publisher later is asked again too, or this fails."""
    import ast
    tree = ast.parse((ROOT / 'apps' / 'asset-publisher' / 'publisher.py').read_text())
    parents = {child: node for node in ast.walk(tree) for child in ast.iter_child_nodes(node)}
    def bucket_call(node):
        f = node.func if isinstance(node, ast.Call) else None
        return isinstance(f, ast.Attribute) and isinstance(f.value, ast.Attribute) and f.value.attr == 's3' and f.attr != 'exceptions'
    def inside_retried(node):
        while node in parents:
            node = parents[node]
            if isinstance(node, ast.Call) and getattr(node.func, 'id', None) == 'retried':
                return True
        return False
    calls = [n for n in ast.walk(tree) if bucket_call(n)]
    assert len(calls) >= 5, 'the requests of the store were not found: the guard reads nothing'
    bare = [f'line {n.lineno}: s3.{n.func.attr}' for n in calls if not inside_retried(n)]
    assert not bare, f'asked without retried: {bare}'


# ---- the form of a file ------------------------------------------------------------------------------------------------

def stock_publisher():
    folder = ROOT / 'apps' / 'terminal-publisher'
    sys.path.insert(0, str(folder))
    try:
        spec = importlib.util.spec_from_file_location('stock_publisher', folder / 'publisher.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        sys.path.remove(str(folder))


def test_a_file_has_the_form_of_a_stock_file():
    """The same bytes rule (compact JSON, gzip 9 without a time), the same fields of a price file, a pack, an intraday file
    and a reference file as apps/terminal-publisher writes: a reader of one reads the other."""
    S = stock_publisher()
    units = {'price': 'USDT per X', 'volume': 'X'}
    day, bar = [('2026-01-02', 1.0, 2.0, 0.5, 1.5, 10.0)], [(1767312000, 1.0, 2.0, 0.5, 1.5, 10.0)]
    doc = {'a': [1.5, None, 'x'], 'b': {'c': 0.000004}}
    assert P.encode(doc) == S.encode(doc)
    assert P.columnar(day, P.COLUMNS) == S.columnar(day, P.COLUMNS)
    mine, theirs = P.price_doc('CRYPTO:X', 2026, day, units), S.price_doc('X', 2026, day)
    assert list(mine) == list(theirs) and mine['columns'] == theirs['columns'] and mine['dataset'] == theirs['dataset']
    assert list(mine['units']) == list(theirs['units'])
    mine, theirs = P.intraday_doc('CRYPTO:X', '5m', '2026-01', bar, units), S.intraday_doc('X', '5m', '2026-01', bar)
    assert list(mine) == list(theirs) and mine['columns'] == theirs['columns'] == S.INTRADAY_COLUMNS
    assert mine['units']['t'] == theirs['units']['t']
    assert {**S.price_pack_doc('X', day), 'units': 0, 'ticker': 0} == {**P.price_doc('X:X', None, day, units), 'dataset': 'price-pack', 'units': 0, 'ticker': 0}
    assert P.SCHEMA_VERSION == S.SCHEMA_VERSION
    # a content key: <family>/<folder>/<name>.<sha256>.json.gz, as the stock's with the asset's folder in the ticker's place
    assert P.content_key('price', 'CRYPTO:BTC', 2026, 'ab' * 32) == S.content_key('price', 'CRYPTO/BTC', 2026, 'ab' * 32)
    assert P.index_key('ref', 'assets', 'ab' * 32) == S.content_key('ref', None, 'assets', 'ab' * 32)
    assert P.ref_key('assets') == S.ref_key('assets')


def test_every_key_is_under_the_assets_prefix():
    """The stock files are under v1/: no key this job can name reaches them."""
    assert P.PREFIX == 'assets/v1' and P.Store.key('price/CRYPTO/BTC/2026.x.json.gz') == 'assets/v1/price/CRYPTO/BTC/2026.x.json.gz'
    for bad in ('', '/v1/state.json', '../v1/state.json', 'price/../../v1/state.json', 'price//x', './state.json'):
        with pytest.raises(ValueError):
            P.Store.key(bad)
    for bad in ('BTC', 'crypto:BTC', 'CRYPTO:btc', 'CRYPTO:BT/C', 'CRYPTO:FRAX.6953', 'CRYPTO:币安人生', 'CRYPTO:', 'C:BTC', 'CRYPTO:ABCDEFGHIJKLM', '../v1:X'):
        with pytest.raises(ValueError):
            P.folder(bad)
    assert P.folder('CRYPTO:CMC38590') == 'CRYPTO/CMC38590'


def test_the_parts_of_a_timeframe():
    """Blocks of calendar months, as many as keep a part at 10,000 candles or fewer; a part starts where the count of
    months since year 0 divides by its length."""
    assert {tf: P.part_months(s) for tf, s in P.TIMEFRAMES.items()} == {'5m': 1, '15m': 3, '30m': 6, '1h': 12, '4h': 48}
    for tf, s in P.TIMEFRAMES.items():
        m = P.part_months(s)
        assert 31 * DAY // s * m <= P.PART_BARS < 31 * DAY // s * P.PART_MONTHS[P.PART_MONTHS.index(m) + 1]
    assert [p[0] for p in P.parts_between(ts(2026, 11, 30, 23, 55), ts(2027, 1, 1), 1)] == ['2026-11', '2026-12', '2027-01']
    assert P.parts_between(ts(2026, 5, 17), ts(2026, 5, 17), 3) == [('2026-04', ts(2026, 4, 1), ts(2026, 7, 1))]
    assert [p[0] for p in P.parts_between(ts(2019, 12, 31), ts(2026, 12, 24), 48)] == ['2016-01', '2020-01', '2024-01']
    assert P.parts_between(ts(2026, 12, 24), ts(2026, 12, 24), 12) == [('2026-01', ts(2026, 1, 1), ts(2027, 1, 1))]
    assert [P.period_name(m) for m in (1, 3, 12, 48)] == ['month', '3mo', 'year', '48mo']


def test_the_code_rule_is_the_shared_one():
    rule = json.loads((ROOT / 'apps' / 'edge-bff' / 'catalog' / 'instrument_codes.json').read_text())
    assert P.CODE.pattern == rule['asset']


# ---- against a database ------------------------------------------------------------------------------------------------

T0 = ts(2026, 9, 1)             # the first candle of the made-up coins
NOW = dt.datetime(2026, 12, 24, 12, tzinfo=UTC)


class World:
    def __init__(self, db):
        self.db, self.store, self.sleeps, self.fetched = db, MemoryStore(), [], []
        self.logo = lambda url: (self.fetched.append(url), (b'<svg>' if url.endswith('.svg') else b'\x89PNG') + url.encode())[1]

    def asset(self, cmc, symbol, name=None, code=None, calendar='24/7 UTC', venue='BINANCE', status='active', tv='XTVC'):
        key = self.db.execute(
            "INSERT INTO asset_catalog (asset_id, asset_class, symbol, name, categories, calendar, tv_id, cmc_id, status, status_reason) "
            "VALUES (%s, 'CRYPTO', %s, %s, %s, %s, %s, %s, %s, %s) RETURNING asset_key",
            (code or f'CRYPTO:{symbol}', symbol, name or symbol.title(), ['memes'], calendar, tv + symbol, cmc, status,
             None if status == 'active' else 'DROPPED')).fetchone()[0]
        self.db.execute("INSERT INTO crypto_cmc_snapshot VALUES ('2026-12-24', %s, %s, %s, %s, NULL, '{}', 1, 1, 1, 'test')", (cmc, cmc, symbol, symbol))
        return key, self.pair(key, venue, symbol)

    def pair(self, key, venue, symbol, role='primary', used_from=None, used_to=None):
        return self.db.execute(
            "INSERT INTO asset_venue (asset_key, venue, venue_symbol, quote_currency, role, used_from, used_to, stitch_status) "
            "VALUES (%s, %s, %s, 'USDT', %s, to_timestamp(%s), to_timestamp(%s), %s) RETURNING venue_key",
            (key, venue, f'{venue}:{symbol}USDT', role, used_from, used_to, None if role == 'primary' else 'ok')).fetchone()[0]

    def candles(self, key, vkey, tf, start, n, price=100.0, logged=True):
        """n candles from `start`; each price is its own number, so a misplaced candle shows."""
        step = DAY if tf == '1D' else P.TIMEFRAMES[tf]
        self.db.execute(
            "INSERT INTO asset_price (bar_time, open, high, low, close, volume, asset_key, venue_key, timeframe) "
            "SELECT to_timestamp(%(s)s + i * %(step)s), %(p)s + i * 0.001, %(p)s + i * 0.001 + 1, %(p)s + i * 0.001 - 0.5, %(p)s + i * 0.001 + 0.25, "
            "i + 0.5, %(k)s, %(v)s, %(tf)s FROM generate_series(0, %(n)s - 1) i "
            "ON CONFLICT (asset_key, timeframe, bar_time) DO UPDATE SET open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low, "
            "close = EXCLUDED.close, volume = EXCLUDED.volume",
            {'s': start, 'step': step, 'p': price, 'k': key, 'v': vkey, 'tf': tf, 'n': n})
        if logged:
            self.db.execute(
                "INSERT INTO asset_load_log (run_id, mode, asset_key, venue_key, timeframe, cutoff, status, authenticated, bars_fetched, "
                "bars_written, first_bar, last_bar) VALUES ('t', 'daily', %s, %s, %s, now(), 'SUCCESS', false, %s, %s, to_timestamp(%s), to_timestamp(%s))",
                (key, vkey, tf, n, n, start, start + (n - 1) * step))

    def history(self, key, vkey, days=100, price=100.0):
        """Every timeframe from T0 for `days` days."""
        self.candles(key, vkey, '1D', T0, days, price)
        for tf, s in P.TIMEFRAMES.items():
            self.candles(key, vkey, tf, T0, days * DAY // s, price)

    def run(self, mode='daily', only=None, older=None, deep=None):
        self.store.puts.clear()
        p = P.Publisher(self.db, self.store, n=4, clock=lambda: getattr(self, 'now', NOW), sleep=self.sleeps.append, get=self.logo, older=older, deep=deep)
        if not getattr(self, 'real_cache', False):
            p.drop_cache = lambda: None                         # it waits for the scratch server's autovacuum: a test of its own
        return p.run(mode, only), p

    def manifest(self, code):
        return self.store.get_json(P.manifest_key(code))

    def doc(self, entry):
        return self.store.get_json(entry['key'][len(P.PREFIX) + 1:])


@pytest.fixture
def world():
    import psycopg
    conn = psycopg.connect(URL, autocommit=True)
    conn.execute('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
    for path in sorted((ROOT / 'database' / 'asset_migrations').glob('*.sql')):
        conn.execute(path.read_text())
    conn.execute("INSERT INTO asset_venue_tier (asset_class, venue, tier_rank, quotes, venue_name) VALUES "
                 "('CRYPTO', 'BINANCE', 1, '{USDT}', 'Binance'), ('CRYPTO', 'GATE', 2, '{USDT}', 'Gate')")
    yield World(conn)
    conn.close()


@needs_db
def test_the_first_publication_writes_every_file_and_the_database_agrees(world):
    key, vkey = world.asset(1, 'AAA', 'Alpha')
    world.history(key, vkey, days=100)                          # 2026-09-01 to 2026-12-09
    key2, vkey2 = world.asset(2, 'BBB')
    world.candles(key2, vkey2, '1D', ts(2025, 12, 30), 5)       # daily candles across a year's end, no intraday
    summary, _ = world.run('backfill')
    assert summary['todo'] == 2 and summary['why'] == {'all': 2}
    assert all(k.startswith('assets/v1/') for k in world.store.objects)
    m = world.manifest('CRYPTO:AAA')
    assert m['ticker'] == 'CRYPTO:AAA' and m['kind'] == 'asset' and m['schema_version'] == 1
    i = m['instrument']
    assert (i['name'], i['symbol'], i['venue'], i['venue_code'], i['pair'], i['quote'], i['calendar'], i['rank']) == \
        ('Alpha', 'AAA', 'Binance', 'BINANCE', 'AAAUSDT', 'USDT', '24/7 UTC', 1)
    assert i['pairs'] == [{'venue': 'BINANCE', 'name': 'Binance', 'symbol': 'BINANCE:AAAUSDT', 'quote': 'USDT', 'role': 'primary', 'from': None, 'to': None}]
    price = m['datasets']['price']
    assert list(price['files']) == ['2026'] and price['data_through'] == '2026-12-09' and price['first_year'] == 2026
    year = world.doc(price['files']['2026'])
    assert year['columns'] == ['d', 'o', 'h', 'l', 'c', 'v'] and year['d'][0] == '2026-09-01' and len(year['d']) == 100
    assert (year['o'][3], year['h'][3], year['l'][3], year['c'][3], year['v'][3]) == (100.003, 101.003, 99.503, 100.253, 3.5)
    assert world.doc(m['packs']['price'])['dataset'] == 'price-pack' and m['packs']['price']['rows'] == 100
    # 5m: a part a month; the chart opens with November and December, the older months wait for step T4
    s = m['intraday']['5m']
    assert (s['period'], s['months'], s['current'], s['bars_per_year'], s['timezone'], s['utc_offset_seconds']) == ('month', 1, '2026-12', 105120, 'UTC', 0)
    assert s['files']['archive']['part'] == '2026-11' and s['files']['archive']['rows'] == 30 * 288 and s['older'] == []
    assert s['files']['current']['rows'] == 9 * 288 and s['rows'] == 39 * 288 and s['first'] == '2026-11-01T00:00:00+00:00'
    assert s['history'] == {'first': '2026-09-01T00:00:00+00:00', 'published_from': '2026-11-01T00:00:00+00:00', 'parts': 2, 'rows': 39 * 288}
    current = world.doc(s['files']['current'])
    assert current['t'][0] == ts(2026, 12, 1) and current['part'] == '2026-12' and current['timeframe'] == '5m'
    # 1h: a part a year, one part here; 30m: half years, both published, the older one listed
    assert list(m['intraday']['1h']['files']) == ['current'] and m['intraday']['1h']['rows'] == 2400
    assert [e['part'] for e in m['intraday']['30m']['older']] == [] and list(m['intraday']['30m']['files']) == ['current']
    assert m['intraday']['4h']['current'] == '2024-01'
    # the second coin: two years of daily files, no intraday
    m2 = world.manifest('CRYPTO:BBB')
    assert list(m2['datasets']['price']['files']) == ['2025', '2026'] and 'intraday' not in m2
    assert m2['datasets']['price']['files']['2025']['rows'] == 2 and m2['datasets']['price']['first_year'] == 2025
    ref = world.store.get_json('ref/assets.json.gz')
    assert ref['columns'] == P.ASSET_COLUMNS and ref['ticker'] == ['CRYPTO:AAA', 'CRYPTO:BBB'] and ref['venue'] == ['Binance', 'Binance']
    assert ref['type'] == ['crypto', 'crypto'] and ref['first'] == ['2026-09-01', '2025-12-30'] and ref['timeframes'][1] == []
    state = world.store.get_json('state.json')
    assert state['price_through'] == '2026-12-09' and state['assets'] == 2 and state['finished_at'] == NOW.isoformat()
    assert state['seen_load'] == world.db.execute('SELECT max(load_id) FROM asset_load_log').fetchone()[0]
    entry = state['refs']['assets']
    assert entry['rows'] == 2 and world.store.get_raw(entry['key'][len('assets/v1/'):]) == world.store.get_raw('ref/assets.json.gz')
    assert hashlib.sha256(world.store.get_raw('ref/assets.json.gz')).hexdigest() == entry['sha256']
    assert P.verify(world.db, world.store) == []


@needs_db
def test_a_day_later_only_what_changed_is_written(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=100)
    world.run('backfill')
    before = world.manifest('CRYPTO:AAA')
    assert world.run()[0] == {'nothing_new': True} and world.store.puts == []
    # the next day: 288 more 5m candles and one daily candle (the cron reads a day back, so its range overlaps)
    world.candles(key, vkey, '5m', T0 + 99 * DAY, 2 * 288)
    world.candles(key, vkey, '1D', T0 + 99 * DAY, 2)
    summary, p = world.run()
    assert summary['why'] == {'candles': 1} and summary['parts_read_whole_after_a_count'] == 0
    after = world.manifest('CRYPTO:AAA')
    assert after['intraday']['5m']['files']['archive'] == before['intraday']['5m']['files']['archive']        # November: untouched
    assert after['intraday']['5m']['files']['current']['rows'] == 10 * 288
    assert after['intraday']['1h'] == before['intraday']['1h'] and after['datasets']['price']['data_through'] == '2026-12-10'
    # the 5m part came from its published file and two days of the database, the daily candles whole: nothing else was read
    assert p.read_rows == 2 * 288 + 101
    written = sorted(k.split('/')[0] for k in world.store.puts)
    assert written == ['intraday', 'manifest', 'pack', 'price', 'ref', 'ref', 'state.json']
    assert world.sleeps == [P.DELETE_AFTER_SECONDS] and len(world.store.deleted) == 4          # the files the new ones replaced
    assert all(world.store.get_raw(k) is None for k in world.store.deleted)
    assert P.verify(world.db, world.store) == []


@needs_db
def test_a_new_month_moves_the_parts_and_a_corrected_candle_rewrites_its_part(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=100)                          # to 2026-12-09
    world.run('backfill', older='5m,30m,1h,4h')                 # 5m with its older parts, as step T4 will set
    m = world.manifest('CRYPTO:AAA')
    assert [e['part'] for e in m['intraday']['5m']['older']] == ['2026-09', '2026-10']
    october = m['intraday']['5m']['older'][1]
    world.candles(key, vkey, '5m', T0 + 100 * DAY, 30 * 288)    # into January 2027
    world.run(older='5m,30m,1h,4h')
    s = world.manifest('CRYPTO:AAA')['intraday']['5m']
    assert (s['current'], s['files']['archive']['part'], [e['part'] for e in s['older']]) == ('2027-01', '2026-12', ['2026-09', '2026-10', '2026-11'])
    assert s['older'][1] == october and s['files']['archive']['rows'] == 31 * 288
    # a candle of October corrected by a loader (logged): October is written again, the other months are not
    world.candles(key, vkey, '5m', ts(2026, 10, 10), 1, price=555.0)
    _, p = world.run(older='5m,30m,1h,4h')
    s2 = world.manifest('CRYPTO:AAA')['intraday']['5m']
    assert s2['older'][0] == s['older'][0] and s2['older'][1]['sha256'] != october['sha256']
    doc = world.doc(s2['older'][1])
    assert doc['o'][doc['t'].index(ts(2026, 10, 10))] == 555.0
    assert P.verify(world.db, world.store) == []
    # a part that is in the database but not in the manifest is a difference
    m2 = world.manifest('CRYPTO:AAA')
    m2['intraday']['5m']['older'] = m2['intraday']['5m']['older'][1:]
    kept = world.store.objects['assets/v1/manifest/CRYPTO/AAA.json']
    world.store.put('manifest/CRYPTO/AAA.json', json.dumps(m2).encode(), 'application/json')
    assert P.verify(world.db, world.store) == ['CRYPTO:AAA 5m 2026-09: candles in the database, no file']
    world.store.objects['assets/v1/manifest/CRYPTO/AAA.json'] = kept
    # without the older parts (the default) the months before the archive are no longer named, and their files go
    world.run('backfill')
    s3 = world.manifest('CRYPTO:AAA')['intraday']['5m']
    assert s3['older'] == [] and world.store.get_raw(s2['older'][1]['key'][len('assets/v1/'):]) is None
    assert P.verify(world.db, world.store) == []


@needs_db
def test_a_change_nobody_logged_is_found_by_the_count(world):
    """A candle that left the current part without a log row: the next change of the part counts the database, finds one
    candle fewer than the merge gave, and reads the whole part."""
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=100)
    world.run('backfill')
    world.db.execute("DELETE FROM asset_price WHERE asset_key = %s AND timeframe = '5m' AND bar_time = to_timestamp(%s)", (key, ts(2026, 12, 2)))
    world.candles(key, vkey, '5m', T0 + 100 * DAY, 288)
    summary, _ = world.run()
    assert summary['parts_read_whole_after_a_count'] == 1
    doc = world.doc(world.manifest('CRYPTO:AAA')['intraday']['5m']['files']['current'])
    assert ts(2026, 12, 2) not in doc['t'] and len(doc['t']) == 10 * 288 - 1
    assert P.verify(world.db, world.store) == []


@needs_db
def test_verify_names_what_differs(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=40)
    world.run('backfill')
    assert P.verify(world.db, world.store) == []
    world.db.execute("UPDATE asset_price SET close = close + 0.125 WHERE asset_key = %s AND timeframe = '1h' AND bar_time = to_timestamp(%s)", (key, T0 + 7200))
    world.db.execute("DELETE FROM asset_price WHERE asset_key = %s AND timeframe = '1D' AND bar_time = to_timestamp(%s)", (key, T0 + 3 * DAY))
    entry = world.manifest('CRYPTO:AAA')['intraday']['4h']['files']['current']
    world.store.objects[entry['key']] = (b'other bytes', 'application/gzip', world.store.at)
    problems = P.verify(world.db, world.store)
    assert sorted(p.rsplit(': ', 1)[1][:40] for p in problems) == [
        '40 candles published, 39 in the database', '40 candles published, 39 in the database', '960 candles published, 960 in the databa',
        'the bytes are not the ones its manifest ']
    assert [p for p in problems if 'CRYPTO:AAA 1h 2026-01' in p and 'row 2' in p]


@needs_db
def test_an_asset_that_moved_left_or_changed_its_name(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=40)
    key2, vkey2 = world.asset(2, 'BBB')
    world.history(key2, vkey2, days=40)
    world.run('backfill')
    files_of_b = P.named_keys(world.manifest('CRYPTO:BBB'))
    # AAA moves to another exchange from day 20 (its candles from there are the new pair's), BBB leaves, and nothing is logged
    world.db.execute("UPDATE asset_venue SET role = 'former', used_to = to_timestamp(%s), stitch_status = 'ok' WHERE venue_key = %s", (T0 + 20 * DAY, vkey))
    gate = world.pair(key, 'GATE', 'AAA', used_from=T0 + 20 * DAY)
    world.db.execute("UPDATE asset_price SET close = close + 0.125, venue_key = %s WHERE asset_key = %s AND bar_time >= to_timestamp(%s)", (gate, key, T0 + 20 * DAY))
    world.db.execute("UPDATE asset_catalog SET status = 'skipped', status_reason = 'DROPPED' WHERE asset_key = %s", (key2,))
    summary, _ = world.run()
    assert summary['why'] == {'pairs': 1} and summary['gone'] == 1
    m = world.manifest('CRYPTO:AAA')
    assert (m['instrument']['venue'], m['instrument']['pair']) == ('Gate', 'AAAUSDT')
    assert [(p['name'], p['role'], p['to'], p['from']) for p in m['instrument']['pairs']] == [
        ('Binance', 'former', '2026-09-21T00:00:00+00:00', None), ('Gate', 'primary', None, '2026-09-21T00:00:00+00:00')]
    assert world.manifest('CRYPTO:BBB') is None and all(world.store.get_raw(k) is None for k in files_of_b)
    assert world.store.get_json('ref/assets.json.gz')['ticker'] == ['CRYPTO:AAA']
    assert P.verify(world.db, world.store) == []
    # a new name alone rewrites the manifest and the list, no data file
    world.db.execute("UPDATE asset_catalog SET name = 'Alpha Two' WHERE asset_key = %s", (key,))
    summary, p = world.run()
    assert summary['why'] == {'name': 1} and p.read_rows == 0 and sorted(k.split('/')[0] for k in world.store.puts) == ['manifest', 'ref', 'ref', 'state.json']
    assert world.store.get_json('ref/assets.json.gz')['name'] == ['Alpha Two']


@needs_db
def test_an_asset_outside_the_rules_is_left_out_and_named(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=5)
    world.db.execute('ALTER TABLE asset_catalog DROP CONSTRAINT asset_catalog_asset_id_code')      # a database before migration 006
    odd, odd_pair = world.asset(2, 'FRAX', code='CRYPTO:FRAX.6953')
    world.history(odd, odd_pair, days=5)
    hours, hours_pair = world.asset(3, 'HHH', calendar='NYSE')
    world.history(hours, hours_pair, days=5)
    summary, _ = world.run('backfill')
    assert summary['todo'] == 1
    state = world.store.get_json('state.json')
    assert state['left_out'] == {'CRYPTO:FRAX.6953': 'code', 'CRYPTO:HHH': 'calendar'} and state['assets'] == 1
    assert sorted(k for k in world.store.list('manifest/')) == ['manifest/CRYPTO/AAA.json']


@needs_db
def test_migration_006_gives_every_asset_a_code_of_the_rule(world):
    world.db.execute('ALTER TABLE asset_catalog DROP CONSTRAINT asset_catalog_asset_id_code')
    world.asset(38590, '币安人生', code='CRYPTO:币安人生')
    world.asset(6953, 'FRAX', code='CRYPTO:FRAX.6953')
    world.asset(1, 'BTC')
    sql = (ROOT / 'database' / 'asset_migrations' / '20261224_006_asset_code_and_venue_name.sql').read_text()
    world.db.execute(sql[sql.index('UPDATE asset_catalog'):sql.index('-- 2.')])
    assert world.db.execute('SELECT asset_id, symbol FROM asset_catalog ORDER BY cmc_id').fetchall() == [
        ('CRYPTO:BTC', 'BTC'), ('CRYPTO:CMC6953', 'FRAX'), ('CRYPTO:CMC38590', '币安人生')]
    import psycopg
    with pytest.raises(psycopg.errors.CheckViolation):
        world.asset(9, 'X Y', code='CRYPTO:X Y')
    assert json.loads((ROOT / 'apps' / 'edge-bff' / 'catalog' / 'instrument_codes.json').read_text())['asset'] in sql


@needs_db
def test_nothing_is_published_while_a_loader_runs(world):
    import psycopg
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=5)
    with psycopg.connect(URL, autocommit=True) as loader:
        assert loader.execute("SELECT pg_try_advisory_lock(hashtext('asset-price-loader'))").fetchone()[0]   # loader.py main
        assert world.run()[0] == {'skipped': 'a loader runs'} and world.store.objects == {}
    assert world.run()[0]['todo'] == 1                          # a first run without a state publishes everything
    with psycopg.connect(URL, autocommit=True) as other:
        assert other.execute("SELECT pg_try_advisory_lock(hashtext('asset-publisher'))").fetchone()[0]
        assert world.run()[0] == {'skipped': 'another publication runs'}


@needs_db
def test_a_trial_with_a_few_assets_changes_nothing_else(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=5)
    key2, vkey2 = world.asset(2, 'BBB')
    world.history(key2, vkey2, days=5)
    summary, _ = world.run('backfill', only={'CRYPTO:BBB'})
    assert summary['todo'] == 1 and world.manifest('CRYPTO:AAA') is None
    state = world.store.get_json('state.json')
    assert state['seen_load'] is None and state['assets'] == 1 and world.store.get_json('ref/assets.json.gz')['ticker'] == ['CRYPTO:BBB']
    assert world.run()[0]['why'] == {'all': 2}                  # the first whole run still publishes everything
    assert P.verify(world.db, world.store) == []


@needs_db
def test_the_manifest_says_the_market_and_the_benchmark_of_the_class(world):
    """EXEC-CRYPTO-PAGES T2 (D7; the user 2026-12-25: a coin's Relative performance is against BTCUSDT): a page reads the
    market's name and clock and the asset to compare with from the manifest; they are rows of asset_class and the
    calendar's facts, so a change of either is a change of data."""
    for n, c in ((1, 'BTC'), (2, 'PEPE')):
        key, vkey = world.asset(n, c)
        world.history(key, vkey, days=3)
    world.run('backfill')
    pepe, btc = world.manifest('CRYPTO:PEPE')['instrument'], world.manifest('CRYPTO:BTC')['instrument']
    assert pepe['market'] == {'name': 'Crypto', 'timezone': 'UTC', 'utc_offset_seconds': 0, 'days_per_year': 365, 'days_per_week': 7}
    assert pepe['benchmark'] == {'ticker': 'CRYPTO:BTC', 'symbol': 'BTC', 'name': btc['name'], 'pair': btc['pair']}
    assert btc['benchmark'] is None and btc['market'] == pepe['market']          # the benchmark is compared with nothing
    assert world.store.get_json('ref/assets.json.gz')['market'] == ['Crypto', 'Crypto']
    # another benchmark is a row changed: the manifests say so, and no candle file is written again
    world.db.execute("UPDATE asset_class SET benchmark_asset_id = 'CRYPTO:PEPE'")
    summary, _ = world.run()
    assert summary['why'] == {'name': 2} and not [k for k in world.store.puts if k.startswith(('price/', 'intraday/'))]
    assert world.manifest('CRYPTO:BTC')['instrument']['benchmark']['ticker'] == 'CRYPTO:PEPE'
    assert world.manifest('CRYPTO:PEPE')['instrument']['benchmark'] is None
    # a benchmark that is not published, or none: no asset is compared with anything, and nothing fails
    for value in ("'CRYPTO:NOPE'", 'NULL'):
        world.db.execute(f'UPDATE asset_class SET benchmark_asset_id = {value}')
        world.run()
        assert [world.manifest(c)['instrument']['benchmark'] for c in ('CRYPTO:BTC', 'CRYPTO:PEPE')] == [None, None]
    assert P.verify(world.db, world.store) == []


@needs_db
def test_the_pair_and_its_decimals_are_the_exchanges_and_the_sources(world):
    """UD714 (ERRORS M1165, M1166): the pair is written without its exchange, the decimals are the catalog's; a change of them
    rewrites the manifests alone; a pair without them says null."""
    for n, (symbol, places) in enumerate((('BTC', 2), ('PEPE', 8), ('NEW', None)), 1):
        key, vkey = world.asset(n, symbol)
        world.candles(key, vkey, '1D', T0, 3)
        world.db.execute('UPDATE asset_venue SET price_decimals = %s WHERE venue_key = %s', (places, vkey))
    old = world.pair(1, 'GATE', 'BTC', role='former', used_from=T0 - 9 * DAY, used_to=T0)
    world.db.execute('UPDATE asset_venue SET price_decimals = 5 WHERE venue_key = %s', (old,))          # not the pair in use
    world.run('backfill')
    got = {s: world.manifest(f'CRYPTO:{s}')['instrument'] for s in ('BTC', 'PEPE', 'NEW')}
    assert {s: (i['pair'], i['price_decimals']) for s, i in got.items()} == {'BTC': ('BTCUSDT', 2), 'PEPE': ('PEPEUSDT', 8), 'NEW': ('NEWUSDT', None)}
    assert got['PEPE']['benchmark']['pair'] == 'BTCUSDT' and [p['symbol'] for p in got['PEPE']['pairs']] == ['BINANCE:PEPEUSDT']
    ref = json.loads(gzip.decompress(world.store.get_raw(P.ref_key('assets'))))
    assert dict(zip(ref['ticker'], zip(ref['pair'], ref['price_decimals']))) == {'CRYPTO:BTC': ('BTCUSDT', 2), 'CRYPTO:PEPE': ('PEPEUSDT', 8), 'CRYPTO:NEW': ('NEWUSDT', None)}
    world.db.execute("UPDATE asset_venue SET price_decimals = 9 WHERE venue_symbol = 'BINANCE:PEPEUSDT'")
    summary, _ = world.run('daily')
    assert summary['why'] == {'name': 1} and world.manifest('CRYPTO:PEPE')['instrument']['price_decimals'] == 9
    assert not [k for k in world.store.puts if '/price/' in k or '/intraday/' in k]


def test_logos(world):
    world.asset(8104, '1INCH')
    world.asset(1, 'BTC')
    key, _ = world.asset(3, 'CCC')
    world.db.execute("UPDATE asset_catalog SET tv_id = NULL WHERE asset_key = %s", (key,))
    _, p = world.run('logos')
    index = world.store.get_json('ref/logos.json.gz')
    assert index['ticker'] == ['CRYPTO:1INCH', 'CRYPTO:BTC', 'CRYPTO:CCC'] and index['source'] == ['tradingview', 'coinmarketcap', 'coinmarketcap']
    assert index['file'] == ['CRYPTO/1INCH.svg', 'CRYPTO/BTC.png', 'CRYPTO/CCC.png'] and index['generated_at'] == NOW.isoformat()
    # logo_first.json, the user's choice: TradingView's is asked first for 1INCH and CoinMarketCap's never
    assert 'https://s3-symbol-logo.tradingview.com/crypto/XTVC1INCH--big.svg' in world.fetched and not [u for u in world.fetched if '/8104.png' in u]
    assert 'https://s2.coinmarketcap.com/static/img/coins/128x128/1.png' in world.fetched
    assert world.store.get_raw('logo/CRYPTO/BTC.png').startswith(b'\x89PNG')
    assert hashlib.sha256(world.store.get_raw('logo/CRYPTO/BTC.png')).hexdigest() == index['sha256'][1]
    # the same images again: none is uploaded; a source that fails keeps the logo the asset had
    world.logo = lambda url: (_ for _ in ()).throw(OSError('down')) if '/1.png' in url or 'XTVCBTC' in url else b'<svg>2' + url.encode() if url.endswith('.svg') else b'\x89PNG' + url.encode()
    world.run('logos')
    again = world.store.get_json('ref/logos.json.gz')
    assert [k for k in world.store.puts if k.startswith('logo/')] == ['logo/CRYPTO/1INCH.svg']        # its bytes changed
    assert again['ticker'] == index['ticker'] and again['sha256'][1:] == index['sha256'][1:] and again['source'][1] == 'coinmarketcap'


@needs_db
def test_the_logo_index_covers_the_list_whatever_the_order_of_the_runs(world):
    """2026-12-25: a trial of 3 coins wrote the index, and the first whole publication, finding an index, asked for no
    logo of the other 483. The index is judged by what it answers, not by being there."""
    keys = {c: world.asset(n, c) for n, c in ((1, 'AAA'), (2, 'BBB'), (3, 'CCC'), (4, 'DDD'))}
    for key, vkey in keys.values():
        world.history(key, vkey, days=3)

    def logo(url):
        world.fetched.append(url)
        if '/4.png' in url or 'XTVCDDD' in url:                 # DDD has no logo at any source
            raise OSError('none')
        return (b'<svg>' if url.endswith('.svg') else b'\x89PNG') + url.encode()
    world.logo = logo
    world.run('backfill', only={'CRYPTO:AAA'})                  # the trial
    assert world.store.get_json('ref/logos.json.gz')['ticker'] == ['CRYPTO:AAA']
    world.fetched.clear()
    world.run('backfill')                                       # the first whole publication
    index = world.store.get_json('ref/logos.json.gz')
    assert index['ticker'] == ['CRYPTO:AAA', 'CRYPTO:BBB', 'CRYPTO:CCC'] and index['without'] == ['CRYPTO:DDD']
    assert not [u for u in world.fetched if '/1.png' in u]      # AAA has its answer: not asked again
    # the next runs ask for nothing: every listed asset has an answer, "none found" included
    world.fetched.clear()
    assert world.run()[0] == {'nothing_new': True} and world.fetched == []
    # a run for a few assets keeps the rows of the others, and an asset that left the list leaves the index
    world.run('logos', only={'CRYPTO:BBB'})
    assert world.store.get_json('ref/logos.json.gz')['ticker'] == ['CRYPTO:AAA', 'CRYPTO:BBB', 'CRYPTO:CCC']
    world.db.execute("UPDATE asset_catalog SET status = 'skipped', status_reason = 'test' WHERE asset_key = %s", (keys['CCC'][0],))
    world.run('logos', only={'CRYPTO:BBB'})
    after = world.store.get_json('ref/logos.json.gz')
    assert after['ticker'] == ['CRYPTO:AAA', 'CRYPTO:BBB'] and after['without'] == ['CRYPTO:DDD'] and after['generated_at'] == index['generated_at']
    # an asset listed later gets its logo in the next run, without waiting for the index to grow old
    key, vkey = world.asset(5, 'EEE')
    world.history(key, vkey, days=3)
    world.fetched.clear()
    world.run()
    assert 'CRYPTO:EEE' in world.store.get_json('ref/logos.json.gz')['ticker'] and all('/5.png' in u or 'XTVCEEE' in u for u in world.fetched)
    # older than LOGO_MAX_AGE_DAYS: every asset is asked again, the one without a logo too
    world.now = NOW + dt.timedelta(days=P.LOGO_MAX_AGE_DAYS + 1)
    world.fetched.clear()
    world.run()
    assert [u for u in world.fetched if '/4.png' in u] and [u for u in world.fetched if '/1.png' in u]


@needs_db
def test_cleanup_deletes_only_what_nothing_names(world):
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=5)
    world.run('backfill')
    world.run('logos')
    world.store.put('price/CRYPTO/AAA/2020.' + 'ab' * 32 + '.json.gz', b'left by a stopped run', 'application/gzip')
    named = set(world.store.list())
    assert P.cleanup(world.store, now=world.store.at + dt.timedelta(minutes=30)) == []      # younger than the grace
    gone = P.cleanup(world.store, now=world.store.at + dt.timedelta(hours=2))
    assert gone == ['price/CRYPTO/AAA/2020.' + 'ab' * 32 + '.json.gz'] and set(world.store.list()) == named - set(gone)
    assert P.verify(world.db, world.store) == []


@needs_db
def test_a_month_without_candles_is_remembered_and_a_weekly_log_row_starts_nothing(world):
    """An exchange that was silent for a whole part: the part is listed as empty and not asked for again each day. The
    1W and 1M candles the loader derives are not published, so their log rows change nothing."""
    key, vkey = world.asset(1, 'AAA')
    world.candles(key, vkey, '1D', T0, 100)
    world.candles(key, vkey, '5m', T0, 20 * 288)                # September
    world.candles(key, vkey, '5m', ts(2026, 12, 1), 5 * 288)    # December: October and November have no candle
    world.run('backfill')
    s = world.manifest('CRYPTO:AAA')['intraday']['5m']
    assert list(s['files']) == ['current'] and s['empty'] == ['2026-11'] and s['rows'] == 5 * 288
    world.db.execute("INSERT INTO asset_load_log (run_id, mode, asset_key, venue_key, timeframe, cutoff, status, authenticated, first_bar, last_bar) "
                     "VALUES ('t', 'derive', %s, %s, '1W', now(), 'SUCCESS', false, now(), now())", (key, vkey))
    assert world.run()[0] == {'nothing_new': True}
    world.candles(key, vkey, '5m', ts(2026, 12, 6), 288)
    _, p = world.run()
    assert p.read_rows == 288 and world.manifest('CRYPTO:AAA')['intraday']['5m']['empty'] == ['2026-11']
    assert P.verify(world.db, world.store) == []


@needs_db
def test_the_hourly_run_tells_missing_prices_when_it_finds_nothing_to_publish(world, monkeypatch):
    """UD964, through main: the day the price cron does not run is a day this job has nothing new, so the word may not depend on a publication"""
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=100)                          # the newest daily candle: 2026-12-09
    told, at = Told(), {}
    publisher, watch = P.Publisher, P.Watch
    monkeypatch.setattr(P, 'Store', lambda: world.store)
    monkeypatch.setattr(P, 'Publisher', lambda conn, store: publisher(conn, store, n=4, clock=lambda: NOW, sleep=world.sleeps.append, get=world.logo))
    monkeypatch.setattr(P, 'Watch', lambda store: watch(store, tell=told, clock=lambda: at['now']))
    monkeypatch.setenv('DATABASE_URL', URL)
    monkeypatch.delenv('ASSET_PUBLISH_ONLY', raising=False)
    for hour in range(28):                                      # every hour, 10 December 00:35 to 11 December 03:35 UTC
        at['now'] = ts(2026, 12, 10) + 2100 + hour * 3600
        assert P.main(['publisher.py', 'daily']) == 0
    assert told.sent == [('prices_late', {'day': '2026-12-10', 'there': 0, 'of': 1})]
    world.candles(key, vkey, '1D', T0 + 100 * DAY, 1)           # the cron ran after all
    at['now'] += 3600
    assert P.main(['publisher.py', 'daily']) == 0 and told.sent[1:] == [('prices_back', {'day': '2026-12-10', 'there': 1, 'of': 1})]


@needs_db
def test_a_run_that_published_drops_the_databases_cache_before_it_waits(world, monkeypatch, capsys):
    """UD975: asked as the publisher's own role, again while something else runs there, and a refusal for good ends no run. Needs a server of its own: any session's advisory lock is a refusal"""
    import psycopg
    monkeypatch.setattr(P, 'CACHE_TRIES', 3)
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=100)
    world.real_cache = True
    for table in ('asset_price', 'asset_load_log'):             # autovacuum may not start beside the test
        for (name,) in world.db.execute("SELECT relid::regclass::text FROM pg_partition_tree(%s::regclass) WHERE isleaf", (table,)).fetchall() or [(table,)]:
            world.db.execute(f'ALTER TABLE {name} SET (autovacuum_enabled = false)')
    lines = lambda: [json.loads(l) for l in capsys.readouterr().out.splitlines() if '"cache' in l]      # noqa: E731
    world.db.execute('SET ROLE asset_reader')                   # reads, and nothing else but this one function
    with psycopg.connect(URL, autocommit=True) as job:          # a job at work: refused each time, the publication stands
        job.execute('SELECT pg_advisory_lock(7)')
        world.run('backfill')
    said = lines()
    assert len(said) == 1 and (said[0]['tries'], said[0]['evicted'], said[0]['reason']) == (3, False, 'job') and world.sleeps == [P.CACHE_AGAIN_S] * 2 and world.manifest('CRYPTO:AAA')
    world.sleeps.clear()
    world.db.execute('RESET ROLE')
    world.candles(key, vkey, '5m', T0 + 100 * DAY, 288)
    world.db.execute('SET ROLE asset_reader')
    world.db.execute('SET default_transaction_read_only = on')  # as its login is set
    world.run()
    world.db.execute('SET default_transaction_read_only = off')
    said = lines()
    assert len(said) == 1 and said[0]['evicted'] is True and world.sleeps[-1] == P.DELETE_AFTER_SECONDS      # dropped first, then the wait for the replaced files
    world.run()
    assert lines() == []                                        # nothing published, nothing read: nothing to drop
    world.db.execute('RESET ROLE')
    world.db.execute('REVOKE EXECUTE ON FUNCTION public.evict_file_cache() FROM asset_reader')
    world.candles(key, vkey, '5m', T0 + 101 * DAY, 288)
    world.db.execute('SET ROLE asset_reader')
    assert world.run()[0]['why'] == {'candles': 1} and lines()[0]['error'] == 'InsufficientPrivilege'
    world.db.execute('RESET ROLE')


@needs_db
def test_a_correction_of_an_old_span_leaves_the_parts_after_it_alone(world):
    """UD966: what is read is the span that was written, not everything since"""
    key, vkey = world.asset(1, 'AAA')
    world.history(key, vkey, days=100)                          # to 2026-12-09
    world.run('backfill', older='5m')
    before = world.manifest('CRYPTO:AAA')['intraday']['5m']
    world.candles(key, vkey, '5m', ts(2026, 10, 10), 3, price=555.0)
    world.candles(key, vkey, '5m', ts(2026, 12, 9), 1, price=777.0)
    _, p = world.run(older='5m')
    after = world.manifest('CRYPTO:AAA')['intraday']['5m']
    assert p.read_rows == 22 * 288 + 288                        # October from the 10th on, December from the 9th on, and no November
    assert after['files']['archive'] == before['files']['archive'] and after['older'][0] == before['older'][0] and after['older'][1] != before['older'][1]
    assert P.verify(world.db, world.store) == []


def test_neighbours_shows_what_changed_beside_the_assets_folder():
    """The stock files share the bucket (UD705): the digest of v1/ before and after a publication is the evidence that
    nothing of theirs was touched."""
    store = MemoryStore()
    store.objects['v1/state.json'] = (b'{}', 'application/json', store.at)
    store.objects['v1/price/BBCA/2026.x.json.gz'] = (b'stock', 'application/gzip', store.at)
    before = P.neighbours(store)
    assert list(before) == ['v1'] and before['v1']['objects'] == 2 and before['v1']['bytes'] == 7
    store.put('price/CRYPTO/BTC/2026.x.json.gz', b'coin', 'application/gzip')
    after = P.neighbours(store)
    assert after['v1'] == before['v1'] and after['assets']['objects'] == 1
    store.objects['v1/price/BBCA/2026.x.json.gz'] = (b'other', 'application/gzip', store.at)
    assert P.neighbours(store)['v1']['digest'] != before['v1']['digest']


def test_the_modes_of_a_run(monkeypatch):
    seen = []
    monkeypatch.setattr(P, 'Store', lambda: MemoryStore())
    monkeypatch.setattr(P, 'neighbours', lambda store: seen.append('neighbours'))
    monkeypatch.setattr(P, 'cleanup', lambda store: seen.append('cleanup'))
    assert P.main(['publisher.py', 'neighbours,cleanup,neighbours']) == 0 and seen == ['neighbours', 'cleanup', 'neighbours']
    with pytest.raises(SystemExit):
        P.main(['publisher.py', 'neighbours,delete'])


# ---- UD706 (the user 2026-12-25: "Setuju semua usulan", proposal 5): the hourly run tells when it is in trouble ------------------------
class Told:
    def __init__(self, works=True):
        self.sent, self.works = [], works

    def __call__(self, event, details, now=None):
        self.sent.append((event, details))
        return self.works


def watch_at(store, told, hour):
    """a Watch whose clock reads `hour` hours after 2026-12-26 01:35 UTC (08:35 WIB)"""
    return P.Watch(store, tell=told, clock=lambda: dt.datetime(2026, 12, 26, 1, 35, tzinfo=UTC).timestamp() + hour * 3600)


def test_a_good_run_tells_nothing_and_writes_when_it_ended():
    store, told = MemoryStore(), Told()
    for hour in (0, 1, 2):
        w = watch_at(store, told, hour)
        w.started()
        w.ended()
    assert told.sent == [] and store.get_json(P.RUN_KEY) == {'ended': dt.datetime(2026, 12, 26, 3, 35, tzinfo=UTC).timestamp()}
    assert store.get_json(P.ALERT_KEY) is None


def test_a_failure_is_told_once_then_again_after_six_hours_and_its_end_is_told():
    store, told = MemoryStore(), Told()
    watch_at(store, told, 0).ended()
    for hour in (1, 2, 3, 6):                              # four runs in a row fail (3 h after the last good one, `late` stays quiet: told already)
        w = watch_at(store, told, hour)
        w.started()
        w.failed(ConnectionError('secret text never sent'))
    assert told.sent == [('failed', {'since': '2026-12-26 09:35', 'error': 'ConnectionError', 'runs': 1})]
    w = watch_at(store, told, 7)                           # six hours after it was told
    w.started()
    w.failed(KeyError('x'))
    assert told.sent[1:] == [('failed', {'since': '2026-12-26 09:35', 'error': 'KeyError', 'runs': 5})]
    w = watch_at(store, told, 8)
    w.started()
    w.ended()
    assert told.sent[2:] == [('recovered', {'since': '2026-12-26 09:35', 'after': 'failed'})]
    assert store.get_json(P.ALERT_KEY) is None
    watch_at(store, told, 9).ended()
    assert len(told.sent) == 3                             # nothing more once it runs


def test_no_run_for_three_hours_is_told_late_once_and_its_end_is_told():
    store, told = MemoryStore(), Told()
    watch_at(store, told, 0).ended()
    w = watch_at(store, told, 2.9)
    w.started()                                            # under three hours: on time
    assert told.sent == []
    for hour in (4, 5):                                    # two runs that start and are left out (a loader runs): they do not end
        watch_at(store, told, hour).started()
    assert told.sent == [('late', {'since': '2026-12-26 08:35', 'hours': 4})]
    w = watch_at(store, told, 6)
    w.started()
    w.ended()
    assert told.sent[1:] == [('recovered', {'since': '2026-12-26 08:35', 'after': 'late'})] and store.get_json(P.ALERT_KEY) is None
    # a first run ever has no earlier run to be late against
    fresh, quiet = MemoryStore(), Told()
    watch_at(fresh, quiet, 0).started()
    assert quiet.sent == []


def test_yesterdays_prices_that_have_not_come_by_nine_are_told_once_a_day_and_their_arrival_once():
    """UD964: asset-price-cron reports only when it ends, so its silence is told from here"""
    store, told = MemoryStore(), Told()
    day = lambda hour, days: watch_at(store, told, hour).prices(days)       # hour 0: 26 December 01:35 UTC
    day(0, {'2026-12-24': 486})                                             # 08:35 WIB: not nine yet
    day(1, {'2026-12-25': 484, '2026-12-20': 2})                            # there; two coins are silent as always
    assert told.sent == []
    day(24, {'2026-12-25': 484, '2026-12-20': 2})
    for hour in (25, 26, 30):                                               # stopped after three coins
        day(hour, {'2026-12-26': 3, '2026-12-25': 481, '2026-12-20': 2})
    assert told.sent == [('prices_late', {'day': '2026-12-26', 'there': 3, 'of': 486})]
    day(48, {'2026-12-26': 3, '2026-12-25': 483})                           # the next day, before nine
    day(49, {'2026-12-26': 3, '2026-12-25': 483})                           # and the next day's are not there either
    assert told.sent[1:] == [('prices_late', {'day': '2026-12-27', 'there': 0, 'of': 486})]
    told.works = False
    day(50, {'2026-12-27': 486})
    told.works = True
    day(51, {'2026-12-27': 486})                                            # the message that did not go out is sent by the next run
    day(52, {'2026-12-27': 486})
    assert told.sent[2:] == [('prices_back', {'day': '2026-12-27', 'there': 486, 'of': 486})] * 2 and store.get_json(P.PRICES_KEY) is None


def test_a_message_that_could_not_be_sent_is_tried_again_and_a_broken_bucket_still_tells():
    store, told = MemoryStore(), Told(works=False)
    watch_at(store, told, 0).ended()
    watch_at(store, told, 1).failed(ValueError())
    told.works = True
    watch_at(store, told, 2).failed(ValueError())          # not told yet: told now, not six hours later
    assert [e for e, _ in told.sent] == ['failed', 'failed'] and told.sent[1][1]['runs'] == 2

    class Broken(MemoryStore):
        def get_json(self, key):
            raise OSError('bucket down')

        def put(self, key, body, content_type):
            raise OSError('bucket down')
    told = Told()
    w = watch_at(Broken(), told, 3)
    w.started()
    w.failed(OSError('bucket down'))
    assert told.sent == [('failed', {'since': '2026-12-26 11:35', 'error': 'OSError', 'runs': 1})]


def test_the_notice_is_the_shape_telegram_monitor_takes(monkeypatch):
    """The two ends are held together: what Watch sends is parsed by apps/telegram-monitor's parse_asset_publish."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('telegram_monitor', ROOT / 'apps' / 'telegram-monitor' / 'telegram_monitor.py')
    try:
        tm = importlib.util.module_from_spec(spec)
        monkeypatch.setitem(sys.modules, 'telegram_monitor', tm)       # its dataclasses look their module up by name
        spec.loader.exec_module(tm)
    except ImportError as e:                               # its own requirements are not installed here
        pytest.skip(f'telegram_monitor cannot be imported: {e}')
    store, told = MemoryStore(), Told()
    watch_at(store, told, 0).ended()
    watch_at(store, told, 4).started()
    watch_at(store, told, 4).failed(RuntimeError())
    watch_at(store, told, 5).ended()
    # the run that started late then failed: both are said (no run ended for hours; this one raised), and its end names the failure
    assert [e for e, _ in told.sent] == ['late', 'failed', 'recovered'] and told.sent[2][1]['after'] == 'failed'
    store2, told2 = MemoryStore(), Told()
    watch_at(store2, told2, 1).failed(RuntimeError())
    watch_at(store2, told2, 2).ended()
    watch_at(store2, told2, 1).prices({'2026-12-24': 9})
    watch_at(store2, told2, 2).prices({'2026-12-25': 9})
    assert [e for e, _ in told2.sent[-2:]] == ['prices_late', 'prices_back']
    for event, details in told.sent + told2.sent:
        r = tm.parse_asset_publish(f'asset-publish-{event}-20261226T013500', {'event': event, **details})
        assert tm.build_asset_publish_message(r)
    # the request itself: the source's name, the secret in a header, nothing sent without the two variables
    sent = []
    monkeypatch.setattr(P.urllib.request, 'urlopen', lambda request, timeout: sent.append(request) or __import__('contextlib').nullcontext())
    assert P.notify('late', {'since': '2026-12-26 08:35', 'hours': 4}, now=86400) is False and sent == []
    monkeypatch.setenv('TELEGRAM_NOTIFY_URL', 'http://monitor.test/notify')
    monkeypatch.setenv('TELEGRAM_NOTIFY_SECRET', 's3cret')
    assert P.notify('late', {'since': '2026-12-26 08:35', 'hours': 4}, now=86400) is True
    body = json.loads(sent[0].data)
    assert body == {'source_table': 'Asset_Publish', 'execution_id': 'asset-publish-late-19700102T000000', 'details': {'event': 'late', 'since': '2026-12-26 08:35', 'hours': 4}}
    assert sent[0].get_header('X-notify-secret') == 's3cret' and 's3cret' not in sent[0].data.decode()


# ---- the derivatives beside the candles (derivatives.py) -----------------------------------------------------------------

def perpetual(world, key, start, end, spot=True, factor=1.0, logged=True):
    """5-minute candles of a contract from `start` to `end`, and the settlements of each 8 hours; each figure is its own number."""
    db = world.db
    db.execute("INSERT INTO asset_derivative_contract (asset_key, venue, contract, quote_currency, multiplier, history_since, status) "
               "VALUES (%s, 'BINANCE', 'AAAUSDT', 'USDT', 1, to_timestamp(%s), 'active') ON CONFLICT DO NOTHING", (key, start))
    ck = db.execute('SELECT contract_key FROM asset_derivative_contract WHERE asset_key = %s', (key,)).fetchone()[0]
    n, at = (end - start) // 300, {'k': ck, 's': start, 'n': (end - start) // 300, 'f': factor, 'a': key}
    db.execute("""INSERT INTO asset_derivative_5m (contract_key, bar_time, open, high, low, close, volume, volume_usdt, taker_buy_volume, taker_buy_usdt, open_interest,
                  global_account_ratio, funding_rate, liquidated_long_volume, liquidated_short_volume, top_position_ratio)
                  SELECT %(k)s, to_timestamp(%(s)s + i * 300), 10, 20, 9, 10 + i %% 7, 100, 1000, (50 + i %% 11) * %(f)s, 500 + i %% 13, 1000 + i, CASE WHEN i %% 48 = 47 THEN NULL ELSE 1 + i * 0.0001 END,
                  0.0001, i %% 5, i %% 3, CASE WHEN i < %(n)s - 72 THEN 2 + i * 0.0001 END FROM generate_series(0, %(n)s - 1) i
                  ON CONFLICT (contract_key, bar_time) DO UPDATE SET taker_buy_volume = EXCLUDED.taker_buy_volume""", at)
    db.execute("""INSERT INTO asset_funding_rate (contract_key, funding_time, rate, interval_hours)
                  SELECT %(k)s, to_timestamp(t), 0.0001, 8 FROM generate_series(%(s)s, %(s)s + (%(n)s - 1) * 300, 28800) t ON CONFLICT DO NOTHING""", at)
    if spot:
        db.execute("""INSERT INTO asset_taker_5m (asset_key, venue_key, bar_time, volume, taker_buy_volume, volume_usdt, taker_buy_usdt, trades)
                      SELECT %(a)s, 1, to_timestamp(%(s)s + i * 300), 10, 6, 100, 60, 1 FROM generate_series(0, %(n)s - 1) i ON CONFLICT DO NOTHING""", at)
    for name in (('FUTURES_5M', 'SPOT_TAKER_5M') if spot else ('FUTURES_5M',)) if logged else ():
        db.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, first_time, last_time) "
                   "VALUES ('t', %s, %s, 'test', to_timestamp(%s), 'SUCCESS', to_timestamp(%s), to_timestamp(%s))", (key, name, end, start, end - 300))


@needs_db
def test_the_derivatives_stand_beside_the_candles_and_agree_with_the_database(world):
    a, va = world.asset(1, 'AAA')
    b, vb = world.asset(2, 'BBB')
    world.history(a, va)
    world.history(b, vb)
    today = ts(2026, 12, 24)
    perpetual(world, a, T0, today + 6 * 3600)                   # today is still being written
    world.run()
    m = world.manifest('CRYPTO:AAA')['derivatives']
    assert (m['contract'], m['spot'], m['through']) == ('AAAUSDT', True, today) and 'derivatives' not in world.manifest('CRYPTO:BBB')
    ref = world.store.get_json('ref/assets.json.gz')                       # the list of coins says which has one (the Indicators tab's Add ticker)
    assert dict(zip(ref['ticker'], ref['contract'])) == {'CRYPTO:AAA': 'AAAUSDT', 'CRYPTO:BBB': None}
    assert {tf: list(f) for tf, f in m['files'].items()} == {'1D': ['all'], 'board': ['all'], '5m': ['archive', 'current'], '15m': ['archive', 'current'], '30m': ['current'],
                                                            '1h': ['current'], '4h': ['current']}
    day = world.doc(m['files']['1D']['all'])
    assert len(day['t']) == (today - T0) // DAY and day['t'][0] == T0 and day['t'][-1] == today - DAY
    # a day: the sums of its 288 candles, its last readings (the ratio of a last candle without one is the one before)
    assert day['f'][0] == sum(2 * (50 + i % 11) - 100 for i in range(288)) and day['s'][0] == 288 * 2 and day['fv'][0] == 288 * 1000 and day['sv'][0] == 288 * 100 and day['lo'][0] == sum(i % 5 for i in range(288))
    assert day['oi'][0] == 1287 and day['ls'][0] == pytest.approx(1 + 286 * 0.0001) and day['c'][0] == 10 + 287 % 7
    assert day['tp'][0] == pytest.approx(2 + 287 * 0.0001) and day['tp'][-1] is not None      # the top traders' positions, the newest hours not read yet
    assert day['paid']['t'][:2] == [T0, T0 + 28800]
    five = world.doc(m['files']['5m']['current'])
    assert five['t'][0] == ts(2026, 12, 1) and five['t'][-1] == today - 300 and five['paid']['t'][0] == ts(2026, 11, 30)
    for tf in ('5m', '15m', '30m', '1h', '4h'):                 # every timeframe holds the same sum of December
        rows = [world.doc(e) for e in m['files'][tf].values()]
        assert sum(f for d in rows for t, f in zip(d['t'], d['f']) if t >= ts(2026, 12, 1)) == sum(five['f']), tf
    assert P.verify(world.db, world.store) == []


@needs_db
def test_who_opened_and_who_closed_is_read_per_5_minutes_and_summed_on_every_timeframe(world):
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    today = ts(2026, 12, 24)
    perpetual(world, a, T0, today)
    n = '(extract(epoch FROM bar_time)::bigint / 300)'
    world.db.execute(f"UPDATE asset_derivative_5m SET open_interest = CASE WHEN {n} % 97 = 5 THEN NULL ELSE 1000 + {n} * 37 % 101 END, taker_buy_volume = 40 + {n} * 13 % 21")
    world.db.execute(f"DELETE FROM asset_derivative_5m WHERE {n} % 211 = 9")
    world.run()
    rows = world.db.execute('SELECT extract(epoch FROM bar_time)::bigint, open_interest, 2 * taker_buy_volume - volume FROM asset_derivative_5m ORDER BY 1').fetchall()
    oi = {t: x for t, x, _ in rows}
    parts = {}                                                  # 5 minutes -> longs opened, shorts opened, longs closed, shorts closed; none without a reading at both ends
    for t, x, net in rows:
        if x is not None and oi.get(t - 300) is not None:
            up, buyers = x > oi[t - 300], net > 0
            parts[t] = [abs(x - oi[t - 300]) if net and x != oi[t - 300] and (up, buyers) == side else 0 for side in ((True, True), (True, False), (False, False), (False, True))]
    assert all(any(p[k] for p in parts.values()) for k in range(4)) and any(t not in parts for t in oi)
    m = world.manifest('CRYPTO:AAA')['derivatives']
    for tf, step in {'1D': DAY, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400}.items():
        for doc in (world.doc(e) for e in m['files'][tf].values()):
            for i, t in enumerate(doc['t']):
                mine = [parts[x] for x in range(t, t + step, 300) if x in parts]
                assert [doc[k][i] for k in ('xl', 'xs', 'yl', 'ys')] == ([sum(p[k] for p in mine) for k in range(4)] if mine else [None] * 4), (tf, t)
    # what is left of them after 3 days of closings, another way: each lot carried forward candle by candle
    close = dict(world.db.execute('SELECT extract(epoch FROM bar_time)::bigint, close FROM asset_derivative_5m').fetchall())
    first, day = min(t for t in oi if oi[t] is not None), world.doc(m['files']['1D']['all'])
    hours = next(iter(world.doc(e) for n, e in m['files']['1h'].items() if n == 'current'))
    for doc, step, picks in ((day, DAY, (0, 1, 2, 3, 40, len(day['t']) - 1)), (hours, 3600, (0, 7, 300, len(hours['t']) - 1))):
        for i in picks:
            end = doc['t'][i] + step - 300
            if end not in close or end - first < 3 * DAY - 300:
                assert [doc[k][i] for k in ('tl', 'ts', 'el', 'es')] == [None] * 4, (step, i)
                continue
            held = ([], [])
            for t in range(end - 3 * DAY + 300, end + 1, 300):
                if t in parts:
                    for side, opened, closed in ((0, 0, 2), (1, 1, 3)):
                        if parts[t][closed]:
                            held[side][:] = [(p, n * (1 - parts[t][closed] / oi[t - 300])) for p, n in held[side]]
                        if parts[t][opened]:
                            held[side].append((close[t], parts[t][opened]))
            longs, shorts = held
            want = [sum(p * n for p, n in longs if p > close[end]), sum(p * n for p, n in shorts if p < close[end]),
                    sum(p * n for p, n in longs) / sum(n for _, n in longs), sum(p * n for p, n in shorts) / sum(n for _, n in shorts)]
            assert [doc[k][i] for k in ('tl', 'ts', 'el', 'es')] == pytest.approx(want), (step, i)
    assert day['tl'][3] and day['tl'][0] is None
    assert P.verify(world.db, world.store) == []


@needs_db
def test_a_candle_known_in_part_has_no_figure_never_the_sum_of_the_known_part(world):
    """the hours the live service filled from TradingView have a price and no buyers and sellers until Binance's file of the day (ERRORS M1521); a stretch no liquidation
    was written down in (M1525)"""
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    today = ts(2026, 12, 24)
    perpetual(world, a, T0, today)
    hole, dark = (today - DAY, today - DAY + 8 * 3600), (today - 10 * DAY, today - 10 * DAY + 3600)
    world.db.execute('UPDATE asset_derivative_5m SET taker_buy_volume = NULL, taker_buy_usdt = NULL, volume_usdt = NULL, trades = NULL WHERE bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s)', hole)
    world.db.execute('UPDATE asset_derivative_5m SET liquidated_long_volume = NULL, liquidated_short_volume = NULL WHERE bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s)', dark)
    world.run()
    m = world.manifest('CRYPTO:AAA')['derivatives']
    for tf, step in {'1D': DAY, '5m': 300, '1h': 3600, '4h': 14400}.items():
        for doc in (world.doc(e) for e in m['files'][tf].values()):
            for i, t in enumerate(doc['t']):
                gone = t < hole[1] and t + step > hole[0]
                assert all((doc[k][i] is None) == gone for k in ('f', 'fu', 'fv')) and doc['s'][i] is not None and doc['oi'][i] is not None, (tf, t)
                assert not gone or [doc[k][i] for k in ('xl', 'xs', 'yl', 'ys')] == [None] * 4, (tf, t)
                assert all((doc[k][i] is None) == (t < dark[1] and t + step > dark[0]) for k in ('lo', 'sh')), (tf, t)
    day = world.doc(m['files']['1D']['all'])
    assert day['tl'][-1] is None and day['tl'][-2] is not None                                  # a third of a day of three is more than the trap may leave out
    assert day['paid']['h'][:3] == [8, 8, 8]
    assert P.verify(world.db, world.store) == []


@needs_db
def test_a_hole_after_the_last_file_read_is_no_smaller_sum_and_a_funding_file_reaches_closed_parts(world):
    """audit-3, A3-2 to A3-5: a day with an hour missing is not summed under the day's name until Binance's file of it; the file that says so ends the holes; a month's funding file
    corrects the parts that are closed; an extended file is the one written from nothing"""
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    today = ts(2026, 12, 24)
    perpetual(world, a, T0, today - DAY)
    perpetual(world, a, T0, today, logged=False)                # the last day is live alone
    world.db.execute('DELETE FROM asset_derivative_5m WHERE bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s)', (today - 7200, today - 3600))
    world.db.execute('DELETE FROM asset_taker_5m WHERE bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s)', (today - 10800, today - 7200))
    world.db.execute('DELETE FROM asset_derivative_5m WHERE bar_time = to_timestamp(%s)', (today - 3 * DAY,))      # before the last file: nobody traded
    world.run()
    m = world.manifest('CRYPTO:AAA')['derivatives']
    day, hours = world.doc(m['files']['1D']['all']), world.doc(m['files']['1h']['current'])
    assert day['every'] == hours['every'] == {'futures': True, 'spot': True}
    assert [day[k][-1] for k in ('f', 'fv', 'xl', 'ys', 'lo', 's', 'sv')] == [None] * 7 and day['c'][-1] is not None and day['f'][-3] is not None and day['s'][-2] == 576
    at = {t: i for i, t in enumerate(hours['t'])}
    assert today - 7200 not in at or hours['f'][at[today - 7200]] is None
    assert hours['f'][at[today - 10800]] is not None and hours['s'][at[today - 3600]] == 24 and hours['s'][at[today - 10800]] is None
    assert P.verify(world.db, world.store) == []
    # the file of the day says those hours had no trade; and the month's funding file another rate, far back
    for name, first in (('FUTURES_5M', today - DAY), ('SPOT_TAKER_5M', today - DAY), ('FUNDING', T0)):
        world.db.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, first_time, last_time) "
                         "VALUES ('live', %s, %s, 'test', to_timestamp(%s), 'SUCCESS', to_timestamp(%s), to_timestamp(%s))", (a, name, today, first, today - 300))
    world.db.execute('UPDATE asset_funding_rate SET rate = 0.0007 WHERE funding_time = to_timestamp(%s)', (T0 + 28800,))
    world.run()
    m = world.manifest('CRYPTO:AAA')['derivatives']
    day = world.doc(m['files']['1D']['all'])
    assert day['f'][-1] is not None and day['fv'][-1] == 276 * 1000 and day['sv'][-1] == 276 * 100
    assert {r for e in (m['files']['1D']['all'], *m['files']['5m'].values()) for d in [world.doc(e)] for t, r in zip(d['paid']['t'], d['paid']['rate']) if t == T0 + 28800} == {0.0007}
    assert P.verify(world.db, world.store) == []
    # spot that nobody traded in one candle of ten: what is missing is no hole, and the files say so to the page
    world.db.execute("DELETE FROM asset_taker_5m WHERE extract(epoch FROM bar_time)::bigint %% 3000 = 0 AND bar_time >= to_timestamp(%s)", (today - 7 * DAY,))
    world.db.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, first_time, last_time) "
                     "VALUES ('again', %s, 'SPOT_TAKER_5M', 'test', to_timestamp(%s), 'SUCCESS', to_timestamp(%s), to_timestamp(%s))", (a, today, today - 7 * DAY, today - 300))
    world.run()
    day = world.doc(world.manifest('CRYPTO:AAA')['derivatives']['files']['1D']['all'])
    assert day['every']['spot'] is False and day['s'][-1] is not None


@needs_db
def test_the_derivatives_of_a_day_more_and_of_a_corrected_day_are_written_and_the_rest_stays(world):
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    today = ts(2026, 12, 24)
    perpetual(world, a, T0, today)
    world.run()
    first = world.manifest('CRYPTO:AAA')['derivatives']
    assert world.run()[0] == {'nothing_new': True}
    # the next day: the current parts and the day file, nothing else; the candles are not touched
    world.now = NOW + dt.timedelta(days=1)
    perpetual(world, a, today, today + DAY, logged=False)
    done, p = world.run()
    second = world.manifest('CRYPTO:AAA')['derivatives']
    assert done['why'] == {'derivatives': 1} and second['through'] == today + DAY and p.read_rows < 60_000
    assert [k for k in world.store.puts if k.startswith(('price/', 'intraday/', 'pack/'))] == []
    assert second['files']['5m']['archive'] == first['files']['5m']['archive'] and second['files']['5m']['current'] != first['files']['5m']['current']
    assert P.verify(world.db, world.store) == []
    # Binance's own file of an old day replaces its rows: the log names the day, so its part is written again
    old = ts(2026, 11, 10)
    perpetual(world, a, old, old + DAY, factor=1.01)
    assert world.run()[0]['why'] == {'derivatives': 1}
    third = world.manifest('CRYPTO:AAA')['derivatives']
    assert third['files']['5m']['archive'] != second['files']['5m']['archive'] and P.verify(world.db, world.store) == []
    # a change nobody logged is named by verify; a contract no longer active leaves with its files, and cleanup knows the ones named
    world.db.execute("UPDATE asset_derivative_5m SET taker_buy_volume = 1 WHERE bar_time = to_timestamp(%s)", (old,))
    assert any('derivatives 5m 2026-11' in d for d in P.verify(world.db, world.store))
    assert P.cleanup(world.store, NOW + dt.timedelta(days=30)) == []
    world.db.execute("UPDATE asset_derivative_contract SET status = 'held', status_reason = 'test'")
    world.run()
    assert 'derivatives' not in world.manifest('CRYPTO:AAA') and not any(k.startswith('deriv/') for k in world.store.list())


@needs_db
def test_a_new_month_moves_the_derivatives_parts_too(world):
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    perpetual(world, a, T0, ts(2026, 12, 31), spot=False)
    world.now = dt.datetime(2026, 12, 31, 12, tzinfo=UTC)
    world.run()
    before = world.manifest('CRYPTO:AAA')['derivatives']
    perpetual(world, a, ts(2026, 12, 31), ts(2027, 1, 2), spot=False, logged=False)
    world.now = dt.datetime(2027, 1, 2, 12, tzinfo=UTC)
    world.run()
    after = world.manifest('CRYPTO:AAA')['derivatives']
    assert before['spot'] is False and [e['part'] for e in after['files']['5m'].values()] == ['2026-12', '2027-01']
    assert world.doc(after['files']['5m']['archive'])['t'][-1] == ts(2027, 1, 1) - 300 and set(world.doc(after['files']['5m']['current'])['s']) == {None}
    assert P.verify(world.db, world.store) == []


@needs_db
def test_the_derivatives_before_what_a_chart_opens_with_are_published_with_the_older_candles(world):
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    b, vb = world.asset(2, 'BBB')
    world.history(b, vb)                                        # a coin without a contract
    begin, today = ts(2026, 9, 10) + 3600, ts(2026, 12, 24)
    perpetual(world, a, begin, today, spot=False)
    known = ts(2026, 10, 5) + 600                               # open interest begins later than the contract
    world.db.execute('UPDATE asset_derivative_5m SET open_interest = NULL WHERE bar_time < to_timestamp(%s)', (known,))
    world.run(older='1h')
    m = world.manifest('CRYPTO:AAA')['derivatives']
    assert m['older'] == {} and m['begins']['5m']['f'] == ts(2026, 11, 1) and m['begins']['1h']['f'] == begin and 's' not in m['begins']['1h']
    assert m['begins']['1h']['oi'] == known // 3600 * 3600
    opened = m['files']
    assert world.run(older='1h', deep='5m')[0]['why'] == {'derivatives': 1}, 'the coin without a contract is not written again'
    m = world.manifest('CRYPTO:AAA')['derivatives']
    assert m['files'] == opened and [e['part'] for e in m['older']['5m']] == ['2026-09', '2026-10'] and '15m' not in m['older']
    five = [t for e in P.derivatives.entries_of(m, '5m') for t in world.doc(e)['t']]
    assert five == list(range(begin, today, 300)) and m['begins']['5m']['f'] == begin and m['begins']['5m']['oi'] == known
    price = lambda code: [e['part'] for e in world.manifest(code)['intraday']['5m']['older']]  # noqa: E731
    assert price('CRYPTO:AAA') == ['2026-09', '2026-10'] and price('CRYPTO:BBB') == [], 'its candles go back as far, and those of no other coin'
    assert P.verify(world.db, world.store) == [] and {e['key'].split('/', 2)[2] for e in m['older']['5m']} <= P.named_keys(world.manifest('CRYPTO:AAA')), 'the cleanup keeps them'
    # a closed part is not read again on another day, and a correction in one of them writes that one
    perpetual(world, a, today, today + DAY, spot=False, logged=False)
    world.now = NOW + dt.timedelta(days=1)
    _, p = world.run(older='1h', deep='5m')
    after = world.manifest('CRYPTO:AAA')['derivatives']
    assert after['older'] == m['older'] and p.read_rows < 60_000
    perpetual(world, a, ts(2026, 10, 3), ts(2026, 10, 4), spot=False, factor=1.5)
    world.run(older='1h', deep='5m')
    third = world.manifest('CRYPTO:AAA')['derivatives']
    assert [x == y for x, y in zip(third['older']['5m'], m['older']['5m'])] == [True, False] and P.verify(world.db, world.store) == []


@needs_db
def test_the_past_of_a_coin_with_a_contract_does_not_begin_later_when_a_year_or_a_quarter_turns(world):
    """2 Jan 2027: a chart opens with two parts of the calendar, and a count that read no more lost July to September of the 15 minutes as 2027 began (ERRORS M2068)"""
    a, va = world.asset(1, 'AAA')
    world.history(a, va, days=220)                              # 2026-09-01 to 2027-04-08
    perpetual(world, a, T0, T0 + 220 * DAY, spot=False)
    begins = lambda: {tf: (world.manifest('CRYPTO:AAA')['intraday'][tf]['history']['published_from'], world.manifest('CRYPTO:AAA')['derivatives']['begins'][tf]['c']) for tf in ('5m', '15m')}  # noqa: E731

    def at(day, **how):
        """what is published on a day: the candles after it are not there yet"""
        for table in ('asset_price', 'asset_derivative_5m'):
            world.db.execute(f'DELETE FROM {table} WHERE bar_time >= to_timestamp(%s)', (day,))
        world.now = dt.datetime.fromtimestamp(day, dt.timezone.utc)
        world.run('backfill', older='1h', **how)
        return begins()
    last = at(ts(2027, 4, 2), deep='15m,5m')
    assert {tf: v[1] for tf, v in last.items()} == {'5m': T0, '15m': T0}
    assert at(ts(2027, 1, 2), deep='15m,5m') == last
    assert at(ts(2027, 1, 2))['15m'][0][:10] == '2026-10-01', 'without it two parts are all there is, and of 15 minutes the quarter before them is gone'
    assert at(ts(2026, 12, 31), deep='15m,5m') == last


@needs_db
def test_the_figures_before_their_five_minutes_come_from_the_longer_candles(world):
    """ERRORS M1497: the running funding rate and the liquidations begin later in the 5 minutes than in each longer timeframe"""
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    today, begin = ts(2026, 12, 24), ts(2026, 12, 20) + 10 * 3600 + 300                                  # the 5 minutes begin at 10:05
    perpetual(world, a, T0, today)
    ck = world.db.execute('SELECT contract_key FROM asset_derivative_contract WHERE asset_key = %s', (a,)).fetchone()[0]
    world.db.execute('UPDATE asset_derivative_5m SET funding_rate = NULL, liquidated_long_volume = NULL, liquidated_short_volume = NULL WHERE bar_time < to_timestamp(%s)', (begin,))
    world.run()
    assert world.doc(world.manifest('CRYPTO:AAA')['derivatives']['files']['1D']['all'])['fr'][0] is None
    since = {'1D': ts(2026, 11, 1), '4h': ts(2026, 12, 1), '1h': ts(2026, 12, 10)}
    for tf, step in (('1D', DAY), ('4h', 14400), ('1h', 3600)):
        world.db.execute("INSERT INTO asset_derivative_long (contract_key, timeframe, bar_time, funding_rate, liquidated_long_volume, liquidated_short_volume) "
                         "SELECT %s, %s, to_timestamp(t), 0.0005, 700, 900 FROM generate_series(%s, %s, %s) t", (ck, tf, since[tf], begin - 1, step))
    world.db.execute("INSERT INTO asset_derivative_log (run_id, asset_key, dataset, source, cutoff, status, first_time, last_time) "
                     "VALUES ('t', %s, 'LONG_CANDLES', 'test', to_timestamp(%s), 'SUCCESS', to_timestamp(%s), to_timestamp(%s))", (a, today, since['1D'], begin))
    assert world.run()[0]['why'] == {'derivatives': 1}
    files = world.manifest('CRYPTO:AAA')['derivatives']['files']
    for tf, step in (('1D', DAY), ('4h', 14400), ('1h', 3600)):
        rows = {t: r for e in files[tf].values() for d in [world.doc(e)] for t, *r in zip(d['t'], d['fr'], d['lo'], d['sh'], d['f'])}
        first = begin // step * step                             # the candle the 5 minutes begin in: whole in the longer table, a part of it in their sum
        assert rows[since[tf]][:3] == rows[first][:3] == [0.0005, 700, 900] and rows[since[tf] - step][:3] == [None] * 3, tf
        assert rows[first + step][0] == 0.0001 and rows[first + step][1] < 700 and rows[first][3] is not None, tf
    five = world.doc(files['5m']['current'])
    assert min(t for t, r in zip(five['t'], five['fr']) if r is not None) == begin and P.verify(world.db, world.store) == []


# ---- the short file of the Indicators tab (board.py) ---------------------------------------------------------------------

def of_the_chart(world, m, tf, lo, what='derivatives'):
    """The rows a chart of `tf` reads from `lo` on, from the files it opens with."""
    if what == 'derivatives':
        docs, names = [world.doc(e) for e in m['derivatives']['files'][tf].values()], P.derivatives.COLUMNS
    elif tf == '1D':
        docs, names = [world.doc(m['packs']['price'])], P.COLUMNS
        docs = [{**d, 'd': [ts(*map(int, x.split('-'))) for x in d['d']]} for d in docs]
    else:
        docs, names = [world.doc(e) for e in m['intraday'][tf]['files'].values()], P.INTRADAY_COLUMNS
    return sorted(r for d in docs for r in zip(*(d[c] for c in names)) if r[0] >= lo)


def short_file(world, code='CRYPTO:AAA'):
    m = world.manifest(code)
    return m, world.doc(m['derivatives']['files']['board']['all'])


@needs_db
def test_the_short_file_holds_the_newest_rows_of_the_files_beside_it_and_is_written_with_them(world):
    a, va = world.asset(1, 'AAA')
    b, vb = world.asset(2, 'BBB')
    world.history(a, va, days=114)                              # to the day the contract's files end
    world.history(b, vb)
    today = ts(2026, 12, 24)
    perpetual(world, a, T0, today)
    world.run()
    m, doc = short_file(world)
    assert (doc['dataset'], doc['ticker'], doc['through'], doc['every']) == ('board', 'CRYPTO:AAA', today, {'futures': True, 'spot': True}) and 'derivatives' not in world.manifest('CRYPTO:BBB')
    assert set(doc['contract']) == set(doc['candles']) == {'5m', '15m', '1h', '4h', '1D'} and P.board.HELD == P.derivatives.HELD_S + 600
    for tf, step in P.board.STEPS.items():
        n, days = max(400 + DAY // step, (3 * DAY + 600) // step), (today - T0) // DAY
        lo = today - n * step
        rows = [tuple(r) for r in zip(*(doc['contract'][tf][c] for c in P.derivatives.COLUMNS))]
        own = [tuple(r) for r in zip(*(doc['candles'][tf][c] for c in 'tohlcv'))]
        assert rows == of_the_chart(world, m, tf, lo) and len(rows) == min(n, days * DAY // step) and rows[-1][0] == today - step, tf
        assert own == of_the_chart(world, m, tf, lo, 'price') and own, tf
    assert doc['paid']['t'][0] <= T0 and doc['paid']['t'][-1] == today - 28800 and set(doc['paid']['h']) == {8}
    entry = m['derivatives']['files']['board']['all']
    assert entry['key'].startswith('assets/v1/deriv/CRYPTO/AAA/board-all.') and entry['bytes'] < 400_000 and entry['part'] == 'all'
    assert P.verify(world.db, world.store) == [] and world.run('cleanup') and world.doc(entry) == doc
    assert world.run()[0] == {'nothing_new': True}


@needs_db
def test_the_short_file_reaches_into_the_month_before_and_follows_a_corrected_candle(world):
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    second = ts(2026, 12, 2)                                    # one day of December: 3 days of 5 minutes begin in November
    perpetual(world, a, T0, second)
    world.run()
    m, doc = short_file(world)
    assert len(doc['contract']['5m']['t']) == 866 and doc['contract']['5m']['t'][0] == second - 866 * 300
    assert [tuple(r) for r in zip(*(doc['contract']['5m'][c] for c in P.derivatives.COLUMNS))] == of_the_chart(world, m, '5m', second - 866 * 300)
    # the coin's own candle is corrected and nothing of its contract: the candles alone are new
    at = doc['candles']['1h']['t'][-3]
    world.db.execute("UPDATE asset_price SET close = close + 0.125 WHERE asset_key = %s AND timeframe = '1h' AND bar_time = to_timestamp(%s)", (a, at))
    world.db.execute("INSERT INTO asset_load_log (run_id, mode, asset_key, venue_key, timeframe, cutoff, status, authenticated, bars_fetched, bars_written, first_bar, last_bar) "
                     "VALUES ('fix', 'daily', %s, %s, '1h', now(), 'SUCCESS', false, 1, 1, to_timestamp(%s), to_timestamp(%s))", (a, va, at, at))
    assert world.run()[0]['why'] == {'candles': 1}
    after = short_file(world)[1]
    assert after['candles']['1h']['c'][-3] == pytest.approx(doc['candles']['1h']['c'][-3] + 0.125) and after['contract'] == doc['contract'] and after['through'] == doc['through']
    assert P.verify(world.db, world.store) == []
    world.db.execute('UPDATE asset_derivative_5m SET open_interest = 5 WHERE bar_time = to_timestamp(%s)', (second - 300,))
    assert any(d.startswith('CRYPTO:AAA board 5m contract') for d in P.verify(world.db, world.store))


@needs_db
def test_a_coin_published_before_the_short_file_gets_one_and_its_other_files_stay(world):
    a, va = world.asset(1, 'AAA')
    world.history(a, va)
    perpetual(world, a, T0, ts(2026, 12, 24))
    world.run()
    m = world.manifest('CRYPTO:AAA')
    keys = {e['key'] for tf, named in m['derivatives']['files'].items() if tf != 'board' for e in named.values()}
    gone = m['derivatives']['files'].pop('board')['all']
    m['derivatives'].pop('board')
    world.store.put('manifest/CRYPTO/AAA.json', json.dumps(m).encode(), 'application/json')
    done, p = world.run()
    m = world.manifest('CRYPTO:AAA')
    assert done['why'] == {'derivatives': 1} and p.written == 0 + (m['derivatives']['files']['board']['all']['key'] != gone['key']) + 1
    assert {e['key'] for tf, named in m['derivatives']['files'].items() if tf != 'board' for e in named.values()} == keys
    assert m['derivatives']['files']['board']['all']['sha256'] == gone['sha256'] and world.run()[0] == {'nothing_new': True}


def test_the_trap_over_a_hole_reads_as_on_the_page():
    """trap_rule.json is read by the page's own test too (terminal/tests/calc/derivatives.test.ts)"""
    with open(os.path.join(os.path.dirname(os.path.abspath(P.derivatives.__file__)), "trap_rule.json"), encoding="utf-8") as f:
        cases = json.load(f)["cases"]
    for c in cases:
        bars = [(i * 300, 50 + 3 * math.sin(i / 25), math.sin(i * 1.7), None if c["hole"][0] <= i < c["hole"][1] else 5000 + 300 * math.sin(i / 40)) for i in range(1000)]
        got = P.derivatives.trapped(bars, [(i + 1) * 300 for i in c["at"]])
        # the page's four are longs, shorts at a loss, then the two mean prices: the order of the files' columns tl, ts, el, es
        assert [v and pytest.approx(v, rel=1e-8) for v in c["expected"]] == [got.get((i + 1) * 300) and list(got[(i + 1) * 300]) for i in c["at"]], c["hole"]
