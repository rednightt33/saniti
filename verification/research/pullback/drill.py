"""Drill-down of one candidate setup (the user 2026-12-18: "Untuk semua setup yang saya remark ini, kita akan lakukan drill
down ... konstelasi setiap indikator, setiap value of that indikator, profilnya seperti apa across time frame ... finger print
spt apa yang tendensinya berhasil/ alpha?"; "oke jalankan keduanya. mulai dari 1 setup dulu agar saya bs cek arah trejactory
before u do it on massive scale"). Training data only, label LOCK.json version 3, alpha = works minus the condition-matched
comparator. The training data is split once more: DISCOVERY (the earlier part) finds, CHECK (the last part) confirms.
A. Value map: every feature of the setup's signals in five value groups (quintiles of the setup's values; a level for a
   code), per group the signals, works, comparator and alpha, over all training and in the check part; one indicator output
   side by side on every timeframe.
B. Rules whose depth the data decides: a beam search on the discovery part adds one condition at a time (a feature at or
   below its 20th / 40th percentile or at or above its 60th / 80th, or a level) while the rule keeps at least MIN_DISC
   signals and the added condition raises alpha by at least STEP points; a feature that moves with one already in the rule
   (|Spearman| > 0.8) is not added. Each rule is then read on the check part.
C. A score model over every feature at once: gradient-boosted trees (XGBoost) trained on the discovery part of ALL signals
   of the timeframe (the setup's included), read on the check part of the population and of the setup (works and alpha per
   score third), with each feature's contribution (the trees' own SHAP values) on the setup's signals.
Writes drill_<setup>.json (the page's data) and prints the summary.
D. Robustness (metrics.robustness): the 95% interval of the expectancy, the effective sample size, trade overlap and capital,
   for the setup (all, discovery, check), for every rule (discovery, check) and every model third (check).
Word columns (the B/O/A order, the flow paths) are read as levels; an index's columns (fingerprint.MARKET_IND, mkt_<NAME>_)
are grouped apart from the stock's.
  python3 -I drill.py FP_DIR SETUP_ID OUT_DIR IND_DIR MARKET_DIR"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from candidates import all_setups, mask_of
from names import name
from metrics import metrics, months_between, robustness, TRAIN, TRAIN_END, SPLIT


def aexp(F):
    """alpha in expectancy: the mean trade result minus the comparator's, in % (LOCK.json version 3, after costs)"""
    return None if len(F) == 0 or F['_ret3'].isna().all() else round(100 * (F['_ret3'].mean() - F['_c3_ret'].mean()), 2)

MIN_DISC, STEP, BEAM, MAX_DEPTH = 50, 2.0, 20, 6
PREFIX = re.compile(r'^(?:(lower|higher)_|mkt_([A-Za-z0-9]+)_)?(1D|4h|1h|1W|D):')


def alpha(w, c):
    return 100 * (np.nanmean(w) - np.nanmean(c)) if len(w) else np.nan


def is_text(x):
    """a column of words (pandas 3 gives them the str type, older pandas object): read as levels, not as numbers (the user
    2026-12-18, "ya": the B/O/A order and the flow paths FL34/FL56 were read as empty before)"""
    return not pd.api.types.is_numeric_dtype(x) and not pd.api.types.is_bool_dtype(x)


def bins_of(x):
    """five value groups: quintile edges of the values (a code: its levels; a word column: its words)"""
    if is_text(x):
        g = x.where(x.notna(), None).astype(object)
        return (g, None) if g.notna().sum() >= 30 else (None, None)
    v = pd.to_numeric(x, errors='coerce')
    if v.notna().sum() < 30: return None, None
    if v.dropna().nunique() <= 6:
        return v.map(lambda z: None if pd.isna(z) else f'{z:g}'), None
    edges = np.unique(np.nanquantile(v, [0.2, 0.4, 0.6, 0.8]))
    return bin_with(v, edges), bin_names(edges)


def bin_names(edges):
    return [f'≤ {edges[0]:.3g}'] + [f'{edges[i - 1]:.3g} – {edges[i]:.3g}' for i in range(1, len(edges))] + [f'> {edges[-1]:.3g}']


def bin_with(v, edges):
    """the value groups of frozen quintile edges (np.digitize: a value equal to an edge goes to the group above it)"""
    v = pd.to_numeric(v, errors='coerce'); edges = np.asarray(edges, float); names_ = bin_names(edges)
    lab = np.digitize(v, edges)
    return pd.Series(np.where(v.isna(), None, [names_[k] for k in lab]), index=v.index)


