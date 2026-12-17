"""EXEC-CHART-PATTERNS: the fingerprint study of the flag, the figures and the report (training set only).

    python3 verification/chart_patterns/fingerprint_study.py [--profile flag-v0-loose-uncalibrated] [--html PATH]

Reads out/fingerprint_study/flags-<profile>.json (fingerprint_study.ts) and writes a report page (default
out/fingerprint_study/report-<profile>.html; outside Git: it holds figures of market data).

The questions (the user 2026-12-14): how do the indicators behave while the pole forms, and do they separate the flags
that reached their target from those that failed?
- Success = reached, failure = failed (expired and ambiguous apart; a flag whose target was passed on its breakout bar
  is left out: it says nothing about what follows).
- The baseline is p0, the chance a driftless walk from the breakout close meets the target before the invalidation.
  A figure that only tracks p0 (a near target, a far stop) is arithmetic, not an edge; "excess" = win rate - mean p0.
- Stability: every figure is read on the early half (breakout before 2022) and the late half (2022 on) apart. With
  about forty figures some look strong by chance; a figure counts only when both halves agree.
- The combined check: a logistic model trained on the early half, scored on the late half (AUC), with p0 alone, and
  with p0 plus the indicators: the indicators matter only if they add to p0 out of sample.
- Clusters: k-means (k = 4) on the pole-and-consolidation indicators, fitted on the early half; the late half is
  assigned to the same centres and its win rate per cluster read: a cluster is real only if it holds there.
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument('--profile', default='flag-v0-loose-uncalibrated')
ap.add_argument('--html', default='')
ap.add_argument('--family', default='flag', choices=['flag', 'tight_flag'])
args = ap.parse_args()
doc = json.loads((HERE / 'out' / 'fingerprint_study' / f'flags-{args.profile}.json').read_text())
assert doc['set'] == 'train'
rows = [r for r in doc['rows'] if r['family'] == args.family]
SPLIT = '2022-01-01'

# ---------------------------------------------------------------- data
lab = [r for r in rows if r['stage'] in ('reached', 'failed') and r['p0'] is not None]
y = np.array([1.0 if r['stage'] == 'reached' else 0.0 for r in lab])
p0 = np.array([r['p0'] for r in lab])
early = np.array([r['date'] < SPLIT for r in lab])
EXCLUDE = {'last_low_stood', 'squeeze_at_ref', 'pole_still_bars', 'mfi_pole_end'}   # binary or (nearly) constant
keys = sorted(k for k in lab[0]['fp'] if k not in EXCLUDE and all(isinstance(r['fp'].get(k), (int, float, type(None))) for r in lab))
X = np.array([[np.nan if r['fp'].get(k) is None else float(r['fp'][k]) for k in keys] for r in lab])

PLAIN = {
    'pole_atr': ('Tinggi tiang (dalam ATR)', 'geometri'), 'pole_pct': ('Tinggi tiang (% harga)', 'geometri'),
    'pole_bars': ('Lama tiang (bar)', 'geometri'), 'pole_efficiency': ('Efisiensi tiang (lurus atau zig-zag)', 'geometri'),
    'pole_speed': ('Kecepatan tiang (ATR per bar)', 'geometri'), 'pole_wick_share': ('Porsi sumbu candle di ujung tiang', 'geometri'),
    'pole_prominence': ('Tiang dibanding ayunan sebelumnya', 'geometri'), 'pole_skips': ('Jeda yang dilewati di awal tiang', 'geometri'),
    'pole_gap_share': ('Gap terbesar di tiang (porsi tiang)', 'geometri'),
    'consolidation_bars': ('Lama konsolidasi (bar)', 'geometri'), 'duration_ratio': ('Lama konsolidasi ÷ lama tiang', 'geometri'),
    'rollback': ('Dalamnya koreksi (porsi tiang)', 'geometri'), 'width_to_pole': ('Lebar saluran ÷ tiang', 'geometri'),
    'upper_drift': ('Kemiringan garis atas', 'geometri'), 'lower_drift': ('Kemiringan garis bawah', 'geometri'),
    'parallel': ('Ketidaksejajaran garis', 'geometri'), 'convergence': ('Menyempit (+) / melebar (−)', 'geometri'),
    'last_leg': ('Kaki terakhir ÷ lebar saluran', 'geometri'), 'last_low_age': ('Umur low terakhir saat breakout (bar)', 'geometri'),
    'upper_anchor_span_share': ('Rentang titik garis atas', 'geometri'), 'lower_anchor_span_share': ('Rentang titik garis bawah', 'geometri'),
    'breakout_distance_atr': ('Jarak tembus di bar breakout (ATR)', 'breakout'), 'breakout_thrust_atr': ('Dorongan bar breakout (ATR)', 'breakout'),
    'close_location_at_ref': ('Posisi close di bar breakout (0 bawah, 1 atas)', 'breakout'), 'gap_atr_at_ref': ('Gap pembukaan bar breakout (ATR)', 'breakout'),
    'rvol_at_ref': ('Volume relatif di bar breakout (RVOL)', 'volume'), 'volume_consolidation_to_pole': ('Volume konsolidasi ÷ volume tiang', 'volume'),
    'volume_late_to_early': ('Volume paruh akhir ÷ paruh awal konsolidasi', 'volume'), 'volume_pole_to_before': ('Volume tiang ÷ 20 hari sebelumnya', 'volume'),
    'bb_pctb_pole_max': ('%B tertinggi selama tiang (>1 = tembus band)', 'volatilitas'), 'bb_pctb_pole_end': ('%B di ujung tiang', 'volatilitas'),
    'pctb_above_band_bars': ('Jumlah bar tiang di luar Bollinger', 'volatilitas'), 'pctb_at_breakout': ('%B di bar breakout', 'volatilitas'),
    'bb_width_ratio': ('Lebar Bollinger saat breakout ÷ di ujung tiang', 'volatilitas'),
    'rsi_pole_end': ('RSI di ujung tiang', 'momentum'), 'rsi_pole_max': ('RSI tertinggi selama tiang', 'momentum'),
    'rsi_cons_min': ('RSI terendah selama konsolidasi', 'momentum'), 'rsi_at_breakout': ('RSI di bar breakout', 'momentum'),
    'adx_pole_end': ('ADX di ujung tiang', 'tren'), 'adx_at_breakout': ('ADX di bar breakout', 'tren'),
    'trend_vs_ema50_atr': ('Awal tiang dibanding EMA50 (ATR)', 'tren'), 'ema50_slope_atr': ('Kemiringan EMA50 sebelum tiang', 'tren'),
    'position_52w': ('Posisi di rentang 52 minggu', 'tren'),
}


def auc(v, t):
    ok = ~np.isnan(v)
    v, t = v[ok], t[ok]
    pos, neg = v[t == 1], v[t == 0]
    if len(pos) < 5 or len(neg) < 5:
        return float('nan')
    r = np.argsort(np.argsort(np.concatenate([pos, neg]), kind='stable'), kind='stable').astype(float)
    allv = np.concatenate([pos, neg])                                     # mid-ranks for ties
    order = np.argsort(allv, kind='stable'); ranks = np.empty(len(allv)); i = 0
    while i < len(allv):
        j = i
        while j + 1 < len(allv) and allv[order[j + 1]] == allv[order[i]]:
            j += 1
        ranks[order[i:j + 1]] = (i + j) / 2 + 1
        i = j + 1
    return float((ranks[:len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


rng = np.random.default_rng(7)


def boot_auc(v, t, n=400):
    idx = np.arange(len(t)); out = []
    for _ in range(n):
        s = rng.choice(idx, len(idx))
        out.append(auc(v[s], t[s]))
    out = np.array([a for a in out if not math.isnan(a)])
    return float(np.percentile(out, 5)), float(np.percentile(out, 95))


# ---------------------------------------------------------------- per figure
feat = []
for j, k in enumerate(keys):
    v = X[:, j]
    a, ae, al = auc(v, y), auc(v[early], y[early]), auc(v[~early], y[~early])
    lo, hi = boot_auc(v, y)
    ok = ~np.isnan(v)
    q = np.nanpercentile(v, [33.3, 66.7])
    terc = []
    for lo_, hi_ in [(-np.inf, q[0]), (q[0], q[1]), (q[1], np.inf)]:
        m = ok & (v > lo_) & (v <= hi_) if lo_ != -np.inf else ok & (v <= hi_)
        if m.sum() == 0:
            terc.append(None); continue
        terc.append({'n': int(m.sum()), 'win': float(y[m].mean()), 'p0': float(p0[m].mean())})
    corr = float(np.corrcoef(v[ok], p0[ok])[0, 1]) if ok.sum() > 10 and np.nanstd(v) > 0 else float('nan')
    stable = (not math.isnan(ae) and not math.isnan(al) and (ae - 0.5) * (al - 0.5) > 0 and min(abs(ae - 0.5), abs(al - 0.5)) >= 0.05 and (lo > 0.5 or hi < 0.5))
    feat.append({'key': k, 'auc': a, 'ci': (lo, hi), 'early': ae, 'late': al, 'terc': terc, 'corr_p0': corr, 'stable': stable,
                 'n': int(ok.sum()), 'q': [float(q[0]), float(q[1])]})
feat.sort(key=lambda f: -abs(f['auc'] - 0.5) if not math.isnan(f['auc']) else 0)


# ---------------------------------------------------------------- the second label: the move after 20 bars
def spearman(a, b):
    ok = ~np.isnan(a) & ~np.isnan(b)
    if ok.sum() < 20:
        return float('nan')
    ra = np.argsort(np.argsort(a[ok])); rb = np.argsort(np.argsort(b[ok]))
    return float(np.corrcoef(ra, rb)[0, 1])


R = [r for r in rows if r['fwd20'] is not None]
f20 = np.array([r['fwd20'] - r['base20'] for r in R])
e20 = np.array([r['date'] < SPLIT for r in R])
X20 = np.array([[np.nan if r['fp'].get(k) is None else float(r['fp'][k]) for k in keys] for r in R])
f20 = np.clip(f20, -15, 15)                                              # a few moves of over 15 ATR would steer every mean
fwd = {'n': len(R), 'mean_excess': float(f20.mean()), 'median_excess': float(np.median(f20)), 'share_up': float((f20 > 0).mean()),
       'mean_early': float(f20[e20].mean()), 'mean_late': float(f20[~e20].mean()),
       'by_dir': {nm: float(f20[np.array([r['dir'] == dv for r in R])].mean()) for nm, dv in [('bullish', 1), ('bearish', -1)]}}
for f in feat:
    j = keys.index(f['key'])
    f['rho'], f['rho_early'], f['rho_late'] = spearman(X20[:, j], f20), spearman(X20[e20, j], f20[e20]), spearman(X20[~e20, j], f20[~e20])
    f['rho_stable'] = not any(math.isnan(v) for v in (f['rho_early'], f['rho_late'])) and f['rho_early'] * f['rho_late'] > 0 and min(abs(f['rho_early']), abs(f['rho_late'])) >= 0.08

# ---------------------------------------------------------------- the combined check
def standardize(A, fit):
    mu = np.nanmedian(A[fit], axis=0)
    A = np.where(np.isnan(A), mu, A)
    sd = A[fit].std(axis=0); sd[sd == 0] = 1
    return (A - A[fit].mean(axis=0)) / sd


def logit_fit(A, t, lam=1.0, it=3000, lr=0.1):
    A1 = np.hstack([np.ones((len(A), 1)), A]); w = np.zeros(A1.shape[1])
    for _ in range(it):
        p = 1 / (1 + np.exp(-A1 @ w)); g = A1.T @ (p - t) / len(t); g[1:] += lam * w[1:] / len(t); w -= lr * g
    return w


def logit_score(A, w):
    return np.hstack([np.ones((len(A), 1)), A]) @ w


lp0 = np.log(np.clip(p0, 1e-3, 1 - 1e-3) / (1 - np.clip(p0, 1e-3, 1 - 1e-3)))[:, None]
INDICATORS = [k for k in keys if PLAIN.get(k, ('', ''))[1] in ('volume', 'volatilitas', 'momentum', 'tren', 'breakout')]
GEOM = [k for k in keys if PLAIN.get(k, ('', ''))[1] == 'geometri']
col = {k: j for j, k in enumerate(keys)}
models = {}
for name, cols in [('p0 saja', []), ('p0 + indikator', INDICATORS), ('p0 + indikator + geometri', INDICATORS + GEOM), ('indikator saja (tanpa p0)', None)]:
    A = standardize(X[:, [col[k] for k in (cols if cols is not None else INDICATORS)]], early) if (cols or cols is None) else np.zeros((len(y), 0))
    A = np.hstack([lp0, A]) if cols is not None else A
    w = logit_fit(A[early], y[early], lam=20.0)
    s = logit_score(A, w)
    models[name] = {'train': auc(s[early], y[early]), 'test': auc(s[~early], y[~early]), 'test_ci': boot_auc(s[~early], y[~early])}

# ---------------------------------------------------------------- clusters
CL = ['bb_pctb_pole_max', 'pctb_above_band_bars', 'rsi_pole_max', 'rsi_pole_end', 'adx_pole_end', 'volume_pole_to_before',
      'volume_consolidation_to_pole', 'bb_width_ratio', 'rvol_at_ref', 'trend_vs_ema50_atr', 'position_52w', 'rsi_cons_min']
CL = [k for k in CL if k in col]
Z = standardize(X[:, [col[k] for k in CL]], early)


def kmeans(A, k, seed):
    g = np.random.default_rng(seed); c = A[g.choice(len(A), k, replace=False)]
    for _ in range(100):
        lab_ = np.argmin(((A[:, None, :] - c[None]) ** 2).sum(-1), axis=1)
        nc = np.array([A[lab_ == i].mean(0) if (lab_ == i).any() else c[i] for i in range(k)])
        if np.allclose(nc, c):
            break
        c = nc
    return c, float(((A - c[lab_]) ** 2).sum())


best = min((kmeans(Z[early], 4, s) for s in range(20)), key=lambda x: x[1])[0]
cl = np.argmin(((Z[:, None, :] - best[None]) ** 2).sum(-1), axis=1)
clusters = []
for i in range(4):
    m = cl == i
    prof = {k: float(np.nanmedian(X[m, col[k]])) for k in CL}
    clusters.append({'i': i, 'n_early': int((m & early).sum()), 'n_late': int((m & ~early).sum()),
                     'win_early': float(y[m & early].mean()) if (m & early).any() else None, 'p0_early': float(p0[m & early].mean()) if (m & early).any() else None,
                     'win_late': float(y[m & ~early].mean()) if (m & ~early).any() else None, 'p0_late': float(p0[m & ~early].mean()) if (m & ~early).any() else None,
                     'profile': prof})
allmed = {k: float(np.nanmedian(X[:, col[k]])) for k in CL}

# ---------------------------------------------------------------- event-time paths
SEGS = doc['segments']; NPT = SEGS['pre'] + SEGS['pole'] + SEGS['cons']
PATHS = ['price', 'pctb', 'rsi', 'volume', 'bandwidth', 'adx']


def med_path(sel, k):
    A = np.array([[np.nan if v is None else v for v in r['paths'][k]] for r in sel])
    return np.nanpercentile(A, 25, axis=0), np.nanmedian(A, axis=0), np.nanpercentile(A, 75, axis=0)


reached = [r for r in lab if r['stage'] == 'reached']; failed = [r for r in lab if r['stage'] == 'failed']
paths = {k: {'reached': med_path(reached, k), 'failed': med_path(failed, k)} for k in PATHS}

summary = {
    'profile': doc['profile'], 'flags': len(rows), 'stages': {s: sum(1 for r in rows if r['stage'] == s) for s in ('reached', 'failed', 'expired', 'ambiguous')},
    'passed_at_confirm': sum(1 for r in rows if r['passedAtConfirm']), 'labelled': len(lab),
    'win': float(y.mean()), 'p0': float(p0.mean()), 'win_early': float(y[early].mean()), 'win_late': float(y[~early].mean()),
    'p0_early': float(p0[early].mean()), 'p0_late': float(p0[~early].mean()), 'n_early': int(early.sum()), 'n_late': int((~early).sum()),
    'by_dir': {d: {'n': int(m.sum()), 'win': float(y[m].mean()), 'p0': float(p0[m].mean())} for d, m in
               [('bullish', np.array([r['dir'] == 1 for r in lab])), ('bearish', np.array([r['dir'] == -1 for r in lab]))]},
    'stable': [f['key'] for f in feat if f['stable']], 'models': models, 'fwd20': fwd,
    'rho_stable': [f['key'] for f in feat if f.get('rho_stable')],
}
print(json.dumps(summary, indent=1))
for f in feat[:14]:
    print(f"{f['key']:32s} auc {f['auc']:.3f} [{f['ci'][0]:.2f},{f['ci'][1]:.2f}] early {f['early']:.3f} late {f['late']:.3f} corr_p0 {f['corr_p0']:+.2f} {'STABLE' if f['stable'] else ''}")
for c in clusters:
    print(c['i'], c['n_early'], c['n_late'], round(c['win_early'] or 0, 3), round(c['p0_early'] or 0, 3), round(c['win_late'] or 0, 3), round(c['p0_late'] or 0, 3))

# ---------------------------------------------------------------- the page
out = Path(args.html) if args.html else HERE / 'out' / 'fingerprint_study' / f'report-{args.profile}.html'
out.parent.mkdir(parents=True, exist_ok=True)
(out.parent / f'study-{args.profile}.json').write_text(json.dumps({'summary': summary, 'features': feat, 'clusters': clusters, 'cluster_keys': CL, 'all_median': allmed,
    'paths': {k: {g: [list(map(lambda v: None if math.isnan(v) else float(v), a)) for a in paths[k][g]] for g in paths[k]} for k in PATHS}, 'segments': SEGS}))
print('data', out.parent / f'study-{args.profile}.json')
