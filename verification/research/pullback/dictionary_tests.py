"""Tests 1-4 on the strategy dictionary (the user 2026-12-19: "Coba research filter statistik apa yang worth untuk kita apply", then
"Jalankan 1 sampai 4"), over the family leaders of dictionary.py:
1 data snooping with the strategies' likeness counted: a stationary bootstrap of the signal dates (Politis-Romano, mean block of
  BLOCK dates, B draws), every strategy recomputed on each draw at once; Romano-Wolf stepdown (2005) controls the chance that any
  strategy is called good by luck at ALPHA; Hansen's SPA (2005, consistent) and White's Reality Check (2000) give a p for "the best
  strategy beats the benchmark". Two benchmarks: H1a itself (the condition adds to H1a) and zero (the strategy makes money).
  The universe is every leader with >= 50 signals (all were tried).
2 Probability of Backtest Overfitting (Bailey, Borwein, Lopez de Prado and Zhu 2017) by CSCV: the dates in S time blocks; for every
  choice of half the blocks, the strategy with the highest expectancy there is read on the other half: its rank among the
  strategies (PBO = the share of choices where it falls in the lower half), its expectancy there, and how often it loses there.
3 Monte Carlo of the capital (portfolio.py's rule: 10% a trade): the trades of a strategy in date blocks drawn again (the same
  stationary bootstrap), compounding 10% of the capital on each; the final capital and the deepest fall, MC draws.
4 Sensitivity: a value-map cell's range widened by one group on each side, a rule's numeric thresholds each moved one percentile
  step looser (from the same training values the drill read); the expectancy must stay above H1a's with the 95% interval above
  zero; and the expectancy with the cost doubled (0.8%) above zero (1.2% shown).
The new order: 1 quality -> 2 IHSG states -> test 1 (Romano-Wolf against H1a) -> 4 sense -> test 4 -> 5 distinct; PBO for the
selection; Monte Carlo for the survivors and the references.
  python3 -I dictionary_tests.py DICT_DIR DRILL_JSON[:MODEL_JSON][,...]"""
import itertools, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
import final_test as ft
from dictionary import details_of

B, BLOCK, ALPHA, S_BLOCKS, MC, SEED = 5000, 5, 0.10, 16, 10000, 20261219
SETUP = os.environ.get('SETUP', 'H1a')     # the setup's name on the outputs (the benchmark key stays 'H1a')
out, specs = sys.argv[1], sys.argv[2].split(',')
S = pd.read_pickle(f'{out}/signals_full.pkl'); S = S[S['_ret3'].notna()].reset_index(drop=True)
r3 = S['_ret3'].to_numpy(float)
d = json.load(open(f'{out}/dictionary.json')); f = json.load(open(f'{out}/filter.json'))
R = {r['id']: r for r in d['details']}
masks = {}
for k, spec in enumerate(specs, 1):
    dj, _, mj = spec.partition(':')
    for sid, kind, desc, m in details_of(S, dj, mj or None, f'drill{k}'): masks[sid] = m
masks['H1a'] = np.ones(len(S), bool)                              # the setup itself is a family leader too
mask_of = lambda r: masks[r['id']] if r['id'] in masks else next(masks[a] for a in r['aliases'] if a in masks)
# the setup itself is the benchmark, not a candidate (found 2026-12-19 on H1a+: compared with itself it read as an infinite t)
L = [r for r in d['details'] if r['leader'] and r['n'] >= 50 and r['kind'] != 'setup']
M = np.array([mask_of(r) for r in L], dtype=np.float32)          # strategies x signals
ids = [r['id'] for r in L]; pos = {i: j for j, i in enumerate(ids)}
days = S['_key'].str[:10].to_numpy(); ud, dinv = np.unique(days, return_inverse=True); ND = len(ud)
rng = np.random.default_rng(SEED)


def stationary(n, block, rng):
    """one stationary-bootstrap draw of n positions: a run continues with probability 1 - 1/block, else jumps to a random start"""
    idx = np.empty(n, int); idx[0] = rng.integers(n)
    for t in range(1, n):
        idx[t] = rng.integers(n) if rng.random() < 1 / block else (idx[t - 1] + 1) % n
    return idx