def value_map(S, disc):
    out = []
    for c in S.columns:
        if c.startswith('_') or c.startswith('gate:'): continue
        g, order = bins_of(S[c])
        if g is None: continue
        rows = []
        for lev in (order or sorted(g.dropna().unique(), key=lambda z: (float(z), '') if re.match(r'^-?[\d.]+$', str(z)) else (0.0, str(z)))):
            m = (g == lev).to_numpy()
            if m.sum() < 10: continue
            mc = m & ~disc
            rows.append({'bin': lev, 'n': int(m.sum()), 'works': round(100 * S['_works'][m].mean(), 1), 'cmp': round(100 * S['_c2_works'][m].mean(), 1),
                         'alpha': round(alpha(S['_works'][m], S['_c2_works'][m]), 1),
                         'exp': round(100 * S['_ret3'][m].mean(), 2), 'aexp': aexp(S[m]),
                         'n_check': int(mc.sum()), 'alpha_check': None if mc.sum() < 8 else round(alpha(S['_works'][mc], S['_c2_works'][mc]), 1),
                         'aexp_check': None if mc.sum() < 8 else aexp(S[mc])})
        if len(rows) < 2: continue
        al = [r['alpha'] for r in rows]
        tf = PREFIX.match(c)
        base = PREFIX.sub('', c)
        if tf and tf.group(2): base = f'{tf.group(2)}:{base}'      # an index's indicator is grouped apart from the stock's
        # the frozen definition of the groups, read again unchanged in the final test (final_test.py)
        dfn = ({'kind': 'word'} if is_text(S[c]) else {'kind': 'level'}) if order is None else {'kind': 'edges', 'edges': [float(e) for e in np.unique(np.nanquantile(pd.to_numeric(S[c], errors='coerce'), [0.2, 0.4, 0.6, 0.8]))]}
        out.append({'f': c, 'group': base, 'tf': (tf.group(3) if tf else 'setup'), 'name': name(c), 'spread': round(max(al) - min(al), 1), 'bins': rows, 'def': dfn})
    return out


def conditions(D):
    """the candidate conditions on the discovery part: (label, feature, mask over D, mask function for any frame)"""
    conds = []
    for c in D.columns:
        if c.startswith('_') or c.startswith('gate:'): continue
        if is_text(D[c]):
            for lev in D[c].dropna().unique():
                m = (D[c] == lev).fillna(False).to_numpy(bool)
                if 20 <= m.sum() < len(D): conds.append((f'{name(c)} = {lev}', c, m, ('is', str(lev))))
            continue
        v = pd.to_numeric(D[c], errors='coerce')
        if v.notna().sum() < 30: continue
        if v.dropna().nunique() <= 6:
            for lev in v.dropna().unique():
                m = (v == lev).to_numpy()
                if m.sum() >= 20: conds.append((f'{name(c)} = {lev:g}', c, m, ('eq', float(lev))))
            continue
        q = np.nanquantile(v, [0.2, 0.4, 0.6, 0.8])
        for op, th, p in (('le', q[0], 20), ('le', q[1], 40), ('ge', q[2], 60), ('ge', q[3], 80)):
            m = ((v <= th) if op == 'le' else (v >= th)).to_numpy()
            conds.append((f"{name(c)} {'≤' if op == 'le' else '≥'} {th:.3g} (persentil {p})", c, m, (op, float(th))))
    return conds


def apply(F, c, rule):
    op, th = rule
    if op == 'is': return (F[c].astype(str) == th).to_numpy() & F[c].notna().to_numpy()
    v = pd.to_numeric(F[c], errors='coerce')
    return ((v == th) if op == 'eq' else (v <= th) if op == 'le' else (v >= th)).to_numpy()


def beam(D, C):
    w, cm = D['_works'].to_numpy(float), D['_c2_works'].to_numpy(float)
    conds = conditions(D)
    M = np.array([m for _, _, m, _ in conds])
    ranks = {c: pd.to_numeric(D[c], errors='coerce').rank().to_numpy() for _, c, _, _ in conds}
    base = alpha(w, cm)
    frontier = [((), np.ones(len(D), bool), base)]
    found, tried = [], 0
    for depth in range(MAX_DEPTH):
        nxt = []
        for rule, mask, a0 in frontier:
            sub = M & mask
            n = sub.sum(1)
            ok = n >= MIN_DISC
            tried += int(ok.sum())
            a = np.where(ok, 100 * ((sub * w).sum(1) / np.maximum(n, 1) - (sub * cm).sum(1) / np.maximum(n, 1)), -np.inf)
            for k in np.argsort(-a)[:BEAM * 4]:
                if a[k] < a0 + STEP: break
                c = conds[k][1]
                if any(c == conds[j][1] or abs(pd.Series(ranks[c]).corr(pd.Series(ranks[conds[j][1]]))) > 0.8 for j in rule): continue
                nxt.append((rule + (k,), sub[k], float(a[k])))
        if not nxt: break
        nxt.sort(key=lambda r: -r[2])
        seen, frontier = set(), []
        for r in nxt:
            key = tuple(sorted(r[0]))
            if key in seen: continue
            seen.add(key); frontier.append(r)
            if len(frontier) == BEAM: break
        found += frontier
    return conds, found, tried, base


