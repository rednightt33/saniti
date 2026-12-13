"""Market maker detection prototype, layers 1-3 (the user 2026-12-13: "ok" to the four-layer proposal).

Unit: a seat = broker x investor type (YP-D, YP-F). Read-only, from the files of ../../backtest/lookahead/export.sh.

Layer 1 (broker data only, no price): candidate groups of seats that trade in the same direction on the same days.
  - SVN: statistically validated network (Tumminello, Lillo, Piilo, Mantegna 2012). Each day a seat is B (net buy at
    least THETA of the day's traded value), S (net sell as much) or neither. A pair is linked when it is B-B or S-S on
    more days than chance (hypergeometric test, Benjamini-Hochberg at 1% over every test of the window); Louvain on the
    linked network gives the groups.
  - CORR: correlation of the seats' daily net / day value with the market mode removed (random matrix filter), then
    average-linkage clusters. NMF: days x (seat buy, seat sell) shares split into latent "players" (a seat may serve
    several). Both are comparisons for SVN.
Layer 2 (price used): each group's cycle: avg sell price / avg buy price (Rupiah / shares, buy low sell high), net on
  the biggest up days minus the biggest down days ("pull"), timing against the price's place in its 120-session range,
  lots per transaction against the stock's, and the Rupiah its net needs to move the price 1%.
Layer 3: stability (yearly windows, best Jaccard), a planted-group test (synthetic seats added to real data), and the
  insider brokers of idx_event_annotation as a weak reference (never an input).
  python mm_detect.py DATA_DIR OUT_DIR BULL INDY ANTM
"""
import json, sys, warnings
import numpy as np, pandas as pd
import networkx as nx
from scipy.stats import hypergeom
warnings.filterwarnings('ignore')

THETA = float(__import__('os').environ.get('MM_THETA', 0.005))   # a seat's day state counts when |net| >= this share of the day's value
MIN_DAYS = 25           # a seat enters a window's test with at least this many B or S days
FDR = 0.01


def load(d, t):
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['seat'] = br.broker + '-' + br.investor_type.str[0]
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    return br, px


def panels(br):
    r = br[br.market_board == 'Regular']
    pv = lambda c: r.pivot_table(index='date', columns='seat', values=c, aggfunc='sum').fillna(0.0)
    P = {c: pv(c) for c in ['buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq']}
    P['net'] = P['buy_value'] - P['sell_value']
    P['V'] = P['buy_value'].sum(axis=1)
    return P


def bh(p, q):
    p = np.asarray(p); o = np.argsort(p); m = len(p); ok = np.zeros(m, bool)
    if m == 0: return ok
    thr = q * np.arange(1, m + 1) / m; passed = np.where(p[o] <= thr)[0]
    if len(passed): ok[o[:passed.max() + 1]] = True
    return ok


def svn(net, V, seed=0):
    x = net.div(V, axis=0)
    B = (x >= THETA); S = (x <= -THETA)
    keep = [s for s in x.columns if B[s].sum() + S[s].sum() >= MIN_DAYS]
    B, S = B[keep].values.astype(int), S[keep].values.astype(int); T = len(x)
    tests = []
    for M, kind in ((B, 'BB'), (S, 'SS')):
        N = M.sum(axis=0); C = M.T @ M
        for i in range(len(keep)):
            for j in range(i + 1, len(keep)):
                if N[i] and N[j] and C[i, j]:
                    tests.append((i, j, kind, hypergeom.sf(C[i, j] - 1, T, N[i], N[j])))
    # opposite sides (one buys while the other sells): reported, not grouped
    NB, NS = B.sum(axis=0), S.sum(axis=0); X = B.T @ S
    anti = [(i, j, hypergeom.sf(X[i, j] - 1, T, NB[i], NS[j])) for i in range(len(keep)) for j in range(len(keep)) if i != j and X[i, j] and NB[i] and NS[j]]
    ok = bh([t[3] for t in tests], FDR)
    G = nx.Graph(); G.add_nodes_from(keep)
    for (i, j, kind, p), k in zip(tests, ok):
        if k:
            w = -np.log10(max(p, 1e-300))
            if G.has_edge(keep[i], keep[j]): G[keep[i]][keep[j]]['weight'] += w
            else: G.add_edge(keep[i], keep[j], weight=w)
    comms = [sorted(c) for c in nx.community.louvain_communities(G, weight='weight', seed=seed) if len(c) >= 2]
    aok = bh([a[2] for a in anti], FDR)
    anti_links = sorted([(keep[i], keep[j], p) for (i, j, p), k in zip(anti, aok) if k], key=lambda a: a[2])
    return comms, G, anti_links, len(keep)


