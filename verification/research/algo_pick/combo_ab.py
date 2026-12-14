"""Broker Strength from seat combinations, found two ways, walk-forward (the user 2026-12-14: "Ok, hitung Lasso dan kelompok
bergerak bareng untuk 74 saham"; "yang jadi masalah ada kombinasi of the broker strength"). Rules fixed before the run.

Seat = broker x investor type. For each ticker and test year Y = 2022..2026, built only from data before Y:
  B (moving together): the seat groups of mm_detect.svn on the regular board over the two years before Y; the up to three
    largest with a share >= 5% (B1, B2, B3); equal weights.
  A (Lasso): on the trigger days (close > previous high) whose 10 sessions end before Y, the target is the 10-session
    return after cost and the features each seat's 50-session net / (50 x ADV20) (seats with >= 300 active days before Y);
    LassoCV (5 time-ordered folds, inside the training days only) picks the seats and their weights; A = the weighted sum
    sum(w_i / sd_i x seat_i) (not centred, so its sign is still "the combination net bought").
  Strength = 50-session sum of the seats' net (every board) / (50 x ADV20); the conditions of BSPA on it: K1, K2, K0+K1,
  K0+K2, K3 (band: mean - 1 SD of the 120 sessions before), the nine trend filters, holdings 5 and 10.
Output: the combinations per ticker and year (combos.csv), the signal rows with fit_year (combo_rows.pkl; rows before Y
are for picking rules, rows in Y are the test), and a summary of the test years against every trigger and against the
four FL56 seats of fs_pa.py (pa_rows of the same tickers).
  python combo_ab.py DATA_DIR PA_ROWS_PKL OUT_DIR TICKER...
"""
import json, sys, os, warnings
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mm_detect as M
from research import adx
from fs_pa import supertrend_up
from sklearn.linear_model import LassoCV
from sklearn.model_selection import TimeSeriesSplit
warnings.filterwarnings('ignore')
D, PA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]; TICKERS = sys.argv[4:]
YEARS = range(2022, 2027); COST = 0.004


def conds(S):
    m = S.rolling(120).mean().shift(1); sd = S.rolling(120).std(ddof=0).shift(1); lo = m - sd; s5 = S.shift(5)
    k0 = ((S < lo) & (S < 0)).astype(float).shift(1).rolling(5).max().fillna(0).astype(bool)
    k1 = (s5 < 0) & (S < 0) & (S > s5); k2 = (s5 < 0) & (S > 0)
    k3 = ((S.shift(1) < lo.shift(1)) & (S >= lo)).astype(float).rolling(6, min_periods=1).max().fillna(0).astype(bool)
    return {'K1': k1, 'K2': k2, 'K0+K1': k0 & k1, 'K0+K2': k0 & k2, 'K3': k3}


