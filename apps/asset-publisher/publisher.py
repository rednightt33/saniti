"""EXEC-CRYPTO-PAGES T1 (D1, D2; the user 2026-12-24: "Go langkah 2"): the display files of the asset door.

Reads Postgres-Assets through asset_publish_login (read-only) and writes gzip JSON files under assets/v1/ of the display
bucket, where the stock files are under v1/ (UD705, the user 2026-12-24: "kita pakai bucket yang sama aja deh dengan saham"),
in the form of the stock files (apps/terminal-publisher/publisher.py; test_publisher.py compares the two forms).
The stock publisher is not imported: its functions carry the stock prefix v1/ and the rupiah units, and it loads nine
page modules. The bucket's key could write a stock file, so the separation is this code's: every key the job names goes
through Store.key, which puts it under assets/v1/ and refuses a path that leaves it (test_every_key_is_under_the_assets_prefix).

Modes (ASSET_PUBLISH_MODE, or the first argument):
  daily     what changed since the last publication. Every writer of asset_price logs the range it wrote in
            asset_load_log, in the same transaction: the rows newer than state.json `seen_load` name the series and the
            first changed candle. Also an asset that is new, whose pairs changed (every file of it again) or whose name
            changed (its manifest), and an asset that left (its files go). Does nothing while a loader runs or when
            nothing changed.
  backfill  every file of every asset from the database (the first load, a change of FORMAT or of the parts).
  logos     every asset's logo. `daily` and `backfill` also ask for the logo of an asset the index has no answer for (a new
            coin, the rest of the list after a trial), and for every logo when the index is older than LOGO_MAX_AGE_DAYS.
  verify    every published file against the database, candle by candle; exit 1 with the differences.
  cleanup   deletes objects under assets/v1/ that no manifest and no index names (what a stopped run left).
  neighbours  lists the whole bucket, read-only, and logs per top folder its objects, bytes, newest change and a digest
            of every (key, bytes, etag). Run before and after a publication it shows that nothing beside assets/ changed
            (UD705: the stock files are in the same bucket). It reads no file and is the one place that looks outside
            assets/v1/.
Several modes run in order when separated by commas (ASSET_PUBLISH_MODE=neighbours,backfill,verify,neighbours); the first
that fails ends the run.
ASSET_PUBLISH_ONLY=CRYPTO:BTC,CRYPTO:ETH limits daily, backfill, logos and verify to those assets (a trial): nothing is
removed and `seen_load` stays.

Objects (all under assets/v1/; <sha> is the sha256 of the object's gzip bytes; an asset CLASS:CODE is the folder CLASS/CODE):
  price/{CLASS}/{CODE}/{year}.<sha>.json.gz      daily candles of one year, columns d,o,h,l,c,v (d: the UTC day)
  pack/{CLASS}/{CODE}/price.<sha>.json.gz        every daily candle in one file (a chart's only download)
  intraday/{CLASS}/{CODE}/{tf}-{part}.<sha>.json.gz   columns t (bar open, epoch seconds UTC),o,h,l,c,v of one part
  deriv/{CLASS}/{CODE}/{tf}-{part}.<sha>.json.gz the coin's perpetual contract beside its candles (derivatives.py); board-all: the newest
                                                 of both in one short file, for the Indicators tab (board.py)
  manifest/{CLASS}/{CODE}.json                   as a stock's: datasets.price, packs.price, intraday, plus kind "asset" and
                                                 `instrument` (name, exchange, pairs with their switch times, units)
  ref/assets.json.gz, ref/logos.json.gz          the list of assets; their logos (fixed keys, and a content-keyed copy
                                                 ref/<name>.<sha16>.json.gz indexed in state.json `refs`)
  logo/{CLASS}/{CODE}.png|svg                    the logo
  state.json                                     finished_at, price_through, refs, seen_load, format, parts

Parts (EXEC-CRYPTO-PAGES D5: a chart opens with the newest candles, older ones only when asked). A timeframe's candles are
cut at calendar months, in blocks of the most months that keep a block at PART_BARS candles or fewer (5m: 1 month, 15m: 3,
30m: 6, 1h: 12, 4h: 48). In the manifest, `files.current` is the block that holds the newest candle and `files.archive` the
block before it (a stock's two names: what a chart opens with, between one and two blocks); `older` lists the blocks
before those, oldest first, for the timeframes of ASSET_OLDER_TIMEFRAMES (30m,1h,4h; 15m and 5m come with step T4). A
closed block's file never changes again, so a day's run writes the current blocks only. 1W and 1M are built by the page
from the daily candles (UD551).

A changed part is rebuilt from its published rows before the first changed candle plus the database's rows from there on,
then counted against the database (an index-only count); a difference, or no published file, reads the whole part. So a
daily run reads a few days of candles, not the year the current parts cover. What it did read stays in the database's
memory, which is billed, so a run that published drops it (`drop_cache`).
"""
import datetime as dt
import gzip
import hashlib
import json
import math
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import board
import derivatives

