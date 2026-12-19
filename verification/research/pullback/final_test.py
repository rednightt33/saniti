"""The final test of the H1a drill-down, run once on the locked final period (signals/pullback/LOCK.json version_4; the user
2026-12-18: "Kok ada pilihan H1A yang dibawa maju? Semuanya dibawa maju untuk kita cek", then "Go uji akhir H1a", the scope
"2. Aturan kombinasi ... DARI aturan 1-20 / 3. Peta nilai setiap indikator di setiap timeframe --> semua yang ada di HTML"
and "Ikutkan model dan H1a+"). Three steps, in this order:
  freeze  every definition of the drill page fixed from the training data, written to a lock file that is committed before
          the final period is read: H1a and H1a+, rules 1-20 (feature, operator, threshold), every value-map row (its
          quintile edges or its levels), the score model (its file's SHA-256, its columns, the third cuts), the price-level
          decisions of the feature scaling and the comparator's tercile cuts;
  check   the final pipeline rebuilt on training signals of a few stocks (prices read in full, as the final run reads them,
          the label read on the training data only) against the training features and labels: the pipeline must give the
          same numbers before it is trusted on the final period;
  run     the final period once: the 1-hour B/O/A signals from 2025-07-01 to the end of the data, the version 3 label to the
          end of the data (unresolved set aside), the condition-matched comparator, the features with the frozen scaling,
          then every locked item measured and labelled as on the page (bertahan: >= 20 signals, expectancy > 0, alpha
          expectancy > 0; tidak terbaca: < 20; tidak bertahan: the rest), and the chance comparisons.
  python3 -I final_test.py freeze DRILL_JSON MODEL_JSON IND_DIR SIGNALS_CSV OUT_LOCK
  python3 -I final_test.py check  LOCK IND_DIR MARKET_DIR FP_DIR SIGNALS_V3_CSV OUT_DIR N_STOCKS
  python3 -I final_test.py run    LOCK DRILL_JSON MODEL_JSON IND_DIR MARKET_DIR OUT_DIR"""
import glob, hashlib, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
import boa
import fingerprint
from label_v3 import first_close, K, COST, COLS as LCOLS
from drill import aexp, alpha, bin_with, apply
from metrics import metrics, months_between, robustness

START = boa.FINAL_START
TF = '1h'
boa.WINDOW[TF] = 1             # a final signal needs only the bar after it (the entry); the label reads to the end of the data
RULES = 20                     # the rules the page shows (the user: "DARI aturan 1-20")
MIN_READ = 20                  # the page's labels: below this many final signals an item is not readable
CMP_SEED = 20261218            # the final comparator's draws (training: boa.SEED + 3)
H1A = [('cls', 'ne', 'A only'), ('higher_1D:alpha_stochastic.in_os', 'eq', 1.0)]
H1A_PLUS = H1A + [('higher_4h:v2_structure', 'eq', 0.0)]


