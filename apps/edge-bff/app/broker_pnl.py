"""EXEC-BROKER-PNL P4 (the user's go 2026-12-05: "setuju UD126, go P0 sampai P6"; verification/broker_pnl/CONTRACT.md
sections 3 and 5): the Broker P&L page's data, for the principal of each request, from terminal-api only.

  GET  /api/v1/broker_pnl/index, /api/v1/broker_pnl/file/<name>?sha=
       the publisher's family broker_pnl (broker_pnl-meta, broker_pnl-stocks-<period>, broker_pnl-sides-<period>,
       broker_pnl-returns: UD129's price returns to the newest price date), relayed by the page-files mechanism
       (app/pages.py PageFiles), behind broker_pnl.view
  POST /api/v1/broker_pnl/aggregate  {period, investor, show, brokers, behaviour}
       the per-stock figures of a filter the files do not hold (a broker pick, a behaviour): terminal-api POST
       /broker_pnl/aggregate (feature_09_aggregate), behind broker_pnl.view (CSRF: a POST)
  GET  /api/v1/broker_pnl/criteria
       the Accumulation criteria the principal holds (catalog/broker_pnl_criteria.json, app/pnl_criteria.py; the user
       2026-12-05: one place to add a criterion or change its numbers): {"figures": [...], "criteria": [...]} in file
       order, a criterion held back (lab or preview, release kind broker_pnl_criterion) listed only to its holders with
       `release` (catalog.tab_list, the Screener presets' rule), behind broker_pnl.view
  GET  /api/v1/broker_pnl/stock/<TICKER>
       one stock's price, its Regular-board broker rows and its broker basis, read from the Terminal's own /bundle of
       that ticker (the principal's plan, quota and history window apply there, as in the Terminal), cut to this site's
       window: from 2025-01-02 on the beta, 365 days back from the newest price on the live site (UD126 "1B": the live
       site shows one year back at most), behind broker_pnl.view
  POST /api/v1/broker_pnl_lab/custom  {from, to}
       every stock's broker-sides walked over a custom period: terminal-api POST /broker_pnl/custom, behind
       broker_pnl_lab.custom. The family broker_pnl_lab is one of principal.BETA_ONLY_TABS, so on the live site Auth.need
       answers 404 NOT_FOUND to everyone, the admin's '*' included (UD126: Custom on the main page is the beta's only)

Every terminal-api call carries the principal's headers (terminal_access.headers), every route refuses a page-sent
terminal header first (terminal_access.guard), and every answer goes through terminal_access.relayed (the contract's
refusal shapes, client.public_data on the JSON).

EXEC-BROKER-PNL BP-SVC (the user 2026-12-05: "Jalankan servis opsi C"): with BROKER_PNL_WORKER_URL (and its key) set,
the aggregate and the Custom queries go to the private broker-pnl-worker instead (apps/broker-pnl-worker: the same
request, the same answer, computed from the published broker day files in memory, never PostgreSQL per request):
POST /v1/aggregate and /v1/custom with x-broker-pnl-worker-key and x-broker-pnl-owner (the screener-worker's owner tag,
HMAC of the owner key: the worker shares its slots per owner without learning who). Its answer goes through the same rule
(terminal_access.refused_answer for a refusal, client.public_data on the JSON, the raw Custom relay's byte check); the
worker applies no plan, so no capabilities acknowledgement is asked of it: the routes' own capabilities gate the owner,
as for terminal-api's page queries. Empty, the queries go to terminal-api as before. The stock route checks the bundle request as the Terminal relay does
(terminal_access.check: the plan's tickers and datasets) before terminal-api is asked, reads only the files its window
needs (a yearly file of an earlier year, or the broker archive when the yearly files cover the window, is never
downloaded), checks each file's bytes against the sha256 the bundle announced, and keeps the checked bytes by sha256
(CACHE_BYTES) so a stock opened again downloads nothing. The files of one stock are read at once (not one after the
other), and their inflating, the answer's building and its gzip run in a thread, so the event loop serves the other
requests meanwhile; the gzip answer is kept (ANSWERS) and sent again as it is (the user 2026-12-06: "klik ticker ... lama
munculnya chart"; a cold stock waited for its four files in turn). The answer is gzip JSON (Content-Encoding gzip):

  {"ticker", "site": "beta"|"live", "from": first date shown, "through": {"price", "broker"} (newest dates),
   "price":  {"columns": ["d","o","h","l","c"], "d": [...], ...}        final daily prices, oldest first
   "broker": {"columns": ["d","b","i","bv","sv","bl","sl"], ...}       Regular board only (UD117), i "D" or "F" (the
                                                                       walk skips a row whose lots net to 0, CONTRACT 4;
                                                                       its buy value still counts in the traded value)
   "basis":  the events file's basis block cut to the window ({columns, ex, type, factor, status, ...}) or null}

Every refusal names its cause and the way out (AGENTS.md "Gates and evidence" (d)). The page: apps/edge-bff/broker_pnl."""
from __future__ import annotations

