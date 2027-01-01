"""One look of the engine at one trader, in this order: its decisions are carried out, its trades are followed candle by candle, its alarms ring, and it is called when there is a reason and its day allows
it, or when its owner asks. Where the entry rule of a strategy comes true the engine goes in itself, by a decision of its own, and the AI is called once the trade is open (the user 2026-12-29: "Kalau Edge
sudah mendeteksi syaratnya dipakai oleh AI, nanti langsung masuk"). Stops, targets and the longest time work whether or not the AI answers. Everything that must hold together is written in one transaction;
a look that fails changes nothing and is made again."""
import json
import time
from collections import Counter
from datetime import datetime, timedelta, timezone

import psycopg
from psycopg.types.json import Jsonb

from .. import alarms
from ..checks import FEE_PCT, HELD_MINUTES, LEAST_REWARD, OWNER, TALKS, WAIT_HEARD_S, laid, reward, seen, waits
from ..reading import plain, seconds_of, stands_at, value_of
from ..worker import Unavailable
from . import rules
from .caller import NotTaken
from .study import Study

WIB, STEP = timezone(timedelta(hours=7)), timedelta(minutes=5)
ANSWER_MINUTES, AFTER_SILENCE_MINUTES = 15, 60              # an AI that has neither handed over nor decided by then gave no answer; called again after this long, twice as long after each further one
MOST_SILENCE_MINUTES = 480
OPENED_S = 180                                              # an AI that was called opens its account within this long, or its owner is told (the user 2026-12-31). Of 223 calls the slowest took 17 s
STILL_AT_IT = timedelta(seconds=90)                         # a session that the engine did not wake (its owner began it by hand) uses the gateway: a call waits this long after the last use
TESTING = timedelta(minutes=60)                             # before that it may work this long in its own shell, or with sub-agents that ask one another, without a word (the user 2026-12-29: the same for all ten)
SETTLE_S = 150                                              # a close is judged for all coins of an alarm at once: those that come later are waited for this long (the contract's last values take 70 s)
MOST_REASONS, MOST_REASON, MOST_BYTES = 20, 400, 9000       # what is kept of the reasons of a call; ai_trader.run holds 10,000 bytes
OWNER_CHARS = 1100                                          # and of its owner's words all of them: they are told again, and its journal shows them
FILES_ROOM = 100 * 1024 * 1024                              # what one AI may keep in files; above it the oldest go
RINGS_TOLD, RINGS_CHARS = 8, 4000                           # the newest rings in a call; the ones before are counted
GONE = timedelta(minutes=30)                                # an entry or a close asked for, of a coin that is not read any more: after this long there is no price to wait for
TALK_CHARS = 14_000                                         # what a new session is given of the talk before it, the newest
POSITIONS_TOLD = 30                                         # of the open positions in a call, the newest; the rest are counted
RATES = 24                                                  # candles before the first one read, for the last known funding rate: the one of the newest candle comes after its price
SHIFT_TF, SHIFT_FROM, SHIFT_FUTURES, SHIFT_AGAIN = '15m', 3, 2, timedelta(hours=2)          # `shifts`. Measured on 17 trades of 28 to 30 Dec 2026: 6 calls a day for a position; without the two hours 14, at 2 deviations about 20
SHIFT_TOLD, SHIFT_CHARS, SHIFTED = 10, 1100, 'UNUSUAL CHANGE'
# Off: an AI decides when it is called, by the alarms it sets; one condition is enough. The three indicators at once were never the user's (2026-12-31: "AI bebas mau dipanggil kapanpun, tergantung view AI mengenai sebuah kondisi";
# "Panggilan otomatis Edge. Dinonaktifkan dulu saja"). To have it back: True here, and the sentences about UNUSUAL CHANGE in app/tools.py and task/common.md (the commit that turned it off holds them)
SHIFT_ON = False
AT_ONCE = timedelta(seconds=60)                            # EDGE goes in at the price it decided at, not at the open of the next 5 minutes (the user 2026-12-31: "EDGE langsung masuk", all ten). Later than this that price is no longer the market's: then the next candle is waited for
AGAIN = 2                                                  # a trade near its stop or target calls its AI again once the price had gone so many times as far as the AI asked to be called at (the user 2026-12-31: "kalau harga sempat menjauh dua kali jarak itu")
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


def in_time(now, closed):
    """whether what is decided at `now` still goes in at the candle a signal of the close `closed` goes in at. The one gate of an entry EDGE makes by itself, whatever kept it: the engine, the indicator service, a feed or the database (the user
    2026-12-30: "assume mesin edge digunakan real time for trading, maka pasti projected P&L akan gerak dan tidak akurat?", then "Ok gas"). A later price is not the one its rule was tested at"""
    return first_open(now) <= closed + STEP


def kept(reasons):
    """the reasons as ai_trader.run keeps them: never longer than its column, whatever anybody wrote; the AI is told them whole"""
    out = []
    for r in reasons[:MOST_REASONS]:
        most = OWNER_CHARS if OWNER in r[:60] else SHIFT_CHARS if r.startswith(SHIFTED) else MOST_REASON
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


def away(now, level):
    """how far a price is from a level, % of the price"""
    return 100 * abs(now - level) / now if level else float('inf')


def until(t):
    """how long an order waits"""
    return f' until {t["enter_until"]:%d %b %H:%M} UTC' if t['enter_until'] else ' until you take it back'


# what ended its last call, and when it wants the next one
LATEST = 'SELECT * FROM ai_trader.ended WHERE trader = %s ORDER BY created_at DESC LIMIT 1'


# the rings no call was told of yet. One whose alarm the AI took away since is no reason to call it: what it was to say, the AI does not want to hear any more. Nor is one whose signals it answered already, in the call it came during
UNTOLD = '''r.trader = %s AND r.run_id IS NULL AND NOT EXISTS (SELECT 1 FROM ai_trader.alarm a JOIN ai_trader.alarm b ON b.trader = a.trader AND b.name = a.name AND b.version > a.version AND b.status = 'removed' WHERE a.alarm_id = r.alarm_id)
    AND NOT (EXISTS (SELECT 1 FROM ai_trader.signal g WHERE g.ring_id = r.ring_id) AND NOT EXISTS (SELECT 1 FROM ai_trader.signal g WHERE g.ring_id = r.ring_id AND g.answer IS NULL))'''


def heard(closes):
    """the close a coin counts as judged at, of those that were. The newest at which a figure of the rule is still missing is asked for again until the next one comes: open interest that came later than it is waited for once cost
    the close its signal. An older one that nobody can judge is let be"""
    last = closes[-1]
    return last['at'] if last['met'] or last.get('known', True) else last['at'] - 1


