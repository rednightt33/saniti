"""The drill-down page of one setup (drill.py's JSON): the summary, the score model, the rules found and checked, and the value
map of every indicator, side by side on every timeframe, searchable. Aggregates only (no ticker or date). With the final
test's JSON (final_test.py run) every item gets its "uji akhir" result beside "cari" and "cek", and a section on top says
what held.
  python3 -I drill_page.py DRILL_JSON OUT_HTML [FINAL_JSON SETUP_STATS_JSON]   (setup_stats.py's file: the training numbers of
  the other setups the final test measured, H1a+)"""
import json, sys
import pandas as pd

TFN = {'1h': '1 jam', '4h': '4 jam', '1D': 'Harian', 'D': 'Harian (flow)', '1W': 'Mingguan', 'setup': 'Setup / pasar'}
d = json.load(open(sys.argv[1]))
s = d['summary']
FIN = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else None
ALLW = 'semua' if 'period' in d['summary'] else 'semua (latihan)'      # the merged process drills on all the data
TFL = {'1h': '1 jam', '4h': '4 jam', '1D': 'harian'}[d['summary'].get('tf', '1h')]     # the setup's own timeframe
TRAIN_STATS = {r['id']: r['m'] for r in json.load(open(sys.argv[4]))['setups']} if len(sys.argv) > 4 else {}
TRAIN_STATS[s['setup']] = s['m_all']


def th(n):
    return f'{n:,}'.replace(',', '.')
if FIN:      # the final result of each value-map cell beside its training numbers (the same groups, frozen)
    for m0, mf in zip(d['map'], FIN['map']):
        for b, bf in zip(m0['bins'], mf['bins']): b['fin'] = {'n': bf['n'], 'aexp': bf['aexp'], 'exp': bf['exp'], 'works': bf['works']}
