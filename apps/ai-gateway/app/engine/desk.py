"""One look of the engine at one trader, in this order: its decisions are carried out, its trades are followed candle by candle, its alarms ring, and it is called when there is a reason and its hour and
day allow it, or when its owner asks. Stops, targets and limits work whether or not the AI answers. Everything that must hold together is written in one transaction; a look that fails changes nothing
and is made again."""
import json
import time
from collections import Counter
from datetime import datetime, timedelta, timezone

import psycopg
from psycopg.types.json import Jsonb

from .. import alarms
from ..checks import OWNER
from ..reading import plain, seconds_of
from ..worker import Unavailable
from . import rules
from .caller import NotTaken
from .study import Study

WIB, STEP = timezone(timedelta(hours=7)), timedelta(minutes=5)
ANSWER_MINUTES, AFTER_SILENCE_MINUTES = 15, 60              # an AI that has neither handed over nor decided by then gave no answer; called again after this long, twice as long after each further one
MOST_SILENCE_MINUTES = 480
STILL_AT_IT = timedelta(seconds=90)                         # its session goes on after that while it uses the gateway: another call waits this long after the last use
TESTING = timedelta(minutes=30)                             # before that it may test an idea in its own shell this long without a word; twice as long where sub-agents do it, one after another (2026-12-29: 40 minutes in the first such session)
SETTLE_S = 150                                              # a close is judged for all coins of an alarm at once: those that come later are waited for this long (the contract's last values take 70 s)
MOST_REASONS, MOST_REASON, MOST_BYTES = 20, 400, 9000       # what is kept of the reasons of a call; ai_trader.run holds 10,000 bytes
OWNER_CHARS = 1100                                          # and of its owner's words all of them: they are told again, and its journal shows them
FILES_ROOM = 100 * 1024 * 1024                              # what one AI may keep in files; above it the oldest go
RINGS_TOLD, RINGS_CHARS = 8, 4000                           # the newest rings in a call; the ones before are counted
ENTER_WITHIN = timedelta(minutes=30)                        # a decision whose first candle is not there by then is not entered any more: its price has passed
OLD_DECISION = timedelta(minutes=30)                        # nor is one the engine sees this late (it was off)
GONE = timedelta(minutes=30)                                # a close asked for, of a coin that is not read any more: after this long it ends at the last price known
RATES = 24                                                  # candles before the first one read, for the last known funding rate: the one of the newest candle comes after its price
CARRIED, FIRST, PASSED = 'Your last call ended without a handoff', 'This is your first call', 'minutes have passed since your last call'
OWNER_WITHIN = timedelta(minutes=60)                        # a call the owner asked for that could not be made by then is missed: its moment has passed


def next_due(due, days, now):
    """the next moment after `now` at the time of day of `due` (WIB) on one of the days of the week, 1 Monday to 7 Sunday"""
    t = due.astimezone(WIB)
    for n in range(max(0, (now.astimezone(WIB).date() - t.date()).days) + 9):
        d = t + timedelta(days=n)
        if d > now and d > due and d.isoweekday() in days:
            return d.astimezone(timezone.utc)
    raise ValueError('no day of the week')