class Desk:
    def __init__(self, pool, worker, caller, clock=time.time, log=lambda event, **f: None):
        self.pool, self.worker, self.caller, self.clock, self.log = pool, worker, caller, clock, log
        self.checked = {}                                   # {alarm id: its coins at their newest candle}, for the page
        self.judged = {}                                    # {(alarm id, coin): the close it was last judged at}
        self.coins = ()                                     # every coin the indicator service reads or is about to (main.py prices)
        self.newest = {}                                    # {coin: when its newest 5-minute candle closed}
        self.held_back = {}                                 # {strategy: {coin: what it lacks}}: launched coins that no longer meet the least figures by EDGE's newest count (replay.py lays it here)
        self.held_rules = {}                                # {(its AI, its name): the same with the rule it was counted for}: a version saved since goes by it (`held_on`)
        self.shifted = {}                                   # {coin that is held: what became very unusual at its newest 15-minute close} (main.py shifted)
        self.failed = set()                                 # what does not work now: (trader, part of a look), ('trade', its id)
        self.study, self.sub_agents = Study(self), ()       # sub_agents: those whose task has them divide their research, for the page
        self.off_since = {}                                 # {trader: when its alarms were last judged before this process}

    def now(self):
        return at(self.clock())

    async def alarms(self, trader):
        """its alarms in force, each with `after`: the close from which on it has not been judged. A close before this process began may have passed while nobody looked.
        None of an AI that rests: nobody is called for it and it goes in nowhere, so nothing is judged for it (the user 2027-01-01: "Disable worker atas permintaan mereka untuk dibangunkan"). When it goes on, what came true meanwhile is no new signal (`signals`, not_new)"""
        async with self.pool.connection() as c:
            async def ask(statement, args):
                return await (await c.execute(statement, args)).fetchall()
            if (await self.one(c, 'SELECT paused FROM ai_trader.account WHERE trader = %s', trader) or {}).get('paused'):
                return []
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
            try:
                async with c.transaction():                 # what calls its AI beside a trade holds up none
                    await self.shifts(c, acc, why)
                self.failed.discard((trader, 'shifts'))
            except psycopg.OperationalError:
                raise
            except Exception as e:  # noqa: BLE001
                self.say((trader, 'shifts'), 'part_failed', trader=trader, part='shifts', error=type(e).__name__, sqlstate=getattr(e, 'sqlstate', None))
            latest = await self.one(c, LATEST, trader)
            await c.execute('UPDATE ai_trader.engine SET ticked_at = %s, decision_id = %s, pending = %s WHERE trader = %s', (self.now(), handled, Jsonb(kept(why[-MOST_REASONS:])), trader))
        # what is not a trade comes after them, each by itself: the hourly row of the account once held up every stop when it could not be read (audit 2026-12-30)
        await self.apart(trader, self.answers, None, trader)
        await self.apart(trader, self.worth, None, acc)
        self.judged.update(await self.apart(trader, self.ring, {}, acc, mine))              # only what was written: else they are judged again
        asked = await self.apart(trader, self.owner_calls, [], acc)
        return await self.call(acc, eng, latest, why, asked, await self.apart(trader, self.unread, [], trader))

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
        rows = await (await c.execute('SELECT d.*, s.name, s.version FROM ai_trader.decision d LEFT JOIN ai_trader.strategy s USING (strategy_id) WHERE d.trader = %s AND (d.decision_id > %s OR d.created_at > %s AND d.decision_id > %s - 100 AND NOT EXISTS (SELECT 1 FROM ai_trader.handled h WHERE h.decision_id = d.decision_id)) ORDER BY d.decision_id',
                                      (acc['trader'], eng['decision_id'], self.now() - timedelta(minutes=10), eng['decision_id']))).fetchall()          # a number that was written after a higher one was read is not lost
        for d in rows:
            words, done = 'Nothing to do.', True
            if d['action'] != 'wait':
                try:
                    async with c.transaction():
                        words = await getattr(self, 'left' if d['action'] == 'pass' else d['action'])(c, acc, d)
                except psycopg.OperationalError:
                    raise                                   # the database, not the decision: the whole look is made again
                except rules.TooLate as e:                  # its signal is one that was left, and nobody is called for it
                    words, done = f'Not done: {e}.', False
                    await c.execute("UPDATE ai_trader.signal SET answer = 'passed', why_not = 'edge_late', decision_id = NULL WHERE signal_id = %s", (d['signal_id'],))
                except Exception as e:  # noqa: BLE001 - this decision alone falls, never the look that follows the other trades
                    if not isinstance(e, rules.NotOpened):
                        self.log('decision_failed', trader=acc['trader'], decision=d['decision_id'], error=type(e).__name__, sqlstate=getattr(e, 'sqlstate', None))
                        e = 'the engine could not carry out its figures'
                    words, done = f'Not done: {e}.', False
                    why.append(f'Your decision {d["decision_id"]} ({d["action"]} {d["ticker"]}) was not carried out: {e}')
                if d['action'] in ('open', 'pass') and not d['enter_at']:                       # an order that waits is no chance of this moment: the trade it becomes stands for itself
                    await self.answer(c, d)
            await c.execute('INSERT INTO ai_trader.handled (decision_id, trader, done, words) VALUES (%s, %s, %s, %s)', (d['decision_id'], acc['trader'], done, words[:500]))
        return max(rows[-1]['decision_id'], eng['decision_id']) if rows else eng['decision_id']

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
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, coalesce(%s, (SELECT hold_hours FROM ai_trader.strategy WHERE strategy_id = %s)), %s, %s, %s, %s)''',
                        (d['trader'], d['strategy_id'], d['ticker'], d['side'], d['timeframe'] or '5m', d['candle_closed_at'], stop, target, d['hold_hours'], d['strategy_id'], *said))

    async def trade_of(self, c, d):
        """the trade a close or an adjust means: by its number; without one the only trade of that coin that is alive"""
        t = await self.one(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') AND (trade_id = %s OR %s::bigint IS NULL AND ticker = %s) ORDER BY trade_id DESC LIMIT 1", d['trader'], d['trade_id'], d['trade_id'], d['ticker'])
        if t is None:
            raise rules.NotOpened(f'trade {d["trade_id"]} is over already' if d['trade_id'] else f'there is no open position in {d["ticker"]}')
        return t

    async def open(self, c, acc, d):
        """the owner's list says what may stop an entry; here it is the owner's Pause alone, and at its candle the leverage of all positions together (enter)"""
        if d['by_edge'] and not in_time(self.now(), d['candle_closed_at']):
            raise rules.TooLate('EDGE could not go in within 5 minutes of the close')
        if acc['paused']:
            raise rules.NotOpened('trading is paused by the owner')
        # the newest test of the rule it uses, on this coin: a test that held on another coin or for another rule is not its own
        test = await self.one(c, '''SELECT x.verdict FROM ai_trader.strategy s CROSS JOIN LATERAL unnest(s.experiments, s.experiment_rules) AS e(id, rule) JOIN ai_trader.experiment_coin x ON x.experiment_id = e.id AND x.rule = coalesce(e.rule, '')
            WHERE s.strategy_id = %s AND x.ticker = %s ORDER BY x.experiment_id DESC LIMIT 1''', d['strategy_id'], d['ticker'])
        s = await self.one(c, 'SELECT hold_hours FROM ai_trader.strategy WHERE strategy_id = %s', d['strategy_id'])
        hours = min(d['hold_hours'] or s['hold_hours'] or acc['hold_hours'], acc['hold_hours'])       # a point its AI had counted has a time of its own
        await c.execute('''INSERT INTO ai_trader.trade (trader, decision_id, created_at, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, target, hold_hours, near_stop_pct, near_target_pct, enter_at, enter_until) VALUES (%s, %s, %s, %s, %s, %s, %s, 'entering', %s, %s, %s, %s, %s, %s, %s, %s, %s)''',
                        (acc['trader'], d['decision_id'], d['created_at'], d['ticker'], d['side'], d['strategy_id'], test is not None and test['verdict'] == 'supported', min(d['risk_pct'], acc['risk_pct']), d['stop'], d['stop'], d['target'], hours, d['near_stop_pct'], d['near_target_pct'], d['enter_at'], d['enter_until']))
        if d['enter_at']:
            return f'Waits for {price(d["enter_at"])}{until(d)}; closed {hours} hours after it went in at the latest.'
        return f'Goes in at {"the price of this moment" if d["by_edge"] else "the open of the next 5-minute candle"}; closed after {hours} hours at the latest.'

    async def close(self, c, acc, d):
        t = await self.trade_of(c, d)
        if waits(t):                                        # as a stop that is moved: from the first candle that opens after the decision
            await c.execute('UPDATE ai_trader.trade SET close_from = coalesce(close_from, %s) WHERE trade_id = %s', (d['created_at'], t['trade_id']))
            return f'Taken back: from the next 5-minute candle on it waits for {price(t["enter_at"])} no longer.'
        if t['status'] == 'entering' and d['created_at'] < first_open(t['created_at']):
            await c.execute("UPDATE ai_trader.trade SET status = 'not_entered', not_entered = 'taken back by the AI before its candle' WHERE trade_id = %s", (t['trade_id'],))
            return 'Taken back before it was entered.'
        await c.execute('UPDATE ai_trader.trade SET close_from = coalesce(close_from, %s), by_rule = %s WHERE trade_id = %s', (d['created_at'], d['by_rule'], t['trade_id']))
        return 'Closed at the open of the next 5-minute candle' + {True: ', as the rules of its strategy say.', False: ', outside the rules of its strategy.'}.get(d['by_rule'], '.')

    async def adjust(self, c, acc, d):
        t = await self.trade_of(c, d)
        stop, target, now = d['stop'] or t['stop'], d['target'] or t['target'], t['enter_at'] if waits(t) else d['price']
        most = rules.moved_too_far(t['side'], t['quantity'], t['entry'], t['stop'], stop, await self.balance(c, acc) * acc['risk_pct'] / 100) if t['status'] == 'open' else None        # before it goes in its size follows from the stop
        if most:
            raise rules.NotOpened(f'at a stop of {price(stop)} it would lose more than {acc["risk_pct"]:g}% of the balance; the farthest is {price(most)}')
        if (d['stop'] or d['target']) and rules.past(t['side'], now, stop, target):
            raise rules.NotOpened(f'at a price of {price(now)} that stop or target is passed already')
        near = [t[k] if d[k] is None else d[k] for k in ('near_stop_pct', 'near_target_pct')]
        # moved, or asked for at another distance: told is what is so there
        told = [t[f'near_{k}_told'] and ((level, pct) == (t[k], t[f'near_{k}_pct']) or bool(pct) and away(now, level) <= pct) for k, level, pct in zip(('stop', 'target'), (stop, target), near)]
        await c.execute('UPDATE ai_trader.trade SET stop = %s, target = %s, near_stop_pct = %s, near_target_pct = %s, near_stop_told = %s, near_target_told = %s WHERE trade_id = %s', (stop, target, *near, *told, t['trade_id']))
        return f'Stop {price(stop)}' + (f', target {price(target)}' if target else ', no target') + ', from the open of the next 5-minute candle.' + ''.join(f' You are called when the price is {v:g}% from its {w}.' for w, v in zip(('stop', 'target'), near) if v)

    async def levels(self, c, t):
        """[(from which candle, stop, target)]: a moved stop or target holds from the first candle that opens after the decision, never for prices from before it. Read from the decisions themselves. What an adjust did not name is None: it stays as it was,
        also where it is laid only when the trade goes in"""
        first, d = await self.one(c, 'SELECT price, target, stop_distance, target_distance, by_edge FROM ai_trader.decision WHERE decision_id = %s', t['decision_id']), rules.sign(t['side'])
        t['before'], t['by_edge'] = first['price'], first['by_edge']            # the price it was given at
        t['far'] = first['stop_distance'] and -d * first['stop_distance'], first['target_distance'] and d * first['target_distance']       # from the price it goes in at; None: where the decision put it
        moved = await (await c.execute("SELECT d.created_at, d.stop, d.target FROM ai_trader.decision d JOIN ai_trader.handled h USING (decision_id) WHERE d.trade_id = %s AND d.action = 'adjust' AND h.done ORDER BY d.decision_id", (t['trade_id'],))).fetchall()
        return [(t['created_at'], t['first_stop'], t['entry'] + t['far'][1] if t['entry'] and t['far'][1] else first['target']), *((first_open(m['created_at']), m['stop'], m['target']) for m in moved)]

    @staticmethod
    def held(levels, when):
        """the stop and the target that hold for the candle that opens at `when`"""
        _, stop, target = levels[0]
        for since, s, g in levels[1:]:
            if since <= when:
                stop, target = s or stop, g or target
        return stop, target

    # ---- the trades

    async def balance(self, c, acc):
        return acc['start_balance'] + (await self.one(c, "SELECT coalesce(sum(result_usd), 0) AS v FROM ai_trader.trade WHERE trader = %s AND status = 'closed'", acc['trader']))['v']

    async def trades(self, c, acc, why):
        # NO KEY: a close or an adjust that its AI writes meanwhile names the trade and is not kept waiting (audit 2026-12-30: it was refused while the candles were asked for)
        rows = await (await c.execute("SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') ORDER BY trade_id FOR NO KEY UPDATE", (acc['trader'],))).fetchall()
        for t in rows:
            said = []
            try:
                async with c.transaction():                 # one trade that cannot be followed holds up no other
                    await self.follow(c, acc, t, await self.levels(c, t), said)
            except psycopg.OperationalError:
                raise
            except Exception as e:  # noqa: BLE001
                self.say(('trade', t['trade_id']), 'trade_failed', trade=t['trade_id'], ticker=t['ticker'], error=type(e).__name__, sqlstate=getattr(e, 'sqlstate', None))
            else:
                why += said

    async def shifts(self, c, acc, why):
        """its AI is called when SHIFT_FROM indicators or more of a coin it holds became very unusual at one 15-minute close, SHIFT_FUTURES of them futures or spot figures, SHIFT_AGAIN apart at least for a position (the user 2026-12-30: "harus ensure setiap
        pemeriksaan itu triggernya jelas. Boleh masukkan kriteria tidak biasa sebagai trigger"). `shifted`: what the indicator service said of the newest close (main.py shifted). The first call names every trade on that coin"""
        rows = await (await c.execute("SELECT trade_id, ticker::text AS ticker, side, entry_at, shift_at FROM ai_trader.trade WHERE trader = %s AND status = 'open' AND ticker = ANY(%s) ORDER BY trade_id FOR NO KEY UPDATE", (acc['trader'], list(self.shifted)))).fetchall()
        for ticker in dict.fromkeys(t['ticker'] for t in rows):
            x, those = self.shifted[ticker], [t for t in rows if t['ticker'] == ticker and t['entry_at'] < at(self.shifted[ticker]['at'])]
            closed, new = at(x['at']), x['became']
            if len(new) < SHIFT_FROM or sum(k['source'] == 'contract' for k in new) < SHIFT_FUTURES or all(t['shift_at'] and closed - t['shift_at'] < SHIFT_AGAIN for t in those):
                continue
            catalog = await self.names()
            said = [alarms.named(k, catalog) + (f' {k["sd"]:+.1f} sd, p{k["pct"]:g}' if k['sd'] is not None else '') for k in sorted(new, key=lambda k: k['source'] != 'contract')]
            why.append(f'{SHIFTED} in {ticker} at the {SHIFT_TF} close of {closed:%d %b %H:%M} UTC, where you hold {", ".join(f"trade {t["trade_id"]} ({t["side"]})" for t in those)}: {len(new)} indicators became very unusual there that were not a candle before: '
                       f'{"; ".join(said[:SHIFT_TOLD])}{f"; and {len(said) - SHIFT_TOLD} more" if len(said) > SHIFT_TOLD else ""}. What does it change for the idea of the trade, its target and its stop?')
            await c.execute('UPDATE ai_trader.trade SET shift_at = %s WHERE trade_id = ANY(%s)', (closed, [t['trade_id'] for t in those]))

    async def follow(self, c, acc, t, levels, why):
        # the candles that opened since the decision (its first one begins the trade), or since the last one read
        if t['status'] == 'entering' and t['by_edge'] and self.now() - t['created_at'] <= AT_ONCE:
            t['stop'], t['target'] = self.held(levels, t['created_at'])
            await self.enter(c, acc, t, {'at': t['created_at']}, t['before'], why, t['stop'])
            return                                          # the candle that runs is followed from its close on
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
            first, entry = t['status'] == 'entering', k['open']
            if waits(t):
                over = 'taken back by the AI' if t['close_from'] and k['at'] >= t['close_from'] else f'the price did not come to {price(t["enter_at"])} in the time you gave it' if t['enter_until'] and k['at'] >= t['enter_until'] else None
                if over:
                    await self.drop(c, t, over, [] if t['close_from'] and k['at'] >= t['close_from'] else why)
                    break
                entry = rules.touched(t['enter_at'], t['before'], k)
                if entry is None:
                    t['read_to'] = k['at'] + STEP
                    await c.execute('UPDATE ai_trader.trade SET price = %s, read_to = %s WHERE trade_id = %s', (k['close'], t['read_to'], t['trade_id']))
                    continue
            if first and any(t['far']):
                since, stop, target = levels[0]
                levels[0] = since, entry + t['far'][0] if t['far'][0] else stop, entry + t['far'][1] if t['far'][1] else target
            t['stop'], t['target'] = self.held(levels, k['at'])
            if first and not await self.enter(c, acc, t, k, entry, why, levels[0][1] if t['enter_at'] is None else t['stop']):       # the stop an order was given last is its first as a position
                break
            if await self.step(c, t, k, first, why, entry):
                break
        gone = self.coins and t['ticker'] not in self.coins
        if t['status'] == 'entering' and gone and self.now() - begin > GONE:                                # else its candle is waited for, however long: a coin nobody trades has none
            await self.drop(c, t, 'the coin is not read any more', why)
        elif t['status'] == 'open' and t['close_from'] and gone and self.now() - max(begin, t['close_from']) > GONE:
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
        why.append(f'Trade {t["trade_id"]}, your {t["side"]} in {t["ticker"]}, was not entered: {words}')

    async def enter(self, c, acc, t, k, entry, why, first_stop):
        gone = rules.past(t['side'], entry, t['stop'], t['target'])
        if gone:
            await self.drop(c, t, f'{"a candle" if t["enter_at"] else "the candle after your decision"} opened at {price(entry)}, past the {gone}', why)
            return False
        in_use = (await self.one(c, "SELECT coalesce(sum(quantity * coalesce(price, entry)), 0) AS v FROM ai_trader.trade WHERE trader = %s AND status = 'open'", acc['trader']))['v']
        try:
            if acc['paused']:
                raise rules.NotOpened('trading is paused by the owner')
            balance = await self.balance(c, acc)
            q, risk, leverage = rules.sized(balance, t['risk_pct'], entry, t['stop'], in_use, acc['max_leverage'], acc['least_leverage'], acc['risk_pct'])
        except rules.NotOpened as e:
            await self.drop(c, t, str(e), why)
            return False
        t.update(status='open', entry=entry, entry_at=k['at'], quantity=q, risk_usd=risk, leverage=leverage, risk_pct=100 * risk / balance)
        t['first_stop'] = first_stop
        await c.execute("UPDATE ai_trader.trade SET status = 'open', entry = %s, entry_at = %s, quantity = %s, risk_usd = %s, leverage = %s, risk_pct = %s, price = %s, read_to = %s, stop = %s, first_stop = %s, target = %s WHERE trade_id = %s",
                        (entry, k['at'], q, risk, leverage, t['risk_pct'], entry, first_open(k['at']) - STEP, t['stop'], first_stop, t['target'], t['trade_id']))
        d = await self.one(c, 'SELECT d.by_edge, d.timeframe, d.candle_closed_at, s.name, s.version FROM ai_trader.decision d JOIN ai_trader.strategy s USING (strategy_id) WHERE d.decision_id = %s', t['decision_id'])
        # the price may have moved since a stop and a target were given as prices: what is left of the trade is said, and whether to stay in is the AI's to judge (audit 2026-12-30)
        left, away = reward(entry, t['stop'], t['target']) if t['target'] else None, 100 * abs(entry - t['stop']) / entry
        moved = f'Risk Reward {left:.2f} from there, the stop {away:.2f}% away' if left is not None else f'the stop {away:.2f}% away'
        if not d['by_edge'] and not t['enter_at'] and (left is not None and left < LEAST_REWARD - 1e-9 or away < 2 * FEE_PCT - 1e-9):
            why.append(f'Trade {t["trade_id"]}, your {t["side"]} in {t["ticker"]}, went in at {price(entry)}, not at the {price(t["before"])} it was decided at: {moved}. Move them, or get out, if it is not the trade you meant')
        if d['by_edge'] or t['enter_at']:
            why.append(f'{"EDGE WENT IN FOR YOU" if d["by_edge"] else "YOUR ORDER WENT IN"}, trade {t["trade_id"]}: {t["side"]} {t["ticker"]} at {price(entry)}, stop {price(t["stop"])}, target {price(t["target"])}, {t["risk_pct"]:.1f}% at risk, {leverage:.1f}x, {moved}, by {d["name"]} v{d["version"]} '
                       + (f'(its rule came true at the {d["timeframe"]} close of {d["candle_closed_at"]:%d %b %H:%M} UTC, {round((k["at"] - d["candle_closed_at"]).total_seconds() / 60)} minutes before)' if d['by_edge'] else f'(it waited for {price(t["enter_at"])} since {t["created_at"]:%d %b %H:%M} UTC)') + '. Look at it with all you have: move, close, note, watch')
        return True

    async def step(self, c, t, k, first, why, entry):
        """one closed candle of an open trade -> whether it ended there. `entry`: where it went in, if in this one: not at its open where it waited for a price inside it"""
        asked = t['close_from'] is not None and k['at'] >= t['close_from'] and not first
        over = t['hold_hours'] is not None and not first and k['at'] >= t['entry_at'] + timedelta(hours=t['hold_hours'])
        if (asked or over) and rules.past(t['side'], k['open'], t['stop'], t['target']) is None:
            end = k['open'], 'ai' if asked else 'time'
        elif k['at'] < t['entry_at']:                       # it went in while this candle ran: which way the price came to it is not known
            end = rules.through_after(t['side'], t['stop'], t['target'], k, t['side'] == 'short')
        elif first and entry != k['open']:
            end = rules.through_after(t['side'], t['stop'], t['target'], k, t['enter_at'] >= t['before'])
        else:
            end = rules.through(t['side'], t['stop'], t['target'], k, first)
        if end is None:
            t['funding_usd'] += rules.funding(t['side'], t['quantity'], k['close'], k['rate'])
            t['read_to'] = k['at'] + STEP
            self.near(t, k['close'], why)
            await c.execute('UPDATE ai_trader.trade SET funding_usd = %s, price = %s, read_to = %s, near_stop_told = %s, near_target_told = %s WHERE trade_id = %s', (t['funding_usd'], k['close'], t['read_to'], t['near_stop_told'], t['near_target_told'], t['trade_id']))
            return False
        out, by = end
        await self.end(c, t, out, by, k['at'] if by in ('ai', 'gap', 'time') or out == k['open'] else k['at'] + STEP, k['at'] + STEP, why)
        return True

    @staticmethod
    def near(t, now, why):
        """its AI is called when the price has come as near to the stop or the target as it asked for: once, and again when the price had gone AGAIN times as far in between. Where the level was moved to is what counts"""
        for kind in ('stop', 'target'):
            level, pct, told = t[kind], t[f'near_{kind}_pct'], t[f'near_{kind}_told']
            far = away(now, level)
            there = bool(pct) and far <= pct
            if there and not told:
                r = rules.open_value(t['side'], t['quantity'], t['entry'], now, t['funding_usd']) / t['risk_usd']
                why.append(f'Trade {t["trade_id"]}, your {t["side"]} in {t["ticker"]}, is {far:.2f}% from its {kind} at {price(level)} (you asked to be called at {pct:g}%; again once it was {AGAIN * pct:g}% away): the price is {price(now)}, {r:+.2f} R now')
            t[f'near_{kind}_told'] = there or told and bool(pct) and far <= AGAIN * pct

    async def end(self, c, t, out, by, ended, read_to, why):
        fees, dollars, r = rules.result(t['side'], t['quantity'], t['entry'], out, t['funding_usd'], t['risk_usd'])
        # stop and target: those that held in its last candle, not ones set for a candle that never came
        await c.execute("UPDATE ai_trader.trade SET status = 'closed', ended_at = %s, exit = %s, ended_by = %s, price = %s, read_to = %s, fees_usd = %s, result_usd = %s, result_r = %s, stop = %s, target = %s WHERE trade_id = %s",
                        (ended, out, by, out, read_to, fees, dollars, r, t['stop'], t['target'], t['trade_id']))
        t['status'] = 'closed'
        if by != 'ai':
            said = {'stop': 'the stop was reached', 'gap': 'the stop was passed at the open', 'target': 'the target was reached', 'time': f'its {t["hold_hours"]} hours were over'}[by]
            why.append(f'Trade {t["trade_id"]}, your {t["side"]} in {t["ticker"]}, ended at {price(out)}: {said}, {usd(dollars)} ({r:+.2f} R)')

    # ---- its alarms

    def settled(self, a, coins):
        """whether the newest close of an alarm can be judged for all of its coins: one coin is read after another, and the contract follows the price. A coin more than a candle behind is not late but stuck"""
        step = seconds_of(a['timeframe'])
        ends = [k['closes'][-1]['at'] for k in coins]
        newest = max(max(ends), *(e + step for k, e in zip(coins, ends) if k['waits'])) if any(k['waits'] for k in coins) else max(ends)
        return not any(e == newest - step for e in ends) or self.clock() - newest >= SETTLE_S

    async def ring(self, c, acc, mine):
        """An alarm rings for a coin at the close where it became true, and then keeps quiet there. Every close is judged once, in turn. What was true when it was set is not new.
        The entry rule of a strategy keeps no quiet. What is true already when the strategy is saved is written down, and is no new signal (`signals`; the user 2026-12-30, in place of 2026-12-29). Where the version before was true there too, and
        the engine went in by it, it is the same signal and not written again
        -> {(alarm, coin): the close it was judged at}"""
        fresh = []
        for a in mine:
            coins = [k for k in self.checked.get(str(a['alarm_id']), {}).get('coins', []) if k['closes']]
            if coins and self.settled(a, coins):
                fresh += [(a, k) for k in coins if k['closes'][-1]['at'] > self.judged.get((a['alarm_id'], k['ticker']), 0)]
        if not fresh:
            return {}
        held = {(s['alarm_id'], s['ticker']): s for s in await (await c.execute('SELECT * FROM ai_trader.alarm_state WHERE alarm_id = ANY(%s)', ([a['alarm_id'] for a, _ in fresh],))).fetchall()}
        rang, new = {}, [a['alarm_id'] for a, k in fresh if a['strategy_id'] and (a['alarm_id'], k['ticker']) not in held]
        followed = {(r['alarm_id'], r['ticker']) for r in await (await c.execute('''SELECT a.alarm_id, s.ticker::text AS ticker FROM ai_trader.alarm a JOIN LATERAL (SELECT b.alarm_id, b.status, b.strategy_id FROM ai_trader.alarm b WHERE b.trader = a.trader AND b.name = a.name AND b.version < a.version
            ORDER BY b.version DESC LIMIT 1) b ON b.status = 'active' JOIN ai_trader.alarm_state s ON s.alarm_id = b.alarm_id
            JOIN ai_trader.strategy new ON new.strategy_id = a.strategy_id LEFT JOIN ai_trader.strategy old ON old.strategy_id = b.strategy_id WHERE a.alarm_id = ANY(%s) AND s.met AND (old.launched OR NOT new.launched)''', (new,))).fetchall()} if new else set()
        for a, k in fresh:
            s = held.get((a['alarm_id'], k['ticker']))
            met, changed, last = (s['met'], s['at'], s['rang_at']) if s else (None, None, None)
            for x in k['closes']:
                closed = at(x['at'])
                if x['at'] <= self.judged.get((a['alarm_id'], k['ticker']), 0) or changed and closed <= changed:
                    continue
                if not x['met'] and not x.get('known', True):
                    continue                                # a figure of it is missing at this close: that is no word on the rule, and the next close is not a new signal (audit 2026-12-30)
                after = closed > a['created_at']
                before = met if met is not None else (a['alarm_id'], k['ticker']) in followed if a['strategy_id'] else x['was'] or not after
                if x['met'] and not before and not acc['paused'] and (a['strategy_id'] or after and not (last and closed - last < timedelta(minutes=a['quiet_minutes']))):
                    rang.setdefault((a['alarm_id'], closed), (a, []))[1].append((k['ticker'], x))
                    last = closed
                if x['met'] != met:
                    met, changed = x['met'], closed
            if met is not None and (s is None or (met, changed, last) != (s['met'], s['at'], s['rang_at'])):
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
                await self.signals(c, acc, a, closed, coins, catalog)
                continue
            said = [f'{t.split(":")[1]} ' + ', '.join(f'{alarms.named(q, catalog)} {alarms.number(q, v, catalog)}' for c, v, on, by in zip(a['conditions'], x['now'], x['each'], x.get('by') or [0] * len(a['conditions'])) if on for q in [alarms.which(c, by)]) for t, x in coins]
            more = f'; also {", ".join(t.split(":")[1] for t, _ in coins[3:])}' if len(coins) > 3 else ''
            words = f'Your alarm "{a["name"]}" rang at the {a["timeframe"]} close of {closed:%d %b %H:%M} UTC: {"; ".join(said[:3])}{more}'[:2000]
            await c.execute('INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words) VALUES (%s, %s, %s, %s::text[]::ai_trader.ticker[], %s)', (alarm_id, acc['trader'], closed, [t for t, _ in coins], words))
        return {(a['alarm_id'], k['ticker']): heard(k['closes']) for a, k in fresh}

    async def signals(self, c, acc, a, closed, coins, catalog):
        """the entry rule of a strategy came true: one signal a coin, with the figures it was judged on, and the engine's own decision to go in, which the next look carries out as it does the AI's (`open`).
        One its AI has not launched, or not on that coin, or that is held back there by EDGE's newest count, is written down and followed to its end (study.py), and nothing is traded or told: what the AI decides the launch by"""
        s = await self.one(c, 'SELECT * FROM ai_trader.strategy WHERE strategy_id = %s', a['strategy_id'])
        e, d = s['entry'], rules.sign(s['entry']['side'])
        rows, lines = [], alarms.lines_of(e)
        for t, x in coins:                                  # all that is asked elsewhere, before anything is written: without an answer the close is judged again at the next look
            sheet = await self.worker.sheet(t, list(dict.fromkeys([a['timeframe'], *(l['timeframe'] for l in lines.values())])))
            rows.append((t, x, await self.worker.price(t), (value_of(sheet['frames'][0], 'atr', 'atr') or (None,))[0], stands_at(sheet, lines)))
        ring = (await self.one(c, 'INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words) VALUES (%s, %s, %s, %s::text[]::ai_trader.ticker[], %s) RETURNING ring_id', a['alarm_id'], a['trader'], closed, [t for t, _ in coins],
                               f'The entry rule of your strategy {s["name"]} v{s["version"]} came true at the {a["timeframe"]} close of {closed:%d %b %H:%M} UTC: {e["side"]} {", ".join(t.split(":")[1] for t, _ in coins)}. No stop could be laid: there is no ATR'))['ring_id']
        for t, x, now, atr, at in rows:
            words = alarms.rule_said(a, catalog, x.get('by'))
            # of a condition that was true at one of the last candles: the figures of that candle, and how many candles ago (ago); those of this one stood beside "below -4" as 0.11 (audit 2026-12-30)
            none = [None] * len(words)
            checks = [{'words': w, 'met': bool(on), 'now': then[0] if then else v, 'beside': then[1] if then else beside, **({'ago': ago} if ago else {})}
                      for w, on, v, beside, ago, then in zip(words, x['each'], x['now'], x.get('beside') or none, x.get('ago') or none, x.get('then') or none)]
            far, there, room = laid(e, now, atr, at) if atr else ({'stop': None, 'target': None}, [], True)
            signal = (await self.one(c, '''INSERT INTO ai_trader.signal (trader, strategy_id, ring_id, ticker, side, timeframe, at, checks, hold_hours, stop_distance, target_distance) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING signal_id''',
                                     a['trader'], s['strategy_id'], ring, t, e['side'], a['timeframe'], closed, Jsonb(checks), min(s['hold_hours'] or acc['hold_hours'], acc['hold_hours']), far['stop'], far['target']))['signal_id']
            # the gate: only what came true at this very close, and only while EDGE can still go in when its tests do
            kept_out = 'not_new' if x['was'] else None if in_time(self.now(), closed) else 'edge_late'
            on = s['launched'] and (s['launched_on'] is None or t in s['launched_on']) and t not in self.held_on(s)
            held = not kept_out and on and e.get('one_at_a_time') and await self.holds(c, a['trader'], t, s['name'] if e['one_at_a_time'] == 'strategy' else None)
            if kept_out or not room or not on or held:
                await c.execute("UPDATE ai_trader.signal SET answer = 'passed', why_not = %s, answered_at = %s WHERE signal_id = %s", (kept_out or ('no_room' if not room else 'held' if held else 'not_launched'), self.now(), signal))
                continue
            if not atr:                                     # the ring stays untold, so its AI is called for it
                self.log('signal_without_atr', trader=a['trader'], ticker=t, timeframe=a['timeframe'])
                continue
            stop, target, asked = max(now - d * far['stop'], now * 1e-6), max(now + d * far['target'], now * 1e-6), e.get('risks', {}).get(t) or e.get('risk_pct')
            risk = min(acc['risk_pct'], max(asked or 0, rules.risk_at(acc['least_leverage'], now, stop)))
            figures = '; '.join(f'{k["words"]}' + (f' ({plain(k["now"], 5)}{"" if k["beside"] is None else f" beside {plain(k["beside"], 5)}"}{f", {k['ago']} candle{'s' * (k['ago'] > 1)} before" if k.get("ago") else ""})' if k['now'] is not None else '') for k in checks)
            n = (await self.one(c, '''INSERT INTO ai_trader.decision (trader, created_at, action, by_edge, signal_id, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, timeframe, stop_distance, target_distance, near_stop_pct, near_target_pct, reasons)
                VALUES (%s, %s, 'open', true, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING decision_id''', a['trader'], self.now(), signal, t, e['side'], s['strategy_id'], now, closed, stop, target, risk, a['timeframe'], *(None if k in there else far[k] for k in ('stop', 'target')), e.get('near_stop_pct'), e.get('near_target_pct'),
                                f'EDGE went in by itself: every condition of {s["name"]} v{s["version"]} was true at the {a["timeframe"]} close of {closed:%d %b %H:%M} UTC = {closed.astimezone(WIB):%d %b %H:%M} WIB. {figures}.{"".join(f" The {k} stands at {alarms.named({**lines[k], 'raw': True}, catalog)}, {price(at[k])}." for k in there)}'[:4000]))['decision_id']
            await c.execute("UPDATE ai_trader.signal SET answer = 'taken', decision_id = %s, answered_at = %s WHERE signal_id = %s", (n, self.now(), signal))

    def held_on(self, s):
        """the coins a strategy is held back on. A version saved since the counts were read is held as the one before while its rule is the same: for minutes each saving gave back what was held"""
        h = self.held_rules.get((s['trader'], s['name']))
        return h['short'] if h and alarms.same_test(h['entry'], s['entry']) and h['hold_hours'] == s['hold_hours'] else ()

    async def holds(self, c, trader, ticker, name):
        """whether a trade of its strategy `name` (None: any of it) is open on a coin, or about to be: decided, and carried out at the next look. An order that waits for its price is none yet"""
        return await (await c.execute('''SELECT 1 AS x FROM (SELECT strategy_id FROM ai_trader.trade WHERE trader = %(t)s AND ticker = %(k)s AND (status = 'open' OR status = 'entering' AND enter_at IS NULL)
            UNION ALL SELECT d.strategy_id FROM ai_trader.decision d WHERE d.trader = %(t)s AND d.ticker = %(k)s AND d.action = 'open' AND d.enter_at IS NULL AND d.decision_id > (SELECT decision_id FROM ai_trader.engine WHERE trader = %(t)s)) x
            JOIN ai_trader.strategy s USING (strategy_id) WHERE %(n)s::text IS NULL OR s.name = %(n)s LIMIT 1''', {'t': trader, 'k': ticker, 'n': name})).fetchone() is not None

    async def untold(self, c, trader):
        """the rings no call was told of yet: the newest in words, how often the ones before rang"""
        rows = await (await c.execute(f'SELECT r.words, a.name FROM ai_trader.alarm_ring r JOIN ai_trader.alarm a USING (alarm_id) WHERE {UNTOLD} ORDER BY r.ring_id DESC', (trader,))).fetchall()
        out = []
        while rows and len(out) < RINGS_TOLD and sum(map(len, out)) + len(rows[0]['words']) <= RINGS_CHARS:
            out.append(rows.pop(0)['words'])
        if rows:
            out.append('Before that, while you could not be called: ' + ', '.join(f'"{n}" rang {k} time{"s" if k > 1 else ""}' for n, k in Counter(r['name'] for r in rows).most_common(20)))
        # what came at the very moment a session handed over, and it never saw. One that ended without a word had its reasons told again (`silent`), these among them
        late = await (await c.execute("SELECT a.words FROM ai_trader.added a JOIN ai_trader.run r USING (run_id) WHERE r.trader = %s AND r.state = 'answered' AND a.told_at IS NULL ORDER BY a.added_id", (trader,))).fetchall()
        return [*(r['words'] for r in late), *out[::-1]]

    async def names(self):
        """the catalog, for words; without it an indicator goes by its key"""
        try:
            return await self.worker.catalog()
        except Unavailable:
            return {}

    # ---- the talks with the owner

    async def unread(self, c, trader):
        """what the owner said on the page and no session was given yet. The session at work is given it by the gateway; it waits here for one to be opened"""
        return await (await c.execute("SELECT s.* FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id) WHERE t.trader = %s AND s.by = 'owner' AND s.read_at IS NULL ORDER BY s.said_id", (trader,))).fetchall()

    async def talked(self, c, said):
        """a talk as a new session is given it: what was said before, the newest that fit, and the words that open it"""
        out = []
        for talk in dict.fromkeys(s['talk_id'] for s in said):
            new, before, room = [s for s in said if s['talk_id'] == talk], [], TALK_CHARS
            for s in await (await c.execute('SELECT at, by, words, about FROM ai_trader.said WHERE talk_id = %s AND said_id < %s ORDER BY said_id DESC LIMIT 60', (talk, new[0]['said_id']))).fetchall():
                line = f'- {"owner" if s["by"] == "owner" else "you"}, {s["at"]:%d %b %H:%M} UTC{f" ({seen(s)})" if s["by"] == "owner" and seen(s) else ""}: {s["words"]}'
                room -= len(line)
                if room < 0:
                    before.append('- (what came before that is left out)')
                    break
                before.append(line)
            out += [f'YOUR OWNER TALKS WITH YOU, talk {talk}. Answer with answer_owner: it is read on the page, nothing else is.', *(['SAID BEFORE', *before[::-1]] if before else []), *(f'YOUR OWNER SAYS{f" ({seen(s)})" if seen(s) else ""}: {s["words"]}' for s in new)]
        return out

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
        """a call is over when its session hands over (the gateway takes nothing from it then), or has been quiet for long: a decision ends none, its session goes on. One given up that is heard of again is at work after all"""
        now = self.now()
        await c.execute('''UPDATE ai_trader.run r SET state = 'called', ended_at = NULL WHERE r.trader = %s AND r.state = 'silent' AND r.run_id = (SELECT max(n.run_id) FROM ai_trader.run n WHERE n.trader = r.trader AND n.state <> 'refused')
            AND EXISTS (SELECT 1 FROM ai_trader.call u WHERE u.trader = r.trader AND u.created_at > r.ended_at AND u.created_at <= %s)''', (trader, now))
        # and one that was not heard waiting for a while, and waits after all
        await c.execute('''UPDATE ai_trader.run r SET state = 'called', ended_at = NULL WHERE r.trader = %s AND r.state = 'answered' AND r.waits_at > %s AND r.run_id = (SELECT max(n.run_id) FROM ai_trader.run n WHERE n.trader = r.trader AND n.state <> 'refused')
            AND NOT EXISTS (SELECT 1 FROM ai_trader.handoff h WHERE h.trader = r.trader AND h.created_at > r.called_at)''', (trader, now - timedelta(seconds=WAIT_HEARD_S)))
        await c.execute('''UPDATE ai_trader.run r SET state = 'answered', ended_at = d.at FROM (SELECT r2.run_id, min(d.created_at) AS at FROM ai_trader.run r2 JOIN ai_trader.handoff d ON d.trader = r2.trader
            AND d.created_at > r2.called_at AND d.created_at < r2.called_at + make_interval(mins => %s) AND NOT EXISTS (SELECT 1 FROM ai_trader.run n WHERE n.trader = r2.trader AND n.state <> 'refused' AND n.called_at > r2.called_at AND n.called_at < d.created_at) WHERE r2.trader = %s AND (r2.state = 'called' OR r2.state = 'silent' AND r2.called_at > %s) GROUP BY r2.run_id) d WHERE d.run_id = r.run_id''',
                        (MOST_SILENCE_MINUTES, trader, now - timedelta(days=1)))
        # one that answered its owner and waited for the next word: it is heard every minute, so when it is not its session is gone. Nothing is owed: what it was called for it has answered
        await c.execute("UPDATE ai_trader.run SET state = 'answered', ended_at = %s WHERE trader = %s AND state = 'called' AND waits_at < %s", (now, trader, now - timedelta(seconds=WAIT_HEARD_S)))
        await c.execute('''UPDATE ai_trader.run r SET ended_at = %s, state = CASE WHEN EXISTS (SELECT 1 FROM ai_trader.ended d WHERE d.trader = r.trader AND d.created_at > r.called_at) THEN 'answered' ELSE 'silent' END
            WHERE r.trader = %s AND r.state = 'called' AND r.waits_at IS NULL AND r.called_at < %s AND NOT EXISTS (SELECT 1 FROM ai_trader.call u WHERE u.trader = r.trader AND u.created_at > %s)''', (now, trader, now - timedelta(minutes=ANSWER_MINUTES), now - TESTING))

    async def silent(self, c, trader):
        """how many of its newest calls in a row brought nothing, and what the last of them was made for"""
        r = await self.one(c, "SELECT count(*) AS n, (array_agg(reasons ORDER BY run_id DESC))[1] AS reasons FROM ai_trader.run WHERE trader = %s AND state = 'silent' "
                           "AND called_at > coalesce((SELECT max(created_at) FROM ai_trader.ended WHERE trader = %s), '-infinity')", trader, trader)
        return r['n'], r['reasons'] or []

    async def unopened(self, c, trader):
        """an AI that was called and has not opened its account since: {since: when it was called, last: when it was last heard of, which tells one outage from the next}, or None. Its session did not start, or stands before
        another account or none (2026-12-31: two were given the connector of a third, and EDGE knew no more than that they were silent)"""
        now = self.now()
        r = await self.one(c, '''SELECT min(r.called_at) AS since, l.at AS last FROM (SELECT max(created_at) AS at FROM ai_trader.call WHERE trader = %s) l
            JOIN ai_trader.run r ON r.trader = %s AND r.state <> 'refused' AND r.called_at > greatest(l.at, %s) GROUP BY l.at''', trader, trader, now - timedelta(days=1))
        return {'since': r['since'], 'last': r['last']} if r and now - r['since'] > timedelta(seconds=OPENED_S) else None

    async def next_check(self, c, acc, latest):
        """when the AI is called even if nothing happens: as long after its last handoff as that asked for; after a call that brought nothing, an hour after that call, then two, four and eight"""
        run = await self.one(c, "SELECT * FROM ai_trader.run WHERE trader = %s AND state <> 'refused' ORDER BY run_id DESC LIMIT 1", acc['trader'])
        if latest is None and run is None:
            return acc['created_at'], FIRST                 # a moment that has passed, whenever the clock is read again
        if run is not None and (latest is None or run['called_at'] > latest['created_at']):
            n, _ = await self.silent(c, acc['trader'])
            return run['called_at'] + timedelta(minutes=min(MOST_SILENCE_MINUTES, AFTER_SILENCE_MINUTES * 2 ** max(0, min(n, 5) - 1))), CARRIED
        m = latest['next_check_minutes'] or acc['rest_minutes']
        if m > HELD_MINUTES and await self.one(c, "SELECT 1 AS x FROM ai_trader.trade WHERE trader = %s AND status = 'open' LIMIT 1", acc['trader']):
            m = HELD_MINUTES
        return latest['created_at'] + timedelta(minutes=m), f'{m} {PASSED}'

    async def used(self, c, trader):
        """its own calls today (WIB), and whether a session of it is at work now: one that was called and has not handed over, or one that uses the gateway without having been called"""
        now = self.now()
        r = await self.one(c, '''SELECT count(*) FILTER (WHERE NOT owner AND called_at >= %s) AS day, coalesce(bool_or(state = 'called'), false)
            OR EXISTS (SELECT 1 FROM ai_trader.call u WHERE u.trader = %s AND u.created_at > %s AND u.created_at <= %s) AS thinking
            FROM ai_trader.run WHERE trader = %s AND state <> 'refused' AND called_at > %s''', midnight(now), trader, now - STILL_AT_IT, now, trader, min(now - timedelta(hours=1), midnight(now)) - timedelta(seconds=1))
        return r['day'], r['thinking']

    def free(self, acc, eng, day):
        """from when on it can be called for its own reasons: the calls of its day used up, or Claude that took no call; None: now"""
        now, waits = self.now(), []
        if day >= acc['calls_per_day']:
            waits.append(midnight(now) + timedelta(days=1))
        if eng['hold_until'] and eng['hold_until'] > now:
            waits.append(eng['hold_until'])
        return max(waits, default=None)

    async def call(self, acc, eng, latest, why, asked=(), said=()):
        trader, now = acc['trader'], self.now()
        async with self.pool.connection() as c, c.transaction():
            due, words = await self.next_check(c, acc, latest)
            if acc['paused'] or not self.caller.connected(trader):
                return None
            why, (day, thinking) = [*why, *await self.untold(c, trader)], await self.used(c, trader)
            told = [f'{OWNER}{": " + o["message"] if o["message"] else ""}' for o in asked]
            if thinking:                                    # one session at a time: what comes goes to the one at work
                await self.add(c, trader, told, why, asked)
                return None
            if eng['hold_until'] and eng['hold_until'] > now or not why and not asked and not said and due > now or not asked and not said and day >= acc['calls_per_day']:
                return None                                 # nothing to call for, Claude takes no call, or its day is used up: the reasons wait
            talks = [f'{TALKS}: {s["words"]}' for s in said]
            reasons = [*told, *talks, *why] or [words]
            silent, before = await self.silent(c, trader)
            if silent:                                      # what it was called for then was never looked at: a stop that was hit, its owner's words
                reasons += [CARRIED] * (CARRIED not in reasons) + [f'You were called for: {x.removeprefix("You were called for: ")}' for x in before if x not in (CARRIED, FIRST) and not x.endswith(PASSED)]
            # written before it is sent: a call that is made is counted, whatever happens to this process
            run = await self.one(c, 'INSERT INTO ai_trader.run (trader, called_at, reasons, owner) VALUES (%s, %s, %s, %s) RETURNING run_id', trader, now, Jsonb(kept(reasons)), bool(asked or said))
            for o in asked:
                await self.move_on(c, o, 'done', run['run_id'])
            text = await self.told(c, acc, run['run_id'], [*told, *(f'{TALKS}, see below' for _ in talks[:1]), *(r for r in reasons if r not in told and r not in talks)], 'Your owner asked for it: it uses none of your calls.' if asked or said else f'Call {day + 1} of at most {acc["calls_per_day"]} today.')
            if said:
                text = '\n'.join([text, *await self.talked(c, said)])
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
                await c.execute('UPDATE ai_trader.added SET told_at = %s WHERE told_at IS NULL AND run_id IN (SELECT run_id FROM ai_trader.run WHERE trader = %s AND run_id < %s)', (self.now(), trader, run['run_id']))
                await c.execute('UPDATE ai_trader.run SET session_url = %s WHERE run_id = %s', (url, run['run_id']))
                await c.execute('UPDATE ai_trader.said SET read_at = %s, run_id = %s WHERE said_id = ANY(%s) AND read_at IS NULL', (self.now(), run['run_id'], [s['said_id'] for s in said]))
            await c.execute("UPDATE ai_trader.engine SET hold_until = %s, trouble = %s, pending = CASE WHEN %s THEN pending ELSE '[]' END WHERE trader = %s", (held, trouble, trouble is not None, trader))
        return None if trouble else reasons

    async def add(self, c, trader, told, why, asked):
        """what came while a call is worked on is given to that session, by the gateway (tools.py news), and costs no call. Between a handoff and the next call, or while a session of the owner's own is at work, it waits"""
        run = await self.one(c, "SELECT run_id, reasons FROM ai_trader.run WHERE trader = %s AND state = 'called' ORDER BY run_id DESC LIMIT 1", trader)
        if run is None or not told and not why:
            return
        for words, owner in [*((w, True) for w in told), *((w, False) for w in why)]:
            await c.execute('INSERT INTO ai_trader.added (run_id, at, words, owner) VALUES (%s, %s, %s, %s)', (run['run_id'], self.now(), words[:4000], owner))
        await c.execute('UPDATE ai_trader.run SET reasons = %s WHERE run_id = %s', (Jsonb(kept([*run['reasons'], *told, *why])), run['run_id']))
        await c.execute(f'UPDATE ai_trader.alarm_ring r SET run_id = %s WHERE {UNTOLD}', (run['run_id'], trader))
        await c.execute("UPDATE ai_trader.engine SET pending = '[]' WHERE trader = %s", (trader,))
        for o in asked:
            await self.move_on(c, o, 'done', run['run_id'])

    async def told(self, c, acc, run, reasons, call):
        """what comes with the call: why, and the account as it stands"""
        rows = await (await c.execute("SELECT t.*, s.hold_hours AS rule_hours FROM ai_trader.trade t JOIN ai_trader.strategy s USING (strategy_id) WHERE t.trader = %s AND t.status IN ('entering', 'open') ORDER BY t.trade_id DESC", (acc['trader'],))).fetchall()
        orders = [t for t in rows if waits(t)]
        rows = [t for t in rows if not waits(t)]
        out = [f'CALL {run}, {self.now():%Y-%m-%d %H:%M} UTC. {call} Give this number, as call, with everything you write: one session of you works at a time, and it says that you are the one.', 'WHY YOU ARE CALLED', *(f'- {r}' for r in reasons), f'BALANCE {usd(await self.balance(c, acc))}', f'OPEN POSITIONS {len(rows)}' + (f', the newest {POSITIONS_TOLD}' if len(rows) > POSITIONS_TOLD else '')]
        for t in rows[:POSITIONS_TOLD]:
            out.append(f'- trade {t["trade_id"]}: {t["side"]} {t["ticker"]}' + (f', in at {price(t["entry"])}, now {price(t["price"])}, stop {price(t["stop"])}, target {price(t["target"]) if t["target"] else "none"}, {usd(rules.open_value(t["side"], t["quantity"], t["entry"], t["price"], t["funding_usd"]))}'
                                                         # a trade from before the engine closed them itself
                                                         + (f'. ITS TIME IS OVER: its strategy holds {t["rule_hours"]} hours at most' if t['hold_hours'] is None and t['rule_hours'] and self.now() - t['entry_at'] >= timedelta(hours=t['rule_hours']) else '')
                                                         if t['status'] == 'open' else ', entered at the next 5-minute candle'))
        if orders:
            out.append(f'ORDERS THAT WAIT {len(orders)}: ' + '; '.join(f'trade {t["trade_id"]}, {t["side"]} {t["ticker"]} at {price(t["enter_at"])}' for t in orders[:POSITIONS_TOLD]) + ('' if len(orders) <= POSITIONS_TOLD else ' and more'))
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
