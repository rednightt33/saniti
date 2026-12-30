"""the accounts of the ten AIs (limits/sim.py) with the targets of their launched strategies as they are, and farther"""
import contextlib, datetime, io, os, sys
sys.path[:0] = [os.path.dirname(__file__), os.path.join(os.path.dirname(__file__), '..', 'limits')]
with contextlib.redirect_stdout(io.StringIO()):
    import exits as X, sim
near = lambda v, grid: min(grid, key=lambda g: abs(g - v))      # noqa: E731
S0 = int(datetime.datetime(2025, 3, 4, tzinfo=datetime.timezone.utc).timestamp())
for name, T, cap in (('as now', 'own', None), ('target 6', 6, None), ('target 10', 10, None), ('no target', None, None), ('target 10, open risk at most 12%', 10, 12)):
    A = X.collections.defaultdict(list)
    for i, c, when, atr, *rest in X.P['signals']:
        if i not in sim.live:
            continue
        s, tf = X.SS[i], X.SS[i]['entry']['timeframe']; step = X.STEP[tf]; S = near(s['entry']['stop_atr'], X.ADV); t = near(s['entry']['target_atr'], X.FAV) if T == 'own' else T
        net, R, how = X.end([atr, *rest], tf, S, t, 48); n = 48 * 3600 // step; k = rest[0][X.ADV.index(S)] if how == 's' else rest[1][X.FAV.index(t)] if how == 't' else n - 1
        stop = S * atr; r = sim.risk(s, c, stop); A[s['trader']].append(dict(s=i, c=c, a=when + 300, z=when + (k + 1) * step, r=r, lev=r / stop, pnl=r * R, side=s['entry']['side'], R=R))
    q = [sim.run(sorted(v, key=lambda x: (x['a'], x['z'])), since=S0, **({'cap': cap} if cap else {})) for v in A.values()]
    w = [x['R'] for v in A.values() for x in v if x['a'] > S0]; streak = best = 0
    print(f"{name:34} fall median {X.st.median(x['dd'] for x in q):.0f}% worst {max(x['dd'] for x in q):.0f}%  worst 24h {min(x['w24'] for x in q):.0f}%  end median {X.st.median(x['eq'] for x in q):.0f}  most open risk {max(x['mxr'] for x in q):.0f}%  won {100 * sum(x > 0 for x in w) / len(w):.0f}%  R {X.st.mean(w):+.3f}  n {len(w)}")
