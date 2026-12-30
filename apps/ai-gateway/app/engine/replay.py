"""Counts what the entry rule of every strategy would have made on every candle EDGE has (asset-indicator-worker POST /v1/replay): when its AI saves it, and all of them once a day. It runs beside the engine's looks, in a task of
its own with a connection of its own for each short step: nothing that opens, follows or closes a trade waits for it or reads it, and what fails here is written down and tried again (the user 2026-12-30: "tidak boleh menghalangi
trade")."""
import asyncio
from datetime import datetime, timedelta, timezone

from psycopg.types.json import Jsonb

from ..checks import FEE_PCT, LEAST_REWARD
from ..replayed import beside, dates, figures
from ..worker import Unavailable

LOOK_S, DAILY, AGAIN = 60, timedelta(hours=2), timedelta(hours=1)          # new ones are looked for this often; all are counted again after this hour of the day (UTC), when yesterday's candles are published; one that cannot be counted, this much later
MOST_RULES = 20                                             # in one question: an AI that asks for a past meanwhile waits for one question, not for all
# the version in use of every strategy that has an entry rule, and those an open trade went in by
DUE = '''SELECT s.strategy_id, s.trader, s.name, s.version, s.entry, least(s.hold_hours, a.hold_hours) AS hours, r.strategy_id IS NULL AS new, q.test, q.rule
    FROM ai_trader.strategy s JOIN ai_trader.account a USING (trader) LEFT JOIN ai_trader.replay r USING (strategy_id)
    LEFT JOIN LATERAL (SELECT e.id AS test, e.rule FROM unnest(s.experiments, s.experiment_rules) AS e(id, rule) WHERE e.rule <> '' AND EXISTS (SELECT 1 FROM ai_trader.experiment_coin x WHERE x.experiment_id = e.id AND x.rule = e.rule) ORDER BY e.id DESC LIMIT 1) q ON true
    WHERE s.entry IS NOT NULL AND (s.status = 'active' AND NOT EXISTS (SELECT 1 FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name AND n.version > s.version)
        OR EXISTS (SELECT 1 FROM ai_trader.trade t WHERE t.strategy_id = s.strategy_id AND t.status IN ('entering', 'open')))
    AND (r.strategy_id IS NULL OR r.tried_at < %(day)s OR r.wrong IS NOT NULL AND r.tried_at < %(again)s) ORDER BY r.strategy_id IS NULL DESC, s.strategy_id DESC'''
HANDED = "SELECT asked, created_at FROM ai_trader.call WHERE trader = %s AND name = 'history.csv' AND ok AND asked ->> 'experiment' = %s"
KEEP = '''INSERT INTO ai_trader.replay (strategy_id, tried_at, counted_at, figures, wrong) VALUES (%(id)s, %(now)s, CASE WHEN %(figures)s::jsonb IS NULL THEN NULL ELSE %(now)s::timestamptz END, %(figures)s, %(wrong)s)
    ON CONFLICT (strategy_id) DO UPDATE SET tried_at = excluded.tried_at, wrong = excluded.wrong, counted_at = coalesce(excluded.counted_at, replay.counted_at), figures = coalesce(excluded.figures, replay.figures)'''
OWN = '''SELECT x.ticker::text AS ticker, x.trades, x.win_rate_pct, x.average_net_pct FROM ai_trader.experiment_coin x WHERE x.experiment_id = %s AND x.rule = %s'''


def due_since(now):
    """the last moment from which every count is a new day's"""
    day = now.replace(hour=0, minute=0, second=0, microsecond=0) + DAILY
    return day if day <= now else day - timedelta(days=1)


