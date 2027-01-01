"""A trade that ended, measured for those who learn from it (app/cases.py): every indicator as it stood at the entry and at the exit, the way of the price between them, and in the 72 hours after. The indicator service still
holds those candles, so nothing has to be caught at the moment itself: what cannot be read now is read later."""
from datetime import datetime, timedelta, timezone

from psycopg.types.json import Jsonb

from ..checks import laid
from ..reading import value_of
from ..worker import Unavailable
from .rules import FEE, result, sign, through

FRAMES = ('5m', '15m', '1h', '4h')
AFTER, GIVE_UP, AGAIN_S = timedelta(hours=72), timedelta(days=12), 600      # the 15-minute candles held reach 46 days back
SEEN_AFTER, FOLLOWED_EVERY, HOLD_HOURS = timedelta(minutes=4), timedelta(hours=1), 168                   # a signal is photographed when the contract's last figures of its close are there, as an AI saw them that day; a chance an AI named without a time is followed as long as a trade is held
# the oldest trade that ended and lacks a moment that has come
NEXT = '''SELECT t.*, m.moment FROM ai_trader.trade t CROSS JOIN (VALUES ('exit', interval '0'), ('after', %(after)s::interval)) m (moment, wait)
    WHERE t.status = 'closed' AND t.ended_at > %(now)s::timestamptz - %(give_up)s::interval AND t.ended_at + m.wait <= %(now)s AND NOT t.trade_id || m.moment = ANY(%(later)s)
    AND NOT EXISTS (SELECT 1 FROM ai_trader.trade_moment x WHERE x.trade_id = t.trade_id AND x.moment = m.moment) ORDER BY t.ended_at LIMIT 1'''

# nothing is followed for an AI that rests, not what it had begun either (the user 2027-01-01: "Hentikan juga 40 sinyal lama itu"); it goes on from where it stood when the AI does
AWAKE = 'NOT EXISTS (SELECT 1 FROM ai_trader.account w WHERE w.trader = {0}.trader AND w.paused)'
# the oldest ring of an alarm whose 72 hours are over and that is not measured
RING = f'''SELECT r.ring_id, r.at, r.tickers::text[] AS tickers FROM ai_trader.alarm_ring r WHERE r.at > %(now)s::timestamptz - %(give_up)s::interval AND r.at + %(after)s::interval <= %(now)s AND NOT 'ring' || r.ring_id = ANY(%(later)s)
    AND NOT EXISTS (SELECT 1 FROM ai_trader.ring_after x WHERE x.ring_id = r.ring_id) AND {AWAKE.format('r')} ORDER BY r.at LIMIT 1'''


def kept(sheet):
    """{timeframe: {indicator.output: its value and its place in the coin's own 30 days}}: what is worth comparing between trades"""
    def one(f, key, k, kind):
        v, pct = value_of(f, key, k)
        return {'on': bool(v)} if kind == 'flag' else {'v': v} if pct is None else {'v': v, 'pct': pct}
    return {f['tf']: {f'{key}.{k}': one(f, key, k, r['kind']) for key, outs in f['readings'].items() for k, r in outs.items() if value_of(f, key, k)} for f in sheet['frames']}


# a signal whose market is not photographed yet, and one whose way by the rule is not over, the one looked at longest ago
NEW = f'''SELECT g.*, g.ticker::text AS ticker, s.entry FROM ai_trader.signal g LEFT JOIN ai_trader.strategy s USING (strategy_id) WHERE g.figures IS NULL AND g.at > %(now)s::timestamptz - interval '1 day' AND g.at <= %(now)s::timestamptz - %(seen)s::interval AND NOT 'signal' || g.signal_id = ANY(%(later)s) AND {AWAKE.format('g')}
    ORDER BY g.signal_id LIMIT 1'''
