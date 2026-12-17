/* EXEC-CHART-PATTERNS: a gallery of BASE patterns for the user (2026-12-15, after the round-2 gallery: "untuk base
   kebanyakan di remark as ragu karena base terlalu pendek"; the user chose a small gallery to set the rule). Training
   set, the loose profile of the dataset named by CP_DATASET (a wider net than the rule today, so that long and flat
   bases are in the pool). 24 pictures: 4 classes of the base's length against the leg (up to 1/3, to 3/4, to 1.5, more)
   x 3 classes of its height against the leg (up to 0.15, to 0.30, more) x 2, cut at the breakout bar. One answer a
   picture (Y, N, R), one copy at the end ("B1 b01=Y ..."); the key is written to out/base_gallery/key.json.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/base_gallery.ts --out <file.html> [--seed 5] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const target = opt('--out'), seed = Number(opt('--seed', '5'));
if(!target) throw new Error('base_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`), 'utf8'));
const pool = doc.patterns.filter((p: any) => p.type.includes('base') && p.times.confirmed !== null && !p.duplicateOf);
const lenClass = (r: number) => r <= 1 / 3 ? 0 : r <= 0.75 ? 1 : r <= 1.5 ? 2 : 3, hClass = (h: number) => h <= 0.15 ? 0 : h <= 0.3 ? 1 : 2;
const r = rng(seed), picked: any[] = [];
for(let a = 0; a < 4; a++) for(let b = 0; b < 3; b++){
  const cell = pool.filter((p: any) => lenClass(p.fingerprint.base_to_leg_bars) === a && hClass(p.fingerprint.base_height_to_leg ?? 9) === b);
  for(let k = 0; k < 2 && cell.length; k++) picked.push(cell.splice(Math.floor(r() * cell.length), 1)[0]);
}
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const stocks = new Map<string, Stock>(), stock = (t: string) => { if(!stocks.has(t)) stocks.set(t, load(t)); return stocks.get(t)! };
const NAME: Record<string, string> = { rally_base_rally: 'Rally-Base-Rally', drop_base_drop: 'Drop-Base-Drop', drop_base_rally: 'Drop-Base-Rally', rally_base_drop: 'Rally-Base-Drop' };
const shots: string[] = [], key: any[] = [];
picked.forEach((p, i) => {
  const id = 'b' + String(i + 1).padStart(2, '0'), s = stock(p.ticker), f = p.fingerprint;
  shots.push(renderSvg(s, p, { lines: true, hideAfter: p.times.confirmed, after: 8, width: 640, height: 380 }));
  key.push({ id, ticker: p.ticker, type: p.type, patternId: p.id, base_bars: f.base_bars, leg_bars: f.leg_bars, base_to_leg_bars: f.base_to_leg_bars, base_height_to_leg: f.base_height_to_leg,
    base_depth: f.base_depth, base_efficiency: f.base_efficiency, leg_atr: f.leg_atr, len_class: lenClass(f.base_to_leg_bars), height_class: hClass(f.base_height_to_leg ?? 9) });
});
fs.mkdirSync(path.join(OUT, 'base_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'base_gallery', 'key.json'), JSON.stringify({ seed, snapshot_id: manifest.snapshot_id, pool: pool.length, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < shots.length; k += 12){
  const part = shots.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const items = key.map((k, i) => ({ id: k.id, dir: NAME[k.type], img: imgs[i] }));
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri base</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}
button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}
.done{background:#eefaf3;border-color:#9ad3b0}kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri base</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga). Garis biru putus-putus = tiang (kaki pertama); garis hitam mendatar = batas base yang ditembus; segitiga ungu = candle breakout. Base = candle di antara ujung tiang dan candle breakout. Chart berhenti di candle breakout.</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah base-nya layak (cukup panjang dan cukup datar dibanding tiangnya)?</div>
<div class="row"><button id="bY" class="grow">Ya<kbd>1</kbd></button><button id="bN" class="grow">Bukan<kbd>2</kbd></button><button id="bS" class="grow">Base terlalu pendek<kbd>3</kbd></button><button id="bT" class="grow">Base tidak datar<kbd>4</kbd></button><button id="bU" class="grow">Ragu<kbd>5</kbd></button></div>
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items)},KEY='cp-base-1';let A={},i=0;const $=id=>document.getElementById(id);
try{A=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
function text(){return 'B1 '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
 for(const [b,v] of [['bY','Y'],['bN','N'],['bS','S'],['bT','T'],['bU','R']])$(b).classList.toggle('on',A[it.id]===v);$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
$('bY').onclick=()=>ans('Y');$('bN').onclick=()=>ans('N');$('bS').onclick=()=>ans('S');$('bT').onclick=()=>ans('T');$('bU').onclick=()=>ans('R');$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
document.addEventListener('keydown',e=>{const m={'1':'Y','2':'N','3':'S','4':'T','5':'R'}[e.key];if(m)ans(m)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ items: items.length, pool: pool.length, kb: Math.round(html.length / 1024), file: target }));
