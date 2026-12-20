"""When a setup's trades of one period won or failed against a grid of an index's moving averages (the user 2026-12-20: "coba apply
grid EMA rendah di IHSG (dibawah 26) dan lihat apakah ada fingerprint kapan gagal dan kapan berhasil, specific untuk 2026 saja").
The grid, on every timeframe of the index the features hold, for every period below BOUND of the moving-average family:
  above   the index's close above the average (the index bar known at the signal, fingerprint.market_columns)
  pair    the faster average above the slower one (from the two distances: (close - slow) - (close - fast) = fast - slow)
  dist    the close's distance to the average in ATR, and slope the average's slope over 5 bars in ATR (each split at its best cut)
Every value is the same for the signals of one date, so the trades are not independent: chance is measured by giving the dates'
outcomes to other dates (DRAWS times) and reading the best split again. Each split is also read on the other signals of the
population in the same period (the setup's own signals left out): an index state that marks failure should mark it there too.
  python3 -I index_grid.py WORK_DIR POP_PKL FROM BEFORE OUT_JSON [INDEX=IHSG] [KIND=ema] [BOUND=26]
  python3 -I index_grid.py apply GRID_JSON WORK_DIR POP_PKL FROM BEFORE OUT_JSON   (an earlier run's splits, cuts frozen, read on
         another period, overall and per year)"""
import itertools, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd

DRAWS, MIN_SIDE, SEED = 5000, 5, 20261220
TFN = {'1h': '1 jam', '4h': '4 jam', '1D': 'harian', '1W': 'mingguan'}


def grid(F, idx, kind, bound):
    """{key: (plain name, values, 'flag' or 'level')} for the grid of the index's averages below bound"""
    out = {}
    pat = re.compile(rf'^mkt_{idx}_(\w+):ma:{kind}(\d+)_above$')
    per = {}
    for c in F.columns:
        m = pat.match(c)
        if m and int(m.group(2)) < bound: per.setdefault(m.group(1), []).append(int(m.group(2)))
    K = kind.upper()
    for tf, ns in per.items():
        ns = sorted(ns); col = lambda n, s: pd.to_numeric(F[f'mkt_{idx}_{tf}:ma:{kind}{n}_{s}'], errors='coerce').to_numpy(float)
        for n in ns:
            out[f'{tf}|above|{n}'] = (f'{idx} {TFN.get(tf, tf)}: close di atas {K} {n}', col(n, 'above'), 'flag')
            out[f'{tf}|dist|{n}'] = (f'{idx} {TFN.get(tf, tf)}: jarak close ke {K} {n} (ATR)', col(n, 'dist_atr'), 'level')
            out[f'{tf}|slope|{n}'] = (f'{idx} {TFN.get(tf, tf)}: kemiringan {K} {n} 5 candle (ATR)', col(n, 'slope5_atr'), 'level')
        for a, b in itertools.combinations(ns, 2):
            da, db = col(a, 'dist_atr'), col(b, 'dist_atr')
            v = np.where(np.isnan(da) | np.isnan(db), np.nan, (db > da).astype(float))
            out[f'{tf}|pair|{a}>{b}'] = (f'{idx} {TFN.get(tf, tf)}: {K} {a} di atas {K} {b}', v, 'flag')
    return out


def side(w, r, m):
    return {'n': int(m.sum()), 'win%': round(100 * w[m].mean(), 1) if m.sum() else None, 'exp%': round(100 * r[m].mean(), 2) if m.sum() else None}


def rule_mask(x, op, cut):
    """the trades on the rule's side: op 'eq' (a flag equal to cut), 'ge' or 'le' (a level against the exact cut)"""
    return (x == cut) if op == 'eq' else (x >= cut) if op == 'ge' else (x <= cut)


def rule_text(op, cut):
    return ('= ya' if cut == 1 else '= tidak') if op == 'eq' else f"{'≥' if op == 'ge' else '≤'} {cut:.3g}"


def best_split(x, w, kind):
    """(mask of the 'won' side, (op, cut), win-rate gap) of one feature on the period's trades"""
    ok = ~np.isnan(x)
    cands = [('eq', 1.0), ('eq', 0.0)] if kind == 'flag' else [(op, float(c)) for op in ('ge', 'le') for c in np.unique(x[ok])]
    best = (None, None, -1.0)
    for op, cut in cands:
        m = rule_mask(x, op, cut) & ok; o = ~m & ok
        if m.sum() < MIN_SIDE or o.sum() < MIN_SIDE: continue
        gap = w[m].mean() - w[o].mean()
        if gap > best[2]: best = (m, (op, cut), float(gap))
    return best


def period_frames(work, pop, a_, b_):
    """the setup's resolved signals of the period, and the population's other signals of the same period"""
    S = pd.read_pickle(f'{work}/signals_full.pkl'); S = S[S['_ret3'].notna()]
    P = pd.read_pickle(pop); P = P[P['_ret3'].notna()]
    inp = lambda X: ((X['_key'].str[:10] >= a_) & (X['_key'].str[:10] < b_)).to_numpy()
    S = S[inp(S)].reset_index(drop=True)
    own = set(zip(S['_ticker'], S['_key']))
    C = P[inp(P)]; C = C[[k not in own for k in zip(C['_ticker'], C['_key'])]].reset_index(drop=True)
    return S, C