def run(t):
    br, px = M.load(D, t); br['net'] = br.buy_value - br.sell_value
    px = px[px.index <= br.date.max()]; idx = px.index
    c, h, l, o = px.close, px.high, px.low, px.open
    adv = (c * px.volume).rolling(20, min_periods=10).mean().shift(1)
    allnet = br.pivot_table(index='date', columns='seat', values='net', aggfunc='sum').reindex(idx).fillna(0.0)
    S50 = allnet.rolling(50).sum().div(50 * adv, axis=0)
    trig = c > h.shift(1)
    a_, pdi, mdi, _ = adx(px)
    filt = {f'SMA{k}': c > c.rolling(k).mean() for k in (20, 50, 100, 200)}; filt['none'] = pd.Series(True, index=idx)
    filt['ADX25'] = (a_ >= 25) & (pdi > mdi)
    s20, s50, s200 = (c.rolling(k).mean() for k in (20, 50, 200)); filt['SMA_ALIGN'] = (s20 > s50) & (s50 > s200)
    filt['ER30'] = ((c - c.shift(20)).abs() / c.diff().abs().rolling(20).sum()) >= 0.3
    filt['SUPERTREND'] = pd.Series(supertrend_up(h.values, l.values, c.values), index=idx)
    fw = {k: c.shift(-k) / o.shift(-1) - 1 - COST for k in (5, 10, 20)}
    end10 = pd.Series(idx, index=idx).shift(-10)
    P0 = M.panels(br)
    combos, rows = [], []
    for Y in YEARS:
        start = pd.Timestamp(f'{Y}-01-01')
        if (idx < start).sum() < 400: continue
        series = {}
        # B: groups moving together, two years before Y, regular board
        w = (P0['V'].index >= start - pd.DateOffset(years=2)) & (P0['V'].index < start)
        P = {k: v.loc[w] for k, v in P0.items()}
        if len(P['V']) > 200:
            cs, *_ = M.svn(P['net'], P['V'])
            gs = sorted([(M.behaviour(P, px, g), g) for g in cs], key=lambda r: -r[0]['share'])
            for i, (b, g) in enumerate([x for x in gs if x[0]['share'] >= 0.05][:3], 1):
                seats = [s for s in g if s in allnet.columns]
                if seats:
                    series[f'B{i}'] = allnet[seats].sum(axis=1).rolling(50).sum() / (50 * adv)
                    combos.append({'ticker': t, 'fit_year': Y, 'combo': f'B{i}', 'role': M.role(b), 'share': round(b['share'], 3),
                                   'seats': ' '.join(seats), 'weights': ''})
        # A: Lasso on the trigger days before Y
        trn = trig & (end10 < start) & (idx >= '2018-06-01')
        act = (allnet[idx < start] != 0).sum(); cand = [s for s in act[act >= 300].index]
        X = S50.loc[trn, cand]; y = fw[10][trn]; ok = X.notna().all(axis=1) & y.notna()
        X, y = X[ok], y[ok]
        if len(y) >= 120 and cand:
            sd = X.std().replace(0, np.nan); Xs = (X - X.mean()) / sd
            keep = sd.notna(); Xs = Xs.loc[:, keep]
            m = LassoCV(cv=TimeSeriesSplit(5), max_iter=5000, random_state=0).fit(Xs.values, y.values)
            wts = pd.Series(m.coef_, index=Xs.columns); wts = wts[wts != 0]
            if len(wts):
                series['A'] = (S50[wts.index] * (wts / sd[wts.index])).sum(axis=1)
                combos.append({'ticker': t, 'fit_year': Y, 'combo': 'A', 'role': 'lasso', 'share': None,
                               'seats': ' '.join(wts.index), 'weights': ' '.join(f'{s}:{v:+.4f}' for s, v in wts.sort_values(key=abs, ascending=False).items())})
        upto = idx < pd.Timestamp(f'{Y + 1}-01-01')
        for cname, S in series.items():
            for kname, km in conds(S).items():
                for fname, fm in filt.items():
                    m_ = trig & km & fm.fillna(False) & upto & (idx >= '2019-01-01')
                    for d in idx[m_.values]:
                        rows.append((t, Y, cname, kname, fname, d, fw[5].get(d), fw[10].get(d), fw[20].get(d)))
    return combos, rows


C, Rw = [], []
for i, t in enumerate(TICKERS):
    c_, r_ = run(t); C += c_; Rw += r_
    print('done', t, len(c_), 'combos', len(r_), 'rows', flush=True)
C = pd.DataFrame(C); C.to_csv(f'{OUT}/combos.csv', index=False)
R = pd.DataFrame(Rw, columns=['ticker', 'fit_year', 'combo', 'cond', 'filter', 'date', 'f5', 'f10', 'f20'])
R.to_pickle(f'{OUT}/../combo_rows.pkl') if False else R.to_pickle(os.path.join(os.path.dirname(os.path.abspath(PA)), 'combo_rows.pkl'))
print(f'\ncombinations: {len(C)} ({C.combo.value_counts().to_dict()}); A seats per ticker-year: median {C[C.combo == "A"].seats.str.split().str.len().median()}')