import asyncio
import datetime as dt
import gzip
import hashlib
import json
import logging
import re
import zlib
from collections import OrderedDict

import httpx
from fastapi import Depends, Request
from fastapi.responses import JSONResponse, Response

from . import catalog, pnl_criteria, terminal_access, wake
from .client import page_json, post_raw, public_data, refusal_json
from .config import BETA, LIVE
from .errors import Refusal, refusal
from .pages import PageFiles
from .screener import owner_tag

logger = logging.getLogger('edge_bff.broker_pnl')

FAMILY, LAB = 'broker_pnl', 'broker_pnl_lab'
PERIODS = ('20D', '1M', '3M', '6M', 'YTD')
# CONTRACT.md section 3: the publisher's file names (apps/terminal-publisher/broker_pnl.py), terminal-api's page names
NAME = re.compile(r'broker_pnl-(?:meta|returns|(?:stocks|sides)-(?:20d|1m|3m|6m|ytd))')
NAMES = 'broker_pnl-meta, broker_pnl-returns, broker_pnl-stocks-<20d|1m|3m|6m|ytd>, broker_pnl-sides-<20d|1m|3m|6m|ytd>'
INVESTORS = ('all', 'D', 'F')
SHOWS = ('all', 'uw', 'pf')
BEHAVIOURS = ('all', 'dipadd', 'dipsell', 'rallyadd', 'rallysell')
BROKER_SIDE = re.compile(r'[A-Z0-9]{1,6}-[DF]')       # a broker-side key: the broker code, its investor type
MAX_BROKERS = 240                                     # CONTRACT.md section 5 (terminal-api's bound); UD162: a whole broker class (up to 90 sides)
ISO = re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}')
# UD126 "1B": the beta reads from 2025-01-02, the live site one year back at most
BETA_FROM = '2025-01-02'
LIVE_DAYS = 365
# what the stock window reads of the Terminal's bundle (CONTRACT.md section 5)
DATASETS = ('price', 'broker', 'events')
PRICE_OUT = ('d', 'o', 'h', 'l', 'c')
BROKER_OUT = ('d', 'b', 'i', 'bv', 'sv', 'bl', 'sl')
SIDE = {'Domestic': 'D', 'Foreign': 'F', 'D': 'D', 'F': 'F'}
REGULAR = 'Regular'
FILE_BYTES = 64 * 1024 * 1024          # one published file at most (gzip)
JSON_BYTES = 512 * 1024 * 1024         # its JSON at most
CACHE_BYTES = 96 * 1024 * 1024         # the checked gzip bytes kept by sha256 (oldest first)
ANSWERS = 32                           # the stock answers kept, gzip (ticker, window, the files' sha256s): ~0.3-0.5 MB each
GZIP_ABOVE = 64 * 1024                 # a relayed JSON answer larger than this is sent gzip
TIMEOUT, CUSTOM_TIMEOUT = 30, 75       # seconds; terminal-api's custom query may take 60 s (CONTRACT.md section 5)
# The beta's Custom answer is large (dev job f0630e2c: 27 MB for 3M, 76 MB for YTD): parsing it here would hold millions
# of numbers as Python objects (hundreds of MB). It goes to the page as its bytes when nothing in them is what
# client.public_data would change (client.public_bytes: a private key, any case, an internal address, a unicode escape);
# any other answer is parsed and filtered as every relay is. Check C1207-C01: the aggregate takes the same way, in a
# thread (client.page_json), so neither answer is parsed, walked, written and compressed on the event loop.
RAW_GZIP_LEVEL = 1                     # the Custom answer's gzip: fast over tens of MB (the page is the beta's admin)
# EXEC-BROKER-PNL BP-SVC: the broker-pnl-worker's routes for terminal-api's two page queries, and its headers
WORKER_ROUTES = {'broker_pnl/aggregate': '/v1/aggregate', 'broker_pnl/custom': '/v1/custom'}
WORKER_KEY_HEADER, WORKER_OWNER_HEADER = 'x-broker-pnl-worker-key', 'x-broker-pnl-owner'
# UD203 (ERRORS M656): the worker sleeps when nobody uses it; a page that opens wakes the part it will ask for (the
# worker's POST /v1/warm, in the background, at most once a minute per part: wake.Warmer). The Leaderboard uses it too.
WARMER = wake.Warmer('broker-pnl-worker')


