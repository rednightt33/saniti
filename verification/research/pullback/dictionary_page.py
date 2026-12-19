"""The strategy dictionary page (dictionary.py's JSON): one row per family of setup details (setup details that pick nearly the
same signals, Jaccard >= 0.8), its leader's measures, its members on a click, sortable and filterable; every setup detail is in
the CSV beside it. Aggregates only (no ticker or date).
  python3 -I dictionary_page.py DICTIONARY_JSON OUT_HTML"""
import json, os, re, sys
SETUP = os.environ.get('SETUP', 'H1a')

d = json.load(open(sys.argv[1]))


def num(x):
    v = float(x)
    s = f'{v:.2f}' if abs(v) < 100 else f'{v:,.0f}'.replace(',', ' ')
    return s.replace('.', ',').replace(' ', '.').replace('-', '−')


def plain(s):
    """numbers of a description written as on the rest of the pages: a comma for decimals, no 6.58e+03"""
    # only numbers with a decimal point or an exponent: names such as "EMA 20", "1 jam", "kelompok 2" stay as written
    return re.sub(r'(?<![\w.])-?\d+(?:\.\d+(?:e[+-]\d+)?|e[+-]\d+)(?![\w])', lambda m: num(m.group(0)), s).replace(' – ', ' s/d ')


fams = {}
for r in d['details']:
    if r['family'] < 0: continue
    fams.setdefault(r['family'], []).append(r)


def pack(r):
    m, rb, cc = r['m'], r['robust'] or {}, r['conc']
    y = m.get('exp_by_year%') or {}
    # TEMPORARY flag until index price levels are scaled like a stock's (README "Batas"): a value-map cell of an index described
    # by a raw index level (thousands) marks a period of time, not a condition
    desc = plain(r['desc']) + (' <span class="tag" style="background:#fdecea;color:#c0392b">level IHSG mentah: penanda waktu</span>'
                               if r['kind'] == 'peta' and 'IHSG' in r['desc'] and 'e+0' in r['desc'] else '')
    return [r['id'], r['kind'], desc, r['n'], m.get('win%'), m.get('payoff'), m.get('exp%'), (rb.get('exp_ci%') or [None])[0],
            (rb.get('exp_ci%') or [None, None])[1], m.get('pf'), m.get('alpha_exp%'), y.get('2023'), y.get('2024'), y.get('2025'), y.get('2026'),
            rb.get('unique_dates'), cc['stocks'], cc['top3_share%'], rb.get('overlap%'), rb.get('avg_concurrent'), rb.get('max_concurrent'),
            rb.get('ess'), rb.get('rejection%'), rb.get('exp_without_top5%'), m.get('hold_days'), len(r['aliases'])]


rows = []
for f_, mem in fams.items():
    lead = next(r for r in mem if r['leader'])
    near = lead['near'] or {}
    rows.append({'f': f_, 'L': pack(lead), 'k': len(mem) + sum(len(r['aliases']) for r in mem), 'near': [near.get('family'), near.get('same_day%'), near.get('corr')],
                 'M': [pack(r) for r in sorted(mem, key=lambda r: -(r['m'].get('exp%') or -99)) if not r['leader']]})
