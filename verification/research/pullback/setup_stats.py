"""Step C of the user's flow, every setup side by side (2026-12-18: "idea (A) > setup (B) > tes 1-1 set up dan buat statsnya
(C) > Buat aturan (D) Filter yang lolos (D) masukan ke git untuk fase alpha (E)"): for every setup of the registry
(candidates.all_setups), on the training data under LOCK.json version 3, the strategy metrics (metrics.metrics: all training,
the discovery part, the check part) and the robustness measures (metrics.robustness: the 95% interval of the expectancy,
the effective sample size, trade overlap, capital). No filter: the user 2026-12-18: "Filternya harus kita agree bersama dulu
nanti untuk setiap nature strategy". Writes setup_stats.json and an overview page linking each setup's drill-down page.
Method: signals/pullback/SETUP_TEST_METHOD.md.
  python3 -I setup_stats.py FP_DIR IND_DIR MARKET_DIR OUT_DIR"""
import html, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import pandas as pd
from candidates import all_setups, mask_of
from metrics import metrics, months_between, robustness, TRAIN, TRAIN_END, SPLIT, SLOTS

SEED = 20261218
COLS = [('Sinyal', lambda m, r: m['n']), ('Win rate', lambda m, r: f"{m['win%']:.1f}%"),
        ('Rata untung', lambda m, r: f"{m['avg_win%']:+.1f}%"), ('Rata rugi', lambda m, r: f"{m['avg_loss%']:+.1f}%"),
        ('Expectancy', lambda m, r: f"<b>{m['exp%']:+.2f}%</b>"), ('Rentang 95%', lambda m, r: f"{r['exp_ci%'][0]:+.2f} s/d {r['exp_ci%'][1]:+.2f}"),
        ('Profit factor', lambda m, r: f"{m['pf']:.2f}"), ('Alpha exp.', lambda m, r: f"{m['alpha_exp%']:+.2f}%"),
        ('Exp. cek', lambda m, r: '–'), ('ESS', lambda m, r: f"{r['ess']:.0f}"), ('Hold (hari)', lambda m, r: f"{m['hold_days']:.1f}"),
        ('Sinyal / bulan', lambda m, r: f"{m['per_month']:.1f}"), ('Tanggal unik', lambda m, r: r['unique_dates']),
        ('Overlap', lambda m, r: f"{r['overlap%']:.0f}%"), ('Overlap saham sama', lambda m, r: f"{r['same_ticker_overlap%']:.0f}%"),
        ('Posisi bersamaan (rata / maks)', lambda m, r: f"{r['avg_concurrent']:.1f} / {r['max_concurrent']}"),
        ('Sinyal ditolak', lambda m, r: f"{r['rejection%']:.0f}%"), ('Modal terpakai', lambda m, r: f"{r['capital_use%']:.0f}%"),
        ('Tanpa 5 terbaik', lambda m, r: f"{r['exp_without_top5%']:+.2f}%"), ('Perkiraan sinyal uji akhir', lambda m, r: r['final_signals_est'])]


def page(rows):
    th = ''.join(f'<th>{c}</th>' for c, _ in COLS)
    tr = ''
    for x in rows:
        cells = [f(x['m'], x['robust']) for _, f in COLS]
        cells[8] = f"{x['m_check']['exp%']:+.2f}%" if x['m_check'].get('n') else '–'
        tr += f"<tr><td><a href='drill_{html.escape(x['id'])}.html'>{html.escape(x['id'])}</a></td><td>{x['tf']}</td><td>{html.escape(x['name'])}</td>" + ''.join(f"<td class='n'>{c}</td>" for c in cells) + '</tr>'
    return ("<!doctype html><html lang='id'><head><meta charset='utf-8'><title>Ringkasan setup</title><style>body{font:13px/1.45 Inter,system-ui,sans-serif;"
            "margin:0;background:#fafafa;color:#1a1a1a}main{padding:20px 16px}h1{font-size:20px}p{color:#555;max-width:1100px}table{border-collapse:collapse;"
            "background:#fff}th,td{border-bottom:1px solid #eee;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f3f3f3;font-weight:600;"
            "position:sticky;top:0}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}</style></head><body><main>"
            "<h1>Ringkasan semua setup (data latihan sebelum Juli 2025, label versi 3)</h1>"
            "<p>Expectancy = hasil rata-rata per trade sesudah biaya 0,4%. Rentang 95% = kisaran wajar expectancy (tanggal sinyal diambil ulang bersama). "
            "ESS = jumlah sinyal yang setara independen. Overlap = trade yang terbuka bersamaan dengan trade lain. Sinyal ditolak dan modal terpakai: "
            f"semua sinyal diambil berurutan dengan {SLOTS} posisi masing-masing {100 // SLOTS}% modal. Belum ada saringan: aturannya disepakati bersama "
            "per jenis strategi. Klik kode setup untuk drill-down-nya (bila sudah dibuat).</p>"
            f"<table><tr><th>Setup</th><th>TF</th><th>Aturan</th>{th}</tr>{tr}</table></main></body></html>")


if __name__ == '__main__':
    fp, ind, market, out = sys.argv[1:5]
    rng = np.random.default_rng(SEED)
    feats, rows = {}, []
    for sid, tf, name, conds in all_setups():
        if tf not in feats:
            F = pd.read_csv(f'{fp}/features_{tf}.csv.gz', low_memory=False)
            feats[tf] = F[F['_ret3'].notna() & F['_c2_works'].notna()].reset_index(drop=True)
        S = feats[tf][mask_of(feats[tf], conds)].reset_index(drop=True)
        disc = (S['_key'].str[:10] < SPLIT[tf]).to_numpy()
        row = {'id': sid, 'tf': tf, 'name': name, 'm': metrics(S, tf, months_between(TRAIN[tf], TRAIN_END)),
               'm_check': metrics(S[~disc], tf, months_between(SPLIT[tf], TRAIN_END)), 'robust': robustness(S, tf, ind, market, rng)}
        rows.append(row)
        m, r = row['m'], row['robust']
        print(f"{sid:6s} n {m['n']:4d} exp {m['exp%']:+.2f}% [{r['exp_ci%'][0]:+.2f},{r['exp_ci%'][1]:+.2f}] ESS {r['ess']} PF {m['pf']} "
              f"alpha {m['alpha_exp%']} cek {row['m_check'].get('exp%')} | overlap {r['overlap%']}% same {r['same_ticker_overlap%']}% "
              f"conc {r['avg_concurrent']}/{r['max_concurrent']} reject {r['rejection%']}% cap {r['capital_use%']}% top5- {r['exp_without_top5%']} final~{r['final_signals_est']}", flush=True)
    json.dump({'slots': SLOTS, 'setups': rows}, open(f'{out}/setup_stats.json', 'w'), ensure_ascii=False, indent=1)
    open(f'{out}/ringkasan_setup.html', 'w').write(page(rows))
