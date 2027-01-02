"""EXEC-TRADE-FLOW-IND UD641, EXEC UD1173: the days the alerts on Trade Flow and on the band of Institutional vs Retail Net must ring, counted a second way from the same rows, without the Terminal's formulas.
DATA names a folder with <TICKER>/px_, bk_, tfd_ (rows as run.mjs reads them) and classes.json (broker code to its class). Prints {ticker: {alert: [days]}} as JSON to OUT. run_trade.mjs plays the same alerts through the engine.
  DATA=... OUT=... python3 count_trade.py BBRI GOTO"""
import json, math, os, sys
from collections import defaultdict
D = os.environ['DATA']
classes = json.load(open(f'{D}/classes.json'))


def sma_sd(xs):
    m = sum(xs) / len(xs)
    return m, math.sqrt(max(0.0, sum((x - m) ** 2 for x in xs) / len(xs)))


def band(series, n, k):
    """per day: +1 above, -1 below, 0 inside the mean of the n values before it, plus and minus k deviations; None before there are n in a row"""
    out, run = [None] * len(series), []
    for i, v in enumerate(series):
        if v is not None and len(run) >= n:
            m, sd = sma_sd(run[-n:])
            eps = 1e-9 * max(1, abs(m))
            out[i] = 1 if v > m + k * sd + eps else -1 if v < m - k * sd - eps else 0
        run = run + [v] if v is not None else []
    return out


def count(K):
    rd = lambda f: json.load(open(f'{D}/{K}/{f}_{K}.json'))['rows']
    px = [r for r in rd('px') if r[1] is not None and r[4] is not None]
    days = [r[0] for r in px]; at = {d: i for i, d in enumerate(days)}; close = [r[4] for r in px]; N = len(days)
    T = {at[r[0]]: [float(x) if x is not None else None for x in r[1:7]] for r in rd('tfd') if r[0] in at}
    first = min(T)
    out = {}
    def window(i, w):
        return range(i - w + 1, i + 1) if i in T and i - w + 1 >= first else None
    def over(w, f):
        return [None if window(i, w) is None else f([j for j in window(i, w) if j in T], i) for i in range(N)]
    both = lambda js: (sum(T[j][0] for j in js), sum(T[j][1] for j in js))
    net = over(1, lambda js, i: both(js)[0] - both(js)[1] if sum(both(js)) > 0 else None)
    imb5 = over(5, lambda js, i: 100 * (both(js)[0] - both(js)[1]) / sum(both(js)) if sum(both(js)) > 0 else None)
    side = band(net, 100, 2)
    out['net_out'] = [days[i] for i in range(N) if side[i] in (1, -1)]
    out['net_above'] = [days[i] for i in range(N) if side[i] == 1]
    out['imb_over_20'] = [days[i] for i in range(N) if imb5[i] is not None and imb5[i] > 20]
    way = [0] + [(close[i] > close[i - 1]) - (close[i] < close[i - 1]) for i in range(1, N)]
    def of_way(w):
        def f(js, i):
            b, s = both([j for j in js if way[j] == w]); return 100 * (b - s) / (b + s) if b + s > 0 else None
        return over(20, f)
    out['up_over_0'] = [days[i] for i, v in enumerate(of_way(1)) if v is not None and v > 0]
    out['down_over_0'] = [days[i] for i, v in enumerate(of_way(-1)) if v is not None and v > 0]
    def gap(js, i):
        a = b = 0.0
        for j in js:
            bv, sv, bl, sl = T[j][:4]
            if bv and sv and bl and sl:
                a += ((bv / bl) / (sv / sl) - 1) * (bv + sv); b += bv + sv
        return 100 * a / b if b else None
    g = over(20, gap)
    out['gap_over_0.2'] = [days[i] for i, v in enumerate(g) if v is not None and v > .2]
    def ticket(js, i):
        b, s, bf, sf = (sum(T[j][k] for j in js) for k in (0, 1, 4, 5)); return (b / bf) / (s / sf) if bf and sf and s else None
    out['ticket_over_1'] = [days[i] for i, v in enumerate(over(20, ticket)) if v is not None and v > 1]
    # Unexplained Move: the rest of each day's change after a line fitted on the 60 days before it, five of them in deviations
    x = [((T[i][0] - T[i][1]) / (T[i][0] + T[i][1])) if i in T and T[i][0] + T[i][1] > 0 else 0.0 for i in range(N)]
    y = [0.0] + [max(-35, min(35, 100 * (close[i] / close[i - 1] - 1))) for i in range(1, N)]
    rest = [None] * N
    for k in range(first + 60, N):
        X, Y = x[k - 60:k], y[k - 60:k]; mx, my = sum(X) / 60, sum(Y) / 60; vx = sum((a - mx) ** 2 for a in X)
        if vx / 60 > 1e-12:
            b = sum((a - mx) * (c - my) for a, c in zip(X, Y)) / vx; rest[k] = y[k] - (my + b * (x[k] - mx))
    hi, lo = [], []
    for t in range(first + 64, N):
        five = rest[t - 4:t + 1]
        if t not in T or any(v is None for v in five): continue
        Y = y[t - 59:t + 1]; m = sum(Y) / 60; sd = math.sqrt(sum((v - m) ** 2 for v in Y) / 59)
        if sd > 0:
            v = sum(five) / (sd * math.sqrt(5)); (hi if v >= 1.5 else lo if v <= -1.5 else []).append(days[t])
    out['move_high'], out['move_low'] = hi, lo
    # the band of Institutional vs Retail Net: what the one group bought net less what the other did, over 20 days on the regular board, in % of all that was bought
    per = defaultdict(lambda: defaultdict(float)); have = set()
    for d, b, inv, m, bv, sv, *more in rd('bk'):
        if d in at:
            have.add(at[d])
            if m == 'Regular': per[at[d]][classes.get(b)] += float(bv) - float(sv); per[at[d]]['all'] += float(bv)
    start, value = min(have), [None] * N
    for t in range(N):
        js = range(t - 19, t + 1)
        if t in have and t - 19 >= start:
            bought = sum(per[j]['all'] for j in js)
            if bought: value[t] = 100 * sum(per[j]['Institutional-heavy'] - per[j]['Retail-heavy'] for j in js) / bought
    side = band(value, 120, 1)
    out['band_out'] = [days[i] for i in range(N) if side[i] in (1, -1)]
    out['band_below'] = [days[i] for i in range(N) if side[i] == -1]
    return out


if __name__ == '__main__':
    res = {}
    for K in sys.argv[1:]:
        res[K] = count(K)
    json.dump(res, open(os.environ['OUT'], 'w')); print({k: {a: len(v) for a, v in x.items()} for k, x in res.items()})