page = """<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Drill-down __ID__</title><style>
body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:1100px;margin:0 auto;padding:20px 16px 80px}
h1{font-size:20px;margin:0 0 6px}h2{font-size:17px;margin:28px 0 6px}p{color:#555;margin:4px 0 10px}
table{border-collapse:collapse;width:100%;background:#fff;margin:6px 0 14px}th,td{border-bottom:1px solid #eee;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#f3f3f3;font-weight:600}details{margin:4px 0 2px}summary{cursor:pointer;color:#555}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.pos{color:#0a7d55}.neg{color:#c0392b}.tag{display:inline-block;padding:1px 6px;border-radius:4px;font-size:12px}.ok{background:#e6f6ee;color:#0a7d55}.no{background:#fdecea;color:#c0392b}
input{font:inherit;padding:8px 10px;border:1px solid #ccc;border-radius:8px;width:100%;box-sizing:border-box;margin:6px 0 10px}
.card{background:#fff;border:1px solid #e6e6e6;border-radius:8px;padding:10px 12px;margin:8px 0}.card h3{font-size:14px;margin:0 0 6px}
.grid{display:grid;grid-template-columns:110px repeat(6,1fr);gap:3px;font-size:12px}.cell{padding:4px;border-radius:4px;text-align:center;font-variant-numeric:tabular-nums}
.lab{font-weight:600;align-self:center}.sub{color:#777;font-size:11px}.ov{font-size:12px;color:#444;margin:-6px 0 8px}.fin{font-size:11px;color:#1a1a1a}.fbox{background:#fff;border:2px solid #1a1a1a;border-radius:8px;padding:10px 14px;margin:10px 0 16px}
select{font:inherit;padding:6px 8px;border:1px solid #ccc;border-radius:8px}</style></head><body><main>
<h1>Drill-down __ID__ · __NAME__</h1>__FINAL__
<p>__DATA__ <b>Works</b> = close mencapai 2R sebelum close di bawah risk. <b>Alpha</b> = % works dikurangi % works candle acak
dengan kondisi sama (struktur, oversold, kedalaman, volatilitas). <b>Cari</b> = __DISC__, <b>cek</b> = __CHECK__: temuan dicari di bagian cari
lalu diperiksa di bagian cek, yang belum pernah dipakai untuk mencari.</p>
<p><b>Cara baca metrik.</b> Win rate = % trade yang works (rentang = kisaran wajarnya untuk jumlah sinyal itu). Rata untung / rugi = hasil
rata-rata trade yang works / gagal, keluar di close penentu, sesudah biaya 0,4%. Payoff = rata untung ÷ rata rugi. <b>Expectancy</b> = hasil
rata-rata semua trade sesudah biaya (yang terpenting). Profit factor = total untung ÷ total rugi (di atas 1,5 bagus). Alpha expectancy =
expectancy dikurangi expectancy candle acak dengan kondisi sama. Hold = hari bursa sampai trade selesai. <b>Rentang 95% expectancy</b> =
kisaran wajar expectancy (tanggal sinyal diambil ulang 2.000 kali; hijau bila seluruh rentang di atas nol). Baris <b>Tumpang-tindih</b> di bawah
setiap tabel: berapa tanggal berbeda, ESS (sinyal yang setara independen), trade yang terbuka bersamaan, posisi bersamaan, dan sinyal yang
tertolak bila modal dibatasi 10 posisi masing-masing 10%.</p>
<table>__MHEAD____MALL____MDISC____MCHECK__</table>__OLAP__
<table>__RHEAD____RALL____RDISC____RCHECK__</table>
<p><b>Keyakinan dan tumpang-tindih (__ALLDATA__).</b> Rentang 95% expectancy: tanggal sinyal diambil ulang 2.000 kali (sinyal satu hari diambil
bersama). ESS = jumlah sinyal yang setara independen. Overlap = trade yang terbuka bersamaan dengan trade lain. Modal: semua sinyal diambil
berurutan dengan 10 posisi masing-masing 10% modal; sinyal yang datang saat 10 posisi penuh ditolak.</p>__ROBUST__
<h2>1. Model skor (semua ciri sekaligus)</h2>
<p>Model pohon (XGBoost) dilatih di bagian cari dari <b>semua</b> sinyal __TFNAME__, lalu dinilai di bagian cek. Kemampuan membedakan di populasi (AUC):
__AUC__ (0,5 = acak). Sinyal dibagi tiga menurut skornya:</p>__MODEL__
<p>Ciri yang paling dipakai model untuk sinyal __ID__ (arah: + berarti nilai lebih tinggi menaikkan peluang works, − menurunkan):</p>__SHAP__
<h2>2. Aturan kombinasi (kedalaman ditentukan data)</h2>
<p>Dicari di bagian cari: ciri ditambah satu per satu selama sisa sinyal ≥ 50 dan alpha naik ≥ 2 poin; ciri yang bergerak bersama ciri yang sudah ada
tidak ditambah. __TRIED__ kondisi dicoba, jadi alpha bagian cari terangkat kebetulan: lihat kolom cek. Aturan yang memilih sinyal yang persis sama
digabung.</p>__RULES__
<h2>3. Peta nilai setiap indikator di setiap timeframe</h2>
<p>Nilai tiap ciri dibagi lima kelompok (kuintil) atau per keadaan. Sel: <b>alpha expectancy</b> (tebal), expectancy per trade, win rate dan
jumlah sinyal, rentang nilai, dan alpha expectancy di bagian cek (angka kecil). <b>Warna</b> = dibanding alpha expectancy rata-rata setup
(__BASEA__): hijau = rentang yang menambah kekuatan setup, merah = melemahkan.
Garis harga dalam ATR terhadap close, volume terhadap rata-rata 20 candle. Diurutkan dari ciri yang paling membedakan; cari nama indikator di bawah.</p>
__COLOUR__<input id="q" placeholder="Cari indikator, misalnya Stochastic, RSI, EMA 26, Broker Strength, struktur ..."><div id="map"></div>
<script>const MAP=__MAPJSON__,TFN=__TFN__;
const groups={};for(const f of MAP){(groups[f.group]=groups[f.group]||[]).push(f)}
const G=Object.values(groups).map(fs=>({fs,spread:Math.max(...fs.map(f=>f.spread)),label:fs[0].name.replace(/^[^:]*: /,'')}));
G.sort((a,b)=>b.spread-a.spread);
const BASE=__BASE__,FBASE=__FBASE__;let FC=false;
const col=(a0,b)=>{if(a0==null)return'#f3f3f3';const a=a0-b,t=Math.min(1,Math.abs(a)/3);return a>0?`rgba(10,157,110,${.12+.6*t})`:`rgba(214,40,40,${.12+.6*t})`};
function render(){const q=document.getElementById('q').value.toLowerCase();const out=[];let k=0;
 for(const g of G){if(q&&!g.fs.some(f=>f.name.toLowerCase().includes(q)))continue;if(++k>80)break;
  let h=`<div class="card"><h3>${g.label} <span class="sub">(beda terbesar ${g.spread} poin)</span></h3><div class="grid">`;
  const order=['1h','4h','1D','D','1W','setup'];g.fs.sort((a,b)=>order.indexOf(a.tf)-order.indexOf(b.tf));
  for(const f of g.fs){h+=`<div class="lab">${TFN[f.tf]||f.tf}</div>`;for(let i=0;i<6;i++){const b=f.bins[i];
   const p=v=>v==null?'–':(v>0?'+':'')+v.toFixed(2).replace('.',',')+'%';
   const fb=b&&b.fin,fv=fb&&fb.n>=10?fb.aexp:null;
   h+=b?`<div class="cell" style="background:${FC?col(fv,FBASE):col(b.aexp,BASE)}" title="${b.bin}"><b>${p(b.aexp)}</b><br>exp ${p(b.exp)}<br>${b.works}% · ${b.n}<br><span class="sub">${b.bin}</span><br><span class="sub">cek ${p(b.aexp_check)} (${b.n_check})</span>${fb?`<br><b class="fin">akhir ${fb.n?p(fb.aexp):'–'} (${fb.n})</b>`:''}</div>`:'<div></div>'}}
  out.push(h+'</div></div>')}
 document.getElementById('map').innerHTML=out.join('')||'<p>Tidak ada indikator dengan nama itu.</p>'}
document.getElementById('q').oninput=render;const cs=document.getElementById('colour');if(cs)cs.onchange=()=>{FC=cs.value==='akhir';render()};render();</script></main></body></html>"""