HERE = Path(__file__).resolve().parent
SCHEMA_VERSION = 1
FORMAT = 1                      # the form of the files; a change publishes every asset again
PREFIX = 'assets/v1'
UTC = dt.timezone.utc
# The asset code rule (EXEC-CRYPTO-PAGES D2), one rule for a file name, a URL part and a page's ticker:
# apps/edge-bff/catalog/instrument_codes.json `asset` (scripts/tests/test_instrument_codes.py compares the copies).
CODE = re.compile(r'^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$')
TIMEFRAMES = {'5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400}      # asset_price's intraday timeframes
DAILY = '1D'
PART_BARS = 10_000              # the most candles of one part (D5)
PART_MONTHS = (1, 3, 6, 12, 24, 48, 96)
OLDER_TIMEFRAMES = '30m,1h,4h'  # ASSET_OLDER_TIMEFRAMES: the timeframes whose parts before `archive` are published (T4)
CONTRACT_OLDER = ''             # ASSET_CONTRACT_OLDER_TIMEFRAMES: those published so beside them of a coin with a perpetual contract alone, price and contract (EXEC-AI-TRADER)
# what a calendar of asset_catalog means for a file; an asset of another calendar is left out and logged, as
# asset-redis-worker leaves it out: its day needs its own rule first
# what a page reads of a market's clock, so it writes no "when the market never closes" of its own (D7): the zone its
# hours are shown in, the trading days of a year (the annual figure of a daily series) and of a week (a week's candles,
# the days a weekday table has)
CALENDARS = {'24/7 UTC': {'timezone': 'UTC', 'utc_offset_seconds': 0, 'seconds_per_year': 365 * 86400, 'days_per_year': 365,
                          'days_per_week': 7}}
COLUMNS = ['d', 'o', 'h', 'l', 'c', 'v']
INTRADAY_COLUMNS = ['t', 'o', 'h', 'l', 'c', 'v']
ASSET_COLUMNS = ['ticker', 'name', 'type', 'market', 'symbol', 'venue', 'pair', 'quote', 'calendar', 'categories', 'rank', 'first', 'last', 'timeframes', 'price_decimals', 'contract']
REF_NAMES = ('assets', 'logos')
LOADER_LOCK = 'asset-price-loader'          # apps/asset-price-loader/loader.py main: held for a whole run
RUN_LOCK = 'asset-publisher'
CACHE_TRIES, CACHE_AGAIN_S = 10, 30     # the database's cache is dropped once nothing else runs there: asked this often, this far apart
THREADS = 16                    # ASSET_BUCKET_THREADS: the bucket is in another region, about 0.55 s a request
DELETE_AFTER_SECONDS = 600      # ASSET_DELETE_AFTER_SECONDS: a reader's link to a replaced file lasts 120 s
GC_GRACE_SECONDS = 3600
DELETE_BATCH = 500
LOGO_MAX_AGE_DAYS = 7
LOGO_MAX_BYTES = 200_000
# where a class's logos come from, in order; the catalog column that fills the address, the file type and its first bytes
LOGO_SOURCES = {'CRYPTO': (('coinmarketcap', 'https://s2.coinmarketcap.com/static/img/coins/128x128/{}.png', 'cmc_id', 'png', b'\x89PNG'),
                           ('tradingview', 'https://s3-symbol-logo.tradingview.com/crypto/{}--big.svg', 'tv_id', 'svg', b'<svg'))}
RETRY_DELAYS = (2, 4, 8)

ASSETS_SQL = """SELECT c.asset_key, c.asset_id, c.asset_class, c.symbol, c.name, c.categories, c.calendar, c.cmc_id, c.tv_id,
       (SELECT s.cmc_rank FROM crypto_cmc_snapshot s WHERE s.cmc_id = c.cmc_id ORDER BY s.taken_at DESC LIMIT 1),
       k.class_name, k.benchmark_asset_id
FROM asset_catalog c JOIN asset_class k USING (asset_class) WHERE c.status = 'active' ORDER BY c.asset_id"""
PAIRS_SQL = """SELECT v.asset_key, v.venue, t.venue_name, v.venue_symbol, v.quote_currency, v.role,
       extract(epoch FROM v.used_from)::bigint, extract(epoch FROM v.used_to)::bigint, v.price_decimals
FROM asset_venue v JOIN asset_catalog c USING (asset_key)
LEFT JOIN asset_venue_tier t ON t.asset_class = c.asset_class AND t.venue = v.venue
WHERE v.role = ANY (ARRAY['primary', 'prefix', 'former']) ORDER BY v.asset_key, v.used_to NULLS LAST, v.venue_key"""
HEAD_SQL = 'SELECT coalesce(max(load_id), 0) FROM asset_load_log'
# the spans that were written, each on its own: a correction of one month of 2021 leaves the years after it alone (UD966)
CHANGES_SQL = """SELECT DISTINCT asset_key, timeframe, extract(epoch FROM first_bar)::bigint, extract(epoch FROM last_bar)::bigint FROM asset_load_log
WHERE load_id > %s AND status = 'SUCCESS' AND first_bar IS NOT NULL AND timeframe = ANY (%s)"""
# the loader's session lock: pg_try_advisory_lock(hashtext(name)), a single key, which pg_locks shows in two halves
LOCK_HELD_SQL = """SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted AND objsubid = 1
AND ((classid::bigint << 32) | objid::bigint) = hashtext(%s)::bigint"""
DAILY_SQL = """SELECT to_char(bar_time AT TIME ZONE 'UTC', 'YYYY-MM-DD'), open, high, low, close, volume FROM asset_price
WHERE asset_key = %s AND timeframe = '1D' ORDER BY bar_time"""
BARS_SQL = """SELECT extract(epoch FROM bar_time)::bigint, open, high, low, close, volume FROM asset_price
WHERE asset_key = %s AND timeframe = %s AND bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s) ORDER BY bar_time"""
COUNT_SQL = """SELECT count(*), extract(epoch FROM min(bar_time))::bigint, extract(epoch FROM max(bar_time))::bigint FROM asset_price
WHERE asset_key = %s AND timeframe = %s AND bar_time >= to_timestamp(%s) AND bar_time < to_timestamp(%s)"""
BOUNDS_SQL = """SELECT extract(epoch FROM min(bar_time))::bigint, extract(epoch FROM max(bar_time))::bigint FROM asset_price
WHERE asset_key = %s AND timeframe = %s"""

LOG_LOCK = threading.Lock()


def log(event, **kw):
    line = json.dumps({'event': event, **kw}, default=str)
    with LOG_LOCK:
        print(line, flush=True)


# ---- the form of a file: as the stock files (test_publisher.py compares with the stock publisher's own) ---------------

def columnar(rows, names):
    return {n: [r[i] for r in rows] for i, n in enumerate(names)}


def encode(doc):
    raw = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    body = gzip.compress(raw, compresslevel=9, mtime=0)
    return body, hashlib.sha256(body).hexdigest()


def folder(code):
    """CRYPTO:BTC -> CRYPTO/BTC; a code outside the rule never becomes a key."""
    if not CODE.fullmatch(code):
        raise ValueError(f'{code!r} is not an asset code')
    return code.replace(':', '/')


def content_key(family, code, name, sha):
    return f'{family}/{folder(code)}/{name}.{sha}.json.gz'


def index_key(family, name, sha):
    return f'{family}/{name}.{sha[:16]}.json.gz'


def ref_key(name):
    return f'ref/{name}.json.gz'


def manifest_key(code):
    return f'manifest/{folder(code)}.json'


def price_doc(code, year, rows, units):
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'price', 'ticker': code, 'year': year,
            'units': {'o': units['price'], 'v': units['volume']}, 'columns': COLUMNS, **columnar(rows, COLUMNS)}


def intraday_doc(code, timeframe, part, rows, units):
    return {'schema_version': SCHEMA_VERSION, 'dataset': 'intraday', 'ticker': code, 'timeframe': timeframe, 'part': part,
            'units': {'t': 'bar open time, seconds since 1970-01-01 UTC', 'o': units['price'], 'v': units['volume']},
            'columns': INTRADAY_COLUMNS, **columnar(rows, INTRADAY_COLUMNS)}


def iso(t):
    return dt.datetime.fromtimestamp(t, UTC).isoformat()


# ---- parts -------------------------------------------------------------------------------------------------------------

def part_months(seconds):
    """The months of one part of a timeframe: the most of PART_MONTHS that keep a part at PART_BARS candles or fewer."""
    a_month = 31 * 86400 // seconds
    return max([m for m in PART_MONTHS if a_month * m <= PART_BARS] or [PART_MONTHS[0]])


def period_name(months):
    return {1: 'month', 12: 'year'}.get(months, f'{months}mo')


def _month(t):
    d = dt.datetime.fromtimestamp(t, UTC)
    return d.year * 12 + d.month - 1