base = next(r for r in d['details'] if r['kind'] == 'setup')
html = """<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kamus strategi __SETUP__</title><style>
body{font:13px/1.45 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{padding:18px 16px 60px}h1{font-size:20px;margin:0 0 6px}
p{color:#444;max-width:1200px;margin:4px 0 8px}.ctl{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:10px 0}input,select{font:inherit;padding:6px 8px;border:1px solid #ccc;border-radius:8px}
table{border-collapse:collapse;background:#fff;font-size:12.5px}th,td{border-bottom:1px solid #eee;padding:5px 7px;text-align:left;vertical-align:top}
th{background:#f3f3f3;font-weight:600;position:sticky;top:0;cursor:pointer;white-space:nowrap}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
td.d{min-width:320px;max-width:520px}.pos{color:#0a7d55}.neg{color:#c0392b}.sub{color:#777;font-size:11px}tr.fam:hover{background:#f7f9ff;cursor:pointer}
tr.mem td{background:#fbfbfb;font-size:12px}.tag{display:inline-block;padding:0 6px;border-radius:4px;font-size:11px;background:#eef2ff;color:#3346a8;margin-right:4px}
.base td{background:#fffbea}.more{margin:10px 0}</style></head><body><main>
<h1>Kamus strategi __SETUP__: semua setup detail, seluruh data</h1>
<p>Semua setup detail dari halaman drill __SETUP__ (aturan 1–20 dari setiap drill, sepertiga skor model, dan setiap kotak peta nilai), dengan batas nilai
persis seperti di halaman drill, diukur di 100 saham dan seluruh data 1 jam (__FIRST__ sampai __LAST__; __N__ sinyal __SETUP__ yang selesai). Tidak ada pembagian
cari/cek (keputusan user 2026-12-18). <b>Setup detail</b> = __SETUP__ ditambah syarat. <b>Keluarga</b> = setup detail yang memilih sinyal hampir sama
(Jaccard ≥ __J__: minimal __JP__% sinyalnya sama); satu baris per keluarga, diwakili pemimpinnya (anggota dengan sinyal terbanyak). Klik baris untuk anggotanya.
Setup detail yang memilih sinyal persis sama dihitung sekali (kolom Anggota menghitung semuanya). Daftar lengkap: <b>kamus_setup_detail.csv</b>.</p>
<p><b>Cara baca kolom.</b> Expectancy = hasil rata-rata per trade sesudah biaya 0,4%. Rentang 95% = kisaran wajar expectancy (hijau bila seluruhnya di atas nol).
RR = rata untung ÷ rata rugi. Alpha = expectancy dikurangi candle acak berkondisi sama. Kolom tahun = expectancy per tahun (sinyal tahun itu). Tanggal / saham =
jumlah tanggal dan saham berbeda; 3 saham = porsi sinyal dari 3 saham terbanyak. Overlap = trade yang terbuka bersamaan dengan trade lain. Posisi = posisi
terbuka bersamaan, rata dan maksimum. ESS = sinyal yang setara independen. Ditolak = sinyal yang tidak kebagian modal bila modal dibatasi 10 posisi × 10%.
<b>Paling bersamaan</b> = keluarga lain yang paling sering masuk di tanggal yang sama (porsi tanggal) dan korelasi jumlah sinyal hariannya.</p>
<div class="ctl"><label>Sinyal minimal <input id="min" type="number" value="__MIN__" style="width:70px"></label>
<label>Jenis <select id="kind"><option value="">semua</option><option value="aturan">aturan</option><option value="model">model</option><option value="peta">kotak peta nilai</option></select></label>
<label><input id="ci" type="checkbox"> hanya rentang 95% di atas nol</label>
<input id="q" placeholder="Cari indikator, misalnya IHSG, EMA 200, Stochastic, ADR ..." style="width:340px"><span id="cnt" class="sub"></span></div>
<table><thead><tr id="h"></tr></thead><tbody id="b"></tbody></table><div class="more"><button id="more">Tampilkan 200 lagi</button></div>
<script>
const R=__ROWS__,BASE=__BASE__;
const COLS=[['Keluarga',r=>r.f,0],['Setup detail (pemimpin)',r=>r.L[2],0],['Anggota',r=>r.k,1],['Sinyal',r=>r.L[3],1],['Win rate',r=>r.L[4],1],['RR',r=>r.L[5],1],
['Expectancy',r=>r.L[6],1],['Rentang 95%',r=>r.L[7],1],['PF',r=>r.L[9],1],['Alpha',r=>r.L[10],1],['2023',r=>r.L[11],1],['2024',r=>r.L[12],1],['2025',r=>r.L[13],1],['2026',r=>r.L[14],1],
['Tanggal',r=>r.L[15],1],['Saham',r=>r.L[16],1],['3 saham',r=>r.L[17],1],['Overlap',r=>r.L[18],1],['Posisi rata / maks',r=>r.L[19],1],['ESS',r=>r.L[21],1],['Ditolak',r=>r.L[22],1],
['Tanpa 5 terbaik',r=>r.L[23],1],['Hold (hari)',r=>r.L[24],1],['Paling bersamaan',r=>r.near[1],1]];
let sortK=6,dir=-1,lim=200,open=new Set();
const f=(x,nd=2,s=false)=>x==null?'–':((s&&x>0?'+':'')+x.toFixed(nd)).replace('.',',').replace('-','−');
const cls=x=>x==null?'':x>0?'pos':'neg';
function cells(L,extra){return `<td class="n">${L[3]}</td><td class="n">${f(L[4],1)}%</td><td class="n">${f(L[5])}</td><td class="n ${cls(L[6])}"><b>${f(L[6],2,true)}%</b></td>`+
 `<td class="n ${L[7]>0?'pos':''}">${f(L[7],2,true)} s/d ${f(L[8],2,true)}</td><td class="n">${f(L[9])}</td><td class="n ${cls(L[10])}">${f(L[10],2,true)}</td>`+
 [11,12,13,14].map(i=>`<td class="n ${cls(L[i])}">${f(L[i],2,true)}</td>`).join('')+
 `<td class="n">${L[15]??'–'}</td><td class="n">${L[16]}</td><td class="n">${f(L[17],0)}%</td><td class="n">${f(L[18],0)}%</td><td class="n">${f(L[19],1)} / ${L[20]??'–'}</td>`+
 `<td class="n">${f(L[21],0)}</td><td class="n">${f(L[22],0)}%</td><td class="n ${cls(L[23])}">${f(L[23],2,true)}</td><td class="n">${f(L[24],1)}</td>${extra}`}
function render(){const mn=+document.getElementById('min').value||0,kd=document.getElementById('kind').value,q=document.getElementById('q').value.toLowerCase(),ci=document.getElementById('ci').checked;
 let rs=R.filter(r=>r.L[3]>=mn&&(!kd||r.L[1]===kd)&&(!q||r.L[2].toLowerCase().includes(q)||r.M.some(m=>m[2].toLowerCase().includes(q)))&&(!ci||(r.L[7]!=null&&r.L[7]>0)));
 const g=COLS[sortK][1];rs.sort((a,b)=>{const x=g(a),y=g(b);if(x==null)return 1;if(y==null)return -1;return (x>y?1:x<y?-1:0)*dir});
 document.getElementById('cnt').textContent=`${rs.length} keluarga`;
 document.getElementById('h').innerHTML=COLS.map((c,i)=>`<th data-i="${i}">${c[0]}${i===sortK?(dir<0?' ▼':' ▲'):''}</th>`).join('');
 let h=`<tr class="base"><td>–</td><td class="d"><b>${BASE[2]}</b> <span class="sub">(acuan)</span></td><td class="n">–</td>${cells(BASE,'<td></td>')}</tr>`;
 for(const r of rs.slice(0,lim)){h+=`<tr class="fam" data-f="${r.f}"><td>K${r.f}</td><td class="d"><span class="tag">${r.L[1]}</span>${r.L[2]}</td><td class="n">${r.k}</td>${cells(r.L,`<td class="n">${r.near[0]==null?'–':'K'+r.near[0]+' · '+f(r.near[1],0)+'% · r '+f(r.near[2])}</td>`)}</tr>`;
  if(open.has(r.f))for(const m of r.M)h+=`<tr class="mem"><td></td><td class="d"><span class="tag">${m[1]}</span>${m[2]}${m[25]?` <span class="sub">(+${m[25]} sama persis)</span>`:''}</td><td></td>${cells(m,'<td></td>')}</tr>`}
 document.getElementById('b').innerHTML=h;document.getElementById('more').style.display=rs.length>lim?'':'none'}
document.getElementById('h').onclick=e=>{const i=+e.target.dataset.i;if(isNaN(i))return;if(i===sortK)dir=-dir;else{sortK=i;dir=-1}render()};
document.getElementById('b').onclick=e=>{const t=e.target.closest('tr.fam');if(!t)return;const k=+t.dataset.f;open.has(k)?open.delete(k):open.add(k);render()};
['min','kind','q','ci'].forEach(id=>document.getElementById(id).oninput=()=>{lim=200;render()});document.getElementById('more').onclick=()=>{lim+=200;render()};render();
</script></main></body></html>"""
html = (html.replace('__ROWS__', json.dumps(rows, ensure_ascii=False)).replace('__BASE__', json.dumps(pack(base), ensure_ascii=False))
        .replace('__N__', f"{d['signals']:,}".replace(',', '.')).replace('__J__', str(d['jaccard']).replace('.', ',')).replace('__JP__', str(int(100 * d['jaccard'])))
        .replace('__MIN__', '30').replace('__SETUP__', SETUP).replace('__FIRST__', 'Maret 2023').replace('__LAST__', d['end']))
open(sys.argv[2], 'w').write(html)
print('written', len(html) // 1000, 'KB,', len(rows), 'families')
