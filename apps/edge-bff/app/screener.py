"""EDGE screener in edge-bff (EXEC-SCREENER, go 2026-10-28; report API CONTRACT section 8, TARGET ARCHITECTURE 6.14 and
6.16, PAGE LOAD SEQUENCE 6c.5): the public /api/v1/screener routes, the relay to the private screener-worker (its
catalog, universe, run, preview, validate and counts) and the store of the owner's saved items and watchlist (migration
20261028_001). edge-bff computes nothing: it relays the worker's answers as the worker gave them and reads of them only
the fields named here (of every answer its versions; of a validation its definition_hash; of an error its code, field,
message and details). Wire types: apps/edge-bff/screener/src/core/contract.ts.

MULTI-USER SCALE AND COST 6d.5-6d.6 (review 2026-10-28): every worker call but /health carries the opaque owner tag
x-screener-owner; the run, preview, counts and validate answers the worker sends gzip are passed on as its bytes, never
parsed (only the versions at their start are read, for the catalog drop of 6c.5 item 4); latest wins per (owner, page);
the worker's DATA_VERSION_PENDING is retried once on a new connection, then 503 SCREENER_NOT_READY with Retry-After 2;
the catalog and the universe never go back to an older publication."""
import asyncio
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
import functools
import gzip
import hashlib
import hmac
import json
import logging
import re
import time
import zlib

import httpx
import psycopg
from fastapi import Depends, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb

from .errors import plan_cap
from . import wake
from .principal import Principal
from .allow import NOTHING, context_of, digest, named
from . import releases, served, shell_files
from .catalog import holds_entry, holds_every, tab_hidden, tab_kind, timeframes_kept
from .rights import ADMIN_RIGHTS, POINT_IN_TIME, refuse_context, rights_of
from .watchlist import LISTS, PER_LIST, WatchlistStore
from .backtest import (CONTROL_TIMEOUT, PREVIEW_PAGES, Backtests, BacktestError, CallerGone, PreviewReplaced, accepts_gzip,
                       dumps, error_of, loads, preview_order)

logger = logging.getLogger('edge_bff.screener')

ITEM_ID = re.compile(r'scr_[0-9a-f]{32}')          # migration 20261028_001; contract.ts ITEM_ID
TICKER = re.compile(r'[A-Z0-9]{1,12}')             # terminal-api's ticker rule (migration 20261028_001; contract.ts TICKER)
HEX64 = re.compile(r'[0-9a-f]{64}')
KINDS = ('screen', 'metric')
TABLES = ('screener_items', 'watchlist_items')
SCHEMA_VERSION = 1                                  # contract.ts SCHEMA_VERSION
WORKER_KEY_HEADER = 'x-screener-worker-key'         # contract.ts WORKER_KEY_HEADER
OWNER_HEADER = 'x-screener-owner'                   # contract.ts WORKER_OWNER_HEADER (report 8.11, 6d.6)
# The worker's refusals edge-bff passes on, each with the status report 8.8 gives it (contract.ts ERROR_STATUS). Any
# other 4xx (a code outside the contract, another status, a route the worker does not have) is an answer outside its
# API: 503 SCREENER_UNAVAILABLE. TIMEOUT (504) and SCREENER_NOT_READY (503) are read in ScreenerWorker.call;
# DATA_VERSION_PENDING (409, worker-only) never reaches the page (Screeners.ask).
RELAYED = {'INVALID_INPUT': 422, 'INVALID_CONDITION': 422, 'UNKNOWN_INDICATOR': 422, 'PARAM_OUT_OF_RANGE': 422,
           'METRIC_UNAVAILABLE': 422, 'LIMIT_EXCEEDED': 422, 'DATA_UNAVAILABLE': 424, 'DATA_INTEGRITY': 424, 'BUSY': 409,
           'DATA_VERSION_CHANGED': 409, 'REQUEST_TOO_LARGE': 413,
           # EXEC-BACKTEST-REVAMP P5 (K8 b): an admin-only entry without the session's right; a context not formed here
           'CONDITION_RESTRICTED': 422, 'INVALID_CONTEXT': 422,
           # EXEC-MU-ACCOUNTS Phase 3b (CONTRACT.md 8b): an item outside context.allow; relayed with its display_name
           'CAPABILITY_REQUIRED': 403}
PENDING_RETRY_SECONDS = 2                           # report 8.8 and 6d.4 rule 3: Retry-After of a DATA_VERSION_PENDING
# Not derivable: the most bytes edge-bff reads of one worker answer (as received, and again once inflated). The worker
# caps its own answers (SCREENER_MAX_RESPONSE_BYTES, 2 MB of JSON initially, report 8.9); this is only the backstop
# against an answer outside its API, far above any answer the worker's cap lets through. A worker of the same protocol whose
# answers are not capped so gives its own (ScreenerWorker answer_bytes: the pattern-worker's, app/pattern_scan.py ANSWER_BYTES).
WORKER_ANSWER_BYTES = 16 * 1024 * 1024
PEEK_BYTES = 4096        # of a relayed gzip answer, the inflated head read for its versions (they open every answer)
PEEK_PRICE = re.compile(rb'"price_data"\s*:\s*"([^"\\]{1,200})"')
PEEK_PUBLISHED = re.compile(rb'"published_at"\s*:\s*"([^"\\]{1,64})"')
WORKER_ETAG = re.compile(r'(?:W/)?"[0-9A-Za-z_.:+/=-]{1,200}"')
NAME_MAX = 120                                      # migration 20261028_001: length 1-120, trimmed
DEFINITION_BYTES = 65536                            # migration 20261028_001 (octet_length(definition::text)); report 8.9
INFLIGHT_PER_PAGE = 1                               # report 8.9: one screen and one preview in flight per (owner, page)
REQUEST_BYTES = 131072                              # main.py protections (the house body cap); report 8.9
# Report 8.4: edge-bff reads the worker's /health at most every 60 s and refetches the catalog and the universe only
# when its versions or published_at changed (versions_key: an advance keeps the versions, not the documents; M299).
HEALTH_SECONDS = 60
# Not derivable: how long a /health read may take. The worker answers it from memory (report 8.11), so a few seconds
# bound it; a page's catalog waits for it at most once a minute.
HEALTH_TIMEOUT = 5
# P12 (a), user 2026-10-28; values set in Phase 1 (report 13 P12: "PROPOSED: the PIN_LIMIT precedent, at most 500
# each"; report 11b: SCREENER_MAX_COUNTS is at least SCREEN_LIMIT, so every saved screen is counted in one counts call,
# initially 50). SCREEN_LIMIT holds for each kind: at most 50 saved screens and 50 My metrics per owner.
SCREEN_LIMIT = 50
PRESET_KIND = 'screener_preset'                      # the release kind of the presets (releases.KINDS; re-check R1-32)
# 3f (ERRORS M520): the catalog's lists of items, each with the release kinds its ids belong to and the kind of an id the
# release file does not list (lab in every kind): the technical indicators; the metrics and fundamentals, which hold the
# Flow entries (kind 'flow'), the candlestick patterns and the Screener's own metrics (their ids do not repeat across
# these kinds)
METRIC_KINDS = ('flow_indicator', 'candle_pattern', 'screener_metric')


def item_id(x):
    """The id of something the worker sent (a catalog entry, a preset, a preset's item): its `id` when it is an object
    whose id is a string, else None, so it is no item. Every reader of the worker's ids goes through it (3f checker
    CAT-7: a list id raised a 500; round 2, CS-3: the same in a preset's items gave a 503 for every session without the
    point-in-time right)."""
    return x['id'] if isinstance(x, dict) and isinstance(x.get('id'), str) else None


def listed(data, name):
    """A list the worker's document holds under `name`, or [] when the document or the list is not one."""
    value = data.get(name) if isinstance(data, dict) else None
    return value if isinstance(value, list) else []


def item_key(name, entry):
    """(list name, id) of an item entry, or None for anything else (item_id)."""
    return (name, item_id(entry)) if item_id(entry) is not None else None
ITEM_LISTS = (('indicators', ('indicator',), lambda e: 'indicator'),
              ('metrics', METRIC_KINDS, lambda e: 'flow_indicator' if e.get('kind') == 'flow' else 'screener_metric'),
              ('fundamentals', METRIC_KINDS, lambda e: 'flow_indicator' if e.get('kind') == 'flow' else 'screener_metric'))
