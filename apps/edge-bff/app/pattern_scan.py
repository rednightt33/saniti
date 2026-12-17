"""EXEC-CHART-PATTERNS F3 (the user's go 2026-12-17: "Gas both."; verification/pattern_scan/CONTRACT.md section 3): the
Pattern Scan page's data, relayed to the private screener-worker, which runs the chart pattern engine on the bars it
holds (apps/screener-worker/src/patterns.ts). edge-bff computes no pattern: it checks the request, adds the session's
owner tag and relays the worker's answer as the worker gave it (its gzip bytes and ETag, its status 200 or 202).

  POST /api/pattern-scan/v1/scan          {timeframes: 1 to 3 of "1D", "4h", "1h", profile: "strict" | "loose"}
       -> POST /v1/patterns: 200 {state: "done", key, result} or 202 {state: "running", key, progress}; CSRF (a write)
  GET  /api/pattern-scan/v1/scan/{key}    key: hexadecimal (the key a scan answer gave) -> GET /v1/patterns/{key}
  GET  /api/pattern-scan/v1/bars?ticker=&tf=   ticker [A-Z0-9]{1,12}, tf one of the three -> GET /v1/pattern-bars

Access: the tab pattern_scan (`pattern_scan.view`). A tab catalog/releases.json does not list is lab, so the live site
answers 404 NOT_FOUND to everyone (principal.beta_only, Auth.need) and on the beta only a principal holding the tab (the
admin's '*') reaches it; no plan holds it yet. The worker is the Screener's (SCREENER_WORKER_URL and its key): without
it every route answers 503 PATTERN_SCAN_DISABLED.

Every refusal is {"error": {code, field?, message, details?}} naming where the problem is and how to fix it (AGENTS.md
"Gates and evidence" (d)): edge-bff's own checks (422 INVALID_INPUT by field), the worker's refusals of the contract
relayed at their status (400 TIMEFRAME_UNAVAILABLE, 404 NOT_FOUND, 422 INVALID_INPUT, 424 DATA_*), its 503
SCREENER_NOT_READY with Retry-After, its 504 TIMEOUT, and anything else from it as 503 PATTERN_SCAN_UNAVAILABLE."""
import json
import logging
import re
from urllib.parse import quote

import httpx
from fastapi import Depends, Request, Response
from fastapi.responses import JSONResponse

from .backtest import CONTROL_TIMEOUT, accepts_gzip, error_of, loads
from .principal import Principal
from .screener import ScreenerWorker, WorkerNotReady, WorkerTimeout, WorkerUnavailable, inflated

logger = logging.getLogger('edge_bff.pattern_scan')

VIEW = 'pattern_scan.view'
TIMEFRAMES = ('1D', '4h', '1h')                     # CONTRACT.md section 2: the page's timeframes, in their order
PROFILES = ('strict', 'loose')
KEY = re.compile(r'[0-9a-f]{16,64}')                # the worker's scan key (32 hex today); hexadecimal only
TICKER = re.compile(r'[A-Z0-9]{1,12}')              # terminal-api's ticker rule (contract.ts TICKER)
BAR_KEY = re.compile(r'\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?')   # a pattern's t_start (the worker's patterns.ts BAR_KEY)
# The worker's refusals edge-bff passes on, each at its status (CONTRACT.md section 2; the worker's errors.ts). Any other
# 4xx, a 5xx or an answer that is not JSON is outside its API: 503 PATTERN_SCAN_UNAVAILABLE.
RELAYED = {'INVALID_INPUT': 422, 'TIMEFRAME_UNAVAILABLE': 400, 'NOT_FOUND': 404, 'DATA_UNAVAILABLE': 424,
           'DATA_INTEGRITY': 424, 'REQUEST_TOO_LARGE': 413}
# Not derivable: the Retry-After of a SCREENER_NOT_READY that names no wait (the worker loads its snapshot in seconds to
# a few minutes; the Screener's WORKER_RETRY_SECONDS)
RETRY_SECONDS = 10
MESSAGES = {
    'PATTERN_SCAN_DISABLED': 'Pattern Scan is switched off on this environment (no screener-worker is configured).',
    'PATTERN_SCAN_UNAVAILABLE': 'The pattern scan service cannot be reached; retry shortly.',
}


class PatternScanError(Exception):
    """An answer in the contract's error shape with its HTTP status (and headers: Retry-After)."""
    def __init__(self, status, error, headers=None):
        self.status, self.error, self.headers = status, error, headers
        super().__init__(error.get('code'))


def failure(code, status, field=None, message=None, details=None, headers=None):
    error = {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES[code],
             **({'details': details} if details else {})}
    return PatternScanError(status, error, headers)


def invalid(field, message):
    return failure('INVALID_INPUT', 422, field, message)


def scan_body(raw):
    """{timeframes, profile} of a scan request, in the page's order; 422 INVALID_INPUT naming the field otherwise."""
    try:
        body = loads(raw or b'null')
    except ValueError:
        raise invalid('body', 'The body is not JSON (no NaN or Infinity, no unpaired surrogate).')
    if not isinstance(body, dict):
        raise invalid('body', 'The body is a JSON object {"timeframes": [...], "profile": "strict" | "loose"}.')
    extra = sorted(set(body) - {'timeframes', 'profile'})
    if extra:
        raise invalid(extra[0], f'{extra[0]} is not a field of a pattern scan (timeframes, profile).')
    tfs = body.get('timeframes')
    if (not isinstance(tfs, list) or not 1 <= len(tfs) <= len(TIMEFRAMES) or any(t not in TIMEFRAMES for t in tfs)
            or len(set(tfs)) != len(tfs)):
        raise invalid('timeframes', 'timeframes is a list of 1 to 3 different timeframes of 1D, 4h, 1h '
                                    '(right: ["1D", "4h"]; wrong: ["1D", "1D"] or ["15m"]).')
    if body.get('profile') not in PROFILES:
        raise invalid('profile', 'profile is strict or loose.')
    return {'timeframes': [t for t in TIMEFRAMES if t in tfs], 'profile': body['profile']}