# ---------------------------------------------------------------- test 1
W = np.empty((ND, B), np.float32)
for b in range(B): W[:, b] = np.bincount(stationary(ND, BLOCK, rng), minlength=ND)
Ws = W[dinv]                                                       # signals x draws: how often each signal's date was drawn
num = M @ (Ws * r3[:, None]); den = M @ Ws
with np.errstate(invalid='ignore', divide='ignore'): mb = 100 * num / den   # strategies x draws
hb = 100 * (Ws * r3[:, None]).sum(0) / Ws.sum(0)                   # H1a on each draw
obs = 100 * (M @ r3) / M.sum(1); h_obs = 100 * r3.mean()
res1 = {}
for bench, ob_b, draw_b in (('H1a', h_obs, hb), ('nol', 0.0, np.zeros(B))):
    dlt = obs - ob_b; db = mb - draw_b[None, :]
    se = np.nanstd(db, axis=1); t = dlt / se
    z = (db - dlt[:, None]) / se[:, None]                          # centred draws
    active = np.ones(len(L), bool); rejected = np.zeros(len(L), bool); steps = []
    while active.any():
        c = np.nanquantile(np.nanmax(np.where(active[:, None], z, -np.inf), axis=0), 1 - ALPHA)
        new = active & (t > c)
        steps.append(round(float(c), 3))
        if not new.any(): break
        rejected |= new; active &= ~new
    thr = -math.sqrt(2 * math.log(math.log(ND)))
    T = max(0.0, float(np.nanmax(t)))
    def p_of(mu):
        Tb = np.maximum(0, np.nanmax((db - dlt[:, None] + mu[:, None]) / se[:, None], axis=0))
        return float((Tb >= T).mean())
    res1[bench] = {'rw_critical_first': steps[0], 'rw_rejected': int(rejected.sum()), 'rejected_ids': [ids[j] for j in np.flatnonzero(rejected)],
                   'best_t': round(T, 2), 'best_id': ids[int(np.nanargmax(t))],
                   'spa_p_consistent': p_of(np.where(t <= thr, dlt, 0.0)), 'white_rc_p': p_of(np.zeros(len(L))), 't': t}
    print(bench, {k: v for k, v in res1[bench].items() if k not in ('t', 'rejected_ids')}, flush=True)

