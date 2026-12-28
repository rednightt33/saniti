"""The ai-gateway (EXEC-AI-TRADER stage 2): the one door of the AI traders. Two ways through it, one key per trader:

   POST /mcp                 the tools (app/tools.py), Model Context Protocol over Streamable HTTP, without sessions: a connector of the trader's Claude account
   GET  /data/history.csv    the past data of an open experiment, for the code the AI runs in its own session: it does not pass through the AI's reading
   GET  /health              open: whether the database answers, nothing else
"""
import contextlib
import json
import logging
import sys
import time
from contextvars import ContextVar

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Mount, Route
from mcp.server.transport_security import TransportSecuritySettings

from . import config
from .checks import Refused
from .door import Door, trader_of_request
from .store import Store
from .tools import build, history_csv
from .worker import Unavailable, Worker

here: ContextVar[str] = ContextVar('here', default='')
MOST_BODY, HEALTH_S = 256 * 1024, 5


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
    store, worker = store or Store(s.database_url), worker or Worker(s.worker_url, s.worker_key)
    server = build(store, worker, s.max_risk_pct, here.get)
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

    async def history(request: Request):
        trader, began, q = trader_of_request.get(), time.monotonic(), request.query_params
        asked, refused, body = {k: q.get(k, '')[:60] for k in ('experiment', 'ticker')}, None, ''
        try:
            if not q.get('experiment', '').isdigit() or len(q['experiment']) > 18:
                raise Refused('Which experiment? Its number is in the address register_experiment gave.')
            e = await store.experiment(trader, int(q['experiment']))
            if e is None:
                raise Refused('You have no such experiment. Register it first.')
            if e['verdict'] is not None:
                raise Refused('This experiment is finished. A new test is a new experiment.')
            if q.get('ticker') not in e['tickers']:
                raise Refused(f'This experiment is about {", ".join(e["tickers"])}.')
            body = ''.join(history_csv(await worker.history(q['ticker'], e['timeframe'], e['indicators'])))
            return Response(body, media_type='text/csv', headers={'cache-control': 'no-store'})
        except (Refused, Unavailable) as e:
            refused = str(e)
            return JSONResponse({'error': {'code': 'REFUSED', 'message': refused}}, 422 if isinstance(e, Refused) else 503)
        except Exception as e:  # noqa: BLE001
            refused = 'internal error'
            log('request_failed', path='/data/history.csv', error=type(e).__name__)
            return JSONResponse({'error': {'code': 'INTERNAL_ERROR'}}, 500)
        finally:
            await store.note_call(trader, 'history.csv', asked, refused is None, refused, round(1000 * (time.monotonic() - began)), len(body))

    @contextlib.asynccontextmanager
    async def lifespan(_):
        await store.pool.open()
        async with server.session_manager.run():
            log('ai_gateway_started', traders=[t for t, _ in s.traders], max_risk_pct=s.max_risk_pct)
            yield
        await store.pool.close()
        await worker.close()

    logging.basicConfig(stream=sys.stdout, level=logging.WARNING)
    app = Starlette(routes=[Route('/health', health), Route('/data/history.csv', history), Mount('/', mcp)], lifespan=lifespan)
    return Door(Here(app), s.traders)
