"""The schema ai_trader (database/migrations/20261228_100_ai_trader_journal.sql). Every statement names the trader; rows are added and read, never changed: the login may not."""
import json

from psycopg.types.json import Jsonb

from . import alarms, cases
from .replayed import shared
from .checks import OWNER
from .pool import pool

READY = ('SELECT experiment_id FROM ai_trader.experiment LIMIT 0', 'SELECT verdict FROM ai_trader.experiment_result LIMIT 0', 'SELECT version FROM ai_trader.strategy LIMIT 0',
         'SELECT confirmed_by FROM ai_trader.decision LIMIT 0', 'SELECT kind FROM ai_trader.note LIMIT 0', 'SELECT characters FROM ai_trader.call LIMIT 0',
         'SELECT tested, close_from, hold_hours FROM ai_trader.trade LIMIT 0', 'SELECT least_leverage FROM ai_trader.account LIMIT 0', 'SELECT words FROM ai_trader.handled LIMIT 0',
         'SELECT quiet_minutes FROM ai_trader.alarm LIMIT 0', 'SELECT run_id FROM ai_trader.alarm_ring LIMIT 0', 'SELECT owner FROM ai_trader.run LIMIT 0', 'SELECT calls_per_day, must_confirm, must_extreme, must_statistician, must_prove, must_seek FROM ai_trader.account LIMIT 0',
         'SELECT watch, research, research_skipped FROM ai_trader.handoff LIMIT 0', 'SELECT size FROM ai_trader.file LIMIT 0',
         'SELECT verdict, ci_low_pct, average_r FROM ai_trader.experiment_coin LIMIT 0', 'SELECT figures FROM ai_trader.trade_moment LIMIT 0', 'SELECT cause, replaces FROM ai_trader.note LIMIT 0', 'SELECT words FROM ai_trader.theme LIMIT 0',
         'SELECT hold_hours, trades FROM ai_trader.strategy LIMIT 0', 'SELECT high_pct FROM ai_trader.ring_after LIMIT 0',
         'SELECT rule FROM ai_trader.experiment_coin LIMIT 0', 'SELECT experiment_rules FROM ai_trader.strategy LIMIT 0', 'SELECT by_rule FROM ai_trader.decision LIMIT 0', 'SELECT by_rule FROM ai_trader.trade LIMIT 0',
         'SELECT entry, launched, launched_on, weighed, held_by, held_because FROM ai_trader.strategy LIMIT 0', 'SELECT p.figures, d.point_id FROM ai_trader.point p, ai_trader.decision d LIMIT 0', 'SELECT figures FROM ai_trader.replay LIMIT 0', 'SELECT words, told_at FROM ai_trader.added LIMIT 0', 'SELECT s.about, r.waits_at FROM ai_trader.said s, ai_trader.talk t, ai_trader.run r LIMIT 0', 'SELECT setup, strategy_id FROM ai_trader.alarm LIMIT 0', 'SELECT signal_id, why_not, stop_distance, by_edge, trade_id, near_stop_pct FROM ai_trader.decision LIMIT 0', 'SELECT answer, result_r FROM ai_trader.signal LIMIT 0')
# its trades that ended and that it said nothing of: once they are over, and once more when their three days after are known
TO_JUDGE = '''SELECT t.trade_id, t.side, t.ticker::text AS ticker, t.result_r, t.entry, t.exit, t.ended_by, t.by_rule, coalesce(jsonb_object_agg(m.moment, m.figures - 'frames') FILTER (WHERE m.moment IS NOT NULL), '{}') AS moments
    FROM ai_trader.trade t LEFT JOIN ai_trader.trade_moment m USING (trade_id) WHERE t.trader = %s AND t.status = 'closed'
    AND NOT EXISTS (SELECT 1 FROM ai_trader.note n WHERE n.trade_id = t.trade_id AND n.created_at > coalesce((SELECT a.created_at FROM ai_trader.trade_moment a WHERE a.trade_id = t.trade_id AND a.moment = 'after'), '-infinity'))
    GROUP BY t.trade_id ORDER BY t.trade_id LIMIT 5'''
# those its AI said nothing of at all: a handover waits for them (the user 2026-12-31: "Ok pasang refleksi trade, termasuk penolakan serah terima di EDGE"). What is asked once more, when the three days after are known, holds none up
UNJUDGED = '''SELECT t.trade_id, t.side, t.ticker::text AS ticker FROM ai_trader.trade t WHERE t.trader = %s AND t.status = 'closed' AND NOT EXISTS (SELECT 1 FROM ai_trader.note n WHERE n.trade_id = t.trade_id) ORDER BY t.trade_id'''
# strategies whose version in use has made its 10th or 20th trade, and that no note of its AI has named since
MILESTONES = '''WITH v AS (SELECT s.strategy_id, s.name, s.version, s.created_at, s.status, max(s.version) OVER (PARTITION BY s.name) AS newest FROM ai_trader.strategy s WHERE s.trader = %(t)s),
    made AS (SELECT v.name, v.version, count(*) AS trades, count(*) FILTER (WHERE t.result_r > 0) AS won, avg(t.result_r) AS average_r, sum(t.result_usd) AS usd,
        (array_agg(t.ended_at ORDER BY t.ended_at, t.trade_id))[CASE WHEN count(*) >= 20 THEN 20 ELSE 10 END] AS since
        FROM v JOIN ai_trader.trade t USING (strategy_id) WHERE v.version = v.newest AND v.status = 'active' AND t.status = 'closed' GROUP BY v.name, v.version HAVING count(*) >= 10)
    SELECT * FROM made WHERE NOT EXISTS (SELECT 1 FROM ai_trader.note n WHERE n.trader = %(t)s AND n.created_at > made.since AND position(made.name IN n.text) > 0) ORDER BY since LIMIT 5'''
# the newest version of each name
STRATEGIES = 'SELECT DISTINCT ON (name) strategy_id, name, version, status, rules, reason, experiments, experiment_rules, trades, hold_hours, entry, launched, launched_on, weighed, held_by, held_because, created_at FROM ai_trader.strategy WHERE trader = %s ORDER BY name, version DESC'

