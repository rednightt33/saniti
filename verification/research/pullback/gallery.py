"""The shape galleries of the pullback research (handoff "Fingerprint": the owner's eye judges whether a signal is right by
its shape or definition, Y/N, on charts cut at the signal bar; the format of the user's example galleries
galeri_batas_cup_harian.html and galeri_batas_cup_1jam.html, signals/pullback/METHOD_FINGERPRINT.md). From the training
signals of detect.py only (events.csv, before the locked final period), per timeframe two signals of each pullback type
(and two with no Alpha condition), different stocks, a fixed seed. Each chart shows only the bars up to the break candle,
with no ticker, date or price. Writes the HTML (market data: kept out of Git) and a private key file mapping each id to its
ticker and date.
  python3 -I gallery.py IND_DIR EVENTS_CSV OUT_DIR"""
import base64, io, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # detect.py's TYPES: one definition of the types
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image
from detect import TYPES, COLS, load, smi_cols, SMI_OS

SEED, PER_TYPE = 20261217, 2
UP, DOWN, MARK, BLUE = '#26a69a', '#ef5350', '#f39c12', '#1e6fff'
TF_WORD = {'1D': 'harian', '1h': '1 jam', '4h': '4 jam'}
EXTRA = ['alpha_stochastic.wt2', 'alpha_extract.bdo', 'alpha_extract.lower', 'alpha_extract.lower_extreme', 'alpha_volatile.distance',
         'alpha_volatile.lower_z', 'alpha_volatile.upper_z', 'volume']
PANEL = {   # the lower panel of each type: its indicator, with the levels the condition reads
    'STOCH': ('Alpha Stochastic WT1 / WT2, garis tengah 0', [('alpha_stochastic.wt1', '#1e6fff', 1.6), ('alpha_stochastic.wt2', '#f39c12', 1.0)], [0, -60]),
    'EXTRACT': ('Alpha Extract BDO dan pita bawah', [('alpha_extract.bdo', '#1e6fff', 1.6), ('alpha_extract.lower', '#999999', 1.0), ('alpha_extract.lower_extreme', '#555555', 1.0)], [0]),
    'VOLATILE': ('Alpha Volatile jarak ke EMA26 dan pita Z', [('alpha_volatile.distance', '#1e6fff', 1.6), ('alpha_volatile.lower_z', '#999999', 1.0), ('alpha_volatile.upper_z', '#999999', 1.0)], [0]),
    'SMI_MTF': ('Alpha SMI: timeframe sendiri (biru) dan harian (abu), Oversold -40', [('_smi_own', '#1e6fff', 1.6), ('_smi_high', '#888888', 1.2)], [0, SMI_OS]),
}


def pick(ev, tf, rng):
    g = ev[ev.tf == tf]
    names = list(TYPES)
    chosen, used = [], set()
    plain = g[(g[names] == 0).all(axis=1)]
    for typ, pool in [('BASE', plain)] + [(n, g[g[n] == 1]) for n in names]:
        pool = pool.sample(frac=1, random_state=rng.integers(1 << 31))
        k = 0
        for _, r in pool.iterrows():
            if r.ticker in used or r.not_entered: continue
            chosen.append((typ, r)); used.add(r.ticker); k += 1
            if k == PER_TYPE: break
    order = rng.permutation(len(chosen))
    return [chosen[i] for i in order]


def chart(df, r, typ, tf):
    t, a, c1 = int(r.t), int(r.a), int(r.c1)
    lo = max(0, t - a - 40)
    x = np.arange(lo, t + 1)
    own, higher = smi_cols(tf)
    d = {c: df[c].to_numpy() for c in df.columns if c != 'key'}
    d['_smi_own'], d['_smi_high'] = d[own], (d[higher] if higher else None)
    has_panel = typ in PANEL
    fig = plt.figure(figsize=(12.8, 7.6), dpi=100)
    ax = fig.add_axes([0.01, 0.30 if has_panel else 0.04, 0.98, 0.68 if has_panel else 0.94])
    O, H, L, C = d['open'], d['high'], d['low'], d['close']
    for i in x:
        col = UP if C[i] >= O[i] else DOWN
        ax.vlines(i, L[i], H[i], color=col, lw=1)
        ax.add_patch(plt.Rectangle((i - 0.3, min(O[i], C[i])), 0.6, max(abs(C[i] - O[i]), 1e-9), color=col))
    ax.plot(x, d['alpha_sma_band.sma'][lo:t + 1], color='#b0b0b0', lw=1.2)
    if typ == 'SMABAND':
        ax.fill_between(x, d['alpha_sma_band.lower'][lo:t + 1], d['alpha_sma_band.upper'][lo:t + 1], color='#b0b0b0', alpha=0.25, lw=0)
    ax.axvspan(t - a - 0.5, t + 0.5, color='#1e6fff', alpha=0.05, lw=0)
    ax.hlines(H[t - a], t - a, t, color='#111111', lw=2)
    ax.plot([t - a], [H[t - a]], 'o', color=BLUE, ms=9)
    ax.plot([t - c1], [L[t - c1]], 'o', color=BLUE, ms=9)
    span = np.nanmax(H[lo:t + 1]) - np.nanmin(L[lo:t + 1])
    ax.plot([t], [L[t] - 0.04 * span], '^', color='#7b2cbf', ms=12)
    if typ in TYPES and typ not in ('SMABAND', 'SMI_MTF'):
        f = TYPES[typ][1]
        marks = [j for j in range(t - a, t + 1) if f(d, [j], t, c1)]
        ax.plot(marks, [np.nanmin(L[lo:t + 1]) - 0.09 * span] * len(marks), 's', color=MARK, ms=7)
    ax.set_xlim(lo - 1, t + 3); ax.set_xticks([]); ax.set_yticks([])
    for sp in ax.spines.values(): sp.set_visible(False)
    ax.grid(axis='y', color='#eeeeee')
    if has_panel:
        title, lines, levels = PANEL[typ]
        if typ == 'SMI_MTF' and tf == '1D': title = 'Alpha SMI harian (timeframe sendiri), garis 0 dan Oversold -40'
        bx = fig.add_axes([0.01, 0.03, 0.98, 0.24], sharex=ax)
        for col, color, lw in lines:
            v = d.get(col)
            if v is not None: bx.plot(x, v[lo:t + 1], color=color, lw=lw)
        for lv in levels: bx.axhline(lv, color='#cccccc', lw=1, ls='--')
        bx.axvspan(t - a - 0.5, t + 0.5, color='#1e6fff', alpha=0.05, lw=0)
        bx.set_yticks([]); bx.set_xticks([])
        for sp in bx.spines.values(): sp.set_visible(False)
        bx.text(lo, bx.get_ylim()[1], title, va='top', fontsize=11, color='#555555')
    buf = io.BytesIO(); fig.savefig(buf, format='png'); plt.close(fig)
    out = io.BytesIO(); Image.open(buf).convert('RGB').save(out, format='JPEG', quality=82)
    return base64.b64encode(out.getvalue()).decode()


