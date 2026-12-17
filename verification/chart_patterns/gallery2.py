"""EXEC-CHART-PATTERNS, the combined round (CP20 B): the user's own sample, one answer a picture, one copy at the end.

    python3 verification/chart_patterns/gallery2.py --out <file.html> [--round 2] [--per 3] [--seed 7]

From out/round<N>/ (sample2.ts): `--per` candidates of every pattern type at random, and six traps, in random order,
the pictures the verifiers see (cut at the breakout bar; with the program's lines, or plain). The answers come back as
"R2 w012=Y ..." (Y yes, N no, R unsure); the choice is written to out/round<N>/user_sample_key.json.

With `--ids w020,w118,... --tag R2b` the gallery shows exactly those pictures in that order (the pictures an analyst
asks the user about); the answers come back as "<tag> w020=Y ..." and the list goes to user_sample_key_<tag>.json."""
import argparse, base64, json, random
from pathlib import Path

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True); ap.add_argument('--round', default='2'); ap.add_argument('--per', type=int, default=3); ap.add_argument('--seed', type=int, default=7); ap.add_argument('--ids', default=''); ap.add_argument('--tag', default='')
a = ap.parse_args(); D = HERE / 'out' / f'round{a.round}'; K = json.loads((D / 'key.json').read_text())['items']
rnd = random.Random(a.seed); ids = sorted(i for i in K if i.startswith('w')); pick = []
for t in sorted({K[i]['type'] for i in ids}):
    pool = [i for i in ids if K[i]['type'] == t and K[i]['kind'] == 'candidate']; rnd.shuffle(pool); pick += pool[:a.per]
traps = [i for i in ids if K[i]['kind'] == 'trap']; rnd.shuffle(traps); pick += traps[:6]; rnd.shuffle(pick)
TAG = a.tag or f'R{a.round}'
if a.ids: pick = [i for i in a.ids.split(',') if i]; assert a.tag and all(i in K for i in pick), 'unknown id, or --tag missing'
(D / ('user_sample_key.json' if not a.ids else f'user_sample_key_{TAG}.json')).write_text(json.dumps([{'id': i, 'kind': K[i]['kind'], 'type': K[i]['type']} for i in pick], indent=1))
NAME = {'bullish_flag': 'Bullish Flag', 'bearish_flag': 'Bearish Flag', 'bullish_pennant': 'Bullish Pennant', 'bearish_pennant': 'Bearish Pennant',
        'bullish_tight_flag': 'Flag ketat (naik): tiang + satu koreksi', 'bearish_tight_flag': 'Flag ketat (turun): tiang + satu koreksi',
        'double_bottom': 'Double Bottom', 'double_top': 'Double Top', 'triple_bottom': 'Triple Bottom', 'triple_top': 'Triple Top',
        'inverse_head_and_shoulders': 'Inverse Head and Shoulders', 'head_and_shoulders': 'Head and Shoulders', 'cup_and_handle': 'Cup and Handle',
        'inverted_cup_and_handle': 'Inverted Cup and Handle', 'ascending_triangle_up': 'Ascending Triangle, breakout naik', 'ascending_triangle_down': 'Ascending Triangle, breakout turun',
        'descending_triangle_up': 'Descending Triangle, breakout naik', 'descending_triangle_down': 'Descending Triangle, breakout turun',
        'symmetrical_triangle_up': 'Symmetrical Triangle, breakout naik', 'symmetrical_triangle_down': 'Symmetrical Triangle, breakout turun',
        'rectangle_up': 'Rectangle, breakout naik', 'rectangle_down': 'Rectangle, breakout turun', 'falling_wedge': 'Falling Wedge (breakout naik)', 'rising_wedge': 'Rising Wedge (breakout turun)',
        'rally_base_rally': 'Rally-Base-Rally', 'drop_base_drop': 'Drop-Base-Drop', 'drop_base_rally': 'Drop-Base-Rally', 'rally_base_drop': 'Rally-Base-Drop'}
b64 = lambda f: base64.b64encode((D / 'verify' / f).read_bytes()).decode()
items = [{'id': i, 'name': NAME.get(K[i]['type'], K[i]['type'].replace('_', ' ')), 'lines': b64(f'{i}-lines.png'), 'plain': b64(f'{i}-plain.png')} for i in pick]
html = '''<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri putaran __R__</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}
button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}textarea{width:100%;box-sizing:border-box;height:110px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}
.done{background:#eefaf3;border-color:#9ad3b0}kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}.nm{font-size:16px;font-weight:600}</style></head><body><main>
<h1>Galeri putaran __R__: semua pola</h1><p>__N__ gambar dari data harga nyata (tanpa nama saham, tanggal atau harga). Chart berhenti di candle breakout. Garis hitam = garis pola menurut mesin; garis biru putus-putus = tiang, kaki atau jalur titik-titiknya; segitiga ungu = candle breakout.</p>
<div class="card"><div id="hd" style="color:#6b6b6b"></div><div class="nm" id="nm"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah ini pola tersebut yang layak (tanpa melihat hasilnya)?</div>
<div class="row"><button id="bY" class="grow">Ya<kbd>1</kbd></button><button id="bN" class="grow">Bukan<kbd>2</kbd></button><button id="bU" class="grow">Ragu<kbd>3</kbd></button></div>
<div class="row"><button id="vL">Dengan garis</button><button id="vP">Polos</button><span class="grow"></span><button id="pv">← Sebelumnya</button><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=__ITEMS__,KEY='cp-__TAG__-user';let A={},i=0,view='lines';const $=id=>document.getElementById(id);
try{A=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
function text(){return '__TAG__ '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · mesin menyebut ini:';$('nm').textContent=it.name;$('im').src='data:image/png;base64,'+it[view];
 for(const [b,v] of [['bY','Y'],['bN','N'],['bU','R']])$(b).classList.toggle('on',A[it.id]===v);$('vL').classList.toggle('on',view==='lines');$('vP').classList.toggle('on',view==='plain');
 $('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];$('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}view='lines';if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
$('bY').onclick=()=>ans('Y');$('bN').onclick=()=>ans('N');$('bU').onclick=()=>ans('R');$('vL').onclick=()=>{view='lines';show()};$('vP').onclick=()=>{view='plain';show()};
$('pv').onclick=()=>{if(i>0){i--;view='lines';show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;view='lines';show()}};
document.addEventListener('keydown',e=>{const m={'1':'Y','2':'N','3':'R'}[e.key];if(m)ans(m)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>'''
out = html.replace('__TAG__', TAG).replace('__R__', a.round).replace('__N__', str(len(items))).replace('__ITEMS__', json.dumps(items))
Path(a.out).write_text(out); print(json.dumps({'items': len(items), 'kb': len(out) // 1024, 'file': a.out}))
