"""EDGE backtest in edge-bff (apps/edge-bff/backtest/CONTRACT.md sections 8, 9 and 11): the public /api/v1/backtests
routes, the job tables of migration 20261026_005, the client of the private backtest worker and the queue loop that
hands one job at a time to it. edge-bff stores the request and the result as JSON and reads only the fields the
contract names for it (result meta versions and trials, events.conditions / events.exits per ticker; of the request
its mode, single.ticker and portfolio.tickers)."""
import asyncio
from contextlib import contextmanager
import gzip
import hashlib
import json
import logging
import math
import re
import secrets
import time
import zlib
from urllib.parse import urlsplit

import anyio
import httpx
import psycopg
from fastapi import Depends, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb

from .client import public_data
from .accounts import AccountStore
from .config import BETA
from .errors import Refusal, words
from .principal import Principal, owner_principal
from .allow import NOTHING, context_of, named
from .rights import catalog_for, refuse_context, rights_of
from .shell_files import first_read, not_modified

OWNER_TRIAL_DAYS = 90        # contract.ts OWNER_TRIAL_DAYS (K6 a)
from .store import StoreError
from . import logs, wake

logger = logging.getLogger('edge_bff.backtest')
# The service's uvicorn configures only its own loggers (uvicorn, uvicorn.error, uvicorn.access) and nothing here sets
# up the root logger, so a line of this module found no handler and went to logging.lastResort, which writes WARNING
# and above only: every INFO line (backtest_state, the measurement lines) was dropped (EXEC-MU-RUNTIME Phase 0, measure
# log). When no handler is set up at import, this module's lines go to stderr as lastResort wrote them (the message
# alone), INFO included; a logging set-up made before (a test's capture, a service-wide configuration) is left alone.
if not logger.hasHandlers():
    _handler = logs.handler()                # Railway's level on each JSON line (app/logs.py, live checker F3)
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)

JOB_ID = re.compile(r'bt_[0-9a-f]{32}')
SUBMISSION = re.compile(r'[A-Za-z0-9._:-]{1,100}')   # the house submission_key (main.RunInput)
TICKER = re.compile(r'[A-Z0-9]{1,12}')               # terminal-api's ticker rule; a result part is 'events:<ticker>'
HEX64 = re.compile(r'[0-9a-f]{64}')
ENDED = ('FINISHED', 'FAILED', 'CANCELLED')
TABLES = ('backtest_jobs', 'backtest_results', 'backtest_trials')
RESULT_DAYS = 30           # CONTRACT.md section 9: results are kept 30 days
PRUNE_SECONDS = 3600       # as the hourly housekeeping (worker.py Housekeeping): once an hour
PRUNE_BATCH = 200          # result parts deleted per transaction (each part is up to a whole result)
PRUNE_BATCHES = 20         # batches per prune turn
WORKER_RETRIES = 3         # consecutive unanswered worker calls before WORKER_LOST (the house's STOP_RETRIES, Orc's 3 attempts)
CONTROL_TIMEOUT = 30       # seconds for one control call to the worker (the terminal gateway's client timeout, main.py)
# Not derivable from the code or the data: the catalog changes when the publisher publishes (daily) or the worker is
# deployed, so one minute bounds how long a new catalog waits; the last one is kept while the worker cannot answer.
CATALOG_CACHE_SECONDS = 60
# Not derivable either: the pages of an owner whose latest preview order is kept (latest_preview). A preview overtaken
# by its page's next one arrives within a request's time, so only pages loaded since then matter; past this many, the
# oldest page is forgotten and arrival order decides for it, as for a client that sends no order.
PREVIEW_PAGES = 64
# EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b, D5): the capabilities of the routes and of a queued job's dispatch, and the
# plan's limit of queued jobs per owner (at most BACKTEST_QUEUED_PER_OWNER, the HARD of Principal.capped)
VIEW, RUN, QUEUED_KEY = 'backtest.view', 'backtest.run', 'backtest.queued_jobs'
QUEUE_RETRY_SECONDS = 30          # QUEUE_FULL's Retry-After: one queued job usually starts within seconds
# the job's error when a finished result could not be stored (CONTRACT.md section 9, D-B2): the logs hold why
NOT_STORED = {'code': 'RESULT_NOT_STORED', 'message': 'The backtest finished, but edge-bff could not store its result.'}


class BacktestError(Exception):
    """An answer in the contract's error shape {"error": {code, field?, message?, details?}} with its HTTP status."""
    def __init__(self, status, error):
        self.status, self.error = status, error
        super().__init__(error.get('code'))


class WorkerUnavailable(Exception):
    """The worker did not answer as its API says: no connection, a server error, our key refused, or not JSON."""


class WorkerTimeout(WorkerUnavailable):
    """The worker's own 504 TIMEOUT: the call took longer than its BACKTEST_TIMEOUT_SECONDS. The relayed calls answer
    it as 504 with the worker's error; for the loop it stays an unanswered call (WorkerUnavailable)."""
    def __init__(self, error):
        self.error = error
        super().__init__(error['code'])


def _reject(value):
    raise ValueError(f'{value} is not JSON')   # NaN / Infinity: the contract never sends them (contract.ts units)


def _double(text):
    """A JSON number with a fraction or an exponent as the double it is; one beyond a double (1e400, -1e999 would load
    as inf) is refused as NaN and Infinity are (review V2): the relay could not send it (httpx's JSON refuses inf)."""
    value = float(text)
    if not math.isfinite(value):
        _reject(text)
    return value


def _whole(text):
    """A JSON integer as the int it is; one beyond a double (1 and 400 zeros) is refused as _double refuses 1e400, by
    the double it rounds to (review V2a): the relay would send its digits, and the worker's JSON.parse reads them as
    Infinity, as it reads 1e400."""
    if not math.isfinite(float(text)):
        _reject(text)
    return int(text)


def loads(raw):
    """JSON that the contract can carry: no NaN or Infinity, no number beyond a double, no string UTF-8 cannot encode
    (a lone surrogate, the escape "\\ud800" or the bytes that would encode it, which json reads too; review V2b). Input
    nested deeper than the parser's recursion limit is no such JSON either: its RecursionError is a ValueError here.
    Every caller refuses these as it refuses malformed JSON (a request body 422 INVALID_INPUT before anything is
    relayed, a worker answer outside its API)."""
    try:
        value = json.loads(raw, parse_constant=_reject, parse_float=_double, parse_int=_whole)
        dumps(value)    # UTF-8, as the relay sends it: UnicodeEncodeError (a ValueError) on a lone surrogate
    except RecursionError as e:
        raise ValueError('JSON nested deeper than the parser takes') from e
    return value


def same_request(stored, sent):
    """Whether a submission is the request its client_request_id already made. A portfolio's picked stocks are a set
    (PF3: the worker sorts them before it hashes, records the lineage or runs), so their order is no part of it; the
    rest is compared as sent. The stored request stays as it was first sent: this is only the comparison."""
    def unordered(request):
        p = request.get('portfolio') if isinstance(request, dict) else None
        if not isinstance(p, dict) or not isinstance(p.get('tickers'), list):
            return request
        # any order of the same values, by a key every value has: ASCII JSON (dumps raises on a lone surrogate, which
        # no body read through loads has, but BacktestStore.submit compares whatever it is given; review PF3-reg)
        key = lambda v: json.dumps(v, sort_keys=True)
        return {**request, 'portfolio': {**p, 'tickers': sorted(p['tickers'], key=key)}}
    return unordered(stored) == unordered(sent)


