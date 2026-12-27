"""UD664 (the user 2026-12-26: "saya tidak mau membuat indikator ini publik in terms of how we visualize it"; go: "Bangun
sekarang"): the bars of EDGE Volatile's display "Market temperature", for the accounts that hold the indicator.

  GET /api/v1/volatile/market           {through, d, up, dn}: per session the share (%) of liquid stocks oversold (up) and
                                        overbought (dn)
  GET /api/v1/volatile/stock/{ticker}   {ticker, through, from, d, v}: the stock's sessions outside its band and their level
                                        1..5, + oversold, - overbought; every other session since `from` is 0

Both need `terminal.indicator:I54` (a page's own list of indicators is no gate). The figures are computed by the publisher
(apps/terminal-publisher/volatile.py) into one file of every stock, `volatile-levels`, which is read here through the page-file
relay (app/pages.py: its index, its cache, each reader's first read an hour counted as a file) and never handed on: a page gets
the market's shares, or one stock's levels, and nothing they are computed from."""
from __future__ import annotations

import asyncio
import gzip
import json
import logging
import re

from fastapi import Depends, Request
from fastapi.responses import JSONResponse, Response

from . import terminal_access
from .errors import refusal
from .pages import PageFiles

logger = logging.getLogger('edge_bff.volatile')

INDICATOR, FILE = 'terminal.indicator:I54', 'volatile-levels'
NAME = re.compile(r'volatile-(levels)')                           # publisher volatile.NAME
TICKER = re.compile(r'[A-Z0-9][A-Z0-9.-]{0,14}')


class Volatile:
    def __init__(self, settings, clock=None):
        self.settings = settings
        self.files = PageFiles(settings, 'volatile', NAME, 'EDGE Volatile', FILE, **({'clock': clock} if clock else {}))
        self.kept = (None, None)                                  # the newest file read: its sha256 and its document, parsed once

    async def aclose(self):
        await self.files.aclose()

    async def document(self, p):
        """((sha256, the document), None), or (None, the refusal to answer)."""
        missing = refusal(503, 'VOLATILE_UNAVAILABLE', message=(
            "EDGE Volatile's bars cannot be read now. Try again in a minute; if it stays, the publisher has not published them yet."))
        if not self.settings.terminal_url:
            return None, missing
        sent = terminal_access.headers(self.settings, p)
        index = await self.files.index(p, sent)
        entry = (index or {}).get('files', {}).get(FILE)
        if not entry or not entry.get('sha256'):
            return None, missing
        body, failed = await self.files.body_of(p, sent, FILE, entry['sha256'], entry)
        if failed is not None:
            return None, failed
        kept = self.kept
        if entry['sha256'] != kept[0]:
            try:
                doc = await asyncio.to_thread(lambda: json.loads(gzip.decompress(body)))
                if not len(doc['d']) == len(doc['up']) == len(doc['dn']) > 0 or not isinstance(doc['tickers'], dict):
                    raise ValueError('lengths')
            except (OSError, EOFError, ValueError, KeyError, TypeError) as e:
                logger.warning(json.dumps({'event': 'volatile_file_unreadable', 'error': type(e).__name__}))
                return None, missing
            kept = self.kept = (entry['sha256'], doc)
        return kept, None

    @staticmethod
    def answer(request, sha, what, data):
        tag = f'"{sha[:24]}-{what}"'
        head = {'ETag': tag, 'Cache-Control': 'private, no-cache'}
        if request.headers.get('if-none-match') == tag:
            return Response(status_code=304, headers=head)
        return JSONResponse(data, headers=head)

    def routes(self, app, auth):
        holder = terminal_access.guard(auth.need(INDICATOR))

        @app.get('/api/v1/volatile/market')
        async def volatile_market(request: Request, p=Depends(holder)):
            got, failed = await self.document(p)
            if failed is not None:
                return failed
            sha, doc = got
            return self.answer(request, sha, 'market', {'through': doc['d'][-1], **{k: doc[k] for k in ('d', 'up', 'dn')}})

        @app.get('/api/v1/volatile/stock/{ticker}')
        async def volatile_stock(ticker: str, request: Request, p=Depends(holder)):
            if not TICKER.fullmatch(ticker):
                return refusal(400, 'INVALID_TICKER', {'ticker': ticker[:20]}, message='A ticker is written in capitals, for example BBRI.')
            got, failed = await self.document(p)
            if failed is not None:
                return failed
            sha, doc = got
            one = doc['tickers'].get(ticker)
            if one is None:
                return refusal(404, 'VOLATILE_NOT_MEASURED', {'ticker': ticker}, message=(
                    f'{ticker} has no bars of EDGE Volatile: it is not an IDX stock, or it has traded for less than about six months.'))
            v = one['v']
            return self.answer(request, sha, ticker, {'ticker': ticker, 'through': doc['d'][-1], 'from': one['from'],
                                                 'd': [doc['d'][i] for i in v[::2]], 'v': v[1::2]})
