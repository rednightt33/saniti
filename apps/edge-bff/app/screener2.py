"""EXEC-SCREENER-SIMPLE stage 3 (the user 2026-12-26: "Mulai sambungkan data"): the new Screener's data. The private service
screener-table (apps/screener-table, its CONTRACT.md; SCREENER_TABLE_URL, SCREENER_TABLE_KEY) holds every figure calculated
once per publication and answers a screen from its table; edge-bff computes nothing and keeps nothing.

  GET  /api/screener2/v1/catalog           the indicators, their filters and settings, the presets, the Radar's lists
  GET  /api/screener2/v1/meta?liquid=0|1&radar_day=0..19   the dates of the data, the timeframes, the lists of the filter bar
  GET  /api/screener2/v1/find?q=           up to 8 [ticker, name]
  POST /api/screener2/v1/screen            a screen -> the stocks that match, then those one condition short
  POST /api/screener2/v1/counts            at most 100 screens -> how many stocks match each
  POST /api/screener2/v1/why               {ticker, ask} -> that stock's row, or null

Access: the tab screener2 (screener2.view). What a reader may do there, and which indicators the list holds, are rights of its plan
(app/screener2_rights.py: ready-made screens, own filters, stocks shown, conditions, saved screens), held here because the service knows no
accounts: a question is checked before it is asked and a limited answer cut before it leaves. The admin on the beta gets the service's own
bytes. A POST is a question that changes nothing; it goes behind CSRF as every POST of this site.

Refusals are {"error": {code, field?, message}}: the service's own about the question, relayed at their status (400 INVALID_SCREEN names the
place and the way out, 404, 409 CATALOG_CHANGED for a page older than the list of indicators, 413, 429 with its wait); 503 SCREENER_NOT_READY while the first table is calculated; 503 SCREENER_UNAVAILABLE when the
service does not answer; 503 SCREENER_DISABLED where none is configured. The service learns no account: each owner is a tag (screener.owner_tag)."""
import asyncio
import gzip
import json
import re
import time
from urllib.parse import urlencode

from fastapi import Depends, Request, Response
from fastapi.responses import JSONResponse

from . import screener2_rights as rights, served, shell_files
from .backtest import accepts_gzip, error_of, loads
from .principal import Principal
from .screener import ScreenerWorker, WorkerNotReady, WorkerUnavailable

TAB, VIEW, BASE = 'screener2', 'screener2.view', '/api/screener2/v1'
KEY_HEADER = 'x-screener-table-key'                 # the service's server.ts KEY_HEADER
TIMEOUT = 20                                        # seconds; the service answers in milliseconds, its first after a deploy in seconds
CATALOG_SECONDS = 60                                # the service's list is read again this often; a question of another list reads it at once
LIST = 'edge-bff'                                   # who asks for the list and the example: no account
QUERY_MAX = 60                                      # characters of a search, the service's own cut
RELAYED = {400, 404, 413, 429}                      # the service's answers about the question itself
MESSAGES = {
    'SCREENER_DISABLED': 'The new Screener is switched off on this environment (no screener-table service is configured).',
    'SCREENER_NOT_READY': 'The Screener is calculating its first table. This takes about 10 minutes; try again then.',
    'SCREENER_UNAVAILABLE': 'The Screener cannot be reached. Try again in a minute.',
    'INVALID_SCREEN': 'This condition is not in your list of indicators. Remove it, or reload the page to get the list as it is now.',
    'INVALID_INPUT': 'The body is not JSON. Send a screen, for example {"logic": "all", "conds": [], "uni": {}}.',
}


class Screener2Error(Exception):
    def __init__(self, status, error, headers=None):
        self.status, self.error, self.headers = status, error, headers


def failure(status, code, message=None, field=None, headers=None):
    return Screener2Error(status, {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES[code]}, headers)


