"""Risk and return of the per-ticker signal rules with a cut loss at the low of the broken candle (H-1), and the ADX at
the signal (the user 2026-12-13: "Kalau ini strategi trend following, coba lihat ADX-nya, serta kita set cut loss di
previous low candle. Coba lihat gimana risk and return-nya menggunakan signal yang tadi").
Signals: the rules of pa_signals_excel.py (>= 20 signals, win > 60%, mean >= 5%, holding 5 or 10). Entry: the open of
H+1. Cut loss: the low of H-1 (the candle whose high was broken); hit when a low reaches it (out at the cut, or at the
open when the open is already below it). Otherwise out at the close of the holding's last session. Cost 0.4%.
R = return / risk, risk = (entry - cut) / entry. ADX(14), +DI, -DI (Wilder) on the signal day.
  python fs_risk.py PA_ROWS_PKL DATA_DIR OUT_CSV"""
import json, sys
import numpy as np, pandas as pd
sys.path.insert(0, '.')
from research import adx
R = pd.read_pickle(sys.argv[1]); D = sys.argv[2]; OUT = sys.argv[3]; COST = 0.004
MIN_N, MIN_WIN, MIN_AVG = 20, 0.60, 0.05
R = R[R.cond != 'BASE (no BS)']
sel = []
for h in (5, 10):
    for (t, fl, cn), x in R.groupby(['ticker', 'filter', 'cond']):
        v = x[f'f{h}'].dropna()
        if len(v) >= MIN_N and (v > 0).mean() > MIN_WIN and v.mean() >= MIN_AVG:
            sel.append(x.loc[v.index].assign(h=h))
S = pd.concat(sel)
rows = []
for t, xs in S.groupby('ticker'):
    p = json.load(open(f'{D}/{t}/px.json')); px = pd.DataFrame(p['rows'], columns=p['columns'])
    px['date'] = pd.to_datetime(px.date); px = px.set_index('date').astype(float)
    a, pdi, mdi, _ = adx(px)
    o, hi, lo, c = px.open.values, px.high.values, px.low.values, px.close.values; pos = {d: i for i, d in enumerate(px.index)}
    for _, s in xs.iterrows():
        i = pos[s.date]; h = int(s.h)
        if i + h >= len(c) or i < 1: continue
        e = o[i + 1]; cut = lo[i - 1]; risk = (e - cut) / e
        ret = None; hit = False; days = h
        for j in range(i + 1, i + h + 1):
            if lo[j] <= cut:
                xp = o[j] if o[j] < cut else cut; ret = xp / e - 1 - COST; hit = True; days = j - i; break
        if ret is None: ret = c[i + h] / e - 1 - COST
        rows.append({'ticker': t, 'date': s.date, 'h': h, 'filter': s['filter'], 'cond': s.cond, 'entry': e, 'cut': cut, 'risk': risk,
                     'ret': ret, 'ret_nocut': s[f'f{h}'], 'cut_hit': hit, 'days': days, 'R': ret / risk if risk > 0 else np.nan,
                     'adx': a.iloc[i], 'di_up': pdi.iloc[i] > mdi.iloc[i]})
X = pd.DataFrame(rows); X.to_csv(OUT, index=False)
# the same signal day of one ticker counted once per holding (rules overlap)
U = X.drop_duplicates(['ticker', 'date', 'h'])
pd.set_option('display.width', 220)
def summ(x):
    w, l = x.ret[x.ret > 0], x.ret[x.ret <= 0]
    return pd.Series({'signals': len(x), 'win': (x.ret > 0).mean(), 'avg': x.ret.mean(), 'median': x.ret.median(), 'avg_win': w.mean(), 'avg_loss': l.mean(),
                      'payoff': w.mean() / -l.mean() if len(l) and l.mean() < 0 else np.nan, 'cut_hit': x.cut_hit.mean(), 'avg_risk': x.risk.mean(),
                      'avg_R': x.R.mean(), 'worst': x.ret.min(), 'avg_nocut': x.ret_nocut.mean(), 'win_nocut': (x.ret_nocut > 0).mean()})
print('=== unique signal days (ticker x date x holding) ===')
print(U.groupby('h').apply(summ).round(4).to_string())
print('\n=== by ADX(14) on the signal day (unique days) ===')
U = U.assign(adx_b=pd.cut(U.adx, [0, 20, 25, 40, 100], labels=['<20', '20-25', '25-40', '>40']))
print(U.groupby(['h', 'adx_b']).apply(summ)[['signals', 'win', 'avg', 'median', 'payoff', 'cut_hit', 'avg_R', 'avg_nocut']].round(4).to_string())
print('\n=== ADX >= 25 with +DI > -DI vs the rest (unique days) ===')
U = U.assign(trend=(U.adx >= 25) & U.di_up)
print(U.groupby(['h', 'trend']).apply(summ)[['signals', 'win', 'avg', 'median', 'payoff', 'cut_hit', 'avg_R']].round(4).to_string())
print('\n=== per rule (holding, ticker, combo, filter): with the cut ===')
P = X.groupby(['ticker', 'h', 'cond', 'filter']).apply(summ)[['signals', 'win', 'avg', 'avg_nocut', 'cut_hit', 'avg_risk', 'avg_R', 'worst']]
print(f'rules still meeting the criteria with the cut (win > 60%, avg >= 5%): {((P.win > 0.6) & (P.avg >= 0.05)).sum()} of {len(P)}')
print(P.sort_values('avg', ascending=False).round(3).to_string())
