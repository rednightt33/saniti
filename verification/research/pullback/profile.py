"""The fingerprint profile of each candidate setup (the user 2026-12-17: "tampilkan profil fingerprint"): inside a setup's
training signals, works against tidak (LOCK.json version 3) on every feature: for a number, the medians of the two groups
and the standardized difference (works mean minus tidak mean over the pooled standard deviation); for a level, the works
share per level. Descriptive (a few hundred signals per setup): it shows the constellation, it is not a claim. Also the
constellation the user asked about on every timeframe (price structure, divergence, the flow path, the EMA 26 / 200 / 250
states). Writes an HTML page and a Markdown copy (aggregates only, no ticker or date).
  python3 -I profile.py FP_DIR OUT_HTML OUT_MD"""
import html, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from candidates import CANDIDATES
from names import name

SETUPS = ('H1a', 'D2', 'H1c', 'H4c', 'H1b')
TOP = 20
CONST_KEYS = ('alpha_price_structure.structure', 'v2_structure', 'div_bull_30', 'div_bear_30', 'ma:ema26_above', 'ma:ema200_above',
              'ma:ema250_above', 'alpha_stochastic.in_os')


def profile(S):
    W, T = S[S['_works'] == 1], S[S['_works'] == 0]
    num, cat = [], []
    for c in S.columns:
        if c.startswith('_') or c.startswith('gate:'): continue
        v = pd.to_numeric(S[c], errors='coerce')
        if v.notna().sum() < 30:
            if S[c].notna().sum() >= 30 and S[c].dtype == object: cat.append(c)
            continue
        if v.dropna().nunique() <= 6: cat.append(c); continue
        a, b = pd.to_numeric(W[c], errors='coerce').dropna(), pd.to_numeric(T[c], errors='coerce').dropna()
        if len(a) < 15 or len(b) < 15: continue
        sd = np.sqrt((a.var() * (len(a) - 1) + b.var() * (len(b) - 1)) / (len(a) + len(b) - 2))
        if not sd > 0: continue
        num.append((c, a.median(), b.median(), (a.mean() - b.mean()) / sd))
    N = pd.DataFrame(num, columns=['feature', 'median_works', 'median_tidak', 'smd']).assign(abs_smd=lambda x: x.smd.abs())
    rows = []
    for c in cat:
        g = S.groupby(S[c].astype(str))['_works'].agg(['mean', 'size'])
        g = g[(g['size'] >= 20) & (g.index != 'nan')]
        if len(g) >= 2: rows.append((c, g['mean'].max() - g['mean'].min(), g))
    return N.sort_values('abs_smd', ascending=False), rows


def fmt(x):
    return '' if pd.isna(x) else f'{x:,.2f}'.replace(',', 'X').replace('.', ',').replace('X', '.')


if __name__ == '__main__':
    fp, out_html, out_md = sys.argv[1:4]
    H = ['<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
         '<title>Profil fingerprint setup kandidat</title><style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}'
         'main{max-width:980px;margin:0 auto;padding:20px 16px 60px}h1{font-size:20px}h2{font-size:17px;margin-top:28px}p{color:#555}'
         'table{border-collapse:collapse;width:100%;background:#fff;margin:8px 0 16px}th,td{border-bottom:1px solid #eee;padding:6px 8px;text-align:left;vertical-align:top}'
         'th{background:#f3f3f3;font-weight:600}td.n{text-align:right;font-variant-numeric:tabular-nums}.pos{color:#0a7d55}.neg{color:#c0392b}</style></head><body><main>',
         '<h1>Profil fingerprint setup kandidat (data latihan sebelum Juli 2025)</h1>',
         '<p>Di dalam setiap setup, sinyal <b>works</b> (close mencapai 2R sebelum close di bawah risk) dibanding sinyal <b>tidak</b>. '
         'Angka beda = selisih rata-rata dalam satuan simpangan baku (0,2 kecil, 0,5 sedang, 0,8 besar). Nilai sudah disetarakan antar saham: '
         'garis harga dalam ATR terhadap close, volume terhadap rata-rata 20 candle. Ini gambaran konstelasi, bukan klaim: sampelnya ratusan sinyal per setup.</p>']
    M = ['# Profil fingerprint setup kandidat (data latihan, 2026-12-17)', '',
         'User 2026-12-17: "Boleh, lanjut langkah 4 dan tampilkan profil fingerprint". Skrip `verification/research/pullback/profile.py`. '
         'Di dalam setiap setup: sinyal works vs tidak (label versi 3); beda = selisih rata-rata / simpangan baku gabungan. Deskriptif, bukan klaim.', '']
    for cid, tf, sname, conds in CANDIDATES:
        if cid not in SETUPS: continue
        F = pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
        m = np.ones(len(F), bool)
        for c in conds: m &= c(F).to_numpy()
        S = F[m]
        N, C = profile(S)
        w = S['_works'].mean()
        H.append(f'<h2>{cid} · {html.escape(sname)}</h2><p>{len(S)} sinyal, {S["_ticker"].nunique()} saham; works {100 * w:.1f}% '
                 f'({int(S["_works"].sum())} works, {int((S["_works"] == 0).sum())} tidak).</p>')
        M += [f'## {cid} · {sname}', '', f'{len(S)} sinyal, works {100 * w:.1f}%.', '']
        H.append('<table><tr><th>Ciri (20 paling berbeda)</th><th>Median works</th><th>Median tidak</th><th>Beda</th></tr>')
        M += ['| Ciri (20 paling berbeda) | Median works | Median tidak | Beda |', '|---|---|---|---|']
        for r in N.head(TOP).itertuples():
            cl = 'pos' if r.smd > 0 else 'neg'
            H.append(f'<tr><td>{html.escape(name(r.feature))}</td><td class="n">{fmt(r.median_works)}</td><td class="n">{fmt(r.median_tidak)}</td>'
                     f'<td class="n {cl}">{fmt(r.smd)}</td></tr>')
            M.append(f'| {name(r.feature)} | {fmt(r.median_works)} | {fmt(r.median_tidak)} | {fmt(r.smd)} |')
        H.append('</table>')
        # the constellation the user asked about, on every timeframe present
        H.append('<table><tr><th>Konstelasi (struktur, divergence, flow, EMA)</th><th>Works per keadaan</th></tr>')
        M += ['', '| Konstelasi | Works per keadaan (n) |', '|---|---|']
        for c, spread, g in sorted(C, key=lambda x: x[0]):
            if not (any(k in c for k in CONST_KEYS) or c.startswith('flowpath:')) or c.endswith('delta8_adv'): continue
            txt = '; '.join(f'{k}: {100 * r["mean"]:.0f}% ({int(r["size"])})' for k, r in g.iterrows())
            H.append(f'<tr><td>{html.escape(name(c))}</td><td>{html.escape(txt)}</td></tr>')
            M.append(f'| {name(c)} | {txt} |')
        H.append('</table>')
        M.append('')
    H.append('</main></body></html>')
    open(out_html, 'w').write('\n'.join(H))
    open(out_md, 'w').write('\n'.join(M) + '\n')
    print('written')
