"""One self-contained HTML page of the per-ticker signal rules and their dates, with each ticker's price and the signal
days marked (the user 2026-12-13: "tadi kamu sudah sempat share signal-signal, boleh saya minta HTML-nya dulu").
  python pa_signals_html.py PA_ROWS_PKL DATA_DIR OUT_HTML"""
import json, sys
import numpy as np, pandas as pd
R = pd.read_pickle(sys.argv[1]); D = sys.argv[2]; OUT = sys.argv[3]
MIN_N, MIN_WIN, MIN_AVG = 20, 0.60, 0.05
NICE = {'inst-F': 'Institusi-Asing', 'inst-D': 'Institusi-Domestik', 'retail-F': 'Ritel-Asing', 'retail-D': 'Ritel-Domestik'}
FN = {'none': 'Tanpa filter', 'SMA20': '> SMA20', 'SMA50': '> SMA50', 'SMA100': '> SMA100', 'SMA200': '> SMA200'}
order = list(FN)
R = R[R.cond != 'BASE (no BS)']
merged = {}
for h in (5, 10):
    col = f'f{h}'
    for (t, fl, cn), x in R.groupby(['ticker', 'filter', 'cond']):
        v = x[col].dropna()
        if len(v) >= MIN_N and (v > 0).mean() > MIN_WIN and v.mean() >= MIN_AVG:
            xs = x.loc[v.index].sort_values('date'); k = (t, h, cn, tuple(xs.date))
            m = merged.setdefault(k, {'ticker': t, 'h': h, 'cond': cn, 'filters': [], 'x': xs})
            m['filters'].append(fl)
rules = []
for i, m in enumerate(sorted(merged.values(), key=lambda m: (m['ticker'], m['h'], m['cond'], order.index(m['filters'][0])))):
    x = m['x']; v = x[f"f{m['h']}"]; g, k = m['cond'].split(' ')
    rules.append({'id': i, 'ticker': m['ticker'], 'h': m['h'], 'combo': NICE[g], 'cond': k,
                  'filter': ', '.join(FN[f] for f in sorted(m['filters'], key=order.index)),
                  'n': int(len(v)), 'win': round(float((v > 0).mean()), 4), 'avg': round(float(v.mean()), 4), 'med': round(float(v.median()), 4),
                  'first': str(x.date.min().date()), 'last': str(x.date.max().date()),
                  'n24': int((x.date >= '2024-01-01').sum()), 'avg24': round(float(v[x.date >= '2024-01-01'].mean()), 4) if (x.date >= '2024-01-01').any() else None,
                  'sig': [[str(d.date()), None if np.isnan(a) else round(float(a), 4), None if np.isnan(b) else round(float(b), 4)] for d, a, b in zip(x.date, x.f5, x.f10)]})
px = {}
for t in sorted({r['ticker'] for r in rules}):
    p = json.load(open(f'{D}/{t}/px.json')); df = pd.DataFrame(p['rows'], columns=p['columns'])
    df = df[df.date >= '2019-01-01']
    px[t] = [[r[0][:10], float(r[1]), float(r[2]), float(r[3]), float(r[4])] for r in df[['date', 'open', 'high', 'low', 'close']].values.tolist()]