def _start(index):
    return int(dt.datetime(index // 12, index % 12 + 1, 1, tzinfo=UTC).timestamp())


def part_id(index):
    return f'{index // 12:04d}-{index % 12 + 1:02d}'


def parts_between(first, last, months):
    """The parts from the one that holds `first` to the one that holds `last` (epoch seconds): [(id, from, to)], oldest
    first. A part starts at 00:00 UTC of the first day of a month whose count since year 0 divides by `months`."""
    a, b = _month(first), _month(last)
    a, b = a - a % months, b - b % months
    return [(part_id(i), _start(i), _start(i + months)) for i in range(a, b + 1, months)]


# ---- the bucket --------------------------------------------------------------------------------------------------------

# --- the bucket's answers: what is asked again (one text in apps/asset-publisher/publisher.py, apps/terminal-publisher/
# publisher.py and apps/terminal-api/app/bucket.py: scripts/tests/test_bucket_rule.py holds the three equal) ---
# An answer of the bucket that asking again cannot change: the request itself is refused (moved, not allowed, no such
# object, a failed precondition, a range or a method the bucket does not serve). Every other failed answer is asked
# again, and so is a failure of the transport (ERRORS M263, M1155): which codes are passing is the provider's own matter
# and changes (RequestCanceled is in none of botocore's lists); a passing answer taken as final ends a run or a request,
# and a final answer asked again costs the delays once.
FINAL_STATUS = frozenset({301, 302, 303, 304, 307, 308, 401, 403, 404, 405, 410, 412, 416, 501})
# the transport's families by the name of a class in the error's ancestry: botocore's own transient classes
# (botocore.retries.standard) and a body cut short. By name, so a new member of a family is covered and reading the rule
# needs no botocore.
TRANSPORT = frozenset({'HTTPClientError', 'ConnectionError', 'IncompleteReadError'})


def answer_of(error):
    """(code, HTTP status) of a failed answer of the bucket; None when the error is not an answer of the bucket."""
    response = getattr(error, 'response', None)
    if not isinstance(response, dict):
        return None
    code = str((response.get('Error') or {}).get('Code') or '')
    status = (response.get('ResponseMetadata') or {}).get('HTTPStatusCode')
    if not isinstance(status, int):
        status = int(code) if code.isdigit() else None      # a HEAD's answer names its status as its code
    return code, status


def transient(error):
    """Whether asking the bucket again may mend it: any failed answer HTTP does not call final, and the transport."""
    answer = answer_of(error)
    if answer is not None:
        return answer[1] not in FINAL_STATUS
    return any(c.__name__ in TRANSPORT for c in type(error).__mro__)
# --- end of the rule ---


def retried(call, sleep=time.sleep):
    for delay in (*RETRY_DELAYS, None):
        try:
            return call()
        except Exception as e:  # noqa: BLE001 - only what asking again may mend is asked again
            if delay is None or not transient(e):
                raise
            code, status = answer_of(e) or ('', None)
            log('bucket_retry', error=type(e).__name__, code=code, status=status, wait=delay)   # no key, no text of the answer
            sleep(delay)


class Store:
    """The display bucket, under assets/v1/ only: `key` is the one place a key is made."""

    def __init__(self):
        import boto3
        from botocore.config import Config
        self.name = os.environ['ASSET_BUCKET_NAME']
        self.s3 = boto3.client(
            's3', endpoint_url=os.environ['ASSET_BUCKET_ENDPOINT'], region_name=os.environ['ASSET_BUCKET_REGION'],
            aws_access_key_id=os.environ['ASSET_BUCKET_ACCESS_KEY_ID'], aws_secret_access_key=os.environ['ASSET_BUCKET_SECRET_ACCESS_KEY'],
            config=Config(s3={'addressing_style': 'virtual'}, signature_version='s3v4', retries={'max_attempts': 3},
                          connect_timeout=10, read_timeout=60, max_pool_connections=max(10, 2 * threads())))

    @staticmethod
    def key(key):
        parts = key.split('/')
        if not key or key.startswith('/') or any(p in ('', '.', '..') for p in parts):
            raise ValueError(f'{key!r} is not a key under {PREFIX}/')
        return f'{PREFIX}/{key}'

    def put(self, key, body, content_type):
        full = self.key(key)
        retried(lambda: self.s3.put_object(
            Bucket=self.name, Key=full, Body=body, ContentType=content_type,
            CacheControl='private, max-age=31536000' if re.search(r'\.[0-9a-f]{16,64}\.json\.gz$', key) else 'private, max-age=0'))

    def get_raw(self, key):
        try:
            return retried(lambda: self.s3.get_object(Bucket=self.name, Key=self.key(key))['Body'].read())
        except self.s3.exceptions.NoSuchKey:
            return None

    def list(self, prefix=''):
        """{key without assets/v1/: (last modified, bytes)} of every object under assets/v1/{prefix}."""
        out, token, under = {}, None, f'{PREFIX}/{prefix}'
        while True:
            kw = {'Bucket': self.name, 'Prefix': under, **({'ContinuationToken': token} if token else {})}
            page = retried(lambda: self.s3.list_objects_v2(**kw))
            for o in page.get('Contents', []):
                out[o['Key'][len(PREFIX) + 1:]] = (o['LastModified'], o['Size'])
            token = page.get('NextContinuationToken') if page.get('IsTruncated') else None
            if not token:
                return out

    def delete(self, keys):
        """Deletes keys; returns the ones the bucket did not delete."""
        failed = []
        for i in range(0, len(keys), DELETE_BATCH):
            batch = keys[i:i + DELETE_BATCH]
            answer = retried(lambda: self.s3.delete_objects(
                Bucket=self.name, Delete={'Objects': [{'Key': self.key(k)} for k in batch], 'Quiet': True}))
            failed += [e['Key'][len(PREFIX) + 1:] for e in answer.get('Errors', [])]
        return failed

    def get_json(self, key):
        body = self.get_raw(key)
        return None if body is None else json.loads(gzip.decompress(body) if key.endswith('.gz') else body)

    def everything(self):
        """(key, bytes, etag, last modified) of every object of the bucket: a listing only, for `neighbours`."""
        token = None
        while True:
            page = retried(lambda: self.s3.list_objects_v2(Bucket=self.name, **({'ContinuationToken': token} if token else {})))
            for o in page.get('Contents', []):
                yield o['Key'], o['Size'], o.get('ETag', ''), o['LastModified']
            token = page.get('NextContinuationToken') if page.get('IsTruncated') else None
            if not token:
                return


def threads():
    return max(1, int(os.environ.get('ASSET_BUCKET_THREADS') or THREADS))


class Uploads:
    """The run's puts, `n` at a time. `wait` returns once every put asked so far is in the bucket and raises the first
    failure, so a manifest never names a file that was not written, nor state.json a manifest."""

    def __init__(self, store, n):
        self.store, self.pool, self.futures = store, ThreadPoolExecutor(n, thread_name_prefix='put'), []
        self.slots = threading.BoundedSemaphore(4 * n)

    def put(self, key, body, content_type):
        self.slots.acquire()
        future = self.pool.submit(self.store.put, key, body, content_type)
        future.add_done_callback(lambda _: self.slots.release())
        self.futures.append(future)

    def wait(self):
        futures, self.futures = self.futures, []
        for f in futures:
            f.result()

    def close(self):
        self.pool.shutdown(wait=True, cancel_futures=True)


# ---- the catalog -------------------------------------------------------------------------------------------------------

def read_assets(conn):
    """-> (the assets to publish {code: asset}, the ones left out {code: why}). An asset: key, code, the instrument block of
    its manifest, and `source` (the catalog's ids, for its logo)."""
    pairs, decimals = {}, {}
    for key, venue, name, symbol, quote, role, lo, hi, places in conn.execute(PAIRS_SQL).fetchall():
        if role == 'primary':
            decimals[key] = places
        pairs.setdefault(key, []).append({'venue': venue, 'name': name or venue, 'symbol': symbol, 'quote': quote, 'role': role,
                                          'from': iso(lo) if lo is not None else None, 'to': iso(hi) if hi is not None else None})
    assets, left = {}, {}
    benchmarks = {}
    for key, code, cls, symbol, name, categories, calendar, cmc_id, tv_id, rank, class_name, benchmark in conn.execute(ASSETS_SQL).fetchall():
        mine = pairs.get(key, [])
        primary = next((p for p in mine if p['role'] == 'primary'), None)
        why = 'code' if not CODE.fullmatch(code) else 'calendar' if calendar not in CALENDARS else 'no primary pair' if primary is None else None
        if why:
            left[code] = why
            continue
        units = {'price': f"{primary['quote']} per {symbol} (the quote currency of the row's pair, instrument.pairs)",
                 'volume': f"{symbol} traded on the row's exchange (instrument.pairs); it jumps where the exchange changes"}
        assets[code] = {'key': key, 'code': code, 'source': {'cmc_id': cmc_id, 'tv_id': tv_id}, 'instrument': {
            'asset_class': cls, 'symbol': symbol, 'name': name, 'categories': list(categories or []), 'calendar': calendar,
            # `pair`: the pair as its exchange names it (UNIUSDT), what a page calls the instrument's price; pairs[].symbol is
            # the source's own name of it, with the exchange (BINANCE:UNIUSDT). `price_decimals`: how the source writes its price
            'venue': primary['name'], 'venue_code': primary['venue'], 'pair': primary['symbol'].split(':', 1)[-1], 'quote': primary['quote'],
            'price_decimals': decimals.get(key),
            'rank': rank, 'pairs': mine, 'units': units,
            # the market as a page shows and reads it (asset_class.class_name and the calendar's own facts)
            'market': {'name': class_name, **{k: CALENDARS[calendar][k] for k in ('timezone', 'utc_offset_seconds', 'days_per_year', 'days_per_week')}}}}
        benchmarks[code] = benchmark
    # the asset each one is compared with (asset_class.benchmark_asset_id): named with what a page writes of it; none for
    # the benchmark itself, for a class without one, and while the benchmark is not published
    for code, a in assets.items():
        b = assets.get(benchmarks[code]) if benchmarks[code] != code else None
        a['instrument']['benchmark'] = None if b is None else {
            'ticker': b['code'], 'symbol': b['instrument']['symbol'], 'name': b['instrument']['name'], 'pair': b['instrument']['pair']}
    return assets, left


def signature(instrument, older):
    """What decides the candles of an asset's files: its pairs with their switch times, the form and the parts. A change
    reads every file of the asset again."""
    return hashlib.sha256(json.dumps([FORMAT, PART_BARS, sorted(older), instrument['pairs']], sort_keys=True).encode()).hexdigest()[:24]


def entries_of(series):
    """Every part a manifest's intraday series names: {part id: entry}."""
    out = {e['part']: e for e in (series or {}).get('older', [])}
    out.update({e['part']: e for e in ((series or {}).get('files') or {}).values()})
    return out


def named_keys(manifest):
    """Every object key (without assets/v1/) a manifest names."""
    m = manifest or {}
    entries = [f for ds in m.get('datasets', {}).values() for f in ds.get('files', {}).values()]
    entries += list(m.get('packs', {}).values())
    entries += [e for s in m.get('intraday', {}).values() for e in entries_of(s).values()]
    entries += [e for tf in (m.get('derivatives') or {}).get('files', {}) for e in derivatives.entries_of(m['derivatives'], tf)]
    return {e['key'][len(PREFIX) + 1:] for e in entries if str(e.get('key', '')).startswith(f'{PREFIX}/')}


class Publisher:
    def __init__(self, conn, store, n=None, clock=None, sleep=time.sleep, get=None, older=None, deep=None):
        self.conn, self.store, self.sleep = conn, store, sleep
        self.uploads = Uploads(store, n or threads())
        self.clock = clock or (lambda: dt.datetime.now(UTC))
        self.get = get or fetch
        self.older = {t for t in (older if older is not None else os.environ.get('ASSET_OLDER_TIMEFRAMES', OLDER_TIMEFRAMES)).split(',') if t in TIMEFRAMES}
        self.deep = {t for t in (deep if deep is not None else os.environ.get('ASSET_CONTRACT_OLDER_TIMEFRAMES', CONTRACT_OLDER)).split(',') if t in TIMEFRAMES}
        self.months = {tf: part_months(s) for tf, s in TIMEFRAMES.items()}
        self.written = self.bytes = self.read_rows = self.reread = 0
        self.ref_written = {}
        self.contracts = {}             # the coins with a perpetual contract (derivatives.py), read once a run

    # ---- one file ----------------------------------------------------------------------------------------------------
    def store_file(self, entry, key, body, sha):
        """Uploads a file under its content key unless its entry already names these bytes -> the key with assets/v1/."""
        full = f'{PREFIX}/{key}'
        if entry and entry.get('sha256') == sha and entry.get('key') == full:
            return full
        self.uploads.put(key, body, 'application/gzip')
        self.written += 1
        self.bytes += len(body)
        return full

    def rows(self, sql, params):
        out = self.conn.execute(sql, params).fetchall()
        self.read_rows += len(out)
        return out

    # ---- the daily candles -------------------------------------------------------------------------------------------
    def publish_price(self, a, m):
        code, units = a['code'], a['instrument']['units']
        rows = self.rows(DAILY_SQL, (a['key'],))
        datasets, packs = m.setdefault('datasets', {}), m.setdefault('packs', {})
        if not rows:
            datasets.pop('price', None)
            packs.pop('price', None)
            return
        old = datasets.get('price', {}).get('files', {})
        files, years = {}, {}
        for r in rows:
            years.setdefault(r[0][:4], []).append(r)
        for year, mine in years.items():
            body, sha = encode(price_doc(code, int(year), mine, units))
            key = self.store_file(old.get(year), content_key('price', code, year, sha), body, sha)
            files[year] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(mine), 'first': mine[0][0], 'last': mine[-1][0],
                           'stamp': f'rows={len(mine)};last={mine[-1][0]}'}
        datasets['price'] = {'files': files, 'data_through': rows[-1][0], 'first_year': int(min(years))}
        body, sha = encode({**price_doc(code, None, rows, units), 'dataset': 'price-pack'})
        key = self.store_file(packs.get('price'), content_key('pack', code, 'price', sha), body, sha)
        packs['price'] = {'key': key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows), 'first': rows[0][0], 'last': rows[-1][0]}

    # ---- one intraday series -----------------------------------------------------------------------------------------
    def merged(self, entry, key, tf, lo, hi, changed):
        """The part's rows from its published file before `changed` and the database from there on, or None when the
        file is gone or the result is not what the database counts for the part (then the whole part is read)."""
        doc = self.store.get_json(entry['key'][len(PREFIX) + 1:])
        if not doc or doc.get('columns') != INTRADAY_COLUMNS:
            return None
        kept = [r for r in zip(*(doc[c] for c in INTRADAY_COLUMNS)) if r[0] < changed]
        rows = kept + self.rows(BARS_SQL, (key, tf, changed, hi))
        n, first, last = self.conn.execute(COUNT_SQL, (key, tf, lo, hi)).fetchone()
        if not rows or (n, first, last) != (len(rows), rows[0][0], rows[-1][0]):
            self.reread += 1
            return None
        return rows

    def publish_series(self, a, tf, m, changed, full):
        """One timeframe of one asset. `changed`: the spans that were written, (first, last) candle (epoch seconds), or None; `full`: every
        part from the database."""
        code, key, months = a['code'], a['key'], self.months[tf]
        intraday = m.setdefault('intraday', {})
        old = intraday.get(tf) or {}
        first, last = self.conn.execute(BOUNDS_SQL, (key, tf)).fetchone()
        if first is None:
            intraday.pop(tf, None)
            return
        blocks = parts_between(first, last, months)
        wanted = blocks if tf in self.older_of(key) else blocks[-2:]
        had, empty, out = entries_of(old), set(old.get('empty', [])), {}
        for pid, lo, hi in wanted:
            e = had.get(pid)
            touched = min((max(first, lo) for first, last in changed or () if first < hi and last >= lo), default=None)
            if not (full or touched is not None or (e is None and pid not in empty)):
                if e:
                    out[pid] = e
                continue
            rows = None
            if e and not full and touched is not None and touched > lo:
                rows = self.merged(e, key, tf, lo, hi, touched)
            if rows is None:
                rows = self.rows(BARS_SQL, (key, tf, lo, hi))
            if not rows:
                empty.add(pid)
                continue
            empty.discard(pid)
            body, sha = encode(intraday_doc(code, tf, pid, rows, a['instrument']['units']))
            full_key = self.store_file(e, content_key('intraday', code, f'{tf}-{pid}', sha), body, sha)
            out[pid] = {'key': full_key, 'sha256': sha, 'bytes': len(body), 'rows': len(rows), 'first': iso(rows[0][0]),
                        'last': iso(rows[-1][0]), 'from': iso(lo), 'to': iso(hi), 'part': pid}
        ids = [pid for pid, _, _ in wanted]
        files = {name: out[pid] for name, pid in (('archive', ids[-2] if len(ids) > 1 else None), ('current', ids[-1])) if pid in out}
        if not out:
            intraday.pop(tf, None)
            return
        opening = [files[n] for n in ('archive', 'current') if n in files] or [out[max(out)]]
        calendar = CALENDARS[a['instrument']['calendar']]
        intraday[tf] = {
            'files': files, 'older': [out[pid] for pid in ids[:-2] if pid in out], 'empty': sorted(empty & set(ids)),
            'period': period_name(months), 'months': months, 'current': ids[-1],
            'bars_per_year': calendar['seconds_per_year'] // TIMEFRAMES[tf], 'timezone': calendar['timezone'],
            'utc_offset_seconds': calendar['utc_offset_seconds'],
            # first, last and rows are those of `files`, what a chart opens with (a stock's are its whole series)
            'first': opening[0]['first'], 'last': opening[-1]['last'], 'rows': sum(e['rows'] for e in opening),
            'history': {'first': iso(first), 'published_from': min(out.values(), key=lambda e: e['from'])['first'],
                        'parts': len(out), 'rows': sum(e['rows'] for e in out.values())}}

    def older_of(self, key):
        """The timeframes whose every part is published of an asset."""
        return self.older | (self.deep if key in self.contracts else set())

    # ---- one asset ---------------------------------------------------------------------------------------------------
    def publish_asset(self, a, m, changes, full):
        """Every file of the asset that changed, then its manifest (after its files are in the bucket)."""
        code = a['code']
        if full or DAILY in changes or 'price' not in m.get('datasets', {}):
            self.publish_price(a, m)
        for tf in TIMEFRAMES:
            self.publish_series(a, tf, m, changes.get(tf), full)
        if not m.get('intraday'):
            m.pop('intraday', None)
        if full or derivatives.due(self.conn, self.contracts.get(a['key']), m.get('derivatives'), self.clock().timestamp(), self.older_of(a['key'])):
            derivatives.publish(self, a, m, self.contracts.get(a['key']), TIMEFRAMES, parts_between, encode, iso)
        elif any(tf in changes for tf in board.STEPS):
            board.candles_anew(self, a, m, encode)
        m.update({'schema_version': SCHEMA_VERSION, 'format': FORMAT, 'ticker': code, 'kind': 'asset', 'instrument': a['instrument'],
                  'signature': signature(a['instrument'], self.older), 'generated_at': self.clock().isoformat()})
        self.uploads.wait()
        self.uploads.put(manifest_key(code), json.dumps(m, separators=(',', ':')).encode(), 'application/json')

    # ---- the reference files -----------------------------------------------------------------------------------------
    def publish_assets_ref(self, assets, manifests):
        rows = []
        for code, a in assets.items():
            m, i = manifests.get(code) or {}, a['instrument']
            price = m.get('datasets', {}).get('price', {})
            if not price:
                continue                                        # nothing published for it yet (a trial with ONLY)
            rows.append((code, i['name'], i['asset_class'].lower(), i['market']['name'], i['symbol'], i['venue'], i['pair'], i['quote'], i['calendar'],
                         i['categories'], i['rank'], min(f['first'] for f in price['files'].values()), price['data_through'],
                         [tf for tf in TIMEFRAMES if tf in m.get('intraday', {})], i['price_decimals'], (m.get('derivatives') or {}).get('contract')))
        rows.sort(key=lambda r: (r[10] is None, r[10] or 0, r[0]))
        doc = {'schema_version': SCHEMA_VERSION, 'columns': ASSET_COLUMNS, **columnar(rows, ASSET_COLUMNS),
               'ticker_means': 'the asset code CLASS:CODE (instrument_codes.json); symbol is the asset\'s own writing',
               'rank_means': 'the rank in the source\'s list when it was read (crypto: CoinMarketCap); null when the class has none',
               'first_means': 'the first and last daily candle (UTC day)',
               'pair_means': 'the pair the candles come from, as its exchange names it',
               'price_decimals_means': 'the decimals the source writes the pair\'s price with; null when it gives none',
               'contract_means': 'the perpetual contract whose figures are published beside the candles (derivatives.py); null when the coin has none'}
        body, _ = encode(doc)
        self.store.put(ref_key('assets'), body, 'application/gzip')
        self.ref_written['assets'] = body
        return len(rows)

    def index_refs(self, previous):
        """Every reference file also under its content key, the exact bytes of its fixed-key copy -> state.json `refs`."""
        out = {}
        for name in REF_NAMES:
            body = self.ref_written.get(name) or self.store.get_raw(ref_key(name))
            if body is None:
                continue
            doc, sha = json.loads(gzip.decompress(body)), hashlib.sha256(body).hexdigest()
            key = index_key('ref', name, sha)
            if (previous.get(name) or {}).get('sha256') != sha:
                self.store.put(key, body, 'application/gzip')
            out[name] = {'key': f'{PREFIX}/{key}', 'sha256': sha, 'bytes': len(body), 'rows': len(doc[doc['columns'][0]])}
        return out

    # ---- logos -------------------------------------------------------------------------------------------------------
    def logos_to_fetch(self, listed, chosen):
        """The assets whose logo this run asks for. Every chosen one when the index is absent or older than
        LOGO_MAX_AGE_DAYS; else the chosen ones the index has no answer for, neither a logo nor a note that none was
        found: a coin listed since, or the rest of the list after a trial of a few assets (2026-12-25: a trial of 3 coins
        wrote the index, and the first whole publication, finding one, asked for no logo of the other 483)."""
        index = self.store.get_json(ref_key('logos'))
        if not index or not index.get('generated_at') or \
                self.clock() - dt.datetime.fromisoformat(index['generated_at']) > dt.timedelta(days=LOGO_MAX_AGE_DAYS):
            return dict(chosen)
        answered = set(index.get('ticker', [])) | set(index.get('without', []))
        return {c: a for c, a in chosen.items() if c in listed and c not in answered}

    def publish_logos(self, assets, listed=None):
        """The logos of `assets` from their class's sources in order (logo_first.json names the source to try first for
        an asset whose first source gives an image that cannot be recognised). An image is uploaded when its bytes
        changed; an asset whose sources all fail keeps the logo it had. The index is the list of `listed`, every
        published asset: one not asked for in this run keeps its row, so a run for a few assets never shrinks it, and
        one that left the list leaves the index. `without` names the listed assets asked for with no logo found."""
        listed = assets if listed is None else listed
        old = self.store.get_json(ref_key('logos')) or {}
        known = {t: row for t, *row in zip(*(old.get(c, []) for c in ('ticker', 'file', 'sha256', 'source', 'fetched_at')))}
        none_before = set(old.get('without', []))
        first = json.loads((HERE / 'logo_first.json').read_text())['first']

        def one(a):
            sources = sorted(LOGO_SOURCES.get(a['instrument']['asset_class'], ()), key=lambda s: s[0] != first.get(a['code']))
            for source, url, column, ext, magic in sources:
                if a['source'].get(column) is None:
                    continue
                try:
                    body = self.get(url.format(a['source'][column]))
                except (urllib.error.URLError, TimeoutError, OSError):
                    continue
                if magic in body[:400] and len(body) <= LOGO_MAX_BYTES:
                    return body, ext, source
            return None

        with ThreadPoolExecutor(8) as ex:
            found = list(ex.map(one, assets.values()))
        now, rows, uploaded, kept, without = self.clock().isoformat(), [], 0, [], []
        hits = dict(zip(assets, found))
        for code in listed:
            if code not in hits:                                # not asked for in this run: what the index says stays
                if code in known:
                    rows.append((code, *known[code]))
                elif code in none_before:
                    without.append(code)
                continue
            if not hits[code]:
                if code in known:
                    rows.append((code, *known[code]))
                    kept.append(code)
                else:
                    without.append(code)
                continue
            body, ext, source = hits[code]
            sha, name = hashlib.sha256(body).hexdigest(), f'{folder(code)}.{ext}'
            if known.get(code, [None, None])[:2] != [name, sha]:
                self.uploads.put(f'logo/{name}', body, 'image/png' if ext == 'png' else 'image/svg+xml')
                uploaded += 1
            rows.append((code, name, sha, source, now))
        names = ['ticker', 'file', 'sha256', 'source', 'fetched_at']
        # generated_at is when every listed asset was last asked for: a run for a few keeps the date of the whole one
        whole = set(listed) <= set(hits) or not old.get('generated_at')
        body, _ = encode({'schema_version': SCHEMA_VERSION, 'columns': names, **columnar(rows, names), 'without': without,
                          'generated_at': now if whole else old['generated_at']})
        self.uploads.wait()                                     # the images before the index that names them
        self.store.put(ref_key('logos'), body, 'application/gzip')
        self.ref_written['logos'] = body
        log('logos', asked=len(assets), listed=len(listed), with_logo=len(rows), uploaded=uploaded, kept_after_failure=kept[:40], without=without[:40])

    # ---- a run -------------------------------------------------------------------------------------------------------
    def published(self):
        """The codes that have a manifest in the bucket."""
        return {k[len('manifest/'):-len('.json')].replace('/', ':') for k in self.store.list('manifest/') if k.endswith('.json')}

    def load_manifests(self, codes):
        with ThreadPoolExecutor(threads()) as ex:
            return dict(zip(codes, ex.map(lambda c: self.store.get_json(manifest_key(c)), codes)))

    def price_days(self):
        """{newest daily candle: how many published assets}, as the last run left them, one that found nothing new included."""
        return dict(Counter((m or {}).get('datasets', {}).get('price', {}).get('data_through') or '' for m in self.manifests.values()))

    def run(self, mode, only=None):
        """-> a summary. Exit codes are main's."""
        started = time.monotonic()
        if not self.conn.execute('SELECT pg_try_advisory_lock(hashtext(%s))', (RUN_LOCK,)).fetchone()[0]:
            log('skipped', why='another publication runs')
            return {'skipped': 'another publication runs'}
        try:
            return self._run(mode, only, started)
        finally:
            self.uploads.close()
            self.conn.execute('SELECT pg_advisory_unlock(hashtext(%s))', (RUN_LOCK,))

    def drop_cache(self):
        """The pages this run read, out of the database's memory (public.evict_file_cache, asset migrations 004 and 014): after the night's 1.9 million rows it stood at 1.8 GB
        for an hour and more, for the loader's own drop is refused while this run holds its lock. Never fails a run: the files are out already."""
        import psycopg
        try:
            for n in range(1, CACHE_TRIES + 1):
                r = self.conn.execute('SELECT public.evict_file_cache()').fetchone()[0]
                if r['evicted'] or n == CACHE_TRIES:
                    log('cache', tries=n, **r)
                    return
                self.sleep(CACHE_AGAIN_S)                       # the live service writes for a moment every 5 minutes; autovacuum takes a minute
        except psycopg.Error as e:                              # without the right, or before migration 014: as it was
            log('cache_failed', error=type(e).__name__)

    def _run(self, mode, only, started):
        if mode == 'daily' and self.conn.execute(LOCK_HELD_SQL, (LOADER_LOCK,)).fetchone()[0]:
            log('skipped', why='a loader runs')                 # its series are whole only when it has ended
            return {'skipped': 'a loader runs'}
        state = self.store.get_json('state.json') or {}
        head = self.conn.execute(HEAD_SQL).fetchone()[0]
        assets, left = read_assets(self.conn)
        if left:
            log('left_out', assets=len(left), why=left)
        chosen = {c: a for c, a in assets.items() if not only or c in only}
        self.contracts = derivatives.contracts(self.conn)
        if mode == 'logos':
            self.publish_logos(chosen, assets)
            refs = self.index_refs(state.get('refs') or {})
            if state:
                self.store.put('state.json', json.dumps({**state, 'refs': refs}, separators=(',', ':')).encode(), 'application/json')
            return {'logos': len(chosen)}
        # `deep` stands beside `parts`, not in it: another one there writes every asset again, and it concerns the coins with a contract alone (derivatives.due `depth`)
        parts = {'bars': PART_BARS, 'older': sorted(self.older)}
        everything = mode == 'backfill' or state.get('format') != FORMAT or state.get('parts') != parts or state.get('seen_load') is None
        changes = {}
        if not everything:
            for key, tf, first, last in self.conn.execute(CHANGES_SQL, (state['seen_load'], [DAILY, *TIMEFRAMES])).fetchall():
                changes.setdefault(key, {}).setdefault(tf, []).append((first, math.inf if last is None else last))
        before = self.published()
        manifests = self.manifests = self.load_manifests(sorted(before | set(chosen)))
        gone = sorted(before - set(assets)) if not only else []
        todo, why = [], {}
        for code, a in chosen.items():
            m = manifests.get(code)
            reason = 'all' if everything else 'new' if not m else 'pairs' if m.get('signature') != signature(a['instrument'], self.older) \
                else 'candles' if a['key'] in changes else 'name' if m.get('instrument') != a['instrument'] \
                else 'derivatives' if derivatives.due(self.conn, self.contracts.get(a['key']), m.get('derivatives'), self.clock().timestamp(), self.older_of(a['key'])) else None
            if reason:
                todo.append((a, reason))
                why[reason] = why.get(reason, 0) + 1
        # a logo is asked for an asset that is published or about to be: one without candles would stay due every hour
        will_be = before | {a['code'] for a, _ in todo}
        logos_due = self.logos_to_fetch(assets, {c: a for c, a in chosen.items() if c in will_be})
        if not todo and not gone and not logos_due:
            if state and not only and head != state.get('seen_load'):
                # log rows that change no published file (a derived week, a series that failed): they are seen, and
                # finished_at stays, so no reader takes this for a new publication
                self.store.put('state.json', json.dumps({**state, 'seen_load': head}, separators=(',', ':')).encode(), 'application/json')
            log('nothing_new', assets=len(assets), seen_load=head if state and not only else state.get('seen_load'))
            return {'nothing_new': True}
        log('planning', mode=mode, assets=len(assets), todo=len(todo), why=why, gone=gone[:40], head=head, seen_load=state.get('seen_load'))
        replaced = set()
        for n, (a, reason) in enumerate(todo, 1):
            code = a['code']
            m = manifests.get(code) or {}
            was = named_keys(m)
            full = reason in ('all', 'new', 'pairs')
            self.publish_asset(a, m, {} if full or reason in ('name', 'derivatives') else changes.get(a['key'], {}), full)
            manifests[code] = m
            replaced |= was - named_keys(m)
            if n % 25 == 0 or n == len(todo):
                log('progress', done=n, of=len(todo), files_written=self.written, megabytes=round(self.bytes / 1e6, 1), rows_read=self.read_rows,
                    seconds=round(time.monotonic() - started, 1))
        self.uploads.wait()                                     # every manifest before the list and state.json
        for code in gone:
            replaced |= named_keys(manifests.get(code)) | {manifest_key(code)}
            manifests.pop(code, None)
        listed = self.publish_assets_ref({c: a for c, a in assets.items() if c in manifests}, manifests)
        logos_due = {c: a for c, a in logos_due.items() if c in manifests}     # a logo only of an asset that is published
        if logos_due:
            self.publish_logos(logos_due, {c: a for c, a in assets.items() if c in manifests})
        refs = self.index_refs(state.get('refs') or {})
        replaced |= {e['key'][len(PREFIX) + 1:] for n, e in (state.get('refs') or {}).items() if e.get('key') != (refs.get(n) or {}).get('key')}
        through = max(self.price_days(), default='') or None
        finished = self.clock()
        new = {'schema_version': SCHEMA_VERSION, 'format': FORMAT, 'parts': parts, 'deep': sorted(self.deep), 'finished_at': finished.isoformat(), 'price_through': through,
               'seen_load': state.get('seen_load') if only else head, 'assets': listed, 'left_out': left, 'refs': refs,
               'run': {'mode': mode, 'todo': len(todo), 'why': why, 'gone': len(gone), 'files_written': self.written, 'bytes': self.bytes,
                       'rows_read': self.read_rows, 'parts_read_whole_after_a_count': self.reread,
                       'seconds': round(time.monotonic() - started, 1)}}
        self.store.put('state.json', json.dumps(new, separators=(',', ':')).encode(), 'application/json')
        log('published', **new['run'], assets=listed, price_through=through, seen_load=new['seen_load'])
        self.drop_cache()                                       # before the wait below, which holds the lock for minutes more
        if replaced:
            wait = float(os.environ.get('ASSET_DELETE_AFTER_SECONDS') or DELETE_AFTER_SECONDS)
            self.sleep(wait)                                    # no reader still holds a link to a replaced file
            failed = self.store.delete(sorted(replaced))
            log('deleted_replaced', keys=len(replaced), not_deleted=len(failed))
        return new['run']


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (asset-publisher)'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(LOGO_MAX_BYTES + 1)