class PatternScan:
    """Pattern Scan of one edge-bff app: off (PATTERN_SCAN_DISABLED) while SCREENER_WORKER_URL is empty."""

    def __init__(self, settings, worker=None):
        self.settings = settings
        self.worker = worker or (ScreenerWorker(settings) if settings.screener_worker_url else None)

    async def aclose(self):
        if self.worker:
            await self.worker.aclose()

    async def ask(self, method, path, owner, body=None):
        """One worker call with the owner tag; its 2xx answer, or its refusal as the contract names it (module docstring).
        The worker answers a scan at once (202 while it runs), and the bars within its frame wait, so one control call
        bounds it, plus the worker's deadline (SCREENER_TIMEOUT_SECONDS) for the bars of a frame being loaded."""
        if not self.worker:
            raise failure('PATTERN_SCAN_DISABLED', 503)
        wait = httpx.Timeout(CONTROL_TIMEOUT, read=self.settings.screener_timeout_seconds + CONTROL_TIMEOUT)
        try:
            answer = await self.worker.call(method, path, body, wait, owner=owner, relay=True)
        except WorkerTimeout as e:
            raise PatternScanError(504, e.error)
        except WorkerNotReady as e:
            raise PatternScanError(503, e.error, {'Retry-After': str(e.retry_after or RETRY_SECONDS)})
        except WorkerUnavailable:
            raise failure('PATTERN_SCAN_UNAVAILABLE', 503)
        if 200 <= answer.status < 300:
            return answer
        found = error_of(answer.data)
        if found and RELAYED.get(found['code']) == answer.status:
            raise PatternScanError(answer.status, found)
        code = found['code'] if found and re.fullmatch(r'[A-Z0-9_]{1,40}', found['code']) else None
        logger.warning(json.dumps({'event': 'pattern_scan_worker_answer_outside_api', 'path': path.split('?')[0],
                                   'status': answer.status, 'code': code}))
        raise failure('PATTERN_SCAN_UNAVAILABLE', 503)

    @staticmethod
    async def relayed(request, answer):
        """The worker's answer at its status: its gzip bytes as they are, with its ETag, to a client that takes gzip
        (every browser); else its JSON bytes (inflated here only for a client that takes no gzip)."""
        headers = {'Vary': 'Accept-Encoding', 'Cache-Control': 'private, no-store'}
        if answer.etag:
            headers['ETag'] = answer.etag
        if answer.gz is not None and accepts_gzip(request):
            return Response(answer.gz, status_code=answer.status, media_type='application/json',
                            headers={**headers, 'Content-Encoding': 'gzip'})
        try:
            raw = answer.raw if answer.raw is not None else await inflated(answer.gz)
        except ValueError:
            raise failure('PATTERN_SCAN_UNAVAILABLE', 503)
        return Response(raw, status_code=answer.status, media_type='application/json', headers=headers)

    def routes(self, app, auth):
        reader, writer = auth.need(VIEW), auth.need(VIEW, write=True)

        @app.exception_handler(PatternScanError)
        async def pattern_scan_error(_, exc):
            return JSONResponse(status_code=exc.status, content={'error': exc.error}, headers=exc.headers)

        @app.post('/api/pattern-scan/v1/scan')
        async def pattern_scan_start(request: Request, p: Principal = Depends(writer)):
            """A scan of the market on the timeframes asked, started or joined at the worker (shared by every caller)."""
            body = scan_body(await request.body())
            return await self.relayed(request, await self.ask('POST', '/v1/patterns', p.owner_key, body))

        @app.get('/api/pattern-scan/v1/scan/{key}')
        async def pattern_scan_read(key: str, request: Request, p: Principal = Depends(reader)):
            """The scan a POST gave its key for: 202 with the share scanned while it runs, 200 with the result."""
            if not KEY.fullmatch(key):
                raise invalid('key', 'key is the hexadecimal key a scan answer gave; post the scan again for a new one.')
            return await self.relayed(request, await self.ask('GET', f'/v1/patterns/{key}', p.owner_key))

        @app.get('/api/pattern-scan/v1/bars')
        async def pattern_scan_bars(request: Request, ticker: str | None = None, tf: str | None = None,
                                    p: Principal = Depends(reader)):
            """One stock's bars of one timeframe for the chart (about one year, or from a pattern's start `from` when it
            is earlier), the newest last."""
            if ticker is None or not TICKER.fullmatch(ticker):
                raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits (right: BBCA; wrong: bbca).')
            if tf not in TIMEFRAMES:
                raise invalid('tf', 'tf is one of 1D, 4h, 1h.')
            start = request.query_params.get('from')
            if start is not None and not BAR_KEY.fullmatch(start):
                raise invalid('from', "from is a pattern's t_start as the rows give it (right: 2026-03-02 or 2026-03-02 09:00; wrong: 02/03/2026).")
            extra = f'&from={quote(start)}' if start is not None else ''
            return await self.relayed(request, await self.ask('GET', f'/v1/pattern-bars?ticker={ticker}&tf={tf}{extra}',
                                                              p.owner_key))