def _as_parsed(value):
    """A JSON value as the worker's JSON.parse holds it: JavaScript has one number type, so an integral double is the
    integer (1.0 and 1 are one number, JSON.stringify writes both as 1, -0 as 0); everything else as it is."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {k: _as_parsed(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_as_parsed(v) for v in value]
    return value


def request_key(request):
    """EXEC-MU-RUNTIME Phase 0 (verification/edge_multiuser/runtime/backtest.md section 7, BT6): the sha256 of the request
    in its canonical form, logged for every submitted job so the share of identical requests is counted before result
    reuse (B6) is built. Canonical as the worker reads and hashes a request (core hash.ts canonicalRequest and
    canonicalJson): a portfolio's picked stocks as a set (same_request's order), every object's keys sorted, numbers as
    JSON.parse reads them (_as_parsed). So two requests have one key exactly when the worker runs them as the same
    canonical request; on equal engine, registry and data versions (the job row's, once it finished) that is the same
    result (CONTRACT.md section 7, BACKTEST_END_TO_END.md section 2 rule 4). A measurement only: edge-bff decides
    nothing on it, and it is not the result's request_hash, which covers the versions too. None for a value it cannot
    hash (never for a body read through loads), so a log line never fails a route."""
    if not isinstance(request, dict):
        return None
    p = request.get('portfolio')
    if isinstance(p, dict) and isinstance(p.get('tickers'), list):
        request = {**request, 'portfolio': {**p, 'tickers': sorted(p['tickers'], key=lambda v: json.dumps(v, sort_keys=True))}}
    try:
        text = json.dumps(_as_parsed(request), sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
        return hashlib.sha256(text.encode()).hexdigest()
    except (ValueError, TypeError):
        return None


def tickers_in(request):
    """How many stocks a request names (single: 1; a portfolio: its picked list), None when it names none: the request
    fields edge-bff reads (module docstring), for the measurement lines."""
    if not isinstance(request, dict):
        return None
    if request.get('mode') == 'single':
        return 1 if isinstance(request.get('single'), dict) else None
    p = request.get('portfolio') if request.get('mode') == 'portfolio' else request
    found = p.get('tickers') if isinstance(p, dict) else None
    return len(found) if isinstance(found, list) else None


MODES = ('single', 'portfolio')     # contract.ts BacktestRequest.mode


def mode_of(request):
    """A request's mode for the measurement lines: one of the contract's modes, 'invalid' for any other value, None
    when it names none. Never the value as sent: a submission the worker refuses was not checked, and its mode is
    whatever the caller wrote (any length, any content), which a log line must not carry (review of measure,
    EXEC-MU-RUNTIME Phase 0)."""
    mode = request.get('mode') if isinstance(request, dict) else None
    return mode if mode in MODES else (None if mode is None else 'invalid')


def timeframe_of(request):
    """EXEC-MULTI-TIMEFRAME F2 (UD173 B): the timeframe a job's prior trials are compared on ('daily' when the request
    names none). Per-bar Sharpes of different timeframes are not comparable, so a job's prior trials are the owner's
    trials of its own timeframe only; the worker refuses a timeframe it does not know, so the value is matched against
    the stored requests as written and never logged."""
    tf = request.get('timeframe') if isinstance(request, dict) else None
    return tf if isinstance(tf, str) and tf else 'daily'


def ms_since(t0):
    return round((time.monotonic() - t0) * 1000)


def db_ms(later, earlier):
    """Milliseconds between two times of a job row (the database's clock), None when one is missing."""
    if later is None or earlier is None:
        return None
    return round((later - earlier).total_seconds() * 1000)


def measured(event, **fields):
    """One measurement line (EXEC-MU-RUNTIME Phase 0, backtest.md section 7): JSON like every line of this module; ids,
    hashes, counts, states and times only, never a request body, an owner or a key."""
    logger.info(json.dumps({'event': event, **fields}))


class JobTiming:
    """Where the time of one job the loop follows goes (EXEC-MU-RUNTIME Phase 0; backtest.md section 1.2 and 7):
    filled by the loop's steps and logged once, when the follower leaves the job, as backtest_job_timing. Times are
    milliseconds: queue_wait_ms and e2e_ms by the job row's database times (created_at to started_at, and to
    finished_at), the rest by this process's monotonic clock from the claim:
    accepted_ms  the worker answered POST /v1/jobs 2xx (the prior trials read and BUSY waits included; post_ms the
                 round trip of that POST, busy the BUSY answers before it);
    seen_end_ms  the status read that saw the job ended at the worker (polls: the status reads, each also a
                 backtest_poll line); worker_ms the worker's own duration of the job (the result's meta.duration_ms,
                 or the status's for a job that failed or was cancelled there); poll_slack_ms = seen_end_ms -
                 accepted_ms - worker_ms, the time lost between the worker's end and the poll that saw it (B1);
    fetch_ms, json_bytes, split_ms, store_ms (store_attempts)  the result's download and unpacking, its split, and
                 the transaction that stored it."""

    def __init__(self, row):
        self.t0 = time.monotonic()
        self.row = row
        self.fields = {'queue_wait_ms': db_ms(row.get('started_at'), row.get('created_at')), 'busy': 0, 'polls': 0}
        self.ended = None

    def at(self, name):
        self.fields[name] = ms_since(self.t0)

    def line(self):
        f, end, request = self.fields, self.ended, self.row.get('request')
        parts = (f.get('seen_end_ms'), f.get('accepted_ms'), f.get('worker_ms'))
        return {'request_id': self.row['request_id'], 'request_key': request_key(request),
                'mode': mode_of(request), 'tickers': tickers_in(request),
                'state': end['state'] if end else None, 'code': (end.get('error') or {}).get('code') if end else None,
                **f, 'poll_slack_ms': parts[0] - parts[1] - parts[2] if None not in parts else None,
                'loop_ms': ms_since(self.t0), 'e2e_ms': db_ms(end.get('finished_at'), end.get('created_at')) if end else None}


def finite(value):
    """A JSON number that is a finite double: not a bool, and not an integer beyond a double (loads refuses both 1e400
    and an integer of 400 digits, but a value not read through it, as split_result's, may be one)."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def dumps(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def failure_of(e, url=''):
    """A database exception as a log line may carry it (EDGE_DATABASE_URL holds a password, and a server error's text
    can hold row values, as its DETAIL 'Failing row contains ...'): its class; a server error by its SQLSTATE; an
    error psycopg or libpq raised itself (no SQLSTATE: a lost connection, an SSL or socket error) by its first line
    without the configured password (as conninfo_to_dict reads it and as the URL spells it) and user, host and
    database names, URL user info, password= pairs, IP addresses and internal host names
    (client.public_data); redacted before it is cut to 300 characters. A connection string conninfo_to_dict cannot
    read (libpq then quotes the unreadable part, the password perhaps) and any other exception: the class only."""
    out = {'error': f'{type(e).__module__}.{type(e).__qualname__}'}
    if not isinstance(e, psycopg.Error):
        return out
    if e.sqlstate:
        return {**out, 'sqlstate': e.sqlstate}
    try:
        info = psycopg.conninfo.conninfo_to_dict(url) if url else {}
    except psycopg.Error:
        return out
    # the password wherever it appears; the names (user, hosts, database) as whole names
    passwords = {p for p in (info.get('password'), urlsplit(url).password if '://' in url else None) if p}
    names = {n for k in ('user', 'host', 'hostaddr', 'dbname') for n in str(info.get(k) or '').split(',') if n}
    text = (str(e).splitlines() or [''])[0]
    for secret in sorted(passwords, key=len, reverse=True):
        text = text.replace(secret, '[redacted]')
    for name in sorted(names, key=len, reverse=True):
        text = re.sub(r'(?<![\w.-])' + re.escape(name) + r'(?![\w.-])', '[redacted]', text)
    text = re.sub(r'://[^\s/@]*@', '://[redacted]@', text)
    text = re.sub(r"(?i)(password\s*=\s*)('(?:[^'\\]|\\.)*'?|\S+)", r'\1[redacted]', text)
    text = re.sub(r'\b\d{1,3}(?:\.\d{1,3}){3}\b', '[address]', text)
    text = re.sub(r'(?i)(?<![\w:])(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}(?![\w:])', '[address]', text)
    return {**out, 'detail': public_data(text)[:300]}


def packed(value):
    """Gzip JSON of one stored part; mtime 0 so the same part always gives the same bytes and sha256."""
    return gzip.compress(dumps(value), mtime=0)


def error_of(data):
    """The error object of a worker answer, reduced to the contract's fields (internal addresses redacted as every
    upstream text, client.public_data); None when the answer carries none."""
    found = data.get('error') if isinstance(data, dict) else None
    if not isinstance(found, dict) or not isinstance(found.get('code'), str) or not found['code']:
        return None
    kept = {k: found[k] for k in ('code', 'field', 'message', 'details') if found.get(k) is not None}
    return public_data(kept)


def accepts_gzip(request):
    for token in request.headers.get('accept-encoding', '').lower().split(','):
        name, _, params = token.strip().partition(';')
        if name.strip() in ('gzip', '*'):
            q = params.strip()
            return not (q.startswith('q=') and q[2:].strip() in ('0', '0.0', '0.00', '0.000'))
    return False


def json_part(request, payload):
    """A stored gzip JSON part as the answer: sent as it is when the client takes gzip (every browser), else unpacked."""
    if accepts_gzip(request):
        return Response(payload, media_type='application/json', headers={'Content-Encoding': 'gzip', 'Vary': 'Accept-Encoding'})
    return Response(gzip.decompress(payload), media_type='application/json', headers={'Vary': 'Accept-Encoding'})


def status_of(row):
    """JobStatus (contract.ts) of a job row."""
    return jsonable_encoder({'request_id': row['request_id'], 'state': row['state'], 'progress': row['progress'],
                             'error': row['error'], 'created_at': row['created_at'], 'started_at': row['started_at'],
                             'finished_at': row['finished_at'], 'duration_ms': row['duration_ms'],
                             'result_bytes': row['result_bytes']})


def split_result(result, single_ticker=None):
    """The worker's BacktestResult as the stored parts (CONTRACT.md section 9): 'core' = everything except
    events.conditions and events.exits; 'events:<ticker>' = {conditions, exits} of that ticker, for every ticker of
    the run (meta.tickers) and every ticker the events name. Also the fields edge-bff records: versions, duration and
    the trials. ValueError when the result lacks what the contract says it carries."""
    if not isinstance(result, dict) or result.get('schema_version') != 1:
        raise ValueError('schema_version')
    meta, events = result.get('meta'), result.get('events')
    if not isinstance(meta, dict) or not isinstance(events, dict):
        raise ValueError('meta/events')
    conditions, exits, tickers = events.get('conditions'), events.get('exits'), meta.get('tickers')
    if not isinstance(conditions, list) or not isinstance(exits, dict) or not isinstance(tickers, list):
        raise ValueError('events.conditions/exits, meta.tickers')
    versions = {k: meta.get(k) for k in ('engine_version', 'registry_version', 'data_version')}
    if not all(isinstance(v, str) and 0 < len(v) <= 200 for v in versions.values()) or not HEX64.fullmatch(versions['data_version']):
        raise ValueError('meta versions')
    duration = meta.get('duration_ms')
    if not finite(duration) or duration < 0:
        raise ValueError('meta.duration_ms')
    variants = ((meta.get('trials') or {}).get('variants'))
    if not isinstance(variants, list):
        raise ValueError('meta.trials.variants')
    # stored exactly as the run reports them, in its order (contract.ts: distinct variants, each with a finite daily
    # Sharpe; result.ts assertFiniteJson refuses any other number): an entry outside that is no result, never skipped
    trials = []
    for v in variants:
        if not isinstance(v, dict) or not isinstance(v.get('variant_hash'), str) or not HEX64.fullmatch(v['variant_hash']) \
                or v.get('kind') not in ('run', 'sensitivity') or not finite(v.get('sharpe_daily')):
            raise ValueError('meta.trials.variants entry')
        trials.append((v['variant_hash'], float(v['sharpe_daily']), v['kind']))
    if len({h for h, _, _ in trials}) != len(trials):
        raise ValueError('meta.trials.variants not distinct')
    parts = {}
    def part(ticker):
        if not isinstance(ticker, str) or not TICKER.fullmatch(ticker):
            raise ValueError('ticker')
        return parts.setdefault(ticker, {'conditions': [], 'exits': {}})
    for t in tickers:
        part(t)
    for item in conditions:
        part(item.get('ticker') if isinstance(item, dict) else None)['conditions'].append(item)
    for t, track in exits.items():
        part(t)['exits'][t] = track
    if single_ticker is not None and single_ticker not in parts:
        raise ValueError('single ticker without events')
    core = {**result, 'events': {k: v for k, v in events.items() if k not in ('conditions', 'exits')}}
    stored = [('core', packed(core))] + [(f'events:{t}', packed(p)) for t, p in sorted(parts.items())]
    return {'parts': stored, 'versions': versions, 'duration_ms': int(duration), 'trials': trials,
            'lineage_key': meta.get('lineage_key')}


class CallerGone(Exception):
    """The client closed its connection before the relayed call answered (Backtests.unless_gone)."""


class PreviewReplaced(BacktestError):
    """409 PREVIEW_REPLACED: a newer signals preview of the same owner arrived before this one answered, or its own page
    had sent a newer one already (Backtests.latest_preview, CONTRACT.md P8)."""
    def __init__(self):
        super().__init__(409, {'code': 'PREVIEW_REPLACED', 'message': 'A newer signals preview replaced this one.'})


def preview_order(value):
    """The preview's place in its page's own order, the body's client_order {page, seq} (live.ts signalsPreview): the
    page that sent it (an id of the submission key's form) and its count of the previews it sent. (page, seq), or None
    when the body has none (any other client); anything else is 422 INVALID_INPUT."""
    if value is None:
        return None
    if (isinstance(value, dict) and set(value) == {'page', 'seq'} and isinstance(value['page'], str)
            and SUBMISSION.fullmatch(value['page']) and type(value['seq']) is int and 0 <= value['seq'] <= 2**53 - 1):
        return value['page'], value['seq']
    raise BacktestError(422, {'code': 'INVALID_INPUT', 'field': 'client_order'})


class ResultTooLarge(Exception):
    """The finished job's result unpacks to more than BACKTEST_MAX_RESULT_BYTES of JSON; reading stopped there."""


class WorkerClient:
    """The private backtest worker (CONTRACT.md section 8), every route but /health behind x-backtest-worker-key.
    The loop's calls block and run in a thread (as OrcClient; one job at a time, so one thread). The relayed calls of
    the routes (acall: catalog, validate, signals) are awaited on the event loop instead: a preview may wait
    BACKTEST_TIMEOUT_SECONDS for the worker, which computes previews one at a time, and pending previews holding
    threads of the default pool would hold up every request that checks the session there (main.py session)."""

    def __init__(self, settings, client=None, relay=None):
        self.settings = settings
        # EXEC-U4-WORKERS: the worker may sleep when idle; the first call wakes it (app/wake.py)
        self.client = client or httpx.Client(base_url=settings.backtest_worker_url, timeout=CONTROL_TIMEOUT,
                                             follow_redirects=False, trust_env=False,
                                             transport=wake.transport('backtest-worker'))
        self.relay = relay      # httpx.AsyncClient of the relayed calls, made on first use (main.py terminal_http)

    def _headers(self):
        return {'x-backtest-worker-key': self.settings.backtest_worker_key}

    @staticmethod
    def _checked(response):
        """The answer when the worker answered as its API says; its 504 TIMEOUT is WorkerTimeout, any other server
        error or our key refused WorkerUnavailable."""
        if response.status_code == 504:
            try:
                found = error_of(loads(response.content))
            except ValueError:
                found = None
            if found and found['code'] == 'TIMEOUT':
                raise WorkerTimeout(found)
        if response.status_code >= 500 or response.status_code == 401:
            if response.status_code == 401:
                logger.error('backtest_worker_key_refused')
            raise WorkerUnavailable()
        return response

    @staticmethod
    def _json(response):
        try:
            return response.status_code, loads(response.content)
        except ValueError as e:
            raise WorkerUnavailable() from e

    def _send(self, method, path, body, timeout):
        try:
            response = self.client.request(method, path, json=body, timeout=timeout or CONTROL_TIMEOUT,
                                           headers=self._headers())
        except httpx.HTTPError as e:
            raise WorkerUnavailable() from e
        return self._checked(response)

    def call(self, method, path, body=None, timeout=None):
        """(status, JSON body) of one call."""
        return self._json(self._send(method, path, body, timeout))

    async def acall(self, method, path, body=None, timeout=None):
        """call() awaited on the event loop (the relayed calls of the routes)."""
        if self.relay is None:
            self.relay = httpx.AsyncClient(base_url=self.settings.backtest_worker_url, timeout=CONTROL_TIMEOUT,
                                           follow_redirects=False, trust_env=False,
                                           transport=wake.async_transport('backtest-worker'))
        try:
            response = await self.relay.request(method, path, json=body, timeout=timeout or CONTROL_TIMEOUT,
                                                headers=self._headers())
        except httpx.HTTPError as e:
            raise WorkerUnavailable() from e
        return self._json(self._checked(response))

    def cancel(self, job_id):
        """True when the worker took the cancellation (its answer body is not read)."""
        return 200 <= self._send('POST', f'/v1/jobs/{job_id}/cancel', None, None).status_code < 300

    def result(self, job_id):
        """(status, JSON bytes) of the finished job's result: the worker sends gzip JSON with Content-Encoding gzip and
        keeps it until its next job starts (a fetch may be repeated). Read as it arrives and unpacked here, never
        more than BACKTEST_MAX_RESULT_BYTES of JSON: ResultTooLarge past it, before anything beyond is unpacked. A
        body that is not the worker's gzip (another encoding, a broken or cut stream) is WorkerUnavailable, as httpx's
        own decoding error was. The download may take as long as a job may run."""
        limit = self.settings.backtest_max_result_bytes
        try:
            with self.client.stream('GET', f'/v1/jobs/{job_id}/result', timeout=self.settings.backtest_timeout_seconds,
                                    headers=self._headers()) as response:
                if response.status_code >= 500 or response.status_code == 401:
                    if response.status_code == 504:
                        response.read()       # its error says whether it is the worker's own TIMEOUT
                    self._checked(response)
                if response.status_code != 200:
                    return response.status_code, b''
                encoding = response.headers.get('content-encoding', '').strip().lower()
                if encoding not in ('gzip', '', 'identity'):
                    raise WorkerUnavailable()
                inflate = zlib.decompressobj(wbits=31) if encoding == 'gzip' else None   # 31: a gzip member
                parts, size = [], 0
                def take(piece):
                    nonlocal size
                    size += len(piece)
                    if size > limit:
                        raise ResultTooLarge()
                    parts.append(piece)
                for chunk in response.iter_raw():
                    while chunk:
                        if inflate is None:
                            take(chunk)
                            break
                        take(inflate.decompress(chunk, limit + 1 - size))   # at most one byte past the limit
                        chunk = inflate.unconsumed_tail
                if inflate is not None:
                    take(inflate.flush())
                    if not inflate.eof:
                        raise WorkerUnavailable()                          # the gzip stream was cut
                return 200, b''.join(parts)
        except (httpx.HTTPError, zlib.error) as e:
            raise WorkerUnavailable() from e

    def close(self):
        self.client.close()

    async def aclose(self):
        self.close()
        if self.relay is not None:
            await self.relay.aclose()


class BacktestStore:
    """edge_bff.backtest_jobs / backtest_results / backtest_trials through the house Store's connections. A missing
    table (the migration not applied yet) is BACKTEST_NOT_READY; /ready never reads these tables.

    EXEC-MU-ACCOUNTS beta/live (ERRORS R2-7, R2-38; migration 20261119_021): `site` is the website this store serves
    (config.SITES). A job carries the site it was queued on, and this site's loop claims, reaps and prunes only its own
    jobs, so a job is dispatched by the code and the rules (the principal, the release file) of the site that took it."""

    def __init__(self, store, site=BETA):
        self.store, self.site = store, site

    @contextmanager
    def connect(self):
        try:
            with self.store.connect() as c:
                yield c
        except (psycopg.errors.UndefinedTable, psycopg.errors.UndefinedColumn) as e:
            # a table or column this build reads is missing: its migration is not applied yet
            raise StoreError('BACKTEST_NOT_READY', 503) from e

    def ready(self):
        with self.connect() as c:
            for table in TABLES:
                c.execute(f'SELECT 1 FROM edge_bff.{table} LIMIT 0')
            c.execute('SELECT site FROM edge_bff.backtest_jobs LIMIT 0')        # 20261119_021

    # 3c check C3-11: the one backtest-worker computes one job, and both websites' loops hand jobs to it (option A of
    # 2026-11-19: the worker is shared). A loop holds this database-wide slot from the hand-over until its job ends, so
    # one site's hand-over never replaces the other site's finished job before its result is fetched. A session
    # advisory lock on a connection taken from the pool: a process that dies releases it with its connection.
    WORKER_SLOT = 'edge_bff.backtest_worker_slot'

    # SH1 (the shared live checker; the user 2026-11-22, "3A": the slot taken in turns when both sites have jobs
    # waiting): the loop that just gave the slot back takes it again before the other site's loop polls, so one site's
    # queue held the other's jobs (shown RUNNING while they wait). A loop now yields the free slot while its own site
    # ran the last job and another site's job is claimed and waiting (RUNNING: no other job can hold the worker while
    # the slot is free), for at most `yield_seconds` after that last job ended, so a site whose loop is down or older
    # (it never yields) holds nothing back for longer.
    YIELD_SQL = '''SELECT (SELECT site FROM edge_bff.backtest_jobs WHERE finished_at IS NOT NULL AND started_at IS NOT NULL
                           ORDER BY finished_at DESC LIMIT 1) = %(site)s
                   AND EXISTS (SELECT 1 FROM edge_bff.backtest_jobs WHERE state = 'RUNNING' AND site <> %(site)s)
                   AND (SELECT max(finished_at) FROM edge_bff.backtest_jobs WHERE site = %(site)s AND started_at IS NOT NULL)
                       > now() - make_interval(secs => %(grace)s) AS yields'''

    def take_worker_slot(self, yield_seconds=0):
        """The slot (a held pool connection), or None while another loop holds it or this loop yields it (SH1 above). A
        store without a pool (a test double) has no other loop to share the worker with: it always gets the slot
        (True)."""
        pool = getattr(self.store, 'pool', None)
        if pool is None:
            return True
        conn = pool().getconn()
        try:
            got = conn.execute('SELECT pg_try_advisory_lock(hashtextextended(%s, 0)) AS got',
                               (self.WORKER_SLOT,)).fetchone()['got']
            conn.commit()                    # the session lock outlives the transaction
            if got and yield_seconds > 0 and conn.execute(self.YIELD_SQL, {
                    'site': self.site, 'grace': yield_seconds}).fetchone()['yields']:
                conn.execute('SELECT pg_advisory_unlock(hashtextextended(%s, 0))', (self.WORKER_SLOT,))
                conn.commit()
                got = False
        except Exception:
            conn.close()                     # a lock this connection may hold goes with it
            pool().putconn(conn)
            raise
        if not got:
            pool().putconn(conn)
            return None
        return conn

    def give_worker_slot(self, slot):
        """Releases the slot. An unlock that fails closes the connection, which releases the lock with it (a pooled
        connection never keeps the slot)."""
        if slot is True or slot is None:
            return
        try:
            slot.execute('SELECT pg_advisory_unlock(hashtextextended(%s, 0))', (self.WORKER_SLOT,))
            slot.commit()
        except Exception:
            slot.close()
        finally:
            self.store.pool().putconn(slot)

    @staticmethod
    def _log(row, **extra):
        if row:
            logger.info(json.dumps({'event': 'backtest_state', 'request_id': row['request_id'], 'state': row['state'],
                                    **({'code': row['error']['code']} if row.get('error') else {}), **extra}))

    # W4 (ERRORS M526, the user 2026-11-22: "Untuk W4, pisahkan per situs ... OK fix it"): every read and the cancel of a
    # job by its owner take the site too, so a site lists, serves and cancels only the jobs queued on it (user #1 has one
    # owner on both sites). The queue limit, the one running job per owner and the variant records stay per owner.
    def find(self, owner, key):
        with self.connect() as c:
            return c.execute('SELECT * FROM edge_bff.backtest_jobs WHERE owner_key=%s AND submission_key=%s AND site=%s',
                             (owner, key, self.site)).fetchone()

    def submit(self, owner, key, request, lineage_key, variant_hash, queued_limit):
        """A new QUEUED job, or the job this submission key already made (same request, same_request; another request
        under the same key is SUBMISSION_CONFLICT). At most queued_limit queued jobs per owner (QUEUE_FULL); one owner's
        submissions are serialised by an advisory lock, as edge_bff.jobs submissions (store.submit)."""
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('backtest:' + owner,))
            row = c.execute('SELECT * FROM edge_bff.backtest_jobs WHERE owner_key=%s AND submission_key=%s',
                            (owner, key)).fetchone()
            if row:
                # (owner, key) is unique over both sites: a key the other site used is a conflict, never its job
                if row['site'] != self.site or not same_request(row['request'], request):
                    raise StoreError('SUBMISSION_CONFLICT')
                return row, False
            queued = c.execute("SELECT count(*) AS n FROM edge_bff.backtest_jobs WHERE owner_key=%s AND state='QUEUED'",
                               (owner,)).fetchone()['n']
            if queued >= queued_limit:
                raise StoreError('QUEUE_FULL', 429)
            row = c.execute('''INSERT INTO edge_bff.backtest_jobs(request_id,owner_key,submission_key,request,lineage_key,
                    variant_hash,site) VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING *''',
                (('bt_' + secrets.token_hex(16)), owner, key, Jsonb(request), lineage_key, variant_hash,
                 self.site)).fetchone()
            self._log(row)
            return row, True

    def job(self, owner, request_id):
        with self.connect() as c:
            row = c.execute('SELECT * FROM edge_bff.backtest_jobs WHERE owner_key=%s AND request_id=%s AND site=%s',
                            (owner, request_id, self.site)).fetchone() if JOB_ID.fullmatch(request_id or '') else None
        if not row:
            raise StoreError('BACKTEST_NOT_FOUND', 404)
        return row

    def jobs(self, owner, limit):
        with self.connect() as c:
            return c.execute('''SELECT * FROM edge_bff.backtest_jobs WHERE owner_key=%s AND site=%s
                ORDER BY created_at DESC, request_id LIMIT %s''', (owner, self.site, limit)).fetchall()

    def cancel(self, owner, request_id):
        """A queued job ends CANCELLED here (it never reaches the worker); a running one is marked and the loop asks
        the worker to stop it. None when the job had already ended."""
        self.job(owner, request_id)
        with self.connect() as c:
            row = c.execute('''UPDATE edge_bff.backtest_jobs SET state='CANCELLED',finished_at=now(),updated_at=now()
                WHERE owner_key=%s AND request_id=%s AND site=%s AND state='QUEUED' RETURNING *''',
                (owner, request_id, self.site)).fetchone()
            if row:
                self._log(row)
                return row
            return c.execute('''UPDATE edge_bff.backtest_jobs SET cancel_requested=true,updated_at=now()
                WHERE owner_key=%s AND request_id=%s AND site=%s AND state='RUNNING' RETURNING *''',
                (owner, request_id, self.site)).fetchone()

    def part(self, owner, request_id, part):
        """The stored gzip bytes of one part of the owner's job, checked against its sha256; None when there is none
        (pruned, a ticker the run did not have, or another owner's job: EXEC-BACKTEST-REVAMP P5, joined on owner_key)."""
        with self.connect() as c:
            row = c.execute('''SELECT r.payload, r.sha256 FROM edge_bff.backtest_results r
                JOIN edge_bff.backtest_jobs j ON j.request_id = r.request_id
                WHERE j.owner_key=%s AND j.site=%s AND r.request_id=%s AND r.part=%s''',
                (owner, self.site, request_id, part)).fetchone()
        if not row:
            return None
        payload = bytes(row['payload'])
        if hashlib.sha256(payload).hexdigest() != row['sha256']:
            raise StoreError('RESULT_INTEGRITY', 500)
        return payload

    def has(self, owner, request_id, part):
        with self.connect() as c:
            return c.execute('''SELECT 1 FROM edge_bff.backtest_results r JOIN edge_bff.backtest_jobs j ON j.request_id = r.request_id
                WHERE j.owner_key=%s AND j.site=%s AND r.request_id=%s AND r.part=%s''',
                (owner, self.site, request_id, part)).fetchone() is not None

    # ---- the loop's side: claim, lease, progress, end -------------------------------------------------------------

    def reap(self):
        """This site's RUNNING jobs whose lease expired (edge-bff stopped or lost the database while following them):
        FAILED WORKER_LOST, never handed to the worker again. Their ids, so the worker can be told to stop them."""
        with self.connect() as c:
            rows = c.execute('''UPDATE edge_bff.backtest_jobs SET state='FAILED',error=%s,lease_token=NULL,
                lease_expires_at=NULL,finished_at=now(),updated_at=now()
                WHERE state='RUNNING' AND lease_expires_at<now() AND site=%s RETURNING *''',
                (Jsonb({'code': 'WORKER_LOST'}), self.site)).fetchall()
        for row in rows:
            self._log(row, reason='lease_expired')
        return [r['request_id'] for r in rows]

    def claim(self, seconds):
        """This site's oldest queued job of an owner with nothing running (on either site: one running job per owner),
        RUNNING under a new lease."""
        with self.connect() as c:
            return c.execute('''WITH next AS (
                    SELECT j.request_id FROM edge_bff.backtest_jobs j WHERE j.state='QUEUED' AND j.site=%s AND NOT EXISTS (
                        SELECT 1 FROM edge_bff.backtest_jobs r WHERE r.owner_key=j.owner_key AND r.state='RUNNING')
                    ORDER BY j.created_at, j.request_id FOR UPDATE SKIP LOCKED LIMIT 1)
                UPDATE edge_bff.backtest_jobs SET state='RUNNING',lease_token=%s,
                    lease_expires_at=now()+%s*interval '1 second',started_at=now(),updated_at=now()
                WHERE request_id=(SELECT request_id FROM next) RETURNING *''',
                (self.site, secrets.token_hex(16), seconds)).fetchone()

    # The lease token fences every call of the job's follower: only the follower holds it, and only the job's end or
    # reap (a lease that expired) clears it, each in an UPDATE that locks the row, so one of them wins. An expired
    # lease nobody reaped yet is still its follower's to renew: a database outage longer than EDGE_LEASE_SECONDS does
    # not lose the job by itself (ERRORS M246); the expiry decides only when reap may end a job its follower left.
    _FENCE = 'request_id=%s AND lease_token=%s AND state=\'RUNNING\''

    def heartbeat(self, row, seconds):
        with self.connect() as c:
            return bool(c.execute(f'''UPDATE edge_bff.backtest_jobs SET lease_expires_at=now()+%s*interval '1 second'
                WHERE {self._FENCE}''', (seconds, row['request_id'], row['lease_token'])).rowcount)

    def current(self, row):
        """The job while this lease holds it (None once reap took it or the job ended)."""
        with self.connect() as c:
            return c.execute(f'SELECT * FROM edge_bff.backtest_jobs WHERE {self._FENCE}',
                             (row['request_id'], row['lease_token'])).fetchone()

    def state_of(self, request_id):
        """The job's state and error code, read without the fence: why a follower no longer holds it."""
        with self.connect() as c:
            return c.execute("SELECT state, error->>'code' AS code FROM edge_bff.backtest_jobs WHERE request_id=%s",
                             (request_id,)).fetchone()

    def progress(self, row, progress):
        with self.connect() as c:
            return bool(c.execute(f'UPDATE edge_bff.backtest_jobs SET progress=%s,updated_at=now() WHERE {self._FENCE}',
                                  (Jsonb(progress) if progress is not None else None, row['request_id'],
                                   row['lease_token'])).rowcount)

    def prior_trials(self, owner, lineage_key):
        """JobContext.prior_trials: every variant recorded for this owner and strategy line in first-recorded order
        (recorded_seq: runs in the order they finished, each run's variants in its meta.trials.variants order; a
        variant keeps its place when a later run reports it again)."""
        with self.connect() as c:
            rows = c.execute('''SELECT variant_hash, sharpe_daily FROM edge_bff.backtest_trials
                WHERE owner_key=%s AND lineage_key=%s ORDER BY recorded_seq''', (owner, lineage_key)).fetchall()
        return [{'variant_hash': r['variant_hash'], 'sharpe_daily': r['sharpe_daily']} for r in rows]

    def owner_trials(self, owner, timeframe='daily', days=OWNER_TRIAL_DAYS):
        """EXEC-BACKTEST-REVAMP (user K6 a, 2026-11-15): JobContext.owner_trials: every distinct variant the owner had a
        Sharpe recorded for in the last `days` days, across every strategy line (first-recorded order); the worker reports
        a second deflated Sharpe over them, and the page shows the stricter of the two. EXEC-MULTI-TIMEFRAME F2: of the
        job's timeframe only, since a trial's Sharpe is per bar of its run (a 1h Sharpe and a daily one are on other
        scales): the timeframe of the run that last reported the variant (its job's request, timeframe_of; a variant
        hash holds the timeframe, so every run of it has the same one). A trial whose job row is not found is daily
        (every trial before intraday runs was)."""
        with self.connect() as c:
            rows = c.execute('''SELECT variant_hash, sharpe_daily FROM (
                    SELECT DISTINCT ON (t.variant_hash) t.variant_hash, t.sharpe_daily, t.recorded_seq
                    FROM edge_bff.backtest_trials t LEFT JOIN edge_bff.backtest_jobs j ON j.request_id = t.request_id
                    WHERE t.owner_key=%s AND t.updated_at > now() - make_interval(days => %s)
                      AND coalesce(j.request->>'timeframe', 'daily') = %s
                    ORDER BY t.variant_hash, t.recorded_seq) x
                ORDER BY recorded_seq''', (owner, days, timeframe)).fetchall()
        return [{'variant_hash': r['variant_hash'], 'sharpe_daily': r['sharpe_daily']} for r in rows]

    def end(self, row, state, error=None, duration_ms=None):
        """FAILED (with its error) or CANCELLED, fenced by the lease; None when the lease was lost."""
        with self.connect() as c:
            changed = c.execute(f'''UPDATE edge_bff.backtest_jobs SET state=%s,error=%s,duration_ms=%s,lease_token=NULL,
                lease_expires_at=NULL,finished_at=now(),updated_at=now() WHERE {self._FENCE} RETURNING *''',
                (state, Jsonb(error) if error else None, duration_ms, row['request_id'], row['lease_token'])).fetchone()
        self._log(changed)
        return changed

    def finish(self, row, split):
        """FINISHED with the result's versions, its stored parts and its trials, in one transaction fenced by the lease
        (a lost lease stores nothing). The trials are meta.trials.variants exactly: a variant the line already has takes
        this run's Sharpe and kind (the run evaluated it again on its data, robustness.ts trialSet) and keeps its
        first-recorded place."""
        parts = split['parts']
        with self.connect() as c:
            changed = c.execute(f'''UPDATE edge_bff.backtest_jobs SET state='FINISHED',engine_version=%s,registry_version=%s,
                data_version=%s,result_bytes=%s,duration_ms=%s,lease_token=NULL,lease_expires_at=NULL,finished_at=now(),
                updated_at=now() WHERE {self._FENCE} RETURNING *''',
                (split['versions']['engine_version'], split['versions']['registry_version'],
                 split['versions']['data_version'], sum(len(p) for _, p in parts), split['duration_ms'],
                 row['request_id'], row['lease_token'])).fetchone()
            if not changed:
                return None
            with c.cursor() as cur:
                cur.executemany('''INSERT INTO edge_bff.backtest_results(request_id,part,payload,bytes,sha256)
                    VALUES (%s,%s,%s,%s,%s)''',
                    [(row['request_id'], name, payload, len(payload), hashlib.sha256(payload).hexdigest())
                     for name, payload in parts])
                cur.executemany('''INSERT INTO edge_bff.backtest_trials(owner_key,lineage_key,variant_hash,sharpe_daily,
                    kind,request_id) VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (owner_key,lineage_key,variant_hash)
                    DO UPDATE SET sharpe_daily=EXCLUDED.sharpe_daily,kind=EXCLUDED.kind,request_id=EXCLUDED.request_id,
                    updated_at=now()''',
                    [(row['owner_key'], row['lineage_key'], h, sharpe, kind, row['request_id'])
                     for h, sharpe, kind in split['trials']])
        self._log(changed, parts=len(parts), bytes=changed['result_bytes'])
        return changed

    def prune(self, days=RESULT_DAYS, limit=PRUNE_BATCH):
        """Result parts of this site's jobs older than `days`, at most `limit` of them (one transaction; the loop calls
        it again while a batch is full); the parts deleted."""
        with self.connect() as c:
            return c.execute('''DELETE FROM edge_bff.backtest_results WHERE (request_id, part) IN (
                    SELECT r.request_id, r.part FROM edge_bff.backtest_results r
                    JOIN edge_bff.backtest_jobs j ON j.request_id = r.request_id
                    WHERE r.created_at<now()-%s*interval '1 day' AND j.site=%s LIMIT %s)''',
                             (days, self.site, limit)).rowcount


