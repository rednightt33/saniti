"""Counts what the entry rule of every strategy would have made on every candle EDGE has (asset-indicator-worker POST /v1/replay): when its AI saves it, and all of them once a day. It runs beside the engine's looks, in a task of
its own with a connection of its own for each short step: nothing that opens, follows or closes a trade waits for it, and what fails here is written down and tried again (the user 2026-12-30: "tidak boleh menghalangi
trade"). Which launched coins are held back by the newest counts it lays on the desk, where the entries read it: a table that is locked or away leaves there what stood there."""
import asyncio
from datetime import datetime, timedelta, timezone

from psycopg.types.json import Jsonb

from ..checks import FEE_PCT, LEAST_REWARD
from ..alarms import HELD_BACK, same_test
from ..replayed import GRID, beside, dates, figures, met_on, shorter, usual
from .. import alarms
from ..worker import Unavailable

LOOK_S, SOON_S, DAILY, AGAIN = 60, 3, timedelta(hours=2), timedelta(hours=1)          # new ones are looked for this often; all are counted again after this hour of the day (UTC), when yesterday's candles are published; one that cannot be counted, this much later
MOST_RULES = 20                                             # in one question: an AI that asks for a past meanwhile waits for one question, not for all
# the version in use of every strategy that has an entry rule, of an AI that does not rest, and those an open trade went in by
DUE = '''SELECT s.strategy_id, s.trader, s.name, s.version, s.entry, s.created_at, least(s.hold_hours, a.hold_hours) AS hours, r.strategy_id IS NULL AS new, q.test, q.rule, r.counted_at,
    (SELECT jsonb_object_agg(k.key, k.value -> 'since') FROM jsonb_each(r.figures -> 'coins') k WHERE k.value ->> 'since' IS NOT NULL) AS began
    FROM ai_trader.strategy s JOIN ai_trader.account a USING (trader) LEFT JOIN ai_trader.replay r USING (strategy_id)
    LEFT JOIN LATERAL (SELECT e.id AS test, e.rule FROM unnest(s.experiments, s.experiment_rules) AS e(id, rule) WHERE e.rule <> '' AND EXISTS (SELECT 1 FROM ai_trader.experiment_coin x WHERE x.experiment_id = e.id AND x.rule = e.rule) ORDER BY e.id DESC LIMIT 1) q ON true
    WHERE s.entry IS NOT NULL AND (s.status = 'active' AND NOT a.paused AND NOT EXISTS (SELECT 1 FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name AND n.version > s.version)
        OR EXISTS (SELECT 1 FROM ai_trader.trade t WHERE t.strategy_id = s.strategy_id AND t.status IN ('entering', 'open')))
    AND (r.strategy_id IS NULL OR r.tried_at < %(day)s OR r.figures IS NOT NULL AND NOT r.figures ?& ARRAY['fine', 'grid', 'picked', 'sums', 'short'] OR r.wrong IS NOT NULL AND r.tried_at < %(again)s) ORDER BY r.strategy_id IS NULL DESC, s.strategy_id DESC'''
# the tests its first version with any stood on: which dates a rule had seen when it was picked
FIRST = '''SELECT v.entry, x.experiment_id, x.created_at, x.tickers::text[] AS tickers FROM ai_trader.strategy v CROSS JOIN LATERAL unnest(v.experiments) AS e(id) JOIN ai_trader.experiment x ON x.experiment_id = e.id
    WHERE v.trader = %(t)s AND v.name = %(n)s AND v.version = (SELECT min(version) FROM ai_trader.strategy w WHERE w.trader = %(t)s AND w.name = %(n)s AND w.experiments <> '{}') ORDER BY x.experiment_id'''
