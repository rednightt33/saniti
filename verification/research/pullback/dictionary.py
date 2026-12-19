"""The strategy dictionary of a drilled setup (signals/pullback/README.md "Kamus strategi"; the user 2026-12-18: "Goalnya adalah
sebenarnya ini kayak semacam strategi dictionary dulu", "Waktu yang dipakai juga semua yang ada. Bukan dipisah2 ya. Catat.",
the choices 1A, 2A, 3A, and "Ya wes, oke, coba kita lihat dulu lah hasilnya").
Every setup detail of the setup's drill pages (each combination rule, each model third of the setup, each value-map cell: the
setup plus "this feature in this group"), with the thresholds exactly as on the pages (2A), measured on every stock and the whole
data (no split), then grouped into families of setup details that pick nearly the same signals.
  build  the setup's signals over the whole data (boa.setups; the entry the bar after; the version 3 label to the end of the data,
         an unresolved trade set aside; the condition-matched comparator), with their features as the drill read them
         (fingerprint.build on the full files, the scaling decided on each stock's training rows and the frozen price-level
         decisions; the index constellation from MARKET_IND)
  run    per setup detail: the metrics (metrics.metrics), the 95% interval of the expectancy, the trade overlap and capital
         (metrics.robustness), the spread over stocks and dates, the expectancy per year; families: a setup detail joins the first
         family leader (the setup details in order of their signal count) whose signals it shares with a Jaccard index >= JACCARD
         (the signals in both / the signals in either); between families: the share of a family's entry dates that another
         family also enters on, and the correlation of their daily entry counts
  MARKET_IND=<folder> python3 -I dictionary.py build LOCK_JSON IND_DIR MARKET_DIR OUT_DIR   (H1a only; the merged process selects
         any setup from the population of pipeline.py instead)
  python3 -I dictionary.py run OUT_DIR IND_DIR MARKET_DIR DRILL_JSON[:MODEL_JSON] ...   (one or more drill pages of the setup)"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
import fingerprint
import final_test as ft
from drill import bin_with, is_text
from metrics import metrics, robustness, months_between
from names import name

TF = '1h'
SETUP = os.environ.get('SETUP', 'H1a')            # the setup's name on the pages (its signals are signals_full.pkl)
SETUP_DESC = os.environ.get('SETUP_DESC', 'H1a: B/O/A 1 jam + Stochastic harian oversold')
START, END_DAY = '2023-01-01', None
JACCARD = 0.8                  # the user's family bound (proposed 2026-12-18, "Ya wes, oke")
MIN_SHOW = 30                  # the page hides setup details with fewer signals by default (they stay in the CSV)


# ---------------------------------------------------------------- build
def build(lock_path, ind, market, out):
    """the setup's signals of the whole data; H1a first read from the daily file so only its signals get the full features"""
    lock = json.load(open(lock_path))
    import glob
    tickers = sorted(os.path.basename(p)[:-len(f'_{TF}.csv.gz')] for p in glob.glob(f'{ind}/*_{TF}.csv.gz'))
    rows = ft.signals_of(ind, tickers, keep=lambda k: True)
    keep = []
    for tk in sorted({r['ticker'] for r in rows}):
        d1 = pd.read_csv(f'{ind}/{tk}_1D.csv.gz', usecols=['key', 'alpha_stochastic.in_os'])
        dk = d1['key'].to_numpy(); os_ = d1['alpha_stochastic.in_os'].to_numpy(float)
        for r in (r for r in rows if r['ticker'] == tk):
            # H1a: B or O before or on A (not 'A only') and the daily Stochastic oversold on the session before the signal
            if r['cls'] == 'A only': continue
            i = np.searchsorted(dk, r['key'][:10], side='left') - 1
            if i >= 0 and os_[i] == 1: keep.append(r)
    sig = ft.label_and_compare(keep, lock['comparator']['tercile_cuts_1h'], None, np.random.default_rng(ft.CMP_SEED + 1))
    counts = {'signals': len(sig), 'entered': int((sig.not_entered == 0).sum()), 'resolved': int(sig.w3.notna().sum()),
              'unresolved': int(((sig.not_entered == 0) & sig.w3.isna()).sum())}
    sig = sig[sig.not_entered == 0]
    F = ft.features_of(ind, market, sig, lock)
    F = F[F['_c2_works'].notna()].reset_index(drop=True)
    F = F[ft.mask(F, ft.H1A)].reset_index(drop=True)       # the same H1a definition as the pages
    F.to_pickle(f'{out}/signals_full.pkl')
    json.dump({**counts, 'h1a_with_comparator': len(F), 'first': F['_key'].min(), 'last': F['_key'].max()}, open(f'{out}/build.json', 'w'), indent=1)
    print(counts, 'H1a', len(F), F['_key'].min(), F['_key'].max())


