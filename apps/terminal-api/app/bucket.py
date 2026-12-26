"""Private bucket terminal-display: manifests are read server-side (cached briefly); data files are only ever handed
out as short-lived presigned GET URLs for one exact key."""
import gzip
import hashlib
import json
import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

PREFIX = 'v1'
# EXEC-CRYPTO-PAGES T2 (user go 2026-12-25): the second shelf of the same bucket, written by apps/asset-publisher: the
# instruments that are not IDX securities (crypto first). It has its own state.json, manifests, reference files and logos,
# in the stock shelf's form; a Bucket reads one shelf (its `prefix`). Which shelf a code belongs to is its form (ASSET).
ASSETS_PREFIX = 'assets/v1'
# the code rules of apps/edge-bff/catalog/instrument_codes.json (scripts/tests/test_instrument_codes.py holds every copy
# equal): an IDX code, and an asset's CLASS:CODE, whose files stand under CLASS/CODE
TICKER = re.compile(r'^[A-Z0-9]{1,12}$')
ASSET = re.compile(r'^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$')
# EXEC-SCREENER (P1 a, user 2026-10-28): `xsection` is the index of the run's cross-sectional files (xsection_index).
# EXEC-MU-RUNTIME T5 (user 2026-10-28, option A): `refs` is the index of the run's reference files (refs_index).
# EXEC-MULTI-TIMEFRAME F1 (user go 2026-12-07): `intraday` is, per published intraday-{tf} file, its newest session with
# bars and its bars per year (intraday_index); additive, a reader of the older fields is unaffected.
# EXEC-TRADE-FLOW-IND: `trade_flow_through`, the newest date of the published trade flow (None before the publisher
# writes it, or before its table exists); additive.
STATE_FIELDS = ('finished_at', 'price_through', 'broker_through', 'broker_behind_sessions', 'xsection', 'refs',
                'intraday', 'trade_flow_through')
ASKED_KEPT = 500    # the tickers asked for lately, read first after a publication
MAX_CACHED = 4000   # manifests (a few KB each) and the logo index: a few MB at most
XSECTION_NAME = re.compile(r'^[a-z0-9][a-z0-9_-]{0,31}$')
XSECTION_FIELDS = ('key', 'sha256', 'bytes', 'rows', 'as_of')
REF_NAME = XSECTION_NAME
REF_FIELDS = ('key', 'sha256', 'bytes', 'rows')
SHA256 = re.compile(r'^[0-9a-f]{64}$')
INTRADAY_TIMEFRAME = re.compile(r'^[0-9]{1,3}[mh]$')    # main.py BundleRequest.timeframe's pattern
ISO_DATE = re.compile(r'^[0-9]{4}-[0-9]{2}-[0-9]{2}$')


# ERRORS M661 (EXEC-WAKE-FIXES, the user 2026-12-13): a state.json read that fails is tried again after this many
# seconds, not after manifest_cache_seconds: the old state was kept silently for a minute (or for as long as the reads
# failed) and a process served an old publication beside a newer one in the other process
STATE_RETRY_SECONDS = 5
AHEAD_THREADS = 6    # read_ahead(): a shelf's manifests read at the same time after a publication
KEPT_ROUNDS = 3      # keep(): a request reads the state itself only when the thread has missed this many rounds
log = logging.getLogger('terminal-api')
BODY_CACHE_BYTES = 16 * 1024 * 1024   # the small files kept by content per process (about 950 logos of 3-7 KB today)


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


# ERRORS M1160: a read the bucket cancels in passing is asked again here, within the request that waits for it: it answered
# 503 (a stock's manifest, a logo: five on 2026-12-25) or left an old publication in the process. Short waits, and none
# once RETRY_WITHIN seconds have passed since the first ask: botocore has by then asked a hung read again by itself, and
# a reader behind it has its own time limit (edge-bff: 30 s).
RETRY_DELAYS = (0.25, 0.75, 1.5)
RETRY_WITHIN = 6.0