TF_OF = ['1h']


def model(P, S, disc_p, disc_s, save=None, rob=None):
    import xgboost as xgb
    X = P[[c for c in P.columns if not c.startswith('_') and not c.startswith('gate:')]].copy()
    cats = {}
    for c in X.columns:
        if is_text(X[c]):
            cats[c] = [str(z) for z in X[c].astype('category').cat.categories]
            X[c] = X[c].astype('category').cat.codes.astype(float).replace(-1, np.nan)
    X = X.apply(pd.to_numeric, errors='coerce').astype(float)
    orig = list(X.columns); X.columns = [f'f{i}' for i in range(len(orig))]   # XGBoost refuses '[' in a name (FL56[...])
    y = P['_works'].to_numpy()
    clf = xgb.XGBClassifier(n_estimators=300, max_depth=3, learning_rate=0.05, subsample=0.8, colsample_bytree=0.3,
                            min_child_weight=20, eval_metric='logloss', random_state=7)
    clf.fit(X[disc_p], y[disc_p])
    p = clf.predict_proba(X)[:, 1]
    from sklearn.metrics import roc_auc_score
    auc = roc_auc_score(y[~disc_p], p[~disc_p])
    res = {'auc_check_population': round(float(auc), 3)}
    frozen = {'features': orig, 'categories': cats, 'cuts': {}}
    for lab, Fr, msk in (('populasi', P, ~disc_p), ('setup', S, ~disc_s)):
        ps = p[Fr.index.map(P.index.get_loc)] if lab == 'setup' else p
        sub = Fr[msk]; sc = ps[msk]
        cuts = np.quantile(sc, [1 / 3, 2 / 3]); g = np.digitize(sc, cuts)
        frozen['cuts'][lab] = [float(z) for z in cuts]
        res[lab] = [{'third': ['skor rendah', 'skor tengah', 'skor tinggi'][k], 'n': int((g == k).sum()),
                     'works': round(100 * sub['_works'][g == k].mean(), 1), 'cmp': round(100 * sub['_c2_works'][g == k].mean(), 1),
                     'alpha': round(alpha(sub['_works'][g == k], sub['_c2_works'][g == k]), 1),
                     'm': metrics(sub[g == k], TF_OF[0]), 'robust': rob(sub[g == k], 'check', 100 + 10 * (lab == 'setup') + k) if rob else None} for k in range(3)]
    booster = clf.get_booster()
    if save:      # the model frozen for the final test: its trees, its columns, the codes of its text columns, the third cuts
        booster.save_model(save)
        res['frozen'] = frozen
    Xs = X.loc[S.index]
    contrib = booster.predict(xgb.DMatrix(Xs), pred_contribs=True)[:, :-1]
    imp = np.abs(contrib).mean(0)
    top = np.argsort(-imp)[:25]
    res['shap'] = []
    for k in top:
        col = orig[k]
        v = Xs[X.columns[k]].to_numpy(); cc = contrib[:, k]
        ok = ~np.isnan(v)
        direction = float(pd.Series(v[ok]).corr(pd.Series(cc[ok]), method='spearman')) if ok.sum() > 10 else np.nan
        res['shap'].append({'feature': col, 'name': name(col), 'mean_abs': round(float(imp[k]), 4),
                            'direction': None if np.isnan(direction) else round(direction, 2)})
    return res