WATCHLIST_LIMIT = PER_LIST                           # EXEC-WATCHLIST 2A: the star fills the first list (50, app/watchlist.py)
# EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b, D5): reads need screener.view, runs and saves screener.run; the saved items
# and the star are capped by the plan's limits, at most the constants above (HARD; Principal.capped)
VIEW, RUN = 'screener.view', 'screener.run'
LIMIT_KEYS = {'saved_items': 'screener.saved_items', 'watchlist': 'watchlist.per_list', 'lists': 'watchlist.lists'}
# the star reads and writes the Watchlist's first list, so it needs the Watchlist too (C2 Phase 3a: data of another tab
# needs that tab's capability as well as the Screener's)
WATCHLIST_VIEW = 'watchlist.view'
# Not derivable: the Retry-After of 503 SCREENER_NOT_READY. A missing table waits for a migration (minutes at least);
# a worker without a snapshot that names no wait of its own loads one in seconds to a few minutes (report 6.5, 11b S14).
TABLES_RETRY_SECONDS = 60
WORKER_RETRY_SECONDS = 10
GZIP_MIN_BYTES = 1024          # smaller answers go as they are (gzip would add more than it saves)
INLINE_BYTES = 65536           # larger answers are parsed and packed in a thread, not on the event loop
REVIEWS_KEPT = 4096            # re-validation results kept in memory (per definition and registry versions)
# The universe a My metric (one test) is validated in: the required fields of contract.ts UniverseDef only, so the
# validation is the test's own (the worker checks the test as it checks a condition of a screen).
METRIC_UNIVERSE = {'security_types': ['stock'], 'traded_on_eval_date': False, 'exclude_price_breaks': False}   # EXEC-PRICE-DISTORTION: nothing hidden
METRIC_CONDITION = 'conditions[0].test'

# Report 8.8: every refusal edge-bff itself gives names the field where there is one and the fix (AGENTS.md "Gates and
# evidence" (d)); the worker's refusals are relayed as it gave them.
MESSAGES = {
    'SCREENER_DISABLED': 'The screener is switched off on this environment.',
    'SCREENER_NOT_READY': 'The screener is starting; retry after the stated seconds.',
    'SCREENER_UNAVAILABLE': 'The screener service cannot be reached; retry shortly.',
    'SCREEN_REPLACED': 'A newer request replaced this one.',
    'PREVIEW_REPLACED': 'A newer request replaced this one.',
    'NOT_FOUND': 'This saved item no longer exists; reload the list.',
    'REVISION_CONFLICT': 'This item was changed or saved elsewhere; reload it, or save it as a copy.',
    'NAME_TAKEN': 'A saved item of this kind already has this name; choose another name, or open that item and replace it.',
    'REQUEST_TOO_LARGE': 'The definition is too large: remove conditions or filters.',
}
REPLACED = {'run': 'SCREEN_REPLACED', 'preview': 'PREVIEW_REPLACED'}


def failure(code, status, field=None, message=None, details=None, headers=None):
    error = {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES[code],
             **({'details': details} if details else {})}
    return ScreenerError(status, error, headers)


# the keys by which a reference of the Screener's grammar names its item, as the worker's own walk reads them (screener
# core definitionItems): a metric or a Flow entry by `metric`, a technical indicator by `indicator`, a pattern or a
# candle by `type`, a universe attribute by `attr` (3f checker CAT-2)
REFERENCE_KEYS = ('metric', 'indicator', 'type', 'attr')


def reads_any(x, ids):
    """Whether a preset's definition reads an item of `ids` anywhere: a reference {"kind": ..., <REFERENCE_KEYS>: id} at
    any depth (Stage C F6, ERRORS M458; 3f, M520)."""
    if isinstance(x, list):
        return any(reads_any(v, ids) for v in x)
    if isinstance(x, dict):
        if isinstance(x.get('kind'), str) and any(isinstance(x.get(k), str) and x[k] in ids for k in REFERENCE_KEYS):
            return True
        return any(reads_any(v, ids) for v in x.values())
    return False


def preset_reads(preset, ids):
    """Whether a preset reads an item of `ids`: through its definition (reads_any) or through the worker's own walk of
    it (`items`, [{kind, id}], present since the worker's presetItems)."""
    if not isinstance(preset, dict):
        return False
    return reads_any(preset.get('definition'), ids) or any(item_id(it) in ids for it in listed(preset, 'items'))


def held_item(allow, item):
    """Whether an allow ({kind: "*" | [ids]}) holds a preset item {kind, id}; an unknown kind is not held."""
    if item_id(item) is None:
        return False
    granted = allow.get(item.get('kind'))
    return granted == '*' or (isinstance(granted, list) and item_id(item) in granted)


def presets_held(presets, allow):
    """EXEC-MU-ACCOUNTS Phase 3b (C2 F1): the presets a principal may see with their counts: a preset whose `items` (the
    worker's own allow walk) are all held stays as it is, one with an item outside allow is left out, and one without
    `items` (an older worker) stays without counts, never with counts computed for every item."""
    out = []
    for preset in presets:
        items = preset.get('items') if isinstance(preset, dict) else None
        if isinstance(items, list):
            if all(held_item(allow, i) for i in items):
                out.append(preset)
        elif isinstance(preset, dict):
            out.append({**preset, 'match_count': None, 'near_count': None})
    return out


class ScreenerError(Exception):
    """An answer in the contract's error shape {"error": {code, field?, message?, details?}} with its HTTP status (and
    headers: Retry-After of 503 SCREENER_NOT_READY)."""
    def __init__(self, status, error, headers=None):
        self.status, self.error, self.headers = status, error, headers
        super().__init__(error.get('code'))


def invalid(field, message):
    return failure('INVALID_INPUT', 422, field, message)


class WorkerUnavailable(Exception):
    """The worker did not answer as its API says: no connection, a server error, our key refused, or not JSON."""


class WorkerTimeout(WorkerUnavailable):
    """The worker's own 504 TIMEOUT (the call took longer than its SCREENER_DEADLINE_MS): relayed as 504."""
    def __init__(self, error):
        self.error = error
        super().__init__(error['code'])


class WorkerNotReady(WorkerUnavailable):
    """The worker's own 503 SCREENER_NOT_READY (no snapshot loaded yet), with the seconds it names: relayed as 503 with
    Retry-After."""
    def __init__(self, error, retry_after):
        self.error, self.retry_after = error, retry_after
        super().__init__(error['code'])


async def parsed(raw):
    """loads(raw), in a thread when the answer is large (a whole-universe run answer reaches a few MB of JSON)."""
    return loads(raw) if len(raw) <= INLINE_BYTES else await asyncio.to_thread(loads, raw)


def seconds_of(value):
    """A Retry-After value in whole seconds, 1 to 3600, or None."""
    try:
        seconds = int(float(value))
    except (TypeError, ValueError, OverflowError):
        return None
    return min(max(seconds, 1), 3600)


def owner_tag(key, owner):
    """x-screener-owner (report 8.11, 6d.6; contract.ts WORKER_OWNER_TAG): the first 16 hex of
    HMAC-SHA256(SCREENER_WORKER_KEY, owner_key), so the worker can share its threads fairly per owner without learning
    the owner's key."""
    return hmac.new(key.encode(), owner.encode(), hashlib.sha256).hexdigest()[:16]


def inflate(gz, most=None):
    """The JSON bytes of a gzip answer, at most `most` (WORKER_ANSWER_BYTES); ValueError for a broken or larger stream."""
    most = most or WORKER_ANSWER_BYTES
    try:
        d = zlib.decompressobj(16 + zlib.MAX_WBITS)
        raw = d.decompress(gz, most + 1)
    except zlib.error as e:
        raise ValueError('broken gzip stream') from e
    if len(raw) > most or not d.eof:
        raise ValueError(f'gzip answer over {most} bytes or cut short')
    return raw


async def inflated(gz, most=None):
    return inflate(gz, most) if len(gz) <= INLINE_BYTES // 8 else await asyncio.to_thread(inflate, gz, most)


def peeked(gz):
    """(price_data, published_at) read from the inflated head of a relayed gzip answer (its versions and data open every
    worker answer, report 8.3), each None when not there; ValueError for a stream that is no gzip."""
    try:
        head = zlib.decompressobj(16 + zlib.MAX_WBITS).decompress(gz, PEEK_BYTES)
    except zlib.error as e:
        raise ValueError('broken gzip stream') from e
    price, published = PEEK_PRICE.search(head), PEEK_PUBLISHED.search(head)
    return (price.group(1).decode() if price else None), (published.group(1).decode() if published else None)


def when(text):
    """An ISO timestamp (state.json finished_at, data.published_at) as an aware datetime, or None."""
    if not isinstance(text, str):
        return None
    try:
        moment = datetime.fromisoformat(text.replace('Z', '+00:00'))
    except ValueError:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def older(a, b):
    """Whether publication time a is known to be before b (both readable)."""
    a, b = when(a), when(b)
    return a is not None and b is not None and a < b


@dataclass
class Answer:
    """One worker answer: its status; raw, the JSON bytes (None for a relayed gzip 2xx, which is never inflated here);
    gz, the gzip bytes as the worker sent them (None when it sent them plain); data, the parsed JSON (None when not
    parsed or not JSON); the worker's ETag; and the price_data and published_at it was computed at, when known."""
    status: int
    raw: bytes | None
    gz: bytes | None
    data: object
    etag: str | None
    price_data: str | None
    published_at: str | None