# a rule of a test on a coin that EDGE goes in for by no strategy: none that is launched and names the coin stands on that test, in any of its versions, or on one that gave the very same figures there. The same rule tested again
# under another number was told as one that nobody launched: an invitation to a second position on the same signal (audit 2026-12-30)
NOT_TRADED = f'''NOT EXISTS (SELECT 1 FROM ({STRATEGIES.replace('%s', '%(t)s')}) s JOIN ai_trader.strategy v ON v.trader = %(t)s AND v.name = s.name CROSS JOIN LATERAL unnest(v.experiments) AS e(id)
    WHERE s.status = 'active' AND s.launched AND (coalesce(jsonb_typeof(s.entry->'coins'), 'null') <> 'array' OR s.entry->'coins' ? x.ticker::text) AND (s.launched_on IS NULL OR x.ticker::text = ANY(s.launched_on)) AND (e.id = x.experiment_id OR EXISTS (SELECT 1 FROM ai_trader.experiment_coin y
        WHERE y.experiment_id = e.id AND y.ticker = x.ticker AND y.trades = x.trades AND abs(y.average_net_pct - x.average_net_pct) < .006)))'''
OF_TESTS = '''SELECT DISTINCT ON (x.experiment_id, x.ticker) x.experiment_id, x.rule, x.ticker::text AS ticker, x.verdict, x.trades, x.win_rate_pct, x.average_net_pct, x.without_signal_pct, x.without_best_pct, x.average_win_pct, x.average_loss_pct, x.ci_low_pct, x.average_r, x.ci_low_r, x.without_signal_r, e.timeframe FROM ai_trader.experiment_coin x JOIN ai_trader.experiment e USING (experiment_id) WHERE x.trader = %(t)s AND '''
# what holds by the owner's two figures and is not launched, the best rule of each test on each coin; and what lacks one of the two. Told, no more: what is launched is the AI's to decide
HOLDS = f"SELECT * FROM (SELECT DISTINCT ON (ticker, trades, round(average_net_pct::numeric, 2)) * FROM ({OF_TESTS} x.verdict = 'supported' AND {NOT_TRADED} ORDER BY x.experiment_id, x.ticker, x.average_net_pct DESC) q ORDER BY ticker, trades, round(average_net_pct::numeric, 2), experiment_id DESC) q ORDER BY average_net_pct DESC LIMIT 20"
# those that gained and hold not: which of them lack one figure alone is told by the rule itself (cases.near), and not written here a second time
GAINED = f"SELECT x.* FROM ({OF_TESTS.replace('DISTINCT ON (x.experiment_id, x.ticker) ', '')} x.rule <> '' AND x.verdict <> 'supported' AND coalesce(x.average_r, x.average_net_pct) > 0 AND {NOT_TRADED}) x ORDER BY average_net_pct DESC"
# what the entry rule of each strategy made, whatever its AI did with it
# newest: the version in use now, where that is another; its signals before are those of a rule that was changed since
SIGNALS_MADE = '''SELECT s.name, s.version, (SELECT max(n.version) FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name) AS newest, count(*) FILTER (WHERE room) AS signals, count(*) FILTER (WHERE g.answer = 'taken') AS taken, count(*) FILTER (WHERE g.answer = 'passed' AND room) AS passed, count(g.ended_by) FILTER (WHERE room) AS ended, count(*) FILTER (WHERE g.result_r > 0 AND room) AS won,
    bool_or(s.launched) AS launched, avg(g.result_r) FILTER (WHERE room) AS average_r, avg(g.result_r) FILTER (WHERE g.answer = 'taken') AS taken_r, avg(g.result_r) FILTER (WHERE g.answer = 'passed' AND room) AS passed_r, count(*) FILTER (WHERE why_not = 'no_room') AS no_room, avg(g.result_r) FILTER (WHERE why_not = 'no_room') AS no_room_r,
    count(*) FILTER (WHERE why_not IN ('edge_late', 'not_new')) AS gated, avg(g.result_r) FILTER (WHERE why_not IN ('edge_late', 'not_new')) AS gated_r
    FROM (SELECT *, coalesce(why_not NOT IN ('no_room', 'edge_late', 'not_new'), true) AS room FROM ai_trader.signal) g JOIN ai_trader.strategy s USING (strategy_id) WHERE g.trader = %s GROUP BY s.trader, s.name, s.version ORDER BY max(g.signal_id) DESC LIMIT 40'''
# all there is to learn from: a row for each signal of its rules, traded or not, and for each trade, with the indicators as they stood at the entry (tools.py report)
REPORT = '''SELECT g.signal_id, t.trade_id, coalesce(s.name, '') AS strategy, s.version, coalesce(g.ticker, t.ticker)::text AS ticker, coalesce(g.side, t.side) AS side, coalesce(g.timeframe, s.entry->>'timeframe') AS timeframe, coalesce(g.at, t.created_at) AS at,
    CASE WHEN t.trade_id IS NOT NULL THEN t.status WHEN g.why_not = 'not_launched' OR g.why_not IN ('no_room', 'edge_late', 'not_new') AND NOT s.launched THEN 'draft' ELSE 'left' END AS status, d.by_edge, g.why_not, t.enter_at, t.not_entered, t.entry_at, t.entry, t.first_stop, t.stop, t.target, t.risk_pct, t.leverage, t.ended_at, t.exit, t.ended_by, t.by_rule, t.result_r, t.result_usd,
    g.stop_distance, g.target_distance, g.entry AS rule_entry, g.ended_by AS rule_ended_by, g.ended_at AS rule_ended_at, g.result_r AS rule_result_r, g.best_r AS rule_best_r, g.worst_r AS rule_worst_r, x.figures->'way' AS way, a.figures - 'frames' AS after,
    coalesce(g.figures->'frames', e.figures->'frames') AS frames, g.figures->'btc' AS btc
    FROM (SELECT * FROM ai_trader.signal WHERE trader = %(t)s) g FULL JOIN (SELECT * FROM ai_trader.trade WHERE trader = %(t)s) t ON t.decision_id = g.decision_id LEFT JOIN ai_trader.strategy s ON s.strategy_id = coalesce(t.strategy_id, g.strategy_id) LEFT JOIN ai_trader.decision d ON d.decision_id = t.decision_id
    LEFT JOIN ai_trader.trade_moment e ON e.trade_id = t.trade_id AND e.moment = 'entry' LEFT JOIN ai_trader.trade_moment x ON x.trade_id = t.trade_id AND x.moment = 'exit' LEFT JOIN ai_trader.trade_moment a ON a.trade_id = t.trade_id AND a.moment = 'after'
    ORDER BY coalesce(g.at, t.created_at), g.signal_id, t.trade_id'''
