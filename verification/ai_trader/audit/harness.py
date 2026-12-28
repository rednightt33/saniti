"""The real Desk on a made-up market and a real PostgreSQL (the repository's migrations, the engine's own login). Read only toward the worktree."""
import contextlib
import json
import secrets
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

import httpx
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

sys.dont_write_bytecode = True
ROOT = str(Path(__file__).resolve().parents[3])
sys.path.insert(0, ROOT + '/apps/ai-gateway')
from app.config import EngineSettings          # noqa: E402
from app.engine import main as M               # noqa: E402
from app.engine.caller import Caller           # noqa: E402

ADMIN = os.environ['AI_TRADER_TEST_POSTGRES_URL']                      # a server where databases may be made
T0 = int(datetime(2026, 12, 28, 3, 0, tzinfo=timezone.utc).timestamp())


@contextlib.contextmanager
def database():
    name, engine, pw = f'aud_{secrets.token_hex(4)}', f'en_{secrets.token_hex(4)}', secrets.token_hex(8)
    with psycopg.connect(ADMIN, autocommit=True) as c:
        c.execute(f'CREATE DATABASE {name}')
    owner = ADMIN.rsplit('/', 1)[0] + f'/{name}'
    try:
        with psycopg.connect(owner, autocommit=True) as c:
            for m in ('100_ai_trader_journal', '110_ai_trader_engine', '120_ai_trader_alarms'):
                c.execute(open(f'{ROOT}/database/migrations/20261228_{m}.sql').read())
            c.execute(f"CREATE ROLE {engine} LOGIN PASSWORD '{pw}' IN ROLE ai_trader_engine")
        yield {'owner': owner, 'engine': f'postgresql://{engine}:{pw}@{ADMIN.rsplit("/", 1)[0].rsplit("@", 1)[-1]}/{name}'}
    finally:
        with psycopg.connect(ADMIN, autocommit=True) as c:
            c.execute(f'DROP DATABASE {name} WITH (FORCE)')
            for r in (engine, 'ai_trader_runtime', 'ai_trader_engine'):
                c.execute(f'DROP ROLE IF EXISTS {r}')


class Market:
    def __init__(self, coins):
        """coins: {ticker: first price}"""
        self.now, self.bars, self.rate = T0, {}, {}
        for t, p in coins.items():
            self.bars[t] = [(T0 - 300 * i, p, p, p, p, None) for i in range(3, 0, -1)]

    def clock(self):
        return self.now

    async def history(self, ticker, tf, keys, candles=None):
        b = self.bars[ticker][-candles:] if candles else self.bars[ticker]
        b = [x for x in b if x[0] + (300 if tf == '5m' else 3600) <= self.now]
        return {'t': [x[0] for x in b], **{k: [x[i + 1] for x in b] for i, k in enumerate(('open', 'high', 'low', 'close'))}, 'columns': {'dv_funding.rate': [x[5] for x in b]}}

    async def sheet(self, ticker, tfs):
        b = self.bars.get(ticker) or next(iter(self.bars.values()))
        return {'price': b[-1][4], 'frames': [{'tf': tfs[0], 'fresh': True, 'closed_at': self.now // 300 * 300, 'candle': {'close': b[-1][4]}, 'readings': {}}]}

    async def catalog(self):
        return {'indicators': [], 'timeframes': ['5m', '1h']}

    async def check(self, alarms):
        return {}

    async def map(self):
        return [{'ticker': t, 'price': b[-1][4], 'change': {'24h': 0}, 'trend': [], 'frames': [{'tf': '5m', 'closed_at': b[-1][0] + 300}]} for t, b in self.bars.items()]

    async def close(self):
        pass


class Run:
    def __init__(self, db, coins, trader='claude-1'):
        self.db, self.trader, self.m, self.calls = db, trader, Market(coins), []
        self.s = EngineSettings(db['engine'], 'http://w', 'w' * 32, 'k' * 32, (trader,), {trader: ('trig_0123456789', 't' * 30)})

        def claude(request):
            self.calls.append((self.m.now, json.loads(request.content)['text']))
            return httpx.Response(200, json={'claude_code_session_url': f'https://claude.ai/code/session_{len(self.calls)}'})
        self.e = M.Engine(self.s, worker=self.m, caller=Caller(self.s.tasks, httpx.MockTransport(claude)), clock=self.m.clock)
        self.own = psycopg.connect(db['owner'], autocommit=True, row_factory=dict_row)
        self.own.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason) VALUES (%s, 'idea', 1, 'active', 'rules of twenty letters', 'reason of twenty letters') ON CONFLICT DO NOTHING", (trader,))
        self.strategy = self.rows('SELECT strategy_id FROM ai_trader.strategy WHERE trader = %s', trader)[0]['strategy_id']

    def rows(self, q, *a):
        return self.own.execute(q, a).fetchall()

    async def open(self):
        await self.e.pool.open()

    async def look(self):
        return await self.e.desk.look(self.trader, ())

    async def stop(self):
        await self.e.pool.close()
        self.own.close()

    def decide(self, action, ticker, side=None, stop=None, target=None, risk=1.0, at=None, check=10000):
        price = self.m.bars[ticker][-1][4] if ticker else None
        self.own.execute('INSERT INTO ai_trader.decision (trader, created_at, action, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, reasons, wake, next_check_minutes) VALUES (%s, to_timestamp(%s), %s, %s, %s, %s, %s, to_timestamp(%s), %s, %s, %s, %s, %s, %s)',
                         (self.trader, at or self.m.now, action, None if action == 'wait' else ticker, side, self.strategy if action == 'open' else None, None if action == 'wait' else price, None if action == 'wait' else self.m.now // 300 * 300,
                          stop, target, risk if action == 'open' else None, 'reasons of twenty letters', Jsonb([]), check))

    def bar(self, ticker, at, o, h, l, c, rate=None):
        self.m.bars[ticker].append((at, o, h, l, c, rate))

    def trade(self, i=-1):
        return self.rows('SELECT * FROM ai_trader.trade WHERE trader = %s ORDER BY trade_id', self.trader)[i]
