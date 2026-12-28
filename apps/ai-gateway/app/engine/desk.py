"""One look of the engine at one trader, in this order: its decisions are carried out, its trades are followed candle by candle, its alarms ring, and it is called when there is a reason and its hour and
day allow it, or when its owner asks. Stops, targets and limits work whether or not the AI answers. Everything that must hold together is written in one transaction; a look that fails changes nothing
and is made again."""
import time
from datetime import datetime, timedelta, timezone

from psycopg.types.json import Jsonb

from .. import alarms
from ..reading import OPS, plain, said, value_of
from ..worker import Unavailable
from . import rules
from .caller import NotTaken

WIB, STEP = timezone(timedelta(hours=7)), timedelta(minutes=5)
ANSWER_MINUTES, AFTER_SILENCE_MINUTES = 15, 60              # an AI that has not decided by then gave no answer; called again after this long
ENTER_WITHIN = timedelta(minutes=30)                        # a decision whose first candle is not there by then is not entered any more: its price has passed
OLD_DECISION = timedelta(minutes=30)                        # nor is one the engine sees this late (it was off)
OWNER_WITHIN = timedelta(minutes=60)                        # a call the owner asked for that could not be made by then is missed: its moment has passed


def next_due(due, days, now):
    """the next moment after `now` at the time of day of `due` (WIB) on one of the days of the week, 1 Monday to 7 Sunday"""
    t = due.astimezone(WIB)
    for n in range(1 + (now.astimezone(WIB).date() - t.date()).days + 8):
        d = t + timedelta(days=n)
        if d > now and d > due and d.isoweekday() in days:
            return d.astimezone(timezone.utc)
    raise ValueError('no day of the week')


def midnight(now):
    """when the day of `now` began (WIB)"""
    return now.astimezone(WIB).replace(hour=0, minute=0, second=0, microsecond=0)


def at(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc)


def usd(v):
    return f'{"-" if v < 0 else ""}${abs(v):,.2f}'


def price(v):
    return plain(v, 7)