class ScreenerWorker:
    """The private screener-worker (report 8.11): every route but /health behind x-screener-worker-key, a private host
    only. Every call is awaited on the event loop (httpx.AsyncClient), never in a thread: a run may wait for the worker
    up to its deadline, and calls holding threads of the default pool would hold up every request that checks the
    session there (main.py session; the backtest.py WorkerClient.acall rule)."""

    def __init__(self, settings, client=None, url=None, key=None, key_header=WORKER_KEY_HEADER, service='screener-worker', answer_bytes=None):
        self.settings = settings
        self.answer_bytes = answer_bytes      # None: WORKER_ANSWER_BYTES, read at each call
        self.client = client      # made on first use, on the loop that uses it
        # EXEC-CHART-PATTERNS CP55 B: the pattern-worker speaks the same protocol with its own address, key and key header
        # (app/pattern_scan.py); the screener-worker's are the settings' (read at each call) and x-screener-worker-key
        self._url, self._key = url, key
        self.key_header, self.service = key_header, service

    @property
    def url(self):
        return self.settings.screener_worker_url if self._url is None else self._url

    @property
    def key(self):
        return self.settings.screener_worker_key if self._key is None else self._key

    def connection(self):
        # EXEC-U4-WORKERS: the worker may sleep when idle; the first call wakes it (app/wake.py). ERRORS M1122: its kept
        # connections are closed after a quiet minute, so a deploy of edge-bff no longer wakes it (the screener-worker
        # only, the user 2026-12-25: "Screener worker saja"; not the pattern-worker, which shares this class)
        idle = wake.IDLE_CLOSE_S if self.service == 'screener-worker' else None
        return httpx.AsyncClient(base_url=self.url, timeout=CONTROL_TIMEOUT,
                                 follow_redirects=False, trust_env=False,
                                 transport=wake.async_transport(self.service, idle_close_s=idle))

    async def call(self, method, path, body=None, timeout=None, key=True, owner=None, relay=False, fresh=False):
        """One call whose answer is the worker's (an Answer): its 504 TIMEOUT is WorkerTimeout, its 503
        SCREENER_NOT_READY WorkerNotReady, any other server error, our key refused (401), an answer larger than
        WORKER_ANSWER_BYTES, in another encoding than gzip, or that is not JSON WorkerUnavailable. With relay, a 2xx the
        worker sent gzip is kept as its bytes and never parsed (report 6d.5): only its versions are read from its head.
        With owner, the owner tag goes with the key. fresh: on a new connection, not the pooled one (the retry of a
        DATA_VERSION_PENDING reaches another replica where the private network spreads connections, 6d.4)."""
        if self.client is None:
            self.client = self.connection()
        headers = {'accept-encoding': 'gzip'}
        if key:
            headers[self.key_header] = self.key
            if owner is not None:
                headers[OWNER_HEADER] = owner_tag(self.key, owner)
        if body is not None:
            headers['content-type'] = 'application/json'
        content = dumps(body) if body is not None else None
        try:
            if fresh:
                async with self.connection() as client:
                    status, sent, received = await self.receive(client, method, path, content, headers, timeout)
            else:
                status, sent, received = await self.receive(self.client, method, path, content, headers, timeout)
        except httpx.HTTPError as e:        # no connection, a timeout, a broken stream
            # the route and the exception class only: never a body, a header or the key (report 6.16)
            logger.warning(json.dumps({'event': f'{self.service.replace("-", "_")}_unreachable', 'path': path, 'error': type(e).__name__}))
            raise WorkerUnavailable() from e
        if received is None:
            logger.error(json.dumps({'event': f'{self.service.replace("-", "_")}_answer_too_large', 'path': path, 'allowed': self.answer_bytes or WORKER_ANSWER_BYTES}))
            raise WorkerUnavailable()
        encoding = sent.get('content-encoding', '').strip().lower()
        if encoding not in ('', 'identity', 'gzip'):
            raise WorkerUnavailable()
        gz = received if encoding == 'gzip' else None
        etag = sent.get('etag') if WORKER_ETAG.fullmatch(sent.get('etag') or '') else None
        if relay and gz is not None and 200 <= status < 300:
            if not sent.get('content-type', '').lower().startswith('application/json'):
                raise WorkerUnavailable()
            try:
                price, published = peeked(gz)
            except ValueError:
                raise WorkerUnavailable()
            return Answer(status, None, gz, None, etag, price, published)
        try:
            raw = received if gz is None else await inflated(gz, self.answer_bytes)
        except ValueError:
            raise WorkerUnavailable()
        try:
            data = await parsed(raw)
        except ValueError:
            data = None
        found = error_of(data)
        if status == 504 and found and found['code'] == 'TIMEOUT':
            raise WorkerTimeout(found)
        if status == 503 and found and found['code'] == 'SCREENER_NOT_READY':
            details = found.get('details') if isinstance(found.get('details'), dict) else {}
            retry = seconds_of(sent.get('retry-after')) or seconds_of(details.get('retry_after_seconds'))
            raise WorkerNotReady(found, retry or WORKER_RETRY_SECONDS)
        if status == 401:
            logger.error(f'{self.service.replace("-", "_")}_key_refused')
        if status >= 500 or status == 401 or data is None:
            raise WorkerUnavailable()
        return Answer(status, raw, gz, data, etag, price_data_of(data), published_of(data))

    async def receive(self, client, method, path, content, headers, timeout):
        """(status, headers, the body as received, still encoded) of one call; the body None once it passed
        the most this worker may answer (reading stops there and the connection is closed)."""
        async with client.stream(method, path, content=content, headers=headers, timeout=timeout or CONTROL_TIMEOUT) as response:
            chunks, size = [], 0
            async for chunk in response.aiter_raw():
                size += len(chunk)
                if size > (self.answer_bytes or WORKER_ANSWER_BYTES):
                    return response.status_code, response.headers, None
                chunks.append(chunk)
            return response.status_code, response.headers, b''.join(chunks)

    async def aclose(self):
        if self.client is not None:
            await self.client.aclose()


def name_error(name):
    """Why a saved item's name is refused (None when it is accepted): 1-120 characters, no space at either end and no
    control character (the migration's CHECK keeps 1-120 and no space at either end)."""
    if not isinstance(name, str) or not 1 <= len(name) <= NAME_MAX:
        return f'name is 1 to {NAME_MAX} characters'
    if name != name.strip():
        return 'name has no space at its start or end'
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in name):
        return 'name has no control character (line break, tab)'
    return None


def has_nul(value):
    """Whether a JSON value holds the character U+0000 in a key or a string (PostgreSQL text and jsonb refuse it)."""
    if isinstance(value, str):
        return '\x00' in value
    if isinstance(value, list):
        return any(has_nul(v) for v in value)
    if isinstance(value, dict):
        return any('\x00' in k or has_nul(v) for k, v in value.items())
    return False


def checked_item(body):
    """kind, name, definition and revision of a PUT items body (contract.ts PutItemRequest); 422 INVALID_INPUT naming the
    field otherwise. The definition's own fields are the worker's to check (/v1/validate); here only its envelope:
    kind 'screen' {definition, view?}, kind 'metric' {test}."""
    unknown = sorted(set(body) - {'kind', 'name', 'definition', 'revision'})
    if unknown:
        raise invalid(unknown[0], f'{unknown[0]} is not a field of a saved item (kind, name, definition, revision)')
    kind, name, definition, revision = body.get('kind'), body.get('name'), body.get('definition'), body.get('revision')
    if kind not in KINDS:
        raise invalid('kind', 'kind is screen or metric')
    problem = name_error(name)
    if problem:
        raise invalid('name', problem)
    if not isinstance(definition, dict):
        raise invalid('definition', 'definition is an object')
    if kind == 'screen':
        extra = sorted(set(definition) - {'definition', 'view'})
        if extra:
            raise invalid(f'definition.{extra[0]}', 'a saved screen holds definition and view only')
        if not isinstance(definition.get('definition'), dict):
            raise invalid('definition.definition', 'a saved screen holds its screen definition (an object)')
        if 'view' in definition and not isinstance(definition['view'], dict):
            raise invalid('definition.view', 'view is an object')
    else:
        if set(definition) != {'test'} or not isinstance(definition['test'], dict):
            raise invalid('definition.test', 'a My metric holds one test (an object) and nothing else')
    if has_nul(definition):
        raise invalid('definition', 'the definition holds the character U+0000, which cannot be saved; remove it')
    if revision is not None and (type(revision) is not int or not 1 <= revision <= 2 ** 63 - 1):
        raise invalid('revision', 'revision is the whole number the item was read with (none to create the item)')
    size = stored_bytes(definition)
    if size > DEFINITION_BYTES:
        raise too_large(size)
    return kind, name, definition, revision


def stored_bytes(definition):
    """The definition's size as the migration's CHECK measures it (octet_length(definition::text)): JSON with a space
    after each colon and comma, as PostgreSQL writes jsonb, in UTF-8. Only a number the database writes out longer than
    Python does (1e+300) can make it larger there; the CHECK refuses that with the same code (ScreenerStore.put)."""
    return len(json.dumps(definition, ensure_ascii=False, allow_nan=False).encode())


