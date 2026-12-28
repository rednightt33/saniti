"""An independent simulator of the paper engine's documented rules (apps/ai-gateway/README.md), written by an auditor who did not write the engine (2026-12-28), run beside the real one on the same random candles:
sizes, moved stops, gaps, funding, the day's limit, holes in the candles. usage: AI_TRADER_TEST_POSTGRES_URL=... python sim.py <candles> <seed> [adjust]      Expected: "differences 0"."""
import asyncio
import random
import sys
from collections import Counter

from harness import T0, Run, database

FEE, YEAR, WIB = 0.001, 365 * 86400, 7 * 3600
COINS = {'CRYPTO:BTC': 48000.0, 'CRYPTO:PEPE': 0.0000037, 'CRYPTO:PUMP': 0.003073, 'CRYPTO:HYPE': 67.87, 'CRYPTO:RAY': 1.2585}


class Sim:
    """README / EXEC: in at the next 5-minute open; stop first; gap at the open; 0.1% a side; funding per candle held; size from risk and stop, all positions within 5x; 3 positions; 5% closed loss a WIB day"""
    def __init__(self):
        self.trades, self.start = [], 10000.0

    def balance(self):
        return self.start + sum(t['usd'] for t in self.trades if t['status'] == 'closed')

    def alive(self):
        return [t for t in self.trades if t['status'] in ('entering', 'open')]

    def held(self, coin):
        return next((t for t in self.alive() if t['coin'] == coin), None)

    def open(self, now, coin, side, stop, target, risk):
        day = (now + WIB) // 86400
        today = sum(t['usd'] for t in self.trades if t['status'] == 'closed' and (t['ended'] + WIB) // 86400 == day)
        began = self.start + sum(t['usd'] for t in self.trades if t['status'] == 'closed' and (t['ended'] + WIB) // 86400 < day)
        if self.held(coin) or len(self.alive()) >= 3:
            return 'refused'
        if today <= -began * .05:
            return 'refused day loss'
        self.trades.append(dict(coin=coin, side=side, stop=stop, target=target, risk=min(risk, 1), made=now, status='entering', funding=0.0, close_from=None, pending=[], begin=(now // 300 + 1) * 300))
        return 'ok'

    def step(self, at, candles):
        """every trade over one closed candle of its coin, the oldest trade first"""
        self.known = {**getattr(self, 'known', {}), **{k: v[4] for k, v in candles.items() if v[4] is not None}}      # until the rate is there, the last known one
        for t in self.trades:
            if t['coin'] not in candles or t['status'] not in ('entering', 'open') or at < t['begin']:
                if t['status'] == 'entering' and at + 300 - t['begin'] > 1800:
                    t['status'] = 'not_entered'
                continue
            o, h, l, c, rate = candles[t['coin']]
            rate = self.known.get(t['coin'])
            d = 1 if t['side'] == 'long' else -1
            while t['pending'] and at >= t['pending'][0][0]:
                _, t['stop'], t['target'] = t['pending'].pop(0)
            first = t['status'] == 'entering'
            if first:
                if at - t['begin'] > 1500:
                    t['status'] = 'not_entered'
                    continue
                if d * (o - t['stop']) <= 0 or t['target'] is not None and d * (o - t['target']) >= 0:
                    t['status'] = 'not_entered'
                    continue
                day = (at + WIB) // 86400              # a loss of the day that came between the decision and its candle
                done = [x for x in self.trades if x['status'] == 'closed' and x['ended'] <= at]
                today, began = sum(x['usd'] for x in done if (x['ended'] + WIB) // 86400 == day), self.start + sum(x['usd'] for x in done if (x['ended'] + WIB) // 86400 < day)
                if today <= -began * .05:
                    t['status'] = 'not_entered'
                    continue
                bal = self.balance()
                lost = abs(o - t['stop']) + FEE * (o + t['stop'])
                in_use = sum(x['q'] * x['price'] for x in self.trades if x['status'] == 'open')
                room = bal * 5 - in_use
                if room <= 0:
                    t['status'] = 'not_entered'
                    continue
                q = min(bal * t['risk'] / 100 / lost, room / o)
                t.update(status='open', entry=o, q=q, risk_usd=q * lost, price=o, entry_at=at)
            out = None
            if not first:
                if d * (o - t['stop']) <= 0:
                    out = (o, 'gap' if o != t['stop'] else 'stop')
                elif t['close_from'] is not None and at >= t['close_from']:
                    out = (o, 'ai')
                elif t['target'] is not None and d * (o - t['target']) >= 0:
                    out = (o, 'target')
            if out is None:
                worst, best = (l, h) if d > 0 else (h, l)
                if d * (worst - t['stop']) <= 0:
                    out = (t['stop'], 'stop')
                elif t['target'] is not None and d * (best - t['target']) >= 0:
                    out = (t['target'], 'target')
            if out is None:
                if rate is not None:
                    t['funding'] += d * t['q'] * c * rate / 100 * 300 / YEAR
                t['price'] = c
                continue
            x, why = out
            usd = d * t['q'] * (x - t['entry']) - FEE * t['q'] * (t['entry'] + x) - t['funding']
            t.update(status='closed', exit=x, why=why, usd=usd, r=usd / t['risk_usd'], price=x, ended=at if why in ('ai', 'gap') or x == o else at + 300)

    def value(self):
        v = self.balance()
        for t in self.trades:
            if t['status'] == 'open':
                d = 1 if t['side'] == 'long' else -1
                v += d * t['q'] * (t['price'] - t['entry']) - FEE * t['q'] * (t['entry'] + t['price']) - t['funding']
        return v


def sig(v):
    return float(f'{v:.6g}')


async def main(steps, seed, adjust):
    rnd = random.Random(seed)
    with database() as db:
        r, s = Run(db, COINS), Sim()
        await r.open()
        await r.look()
        counts, T = Counter(), T0
        for step in range(steps):
            # the candle [T, T+300) closes
            for coin, bars in r.m.bars.items():
                if rnd.random() < .04:                           # a candle that is missing
                    counts['missing'] += 1
                    continue
                prev = bars[-1][4]
                o = prev if rnd.random() < .8 else sig(prev * (1 + rnd.uniform(-.015, .015)))
                c = sig(o * (1 + rnd.gauss(0, .004)))
                h = sig(max(o, c) * (1 + abs(rnd.gauss(0, .003))))
                l = sig(min(o, c) * (1 - abs(rnd.gauss(0, .003))))
                rate = None if rnd.random() < .05 else rnd.uniform(-60, 90)
                r.bar(coin, T, o, max(h, o, c), min(l, o, c), c, rate)
            r.m.now = T + 305
            await r.look()
            s.step(T, {coin: bars[-1][1:6] for coin, bars in r.m.bars.items() if bars[-1][0] == T})
            T += 300
            # the AI decides while the next candle is running
            if rnd.random() < .45:
                coin = rnd.choice(list(COINS))
                price = r.m.bars[coin][-1][4]
                held = s.held(coin)
                now = T + 20
                r.m.now = now
                if held is None:
                    side = rnd.choice(['long', 'short'])
                    d = 1 if side == 'long' else -1
                    stop = sig(price * (1 - d * rnd.uniform(.003, .02)))
                    target = None if rnd.random() < .2 else sig(price * (1 + d * rnd.uniform(.003, .03)))
                    r.decide('open', coin, side, stop, target, at=now)
                    counts['open asked'] += 1
                    counts['open ' + s.open(now, coin, side, stop, target, 1.0)] += 1
                elif held['status'] == 'open' and rnd.random() < .25:
                    r.decide('close', coin, at=now)
                    held['close_from'] = held['close_from'] or now
                    counts['close'] += 1
                elif adjust and held['status'] == 'open' and rnd.random() < .5:
                    d = 1 if held['side'] == 'long' else -1
                    new = sig(price * (1 - d * rnd.uniform(.001, .006)))
                    if d * (new - (held['pending'][-1][1] if held['pending'] else held['stop'])) > 0:
                        r.decide('adjust', coin, stop=new, at=now)
                        held['pending'].append(((now // 300 + 1) * 300, new, held['target']))
                        counts['adjust'] += 1
                r.m.now = now + 8
                await r.look()
        got = r.rows('SELECT * FROM ai_trader.trade ORDER BY trade_id')
        bad = []
        if len(got) != len(s.trades):
            bad.append(('count', len(got), len(s.trades)))
        for i, (g, w) in enumerate(zip(got, s.trades)):
            diff = []
            if g['status'] != w['status']:
                diff.append(('status', g['status'], w['status']))
            elif w['status'] in ('open', 'closed'):
                for a, b, tol in (('entry', 'entry', 0), ('quantity', 'q', 1e-9), ('risk_usd', 'risk_usd', 1e-6)):
                    if abs(g[a] - w[b]) > tol * max(1, abs(w[b])):
                        diff.append((a, g[a], w[b]))
                if abs(g['funding_usd'] - w['funding']) > .005:
                    diff.append(('funding', g['funding_usd'], w['funding']))
                if w['status'] == 'closed':
                    if g['exit'] != w['exit'] or g['ended_by'] != w['why']:
                        diff.append(('exit', (g['exit'], g['ended_by']), (w['exit'], w['why'])))
                    if abs(g['result_usd'] - w['usd']) > .005 or abs(g['result_r'] - w['r']) > 1e-6:
                        diff.append(('result', round(g['result_usd'], 2), round(w['usd'], 2)))
            if diff:
                bad.append((i + 1, w['coin'], w['side'], diff))
        counts.update('status ' + t['status'] for t in s.trades)
        counts.update('by ' + t['why'] for t in s.trades if t['status'] == 'closed')
        counts.update('side ' + t['side'] for t in s.trades)
        print(dict(counts))
        print('trades', len(got), 'differences', len(bad))
        for b in bad[:6]:
            print('  ', b)
        closed = sum(t['result_usd'] for t in got if t['status'] == 'closed')
        print('balance engine %.2f sim %.2f' % (10000 + closed, s.balance()))
        from app.engine import state
        async with r.e.pool.connection() as c:
            st = await state.of(c, r.trader, r.e.desk, r.e.late)
        print('value engine %.2f sim %.2f' % (st['value'], s.value()))
        print('record', st['record'])
        won = [t['r'] for t in s.trades if t['status'] == 'closed']
        print('record sim trades', len(won), 'won', sum(v > 0 for v in won), 'average', sum(won) / len(won))
        print('closed list shown', len(st['closed']), 'its total $', round(sum(t['result_usd'] for t in st['closed']), 2), ' all closed $', round(closed, 2))
        levs = r.rows("SELECT max(leverage) AS m, count(*) FILTER (WHERE risk_usd < 99) AS capped FROM ai_trader.trade")
        print('max per-trade leverage, trades with risk under $99:', levs)
        await r.stop()


if __name__ == '__main__':
    asyncio.run(main(int(sys.argv[1]), int(sys.argv[2]), 'adjust' in sys.argv))
