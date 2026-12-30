"""each trade EDGE opened, judged again from raw candles by code of its own (nothing of apps/asset-indicator-worker or the engine): were all conditions of the rule true at that close and not at the close before; did it go in at the open of the
candle 5 minutes after; do stop and target stand as many ATR away as the rule says, which is how the statistics are counted; when did a candle first touch one; was it held no longer than the rule holds. SAME: the answer of same_rules.py, unpacked"""
import datetime, json, os, statistics as st

D = json.load(open(os.environ['SAME']))
STEP = {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400}
sec = lambda s: int(datetime.datetime.fromisoformat(s).timestamp())      # noqa: E731
wib = lambda t: datetime.datetime.fromtimestamp(t + 7 * 3600, datetime.timezone.utc).strftime('%d %b %H:%M')      # noqa: E731


class Table:
    """one coin and timeframe: the candles, the figures of the contract as they came, and of the price counted here"""
    def __init__(self, h):
        self.h, self.at = h, {t: i for i, t in enumerate(h['t'])}
        self.o, self.hi, self.lo, self.c, self.v = (h[k] for k in ('open', 'high', 'low', 'close', 'volume'))
        self.own = {}

    def price(self, k):
        return {None: self.c, 'close': self.c, 'open': self.o, 'high': self.hi, 'low': self.lo, 'volume': self.v}[k]

    def counted(self, name):
        """the indicators of the price by their plain definitions"""
        if name in self.own:
            return self.own[name]
        c, hi, lo, v, n = self.c, self.hi, self.lo, self.v, len(self.c)
        out = [None] * n
        if name in ('rsi.rsi', 'atr.atr'):                  # Wilder, 14
            if name[0] == 'r':
                up, dn = [max(c[i] - c[i - 1], 0) if i else 0 for i in range(n)], [max(c[i - 1] - c[i], 0) if i else 0 for i in range(n)]
                a, b = sum(up[1:15]) / 14, sum(dn[1:15]) / 14
                for i in range(14, n):
                    if i > 14:
                        a, b = (a * 13 + up[i]) / 14, (b * 13 + dn[i]) / 14
                    out[i] = 100 - 100 / (1 + a / b) if b else 100
            else:
                tr = [hi[i] - lo[i] if not i else max(hi[i] - lo[i], abs(hi[i] - c[i - 1]), abs(lo[i] - c[i - 1])) for i in range(n)]
                a = sum(tr[:14]) / 14
                for i in range(13, n):
                    a = a if i == 13 else (a * 13 + tr[i]) / 14
                    out[i] = a
        elif name == 'ema.ema':                             # 20
            a = sum(c[:20]) / 20
            for i in range(19, n):
                a = a if i == 19 else a + 2 / 21 * (c[i] - a)
                out[i] = a
        elif name.startswith('roc'):
            k = 12
            out = [100 * (c[i] / c[i - k] - 1) if i >= k else None for i in range(n)]
        elif name == 'cmf.cmf':                             # 20
            m = [((c[i] - lo[i]) - (hi[i] - c[i])) / (hi[i] - lo[i]) * v[i] if hi[i] > lo[i] else 0 for i in range(n)]
            out = [sum(m[i - 19:i + 1]) / sum(v[i - 19:i + 1]) if i >= 19 and sum(v[i - 19:i + 1]) else None for i in range(n)]
        elif name == 'rvol.rvol':                           # 20
            out = [v[i] / (sum(v[i - 19:i + 1]) / 20) if i >= 19 else None for i in range(n)]
            self.own['rvol before'] = [v[i] / (sum(v[i - 20:i]) / 20) if i >= 20 else None for i in range(n)]
        elif name == 'bollinger_width.bandwidth':
            out = [100 * 4 * st.pstdev(c[i - 19:i + 1]) / (sum(c[i - 19:i + 1]) / 20) if i >= 19 else None for i in range(n)]
        else:
            return None
        self.own[name] = out
        return out

    def raw(self, ind, output, i):
        if i < 0 or i >= len(self.c):
            return None
        if ind == 'price':
            return self.price(output)[i]
        mine = self.counted(f'{ind}.{output}')
        x = (mine or self.h['columns'][f'{ind}.{output}'])[i] if mine or f'{ind}.{output}' in self.h['columns'] else self.h['columns'][ind][i]
        return x


T = {k: Table(h) for k, h in D['history'].items() if 'error' not in h}


def value(tb, r, i):
    """a figure at candle i, or over the candles up to it"""
    x, o = tb.raw(r['indicator'], r.get('output'), i), r.get('over')
    if x is None or not o:
        return x
    w = [y for y in (tb.raw(r['indicator'], r.get('output'), k) for k in range(i - o['n'] + 1, i + 1)) if y is not None]
    if o['how'] == 'change':
        y = tb.raw(r['indicator'], r.get('output'), i - o['n'])
        return None if y is None else x - y
    if o['how'] == 'place':
        lo, hi = (min(tb.lo[i - o['n'] + 1:i + 1]), max(tb.hi[i - o['n'] + 1:i + 1])) if r['indicator'] == 'price' else (min(w), max(w))
        return 100 * (x - lo) / (hi - lo)
    return {'min': min, 'max': max, 'sum': sum, 'mean': lambda q: sum(q) / len(q)}[o['how']](w)