def f(x, nd=1, pct=False, plus=False):
    if x is None: return '–'
    t = f'{x:+.{nd}f}' if plus else f'{x:.{nd}f}'
    return t.replace('.', ',') + ('%' if pct else '')


def ci(rb):
    """the 95% interval of the expectancy (metrics.boot_ci), marked when its lower end is above zero"""
    if not rb or not rb.get('exp_ci%'): return '–'
    lo, hi = rb['exp_ci%']
    return f"<span class='{'pos' if lo > 0 else ''}'>{f(lo, 2, True, True)} s/d {f(hi, 2, True, True)}</span>"


def mrow(lab, m, rb=None):
    if not m or not m.get('n'): return f'<tr><td>{lab}</td><td colspan="12">tidak ada sinyal</td></tr>'
    return (f"<tr><td>{lab}</td><td class='n'>{m['n']}</td><td class='n'>{f(m['win%'])}% <span class='sub'>({f(m['win_lo%'], 0)}–{f(m['win_hi%'], 0)})</span></td>"
            f"<td class='n pos'>{f(m['avg_win%'], 1, True, True)}</td><td class='n neg'>{f(m['avg_loss%'], 1, True, True)}</td><td class='n'>{f(m['payoff'], 2)}</td>"
            f"<td class='n'><b>{f(m['exp%'], 2, True, True)}</b></td><td class='n'>{ci(rb)}</td><td class='n'>{f(m['pf'], 2)}</td><td class='n'>{f(m['alpha_exp%'], 2, True, True)}</td>"
            f"<td class='n'>{f(m['hold_days'], 1)}</td><td class='n'>{f(m['exp_per_day%'], 2, True, True)}</td><td class='n'>{f(m.get('per_month'), 1)}</td></tr>")