def not_ready_error(e):
    """The StoreError BACKTEST_NOT_READY (the backtest tables are missing), else None."""
    return e if isinstance(e, StoreError) and e.code == 'BACKTEST_NOT_READY' else None


class BacktestLoop:
    """One job at a time (the worker computes one at a time): claim the oldest queued job under a lease, hand it to the
    worker with its line's prior trials, follow it every EDGE_POLL_SECONDS (progress, cancellation, timeout), store
    the finished result. Never resubmits: a job the worker lost, or one reap took because its lease expired, ends
    FAILED WORKER_LOST."""

    def __init__(self, settings, store, worker):
        self.settings, self.store, self.worker = settings, store, worker
        # owner key -> its principal now (Backtests.routes sets the app's Auth.owner_principal; on its own, as a test
        # builds it, the same resolution from these settings)
        accounts = AccountStore(store.store) if hasattr(store, 'store') else None
        self.access = lambda owner: owner_principal(settings, accounts, owner)
        self.stopping = asyncio.Event()
        self.timings = {}      # request_id -> JobTiming of a job this loop follows (EXEC-MU-RUNTIME Phase 0)

    def timing(self, row):
        """The JobTiming of the job this loop follows (a throwaway one for a step called on its own, as a test does)."""
        return self.timings.get(row['request_id']) or JobTiming(row)

    async def call(self, fn, *args):
        return await asyncio.to_thread(fn, *args)

    async def sleep(self, seconds):
        try:
            await asyncio.wait_for(self.stopping.wait(), timeout=seconds)
        except asyncio.TimeoutError:
            pass

    async def run(self):
        # None: not pruned yet, so at the start. Never 0: time.monotonic() counts from an unspecified point (on Linux the
        # host's boot), so on a host up for less than PRUNE_SECONDS a 0 would skip the start's prune.
        pruned_at, not_ready, prune_failures = None, False, 0
        while not self.stopping.is_set():
            # ERRORS R2-33: the prune and the reap are each tried on their own, so one that fails never stops the claim
            # of the queued jobs; a failed prune is tried again after a backoff that doubles up to PRUNE_SECONDS
            if pruned_at is None or time.monotonic() - pruned_at > PRUNE_SECONDS:
                try:
                    for _ in range(PRUNE_BATCHES):
                        if (await self.call(self.store.prune) or 0) < PRUNE_BATCH:
                            break
                    pruned_at, prune_failures = time.monotonic(), 0
                except Exception as e:
                    prune_failures += 1
                    # the next try after the backoff: pruned_at as if the last prune were that long before it
                    wait = min(PRUNE_SECONDS, self.settings.poll_seconds * 2 ** prune_failures)
                    pruned_at = time.monotonic() - PRUNE_SECONDS + wait
                    if not_ready_error(e) is None:     # the missing tables are reported once, by the claim below
                        logger.error(json.dumps({'event': 'backtest_prune_failed', **self.failure(e)}))
            try:
                for lost in await self.call(self.store.reap):
                    await self.cancel_quietly(lost)    # the worker may still compute it: free it for the next job
            except Exception as e:
                if not_ready_error(e) is None:
                    logger.error(json.dumps({'event': 'backtest_reap_failed', **self.failure(e)}))
            try:
                row = await self.call(self.store.claim, self.settings.lease_seconds)
                not_ready = False
                if row:
                    measured('backtest_claim', request_id=row['request_id'],
                             queue_wait_ms=db_ms(row.get('started_at'), row.get('created_at')))
                    await self.process(row)
                else:
                    await self.sleep(self.settings.poll_seconds)
            except StoreError as e:
                if e.code == 'BACKTEST_NOT_READY' and not not_ready:
                    logger.error('backtest_tables_missing')
                not_ready = e.code == 'BACKTEST_NOT_READY'
                await self.sleep(self.settings.poll_seconds)
            except Exception as e:
                # Database/client exceptions can contain credentials. No raw traceback/body in service logs: failure_of.
                logger.error(json.dumps({'event': 'backtest_queue_operation_failed', **self.failure(e)}))
                await self.sleep(self.settings.poll_seconds)

    def failure(self, e):
        """failure_of for this loop's database (the password of its URL is what a log line must not carry)."""
        return failure_of(e, getattr(getattr(self.store, 'store', None), 'url', None) or '')

    async def _heartbeat(self, row, task):
        wait = self.settings.heartbeat_seconds
        while not task.done() and not self.stopping.is_set():
            await self.sleep(wait)
            if task.done():
                return
            try:
                renewed = await self.call(self.store.heartbeat, row, self.settings.lease_seconds)
            except psycopg.OperationalError as e:
                # tried again after a poll, so the lease is renewed soon after the database is back (the token fence
                # keeps an expired lease renewable until reap takes it)
                self.store_failed('heartbeat', row['request_id'], e)
                wait = min(self.settings.poll_seconds, self.settings.heartbeat_seconds)
                continue
            except Exception as e:
                self.store_failed('heartbeat', row['request_id'], e)   # no retry mends it: the lease is left to expire
                return
            if not renewed:
                # The job is no longer this follower's. The follower is not cancelled: its next call, fenced as every
                # one is, finds that out and logs it (lost) with the result it may hold.
                return
            wait = self.settings.heartbeat_seconds

    def store_failed(self, step, job_id, e):
        """A database call of the loop that failed while it followed a job, logged by failure_of."""
        logger.error(json.dumps({'event': 'backtest_job_store_failed', 'step': step, 'request_id': job_id,
                                 **self.failure(e)}))

    async def lost(self, row, step, held=False):
        """A fenced call of the follower (step) matched no row: its lease token no longer holds a RUNNING job. Logged
        once, with the job's state and error code read then, which tell why: reap took the job (FAILED WORKER_LOST),
        or an end or store of this follower committed although the database's answer did not arrive (FINISHED: the
        result is stored; FAILED or CANCELLED with that end). result_held: the follower held a fetched result."""
        try:
            found = await self.call(self.store.state_of, row['request_id'])
        except Exception as e:     # only this line reads it
            self.store_failed('lost', row['request_id'], e)
            found = None
        logger.warning(json.dumps({'event': 'backtest_lease_lost', 'request_id': row['request_id'], 'step': step,
                                   'result_held': held, 'state': found and found['state'],
                                   'code': found and found['code']}))

    async def end_job(self, row, deadline, *args, held=False):
        """store.end(row, *args), made again after a poll while the database fails in a way a retry may mend
        (OperationalError), until EDGE_LEASE_SECONDS past the job's deadline; then it raises: the follower gives up,
        its lease expires and reap ends the job WORKER_LOST. An end the fence refused is logged by lost."""
        while True:
            try:
                changed = await self.call(self.store.end, row, *args)
            except psycopg.OperationalError as e:
                if self.stopping.is_set() or time.monotonic() >= deadline + self.settings.lease_seconds:
                    raise
                self.store_failed('end', row['request_id'], e)
                await self.sleep(self.settings.poll_seconds)
                continue
            if changed is None:
                await self.lost(row, 'end', held)
            else:
                self.timing(row).ended = changed
            return changed

    async def process(self, row):
        task = asyncio.create_task(self.execute(row))
        beat = asyncio.create_task(self._heartbeat(row, task))
        try:
            await task
        finally:
            beat.cancel()
            await asyncio.gather(beat, return_exceptions=True)

    async def cancel_quietly(self, job_id):
        try:
            return await self.call(self.worker.cancel, job_id)
        except WorkerUnavailable:
            return False

    async def known(self, job_id):
        """Whether the worker has this job (an earlier POST reached it although its answer did not reach us)."""
        code, _ = await self.call(self.worker.call, 'GET', f'/v1/jobs/{job_id}')
        return code == 200

    def yield_seconds(self):
        """How long this loop leaves the free slot to the other site's waiting job after its own (SH1): three polls."""
        return max(3 * self.settings.poll_seconds, 1.0)

    async def worker_slot(self):
        """Waits for the shared worker's slot (BacktestStore.take_worker_slot, 3c check C3-11), trying again after each
        poll; None when the loop stops first. The job's lease is renewed meanwhile (process: its heartbeat runs)."""
        while not self.stopping.is_set():
            try:
                slot = await self.call(self.store.take_worker_slot, self.yield_seconds())
            except Exception as e:
                logger.error(json.dumps({'event': 'backtest_worker_slot_failed', **self.failure(e)}))
                slot = None
            if slot is not None:
                return slot
            await self.sleep(self.settings.poll_seconds)
        return None

    async def execute(self, row):
        timing = self.timings[row['request_id']] = JobTiming(row)
        slot = await self.worker_slot()
        try:
            if slot is None:
                return                       # stopping: the lease expires and reap ends the job, as for any stop
            # the job's own time starts once the worker is its (a wait for the other site's job uses none of it)
            deadline = time.monotonic() + self.settings.backtest_timeout_seconds
            if await self.dispatch(row, deadline):
                timing.at('accepted_ms')
                await self.follow(row, deadline)
        finally:
            if slot is not None:
                await self.call(self.store.give_worker_slot, slot)
            del self.timings[row['request_id']]
            measured('backtest_job_timing', **timing.line())

    async def dispatch(self, row, deadline):
        """POST /v1/jobs until the worker has the job; False when the job ended here instead (cancelled before it was
        handed over, refused by the worker, timeout, or the worker unreachable WORKER_RETRIES times in a row). A
        database failure a retry may mend (OperationalError) is no unanswered worker call: the read is made again
        after a poll until the deadline, which is checked before it (as the follower checks it), and every end is made
        again by end_job."""
        job_id, failures, timing = row['request_id'], 0, self.timing(row)
        while not self.stopping.is_set():
            if time.monotonic() >= deadline:
                await self.end_job(row, deadline, 'FAILED', {'code': 'TIMEOUT'})
                return False
            try:
                current = await self.call(self.store.current, row)
                if current is None:
                    await self.lost(row, 'dispatch')
                    return False
                if current['cancel_requested']:
                    await self.end_job(row, deadline, 'CANCELLED')
                    return False
                prior = await self.call(self.store.prior_trials, row['owner_key'], row['lineage_key'])
                owner_trials = await self.call(self.store.owner_trials, row['owner_key'], timeframe_of(row['request']))
                # EXEC-BACKTEST-REVAMP P5, EXEC-MU-ACCOUNTS Phase 1: the owner's rights as they are now, from its
                # principal (an admin right taken away while the job waited: the worker refuses it, CONDITION_RESTRICTED).
                # Phase 3b (CONTRACT.md 8b): its allow and limits too (an item the plan lost meanwhile: the worker refuses
                # it, 403 CAPABILITY_REQUIRED, and the job ends FAILED with that refusal)
                principal = await self.call(self.access, row['owner_key'])
                context = context_of(principal, 'backtest')
            except psycopg.OperationalError as e:
                self.store_failed('dispatch', job_id, e)
                await self.sleep(self.settings.poll_seconds)
                continue
            if not principal.can(RUN):
                # EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b): the plan lost backtest.run while the job waited (a
                # downgrade or an ended plan): the job ends with the principal's refusal, never reaching the worker
                refused = principal.refusal(RUN)
                await self.end_job(row, deadline, 'FAILED', {'code': refused.code,
                                                              'message': words(refused.code, 403, refused.details),
                                                              'details': refused.details})
                return False
            body = {'job_id': job_id, 'request': row['request'],
                    'context': {'job_id': job_id, 'prior_trials': prior, 'owner_trials': owner_trials, **context}}
            timing.fields['prior_trials'] = len(prior)
            try:
                sent = time.monotonic()
                code, data = await self.call(self.worker.call, 'POST', '/v1/jobs', body)
                timing.fields['post_ms'] = ms_since(sent)
                if 200 <= code < 300:
                    return True
                found = error_of(data)
                if found is None:
                    raise WorkerUnavailable()     # an answer outside the worker's API (e.g. a route it does not have)
                if code == 409 and found['code'] == 'BUSY':
                    # another job computes there; ours only when an earlier, unanswered POST reached the worker
                    timing.fields['busy'] += 1
                    if await self.known(job_id):
                        return True
                    failures = 0
                    await self.sleep(self.settings.poll_seconds)
                    continue
                # the worker refused the job (validation or data error at hand-over, CAPABILITY_REQUIRED with its
                # display_name): its error, as it gave it
                await self.end_job(row, deadline, 'FAILED', named(found))
                return False
            except WorkerUnavailable:
                failures += 1
                try:
                    if await self.known(job_id):
                        return True
                except WorkerUnavailable:
                    pass
                if failures >= WORKER_RETRIES:
                    await self.end_job(row, deadline, 'FAILED', {'code': 'WORKER_LOST'})
                    return False
                await self.sleep(self.settings.poll_seconds)
        return False

    async def follow(self, row, deadline):
        """GET /v1/jobs/{id} every poll: progress while it runs, the cancellation once asked, the result when it is
        FINISHED, the worker's error or cancellation as the job's end; TIMEOUT after BACKTEST_TIMEOUT_SECONDS. A
        database failure a retry may mend (OperationalError) is no unanswered worker call, so it is not counted in
        WORKER_RETRIES: the poll is made again at the next one until the same deadline, a result whose store failed so
        is kept here and stored again at every poll (RESULT_NOT_STORED at the deadline), and every end is made again
        by end_job."""
        job_id, failures, cancel_sent, shown, held = row['request_id'], 0, False, row['progress'], None
        timing = self.timing(row)
        while not self.stopping.is_set():
            await self.sleep(self.settings.poll_seconds)
            if self.stopping.is_set():
                return
            if time.monotonic() >= deadline:
                if held is not None:
                    await self.end_job(row, deadline, 'FAILED', NOT_STORED, held=True)
                    return
                await self.cancel_quietly(job_id)
                await self.end_job(row, deadline, 'FAILED', {'code': 'TIMEOUT'})
                return
            try:
                current = await self.call(self.store.current, row)
                if current is None:
                    await self.lost(row, 'follow', held is not None)
                    return
                if held is not None:
                    if await self.keep(row, held, deadline):
                        return
                    continue
                if current['cancel_requested'] and not cancel_sent:
                    cancel_sent = await self.cancel_quietly(job_id)
                asked = time.monotonic()
                try:
                    code, data = await self.call(self.worker.call, 'GET', f'/v1/jobs/{job_id}')
                except WorkerUnavailable:
                    code, data = None, None
                self.polled(timing, job_id, asked, code, data)
                if code == 404:
                    await self.end_job(row, deadline, 'FAILED', {'code': 'WORKER_LOST'})
                    return
                state = data.get('state') if code == 200 and isinstance(data, dict) else None
                ended = None
                if state in ('QUEUED', 'RUNNING', *ENDED):
                    # the worker's progress; once the job ended there, its final one (FINISHED: finalizing 1/1),
                    # which the last poll while it ran did not see. Stored before the end, so the ended job reports it.
                    progress = data.get('progress') if isinstance(data.get('progress'), dict) else None
                    if progress != shown:
                        if not await self.call(self.store.progress, row, progress):
                            await self.lost(row, 'progress')
                            return
                        shown = progress
                if state in ('QUEUED', 'RUNNING'):
                    failures = 0
                    continue
                reported = data.get('duration_ms') if state else None
                duration = int(reported) if finite(reported) and reported >= 0 else None
                if state == 'FINISHED':
                    ended = await self.ingest(row, deadline)
                    if isinstance(ended, dict):          # fetched and split, its store failed: stored again next poll
                        held = ended
                        continue
                elif state == 'FAILED':
                    ended = await self.end_job(row, deadline, 'FAILED', named(error_of(data)) or {'code': 'WORKER_FAILED'},
                                               duration) or True
                elif state == 'CANCELLED':
                    ended = await self.end_job(row, deadline, 'CANCELLED', None, duration) or True
                if ended:
                    return
                failures += 1     # no answer, an answer outside the API, or a result that could not be fetched yet
                if failures >= WORKER_RETRIES:
                    await self.end_job(row, deadline, 'FAILED', {'code': 'WORKER_LOST'})
                    return
            except psycopg.OperationalError as e:
                self.store_failed('follow', job_id, e)

    @staticmethod
    def polled(timing, job_id, asked, code, data):
        """One status read of the follower as a backtest_poll line (EXEC-MU-RUNTIME Phase 0): its round trip, the state and
        progress the worker answered (none when it did not answer as its API says); the first read that sees the job
        ended there marks seen_end_ms, and a failed or cancelled job's own duration is the worker's time."""
        ms = ms_since(asked)
        timing.fields['polls'] += 1
        status = data if code == 200 and isinstance(data, dict) else {}
        progress = status.get('progress') if isinstance(status.get('progress'), dict) else {}
        state = status.get('state') if isinstance(status.get('state'), str) else None
        measured('backtest_poll', request_id=job_id, n=timing.fields['polls'], ms=ms, status=code, state=state,
                 phase=progress.get('phase'), done=progress.get('done'), total=progress.get('total'))
        if state in ENDED and 'seen_end_ms' not in timing.fields:
            timing.at('seen_end_ms')
            if state != 'FINISHED' and finite(status.get('duration_ms')):
                timing.fields['worker_ms'] = int(status['duration_ms'])

    async def ingest(self, row, deadline):
        """Fetch, split and store the finished result. True when the job ended (FINISHED, or FAILED RESULT_INVALID /
        LIMIT_EXCEEDED / WORKER_LOST), None to fetch again at the next poll (no answer yet; follow bounds these
        attempts), the split result when its store failed (follow keeps it and stores it again; the result is fetched
        once). The worker answering that it does not have the result, 404 UNKNOWN_JOB or 410 RESULT_GONE (a newer job
        started there and replaced it), ends the job WORKER_LOST at once: no later fetch can get it."""
        timing, asked = self.timing(row), time.monotonic()
        try:
            code, raw = await self.call(self.worker.result, row['request_id'])
        except WorkerUnavailable:
            return None
        except ResultTooLarge:
            timing.fields['fetch_ms'] = ms_since(asked)
            limit = self.settings.backtest_max_result_bytes
            await self.end_job(row, deadline, 'FAILED', {'code': 'LIMIT_EXCEEDED', 'message':
                f'The backtest result is larger than {limit} bytes of JSON, the most edge-bff stores (BACKTEST_MAX_RESULT_BYTES).'})
            return True
        timing.fields['fetch_ms'] = ms_since(asked)
        if code in (404, 410):
            await self.end_job(row, deadline, 'FAILED', {'code': 'WORKER_LOST'})
            return True
        if code != 200:
            return None
        single = row['request'].get('single') if row['request'].get('mode') == 'single' else None
        timing.fields['json_bytes'], unpacked = len(raw), time.monotonic()
        try:
            split = await self.call(lambda: split_result(loads(raw), (single or {}).get('ticker')))
        except (ValueError, TypeError, AttributeError):
            timing.fields['split_ms'] = ms_since(unpacked)
            await self.end_job(row, deadline, 'FAILED', {'code': 'RESULT_INVALID'})
            return True
        timing.fields['split_ms'], timing.fields['worker_ms'] = ms_since(unpacked), split['duration_ms']
        if split['lineage_key'] != row['lineage_key']:
            logger.warning(json.dumps({'event': 'backtest_lineage_differs', 'request_id': row['request_id']}))
        return True if await self.keep(row, split, deadline) else split

    async def keep(self, row, split, deadline):
        """Store a split result in one transaction (a failure stores nothing), each failure logged by failure_of
        (never the exception's text as it is: it can carry credentials or row values). True when nothing more is to
        be done: stored, the fence refused it (the job no longer this follower's: lost), or a failure no retry mends
        (any other than OperationalError: the data, an integrity or schema error, a bug), which ends the job FAILED
        RESULT_NOT_STORED at once; False when the database failed in a way a retry may mend (a lost connection, a
        timeout, a restart)."""
        timing, storing = self.timing(row), time.monotonic()
        timing.fields['store_attempts'] = timing.fields.get('store_attempts', 0) + 1
        try:
            stored = await self.call(self.store.finish, row, split)
        except Exception as e:
            timing.fields['store_ms'] = ms_since(storing)
            logger.error(json.dumps({'event': 'backtest_result_store_failed', 'request_id': row['request_id'],
                                     **self.failure(e)}))
            if isinstance(e, psycopg.OperationalError):
                return False
            await self.end_job(row, deadline, 'FAILED', NOT_STORED, held=True)
            return True
        timing.fields['store_ms'] = ms_since(storing)
        if stored is None:
            await self.lost(row, 'finish', True)
        else:
            timing.ended = stored
        return True

    def stop(self):
        self.stopping.set()