def warm_worker(settings, client, part):
    """Wake the broker-pnl-worker's `part` ('broker_pnl' or 'leaderboard') when it is configured (on the live site it is
    not: nothing happens); `client()` gives the worker's client (its wake transport starts a sleeping worker)."""
    url, key = settings.broker_pnl_worker_url, settings.broker_pnl_worker_key
    if not url:
        return False

    async def send():
        answer = await client().request('POST', f'{url}/v1/warm', content=json.dumps({'part': part}).encode(),
                                        headers={'content-type': 'application/json', WORKER_KEY_HEADER: key})
        return answer.status_code

    return WARMER.fire(part, send)

TEXT = {
    'NOT_CONFIGURED': 'The Broker P&L is not available on this server right now. Nothing on this page changed; try '
                      'again later.',
    'UNAVAILABLE': 'The Broker P&L data could not be read from the terminal service. Try again in a minute; nothing on '
                   'this page changed.',
    'FILE_DAMAGED': "A stock's data file read from storage does not match its published checksum. Try again in a minute; "
                    'if it persists, the publisher must publish the stock again.',
    'NO_PRICE': 'This stock has no published prices in the window, so its brokers cannot be read against a close. Pick '
                'another stock.',
}
FIELDS = {
    'period': f'period must be one of {", ".join(PERIODS)}',
    'investor': f'investor must be one of {", ".join(INVESTORS)}',
    'show': f'show must be one of {", ".join(SHOWS)}',
    'behaviour': f'behaviour must be one of {", ".join(BEHAVIOURS)}',
    'brokers': f'brokers must be a list of at most {MAX_BROKERS} broker-side keys such as "YP-D" or "AK-F"',
    'from': f'from must be a date (YYYY-MM-DD) on or after {BETA_FROM}',
    'to': 'to must be a date (YYYY-MM-DD) on or after from',
    'ticker': 'the ticker is 1 to 12 capital letters or digits, such as BBCA',
}


def failure(suffix, status, details=None):
    return JSONResponse(status_code=status, content={'error': {
        'code': f'BROKER_PNL_{suffix}', 'message': TEXT[suffix], **({'details': details} if details else {})}})


def invalid(*names):
    """400 INVALID_INPUT naming the fields and, per field, what it takes (the gate rule's "how to pass it")."""
    return Refusal(400, 'INVALID_INPUT', {'fields': list(names), 'expected': {n: FIELDS[n] for n in names}})


def body_of(raw):
    try:
        data = json.loads(raw or b'')
    except (ValueError, UnicodeDecodeError):
        raise Refusal(400, 'INVALID_INPUT', {'fields': ['body']}) from None
    if not isinstance(data, dict):
        raise Refusal(400, 'INVALID_INPUT', {'fields': ['body']})
    return data