def corr_groups(net, V, cut=0.7):
    x = net.div(V, axis=0)
    act = (x.abs() >= THETA).sum() >= MIN_DAYS; x = x.loc[:, act]
    C = np.corrcoef(x.values.T); N, T = C.shape[0], len(x)
    w, v = np.linalg.eigh(C); lam = (1 + np.sqrt(N / T)) ** 2
    keepk = [k for k in range(N - 1) if w[k] > lam]      # signal modes, the largest (market) mode left out
    Cf = (v[:, keepk] * w[keepk]) @ v[:, keepk].T if keepk else np.zeros_like(C)
    d = np.sqrt(np.clip(1 - Cf / np.sqrt(np.outer(np.diag(Cf) + 1e-12, np.diag(Cf) + 1e-12)), 0, 2))
    from scipy.cluster.hierarchy import linkage, fcluster
    from scipy.spatial.distance import squareform
    np.fill_diagonal(d, 0); Z = linkage(squareform(d, checks=False), 'average'); lab = fcluster(Z, cut, 'distance')
    cols = list(x.columns)
    return [sorted(cols[i] for i in range(N) if lab[i] == g) for g in set(lab) if (lab == g).sum() >= 2]


def nmf_players(P, k=8):
    from sklearn.decomposition import NMF
    V = P['V']; act = ((P['net'].div(V, axis=0)).abs() >= THETA).sum() >= MIN_DAYS; seats = act[act].index
    X = pd.concat([P['buy_value'][seats].div(V, axis=0).add_suffix(':buy'), P['sell_value'][seats].div(V, axis=0).add_suffix(':sell')], axis=1).fillna(0.0)
    m = NMF(n_components=k, init='nndsvda', max_iter=800, random_state=0); W = m.fit_transform(X.values); H = m.components_
    out = []
    for c in np.argsort(-W.sum(axis=0)):
        h = pd.Series(H[c], index=X.columns).sort_values(ascending=False)
        out.append((W[:, c].sum() / W.sum(), list(h.index[:6]), round(float(h.iloc[:6].sum() / h.sum()), 2)))
    return out


def behaviour(P, px, G):
    """layer 2: the cycle of one group of seats over the window"""
    g = [s for s in G if s in P['net'].columns]
    if not g: return {}
    V = P['V']; idx = V.index; n = P['net'][g].sum(axis=1)
    bv, sv = P['buy_value'][g].sum().sum(), P['sell_value'][g].sum().sum()
    bl, sl = P['buy_lots'][g].sum().sum(), P['sell_lots'][g].sum().sum()
    c = px.close.reindex(idx).ffill(); r = c.pct_change()
    x = n / V
    hi, lo = r.quantile(0.9), r.quantile(0.1)
    rng = (c - c.rolling(120, min_periods=40).min()) / (c.rolling(120, min_periods=40).max() - c.rolling(120, min_periods=40).min())
    adv = V.rolling(20, min_periods=10).mean().shift(1)
    z = (n / adv); ok = z.notna() & r.notna()
    b = np.polyfit(z[ok], r[ok], 1)[0] if ok.sum() > 30 else np.nan
    allf = (P['buy_freq'].sum().sum() + P['sell_freq'].sum().sum()); alll = (P['buy_lots'].sum().sum() + P['sell_lots'].sum().sum())
    gf = P['buy_freq'][g].sum().sum() + P['sell_freq'][g].sum().sum()
    return {
        'seats': len(g), 'share': (bv + sv) / (2 * V.sum()), 'net_share': (bv - sv) / V.sum(),
        'spread': (sv / max(sl, 1)) / (bv / max(bl, 1)) - 1 if bl and sl else np.nan,       # avg sell price / avg buy price - 1
        'pull': x[r >= hi].mean() - x[r <= lo].mean(),                                      # net share, big up days - big down days
        'timing': x.rolling(20).sum().corr(rng),                                            # < 0: buys low in the range, sells high
        'lot_per_trade': ((bl + sl) / gf) / (alll / allf) if gf else np.nan,                # against the stock's average
        'rp_for_1pct_bn': (0.01 / b) * adv.median() / 1e9 if b and b > 0 else np.nan,      # Rupiah (bn) of net that moves 1%
        # on the days the group pulls (net >= 2% of the day's value and the price rises): Rupiah and lots per 1% rise
        'pull_rp_per_1pct_bn': (n / (r * 100))[(x >= 0.02) & (r > 0.002)].median() / 1e9 if ((x >= 0.02) & (r > 0.002)).sum() >= 5 else np.nan,
        'pull_lots_per_1pct': ((P['buy_lots'][g].sum(axis=1) - P['sell_lots'][g].sum(axis=1)) / (r * 100))[(x >= 0.02) & (r > 0.002)].median() if ((x >= 0.02) & (r > 0.002)).sum() >= 5 else np.nan,
        'pull_days': int(((x >= 0.02) & (r > 0.002)).sum()),
        # the share of the group's trading matched by its own other side the same day (volume made on both sides)
        'two_sided': float(np.minimum(P['buy_value'][g].sum(axis=1), P['sell_value'][g].sum(axis=1)).sum() / ((bv + sv) / 2)) if bv + sv else np.nan,
        'foreign_share': float((P['buy_value'][[s for s in g if s.endswith('-F')]].sum().sum() + P['sell_value'][[s for s in g if s.endswith('-F')]].sum().sum()) / (bv + sv)) if bv + sv else np.nan,
    }


