"""Candidate setups from the full sweep (the user 2026-12-17: "Sisir ulang dulu baru setup candidate"; earlier "Ciri yang
lolos jadi setup kandidat, lalu ukur dan beri galeri"). Each candidate is a base signal of one timeframe and one or two
conditions taken from the sweep's robust features (signals/pullback/results/sweep_v3.md: q <= 0.10 over 4,279 tests,
the same direction in every sub-period, in both liquidity halves and on the mirrored prices), written as a flag or a
category (no cut-off chosen here). Training data only. Per candidate: signals, stocks, works and the 2R check against both
comparators (version 1 and the same condition), the sub-periods, the stocks above the comparator, a t value per stock, and
the same candidate on the mirrored prices (no Flow there).
  python3 -I candidates.py FP_DIR FP_MIRROR_DIR OUT_CSV
With relabel_features.py's output as FP_DIR the label is LOCK.json version 3 (works by the first close at 2R before the risk
line) and both comparator columns are the condition-matched one."""
import math, sys
import numpy as np
import pandas as pd

PERIODS = {'1D': [('2018', '2020-12-31'), ('2021', '2022-12-31'), ('2023', '2025-06-30')],
           '4h': [('2020', '2021-12-31'), ('2022', '2023-12-31'), ('2024', '2025-06-30')],
           '1h': [('2023', '2023-12-31'), ('2024', '2024-12-31'), ('2025', '2025-06-30')]}


def _spec(fn, feature, op, value):
    """a condition that says what it is (feature, operator, value), so a handoff derives the setup's conditions from this file"""
    fn.spec = {'feature': feature, 'op': op, 'value': value}
    return fn


BO = _spec(lambda F: F['cls'] != 'A only', 'cls', 'not_equals_text', 'A only')
eq = lambda c, v: _spec(lambda F: pd.to_numeric(F[c], errors='coerce') == v, c, 'equals', v)
is_ = lambda c, v: _spec(lambda F: F[c].astype(str) == v, c, 'equals_text', v)
CANDIDATES = [
    ('D1', '1D', 'B/O/A harian; mingguan di bawah EMA 26', [BO, eq('higher_1W:ma:ema26_above', 0)]),
    ('D2', '1D', 'D1 + SMI 4 jam oversold', [BO, eq('higher_1W:ma:ema26_above', 0), eq('1D:alpha_smi_mtf.smi2_os', 1)]),
    ('D3', '1D', 'D1 + harian di bawah EMA 250', [BO, eq('higher_1W:ma:ema26_above', 0), eq('1D:ma:ema250_above', 0)]),
    ('H4a', '4h', 'B/O/A 4 jam; bull divergence harian dalam 30 hari', [BO, eq('higher_1D:div_bull_30', 1)]),
    ('H4b', '4h', 'B/O/A 4 jam; mingguan di bawah EMA 26 dan Stochastic harian oversold',
     [BO, eq('higher_1W:ma:ema26_above', 0), eq('higher_1D:alpha_stochastic.in_os', 1)]),
    ('H4c', '4h', 'tembus A saja (tanpa B/O) 4 jam; harian di bawah EMA 200', [is_('cls', 'A only'), is_('gate:D>EMA200', 'False')]),
    ('H1a', '1h', 'B/O/A 1 jam; Stochastic harian oversold', [BO, eq('higher_1D:alpha_stochastic.in_os', 1)]),
    ('H1b', '1h', 'B/O/A 1 jam; Broker Strength (FL56) membaik dari negatif', [BO, is_('flowpath:FL56.value', 'membaik_negatif')]),
    ('H1c', '1h', 'B/O/A 1 jam; struktur 4 jam dan harian turun, tanpa bull div di candle sinyal',
     [BO, eq('higher_4h:v2_structure', 0), eq('higher_1D:v2_structure', 0), eq('1h:alpha_divergence.bull_div', 0)]),
]


