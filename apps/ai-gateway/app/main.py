"""The ai-gateway (EXEC-AI-TRADER stage 2): the one door of the AI traders, one key per trader:

   POST /mcp                 the tools (app/tools.py), Model Context Protocol over Streamable HTTP, without sessions: a connector of the trader's Claude account
   GET  /data/report.csv     every signal and trade of the AI, what came of it, and every indicator at the entry
   GET  /data/history.csv    the past data of an open experiment, for the code the AI runs in its own session: it does not pass through the AI's reading
   GET, PUT /data/file       what it keeps for its next sessions. These two are reached over addresses signed for a while (links.py): the session's shell holds no key
   GET  /health              open: whether the database answers, nothing else
"""
import asyncio
import contextlib
import gzip
import json
import logging
import sys
import time
from contextvars import ContextVar
from datetime import date
from pathlib import Path

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response, StreamingResponse
from starlette.routing import Mount, Route
from mcp.server.transport_security import TransportSecuritySettings

from . import config
from .checks import Refused
from .door import Door, trader_of_request
from .links import DAYS, Links
from .replayed import begins
from .store import Store
from .tools import FIGURES_PATH, FILE_PATH, MOST_FILE, MOST_FILES, REPORT_PATH, STAT_PATH, WAIT_PATH, WAIT_S, build, report_csv
from .worker import Unavailable, Worker

here: ContextVar[str] = ContextVar('here', default='')
MOST_BODY, HEALTH_S, WAIT_LOOK_S = 256 * 1024, 5, 2


def log(event, **fields):
    print(json.dumps({'event': event, **fields}), flush=True)