def role(b):
    """a vocabulary label from the group's own measures (no broker names): heuristic, for reading only"""
    if not b: return '-'
    if b['lot_per_trade'] < 0.8 and b['spread'] < 0: return 'retail herd'
    if b['foreign_share'] >= 0.6: return 'foreign institutional'
    if b['lot_per_trade'] >= 1.3 and b['foreign_share'] < 0.4: return 'domestic large player'
    return 'mixed'


def rolling_pct(s, n=250):
    a = s.values; out = np.full(len(a), np.nan)
    for i in range(40, len(a)):
        w = a[max(0, i - n):i]; w = w[~np.isnan(w)]
        if len(w) >= 40 and not np.isnan(a[i]): out[i] = (w < a[i]).mean()
    return pd.Series(out, index=s.index)


def phases(P, px, g):
    """each day's phase of one group, from data up to that day only: ACC (the group's 20-session net in the top 30% of
    its own past, price up at most 5%), MARKUP (price up 10%+ over 20 sessions while the group is not selling), DIST
    (the group's 20-session net in its bottom 30%, net selling, price in the top 40% of its 120-session range)"""
    V = P['V']; n = P['net'][[s for s in g if s in P['net'].columns]].sum(axis=1)
    adv = V.rolling(20, min_periods=10).mean().shift(1); f = n.rolling(20, min_periods=10).sum() / adv
    pf = rolling_pct(f); c = px.close.reindex(V.index).ffill(); r20 = c.pct_change(20)
    lo, hi = c.rolling(120, min_periods=40).min(), c.rolling(120, min_periods=40).max(); rng = (c - lo) / (hi - lo)
    ph = pd.Series('', index=V.index)
    ph[(pf >= 0.7) & (f > 0) & (r20 <= 0.05)] = 'ACC'
    ph[(r20 >= 0.10) & (f >= 0)] = 'MARKUP'
    ph[(pf <= 0.3) & (f < 0) & (rng >= 0.6)] = 'DIST'
    return ph


def plant(P, rng, a, p, joint=True, n=3):
    """three synthetic seats: an 80-session accumulation, then a 40-session distribution, each seat active on a day with
    probability p (joint: the three share the active days, as one player; not joint: independent days), each trade a
    share a of the day's value"""
    Q = {k: v.copy() for k, v in P.items()}; V = P['V']; T = len(V)
    s0 = rng.integers(0, T - 120); acc = np.arange(s0, s0 + 80); dist = np.arange(s0 + 80, s0 + 120)
    common = rng.random(T) < p
    for k in range(n):
        name = f'ZZ{k}-D'; on = common if joint else rng.random(T) < p
        amt = a * V.values * rng.uniform(0.5, 1.5, T)
        buy = np.zeros(T); sell = np.zeros(T)
        buy[acc] = np.where(on[acc], amt[acc], 0); sell[dist] = np.where(on[dist], amt[dist], 0)
        for key, arr in (('buy_value', buy), ('sell_value', sell)): Q[key][name] = arr
        for key in ('buy_lots', 'sell_lots', 'buy_freq', 'sell_freq'): Q[key][name] = 0.0
        Q['net'][name] = buy - sell
    return Q


