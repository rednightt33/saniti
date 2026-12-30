"""every rule at every close since it is watched live, judged by code of its own (nothing of apps/asset-indicator-worker), and matched both ways with the signals that came live. Then how each of those signals went, followed on 5-minute candles.
ALL: the answer of all_signals.py, unpacked"""
import collections, datetime, json, math, os

D = json.load(open(os.environ['ALL']))
STEP, BACK, CAT = {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400}, 20, D['catalog']
wib = lambda t: datetime.datetime.fromtimestamp(t + 7 * 3600, datetime.timezone.utc).strftime('%d %b %H:%M')      # noqa: E731


class Table:
    def __init__(self, h):
        self.h, self.at = h, {t: i for i, t in enumerate(h['t'])}

    def raw(self, ind, out, i):
        if i < 0 or i >= len(self.h['t']):
            return None
        if ind == 'price':
            return self.h[out or 'close'][i]
        return self.h['columns'][f'{ind}.{out}'][i]

    def shown(self, ind, out, i):
        """the number an indicator's own figure is compared by: a line by how far the price stands from it, a running sum by its change over 20 candles"""
        k, x = CAT[ind]['outs'][out], self.raw(ind, out, i)
        if x is None:
            return None
        if k == 'line':
            return 100 * (self.h['close'][i] / x - 1) if x else None
        if k in ('running', 'compound'):
            y = self.raw(ind, out, i - BACK)
            if y is None or k == 'running' and any(self.raw(ind, out, q) is None for q in range(i - BACK, i)):
                return None
            return x - y if k == 'running' else 100 * (x / y - 1) if y else None
        return float(x) if isinstance(x, bool) else x


T = {k: Table(h) for k, h in D['history'].items() if 'error' not in h}
for k, h in D['history'].items():
    if 'error' in h:
        print('NOT READ', k, h['error'])


def over(tb, r, i):
    """a figure at candle i, or over the candles up to it"""
    f = lambda q: tb.raw(r['indicator'], r.get('output'), q)      # noqa: E731
    x, o = f(i), r.get('over')
    if x is None or not o:
        return x
    n, how = o['n'], o['how']
    if how in ('change', 'change_pct'):
        y = f(i - n)
        if y is None or r['indicator'] != 'price' and CAT[r['indicator']]['outs'][r['output']] == 'running' and any(f(q) is None for q in range(i - n, i)) or how == 'change_pct' and not y:
            return None
        return x - y if how == 'change' else 100 * (x - y) / abs(y)
    w = [f(q) for q in range(i - n + 1, i + 1)]
    v = [q for q in w if q is not None]
    if 2 * len(v) < n or how == 'sum' and len(v) < n:
        return None
    if how == 'place':
        lo, hi = (min(q for q in tb.h['low'][i - n + 1:i + 1]), max(q for q in tb.h['high'][i - n + 1:i + 1])) if r['indicator'] == 'price' else (min(v), max(v))
        return 100 * (x - lo) / (hi - lo) if hi > lo else None
    return {'sum': sum(v), 'mean': sum(v) / len(v), 'min': min(v), 'max': max(v)}[how]


def beside(series, w, i):
    """(the number, its average, how many deviations it stands off, the percentiles it stands above and below) among the last values that are there, itself among them"""
    v, q = [], i
    while q >= 0 and len(v) < w['len']:
        y = series(q)
        if y is not None:
            v.append(y)
        q -= 1
    x = v[0]
    avg = sum(v[:w['avg']]) / w['avg'] if len(v) >= w['avg'] else None
    if len(v) < w['len']:
        return x, avg, None, None, None
    m = sum(v) / len(v); s = math.sqrt(sum((y - m) ** 2 for y in v) / len(v))
    return x, avg, (x - m) / s if s > 0 else 0, 100 * sum(y < x for y in v) / (len(v) - 1), 100 * (sum(y <= x for y in v) - 1) / (len(v) - 1)


