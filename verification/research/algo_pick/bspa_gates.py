"""BSPA rules through the gates the user chose (2026-12-14: "1-7 dan 9 masukan sekarang"). Rules locked before the run.

A rule = ticker x Broker Strength combo x condition (K1, K2, K0+K1, K0+K2, K3) x filter x holding (5, 10).
Gate 9  tradable: a signal counts only when the stock's 20-session average traded value (close x volume, before H) is at
        least LIQ_MIN, and the entry day H+1 is not locked (high > low).
Gate 1  sample: >= 20 signals and >= 8 separate episodes (signals at least `holding` sessions apart).
Gate E  the user's edge (no cut loss): win > 60% and mean >= 0.33 x ATR(14)% x sqrt(holding).
Gate 2  better than the stock's own baseline: mean > the mean of the trigger with the same filter and no Broker Strength
        condition, same ticker and holding.
Gate 3  not chance: p <= 0.10, p = the share of 1,000 random draws of as many baseline signal days of that ticker and
        filter whose mean is at least the rule's.
Gate 6  median > 0.
Gate 4  holds across time: of the periods 2019-2021, 2022-2023, 2024-2026 that hold signals (at least two), the mean is
        above zero in at least two.
Gate 5  not one trade: the mean without the best trade is above zero.
Gate 7  risk/reward with the cut at the low of candle A (H-1): mean R >= 0.3 and payoff (mean win / mean loss) >= 1.5.
Cost 0.4% per round trip.
  python bspa_gates.py PA_ROWS_PKL DATA_DIR OUT_DIR [LIQ_MIN_IDR]
"""
import json, sys
import numpy as np, pandas as pd
R = pd.read_pickle(sys.argv[1]); D = sys.argv[2]; OUT = sys.argv[3]
LIQ_MIN = float(sys.argv[4]) if len(sys.argv) > 4 else 5e9
COST, rng = 0.004, np.random.default_rng(0)
R = R[~R.cond.str.endswith('K3F')]
PER = [('2019-2021', '2019-01-01', '2021-12-31'), ('2022-2023', '2022-01-01', '2023-12-31'), ('2024-2026', '2024-01-01', '2026-12-31')]