OLDER_SINCE = datetime(2026, 12, 30, 5, tzinfo=timezone.utc)                # from here on a test could ask for older data than the usual past (EXEC-AI-TRADER, "Data masa lalu")
# asked for by the AI whose test it is: a strategy may have come from another, with the tests it stands on (the user 2026-12-31: those of claude-4 went to claude-7)
HANDED = "SELECT asked, created_at FROM ai_trader.call WHERE trader = (SELECT trader FROM ai_trader.experiment WHERE experiment_id = %(e)s) AND name = 'history.csv' AND ok AND asked ->> 'experiment' = %(e)s::bigint::text"
KEEP = '''INSERT INTO ai_trader.replay (strategy_id, tried_at, counted_at, figures, wrong) VALUES (%(id)s, %(now)s, CASE WHEN %(figures)s::jsonb IS NULL THEN NULL ELSE %(now)s::timestamptz END, %(figures)s, %(wrong)s)
    ON CONFLICT (strategy_id) DO UPDATE SET tried_at = excluded.tried_at, wrong = excluded.wrong, counted_at = coalesce(excluded.counted_at, replay.counted_at), figures = coalesce(excluded.figures, replay.figures)'''
# a count that read less of the past than the one before it (replayed.shorter): that one stands, and says so. It is not tried again within the day: what is published comes once a day
STANDS = "UPDATE ai_trader.replay SET tried_at = %(now)s, wrong = %(wrong)s, figures = figures || jsonb_build_object('less', %(less)s::text) WHERE strategy_id = %(id)s"
OWN = '''SELECT x.ticker::text AS ticker, x.trades, x.win_rate_pct, x.average_net_pct FROM ai_trader.experiment_coin x WHERE x.experiment_id = %s AND x.rule = %s'''


