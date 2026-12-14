"""Evaluate the seat combinations of combo_ab.py, walk-forward (rules fixed before the run).

1. Pooled test years: every signal of a combination fitted before its year, in that year (rows with fit_year == the
   signal's year), by method (A, B1-B3), condition and filter, against every trigger and against the FL56 seats.
2. Per ticker, the BSPA picking walk-forward: for test year Y, rules are picked on the signals before Y (>= 20 signals,
   win > 60%, mean >= 0.33 x ATR% x sqrt(h)) from (a) the four FL56 seats only, (b) the combinations only (fitted for Y),
   (c) both; the picked rules' signals in Y are the test (one per ticker and day).
  python combo_eval.py DATA_DIR PA_ROWS_PKL COMBO_ROWS_PKL OUT_DIR
"""
import json, sys
import numpy as np, pandas as pd
D, PA, CR, OUT = sys.argv[1:5]
P = pd.read_pickle(PA); P = P[~P.cond.str.endswith('K3F')]
C = pd.read_pickle(CR); C['year'] = C.date.dt.year
atr = {}
for t in set(P.ticker) | set(C.ticker):
    p = json.load(open(f'{D}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    tr = pd.concat([px.high - px.low, (px.high - px.close.shift()).abs(), (px.low - px.close.shift()).abs()], axis=1).max(axis=1)
    atr[t] = tr.ewm(alpha=1 / 14, adjust=False, min_periods=14).mean() / px.close
for X in (P, C): X['atrp'] = [atr[t].get(d, np.nan) for t, d in zip(X.ticker, X.date)]
pd.set_option('display.width', 220)
YEARS = range(2022, 2027)
base = P[(P.cond == 'BASE (no BS)') & P.date.dt.year.isin(YEARS)]
test = C[C.fit_year == C.year]
print('=== 1. pooled test years 2022-2026: mean / win (signals) ===')
print(f"every trigger (no filter): 10d {base[base['filter'] == 'none'].f10.mean():+.4f} / {(base[base['filter'] == 'none'].f10.dropna() > 0).mean():.3f}")
fl = P[(P.cond != 'BASE (no BS)') & P.date.dt.year.isin(YEARS)]
fl = fl.assign(method='FL56 ' + fl.cond.str.split(' ').str[0])
tt = test.assign(method=test.combo.str[0].map({'A': 'A Lasso', 'B': 'B together'}))
for name, X in (('FL56 seats', fl), ('combinations', tt)):
    g = X.groupby('method').agg(n=('f10', 'count'), mean10=('f10', 'mean'), win10=('f10', lambda v: (v.dropna() > 0).mean()), mean5=('f5', 'mean'))
    print(f'-- {name}'); print(g.round(4).to_string())
g = test.assign(k=test.combo.str[0]).groupby(['k', 'cond']).agg(n=('f10', 'count'), mean10=('f10', 'mean'), win10=('f10', lambda v: (v.dropna() > 0).mean()))
print('-- combinations by condition'); print(g.round(4).to_string())


def pick(R, before, h):
    out = []
    for key, x in R[R.date < before].groupby(['ticker', 'src', 'cond', 'filter']):
        v = x[f'f{h}'].dropna()
        if len(v) >= 20 and (v > 0).mean() > 0.6 and v.mean() >= 0.33 * (x.atrp[v.index] * np.sqrt(h)).mean(): out.append(key)
    return pd.DataFrame(out, columns=['ticker', 'src', 'cond', 'filter'])


print('\n=== 2. per-ticker picking, walk-forward (picked before Y, tested in Y) ===')
rows = []
Pf = P[P.cond != 'BASE (no BS)'].assign(src=lambda d: 'FL56 ' + d.cond.str.split(' ').str[0], cond=lambda d: d.cond.str.split(' ').str[1])
for Y in YEARS:
    start = pd.Timestamp(f'{Y}-01-01'); cut = start - pd.Timedelta(days=20)
    Cy = C[C.fit_year == Y].assign(src=lambda d: d.combo)
    for h in (5, 10):
        for name, R in (('FL56 only', Pf), ('combinations only', Cy), ('both', pd.concat([Pf, Cy]))):
            K = pick(R, cut, h)
            sel = R[R.date.dt.year == Y].merge(K, on=['ticker', 'src', 'cond', 'filter']).drop_duplicates(['ticker', 'date'])
            v = sel[f'f{h}'].dropna()
            rows.append({'year': Y, 'h': h, 'pool': name, 'rules': len(K), 'tickers': K.ticker.nunique(), 'signals': len(v), 'mean': v.mean(), 'win': (v > 0).mean()})
W = pd.DataFrame(rows); W.to_csv(f'{OUT}/combo_walkforward.csv', index=False)
print(W.round(4).to_string(index=False))
print('\npooled 2022-2026 (signal-weighted):')
print(W.groupby(['h', 'pool']).apply(lambda x: pd.Series({'signals': x.signals.sum(), 'mean': np.average(x['mean'].fillna(0), weights=x.signals) if x.signals.sum() else np.nan,
                                                           'win': np.average(x.win.fillna(0), weights=x.signals) if x.signals.sum() else np.nan})).round(4).to_string())