def aggregate_request(raw):
    """The checked aggregate request (CONTRACT.md section 5), in a canonical form: brokers unique and sorted."""
    d = body_of(raw)
    bad = [k for k, ok in (('period', PERIODS), ('investor', INVESTORS), ('show', SHOWS), ('behaviour', BEHAVIOURS))
           if d.get(k, 'all' if k != 'period' else None) not in ok]
    brokers = d.get('brokers', [])
    if (not isinstance(brokers, list) or len(brokers) > MAX_BROKERS
            or not all(isinstance(b, str) and BROKER_SIDE.fullmatch(b) for b in brokers)):
        bad.append('brokers')
    if bad:
        raise invalid(*bad)
    return {'period': d['period'], 'investor': d.get('investor', 'all'), 'show': d.get('show', 'all'),
            'brokers': sorted(set(brokers)), 'behaviour': d.get('behaviour', 'all')}


def iso_date(v):
    if not isinstance(v, str) or not ISO.fullmatch(v):
        return None
    try:
        return dt.date.fromisoformat(v)
    except ValueError:
        return None


def custom_request(raw):
    d = body_of(raw)
    a, b = iso_date(d.get('from')), iso_date(d.get('to'))
    bad = ([] if a and a >= dt.date.fromisoformat(BETA_FROM) else ['from']) + ([] if b and a and b >= a else ['to'])
    if bad:
        raise invalid(*bad)
    return {'from': a.isoformat(), 'to': b.isoformat()}


def window_from(site, through):
    """The first date the stock window shows: BETA_FROM on the beta; on the live site LIVE_DAYS calendar days before the
    newest price (`through`, an ISO date), never before BETA_FROM."""
    if site != LIVE:
        return BETA_FROM
    if not through:
        return None
    return max(BETA_FROM, (dt.date.fromisoformat(through) - dt.timedelta(days=LIVE_DAYS)).isoformat())


def chosen(files, start):
    """The bundle files of one dataset a window from `start` needs: a cut or a pack (one file holds the dataset), the
    events file (year null), every yearly file of the start's year or later, and the broker archive (every year before
    the last two) only when no yearly file reaches back to the start's year."""
    year = int(start[:4])
    yearly = [f for f in files if isinstance(f.get('year'), int) and not isinstance(f.get('year'), bool)]
    covered = any(f['year'] <= year for f in yearly)
    out = [f for f in files if f not in yearly and not (f.get('pack') == 'broker-archive' and covered)]
    return out + [f for f in yearly if f['year'] >= year]


def columns(doc):
    """{column: list} of a published columnar document (columns + one array per column), checked for equal lengths."""
    cols = doc.get('columns') if isinstance(doc, dict) else None
    if not isinstance(cols, list) or not cols:
        raise ValueError('no columns')
    out = {c: doc.get(c) for c in cols if isinstance(c, str)}
    n = {len(v) if isinstance(v, list) else -1 for v in out.values()}
    if len(n) != 1 or -1 in n:
        raise ValueError('columns of unequal length')
    return out, n.pop()


def gunzip(body):
    """The JSON of a gzip file, at most JSON_BYTES once inflated."""
    d = zlib.decompressobj(16 + zlib.MAX_WBITS)
    raw = d.decompress(body, JSON_BYTES)
    if d.unconsumed_tail:
        raise ValueError('file too large')
    return json.loads(raw)


