"""Which fingerprint the winning trades of one period have and the losing ones do not (the user 2026-12-20 on D2+ in 2026: "coba
identify di trade 2026 ini, mana yang berhasil dan mana yang gagal, bisa pisahkan apakah yang berhasil exhibit fingerprint tertentu
yang gagal tidak punya?").
For every feature of the setup's signals (a number: as it is; a word column with at most 12 values: one yes/no column per value),
in the period asked: AUC = the chance that a winning trade has a higher value than a losing one (0.5 = no separation; 1 or 0 =
complete separation), and the best single cut (the share of trades it puts on the right side). Because thousands of features are
tried on few trades, the same scan is run on the trades with their outcomes shuffled (PERM times): the AUC the best feature reaches
by chance. Each of the strongest features is then read on the setup's other signals (outside the period): the same direction or
not, and the trades on each side of the period's cut. The signals of the period grouped by date show how many are one event.
  python3 -I winners_losers.py WORK_DIR FIND_FROM FIND_BEFORE OUT_JSON"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from names import name

PERM, TOP, MIN_EACH, SEED, MAX_LEVELS = 2000, 25, 6, 20261220, 12


def matrix(S):
    """the features as numbers: numeric columns as they are, word columns as one yes/no column per value"""
    cols, names_ = {}, {}
    for c in S.columns:
        if c.startswith('_') or c.startswith('gate:'): continue
        v = S[c]
        num = pd.to_numeric(v, errors='coerce')
        if num.notna().sum() >= 0.8 * v.notna().sum() and num.notna().any():
            cols[c] = num.astype(float); names_[c] = name(c)
        elif v.notna().any() and v.dropna().nunique() <= MAX_LEVELS:
            for lev in v.dropna().unique():
                k = f'{c} = {lev}'; cols[k] = (v == lev).astype(float).where(v.notna()); names_[k] = f'{name(c)} = {lev}'
    return pd.DataFrame(cols, index=S.index), names_


def aucs(R, M, y):
    """AUC of every column at once: R the ranks within each column (0 where missing), M the non-missing mask, y 1 = won"""
    nw = y @ M; nl = M.sum(0) - nw
    rw = y @ R
    with np.errstate(divide='ignore', invalid='ignore'):
        a = (rw - nw * (nw + 1) / 2) / (nw * nl)
    a[(nw < MIN_EACH) | (nl < MIN_EACH)] = np.nan
    return a


def best_cut(x, y):
    """the cut of one feature that puts the most trades on their side: (cut, side 'ge'/'le', accuracy)"""
    ok = ~np.isnan(x); x, y = x[ok], y[ok]
    best = (None, None, 0.0)
    for c in np.unique(x):
        for side, hit in (('ge', x >= c), ('le', x <= c)):
            acc = float(((hit & (y == 1)) | (~hit & (y == 0))).mean())
            if acc > best[2]: best = (float(c), side, acc)
    return best


if __name__ == '__main__':
    work, a_, b_, out = sys.argv[1:5]
    S = pd.read_pickle(f'{work}/signals_full.pkl'); S = S[S['_ret3'].notna()].reset_index(drop=True)
    day = S['_key'].str[:10]
    inp = ((day >= a_) & (day < b_)).to_numpy()
    X, NM = matrix(S)
    X = X.loc[:, X[inp].notna().sum() >= 2 * MIN_EACH]
    F, O = X[inp], X[~inp]
    y = S.loc[inp, '_works'].to_numpy(float)
    R = F.rank().fillna(0).to_numpy(); M = F.notna().to_numpy(float)
    obs = aucs(R, M, y)
    strength = np.abs(obs - 0.5)
    rng = np.random.default_rng(SEED)
    null = np.array([np.nanmax(np.abs(aucs(R, M, rng.permutation(y)) - 0.5)) for _ in range(PERM)])
    order = np.argsort(-np.nan_to_num(strength, nan=-1))[:TOP]
    yo = S.loc[~inp, '_works'].to_numpy(float); ro = S.loc[~inp, '_ret3'].to_numpy(float)
    rows = []
    for j in order:
        c = F.columns[j]; x = F[c].to_numpy(float)
        cut, side, acc = best_cut(x, y)
        xo = O[c].to_numpy(float); oko = ~np.isnan(xo)
        ao = aucs(pd.Series(xo[oko]).rank().to_numpy()[None, :].T, np.ones((oko.sum(), 1)), yo[oko])[0] if oko.sum() else np.nan
        hit = (xo >= cut) if side == 'ge' else (xo <= cut)
        def part(m):
            return {'n': int(m.sum()), 'win%': round(100 * yo[m].mean(), 1) if m.sum() else None, 'exp%': round(100 * ro[m].mean(), 2) if m.sum() else None}
        rows.append({'feature': c, 'name': NM.get(c, c), 'auc': round(float(obs[j]), 3),
                     'winners_mean': round(float(np.nanmean(x[y == 1])), 4), 'losers_mean': round(float(np.nanmean(x[y == 0])), 4),
                     'cut': cut, 'side': side, 'accuracy': round(acc, 3),
                     'other_auc': None if np.isnan(ao) else round(float(ao), 3),
                     'same_direction_elsewhere': None if np.isnan(ao) else bool((ao - 0.5) * (obs[j] - 0.5) > 0),
                     'other_on_cut_side': part(hit & oko), 'other_off_cut_side': part(~hit & oko)})
    dates = S.loc[inp].groupby(day[inp]).agg(n=('_works', 'size'), won=('_works', 'sum'))
    res = {'period': [a_, b_], 'trades': int(inp.sum()), 'won': int(y.sum()), 'features_tried': int(np.isfinite(obs).sum()),
           'chance_best_auc_strength_p50': round(float(np.median(null)), 3), 'chance_best_auc_strength_p95': round(float(np.quantile(null, 0.95)), 3),
           'best_observed_strength': round(float(np.nanmax(strength)), 3),
           'p_best_vs_chance': round(float((null >= np.nanmax(strength)).mean()), 4),
           'dates': {k: {'n': int(v['n']), 'won': int(v['won'])} for k, v in dates.iterrows()}, 'top': rows,
           'other_signals': int((~inp).sum()), 'other_win%': round(100 * yo.mean(), 1), 'other_exp%': round(100 * ro.mean(), 2)}
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print({k: v for k, v in res.items() if k not in ('top', 'dates')})
    for r in rows:
        print(f"{r['auc']:.3f} acc {r['accuracy']:.2f} | {r['name'][:80]} | won {r['winners_mean']} lost {r['losers_mean']} | cut {r['side']} {r['cut']} "
              f"| elsewhere auc {r['other_auc']} same {r['same_direction_elsewhere']} on {r['other_on_cut_side']} off {r['other_off_cut_side']}")
