"""The five-step filter of the strategy dictionary (the user 2026-12-19: "Jadi gimana caranya kita memfilter dari semuanya yang worth
it untuk kita explore further?", then "Ok. Pilih yg expentancy and wrnya bagus while take into account above" and "Ok"), over the
family leaders of dictionary.py:
  1 quality: >= 50 signals, >= 20 entry dates, the 3 largest stocks <= 40% of the signals, the 95% interval of the expectancy above 0,
    profit factor >= 1.5, the expectancy without the 5 best trades above 0;
  2 market conditions: the IHSG state known at each signal (the daily close against its 200-day SMA, the 60-day return up or down:
    four states, derived from the index, not from dates); the expectancy above 0 in every state holding >= 10 of its signals, and
    at least two such states;
  3 better than luck: against random groups of H1a signals of the same size drawn by whole entry dates (a condition on the market
    picks whole dates; 20,000 draws per size), the share of draws with an expectancy at least as high; Benjamini-Hochberg over every
    leader with >= 50 signals (all of them were tried); q <= 0.10;
  4 sense: a value-map cell needs a neighbouring group of its row, or the same group on another timeframe row of its card, above
    H1a's own expectancy; a rule needs each condition to add (the expectancy falls when any one condition is left out);
  5 distinct: in order of expectancy, a survivor sharing > 70% of its entry dates with a stronger one is dropped.
The survivors are ranked by expectancy, their win rate beside it.
  python3 -I dictionary_filter.py DICT_DIR DRILL_JSON[:MODEL_JSON][,DRILL_JSON[:MODEL_JSON]...]"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
import final_test as ft

out, specs = sys.argv[1], sys.argv[2].split(',')
drills = [x.partition(':')[0] for x in specs]          # DRILL_JSON[:MODEL_JSON], as dictionary.py run takes them
d = json.load(open(f'{out}/dictionary.json'))
S = pd.read_pickle(f'{out}/signals_full.pkl'); S = S[S['_ret3'].notna()].reset_index(drop=True)
R = {r['id']: r for r in d['details']}
for r in d['details']:
    for a in r['aliases']: R[a] = r                    # an alias carries the measures of its identical set
from dictionary import details_of
masks = {}
for k, spec in enumerate(specs, 1):
    dj, _, mj = spec.partition(':')
    for sid, kind, desc, m in details_of(S, dj, mj or None, f'drill{k}'): masks[sid] = m
masks['H1a'] = np.ones(len(S), bool)
r3 = S['_ret3'].to_numpy(float); base_exp = 100 * r3.mean()
days = S['_key'].str[:10].to_numpy(); ud, dinv = np.unique(days, return_inverse=True)
L = [r for r in d['details'] if r['leader']]
mask_of = lambda r: masks[r['id']] if r['id'] in masks else next(masks[a] for a in r['aliases'] if a in masks)

# 1 quality
def q1(r):
    m, rb, c = r['m'], r['robust'] or {}, r['conc']
    return (r['n'] >= 50 and (rb.get('unique_dates') or 0) >= 20 and c['top3_share%'] <= 40 and (rb.get('exp_ci%') or [-1])[0] > 0
            and (m.get('pf') or 0) >= 1.5 and (rb.get('exp_without_top5%') or -1) > 0)
# 2 IHSG states
above = pd.to_numeric(S['mkt_IHSG_1D:ma:sma200_above'], errors='coerce').to_numpy(); up = (pd.to_numeric(S['ihsg_ret60'], errors='coerce') > 0).to_numpy()
state = np.where(np.isnan(above), -1, (above == 1) * 2 + up)
STATES = {0: 'IHSG di bawah SMA 200, 60 hari turun', 1: 'IHSG di bawah SMA 200, 60 hari naik', 2: 'IHSG di atas SMA 200, 60 hari turun', 3: 'IHSG di atas SMA 200, 60 hari naik'}
def q2(msk):
    res = {}
    for s_ in STATES:
        x = r3[msk & (state == s_)]
        res[s_] = (len(x), round(100 * x.mean(), 2) if len(x) else None)
    big = [v for v in res.values() if v[0] >= 10]
    return len(big) >= 2 and all(v[1] > 0 for v in big), res
# 3 random groups of whole entry dates
rng = np.random.default_rng(20261219)
dsum = np.bincount(dinv, weights=r3); dcnt = np.bincount(dinv)
NPERM = 20000
cs_sum = np.empty((NPERM, len(ud))); cs_cnt = np.empty((NPERM, len(ud)), np.int32)
for i in range(NPERM):
    p = rng.permutation(len(ud)); cs_sum[i] = np.cumsum(dsum[p]); cs_cnt[i] = np.cumsum(dcnt[p])
null_cache = {}
def null_of(n):
    if n not in null_cache:
        idx = np.argmax(cs_cnt >= n, axis=1)
        null_cache[n] = 100 * cs_sum[np.arange(NPERM), idx] / cs_cnt[np.arange(NPERM), idx]
    return null_cache[n]
# the setup itself is the reference, not a candidate; the comparison uses the exact expectancy, not the 2-decimal one of the
# measures (found 2026-12-19: the rounded value put the setup itself above every random group of its own size)
T = [r for r in L if r['n'] >= 50 and r['kind'] != 'setup']
pv = {}
for r in T:
    nd = null_of(r['n']); ex = 100 * r3[mask_of(r)].mean()
    pv[r['id']] = (1 + int((nd >= ex - 1e-9).sum())) / (NPERM + 1)
ids = sorted(pv, key=pv.get); m_ = len(ids); qv = {}; prev = 1.0
for rank in range(m_, 0, -1):
    i = ids[rank - 1]; prev = min(prev, pv[i] * m_ / rank); qv[i] = prev
# 4 sense
cards = {}
for k, dj in enumerate(drills, 1):
    for mrow in json.load(open(dj))['map']:
        cards.setdefault((k, mrow['group']), []).append(mrow)
def exp_of(sid):
    r = R.get(sid); return None if r is None else r['m'].get('exp%')
def q4(r):
    sid = r['id']
    if r['kind'] == 'peta':
        k = int(sid.split('-')[0][5:]); rest = sid.split('-peta-', 1)[1]; f, kk = rest.rsplit('-k', 1); kk = int(kk)
        found = next(((g, m) for (kd, g), rows in cards.items() if kd == k for m in rows if m['f'] == f), None)
        if found is None: return False, ''
        group, mrow = found
        nb = [exp_of(f'drill{k}-peta-{f}-k{j}') for j in (kk - 1, kk + 1) if 1 <= j <= len(mrow['bins'])]
        other = [exp_of(f"drill{k}-peta-{m['f']}-k{kk}") for m in cards[(k, group)] if m['f'] != f and len(m['bins']) >= kk]
        ok_nb = any(e is not None and e > base_exp for e in nb); ok_tf = any(e is not None and e > base_exp for e in other)
        return ok_nb or ok_tf, f"tetangga {'ya' if ok_nb else 'tidak'}, timeframe lain {'ya' if ok_tf else 'tidak'}"
    if r['kind'] == 'aturan':
        k = int(sid.split('-')[0][5:]); i = int(sid.split('aturan')[1])
        defs = [tuple(x) for x in json.load(open(drills[k - 1]))['rules'][i - 1]['defs']]
        full = 100 * r3[ft.mask(S, defs)].mean(); drops = []
        for j in range(len(defs)):
            mm = ft.mask(S, defs[:j] + defs[j + 1:]); drops.append(100 * r3[mm].mean())
        return all(x < full for x in drops), 'setiap syarat menambah' if all(x < full for x in drops) else 'ada syarat yang tidak menambah'
    return True, ''
rows = []
for r in L:
    p1 = q1(r)
    msk = mask_of(r) if r['n'] > 0 else np.zeros(len(S), bool)
    p2, st = q2(msk)
    p3 = r['id'] in qv and qv[r['id']] <= 0.10
    p4, why4 = q4(r) if p1 else (False, '')
    rows.append({'r': r, 'p1': p1, 'p2': p2, 'states': st, 'p': pv.get(r['id']), 'q': qv.get(r['id']), 'p3': p3, 'p4': p4, 'why4': why4, 'msk': msk})
cand = [x for x in rows if x['p1'] and x['p2'] and x['p3'] and x['p4']]
cand.sort(key=lambda x: (-x['r']['m']['exp%'], -x['r']['m']['win%']))
kept = []
for x in cand:
    dx = set(days[x['msk']])
    clash = next((y for y in kept if len(dx & set(days[y['msk']])) / max(len(dx), 1) > 0.70), None)
    x['p5'] = clash is None; x['clash'] = None if clash is None else clash['r']['family']
    if clash is None: kept.append(x)
funnel = {'leaders': len(L), '>=50 signals': len(T), '1 quality': sum(x['p1'] for x in rows),
          '1+2 market states': sum(x['p1'] and x['p2'] for x in rows), '1+2+3 better than luck': sum(x['p1'] and x['p2'] and x['p3'] for x in rows),
          '1+2+3+4 sense': len(cand), '5 distinct': len(kept),
          'step 3 alone (of >=50)': sum(x['p3'] for x in rows), 'best p (step 3)': min(pv.values()), 'lowest q': min(qv.values())}
print(json.dumps(funnel, ensure_ascii=False))
res = {'base_exp': round(base_exp, 2), 'states': STATES, 'funnel': funnel, 'rows': []}
for x in sorted(rows, key=lambda x: -(x['r']['m'].get('exp%') or -99)):
    if not x['p1']: continue
    r = x['r']
    res['rows'].append({'id': r['id'], 'family': r['family'], 'kind': r['kind'], 'desc': r['desc'], 'n': r['n'], 'm': r['m'], 'robust': r['robust'], 'conc': r['conc'],
                        'p2': x['p2'], 'states': {str(k): v for k, v in x['states'].items()}, 'p': x['p'], 'q': x['q'], 'p3': x['p3'], 'p4': x['p4'], 'why4': x['why4'],
                        'p5': x.get('p5'), 'clash': x.get('clash')})
json.dump(res, open(f'{out}/filter.json', 'w'), ensure_ascii=False)
for x in kept[:30]:
    r = x['r']; print(f"K{r['family']} n{r['n']} exp {r['m']['exp%']} win {r['m']['win%']} q {x['q']:.3f} | {r['desc'][:120]}")