def stands(c, coin, tf, i, j):
    """is the condition's figure on its side at candle i of its own timeframe; j: the candle of the setup. None: there is no such number"""
    tb, up = T[f'{coin}|{tf}'], c['op'] in ('above', 'crosses_above')
    if c['compare'] == 'value' and (c.get('over') or c.get('than') or c['indicator'] == 'price'):
        x, y = over(tb, c, i), c.get('than')
        if y:
            other = T[f"{y['ticker']}|{tf}"] if y.get('ticker') else tb
            k = (j if y.get('setup') else i) - (y.get('before') or 0)
            k = k if other is tb else other.at.get(tb.h['t'][k], -1) if 0 <= k < len(tb.h['t']) else -1
            L = over(other, y, k)
            L = None if L is None else L + (c.get('level') or 0)
        else:
            L = c['level']
        return None if x is None or L is None else x > L if up else x < L
    if c['compare'] == 'value':
        x = next((v for v in (tb.shown(c['indicator'], c['output'], q) for q in range(i, i - 4, -1)) if v is not None), None)
        return None if x is None else x > c['level'] if up else x < c['level']
    f = (lambda q: over(tb, c, q)) if c.get('over') else lambda q: tb.shown(c['indicator'], c['output'], q)
    if f(i) is None:
        return None
    x, avg, sd, lo, hi = beside(f, (CAT.get(c['indicator']) or {}).get('window') or {'avg': 20, 'len': 100}, i)
    if c['compare'] == 'average':
        return None if avg is None else x > avg if up else x < avg
    if c['compare'] == 'sd':
        return None if sd is None else sd > c['level'] if up else sd < c['level']
    return None if lo is None else lo > c['level'] if up else hi < c['level']


def once(c, coin, tf, i, j):
    return stands(c, coin, tf, i, j) is True and (not c['op'].startswith('crosses') or stands(c, coin, tf, i - 1, j) is False)


def one(c, coin, tf, close, j):
    """one condition, or one in its place, at the close; j: the close of the setup's candle"""
    for x in [c, *(c.get('or') or [])]:
        ct, own = x.get('timeframe') or tf, x.get('ticker') or coin
        tb = T.get(f'{own}|{ct}')
        if tb is None:
            continue
        i = tb.at.get(close // STEP[ct] * STEP[ct] - STEP[ct])
        if i is None:                                       # nobody traded it for a candle: the one before
            i = max((v for t, v in tb.at.items() if t + STEP[ct] <= close), default=None)
        jj = None if j is None else tb.at.get(j - STEP[ct])
        if i is not None and sum(once(x, own, ct, q, jj) for q in range(i, i - (x.get('within') or 1), -1)) >= (x.get('times') or 1):
            return True
    return False


def true(e, coin, tf, close):
    """is all of it true at this close: its conditions, and what came before (a chain of steps)"""
    def step(s, at):                                        # the closes before `at` at which all of step s stood, with the steps before it
        for b in range(1, s['within'] + 1):
            j = at - b * STEP[tf]
            if all(one(c, coin, tf, j, None) for c in s['conditions'] if not (c.get('than') or {}).get('setup')) and (not s.get('setup') or any(all(one(c, coin, tf, j, k) for c in s['conditions']) for k in step(s['setup'], j))):
                yield j
    if not e.get('setup'):
        return all(one(c, coin, tf, close, None) for c in e['conditions'])
    plain, tied = [c for c in e['conditions'] if not (c.get('than') or {}).get('setup')], [c for c in e['conditions'] if (c.get('than') or {}).get('setup')]
    return all(one(c, coin, tf, close, None) for c in plain) and any(all(one(c, coin, tf, close, j) for c in tied) for j in step(e['setup'], close))


if __name__ == '__main__':
    live = {(g['strategy_id'], g['t'], g['at']): g for g in D['signals'] if g['edge']}
    mine, judged = {}, 0
    for r in D['rules']:
        e = r['entry']; tf = e['timeframe']
        for coin in e.get('coins') or r['coins'] or D['coins']:
            tb = T.get(f'{coin}|{tf}')
            if tb is None:
                continue
            last = tb.h['t'][-1] + STEP[tf]
            stop = min(last, r['until'] or last)
            a = (r['since'] // STEP[tf] + 1) * STEP[tf]
            was = true(e, coin, tf, a - STEP[tf])
            for close in range(a, stop + 1, STEP[tf]):
                on = true(e, coin, tf, close); judged += 1
                if on and not was:
                    mine[(r['strategy_id'], coin, close)] = r
                was = on
    both = live.keys() & mine.keys()
    print('closes judged', judged, '| rules', len(D['rules']), '| signals live', len(live), '| by this code', len(mine), '| the same', len(both))
    names = {r['strategy_id']: f"{r['trader']} {r['name']} v{r['version']}" for r in D['rules']}
    for k in sorted(live.keys() - mine.keys(), key=lambda k: k[2]):
        print('  ONLY LIVE', live[k]['signal_id'], names.get(k[0], k[0]), k[1], wib(k[2]), live[k]['answer'], live[k]['why_not'])
    for k in sorted(mine.keys() - live.keys(), key=lambda k: k[2]):
        print('  ONLY HERE', names[k[0]], k[1], wib(k[2]), 'watched since', wib(mine[k]['since']), mine[k]['state'])