def too_large(size=None):
    return failure('LIMIT_EXCEEDED', 422, 'definition',
                   f'A saved definition is at most {DEFINITION_BYTES:,} bytes of JSON: remove conditions or filters.',
                   {'limit': 'saved_definition_bytes', 'allowed': DEFINITION_BYTES, **({'needed': size} if size else {})})


def validated_definition(kind, definition):
    """The Definition /v1/validate checks for a saved item: a screen's own definition; for a My metric its one test as
    the one condition of a screen of the required universe fields."""
    if kind == 'screen':
        return definition['definition']
    return {'universe': METRIC_UNIVERSE, 'conditions': [{'id': 'm', 'enabled': True, 'test': definition['test']}],
            'logic': 'all'}


def item_of(row, review):
    """SavedItem (contract.ts) of a stored row."""
    return jsonable_encoder({k: row[k] for k in ('item_id', 'kind', 'name', 'definition', 'schema_version', 'registry_version',
                                                 'screener_registry_version', 'definition_hash', 'revision', 'created_at',
                                                 'updated_at')} | {'needs_review': review})


class ScreenerStore:
    """edge_bff.screener_items / watchlist_items through the house Store's connections. Every statement names the owner
    (owner_key), so one owner never reads, replaces or deletes another's rows. A missing table (the migration not applied
    yet) is 503 SCREENER_NOT_READY; /ready never reads these tables."""

    def __init__(self, store):
        self.store = store

    @contextmanager
    def connect(self):
        try:
            with self.store.connect() as c:
                yield c
        except psycopg.errors.UndefinedTable as e:
            raise failure('SCREENER_NOT_READY', 503, message='The screener tables are not installed yet; retry after the stated seconds.',
                          headers={'Retry-After': str(TABLES_RETRY_SECONDS)}) from e

    def ready(self):
        with self.connect() as c:
            for table in TABLES:
                c.execute(f'SELECT 1 FROM edge_bff.{table} LIMIT 0')

    def items(self, owner, kind=None):
        with self.connect() as c:
            if kind:
                return c.execute('''SELECT * FROM edge_bff.screener_items WHERE owner_key=%s AND kind=%s
                    ORDER BY updated_at DESC, item_id''', (owner, kind)).fetchall()
            return c.execute('''SELECT * FROM edge_bff.screener_items WHERE owner_key=%s
                ORDER BY kind, updated_at DESC, item_id''', (owner,)).fetchall()

    def put(self, owner, item_id, kind, name, definition, checked, revision, limit=None):
        """Create (revision None) or replace (the revision the item was read with) one item of the owner, serialised per
        owner by an advisory lock. (row, created). Refusals: 409 REVISION_CONFLICT (the id exists, or a stale revision),
        404 NOT_FOUND (replace of an item the owner does not have), 422 INVALID_INPUT kind (an item keeps its kind),
        409 NAME_TAKEN (another item of the kind has the name), 403 LIMIT_REACHED saved_items (limit per kind: the
        principal's, at most SCREEN_LIMIT; errors.plan_cap)."""
        limit = SCREEN_LIMIT if limit is None else limit
        values = (name, Jsonb(definition), SCHEMA_VERSION, checked['registry'], checked['screener_registry'],
                  checked['definition_hash'])
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('screener:' + owner,))
            row = c.execute('SELECT kind, revision FROM edge_bff.screener_items WHERE owner_key=%s AND item_id=%s FOR UPDATE',
                            (owner, item_id)).fetchone()
            try:
                if revision is None:
                    if row:
                        raise failure('REVISION_CONFLICT', 409, details={'revision': row['revision']})
                    held = c.execute('SELECT count(*) AS n FROM edge_bff.screener_items WHERE owner_key=%s AND kind=%s',
                                     (owner, kind)).fetchone()['n']
                    if held >= limit:
                        code, status, message, details = plan_cap(LIMIT_KEYS['saved_items'], limit, held + 1)  # R2-39
                        raise failure(code, status, message=message, details=details)
                    created = c.execute('''INSERT INTO edge_bff.screener_items(item_id,owner_key,kind,name,definition,
                            schema_version,registry_version,screener_registry_version,definition_hash)
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (item_id) DO NOTHING RETURNING *''',
                        (item_id, owner, kind, *values)).fetchone()
                    if created is None:
                        # the id is another owner's: the same answer as for an id of one's own, so nothing is learned
                        raise failure('REVISION_CONFLICT', 409)
                    return created, True
                if not row:
                    raise failure('NOT_FOUND', 404)
                if row['kind'] != kind:
                    raise invalid('kind', f'this item is a {row["kind"]}; an item keeps its kind (save a new item instead)')
                if row['revision'] != revision:
                    raise failure('REVISION_CONFLICT', 409, 'revision', details={'revision': row['revision']})
                return c.execute('''UPDATE edge_bff.screener_items SET name=%s,definition=%s,schema_version=%s,
                        registry_version=%s,screener_registry_version=%s,definition_hash=%s,revision=revision+1,
                        updated_at=now() WHERE owner_key=%s AND item_id=%s RETURNING *''',
                        (*values, owner, item_id)).fetchone(), False
            except psycopg.errors.UniqueViolation as e:
                if e.diag.constraint_name == 'screener_items_owner_kind_name':
                    raise failure('NAME_TAKEN', 409, 'name') from e
                raise
            except psycopg.errors.CheckViolation as e:
                if e.diag.constraint_name == 'screener_items_definition_size':
                    raise too_large() from e
                raise

    def delete(self, owner, item_id):
        with self.connect() as c:
            gone = c.execute('DELETE FROM edge_bff.screener_items WHERE owner_key=%s AND item_id=%s',
                             (owner, item_id)).rowcount
        if not gone:
            raise failure('NOT_FOUND', 404)

    # EXEC-WATCHLIST decision 2A (user 2026-11-16): the star is the first list of the Watchlist page
    # (app/watchlist.py WatchlistStore.first), created when the account has none; WATCHLIST_LIMIT still caps it
    def watchlist(self, owner):
        with self.connect() as c:
            first = WatchlistStore.first(c, owner, False)
            if not first:
                return []
            return c.execute('''SELECT ticker, added_at FROM edge_bff.watchlist_items WHERE owner_key=%s AND list_id=%s
                ORDER BY position, added_at, ticker''', (owner, first)).fetchall()

    def watch(self, owner, ticker, limit=None, lists=None):
        """Add a ticker to the first list (idempotent: a watched one stays as it was); at most WATCHLIST_LIMIT (403
        LIMIT_REACHED; limit: the principal's, at most WATCHLIST_LIMIT). The first list is created only within the
        principal's lists cap (lists; C2 Phase 3a: the star never makes a list POST /watchlist/lists would refuse)."""
        limit = WATCHLIST_LIMIT if limit is None else limit
        lists = LISTS if lists is None else lists
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('watchlist:' + owner,))
            first = WatchlistStore.first(c, owner, False)
            if not first:
                if lists < 1:
                    code, status, message, details = plan_cap(LIMIT_KEYS['lists'], lists, 1)     # re-check R2-39
                    raise failure(code, status, 'ticker', message, details)
                first = WatchlistStore.first(c, owner, True)
            if c.execute('SELECT 1 FROM edge_bff.watchlist_items WHERE owner_key=%s AND list_id=%s AND ticker=%s',
                         (owner, first, ticker)).fetchone():
                return
            held = c.execute('''SELECT count(*) AS n, coalesce(max(position), -1) AS top FROM edge_bff.watchlist_items
                WHERE owner_key=%s AND list_id=%s''', (owner, first)).fetchone()
            if held['n'] >= limit:
                code, status, message, details = plan_cap(LIMIT_KEYS['watchlist'], limit, held['n'] + 1)  # R2-39
                raise failure(code, status, 'ticker', message, details)
            c.execute('''INSERT INTO edge_bff.watchlist_items(owner_key, list_id, ticker, position) VALUES (%s,%s,%s,%s)
                ON CONFLICT DO NOTHING''', (owner, first, ticker, held['top'] + 1))

    def unwatch(self, owner, ticker):
        with self.connect() as c:
            first = WatchlistStore.first(c, owner, False)
            if first:
                c.execute('DELETE FROM edge_bff.watchlist_items WHERE owner_key=%s AND list_id=%s AND ticker=%s',
                          (owner, first, ticker))


@dataclass
class Doc:
    """One cached worker document (catalog or universe) as edge-bff sends it: its JSON bytes, their gzip, the ETag
    (sha256 of the JSON bytes, PAGE LOAD SEQUENCE 6c.5 item 5), the worker state it was fetched at (key), its
    price_data and data.published_at, and stale: a worker answer showed a later publication (6c.5 item 4)."""
    key: str | None
    raw: bytes
    gz: bytes
    etag: str
    price_data: str | None
    published_at: str | None = None
    stale: bool = False