HTML = """<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>__TITLE__</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}
button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}
.done{background:#eefaf3;border-color:#9ad3b0}kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>__TITLE__</h1><p>__INTRO__</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">__QUESTION__</div>
<div class="row"><button data-v="Y" class="grow ans">Ya, pullback<kbd>1</kbd></button><button data-v="N" class="grow ans">Bukan<kbd>2</kbd></button><button data-v="R" class="grow ans">Ragu<kbd>3</kbd></button></div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=__ITEMS__,KEY='pb-g1-'+'__TAG__',TAG='__TAG__';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · mesin menyebut ini: '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
 for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);$('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)ans(b.dataset.v)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>"""

INTRO = ("__N__ gambar dari data harga nyata periode latihan (tanpa nama saham, tanggal atau harga). Setiap gambar adalah sinyal yang "
         "mesin anggap buy on pullback: __TREND__, harga turun sebentar, lalu tembus Candle A (Alpha Price Action BUY). "
         "Titik biru kiri = Candle A, garis hitam = level Candle A yang ditembus, titik biru bawah = Candle 1 (titik batal), "
         "segitiga ungu = candle tembus, area biru tipis = kaki pullback, garis abu = SMA 50, kotak oranye = bar tempat kondisi "
         "indikator terpenuhi; panel bawah = indikator jenis itu. Chart berhenti di candle tembus. Bila bukan, tulis alasannya.")
TREND = {'1D': 'tren naik harian (close di atas SMA 50 yang naik)', '1h': 'tren harian naik (dihitung di candle harian kemarin), dilihat di chart 1 jam',
         '4h': 'tren harian naik (dihitung di candle harian kemarin), dilihat di chart 4 jam'}

if __name__ == '__main__':
    ind, events, outdir = sys.argv[1:4]
    os.makedirs(outdir, exist_ok=True)
    ev = pd.read_csv(events)
    rng = np.random.default_rng(SEED)
    for tf, tag in (('1D', 'PB1D'), ('1h', 'PB1H')):
        items, key = [], {}
        for k, (typ, r) in enumerate(pick(ev, tf, rng), 1):
            df = load(f'{ind}/{r.ticker}_{tf}.csv.gz', extra=EXTRA)
            iid = f'{"d" if tf == "1D" else "h"}{k:02d}'
            label = 'Pullback tanpa kondisi Alpha (dasar)' if typ == 'BASE' else 'Pullback · ' + TYPES[typ][0]
            items.append({'id': iid, 'dir': label, 'img': chart(df, r, typ, tf)})
            key[iid] = {'ticker': r.ticker, 'key': r.key, 'type': typ, 'flags': {n: int(r[n]) for n in TYPES}}
        html = (HTML.replace('__TITLE__', f'Galeri pullback ({TF_WORD[tf]})')
                .replace('__INTRO__', INTRO.replace('__N__', str(len(items))).replace('__TREND__', TREND[tf]))
                .replace('__QUESTION__', 'Lihat seluruh setup-nya: apakah ini buy on pullback yang layak dilaporkan?')
                .replace('__ITEMS__', json.dumps(items)).replace('__TAG__', tag))
        name = f'galeri_pullback_{"harian" if tf == "1D" else "1jam"}.html'
        open(f'{outdir}/{name}', 'w').write(html)
        json.dump(key, open(f'{outdir}/{tag}_key.json', 'w'), indent=1)
        print(name, len(items), 'images', sum(len(i['img']) for i in items) // 1000, 'KB')