def stock_doc(ticker, site, start, docs, basis_locked):
    """The stock window's answer from the read documents {dataset: [doc, ...]} (module docstring)."""
    price = {c: [] for c in PRICE_OUT}
    for doc in docs.get('price', []):
        col, n = columns(doc)
        src = {c: col.get(c) or [None] * n for c in PRICE_OUT}
        for k in range(n):
            if isinstance(src['d'][k], str) and src['d'][k] >= start and isinstance(src['c'][k], (int, float)):
                for c in PRICE_OUT:
                    price[c].append(src[c][k])
    order = sorted(range(len(price['d'])), key=lambda k: price['d'][k])
    seen, keep = set(), []
    for k in order:                           # one row per date (a pack and a yearly file never overlap; a guard)
        if price['d'][k] not in seen:
            seen.add(price['d'][k])
            keep.append(k)
    price = {c: [price[c][k] for k in keep] for c in PRICE_OUT}
    broker = {c: [] for c in BROKER_OUT}
    skipped = 0
    for doc in docs.get('broker', []):
        col, n = columns(doc)
        boards = col.get('m') or [REGULAR] * n
        for k in range(n):
            d, m, bl, sl = col['d'][k], boards[k], col['bl'][k], col['sl'][k]
            if not isinstance(d, str) or d < start or m != REGULAR or not isinstance(bl, (int, float)) \
                    or not isinstance(sl, (int, float)):
                continue
            side = SIDE.get(col['i'][k])
            if side is None:
                skipped += 1
                continue
            for c in BROKER_OUT:
                broker[c].append(side if c == 'i' else col[c][k])
    if skipped:
        logger.warning(json.dumps({'event': 'broker_pnl_investor_type_unknown', 'ticker': ticker, 'rows': skipped}))
    basis = None
    for doc in docs.get('events', []):
        block = doc.get('basis') if isinstance(doc, dict) else None
        if isinstance(block, dict) and isinstance(block.get('columns'), list):
            col, n = columns(block)
            ex = col.get('ex', [None] * n)
            idx = [k for k in range(n) if isinstance(ex[k], str) and ex[k] > start]
            basis = {'columns': list(col), **{c: [col[c][k] for k in idx] for c in col}}
    return {'ticker': ticker, 'site': site, 'from': start,
            'through': {'price': price['d'][-1] if price['d'] else None,
                        'broker': max(broker['d']) if broker['d'] else None},
            'price': {'columns': list(PRICE_OUT), **price}, 'broker': {'columns': list(BROKER_OUT), **broker},
            'basis': basis, **({'basis_locked': True} if basis_locked else {})}


def stock_answer(ticker, site, start, bodies, basis_locked):
    """The gzip bytes of the stock window's answer from the checked gzip files {dataset: [bytes, ...]} (oldest first),
    or None when the window holds no price; raises ValueError for a file that is not the JSON it should be. CPU only
    (inflate, stock_doc, dumps, gzip: about 0.2 s for a large stock): run in a thread."""
    docs = {name: [gunzip(b) for b in bodies_] for name, bodies_ in bodies.items()}
    doc = stock_doc(ticker, site, start, docs, basis_locked)
    if not doc['price']['d']:
        return None
    raw = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    return gzip.compress(raw, compresslevel=6, mtime=0)


def gz_json(data, status=200):
    raw = json.dumps(data, separators=(',', ':'), allow_nan=False).encode()
    if len(raw) <= GZIP_ABOVE:
        return Response(raw, status_code=status, media_type='application/json', headers={'Cache-Control': 'private, no-store'})
    return Response(gzip.compress(raw, compresslevel=6, mtime=0), status_code=status, media_type='application/json',
                    headers={'Content-Encoding': 'gzip', 'Cache-Control': 'private, no-store'})