# ---------------------------------------------------------------- the setup details
def details_of(S, drill_json, model_json, tag):
    """(id, kind, plain description, mask over S) of every setup detail of one drill page, its thresholds as on the page"""
    d = json.load(open(drill_json))
    out = []
    for i, r in enumerate(d['rules'][:20], 1):
        out.append((f'{tag}-aturan{i}', 'aturan', ' & '.join(r['conditions']), ft.mask(S, [tuple(x) for x in r['defs']])))
    if model_json:
        import xgboost as xgb
        fr = d['model']['frozen']
        X = pd.DataFrame({c: (S[c] if c in S.columns else np.nan) for c in fr['features']})
        for c in X.columns:
            if c in fr['categories']:
                X[c] = pd.Categorical(X[c].astype(str).where(X[c].notna(), None), categories=fr['categories'][c]).codes.astype(float)
                X.loc[X[c] < 0, c] = np.nan
        X = X.apply(pd.to_numeric, errors='coerce').astype(float); X.columns = [f'f{i}' for i in range(len(fr['features']))]
        b = xgb.Booster(); b.load_model(model_json)
        g = np.digitize(b.predict(xgb.DMatrix(X)), fr['cuts']['setup'])
        # where the model learned and where its third cuts came from (drill.model: the setup's scores in the check part)
        per = d['summary'].get('period')
        where = (f'dilatih di bagian cari sebelum {per[1]}, batas sepertiga dari skor bagian cek' if per else 'batas sepertiga dari latihan')
        for k, lab in enumerate(('skor rendah', 'skor tengah', 'skor tinggi')):
            out.append((f'{tag}-model-{k + 1}', 'model', f'model skor {tag}: {lab} ({where})', g == k))
    for m in d['map']:
        c = m['f']
        if c not in S.columns: continue
        kind = (m.get('def') or {}).get('kind')
        if kind == 'edges': g = bin_with(S[c], m['def']['edges'])
        elif kind == 'word' or is_text(S[c]): g = S[c].where(S[c].notna(), None).astype(object)
        else: g = pd.to_numeric(S[c], errors='coerce').map(lambda z: None if pd.isna(z) else f'{z:g}')
        for k, b in enumerate(m['bins'], 1):
            out.append((f"{tag}-peta-{c}-k{k}", 'peta', f"{m['name']} di kelompok {k} ({b['bin']})", (g == b['bin']).fillna(False).to_numpy(bool)))
    return out


def concentration(X):
    vc = X['_ticker'].value_counts()
    return {'stocks': int(vc.size), 'top3_share%': round(100 * vc.iloc[:3].sum() / max(len(X), 1), 1), 'max_per_stock': int(vc.iloc[0]) if len(vc) else 0}


def measure(args):
    i, X, ind, market, end = args
    m = metrics(X, TF, months_between(START, end))
    rb = robustness(X, TF, ind, market, np.random.default_rng(20261218 + i), start=START, end=end, keys_end=end) if len(X) >= 5 else {}
    return m, rb, concentration(X)


