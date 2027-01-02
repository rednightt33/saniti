"""The ai-trader-engine (EXEC-AI-TRADER stage 3): it carries out the AI traders' decisions on paper, follows the trades, waits for what they asked for and calls them. Private: no public address, and
no order leaves EDGE. One process works at a time (an advisory lock), so a deployment that overlaps the one before it does nothing twice.

   GET  /health              open: how long ago each trader was looked at
   GET  /v1/state            key: everything the page shows (state.py)
   GET  /v1/bars             key: ?ticker=&tf=5m|1h: a coin's candles, as the page's chart takes them
   POST /v1/pause            key: {"trader", "paused"}: no call and no new trade; open ones keep their stop and target
   POST /v1/limit            key: {"trader", "calls_per_day"}: the most calls in a day (WIB) for its own reasons
   POST /v1/call             key: {"trader", "message"?}: call it now; {.., "at", "days"?}: at that moment (UTC seconds), and again on those days of the week (1 Monday to 7 Sunday, WIB) at that time
   GET  /v1/replay           key: ?trader=&name=&version=: the statistics of a strategy as EDGE counts them, beside those of its AI (replay.py)
   GET  /v1/entry            key: ?trader=&trade=: what the very way a trade went in made before, on its coin and on all of them, and how its AI weighed it (replay.py entered); lessons: what its AI wrote of it once it had ended (state.py)
   GET  /v1/talk             key: ?trader=&talk=: its talks with the owner and what was said in one (talk.py)
  POST /v1/say              key: {"trader", "message", "talk"?, "about"?: {"kind": s, e or t, "id"}}: the owner's words in a talk, without its number in a new one, with the strategy, test or trade they have open; the session at work is given them, else one is opened
  POST /v1/uncall           key: {"trader", "id"}: take such a call back

Settings (app/config.py engine): AI_ENGINE_DATABASE_URL (ai_trader_engine_login), AI_ENGINE_KEY (edge-bff's), INDICATOR_WORKER_URL, INDICATOR_WORKER_KEY, AI_TRADERS (the slots) and per slot AI_TRADER_TASK_<NAME> (the id
of its scheduled task) with AI_TRADER_FIRE_TOKEN_<NAME> (its token). A slot without both is empty; one that lost them later is followed and never called."""
import asyncio
import contextlib
import hmac
import json
import math
import time
from datetime import datetime, timezone

import psycopg
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route

from .. import cases, config
from ..alarms import for_worker
from ..checks import MOST_SAID
from ..pool import pool
from ..reading import seconds_of
from ..replayed import LEAST_SAID
from ..worker import Unavailable, Worker
from . import desk, state, talk
from .caller import Caller
from .desk import SHIFT_TF, WIB, Desk, next_due
from .replay import Replay, entered, shown as replay_shown

LOOK_S, LATE_S, LOCK, KEY_HEADER, COINS_S = 10, 180, 'ai_trader.engine', 'x-ai-engine-key', 20
MOST_PLANNED, MOST_MESSAGE, YEAR_S = 20, 1000, 366 * 86400
SOON_S = .3                                                # the look that opens a session for the owner's words comes once they are written
BARS = {'5m': (300, 8064), '1h': (3600, 2160)}             # what the page's charts take: 28 days for a trade, 90 for BTC beside the accounts
PRICES_LATE_S = 900                                        # a coin nothing came of for this long has no price: neither a candle nor the 5 minutes of its contract, which come whether or not anybody trades it


# "I am the only copy" is held for as long as the service lives. It has a class of its own, `only_copy`: a plain advisory lock on this database says "a job is working", and Postgres's memory
# is not given back while one is held (ERRORS M1592; scripts/restart_postgres.py, public.evict_file_cache). The plain lock is asked for within the statement alone: a copy of the version before,
# which holds it for life, is waited for.
ALONE_SQL = "SELECT CASE WHEN pg_try_advisory_xact_lock(hashtext(%s)) THEN pg_try_advisory_lock(hashtext('only_copy'), hashtext(%s)) ELSE false END"