WAY = f'''SELECT g.*, g.ticker::text AS ticker, s.entry AS rule, to_jsonb(d) AS decided FROM ai_trader.signal g LEFT JOIN ai_trader.strategy s USING (strategy_id) LEFT JOIN ai_trader.decision d ON d.decision_id = g.decision_id WHERE g.ended_by IS NULL AND g.stop_distance IS NOT NULL AND g.target_distance IS NOT NULL AND coalesce(g.read_to, g.at) < %(now)s::timestamptz - %(every)s::interval AND g.at > %(now)s::timestamptz - interval '40 days'
    AND NOT 'way' || g.signal_id = ANY(%(later)s) AND {AWAKE.format('g')} ORDER BY coalesce(g.read_to, g.at) LIMIT 1'''


def fixed(g, close):
    """{'stop': its price, 'target': its price} of those that stand where they stand, whatever price a trade goes in at: at a line, or where the AI named a price. The others are laid from the entry. `close`: the price at the signal"""
    d, e, atr = g['decided'], g['rule'], ((g['figures'] or {}).get('frames', {}).get(g['timeframe'], {}).get('atr.atr') or {}).get('v')
    if d:
        return {k: d[k] for k in ('stop', 'target') if d[k] and not d[f'{k}_distance']}
    if not (e and atr and close):
        return {}
    far, up = laid(e, close, atr, {})[0], sign(g['side'])    # by the ATR alone: a line counts only where it is nearer
    return {k: close + way * up * g[f'{k}_distance'] for k, way in (('stop', -1), ('target', 1)) if e.get(f'{k}_at') and g[f'{k}_distance'] < far[k] * .9999}


def by_rule(g, way, until, at=()):
    """how a signal ends by its rule alone: in at the open of the candle a trade goes in at live, 5 minutes after the close, out at the stop, the target or when its time is over -> what of it is known. `at`: fixed(); where the price had passed one
    when it went in, its distance counts"""
    d, entry = sign(g['side']), way[0]['open']
    stop, target = entry - d * g['stop_distance'], entry + d * g['target_distance']
    if 'stop' in at and d * (entry - at['stop']) > 0:
        stop = at['stop']
    if 'target' in at and d * (at['target'] - entry) > 0:
        target = at['target']
    r = lambda price: result(g['side'], 1, entry, price, 0, abs(entry - stop) + FEE * (entry + stop))[2]      # noqa: E731
    best = worst = entry
    for i, c in enumerate(way):
        best, worst = (max if d > 0 else min)(best, c['high'] if d > 0 else c['low']), (min if d > 0 else max)(worst, c['low'] if d > 0 else c['high'])
        end = through(g['side'], stop, target, c, i == 0) or ((c['close'], 'time') if c['t'] + 300 >= until else None)
        if end:
            return {'entry': entry, 'exit': end[0], 'ended_by': end[1], 'ended_at': c['t'] + 300, 'result_r': r(end[0]), 'best_r': r(best), 'worst_r': r(worst)}
    return {'entry': entry, 'best_r': r(best), 'worst_r': r(worst)}


def close_at(h, step, t):
    """the close of the newest candle that had ended by `t`"""
    n = [i for i, x in enumerate(h['t']) if x + step <= t]
    return h['close'][n[-1]] if n else None


def reached(t, candles):
    """(best, worst) of the price since the entry, in R of the risk it was opened with"""
    d, risk = sign(t['side']), abs(t['entry'] - t['first_stop'])
    highs, lows = (max(c['high'] for c in candles), min(c['low'] for c in candles)) if candles else (t['entry'], t['entry'])
    best, worst = (highs, lows) if d > 0 else (lows, highs)
    return d * (best - t['entry']) / risk, d * (worst - t['entry']) / risk


