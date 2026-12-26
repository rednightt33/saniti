"""EXEC-LEADERBOARD (the user's go 2026-12-07: "ok, sambil nunggu agen, mulai build Leaderboard"; the user 2026-12-07:
"Untuk leaderboard cukup di beta dulu for now"; verification/leaderboard/CONTRACT.md section 1): the Leaderboard page's
data, for the principal of each request.

  GET  /api/v1/leaderboard/index, /api/v1/leaderboard/file/<name>?sha=
       the publisher's family leaderboard (leaderboard-day, leaderboard-investor, leaderboard-nonreg,
       leaderboard-nonreg-recent; CONTRACT.md sections 2, 2.1, 3 and 3.1), relayed by the page-files mechanism
       (app/pages.py PageFiles), behind leaderboard.view
  GET  /api/v1/leaderboard/overview/index, /api/v1/leaderboard/overview/file/<name>?sha=
       the Overview files the page reads (overview-meta, overview-series, overview-stocks: names, sectors, the IHSG line,
       series.flow and every stock's daily foreign net per broker date), the Overview's own PageFiles (its caches and its
       counting, R1-5) under leaderboard.view, so the page needs no overview.view (CONTRACT.md section 1: "LB-PAGE decides
       how edge-bff grants it")
  POST /api/v1/leaderboard/group   {"group": "<inv>|<brk>||<codes>|<cls>", "daily"?: false}
       one broker group's figures (daily false: without every stock's daily net, for the Flow tab; UD951): the broker-pnl-worker's POST /v1/leaderboard/group (CONTRACT.md 5.1; EXEC-LEADERBOARD
       decision 6), behind leaderboard.view (CSRF: a POST)
  POST /api/v1/leaderboard/custom  {"from": date, "to": date, "group"?: key}
       every stock's figures over a custom range of broker dates, computed exactly (decision 7): the worker's POST
       /v1/leaderboard/custom (CONTRACT.md 5.2), behind leaderboard.view

The worker is reached as the Broker P&L page reaches it (BROKER_PNL_WORKER_URL and its key; the owner's tag, HMAC of the
owner key); it reads the published files in memory, never PostgreSQL per request (PAGE_PERFORMANCE.md rule 1). Without
the worker configured the two POST routes answer 503 LEADERBOARD_NOT_CONFIGURED and the page says which panels wait for
it. A worker answer goes through the house rule of every relay, without parsing it on the event loop (check C1207-C01):
its gzip bytes go to the page as they came when client.public_bytes finds nothing public_data would change
(client.page_json, in a thread), else they are parsed and filtered there; a refusal through
terminal_access.refused_answer (400 INVALID_INPUT with the worker's sentence for the person as details.reason and the
message, check C1207-C02; 429 BUSY with the wait, never a plan limit; 404 not refreshed).

The tab leaderboard is one of principal.BETA_ONLY_PAGES (the user 2026-12-07: "cukup di beta dulu"): on the live site
no one holds leaderboard.view, '*' included, so every route here answers 404 NOT_FOUND there, and auth/config names the
tab in hidden_tabs.

Every refusal names its cause and the way out (AGENTS.md "Gates and evidence" (d)). The page: apps/edge-bff/leaderboard."""
from __future__ import annotations

import asyncio
import datetime as dt
import json
import re

import httpx
from fastapi import Depends, Request
from fastapi.responses import JSONResponse, Response

from . import terminal_access, wake
from .client import page_json, post_raw, refusal_json
from .errors import Refusal
from .pages import PageFiles
from .broker_pnl import warm_worker
from .screener import owner_tag