def retried(call, sleep=None):
    """call(), again after each of RETRY_DELAYS while it fails in passing (`transient`) and time is left."""
    started = time.monotonic()
    for delay in (*RETRY_DELAYS, None):
        try:
            return call()
        except Exception as e:  # noqa: BLE001 - only what asking again may mend is asked again
            if delay is None or not transient(e) or time.monotonic() - started + delay > RETRY_WITHIN:
                raise
            code, status = answer_of(e) or ('', None)               # no key, no text of the answer
            log.warning(json.dumps({'event': 'bucket_retry', 'error': type(e).__name__, 'code': code, 'status': status, 'wait_s': delay}))
            (sleep or time.sleep)(delay)


class Bodies:
    """Bytes kept by their sha256, the least recently used dropped past `limit` bytes. A sha256 names one content for
    good, so nothing here goes stale; the routes run in threads, hence the lock."""

    def __init__(self, limit):
        self.limit, self.size, self.kept, self.lock = limit, 0, {}, threading.Lock()

    def get(self, sha):
        with self.lock:
            body = self.kept.pop(sha, None)
            if body is not None:
                self.kept[sha] = body                       # newest last
            return body

    def put(self, sha, body):
        if len(body) > self.limit:
            return
        with self.lock:
            self.size += len(body) - len(self.kept.pop(sha, b''))
            self.kept[sha] = body
            while self.size > self.limit:
                self.size -= len(self.kept.pop(next(iter(self.kept))))


def _count(v, least):
    return isinstance(v, int) and not isinstance(v, bool) and v >= least


def content_index(raw, family, fields, prefix=PREFIX):
    """The well-formed entries of a state.json index of content-addressed files of one key family: {name: entry} whose
    name matches XSECTION_NAME and whose key is <prefix>/<family>/<name>.<first 16 hex of its sha256>.json.gz (the publisher's
    content_key for a file without a ticker, never overwritten), with sha256 64 lowercase hex, whole bytes >= 1 and rows
    >= 0; each entry keeps exactly `fields` (an `as_of` field: a string of at most 64 characters, else null). Anything
    else is left out, so a route never presigns a key outside the family or names a file it would refuse. None when
    `raw` is not an index (a publisher before the index existed)."""
    if not isinstance(raw, dict):
        return None
    out = {}
    for name, e in raw.items():
        if not (isinstance(name, str) and XSECTION_NAME.fullmatch(name) and isinstance(e, dict)):
            continue
        key, sha, size, rows = (e.get(k) for k in ('key', 'sha256', 'bytes', 'rows'))
        own_key = rf'{re.escape(prefix)}/{family}/{re.escape(name)}\.([0-9a-f]{{16}})\.json\.gz'
        m = re.fullmatch(own_key, key) if isinstance(key, str) else None
        if not (m and isinstance(sha, str) and SHA256.fullmatch(sha) and sha[:16] == m.group(1) and _count(size, 1)
                and _count(rows, 0)):
            continue
        entry = {'key': key, 'sha256': sha, 'bytes': size, 'rows': rows}
        if 'as_of' in fields:
            as_of = e.get('as_of')
            entry['as_of'] = as_of if isinstance(as_of, str) and len(as_of) <= 64 else None
        out[name] = {k: entry[k] for k in fields}
    return out


def xsection_index(raw):
    """EXEC-SCREENER (P1 a): state.json `xsection` = {name: {key, sha256, bytes, rows, as_of}}, the cross-sectional
    files of the publication (written by the publisher before state.json, content-addressed keys
    v1/xsection/<name>.<first 16 hex of sha256>.json.gz that are never overwritten). This is the index /state shows
    and /xsection grants from: only well-formed entries, each with exactly those five fields, so /state never names a
    file /xsection would refuse and a key outside the xsection family is never presigned. The publisher keeps exactly
    these entries when it carries the index forward and cleans up (publisher.py xsection_entries, collect_garbage; its
    tests hold the two rules equal). None when state.json holds no index (a publisher before the xsection writer)."""
    return content_index(raw, 'xsection', XSECTION_FIELDS)