# ---- verify and cleanup ------------------------------------------------------------------------------------------------

def verify(conn, store, only=None):
    """Every published file against the database, candle by candle -> the list of differences."""
    assets, _ = read_assets(conn)
    problems, files, candles = [], 0, 0
    held = store.get_json('state.json') or {}
    older, deep = set((held.get('parts') or {}).get('older', [])), set(held.get('deep', []))
    with_candles = []
    contracts = derivatives.contracts(conn)

    def same(what, entry, rows, columns):
        nonlocal files, candles
        body = store.get_raw(entry['key'][len(PREFIX) + 1:])
        files += 1
        if body is None:
            return problems.append(f'{what}: the file is not in the bucket')
        if hashlib.sha256(body).hexdigest() != entry['sha256'] or len(body) != entry['bytes']:
            return problems.append(f'{what}: the bytes are not the ones its manifest names')
        doc = json.loads(gzip.decompress(body))
        got = [tuple(r) for r in zip(*(doc[c] for c in columns))]
        candles += len(got)
        if got != [tuple(r) for r in rows]:
            at = next((i for i, (x, y) in enumerate(zip(got, rows)) if tuple(x) != tuple(y)), min(len(got), len(rows)))
            problems.append(f'{what}: {len(got)} candles published, {len(rows)} in the database; the first difference at row {at}')

    for code, a in assets.items():
        if only and code not in only:
            continue
        m = store.get_json(manifest_key(code))
        if not m:
            problems.append(f'{code}: no manifest')
            continue
        problems += derivatives.differences(conn, store, a, m, contracts.get(a['key']))
        daily = conn.execute(DAILY_SQL, (a['key'],)).fetchall()
        if daily:
            with_candles.append(code)
        price = m.get('datasets', {}).get('price', {}).get('files', {})
        for year in sorted({r[0][:4] for r in daily} | set(price)):
            mine = [r for r in daily if r[0][:4] == year]
            if year not in price:
                problems.append(f'{code} price {year}: {len(mine)} candles in the database, no file')
            else:
                same(f'{code} price {year}', price[year], mine, COLUMNS)
        if 'price' in m.get('packs', {}):
            same(f'{code} price pack', m['packs']['price'], daily, COLUMNS)
        elif daily:
            problems.append(f'{code}: no price pack')
        for tf, seconds in TIMEFRAMES.items():
            series = m.get('intraday', {}).get(tf)
            first, last = conn.execute(BOUNDS_SQL, (a['key'], tf)).fetchone()
            if first is None or not series:
                if (first is None) != (not series):
                    problems.append(f'{code} {tf}: ' + ('files without candles' if series else 'candles without files'))
                continue
            if series['current'] != parts_between(last, last, series['months'])[0][0]:
                problems.append(f"{code} {tf}: the current part is {series['current']}, the newest candle is in another")
            named, blocks = entries_of(series), parts_between(first, last, series['months'])
            for pid, lo, hi in (blocks if tf in older or tf in deep and a['key'] in contracts else blocks[-2:]):
                if pid in named:
                    same(f'{code} {tf} {pid}', named.pop(pid), conn.execute(BARS_SQL, (a['key'], tf, lo, hi)).fetchall(), INTRADAY_COLUMNS)
                elif conn.execute(COUNT_SQL, (a['key'], tf, lo, hi)).fetchone()[0]:
                    problems.append(f'{code} {tf} {pid}: candles in the database, no file')
            if named:
                problems.append(f'{code} {tf}: parts that should not be published: {sorted(named)}')
    listed = (store.get_json(ref_key('assets')) or {}).get('ticker', [])
    if not only and sorted(listed) != sorted(with_candles):
        problems.append(f'ref/assets lists {len(listed)} assets, {len(with_candles)} of the catalog have daily candles and a manifest')
    log('verified', files=files, candles=candles, problems=len(problems))
    return problems