FAMILY = 'leaderboard'
# the publisher's file names (apps/terminal-publisher/leaderboard.py; CONTRACT.md section 1)
NAME = re.compile(r'leaderboard-(?:day|investor|nonreg|nonreg-recent)')
NAMES = 'leaderboard-day, leaderboard-investor, leaderboard-nonreg, leaderboard-nonreg-recent'
# the Overview files the page reads (CONTRACT.md section 1), under leaderboard.view
OVERVIEW_NAME = re.compile(r'overview-(?:meta|series|stocks)')
OVERVIEW_NAMES = 'overview-meta, overview-series, overview-stocks'
# CONTRACT.md 5.1: <inv>|<brk>||<codes>|<cls>; inv the client investor type, codes 2 characters each (at most 40) when
# brk is sel, cls one of the four broker classes of IDX_Broker_Profile (EXEC-LEADERBOARD decision 5)
MAX_BROKERS = 40
GROUP = re.compile(r'(f|d|all)\|(?:all\|\|\|(all|inst|ret|mixed|niche)|sel\|\|((?:[A-Z0-9]{2}){1,40})\|all)')
# UD162 (the user 2026-12-08: "BK broker - f investor + DX broker - d investor"): chosen brokers each with its own investor
# types, every chosen broker-side a code and D or F: "mix|sel||BKFDXD|all" (at most 40 brokers, so 80 broker-sides)
GROUP_MIX = re.compile(r'mix\|sel\|\|((?:[A-Z0-9]{2}[DF]){1,80})\|all')
ISO = re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}')
FIRST = '2016-01-04'                                 # the first broker date EDGE holds (DATA_MAPPING.md fact 2)
TIMEOUT = 60                                         # seconds; a group's daily series is about 1 MB gzip
GZIP_ABOVE = 64 * 1024
ANSWER_BYTES = JSON_BYTES = 64 * 1024 * 1024         # a worker answer at most, as sent and inflated (a group: 0.6-3 MB)
WORKER_ROUTES = {'group': '/v1/leaderboard/group', 'custom': '/v1/leaderboard/custom'}
WORKER_KEY_HEADER, WORKER_OWNER_HEADER = 'x-broker-pnl-worker-key', 'x-broker-pnl-owner'

TEXT = {
    'NOT_CONFIGURED': 'The broker groups and Custom windows of the Leaderboard are not available on this server right '
                      'now. The other panels are unchanged; try again later.',
    'UNAVAILABLE': 'The Leaderboard worker could not answer. Try again in a minute; nothing on this page changed.',
}
FIELDS = {
    'group': (f'group is "<inv>|<brk>||<codes>|<cls>": inv f, d or all; brk all (codes empty, cls all, inst, ret, mixed '
              f'or niche) or sel (1 to {MAX_BROKERS} two-character broker codes joined, such as YPAK, and cls all); '
              '"all|all|||all" nets to zero and is not a group; chosen brokers each with its own investor types: '
              f'"mix|sel||BKFDXD|all" (each code followed by D or F, 1 to {MAX_BROKERS} brokers)'),
    'from': ('from must be a date (YYYY-MM-DD) among the broker dates the Leaderboard holds (the newest 312, the '
             'history of the Nego and Cash rows; a range outside them is refused with the first and the newest date)'),
    'to': 'to must be a date (YYYY-MM-DD) on or after from',
    'daily': 'daily is true (as when it is left out) or false: whether the answer carries every stock\'s daily net',
}


def failure(suffix, status):
    return JSONResponse(status_code=status, content={'error': {'code': f'LEADERBOARD_{suffix}', 'message': TEXT[suffix]}})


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


def mix_key(joined):
    """A mixed group (UD162) made canonical as the worker makes it: the broker-sides sorted and once; every chosen broker
    with the same investor types is the plain key of that type ("mix|sel||AKFKZF|all" is "f|sel||AKKZ|all")."""
    by = {}
    for i in range(0, len(joined), 3):
        by.setdefault(joined[i:i + 2], set()).add(joined[i + 2])
    if len(by) > MAX_BROKERS:
        raise invalid('group')
    kind = {c: ('all' if len(s) == 2 else 'f' if 'F' in s else 'd') for c, s in by.items()}
    codes = sorted(by)
    if len(set(kind.values())) == 1:
        return f'{kind[codes[0]]}|sel||{"".join(codes)}|all'
    return f'mix|sel||{"".join(c + s for c in codes for s in sorted(by[c]))}|all'


def group_key(key):
    """The checked group key (CONTRACT.md 5.1), the broker codes of a pick unique and sorted."""
    mx = GROUP_MIX.fullmatch(key) if isinstance(key, str) else None
    if mx:
        return mix_key(mx.group(1))
    m = GROUP.fullmatch(key) if isinstance(key, str) else None
    if not m or key == 'all|all|||all':
        raise invalid('group')
    codes = m.group(3)
    if codes:
        picks = sorted({codes[i:i + 2] for i in range(0, len(codes), 2)})
        return f'{m.group(1)}|sel||{"".join(picks)}|all'
    return key


