"""The drill-down page of one setup (drill.py's JSON): the summary, the score model, the rules found and checked, and the value
map of every indicator, side by side on every timeframe, searchable. Aggregates only (no ticker or date).
  python3 -I drill_page.py DRILL_JSON OUT_HTML"""
import json, sys

TFN = {'1h': '1 jam', '4h': '4 jam', '1D': 'Harian', 'D': 'Harian (flow)', '1W': 'Mingguan', 'setup': 'Setup / pasar'}
d = json.load(open(sys.argv[1]))
s = d['summary']
page = """<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Drill-down __ID__</title><style>
body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:1100px;margin:0 auto;padding:20px 16px 80px}
h1{font-size:20px;margin:0 0 6px}h2{font-size:17px;margin:28px 0 6px}p{color:#555;margin:4px 0 10px}
table{border-collapse:collapse;width:100%;background:#fff;margin:6px 0 14px}th,td{border-bottom:1px solid #eee;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#f3f3f3;font-weight:600}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.pos{color:#0a7d55}.neg{color:#c0392b}.tag{display:inline-block;padding:1px 6px;border-radius:4px;font-size:12px}.ok{background:#e6f6ee;color:#0a7d55}.no{background:#fdecea;color:#c0392b}
input{font:inherit;padding:8px 10px;border:1px solid #ccc;border-radius:8px;width:100%;box-sizing:border-box;margin:6px 0 10px}
.card{background:#fff;border:1px solid #e6e6e6;border-radius:8px;padding:10px 12px;margin:8px 0}.card h3{font-size:14px;margin:0 0 6px}
.grid{display:grid;grid-template-columns:110px repeat(6,1fr);gap:3px;font-size:12px}.cell{padding:4px;border-radius:4px;text-align:center;font-variant-numeric:tabular-nums}
.lab{font-weight:600;align-self:center}.sub{color:#777;font-size:11px}</style></head><body><main>
<h1>Drill-down __ID__ · __NAME__</h1>
<p>Data latihan saja (sebelum Juli 2025). <b>Works</b> = close mencapai 2R sebelum close di bawah risk. <b>Alpha</b> = % works dikurangi % works candle acak
dengan kondisi sama (struktur, oversold, kedalaman, volatilitas). <b>Cari</b> = __DISC__, <b>cek</b> = __CHECK__: temuan dicari di bagian cari
lalu diperiksa di bagian cek, yang belum pernah dipakai untuk mencari.</p>
<table><tr><th>Sinyal</th><th>Cari / cek</th><th>Works</th><th>Candle acak</th><th>Alpha cari</th><th>Alpha cek</th></tr>
<tr><td class="n">__N__</td><td class="n">__ND__ / __NC__</td><td class="n">__W__%</td><td class="n">__C__%</td><td class="n">__AD__</td><td class="n">__AC__</td></tr></table>
<h2>1. Model skor (semua ciri sekaligus)</h2>
<p>Model pohon (XGBoost) dilatih di bagian cari dari <b>semua</b> sinyal 1 jam, lalu dinilai di bagian cek. Kemampuan membedakan di populasi (AUC):
__AUC__ (0,5 = acak). Sinyal dibagi tiga menurut skornya:</p>__MODEL__
<p>Ciri yang paling dipakai model untuk sinyal __ID__ (arah: + berarti nilai lebih tinggi menaikkan peluang works, − menurunkan):</p>__SHAP__
<h2>2. Aturan kombinasi (kedalaman ditentukan data)</h2>
<p>Dicari di bagian cari: ciri ditambah satu per satu selama sisa sinyal ≥ 50 dan alpha naik ≥ 2 poin; ciri yang bergerak bersama ciri yang sudah ada
tidak ditambah. __TRIED__ kondisi dicoba, jadi alpha bagian cari terangkat kebetulan: lihat kolom cek. Aturan yang memilih sinyal yang persis sama
digabung.</p>__RULES__
<h2>3. Peta nilai setiap indikator di setiap timeframe</h2>
<p>Nilai tiap ciri dibagi lima kelompok (kuintil) atau per keadaan. Sel: alpha, % works dan jumlah sinyal; angka kecil = alpha di bagian cek.
<b>Warna</b> = dibanding alpha rata-rata setup (__BASEA__): hijau = rentang yang menambah kekuatan setup, merah = melemahkan.
Garis harga dalam ATR terhadap close, volume terhadap rata-rata 20 candle. Diurutkan dari ciri yang paling membedakan; cari nama indikator di bawah.</p>
<input id="q" placeholder="Cari indikator, misalnya Stochastic, RSI, EMA 26, Broker Strength, struktur ..."><div id="map"></div>
<script>const MAP=__MAPJSON__,TFN=__TFN__;
const groups={};for(const f of MAP){(groups[f.group]=groups[f.group]||[]).push(f)}
const G=Object.values(groups).map(fs=>({fs,spread:Math.max(...fs.map(f=>f.spread)),label:fs[0].name.replace(/^[^:]*: /,'')}));
G.sort((a,b)=>b.spread-a.spread);
const BASE=__BASE__;
const col=a0=>{if(a0==null)return'#f3f3f3';const a=a0-BASE,t=Math.min(1,Math.abs(a)/20);return a>0?`rgba(10,157,110,${.12+.6*t})`:`rgba(214,40,40,${.12+.6*t})`};
function render(){const q=document.getElementById('q').value.toLowerCase();const out=[];let k=0;
 for(const g of G){if(q&&!g.fs.some(f=>f.name.toLowerCase().includes(q)))continue;if(++k>80)break;
  let h=`<div class="card"><h3>${g.label} <span class="sub">(beda terbesar ${g.spread} poin)</span></h3><div class="grid">`;
  const order=['1h','4h','1D','D','1W','setup'];g.fs.sort((a,b)=>order.indexOf(a.tf)-order.indexOf(b.tf));
  for(const f of g.fs){h+=`<div class="lab">${TFN[f.tf]||f.tf}</div>`;for(let i=0;i<6;i++){const b=f.bins[i];
   h+=b?`<div class="cell" style="background:${col(b.alpha)}" title="${b.bin}"><b>${b.alpha>0?'+':''}${b.alpha}</b><br>${b.works}% · ${b.n}<br><span class="sub">${b.bin}</span><br><span class="sub">cek ${b.alpha_check==null?'–':(b.alpha_check>0?'+':'')+b.alpha_check} (${b.n_check})</span></div>`:'<div></div>'}}
  out.push(h+'</div></div>')}
 document.getElementById('map').innerHTML=out.join('')||'<p>Tidak ada indikator dengan nama itu.</p>'}
document.getElementById('q').oninput=render;render();</script></main></body></html>"""