def cleanup(store, now=None):
    """Deletes the objects under assets/v1/ that no manifest and no index names, older than GC_GRACE_SECONDS."""
    now = now or dt.datetime.now(UTC)
    listing = store.list()
    state = store.get_json('state.json') or {}
    keep = {'state.json', *(ref_key(n) for n in REF_NAMES)} | {e['key'][len(PREFIX) + 1:] for e in (state.get('refs') or {}).values()}
    logos = store.get_json(ref_key('logos')) or {}
    keep |= {f'logo/{f}' for f in logos.get('file', [])}
    for key in listing:
        if key.startswith('manifest/') and key.endswith('.json'):
            keep.add(key)
            keep |= named_keys(store.get_json(key))
    old = [k for k, (at, _) in listing.items() if k not in keep and (now - at).total_seconds() > GC_GRACE_SECONDS]
    failed = store.delete(sorted(old))
    log('cleanup', objects=len(listing), named=len(keep), deleted=len(old) - len(failed), not_deleted=len(failed))
    return old


def neighbours(store):
    """Per top folder of the bucket (assets/ is this job's, v1/ the stock files'): objects, bytes, the newest change and
    a digest of every (key, bytes, etag) -> {folder: {...}}. Two equal digests: nothing in the folder changed between."""
    groups = {}
    for key, size, etag, at in store.everything():
        g = groups.setdefault(key.split('/', 1)[0], {'objects': 0, 'bytes': 0, 'newest': None, 'lines': []})
        g['objects'] += 1
        g['bytes'] += size
        g['newest'] = at if g['newest'] is None or at > g['newest'] else g['newest']
        g['lines'].append(f'{key}\t{size}\t{etag}')
    out = {name: {'objects': g['objects'], 'bytes': g['bytes'], 'newest': g['newest'].isoformat() if g['newest'] else None,
                  'digest': hashlib.sha256('\n'.join(sorted(g['lines'])).encode()).hexdigest()[:24]} for name, g in sorted(groups.items())}
    log('neighbours', folders=out)
    return out