class BrokerPnl:
    """The page files (PageFiles) and the three data routes of the Broker P&L page."""

    def __init__(self, settings):
        self.settings = settings
        # UD203: the page's index served = the page opened: its worker part wakes (warm_worker)
        self.files = PageFiles(settings, FAMILY, NAME, 'Broker P&L', NAMES,
                               opened=lambda p: warm_worker(settings, self.worker_client, 'broker_pnl'))
        self.http, self.slow, self.worker = None, None, None
        self.bodies: OrderedDict[str, bytes] = OrderedDict()       # sha256 -> checked gzip bytes
        self.answers: OrderedDict[tuple, bytes] = OrderedDict()    # (ticker, from, shas) -> the answer, gzip

    async def aclose(self):
        await self.files.aclose()
        for c in (self.http, self.slow, self.worker):
            if c is not None:
                await c.aclose()
        self.http = self.slow = self.worker = None

    def upstream(self, p, path, slow=False):
        """(client, URL, headers, terminal) of one page query (WORKER_ROUTES): the broker-pnl-worker when
        BROKER_PNL_WORKER_URL is set (its key and the owner's tag; terminal False: it applies no plan, so no
        acknowledgement is asked of it), else terminal-api with the principal's headers."""
        if self.settings.broker_pnl_worker_url:
            key = self.settings.broker_pnl_worker_key
            sent = {'content-type': 'application/json', WORKER_KEY_HEADER: key,
                    **({WORKER_OWNER_HEADER: owner_tag(key, p.owner_key)} if p.owner_key else {})}
            return self.worker_client(), f'{self.settings.broker_pnl_worker_url}{WORKER_ROUTES[path]}', sent, False
        return (self.client(slow), f'{self.settings.terminal_url}/api/terminal/v1/{path}',
                terminal_access.headers(self.settings, p), True)

    def worker_client(self):
        if self.worker is None:
            # EXEC-U4-WORKERS: a worker woken from sleep is reached again once it answers (app/wake.py)
            self.worker = httpx.AsyncClient(timeout=CUSTOM_TIMEOUT, follow_redirects=False, trust_env=False,
                                            transport=wake.async_transport('broker-pnl-worker'))
        return self.worker

    @staticmethod
    def answered(p, status, data, headers, where, terminal):
        """terminal_access.relayed for terminal-api; for the worker the same rule without the plan acknowledgement: a 2xx
        through client.public_data, a refusal as terminal_access.refused_answer maps terminal-api's (the worker answers
        terminal-api's codes: 400 custom_range_too_long, 429 busy with retry_after_s, 404 broker_pnl_not_refreshed)."""
        if terminal:
            return terminal_access.relayed(p, status, data, headers, where)
        if 200 <= status < 300:
            return None, public_data(data)
        # check C1207-C02: the worker's sentence for the person (a Custom period too long: the earliest start that fits)
        return terminal_access.refused_answer(status, data, headers, f'broker-pnl-worker {where}', worker=True), None

    def client(self, slow=False):
        if slow:
            if self.slow is None:
                self.slow = httpx.AsyncClient(timeout=CUSTOM_TIMEOUT)
            return self.slow
        if self.http is None:
            self.http = httpx.AsyncClient(timeout=TIMEOUT)
        return self.http

    def keep(self, sha, body):
        self.bodies.pop(sha, None)
        self.bodies[sha] = body
        while sum(len(b) for b in self.bodies.values()) > CACHE_BYTES and len(self.bodies) > 1:
            self.bodies.popitem(last=False)

    async def refuse(self, auth, p, refused):
        """Raise terminal-api's refusal for the page (a capability with the catalog's name, as main.py refuse)."""
        if refused.code == 'CAPABILITY_REQUIRED':
            try:
                await asyncio.to_thread(auth.refresh_names, False)
            except Exception:                                     # noqa: BLE001 - the plain phrase stays
                pass
            raise p.refusal(refused.details['capability'])
        raise refused

    async def relay(self, auth, p, path, body, slow=False):
        """POST a checked body to terminal-api's /<path> for p (a page query to the broker-pnl-worker when it is set,
        upstream); the relayed JSON answer, or a refusal raised."""
        if path in WORKER_ROUTES:
            client, url, sent, terminal = self.upstream(p, path, slow)
        else:
            client, url = self.client(slow), f'{self.settings.terminal_url}/api/terminal/v1/{path}'
            sent, terminal = terminal_access.headers(self.settings, p), True
        try:
            answer = await client.request('POST', url, content=json.dumps(body, separators=(',', ':')).encode(), headers=sent)
            try:
                data = answer.json()
            except ValueError:
                data = None
        except httpx.HTTPError:
            return None, failure('UNAVAILABLE', 503)
        refused, data = self.answered(p, answer.status_code, data, answer.headers, path, terminal)
        if refused is not None:
            await self.refuse(auth, p, refused)
        if not isinstance(data, dict):
            return None, failure('UNAVAILABLE', 503)
        return data, None

    async def relay_raw(self, auth, p, path, body, slow=True, gzip_above=0, level=RAW_GZIP_LEVEL):
        """POST as relay does, for an answer not to be parsed on the event loop (the beta's Custom; the aggregate, check
        C1207-C01): a 2xx JSON object terminal-api acknowledged (the broker-pnl-worker applies no plan: nothing to
        acknowledge) goes to the page as its bytes when they hold nothing public_data would change, else parsed and
        filtered by public_data, both in a thread (client.page_json; gzip at `level` above `gzip_above` bytes: every Custom
        answer, an aggregate above GZIP_ABOVE); any other answer, a refusal included, goes through relay's rule
        (answered)."""
        client, url, sent, terminal = self.upstream(p, path, slow)
        try:
            # the answer's bytes as sent: the worker's answer compressed once (its cache keeps it so) goes on as it is
            got = await post_raw(client, url, json.dumps(body, separators=(',', ':')).encode(), sent, JSON_BYTES)
        except httpx.HTTPError:
            return failure('UNAVAILABLE', 503)
        if got is None:
            return failure('UNAVAILABLE', 503)
        status, headers, raw, gzipped = got
        acknowledged = terminal_access.acknowledged(p, headers) if terminal else True
        if 200 <= status < 300 and acknowledged:
            out = await asyncio.to_thread(page_json, raw, gzipped, JSON_BYTES, gzip_above, level)
            if out is None:
                return failure('UNAVAILABLE', 503)
            body_, packed = out
            return Response(body_, media_type='application/json',
                            headers={'Cache-Control': 'private, no-store', **({'Content-Encoding': 'gzip'} if packed else {})})
        # a refusal (small), or a 2xx terminal-api did not acknowledge (answered refuses it whatever it holds)
        data = refusal_json(raw, gzipped) if not 200 <= status < 300 else None
        refused, data = self.answered(p, status, data, headers, path, terminal)
        if refused is not None:
            await self.refuse(auth, p, refused)
        if not isinstance(data, dict):
            return failure('UNAVAILABLE', 503)
        return gz_json(data)

    async def read(self, p, sent, f):
        """The checked gzip bytes of one bundle file (a presigned URL, or terminal-api's cut for a capped plan), or None
        when they cannot be read; raises ValueError when they are not the announced ones."""
        sha, size, url = f.get('sha256'), f.get('bytes'), f.get('url')
        if not isinstance(sha, str) or not isinstance(url, str) or not isinstance(size, int) or size > FILE_BYTES:
            raise KeyError('file entry')
        body = self.bodies.get(sha)
        if body is not None:
            return body
        cut = url.startswith('/api/terminal/v1/')
        target = f'{self.settings.terminal_url}{url}' if cut else url
        out = bytearray()
        async with self.client().stream('GET', target, **({'headers': sent} if cut else {})) as r:
            if r.status_code != 200:
                return None
            if cut and terminal_access.relayed(p, 200, None, r.headers, 'broker_pnl/cut')[0] is not None:
                return None
            async for chunk in r.aiter_bytes():
                out += chunk
                if len(out) > size:
                    raise ValueError('larger than announced')
        body = bytes(out)
        if hashlib.sha256(body).hexdigest() != sha:
            raise ValueError('sha256')
        self.keep(sha, body)
        return body

    async def stock(self, auth, p, ticker):
        if not self.settings.terminal_url:
            return failure('NOT_CONFIGURED', 503)
        if not terminal_access.TICKER.fullmatch(ticker or ''):
            raise invalid('ticker')
        asked = json.dumps({'ticker': ticker, 'datasets': list(DATASETS), 'packs': True}, separators=(',', ':')).encode()
        try:
            checked = terminal_access.check(p, 'POST', 'bundle', {}, asked)  # the Terminal relay's own plan check
        except Refusal as refused:
            await self.refuse(auth, p, refused)
        data, failed = await self.relay(auth, p, 'bundle', json.loads(checked))
        if failed is not None:
            return failed
        sets = data.get('datasets') if isinstance(data.get('datasets'), dict) else {}
        for name in ('price', 'broker'):
            entry = sets.get(name) or {}
            if entry.get('locked'):
                raise p.refusal(str(entry.get('capability') or f'terminal.dataset:{name}'))
        through = (sets.get('price') or {}).get('data_through')
        start = window_from(self.settings.site, through if isinstance(through, str) and ISO.fullmatch(through) else None)
        if start is None:
            return failure('NO_PRICE', 404, {'ticker': ticker})
        picks = {n: chosen([f for f in (sets.get(n) or {}).get('files') or [] if isinstance(f, dict)], start)
                 for n in DATASETS if not (sets.get(n) or {}).get('locked')}
        key = (ticker, self.settings.site, start, tuple(sorted(str(f.get('sha256')) for fs in picks.values() for f in fs)))
        cached = self.answers.get(key)
        if cached is None:
            sent = terminal_access.headers(self.settings, p)
            jobs = [(name, f) for name, files in picks.items() for f in files]
            try:
                # every file at once (a cold stock waited for each in turn); the first failure is raised as before
                got = await asyncio.gather(*(self.read(p, sent, f) for _, f in jobs), return_exceptions=True)
                for g in got:
                    if isinstance(g, BaseException):
                        raise g
                if any(g is None for g in got):
                    return failure('UNAVAILABLE', 503)
                bodies = {}
                for (name, _), body in zip(jobs, got):
                    bodies.setdefault(name, []).append(body)
                cached = await asyncio.to_thread(stock_answer, ticker, self.settings.site, start, bodies,
                                                 bool((sets.get('events') or {}).get('locked')))
            except ValueError as e:
                logger.warning(json.dumps({'event': 'broker_pnl_file_damaged', 'ticker': ticker, 'why': str(e)[:80]}))
                return failure('FILE_DAMAGED', 502, {'ticker': ticker})
            except (httpx.HTTPError, httpx.InvalidURL, KeyError, TypeError, IndexError, OSError, EOFError):
                return failure('UNAVAILABLE', 503)
            if cached is None:
                return failure('NO_PRICE', 404, {'ticker': ticker})
            self.answers[key] = cached
            while len(self.answers) > ANSWERS:
                self.answers.popitem(last=False)
        else:
            self.answers.move_to_end(key)
        return Response(cached, media_type='application/json',
                        headers={'Content-Encoding': 'gzip', 'Cache-Control': 'private, no-store'})

    def routes(self, app, auth):
        self.files.routes(app, auth)
        view_write = terminal_access.guard(auth.need(f'{FAMILY}.view', write=True))
        view_read = terminal_access.guard(auth.need(f'{FAMILY}.view'))
        custom_write = terminal_access.guard(auth.need(f'{LAB}.custom', write=True))
        # the criteria come from this image's own file, never from terminal-api: no terminal guard
        view_local = auth.need(f'{FAMILY}.view')

        async def broker_pnl_aggregate(request: Request, p=Depends(view_write)):
            if not (self.settings.terminal_url or self.settings.broker_pnl_worker_url):
                return failure('NOT_CONFIGURED', 503)
            asked = aggregate_request(await request.body())
            return await self.relay_raw(auth, p, 'broker_pnl/aggregate', asked, slow=False, gzip_above=GZIP_ABOVE, level=6)

        async def broker_pnl_criteria(p=Depends(view_local)):
            criteria = pnl_criteria.CURRENT
            kept, _ = catalog.tab_list(p, criteria.entries(), (pnl_criteria.KIND,), lambda e: pnl_criteria.KIND, False)
            return JSONResponse({'figures': criteria.figures, 'criteria': kept}, headers={'Cache-Control': 'private, no-store'})

        async def broker_pnl_stock(ticker: str, p=Depends(view_read)):
            return await self.stock(auth, p, ticker.upper())

        async def broker_pnl_custom(request: Request, p=Depends(custom_write)):
            if not (self.settings.terminal_url or self.settings.broker_pnl_worker_url):
                return failure('NOT_CONFIGURED', 503)
            asked = custom_request(await request.body())
            return await self.relay_raw(auth, p, 'broker_pnl/custom', asked)

        app.post(f'/api/v1/{FAMILY}/aggregate', name='broker_pnl_aggregate')(broker_pnl_aggregate)
        app.get(f'/api/v1/{FAMILY}/criteria', name='broker_pnl_criteria')(broker_pnl_criteria)
        app.get(f'/api/v1/{FAMILY}/stock/{{ticker}}', name='broker_pnl_stock')(broker_pnl_stock)
        app.post(f'/api/v1/{LAB}/custom', name='broker_pnl_custom')(broker_pnl_custom)


__all__ = ['BrokerPnl', 'NAME', 'BETA', 'LIVE', 'window_from', 'chosen', 'stock_doc', 'stock_answer', 'aggregate_request',
           'custom_request']
