"""Train on clear swings (the user 2026-12-13: train where the swings are clear, from the weekly I61 Alpha Bullish Price
Structure; "Ok" to the plan). Rules fixed before the run.

Labels: the swings of alpha_swings.py (weekly, I61 defaults). Train: swings up to 2023-12-31; test: 2024 onwards.
Series: every broker with >= 300 active days (all boards, both investor types: FL56's defaults), FL56's two groups (current
Institutional-heavy / Retail-heavy lists), and every broker's foreign and domestic totals.
Per series and swing (Rupiah over the stock's 20-session average traded value before the window, so years compare):
  BEFORE = net buy over the 20 sessions ending on the swing bar's last session;
  AFTER  = net buy over the 10 sessions after it (before the indicator confirms: INDY's swings confirm 1-11 weeks later).
Sign: +1 at a swing low, -1 at a swing high, so a positive score = buys before lows and sells before highs (BEFORE), or
starts buying after lows and selling after highs (AFTER). A series' score = the mean signed value over the swings.
Chance: the same score on random dates of the same period with the same mix of lows and highs, 2,000 draws; p = the
share of draws at least as high. A series is "found" in train at p <= 0.05; the test says whether it stays above chance.
  python fs_swing_train.py DATA_DIR SWINGS_CSV TICKER
"""
import json, sys
import numpy as np, pandas as pd
SPLIT = pd.Timestamp('2024-01-01'); B, A = 20, 10
rng = np.random.default_rng(0)


def load(d, t):
    b = json.load(open(f'{d}/{t}/br.json')); br = pd.DataFrame(b['rows'], columns=b['columns'])
    br['date'] = pd.to_datetime(br.trade_date)
    for c in ['buy_value', 'sell_value']: br[c] = pd.to_numeric(br[c]).fillna(0.0)
    br['net'] = br.buy_value - br.sell_value
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    idx = px.index[(px.index >= br.date.min()) & (px.index <= br.date.max())]
    net = br.pivot_table(index='date', columns='broker', values='net', aggfunc='sum').reindex(idx).fillna(0.0)
    inv = br.pivot_table(index='date', columns='investor_type', values='net', aggfunc='sum').reindex(idx).fillna(0.0)
    V = (br.groupby('date').buy_value.sum()).reindex(idx).fillna(0.0)
    cls = {r[0]: r[3] for r in json.load(open(f'{d}/broker_profile.json'))['rows']}
    S = {}
    act = (net != 0).sum()
    for b_ in act[act >= 300].index: S[b_] = net[b_]
    S['GROUP inst (FL56)'] = net[[c for c in net.columns if cls.get(c) == 'Institutional-heavy']].sum(axis=1)
    S['GROUP retail (FL56)'] = net[[c for c in net.columns if cls.get(c) == 'Retail-heavy']].sum(axis=1)
    for k in inv.columns: S[f'ALL {k}'] = inv[k]
    return pd.DataFrame(S), V.rolling(20, min_periods=10).mean().shift(1), cls, idx


def window_sums(X, adv):
    """BEFORE and AFTER at every session (scaled by the average traded value before the window)"""
    before = X.rolling(B).sum().div(adv, axis=0)
    after = X[::-1].rolling(A).sum()[::-1].shift(-1).div(adv, axis=0)
    return before, after


def score(M, pos, sign):
    return (M.iloc[pos].values * sign[:, None]).mean(axis=0)


def chance(M, pool, sign, real, n=2000):
    k = len(sign); cnt = np.zeros(M.shape[1])
    for _ in range(n):
        pick = rng.choice(pool, size=k, replace=False)
        cnt += score(M, pick, sign) >= real
    return cnt / n


if __name__ == '__main__':
    d, sw, t = sys.argv[1], sys.argv[2], sys.argv[3]
    X, adv, cls, idx = load(d, t)
    Sw = pd.read_csv(sw, parse_dates=['bar', 'confirmed'])
    # the swing bar is a weekly bar (week ending Friday): its session = the session of the extreme within that week
    p = json.load(open(f'{d}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns']); px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    days = []
    for _, r in Sw.iterrows():
        wk = px[(px.index > r.bar - pd.Timedelta(days=7)) & (px.index <= r.bar)]
        days.append((wk.high.idxmax() if r.kind == 'H' else wk.low.idxmin()))
    Sw['day'] = days; Sw = Sw[Sw.day.isin(idx)]
    before, after = window_sums(X, adv)
    pos = np.array([idx.get_loc(x) for x in Sw.day]); sign = np.where(Sw.kind == 'L', 1.0, -1.0)
    tr = (Sw.day < SPLIT).values; te = ~tr
    valid = np.where(before.notna().all(axis=1) & after.notna().all(axis=1))[0]
    pool_tr = valid[(idx[valid] < SPLIT - pd.Timedelta(days=20))]; pool_te = valid[idx[valid] >= SPLIT]
    print(f'{t}: {len(Sw)} swings ({tr.sum()} train: {(sign[tr] > 0).sum()} lows {(sign[tr] < 0).sum()} highs; {te.sum()} test: {(sign[te] > 0).sum()} lows {(sign[te] < 0).sum()} highs); {X.shape[1]} series')
    rows = []
    for name, M in (('BEFORE', before), ('AFTER', after)):
        s_tr = score(M, pos[tr], sign[tr]); p_tr = chance(M, pool_tr, sign[tr], s_tr)
        s_te = score(M, pos[te], sign[te]); p_te = chance(M, pool_te, sign[te], s_te)
        # how many swings each series got right (signed value > 0)
        hit_tr = ((M.iloc[pos[tr]].values * sign[tr][:, None]) > 0).mean(axis=0); hit_te = ((M.iloc[pos[te]].values * sign[te][:, None]) > 0).mean(axis=0)
        for j, c in enumerate(M.columns):
            rows.append({'window': name, 'series': c, 'class': cls.get(c, '-'), 'score_train': s_tr[j], 'p_train': p_tr[j], 'right_train': hit_tr[j],
                         'score_test': s_te[j], 'p_test': p_te[j], 'right_test': hit_te[j]})
    R = pd.DataFrame(rows); R.to_csv(f'{d}/../swing_train_{t}.csv', index=False)
    pd.set_option('display.width', 220)
    for name in ('BEFORE', 'AFTER'):
        r = R[R.window == name]
        f = r[r.p_train <= 0.05].sort_values('p_train')
        print(f'\n=== {name}: {len(f)} of {len(r)} series found in train (p <= 0.05; by chance about {0.05 * len(r):.0f}) ===')
        print(f[['series', 'class', 'score_train', 'right_train', 'p_train', 'score_test', 'right_test', 'p_test']].round(3).to_string(index=False))
        if len(f): print(f'held in test (score > 0): {(f.score_test > 0).mean():.0%}; above chance in test (p <= 0.10): {(f.p_test <= 0.10).mean():.0%}')
        g = r[r.series.str.startswith(('GROUP', 'ALL'))]
        print('groups:'); print(g[['series', 'score_train', 'right_train', 'p_train', 'score_test', 'right_test', 'p_test']].round(3).to_string(index=False))
        # the opposite: series that are reliably wrong (buy before highs, sell before lows) in train
        w = r[r.p_train >= 0.95].sort_values('p_train', ascending=False)
        print(f'reliably the other way in train (p >= 0.95): {len(w)}; held the other way in test: {(w.score_test < 0).mean() if len(w) else float("nan"):.0%}')
        print(w[['series', 'class', 'score_train', 'right_train', 'score_test', 'right_test']].round(3).head(10).to_string(index=False))