MODES = ('daily', 'backfill', 'logos', 'verify', 'cleanup', 'neighbours')


# ---- the hourly run tells when it is in trouble (EXEC-CRYPTO-PAGES UD706, the user 2026-12-25: "Setuju semua usulan") -------------
NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)      # seconds between the tries: about 3 minutes, telegram-monitor's wake (ERRORS M662, one schedule in every sender)
NOTIFY_SOURCE = 'Asset_Publish'         # apps/telegram-monitor parse_asset_publish: one fixed shape per event
LATE_S, REPEAT_S = 3 * 3600, 6 * 3600   # no run ended for this long: late; a failure that goes on is told again after this long
RUN_KEY, ALERT_KEY = 'run.json', 'alert.json'    # under assets/v1/: when the last run ended; the trouble told and not yet over
PRICES_KEY = 'alert-prices.json'        # the day whose prices were told missing and have not come
PRICES_BY_S, PRICES_ENOUGH = 2 * 3600, 0.9       # yesterday's daily candles are here by 02:00 UTC (09:00 WIB); a few coins are always silent (UD964)


def notify(event, details, now=None):
    """One message through telegram-monitor (it wakes from sleep: the waits cover about 3 minutes). Never raises: a run does
    not fail for a message. Without the two variables nothing is sent and the log says so."""
    url, secret = os.environ.get('TELEGRAM_NOTIFY_URL', '').strip(), os.environ.get('TELEGRAM_NOTIFY_SECRET', '').strip()
    if not url or not secret:
        log('notice_skipped', notice=event)
        return False
    name = f"asset-publish-{event}-{dt.datetime.fromtimestamp(now or time.time(), dt.timezone.utc).strftime('%Y%m%dT%H%M%S')}"
    body = json.dumps({'source_table': NOTIFY_SOURCE, 'execution_id': name, 'details': {'event': event, **details}}).encode()
    for attempt in range(len(NOTIFY_RETRY_DELAYS) + 1):
        try:
            request = urllib.request.Request(url, data=body, method='POST', headers={'Content-Type': 'application/json', 'X-Notify-Secret': secret})
            with urllib.request.urlopen(request, timeout=20):
                log('notice_sent', id=name)
                return True
        except Exception as e:  # noqa: BLE001 - the class only: the request holds the secret
            log('notice_failed', notice=event, error=type(e).__name__)
            if attempt < len(NOTIFY_RETRY_DELAYS):
                time.sleep(NOTIFY_RETRY_DELAYS[attempt])
    return False