MHEAD = ("<tr><th></th><th>Sinyal</th><th>Win rate (rentang)</th><th>Rata untung</th><th>Rata rugi</th><th>Payoff</th><th>Expectancy / trade</th><th>Rentang 95% expectancy</th>"
         "<th>Profit factor</th><th>Alpha expectancy</th><th>Hold (hari)</th><th>Exp / hari</th><th>Sinyal / bulan</th></tr>")


def risk(lab, m):
    if not m or not m.get('n'): return ''
    yrs = ', '.join(f"{y}: {f(v, 2, True, True)}" for y, v in (m.get('exp_by_year%') or {}).items())
    dd10 = None if m.get('max_dd%') is None else m['max_dd%'] / 10
    return (f"<tr><td>{lab}</td><td class='n'>{m['max_loss_streak']}</td><td class='n'>{f(dd10, 1, True)}</td><td class='n'>{f(m['worst%'], 1, True, True)}</td>"
            f"<td class='n'>{f(m['top5_share%'], 0, True)}</td><td>{yrs}</td><td class='n'>{f(m['stocks_pos%'], 0, True)}</td></tr>")


RHEAD = ("<tr><th></th><th>Rugi beruntun terpanjang</th><th>Drawdown terdalam (tiap trade 10% modal)</th><th>Trade terburuk</th>"
         "<th>Untung dari 5 trade terbaik</th><th>Expectancy per tahun</th><th>Saham positif</th></tr>")


def olap(parts):
    """the trade-overlap summary of an item, one line per part (metrics.robustness)"""
    out = []
    for lab, m, rb in parts:
        if not rb or not m or not m.get('n'): continue
        out.append(f"<b>{lab}</b>: {m['n']} sinyal di {rb.get('unique_dates', '–')} tanggal, ESS {f(rb.get('ess'), 0)}; overlap {f(rb.get('overlap%'), 0, True)} "
                   f"(saham sama {f(rb.get('same_ticker_overlap%'), 0, True)}); posisi bersamaan rata {f(rb.get('avg_concurrent'), 1)} / maks {rb.get('max_concurrent', '–')}; "
                   f"ditolak {f(rb.get('rejection%'), 0, True)}, modal terpakai {f(rb.get('capital_use%'), 0, True)}; tanpa 5 terbaik {f(rb.get('exp_without_top5%'), 2, True, True)}")
    return f"<p class='ov'>Tumpang-tindih · {' · '.join(out)}</p>" if out else ''


def sign(x):
    return '–' if x is None else f'{x:+.1f}'


mt = (f'<p><b>Populasi {TFL}, bagian cek:</b></p><table>' + MHEAD + ''.join(mrow(a['third'], a['m'], a.get('robust')) for a in d['model']['populasi']) + '</table>'
      + olap([(a['third'], a['m'], a.get('robust')) for a in d['model']['populasi']]))
mt += (f"<p><b>Sinyal {d['summary']['setup']}, bagian cek:</b></p><table>" + MHEAD + ''.join(mrow(b['third'], b['m'], b.get('robust')) for b in d['model']['setup']) + '</table>'
       + olap([(b['third'], b['m'], b.get('robust')) for b in d['model']['setup']]))
if FIN:
    mt += (f"<p><b>Uji akhir</b> (model dan batas sepertiga dibekukan dari latihan). AUC populasi di uji akhir: {FIN['model']['auc_final_population']}.</p>"
           '<p><b>Populasi 1 jam, uji akhir:</b></p><table>' + MHEAD + ''.join(mrow(a['third'], a['m']) for a in FIN['model']['populasi']) + '</table>'
           f"<p><b>Sinyal {d['summary']['setup']}, uji akhir:</b></p><table>" + MHEAD + ''.join(mrow(b['third'], b['m']) for b in FIN['model']['setup']) + '</table>')