class Backtests:
    """The backtest feature of one edge-bff app: off (BACKTEST_DISABLED) while BACKTEST_WORKER_URL is empty."""

    def __init__(self, settings, store, worker=None):
        self.settings = settings
        self.store = BacktestStore(store, settings.site)
        self.worker = worker or (WorkerClient(settings) if settings.backtest_worker_url else None)
        self.loop = BacktestLoop(settings, self.store, self.worker) if self.worker else None
        self.ready = False
        self.catalog = {'at': None, 'data': None}
        self.previews = {}     # owner -> its signals preview in flight (latest_preview)
        self.preview_pages = {}  # owner -> {page: the highest seq of its previews that arrived}, PREVIEW_PAGES at most

    async def aclose(self):
        if self.worker:
            await self.worker.aclose()

    async def guard(self):
        if not self.worker:
            raise BacktestError(503, {'code': 'BACKTEST_DISABLED'})
        if not self.ready:
            await asyncio.to_thread(self.store.ready)    # StoreError BACKTEST_NOT_READY while the tables are missing
            self.ready = True

    async def ask(self, method, path, body=None):
        """One relayed worker call (catalog, validate, signals): 2xx -> its JSON; a 4xx with an error -> that error and
        status, as the worker gave them (validation 422, data 424, BUSY 409); its 504 TIMEOUT -> 504 with its error;
        anything else -> 503 BACKTEST_UNAVAILABLE. The worker answers each of these calls within its
        BACKTEST_TIMEOUT_SECONDS (set with ours) or with that 504, so its answer is awaited that long plus one control
        call for it to arrive (else our own timeout would always come first); connecting and sending stay one control
        call. Awaited on the event loop, never in a thread (WorkerClient.acall)."""
        wait = httpx.Timeout(CONTROL_TIMEOUT, read=self.settings.backtest_timeout_seconds + CONTROL_TIMEOUT)
        try:
            code, data = await self.worker.acall(method, path, body, wait)
        except WorkerTimeout as e:
            raise BacktestError(504, e.error)
        except WorkerUnavailable:
            raise BacktestError(503, {'code': 'BACKTEST_UNAVAILABLE'})
        if 200 <= code < 300:
            return data
        found = error_of(data)
        if 400 <= code < 500 and found:
            raise BacktestError(code, named(found))     # a 403 CAPABILITY_REQUIRED with its display_name (Phase 3b)
        raise BacktestError(503, {'code': 'BACKTEST_UNAVAILABLE'})

    @staticmethod
    async def unless_gone(request, work, replaced=None):
        """The result of work, or CallerGone once the caller went away first (FastAPI does not cancel a route whose
        client left), or PreviewReplaced once `replaced` is set first (latest_preview). The call is then cancelled,
        which closes its connection to the worker, and the worker stops a preview whose caller is gone (its server.ts
        preview): a preview the page dropped no longer keeps the worker's one preview thread from the next one.
        It is cancelled through an anyio cancel scope, as httpx's own calls are: the scope delivers its cancellation
        until the call has left it, and no anyio scope inside takes it for its own. A single task.cancel() could be
        lost when it landed as one of those scopes cancelled itself (anyio connect_tcp's, once connected): the call
        then went on to the worker's answer."""
        scope = anyio.CancelScope()
        async def call():
            with scope:
                return await work
        task = asyncio.ensure_future(call())
        async def gone():
            while (await request.receive())['type'] != 'http.disconnect':   # the body is read: only the disconnect is left
                pass
        stops = [asyncio.ensure_future(gone())] + ([asyncio.ensure_future(replaced.wait())] if replaced else [])
        try:
            await asyncio.wait((task, *stops), return_when=asyncio.FIRST_COMPLETED)
        finally:
            for waiting in stops:
                waiting.cancel()
            scope.cancel()
            await asyncio.gather(*stops, task, return_exceptions=True)
        if scope.cancelled_caught:
            if replaced is not None and replaced.is_set():
                raise PreviewReplaced()
            raise CallerGone()
        return task.result()

    async def latest_preview(self, owner, request, body, order=None, context=None):
        """The owner's signals preview, latest wins (CONTRACT.md P8): at most one preview per owner is in flight. A new
        one ends the one still in flight, whose worker call is closed and which answers 409 PREVIEW_REPLACED (unless
        its page's abort closed it already), and is sent to the worker once that one has ended. Pending previews so
        never pile up at the worker, which computes them one at a time, nor here; one that answered, failed or whose
        caller left frees its owner's place, so previews in sequence are unaffected.
        Latest is the page's own order where the preview carries it (order: preview_order), not the order of arrival:
        two previews a page sent close together can arrive here swapped (each waits for its session check in the
        thread pool, main.py session, and the network can swap them too; ERRORS M247). A preview whose page sent a
        newer one that arrived first is one that page dropped already: it answers 409 PREVIEW_REPLACED at once,
        replaces none and never reaches the worker. The same seq again (a retry of the request) is no older one.
        Between pages, and for a preview without an order, arrival order decides as before."""
        if order is not None:
            page, seq = order
            pages = self.preview_pages.setdefault(owner, {})
            if seq < pages.get(page, seq):
                measured('backtest_preview', outcome='stale', tickers=tickers_in(body))   # never sent on
                raise PreviewReplaced()
            pages.pop(page, None)
            pages[page] = seq                    # the dict's order: the page whose preview arrived last is last
            while len(pages) > PREVIEW_PAGES:
                del pages[next(iter(pages))]
        mine = {'replaced': asyncio.Event(), 'ended': asyncio.Event()}
        older = self.previews.get(owner)
        self.previews[owner] = mine
        if older:
            older['replaced'].set()
        # EXEC-MU-RUNTIME Phase 0: one backtest_preview line per preview sent on: owner_wait_ms, the wait for the owner's
        # older preview to end (latest wins); worker_ms, the worker's answer (its own queue and compute together: the
        # worker logs its queue wait apart, server.ts preview_end); the outcome ok, replaced, gone or the error code
        began, timed = time.monotonic(), {'owner_wait_ms': None, 'worker_ms': None}
        async def relay():
            if older:
                waited = time.monotonic()
                await older['ended'].wait()      # its worker call is closed (unless_gone gathered it)
                timed['owner_wait_ms'] = ms_since(waited)
            asked = time.monotonic()
            try:
                # without a context (a call that is no route's) nothing is allowed: never more than a principal's
                return await self.ask('POST', '/v1/signals', {'request': body, 'context': context or NOTHING})
            finally:
                timed['worker_ms'] = ms_since(asked)
        outcome = 'ok'
        try:
            return await self.unless_gone(request, relay(), mine['replaced'])
        except PreviewReplaced:
            outcome = 'replaced'
            raise
        except CallerGone:
            outcome = 'gone'
            raise
        except BacktestError as e:
            outcome = e.error.get('code')
            raise
        except BaseException as e:      # a cancellation (CancelledError is no Exception) is no 'ok' either
            outcome = type(e).__name__
            raise
        finally:
            mine['ended'].set()
            if self.previews.get(owner) is mine:
                del self.previews[owner]
            measured('backtest_preview', outcome=outcome, tickers=tickers_in(body), replaced_older=older is not None,
                     **timed, ms=ms_since(began))

    @staticmethod
    async def json_object(request):
        try:
            body = loads(await request.body() or b'null')
        except ValueError:
            raise BacktestError(422, {'code': 'INVALID_INPUT'})
        if not isinstance(body, dict):
            raise BacktestError(422, {'code': 'INVALID_INPUT'})
        return body

    def routes(self, app, auth):
        settings = self.settings
        auth.ceiling(QUEUED_KEY, settings.backtest_queued_per_owner)   # access.limits reports the applied cap (R1-29)
        # EXEC-MU-ACCOUNTS Phase 1: the loop reads a queued job's owner's rights from the same principal resolution
        if self.loop:
            self.loop.access = auth.owner_principal

        # EXEC-BACKTEST-REVAMP P5, EXEC-MU-ACCOUNTS Phase 1: every route reads the principal's owner and its rights
        # (rights.py), never the configured owner nor a body's. Phase 3a (CONTRACT.md 8b, D5): reads and cancel need
        # backtest.view, signals and submit backtest.run (the dispatch checks backtest.run again, BacktestLoop.dispatch)
        viewing, running, cancelling = auth.need(VIEW), auth.need(RUN, write=True), auth.need(VIEW, write=True)

        async def identity(p: Principal = Depends(viewing)):
            return p.owner_key

        async def writer(p: Principal = Depends(running)):
            return p.owner_key

        async def canceller(p: Principal = Depends(cancelling)):
            return p.owner_key

        def rights(request):
            return rights_of(request.state.principal)

        def context(request):
            # Phase 3b (CONTRACT.md 8b): {rights, allow, limits} of the session's principal on every worker call
            return context_of(request.state.principal, 'backtest')

        @app.exception_handler(BacktestError)
        async def backtest_error(_, exc):
            return JSONResponse(status_code=exc.status, content={'error': exc.error})

        # UD199 (the user 2026-12-11: "Go with option B"): the page asks its catalog and, after its first draw, the
        # Screener's (backtest/src/app.ts, api.screenerCatalog), one after the other; hinted, both start with the frame's
        # document (app/shell_files.py), each for a session holding what its route requires
        first_read(app, 'backtest', '/api/v1/backtests/catalog')
        first_read(app, 'backtest', '/api/v1/screener/catalog')

        @app.get('/api/v1/backtests/catalog')
        async def catalog(request: Request, owner: str = Depends(identity)):
            """The worker's Catalog, kept CATALOG_CACHE_SECONDS; while the worker cannot answer the last one is kept."""
            await self.guard()
            now = time.monotonic()
            if self.catalog['data'] is None or now - self.catalog['at'] >= CATALOG_CACHE_SECONDS:
                try:
                    data = await self.ask('GET', '/v1/catalog')
                except BacktestError:
                    if self.catalog['data'] is None:
                        raise
                else:
                    self.catalog.update(at=now, data=data)
            # the whole catalog is kept once; each session sees the entries its rights allow (the kept one too, while the
            # worker cannot answer), and its own queue limit (C1 Phase 3a F1: the rule shown is the one applied)
            p = getattr(request.state, 'principal', None)
            shown = catalog_for(self.catalog['data'], rights(request), p)
            limits = shown.get('limits') if isinstance(shown, dict) else None
            if p is not None and isinstance(limits, dict) and isinstance(limits.get('queued_per_owner'), int):
                own = p.capped(QUEUED_KEY, settings.backtest_queued_per_owner)
                shown = {**shown, 'limits': {**limits, 'queued_per_owner': min(limits['queued_per_owner'], own)}}
            # ERRORS M653 (the user 2026-12-11: "A dan B bangun"): the answer carries the ETag of its bytes and may be
            # kept by this browser only, asked again every time (as a page file, app/pages.py): the page's plain fetch
            # gets a 304 without a body while this session's catalog is the same, instead of its 20 KB on every open
            body = JSONResponse(shown).body
            etag, cache = '"' + hashlib.sha256(body).hexdigest()[:32] + '"', 'private, no-cache'
            return not_modified(request, etag, cache) or Response(
                body, media_type='application/json', headers={'ETag': etag, 'Cache-Control': cache})

        @app.post('/api/v1/backtests/signals')
        async def signals(request: Request, owner: str = Depends(writer)):
            """SignalsPreview of the picked stocks before a run (no job, no trial), computed by the worker while we wait;
            stopped there when the page leaves before it answers or a newer preview of the owner replaces it
            (latest_preview). client_order is edge-bff's order of a page's previews: it is taken out here, so the
            worker never gets it. A body refused here (422 INVALID_INPUT) is no preview and replaces none."""
            await self.guard()
            body = await self.json_object(request)
            refuse_context(body)
            order = preview_order(body.pop('client_order', None))
            try:
                return JSONResponse(await self.latest_preview(owner, request, body, order, context(request)))
            except CallerGone:
                return Response(status_code=204)    # never sent: uvicorn drops an answer to a closed connection

        @app.post('/api/v1/backtests', status_code=202)
        async def submit(request: Request, p: Principal = Depends(running)):
            """202 {request_id}: the request checked by the worker (its 422 relayed as it is) and queued; the same
            client_request_id returns the same job (the picked stocks in any order, same_request). client_request_id is
            edge-bff's submission key: it is taken out here, so neither /v1/validate nor /v1/jobs (the stored request)
            gets it; every other key goes on as sent."""
            owner = p.owner_key
            await self.guard()
            body = await self.json_object(request)
            refuse_context(body)
            key = body.pop('client_request_id', None)
            if key is None:
                key = 'auto:' + secrets.token_hex(16)
            elif not isinstance(key, str) or not SUBMISSION.fullmatch(key):
                raise BacktestError(422, {'code': 'INVALID_INPUT', 'field': 'client_request_id'})
            # EXEC-MU-RUNTIME Phase 0: one backtest_submit line per submission that reached here (its request_key, the
            # worker's validation and the queue insert timed; a refusal with its code and no request_id)
            began, timed = time.monotonic(), {'validate_ms': None, 'store_ms': None}
            def submitted(**fields):
                measured('backtest_submit', request_key=request_key(body), mode=mode_of(body), tickers=tickers_in(body),
                         **timed, ms=ms_since(began), **fields)
            try:
                row = await asyncio.to_thread(self.store.find, owner, key)
                created = False
                if row is None:
                    asked = time.monotonic()
                    try:
                        checked = await self.ask('POST', '/v1/validate', {'request': body, 'context': context(request)})
                    finally:
                        timed['validate_ms'] = ms_since(asked)
                    checked = checked if isinstance(checked, dict) and checked.get('ok') is True else {}
                    lineage, variant = checked.get('lineage_key'), checked.get('variant_hash')
                    if not all(isinstance(h, str) and HEX64.fullmatch(h) for h in (lineage, variant)):
                        raise BacktestError(503, {'code': 'BACKTEST_UNAVAILABLE'})   # an answer outside the worker's API
                    stored = time.monotonic()
                    try:
                        row, created = await asyncio.to_thread(self.store.submit, owner, key, body, lineage, variant,
                                                               p.capped(QUEUED_KEY, settings.backtest_queued_per_owner))
                    finally:
                        timed['store_ms'] = ms_since(stored)
                elif not same_request(row['request'], body):
                    raise StoreError('SUBMISSION_CONFLICT')
            except (BacktestError, StoreError) as e:
                submitted(code=e.error.get('code') if isinstance(e, BacktestError) else e.code)
                if isinstance(e, StoreError) and e.code == 'QUEUE_FULL':
                    # C3/C1 Phase 3a F1-F2 (CONTRACT.md 3, AGENTS.md "Gates and evidence"): the limit is the plan's
                    # (the catalog's limits.queued_per_owner and access.limits show it before acting); the refusal is
                    # LIMIT_REACHED naming it and the account's own number, and says when to try again
                    allowed = p.capped(QUEUED_KEY, settings.backtest_queued_per_owner)
                    raise Refusal(429, 'LIMIT_REACHED', {'limit': QUEUED_KEY, 'allowed': allowed,
                                                         'retry_after_s': QUEUE_RETRY_SECONDS},
                                  {'Retry-After': str(QUEUE_RETRY_SECONDS)}) from None
                raise
            submitted(request_id=row['request_id'], created=created)
            return JSONResponse(status_code=202, content={'request_id': row['request_id'], 'state': row['state'],
                                                          'created': created})

        @app.get('/api/v1/backtests')
        async def latest(limit: int = Query(default=30, ge=1, le=100), owner: str = Depends(identity)):
            """The owner's latest jobs, newest first: each JobStatus with the request it ran."""
            await self.guard()
            rows = await asyncio.to_thread(self.store.jobs, owner, limit)
            return {'items': [{**status_of(r), 'request': r['request']} for r in rows]}

        @app.get('/api/v1/backtests/{request_id}')
        async def status(request_id: str, owner: str = Depends(identity)):
            await self.guard()
            return status_of(await asyncio.to_thread(self.store.job, owner, request_id))

        async def finished(owner, request_id):
            row = await asyncio.to_thread(self.store.job, owner, request_id)
            if row['state'] != 'FINISHED':
                raise BacktestError(409, {'code': 'NOT_FINISHED'})
            return row

        @app.get('/api/v1/backtests/{request_id}/result')
        async def result(request_id: str, request: Request, owner: str = Depends(identity)):
            """The core part; in single mode with the ticker's events part merged back into events, so the page gets
            the worker's BacktestResult as it was. 410 RESULT_EXPIRED after the 30 days."""
            await self.guard()
            row = await finished(owner, request_id)
            core = await asyncio.to_thread(self.store.part, owner, request_id, 'core')
            if core is None:
                raise BacktestError(410, {'code': 'RESULT_EXPIRED'})
            req = row['request']
            if req.get('mode') == 'single':
                events = await asyncio.to_thread(self.store.part, owner, request_id, f"events:{req['single']['ticker']}")
                if events is None:
                    raise BacktestError(410, {'code': 'RESULT_EXPIRED'})
                def merge():
                    whole, ticker = loads(gzip.decompress(core)), loads(gzip.decompress(events))
                    whole['events'] = {**whole['events'], 'conditions': ticker['conditions'], 'exits': ticker['exits']}
                    return packed(whole)
                core = await asyncio.to_thread(merge)
            return json_part(request, core)

        @app.get('/api/v1/backtests/{request_id}/events')
        async def events(request_id: str, request: Request, ticker: str = Query(pattern=r'^[A-Z0-9]{1,12}$'),
                         owner: str = Depends(identity)):
            """{conditions, exits} of one ticker of a finished run (the part events:<ticker>)."""
            await self.guard()
            await finished(owner, request_id)
            payload = await asyncio.to_thread(self.store.part, owner, request_id, f'events:{ticker}')
            if payload is None:
                if not await asyncio.to_thread(self.store.has, owner, request_id, 'core'):
                    raise BacktestError(410, {'code': 'RESULT_EXPIRED'})
                raise BacktestError(404, {'code': 'EVENTS_NOT_FOUND', 'field': 'ticker'})
            return json_part(request, payload)

        @app.post('/api/v1/backtests/{request_id}/cancel')
        async def cancel(request_id: str, owner: str = Depends(canceller)):
            """202 with the job: a queued job is CANCELLED at once, a running one is stopped at the worker by the loop.
            409 NOT_RUNNING when it had already ended."""
            await self.guard()
            row = await asyncio.to_thread(self.store.cancel, owner, request_id)
            if row is None:
                raise BacktestError(409, {'code': 'NOT_RUNNING'})
            return JSONResponse(status_code=202, content=status_of(row))