if __name__ == '__main__':
    fp, sid, out, ind, market = sys.argv[1:6]
    cid, tf, sname, conds_ = next(c for c in all_setups() if c[0] == sid)
    # the merged process (the user 2026-12-19: drill and dictionary in one, "drillnya mesti diulang"): FP_DIR may be the population
    # pickle of all the data; DRILL_START / DRILL_SPLIT / DRILL_END set the search and check parts (defaults: the training data);
    # DROP_MKT=1 leaves the index constellation out (the version without IHSG)
    P = pd.read_pickle(fp) if fp.endswith('.pkl') else pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
    if os.environ.get('DROP_MKT'): P = P[[c for c in P.columns if not c.startswith('mkt_')]]
    P = P[P['_c2_works'].notna()].reset_index(drop=True)
    S = P[mask_of(P, conds_)]
    start, split, end = os.environ.get('DRILL_START', TRAIN[tf]), os.environ.get('DRILL_SPLIT', SPLIT[tf]), os.environ.get('DRILL_END', TRAIN_END)
    disc_s = (S['_key'].str[:10] < split).to_numpy(); disc_p = (P['_key'].str[:10] < split).to_numpy()
    D, C = S[disc_s], S[~disc_s]
    vm = value_map(S, disc_s)
    conds, found, tried, base = beam(D, C)
    # the confidence interval of the expectancy and the trade overlap of every item of the page (the user 2026-12-18: "Next
    # harus di show semua di each H1A yang di drill ... Confidence expentancy harus di show, trade overlapo metrics kasih
    # saya ringkasannya"): per part, the trading days of that part, a trade's exit read on the whole training data
    def rob(X, part, seed):
        X = X[X['_ret3'].notna()]
        if len(X) < 5: return None
        a, b = (start, split) if part == 'disc' else (split, end)
        return robustness(X, tf, ind, market, np.random.default_rng(20261218 + seed), start=a, end=b, keys_end=end)
    rules, seen_masks = [], set()
    for rule, mask, a in sorted(found, key=lambda r: -r[2]):
        # a rule selecting exactly the signals of one listed already is the same rule in other words (EMA 13 for SMA 21)
        key = mask.tobytes()
        if key in seen_masks: continue
        seen_masks.add(key)
        if len(rules) == 40: break
        mc = np.ones(len(C), bool)
        for k in rule: mc &= apply(C, conds[k][1], conds[k][3])
        rules.append({'depth': len(rule), 'conditions': [conds[k][0] for k in rule], 'n_disc': int(mask.sum()),
                      'defs': [[conds[k][1], conds[k][3][0], conds[k][3][1]] for k in rule],
                      'works_disc': round(100 * D['_works'][mask].mean(), 1), 'cmp_disc': round(100 * D['_c2_works'][mask].mean(), 1), 'alpha_disc': round(a, 1),
                      'n_check': int(mc.sum()), 'works_check': None if mc.sum() == 0 else round(100 * C['_works'][mc].mean(), 1),
                      'cmp_check': None if mc.sum() == 0 else round(100 * C['_c2_works'][mc].mean(), 1),
                      'alpha_check': None if mc.sum() < 5 else round(alpha(C['_works'][mc], C['_c2_works'][mc]), 1),
                      'm_disc': metrics(D[mask], tf, months_between(start, split)), 'm_check': metrics(C[mc], tf, months_between(split, end)),
                      'r_disc': rob(D[mask], 'disc', 1000 + 2 * len(rules)), 'r_check': rob(C[mc], 'check', 1001 + 2 * len(rules))})
    TF_OF[0] = tf
    mod = model(P, S, disc_p, disc_s, save=f'{out}/model_{cid}.json', rob=rob)
    summary = {'setup': cid, 'tf': tf, 'name': sname, 'split': split, 'n': len(S), 'n_disc': int(disc_s.sum()), 'n_check': int((~disc_s).sum()),
               'works': round(100 * S['_works'].mean(), 1), 'cmp': round(100 * S['_c2_works'].mean(), 1),
               'alpha_disc': round(alpha(D['_works'], D['_c2_works']), 1), 'alpha_check': round(alpha(C['_works'], C['_c2_works']), 1),
               'conditions_tried': tried, 'features': len(vm),
               'm_all': metrics(S, tf, months_between(start, end)), 'm_disc': metrics(D, tf, months_between(start, split)),
               'm_check': metrics(C, tf, months_between(split, end)), 'period': [start, split, end],
               'robust': robustness(S[S['_ret3'].notna()], tf, ind, market, np.random.default_rng(20261218), start=start, end=end, keys_end=end),
               'robust_disc': rob(D, 'disc', 1), 'robust_check': rob(C, 'check', 2)}
    json.dump({'summary': summary, 'rules': rules, 'model': mod, 'map': vm}, open(f'{out}/drill_{cid}.json', 'w'), ensure_ascii=False)
    print(json.dumps(summary, ensure_ascii=False))
    print('rules (top 12 by discovery alpha):')
    for r in rules[:12]:
        print(f"  d{r['depth']} n {r['n_disc']}/{r['n_check']} alpha {r['alpha_disc']:+.1f} -> check {r['alpha_check']}: " + ' & '.join(r['conditions']))
    print('model:', json.dumps({k: v for k, v in mod.items() if k != 'shap'}, ensure_ascii=False))
    print('shap top 10:', [(s['name'], s['direction']) for s in mod['shap'][:10]])