def side(tb, c, i, j):
    """does the figure stand on the side the condition names at candle i; j: the candle of the setup -> (bool, the two numbers)"""
    up, x = c['op'] in ('above', 'crosses_above'), value(tb, c, i)
    if c.get('than'):
        y = c['than']
        L = value(tb, y, j if y.get('setup') else i - (y.get('before') or 0))
        L = None if L is None else L + (c.get('level') or 0)
    elif c['compare'] == 'percentile':                      # beside its last 100 values, itself among them: a running sum by its change over 20 candles
        col = lambda k: tb.raw(c['indicator'], c['output'], k)      # noqa: E731
        w = [col(k) for k in range(i - 99, i + 1)]
        return (100 * sum(q < x for q in w) / 99 > c['level'] if up else 100 * (sum(q <= x for q in w) - 1) / 99 < c['level']), (round(100 * sum(q < x for q in w) / 99, 1), c['level'])
    else:
        L = c['level']
        if c['indicator'] == 'ema':                         # a line is compared by how far the price stands from it, in percent
            x = 100 * (tb.c[i] / x - 1)
    return None if x is None or L is None else (x > L if up else x < L), (x, L)


def once(tb, c, i, j):
    now, nums = side(tb, c, i, j)
    if c['op'].startswith('crosses'):
        now = bool(now) and side(tb, c, i - 1, j)[0] is False
    return bool(now), nums


def holds(t, tf, c, close, j=None):
    """one condition at the close `close` -> (true, its numbers at the newest candle it was true at). j: the close of the setup's candle"""
    tb = T[f'{c.get("ticker") or t["ticker"]}|{tf}']
    i, jj = tb.at.get(close - STEP[tf]), None if j is None else tb.at.get(j - STEP[tf])
    first = None
    for k in range(i, i - (c.get('within') or 1), -1):
        ok, nums = once(tb, c, k, jj)
        first = first or nums
        if ok:
            return True, nums, i - k
    return False, first, None


def rule(t, close):
    """is the whole rule true at this close -> (true, [(condition, true, numbers, candles ago)])"""
    e, tf = t['rule'], t['rule']['timeframe']
    s = e.get('setup')
    if not s:
        got = [(c, *holds(t, tf, c, close)) for c in e['conditions']]
        return all(g[1] for g in got), got
    last = None
    for back in range(1, s['within'] + 1):
        j = close - back * STEP[tf]
        before = [(c, *holds(t, tf, c, j)) for c in s['conditions']]
        if all(g[1] for g in before):
            got = [(c, *holds(t, tf, c, close, j)) for c in e['conditions']]
            last = last or got
            if all(g[1] for g in got):
                return True, got + [(f'setup, {back} candle(s) before', True, [g[2] for g in before], back)]
    return False, (last or [(c, *holds(t, tf, c, close, close)) for c in e['conditions']]) + [('setup', last is not None, None, None)]


def name(c):
    if isinstance(c, str):
        return c
    y = c.get('than')
    return f"{c['indicator']}{'.' + c['output'] if c.get('output') else ''}{' ' + str(c['over']) if c.get('over') else ''} {c['op']} {c['level'] if not y else y['indicator'] + '.' + str(y.get('output')) + (' ' + str(y['over']) if y.get('over') else '')}{' within ' + str(c['within']) if c.get('within') else ''}{' of ' + c['ticker'] if c.get('ticker') else ''}"


if __name__ == '__main__':
    for t in D['trades']:
        if not t['by_edge']:
            continue
        e, tf, up, close, came = t['rule'], t['rule']['timeframe'], 1 if t['side'] == 'long' else -1, sec(t['candle_closed_at']), sec(t['entry_at'])
        ok, got = rule(t, close)
        before, _ = rule(t, close - STEP[tf])
        five, tb = T[t['ticker'] + '|5m'], T[f"{t['ticker']}|{tf}"]
        i = tb.at[close - STEP[tf]]
        atr = tb.counted('atr.atr')[i]
        print(f"\n# {t['trade_id']} {t['trader']} {t['side']} {t['ticker']} {t['name']} v{t['version']} {tf}, close {wib(close)} WIB")
        print('  ENTRY every condition true:', ok, '| at the candle before:', before)
        for g in got:
            print('     ', 'ok ' if g[1] else 'NO ', name(g[0]), g[2], f'({g[3]} candles ago)' if g[3] and not isinstance(g[0], str) else '')
        o = five.o[five.at[came]]
        print(f"  IN {t['entry']} at {wib(came)}; open of the candle 5 minutes after the close: {o} {'same' if came == close + 300 and abs(o - t['entry']) < 1e-12 else 'NOT THE SAME'}; the close it was judged at {tb.c[i]}")
        near, far = up * (t['entry'] - t['first_stop']), e['target_atr'] * atr
        target = t['entry'] + up * t['target_distance'] if t['target_distance'] else t['said_target']
        print(f"  STOP {t['first_stop']} = {near / atr:.3f} ATR (rule {e['stop_atr']}); TARGET {target:.6g} = {up * (target - t['entry']) / atr:.3f} ATR (rule {e['target_atr']})")
        # its way by the rule alone, and what was done
        end = came + t['hours'] * 3600; way = None
        for k in range(five.at[came], len(five.c)):
            if five.h['t'][k] >= end:
                way = ('time', five.o[k], five.h['t'][k]); break
            w, b = (five.lo[k], five.hi[k]) if up > 0 else (five.hi[k], five.lo[k])
            if up * (w - t['first_stop']) <= 0:
                way = ('stop', t['first_stop'], five.h['t'][k] + 300); break
            if up * (b - target) >= 0:
                way = ('target', target, five.h['t'][k] + 300); break
        print('  BY THE RULE', way and (way[0], way[1], wib(way[2])), '| REALLY', t['status'], t['ended_by'], t['exit'], t['ended_at'] and wib(sec(t['ended_at'])), 'R', t['result_r'] and round(t['result_r'], 2), '| moved:', [(wib(sec(m['at'])), m['action'], m['stop'], m['target']) for m in t['moves'] or [] if m['action'] != 'open'])