def run(out, ind, market, *drills):
    S = pd.read_pickle(f'{out}/signals_full.pkl')
    S = S[S['_ret3'].notna()].reset_index(drop=True)
    end = (pd.Timestamp(S['_key'].max()[:10]) + pd.Timedelta(days=1)).strftime('%Y-%m-%d')
    D = [('H1a', 'setup', SETUP_DESC, np.ones(len(S), bool))]       # 'H1a' is the key of the setup row in every later step
    for k, spec in enumerate(drills, 1):
        dj, _, mj = spec.partition(':')
        D += details_of(S, dj, mj or None, f'drill{k}')
    # identical signal sets: one setup detail measured, the others carried as aliases
    seen, uniq = {}, []
    for j, (sid, kind, desc, msk) in enumerate(D):
        key = np.packbits(msk).tobytes()
        if key in seen: uniq[seen[key]][4].append(sid); continue
        seen[key] = len(uniq); uniq.append([sid, kind, desc, msk, []])
    print(len(D), 'setup details;', len(uniq), 'distinct signal sets', flush=True)
    from multiprocessing import Pool
    with Pool(4) as pool:
        Sm = S[['_ret3', '_works', '_w3_bars', '_key', '_ticker', '_c3_ret']]       # only what the measures read
        res = pool.map(measure, [(j, Sm[u[3]], ind, market, end) for j, u in enumerate(uniq)], chunksize=20)
    # families: leaders in order of their signal count; a set joins the first leader it shares Jaccard >= JACCARD with
    M = np.array([u[3] for u in uniq], dtype=np.float32)
    n = M.sum(1)
    order = np.argsort(-n, kind='stable')
    fam = np.full(len(uniq), -1); leaders = []
    for j in order:
        if n[j] == 0: continue
        if leaders:
            L = np.array(leaders); inter = M[L] @ M[j]
            jac = inter / (n[L] + n[j] - inter)
            k = int(np.argmax(jac))
            if jac[k] >= JACCARD: fam[j] = fam[L[k]]; continue
        fam[j] = len(leaders); leaders.append(j)
    # between families: entry-date sharing and the correlation of daily entry counts (the leaders' signals)
    days = S['_key'].str[:10].to_numpy(); ud = np.unique(days); di = np.searchsorted(ud, days)
    C = np.zeros((len(leaders), len(ud)), np.float32)
    for f_, j in enumerate(leaders): np.add.at(C[f_], di[uniq[j][3]], 1)
    on = (C > 0).astype(np.float32); shared = on @ on.T; own = on.sum(1)
    corr = np.corrcoef(C) if len(leaders) > 1 else np.ones((1, 1))
    rows = []
    for j, u in enumerate(uniq):
        m, rb, cc = res[j]
        f_ = fam[j]
        near = None
        if f_ >= 0 and len(leaders) > 1:
            s = shared[f_] / max(own[f_], 1); s[f_] = -1; k = int(np.argmax(s))
            near = {'family': int(k), 'same_day%': round(100 * float(s[k]), 1), 'corr': round(float(corr[f_, k]), 2)}
        rows.append({'id': u[0], 'kind': u[1], 'desc': u[2], 'aliases': u[4], 'family': int(f_), 'leader': bool(f_ >= 0 and leaders[f_] == j),
                     'n': int(u[3].sum()), 'm': m, 'robust': rb, 'conc': cc, 'near': near})
    json.dump({'end': end, 'signals': len(S), 'jaccard': JACCARD, 'families': len(leaders), 'details': rows}, open(f'{out}/dictionary.json', 'w'), ensure_ascii=False)
    flat = []
    for r in rows:
        m, rb, cc = r['m'], r['robust'] or {}, r['conc']
        flat.append({'id': r['id'], 'jenis': r['kind'], 'keterangan': r['desc'], 'sama_persis_dengan': ' '.join(r['aliases']), 'keluarga': r['family'],
                     'pemimpin_keluarga': r['leader'], 'sinyal': r['n'], 'win_rate%': m.get('win%'), 'rata_untung%': m.get('avg_win%'), 'rata_rugi%': m.get('avg_loss%'),
                     'payoff': m.get('payoff'), 'expectancy%': m.get('exp%'), 'ci_bawah%': (rb.get('exp_ci%') or [None])[0], 'ci_atas%': (rb.get('exp_ci%') or [None, None])[1],
                     'profit_factor': m.get('pf'), 'alpha%': m.get('alpha_exp%'), 'hold_hari': m.get('hold_days'),
                     **{f'exp_{y}%': (m.get('exp_by_year%') or {}).get(y) for y in ('2023', '2024', '2025', '2026')},
                     'tanggal_berbeda': rb.get('unique_dates'), 'saham_berbeda': cc['stocks'], 'porsi_3_saham%': cc['top3_share%'], 'maks_per_saham': cc['max_per_stock'],
                     'overlap%': rb.get('overlap%'), 'overlap_saham_sama%': rb.get('same_ticker_overlap%'), 'posisi_rata': rb.get('avg_concurrent'),
                     'posisi_maks': rb.get('max_concurrent'), 'ess': rb.get('ess'), 'ditolak%': rb.get('rejection%'), 'modal_terpakai%': rb.get('capital_use%'),
                     'tanpa_5_terbaik%': rb.get('exp_without_top5%')})
    pd.DataFrame(flat).to_csv(f'{out}/kamus_setup_detail.csv', index=False)
    print('families', len(leaders), '; written', out)


if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    {'build': build, 'run': run}[cmd](*a)
