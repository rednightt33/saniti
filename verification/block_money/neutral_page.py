"""Block money: the page on which the user marks the neutral list (sample.json of neutral.py, and refs.json when present).
One small inventory line per jump, numbered, the jump marked; two buttons per card; the answer as one line to copy.
The page holds market data: it is written to BLOCK_DIR and never to Git. Usage: BLOCK_DIR=... python3 neutral_page.py"""
import os, json, html
MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des']
def dstr(d, year=True): return f"{int(d[8:])} {MON[int(d[5:7]) - 1]}" + (f" {d[:4]}" if year else '')
def num(v, p=1): return f"{v:,.{p}f}".replace(',', '_').replace('.', ',').replace('_', '.')
def rp(v):
    a = abs(v)
    return f"Rp {num(a / 1e9, 1 if a >= 1e10 else 2)} miliar" if a >= 1e9 else f"Rp {num(a / 1e6, 0)} juta"
W, H, L, R, T, B = 320, 150, 6, 44, 8, 18
def chart(c):
    net = c['net']; n = len(net); cum = []; s = 0.0
    for v in net: s += v; cum.append(s / 1e9)
    pts = [0.0] + cum; lo, hi = min(pts), max(pts)
    if hi - lo < 1e-9: hi = lo + 1
    X = lambda i: L + i * (W - L - R) / n; Y = lambda v: T + (hi - v) / (hi - lo) * (H - T - B)
    js, je = c['js'], c['je']; up = c['A'] > 0; col = '#0e9f6e' if up else '#d92d20'
    line = ' '.join(f"{X(i):.1f},{Y(v):.1f}" for i, v in enumerate(pts)); seg = ' '.join(f"{X(i):.1f},{Y(pts[i]):.1f}" for i in range(js, je + 2))
    lab = lambda v: num(v, 1 if abs(hi - lo) >= 5 else 2)
    o = [f'<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="Garis inventory {html.escape(c["b"])} di {html.escape(c["t"])}">',
         f'<rect x="{X(js):.1f}" y="{T}" width="{max(X(je + 1) - X(js), 2):.1f}" height="{H - T - B}" fill="#fdf3d0"/>']
    if lo < 0 < hi: o.append(f'<line x1="{L}" x2="{W - R}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" stroke="#e4e4e7" stroke-width="1"/>')
    o += [f'<polyline points="{line}" fill="none" stroke="#18181b" stroke-width="1.5" stroke-linejoin="round"/>',
          f'<polyline points="{seg}" fill="none" stroke="{col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>',
          f'<text x="{W - R + 5}" y="{T + 9}" class="ax">{lab(hi)}</text>', f'<text x="{W - R + 5}" y="{H - B}" class="ax">{lab(lo)}</text>',
          f'<text x="{L}" y="{H - 4}" class="ax">{dstr(c["days"][0], False)}</text>', f'<text x="{W - R}" y="{H - 4}" class="ax" text-anchor="end">{dstr(c["days"][-1])}</text>', '</svg>']
    return ''.join(o)
def card(c):
    k = str(c['no']); up = c['A'] > 0; nd = c['je'] - c['js'] + 1
    when = dstr(c['d0']) if c['d0'] == c['d1'] else f"{dstr(c['d0'], c['d0'][:4] != c['d1'][:4])} – {dstr(c['d1'])} ({nd} hari)"
    return (f'<article class="card" data-k="{k}"><header><span class="no">{k}</span><span class="tk">{html.escape(c["t"])}</span><span class="br">{html.escape(c["b"])}</span></header>'
            f'<p class="what"><span class="{"up" if up else "dn"}">{"Beli" if up else "Jual"} {"+" if up else "−"}{rp(c["A"])}</span><span>{when}</span></p>{chart(c)}'
            f'<div class="btns"><button type="button" data-v="y" aria-pressed="false">Block money</button><button type="button" data-v="n" aria-pressed="false">Bukan</button></div></article>')
