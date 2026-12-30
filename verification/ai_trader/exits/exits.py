"""what stop, target and longest time would have made of the signals of every strategy (paths.py). A trade: the stop first where one candle met both, 0.2% for going in and out. TRADES: the strategies (day.py `trades`), PATHS: the answer of paths.py"""
import collections, json, math, os, statistics as st
P, D = json.load(open(os.environ['PATHS'])), json.load(open(os.environ['TRADES']))
SS = {s['strategy_id']: s for s in D['strategies']}
ADV, FAV, H, STEP = [.75, 1, 1.25, 1.5, 2, 2.5, 3, 4], [1.5, 2, 3, 4, 4.5, 5, 6, 8, 10, 12, 15, 20], [24, 48, 96, 168], {'5m': 300, '15m': 900, '1h': 3600, '4h': 14400}


def end(x, tf, S, T, hours):
    """-> (percent after costs, R, how it ended). S, T in ATR, T None: no target"""
    atr, adv, fav, ends = x[0], x[1], x[2], x[3]
    n = hours * 3600 // STEP[tf]
    a = adv[ADV.index(S)]; f = fav[FAV.index(T)] if T else -1
    a, f = (v if 0 <= v < n else 10 ** 9 for v in (a, f))
    out, how = (-S, 's') if a <= f and a < 10 ** 9 else (T, 't') if f < 10 ** 9 else (ends[H.index(hours)], 'x')
    net = out * atr - .2
    return net, net / (S * atr + .2), how


def trail(x, k, hours):
    v = x[4][k]; return v[0] if hours == 48 else v[2]


def say(v):
    """[(percent, R, how)] -> trades, won %, average win / average loss (R), R a trade with its 90% interval, percent a trade, profit factor"""
    w, l, r = [q[1] for q in v if q[1] > 0], [-q[1] for q in v if q[1] <= 0], [q[1] for q in v]
    m, e = st.mean(r), 1.645 * st.pstdev(r) / math.sqrt(len(r))
    return f'n {len(v):6} won {100 * len(w) / len(v):4.1f}%  win/loss {st.mean(w) / st.mean(l):4.2f}  R {m:+.3f} [{m - e:+.3f} {m + e:+.3f}]  {st.mean(q[0] for q in v):+.2f}%  PF {sum(w) / sum(l):.2f}'


if __name__ == '__main__':
    sig = [(SS[q[0]], q[1], q[2], q[3:]) for q in P['signals'] if q[0] in SS]
    tf_ = lambda s: s['entry']['timeframe']      # noqa: E731
    print('signals', len(sig), 'without a signal', len(P['base']))
    grid = [(S, T, h) for h in (48, 96, 168) for S in (1, 1.5, 2, 3) for T in (1.5 * S, 2 * S, 3 * S, 4 * S, 5 * S, None) if T is None or T in FAV]
    for name, rows in (('EVERY SIGNAL', [(tf_(s), x) for s, _, _, x in sig]), ('WITHOUT A SIGNAL, same coins and dates', [(q[0], q[4:]) for q in P['base']])):
        print('\n##', name)
        for S, T, h in grid:
            v = [end(x, tf, S, T, h) for tf, x in rows]
            print(f'stop {S:3} target {T if T else "none":>4} {h:3}h  ' + say(v) + '  ended: ' + ' '.join(f'{k} {100 * n / len(v):.0f}%' for k, n in sorted(collections.Counter(q[2] for q in v).items())))
        for k, (a, b) in enumerate([(1.5, 2), (2, 2), (2, 3), (2, 4), (3, 3), (3, 4)]):
            for h in (48, 168):
                v = [(o * x[0] - .2, (o * x[0] - .2) / (a * x[0] + .2), 'r') for _, x in rows for o in [trail(x, k, h)]]
                print(f'stop {a:3} follows {b} ATR behind {h:3}h  ' + say(v))