def sha(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()


def mask(F, defs):
    m = np.ones(len(F), bool)
    for c, op, th in defs:
        if c not in F.columns: m &= False; continue
        if op == 'ne': m &= (F[c].astype(str) != th).to_numpy()
        else: m &= apply(F, c, (op, th))
    return m


# ---------------------------------------------------------------- freeze
def freeze(drill_json, model_json, ind, signals, out):
    d = json.load(open(drill_json))
    sig = pd.read_csv(signals, low_memory=False)
    feat_sig = sig[(sig['not_entered'] == 0) & sig['c_works'].notna()]
    fingerprint.decide_price_levels(ind, sorted(feat_sig['ticker'].unique()))      # as fingerprint.build decided them
    # the comparator's depth and volatility terciles, as label_v3.py cut them (the stocks with a 1h signal, training data)
    frames = []
    for tk in sorted(sig.loc[sig.tf == TF, 'ticker'].unique()):
        f = pd.read_csv(f'{ind}/{tk}_{TF}.csv.gz', usecols=LCOLS, low_memory=False)
        frames.append(f[f['key'] < START])
    allv = pd.concat(frames)
    cuts = {c: [float(x) for x in np.nanpercentile(allv[c], [100 / 3, 200 / 3])] for c in ('alpha_sma_band.distance_pct', 'natr.natr')}
    end = max(pd.read_csv(p, usecols=['key'])['key'].max() for p in glob.glob(f'{ind}/*_{TF}.csv.gz'))
    lock = {
        'what': 'Final test of the H1a drill-down: every item of the page, frozen from the training data before the final period is read',
        'locked_on': '2026-12-18',
        'user_decision': ['"Kok ada pilihan H1A yang dibawa maju? Semuanya dibawa maju untuk kita cek." (2026-12-18)',
                          '"Go uji akhir H1a" (2026-12-18)',
                          '"2. Aturan kombinasi (kedalaman ditentukan data) DARI aturan 1-20 / 3. Peta nilai setiap indikator di setiap timeframe --> semua yang ada di HTML" (2026-12-18)',
                          '"Ikutkan model dan H1a+" (2026-12-18)'],
        'period': {'start': START, 'end_of_data': end, 'timeframe': TF},
        'labels': {'bertahan': f'>= {MIN_READ} resolved final signals, expectancy after cost > 0 and alpha expectancy > 0',
                   'tidak_terbaca': f'fewer than {MIN_READ} resolved final signals', 'tidak_bertahan': 'the rest',
                   'kuat': 'also the lower end of the 95% interval of the expectancy above 0 (setups only)'},
        'label_rule': 'LOCK.json version_3 (first close at 2R before a close below the Candle 1 low; read to the end of the data; unresolved set aside)',
        'comparator': {'rule': 'label_v3.py: same stock, timeframe and calendar year, Alpha Bullish Price Structure, Alpha Stochastic oversold, depth and NATR terciles (frozen), 20 bars, risk at the signal distance in ATR',
                       'tercile_cuts_1h': cuts, 'seed': CMP_SEED},
        'setups': {'H1a': H1A, 'H1a+': H1A_PLUS},
        'rules': [{'rule': i, 'conditions': r['conditions'], 'defs': r['defs']} for i, r in enumerate(d['rules'][:RULES], 1)],
        'value_map': [{'f': m['f'], 'def': m['def'], 'bins': [b['bin'] for b in m['bins']]} for m in d['map']],
        'model': {'file_sha256': sha(model_json), 'features': len(d['model']['frozen']['features']),
                  'text_columns_coded': d['model']['frozen']['categories'], 'third_cuts': d['model']['frozen']['cuts']},
        'price_level': {f'{tf}|{c}': b for (tf, c), b in sorted(fingerprint.PRICE_LEVEL.items())},
        'drill_json_sha256': sha(drill_json),
        'chance': {'value_map': 'per row of the map, the group with the highest training alpha expectancy against the lowest (both >= 10 final signals): the share whose order holds, against 50% by chance; per cell (>= 10 final signals): the share on the same side of the setup as in training, against 50%',
                   'rules': 'the share of readable rules above H1a itself in the final period',
                   'model': 'the area under the curve on the final population against 0.5, and the order of the thirds'},
    }
    json.dump(lock, open(out, 'w'), ensure_ascii=False, indent=1)
    print('locked:', len(lock['rules']), 'rules,', len(lock['value_map']), 'map rows,', sum(len(m['bins']) for m in lock['value_map']), 'cells; end of data', end)


# ---------------------------------------------------------------- the pipeline
def signals_of(ind, tickers, keep, label_end=None, tf=TF):
    """the 1h B/O/A signals of the full price files (boa.setups; the only bar needed after t is t + 1, the entry), each with the
    version 3 label read until label_end (None: the end of the data) and the condition-matched comparator"""
    rows = []
    for tk in tickers:
        p = f'{ind}/{tk}_{tf}.csv.gz'
        if not os.path.exists(p): continue
        d = pd.read_csv(p, usecols=lambda c: c in set(boa.COLS) | set(LCOLS), low_memory=False)
        if len(d) <= boa.N_PA + 3: continue
        sigs, setup_bars = boa.setups(d, tf)
        for s in sigs: s['key'] = d['key'].iat[s['t']]
        rows += [{'ticker': tk, **s, '_frame': d, '_bars': setup_bars} for s in sigs if keep(s['key'])]
    return rows


def label_and_compare(rows, cuts, label_end, rng, tf=TF):
    out = []
    frames = {}
    for r in rows:
        tk, d = r['ticker'], r['_frame']
        if tk not in frames:
            n = len(d)
            st = d['alpha_price_structure.structure'].to_numpy(float); os_ = d['alpha_stochastic.in_os'].to_numpy(float)
            atr = d['atr.atr'].to_numpy(float)
            ok = np.zeros(n, bool); ok[boa.N_PA:n - 1] = True
            ok &= ~np.isnan(st) & ~np.isnan(os_) & np.isfinite(atr) & (atr > 0)
            ok[list(r['_bars'])] = False
            frames[tk] = dict(O=d['open'].to_numpy(float), C=d['close'].to_numpy(float), atr=atr, st=st, os=os_, ok=ok,
                              year=d['key'].str[:4].to_numpy(),
                              dep=np.digitize(d['alpha_sma_band.distance_pct'].to_numpy(float), cuts['alpha_sma_band.distance_pct']),
                              vol=np.digitize(d['natr.natr'].to_numpy(float), cuts['natr.natr']),
                              lim=len(d) if label_end is None else int(np.searchsorted(d['key'].to_numpy(), label_end)))
        f = frames[tk]; t = r['t']; entry, cut = r['entry'], r['cut']
        rec = {k: v for k, v in r.items() if not k.startswith('_')}
        rec.update(tf=tf, not_entered=int(entry <= cut), works=np.nan, c_works=np.nan, label=None, ret=np.nan, c_ret=np.nan)
        if rec['not_entered'] or t + 1 >= f['lim']:
            out.append({**rec, 'w3': np.nan, 'w3_bars': np.nan, 'c3_works': np.nan, 'c3_resolved': 0, 'ret3': np.nan, 'c3_ret': np.nan, 'c3_bars': np.nan}); continue
        C = f['C'][:f['lim']]
        w, bars = first_close(C, t + 1, entry + 2 * (entry - cut), cut)
        c3 = c3r = c3b = np.nan; nres = 0
        r_atr = (entry - cut) / f['atr'][t] if np.isfinite(f['atr'][t]) and f['atr'][t] > 0 else np.nan
        if np.isfinite(r_atr) and not np.isnan(f['st'][t]) and not np.isnan(f['os'][t]):
            base = f['ok'] & (f['year'] == f['year'][t]) & (f['st'] == f['st'][t]) & (f['os'] == f['os'][t])
            base[f['lim'] - 1:] = False
            for m in (base & (f['dep'] == f['dep'][t]) & (f['vol'] == f['vol'][t]), base & (f['dep'] == f['dep'][t]), base):
                pool = np.flatnonzero(m)
                if len(pool) >= 5: break
            if len(pool):
                outs, rets, hb = [], [], []
                for i in rng.choice(pool, size=K, replace=len(pool) < K):
                    e = f['O'][i + 1]; risk = e - r_atr * f['atr'][i]
                    wi, bi = first_close(C, i + 1, e + 2 * (e - risk), risk)
                    if wi is not None: outs.append(wi); rets.append(C[i + bi] / e - 1 - COST); hb.append(bi)
                nres = len(outs)
                if outs: c3, c3r, c3b = float(np.mean(outs)), float(np.mean(rets)), float(np.mean(hb))
        ret = np.nan if w is None else float(C[t + bars] / entry - 1 - COST)
        out.append({**rec, 'w3': np.nan if w is None else float(w), 'w3_bars': np.nan if bars is None else float(bars),
                    'c3_works': c3, 'c3_resolved': nres, 'ret3': ret, 'c3_ret': c3r, 'c3_bars': c3b})
    return pd.DataFrame(out)


def features_of(ind, market, sig, lock):
    """fingerprint.build on the full price files with the frozen price-level decisions"""
    frozen = {tuple(k.split('|', 1)): v for k, v in lock['price_level'].items()}
    fingerprint.load = lambda path: pd.read_csv(path, low_memory=False)
    fingerprint.DECIDE_BEFORE = START
    fingerprint.decide_price_levels = lambda ind_, tk_: (fingerprint.PRICE_LEVEL.clear(), fingerprint.PRICE_LEVEL.update(frozen))
    F = fingerprint.build(ind, market, sig)
    lab = sig.set_index(['ticker', 'key'])
    idx = list(zip(F['_ticker'], F['_key']))
    for c in ('w3', 'w3_bars', 'c3_works', 'c3_resolved', 'ret3', 'c3_ret', 'c3_bars'):
        F['_' + c] = lab[c].reindex(idx).to_numpy()
    F = F[F['_w3'].notna()].copy()
    F['_works'] = F.pop('_w3'); F['_c2_works'] = F['_c3_works']; F['_c_works'] = F.pop('_c3_works')
    return F


# ---------------------------------------------------------------- check
def check(lock_path, ind, market, fp, signals_v3, out, n_stocks):
    lock = json.load(open(lock_path))
    T = pd.read_csv(f'{fp}/features_{TF}.csv.gz', low_memory=False)
    tickers = sorted(T['_ticker'].unique())[::max(1, len(T['_ticker'].unique()) // int(n_stocks))][:int(n_stocks)]
    keys = set(zip(T['_ticker'], T['_key']))
    rows = signals_of(ind, tickers, keep=lambda k: k < START)
    rows = [r for r in rows if (r['ticker'], r['key']) in keys]
    sig = label_and_compare(rows, lock['comparator']['tercile_cuts_1h'], START, np.random.default_rng(1))
    sig = sig[sig.not_entered == 0]
    F = features_of(ind, market, sig, lock)
    T = T.set_index(['_ticker', '_key']); F = F.set_index(['_ticker', '_key'])
    common = T.index.intersection(F.index)
    want = sorted({m['f'] for m in lock['value_map']} | {c for r in lock['rules'] for c, _, _ in r['defs']} | {c for c, _, _ in H1A_PLUS})
    bad = {}
    for c in want:
        if c not in T.columns: continue
        if c not in F.columns: bad[c] = 'missing'; continue
        a = pd.to_numeric(T.loc[common, c], errors='coerce').to_numpy(float); b = pd.to_numeric(F.loc[common, c], errors='coerce').to_numpy(float)
        diff = (np.isnan(a) != np.isnan(b)) | (~np.isnan(a) & ~np.isnan(b) & (np.abs(a - b) > 1e-6 * (1 + np.abs(a))))
        if diff.any(): bad[c] = f'{int(diff.sum())}/{len(a)}'
    V = pd.read_csv(signals_v3, low_memory=False)
    V = V[V.tf == TF].set_index(['ticker', 'key'])
    li = [i for i in common if i in V.index]
    w_same = (V.loc[li, 'w3'].to_numpy() == F.loc[li, '_works'].to_numpy()).mean()
    rep = {'stocks': tickers, 'signals_compared': len(common), 'training_rows_of_these_stocks': int(T.index.get_level_values(0).isin(tickers).sum()),
           'columns_compared': len(want), 'columns_different': bad, 'label_same_share': round(float(w_same), 4),
           'comparator_mean_training': round(float(V.loc[li, 'c3_works'].mean()), 4), 'comparator_mean_rebuilt': round(float(F.loc[li, '_c2_works'].mean()), 4)}
    json.dump(rep, open(f'{out}/check.json', 'w'), indent=1)
    print(json.dumps({k: v for k, v in rep.items() if k != 'columns_different'}), '\ncolumns different:', len(bad), list(bad.items())[:30])


# ---------------------------------------------------------------- run
def m_and_label(F, months, rule_base=None):
    m = metrics(F, TF, months)
    n = m.get('n', 0)
    lab = 'tidak terbaca' if n < MIN_READ else ('bertahan' if (m.get('exp%') or 0) > 0 and (m.get('alpha_exp%') or 0) > 0 else 'tidak bertahan')
    return m, lab


def score(P, model_json, lock):
    import xgboost as xgb
    fr = lock['model']
    feats = json.load(open(lock['_drill']))['model']['frozen']['features']
    X = pd.DataFrame({c: (P[c] if c in P.columns else np.nan) for c in feats})
    for c in X.columns:
        if c in fr['text_columns_coded']: X[c] = pd.Categorical(X[c].astype(str), categories=fr['text_columns_coded'][c]).codes.astype(float); X.loc[X[c] < 0, c] = np.nan
    X = X.apply(pd.to_numeric, errors='coerce').astype(float)
    X.columns = [f'f{i}' for i in range(len(feats))]
    b = xgb.Booster(); b.load_model(model_json)
    return b.predict(xgb.DMatrix(X))


def run(lock_path, drill_json, model_json, ind, market, out):
    lock = json.load(open(lock_path)); lock['_drill'] = drill_json
    assert hashlib.sha256(open(drill_json, 'rb').read()).hexdigest() == lock['drill_json_sha256'], 'the drill file is not the one locked'
    assert hashlib.sha256(open(model_json, 'rb').read()).hexdigest() == lock['model']['file_sha256'], 'the model is not the one locked'
    end = lock['period']['end_of_data']
    tickers = sorted(os.path.basename(p)[:-len(f'_{TF}.csv.gz')] for p in glob.glob(f'{ind}/*_{TF}.csv.gz'))
    rows = signals_of(ind, tickers, keep=lambda k: k >= START)
    sig = label_and_compare(rows, lock['comparator']['tercile_cuts_1h'], None, np.random.default_rng(CMP_SEED))
    counts = {'signals': len(sig), 'entered': int((sig.not_entered == 0).sum()), 'resolved': int(sig.w3.notna().sum()),
              'unresolved': int(((sig.not_entered == 0) & sig.w3.isna()).sum()), 'with_comparator': int(sig.c3_works.notna().sum())}
    sig = sig[sig.not_entered == 0]
    F = features_of(ind, market, sig, lock)
    F.to_csv(f'{out}/features_final_{TF}.csv.gz', index=False)
    P = F[F['_c2_works'].notna()].reset_index(drop=True)
    months = months_between(START, end[:10])
    S = P[mask(P, H1A)]; Sp = P[mask(P, H1A_PLUS)]
    rng = np.random.default_rng(20261218)
    res = {'counts': counts, 'months': round(months, 2), 'population': len(P)}
    res['setups'] = {}
    for sid, X in (('H1a', S), ('H1a+', Sp)):
        m, lab = m_and_label(X, months)
        day_after = (pd.Timestamp(end[:10]) + pd.Timedelta(days=1)).strftime('%Y-%m-%d')     # every bar of the last day read
        rb = robustness(X, TF, ind, market, rng, start=START, end=day_after) if len(X) > 5 else {}
        if lab == 'bertahan' and rb.get('exp_ci%') and rb['exp_ci%'][0] > 0: lab = 'bertahan (kuat)'
        res['setups'][sid] = {'m': m, 'robust': rb, 'label': lab, 'works': round(100 * X['_works'].mean(), 1) if len(X) else None,
                              'cmp': round(100 * X['_c2_works'].mean(), 1) if len(X) else None}
    base_exp = res['setups']['H1a']['m'].get('exp%')
    res['rules'] = []
    for r in lock['rules']:
        X = S[mask(S, r['defs'])]
        m, lab = m_and_label(X, months)
        res['rules'].append({'rule': r['rule'], 'n': len(X), 'label': lab, 'm': m,
                             'works': round(100 * X['_works'].mean(), 1) if len(X) else None,
                             'alpha': round(alpha(X['_works'], X['_c2_works']), 1) if len(X) else None,
                             'above_H1a': None if lab == 'tidak terbaca' or base_exp is None else bool((m.get('exp%') or -1e9) > base_exp)})
    p = score(P, model_json, lock)
    from sklearn.metrics import roc_auc_score
    mod = {'auc_final_population': round(float(roc_auc_score(P['_works'], p)), 3) if P['_works'].nunique() == 2 else None}
    for lab, Fr, cut in (('populasi', P, lock['model']['third_cuts']['populasi']), ('setup', S, lock['model']['third_cuts']['setup'])):
        sc = p[Fr.index.to_numpy()]
        g = np.digitize(sc, cut)
        mod[lab] = [{'third': ['skor rendah', 'skor tengah', 'skor tinggi'][k], 'n': int((g == k).sum()),
                     'works': round(100 * Fr['_works'][g == k].mean(), 1) if (g == k).any() else None,
                     'cmp': round(100 * Fr['_c2_works'][g == k].mean(), 1) if (g == k).any() else None,
                     'alpha': round(alpha(Fr['_works'][g == k], Fr['_c2_works'][g == k]), 1) if (g == k).any() else None,
                     'm': metrics(Fr[g == k], TF, months)} for k in range(3)]
    res['model'] = mod
    drill = json.load(open(drill_json))
    tr_base = drill['summary']['m_all']['alpha_exp%']; fin_base = res['setups']['H1a']['m'].get('alpha_exp%')
    res['map'], cell_agree, row_order = [], [], []
    for m0, lk in zip(drill['map'], lock['value_map']):
        assert m0['f'] == lk['f']
        c = lk['f']
        if c not in S.columns: res['map'].append({'f': c, 'bins': []}); continue
        if lk['def']['kind'] == 'edges': g = bin_with(S[c], lk['def']['edges'])
        elif lk['def']['kind'] == 'word': g = S[c].where(S[c].notna(), None).astype(object)
        else: g = pd.to_numeric(S[c], errors='coerce').map(lambda z: None if pd.isna(z) else f'{z:g}')
        bins = []
        for b in m0['bins']:
            mm = (g == b['bin']).to_numpy(); X = S[mm]
            fb = {'bin': b['bin'], 'n': int(mm.sum()), 'works': round(100 * X['_works'].mean(), 1) if len(X) else None,
                  'alpha': round(alpha(X['_works'], X['_c2_works']), 1) if len(X) else None,
                  'exp': round(100 * X['_ret3'].mean(), 2) if len(X) else None, 'aexp': aexp(X)}
            bins.append(fb)
            if fb['n'] >= 10 and fb['aexp'] is not None and b['aexp'] is not None and fin_base is not None and b['aexp'] != tr_base:
                cell_agree.append(np.sign(b['aexp'] - tr_base) == np.sign(fb['aexp'] - fin_base))
        res['map'].append({'f': c, 'bins': bins})
        tr = [(b['aexp'], i) for i, b in enumerate(m0['bins']) if b['aexp'] is not None]
        if len(tr) >= 2:
            hi_i, lo_i = max(tr)[1], min(tr)[1]
            a, z = bins[hi_i], bins[lo_i]
            if a['n'] >= 10 and z['n'] >= 10 and a['aexp'] is not None and z['aexp'] is not None and a['aexp'] != z['aexp']:
                row_order.append(a['aexp'] > z['aexp'])
    def binom(k, n):     # two-sided p of k of n against one half
        if n == 0: return None
        x = sum(math.comb(n, i) for i in range(n + 1) if abs(i - n / 2) >= abs(k - n / 2)) / 2 ** n
        return round(min(1.0, x), 4)
    readable = [r for r in res['rules'] if r['label'] != 'tidak terbaca']
    res['chance'] = {'map_rows_order_held': [int(sum(row_order)), len(row_order), binom(int(sum(row_order)), len(row_order))],
                     'map_cells_same_side': [int(sum(cell_agree)), len(cell_agree)],
                     'rules_labels': {l: sum(r['label'] == l for r in res['rules']) for l in ('bertahan', 'tidak bertahan', 'tidak terbaca')},
                     'rules_above_H1a': [sum(bool(r['above_H1a']) for r in readable), len(readable)]}
    json.dump(res, open(f'{out}/final_H1a.json', 'w'), ensure_ascii=False)
    print(json.dumps({'counts': counts, 'population': len(P), 'H1a': res['setups']['H1a']['label'], 'H1a+': res['setups']['H1a+']['label'],
                      'chance': res['chance'], 'auc': mod['auc_final_population']}, ensure_ascii=False))


if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    {'freeze': freeze, 'check': check, 'run': run}[cmd](*a)