# a point nobody has counted, one that could not be counted an hour ago, and at the day's round those of a trade that is open: what came since it was picked is then told
POINT = '''SELECT p.point_id, p.ticker::text AS ticker, p.entry, p.hold_hours, p.created_at FROM ai_trader.point p WHERE p.tried_at IS NULL OR p.figures IS NULL AND p.tried_at < %(again)s AND p.created_at > now() - interval '1 day'
    OR p.tried_at < %(day)s AND EXISTS (SELECT 1 FROM ai_trader.trade t JOIN ai_trader.decision d USING (decision_id) WHERE d.point_id = p.point_id AND t.status IN ('entering', 'open')) ORDER BY p.tried_at IS NULL DESC, p.point_id LIMIT 1'''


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

    async def held_back(self):
        """after every count, and every minute"""
        rows = await self.rows(HELD_BACK, {'t': None})
        self.desk.held_back, self.desk.held_rules = {r['strategy_id']: r['short'] for r in rows}, {(r['trader'], r['name']): r for r in rows}

    async def points(self):
        """counts the points an AI asked for and waits for, its own coin first, and once a day those an open trade went in by -> how many"""
        done, day = 0, due_since(self.desk.now())
        while row := next(iter(await self.rows(POINT, {'day': day, 'again': self.desk.now() - AGAIN})), None):
            told, away = {}, False
            for t in sorted(self.desk.coins, key=lambda t: t != row['ticker']):
                try:
                    [got] = await self.worker.replay(t, row['entry']['timeframe'], [{'id': 'point', 'entry': {**row['entry'], 'one_at_a_time': 'coin'}, 'hours': row['hold_hours']}], FEE_PCT, LEAST_REWARD, GRID)
                    told[t] = got
                except Unavailable as e:
                    told[t], away = {'error': str(e)}, away or e.soon
            wrong = '; '.join(f'{t.split(":")[1]}: {x["error"]}' for t, x in told.items() if 'error' in x)[:1000] or None
            if not told or away and all('error' in x for x in told.values()):
                return done                                 # the service starts or is away: it is asked again at the next look
            counted = None if all('error' in x for x in told.values()) else figures(told, None, {}, None, row['created_at'].timestamp())
            async with self.desk.pool.connection() as c:
                await c.execute('UPDATE ai_trader.point SET tried_at = %(now)s, wrong = %(wrong)s, counted_at = CASE WHEN %(f)s::jsonb IS NULL THEN counted_at ELSE %(now)s END, figures = coalesce(%(f)s, figures) WHERE point_id = %(id)s',
                                {'now': self.desk.now(), 'wrong': wrong, 'f': counted and Jsonb(counted), 'id': row['point_id']})
            done += 1
        return done

    async def once(self):
        """counts those that are due: the ones never counted first and by themselves, so that a new one does not wait for the day's round -> how many"""
        await self.points()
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
            await self.points()                             # an AI waits for these: they go before the day's round
            for i in range(0, len(those), MOST_RULES):
                part = those[i:i + MOST_RULES]
                try:
                    said = {r['id']: r for r in await self.worker.replay(ticker, tf, [{'id': str(s['strategy_id']), 'entry': s['entry'], 'hours': s['hours']} for s in part], FEE_PCT, LEAST_REWARD, GRID)}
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
        if less := shorter(s['told'], s['began'], s['counted_at'], self.desk.now()):
            return await self.keep(s, None, wrong, less)
        given = {}
        if s['test']:
            handed = await self.rows(HANDED, {'e': s['test']})
            frames = await self.worker.past(list(s['told']), s['entry']['timeframe']) if handed else {}
            tested = {r['ticker'] for r in await self.rows(OWN, (s['test'], s['rule']))}
            given = {t: d for t, d in dates(handed, frames).items() if t in tested}
        await self.keep(s, figures(s['told'], [s['test'], s['rule']] if s['test'] else None, given, await self.first(s), s['created_at'].timestamp(), self.desk.held_back.get(s['strategy_id'])), wrong)

    async def first(self, s):
        """{tests, changed: whether its rule is another since, given: {coin: (from, to)}} of the first test of a strategy; None: it has none. given is empty where nobody wrote down what it read"""
        tests = await self.rows(FIRST, {'t': s['trader'], 'n': s['name']})
        if not tests:
            return None
        frames, given = await self.worker.past(list(s['told']), s['entry']['timeframe']), {}
        for x in tests:
            handed = await self.rows(HANDED, {'e': x['experiment_id']})
            seen = dates(handed, frames) if handed else usual([t for t in x['tickers'] if t in s['told']], frames, x['created_at'].timestamp()) if x['created_at'] < OLDER_SINCE else {}
            for t, (a, z) in seen.items():
                was = given.get(t, (a, z))
                given[t] = min(was[0], a), max(was[1], z)
        return {'tests': [x['experiment_id'] for x in tests], 'changed': not same_test(tests[0]['entry'], s['entry']), 'given': {t: d for t, d in given.items() if t in s['told']}}

    async def keep(self, s, counted, wrong, less=None):
        async with self.desk.pool.connection() as c:
            await c.execute(STANDS if less else KEEP, {'id': s['strategy_id'], 'now': self.desk.now(), 'figures': counted and Jsonb(counted), 'wrong': wrong, 'less': less})
        await self.held_back()
        if less:
            self.desk.log('count_not_used', trader=s['trader'], strategy=f'{s["name"]} v{s["version"]}', read_less=less[:200])
        if wrong:
            self.desk.log('not_counted', trader=s['trader'], strategy=f'{s["name"]} v{s["version"]}', whole=counted is None, error=wrong[:200])

    async def run(self, working):
        """`working`: whether this process is the one at work (the engine's lock)"""
        while True:
            try:
                await self.held_back()                      # at the start, before the first entry, and what an AI launched or saved anew since
                if working() and (n := await self.once()):
                    self.desk.log('counted', strategies=n)
            except Exception as e:  # noqa: BLE001 - it is tried again; no trade waits for it
                self.desk.log('replay_failed', error=f'{type(e).__name__}: {e}'[:200])
            waited = 0
            while waited < LOOK_S:                          # an AI waits for a point: it is looked for much more often
                await asyncio.sleep(min(SOON_S, LOOK_S))
                waited += SOON_S
                try:
                    if working() and (n := await self.points()):
                        self.desk.log('points_counted', points=n)
                except Exception as e:  # noqa: BLE001 - as above
                    self.desk.log('replay_failed', error=f'{type(e).__name__}: {e}'[:200])


# the signals EDGE passed because their strategy is not launched there, the newest first, each followed to its end
ASIDE = '''SELECT ticker::text AS ticker, extract(epoch FROM at)::bigint AS at, ended_by, round(result_r::numeric, 2)::float8 AS r, extract(epoch FROM ended_at)::bigint AS over FROM ai_trader.signal WHERE {where} AND why_not = 'not_launched' ORDER BY signal_id DESC'''