# EXEC-RADAR R5, EXEC-OVERVIEW: the EDGE pages whose files the publisher builds (publisher.py PAGES); each is served by
# GET/POST /<family> to the EDGE gateway key and the services main.py PAGE_FILE_SERVICES names (EXEC-BROKER-PNL UD132)
PAGE_FAMILIES = ('radar', 'overview', 'watchlist', 'sector', 'corp_actions', 'broker_pnl', 'leaderboard',
                 'volatile')   # EXEC-WATCHLIST: the
# Watchlist's daily file; EXEC-SECTOR-ANALYSIS (user go 2026-11-26): the Sector Analysis files, served as the Overview's;
# EXEC-CORP-ACTION (user go 2026-11-30): the Corporate Actions file; EXEC-BROKER-PNL (user go 2026-12-05): the Broker P&L
# files; EXEC-LEADERBOARD (user go 2026-12-07): the Leaderboard files (leaderboard-day, leaderboard-nonreg); UD664 (user go
# 2026-12-26): the bars of EDGE Volatile's Market temperature (volatile-levels), no page of its own


def page_index(raw, family):
    """state.json `<family>` = {name: {key, sha256, bytes, rows, as_of}}, a page's files under content keys
    v1/<family>/<name>.<first 16 hex of sha256>.json.gz, validated by the same rules (content_index). Never part of
    /state (STATE_FIELDS): only GET/POST /<family>, for the callers main.py page_caller admits, read it (Bucket.page)."""
    return content_index(raw, family, XSECTION_FIELDS)


def radar_index(raw):
    return page_index(raw, 'radar')


def refs_index(raw, prefix=PREFIX):
    """EXEC-MU-RUNTIME T5: state.json `refs` = {name: {key, sha256, bytes, rows}}, the publication's reference files
    (tickers, brokers, logos) under content keys v1/ref/<name>.<first 16 hex of sha256>.json.gz, validated by the same
    rules as xsection_index (content_index). /state shows it and /reference/{name} presigns from it; the fixed keys
    v1/ref/<name>.json.gz, which the publisher keeps writing for old readers, are the fallback while a publication has
    no index (None) or the index lacks the name. `prefix`: the shelf the index belongs to (a key of another shelf is
    left out, as any key outside the family)."""
    return content_index(raw, 'ref', REF_FIELDS, prefix)


def intraday_index(raw):
    """EXEC-MULTI-TIMEFRAME F1 (user go 2026-12-07, UD175 B): state.json `intraday` = {timeframe: {through,
    bars_per_year, window_bars}}, one entry per intraday-{tf} cross-sectional file of the publication (its xsection entry
    is the file itself): `through` the newest session with bars in it (its `as_of`), `bars_per_year` the annualisation the
    file carries (public.intraday_bars_per_year, written into the file's header too), `window_bars` (F3) the bars per
    ticker the file holds at most (its header's window_bars; the Screener's catalog names it). Only timeframes matching
    INTRADAY_TIMEFRAME; `through` a YYYY-MM-DD string, else null; `bars_per_year` and `window_bars` whole numbers >= 1,
    else null; any other field is left out. Names no key and grants nothing. None when state.json holds no such field (a
    publisher before F1)."""
    if not isinstance(raw, dict):
        return None
    out = {}
    for tf, e in raw.items():
        if not (isinstance(tf, str) and INTRADAY_TIMEFRAME.fullmatch(tf) and isinstance(e, dict)):
            continue
        through, per_year = e.get('through'), e.get('bars_per_year')
        window = e.get('window_bars')
        out[tf] = {'through': through if isinstance(through, str) and ISO_DATE.fullmatch(through) else None,
                   'bars_per_year': per_year if _count(per_year, 1) else None,
                   'window_bars': window if _count(window, 1) else None}
    return out