info = {}
for t in R.ticker.unique():
    p = json.load(open(f'{D}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    tr = pd.concat([px.high - px.low, (px.high - px.close.shift()).abs(), (px.low - px.close.shift()).abs()], axis=1).max(axis=1)
    info[t] = {'px': px, 'pos': {d: i for i, d in enumerate(px.index)},
               'atrp': (tr.ewm(alpha=1 / 14, adjust=False, min_periods=14).mean() / px.close),
               'adv': (px.close * px.volume).rolling(20, min_periods=10).mean().shift(1)}


def tradable(t, dates):
    I = info[t]; px = I['px']; ok = []
    for d in dates:
        i = I['pos'][d]
        ok.append(i + 1 < len(px) and I['adv'].iloc[i] >= LIQ_MIN and px.high.iloc[i + 1] > px.low.iloc[i + 1])
    return np.array(ok, bool)


def with_cut(t, dates, h):
    I = info[t]; px = I['px']; o, hi, lo, c = (px[k].values for k in ('open', 'high', 'low', 'close')); out = []
    for d in dates:
        i = I['pos'][d]
        if i + h >= len(c) or i < 1: out.append((np.nan, np.nan)); continue
        e = o[i + 1]; cut = lo[i - 1]; risk = (e - cut) / e; ret = None
        for j in range(i + 1, i + h + 1):
            if lo[j] <= cut: ret = (o[j] if o[j] < cut else cut) / e - 1 - COST; break
        if ret is None: ret = c[i + h] / e - 1 - COST
        out.append((ret, risk))
    return np.array(out)


def episodes(dates, t, h):
    pos = sorted(info[t]['pos'][d] for d in dates); n = 0; last = -10**9
    for p in pos:
        if p - last >= h: n += 1; last = p
    return n


R = R.assign(ok=False)
for t, idx in R.groupby('ticker').groups.items():
    R.loc[idx, 'ok'] = tradable(t, R.loc[idx, 'date'])
T = R[R.ok]
base = T[T.cond == 'BASE (no BS)']
rows = []
for h in (5, 10):
    col = f'f{h}'
    bmean = base.groupby(['ticker', 'filter'])[col].mean()
    bpool = {k: v.dropna().values for k, v in base.groupby(['ticker', 'filter'])[col]}
    for (t, cn, fl), x in T[T.cond != 'BASE (no BS)'].groupby(['ticker', 'cond', 'filter']):
        x = x[x[col].notna()]; v = x[col].values
        if len(v) < 20: continue
        r = {'ticker': t, 'set': x.set.iloc[0], 'h': h, 'cond': cn, 'filter': fl, 'n': len(v), 'episodes': episodes(x.date, t, h),
             'win': (v > 0).mean(), 'mean': v.mean(), 'median': np.median(v), 'bar': 0.33 * (info[t]['atrp'].reindex(x.date).values * np.sqrt(h)).mean(),
             'base_mean': bmean.get((t, fl), np.nan), 'last': x.date.max()}
        pool = bpool.get((t, fl), np.array([]))
        r['p_chance'] = float(np.mean([rng.choice(pool, len(v), replace=True).mean() >= r['mean'] for _ in range(1000)])) if len(pool) >= len(v) else np.nan
        pm = []
        for name, a, b in PER:
            m = (x.date >= a) & (x.date <= b)
            if m.sum(): pm.append(v[m.values].mean())
        r['periods'] = len(pm); r['periods_pos'] = int(sum(m > 0 for m in pm))
        r['mean_wo_best'] = np.sort(v)[:-1].mean()
        cr = with_cut(t, x.date, h); ret, risk = cr[:, 0], cr[:, 1]; okc = ~np.isnan(ret)
        ret, risk = ret[okc], risk[okc]; w, l = ret[ret > 0], ret[ret <= 0]
        r['R_mean'] = (ret / risk).mean() if len(ret) else np.nan
        r['payoff'] = w.mean() / -l.mean() if len(w) and len(l) and l.mean() < 0 else (np.inf if len(w) else np.nan)
        r['cut_mean'] = ret.mean() if len(ret) else np.nan; r['cut_win'] = (ret > 0).mean() if len(ret) else np.nan
        r['avg_risk'] = risk.mean() if len(risk) else np.nan; r['worst_cut'] = ret.min() if len(ret) else np.nan
        rows.append(r)
X = pd.DataFrame(rows)
gates = [('G1 sampel (>=20 sinyal, >=8 kejadian)', X.episodes >= 8),
         ('GE edge user (menang>60%, rata >= 0,33 ATR akar h)', (X.win > 0.6) & (X['mean'] >= X.bar)),
         ('G2 > pembanding saham itu', X['mean'] > X.base_mean),
         ('G3 bukan kebetulan (p <= 0,10)', X.p_chance <= 0.10),
         ('G6 median > 0', X['median'] > 0),
         ('G4 bertahan lintas periode', (X.periods >= 2) & (X.periods_pos >= 2)),
         ('G5 tanpa trade terbaik > 0', X.mean_wo_best > 0),
         ('G7 R rata >= 0,3 & payoff >= 1,5 (cut loss)', (X.R_mean >= 0.3) & (X.payoff >= 1.5))]
keep = pd.Series(True, index=X.index)
print(f'liquidity: 20-session average traded value >= Rp {LIQ_MIN / 1e9:.0f} bn and an unlocked entry day: '
      f'{R.ok.mean():.0%} of signal rows kept; tickers with no tradable signal: {sorted(set(R.ticker) - set(T.ticker))}')
print(f'rules with >= 20 tradable signals: {len(X)} ({X.ticker.nunique()} tickers)')
for name, m in gates:
    keep &= m.fillna(False)
    print(f'  after {name:52}: {int(keep.sum()):4} rules, {X[keep].ticker.nunique():2} tickers   (alone: {int(m.fillna(False).sum())})')
X['pass'] = keep
for name, m in gates: X[name.split(' ')[0]] = m.fillna(False)
X.to_csv(f'{OUT}/bspa_gates.csv', index=False)
pd.set_option('display.width', 250)
F = X[X['pass']].sort_values(['ticker', 'R_mean'], ascending=[True, False])
print('\nrules through every gate:')
print(F[['ticker', 'set', 'h', 'cond', 'filter', 'n', 'episodes', 'win', 'mean', 'median', 'base_mean', 'p_chance', 'periods_pos', 'R_mean', 'payoff', 'avg_risk', 'cut_mean']].round(3).to_string(index=False) if len(F) else 'none')
