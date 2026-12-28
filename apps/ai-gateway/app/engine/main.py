"""The ai-trader-engine (EXEC-AI-TRADER stage 3): it carries out the AI traders' decisions on paper, follows the trades, waits for what they asked for and calls them. Private: no public address, and
no order leaves EDGE. One process works at a time (an advisory lock), so a deployment that overlaps the one before it does nothing twice.

   GET  /health              open: how long ago each trader was looked at
   GET  /v1/state            key: everything the page shows (state.py)
   POST /v1/pause            key: {"trader", "paused"}: no call and no new trade; open ones keep their stop and target

Settings (app/config.py engine): AI_ENGINE_DATABASE_URL (ai_trader_engine_login), AI_ENGINE_KEY (edge-bff's), INDICATOR_WORKER_URL, INDICATOR_WORKER_KEY, and per trader AI_TRADER_TASK_<NAME> (the id of its
scheduled task) with AI_TRADER_FIRE_TOKEN_<NAME> (its token): a trader without both is followed and never called."""
import asyncio
import contextlib
import hmac
import json
import time

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route

from .. import config
from ..worker import Unavailable, Worker
from . import state
from .caller import Caller
from .desk import Desk

LOOK_S, LATE_S, LOCK, KEY_HEADER, COINS_S = 10, 180, 'ai_trader.engine', 'x-ai-engine-key', 20
PRICES_LATE_S = 900                                        # a coin without a newly closed 5-minute candle for this long has no price


def log(event, **fields):
    print(json.dumps({'event': event, **fields}, default=str), flush=True)


class Engine:
    def __init__(self, s, worker=None, caller=None, clock=time.time):
        self.s, self.clock = s, clock
        self.pool = AsyncConnectionPool(s.database_url, min_size=0, max_size=4, open=False, timeout=10, max_idle=300,
                                        kwargs={'row_factory': dict_row, 'connect_timeout': 5, 'options': '-c statement_timeout=10000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=90000'})
        self.worker, self.caller = worker or Worker(s.worker_url, s.worker_key, seconds=20), caller or Caller(s.tasks)
        self.desk = Desk(self.pool, self.worker, self.caller, clock, log)
        self.began, self.looked, self.said, self.lock = clock(), {}, {}, None
        self.coins, self.closed, self.asked_at = [], {}, 0      # closed: {coin: when its newest 5-minute candle closed}

    async def alone(self):
        """whether this process holds the engine's lock: on a connection of its own, which lets it go when the process ends"""
        try:
            if self.lock is not None:
                await self.lock.execute('SELECT 1')
                return True
        except psycopg.Error:
            self.lock = None
        c = await psycopg.AsyncConnection.connect(self.s.database_url, autocommit=True, connect_timeout=5)
        if (await (await c.execute('SELECT pg_try_advisory_lock(hashtext(%s))', (LOCK,))).fetchone())[0]:
            self.lock = c
            return True
        await c.close()
        return False

    async def once(self):
        if not await self.alone():
            return
        await self.prices(60)
        for trader in self.s.traders:
            try:
                called = await self.desk.look(trader)
                self.looked[trader], self.said[trader] = self.clock(), None
                if called:
                    log('called', trader=trader, reasons=called)
            except Exception as e:  # noqa: BLE001 - one trader's failure does not stop the others; said once until it changes
                words = f'{type(e).__name__}: {e}'[:300] if isinstance(e, Unavailable) else type(e).__name__
                if self.said.get(trader) != words:
                    self.said[trader] = words
                    log('look_failed', trader=trader, error=words, sqlstate=getattr(e, 'sqlstate', None))

    async def run(self):
        while True:
            try:
                await self.once()
            except Exception as e:  # noqa: BLE001 - the database away: the next look tries again
                log('engine_failed', error=type(e).__name__)
            await asyncio.sleep(LOOK_S)

    async def prices(self, every=COINS_S):
        if self.clock() - self.asked_at > every:
            self.asked_at = self.clock()
            try:
                coins = [c for c in await self.worker.map() if 'price' in c]
                self.coins = [{'ticker': c['ticker'], 'price': c['price'], 'change': c['change']['24h'], 'trend': c.get('trend', [])} for c in coins]
                self.closed.update({c['ticker']: f['closed_at'] for c in coins for f in c['frames'] if f['tf'] == '5m'})
            except Unavailable:
                pass                                        # the ones before stand, with their time
        return self.coins

    def late(self, tickers):
        """the coins of these whose prices stopped coming, or None. By the candles that came, not by whether anything answered: the service away, one coin stuck and a feed that stands still
        look the same. Of no coin in particular (no trade, nothing waited for): when none has a price"""
        now, end = self.clock(), lambda t: self.closed.get(t, self.began)
        if not tickers:
            newest = max(self.closed.values(), default=self.began)
            return {'since': int(newest), 'tickers': []} if now - newest > PRICES_LATE_S else None
        still = sorted(t for t in tickers if now - end(t) > PRICES_LATE_S)
        return {'since': int(min(end(t) for t in still)), 'tickers': still} if still else None


def create_app(settings=None, engine=None, loop=True):
    s = settings or config.load_engine()
    e = engine or Engine(s)

    def known(request):
        return hmac.compare_digest(request.headers.get(KEY_HEADER, '').encode(), s.key.encode())

    async def health(_):
        ages = {t: round(e.clock() - e.looked.get(t, e.began)) for t in s.traders}
        # a process that waits for the lock of the one before it is well: Railway replaces that one only when this one answers
        return JSONResponse({'ok': True, 'working': e.lock is not None, 'seconds_since_a_look': ages, 'prices_late': e.late(()), 'late': [t for t, a in ages.items() if a > LATE_S]})

    async def get_state(request):
        if not known(request):
            return JSONResponse({'error': {'code': 'UNAUTHORIZED'}}, 401)
        async with e.pool.connection() as c:
            coins = await e.prices()
            traders = [x for x in [await state.of(c, t, e.desk, e.late) for t in s.traders] if x]
        return JSONResponse({'now': int(e.clock()), 'coins': coins, 'coins_at': int(max(e.closed.values(), default=0)), 'traders': traders}, headers={'cache-control': 'no-store'})

    async def pause(request):
        if not known(request):
            return JSONResponse({'error': {'code': 'UNAUTHORIZED'}}, 401)
        try:
            b = await request.json()
        except ValueError:
            b = None
        if not isinstance(b, dict) or b.get('trader') not in s.traders or not isinstance(b.get('paused'), bool):
            return JSONResponse({'error': {'code': 'INVALID_INPUT', 'message': 'trader is one of the traders and paused is true or false.'}}, 422)
        async with e.pool.connection() as c:
            await c.execute('UPDATE ai_trader.account SET paused = %s, updated_at = now() WHERE trader = %s', (b['paused'], b['trader']))
        log('paused' if b['paused'] else 'resumed', trader=b['trader'])
        return JSONResponse({'trader': b['trader'], 'paused': b['paused']})

    @contextlib.asynccontextmanager
    async def lifespan(_):
        await e.pool.open()
        task = asyncio.create_task(e.run()) if loop else None
        log('ai_trader_engine_started', traders=list(s.traders), connected=[t for t in s.traders if e.caller.connected(t)])
        yield
        if task:
            task.cancel()
        if e.lock is not None:
            await e.lock.close()
        await e.pool.close()
        await e.worker.close()
        await e.caller.close()

    return Starlette(routes=[Route('/health', health), Route('/v1/state', get_state), Route('/v1/pause', pause, methods=['POST'])], lifespan=lifespan)