data = json.dumps({'rules': rules, 'px': px}, separators=(',', ':'))
html = """<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Sinyal per saham · price action × Broker Strength</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--bg:#0f1115;--panel:#161a21;--line:#262c36;--text:#e6e9ef;--muted:#8b93a3;--pos:#26a69a;--neg:#ef5350;--acc:#5b8def}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:13px/1.45 Inter,system-ui,Segoe UI,Arial,sans-serif}
header{padding:16px 20px;border-bottom:1px solid var(--line)}h1{font-size:16px;margin:0 0 4px}header p{margin:0;color:var(--muted);max-width:1100px}
.warn{margin-top:8px;padding:8px 10px;border:1px solid #6b4f1d;background:#2a2112;color:#e9c46a;border-radius:6px;max-width:1100px}
main{display:grid;grid-template-columns:minmax(560px,1fr) minmax(520px,1.1fr);gap:16px;padding:16px 20px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden;display:flex;flex-direction:column;min-height:0}
.card h2{font-size:13px;margin:0;padding:10px 12px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center}
.ctl{display:flex;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line);flex-wrap:wrap}
select,input{background:#0f1115;color:var(--text);border:1px solid var(--line);border-radius:5px;padding:4px 6px;font:inherit}
.tbl{overflow:auto;max-height:calc(100vh - 210px)}table{border-collapse:collapse;width:100%}
th,td{padding:5px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--line)}th{position:sticky;top:0;background:#1b2029;color:var(--muted);font-weight:600;cursor:pointer;user-select:none}
td.l,th.l{text-align:left}tr.r:hover{background:#1c222c;cursor:pointer}tr.sel{background:#22304a}
.p{color:var(--pos)}.n{color:var(--neg)}.m{color:var(--muted)}
#chart{width:100%;height:340px;display:block}.legend{padding:6px 12px;color:var(--muted)}
.sum{padding:8px 12px;color:var(--muted)}
</style></head><body>
<header><h1>Sinyal per saham · price action buy × Broker Strength 50 hari × SMA</h1>
<p>Pemicu: close hari H &gt; high candle H−1, beli di open H+1. Syarat Broker Strength (FL56, semua papan) pada hari H: K1 = negatif tapi lebih tinggi dari 5 hari lalu; K2 = dari negatif (5 hari lalu) menjadi positif; K0 = dalam 5 candle sebelumnya di bawah rata-rata − 1 SD dari 120 hari. Aturan per saham lolos bila ≥ 20 sinyal, menang &gt; 60%, rata-rata ≥ 5% (holding 5 atau 10 hari, setelah biaya 0,4%). Data 2019-01-02 s.d. 2026-11-09.</p>
<div class="warn">Kandidat untuk dicek dengan mata, bukan sinyal terbukti: aturan dipilih dengan seluruh data. Saat dipilih hanya dengan data sampai 2023, aturan yang lolos rata-rata tidak bertahan di 2024–2026 (5 hari −2,0%, 10 hari −0,7%).</div></header>
<main>
<section class="card"><h2>Aturan yang lolos <span class="m" id="cnt"></span></h2>
<div class="ctl"><select id="fT"><option value="">Semua saham</option></select><select id="fH"><option value="">Holding 5 &amp; 10</option><option>5</option><option>10</option></select>
<select id="fC"><option value="">Semua kombinasi</option></select><input id="fQ" placeholder="Cari…" size="10"></div>
<div class="tbl"><table id="rt"><thead><tr>
<th class="l" data-k="ticker">Saham</th><th data-k="h">Holding</th><th class="l" data-k="combo">Kombinasi BS</th><th class="l" data-k="cond">Kondisi</th><th class="l" data-k="filter">Filter SMA</th>
<th data-k="n">Sinyal</th><th data-k="win">Menang</th><th data-k="avg">Rata-rata</th><th data-k="med">Median</th><th data-k="last">Terakhir</th><th data-k="n24">2024–26</th><th data-k="avg24">Rata 2024–26</th></tr></thead><tbody></tbody></table></div></section>
<section class="card"><h2 id="t2">Pilih aturan</h2><svg id="chart"></svg><div class="legend">▲ tanggal sinyal (hijau = return holding positif, merah = negatif). Harga skala log.</div>
<div class="sum" id="sum"></div><div class="tbl" style="max-height:calc(100vh - 640px);min-height:200px"><table id="st"><thead><tr><th class="l">Tanggal sinyal (H)</th><th>Return 5 hari</th><th>Return 10 hari</th></tr></thead><tbody></tbody></table></div></section>
</main>
<script>
const D=__DATA__;const pct=v=>v==null?'–':(v>0?'+':'')+(v*100).toFixed(1)+'%';const cls=v=>v==null?'m':v>0?'p':'n';
let sortK='ticker',sortD=1,cur=null;const $=s=>document.querySelector(s);
const tk=[...new Set(D.rules.map(r=>r.ticker))];tk.forEach(t=>$('#fT').insertAdjacentHTML('beforeend',`<option>${t}</option>`));
[...new Set(D.rules.map(r=>r.combo+' '+r.cond))].sort().forEach(c=>$('#fC').insertAdjacentHTML('beforeend',`<option>${c}</option>`));
function rows(){const t=$('#fT').value,h=$('#fH').value,c=$('#fC').value,q=$('#fQ').value.toLowerCase();
 return D.rules.filter(r=>(!t||r.ticker==t)&&(!h||r.h==h)&&(!c||r.combo+' '+r.cond==c)&&(!q||JSON.stringify([r.ticker,r.combo,r.cond,r.filter]).toLowerCase().includes(q)))
 .sort((a,b)=>{const x=a[sortK],y=b[sortK];return (x==null)-(y==null)||(x<y?-1:x>y?1:0)*sortD})}
function draw(){const R=rows();$('#cnt').textContent=`${R.length} aturan · ${new Set(R.map(r=>r.ticker)).size} saham`;
 $('#rt tbody').innerHTML=R.map(r=>`<tr class="r${cur&&cur.id==r.id?' sel':''}" data-id="${r.id}"><td class="l">${r.ticker}</td><td>${r.h} hari</td><td class="l">${r.combo}</td><td class="l">${r.cond}</td><td class="l">${r.filter}</td><td>${r.n}</td><td>${(r.win*100).toFixed(0)}%</td><td class="${cls(r.avg)}">${pct(r.avg)}</td><td class="${cls(r.med)}">${pct(r.med)}</td><td>${r.last}</td><td>${r.n24}</td><td class="${cls(r.avg24)}">${pct(r.avg24)}</td></tr>`).join('')}
document.querySelectorAll('#rt th').forEach(th=>th.onclick=()=>{const k=th.dataset.k;sortD=sortK==k?-sortD:1;sortK=k;draw()});
['#fT','#fH','#fC','#fQ'].forEach(s=>$(s).oninput=draw);
$('#rt tbody').onclick=e=>{const tr=e.target.closest('tr');if(!tr)return;cur=D.rules.find(r=>r.id==tr.dataset.id);draw();show()};
function show(){const r=cur,P=D.px[r.ticker];$('#t2').textContent=`${r.ticker} · ${r.combo} ${r.cond} · ${r.filter} · holding ${r.h} hari`;
 $('#sum').innerHTML=`${r.n} sinyal · menang ${(r.win*100).toFixed(0)}% · rata-rata <span class="${cls(r.avg)}">${pct(r.avg)}</span> · median <span class="${cls(r.med)}">${pct(r.med)}</span> · 2024–2026: ${r.n24} sinyal, <span class="${cls(r.avg24)}">${pct(r.avg24)}</span>`;
 $('#st tbody').innerHTML=r.sig.slice().reverse().map(s=>`<tr><td class="l">${s[0]}</td><td class="${cls(s[1])}">${pct(s[1])}</td><td class="${cls(s[2])}">${pct(s[2])}</td></tr>`).join('');
 const svg=$('#chart'),W=svg.clientWidth,H=340,m={l:52,r:10,t:10,b:22};const lo=Math.min(...P.map(p=>p[3])),hi=Math.max(...P.map(p=>p[2]));
 const x=i=>m.l+(W-m.l-m.r)*i/(P.length-1),y=v=>m.t+(H-m.t-m.b)*(Math.log(hi)-Math.log(v))/(Math.log(hi)-Math.log(lo));
 let s=`<rect width="${W}" height="${H}" fill="#161a21"/>`;const yrs={};P.forEach((p,i)=>{const yy=p[0].slice(0,4);if(!(yy in yrs))yrs[yy]=i});
 for(const [yy,i] of Object.entries(yrs))s+=`<line x1="${x(i)}" x2="${x(i)}" y1="${m.t}" y2="${H-m.b}" stroke="#262c36"/><text x="${x(i)+3}" y="${H-6}" fill="#8b93a3" font-size="10">${yy}</text>`;
 if('2024' in yrs)s+=`<line x1="${x(yrs['2024'])}" x2="${x(yrs['2024'])}" y1="${m.t}" y2="${H-m.b}" stroke="#e9c46a" stroke-dasharray="4 3"/>`;
 for(let k=0;k<5;k++){const v=Math.exp(Math.log(lo)+(Math.log(hi)-Math.log(lo))*k/4);s+=`<text x="4" y="${y(v)+3}" fill="#8b93a3" font-size="10">${v>=100?v.toFixed(0):v.toFixed(1)}</text>`}
 s+=`<path d="${P.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p[4]).toFixed(1)).join('')}" fill="none" stroke="#c9d1e0" stroke-width="1"/>`;
 const ix=Object.fromEntries(P.map((p,i)=>[p[0],i]));const h=r.h==5?1:2;
 r.sig.forEach(q=>{const i=ix[q[0]];if(i==null)return;const v=q[h],c=v==null?'#8b93a3':v>0?'#26a69a':'#ef5350',X=x(i),Y=y(P[i][3])+10;s+=`<path d="M${X} ${Y-7}L${X-5} ${Y+2}L${X+5} ${Y+2}Z" fill="${c}"><title>${q[0]} · 5 hari ${pct(q[1])} · 10 hari ${pct(q[2])}</title></path>`});
 svg.innerHTML=s}
draw();cur=D.rules.find(r=>r.ticker=='BULL')||D.rules[0];draw();show();window.onresize=()=>cur&&show();
</script></body></html>"""
open(OUT, 'w').write(html.replace('__DATA__', data)); print('wrote', OUT, len(rules), 'rules', round(len(html) / 1e3 + len(data) / 1e3), 'kB')