class Study:
    def __init__(self, desk):
        self.desk = desk                                    # its database, its indicator service, the coins that are read, its clock and its log
        self.later = {}                                     # {trade and moment that could not be measured: from when on it is tried again}

    async def once(self):
        """measures one moment of one trade, if any waits for it"""
        now = self.desk.now()
        self.later = {k: t for k, t in self.later.items() if t > now}
        async with self.desk.pool.connection() as c:
            t = await (await c.execute(NEXT, {'after': AFTER, 'give_up': GIVE_UP, 'now': now, 'later': list(self.later)})).fetchone()
        if t is None:
            return await self.ring(now)
        try:
            moments = await (self.ended if t['moment'] == 'exit' else self.after)(t)
        except Exception as e:  # noqa: BLE001 - it is measured later: the trades and the calls do not wait for it
            self.later[f'{t["trade_id"]}{t["moment"]}'] = now + timedelta(seconds=AGAIN_S)
            self.desk.log('trade_not_measured', trade=t['trade_id'], moment=t['moment'], error=f'{type(e).__name__}: {e}'[:200])
            return
        async with self.desk.pool.connection() as c, c.transaction():
            for moment, (when, figures) in moments.items():
                await c.execute('INSERT INTO ai_trader.trade_moment (trade_id, moment, at, figures) VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING', (t['trade_id'], moment, when, Jsonb(figures)))

    async def signals(self):
        """photographs one signal and follows one on its way by the rule"""
        now = self.desk.now()
        self.later = {k: t for k, t in self.later.items() if t > now}
        for name, statement, what in (('signal', NEW, self.photograph), ('way', WAY, self.follow)):
            async with self.desk.pool.connection() as c:
                g = await (await c.execute(statement, {'now': now, 'seen': SEEN_AFTER, 'every': FOLLOWED_EVERY, 'later': list(self.later)})).fetchone()
            if g is None:
                continue
            try:
                row = await what(g, now)
            except Exception as e:  # noqa: BLE001 - as below: later
                self.later[f'{name}{g["signal_id"]}'] = now + timedelta(seconds=AGAIN_S)
                self.desk.log('signal_not_measured', signal=g['signal_id'], part=name, error=f'{type(e).__name__}: {e}'[:200])
                continue
            async with self.desk.pool.connection() as c, c.transaction():
                await c.execute(f'UPDATE ai_trader.signal SET {", ".join(f"{k} = %s" for k in row)} WHERE signal_id = %s', (*row.values(), g['signal_id']))

    async def photograph(self, g, now):
        """every indicator of the coin and of BTC as it stood at the close, and how far the stop and the target of the rule are"""
        at, frames = g['at'].timestamp(), tuple(dict.fromkeys((*FRAMES, g['timeframe'])))
        own, row = kept(await self.desk.worker.then(g['ticker'], at, frames)), {'figures_at': now}
        btc = own if g['ticker'] == 'CRYPTO:BTC' else kept(await self.desk.worker.then('CRYPTO:BTC', at, FRAMES))
        row['figures'] = Jsonb({'frames': own, **({} if btc is own else {'btc': btc})})
        atr = own.get(g['timeframe'], {}).get('atr.atr', {}).get('v')
        if g['stop_distance'] is None and g['entry'] and atr:
            row.update(stop_distance=atr * g['entry']['stop_atr'], target_distance=atr * g['entry']['target_atr'])
        return row

    async def follow(self, g, now):
        a = g['at'].timestamp() + 300                       # as a trade goes in live, one 5-minute candle after the close (the user 2026-12-30, "Ok")
        until = a + 3600 * (g['hold_hours'] or HOLD_HOURS)
        _, way = await self.candles(g['ticker'], a - 600, min(until, now.timestamp()))
        close, way = next((c['close'] for c in way if c['t'] == a - 600), None), [c for c in way if c['t'] >= a]
        if not way:
            raise Unavailable('no candle of it yet')
        got = by_rule(g, way, until, fixed(g, close))
        if 'ended_at' in got:
            got['ended_at'] = datetime.fromtimestamp(got['ended_at'], timezone.utc)
        return {**got, 'read_to': now}

    async def ring(self, now):
        """what the price did after an alarm rang, whether a trade came of it or not: an alarm that is always left is learned from as well"""
        async with self.desk.pool.connection() as c:
            r = await (await c.execute(RING, {'after': AFTER, 'give_up': GIVE_UP, 'now': now, 'later': list(self.later)})).fetchone()
        if r is None:
            return
        a, rows = r['at'].timestamp(), []
        try:
            for ticker in r['tickers']:
                h, way = await self.candles(ticker, a, a + AFTER.total_seconds())
                pct = lambda v: None if v is None else 100 * (v / way[0]['open'] - 1)  # noqa: E731
                rows.append((r['ring_id'], ticker, *(pct(close_at(h, 300, a + 3600 * n)) for n in (24, 48, 72)), pct(max(x['high'] for x in way)), pct(min(x['low'] for x in way))))
        except Exception as e:  # noqa: BLE001 - as above
            self.later[f'ring{r["ring_id"]}'] = now + timedelta(seconds=AGAIN_S)
            self.desk.log('ring_not_measured', ring=r['ring_id'], error=f'{type(e).__name__}: {e}'[:200])
            return
        async with self.desk.pool.connection() as c, c.transaction():
            for row in rows:
                await c.execute('INSERT INTO ai_trader.ring_after (ring_id, ticker, h24_pct, h48_pct, h72_pct, high_pct, low_pct) VALUES (%s, %s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING', row)

    async def candles(self, ticker, begin, end, step=300, tf='5m'):
        h = await self.desk.worker.history(ticker, tf, [], int((self.desk.now().timestamp() - begin) // step) + 3)
        return h, [{k: h[k][i] for k in ('t', 'open', 'high', 'low', 'close')} for i, x in enumerate(h['t']) if begin <= x and x + step <= end]

    async def ended(self, t):
        """{moment: (when, its figures)} of a trade that is over"""
        a, z = t['entry_at'].timestamp(), t['ended_at'].timestamp()
        entry, exit_ = kept(await self.desk.worker.then(t['ticker'], a, FRAMES)), kept(await self.desk.worker.then(t['ticker'], z, FRAMES))
        _, way = await self.candles(t['ticker'], a, max(z, a + 300))
        best, worst = reached(t, way)
        moved = {}
        for c in self.desk.coins:
            try:
                h, _ = await self.candles(c, a - 3600, z, 900, '15m')
            except Unavailable:                             # one less to compare with
                continue
            was, then = close_at(h, 900, a), close_at(h, 900, z)
            if was and then:
                moved[c] = 100 * (then / was - 1)
        others = sorted(v for c, v in moved.items() if c != t['ticker'])
        beside = {'coin_pct': 100 * (t['exit'] / t['entry'] - 1), 'others_pct': others[len(others) // 2] if others else None, 'btc_pct': moved.get('CRYPTO:BTC')}
        # out at the stop or the target: the candle of the exit went further than the trade did
        return {'entry': (t['entry_at'], {'frames': entry}), 'exit': (t['ended_at'], {'frames': exit_, 'way': {'hours': (z - a) / 3600, 'best_r': best, 'worst_r': worst, **beside}})}

    async def after(self, t):
        z = t['ended_at'].timestamp()
        end = z + AFTER.total_seconds()
        h, way = await self.candles(t['ticker'], z, end)
        best, worst = reached(t, way)
        d, hours = sign(t['side']), {f'h{n}': 100 * (c / t['exit'] - 1) if (c := close_at(h, 300, z + 3600 * n)) else None for n in (24, 48, 72)}
        hit = next((c['t'] for c in way if t['target'] and t['ended_by'] != 'target' and d * ((c['high'] if d > 0 else c['low']) - t['target']) >= 0), None)
        return {'after': (t['ended_at'] + AFTER, {**hours, 'best_r': best, 'worst_r': worst, 'target_hours': None if hit is None else (hit + 300 - z) / 3600})}
