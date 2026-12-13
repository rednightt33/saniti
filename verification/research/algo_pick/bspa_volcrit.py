"""BSPA rules with a volatility-scaled return bar (the user 2026-12-13: "Oke, boleh"): a rule passes when it has >= 20
signals, wins > 60%, and its mean return >= the stock's normal move over the holding: ATR(14) in % of the close on each
signal day x sqrt(holding), averaged over the rule's signals. Compared with the fixed 5% bar.
  python bspa_volcrit.py DATA_DIR OUT_CSV PA_ROWS_PKL..."""
import json, sys
import numpy as np, pandas as pd
D, OUT = sys.argv[1], sys.argv[2]
R = pd.concat([pd.read_pickle(p) for p in sys.argv[3:]]); R = R[R.cond != 'BASE (no BS)']
atr = {}
for t in R.ticker.unique():
    p = json.load(open(f'{D}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    tr = pd.concat([px.high - px.low, (px.high - px.close.shift()).abs(), (px.low - px.close.shift()).abs()], axis=1).max(axis=1)
    atr[t] = (tr.ewm(alpha=1 / 14, adjust=False, min_periods=14).mean() / px.close)
R['atrp'] = [atr[t].get(d, np.nan) for t, d in zip(R.ticker, R.date)]
rows = []
for h in (5, 10):
    for (s, t, f, c), x in R.groupby(['set', 'ticker', 'filter', 'cond']):
        v = x[f'f{h}']; ok = v.notna(); v = v[ok]
        if len(v) < 20: continue
        bar = (x.atrp[ok] * np.sqrt(h)).mean()
        rows.append({'set': s, 'ticker': t, 'h': h, 'cond': c, 'filter': f, 'n': len(v), 'win': (v > 0).mean(), 'avg': v.mean(), 'vol_bar': bar,
                     'pass_fixed': (v > 0).mean() > 0.6 and v.mean() >= 0.05, 'pass_vol': (v > 0).mean() > 0.6 and v.mean() >= bar})
X = pd.DataFrame(rows); X.to_csv(OUT, index=False)
pd.set_option('display.width', 220)
g = X.groupby('set').agg(rules_fixed=('pass_fixed', 'sum'), rules_vol=('pass_vol', 'sum'),
                         tickers_fixed=('ticker', lambda s: s[X.loc[s.index, 'pass_fixed']].nunique()), tickers_vol=('ticker', lambda s: s[X.loc[s.index, 'pass_vol']].nunique()),
                         median_bar_5=('vol_bar', lambda s: s[X.loc[s.index, 'h'] == 5].median()), median_bar_10=('vol_bar', lambda s: s[X.loc[s.index, 'h'] == 10].median()))
print(g.round(3).to_string())
P = X[X.pass_vol]
print('\nper ticker (rules passing the volatility bar; best rule by mean / bar):')
for t, x in P.groupby('ticker'):
    b = x.assign(r=x.avg / x.vol_bar).sort_values('r', ascending=False).iloc[0]
    print(f"{t:5} {x.set.iloc[0]:9} rules {len(x):3} (5h {int((x.h == 5).sum())}, 10h {int((x.h == 10).sum())}) | best: {b.h}h {b.cond} {b['filter']}: n {b.n}, win {b.win:.0%}, avg {b.avg:+.1%} vs bar {b.vol_bar:.1%}")