async def shown(c, trader, name, version):
    """what the page shows of one version of a strategy: EDGE's figures with its AI's own beside them. None: there is no such version"""
    s = await (await c.execute('''SELECT s.strategy_id AS id, s.status, s.entry, s.launched, s.launched_on::text[] AS launched_on, r.* FROM ai_trader.strategy s LEFT JOIN ai_trader.replay r USING (strategy_id) WHERE s.trader = %s AND s.name = %s AND s.version = %s''', (trader, name, version))).fetchone()
    if s is None:
        return None
    out = {'timeframe': (s['entry'] or {}).get('timeframe'), 'counted_at': s['counted_at'] and int(s['counted_at'].timestamp()), 'wrong': s['wrong'], 'figures': None}
    if s['figures']:
        test, coins = s['figures']['test'], s['figures']['coins']
        own = [r for r in await (await c.execute(OWN, tuple(test))).fetchall() if r['ticker'] in coins] if test else []
        out['figures'] = beside(s['figures'], own)
    if s['launched']:                                       # its signals on the coins it is not launched on, or was held back on: followed to their end, and no position was opened (the user 2026-12-31: "tampilkan juga sinyal koin yang tidak lolos di tab Strategies")
        aside = await (await c.execute(ASIDE.format(where='strategy_id = %s'), (s['id'],))).fetchall()
        if aside or s['launched_on'] is not None:
            out['aside'] = aside
    elif s['entry'] and s['status'] == 'active':            # what it would have made, as state.two_counts counts it: of every version with this rule, on the coins that meet the figures by themselves, or on all where none does
        same = [v['strategy_id'] for v in await (await c.execute('SELECT strategy_id, entry FROM ai_trader.strategy WHERE trader = %s AND name = %s AND entry IS NOT NULL', (trader, name))).fetchall() if same_test(v['entry'], s['entry'])]
        out['aside'] = await (await c.execute(ASIDE.format(where='strategy_id = ANY(%s) AND (%s::text[] IS NULL OR ticker::text = ANY(%s))'), (same, *[met_on(s['figures'], s['entry'].get('coins')) or None] * 2))).fetchall()
    return out


async def entered(c, trader, trade_id, catalog):
    """what the page shows under a position: what the very way it went in made before, on its coin and on all of them, and how its AI weighed it. None: there is no such trade. how: 'point', one its AI had counted; 'rule', the entry rule EDGE went in by;
    None: an entry from before every one was counted (2026-12-31), of which nothing is known here"""
    t = await (await c.execute('''SELECT t.ticker::text AS ticker, d.by_edge, d.weighed, p.entry AS point, p.hold_hours AS point_hours, p.figures AS counted, p.wrong AS lost, s.entry AS rule, s.hold_hours, s.weighed AS judged, r.figures, r.wrong FROM ai_trader.trade t JOIN ai_trader.decision d USING (decision_id)
        JOIN ai_trader.strategy s ON s.strategy_id = t.strategy_id LEFT JOIN ai_trader.point p ON p.point_id = d.point_id LEFT JOIN ai_trader.replay r ON r.strategy_id = t.strategy_id WHERE t.trader = %s AND t.trade_id = %s''', (trader, trade_id))).fetchone()
    if t is None:
        return None
    how = 'point' if t['point'] else 'rule' if t['by_edge'] and t['rule'] else None
    if how is None:
        return {'how': None}
    e, f, hours, wrong, weighed = (t['point'], t['counted'], t['point_hours'], t['lost'], t['weighed']) if t['point'] else (t['rule'], t['figures'], t['hold_hours'], t['wrong'], t['judged'])
    a = alarms.alarm_of('', e)
    out = {'how': how, 'timeframe': e['timeframe'], 'words': alarms.rule_said(a, catalog), 'goes_in': alarms.enter_said(e, catalog), 'stop': alarms.level_said(e, 'stop', catalog), 'target': alarms.level_said(e, 'target', catalog), 'hours': hours, 'weighed': weighed, 'wrong': wrong, 'one': None, 'all': None}
    if f and 'r' in f:
        side = lambda x: {'made': x['all'], 'r': x['r'], 'after': x['after'], 'signals': x.get('signals'), 'since': x['since']}      # noqa: E731
        own = f['coins'].get(t['ticker'])
        out.update(one=side(own) if own and 'error' not in own else None, all=side(f), coins=sum('error' not in x for x in f['coins'].values()))
    return out