def sign(x):
    return '–' if x is None else f'{x:+.1f}'


mt = '<table><tr><th>Kelompok skor</th><th>Populasi: sinyal</th><th>works</th><th>alpha</th><th>__ID__: sinyal</th><th>works</th><th>alpha</th></tr>'
for a, b in zip(d['model']['populasi'], d['model']['setup']):
    mt += (f"<tr><td>{a['third']}</td><td class='n'>{a['n']}</td><td class='n'>{a['works']}%</td><td class='n'>{sign(a['alpha'])}</td>"
           f"<td class='n'>{b['n']}</td><td class='n'>{b['works']}%</td><td class='n'>{sign(b['alpha'])}</td></tr>")
mt += '</table>'
sh = '<table><tr><th>Ciri</th><th>Pengaruh rata-rata</th><th>Arah</th></tr>' + ''.join(
    f"<tr><td>{x['name']}</td><td class='n'>{x['mean_abs']:.3f}</td><td class='n {'pos' if (x['direction'] or 0) > 0 else 'neg'}'>"
    f"{'+' if (x['direction'] or 0) > 0 else '−'} ({x['direction']})</td></tr>" for x in d['model']['shap']) + '</table>'
rt = '<table><tr><th>Kondisi (di atas setup)</th><th>Cari: sinyal · works · alpha</th><th>Cek: sinyal · works · alpha</th><th></th></tr>'
for r in d['rules'][:20]:
    ok = r['alpha_check'] is not None and r['alpha_check'] > 0 and r['n_check'] >= 10
    rt += (f"<tr><td>{'<br>'.join('• ' + c for c in r['conditions'])}</td><td class='n'>{r['n_disc']} · {r['works_disc']}% · {sign(r['alpha_disc'])}</td>"
           f"<td class='n'>{r['n_check']} · {r['works_check']}% · {sign(r['alpha_check'])}</td>"
           f"<td><span class='tag {'ok' if ok else 'no'}'>{'bertahan' if ok else 'belum terbukti'}</span></td></tr>")
rt += '</table>'
html = (page.replace('__MODEL__', mt).replace('__SHAP__', sh).replace('__RULES__', rt)
        .replace('__MAPJSON__', json.dumps(d['map'], ensure_ascii=False)).replace('__TFN__', json.dumps(TFN))
        .replace('__BASE__', str(round((s['works'] - s['cmp']), 1))).replace('__BASEA__', f"{s['works'] - s['cmp']:+.1f}")
        .replace('__ID__', s['setup']).replace('__NAME__', s['name']).replace('__N__', str(s['n'])).replace('__ND__', str(s['n_disc']))
        .replace('__NC__', str(s['n_check'])).replace('__W__', str(s['works'])).replace('__C__', str(s['cmp']))
        .replace('__AD__', sign(s['alpha_disc'])).replace('__AC__', sign(s['alpha_check'])).replace('__AUC__', str(d['model']['auc_check_population']))
        .replace('__TRIED__', f"{s['conditions_tried']:,}".replace(',', '.'))
        .replace('__DISC__', 'sebelum ' + s['split']).replace('__CHECK__', s['split'] + ' sampai Juni 2025'))
open(sys.argv[2], 'w').write(html)
print('written', len(html) // 1000, 'KB')
