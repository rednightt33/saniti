"""does a farther target hold strategy by strategy, on the dates nobody picked on, and is it worth choosing one for each"""
import datetime, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from exits import *
G = collections.defaultdict(list)
for q in P['signals']:
    if q[0] in SS:
        G[q[0]].append((q[1], q[2], q[3:]))
tf_ = lambda i: SS[i]['entry']['timeframe']      # noqa: E731
near = lambda v, grid: min(grid, key=lambda g: abs(g - v))      # noqa: E731
now = {i: (near(SS[i]['entry']['stop_atr'], ADV), near(SS[i]['entry']['target_atr'], FAV), 48 if SS[i]['hours'] > 24 else 24) for i in G}
C = [(s, t, h) for h in (24, 48) for s in ADV[1:7] for t in FAV + [None] if t is None or t >= 1.2 * s]


def m(i, rows, ex):
    v = [end(x, tf_(i), *ex) for _, _, x in rows]
    w, l = [q[1] for q in v if q[1] > 0], [-q[1] for q in v if q[1] <= 0]
    return dict(n=len(v), R=st.mean(q[1] for q in v), win=100 * len(w) / len(v), ratio=st.mean(w) / st.mean(l) if w and l else 0, v=v)


def seen(i, c, t):
    f = SS[i]['first'] or {}
    return None if 'from' not in f else 'CRYPTO:' + c in (SS[i]['seen'] or []) and f['from'] <= t < f['to']


big = [i for i in G if len(G[i]) >= 40]
print('strategies with 40 trades or more', len(big))
for name, pick in (('as they are now', lambda i: now[i]), ('stop as now, target 10 ATR, 48h', lambda i: (now[i][0], 10, 48)), ('stop as now, no target, 48h', lambda i: (now[i][0], None, 48)), ('stop 1.5, target 6, 48h', lambda i: (1.5, 6, 48)), ('stop 2, target 10, 48h', lambda i: (2, 10, 48))):
    r = [m(i, G[i], pick(i)) for i in big]; b = [m(i, G[i], now[i]) for i in big]
    out = [q[1] for i in G for c, t, x in G[i] if seen(i, c, t) is False for q in [end(x, tf_(i), *pick(i))]]
    print(f"{name:34} win/loss median {st.median(x['ratio'] for x in r):.2f}  won {st.median(x['win'] for x in r):.0f}%  R {st.median(x['R'] for x in r):+.3f}  better than now {sum(x['R'] > y['R'] for x, y in zip(r, b))} of {len(r)}  "
          f"win/loss >= 2: {sum(x['ratio'] >= 2 for x in r)}, and R > 0.1 {sum(x['ratio'] >= 2 and x['R'] > .1 for x in r)}, and won >= 40% {sum(x['ratio'] >= 2 and x['R'] > .1 and x['win'] >= 40 for x in r)}   unseen dates: {len(out)} trades R {st.mean(out):+.3f} +- {1.645 * st.pstdev(out) / math.sqrt(len(out)):.3f}")
# picked for each strategy in every other month, weighed in the months between
month = lambda t: (lambda d: d.year * 12 + d.month)(datetime.datetime.fromtimestamp(t, datetime.timezone.utc))      # noqa: E731
for least in (0, 2):
    got, was, uni, ra = [], [], [], []
    for i in big:
        for half in (0, 1):
            a, b = [q for q in G[i] if month(q[1]) % 2 == half], [q for q in G[i] if month(q[1]) % 2 != half]
            if len(a) < 20 or len(b) < 20:
                continue
            best = max(((x['R'], ex) for ex in C for x in [m(i, a, ex)] if x['ratio'] >= least), key=lambda y: y[0], default=None)
            if best is None:
                continue
            y = m(i, b, best[1]); got += [q[1] for q in y['v']]; ra.append(y['ratio']); was += [q[1] for q in m(i, b, now[i])['v']]; uni += [q[1] for q in m(i, b, (2, 10, 48))['v']]
    print(f'picked per strategy, win/loss at least {least}, weighed on the other months: R {st.mean(got):+.3f} (win/loss {st.median(ra):.2f}); as now {st.mean(was):+.3f}; stop 2 target 10 for all {st.mean(uni):+.3f}; {len(got)} trades')
# by timeframe and by side
for k, f in (('15m', lambda i: tf_(i) == '15m'), ('1h', lambda i: tf_(i) == '1h'), ('4h', lambda i: tf_(i) == '4h'), ('long', lambda i: SS[i]['entry']['side'] == 'long'), ('short', lambda i: SS[i]['entry']['side'] == 'short'), ('launched', lambda i: SS[i]['launched'])):
    for ex in ((2, 3, 48), (2, 10, 48), (2, 10, 168)):
        print(f'{k:9}{ex!s:15}', say([end(x, tf_(i), *ex) for i in G if f(i) for _, _, x in G[i]]))