def caps_of(p=None):
    """{saved_items, watchlist, lists}: the principal's caps, each min(plan value, HARD); HARD itself without a
    principal."""
    hard = {'saved_items': SCREEN_LIMIT, 'watchlist': WATCHLIST_LIMIT, 'lists': LISTS}
    return {k: p.capped(LIMIT_KEYS[k], v) if p is not None else v for k, v in hard.items()}


def own_limits(caps=None):
    """edge-bff's own limits as catalog limits[] entries (contract.ts LimitEntry; report 8.4 and 8.9: every limit is
    published with its rule, one right and one wrong example before the user meets it, AGENTS.md "Gates and evidence"),
    generated from the values. The words are shown as they are (Method & sources; a refusal quotes the rule, the unit
    as "this one needs N <unit>" and the fix in the closing parenthesis of example_refused), so they are plain words
    with no limit or code name; screener/tests/fixture/edge-bff-limits.json is the copy the page tests read, and
    tests/test_screener.py checks that it equals this. caps (caps_of): the principal's own numbers, HARD without."""
    caps = caps or caps_of()
    saved, watched = caps['saved_items'], caps['watchlist']
    return [
        {'name': 'saved_items', 'value': saved, 'unit': 'saved items',
         'rule': f'at most {saved} saved screens and {saved} My metrics',
         'example_ok': f'saving a new screen while {max(saved - 1, 0)} are saved',
         'example_refused': f'saving a new screen while {saved} are saved (delete one first)'},
        {'name': 'watchlist', 'value': watched, 'unit': 'tickers',
         'rule': f'at most {watched} tickers in the watchlist',
         'example_ok': f'watching a new ticker while {max(watched - 1, 0)} are watched',
         'example_refused': f'watching a new ticker while {watched} are watched (remove one first)'},
        {'name': 'saved_definition_bytes', 'value': DEFINITION_BYTES, 'unit': 'bytes',
         'rule': f'a saved screen or My metric is at most {DEFINITION_BYTES:,} bytes of JSON as stored (a space after '
                 'each colon and comma)',
         'example_ok': f'a saved definition of {DEFINITION_BYTES:,} bytes',
         'example_refused': f'a saved definition of {DEFINITION_BYTES + 1:,} bytes (remove conditions or filters)'},
        {'name': 'request_bytes', 'value': REQUEST_BYTES, 'unit': 'bytes',
         'rule': f'a request to the screener is at most {REQUEST_BYTES:,} bytes',
         'example_ok': f'a run request of {REQUEST_BYTES:,} bytes',
         'example_refused': f'a run request of {REQUEST_BYTES + 1:,} bytes (remove conditions or filters)'},
        {'name': 'inflight_per_page', 'value': INFLIGHT_PER_PAGE, 'unit': 'requests of each kind per page',
         'rule': f'{INFLIGHT_PER_PAGE} screen and {INFLIGHT_PER_PAGE} preview in flight per page: a newer one replaces '
                 'the older one, which is answered as replaced',
         'example_ok': 'a preview while the same page runs a screen, or a screen run in another tab',
         'example_refused': 'a second screen of the same page while its first is running (the first is replaced; '
                            'nothing to do)'},
    ]


def with_own_limits(data):
    """The worker's catalog with edge-bff's limits added to limits[] (a limit the worker already lists is kept as it is)."""
    limits = data.get('limits')
    if not isinstance(limits, list):
        return data
    named = {x.get('name') for x in limits if isinstance(x, dict)}
    return {**data, 'limits': limits + [x for x in own_limits() if x['name'] not in named]}


def etag_matches(request, etag):
    """If-None-Match names this ETag (strong or weak) or '*'."""
    header = request.headers.get('if-none-match')
    if not header:
        return False
    return any(t == '*' or t.removeprefix('W/') == etag for t in (part.strip() for part in header.split(',')))


def price_data_of(data):
    versions = data.get('versions') if isinstance(data, dict) else None
    price = versions.get('price_data') if isinstance(versions, dict) else None
    return price if isinstance(price, str) else None


def published_of(data):
    status = data.get('data') if isinstance(data, dict) else None
    published = status.get('published_at') if isinstance(status, dict) else None
    return published if isinstance(published, str) else None


def versions_key(health, refresh):     # a publication with the same files keeps the versions, not published_at (6.5)
    return json.dumps({**{k: health.get(k) for k in ('versions', 'published_at')}, 'refresh': refresh}, sort_keys=True)