def group_request(raw):
    d = body_of(raw)
    daily = d.get('daily', True)
    if not isinstance(daily, bool):
        raise invalid('daily')
    return {'group': group_key(d.get('group')), **({} if daily else {'daily': False})}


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
    bad = ([] if a and a >= dt.date.fromisoformat(FIRST) else ['from']) + ([] if b and a and b >= a else ['to'])
    if bad:
        raise invalid(*bad)
    out = {'from': a.isoformat(), 'to': b.isoformat()}
    if d.get('group') is not None:
        out['group'] = group_key(d['group'])
    return out


class Leaderboard:
    """The page files (PageFiles), the Overview files under leaderboard.view and the two worker routes."""

    def __init__(self, settings, overview):
        self.settings = settings
        # UD203: the page's index served = the page opened: the worker's Leaderboard part wakes (broker_pnl.warm_worker)
        self.files = PageFiles(settings, FAMILY, NAME, 'Leaderboard', NAMES,
                               opened=lambda p: warm_worker(settings, self.client, 'leaderboard'))
        self.overview = overview                  # the Overview's PageFiles (its caches), served here under leaderboard.view
        self.worker = None

    async def aclose(self):
        await self.files.aclose()
        if self.worker is not None:
            await self.worker.aclose()
        self.worker = None

    def client(self):
        if self.worker is None:
            # EXEC-U4-WORKERS: a worker woken from sleep is reached again once it answers (app/wake.py)
            self.worker = httpx.AsyncClient(timeout=TIMEOUT, follow_redirects=False, trust_env=False,
                                            transport=wake.async_transport('broker-pnl-worker'))
        return self.worker

    async def relay(self, p, route, body):
        """POST a checked body to the worker's route for p; the answer, or a refusal raised. Check C1207-C01: the worker
        sends its answer gzipped (written and compressed once, kept so); its bytes are read as they came (aiter_raw, no
        decoding) and go to the page as they are when client.public_bytes passes (page_json, in a thread: inflate and
        the byte check, never a parse on the event loop); any other answer is parsed and filtered there. A refusal goes
        through terminal_access.refused_answer with the worker's sentence for the person (worker=True, C1207-C02)."""
        if not self.settings.broker_pnl_worker_url:
            return failure('NOT_CONFIGURED', 503)
        key = self.settings.broker_pnl_worker_key
        sent = {'content-type': 'application/json', WORKER_KEY_HEADER: key,
                **({WORKER_OWNER_HEADER: owner_tag(key, p.owner_key)} if p.owner_key else {})}
        try:
            got = await post_raw(self.client(), f'{self.settings.broker_pnl_worker_url}{WORKER_ROUTES[route]}',
                                 json.dumps(body, separators=(',', ':')).encode(), sent, ANSWER_BYTES)
        except httpx.HTTPError:
            return failure('UNAVAILABLE', 503)
        if got is None:
            return failure('UNAVAILABLE', 503)
        status, headers, raw, gzipped = got
        if not 200 <= status < 300:
            raise terminal_access.refused_answer(status, refusal_json(raw, gzipped), headers,
                                                 f'broker-pnl-worker leaderboard/{route}', worker=True)
        out = await asyncio.to_thread(page_json, raw, gzipped, JSON_BYTES, GZIP_ABOVE)
        if out is None:
            return failure('UNAVAILABLE', 503)
        body_, packed = out
        return Response(body_, media_type='application/json',
                        headers={'Cache-Control': 'private, no-store', **({'Content-Encoding': 'gzip'} if packed else {})})

    def routes(self, app, auth):
        self.files.routes(app, auth)
        self.overview.routes(app, auth, base=f'{FAMILY}/overview', capability=f'{FAMILY}.view', only=OVERVIEW_NAME,
                             only_names=OVERVIEW_NAMES)
        # the worker routes forward nothing of the request but the checked body (no terminal-api header can pass), so they
        # need the capability and CSRF only, as the Broker P&L page's criteria route needs the capability only
        view_write = auth.need(f'{FAMILY}.view', write=True)

        async def leaderboard_group(request: Request, p=Depends(view_write)):
            return await self.relay(p, 'group', group_request(await request.body()))

        async def leaderboard_custom(request: Request, p=Depends(view_write)):
            return await self.relay(p, 'custom', custom_request(await request.body()))

        app.post(f'/api/v1/{FAMILY}/group', name='leaderboard_group')(leaderboard_group)
        app.post(f'/api/v1/{FAMILY}/custom', name='leaderboard_custom')(leaderboard_custom)


__all__ = ['Leaderboard', 'NAME', 'OVERVIEW_NAME', 'GROUP', 'GROUP_MIX', 'group_key', 'group_request', 'custom_request']
