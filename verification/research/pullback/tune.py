"""Step 4, the one tuning round (handoff "Fingerprint" section 5.6; the user 2026-12-17: "Boleh, lanjut langkah 4 dan
tampilkan profil fingerprint"): each candidate setup (candidates.py) is tried with one more condition taken from the robust
features of its timeframe (sweep_merge.py on the version 3 label: q <= 0.10, stable, the mirror the same way or none),
the condition being the feature's better group (a level, or its quintile: the edges from all signals of the timeframe).
An addition is read only with at least MIN_N signals left. Per addition: signals, works against the condition-matched
comparator, the change from the base setup, the sub-periods and the same addition on the mirrored prices. The number of
additions tried is printed: the best of many is inflated by chance, and only the final test decides.
  python3 -I tune.py FP_DIR FP_MIRROR_DIR SWEEP_CSV OUT_CSV"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from candidates import CANDIDATES, stats

MIN_N = 100
FINALISTS = ('H1a', 'D2', 'H1c', 'H4c', 'H1b')


def rule(F, pool, feat, top, categorical):
    """the mask of the feature's better group on F; numeric quintile edges from pool"""
    if feat not in F.columns: return None
    if categorical:
        v = F[feat]
        try: return (pd.to_numeric(v, errors='coerce') == float(top)).to_numpy()
        except (TypeError, ValueError): return (v.astype(str) == str(top)).to_numpy()
    x = pd.to_numeric(pool[feat], errors='coerce').dropna()
    if len(x) < 50: return None
    edges = np.quantile(x, [0.2, 0.4, 0.6, 0.8])
    k = int(str(top)[1]) - 1
    lo = -np.inf if k == 0 else edges[k - 1]; hi = np.inf if k == 4 else edges[k]
    v = pd.to_numeric(F[feat], errors='coerce').to_numpy()
    return (v > lo) & (v <= hi) if k > 0 else (v <= hi)


if __name__ == '__main__':
    fp, fpm, sweep, out = sys.argv[1:5]
    E = pd.read_csv(sweep)
    E = E[E['robust']]
    rows, tried = [], 0
    for cid, tf, name, conds in CANDIDATES:
        if cid not in FINALISTS: continue
        F = pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
        M = pd.read_csv(f'{fpm}/features_{tf}.csv.gz', low_memory=False)
        base = np.ones(len(F), bool); mbase = np.ones(len(M), bool)
        for c in conds:
            base &= c(F).to_numpy()
            try: mbase &= c(M).to_numpy()
            except KeyError: mbase[:] = False
        b = stats(F[base], tf)
        rows.append({'id': cid, 'tf': tf, 'setup': name, 'added': '(dasar)', 'group': '', **b, 'change_pp': 0.0})
        for r in E[E.tf == tf].itertuples():
            if r.feature.startswith('gate:') or r.feature == 'cls': continue
            m = rule(F, F, r.feature, r.top, r.categorical)
            if m is None: continue
            tried += 1
            sub = F[base & m]
            if len(sub) < MIN_N: continue
            s = stats(sub, tf)
            mm = rule(M, M, r.feature, r.top, r.categorical) if r.feature in M.columns else None
            ms = stats(M[mbase & mm], tf) if mm is not None and mbase.any() else {}
            rows.append({'id': cid, 'tf': tf, 'setup': name, 'added': r.feature, 'group': str(r.top), **s,
                         'change_pp': s['d_same_condition_pp'] - b['d_same_condition_pp'],
                         'mirror_n': ms.get('n'), 'mirror_d_same_condition_pp': ms.get('d_same_condition_pp')})
        print(cid, flush=True)
    R = pd.DataFrame(rows)
    R.to_csv(out, index=False)
    print(f'additions tried: {tried}; with >= {MIN_N} signals: {(R.added != "(dasar)").sum()}')