def planted_test(P, trials=10):
    rows = []
    for a in (0.005, 0.01, 0.02):
        for p in (0.3, 0.6):
            for joint in (True, False):
                hit = 0
                for s in range(trials):
                    Q = plant(P, np.random.default_rng(s), a, p, joint)
                    comms, *_ = svn(Q['net'], Q['V'], seed=s)
                    zz = {f'ZZ{k}-D' for k in range(3)}
                    hit += any(zz <= set(c) for c in comms)
                rows.append({'size_of_day': a, 'active_prob': p, 'one_player': joint, 'grouped_together': hit / trials})
    return pd.DataFrame(rows)


def jaccard(a, b): return len(set(a) & set(b)) / len(set(a) | set(b))


def insider_brokers(d, t):
    try:
        j = json.load(open(f'{d}/insider.json')); df = pd.DataFrame(j['rows'], columns=j['columns'])
    except FileNotFoundError: return set()
    return set(df[(df.ticker == t) & df.broker_code.notna()].broker_code)


def run(d, out, t):
    br, px = load(d, t); P0 = panels(br); ins = insider_brokers(d, t)
    print(f'\n######## {t}: {len(P0["V"])} days {P0["V"].index[0].date()}..{P0["V"].index[-1].date()}; insider brokers (reference only): {sorted(ins) or "-"}')
    windows = [(str(y), f'{y}-01-01', f'{y}-12-31') for y in range(2021, 2027)] + [('2021-2026', '2021-01-01', '2026-12-31')]
    keep = {}
    for name, a, b in windows:
        m = (P0['V'].index >= a) & (P0['V'].index <= b)
        P = {k: v.loc[m] for k, v in P0.items()}
        comms, G, anti, ntest = svn(P['net'], P['V'])
        rows = []
        for c in comms:
            beh = behaviour(P, px, c)
            rows.append({'group': ' '.join(c), **beh, 'insider_brokers': ' '.join(sorted({s.split('-')[0] for s in c} & ins)) or '-'})
        tab = pd.DataFrame(rows).sort_values('share', ascending=False) if rows else pd.DataFrame()
        keep[name] = (comms, tab, P)
        print(f'\n--- {name}: {ntest} seats tested, {G.number_of_edges()} validated links, {len(comms)} groups')
        if len(tab): print(tab.head(6).round(3).to_string(index=False, max_colwidth=60))
        if name == '2021-2026':
            print('strongest opposite pairs (A buys while B sells):', [(x, y) for x, y, _ in anti[:8]])
            cg = corr_groups(P['net'], P['V'])
            print('CORR clusters (largest 4):', [' '.join(g) for g in sorted(cg, key=len, reverse=True)[:4]])
            print('NMF players (share of activity, top seat-sides, their weight):')
            for sh, top, wt in nmf_players(P)[:5]: print(f'   {sh:.2f}  {top}  {wt}')
    # stability: each year's largest groups against the next year's
    print('\nstability (best Jaccard of each group with the next year\'s groups, groups with share >= 5%):')
    yrs = [str(y) for y in range(2021, 2027)]
    for y0, y1 in zip(yrs, yrs[1:]):
        c0 = [c for c, s in zip(keep[y0][0], [behaviour(keep[y0][2], px, c)['share'] for c in keep[y0][0]]) if s >= 0.05]
        best = [max([jaccard(c, c1) for c1 in keep[y1][0]] or [0]) for c in c0]
        print(f'   {y0}->{y1}: {len(c0)} groups, median best Jaccard {np.median(best) if best else float("nan"):.2f}')
    return keep, px, P0, ins


if __name__ == '__main__':
    d, out = sys.argv[1], sys.argv[2]; tickers = sys.argv[3:]
    pd.set_option('display.width', 250)
    for t in tickers:
        keep, px, P0, ins = run(d, out, t)
        if t == tickers[0]:
            m = (P0['V'].index >= '2025-01-01') & (P0['V'].index <= '2025-12-31')
            print(f'\nplanted test on {t} 2025 (share of 10 trials where the 3 planted seats land in one group):')
            print(planted_test({k: v.loc[m] for k, v in P0.items()}).to_string(index=False))
        pd.to_pickle({k: (v[0], v[1]) for k, v in keep.items()}, f'{out}/{t}_groups.pkl')