def first_open(moment):
    """the open of the first 5-minute candle after a moment: from there on what was decided then holds"""
    return at((int(moment.timestamp()) // 300 + 1) * 300)


def kept(reasons):
    """the reasons as ai_trader.run keeps them: never longer than its column, whatever anybody wrote; the AI is told them whole"""
    out = []
    for r in reasons[:MOST_REASONS]:
        most = OWNER_CHARS if OWNER in r[:60] else MOST_REASON
        out.append(r if len(r) <= most else r[:most - 1] + '…')
    while len(json.dumps(out, ensure_ascii=False).encode()) > MOST_BYTES:
        out.pop()
    return out


def midnight(now):
    """when the day of `now` began (WIB)"""
    return now.astimezone(WIB).replace(hour=0, minute=0, second=0, microsecond=0)


def at(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc)


def usd(v):
    return f'{"-" if v < 0 else ""}${abs(v):,.2f}'


def price(v):
    return plain(v, 7)


# what ended its last call, and when it wants the next one
LATEST = 'SELECT * FROM ai_trader.ended WHERE trader = %s ORDER BY created_at DESC LIMIT 1'


# the rings no call was told of yet. One whose alarm the AI took away since is no reason to call it: what it was to say, the AI does not want to hear any more. Nor is one whose signals it answered already, in the call it came during
UNTOLD = '''r.trader = %s AND r.run_id IS NULL AND NOT EXISTS (SELECT 1 FROM ai_trader.alarm a JOIN ai_trader.alarm b ON b.trader = a.trader AND b.name = a.name AND b.version > a.version AND b.status = 'removed' WHERE a.alarm_id = r.alarm_id)
    AND NOT (EXISTS (SELECT 1 FROM ai_trader.signal g WHERE g.ring_id = r.ring_id) AND NOT EXISTS (SELECT 1 FROM ai_trader.signal g WHERE g.ring_id = r.ring_id AND g.answer IS NULL))'''


class Desk:
    def __init__(self, pool, worker, caller, clock=time.time, log=lambda event, **f: None):
        self.pool, self.worker, self.caller, self.clock, self.log = pool, worker, caller, clock, log
        self.checked = {}                                   # {alarm id: its coins at their newest candle}, for the page
        self.judged = {}                                    # {(alarm id, coin): the close it was last judged at}
        self.coins = ()                                     # every coin the indicator service reads or is about to (main.py prices)
        self.failed = set()                                 # what does not work now: (trader, part of a look), ('trade', its id)
        self.study, self.sub_agents = Study(self), ()       # sub_agents: those whose task has them divide their research, for the page
        self.off_since = {}                                 # {trader: when its alarms were last judged before this process}

    def now(self):
        return at(self.clock())

    async def alarms(self, trader):
        """its alarms in force, each with `after`: the close from which on it has not been judged. A close before this process began may have passed while nobody looked"""
        async with self.pool.connection() as c:
            async def ask(statement, args):
                return await (await c.execute(statement, args)).fetchall()
            mine = await alarms.standing(ask, trader)
            if mine and trader not in self.off_since:
                r = await self.one(c, 'SELECT coalesce(judged_at, ticked_at) AS at FROM ai_trader.engine WHERE trader = %s', trader)
                self.off_since[trader] = r['at'].timestamp() if r else self.clock()
        out = []
        for a in mine:
            # a coin that was not judged yet (the indicator service reads one after another when it starts) is still asked for from there
            seen = [self.judged.get((a['alarm_id'], t)) for t in a['coins'] or self.coins]
            out.append({**a, 'after': min(seen) if seen and None not in seen else int(max(a['created_at'].timestamp(), self.off_since[trader] - SETTLE_S))})
        return out

    async def look(self, trader, mine=()):
        """`mine`: its alarms in force, those that `checked` has an answer for ring -> the reasons it was called for, or None. An empty slot (never called, no task) has no account and is let be"""
        async with self.pool.connection() as c, c.transaction():
            if not self.caller.connected(trader) and await self.one(c, 'SELECT 1 AS x FROM ai_trader.account WHERE trader = %s', trader) is None:
                return None
            await c.execute('INSERT INTO ai_trader.account (trader, created_at) VALUES (%s, %s) ON CONFLICT DO NOTHING', (trader, self.now()))
            await c.execute('INSERT INTO ai_trader.engine (trader, decision_id) VALUES (%s, coalesce((SELECT max(decision_id) FROM ai_trader.decision WHERE trader = %s), 0)) ON CONFLICT DO NOTHING', (trader, trader))
            acc = await self.one(c, 'SELECT * FROM ai_trader.account WHERE trader = %s', trader)
            eng = await self.one(c, 'SELECT * FROM ai_trader.engine WHERE trader = %s FOR UPDATE', trader)
            why = list(eng['pending'])
            handled = await self.decisions(c, acc, eng, why)
            await self.trades(c, acc, why)
            latest = await self.one(c, LATEST, trader)
            await self.answers(c, trader)
            await self.worth(c, acc)
            await c.execute('UPDATE ai_trader.engine SET ticked_at = %s, decision_id = %s, pending = %s WHERE trader = %s', (self.now(), handled, Jsonb(kept(why[-MOST_REASONS:])), trader))
        self.judged.update(await self.apart(trader, self.ring, {}, acc, mine))              # only what was written: else they are judged again
        asked = await self.apart(trader, self.owner_calls, [], acc)
        return await self.call(acc, eng, latest, why, asked)

    async def apart(self, trader, what, otherwise, *given):
        """one part of a look in a transaction of its own, after the trades are written: whatever goes wrong there undoes itself alone"""
        try:
            async with self.pool.connection() as c, c.transaction():
                got = await what(c, *given)
            self.failed.discard((trader, what.__name__))
            return got
        except Exception as e:  # noqa: BLE001 - the look goes on; said once until it works again
            self.say((trader, what.__name__), 'part_failed', trader=trader, part=what.__name__, error=type(e).__name__, sqlstate=getattr(e, 'sqlstate', None))
            return otherwise

    def say(self, key, event, **f):
        """a failure that lasts is said once"""
        if key not in self.failed:
            self.failed.add(key)
            self.log(event, **f)

    @staticmethod
    async def one(c, statement, *args):
        return await (await c.execute(statement, args)).fetchone()

    # ---- the decisions

    async def decisions(self, c, acc, eng, why):
        rows = await (await c.execute('SELECT d.*, s.name, s.version FROM ai_trader.decision d LEFT JOIN ai_trader.strategy s USING (strategy_id) WHERE d.trader = %s AND d.decision_id > %s ORDER BY d.decision_id',
                                      (acc['trader'], eng['decision_id']))).fetchall()
        for d in rows:
            words, done = 'Nothing to do.', True
            if d['action'] != 'wait':
                try:
                    if self.now() - d['created_at'] > OLD_DECISION:
                        raise rules.NotOpened('the engine saw it more than 30 minutes later, and its price has passed')
                    async with c.transaction():
                        words = await getattr(self, 'left' if d['action'] == 'pass' else d['action'])(c, acc, d)
                except psycopg.OperationalError:
                    raise                                   # the database, not the decision: the whole look is made again
                except Exception as e:  # noqa: BLE001 - this decision alone falls, never the look that follows the other trades
                    if not isinstance(e, rules.NotOpened):
                        self.log('decision_failed', trader=acc['trader'], decision=d['decision_id'], error=type(e).__name__, sqlstate=getattr(e, 'sqlstate', None))
                        e = 'the engine could not carry out its figures'
                    words, done = f'Not done: {e}.', False
                    why.append(f'Your decision {d["decision_id"]} ({d["action"]} {d["ticker"]}) was not carried out: {e}')
                if d['action'] in ('open', 'pass'):
                    await self.answer(c, d)
            await c.execute('INSERT INTO ai_trader.handled (decision_id, trader, done, words) VALUES (%s, %s, %s, %s)', (d['decision_id'], acc['trader'], done, words[:500]))
        return rows[-1]['decision_id'] if rows else eng['decision_id']

    async def left(self, c, acc, d):
        return 'Written down as left.'

    async def answer(self, c, d):
        """a chance that was taken or left is one row of ai_trader.signal: the one it answers, or one of its own where the AI saw it itself. An entry that could not be carried out was taken all the same: the rule is followed, not the account"""
        said = ('taken' if d['action'] == 'open' else 'passed', d['why_not'], d['decision_id'], d['created_at'])
        if d['signal_id']:
            await c.execute('UPDATE ai_trader.signal SET answer = %s, why_not = %s, decision_id = %s, answered_at = %s WHERE signal_id = %s AND trader = %s AND answer IS NULL', (*said, d['signal_id'], d['trader']))
            return
        stop, target = d['stop_distance'] or (d['stop'] and abs(d['price'] - d['stop'])), d['target_distance'] or (d['target'] and abs(d['target'] - d['price']))
        await c.execute('''INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, stop_distance, target_distance, hold_hours, answer, why_not, decision_id, answered_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, (SELECT hold_hours FROM ai_trader.strategy WHERE strategy_id = %s), %s, %s, %s, %s)''',
                        (d['trader'], d['strategy_id'], d['ticker'], d['side'], d['timeframe'] or '5m', d['candle_closed_at'], stop, target, d['strategy_id'], *said))

    async def held(self, c, trader, ticker):
        return await self.one(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND ticker = %s AND status IN ('entering', 'open')", trader, ticker)

    async def lost_today(self, c, acc, until):
        """the results of the WIB day of `until` that were closed by then, and the balance that day began with"""
        begin = midnight(until)
        r = await self.one(c, 'SELECT coalesce(sum(result_usd) FILTER (WHERE ended_at >= %s AND ended_at <= %s), 0) AS today, coalesce(sum(result_usd) FILTER (WHERE ended_at < %s), 0) AS before FROM ai_trader.trade WHERE trader = %s AND status = %s',
                           begin, until, begin, acc['trader'], 'closed')
        return r['today'], acc['start_balance'] + r['before']

    async def may_open(self, c, acc, until):
        """what may have changed between a decision and its candle, as it stood at `until`: a loss that came later stops no entry before it"""
        if acc['paused']:
            raise rules.NotOpened('trading is paused by the owner')
        today, began = await self.lost_today(c, acc, until)
        if today <= -began * acc['day_loss_pct'] / 100:
            raise rules.NotOpened(f'today\'s loss of {usd(-today)} reached the daily limit of {acc["day_loss_pct"]:g}%; no new position until midnight WIB')

    async def open(self, c, acc, d):
        await self.may_open(c, acc, self.now())
        if await self.held(c, acc['trader'], d['ticker']):
            raise rules.NotOpened(f'there is an open position in {d["ticker"]} already; close or adjust that one')
        n = (await self.one(c, "SELECT count(*) AS n FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open')", acc['trader']))['n']
        if n >= acc['max_open']:
            raise rules.NotOpened(f'{n} positions are open, the most allowed')
        # the newest test of the rule it uses, on this coin: a test that held on another coin or for another rule is not its own
        test = await self.one(c, '''SELECT x.verdict FROM ai_trader.strategy s CROSS JOIN LATERAL unnest(s.experiments, s.experiment_rules) AS e(id, rule) JOIN ai_trader.experiment_coin x ON x.experiment_id = e.id AND x.rule = coalesce(e.rule, '')
            WHERE s.strategy_id = %s AND x.ticker = %s ORDER BY x.experiment_id DESC LIMIT 1''', d['strategy_id'], d['ticker'])
        tested = test is not None and test['verdict'] == 'supported'
        if acc['must_be_tested'] and not tested:
            raise rules.NotOpened(f'no test of its strategy held on {d["ticker"]}, and the owner asks for one')
        risk = min(d['risk_pct'], acc['risk_pct'])
        await c.execute('''INSERT INTO ai_trader.trade (trader, decision_id, created_at, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, target) VALUES (%s, %s, %s, %s, %s, %s, %s, 'entering', %s, %s, %s, %s)''',
                        (acc['trader'], d['decision_id'], d['created_at'], d['ticker'], d['side'], d['strategy_id'], tested, risk, d['stop'], d['stop'], d['target']))
        return f'Goes in at the open of the next 5-minute candle, with {risk:g}% at risk.'

    async def close(self, c, acc, d):
        t = await self.held(c, acc['trader'], d['ticker'])
        if t is None:
            raise rules.NotOpened(f'there is no open position in {d["ticker"]}')
        if t['status'] == 'entering' and d['created_at'] < first_open(t['created_at']):
            await c.execute("UPDATE ai_trader.trade SET status = 'not_entered', not_entered = 'taken back by the AI before its candle' WHERE trade_id = %s", (t['trade_id'],))
            return 'Taken back before it was entered.'
        await c.execute('UPDATE ai_trader.trade SET close_from = coalesce(close_from, %s), by_rule = %s WHERE trade_id = %s', (d['created_at'], d['by_rule'], t['trade_id']))
        return 'Closed at the open of the next 5-minute candle' + {True: ', as the rules of its strategy say.', False: ', outside the rules of its strategy.'}.get(d['by_rule'], '.')

    async def adjust(self, c, acc, d):
        t = await self.held(c, acc['trader'], d['ticker'])
        if t is None:
            raise rules.NotOpened(f'there is no open position in {d["ticker"]}')
        stop, target, now = d['stop'] or t['stop'], d['target'] or t['target'], d['price']
        if rules.sign(t['side']) * (stop - t['stop']) < 0:
            raise rules.NotOpened(f'a stop may only move towards the price: {price(stop)} would risk more than {price(t["stop"])}')
        if rules.past(t['side'], now, stop, target):
            raise rules.NotOpened(f'at a price of {price(now)} that stop or target is passed already')
        await c.execute('UPDATE ai_trader.trade SET stop = %s, target = %s WHERE trade_id = %s', (stop, target, t['trade_id']))
        return f'Stop {price(stop)}' + (f', target {price(target)}' if target else ', no target') + ', from the open of the next 5-minute candle.'

    async def levels(self, c, trades):
        """{trade: [(from which candle, stop, target)]}: a moved stop or target holds from the first candle that opens after the decision, never for prices from before it. Read from the decisions themselves"""
        out = {}
        for t in trades:
            first, d = await self.one(c, 'SELECT target, stop_distance, target_distance FROM ai_trader.decision WHERE decision_id = %s', t['decision_id']), rules.sign(t['side'])
            t['far'] = first['stop_distance'] and -d * first['stop_distance'], first['target_distance'] and d * first['target_distance']       # from the price it goes in at; None: where the decision put it
            steps = [(t['created_at'], t['first_stop'], t['entry'] + t['far'][1] if t['entry'] and t['far'][1] else first['target'])]
            for d in await (await c.execute("SELECT d.created_at, d.stop, d.target FROM ai_trader.decision d JOIN ai_trader.handled h USING (decision_id) WHERE d.trader = %s AND d.ticker = %s AND d.action = 'adjust' AND h.done "
                                            'AND d.decision_id > %s ORDER BY d.decision_id', (t['trader'], t['ticker'], t['decision_id']))).fetchall():
                steps.append((first_open(d['created_at']), d['stop'] or steps[-1][1], d['target'] or steps[-1][2]))
            out[t['trade_id']] = steps
        return out

    # ---- the trades

    async def balance(self, c, acc):
        return acc['start_balance'] + (await self.one(c, "SELECT coalesce(sum(result_usd), 0) AS v FROM ai_trader.trade WHERE trader = %s AND status = 'closed'", acc['trader']))['v']

    async def trades(self, c, acc, why):
        rows = await (await c.execute("SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') ORDER BY trade_id FOR UPDATE", (acc['trader'],))).fetchall()
        levels = await self.levels(c, rows)
        for t in rows:
            said = []
            try:
                async with c.transaction():                 # one trade that cannot be followed holds up no other
                    await self.follow(c, acc, t, levels[t['trade_id']], said)
            except psycopg.OperationalError:
                raise
            except Exception as e:  # noqa: BLE001
                self.say(('trade', t['trade_id']), 'trade_failed', trade=t['trade_id'], ticker=t['ticker'], error=type(e).__name__, sqlstate=getattr(e, 'sqlstate', None))
            else:
                why += said

    async def follow(self, c, acc, t, levels, why):
        # the candles that opened since the decision (its first one begins the trade), or since the last one read
        begin = t['read_to'] or first_open(t['created_at'])
        if self.now() < begin + STEP:
            return
        try:
            candles = await self.candles(t['ticker'], begin)
        except Unavailable as e:                            # it is followed from the same candle when it can be read
            self.say(('trade', t['trade_id']), 'trade_not_followed', trade=t['trade_id'], ticker=t['ticker'], why=str(e)[:200])
            candles = []
        else:
            self.failed.discard(('trade', t['trade_id']))
        for k in candles:
            first = t['status'] == 'entering'
            if first and k['at'] - begin > ENTER_WITHIN - STEP:
                break
            if first and any(t['far']):
                since, stop, target = levels[0]
                levels[0] = since, k['open'] + t['far'][0] if t['far'][0] else stop, k['open'] + t['far'][1] if t['far'][1] else target
            t['stop'], t['target'] = next((stop, target) for since, stop, target in reversed(levels) if since <= k['at'])
            if first and not await self.enter(c, acc, t, k, why, levels[0][1]):
                break
            if await self.step(c, t, k, first, why):
                break
        if t['status'] == 'entering' and self.now() - begin > ENTER_WITHIN:
            await self.drop(c, t, 'no candle of the coin came within 30 minutes', why)
        elif t['status'] == 'open' and t['close_from'] and self.coins and t['ticker'] not in self.coins and self.now() - max(begin, t['close_from']) > GONE:
            await self.end(c, t, t['price'], 'ai', begin, begin, why)
            why.append(f'Your {t["side"]} in {t["ticker"]} was closed at the last price known, {price(t["price"])}: the coin is not read any more since {begin:%d %b %H:%M} UTC')

    async def candles(self, ticker, begin):
        """the closed candles from `begin` on. A candle's funding rate comes after its price, and none is lost: until it is there the last one known stands for it"""
        n = int((self.now() - begin).total_seconds() // 300) + 2 + RATES
        h = await self.worker.history(ticker, '5m', ['dv_funding'], n)
        rates, rate = h['columns'].get('dv_funding.rate') or [None] * len(h['t']), None
        out = []
        for i, t in enumerate(h['t']):
            rate = rate if rates[i] is None else rates[i]
            if at(t) >= begin:
                out.append({'at': at(t), 'open': h['open'][i], 'high': h['high'][i], 'low': h['low'][i], 'close': h['close'][i], 'rate': rate})
        return out

    async def drop(self, c, t, words, why):
        t['status'] = 'not_entered'
        await c.execute("UPDATE ai_trader.trade SET status = 'not_entered', not_entered = %s WHERE trade_id = %s", (words[:300], t['trade_id']))
        why.append(f'Your {t["side"]} in {t["ticker"]} was not entered: {words}')

    async def enter(self, c, acc, t, k, why, first_stop):
        gone = rules.past(t['side'], k['open'], t['stop'], t['target'])
        if gone:
            await self.drop(c, t, f'the candle after your decision opened at {price(k["open"])}, past the {gone}', why)
            return False
        in_use = (await self.one(c, "SELECT coalesce(sum(quantity * coalesce(price, entry)), 0) AS v FROM ai_trader.trade WHERE trader = %s AND status = 'open'", acc['trader']))['v']
        try:
            await self.may_open(c, acc, k['at'])
            q, risk, leverage = rules.sized(await self.balance(c, acc), t['risk_pct'], k['open'], t['stop'], in_use, acc['max_leverage'])
        except rules.NotOpened as e:
            await self.drop(c, t, str(e), why)
            return False
        t.update(status='open', entry=k['open'], entry_at=k['at'], quantity=q, risk_usd=risk, leverage=leverage)
        t['first_stop'] = first_stop
        await c.execute("UPDATE ai_trader.trade SET status = 'open', entry = %s, entry_at = %s, quantity = %s, risk_usd = %s, leverage = %s, price = %s, read_to = %s, stop = %s, first_stop = %s, target = %s WHERE trade_id = %s",
                        (k['open'], k['at'], q, risk, leverage, k['open'], k['at'], t['stop'], first_stop, t['target'], t['trade_id']))
        return True

    async def step(self, c, t, k, first, why):
        """one closed candle of an open trade -> whether it ended there"""
        asked = t['close_from'] is not None and k['at'] >= t['close_from'] and not first
        end = (k['open'], 'ai') if asked and rules.past(t['side'], k['open'], t['stop'], t['target']) is None else rules.through(t['side'], t['stop'], t['target'], k, first)
        if end is None:
            t['funding_usd'] += rules.funding(t['side'], t['quantity'], k['close'], k['rate'])
            t['read_to'] = k['at'] + STEP
            await c.execute('UPDATE ai_trader.trade SET funding_usd = %s, price = %s, read_to = %s WHERE trade_id = %s', (t['funding_usd'], k['close'], t['read_to'], t['trade_id']))
            return False
        out, by = end
        await self.end(c, t, out, by, k['at'] if by in ('ai', 'gap') or out == k['open'] else k['at'] + STEP, k['at'] + STEP, why)
        return True

    async def end(self, c, t, out, by, ended, read_to, why):
        fees, dollars, r = rules.result(t['side'], t['quantity'], t['entry'], out, t['funding_usd'], t['risk_usd'])
        # stop and target: those that held in its last candle, not ones set for a candle that never came
        await c.execute("UPDATE ai_trader.trade SET status = 'closed', ended_at = %s, exit = %s, ended_by = %s, price = %s, read_to = %s, fees_usd = %s, result_usd = %s, result_r = %s, stop = %s, target = %s WHERE trade_id = %s",
                        (ended, out, by, out, read_to, fees, dollars, r, t['stop'], t['target'], t['trade_id']))
        t['status'] = 'closed'
        if by != 'ai':
            why.append(f'Your {t["side"]} in {t["ticker"]} ended at {price(out)}: {"the stop" if by != "target" else "the target"} was {"passed at the open" if by == "gap" else "reached"}, {usd(dollars)} ({r:+.2f} R)')

    # ---- its alarms

    def settled(self, a, coins):
        """whether the newest close of an alarm can be judged for all of its coins: one coin is read after another, and the contract follows the price. A coin more than a candle behind is not late but stuck"""
        step = seconds_of(a['timeframe'])
        ends = [k['closes'][-1]['at'] for k in coins]
        newest = max(max(ends), *(e + step for k, e in zip(coins, ends) if k['waits'])) if any(k['waits'] for k in coins) else max(ends)
        return not any(e == newest - step for e in ends) or self.clock() - newest >= SETTLE_S

    async def ring(self, c, acc, mine):
        """An alarm rings for a coin at the close where it became true, and then keeps quiet there. Every close is judged once, in turn. What was true when it was set is not new
        -> {(alarm, coin): the close it was judged at}"""
        fresh = []
        for a in mine:
            coins = [k for k in self.checked.get(str(a['alarm_id']), {}).get('coins', []) if k['closes']]
            if coins and self.settled(a, coins):
                fresh += [(a, k) for k in coins if k['closes'][-1]['at'] > self.judged.get((a['alarm_id'], k['ticker']), 0)]
        if not fresh:
            return {}
        held = {(s['alarm_id'], s['ticker']): s for s in await (await c.execute('SELECT * FROM ai_trader.alarm_state WHERE alarm_id = ANY(%s)', ([a['alarm_id'] for a, _ in fresh],))).fetchall()}
        rang = {}
        for a, k in fresh:
            s = held.get((a['alarm_id'], k['ticker']))
            met, changed, last = (s['met'], s['at'], s['rang_at']) if s else (None, None, None)
            for x in k['closes']:
                closed = at(x['at'])
                if x['at'] <= self.judged.get((a['alarm_id'], k['ticker']), 0) or changed and closed <= changed:
                    continue
                after = closed > a['created_at']
                before = (x['was'] if after else True) if met is None else met
                if x['met'] and not before and after and not acc['paused'] and not (last and closed - last < timedelta(minutes=a['quiet_minutes'])):
                    rang.setdefault((a['alarm_id'], closed), (a, []))[1].append((k['ticker'], x))
                    last = closed
                if x['met'] != met:
                    met, changed = x['met'], closed
            if s is None or (met, changed, last) != (s['met'], s['at'], s['rang_at']):
                await c.execute('''INSERT INTO ai_trader.alarm_state (alarm_id, ticker, met, at, rang_at) VALUES (%s, %s, %s, %s, %s) ON CONFLICT (alarm_id, ticker) DO UPDATE SET met = excluded.met, at = excluded.at, rang_at = excluded.rang_at''',
                                (a['alarm_id'], k['ticker'], met, changed, last))
        await c.execute('UPDATE ai_trader.engine SET judged_at = %s WHERE trader = %s', (self.now(), acc['trader']))
        catalog, over = await self.names() if rang else None, set()
        for (alarm_id, closed), (a, coins) in sorted(rang.items(), key=lambda x: (x[0][1], x[0][0])):
            if alarm_id in over:                            # it was to ring once, and closes were caught up
                continue
            if a['once']:
                over.add(alarm_id)
            if a['strategy_id']:
                await self.signals(c, a, closed, coins, catalog)
                continue
            said = [f'{t.split(":")[1]} ' + ', '.join(f'{alarms.named(q, catalog)} {alarms.number(q, v, catalog)}' for q, v, on in zip(a['conditions'], x['now'], x['each']) if on) for t, x in coins]
            more = f'; also {", ".join(t.split(":")[1] for t, _ in coins[3:])}' if len(coins) > 3 else ''
            words = f'Your alarm "{a["name"]}" rang at the {a["timeframe"]} close of {closed:%d %b %H:%M} UTC: {"; ".join(said[:3])}{more}'[:2000]
            await c.execute('INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words) VALUES (%s, %s, %s, %s::text[]::ai_trader.ticker[], %s)', (alarm_id, acc['trader'], closed, [t for t, _ in coins], words))
        return {(a['alarm_id'], k['ticker']): k['closes'][-1]['at'] for a, k in fresh}

    async def signals(self, c, a, closed, coins, catalog):
        """the entry rule of a strategy came true: one signal a coin, with the figures it was judged on. A coin it holds already is written down and no reason to call it"""
        s = await self.one(c, 'SELECT * FROM ai_trader.strategy WHERE strategy_id = %s', a['strategy_id'])
        e, held = s['entry'], {r['ticker'] for r in await (await c.execute("SELECT ticker::text AS ticker FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open')", (a['trader'],))).fetchall()}
        words, ring = alarms.rule_said(a, catalog), None
        checks = lambda x: [{'words': w, 'met': bool(on), 'now': now, 'beside': beside} for w, on, now, beside in zip(words, x['each'], x['now'], x.get('beside') or [None] * len(words))]      # noqa: E731
        free = [(t, x) for t, x in coins if t not in held]
        if free:
            short = lambda t: t.split(':')[1]              # noqa: E731
            figures = '; '.join(f'{c_["words"]} ({plain(c_["now"], 5)}{"" if c_["beside"] is None else f" beside {plain(c_["beside"], 5)}"})' if c_['now'] is not None else c_['words'] for c_ in checks(free[0][1]))
            told = (f'SIGNAL of your strategy {s["name"]} v{s["version"]}: {e["side"]} {", ".join(short(t) for t, _ in free)}. Its whole entry rule came true at the {a["timeframe"]} close of {closed:%d %b %H:%M} UTC. {short(free[0][0])}: {figures}. '
                    f'Stop {e["stop_atr"]:g} ATR, target {e["target_atr"]:g} ATR from the entry. Answer each coin: submit_decision, or pass_signals and why')[:2000]
            ring = (await self.one(c, 'INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words) VALUES (%s, %s, %s, %s::text[]::ai_trader.ticker[], %s) RETURNING ring_id', a['alarm_id'], a['trader'], closed, [t for t, _ in free], told))['ring_id']
        for t, x in coins:
            mine = t in held
            await c.execute('''INSERT INTO ai_trader.signal (trader, strategy_id, ring_id, ticker, side, timeframe, at, checks, hold_hours, answer, why_not, answered_at) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)''',
                            (a['trader'], s['strategy_id'], None if mine else ring, t, e['side'], a['timeframe'], closed, Jsonb(checks(x)), s['hold_hours'], *(('passed', 'held', self.now()) if mine else (None, None, None))))

    async def untold(self, c, trader):
        """the rings no call was told of yet: the newest in words, how often the ones before rang"""
        rows = await (await c.execute(f'SELECT r.words, a.name FROM ai_trader.alarm_ring r JOIN ai_trader.alarm a USING (alarm_id) WHERE {UNTOLD} ORDER BY r.ring_id DESC', (trader,))).fetchall()
        out = []
        while rows and len(out) < RINGS_TOLD and sum(map(len, out)) + len(rows[0]['words']) <= RINGS_CHARS:
            out.append(rows.pop(0)['words'])
        if rows:
            out.append('Before that, while you could not be called: ' + ', '.join(f'"{n}" rang {k} time{"s" if k > 1 else ""}' for n, k in Counter(r['name'] for r in rows).most_common(20)))
        return out[::-1]

    async def names(self):
        """the catalog, for words; without it an indicator goes by its key"""
        try:
            return await self.worker.catalog()
        except Unavailable:
            return {}

    # ---- what the owner asks for

    async def owner_calls(self, c, acc):
        """the calls due now, oldest first. One whose moment has passed (the AI paused, the engine off) is missed; one that comes back goes on to its next day"""
        now, due = self.now(), []
        for o in await (await c.execute("SELECT * FROM ai_trader.owner_call WHERE trader = %s AND status = 'active' AND due_at <= %s ORDER BY due_at, owner_call_id FOR UPDATE", (acc['trader'], now))).fetchall():
            if acc['paused'] or now - o['due_at'] > OWNER_WITHIN:
                await self.move_on(c, o, 'missed', o['last_run_id'])
            else:
                due.append(o)
        return due

    async def move_on(self, c, o, status, run):
        again = next_due(o['due_at'], o['days'], self.now()) if o['days'] else None
        await c.execute('UPDATE ai_trader.owner_call SET status = %s, due_at = %s, last_run_id = %s WHERE owner_call_id = %s', ('active' if again else status, again or o['due_at'], run, o['owner_call_id']))

    # ---- the calls

    async def answers(self, c, trader):
        now = self.now()
        await c.execute('''UPDATE ai_trader.run r SET state = 'answered', ended_at = d.at FROM (SELECT r2.run_id, min(d.created_at) AS at FROM ai_trader.run r2 JOIN ai_trader.ended d ON d.trader = r2.trader
            AND d.created_at > r2.called_at AND d.created_at < r2.called_at + make_interval(mins => %s) AND NOT EXISTS (SELECT 1 FROM ai_trader.run n WHERE n.trader = r2.trader AND n.state <> 'refused' AND n.called_at > r2.called_at AND n.called_at < d.created_at) WHERE r2.trader = %s AND (r2.state = 'called' OR r2.state = 'silent' AND r2.called_at > %s) GROUP BY r2.run_id) d WHERE d.run_id = r.run_id''',
                        (MOST_SILENCE_MINUTES, trader, now - timedelta(days=1)))
        await c.execute("UPDATE ai_trader.run SET state = 'silent', ended_at = %s WHERE trader = %s AND state = 'called' AND called_at < %s AND NOT EXISTS (SELECT 1 FROM ai_trader.call u WHERE u.trader = %s AND u.created_at > %s)",
                        (now, trader, now - timedelta(minutes=ANSWER_MINUTES), trader, now - TESTING * (2 if trader in self.sub_agents else 1)))

    async def silent(self, c, trader):
        """how many of its newest calls in a row brought nothing, and what the last of them was made for"""
        r = await self.one(c, "SELECT count(*) AS n, (array_agg(reasons ORDER BY run_id DESC))[1] AS reasons FROM ai_trader.run WHERE trader = %s AND state = 'silent' "
                           "AND called_at > coalesce((SELECT max(created_at) FROM ai_trader.ended WHERE trader = %s), '-infinity')", trader, trader)
        return r['n'], r['reasons'] or []

    async def next_check(self, c, acc, latest):
        """when the AI is called even if nothing happens: as long after its last handoff as that asked for; after a call that brought nothing, an hour after that call, then two, four and eight"""
        run = await self.one(c, "SELECT * FROM ai_trader.run WHERE trader = %s AND state <> 'refused' ORDER BY run_id DESC LIMIT 1", acc['trader'])
        if latest is None and run is None:
            return acc['created_at'], FIRST                 # a moment that has passed, whenever the clock is read again
        if run is not None and (latest is None or run['called_at'] > latest['created_at']):
            n, _ = await self.silent(c, acc['trader'])
            return run['called_at'] + timedelta(minutes=min(MOST_SILENCE_MINUTES, AFTER_SILENCE_MINUTES * 2 ** max(0, min(n, 5) - 1))), CARRIED
        m = latest['next_check_minutes'] or acc['rest_minutes']
        return latest['created_at'] + timedelta(minutes=m), f'{m} {PASSED}'

    async def used(self, c, trader):
        """its own calls in the last hour and today (WIB), and whether a call is being answered now: nothing from it yet, or its session still uses the gateway after a decision or its handoff"""
        now = self.now()
        r = await self.one(c, '''SELECT count(*) FILTER (WHERE NOT owner AND called_at > %s) AS hour, count(*) FILTER (WHERE NOT owner AND called_at >= %s) AS day, coalesce(bool_or(state = 'called'), false)
            OR EXISTS (SELECT 1 FROM ai_trader.call u WHERE u.trader = %s AND u.created_at > %s AND u.created_at <= %s) AS thinking
            FROM ai_trader.run WHERE trader = %s AND state <> 'refused' AND called_at > %s''', now - timedelta(hours=1), midnight(now), trader, now - STILL_AT_IT, now, trader, min(now - timedelta(hours=1), midnight(now)) - timedelta(seconds=1))
        return r['hour'], r['day'], r['thinking']

    async def free(self, c, acc, eng, hour, day):
        """from when on it can be called for its own reasons: a limit of an hour or a day that is used up, or Claude that took no call; None: now"""
        now, waits = self.now(), []
        if hour >= acc['calls_per_hour']:
            r = await self.one(c, "SELECT called_at FROM ai_trader.run WHERE trader = %s AND NOT owner AND state <> 'refused' AND called_at > %s ORDER BY called_at DESC OFFSET %s LIMIT 1", acc['trader'], now - timedelta(hours=1), acc['calls_per_hour'] - 1)
            waits.append(r['called_at'] + timedelta(hours=1) if r else now)
        if day >= acc['calls_per_day']:
            waits.append(midnight(now) + timedelta(days=1))
        if eng['hold_until'] and eng['hold_until'] > now:
            waits.append(eng['hold_until'])
        return max(waits, default=None)

    async def call(self, acc, eng, latest, why, asked=()):
        trader, now = acc['trader'], self.now()
        async with self.pool.connection() as c, c.transaction():
            due, words = await self.next_check(c, acc, latest)
            if acc['paused'] or not self.caller.connected(trader):
                return None
            why = [*why, *await self.untold(c, trader)]
            if eng['hold_until'] and eng['hold_until'] > now or not why and not asked and due > now:
                return None
            hour, day, thinking = await self.used(c, trader)
            if thinking or not asked and (hour >= acc['calls_per_hour'] or day >= acc['calls_per_day']):
                return None                                 # it is thinking, or its hour or its day is used up: the reasons wait
            reasons = [*(f'{OWNER}{": " + o["message"] if o["message"] else ""}' for o in asked), *why] or [words]
            silent, before = await self.silent(c, trader)
            if silent:                                      # what it was called for then was never looked at: a stop that was hit, its owner's words
                reasons += [CARRIED] * (CARRIED not in reasons) + [f'You were called for: {x.removeprefix("You were called for: ")}' for x in before if x not in (CARRIED, FIRST) and not x.endswith(PASSED)]
            # written before it is sent: a call that is made is counted, whatever happens to this process
            run = await self.one(c, 'INSERT INTO ai_trader.run (trader, called_at, reasons, owner) VALUES (%s, %s, %s, %s) RETURNING run_id', trader, now, Jsonb(kept(reasons)), bool(asked))
            for o in asked:
                await self.move_on(c, o, 'done', run['run_id'])
            text = await self.told(c, acc, run['run_id'], reasons, 'Your owner asked for it: it uses none of your calls.' if asked else f'Call {hour + 1} of at most {acc["calls_per_hour"]} in an hour, {day + 1} of at most {acc["calls_per_day"]} today.')
        url = held = trouble = None
        try:
            url = await self.caller.call(trader, text)
        except NotTaken as e:
            held, trouble = now + timedelta(seconds=e.hold), str(e)[:300]
        async with self.pool.connection() as c, c.transaction():
            if trouble:
                await c.execute("UPDATE ai_trader.run SET state = 'refused', ended_at = %s, error = %s WHERE run_id = %s", (self.now(), trouble, run['run_id']))
                for o in asked:                             # not made: due as before, and tried again until its hour has passed
                    await c.execute("UPDATE ai_trader.owner_call SET status = 'active', due_at = %s, last_run_id = %s WHERE owner_call_id = %s AND status <> 'removed'", (o['due_at'], o['last_run_id'], o['owner_call_id']))
            else:
                await c.execute(f'UPDATE ai_trader.alarm_ring r SET run_id = %s WHERE {UNTOLD}', (run['run_id'], trader))
                await c.execute('UPDATE ai_trader.run SET session_url = %s WHERE run_id = %s', (url, run['run_id']))
            await c.execute("UPDATE ai_trader.engine SET hold_until = %s, trouble = %s, pending = CASE WHEN %s THEN pending ELSE '[]' END WHERE trader = %s", (held, trouble, trouble is not None, trader))
        return None if trouble else reasons

    async def told(self, c, acc, run, reasons, call):
        """what comes with the call: why, and the account as it stands"""
        rows = await (await c.execute("SELECT t.*, s.hold_hours FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) WHERE t.trader = %s AND t.status IN ('entering', 'open') ORDER BY t.trade_id", (acc['trader'],))).fetchall()
        out = [f'CALL {run}, {self.now():%Y-%m-%d %H:%M} UTC. {call}', 'WHY YOU ARE CALLED', *(f'- {r}' for r in reasons), f'BALANCE {usd(await self.balance(c, acc))}', f'OPEN POSITIONS {len(rows)} of at most {acc["max_open"]}']
        for t in rows:
            out.append(f'- {t["side"]} {t["ticker"]}' + (f': in at {price(t["entry"])}, now {price(t["price"])}, stop {price(t["stop"])}, target {price(t["target"]) if t["target"] else "none"}, {usd(rules.open_value(t["side"], t["quantity"], t["entry"], t["price"], t["funding_usd"]))}'
                                                         + (f'. ITS TIME IS OVER: its strategy holds {t["hold_hours"]} hours at most' if t['hold_hours'] and self.now() - t['entry_at'] >= timedelta(hours=t['hold_hours']) else '')
                                                         if t['status'] == 'open' else ': entered at the next 5-minute candle'))
        return '\n'.join(out)

    # ---- the account's value by the hour, and the room its files take

    async def worth(self, c, acc):
        hour = self.now().replace(minute=0, second=0, microsecond=0)
        if await self.one(c, 'SELECT 1 AS x FROM ai_trader.equity WHERE trader = %s AND at = %s', acc['trader'], hour):
            return
        await c.execute('SELECT ai_trader.make_room(%s, %s)', (acc['trader'], FILES_ROOM))
        rows = await (await c.execute("SELECT * FROM ai_trader.trade WHERE trader = %s AND status = 'open'", (acc['trader'],))).fetchall()
        value = await self.balance(c, acc) + sum(rules.open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd']) for t in rows)
        try:
            btc = (await self.worker.sheet('CRYPTO:BTC', ['5m']))['price']
        except Unavailable:
            btc = None
        await c.execute('INSERT INTO ai_trader.equity (trader, at, value, btc) VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING', (acc['trader'], hour, value, btc))