class Replay:
    def __init__(self, desk, worker=None):
        self.desk, self.worker = desk, worker or desk.worker

    async def rows(self, statement, args):
        async with self.desk.pool.connection() as c:
            return await (await c.execute(statement, args)).fetchall()

    async def once(self):
        """counts those that are due: the ones never counted first and by themselves, so that a new one does not wait for the day's round -> how many"""
        now = self.desk.now()
        due = await self.rows(DUE, {'day': due_since(now), 'again': now - AGAIN})
        due = [s for s in due if s['new']] or due
        if not due:
            return 0
        every = list(self.desk.coins)
        asks = {}
        for s in due:
            s['left'] = set(s['entry'].get('coins') or every)
            s['told'] = {}
            for t in s['left']:
                asks.setdefault((t, s['entry']['timeframe']), []).append(s)
        done, later = 0, set()                              # later: asked while the service starts or is away. Nothing is wrong with them: they are due at the next look
        for (ticker, tf), those in sorted(asks.items()):
            for i in range(0, len(those), MOST_RULES):
                part = those[i:i + MOST_RULES]
                try:
                    said = {r['id']: r for r in await self.worker.replay(ticker, tf, [{'id': str(s['strategy_id']), 'entry': s['entry'], 'hours': s['hours']} for s in part], FEE_PCT, LEAST_REWARD)}
                except Unavailable as e:
                    said, why = {}, str(e)
                    later |= {s['strategy_id'] for s in part} if e.soon else set()
                for s in part:
                    s['told'][ticker] = said.get(str(s['strategy_id'])) or {'error': why if not said else 'no answer'}
                    s['left'].discard(ticker)
                    if not s['left'] and s['strategy_id'] not in later:
                        await self.finish(s)
                        done += 1
        return done

    async def finish(self, s):
        wrong = '; '.join(f'{t.split(":")[1]}: {x["error"]}' for t, x in s['told'].items() if 'error' in x)[:1000] or None
        if all('error' in x for x in s['told'].values()):
            return await self.keep(s, None, wrong)
        given = {}
        if s['test']:
            handed = await self.rows(HANDED, (s['trader'], str(s['test'])))
            frames = await self.worker.past(list(s['told']), s['entry']['timeframe']) if handed else {}
            tested = {r['ticker'] for r in await self.rows(OWN, (s['test'], s['rule']))}
            given = {t: d for t, d in dates(handed, frames).items() if t in tested}
        await self.keep(s, figures(s['told'], [s['test'], s['rule']] if s['test'] else None, given), wrong)

    async def keep(self, s, counted, wrong):
        async with self.desk.pool.connection() as c:
            await c.execute(KEEP, {'id': s['strategy_id'], 'now': self.desk.now(), 'figures': counted and Jsonb(counted), 'wrong': wrong})
        if wrong:
            self.desk.log('not_counted', trader=s['trader'], strategy=f'{s["name"]} v{s["version"]}', whole=counted is None, error=wrong[:200])

    async def run(self, working):
        """`working`: whether this process is the one at work (the engine's lock)"""
        while True:
            try:
                if working() and (n := await self.once()):
                    self.desk.log('counted', strategies=n)
            except Exception as e:  # noqa: BLE001 - it is tried again; no trade waits for it
                self.desk.log('replay_failed', error=f'{type(e).__name__}: {e}'[:200])
            await asyncio.sleep(LOOK_S)


async def shown(c, trader, name, version):
    """what the page shows of one version of a strategy: EDGE's figures with its AI's own beside them. None: there is no such version"""
    s = await (await c.execute('''SELECT s.entry, r.* FROM ai_trader.strategy s LEFT JOIN ai_trader.replay r USING (strategy_id) WHERE s.trader = %s AND s.name = %s AND s.version = %s''', (trader, name, version))).fetchone()
    if s is None:
        return None
    out = {'timeframe': (s['entry'] or {}).get('timeframe'), 'counted_at': s['counted_at'] and int(s['counted_at'].timestamp()), 'wrong': s['wrong'], 'figures': None}
    if s['figures']:
        test, coins = s['figures']['test'], s['figures']['coins']
        own = [r for r in await (await c.execute(OWN, tuple(test))).fetchall() if r['ticker'] in coins] if test else []
        out['figures'] = beside(s['figures'], own)
    return out
