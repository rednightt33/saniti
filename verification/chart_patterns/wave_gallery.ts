/* EXEC-CHART-PATTERNS CP110 (the user 2026-12-20, a sketch of a pole, a level line from its top and a correction with two
   dips, X circled under them: "potential continuation pattern... menurut engine saat ini bagaimana X ditentukan? X saat
   ini masih rada ngaco"). Gallery C1: continuation waves (wave.ts) as the engine reports them, Strict (the pages'
   default), training set, 12 up and 12 down at random; each cut at its breakout bar, the pole and the level drawn, the
   three points joined: the pole's start, its end, and X, the correction's low (core.ts: the lowest low of any bar after
   the pole's end, up to the breakout; it is the invalidation). The user marks where X is wrong.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wave_gallery.ts --tag C1 --out verification/chart_patterns/out/gallery_C1.html [--seed 5] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, setOf, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const TAG = opt('--tag', 'C1'), target = opt('--out'), seed = Number(opt('--seed', '5'));
if(!target) throw new Error('wave_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const cfg = { ...FLAG_V0, families: ['wave'] };
type Item = Pattern & { ticker: string };
const pools: Record<string, Item[]> = { continuation_up: [], continuation_down: [] }, stocks = new Map<string, Stock>();
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st);
  for(const p of scanPatterns(st, cfg).patterns as Pattern[])
    if(p.type in pools && p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, cfg.maxOutcomeBars).set === 'train') pools[p.type].push({ ...p, ticker });
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', profile: 'strict', pool: { up: pools.continuation_up.length, down: pools.continuation_down.length } }));
const r = rng(seed), picked: Item[] = [], used = new Set<string>();
for(const t of ['continuation_up', 'continuation_down']){ const cell = pools[t]; for(let i = 0; i < 12 && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } }
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((p, i) => {
  const id = 'c' + String(i + 1).padStart(2, '0'), cut = p.times.confirmed as number, st = stocks.get(p.ticker)!;
  svgs.push(renderSvg(st, p, { lines: true, hideAfter: cut, after: 8, width: 640, height: 380 }));
  items.push({ id, dir: p.type === 'continuation_up' ? 'Continuation naik' : 'Continuation turun' });
  const x = p.anchors.find(a => a.role === 'correction_low')!, endPole = p.anchors.find(a => a.role === 'pole_end')!;
  /* what X is: a bar's wick, a swing (lowest of 3 bars each side), how far under the correction's closes */
  let swing = true; for(let k = Math.max(0, x.index - 3); k <= Math.min(st.C.length - 1, x.index + 3); k++) if(k !== x.index && (p.dir === 1 ? st.L[k] < x.price : st.H[k] > x.price)) swing = false;
  key.push({ id, ticker: p.ticker, type: p.type, patternId: p.id, cut, x_index: x.index, x_bars_after_pole: x.index - endPole.index, x_is_swing3: swing, fingerprint: p.fingerprint });
});
fs.mkdirSync(path.join(OUT, 'wave_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'wave_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, profile: 'strict', snapshot_id: manifest.snapshot_id, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['Y', 'X tepat'], ['W', 'X salah: ekor/candle tunggal'], ['D', 'X salah: harusnya lembah lain'], ['P', 'X salah: alasan lain (catat)'], ['N', 'Bukan pola continuation'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri continuation (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri titik X continuation (${TAG})</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Strict (bawaan halaman), acak: 12 continuation naik dan 12 turun. Garis biru putus-putus = tiang (pole); garis hitam = level puncak tiang (garis breakout); titik biru = awal tiang, ujung tiang, dan X (titik terakhir). Cara mesin sekarang menentukan X: harga terendah (untuk naik) atau tertinggi (untuk turun) dari SEMUA candle sesudah ujung tiang sampai breakout, termasuk ekor satu candle saja; X juga titik batal (stop). Segitiga ungu = candle breakout; chart berhenti di candle itu. Nilai apakah X di tempat yang benar menurut mata Anda; kalau salah, pilih alasannya dan boleh tulis catatan (misalnya di mana X seharusnya).</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah titik X sudah di tempat yang benar?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-wave-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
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
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ tag: TAG, items: items.length, kb: Math.round(html.length / 1024), file: target }));