CSS = """
*{box-sizing:border-box}body{margin:0;font:14px/1.45 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#18181b;background:#fafafa}
main{max-width:1400px;margin:0 auto;padding:24px 20px 120px}h1{font-size:20px;margin:0 0 6px;font-weight:600}h2{font-size:15px;margin:28px 0 10px;font-weight:600}
.lead{margin:0 0 4px;color:#52525b;max-width:860px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin-top:14px}
.card{background:#fff;border:1px solid #e4e4e7;border-radius:8px;padding:10px 12px 12px;min-width:0}.card.y{border-color:#0e9f6e;box-shadow:inset 0 0 0 1px #0e9f6e}.card.n{border-color:#a1a1aa;background:#f4f4f5}
header{display:flex;align-items:baseline;gap:8px}.no{font-variant-numeric:tabular-nums;color:#6b6b6b;min-width:26px}.tk{font-weight:600}.br{margin-left:auto;font-weight:600;border:1px solid #d4d4d8;border-radius:4px;padding:0 6px}
.what{margin:2px 0 6px;color:#52525b;font-size:13px;font-variant-numeric:tabular-nums}.what span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.up{color:#087443}.dn{color:#b42318}svg{display:block;height:auto}.ax{font-size:10px;fill:#6b6b6b;font-variant-numeric:tabular-nums}
.btns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}button{font:inherit;height:36px;border:1px solid #d4d4d8;border-radius:6px;background:#fff;color:#18181b;cursor:pointer}
button:hover{background:#f4f4f5}button:focus-visible{outline:2px solid #6b6b6b;outline-offset:2px}.btns button[aria-pressed=true][data-v=y]{background:#087443;border-color:#087443;color:#fff}.btns button[aria-pressed=true][data-v=n]{background:#3f3f46;border-color:#3f3f46;color:#fff}
.bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #e4e4e7;padding:10px 20px}.bar .in{max-width:1400px;margin:0 auto;display:flex;gap:10px;align-items:center}
.bar label{color:#52525b;white-space:nowrap;font-variant-numeric:tabular-nums}.bar textarea{flex:1;min-width:0;height:40px;resize:none;font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;border:1px solid #d4d4d8;border-radius:6px;padding:4px 8px;color:#18181b}
.bar button{padding:0 14px;height:40px;background:#18181b;border-color:#18181b;color:#fff}.bar button:hover{background:#3f3f46}
@media (max-width:640px){.bar .in{flex-wrap:wrap}.bar textarea{flex-basis:100%;order:3}main{padding-bottom:170px}}
"""
JS = """
const cards=[...document.querySelectorAll('.card')],out=document.getElementById('out'),cnt=document.getElementById('cnt');
function show(){const y=[],n=[],u=[];cards.forEach(c=>{(c.classList.contains('y')?y:c.classList.contains('n')?n:u).push(c.dataset.k)});
 out.value='Block money: '+(y.join(', ')||'-')+' | Bukan: '+(n.join(', ')||'-')+(u.length?' | Belum: '+u.join(', '):'');cnt.textContent=(y.length+n.length)+' dari '+cards.length+' ditandai'}
cards.forEach(c=>c.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.v,on=c.classList.contains(v);c.classList.remove('y','n');if(!on)c.classList.add(v);
 c.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(c.classList.contains(x.dataset.v))));show()})));
document.getElementById('copy').addEventListener('click',e=>{out.select();const done=()=>{e.target.textContent='Tersalin';setTimeout(()=>e.target.textContent='Salin jawaban',1500)};
 (navigator.clipboard?navigator.clipboard.writeText(out.value).then(done,()=>{document.execCommand('copy');done()}):(document.execCommand('copy'),done()))});show();
"""
if __name__ == '__main__':
    os.chdir(os.environ['BLOCK_DIR']); s = json.load(open('sample.json')); refs = json.load(open('refs.json')) if os.path.exists('refs.json') else []
    span = f"{dstr(min(c['d0'] for c in s))} sampai {dstr(max(c['d1'] for c in s))}"
    page = ['<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Block money: tandai loncatan</title><style>', CSS, '</style></head><body><main>',
            '<h1>Block money: tandai loncatan</h1>',
            f'<p class="lead">{len(s)} loncatan net broker dari data harian papan Reguler, {span}, dipilih acak dan merata menurut besar loncatan, lama datar sesudahnya dan likuiditas saham, tanpa aturan lolos. Garis hitam adalah inventory kumulatif broker itu di saham tersebut (Rp miliar, mulai dari nol di tepi kiri): 60 sesi sebelum loncatan dan 40 sesi sesudahnya. Pita kuning dan garis tebal adalah loncatannya.</p>',
            '<p class="lead">Untuk tiap kartu, pilih Block money atau Bukan. Jawaban terkumpul di baris bawah; salin dan kirim ke saya.</p>',
            '<section class="grid">', ''.join(card(c) for c in s), '</section>']
    if refs: page += ['<h2>Contoh Anda sendiri (acuan)</h2><p class="lead">Loncatan terbesar dari dua contoh yang Anda tunjukkan. Tandai juga, supaya terlihat loncatan mana di dalamnya yang Anda anggap block money.</p><section class="grid">', ''.join(card(c) for c in refs), '</section>']
    page += ['</main><div class="bar"><div class="in"><label id="cnt" for="out"></label><textarea id="out" readonly aria-label="Jawaban untuk disalin"></textarea><button type="button" id="copy">Salin jawaban</button></div></div><script>', JS, '</script></body></html>']
    open('block-money-tandai.html', 'w').write(''.join(page)); print('written', len(s), 'cards +', len(refs), 'references,', os.path.getsize('block-money-tandai.html') // 1024, 'KB')
