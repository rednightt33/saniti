"""A trade that ended, measured for those who learn from it (app/cases.py): every indicator as it stood at the entry and at the exit, the way of the price between them, and in the 72 hours after. The indicator service still
holds those candles, so nothing has to be caught at the moment itself: what cannot be read now is read later."""
from datetime import timedelta

from psycopg.types.json import Jsonb

from ..reading import value_of
from ..worker import Unavailable
from .rules import sign

FRAMES = ('15m', '1h', '4h', '1D')
AFTER, GIVE_UP, AGAIN_S = timedelta(hours=72), timedelta(days=12), 600      # the 15-minute candles held reach 46 days back
# the oldest trade that ended and lacks a moment that has come
NEXT = '''SELECT t.*, m.moment FROM ai_trader.trade t CROSS JOIN (VALUES ('exit', interval '0'), ('after', %(after)s::interval)) m (moment, wait)
    WHERE t.status = 'closed' AND t.ended_at > %(now)s::timestamptz - %(give_up)s::interval AND t.ended_at + m.wait <= %(now)s AND NOT t.trade_id || m.moment = ANY(%(later)s)
    AND NOT EXISTS (SELECT 1 FROM ai_trader.trade_moment x WHERE x.trade_id = t.trade_id AND x.moment = m.moment) ORDER BY t.ended_at LIMIT 1'''

# the oldest ring of an alarm whose 72 hours are over and that is not measured
RING = '''SELECT r.ring_id, r.at, r.tickers::text[] AS tickers FROM ai_trader.alarm_ring r WHERE r.at > %(now)s::timestamptz - %(give_up)s::interval AND r.at + %(after)s::interval <= %(now)s AND NOT 'ring' || r.ring_id = ANY(%(later)s)
    AND NOT EXISTS (SELECT 1 FROM ai_trader.ring_after x WHERE x.ring_id = r.ring_id) ORDER BY r.at LIMIT 1'''


def kept(sheet):
    """{timeframe: {indicator.output: its value and its place in the coin's own 30 days}}: what is worth comparing between trades"""
    def one(f, key, k, kind):
        v, pct = value_of(f, key, k)
        return {'on': bool(v)} if kind == 'flag' else {'v': v} if pct is None else {'v': v, 'pct': pct}
    return {f['tf']: {f'{key}.{k}': one(f, key, k, r['kind']) for key, outs in f['readings'].items() for k, r in outs.items() if value_of(f, key, k)} for f in sheet['frames']}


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
