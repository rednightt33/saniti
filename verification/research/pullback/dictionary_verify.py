"""An independent check of the strategy dictionary (the user 2026-12-19: "Kamu yakin bisa menjalankan 710 strategi tersebut? ... Saya
mau ensure aja bahwa proses yang dikerjakan sudah benar, jadi hasilnya juga benar"). For a random sample of the setup details and the
named ones, the signals are selected again without dictionary.py's code (the frozen definitions applied by hand: a value-map cell by
its quintile edges or its level, a rule by each condition), then compared with the dictionary on two things:
- the signals the drill page counted against the page the user read: each cell's signal count must equal the page's (the drills
  before the merged process counted the training signals, before 2025-07-01, or those of --fp; a drill of the merged process
  counted every signal: --all);
- every signal: the count and the expectancy against dictionary.json.
  python3 -I dictionary_verify.py DICT_DIR DRILL_JSON[,DRILL_JSON...] [FAMILY ...] [--fp TRAINING_FEATURES_DIR | --all]"""
import json, random, sys
import numpy as np
import pandas as pd

args = [a for i, a in enumerate(sys.argv) if a not in ('--fp', '--all') and (i == 0 or sys.argv[i - 1] != '--fp')]
out, drills, named = args[1], args[2].split(','), [int(x) for x in args[3:]]
S = pd.read_pickle(f'{out}/signals_full.pkl'); S = S[S['_ret3'].notna()].reset_index(drop=True)
d = json.load(open(f'{out}/dictionary.json')); f = json.load(open(f'{out}/filter.json'))
# the drill pages counted the training signals of their own run (the label read to 2025-06-30; a signal still open then, or later
# than the last full window, was not in it): the same signals here, by stock and bar
FP = sys.argv[sys.argv.index('--fp') + 1] if '--fp' in sys.argv else None
if FP:
    T = pd.read_csv(f'{FP}/features_1h.csv.gz', usecols=lambda c: c in ('_ticker', '_key', '_c2_works', 'cls', 'higher_1D:alpha_stochastic.in_os'), low_memory=False)
    T = T[T['_c2_works'].notna() & (T['cls'] != 'A only') & (pd.to_numeric(T['higher_1D:alpha_stochastic.in_os'], errors='coerce') == 1)]
    train = pd.MultiIndex.from_frame(S[['_ticker', '_key']]).isin(pd.MultiIndex.from_frame(T[['_ticker', '_key']]))
elif '--all' in sys.argv: train = np.ones(len(S), bool)      # the merged process: the page counted the whole data
else: train = (S['_key'] < '2025-07-01').to_numpy()
pages = [json.load(open(x)) for x in drills]


def by_hand(sid):
    k = int(sid.split('-')[0][5:]); page = pages[k - 1]
    if '-peta-' in sid:
        feat, kk = sid.split('-peta-', 1)[1].rsplit('-k', 1); kk = int(kk)
        row = next(m for m in page['map'] if m['f'] == feat); b = row['bins'][kk - 1]; df = row['def']
        v = S[feat]
        if df['kind'] == 'edges':
            # the page lists only groups with >= 10 signals, so a cell is found by its value range, not by its position
            x = pd.to_numeric(v, errors='coerce').to_numpy(float); e = np.array(df['edges'])
            names = [f'≤ {e[0]:.3g}'] + [f'{e[i - 1]:.3g} – {e[i]:.3g}' for i in range(1, len(e))] + [f'> {e[-1]:.3g}']
            gi = names.index(b['bin'])
            g = np.searchsorted(e, x, side='right')          # the group index: how many edges lie at or below the value
            ok = ~np.isnan(x) & (g == gi)
        elif df['kind'] == 'word': ok = (v.astype(str) == b['bin']).to_numpy() & v.notna().to_numpy()
        else:
            x = pd.to_numeric(v, errors='coerce'); ok = (x.map(lambda z: f'{z:g}' if pd.notna(z) else '') == b['bin']).to_numpy()
        return ok, b['n']
    if 'aturan' in sid:
        i = int(sid.split('aturan')[1]); rule = page['rules'][i - 1]; ok = np.ones(len(S), bool)
        for c, op, th in rule['defs']:
            if op == 'is': ok &= (S[c].astype(str) == th).to_numpy() & S[c].notna().to_numpy(); continue
            x = pd.to_numeric(S[c], errors='coerce').to_numpy(float)
            ok &= (x == th) if op == 'eq' else (x <= th) if op == 'le' else (x >= th)
        return ok, rule['n_disc'] + rule['n_check']
    return None, None


leaders = [r for r in d['details'] if r['leader'] and r['kind'] in ('peta', 'aturan')]
random.seed(20261219)
sample = random.sample(leaders, 200) + [r for r in leaders if r['family'] in named]
bad_page = bad_all = 0; rows = []
for r in sample:
    sid = r['id'] if '-peta-' in r['id'] or 'aturan' in r['id'] else r['aliases'][0]
    ok, page_n = by_hand(sid)
    n_train, n_all = int((ok & train).sum()), int(ok.sum())
    exp_all = round(100 * S.loc[ok, '_ret3'].mean(), 2)
    # the page counts the training signals that have a comparator (the drill's population): the same set here
    pg = page_n == n_train; al = n_all == r['n'] and abs(exp_all - r['m']['exp%']) < 0.01
    bad_page += not pg; bad_all += not al
    rows.append((r['family'], r['kind'], n_train, page_n, n_all, r['n'], exp_all, r['m']['exp%'], pg, al))
print(f'checked {len(sample)} setup details: page count equal {len(sample) - bad_page}/{len(sample)}; dictionary count and expectancy equal {len(sample) - bad_all}/{len(sample)}')
for x in rows:
    if x[0] in named or not (x[8] and x[9]): print('  K%d %s training %d (page %s) all %d (dictionary %d) exp %.2f (dictionary %.2f) page %s dictionary %s' % x)