def apply(grid_json, work, pop, a_, b_, out):
    """the splits of an earlier run, their cuts frozen, read on another period: overall and per year"""
    g = json.load(open(grid_json))
    S, C = period_frames(work, pop, a_, b_)
    GS, GC = grid(S, g['index'], g['kind'], g['bound']), grid(C, g['index'], g['kind'], g['bound'])
    ys, yc = S['_key'].str[:4].to_numpy(), C['_key'].str[:4].to_numpy()
    w, r, wc, rc = (X[c].to_numpy(float) for X in (S, C) for c in ('_works', '_ret3'))
    rows = []
    for z in g['rows']:
        if z['key'] not in GS: continue
        res = {'key': z['key'], 'name': z['name'], 'won_side': z['won_side'], 'op': z['op'], 'cut': z['cut'], 'found': z['win_gap_pp']}
        for lab, G, ww, rr, yy in (('setup', GS, w, r, ys), ('check', GC, wc, rc, yc)):
            x = G[z['key']][1]; ok = ~np.isnan(x); m = rule_mask(x, z['op'], z['cut']) & ok; o = ~m & ok
            res[f'{lab}_won_side'] = side(ww, rr, m); res[f'{lab}_other_side'] = side(ww, rr, o)
            res[f'{lab}_by_year'] = {y: {'won_side': side(ww, rr, m & (yy == y)), 'other_side': side(ww, rr, o & (yy == y))} for y in sorted(set(yy))}
        rows.append(res)
    json.dump({'from': grid_json, 'period': [a_, b_], 'setup_signals': len(S), 'check_signals': len(C), 'rows': rows},
              open(out, 'w'), ensure_ascii=False, indent=1)
    return rows


if __name__ == '__main__':
    if sys.argv[1] == 'apply':
        for z in apply(*sys.argv[2:8]):
            print(z['name'], z['won_side'], '| setup', z['setup_won_side'], 'vs', z['setup_other_side'], '| check', z['check_won_side'], 'vs', z['check_other_side'])
        sys.exit()
    work, pop, a_, b_, out = sys.argv[1:6]
    idx, kind, bound = (sys.argv[6] if len(sys.argv) > 6 else 'IHSG'), (sys.argv[7] if len(sys.argv) > 7 else 'ema'), int(sys.argv[8]) if len(sys.argv) > 8 else 26
    S, C = period_frames(work, pop, a_, b_)
    GS, GC = grid(S, idx, kind, bound), grid(C, idx, kind, bound)
    w, r = S['_works'].to_numpy(float), S['_ret3'].to_numpy(float)
    wc, rc = C['_works'].to_numpy(float), C['_ret3'].to_numpy(float)
    days = S['_key'].str[:10].to_numpy(); ud = sorted(set(days)); di = np.array([ud.index(d) for d in days])
    rows = []
    for k, (nm, x, kd) in GS.items():
        m, rule, gap = best_split(x, w, kd)
        if m is None: continue
        o = ~m & ~np.isnan(x)
        xc = GC[k][1]
        mc = rule_mask(xc, *rule) & ~np.isnan(xc)          # the exact cut, not its rounded text
        oc = ~mc & ~np.isnan(xc)
        rows.append({'key': k, 'name': nm, 'kind': kd, 'won_side': rule_text(*rule), 'op': rule[0], 'cut': rule[1], 'win_gap_pp': round(100 * gap, 1),
                     'setup_won_side': side(w, r, m), 'setup_other_side': side(w, r, o),
                     'setup_dates_won_side': int(len(set(days[m]))), 'setup_dates_other_side': int(len(set(days[o]))),
                     'check_won_side': side(wc, rc, mc), 'check_other_side': side(wc, rc, oc)})
    rows.sort(key=lambda z: -z['win_gap_pp'])
    # chance: the outcomes of each date given to another date, the best gap read again
    by_day = [np.flatnonzero(di == i) for i in range(len(ud))]
    rng = np.random.default_rng(SEED); null = []
    for _ in range(DRAWS):
        perm = rng.permutation(len(ud))
        rows_i = np.concatenate([np.full(len(by_day[p]), i) for i, p in enumerate(perm)])
        ws = np.concatenate([w[by_day[p]] for p in perm])
        bestg = 0.0
        for k, (nm, x, kd) in GS.items():
            xd = np.array([x[by_day[i][0]] for i in range(len(ud))])[rows_i]
            m, _, g = best_split(xd, ws, kd)
            if m is not None and g > bestg: bestg = g
        null.append(bestg)
    null = np.array(null)
    res = {'period': [a_, b_], 'index': idx, 'kind': kind, 'bound': bound, 'trades': len(S), 'won': int(w.sum()), 'dates': len(ud),
           'check_signals': len(C), 'check_dates': int(C['_key'].str[:10].nunique()), 'check_win%': round(100 * wc.mean(), 1), 'check_exp%': round(100 * rc.mean(), 2),
           'grid_size': len(GS), 'best_gap_pp': rows[0]['win_gap_pp'] if rows else None,
           'chance_best_gap_pp_p50': round(100 * float(np.median(null)), 1), 'chance_best_gap_pp_p95': round(100 * float(np.quantile(null, 0.95)), 1),
           'p_best_vs_chance': round(float((null >= (rows[0]['win_gap_pp'] / 100 - 1e-9)).mean()), 4) if rows else None, 'rows': rows}
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print({k: v for k, v in res.items() if k != 'rows'})
    for z in rows[:30]:
        print(f"{z['win_gap_pp']:5.1f} | {z['name']} {z['won_side']} | setup {z['setup_won_side']} ({z['setup_dates_won_side']} tgl) vs {z['setup_other_side']} ({z['setup_dates_other_side']} tgl)"
              f" | cek {z['check_won_side']} vs {z['check_other_side']}")