def log(event, **fields):
    print(json.dumps({'event': event, **fields}, default=str), flush=True)


class Engine:
    def __init__(self, s, worker=None, caller=None, clock=time.time):
        self.s, self.clock = s, clock
        self.pool = pool(s.database_url, '-c statement_timeout=10000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=90000')
        self.worker, self.caller = worker or Worker(s.worker_url, s.worker_key, seconds=20), caller or Caller(s.tasks)
        self.desk = Desk(self.pool, self.worker, self.caller, clock, log)
        self.desk.sub_agents = s.sub_agents
        self.replay = Replay(self.desk)
        self.began, self.looked, self.said, self.lock, self.soon = clock(), {}, {}, None, asyncio.Event()
        self.coins, self.heard, self.asked_at = [], {}, 0       # heard: {coin: the end of the newest 5 minutes anything of it came for}

    async def alone(self):
        """whether this process holds the engine's lock: on a connection of its own, which lets it go when the process ends"""
        try:
            if self.lock is not None:
                await self.lock.execute('SELECT 1')
                return True
        except psycopg.Error:
            self.lock = None
        c = await psycopg.AsyncConnection.connect(self.s.database_url, autocommit=True, connect_timeout=5)
        if (await (await c.execute(ALONE_SQL, (LOCK, LOCK))).fetchone())[0]:
            self.lock = c
            return True
        await c.close()
        return False

    async def once(self):
        if not await self.alone():
            return
        await self.prices(60)
        mine = await self.alarms()
        await self.shifted()
        for trader in self.s.traders:
            try:
                called = await self.desk.look(trader, mine.get(trader, ()))
                self.looked[trader], self.said[trader] = self.clock(), None
                if called:
                    log('called', trader=trader, reasons=called)
            except Exception as e:  # noqa: BLE001 - one trader's failure does not stop the others; said once until it changes
                words = f'{type(e).__name__}: {e}'[:300] if isinstance(e, Unavailable) else type(e).__name__
                if self.said.get(trader) != words:
                    self.said[trader] = words
                    log('look_failed', trader=trader, error=words, sqlstate=getattr(e, 'sqlstate', None))
        await self.desk.study.once()
        await self.desk.study.signals()

    async def alarms(self):
        """{trader: its alarms in force} of those that can be called, all asked about in one question. Without an answer none rings now, and everything else goes on"""
        mine = {t: a for t in self.s.traders if self.caller.connected(t) and (a := await self.desk.alarms(t))}
        asked, words = [for_worker(a, a['after']) for v in mine.values() for a in v], None
        try:
            self.desk.checked = await self.worker.check(asked) if asked else {}
            words = '; '.join(f'{n}: {k["error"]}' for n, k in self.desk.checked.items() if k.get('error'))[:300] or None
        except (Unavailable, LookupError, TypeError, ValueError) as e:
            self.desk.checked, words = {}, str(e)[:300] or type(e).__name__
        if self.said.get('alarms') != words:
            self.said['alarms'] = words
            log('alarms_not_read' if words else 'alarms_read', why=words)
        return mine

    async def shifted(self):
        """what became very unusual at the newest close of the coins that are held, asked once a close: the one before stands until its contract is there. Nothing while it is off (desk.py SHIFT_ON)"""
        if not desk.SHIFT_ON:
            return
        try:
            async with self.pool.connection() as c:
                held = [r['ticker'] for r in await (await c.execute("SELECT DISTINCT ticker::text AS ticker FROM ai_trader.trade WHERE status = 'open'")).fetchall()]
            self.desk.shifted, step = {t: x for t, x in self.desk.shifted.items() if t in held}, seconds_of(SHIFT_TF)
            due = [t for t in held if t not in self.desk.shifted or self.clock() >= self.desk.shifted[t]['at'] + step]
            self.desk.shifted.update({x['ticker']: x for x in (await self.worker.became(due, SHIFT_TF) if due else []) if not x['waits']})
            words = None
        except (Unavailable, psycopg.Error, LookupError, TypeError, ValueError) as e:
            words = type(e).__name__ if isinstance(e, psycopg.Error) else str(e)[:300] or type(e).__name__
        if self.said.get('shifts') != words:
            self.said['shifts'] = words
            log('shifts_not_read' if words else 'shifts_read', why=words)

    async def bars(self, ticker, tf):
        """a coin's candles on the grid of its timeframe, in the form of the Strategy Monitor's chart (edge-bff strategy_monitor/src/types.ts BarsAnswer): skip says how many candles are missing before one"""
        step, n = BARS[tf]
        h = await self.worker.history(ticker, tf, [], n)
        t, last = h['t'], h['close'][-1]
        return {'ticker': ticker, 'decimals': 2 if last >= 1000 else 3 if last >= 1 else min(10, 3 - math.floor(math.log10(last))), 't0': t[0], 'step': step, 'n': len(t),
                'skip': [[i, (t[i] - t[i - 1]) // step - 1] for i in range(1, len(t)) if t[i] - t[i - 1] > step], 'o': h['open'], 'h': h['high'], 'l': h['low'], 'c': h['close']}

    async def run(self):
        while True:
            try:
                await self.once()
            except Exception as e:  # noqa: BLE001 - the database away: the next look tries again
                log('engine_failed', error=type(e).__name__)
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(self.soon.wait(), LOOK_S)
            self.soon.clear()

    async def prices(self, every=COINS_S):
        if self.clock() - self.asked_at > every:
            self.asked_at = self.clock()
            try:
                every_coin = await self.worker.map()
                self.desk.coins, coins = tuple(c['ticker'] for c in every_coin), [c for c in every_coin if 'price' in c]
                self.coins = [{'ticker': c['ticker'], 'price': c['price'], 'change': c['change']['24h'], 'trend': c.get('trend', [])} for c in coins]
                self.desk.newest.update({c['ticker']: f['closed_at'] for c in coins for f in c['frames'] if f['tf'] == '5m'})
                # what comes of its contract stands for a price only while the indicator service says that nobody trades the coin (room.ts heard): a price feed that stood still beside a contract that went on was told to nobody for hours
                # while the stop of an open trade was not followed (audit 2026-12-30)
                for c in coins:
                    comes = next((f['fresh'] for f in c['frames'] if f['tf'] == '5m'), False)
                    self.heard[c['ticker']] = max(self.heard.get(c['ticker'], 0), self.desk.newest.get(c['ticker'], 0), comes and c.get('heard_at') or 0)
            except (Unavailable, LookupError, TypeError, ValueError):
                pass                                        # the ones before stand, with their time
        return self.coins

    def late(self, tickers, held=True):
        """the coins of these whose prices stopped coming, or None. By what came, not by whether anything answered: the service away, one coin stuck and a feed that stands still
        look the same; a coin that nobody trades for a while has no candle and is not late (2026-12-29: 15 messages for one quiet coin in a day). Of no coin in particular (no trade, nothing waited for): when none has a price. `held` false: coins that are only waited for, and one that is not read any more is not missed"""
        now, end = self.clock(), lambda t: self.heard.get(t, self.began)
        if not held and self.coins:
            tickers = {t for t in tickers if any(c['ticker'] == t for c in self.coins)}
        if not tickers:
            newest = max(self.heard.values(), default=self.began)
            return {'since': int(newest), 'tickers': []} if now - newest > PRICES_LATE_S else None
        still = sorted(t for t in tickers if now - end(t) > PRICES_LATE_S)
        return {'since': int(min(end(t) for t in still)), 'tickers': still} if still else None


def told(v):
    """the same without the numbers JSON has no word for: one of them, of one trader, must not cost the page of all"""
    if isinstance(v, float):
        return v if math.isfinite(v) else None
    return {k: told(x) for k, x in v.items()} if isinstance(v, dict) else [told(x) for x in v] if isinstance(v, (list, tuple)) else v


class State(JSONResponse):
    def render(self, content):
        try:
            return super().render(content)
        except ValueError:
            return super().render(told(content))


def create_app(settings=None, engine=None, loop=True):
    s = settings or config.load_engine()
    e = engine or Engine(s)

    def known(request):
        return hmac.compare_digest(request.headers.get(KEY_HEADER, '').encode(), s.key.encode())

    async def health(_):
        ages = {t: round(e.clock() - e.looked.get(t, e.began)) for t in s.traders}
        # a process that waits for the lock of the one before it is well: Railway replaces that one only when this one answers
        return JSONResponse({'ok': True, 'working': e.lock is not None, 'seconds_since_a_look': ages, 'prices_late': e.late(()), 'late': [t for t, a in ages.items() if a > LATE_S]})

    def bad(message, status=422, code='INVALID_INPUT'):
        return JSONResponse({'error': {'code': code, 'message': message}}, status)

    def private(handler):
        async def run(request):
            return await handler(request) if known(request) else JSONResponse({'error': {'code': 'UNAUTHORIZED'}}, 401)
        return run

    def of_a_trader(handler):
        """a change the owner makes to one AI: `handler(connection, trader, body)` in one transaction"""
        async def run(request):
            try:
                b = await request.json()
            except ValueError:
                b = None
            if not isinstance(b, dict) or b.get('trader') not in s.traders:
                return bad('trader is one of the traders.')
            async with e.pool.connection() as c, c.transaction():
                if await e.desk.one(c, 'SELECT 1 AS x FROM ai_trader.account WHERE trader = %s', b['trader']) is None:
                    return bad('Nobody is in this slot yet.', 404, 'EMPTY_SLOT')
                answer = await handler(c, b['trader'], b)
            if isinstance(answer, dict):
                log(request.url.path.rsplit('/', 1)[1], trader=b['trader'], **{k: v for k, v in answer.items() if k != 'trader'})
                return JSONResponse({'trader': b['trader'], **answer})
            return answer
        return private(run)

    async def get_state(request):
        async with e.pool.connection() as c:
            coins, catalog = await e.prices(), await e.desk.names()
            traders = [x for x in [await state.of(c, t, e.desk, e.late, catalog) for t in s.traders] if x]
            themes = await state.known_themes(c)
        return State({'now': int(e.clock()), 'passes': cases.TWO, 'needs': LEAST_SAID, 'coins': coins, 'coins_at': int(max(e.desk.newest.values(), default=0)), 'traders': traders, 'themes': themes, 'slots': len(s.traders)}, headers={'cache-control': 'no-store'})

    async def get_bars(request):
        q = request.query_params
        if q.get('tf') not in BARS or not q.get('ticker'):
            return bad(f'ticker is a coin and tf is one of {", ".join(BARS)}.')
        try:
            return JSONResponse(await e.bars(q['ticker'], q['tf']), headers={'cache-control': 'no-store'})
        except Unavailable as x:
            return bad(str(x), 404, 'NO_CANDLES')

    async def pause(c, trader, b):
        if not isinstance(b.get('paused'), bool):
            return bad('paused is true or false.')
        await c.execute('UPDATE ai_trader.account SET paused = %s, updated_at = now() WHERE trader = %s', (b['paused'], trader))
        return {'paused': b['paused']}

    async def limit(c, trader, b):
        n = b.get('calls_per_day')
        if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= 200:
            return bad('calls_per_day is a whole number from 1 to 200.')
        await c.execute('UPDATE ai_trader.account SET calls_per_day = %s, updated_at = now() WHERE trader = %s', (n, trader))
        return {'calls_per_day': n}

    async def call(c, trader, b):
        now, at, days, message = e.desk.now(), b.get('at'), b.get('days'), b.get('message')
        if message is not None and (not isinstance(message, str) or len(message.strip()) > MOST_MESSAGE):
            return bad(f'message is a text of at most {MOST_MESSAGE} characters.')
        if at is not None and (not isinstance(at, int) or isinstance(at, bool) or not now.timestamp() - 60 <= at <= now.timestamp() + YEAR_S):
            return bad('Choose a moment from now to a year ahead.')
        if days is not None and (at is None or not isinstance(days, list) or not days or not all(isinstance(d, int) and not isinstance(d, bool) and 1 <= d <= 7 for d in days)):
            return bad('days are days of the week, 1 Monday to 7 Sunday, for a call with a time.')
        if not e.caller.connected(trader):
            return bad('This AI has no scheduled task to call.', 409, 'NOT_CONNECTED')
        acc = await e.desk.one(c, 'SELECT * FROM ai_trader.account WHERE trader = %s FOR UPDATE', trader)
        planned = await (await c.execute("SELECT * FROM ai_trader.owner_call WHERE trader = %s AND status = 'active'", (trader,))).fetchall()
        if at is None:
            if acc['paused']:
                return bad('It is paused. Continue it first.', 409, 'PAUSED')
            if any(o['days'] is None and o['due_at'] <= now for o in planned):
                return bad('A call is on its way already.', 409, 'CALLED_ALREADY')
        elif len(planned) >= MOST_PLANNED:
            return bad(f'{MOST_PLANNED} calls are planned, the most allowed. Remove one first.', 409, 'TOO_MANY')
        due = now if at is None else datetime.fromtimestamp(at, timezone.utc)
        days = sorted(set(days)) if days else None
        if days and (due.astimezone(WIB).isoweekday() not in days or due <= now):
            due = next_due(due, days, now)
        o = await e.desk.one(c, 'INSERT INTO ai_trader.owner_call (trader, due_at, days, message) VALUES (%s, %s, %s, %s) RETURNING owner_call_id', trader, due, days, (message or '').strip() or None)
        return {'id': o['owner_call_id'], 'due': int(due.timestamp())}

    async def say(c, trader, b):
        words, at = b.get('message'), b.get('talk')
        if not isinstance(words, str) or not 1 <= len(words.strip()) <= MOST_SAID:
            return bad(f'message is a text of 1 to {MOST_SAID:,} characters.')
        if at is not None and (not isinstance(at, int) or isinstance(at, bool)):
            return bad('talk is the number of a talk, or left out for a new one.')
        if not e.caller.connected(trader):
            return bad('This AI has no scheduled task to call.', 409, 'NOT_CONNECTED')
        if (await e.desk.one(c, 'SELECT paused FROM ai_trader.account WHERE trader = %s', trader))['paused']:
            return bad('It is paused. Continue it first.', 409, 'PAUSED')
        x = b.get('about')
        if x is not None and not (isinstance(x, dict) and x.get('kind') in ('s', 'e', 't') and isinstance(x.get('id'), str) and 1 <= len(x['id']) <= 100):
            return bad('about is {kind: s, e or t, id}, or left out.')
        x = x and await talk.about(c, trader, x)            # gone meanwhile: the words are what counts, they go without it
        got = await talk.begin(c, trader, at, words.strip(), e.desk.now(), x)
        if got is None:
            return bad('There is no such talk.', 404, 'NO_TALK')
        asyncio.get_running_loop().call_later(SOON_S, e.soon.set)
        return {'talk': got[0], 'id': got[1]}

    async def get_talk(request):
        q = request.query_params
        if q.get('trader') not in s.traders or not (q.get('talk') or '0').isdigit() or len(q.get('talk') or '') > 15:
            return bad('trader is one of the traders, talk the number of a talk: 0 for the list alone, left out for the newest.')
        async with e.pool.connection() as c:
            acc = await e.desk.one(c, 'SELECT paused FROM ai_trader.account WHERE trader = %s', q['trader'])
            return JSONResponse(await talk.shown(c, q['trader'], int(q['talk']) if q.get('talk') else None, e.desk, bool(acc and acc['paused'])), headers={'cache-control': 'no-store'})

    async def get_replay(request):
        q = request.query_params
        if q.get('trader') not in s.traders or not q.get('name') or not (q.get('version') or '').isdigit() or len(q['version']) > 6:
            return bad('trader is one of the traders, name and version those of a strategy of it.')
        async with e.pool.connection() as c:
            got = await replay_shown(c, q['trader'], q['name'], int(q['version']))
        return State(got, headers={'cache-control': 'no-store'}) if got else bad('There is no such strategy.', 404, 'NO_STRATEGY')

    async def get_entry(request):
        q = request.query_params
        if q.get('trader') not in s.traders or not (q.get('trade') or '').isdigit() or len(q['trade']) > 15:
            return bad('trader is one of the traders, trade the number of a trade of it.')
        catalog = await e.desk.names()
        async with e.pool.connection() as c:
            got = await entered(c, q['trader'], int(q['trade']), catalog)
            if got:
                got['lessons'] = await state.lessons(c, q['trader'], int(q['trade']))
        return State(got, headers={'cache-control': 'no-store'}) if got else bad('There is no such trade.', 404, 'NO_TRADE')

    async def uncall(c, trader, b):
        n = b.get('id')
        gone = isinstance(n, int) and not isinstance(n, bool) and await e.desk.one(c, "UPDATE ai_trader.owner_call SET status = 'removed' WHERE trader = %s AND owner_call_id = %s AND status = 'active' RETURNING owner_call_id", trader, n)
        return {'id': n} if gone else bad('It is not planned any more.', 404, 'NOT_PLANNED')

    async def theme(c, trader, b):
        name, words, retire = b.get('name'), b.get('words'), b.get('retire', False)
        if not isinstance(name, str) or not 2 <= len(name := ' '.join(name.split())) <= 40:
            return bad('A theme has a name of 2 to 40 characters.')
        if not isinstance(words, str) or not 10 <= len(words := words.strip()) <= 2000:
            return bad('Say in 10 to 2,000 characters what it looks for.')
        if not isinstance(retire, bool):
            return bad('retire is true or false.')
        now = await e.desk.one(c, 'SELECT name, words FROM ai_trader.theme WHERE trader = %s ORDER BY theme_id DESC LIMIT 1', trader)
        if now and (now['name'], now['words']) == (name, words):
            return bad('That is its theme already.', 409, 'SAME_THEME')
        await c.execute('INSERT INTO ai_trader.theme (trader, created_at, name, words, retired) VALUES (%s, %s, %s, %s, %s)', (trader, e.desk.now(), name, words, retire))
        away = (await e.desk.one(c, 'SELECT ai_trader.retire_all(%s, %s) AS n', trader, f'Put away by the owner with the theme "{now["name"] if now else "none"}" when it became "{name}".'))['n'] if retire else 0
        return {'name': name, 'retired': away}

    @contextlib.asynccontextmanager
    async def lifespan(_):
        await e.pool.open()
        tasks = [asyncio.create_task(e.run()), asyncio.create_task(e.replay.run(lambda: e.lock is not None))] if loop else []
        log('ai_trader_engine_started', slots=list(s.traders), connected=[t for t in s.traders if e.caller.connected(t)], **({'not_ready': list(s.unready)} if s.unready else {}))
        yield
        for task in tasks:
            task.cancel()
        if e.lock is not None:
            await e.lock.close()
        await e.pool.close()
        await e.worker.close()
        await e.caller.close()

    return Starlette(routes=[Route('/health', health), Route('/v1/state', private(get_state)), Route('/v1/bars', private(get_bars)), Route('/v1/talk', private(get_talk)), Route('/v1/replay', private(get_replay)), Route('/v1/entry', private(get_entry)),
                             *(Route(f'/v1/{n}', of_a_trader(h), methods=['POST']) for n, h in (('pause', pause), ('limit', limit), ('call', call), ('uncall', uncall), ('theme', theme), ('say', say)))], lifespan=lifespan)