sh = '<table><tr><th>Ciri</th><th>Pengaruh rata-rata</th><th>Arah</th></tr>' + ''.join(
    f"<tr><td>{x['name']}</td><td class='n'>{x['mean_abs']:.3f}</td><td class='n {'pos' if (x['direction'] or 0) > 0 else 'neg'}'>"
    f"{'+' if (x['direction'] or 0) > 0 else '−'} ({x['direction']})</td></tr>" for x in d['model']['shap']) + '</table>'
rt = ''
for i, r in enumerate(d['rules'][:20], 1):
    mc = r['m_check']
    ok = mc.get('n', 0) >= 20 and (mc.get('exp%') or 0) > 0 and (mc.get('alpha_exp%') or 0) > 0
    tag = 'bertahan' if ok else ('sampel cek kurang' if mc.get('n', 0) < 20 else 'tidak bertahan')
    fr = FIN['rules'][i - 1] if FIN else None
    ftag = '' if not fr else (f" <span class='tag {'ok' if fr['label'] == 'bertahan' else 'no'}'>uji akhir: {fr['label']}</span>"
                             + ('' if fr['above_H1a'] is None else f" <span class='sub'>{'di atas' if fr['above_H1a'] else 'tidak di atas'} H1a sendiri di uji akhir</span>"))
    rt += (f"<div class='card'><h3>Aturan {i} <span class='tag {'ok' if ok else 'no'}'>{tag}</span>{ftag}</h3>"
           f"<p>{'<br>'.join('• ' + c for c in r['conditions'])}</p><table>{MHEAD}{mrow('cari', r['m_disc'], r.get('r_disc'))}{mrow('cek', r['m_check'], r.get('r_check'))}{mrow('<b>uji akhir</b>', fr['m']) if fr else ''}</table>"
           f"{olap([('cari', r['m_disc'], r.get('r_disc')), ('cek', r['m_check'], r.get('r_check'))])}"
           f"<details><summary>Risiko dan ketahanan</summary><table>{RHEAD}{risk('cari', r['m_disc'])}{risk('cek', r['m_check'])}{risk('uji akhir', fr['m']) if fr else ''}</table></details></div>")
