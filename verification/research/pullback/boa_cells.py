"""The B/O/A table per timeframe x class x higher-timeframe gate, from boa.py's signals.csv (training data only).
The main label is works (LOCK.json version 2, the user 2026-12-17: "A"); the share of stocks, the sub-periods, the t value
and q read works above the comparator; the 2R columns are the trading check. Per cell: signals entered, stocks, success / fail / expired shares, the matched comparator's success share, points above
it (success and trade return), the forward return of the middle horizon above the comparator, the share of stocks whose
own mean is above the comparator (stocks with >= 3 signals), the sub-periods with a positive mean, a t value clustered by
stock (the mean of the stocks' means over its standard error) and the Benjamini-Hochberg q over every cell read (n >= 30
and >= 10 stocks): the number of cells is the number of trials.
  python3 -I boa_cells.py SIGNALS_CSV OUT_DIR"""
import math, sys
import numpy as np
import pandas as pd

PERIODS = {'1D': [('2018', '2020-12-31'), ('2021', '2022-12-31'), ('2023', '2025-06-30')],
           '4h': [('2020', '2021-12-31'), ('2022', '2023-12-31'), ('2024', '2025-06-30')],
           '1h': [('2023', '2023-12-31'), ('2024', '2024-12-31'), ('2025', '2025-06-30')]}


def cell(g, tf):
    n = len(g)
    st = g.groupby('ticker')['d_works'].agg(['mean', 'size'])
    st3 = st[st['size'] >= 3]
    sm = g.groupby('ticker')['d_works'].mean()
    tval = sm.mean() / (sm.std(ddof=1) / math.sqrt(len(sm))) if len(sm) > 2 and sm.std(ddof=1) > 0 else np.nan
    per = []
    lo = '0000'
    for start, end in PERIODS[tf]:
        x = g[(g['key'].str[:10] >= max(lo, start)) & (g['key'].str[:10] <= end)]['d_works']
        per.append(np.nan if len(x) < 10 else x.mean())
        lo = end
    return {'n': n, 'stocks': g['ticker'].nunique(),
            'works%': 100 * g['works'].mean(), 'cmp_works%': 100 * g['c_works'].mean(), 'd_works_pp': 100 * g['d_works'].mean(),
            'success%': 100 * (g['label'] == 'success').mean(), 'fail%': 100 * (g['label'] == 'fail').mean(),
            'expired%': 100 * (g['label'] == 'expired').mean(), 'cmp_success%': 100 * g['c_success'].mean(),
            'd_success_pp': 100 * g['d_succ'].mean(), 'ret%': 100 * g['ret'].mean(), 'cmp_ret%': 100 * g['c_ret'].mean(),
            'd_ret_pp': 100 * g['d_ret'].mean(), 'd_ret_median_pp': 100 * g['d_ret'].median(), 'd_fwd_mid_pp': 100 * g['d_fwd1'].mean(),
            'stocks_pos%': 100 * (st3['mean'] > 0).mean() if len(st3) else np.nan, 'stocks_3plus': len(st3),
            'periods_pos': int(sum(1 for p in per if p == p and p > 0)), 'periods_read': int(sum(1 for p in per if p == p)),
            't_stock': tval}


def bh(p):
    p = np.asarray(p, float); m = len(p); order = np.argsort(p); q = np.empty(m)
    prev = 1.0
    for rank, i in reversed(list(enumerate(order, 1))):
        prev = min(prev, p[i] * m / rank); q[i] = prev
    return q


if __name__ == '__main__':
    sig = pd.read_csv(sys.argv[1], low_memory=False)
    out = sys.argv[2]
    s = sig[(sig['not_entered'] == 0) & sig['c_ret'].notna()].copy()
    s['d_succ'] = (s['label'] == 'success').astype(float) - s['c_success']
    s['d_ret'] = s['ret'] - s['c_ret']
    s['d_fwd1'] = s['fwd1'] - s['c_fwd1']
    s['d_works'] = s['works'] - s['c_works']
    # each "close above EMA n" gate also read the other way (below EMA n): added after the first table showed the above
    # side worse than the comparator (2026-12-17); counted among the trials like every other cell
    for c in [c for c in s.columns if '>EMA' in c]:
        s[c.replace('>EMA', '<EMA')] = s[c].map({True: False, False: True, 'True': False, 'False': True})
    gate_cols = [c for c in s.columns if '>EMA' in c or '<EMA' in c or 'xEMA' in c]
    rows = []
    for tf, gt in s.groupby('tf'):
        for cls, gc in list(gt.groupby('cls')) + [('ALL', gt)]:
            rows.append({'tf': tf, 'cls': cls, 'gate': 'none', **cell(gc, tf)})
            for gcol in gate_cols:
                if gc[gcol].isna().all(): continue
                sub = gc[gc[gcol] == True]
                if len(sub) >= 10: rows.append({'tf': tf, 'cls': cls, 'gate': gcol, **cell(sub, tf)})
    cells = pd.DataFrame(rows)
    read = (cells['n'] >= 30) & (cells['stocks'] >= 10) & cells['t_stock'].notna()
    p = cells.loc[read, 't_stock'].abs().map(lambda t: math.erfc(t / math.sqrt(2)))
    cells['q'] = np.nan
    cells.loc[read, 'q'] = bh(p.values)
    cells.to_csv(f'{out}/cells.csv', index=False)
    print(f'cells: {len(cells)}, read (n>=30, >=10 stocks): {int(read.sum())}')
    pd.set_option('display.width', 250); pd.set_option('display.max_columns', 30)
    show = ['tf', 'cls', 'gate', 'n', 'stocks', 'works%', 'cmp_works%', 'd_works_pp', 'success%', 'cmp_success%', 'd_ret_pp',
            'stocks_pos%', 'periods_pos', 't_stock', 'q']
    base = cells[cells['gate'] == 'none'].sort_values(['tf', 'n'], ascending=[True, False])
    print('\n== classes without a gate ==')
    print(base[show].round(2).to_string(index=False))
    good = cells[read & (cells['q'] <= 0.10)].sort_values('d_works_pp', ascending=False)
    print(f'\n== cells with q <= 0.10: {len(good)} ==')
    print(good[show].round(2).head(40).to_string(index=False))
