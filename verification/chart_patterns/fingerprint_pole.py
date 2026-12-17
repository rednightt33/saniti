"""EXEC-CHART-PATTERNS: the flag's pole in numbers (the user 2026-12-14: steepness, length, the flag against the pole
as 1/2 or 1/3, and which ADX length reads a pole best). Training set only.

    python3 verification/chart_patterns/fingerprint_pole.py [--profile flag-v0-loose-uncalibrated]

Reads out/fingerprint_study/flags-<profile>.json (fingerprint_study.ts). Every bin is read against p0 (the chance a
driftless walk meets the target before the invalidation) and in two periods (breakout before 2022, 2022 on)."""
import argparse, json
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--profile', default='flag-v0-loose-uncalibrated'); ap.add_argument('--family', default='flag', choices=['flag', 'tight_flag']); a = ap.parse_args()
rows = [r for r in json.loads((HERE / 'out' / 'fingerprint_study' / f'flags-{a.profile}.json').read_text())['rows'] if r['family'] == a.family]
lab = [r for r in rows if r['stage'] in ('reached', 'failed') and r['p0'] is not None]
y = np.array([r['stage'] == 'reached' for r in lab], float); p0 = np.array([r['p0'] for r in lab]); early = np.array([r['date'] < '2022-01-01' for r in lab])
g = lambda k, src=lab: np.array([np.nan if r['fp'].get(k) is None else r['fp'][k] for r in src], float)


def auc(v, t):
    ok = ~np.isnan(v); v, t = v[ok], t[ok]; pos, neg = v[t == 1], v[t == 0]
    if len(pos) < 5 or len(neg) < 5: return float('nan')
    allv = np.concatenate([pos, neg]); order = np.argsort(allv, kind='stable'); ranks = np.empty(len(allv)); i = 0
    while i < len(allv):
        j = i
        while j + 1 < len(allv) and allv[order[j + 1]] == allv[order[i]]: j += 1
        ranks[order[i:j + 1]] = (i + j) / 2 + 1; i = j + 1
    return float((ranks[:len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def spearman(x, z):
    ok = ~np.isnan(x) & ~np.isnan(z); rx = np.argsort(np.argsort(x[ok])); rz = np.argsort(np.argsort(z[ok])); return float(np.corrcoef(rx, rz)[0, 1])


def bins(name, v, edges, labels):
    print(f'\n{name}')
    for k, lb in enumerate(labels):
        m = (v > edges[k]) & (v <= edges[k + 1])
        if m.sum() < 5: print(f'  {lb:22s} n {int(m.sum())}'); continue
        e, l = m & early, m & ~early
        d = lambda q: f'{y[q].mean() * 100:3.0f}% / {p0[q].mean() * 100:3.0f}% ({(y[q].mean() - p0[q].mean()) * 100:+.0f})' if q.sum() else '-'
        print(f'  {lb:22s} n {int(m.sum()):4d}  all {d(m)}   2018-21 {d(e)}   2022-24 {d(l)}')


print('flags', len(rows), 'with an outcome', len(lab), 'win', round(y.mean(), 3), 'p0', round(p0.mean(), 3))
for k in ['pole_bars', 'pole_atr', 'pole_pct', 'pole_speed', 'pole_pct_per_bar', 'pole_angle_deg', 'pole_r2', 'pole_efficiency', 'rollback', 'width_to_pole', 'duration_ratio', 'consolidation_bars']:
    v = g(k, rows); print(f'{k:22s} p10 {np.nanpercentile(v, 10):7.3f}  p25 {np.nanpercentile(v, 25):7.3f}  median {np.nanmedian(v):7.3f}  p75 {np.nanpercentile(v, 75):7.3f}  p90 {np.nanpercentile(v, 90):7.3f}')
INF = float('inf')
sp = g('pole_speed'); q = np.nanpercentile(sp, [25, 50, 75])
bins('Kecuraman tiang (ATR per bar), kuartil: berhasil / p0 (selisih)', sp, [-INF, q[0], q[1], q[2], INF], [f'<= {q[0]:.2f}', f'{q[0]:.2f}-{q[1]:.2f}', f'{q[1]:.2f}-{q[2]:.2f}', f'> {q[2]:.2f}'])
pp = g('pole_pct_per_bar') * 100; q = np.nanpercentile(pp, [25, 50, 75])
bins('Kecuraman tiang (% per bar), kuartil', pp, [-INF, q[0], q[1], q[2], INF], [f'<= {q[0]:.1f}%', f'{q[0]:.1f}-{q[1]:.1f}%', f'{q[1]:.1f}-{q[2]:.1f}%', f'> {q[2]:.1f}%'])
bins('Lama tiang (bar)', g('pole_bars'), [-INF, 5, 10, 20, INF], ['<= 5', '6-10', '11-20', '> 20'])
bins('Kelurusan tiang (R2)', g('pole_r2'), [-INF, 0.7, 0.85, 0.93, INF], ['<= 0.70', '0.70-0.85', '0.85-0.93', '> 0.93'])
bins('Dalam flag / tinggi tiang (rollback)', g('rollback'), [-INF, 0.25, 1 / 3, 0.5, INF], ['<= 1/4', '1/4-1/3', '1/3-1/2', '> 1/2'])
bins('Lama flag / lama tiang', g('duration_ratio'), [-INF, 0.5, 1, 2, INF], ['<= 1/2', '1/2-1', '1-2', '> 2'])
bins('Lebar saluran / tinggi tiang', g('width_to_pole'), [-INF, 0.2, 1 / 3, 0.5, INF], ['<= 1/5', '1/5-1/3', '1/3-1/2', '> 1/2'])
print('\nADX by length: median at the pole end | the stock\'s own median | share of poles above that | rise over the pole | Spearman with pole_speed, pole_atr | AUC outcome 2018-21 / 2022-24 | corr with p0')
for n in (5, 7, 10, 14, 20):
    e, base, rise = g(f'adx{n}_pole_end', rows), g(f'adx{n}_stock_median', rows), g(f'adx{n}_rise_over_pole', rows)
    el = g(f'adx{n}_pole_end'); ok = ~np.isnan(el)
    print(f'  ADX {n:2d}: {np.nanmedian(e):5.1f} | {np.nanmedian(base):5.1f} | {np.nanmean(e > base) * 100:3.0f}% | {np.nanmedian(rise):+5.1f} | {spearman(e, g("pole_speed", rows)):+.2f} {spearman(e, g("pole_atr", rows)):+.2f} | {auc(el[early], y[early]):.2f} / {auc(el[~early], y[~early]):.2f} | {np.corrcoef(el[ok], p0[ok])[0, 1]:+.2f}')
    di = g(f'di{n}_spread_pole_end', rows); dl = g(f'di{n}_spread_pole_end')
    print(f'    +DI - -DI {n:2d}: median {np.nanmedian(di):5.1f} | Spearman with pole_speed {spearman(di, g("pole_speed", rows)):+.2f}, pole_atr {spearman(di, g("pole_atr", rows)):+.2f} | AUC {auc(dl[early], y[early]):.2f} / {auc(dl[~early], y[~early]):.2f}')