def final_section():
    """what held in the final test: the setups, the model, the rules and the value map, each against chance"""
    c, ch = FIN['counts'], FIN['chance']
    rows = ''
    for sid, st in FIN['setups'].items():
        mm, rb_ = st['m'], st['robust']; tr = TRAIN_STATS.get(sid) or {}
        rows += (f"<tr><td><b>{sid}</b></td><td><span class='tag {'ok' if st['label'].startswith('bertahan') else 'no'}'>{st['label']}</span></td>"
                 f"<td class='n'>{mm['n']}</td><td class='n'>{f(mm['win%'])}%</td><td class='n'><b>{f(mm['exp%'], 2, True, True)}</b> <span class='sub'>(latihan {f(tr.get('exp%'), 2, True, True)})</span></td>"
                 f"<td class='n'>{f(rb_.get('exp_ci%', [None])[0], 2, True, True)} s/d {f(rb_.get('exp_ci%', [None, None])[1], 2, True, True)}</td>"
                 f"<td class='n'>{f(mm['alpha_exp%'], 2, True, True)} <span class='sub'>(latihan {f(tr.get('alpha_exp%'), 2, True, True)})</span></td>"
                 f"<td class='n'>{f(mm['cmp_exp%'], 2, True, True)}</td><td class='n'>{f(mm['pf'], 2)}</td><td class='n'>{f(rb_.get('exp_without_top5%'), 2, True, True)}</td>"
                 f"<td class='n'>{f(rb_.get('ess'), 0)}</td></tr>")
    thirds = FIN['model']['setup']
    lab = ch['rules_labels']; ra = ch['rules_above_H1a']; mo = ch['map_rows_order_held']; mc = ch['map_cells_same_side']
    return (f"<div class='fbox'><h2 style='margin-top:0'>Hasil uji akhir (1 Juli 2025 – {FIN.get('end_of_data', '16 Desember 2026')})</h2>"
            f"<p>Semua isi halaman ini dibekukan dari data latihan (signals/pullback/results/lock_final_H1a.json, di-commit sebelum periode akhir dibaca), "
            f"lalu diukur sekali di periode akhir. Sinyal 1 jam di periode akhir: {th(c['signals'])} (masuk {th(c['entered'])}, selesai {th(c['resolved'])}, "
            f"belum selesai {c['unresolved']} disisihkan). Label: <b>bertahan</b> = ≥ 20 sinyal, expectancy &gt; 0 dan alpha &gt; 0; <b>kuat</b> = batas bawah "
            f"rentang 95% juga &gt; 0.</p>" +
            '<table><tr><th>Setup</th><th>Label</th><th>Sinyal</th><th>Win rate</th><th>Expectancy</th><th>Rentang 95%</th><th>Alpha expectancy</th>'
            '<th>Exp. candle acak</th><th>Profit factor</th><th>Tanpa 5 terbaik</th><th>ESS</th></tr>' + rows + '</table>'
            f"<p><b>Model skor, sinyal {s['setup']} per sepertiga</b> (batas dari latihan): expectancy "
            + ' / '.join(f"{t['third'].replace('skor ', '')} {f(t['m'].get('exp%'), 2, True, True)} ({t['n']})" for t in thirds)
            + f". AUC populasi 1 jam {FIN['model']['auc_final_population']} (0,5 = acak).</p>"
            f"<p><b>Aturan 1–20:</b> {lab['bertahan']} bertahan, {lab['tidak bertahan']} tidak bertahan, {lab['tidak terbaca']} tidak terbaca. "
            f"Di atas H1a sendiri: {ra[0]} dari {ra[1]} (kalau kebetulan: separuh).</p>"
            f"<p><b>Peta nilai:</b> di {th(mo[0])} dari {th(mo[1])} baris ({f(100 * mo[0] / max(mo[1], 1), 0)}%) kelompok terbaik di latihan tetap di atas kelompok terburuk "
            f"di uji akhir (kalau kebetulan: 50%; baris saling terkait, jadi ini bukan {th(mo[1])} bukti terpisah). Per kotak: {th(mc[0])} dari {th(mc[1])} "
            f"({f(100 * mc[0] / max(mc[1], 1), 0)}%) berada di sisi setup yang sama seperti di latihan.</p></div>")


m = d['summary']
rb = m.get('robust') or {}
robust = ('<table><tr><th>Expectancy</th><th>Rentang 95%</th><th>ESS</th><th>Sinyal</th><th>Tanggal unik</th><th>Overlap</th><th>Overlap saham sama</th>'
          '<th>Posisi bersamaan rata / maks</th><th>Sinyal ditolak</th><th>Modal terpakai</th><th>Exp. sinyal yang diambil</th><th>Tanpa 5 terbaik</th>'
          + ('<th>Perkiraan sinyal uji akhir (18 bulan)</th>' if ALLW != 'semua' else '') + '</tr>'
          f"<tr><td class='n'><b>{f(m['m_all']['exp%'], 2, True, True)}</b></td><td class='n'>{f(rb.get('exp_ci%', [None])[0], 2, True, True)} s/d "
          f"{f(rb.get('exp_ci%', [None, None])[1], 2, True, True)}</td><td class='n'>{f(rb.get('ess'), 0)}</td><td class='n'>{m['m_all']['n']}</td>"
          f"<td class='n'>{rb.get('unique_dates', '–')}</td><td class='n'>{f(rb.get('overlap%'), 0, True)}</td><td class='n'>{f(rb.get('same_ticker_overlap%'), 0, True)}</td>"
          f"<td class='n'>{f(rb.get('avg_concurrent'), 1)} / {rb.get('max_concurrent', '–')}</td><td class='n'>{f(rb.get('rejection%'), 0, True)}</td>"
          f"<td class='n'>{f(rb.get('capital_use%'), 0, True)}</td><td class='n'>{f(rb.get('taken_exp%'), 2, True, True)}</td>"
          f"<td class='n'>{f(rb.get('exp_without_top5%'), 2, True, True)}</td>" + (f"<td class='n'>{rb.get('final_signals_est', '–')}</td>" if ALLW != 'semua' else '') + "</tr></table>")