# the chances that were left: those that ended, and those still on their way (study.py WAY looks at one an hour)
PASSED = '''SELECT * FROM (SELECT g.signal_id, g.ticker::text AS ticker, g.side, g.at, g.why_not, g.ended_by, g.ended_at, g.result_r, g.best_r, g.worst_r, g.read_to, s.name, row_number() OVER (PARTITION BY g.ended_by IS NULL ORDER BY coalesce(g.ended_at, g.at) DESC) AS k FROM ai_trader.signal g LEFT JOIN ai_trader.strategy s USING (strategy_id)
    WHERE g.trader = %s AND g.answer = 'passed' AND g.why_not <> 'not_launched' AND (g.why_not NOT IN ('edge_late', 'not_new') OR s.launched) AND (g.ended_by IS NOT NULL OR g.stop_distance IS NOT NULL AND g.at > now() - interval '40 days')) q WHERE k <= 8 ORDER BY ended_by IS NULL DESC, k'''

# the lists of a journal, the newest first; `where`: only some of them (find)
TESTS = """SELECT e.experiment_id, e.created_at, e.hypothesis, e.rules, e.tickers::text[] AS tickers, e.timeframe, r.verdict, r.trades, r.win_rate_pct, r.average_net_pct, r.note, (SELECT jsonb_agg(z) FROM (SELECT x.rule, sum(x.trades) AS trades, sum(x.trades * x.average_net_pct) / nullif(sum(x.trades), 0) AS average_net_pct, sum(x.trades * x.average_r) / nullif(sum(x.trades), 0) AS average_r FROM ai_trader.experiment_coin x WHERE x.experiment_id = e.experiment_id AND x.rule <> '' GROUP BY x.rule ORDER BY x.rule) z) AS by_name, n.holds, n.pairs FROM ai_trader.experiment e CROSS JOIN LATERAL (SELECT count(*) AS pairs, count(*) FILTER (WHERE x.verdict = 'supported') AS holds FROM ai_trader.experiment_coin x WHERE x.experiment_id = e.experiment_id) n LEFT JOIN ai_trader.experiment_result r USING (experiment_id) WHERE e.trader = %s{where} ORDER BY e.experiment_id DESC"""
DECISIONS = """SELECT d.*, s.name, s.version, coalesce('Not entered: ' || t.not_entered, h.words) AS words, t.status, t.entry, t.entry_at, t.stop AS trade_stop, t.target AS trade_target, t.exit, t.ended_by, t.by_rule AS ended_by_rule, t.result_usd, t.result_r FROM ai_trader.decision d LEFT JOIN ai_trader.strategy s USING (strategy_id) LEFT JOIN ai_trader.handled h USING (decision_id) LEFT JOIN ai_trader.trade t USING (decision_id) WHERE d.trader = %s AND d.action <> 'pass'{where} ORDER BY decision_id DESC"""
OWN_NOTES = "SELECT n.note_id, n.created_at, n.kind, n.ticker, n.text FROM ai_trader.note n WHERE n.trader = %s AND n.kind <> 'avoid'{where} ORDER BY n.note_id DESC"
HANDOFFS = 'SELECT h.* FROM ai_trader.handoff h WHERE h.trader = %s{where} ORDER BY h.handoff_id DESC'
SHARED = "SELECT n.note_id, n.created_at, n.trader, n.kind, n.ticker::text AS ticker, n.text FROM ai_trader.note n WHERE n.kind = 'avoid' AND NOT EXISTS (SELECT 1 FROM ai_trader.note b WHERE b.replaces = n.note_id){where} ORDER BY n.note_id DESC"


def brief(asked):
    """what a tool was asked for, in a few words: the names in it, not its long texts"""
    words = [str(x) for k, v in (asked or {}).items() if k != 'call' for x in (v if isinstance(v, list) else [v]) if isinstance(x, (str, int)) and not isinstance(x, bool) and len(str(x)) <= 40]
    return ', '.join(words)[:120]


def almost(gained, most=10):
    """what lacks one of the two figures: the best rule of each test on each coin, the most trades first, and those whose interval nobody wrote down (tests until 30 Dec 2026) last. `gained`: the rows of GAINED, the best average first"""
    best = {}
    for r in gained:
        if (r['experiment_id'], r['ticker']) not in best and cases.near(r):
            best[r['experiment_id'], r['ticker']] = r
    return sorted(best.values(), key=lambda r: (r['ci_low_r'] is None and r['ci_low_pct'] is None, -r['trades']))[:most]