def stats(S, tf):
    S = S[S['_c2_works'].notna()]
    if len(S) < 5: return {'n': len(S)}
    d2 = S['_works'] - S['_c2_works']; d1 = S['_works'] - S['_c_works']
    sm = d2.groupby(S['_ticker']).mean(); cnt = S.groupby('_ticker').size()
    t = sm.mean() / (sm.std(ddof=1) / math.sqrt(len(sm))) if len(sm) > 2 and sm.std(ddof=1) > 0 else np.nan
    per = []
    for a, b in PERIODS[tf]:
        x = d2[(S['_key'].str[:10] >= a) & (S['_key'].str[:10] <= b)]
        per.append(f'{100 * x.mean():+.1f}' if len(x) >= 10 else 'n<10')
    return {'n': len(S), 'stocks': S['_ticker'].nunique(), 'works%': 100 * S['_works'].mean(), 'cmp_same_condition%': 100 * S['_c2_works'].mean(),
            'd_same_condition_pp': 100 * d2.mean(), 'cmp_v1%': 100 * S['_c_works'].mean(), 'd_v1_pp': 100 * d1.mean(),
            # with LOCK.json version 3 (reward 2R, risk 1R, decided by the first close): the expected result per signal in R,
            # works x 2 - tidak x 1 = 3 x works - 1 (before costs), for the signals and for their comparator
            'expect_R': 3 * S['_works'].mean() - 1, 'cmp_expect_R': 3 * S['_c2_works'].mean() - 1,
            '2R_success%': 100 * (S['_label'] == 'success').mean(), '2R_ret%': 100 * S['_ret'].mean(), '2R_cmp_ret%': 100 * S['_c_ret'].mean(),
            'stocks_pos%': 100 * (sm[cnt[sm.index] >= 3] > 0).mean() if (cnt >= 3).any() else np.nan, 'periods': ' / '.join(per), 't_stock': t}


if __name__ == '__main__':
    fp, fpm, out = sys.argv[1:4]
    rows = []
    for cid, tf, name, conds in CANDIDATES:
        F = pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
        m = np.ones(len(F), bool)
        for c in conds: m &= c(F).to_numpy()
        base = F[BO(F)] if conds[0] is BO else F[F['cls'] == 'A only']
        r = {'id': cid, 'tf': tf, 'setup': name, **stats(F[m], tf), 'base_d_same_condition_pp': stats(base, tf).get('d_same_condition_pp')}
        try:
            M = pd.read_csv(f'{fpm}/features_{tf}.csv.gz', low_memory=False)
            mm = np.ones(len(M), bool)
            for c in conds: mm &= c(M).to_numpy()
            ms = stats(M[mm], tf)
            r['mirror_n'], r['mirror_d_same_condition_pp'] = ms.get('n'), ms.get('d_same_condition_pp')
        except KeyError:
            r['mirror_n'], r['mirror_d_same_condition_pp'] = None, None     # a Flow condition: no mirror
        rows.append(r)
    R = pd.DataFrame(rows)
    R.to_csv(out, index=False)
    pd.set_option('display.width', 260); pd.set_option('display.max_colwidth', 70)
    print(R.round(2).to_string(index=False))


# the tuned versions (step 4, tune.py; signals/pullback/results/tuning_v3.md): a base setup plus one condition; a condition
# written "q80:<feature>" is the feature at or above its 80th percentile over all signals of the timeframe
TUNED = {
    'H1a+': ('H1a', '+ struktur 4 jam turun (V2)', eq('higher_4h:v2_structure', 0)),
    'H1c+': ('H1c', '+ close 1 jam di atas EMA 55', eq('1h:ma:ema55_above', 1)),
    'D2+': ('D2', '+ Stochastic 4 jam oversold', eq('lower_4h:alpha_stochastic.in_os', 1)),
    'H4c+': ('H4c', '+ −DI mingguan di kuintil teratas', 'q80:higher_1W:adx.minus_di'),
    'H4c+b': ('H4c', '+ Stochastic harian oversold', eq('higher_1D:alpha_stochastic.in_os', 1)),
    'H1b+': ('H1b', '+ close mingguan di bawah SMA 200', eq('higher_1W:ma:sma200_above', 0)),
}


def all_setups():
    """every setup: (id, timeframe, plain name, conditions), the base candidates then the tuned versions"""
    base = {c[0]: c for c in CANDIDATES}
    return list(CANDIDATES) + [(k, base[b][1], f'{base[b][2]} {lab}', list(base[b][3]) + [cond]) for k, (b, lab, cond) in TUNED.items()]


def spec_of(c):
    """what a condition of a setup is: {'feature', 'op', 'value'} (a 'q80:' condition: at or above the 80th percentile of the feature
    over the signals it is applied to)"""
    if isinstance(c, str) and c.startswith('q80:'): return {'feature': c[4:], 'op': 'ge_quantile_of_the_signals', 'value': 0.8}
    return dict(c.spec)


def mask_of(F, conds):
    m = np.ones(len(F), bool)
    for c in conds:
        if isinstance(c, str) and c.startswith('q80:'):
            v = pd.to_numeric(F[c[4:]], errors='coerce'); m &= (v >= np.nanquantile(v, 0.8)).to_numpy()
        else: m &= c(F).to_numpy()
    return m