class Desk:
    def __init__(self, pool, worker, caller, clock=time.time, log=lambda event, **f: None):
        self.pool, self.worker, self.caller, self.clock, self.log = pool, worker, caller, clock, log
        self.checked = {}                                   # {alarm id: its coins at their newest candle}, for the page
        self.judged = {}                                    # {(alarm id, coin): the close it was last judged at}

    def now(self):
        return at(self.clock())

    async def alarms(self, trader):
        async with self.pool.connection() as c:
            async def ask(statement, args):
                return await (await c.execute(statement, args)).fetchall()
            return await alarms.standing(ask, trader)

    async def look(self, trader, mine=()):
        """`mine`: its alarms in force, those that `checked` has an answer for ring -> the reasons it was called for, or None. An empty slot (never called, no task) has no account and is let be"""
        async with self.pool.connection() as c, c.transaction():
            if not self.caller.connected(trader) and await self.one(c, 'SELECT 1 AS x FROM ai_trader.account WHERE trader = %s', trader) is None:
                return None
            await c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (trader,))
            await c.execute('INSERT INTO ai_trader.engine (trader, decision_id) VALUES (%s, coalesce((SELECT max(decision_id) FROM ai_trader.decision WHERE trader = %s), 0)) ON CONFLICT DO NOTHING', (trader, trader))
            acc = await self.one(c, 'SELECT * FROM ai_trader.account WHERE trader = %s', trader)
            eng = await self.one(c, 'SELECT * FROM ai_trader.engine WHERE trader = %s FOR UPDATE', trader)
            why = list(eng['pending'])
            handled = await self.decisions(c, acc, eng, why)
            await self.trades(c, acc, why)
            latest = await self.one(c, 'SELECT * FROM ai_trader.decision WHERE trader = %s ORDER BY decision_id DESC LIMIT 1', trader)
            waiting = await self.conditions(latest, eng['waiting'], why)
            judged = await self.ring(c, acc, mine, why)
            asked = await self.owner_calls(c, acc)
            await self.answers(c, trader)
            await self.worth(c, acc)
            await c.execute('UPDATE ai_trader.engine SET ticked_at = %s, decision_id = %s, waiting = %s, pending = %s WHERE trader = %s', (self.now(), handled, Jsonb(waiting), Jsonb(why[-20:]), trader))
        self.judged.update(judged)                          # only now: a look that failed judges them again
        return await self.call(acc, eng, latest, why, asked)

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
                    words = await getattr(self, d['action'])(c, acc, d)
                except rules.NotOpened as e:
                    words, done = f'Not done: {e}.', False
                    why.append(f'Your decision {d["decision_id"]} ({d["action"]} {d["ticker"]}) was not carried out: {e}')
            await c.execute('INSERT INTO ai_trader.handled (decision_id, trader, done, words) VALUES (%s, %s, %s, %s)', (d['decision_id'], acc['trader'], done, words[:500]))
        return rows[-1]['decision_id'] if rows else eng['decision_id']

    async def held(self, c, trader, ticker):
        return await self.one(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND ticker = %s AND status IN ('entering', 'open')", trader, ticker)

    async def lost_today(self, c, acc):
        """today's closed results (a WIB day) and the balance the day began with"""
        begin = midnight(self.now())
        r = await self.one(c, 'SELECT coalesce(sum(result_usd) FILTER (WHERE ended_at >= %s), 0) AS today, coalesce(sum(result_usd) FILTER (WHERE ended_at < %s), 0) AS before FROM ai_trader.trade WHERE trader = %s AND status = %s',
                           begin, begin, acc['trader'], 'closed')
        return r['today'], acc['start_balance'] + r['before']

    async def open(self, c, acc, d):
        if acc['paused']:
            raise rules.NotOpened('trading is paused by the owner')
        if await self.held(c, acc['trader'], d['ticker']):
            raise rules.NotOpened(f'there is an open position in {d["ticker"]} already; close or adjust that one')
        n = (await self.one(c, "SELECT count(*) AS n FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open')", acc['trader']))['n']
        if n >= acc['max_open']:
            raise rules.NotOpened(f'{n} positions are open, the most allowed')
        today, began = await self.lost_today(c, acc)
        if today <= -began * acc['day_loss_pct'] / 100:
            raise rules.NotOpened(f'today\'s loss of {usd(-today)} reached the daily limit of {acc["day_loss_pct"]:g}%; no new position until midnight WIB')
        tested = (await self.one(c, '''SELECT EXISTS (SELECT 1 FROM ai_trader.strategy s JOIN ai_trader.experiment_result r ON r.experiment_id = ANY(s.experiments) AND r.trader = s.trader
            WHERE s.strategy_id = %s AND r.verdict = 'supported') AS ok''', d['strategy_id']))['ok']
        if acc['must_be_tested'] and not tested:
            raise rules.NotOpened('its strategy does not stand on a supported experiment, and the owner asks for one')
        risk = min(d['risk_pct'], acc['risk_pct'])
        await c.execute('''INSERT INTO ai_trader.trade (trader, decision_id, created_at, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, target) VALUES (%s, %s, %s, %s, %s, %s, %s, 'entering', %s, %s, %s, %s)''',
                        (acc['trader'], d['decision_id'], d['created_at'], d['ticker'], d['side'], d['strategy_id'], tested, risk, d['stop'], d['stop'], d['target']))
        return f'Entered at the open of the next 5-minute candle, with {risk:g}% at risk.'

    async def close(self, c, acc, d):
        t = await self.held(c, acc['trader'], d['ticker'])
        if t is None:
            raise rules.NotOpened(f'there is no open position in {d["ticker"]}')
        if t['status'] == 'entering':
            await c.execute("UPDATE ai_trader.trade SET status = 'not_entered' WHERE trade_id = %s", (t['trade_id'],))
            return 'Taken back before it was entered.'
        await c.execute('UPDATE ai_trader.trade SET close_from = coalesce(close_from, %s) WHERE trade_id = %s', (d['created_at'], t['trade_id']))
        return 'Closed at the open of the next 5-minute candle.'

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
        return f'Stop {price(stop)}' + (f', target {price(target)}.' if target else ', no target.')

    # ---- the trades

    async def balance(self, c, acc):
        return acc['start_balance'] + (await self.one(c, "SELECT coalesce(sum(result_usd), 0) AS v FROM ai_trader.trade WHERE trader = %s AND status = 'closed'", acc['trader']))['v']

    async def trades(self, c, acc, why):
        rows = await (await c.execute("SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') ORDER BY trade_id FOR UPDATE", (acc['trader'],))).fetchall()
        for t in rows:
            # the candles that opened since the decision (its first one begins the trade), or since the last one read
            begin = t['read_to'] or at((int(t['created_at'].timestamp()) // 300 + 1) * 300)
            if self.now() < begin + STEP:
                continue
            try:
                candles = await self.candles(t['ticker'], begin)
            except Unavailable as e:                        # one coin that cannot be read does not hold up the others: it is followed from the same candle when it can
                self.log('trade_not_followed', trade=t['trade_id'], ticker=t['ticker'], why=str(e)[:200])
                continue
            for k in candles:
                first = t['status'] == 'entering'
                if first and k['at'] - begin > ENTER_WITHIN - STEP:
                    break
                if first and not await self.enter(c, acc, t, k, why):
                    break
                if await self.step(c, t, k, first, why):
                    break
            if t['status'] == 'entering' and self.now() - begin > ENTER_WITHIN:
                await self.drop(c, t, 'no candle of the coin came within 30 minutes', why)

    async def candles(self, ticker, begin):
        n = int((self.now() - begin).total_seconds() // 300) + 2
        h = await self.worker.history(ticker, '5m', ['dv_funding'], n)
        rate = h['columns'].get('dv_funding.rate') or [None] * len(h['t'])
        return [{'at': at(t), 'open': h['open'][i], 'high': h['high'][i], 'low': h['low'][i], 'close': h['close'][i], 'rate': rate[i]} for i, t in enumerate(h['t']) if at(t) >= begin]

    async def drop(self, c, t, words, why):
        t['status'] = 'not_entered'
        await c.execute("UPDATE ai_trader.trade SET status = 'not_entered' WHERE trade_id = %s", (t['trade_id'],))
        why.append(f'Your {t["side"]} in {t["ticker"]} was not entered: {words}')

    async def enter(self, c, acc, t, k, why):
        gone = rules.past(t['side'], k['open'], t['stop'], t['target'])
        if gone:
            await self.drop(c, t, f'the candle after your decision opened at {price(k["open"])}, past the {gone}', why)
            return False
        in_use = (await self.one(c, "SELECT coalesce(sum(quantity * coalesce(price, entry)), 0) AS v FROM ai_trader.trade WHERE trader = %s AND status = 'open'", acc['trader']))['v']
        try:
            q, risk, leverage = rules.sized(await self.balance(c, acc), t['risk_pct'], k['open'], t['stop'], in_use, acc['max_leverage'])
        except rules.NotOpened as e:
            await self.drop(c, t, str(e), why)
            return False
        t.update(status='open', entry=k['open'], entry_at=k['at'], quantity=q, risk_usd=risk, leverage=leverage)
        await c.execute("UPDATE ai_trader.trade SET status = 'open', entry = %s, entry_at = %s, quantity = %s, risk_usd = %s, leverage = %s, price = %s, read_to = %s WHERE trade_id = %s",
                        (k['open'], k['at'], q, risk, leverage, k['open'], k['at'], t['trade_id']))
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
        fees, dollars, r = rules.result(t['side'], t['quantity'], t['entry'], out, t['funding_usd'], t['risk_usd'])
        ended = k['at'] if by in ('ai', 'gap') or out == k['open'] else k['at'] + STEP
        await c.execute("UPDATE ai_trader.trade SET status = 'closed', ended_at = %s, exit = %s, ended_by = %s, price = %s, read_to = %s, fees_usd = %s, result_usd = %s, result_r = %s WHERE trade_id = %s",
                        (ended, out, by, out, k['at'] + STEP, fees, dollars, r, t['trade_id']))
        t['status'] = 'closed'
        if by != 'ai':
            why.append(f'Your {t["side"]} in {t["ticker"]} ended at {price(out)}: {"the stop" if by != "target" else "the target"} was {"passed at the open" if by == "gap" else "reached"}, {usd(dollars)} ({r:+.2f} R)')
        return True

    # ---- its alarms

    async def ring(self, c, acc, mine, why):
        """An alarm rings for a coin at the close where it became true, and then keeps quiet there. What was true when it was set is not new
        -> {(alarm, coin): the close it was judged at}"""
        fresh = [(a, k) for a in mine for k in self.checked.get(str(a['alarm_id']), {}).get('coins', []) if self.judged.get((a['alarm_id'], k['ticker'])) != k['at']]
        if not fresh:
            return {}
        held = {(s['alarm_id'], s['ticker']): s for s in await (await c.execute('SELECT * FROM ai_trader.alarm_state WHERE alarm_id = ANY(%s)', ([a['alarm_id'] for a, _ in fresh],))).fetchall()}
        catalog, rang = None, {}
        for a, k in fresh:
            s, closed = held.get((a['alarm_id'], k['ticker'])), at(k['at'])
            after = closed > a['created_at']
            before = s['met'] if s else k['was'] if after else True
            quiet = s and s['rang_at'] and closed - s['rang_at'] < timedelta(minutes=a['quiet_minutes'])
            now = k['met'] and not before and after and not quiet and not acc['paused']
            if now:
                rang.setdefault((a['alarm_id'], closed), (a, []))[1].append(k)
            if s is None or s['met'] != k['met'] or now:
                await c.execute('''INSERT INTO ai_trader.alarm_state (alarm_id, ticker, met, at, rang_at) VALUES (%s, %s, %s, %s, %s) ON CONFLICT (alarm_id, ticker) DO UPDATE
                    SET met = excluded.met, at = excluded.at, rang_at = coalesce(excluded.rang_at, alarm_state.rang_at)''', (a['alarm_id'], k['ticker'], k['met'], closed, closed if now else None))
        for (alarm_id, closed), (a, coins) in rang.items():
            catalog = catalog or await self.names()
            words = '; '.join(f'{k["ticker"].split(":")[1]} ' + ', '.join(f'{alarms.named(x, catalog)} {alarms.number(x, v)}' for x, v, on in zip(a['conditions'], k['now'], k['each']) if on) for k in coins)
            words = f'Your alarm "{a["name"]}" rang at the {a["timeframe"]} close of {closed:%d %b %H:%M} UTC: {words}'[:2000]
            await c.execute('INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words) VALUES (%s, %s, %s, %s::text[]::ai_trader.ticker[], %s)', (alarm_id, acc['trader'], closed, [k['ticker'] for k in coins], words))
            why.append(words)
        return {(a['alarm_id'], k['ticker']): k['at'] for a, k in fresh}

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

    # ---- the conditions of a decision from before the alarms

    async def conditions(self, latest, waiting, why):
        """The conditions of the newest decision, each read once per candle of its timeframe. {'of': decision, 'seen': [{at, value, met}]}"""
        if latest is None or not latest['wake']:
            return {'of': latest and latest['decision_id'], 'seen': []}
        if waiting.get('of') != latest['decision_id']:
            waiting = {'of': latest['decision_id'], 'seen': [{'at': None, 'value': None, 'met': False} for _ in latest['wake']]}
        frames = {}
        for w, s in zip(latest['wake'], waiting['seen']):
            if s['met']:
                continue                                    # told once: the AI is called for it, and says anew what it waits for
            k = (w['ticker'], w['timeframe'])
            if k not in frames:
                try:
                    frames[k] = (await self.worker.sheet(k[0], [k[1]]))['frames'][0]
                except (Unavailable, IndexError) as e:
                    self.log('condition_not_read', ticker=k[0], timeframe=k[1], why=str(e)[:200])
                    frames[k] = None
            got = frames[k] and value_of(frames[k], w)
            if got is None or s['at'] is not None and got[1] <= s['at']:
                continue
            was, first = s['value'], s['at'] is None
            s['value'], s['at'] = got
            # a candle that closed before the decision is what the AI knew when it asked
            if not (first and got[1] <= latest['created_at'].timestamp()) and OPS[w['op']](was, got[0], w['level']):
                s['met'] = True
                why.append(f'{said(w)}: it is {plain(got[0])}')
        return waiting

    # ---- the calls

    async def answers(self, c, trader):
        now = self.now()
        await c.execute('''UPDATE ai_trader.run r SET state = 'answered', ended_at = d.at FROM (SELECT r2.run_id, min(d.created_at) AS at FROM ai_trader.run r2 JOIN ai_trader.decision d ON d.trader = r2.trader
            AND d.created_at > r2.called_at WHERE r2.trader = %s AND r2.state IN ('called', 'silent') GROUP BY r2.run_id) d WHERE d.run_id = r.run_id AND d.at < r.called_at + make_interval(mins => %s)''', (trader, AFTER_SILENCE_MINUTES))
        await c.execute("UPDATE ai_trader.run SET state = 'silent', ended_at = %s WHERE trader = %s AND state = 'called' AND called_at < %s", (now, trader, now - timedelta(minutes=ANSWER_MINUTES)))

    async def next_check(self, c, acc, latest):
        """when the AI is called even if nothing happens: as long after its last decision as it asked for; after a call that brought none, an hour after that call"""
        run = await self.one(c, "SELECT * FROM ai_trader.run WHERE trader = %s AND state <> 'refused' ORDER BY run_id DESC LIMIT 1", acc['trader'])
        if latest is None and run is None:
            return self.now(), 'This is your first call'
        if run is not None and (latest is None or run['called_at'] > latest['created_at']):
            return run['called_at'] + timedelta(minutes=AFTER_SILENCE_MINUTES), 'Your last call ended without a decision'
        m = latest['next_check_minutes'] or acc['rest_minutes']
        return latest['created_at'] + timedelta(minutes=m), f'{m} minutes have passed since your last decision'

    async def used(self, c, trader):
        """its own calls in the last hour and today (WIB), and whether a call is being answered now"""
        now = self.now()
        r = await self.one(c, '''SELECT count(*) FILTER (WHERE NOT owner AND called_at > %s) AS hour, count(*) FILTER (WHERE NOT owner AND called_at >= %s) AS day, coalesce(bool_or(state = 'called'), false) AS thinking
            FROM ai_trader.run WHERE trader = %s AND state <> 'refused' AND called_at > %s''', now - timedelta(hours=1), midnight(now), trader, min(now - timedelta(hours=1), midnight(now)) - timedelta(seconds=1))
        return r['hour'], r['day'], r['thinking']

    async def call(self, acc, eng, latest, why, asked=()):
        trader, now = acc['trader'], self.now()
        async with self.pool.connection() as c, c.transaction():
            due, words = await self.next_check(c, acc, latest)
            if acc['paused'] or not self.caller.connected(trader) or eng['hold_until'] and eng['hold_until'] > now or not why and not asked and due > now:
                return None
            hour, day, thinking = await self.used(c, trader)
            if thinking or not asked and (hour >= acc['calls_per_hour'] or day >= acc['calls_per_day']):
                return None                                 # it is thinking, or its hour or its day is used up: the reasons wait
            reasons = [*(f'Your owner asks for this call{": " + o["message"] if o["message"] else ""}' for o in asked), *why] or [words]
            # written before it is sent: a call that is made is counted, whatever happens to this process
            run = await self.one(c, 'INSERT INTO ai_trader.run (trader, called_at, reasons, owner) VALUES (%s, %s, %s, %s) RETURNING run_id', trader, now, Jsonb(reasons), bool(asked))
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
                await c.execute('UPDATE ai_trader.alarm_ring SET run_id = %s WHERE trader = %s AND run_id IS NULL', (run['run_id'], trader))
                await c.execute('UPDATE ai_trader.run SET session_url = %s WHERE run_id = %s', (url, run['run_id']))
            await c.execute("UPDATE ai_trader.engine SET hold_until = %s, trouble = %s, pending = CASE WHEN %s THEN pending ELSE '[]' END WHERE trader = %s", (held, trouble, trouble is not None, trader))
        return None if trouble else reasons

    async def told(self, c, acc, run, reasons, call):
        """what comes with the call: why, and the account as it stands"""
        rows = await (await c.execute("SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') ORDER BY trade_id", (acc['trader'],))).fetchall()
        out = [f'CALL {run}, {self.now():%Y-%m-%d %H:%M} UTC. {call}', 'WHY YOU ARE CALLED', *(f'- {r}' for r in reasons), f'BALANCE {usd(await self.balance(c, acc))}', f'OPEN POSITIONS {len(rows)} of at most {acc["max_open"]}']
        for t in rows:
            out.append(f'- {t["side"]} {t["ticker"]}' + (f': in at {price(t["entry"])}, now {price(t["price"])}, stop {price(t["stop"])}, target {price(t["target"]) if t["target"] else "none"}, {usd(rules.open_value(t["side"], t["quantity"], t["entry"], t["price"], t["funding_usd"]))}'
                                                         if t['status'] == 'open' else ': entered at the next 5-minute candle'))
        return '\n'.join(out)

    # ---- the account's value by the hour

    async def worth(self, c, acc):
        hour = self.now().replace(minute=0, second=0, microsecond=0)
        if await self.one(c, 'SELECT 1 AS x FROM ai_trader.equity WHERE trader = %s AND at = %s', acc['trader'], hour):
            return
        rows = await (await c.execute("SELECT * FROM ai_trader.trade WHERE trader = %s AND status = 'open'", (acc['trader'],))).fetchall()
        value = await self.balance(c, acc) + sum(rules.open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd']) for t in rows)
        try:
            btc = (await self.worker.sheet('CRYPTO:BTC', ['5m']))['price']
        except Unavailable:
            btc = None
        await c.execute('INSERT INTO ai_trader.equity (trader, at, value, btc) VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING', (acc['trader'], hour, value, btc))