class Watch:
    """The scheduled run's own watch. A run that ends writes when (run.json); a run that starts and finds the last one ended
    LATE_S ago or more says `late` (runs left out or not started); a run that raises says `failed`, again only after REPEAT_S
    while it goes on; the first run that ends after either says `recovered`. What was told is kept in the bucket
    (alert.json), so the next run knows; when the bucket itself cannot be read the failure is told without that memory.
    It does not cover a job that never starts again: nothing runs to tell."""

    def __init__(self, store, tell=notify, clock=time.time):
        self.store, self.tell, self.clock = store, tell, clock

    @staticmethod
    def wib(t):
        return dt.datetime.fromtimestamp(t, dt.timezone(dt.timedelta(hours=7))).strftime('%Y-%m-%d %H:%M')

    def _alert(self):
        try:
            return self.store.get_json(ALERT_KEY)
        except Exception:  # noqa: BLE001 - the bucket is what fails: told without the memory
            return None

    def _keep(self, alert):
        try:
            self.store.put(ALERT_KEY, json.dumps(alert, separators=(',', ':')).encode(), 'application/json')
        except Exception as e:  # noqa: BLE001
            log('watch_not_kept', error=type(e).__name__)

    def started(self):
        now = self.clock()
        try:
            last = (self.store.get_json(RUN_KEY) or {}).get('ended')
        except Exception:  # noqa: BLE001 - the run itself will fail on the bucket and say so
            return
        if not isinstance(last, (int, float)) or now - last < LATE_S or self._alert():
            return                                           # on time, a first run ever, or a trouble told already
        if self.tell('late', {'since': self.wib(last), 'hours': int((now - last) // 3600)}, now):
            self._keep({'event': 'late', 'since': last, 'told': now, 'runs': 0})

    def failed(self, error):
        now, alert = self.clock(), self._alert() or {}
        since, runs = (alert.get('since', now), alert.get('runs', 0) + 1) if alert.get('event') == 'failed' else (now, 1)
        told = alert.get('told') if alert.get('event') == 'failed' else None
        if told is None or now - told >= REPEAT_S:
            told = now if self.tell('failed', {'since': self.wib(since), 'error': re.sub(r'[^A-Za-z]', '', type(error).__name__)[:60] or 'Error', 'runs': runs}, now) else told
        self._keep({'event': 'failed', 'since': since, 'told': told, 'runs': runs})

    def ended(self):
        now, alert = self.clock(), self._alert()
        self.store.put(RUN_KEY, json.dumps({'ended': now}, separators=(',', ':')).encode(), 'application/json')
        if alert and alert.get('told') is not None and self.tell('recovered', {'since': self.wib(alert['since']), 'after': alert['event']}, now):
            self.store.delete([ALERT_KEY])
        elif alert and alert.get('told') is None:
            self.store.delete([ALERT_KEY])                   # a failure nobody was told of: nothing to take back

    def prices(self, days):
        """Yesterday's daily candles, which asset-price-cron writes at 00:10 and 00:50 UTC and reports only when it ends: told once a day when they are not there by 09:00 WIB
        (that job did not run, or stopped), and once when they are (UD964, the user 2026-12-28: "Setuju semua saran, kerjakan"). `days`: {newest daily candle: how many coins}."""
        now = self.clock()
        day = dt.datetime.fromtimestamp(now - 86400, dt.timezone.utc).strftime('%Y-%m-%d')
        there, of = sum(n for d, n in days.items() if d >= day), sum(days.values())
        told = (self.store.get_json(PRICES_KEY) or {}).get('day')
        if of and there >= PRICES_ENOUGH * of:
            if told and self.tell('prices_back', {'day': day, 'there': there, 'of': of}, now):
                self.store.delete([PRICES_KEY])
        elif of and now % 86400 >= PRICES_BY_S and told != day and self.tell('prices_late', {'day': day, 'there': there, 'of': of}, now):
            self.store.put(PRICES_KEY, json.dumps({'day': day}, separators=(',', ':')).encode(), 'application/json')


def main(argv):
    import psycopg
    modes = [m.strip() for m in (argv[1] if len(argv) > 1 else os.environ.get('ASSET_PUBLISH_MODE') or 'daily').split(',') if m.strip()]
    if not modes or any(m not in MODES for m in modes):
        raise SystemExit(f'unknown mode in {modes!r}; the modes are {MODES}')
    only = {c.strip() for c in os.environ.get('ASSET_PUBLISH_ONLY', '').split(',') if c.strip()} or None
    store, conn = Store(), None
    # the scheduled run alone is watched (UD706); a run in another mode is started by hand and read by who started it
    watch = Watch(store) if modes == ['daily'] and not only else None
    if watch:
        watch.started()
    try:
        for mode in modes:
            started = time.monotonic()
            if mode == 'neighbours':
                neighbours(store)
            elif mode == 'cleanup':
                cleanup(store)
            else:
                for attempt in range(10):                       # private DNS needs a few seconds after a start
                    if conn is not None:
                        break
                    try:
                        conn = psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, connect_timeout=10)
                    except psycopg.OperationalError:
                        if attempt == 9:
                            raise SystemExit('the database cannot be reached') from None
                        time.sleep(3)
                if mode == 'verify':
                    problems = verify(conn, store, only)
                    for p in problems[:200]:
                        log('difference', what=p)
                    if problems:
                        return 1
                else:
                    publisher = Publisher(conn, store)
                    summary = publisher.run(mode, only)
                    if watch and not (summary or {}).get('skipped'):
                        watch.ended()                       # a run left out for a loader or another run has not ended: it counts towards `late`
                        watch.prices(publisher.price_days())
            log('mode_done', mode=mode, seconds=round(time.monotonic() - started, 1))
    except BaseException as e:
        if watch and not isinstance(e, KeyboardInterrupt):
            watch.failed(e)
        raise
    finally:
        if conn is not None:
            conn.close()
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