class Here:
    """This gateway's address as the caller wrote it: the addresses it hands out are its own (https behind Railway's edge)."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'http':
            host = dict(scope['headers']).get(b'host', b'').decode('latin-1')
            here.set(f'{"http" if host.startswith(("127.0.0.1", "localhost")) else "https"}://{host}')
        await self.app(scope, receive, send)


def create_app(settings=None, store=None, worker=None):
    s = settings or config.load()
    store, worker = store or Store(s.database_url), worker or Worker(s.worker_url, s.worker_key, longest=s.longest)
    links = Links(s.traders)
    server = build(store, worker, s.max_risk_pct, here.get, links)
    # the key is the check (app/door.py), before this is reached: a host or origin of a browser adds nothing to it
    mcp = server.streamable_http_app(stateless_http=True, json_response=True, max_request_body_size=MOST_BODY, transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False))

    asked = {'at': -60.0, 'ok': False}

    async def health(_: Request):
        # open to the internet: the database is asked at most once in 5 seconds, however often this is called
        if time.monotonic() - asked['at'] < HEALTH_S:
            return JSONResponse({'ok': asked['ok']}, 200 if asked['ok'] else 503)
        asked.update(at=time.monotonic(), ok=False)
        try:
            await store.ready()
            asked['ok'] = True
        except Exception as e:  # noqa: BLE001 - the reason is for the log, a stranger is told only that it is not ready
            log('not_ready', error=type(e).__name__)
            return JSONResponse({'ok': False}, 503)
        return JSONResponse({'ok': True})

    def data(name, work):
        """a file for the shell of an AI's session, or from it. `work(trader, request, q)` -> (its answer, how much was read)"""
        async def run(request: Request):
            trader, began, q = trader_of_request.get(), time.monotonic(), request.query_params
            refused, size = None, 0
            try:
                answer, size = await work(trader, request, q)
                return answer
            except (Refused, Unavailable) as e:
                refused = str(e)
                return JSONResponse({'error': {'code': 'REFUSED', 'message': refused}}, 422 if isinstance(e, Refused) else 503)
            except Exception as e:  # noqa: BLE001
                refused = 'internal error'
                log('request_failed', path=f'/data/{name}', error=type(e).__name__)
                return JSONResponse({'error': {'code': 'INTERNAL_ERROR'}}, 500)
            finally:
                if size is not None:                        # None: what goes out in parts is written down when it has gone
                    await store.note_call(trader, name, {k: q[k][:60] for k in ('experiment', 'ticker', 'id', 'name') if k in q}, refused is None, refused, round(1000 * (time.monotonic() - began)), size)
        return run

    def one(q, key, what):
        if not q.get(key, '').isdigit() or len(q[key]) > 18:
            raise Refused(what)
        return int(q[key])

    async def history(trader, request, q):
        e = await store.experiment(trader, one(q, 'experiment', 'Which experiment? Its number is in the address register_experiment gave.'))
        if e is None:
            raise Refused('You have no such experiment. Register it first.')
        if e['verdict'] is not None:
            raise Refused('This experiment is finished. A new test is a new experiment.')
        if q.get('ticker') not in e['tickers']:
            raise Refused(f'This experiment is about {", ".join(e["tickers"])}.')
        days = {k: q[k] for k in DAYS if q.get(k)}
        for k, v in list(days.items()):
            try:
                days[k] = date.fromisoformat(v).isoformat()
            except ValueError:
                raise Refused(f'{k} is a day: &from=2022-01-01, or &from=2022-01-01&to=2023-12-31.') from None
        # fine: the 5-minute candles EDGE's count follows a trade on (edge_stat.py `fine`), from where that count begins to read them: a test that had less of them than the count came out otherwise (ERRORS M2076). Written down by another name: they are not the past a test was made on
        fine = bool(q.get('fine'))
        name, tf, keys = ('fine.csv', '5m', ['atr']) if fine else ('history.csv', e['timeframe'], e['indicators'])
        try:                                                # from when on it is, for EDGE's own count of the same dates; without it the past goes out all the same
            frame = None if fine else (await worker.past([q['ticker']], tf)).get(q['ticker'])
        except Unavailable:
            frame = None
        past, packed = await worker.past_csv(q['ticker'], tf, keys, days.get('from') or ('count' if fine else None), days.get('to')), 'gzip' in request.headers.get('accept-encoding', '')
        began, asked = time.monotonic(), {'experiment': q['experiment'], 'ticker': q['ticker'], **days, **({} if fine else {'begins': begins(frame, days.get('from'))})}

        async def parts():
            size, wrong = 0, 'cut off'
            try:                                            # as it comes, compressed for one that can read it so: years of a coin are megabytes
                async for part in past.aiter_raw() if packed else past.aiter_bytes():
                    size += len(part)
                    yield part
                wrong = None
            finally:
                await past.aclose()
                await store.note_call(trader, name, asked, wrong is None, wrong, round(1000 * (time.monotonic() - began)), size)
        return StreamingResponse(parts(), media_type='text/csv', headers={'cache-control': 'no-store', 'vary': 'accept-encoding', **({'content-encoding': 'gzip'} if packed else {})}), None

    async def report(trader, request, q):
        body, packed = report_csv(await store.report(trader), await worker.catalog()).encode(), 'gzip' in request.headers.get('accept-encoding', '')
        body = await asyncio.to_thread(gzip.compress, body, 6) if packed else body
        return Response(body, media_type='text/csv', headers={'cache-control': 'no-store', 'vary': 'accept-encoding', **({'content-encoding': 'gzip'} if packed else {})}), len(body)

    async def sent(request):
        body = bytearray()
        async for part in request.stream():
            body += part
            if len(body) > MOST_FILE:
                raise Refused(f'It is larger than {MOST_FILE // 1024 // 1024} MB, the most one file may be.')
        if not body:
            raise Refused('The file is empty.')
        return body

    async def figures(trader, request, q):
        """the end of an experiment, as the session's code wrote it down"""
        if 'sig' not in q:
            raise Refused('register_experiment gives the address to send the figures of a test to, and finish_experiment without results.')
        body = await sent(request)
        said = await server.by_figures(trader, int(q['call']), int(q['experiment']), bytes(body))
        return Response(said + '\n', media_type='text/plain', headers={'cache-control': 'no-store'}), len(body)

    stat = (Path(__file__).parent / 'edge_stat.py').read_bytes()

    async def calculator(trader, request, q):
        """what EDGE judges a rule with, for the tests of an AI: the very file this service counts with"""
        return Response(stat, media_type='text/x-python', headers={'cache-control': 'no-store'}), len(stat)

    async def file(trader, request, q):
        if 'sig' not in q:                                  # its name and what it is were checked when the address was made
            raise Refused('keep_file gives the address to send a file to, read_journal the one to fetch it from.')
        if request.method != 'PUT':
            f = await store.file(trader, one(q, 'id', 'Which file? read_journal lists yours.'))
            if f is None:
                raise Refused('It is not kept any more: the oldest files make room.')
            return Response(f['body'], media_type='application/octet-stream', headers={'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-disposition': f'attachment; filename="{f["name"]}"'}), len(f['body'])
        body = await sent(request)
        if await store.files_of_call(trader) >= MOST_FILES:
            raise Refused(f'You kept {MOST_FILES} files since you were called, the most allowed.')
        await store.add_file(trader, q['name'], q['about'], bytes(body))
        return JSONResponse({'kept': q['name'], 'bytes': len(body)}), len(body)

    async def wait(trader, request, q):
        """held until something comes for the session that asks, or WAIT_S have passed: then it asks again"""
        run, until = one(q, 'call', 'Which call? The address answer_owner gave holds it.'), time.monotonic() + WAIT_S
        words = await server.waited(trader, run, True)
        while words is None and time.monotonic() < until and not await request.is_disconnected():
            await asyncio.sleep(WAIT_LOOK_S)
            words = await server.waited(trader, run, False)
        return Response((words or '') + '\n' * bool(words), media_type='text/plain', headers={'cache-control': 'no-store'}), None

    @contextlib.asynccontextmanager
    async def lifespan(_):
        await store.pool.open()
        async with server.session_manager.run():
            log('ai_gateway_started', traders=[t for t, _ in s.traders], max_risk_pct=s.max_risk_pct)
            yield
        await store.pool.close()
        await worker.close()

    logging.basicConfig(stream=sys.stdout, level=logging.WARNING)
    app = Starlette(routes=[Route('/health', health), Route('/data/history.csv', data('history.csv', history)), Route(REPORT_PATH, data('report.csv', report)), Route(WAIT_PATH, data('wait', wait)), Route(FILE_PATH, data('file', file), methods=['GET', 'PUT']), Route(FIGURES_PATH, data('figures.json', figures), methods=['PUT']), Route(STAT_PATH, data('edge_stat.py', calculator)), Mount('/', mcp)], lifespan=lifespan)
    return Door(Here(app), s.traders, links=links)