fs = FIN['setups'][s['setup']] if FIN else None
page = (page.replace('__ROBUST__', robust).replace('__MHEAD__', MHEAD).replace('__RHEAD__', RHEAD)
        .replace('__MALL__', mrow(ALLW, m['m_all'], m.get('robust'))).replace('__MDISC__', mrow('cari', m['m_disc'], m.get('robust_disc')))
        .replace('__MCHECK__', mrow('cek', m['m_check'], m.get('robust_check')) + (mrow('<b>uji akhir</b>', fs['m'], fs['robust']) if fs else ''))
        .replace('__RALL__', risk(ALLW, m['m_all'])).replace('__RDISC__', risk('cari', m['m_disc']))
        .replace('__RCHECK__', risk('cek', m['m_check']) + (risk('uji akhir', fs['m']) if fs else '')))
page = page.replace('__OLAP__', olap([('cari', m['m_disc'], m.get('robust_disc')), ('cek', m['m_check'], m.get('robust_check'))]
                                     + ([('uji akhir', fs['m'], fs['robust'])] if fs else [])))
page = page.replace('__FINAL__', final_section() if FIN else '').replace('__COLOUR__', (
    '<p>Warna sel: <select id="colour"><option value="latihan">menurut latihan</option><option value="akhir">menurut uji akhir (sel dengan ≥ 10 sinyal)</option></select> '
    '· baris tebal kecil "akhir" = alpha expectancy di uji akhir (jumlah sinyal).</p>') if FIN else '')
def period_words(s):
    """Where the drill searched and checked, from the summary's own period (start, split, end); the old drills had none."""
    if 'period' not in s:
        return 'sebelum ' + s['split'], s['split'] + ' sampai Juni 2025', 'Data latihan saja (sebelum Juli 2025).'
    a, b, e = s['period']
    last = (pd.Timestamp(e) - pd.Timedelta(days=1)).strftime('%Y-%m-%d')
    return (f'{a} sampai sebelum {b}', f'{b} sampai {last}',
            f'Seluruh data ({a} sampai {last}): batas kelompok dari seluruh data, aturan dicari di bagian cari dan diperiksa di bagian cek.')
PER = period_words(s)
html = (page.replace('__MODEL__', mt).replace('__SHAP__', sh).replace('__RULES__', rt)
        .replace('__MAPJSON__', json.dumps(d['map'], ensure_ascii=False)).replace('__TFN__', json.dumps(TFN))
        .replace('__BASE__', str(s['m_all']['alpha_exp%'])).replace('__FBASE__', str(FIN['setups'][s['setup']]['m'].get('alpha_exp%') if FIN else 0)).replace('__BASEA__', f"{s['m_all']['alpha_exp%']:+.2f}%".replace('.', ','))
        .replace('__ID__', s['setup']).replace('__NAME__', s['name']).replace('__N__', str(s['n'])).replace('__ND__', str(s['n_disc']))
        .replace('__NC__', str(s['n_check'])).replace('__W__', str(s['works'])).replace('__C__', str(s['cmp']))
        .replace('__AD__', sign(s['alpha_disc'])).replace('__AC__', sign(s['alpha_check'])).replace('__AUC__', str(d['model']['auc_check_population']))
        .replace('__TRIED__', f"{s['conditions_tried']:,}".replace(',', '.'))
        .replace('__DISC__', PER[0]).replace('__CHECK__', PER[1]).replace('__DATA__', PER[2]).replace('__TFNAME__', TFL).replace('__ALLDATA__', 'semua data' if ALLW == 'semua' else 'semua data latihan'))
open(sys.argv[2], 'w').write(html)
print('written', len(html) // 1000, 'KB')