class Bucket:
    prefix = PREFIX                                         # the stock shelf, unless __init__ names another
    _state = None                                           # the last state.json read (state())
    _keeper = None                                          # the thread that reads it (keep())
    _ahead = (None, {})                                     # read_ahead(): (publication, {key: (ETag, bytes)}), one value: never half of a new one
    _asked = ()                                             # the tickers asked for lately, oldest first

    def __init__(self, settings, prefix=PREFIX, s3=None):
        """One shelf of the bucket (`prefix`); `s3`: the client of another shelf's Bucket, shared (the same bucket)."""
        self.name, self.prefix = settings.bucket_name, prefix
        if s3 is None:
            import boto3
            from botocore.config import Config
            s3 = boto3.client(
                's3', endpoint_url=settings.bucket_endpoint, region_name=settings.bucket_region,
                aws_access_key_id=settings.bucket_access_key_id,
                aws_secret_access_key=settings.bucket_secret_access_key,
                config=Config(s3={'addressing_style': 'virtual'}, signature_version='s3v4', retries={'max_attempts': 3},
                              max_pool_connections=32))     # the requests' reads beside every shelf's read_ahead()
        self.s3 = s3
        self.cache_seconds = settings.manifest_cache_seconds
        self._cache = {}
        self._bodies = Bodies(BODY_CACHE_BYTES)             # small files by their sha256 (logo)
        self._version, self._checked = None, None

    def _get(self, key):
        """The bytes of one object, the one place this service reads the bucket: asked again in passing (`retried`), the
        body's read with it; the bucket's NoSuchKey goes to the caller at once."""
        return retried(lambda: self.s3.get_object(Bucket=self.name, Key=key)['Body'].read())

    def _fresh(self):
        """EXEC-TERMINAL-SPEED step 4: the cache holds until the publisher finishes a run (state.json `finished_at`),
        checked at most every cache_seconds; the bucket is in another region (sin vs sfo), so a manifest read costs ~1 s
        and is now paid once per publication instead of once a minute per ticker.

        ERRORS M1170: while keep() reads the state in the background no request reads it: a request reads it itself only
        when nothing was read yet, or when the last read is KEPT_ROUNDS rounds old (the thread is gone)."""
        limit = self.cache_seconds * (KEPT_ROUNDS if self._keeper is not None else 1)
        if self._checked is None or time.monotonic() - self._checked >= limit:
            self._read_state()

    def keep(self):
        """ERRORS M1170 (the user 2026-12-26: "saya merasa sekarang load asset malah tambah lama, baik untuk saham dan
        crypto"): this shelf's state.json is read once now and then every cache_seconds by a thread of its own, so no
        request waits for the bucket's region to learn which publication is current. Returns the end of it (the
        process's shutdown). A shelf added later is kept the same way (main.py lifespan). After each new publication the
        shelf's manifests are read as well (read_ahead)."""
        stop = threading.Event()
        pool = ThreadPoolExecutor(AHEAD_THREADS, thread_name_prefix=f'manifests {self.prefix}')

        def rounds():
            while True:
                try:
                    wait = self._read_state()
                except Exception:  # noqa: BLE001 - the thread outlives anything a round meets
                    log.exception(json.dumps({'event': 'state_keeper_failed', 'prefix': self.prefix}))
                    wait = self.cache_seconds
                if self._version is not None and self._version != self._ahead[0] and not stop.is_set():
                    try:
                        self.read_ahead(pool)
                    except Exception as e:  # noqa: BLE001 - a request reads what is not here, and the next round tries again
                        code, status = answer_of(e) or ('', None)
                        log.warning(json.dumps({'event': 'manifests_ahead_failed', 'prefix': self.prefix, 'error': type(e).__name__,
                                                'code': code, 'status': status}))
                if stop.wait(wait):
                    return
        self._keeper = threading.Thread(target=rounds, name=f'state {self.prefix}', daemon=True)
        self._keeper.start()

        def end():
            stop.set()
            self._keeper = None
            pool.shutdown(wait=False, cancel_futures=True)
        return end

    def read_ahead(self, pool):
        """UD718, ERRORS M1173 (the user 2026-12-26: "Dari HYPEUSDT ke BBCA lambat.. tidak secepat dari BBCA ke ANTM"): the
        first opening of a ticker after each publication, and after each start of this process, waited 0.4 s and more for its
        manifest from the bucket's region. Now the shelf's manifests are read once after a publication, `pool` at a time, and a
        request only reads one that is not here yet. Which there are is the bucket's own list, so a new instrument, class or
        shelf needs nothing here; one whose ETag has not changed is kept, not read again. The bytes are kept, not the parsed
        manifest (a few MB for all of them); the ones asked for lately are read first."""
        version, base, had, now = self._version, f'{self.prefix}/manifest/', self._ahead[1], {}
        found, token = [], None
        while True:
            page = retried(lambda: self.s3.list_objects_v2(Bucket=self.name, Prefix=base, **({'ContinuationToken': token} if token else {})))
            found += [(o['Key'], o.get('ETag')) for o in page.get('Contents') or [] if o['Key'].endswith('.json')]
            token = page.get('NextContinuationToken') if page.get('IsTruncated') else None
            if not token:
                break
        todo = []
        for key, etag in found:
            if etag and had.get(key, (None,))[0] == etag:
                now[key] = had[key]
            else:
                todo.append((key, etag))
        self._ahead = (version, now)
        asked = {self._manifest_key(t): n for n, t in enumerate(self._asked)}
        todo.sort(key=lambda k: -asked.get(k[0], -1))
        began, left = time.monotonic(), [len(todo), 0]
        lock = threading.Lock()

        def one(key, etag):
            failed = 0
            try:
                if self._version == version:                # a newer publication has begun its own
                    now[key] = (etag, self._get(key))
            except Exception:  # noqa: BLE001 - its request reads it, and answers for the failure
                failed = 1
            with lock:
                left[0] -= 1
                left[1] += failed
                if left[0] == 0:
                    # uvicorn's own logger: the one this service shows at the level INFO
                    logging.getLogger('uvicorn.error').info(json.dumps({
                        'event': 'manifests_ahead', 'prefix': self.prefix, 'read': len(todo), 'kept': len(found) - len(todo),
                        'failed': left[1], 'seconds': round(time.monotonic() - began, 1)}))
        for key, etag in todo:
            pool.submit(one, key, etag)

    def _manifest_key(self, ticker):
        """An asset's files stand under CLASS/CODE (apps/asset-publisher/publisher.py folder); an IDX code has no colon."""
        return f"{self.prefix}/manifest/{ticker.replace(':', '/')}.json"

    def _read_state(self):
        """Reads state.json once and takes it as the current publication; the seconds until the next read is due."""
        now = time.monotonic()
        if self._state is not None:                         # the first read answers before anyone relies on it: until then a request reads it too
            self._checked = now
        try:
            state = json.loads(self._get(f'{self.prefix}/state.json'))
            if not isinstance(state, dict):
                raise ValueError('state.json is not an object')
            version = state.get('finished_at')
        except Exception as e:  # noqa: BLE001 - unreadable state: keep what is cached rather than fail every request
            # ERRORS M661: keep it, but say so and read again within seconds (not after cache_seconds)
            self._checked = now - self.cache_seconds + STATE_RETRY_SECONDS
            log.warning(json.dumps({'event': 'state_read_failed', 'error': type(e).__name__,
                                    'kept_finished_at': self._version, 'retry_in_s': STATE_RETRY_SECONDS}))
            return STATE_RETRY_SECONDS
        self._state, self._checked = state, now
        if version != self._version or len(self._cache) > MAX_CACHED:
            self._version = version
            self._cache = {}                                # a new one: a read under way keeps the publication it began with
        return self.cache_seconds

    def state(self):
        """EXEC-BACKTEST-LOAD (user 2026-10-27, K1): the publisher's last finished run, as read for the manifest cache
        (at most cache_seconds old): which publication the files belong to and the newest date of each dataset. None
        while state.json was never readable. EXEC-SCREENER: plus `xsection`, the run's cross-sectional file index
        (xsection_index; null when the run wrote none), taken from the same read as `finished_at`. EXEC-MU-RUNTIME T5:
        plus `refs`, the run's reference file index (refs_index; null when the run wrote none), from the same read.
        EXEC-MULTI-TIMEFRAME F1: plus `intraday` (intraday_index; null before the publisher writes it)."""
        self._fresh()
        s = self._state
        if not isinstance(s, dict):
            return None
        out = {k: s.get(k) for k in STATE_FIELDS}
        out['xsection'] = xsection_index(out['xsection'])
        out['refs'] = refs_index(out['refs'], self.prefix)
        out['intraday'] = intraday_index(out['intraday'])
        # a date as text or nothing: anything else in state.json is not served
        tf = out['trade_flow_through']
        out['trade_flow_through'] = tf if isinstance(tf, str) and ISO_DATE.fullmatch(tf) else None
        return out

    def page(self, family):
        """EXEC-RADAR R5, EXEC-OVERVIEW: (finished_at, the `<family>` index of the same state.json read) for GET/POST
        /<family>; (None, None) while state.json was never readable, (finished_at, None) before the publisher writes
        the index."""
        self._fresh()
        s = self._state
        if not isinstance(s, dict):
            return None, None
        return s.get('finished_at'), page_index(s.get(family), family)

    def radar(self):
        return self.page('radar')

    def publication(self):
        """ERRORS M661: the publication (state.json `finished_at`) this process holds, which its cached manifests belong
        to (the cache is cleared whenever it changes); None while state.json was never readable."""
        self._fresh()
        return self._version

    def manifest(self, ticker):
        self._fresh()
        cache = self._cache                                 # of the publication this read begins with (the state may change meanwhile)
        of, ahead = self._ahead
        if ticker in cache:
            return cache[ticker]
        key = self._manifest_key(ticker)
        kept = ahead.get(key) if of == self._version else None
        try:
            value = json.loads(kept[1] if kept else self._get(key))
            self._asked = (*(t for t in self._asked if t != ticker), ticker)[-ASKED_KEPT:]   # a new value each time: read by another thread
        except self.s3.exceptions.NoSuchKey:
            value = None
        cache[ticker] = value
        return value

    def logo(self, ticker):
        """(body, content type, sha256) of the ticker's logo, or None (EXEC-TERMINAL-LOGO). The logo index is cached like
        a manifest."""
        self._fresh()
        cache = self._cache
        if '#logos' not in cache:
            try:
                doc = json.loads(gzip.decompress(self._get(f'{self.prefix}/ref/logos.json.gz')))
                cache['#logos'] = {t: (f, h) for t, f, h in zip(doc['ticker'], doc['file'], doc['sha256'])}
            except self.s3.exceptions.NoSuchKey:
                cache['#logos'] = {}
        entry = cache['#logos'].get(ticker)
        if not entry:
            return None
        name, sha = entry
        ctype = 'image/svg+xml' if name.endswith('.svg') else 'image/png'
        # ERRORS M653 (the user 2026-12-11: "A dan B bangun"): the image is kept by its sha256, so a logo is read from
        # the bucket (another region) once per process and content, not on every request (a list of 100 logos queued
        # for seconds behind 100 reads). Only bytes that are the index's sha256 are kept: an image uploaded after the
        # index was read is served as before and read again.
        kept = self._bodies.get(sha)
        if kept is not None:
            return kept, ctype, sha
        body = self._get(f'{self.prefix}/logo/{name}')
        if hashlib.sha256(body).hexdigest() == sha:
            self._bodies.put(sha, body)
        return body, ctype, sha

    def read(self, key):
        """EXEC-MU-ACCOUNTS Phase 3c: the bytes of one published file, read server-side for a cut (cut.py), or None
        when it is absent."""
        try:
            return self._get(key)
        except self.s3.exceptions.NoSuchKey:
            return None

    def presign(self, key, ttl):
        return self.s3.generate_presigned_url('get_object', Params={'Bucket': self.name, 'Key': key}, ExpiresIn=ttl)

    def head(self, key):
        try:
            return retried(lambda: self.s3.head_object(Bucket=self.name, Key=key))['ContentLength']
        except Exception:  # noqa: BLE001 - absent or unreadable: the caller answers 404
            return None