class Store:
    def __init__(self, url):
        self.pool = pool(url, '-c statement_timeout=10000 -c lock_timeout=2000', autocommit=True)

    async def _all(self, statement, args=()):
        async with self.pool.connection() as c:
            return await (await c.execute(statement, args)).fetchall()

    async def _one(self, statement, args=()):
        rows = await self._all(statement, args)
        return rows[0] if rows else None

    async def ready(self):
        for statement in READY:
            await self._all(statement)

    async def add_experiment(self, trader, hypothesis, rules, tickers, timeframe, indicators):
        return (await self._one('INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, %s, %s, %s, %s, %s) RETURNING experiment_id',
                                (trader, hypothesis, rules, tickers, timeframe, indicators)))['experiment_id']

    async def experiment(self, trader, experiment_id):
        return await self._one('SELECT e.experiment_id, e.tickers::text[] AS tickers, e.timeframe, e.indicators, r.verdict, (SELECT array_agg(DISTINCT x.rule) FROM ai_trader.experiment_coin x WHERE x.experiment_id = e.experiment_id) AS named FROM ai_trader.experiment e LEFT JOIN ai_trader.experiment_result r USING (experiment_id) WHERE e.trader = %s AND e.experiment_id = %s',
                               (trader, experiment_id))

    async def finish_experiment(self, trader, experiment_id, results, note):
        """the result, whose figures are those of its first rule, and each rule's on each coin, every verdict by the owner's two figures -> False: it has a result already"""
        async with self.pool.connection() as c, c.transaction():
            r = await (await c.execute('INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, win_rate_pct, average_net_pct, note) VALUES (%s, %s, %s, %s, %s, %s, %s) '
                                       'ON CONFLICT (experiment_id) DO NOTHING RETURNING experiment_id', (experiment_id, trader, cases.overall(results), *cases.together(results[0].coins), note))).fetchone()
            for rule, x in [(q.rule, x) for q in results for x in q.coins] if r else ():
                await c.execute('INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct, without_signal_pct, average_win_pct, average_loss_pct, ci_low_pct, average_r, ci_low_r, without_signal_r) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)',
                                (experiment_id, trader, rule, x.ticker, cases.verdict_of(x), x.trades, x.win_rate_pct, x.average_net_pct, x.without_signal_pct, x.average_win_pct, x.average_loss_pct, x.ci_low_pct, x.average_r, x.ci_low_r, x.without_signal_r))
        return r is not None

    async def tested(self, trader):
        """{strategy id: how the tests of its rule ended on each coin, the newest one}, of the newest version of each strategy; also those of another AI, where it came from there"""
        out = {}
        for r in await self._all(f"SELECT DISTINCT ON (s.strategy_id, x.ticker) s.strategy_id, x.*, x.ticker::text AS ticker FROM ({STRATEGIES}) s CROSS JOIN LATERAL unnest(s.experiments, s.experiment_rules) AS e(id, rule) JOIN ai_trader.experiment_coin x ON x.experiment_id = e.id AND x.rule = coalesce(e.rule, '') "
                                 'ORDER BY s.strategy_id, x.ticker, x.experiment_id DESC', (trader,)):
            out.setdefault(r['strategy_id'], []).append(r)
        return out

    async def replayed(self, trader):
        """{strategy id: (what EDGE counted of it, what its own test said on the same coins, how much of it another AI goes in for too)}; None where it cannot be read: the journal does not wait for it"""
        try:
            return await self._replayed(trader)
        except Exception as e:  # noqa: BLE001
            print(json.dumps({'event': 'replays_not_read', 'error': type(e).__name__}), flush=True)
            return None

    async def went_in(self, trader):
        """the launched strategies of the other AIs with when each goes in, as EDGE counts them, on the coins it is launched on: what replayed.shared reads. Their rules are not told"""
        return [{**r, 'at': {t: w for t, w in (r['at'] or {}).items() if r['launched_on'] is None or t in r['launched_on']}} for r in await self._all('''SELECT s.trader, s.name, s.launched_on, s.entry ->> 'side' AS side, r.figures -> 'at' AS at FROM ai_trader.strategy s JOIN ai_trader.replay r USING (strategy_id) WHERE s.trader <> %s AND s.launched AND s.status = 'active'
            AND r.figures ? 'at' AND NOT EXISTS (SELECT 1 FROM ai_trader.strategy n WHERE n.trader = s.trader AND n.name = s.name AND n.version > s.version)''', (trader,))]

    async def _replayed(self, trader):
        out = {r['strategy_id']: (r, []) for r in await self._all("SELECT r.*, s.trader, s.entry ->> 'side' AS side FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE s.trader = %s", (trader,))}
        for x in await self._all('''SELECT r.strategy_id, x.ticker::text AS ticker, x.trades, x.win_rate_pct, x.average_net_pct FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.experiment_coin x
                ON x.experiment_id = (r.figures -> 'test' ->> 0)::bigint AND x.rule = r.figures -> 'test' ->> 1 WHERE s.trader = %s AND r.figures -> 'coins' ? x.ticker::text ORDER BY x.ticker''', (trader,)):
            out[x['strategy_id']][1].append(x)
        others = await self.went_in(trader)
        return {n: (r, own, shared({'side': r['side'], 'at': r['figures']['at']}, others) if (r['figures'] or {}).get('at') is not None else None) for n, (r, own) in out.items()}

    async def traded(self, trader):
        """{the name of a strategy: what the trades of all its versions made on each coin, and those that are open}"""
        out = {}
        for r in await self._all("""SELECT s.name, t.ticker::text AS ticker, count(*) FILTER (WHERE t.status = 'closed') AS trades, avg(t.result_r) FILTER (WHERE t.status = 'closed') AS average_r, array_agg(t.trade_id ORDER BY t.trade_id) FILTER (WHERE t.status IN ('entering', 'open')) AS open
                FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) WHERE t.trader = %s AND t.status IN ('entering', 'open', 'closed') GROUP BY 1, 2 ORDER BY 1, 3 DESC, 2""", (trader,)):
            out.setdefault(r['name'], []).append(r)
        return out

    async def cases(self, most=200, trade_id=None):
        """the trades that ended, of every AI trader, newest first, each as EDGE measured it and with the last lesson its own AI drew from it"""
        rows = await self._all(f'''SELECT t.*, t.ticker::text AS ticker, s.name, s.version, d.reasons, n.cause, n.text FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.decision d USING (decision_id)
            LEFT JOIN LATERAL (SELECT cause, text FROM ai_trader.note WHERE trade_id = t.trade_id ORDER BY note_id DESC LIMIT 1) n ON true
            WHERE t.status = 'closed' {'AND t.trade_id = %s' if trade_id else ''} ORDER BY t.ended_at DESC, t.trade_id DESC LIMIT %s''', (*([trade_id] if trade_id else []), most))
        moments = {}
        for m in await self._all('SELECT trade_id, moment, figures FROM ai_trader.trade_moment WHERE trade_id = ANY(%s)' + ('' if trade_id else " AND moment IN ('exit', 'after')"), ([r['trade_id'] for r in rows],)):
            moments.setdefault(m['trade_id'], {})[m['moment']] = m['figures']
        return [{**r, 'moments': moments.get(r['trade_id'], {})} for r in rows]

    async def report(self, trader):
        return await self._all(REPORT, {'t': trader})

    async def entries(self, trades):
        """{trade: every reading at its entry}"""
        return {r['trade_id']: r['frames'] for r in await self._all("SELECT trade_id, figures->'frames' AS frames FROM ai_trader.trade_moment WHERE moment = 'entry' AND trade_id = ANY(%s)", (trades,))}

    async def ended(self, trader, trades):
        return await self._all("SELECT trade_id FROM ai_trader.trade WHERE trader = %s AND status = 'closed' AND trade_id = ANY(%s)", (trader, trades))

    async def unjudged(self, trader):
        return await self._all(UNJUDGED, (trader,))

    async def lessons(self, trade_id):
        return await self._all('SELECT trader, created_at, cause, text FROM ai_trader.note WHERE trade_id = %s ORDER BY note_id', (trade_id,))

    async def find(self, trader, words, most):
        """whatever of the journal has all of these words, or that number, whole and the newest first: what every AI trader says to avoid, and its own tests, notes, decisions and earlier handovers. The journal shows the newest of each
        list; what is older was out of reach (claude-1, 2026-12-29: 45 notes to avoid that nobody could open)"""
        n = int(words) if words.isdecimal() and len(words) < 10 else None
        like = [f'%{w.replace(chr(92), chr(92) * 2).replace("%", chr(92) + "%").replace("_", chr(92) + "_")}%' for w in words.split()]

        def where(number, *texts):
            return (f' AND {number} = %s', (n,)) if n is not None else (f" AND concat_ws(' ', {', '.join(texts)}) ILIKE ALL(%s)", (like,))
        out = {}
        for name, statement, own, number, texts in (
                ('avoid', SHARED, (), 'n.note_id', ('n.text', 'n.ticker::text', 'n.trader::text')), ('tests', TESTS, (trader,), 'e.experiment_id', ('e.hypothesis', 'e.rules', 'r.note', 'e.tickers::text', 'e.timeframe')),
                ('notes', OWN_NOTES, (trader,), 'n.note_id', ('n.text', 'n.ticker::text', 'n.kind')), ('decisions', DECISIONS, (trader,), 'd.decision_id', ('d.reasons', 'd.ticker::text', 's.name', 'd.action', 'd.side')),
                ('handoffs', HANDOFFS, (trader,), 'h.handoff_id', ('h.saw', 'h.positions', 'h.waiting_for', 'h.ruled_out', 'h.research::text'))):
            more, args = where(number, *texts)
            out[name] = await self._all(statement.format(where=more) + ' LIMIT %s', (*own, *args, most))
        return out

    async def shared(self, note_id):
        """a note every AI trader reads; None: there is none of that number"""
        return await self._one("SELECT note_id FROM ai_trader.note WHERE note_id = %s AND kind = 'avoid'", (note_id,))

    async def strategies(self, trader):
        return self._told(await self._all(STRATEGIES, (trader,)), await self.held_back(trader))

    async def held_back(self, trader):
        """{strategy: {coin: what it lacks}}: the launched coins EDGE holds back now. {} where the counts cannot be read, as with replayed()"""
        try:
            return {r['strategy_id']: r['short'] for r in await self._all(alarms.HELD_BACK, {'t': trader})}
        except Exception as e:  # noqa: BLE001
            print(json.dumps({'event': 'held_back_not_read', 'error': type(e).__name__}), flush=True)
            return {}

    @staticmethod
    def _told(rows, held):
        return [{**r, 'held_back': held.get(r['strategy_id'])} for r in rows]

    async def versions(self, trader, name):
        return self._told(await self._all('SELECT s.strategy_id, s.name, s.version, s.status, s.launched, s.launched_on, s.rules, s.reason, s.trades, s.hold_hours, s.created_at, s.entry, a.hold_hours AS most_hours FROM ai_trader.strategy s LEFT JOIN ai_trader.account a USING (trader) WHERE s.trader = %s AND s.name = %s ORDER BY s.version DESC', (trader, name)),
                          await self.held_back(trader))

    async def add_strategy(self, trader, name, status, rules, reason, experiments, trades=(), hold_hours=None, entry=None, alarm=None, launched=False, weighed=None, launched_on=None, held=(None, None)):      # experiments: {number: the rule it uses there}
        """the next version of `name`, and with it the alarm that is its entry rule: (that alarm, its state, how often it rang in the past). Two calls at the same moment cannot take one number (UNIQUE), the second fails and is told to try again"""
        async with self.pool.connection() as c, c.transaction():
            s = await (await c.execute('INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, experiments, experiment_rules, trades, hold_hours, entry, launched, launched_on, weighed, held_by, held_because) SELECT %(t)s::text, %(n)s::text, coalesce(max(version), 0) + 1, %(s)s::text, %(r)s::text, %(w)s::text, %(e)s::bigint[], %(q)s::text[], '
                                       '%(c)s::bigint[], %(h)s::smallint, %(y)s::jsonb, %(l)s::boolean, %(o)s::text[], %(g)s::jsonb, %(hb)s::text, %(hw)s::text FROM ai_trader.strategy WHERE trader = %(t)s AND name = %(n)s RETURNING strategy_id, version',
                                       {'t': trader, 'n': name, 's': status, 'r': rules, 'w': reason, 'e': list(experiments), 'q': list(experiments.values()), 'c': list(trades), 'h': hold_hours, 'y': entry and Jsonb(entry), 'g': weighed and Jsonb(weighed), 'l': launched, 'o': launched_on, 'hb': held[0], 'hw': held[1]})).fetchone()
            if alarm:
                a, state, past = alarm
                await self._alarm(c, trader, {**a, 'strategy_id': s['strategy_id']}, state, past)
        return s

    async def alarms(self, trader):
        return self._told(await alarms.in_force(self._all, trader), await self.held_back(trader))

    async def add_alarm(self, trader, a, status, past):
        """the next version of the alarm of that name -> its number; two at the same moment cannot take one (UNIQUE)"""
        async with self.pool.connection() as c:
            return await self._alarm(c, trader, a, status, past)

    @staticmethod
    async def _alarm(c, trader, a, status, past):
        return (await (await c.execute('INSERT INTO ai_trader.alarm (trader, name, version, status, tickers, timeframe, match, conditions, setup, strategy_id, quiet_minutes, once, reason, past) SELECT %(t)s::text, %(n)s::text, coalesce(max(version), 0) + 1, %(s)s::text, '
                                       '%(c)s::text[]::ai_trader.ticker[], %(f)s::text, %(m)s::text, %(q)s, %(z)s::jsonb, %(y)s::bigint, %(w)s::integer, %(o)s::boolean, %(r)s::text, %(p)s FROM ai_trader.alarm WHERE trader = %(t)s AND name = %(n)s RETURNING version',
                                       {'t': trader, 'n': a['name'], 's': status, 'c': a['coins'], 'f': a['timeframe'], 'm': a['match'], 'q': Jsonb(a['conditions']), 'z': a.get('setup') and Jsonb(a['setup']), 'y': a.get('strategy_id'), 'w': a['quiet_minutes'], 'o': a['once'],
                                        'r': a['reason'], 'p': Jsonb(past)})).fetchone())['version']

    DECISION = ('action', 'ticker', 'side', 'strategy_id', 'price', 'stop', 'target', 'risk_pct', 'reasons', 'by_rule', 'trade_id', 'why_not', 'timeframe', 'stop_distance', 'target_distance', 'near_stop_pct', 'near_target_pct', 'enter_at', 'enter_until', 'point_id', 'hold_hours', 'weighed')

    async def add_decision(self, trader, d):
        d = {**d, 'weighed': d.get('weighed') and Jsonb(d['weighed'])}
        return (await self._one(f'INSERT INTO ai_trader.decision (trader, candle_closed_at, confirmed_by, {", ".join(self.DECISION)}) VALUES (%s, to_timestamp(%s), %s, {", ".join(["%s"] * len(self.DECISION))}) RETURNING decision_id',
                                (trader, d['candle_closed_at'], Jsonb(d['confirmed_by']) if d.get('confirmed_by') else None, *(d.get(k) for k in self.DECISION))))['decision_id']

    async def add_handoff(self, trader, h):
        return (await self._one('INSERT INTO ai_trader.handoff (trader, saw, positions, waiting_for, ruled_out, watch, next_check_minutes, research, research_skipped) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING handoff_id',
                                (trader, h['saw'], h['positions'], h['waiting_for'], h['ruled_out'], Jsonb(h['watch']), h['next_check_minutes'], Jsonb(h['research']) if h['research'] else None, h['research_skipped'])))['handoff_id']

    async def add_file(self, trader, name, about, body):
        return (await self._one('INSERT INTO ai_trader.file (trader, name, about, body) VALUES (%s, %s, %s, %s) RETURNING file_id', (trader, name, about, body)))['file_id']

    async def file(self, trader, file_id):
        return await self._one('SELECT name, body FROM ai_trader.file WHERE trader = %s AND file_id = %s', (trader, file_id))

    async def files_of_call(self, trader):
        """how many it kept since it was last called"""
        return (await self._one("SELECT count(*) AS n FROM ai_trader.file WHERE trader = %(t)s AND created_at > coalesce((SELECT max(called_at) FROM ai_trader.run WHERE trader = %(t)s AND state <> 'refused'), now() - interval '1 hour')", {'t': trader}))['n']

    async def add_note(self, trader, kind, ticker, text, trade_id=None, cause=None, replaces=None):
        return (await self._one('INSERT INTO ai_trader.note (trader, kind, ticker, text, trade_id, cause, replaces) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING note_id', (trader, kind, ticker, text, trade_id, cause, replaces)))['note_id']

    async def terms(self, trader):
        """what a strategy of it is held to; a slot the engine has not begun yet has no account and nothing is traded for it"""
        return await self._one('SELECT hold_hours, must_extreme, must_statistician, must_prove, must_seek FROM ai_trader.account WHERE trader = %s', (trader,)) or {'hold_hours': 168, 'must_extreme': False, 'must_statistician': False, 'must_prove': False, 'must_seek': False}

    async def add_point(self, trader, ticker, entry, hold_hours):
        return (await self._one('INSERT INTO ai_trader.point (trader, ticker, entry, hold_hours) VALUES (%s, %s, %s, %s) RETURNING point_id', (trader, ticker, Jsonb(entry), hold_hours)))['point_id']

    async def same_point(self, trader, entry, hold_hours):
        """the very same one, counted in the last day with all that is counted now"""
        r = await self._one("SELECT point_id FROM ai_trader.point WHERE trader = %s AND entry = %s AND hold_hours = %s AND wrong IS NULL AND (figures IS NULL OR figures ? 'sums') AND created_at > now() - interval '1 day' ORDER BY point_id DESC LIMIT 1", (trader, Jsonb(entry), hold_hours))
        return r and r['point_id']

    async def point(self, trader, point_id):
        return await self._one('SELECT point_id, ticker::text AS ticker, entry, hold_hours, created_at, counted_at, figures, wrong FROM ai_trader.point WHERE trader = %s AND point_id = %s', (trader, point_id))

    async def points(self, trader, last=8):
        """the newest it had counted, and how many of the last day: what it tried before it chose"""
        return await self._all("SELECT point_id, ticker::text AS ticker, entry, hold_hours, created_at, counted_at, figures - 'at' - 'grid' AS figures, wrong, (SELECT count(*) FROM ai_trader.point q WHERE q.trader = p.trader AND q.created_at > now() - interval '1 day') AS day FROM ai_trader.point p WHERE trader = %s ORDER BY point_id DESC LIMIT %s", (trader, last))

    async def counts(self, trader):
        """every rule of it that EDGE has counted, with its longest time and what a proof is made of, coin by coin, the newest count first: of points and of strategies in any version. alone: one position at a time, as every point is counted"""
        return await self._all("""SELECT q.entry, q.hold_hours, q.alone, (SELECT jsonb_object_agg(c.key, c.value -> 'sums') FROM jsonb_each(q.figures -> 'coins') c) AS sums FROM (SELECT entry, hold_hours, true AS alone, figures, counted_at FROM ai_trader.point WHERE trader = %(t)s AND figures IS NOT NULL
            UNION ALL SELECT s.entry, s.hold_hours, s.entry ? 'one_at_a_time', r.figures, r.counted_at FROM ai_trader.replay r JOIN ai_trader.strategy s USING (strategy_id) WHERE s.trader = %(t)s AND r.figures IS NOT NULL) q ORDER BY q.counted_at DESC""", {'t': trader})

    async def owner_asked(self, trader, run_id):
        """whether the owner spoke in a call, on the page or in the call itself; one that its owner began by hand (no number) is their own"""
        return not run_id or (await self._one('''SELECT r.owner OR EXISTS (SELECT 1 FROM ai_trader.added a WHERE a.run_id = r.run_id AND a.owner) OR EXISTS (SELECT 1 FROM ai_trader.said s WHERE s.run_id = r.run_id AND s.by = 'owner') AS asked
            FROM ai_trader.run r WHERE r.trader = %s AND r.run_id = %s''', (trader, run_id)) or {'asked': False})['asked']

    async def call_now(self, trader):
        """the newest call of an AI, and whether it handed over"""
        return await self._one('''SELECT r.run_id, r.trader, r.called_at, r.waits_at, EXISTS (SELECT 1 FROM ai_trader.handoff h WHERE h.trader = r.trader AND h.created_at > r.called_at) AS over FROM ai_trader.run r
            WHERE r.trader = %s AND r.state <> 'refused' ORDER BY r.run_id DESC LIMIT 1''', (trader,))

    async def spoken(self, trader, run_id, told):
        """what the owner said in a talk and no session was given; `told`: this one is given it now, and is at work with it"""
        if told:
            return sorted(await self._all("""UPDATE ai_trader.said s SET read_at = now(), run_id = %s FROM ai_trader.talk t WHERE t.talk_id = s.talk_id AND t.trader = %s AND s.by = 'owner' AND s.read_at IS NULL
                RETURNING s.said_id, s.talk_id, s.words, s.about""", (run_id, trader)), key=lambda r: r['said_id'])
        return await self._all("SELECT s.said_id, s.talk_id, s.words, s.about FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id) WHERE t.trader = %s AND s.by = 'owner' AND s.read_at IS NULL ORDER BY s.said_id", (trader,))

    async def talk_now(self, trader, run_id):
        """the talk this call is in: the one its session was last given words of, with when that was and when it last answered"""
        return await self._one("""SELECT s.talk_id, s.at AS asked_at, s.read_at, (SELECT max(a.at) FROM ai_trader.said a WHERE a.talk_id = s.talk_id AND a.by = 'ai') AS said_at, now() AS now FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id)
            WHERE t.trader = %s AND s.run_id = %s AND s.by = 'owner' ORDER BY s.said_id DESC LIMIT 1""", (trader, run_id))

    async def answer(self, trader, run_id, talk, words, about, more):
        """what the AI says to its owner, with the tools it used since the words before (`did`) and what it wrote down meanwhile (`about`)"""
        since = max(filter(None, (talk['read_at'], talk['said_at'])))
        did = await self._all("SELECT name, asked FROM ai_trader.call WHERE trader = %s AND created_at > %s AND ok AND name <> 'answer_owner' ORDER BY call_id LIMIT 200", (trader, since))
        made = [*({'kind': 's', 'id': r['name']} for r in await self._all('SELECT DISTINCT name FROM ai_trader.strategy WHERE trader = %s AND created_at > %s', (trader, since))),
                *({'kind': 'e', 'id': str(r['experiment_id'])} for r in await self._all('SELECT experiment_id FROM ai_trader.experiment_result r JOIN ai_trader.experiment e USING (experiment_id) WHERE e.trader = %s AND r.created_at > %s', (trader, since)))]
        about = [*about, *(m for m in made if m not in about)][:12]
        await self._one('INSERT INTO ai_trader.said (talk_id, by, words, run_id, did, about) VALUES (%s, %s, %s, %s, %s, %s) RETURNING said_id', (talk['talk_id'], 'ai', words, run_id, Jsonb([[r['name'], brief(r['asked'])] for r in did]), Jsonb(about)))
        await self.waits(run_id, not more)

    async def waits(self, run_id, on):
        """its session waits for the owner's next word, or is at work again"""
        await self._one('UPDATE ai_trader.run SET waits_at = CASE WHEN %s THEN now() END WHERE run_id = %s RETURNING run_id', (on, run_id))

    async def owns(self, trader, kind, name):
        """is there such a strategy, test or trade of this AI"""
        table, column = {'s': ('strategy', 'name'), 'e': ('experiment', 'experiment_id::text'), 't': ('trade', 'trade_id::text')}[kind]
        return await self._one(f'SELECT 1 AS x FROM ai_trader.{table} WHERE trader = %s AND {column} = %s LIMIT 1', (trader, name)) is not None

    async def news(self, run_id, told):
        """what came since that call began and its session was not given; `told`: it is given now"""
        if told:
            rows = await self._all('UPDATE ai_trader.added SET told_at = now() WHERE run_id = %s AND told_at IS NULL RETURNING added_id, words', (run_id,))
            return sorted(rows, key=lambda r: r['added_id'])
        return await self._all('SELECT added_id, words FROM ai_trader.added WHERE run_id = %s AND told_at IS NULL ORDER BY added_id', (run_id,))

    async def journal(self, trader, newest):
        told = f'{OWNER}: '
        return {
            'handoffs': await self._all('SELECT * FROM ai_trader.handoff WHERE trader = %s ORDER BY handoff_id DESC LIMIT 6', (trader,)),
            # what its owner said stays in sight: it holds until the owner says otherwise
            'owner': [{'at': r['at'], 'text': x.removeprefix(told)} for r in await self._all('''SELECT called_at AS at, reasons FROM ai_trader.run WHERE trader = %(t)s AND owner AND state <> 'refused' AND reasons::text LIKE %(q)s
                UNION SELECT a.at, jsonb_build_array(a.words) FROM ai_trader.added a JOIN ai_trader.run USING (run_id) WHERE trader = %(t)s AND NOT run.owner AND a.owner ORDER BY at DESC LIMIT 10''', {'t': trader, 'q': f'%{told}%'}) for x in r['reasons'] if x.startswith(told)],
            'talk': await self._all("SELECT s.at, s.by, s.words, s.about, s.talk_id FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id) WHERE t.trader = %s AND s.at > now() - interval '7 days' ORDER BY s.said_id DESC LIMIT 12", (trader,)),
            'files': await self._all('SELECT file_id, created_at, name, about, size FROM ai_trader.file WHERE trader = %s ORDER BY file_id DESC LIMIT %s', (trader, newest)),
            'strategies': await self.strategies(trader), 'replayed': await self.replayed(trader),
            'experiments': await self._all(TESTS.format(where='') + ' LIMIT %s', (trader, newest)),
            'counts': await self._one('SELECT count(*) AS all, count(r.experiment_id) AS finished, count(*) FILTER (WHERE r.verdict = \'supported\') AS supported FROM ai_trader.experiment e '
                                      'LEFT JOIN ai_trader.experiment_result r USING (experiment_id) WHERE e.trader = %s', (trader,)),
            'decisions': await self._all(DECISIONS.format(where='') + ' LIMIT %s', (trader, newest)),
            'notes': await self._all("SELECT note_id, created_at, kind, ticker, text FROM ai_trader.note WHERE trader = %s AND kind <> 'avoid' ORDER BY note_id DESC LIMIT %s", (trader, newest)),
            'themes': await self._all('SELECT created_at, name, words, retired FROM ai_trader.theme WHERE trader = %s ORDER BY theme_id DESC LIMIT 2', (trader,)),
            # told: to those that are not free (task/text.py FREE), who alone are held to a Statistician. What the tests of all AIs and of this one name: a test that asked for every indicator at once says of none that it was tried
            'named': await self._one('''SELECT (SELECT must_statistician FROM ai_trader.account WHERE trader = %(t)s) AS told, array_agg(DISTINCT i) FILTER (WHERE trader = %(t)s) AS own, array_agg(DISTINCT i) AS any,
                (SELECT jsonb_object_agg(timeframe, n) FROM (SELECT timeframe, count(*) AS n FROM ai_trader.experiment WHERE trader = %(t)s GROUP BY timeframe) q) AS frames
                FROM ai_trader.experiment CROSS JOIN LATERAL unnest(indicators) AS i WHERE cardinality(indicators) < 60''', {'t': trader}),
            'tested': await self.tested(trader), 'traded': await self.traded(trader), 'hold_hours': (await self._one('SELECT hold_hours FROM ai_trader.account WHERE trader = %s', (trader,)) or {}).get('hold_hours'), 'must_extreme': (await self.terms(trader))['must_extreme'],
            # what no later note corrected
            'points': await self.points(trader, 5),
            'shared': await self._all(SHARED.format(where='') + ' LIMIT 500'),
            'holds': await self._all(HOLDS, {'t': trader}), 'almost': almost(await self._all(GAINED, {'t': trader})), 'to_judge': await self._all(TO_JUDGE, (trader,)), 'milestones': await self._all(MILESTONES, {'t': trader}),
        }

    async def account(self, trader):
        """The paper account as the engine keeps it; account None: the engine has not seen this trader yet"""
        return {
            'account': await self._one("SELECT a.*, e.ticked_at, e.ticked_at > now() - interval '5 minutes' AS running FROM ai_trader.account a LEFT JOIN ai_trader.engine e USING (trader) WHERE trader = %s", (trader,)),
            'open': await self._all("SELECT t.*, s.name, s.version, s.hold_hours AS rule_hours, d.reasons, d.confirmed_by, d.by_edge FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) JOIN ai_trader.decision d USING (decision_id) WHERE t.trader = %s AND t.status IN ('entering', 'open') ORDER BY trade_id", (trader,)),
            'closed': await self._all("SELECT t.*, s.name, s.version FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) WHERE t.trader = %s AND t.status = 'closed' ORDER BY ended_at DESC, trade_id DESC LIMIT 20", (trader,)),
            'made': await self._all('''SELECT s.name, s.version, t.tested, count(*) AS trades, count(*) FILTER (WHERE result_r > 0) AS won, avg(result_r) AS average_r, sum(result_usd) AS usd, count(*) FILTER (WHERE ended_by = 'ai' AND by_rule = false) AS outside FROM ai_trader.trade t JOIN ai_trader.strategy s
                USING (strategy_id) WHERE t.trader = %s AND t.status = 'closed' GROUP BY s.name, s.version, t.tested ORDER BY sum(result_usd) DESC''', (trader,)),
            'alarms': await self.alarms(trader), 'signals_made': await self._all(SIGNALS_MADE, (trader,)), 'passed': await self._all(PASSED, (trader,)),
            # its own calls: the owner's do not count (engine/desk.py USED)
            **(await self._one("SELECT count(*) AS calls_today FROM ai_trader.run WHERE trader = %s AND state <> 'refused' AND NOT owner AND called_at >= date_trunc('day', now(), 'Asia/Jakarta')", (trader,))),
        }

    async def note_call(self, *what):
        """Written down beside the answer: where it cannot be, the answer stands and the log says so (what an AI writes has its own table and fails by itself)"""
        try:
            await self.add_call(*what)
        except Exception as e:  # noqa: BLE001
            print(json.dumps({'event': 'call_not_recorded', 'error': type(e).__name__}), flush=True)

    async def add_call(self, trader, name, asked, ok, refused, ms, characters):
        text = json.dumps(asked, default=str)
        if len(text) > 3000:                               # what was asked is kept to see what is read, not to keep it twice: a long text is in its own table
            asked = {k: v if len(json.dumps(v, default=str)) <= 200 else '(long)' for k, v in asked.items()}
        await self._all('INSERT INTO ai_trader.call (trader, name, asked, ok, refused, ms, characters) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING call_id',
                        (trader, name, Jsonb(asked), ok, refused and refused[:500], ms, characters))
