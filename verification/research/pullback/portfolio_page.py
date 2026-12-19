"""The capital simulation of the dictionary in groups (portfolio.py's JSON with dictionary_groups.py's groups): the distribution of
the final capital of Rp 10 million, by the highest timeframe and IHSG use, and by win-rate and payoff bands, then every family.
  python3 -I portfolio_page.py DICT_DIR"""
import json, os, sys
SETUP = os.environ.get('SETUP', 'H1a'); TAG = SETUP.replace('+', '_plus')
import pandas as pd

out = sys.argv[1]
p = json.load(open(f'{out}/portfolio.json')); D = pd.DataFrame(p['rows'])
_k = pd.read_pickle(f'{out}/signals_full.pkl')['_key']       # the period the signals cover
BULAN = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split()
PERIOD = ' – '.join(f'{BULAN[int(k[5:7]) - 1]} {k[:4]}' for k in (_k.min(), _k.max()))
G = pd.read_csv(f'{out}/kelompok_{TAG}.csv')[['keluarga', 'tf_tertinggi', 'ihsg']]; G['family'] = G['keluarga'].str[1:].astype(int)
D = D.merge(G[['family', 'tf_tertinggi', 'ihsg']], on='family', how='left')
D['ember_win'] = pd.cut(D['win%'], [0, 50, 55, 60, 101], right=False, labels=['< 50%', '50–55%', '55–60%', '≥ 60%'])
D['ember_rr'] = pd.cut(D['payoff'], [0, 1.5, 2.0, 2.5, 99], right=False, labels=['< 1,5', '1,5–2', '2–2,5', '≥ 2,5'])
D['ember_modal'] = pd.cut(D['final'], [0, 1e7, 1.1e7, 1.2e7, 1.3e7, 1.4e7, 1.5e7, 1e9], right=False,
                          labels=['< 10 jt (rugi)', '10–11 jt', '11–12 jt', '12–13 jt', '13–14 jt', '14–15 jt', '≥ 15 jt'])
D.to_csv(f'{out}/modal_10jt_{TAG}.csv', index=False)
jt = lambda x: f'{x / 1e6:.2f}'.replace('.', ',') + ' jt'
pc = lambda x, nd=1: '–' if pd.isna(x) else f'{x:.{nd}f}'.replace('.', ',')
b = p['base']
h = ['<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Modal 10 juta per strategi</title><style>body{font:13px/1.45 Inter,system-ui,sans-serif;margin:0;'
     'background:#fafafa;color:#1a1a1a}main{padding:18px 16px 60px;max-width:1300px}h1{font-size:20px;margin:0 0 6px}h2{font-size:16px;margin:22px 0 6px}p{color:#444}'
     'table{border-collapse:collapse;background:#fff;margin:4px 0 10px}th,td{border-bottom:1px solid #eee;padding:5px 8px;text-align:left;vertical-align:top}'
     'th{background:#f3f3f3;font-weight:600}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}details{margin:4px 0}summary{cursor:pointer;font-weight:600}</style>'
     '</head><body><main><h1>Modal Rp 10 juta mengikuti setiap sinyal: ' + str(len(D)) + ' keluarga</h1>'
     '<p>Aturan: setiap sinyal dibeli 10% dari modal saat itu (kas + posisi terbuka pada harga beli), dibulatkan ke lot 100 lembar, maksimal 10 posisi; sinyal yang datang '
     'saat 10 posisi penuh atau terlalu mahal untuk 1 lot dilewati. Keluar sesuai label versi 3 (close ≥ 2R atau close di bawah low Candle 1, tanpa batas waktu), biaya 0,4%. '
     f'Periode {PERIOD}. <b>Acuan {SETUP} sendiri (semua sinyal):</b> modal akhir {jt(b["final"])}, {pc(b["cagr%"])}% per tahun, turun terdalam {pc(b["max_dd%"])}%, '
     f'{b["taken"]} trade diambil, {b["skip_full"]} dilewati karena penuh. <b>Catatan:</b> {len(D)} keluarga ini dipilih karena untung di data yang sama (saringan kualitas), jadi wajar '
     'semuanya untung di simulasi ini; turun terdalam dihitung dari modal yang sudah terealisasi (posisi terbuka tidak dinilai ulang), jadi turun sebenarnya bisa lebih dalam.</p>']
h.append('<h2>1. Sebaran modal akhir</h2><table><tr>' + ''.join(f'<th>{c}</th>' for c in D['ember_modal'].cat.categories) + '</tr><tr>'
         + ''.join(f"<td class='n'>{int((D['ember_modal'] == c).sum())}</td>" for c in D['ember_modal'].cat.categories) + '</tr></table>')
def grp(cols, title):
    h.append(f'<h2>{title}</h2><table><tr>' + ''.join(f'<th>{c}</th>' for c in cols) + '<th>Keluarga</th><th>Median modal akhir</th><th>Terendah</th><th>Tertinggi</th>'
             '<th>Median % per tahun</th><th>Median turun terdalam</th><th>Median trade diambil</th></tr>')
    for k, x in D.groupby(cols, observed=True):
        k = k if isinstance(k, tuple) else (k,)
        h.append('<tr>' + ''.join(f'<td>{v}</td>' for v in k) + f"<td class='n'>{len(x)}</td><td class='n'>{jt(x['final'].median())}</td><td class='n'>{jt(x['final'].min())}</td>"
                 f"<td class='n'>{jt(x['final'].max())}</td><td class='n'>{pc(x['cagr%'].median())}%</td><td class='n'>{pc(x['max_dd%'].median())}%</td><td class='n'>{int(x['taken'].median())}</td></tr>")
    h.append('</table>')
grp(['tf_tertinggi', 'ihsg'], '2. Per timeframe tertinggi dan IHSG')
grp(['ember_win', 'ember_rr'], '3. Per win rate dan RR (rata untung ÷ rata rugi)')
h.append('<h2>4. Semua keluarga (urut modal akhir)</h2><table><tr><th>Keluarga</th><th>Syarat (ditambahkan ke ' + SETUP + ')</th><th>TF tertinggi</th><th>IHSG</th><th>Sinyal</th><th>Diambil</th>'
         '<th>Win rate</th><th>RR</th><th>Expectancy</th><th>Modal akhir</th><th>% per tahun</th><th>Turun terdalam</th><th>Rugi beruntun</th><th>Bulan positif</th></tr>')
for _, r in D.sort_values('final', ascending=False).iterrows():
    h.append(f"<tr><td>K{r['family']}</td><td>{r['desc']}</td><td>{r['tf_tertinggi']}</td><td>{r['ihsg']}</td><td class='n'>{r['n']}</td><td class='n'>{r['taken']}</td>"
             f"<td class='n'>{pc(r['win%'])}%</td><td class='n'>{pc(r['payoff'], 2)}</td><td class='n'>+{pc(r['exp%'], 2)}%</td><td class='n'><b>{jt(r['final'])}</b></td>"
             f"<td class='n'>{pc(r['cagr%'])}%</td><td class='n'>{pc(r['max_dd%'])}%</td><td class='n'>{r['loss_streak']}</td><td class='n'>{pc(r['months_pos%'], 0)}%</td></tr>")
h.append('</table></main></body></html>')
open(f'{out}/modal_10jt_{TAG}.html', 'w').write('\n'.join(h))
print(D.groupby(['ember_win', 'ember_rr'], observed=True)['final'].agg(['size', 'median', 'min', 'max']).round(0).to_string())