# ---------------------------------------------------------------- test 2: PBO by CSCV
blk = np.minimum((np.arange(ND) * S_BLOCKS) // ND, S_BLOCKS - 1)[dinv]   # each signal's time block (equal numbers of dates)
E = np.eye(S_BLOCKS, dtype=np.float32)[blk]                              # signals x blocks
sums = M @ (E * r3[:, None]); cnts = M @ E                               # strategies x blocks
combos = np.array([c for c in itertools.combinations(range(S_BLOCKS), S_BLOCKS // 2)])
lam, oos_best, oos_loss, oos_below_h = [], [], [], []
h_sum = (E * r3[:, None]).sum(0); h_cnt = E.sum(0)
for cmb in combos:
    ins = np.zeros(S_BLOCKS, bool); ins[cmb] = True
    si, ci = sums[:, ins].sum(1), cnts[:, ins].sum(1); so, co = sums[:, ~ins].sum(1), cnts[:, ~ins].sum(1)
    ok = (ci >= 15) & (co >= 15)
    if ok.sum() < 10: continue
    isx = np.where(ok, si / np.maximum(ci, 1), -np.inf); oosx = np.where(ok, so / np.maximum(co, 1), np.nan)
    j = int(np.argmax(isx)); vals = oosx[ok]
    w = (np.sum(vals < oosx[j]) + 0.5 * (np.sum(vals == oosx[j]) - 1) + 1) / (len(vals) + 1)
    lam.append(math.log(w / (1 - w))); oos_best.append(100 * oosx[j]); oos_loss.append(oosx[j] < 0)
    oos_below_h.append(oosx[j] < h_sum[~ins].sum() / h_cnt[~ins].sum())
lam = np.array(lam)
res2 = {'combinations': len(lam), 'pbo': round(float((lam <= 0).mean()), 3), 'median_logit': round(float(np.median(lam)), 2),
        'oos_exp_of_is_best_median%': round(float(np.median(oos_best)), 2), 'oos_loss_share': round(float(np.mean(oos_loss)), 3),
        'oos_below_h1a_share': round(float(np.mean(oos_below_h)), 3)}
print('PBO', res2, flush=True)

# ---------------------------------------------------------------- test 4: sensitivity
base = h_obs
drill_pages = [json.load(open(x.partition(':')[0])) for x in specs]


def search_part(page):
    """the drill's search part, where its percentiles came from: the page's own period (start, split, end), or for the drills made
    before the merged process their training search part (metrics.TRAIN to the split)"""
    from metrics import TRAIN
    a, b = page['summary']['period'][:2] if 'period' in page['summary'] else (TRAIN['1h'], page['summary']['split'])
    k = S['_key'].str[:10]
    return ((k >= a) & (k < b)).to_numpy()


train_of = [search_part(pg) for pg in drill_pages]


def ci_of(msk):
    if msk.sum() < 5: return None, None
    v = 100 * (Ws[msk] * r3[msk, None]).sum(0) / np.maximum(Ws[msk].sum(0), 1e-9)
    v = v[Ws[msk].sum(0) > 0]
    return float(r3[msk].mean() * 100), float(np.percentile(v, 2.5))


def sensitivity(r):
    msk = mask_of(r); out_ = {}
    out_['cost_0.8%'] = round(100 * (r3[msk] - 0.004).mean(), 2); out_['cost_1.2%'] = round(100 * (r3[msk] - 0.008).mean(), 2)
    variants = []
    if r['kind'] == 'setup': out_['variants'] = []; out_['pass'] = bool(out_['cost_0.8%'] > 0); return out_
    sid = r['id'] if r['id'] in masks else next(a for a in r['aliases'] if a in masks)
    k = int(sid.split('-')[0][5:]); page = drill_pages[k - 1]
    if '-peta-' in sid:
        feat, kk = sid.split('-peta-', 1)[1].rsplit('-k', 1); kk = int(kk)
        nb = [masks.get(f'drill{k}-peta-{feat}-k{j}') for j in (kk - 1, kk + 1)]
        nb = [x for x in nb if x is not None]
        if nb: variants.append(('rentang dilebarkan satu kelompok', msk | np.logical_or.reduce(nb)))
    elif 'aturan' in sid:
        rule = page['rules'][int(sid.split('aturan')[1]) - 1]; defs = [tuple(x) for x in rule['defs']]
        for j, (c, op, th) in enumerate(defs):
            if op not in ('le', 'ge'): continue
            v = pd.to_numeric(S.loc[train_of[k - 1], c], errors='coerce').dropna()     # S holds only the setup's signals
            q = np.quantile(v, [0.2, 0.4, 0.6, 0.8])
            looser = [x for x in q if (x > th + 1e-12 if op == 'le' else x < th - 1e-12)]
            if not looser: continue
            th2 = min(looser) if op == 'le' else max(looser)
            variants.append((f'syarat {j + 1} dilonggarkan satu persentil', ft.mask(S, defs[:j] + [(c, op, float(th2))] + defs[j + 1:])))
    vv = []
    for lab, m2 in variants:
        e, lo = ci_of(m2); vv.append({'variant': lab, 'n': int(m2.sum()), 'exp%': None if e is None else round(e, 2), 'ci_low%': None if lo is None else round(lo, 2)})
    out_['variants'] = vv
    out_['pass'] = bool(out_['cost_0.8%'] > 0 and all(x['exp%'] is not None and x['exp%'] > base and x['ci_low%'] > 0 for x in vv))
    return out_


# ---------------------------------------------------------------- the new funnel
rows = []
for x in f['rows']:
    r = R[x['id']]; j = pos.get(x['id'])
    rw_h = j is not None and x['id'] in res1['H1a']['rejected_ids']; rw_0 = j is not None and x['id'] in res1['nol']['rejected_ids']
    sens = sensitivity(r)
    rows.append({'id': x['id'], 'family': x['family'], 'kind': x['kind'], 'desc': x['desc'], 'n': x['n'], 'win%': r['m'].get('win%'), 'payoff': r['m'].get('payoff'),
                 'exp%': r['m'].get('exp%'), 'p2': x['p2'], 't_vs_h1a': None if j is None else round(float(res1['H1a']['t'][j]), 2),
                 't_vs_0': None if j is None else round(float(res1['nol']['t'][j]), 2), 'rw_vs_h1a': rw_h, 'rw_vs_0': rw_0, 'p4': x['p4'], 'sens': sens})
funnel = {'1 kualitas': len(rows), '2 kondisi pasar': sum(r['p2'] for r in rows),
          f'uji 1 (Romano-Wolf, lebih baik dari {SETUP})': sum(r['p2'] and r['rw_vs_h1a'] for r in rows),
          '4 masuk akal': sum(r['p2'] and r['rw_vs_h1a'] and r['p4'] for r in rows),
          'uji 4 (kepekaan)': sum(r['p2'] and r['rw_vs_h1a'] and r['p4'] and r['sens']['pass'] for r in rows),
          f'informasi: Romano-Wolf menghasilkan uang (lawan nol), dari {len(rows)}': sum(r['rw_vs_0'] for r in rows),
          f'informasi: lolos kepekaan, dari {len(rows)}': sum(r['sens']['pass'] for r in rows)}
print('funnel', funnel, flush=True)
survivors = [r for r in rows if r['p2'] and r['rw_vs_h1a'] and r['p4'] and r['sens']['pass']]

# ---------------------------------------------------------------- test 3: Monte Carlo of the capital
def monte_carlo(msk, rng):
    sel = np.flatnonzero(msk); od = sel[np.argsort(S['_key'].to_numpy()[sel], kind='stable')]
    dd_, groups = days[od], {}
    for i, dy in zip(od, dd_): groups.setdefault(dy, []).append(i)
    gl = list(groups.values()); n = len(gl); finals, dds = [], []
    for _ in range(MC):
        cap, peak, worst = 1.0, 1.0, 0.0
        for g in stationary(n, BLOCK, rng):
            for i in gl[g]:
                cap *= 1 + 0.10 * r3[i]
            peak = max(peak, cap); worst = max(worst, 1 - cap / peak)
        finals.append(cap); dds.append(worst)
    finals, dds = 1e7 * np.array(finals), 100 * np.array(dds)
    return {'final_p5': round(float(np.percentile(finals, 5))), 'final_p50': round(float(np.percentile(finals, 50))), 'final_p95': round(float(np.percentile(finals, 95))),
            'p_below_10jt': round(float((finals < 1e7).mean()), 3), 'dd_p50%': round(float(np.percentile(dds, 50)), 1), 'dd_p95%': round(float(np.percentile(dds, 95)), 1),
            'p_dd_over_20%': round(float((dds > 20).mean()), 3), 'p_dd_over_30%': round(float((dds > 30).mean()), 3)}


mc_targets = [(f'{SETUP} (semua sinyal)', np.ones(len(S), bool))] + [(f"K{r['family']}", mask_of(R[r['id']])) for r in survivors]
ref = sorted(rows, key=lambda r: -r['exp%'])[:10]
mc_targets += [(f"K{r['family']} (referensi: 10 expectancy tertinggi)", mask_of(R[r['id']])) for r in ref if r not in survivors]
res3 = {}
for lab, msk in mc_targets:
    res3[lab] = monte_carlo(msk, np.random.default_rng(SEED + len(res3))); print('MC', lab, res3[lab], flush=True)
for b in res1.values(): b.pop('t')
json.dump({'settings': {'B': B, 'block': BLOCK, 'alpha': ALPHA, 'blocks': S_BLOCKS, 'mc': MC, 'universe': len(L)}, 'test1': res1, 'test2': res2,
           'test3': res3, 'funnel': funnel, 'rows': rows}, open(f'{out}/tests.json', 'w'), ensure_ascii=False)

# ---------------------------------------------------------------- one CSV of the filter and the tests (aggregates only: no stock, no date)
FR = {x['id']: x for x in f['rows']}
flat = []
for r in rows:
    x, m, rb = FR[r['id']], R[r['id']]['m'], R[r['id']].get('robust') or {}
    ci_ = rb.get('exp_ci%') or [None, None]; ey = m.get('exp_by_year%') or {}
    flat.append({'keluarga': f"K{r['family']}", 'jenis': r['kind'], 'syarat': r['desc'], 'sinyal': r['n'], 'win_rate%': m.get('win%'),
                 'rr': m.get('payoff'), 'expectancy%': m.get('exp%'), 'ci_bawah%': ci_[0], 'ci_atas%': ci_[1], 'profit_factor': m.get('pf'),
                 **{f'exp_{y}%': ey.get(y) for y in sorted(ey)},
                 'lolos_2_kondisi_pasar': x['p2'], 'p_vs_tanggal_acak': x.get('p'), 'q_sesudah_koreksi': x.get('q'), 'lolos_3_bukan_kebetulan': x.get('p3'),
                 'lolos_4_masuk_akal': x['p4'], f't_lawan_{SETUP}': r['t_vs_h1a'], 't_lawan_nol': r['t_vs_0'],
                 f'lolos_uji1_lawan_{SETUP}': r['rw_vs_h1a'], 'lolos_uji1_lawan_nol': r['rw_vs_0'], 'lolos_uji4_kepekaan': r['sens']['pass'],
                 'exp_biaya_0.8%': r['sens']['cost_0.8%'], 'exp_biaya_1.2%': r['sens']['cost_1.2%']})
pd.DataFrame(flat).to_csv(f"{out}/saringan_dan_uji_{SETUP.replace('+', '_plus')}.csv", index=False)