def packed(request, doc):
    """An answer made here, as the service sends its own: gzip for a browser that takes it."""
    body = json.dumps(doc, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()
    if not accepts_gzip(request):
        return Response(body, media_type='application/json')
    return Response(gzip.compress(body, compresslevel=5, mtime=0), media_type='application/json', headers={'Content-Encoding': 'gzip', 'Vary': 'Accept-Encoding'})


class Screener2:
    def __init__(self, settings):
        self.settings = settings
        self.service = ScreenerWorker(settings, url=settings.screener_table_url, key=settings.screener_table_key,
                                      key_header=KEY_HEADER, service='screener-table')
        self.list = None                             # (when, the service's catalog), for what a reader's rights are read against
        self.reading = asyncio.Lock()

    async def aclose(self):
        await self.service.aclose()

    async def catalog(self, shape=None):
        """The service's list of indicators and ready-made screens (one for every reader), kept CATALOG_SECONDS; read again at once for
        a question whose `shape` is another list's."""
        def held():
            now = self.list
            return now[1] if now is not None and time.monotonic() - now[0] < CATALOG_SECONDS and (shape is None or now[1].get('shape') == shape) else None
        if (cat := held()) is None:
            async with self.reading:
                if (cat := held()) is None:
                    cat = await self.data(LIST, 'GET', '/v1/catalog')
                    self.list = (time.monotonic(), cat)
        return cat

    async def data(self, who, method, path, body=None, timeout=TIMEOUT):
        """An answer of the service, read here."""
        return await self.ask(None, who, method, path, body, timeout)

    async def allowed(self, p, asks, counting=False):
        """The questions to ask for this reader, by its rights and before the service is asked (screener2_rights.checked); as they came for the
        one who gets the originals."""
        if served.holds_originals(p):
            return asks
        shapes = {a['shape'] for a in asks if isinstance(a, dict) and isinstance(a.get('shape'), str)}
        cat = rights.view_of(p, await self.catalog(shapes.pop() if len(shapes) == 1 else None))
        try:
            return [rights.checked(p, cat, a, counting) for a in asks]
        except rights.Unknown as e:
            raise failure(400, 'INVALID_SCREEN', field=str(e)) from None

    async def ask(self, request, who, method, path, body=None, timeout=TIMEOUT):
        """The service's answer as the page gets it: its own bytes (gzip as they came), never kept by the browser; without a `request`
        the answer itself, for edge-bff to read. `who`: the principal, or a name of edge-bff's own (LIST)."""
        owner = who if isinstance(who, str) else who.owner_key
        if not self.settings.screener_table_url:
            raise failure(503, 'SCREENER_DISABLED')
        try:
            answer = await self.service.call(method, path, body=body, timeout=timeout, owner=owner, relay=request is not None and accepts_gzip(request))
        except WorkerNotReady as e:
            raise failure(503, 'SCREENER_NOT_READY', e.error.get('message'), headers={'Retry-After': str(e.retry_after)}) from e
        except WorkerUnavailable as e:
            raise failure(503, 'SCREENER_UNAVAILABLE', headers={'Retry-After': '30'}) from e
        if 200 <= answer.status < 300:
            if request is None:
                return answer.data
            if answer.gz is not None and answer.raw is None:
                return Response(answer.gz, media_type='application/json', headers={'Content-Encoding': 'gzip', 'Vary': 'Accept-Encoding'})
            return Response(answer.raw, media_type='application/json')
        found = error_of(answer.data)
        # the AI Screener's model (app/ai_screener.py): refused, busy, too late or switched off, in the service's words
        if answer.status == 424 and found and isinstance(found.get('message'), str):
            raise failure(503, found['code'], found['message'])
        if not (answer.status in RELAYED or answer.status == 409 and (found or {}).get('code') == 'CATALOG_CHANGED') or not found or not isinstance(found.get('message'), str):
            raise failure(503, 'SCREENER_UNAVAILABLE')
        wait = (answer.data.get('error') or {}).get('retry_after_seconds')
        raise failure(answer.status, found['code'], rights.worded(who, found['message']), found.get('field'),
                      {'Retry-After': str(wait)} if isinstance(wait, int) else None)

    @staticmethod
    async def body(request):
        try:
            return loads(await request.body())
        except ValueError as e:
            raise failure(422, 'INVALID_INPUT', field='body') from e

    def routes(self, app, auth):
        reader, writer = auth.need(VIEW), auth.need(VIEW, write=True)
        auth.ceiling(rights.CONDITIONS, rights.CONDITIONS_HARD)          # the session's access.limits reports the applied cap (R1-29)
        auth.ceiling(rights.SAVED, rights.SAVED_HARD)
        # what the page asks at every start, named in its document (shell_files.first_read)
        for url in (f'{BASE}/catalog', f'{BASE}/meta?liquid=0'):
            shell_files.first_read(app, TAB, url)

        @app.exception_handler(Screener2Error)
        async def screener2_error(_, exc):
            return JSONResponse(status_code=exc.status, content={'error': exc.error}, headers=exc.headers)

        @app.get(BASE + '/catalog')
        async def screener2_catalog(request: Request, p: Principal = Depends(reader)):
            if served.holds_originals(p):
                return await self.ask(request, p, 'GET', '/v1/catalog')
            return packed(request, rights.view_of(p, await self.catalog()))

        @app.get(BASE + '/meta')
        async def screener2_meta(request: Request, liquid: str = '0', radar_day: str = '0', p: Principal = Depends(reader)):
            back = f'&radar_day={int(radar_day)}' if re.fullmatch(r'[1-9]\d?', radar_day) else ''
            path = f'/v1/meta?liquid={1 if liquid == "1" else 0}{back}'
            if served.holds_originals(p):
                return await self.ask(request, p, 'GET', path)
            return packed(request, rights.meta_of(await self.data(p, 'GET', path), rights.view_of(p, await self.catalog())))

        @app.get(BASE + '/find')
        async def screener2_find(request: Request, q: str = '', p: Principal = Depends(reader)):
            return await self.ask(request, p, 'GET', '/v1/find?' + urlencode({'q': q[:QUERY_MAX]}))

        @app.post(BASE + '/screen')
        async def screener2_screen(request: Request, p: Principal = Depends(writer)):
            ask, = await self.allowed(p, [await self.body(request)])
            if p.limit(rights.ROWS) is None:
                return await self.ask(request, p, 'POST', '/v1/screen', ask)
            return packed(request, rights.cut(p, await self.data(p, 'POST', '/v1/screen', ask)))

        @app.post(BASE + '/counts')
        async def screener2_counts(request: Request, p: Principal = Depends(writer)):
            asks = await self.body(request)
            if isinstance(asks, list):                            # what is no list is the service's to explain
                asks = await self.allowed(p, asks, counting=True)
            return await self.ask(request, p, 'POST', '/v1/counts', asks)

        @app.post(BASE + '/why')
        async def screener2_why(request: Request, p: Principal = Depends(writer)):
            body = await self.body(request)
            if p.limit(rights.ROWS) is not None:                  # any stock's place in a screen: more than the stocks shown
                raise p.refusal(rights.ROWS)
            if isinstance(body, dict):
                body = {**body, 'ask': (await self.allowed(p, [body.get('ask')]))[0]}
            return await self.ask(request, p, 'POST', '/v1/why', body)