class Screeners:
    """The screener feature of one edge-bff app: off (SCREENER_DISABLED) while SCREENER_WORKER_URL is empty."""

    def __init__(self, settings, store, worker=None):
        self.settings = settings
        self.store = ScreenerStore(store)
        self.worker = worker or (ScreenerWorker(settings) if settings.screener_worker_url else None)
        self.ready = False
        # the worker's /health, read at most every HEALTH_SECONDS; refresh: the last outcome it reported (ready or
        # failed_keeping_previous; the transient refreshing and loading change no catalog byte, report 8.3)
        self.health = {'at': None, 'versions': None, 'key': None, 'refresh': None}
        self.docs = {}                 # 'catalog' | 'universe' -> Doc
        self.restricted = {}           # the catalog's ETag -> its Doc without the admin entries (catalog_for)
        self.limited = {}              # (the catalog's ETag, caps) -> its Doc with a principal's own limits (limits_for)
        self.locks = {}                # one fetch at a time per document (and for /health): concurrent pages wait for it
        self.flight = {}               # (owner, lane, page) -> its call in flight (latest; page None without client_order)
        self.pages = {}                # (owner, lane) -> {page: the highest seq that arrived}, PREVIEW_PAGES at most
        self.reviews = {}              # (definition, versions) -> needs_review of a saved item validated again on load

    async def aclose(self):
        if self.worker:
            await self.worker.aclose()

    def lock(self, name):
        if name not in self.locks:
            self.locks[name] = asyncio.Lock()
        return self.locks[name]

    async def guard(self):
        if not self.worker:
            raise failure('SCREENER_DISABLED', 503)
        if not self.ready:
            await asyncio.to_thread(self.store.ready)    # 503 SCREENER_NOT_READY while the tables are missing
            self.ready = True

    # ---- relay ------------------------------------------------------------------------------------------------------

    async def ask(self, method, path, body=None, relay=False, owner=None):
        """One worker call, with the owner tag (report 8.11): 2xx -> its Answer (a relayed gzip one as its bytes); a 4xx
        refusal of the contract (RELAYED, at its status) -> that error and status, as the worker gave them; its 504
        TIMEOUT -> 504 with its error; its 503 SCREENER_NOT_READY -> 503 with Retry-After; its 409 DATA_VERSION_PENDING
        (a replica that has not loaded the requested publication yet) -> asked once more on a new connection, then 503
        SCREENER_NOT_READY with Retry-After 2 (report 8.8, 6d.4 rule 3); anything else -> 503 SCREENER_UNAVAILABLE. The
        worker answers within its deadline (SCREENER_DEADLINE_MS, which SCREENER_TIMEOUT_SECONDS states here) or with its
        504, so its answer is awaited that long plus one control call (backtest.py ask); connecting stays one control
        call."""
        wait = httpx.Timeout(CONTROL_TIMEOUT, read=self.settings.screener_timeout_seconds + CONTROL_TIMEOUT)
        for fresh in (False, True):
            try:
                answer = await self.worker.call(method, path, body, wait, owner=owner, relay=relay, fresh=fresh)
            except WorkerTimeout as e:
                raise ScreenerError(504, e.error)
            except WorkerNotReady as e:
                raise ScreenerError(503, e.error, {'Retry-After': str(e.retry_after)})
            except WorkerUnavailable:
                raise failure('SCREENER_UNAVAILABLE', 503)
            if 200 <= answer.status < 300:
                self.saw(answer.price_data, answer.published_at)
                return answer
            found = error_of(answer.data)
            if answer.status == 409 and found and found['code'] == 'DATA_VERSION_PENDING':
                continue
            if found and RELAYED.get(found['code']) == answer.status:
                raise ScreenerError(answer.status, named(found))
            code = found['code'] if found and re.fullmatch(r'[A-Z0-9_]{1,40}', found['code']) else None
            logger.warning(json.dumps({'event': 'screener_worker_answer_outside_api', 'path': path, 'status': answer.status,
                                       'code': code}))
            raise failure('SCREENER_UNAVAILABLE', 503)
        raise failure('SCREENER_NOT_READY', 503, message='The screener is loading the latest data; retry after the stated '
                                                         'seconds.', headers={'Retry-After': str(PENDING_RETRY_SECONDS)})

    def saw(self, price, published=None):
        """PAGE LOAD SEQUENCE 6c.5 item 4: a worker answer at another price_data than a cached document's, and not at an
        older publication (a previous snapshot served in its grace window, 6d.4 rule 2), means the worker swapped its
        snapshot; that document is fetched again at its next request, and /health is read again then."""
        if price is None:
            return
        for doc in self.docs.values():
            if doc.price_data not in (None, price) and not older(published, doc.published_at):
                doc.stale = True
        if (self.health['versions'] or {}).get('price_data') != price and not any(
                older(published, doc.published_at) for doc in self.docs.values()):
            self.health['at'] = None

    async def respond(self, request, raw, status=200, headers=None):
        """The worker's JSON bytes as they are; gzip when the client takes it (every browser)."""
        headers = {'Vary': 'Accept-Encoding', **(headers or {})}
        if accepts_gzip(request) and len(raw) >= GZIP_MIN_BYTES:
            pack = functools.partial(gzip.compress, raw, 6, mtime=0)
            raw = pack() if len(raw) <= INLINE_BYTES else await asyncio.to_thread(pack)
            headers['Content-Encoding'] = 'gzip'
        return Response(raw, status_code=status, media_type='application/json', headers=headers)

    # ---- catalog and universe: kept per worker state, ETag ----------------------------------------------------------

    async def current(self):
        """The worker's state from its /health ({versions, refresh, published_at}), read at most every HEALTH_SECONDS;
        the last one read while the worker does not answer (None before any, or while it has no snapshot)."""
        if self.health['at'] is not None and time.monotonic() - self.health['at'] < HEALTH_SECONDS:
            return self.health['key']
        async with self.lock('health'):
            if self.health['at'] is not None and time.monotonic() - self.health['at'] < HEALTH_SECONDS:
                return self.health['key']
            try:
                answer = await self.worker.call('GET', '/health', timeout=httpx.Timeout(HEALTH_TIMEOUT), key=False)
                data = answer.data
                versions = data.get('versions') if 200 <= answer.status < 300 and isinstance(data, dict) else None
                if isinstance(versions, dict):
                    refresh = data.get('refresh')
                    if refresh not in ('ready', 'failed_keeping_previous'):
                        refresh = self.health['refresh']     # refreshing, loading: the catalog keeps the last outcome
                    self.health.update(versions=versions, refresh=refresh, key=versions_key(data, refresh))
                else:
                    self.health.update(versions=None, key=None)
            except WorkerUnavailable:
                pass                       # the last state read is kept
            self.health['at'] = time.monotonic()
            return self.health['key']

    async def doc(self, name, path, owner):
        """The cached document while the worker's state is the one it was fetched at; else fetched again (one fetch at a
        time; the pages that ask meanwhile get its answer). While the worker cannot answer, or has no snapshot, the last
        one is kept."""
        key = await self.current()
        cached = self.docs.get(name)
        if self.current_doc(cached, key):
            return cached
        async with self.lock(name):
            cached = self.docs.get(name)
            if self.current_doc(cached, key):
                return cached
            try:
                answer = await self.ask('GET', path, owner=owner)
            except ScreenerError:
                if cached is not None:
                    return cached
                raise
            built = await asyncio.to_thread(self.build, name, answer.raw, answer.data, key)
            if cached is not None and older(built.published_at, cached.published_at):
                # report 6d.5: never back to an older publication (a replica that has not swapped yet answered); the
                # newer one is kept for this worker state
                cached.key, cached.stale = key, False
                return cached
            self.docs[name] = built
            return built

    @staticmethod
    def current_doc(cached, key):
        return cached is not None and not cached.stale and (key is None or cached.key == key)

    @staticmethod
    def build(name, raw, data, key):
        if name == 'catalog' and isinstance(data, dict):
            mine = with_own_limits(data)
            if mine is not data:
                raw = dumps(mine)
        return Doc(key=key, raw=raw, gz=gzip.compress(raw, 6, mtime=0), etag='"' + hashlib.sha256(raw).hexdigest() + '"',
                   price_data=price_data_of(data), published_at=published_of(data))

    def catalog_for(self, doc, rights, allow=None, p=None):
        """EXEC-BACKTEST-REVAMP P5 (K8 b): the catalog as a session sees it, with its own bytes and ETag (kept per document,
        so a session never gets another one's ETag or a 304 for it):
        - 3f (ERRORS M520; catalog.tab_list, the rule of /api/v1/catalog): an entry of the item lists (ITEM_LISTS) is
          left out when it is marked access 'admin' (the Screener's point-in-time Flow versions) and the session lacks
          the right flow_point_in_time, or when it is an item held back (lab or preview) the principal `p` does not
          hold (an id the release file does not list is lab; without `p` none is held); a kept held-back entry carries
          its stage as `release`;
        - a preset that reads an entry left out would be refused when run, so it is left out too (Stage C F6, M458;
          preset_reads: its definition or the worker's `items`);
        - EXEC-MU-ACCOUNTS Phase 3b (C2 F1): with an allow that does not hold every item, a preset reading an item
          outside it is left out (its counts were computed with every item); a preset without the worker's `items` (an
          older worker) keeps no counts;
        - re-check R1-32: a preset `p` does not hold itself (its screener.preset grant, catalog.holds_entry) is left out;
          without `p`, a held-back (lab or preview) preset is (3f checker CAT-6). A kept held-back preset carries its
          stage as `release`;
        - EXEC-MULTI-TIMEFRAME F4: `timeframes` keeps only the intraday timeframes the session's allow holds (the list the
          worker accepts; catalog.timeframes_kept), a held-back one marked with its stage;
        - UD666: an indicator whose original is the admin's is its public face for everyone else (served.face).
        Kept per what decides the answer: the document, the entries left out and the lab ones kept, the allow, and the
        presets held (their ids, so two principals share a copy only when they hold the same presets: 3f checker CAT-4,
        on the live site the admin's grants matched those of an account without screener.preset)."""
        everything = allow is None or all(v == '*' for v in allow.values())
        point_in_time = POINT_IN_TIME in rights
        index = self.items_of(doc)
        out, lab_kept = set(), {}
        for name, kinds, fallback, entry in index['items']:
            kind = tab_kind(entry['id'], kinds, fallback(entry))
            stage = releases.stage_of(kind, entry['id'])
            if tab_hidden(p, kind, entry, point_in_time):
                out.add((name, entry['id']))
            elif releases.held_back(stage):
                lab_kept[(name, entry['id'])] = stage          # lab or preview, kept for a principal who holds it
        lab_presets = {i: st for i in index['presets']
                       if releases.held_back(st := releases.stage_of(PRESET_KIND, i))}
        if p is None:
            held = frozenset(i for i in index['presets'] if i not in lab_presets)
        elif holds_every(p, PRESET_KIND):
            held = None
        else:
            held = frozenset(i for i in index['presets'] if holds_entry(p, PRESET_KIND, i))
        lab_presets_kept = frozenset(i for i in lab_presets if held is None or i in held)
        tf_allowed = '*' if allow is None else allow.get('timeframe', [])
        tfs, tfs_changed = timeframes_kept(index['timeframes'], tf_allowed)
        # UD666: an indicator whose original is the admin's, by its public face for everyone else (app/served.py)
        faced = frozenset(served.ids(p)) & {entry['id'] for name, _, _, entry in index['items'] if name == 'indicators'}
        if not out and not lab_kept and everything and held is None and not lab_presets_kept and not tfs_changed and not faced:
            return doc
        key = (doc.etag, frozenset(out), frozenset(lab_kept.items()), None if everything else dumps(allow), held,
               lab_presets_kept, dumps(tfs) if tfs_changed else None, faced)
        hit = self.restricted.get(key)
        if hit is None:
            data = loads(doc.raw)
            if isinstance(data, dict):
                for name, _, _ in ITEM_LISTS:
                    if isinstance(data.get(name), list):
                        data[name] = [({**e, 'release': lab_kept[item_key(name, e)]} if item_key(name, e) in lab_kept
                                       else e)
                                      for e in data[name] if item_key(name, e) not in out]
                if faced:
                    data['indicators'] = [served.face(e) if item_id(e) in faced else e for e in data['indicators']]
            if tfs_changed and isinstance(data, dict):
                data['timeframes'] = tfs
            if not everything and isinstance(data, dict) and isinstance(data.get('presets'), list):
                data = {**data, 'presets': presets_held(data['presets'], allow)}
            if isinstance(data, dict) and isinstance(data.get('presets'), list):
                gone = {i for _, i in out}
                data['presets'] = [({**x, 'release': lab_presets[x['id']]} if x['id'] in lab_presets_kept else x)
                                   for x in data['presets'] if item_id(x) is not None
                                   and (held is None or x['id'] in held)
                                   # Stage C F6 (ERRORS M458): a preset that reads an entry left out would be refused
                                   # when run (CONDITION_RESTRICTED, CAPABILITY_REQUIRED), so it is left out too
                                   and not (gone and preset_reads(x, gone))]
            raw = dumps(data)
            hit = Doc(key=doc.key, raw=raw, gz=gzip.compress(raw, 6, mtime=0), etag='"' + hashlib.sha256(raw).hexdigest() + '"',
                      price_data=doc.price_data, published_at=doc.published_at)
            if len(self.restricted) > 32:
                self.restricted.clear()
            self.restricted[key] = hit
        return hit

    def items_of(self, doc):
        """The catalog document's item entries (name of the list, its kinds, its fallback, the entry) and its preset ids,
        read once per document (kept by its ETag beside the restricted copies)."""
        key = ('items', doc.etag)
        found = self.restricted.get(key)
        if found is None:
            data = loads(doc.raw)
            found = {'items': [(name, kinds, fallback, e) for name, kinds, fallback in ITEM_LISTS
                               for e in listed(data, name) if item_id(e) is not None],
                     'presets': [item_id(x) for x in listed(data, 'presets') if item_id(x) is not None],
                     'timeframes': listed(data, 'timeframes')}
            if len(self.restricted) > 32:
                self.restricted.clear()
            self.restricted[key] = found
        return found

    def limits_for(self, doc, caps):
        """EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b): the catalog with the principal's own limits (caps_of) in place of
        the HARD entries edge-bff added (with_own_limits), with its own bytes and ETag; the document itself when the
        caps are HARD (the switch-off principal, a paid plan at today's values)."""
        if caps == caps_of():
            return doc
        key = (doc.etag, tuple(sorted(caps.items())))
        hit = self.limited.get(key)
        if hit is None:
            data, hard = loads(doc.raw), own_limits()
            if isinstance(data, dict) and isinstance(data.get('limits'), list):
                mine = {x['name']: x for x in own_limits(caps)}
                data = {**data, 'limits': [mine[x['name']] if isinstance(x, dict) and x in hard else x for x in data['limits']]}
            raw = dumps(data)
            hit = Doc(key=doc.key, raw=raw, gz=gzip.compress(raw, 6, mtime=0), etag='"' + hashlib.sha256(raw).hexdigest() + '"',
                      price_data=doc.price_data, published_at=doc.published_at)
            if len(self.limited) > 8:
                self.limited.clear()
            self.limited[key] = hit
        return hit

    @staticmethod
    def doc_answer(request, doc):
        """200 with the document (gzip when taken), or 304 with no body when If-None-Match names its ETag. The
        Screener page keeps the bytes itself and sends If-None-Match (6c.5 item 5). Since ERRORS M653 (the user
        2026-12-11: "A dan B bangun") the answer may also be kept by this browser only and is asked again every time
        (`private, no-cache`, as a page file: app/pages.py), so a reader with a plain fetch (the Backtest page reads
        this catalog) gets the 304 too instead of the 47 KB on every open."""
        headers = {'ETag': doc.etag, 'Vary': 'Accept-Encoding', 'Cache-Control': 'private, no-cache'}
        if etag_matches(request, doc.etag):
            return Response(status_code=304, headers=headers)
        if accepts_gzip(request):
            return Response(doc.gz, media_type='application/json', headers={**headers, 'Content-Encoding': 'gzip'})
        return Response(doc.raw, media_type='application/json', headers=headers)

    # ---- run and preview: latest wins per owner ---------------------------------------------------------------------

    @staticmethod
    def order_of(value):
        """client_order {page, seq} (backtest.py preview_order); 422 INVALID_INPUT client_order otherwise."""
        try:
            return preview_order(value)
        except BacktestError:
            raise invalid('client_order', 'client_order is {page, seq}: page an id of 1-100 characters A-Z a-z 0-9 . _ : -, '
                                          'seq a whole number from 0')

    async def latest(self, lane, owner, request, body, order, path):
        """The page's call of this lane (run or preview), latest wins per (owner, page) (report 8.1, 8.9, 6d.6: one
        screen and one preview in flight per page; two tabs, or several people on today's one login, never cancel each
        other's), as the Backtest's signals preview (backtest.py latest_preview): a new call of the page ends its one
        still in flight, which answers 409 SCREEN_REPLACED / PREVIEW_REPLACED and whose worker call is closed, and is
        sent once that one has ended. Latest is the page's own order (client_order); a call its page had already sent a
        newer one of answers 409 at once and never reaches the worker. Calls without client_order share one place per
        owner (arrival order). The lanes are independent."""
        code = REPLACED[lane]
        if order is not None:
            page, seq = order
            pages = self.pages.setdefault((owner, lane), {})
            if seq < pages.get(page, seq):
                raise failure(code, 409)
            pages.pop(page, None)
            pages[page] = seq
            while len(pages) > PREVIEW_PAGES:
                del pages[next(iter(pages))]
        slot = (owner, lane, order[0] if order is not None else None)
        mine = {'replaced': asyncio.Event(), 'ended': asyncio.Event()}
        before = self.flight.get(slot)
        self.flight[slot] = mine
        if before:
            before['replaced'].set()
        async def relay():
            if before:
                await before['ended'].wait()
            return await self.ask('POST', path, body, relay=True, owner=owner)
        try:
            return await Backtests.unless_gone(request, relay(), mine['replaced'])
        except PreviewReplaced:
            raise failure(code, 409)
        finally:
            mine['ended'].set()
            if self.flight.get(slot) is mine:
                del self.flight[slot]

    async def relayed(self, request, answer):
        """A relayed answer: the worker's gzip bytes as they are, with its ETag (report 6d.5), to a client that takes
        gzip (every browser); else its JSON bytes (inflated here only for a client that takes no gzip)."""
        headers = {'ETag': answer.etag} if answer.etag else {}
        if answer.gz is not None and accepts_gzip(request):
            return Response(answer.gz, media_type='application/json',
                            headers={**headers, 'Vary': 'Accept-Encoding', 'Content-Encoding': 'gzip'})
        try:
            raw = answer.raw if answer.raw is not None else await inflated(answer.gz)
        except ValueError:
            raise failure('SCREENER_UNAVAILABLE', 503)
        return await self.respond(request, raw, headers=headers)

    @staticmethod
    async def json_object(request):
        try:
            body = loads(await request.body() or b'null')
        except ValueError:
            raise invalid(None, 'The body is not JSON the screener can read (no NaN or Infinity, no number beyond a '
                                'double, no unpaired surrogate).')
        if not isinstance(body, dict):
            raise invalid(None, 'The body is a JSON object.')
        return body

    # ---- saved items ------------------------------------------------------------------------------------------------

    async def versions_now(self):
        """The worker's current versions (from /health, at most HEALTH_SECONDS old), or None."""
        await self.current()
        return self.health['versions']

    async def validated(self, kind, definition, context=NOTHING, owner=None):
        """{definition_hash, registry, screener_registry} of a saved item's definition, checked by the worker's
        /v1/validate with the principal's context (allow.py; nothing allowed without one); its 422 or 403
        CAPABILITY_REQUIRED is relayed (for a My metric with the field named from its test, not from the screen it is
        validated in)."""
        try:
            data = (await self.ask('POST', '/v1/validate', {'schema_version': SCHEMA_VERSION,
                                                            'definition': validated_definition(kind, definition),
                                                            'context': context}, owner=owner)).data
        except ScreenerError as e:
            field = e.error.get('field')
            if kind == 'metric' and isinstance(field, str) and METRIC_CONDITION in field:
                raise ScreenerError(e.status, {**e.error, 'field': field.replace(METRIC_CONDITION, 'test', 1)}, e.headers)
            raise
        found = data if isinstance(data, dict) else {}
        digest = found.get('definition_hash')
        if found.get('valid') is not True or not isinstance(digest, str) or not HEX64.fullmatch(digest):
            raise failure('SCREENER_UNAVAILABLE', 503)       # an answer outside the worker's API
        versions = found.get('versions')
        if not (isinstance(versions, dict) and all(isinstance(versions.get(k), str) for k in ('registry', 'screener_registry'))):
            versions = await self.versions_now()
        if not (isinstance(versions, dict) and all(isinstance(versions.get(k), str) and 0 < len(versions[k]) <= 200
                                                   for k in ('registry', 'screener_registry'))):
            raise failure('SCREENER_UNAVAILABLE', 503)
        return {'definition_hash': digest, 'registry': versions['registry'], 'screener_registry': versions['screener_registry']}

    async def reviewed(self, rows, context, owner):
        """SavedItem of each row with needs_review (report 8.7): an item saved under the registry versions the worker
        has now passed its validation then and needs none; one saved under others is validated again, and each refusal
        is listed with its field. Nothing is adjusted: the stored definition stays as saved. While the worker cannot
        answer an item is not reviewed (needs_review empty, nothing kept); once one question goes unanswered (the worker
        down, busy, not ready or past its deadline), the rest are listed unreviewed without asking, so the page's boot
        list (PAGE LOAD SEQUENCE 6c S2, GET items) waits for at most one unanswered call, not one per saved item.
        Phase 3b (CONTRACT.md 8b): a review is kept per context digest (rights, allow, limits), so one plan's answer
        never serves another; an item the plan does not include is listed with its CAPABILITY_REQUIRED."""
        current = await self.versions_now() if rows else None
        out, answering = [], True
        for row in rows:
            review = []
            # Phase 3b (C2 F2): the validation made when the item was saved holds only for the registry versions and the
            # plan of that moment; a context narrower than the widest one (every item, every admin right, no plan limit:
            # the only one under which the saved validation stands for any context) has the item checked again under
            # its own context (kept per digest), so a lowered plan, or a session without a right the item reads, sees
            # the item it can no longer run (ERRORS M526: the rights were not read)
            context_rights = context.get('rights') or ()
            narrowed = (not all(v == '*' for v in (context.get('allow') or {}).values())
                        or not set(ADMIN_RIGHTS) <= set(context_rights) or bool(context.get('limits')))
            if isinstance(current, dict) and (narrowed or (row['registry_version'], row['screener_registry_version']) != (
                    current.get('registry'), current.get('screener_registry'))):
                key = (row['kind'], hashlib.sha256(dumps(row['definition'])).hexdigest(), current.get('registry'),
                       current.get('screener_registry'), digest(context))
                if key in self.reviews:
                    review = self.reviews[key]
                elif answering:
                    found = await self.review(row, key, context, owner)
                    answering = found is not None
                    review = found or []
            out.append(item_of(row, review))
        return out

    async def review(self, row, key, context, owner):
        """needs_review of one row validated again (kept per definition and versions), or None when the worker did not
        answer the question (nothing kept)."""
        try:
            await self.validated(row['kind'], row['definition'], context, owner)
            found = []
        except ScreenerError as e:
            if e.status != 422 and e.error.get('code') != 'CAPABILITY_REQUIRED':
                return None                # not reviewed now: the worker did not answer the question
            error = e.error
            found = [{'field': error.get('field') or 'definition', 'reason': error['code'],
                      **{k: error[k] for k in ('message', 'details') if error.get(k) is not None}}]
        if len(self.reviews) >= REVIEWS_KEPT:
            self.reviews.clear()
        self.reviews[key] = found
        return found

    # ---- routes -----------------------------------------------------------------------------------------------------

    def routes(self, app, auth):
        for name, hard in caps_of().items():          # the session's access.limits reports the applied caps (R1-29)
            auth.ceiling(LIMIT_KEYS[name], hard)
        # EXEC-BACKTEST-REVAMP P5 (user K8 b), EXEC-MU-ACCOUNTS Phase 1: the principal's rights (rights.py) go to every
        # worker call in the body's context; a page body that carries one is refused before the worker. Every call
        # carries the principal's owner tag; nothing here reads the configured owner.
        def rights(request):
            return rights_of(request.state.principal)

        def context(request):
            # Phase 3b (CONTRACT.md 8b): {rights, allow, limits} of the session's principal (allow.py)
            return context_of(request.state.principal, 'screener')

        def with_context(request, body):
            refuse_context(body)
            return {**body, 'context': context(request)}

        viewer, runner, view_writer = auth.need(VIEW), auth.need(RUN, write=True), auth.need(VIEW, write=True)

        @app.exception_handler(ScreenerError)
        async def screener_error(_, exc):
            return JSONResponse(status_code=exc.status, content={'error': exc.error}, headers=exc.headers)

        # UD199 (the user 2026-12-11: "Go with option B"): what the page asks at its start whatever its state
        # (screener/src/app.ts, "S2: everything at once"), hinted by its frame's document (app/shell_files.py) to a session
        # holding what each route requires; the catalog and the universe are plain GETs the browser revalidates
        # (screener/src/api/live.ts conditional: a page's own If-None-Match would not use the hint)
        for url in ('/api/v1/screener/catalog', '/api/v1/screener/universe', '/api/v1/screener/items?kind=screen',
                    '/api/v1/screener/items?kind=metric', '/api/v1/screener/watchlist'):
            shell_files.first_read(app, 'screener', url)

        @app.get('/api/v1/screener/catalog')
        async def catalog(request: Request, p: Principal = Depends(viewer)):
            """CatalogResponse (report 8.4) with edge-bff's own limits added, kept while the worker's state (versions and
            refresh, its /health) is the one it was fetched at; ETag and If-None-Match -> 304."""
            await self.guard()
            doc = self.catalog_for(await self.doc('catalog', '/v1/catalog', p.owner_key), rights(request),
                                   context(request)['allow'], p)
            return self.doc_answer(request, self.limits_for(doc, caps_of(p)))

        @app.get('/api/v1/screener/universe')
        async def universe(request: Request, p: Principal = Depends(viewer)):
            """UniverseResponse (report 8.4), kept as the catalog is; ETag and If-None-Match -> 304."""
            await self.guard()
            return self.doc_answer(request, await self.doc('universe', '/v1/universe', p.owner_key))

        async def lane(lane, path, request):
            await self.guard()
            body = with_context(request, await self.json_object(request))
            order = self.order_of(body.get('client_order'))
            try:
                answer = await self.latest(lane, request.state.owner, request, body, order, path)
            except CallerGone:
                return Response(status_code=204)    # never sent: uvicorn drops an answer to a closed connection
            return await self.relayed(request, answer)

        @app.post('/api/v1/screener/run')
        async def run(request: Request, p: Principal = Depends(runner)):
            """RunResponse of one screen (report 8.5), latest wins per (owner, page) (409 SCREEN_REPLACED); the body goes
            to the worker as sent (contract.ts RunRequest, client_order included)."""
            return await lane('run', '/v1/run', request)

        @app.post('/api/v1/screener/preview')
        async def preview(request: Request, p: Principal = Depends(runner)):
            """PreviewResponse of one ticker (report 8.6), latest wins per (owner, page) (409 PREVIEW_REPLACED)."""
            return await lane('preview', '/v1/preview', request)

        @app.post('/api/v1/screener/validate')
        async def validate(request: Request, p: Principal = Depends(runner)):
            await self.guard()
            return await self.relayed(request, await self.ask('POST', '/v1/validate', with_context(request, await self.json_object(request)), relay=True, owner=p.owner_key))

        @app.post('/api/v1/screener/counts')
        async def counts(request: Request, p: Principal = Depends(runner)):
            await self.guard()
            return await self.relayed(request, await self.ask('POST', '/v1/counts', with_context(request, await self.json_object(request)), relay=True, owner=p.owner_key))

        @app.get('/api/v1/screener/items')
        async def items(request: Request, kind: str | None = None, p: Principal = Depends(viewer)):
            """{items: SavedItem[]} of the owner, one kind or both, the latest changed first, each with needs_review."""
            await self.guard()
            if kind is not None and kind not in KINDS:
                raise invalid('kind', 'kind is screen or metric (or left out for both)')
            rows = await asyncio.to_thread(self.store.items, p.owner_key, kind)
            return JSONResponse({'items': await self.reviewed(rows, context(request), p.owner_key)})

        @app.put('/api/v1/screener/items/{item_id}')
        async def put_item(item_id: str, request: Request, p: Principal = Depends(runner)):
            """PutItemRequest -> the stored SavedItem: created without revision, replaced with the revision it was read
            with; the definition validated by the worker first (its refusal relayed as it is)."""
            await self.guard()
            if not ITEM_ID.fullmatch(item_id):
                raise invalid('item_id', 'item_id is scr_ followed by 32 lowercase hexadecimal digits')
            kind, name, definition, revision = checked_item(await self.json_object(request))
            checked = await self.validated(kind, definition, context(request), p.owner_key)
            row, _ = await asyncio.to_thread(self.store.put, p.owner_key, item_id, kind, name, definition, checked, revision,
                                             caps_of(p)['saved_items'])
            return JSONResponse(item_of(row, []))

        @app.delete('/api/v1/screener/items/{item_id}', status_code=204)
        async def delete_item(item_id: str, p: Principal = Depends(view_writer)):
            await self.guard()
            if not ITEM_ID.fullmatch(item_id):
                raise failure('NOT_FOUND', 404)
            await asyncio.to_thread(self.store.delete, p.owner_key, item_id)
            return Response(status_code=204)

        watch_viewer = auth.need(WATCHLIST_VIEW)

        @app.get('/api/v1/screener/watchlist')
        async def watchlist(p: Principal = Depends(viewer), _: Principal = Depends(watch_viewer)):
            await self.guard()
            rows = await asyncio.to_thread(self.store.watchlist, p.owner_key)
            return JSONResponse(jsonable_encoder({'tickers': [{'ticker': r['ticker'], 'added_at': r['added_at']} for r in rows]}))

        def ticker_of(ticker):
            if not TICKER.fullmatch(ticker):
                raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits')
            return ticker

        @app.put('/api/v1/screener/watchlist/{ticker}', status_code=204)
        async def watch(ticker: str, p: Principal = Depends(runner), _: Principal = Depends(watch_viewer)):
            await self.guard()
            caps = caps_of(p)
            await asyncio.to_thread(self.store.watch, p.owner_key, ticker_of(ticker), caps['watchlist'], caps['lists'])
            return Response(status_code=204)

        @app.delete('/api/v1/screener/watchlist/{ticker}', status_code=204)
        async def unwatch(ticker: str, p: Principal = Depends(runner), _: Principal = Depends(watch_viewer)):
            await self.guard()
            await asyncio.to_thread(self.store.unwatch, p.owner_key, ticker_of(ticker))
            return Response(status_code=204)
