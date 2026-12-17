/* EXEC-CHART-PATTERNS step 1 (the user 2026-12-15, "Go langkah 1 dan 2": the pole first): a gallery of poles for the
   user, "is this a pole?", one answer a picture, one copy at the end. Training set only, the pilot's data/.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/pole_gallery.ts --out <file.html> [--seed 5]

   The poles are those of the tight-flag candidates of the loose profile (every pole the engine accepts today, whatever
   came after). 36 are drawn: 3 thirds of steepness (ATR per bar) x 3 thirds of size (ATR) x 2 directions x 2. Each
   picture ends 3 bars after the pole's end: nothing of what followed is shown. The key (ticker, bars, figures) is
   written to out/pole_gallery/key.json, outside Git. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { load, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const target = opt('--out'), seed = Number(opt('--seed', '5'));
if(!target) throw new Error('pole_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'manifest.json'), 'utf8'));
const doc = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`), 'utf8'));
const seen = new Set<string>(), poles: any[] = [];
for(const p of doc.patterns) if(p.type.includes('tight')){
  const k = `${p.ticker}|${p.dir}|${p.anchors[0].index}|${p.anchors[1].index}`; if(seen.has(k)) continue; seen.add(k); poles.push(p);
}
const third = (v: number[]) => { const s = v.slice().sort((a, b) => a - b); return [s[Math.floor(s.length / 3)], s[Math.floor(2 * s.length / 3)]] };
const qs = third(poles.map(p => p.fingerprint.pole_speed)), qa = third(poles.map(p => p.fingerprint.pole_atr));
const cell = (v: number, q: number[]) => v <= q[0] ? 0 : v <= q[1] ? 1 : 2;
const r = rng(seed), picked: any[] = [];
for(const d of [1, -1]) for(let a = 0; a < 3; a++) for(let b = 0; b < 3; b++){
  const pool = poles.filter(p => p.dir === d && cell(p.fingerprint.pole_speed, qs) === a && cell(p.fingerprint.pole_atr, qa) === b);
  for(let k = 0; k < 2 && pool.length; k++) picked.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
}
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const stocks = new Map<string, Stock>(), stock = (t: string) => { if(!stocks.has(t)) stocks.set(t, load(t)); return stocks.get(t)! };
const shots: string[] = [], key: any[] = [];
picked.forEach((p, i) => {
  const id = 'p' + String(i + 1).padStart(2, '0'), l0 = p.anchors[0], h1 = p.anchors[1], s = stock(p.ticker);
  const only = { ...p, anchors: [l0, h1], lines: p.lines.filter((l: any) => l.role === 'pole'), times: { ...p.times, confirmed: null, outcome: null }, levels: { ...p.levels, target: null } };
  shots.push(renderSvg(s, only, { lines: true, hideAfter: h1.index + 3, after: 10, width: 640, height: 380 }));
  key.push({ id, ticker: p.ticker, dir: p.dir, pole_start: l0.index, pole_end: h1.index, pole_bars: p.fingerprint.pole_bars, pole_atr: p.fingerprint.pole_atr, pole_pct: p.fingerprint.pole_pct,
    pole_speed: p.fingerprint.pole_speed, pole_efficiency: p.fingerprint.pole_efficiency, pole_r2: p.fingerprint.pole_r2, pole_skips: p.fingerprint.pole_skips, pole_wick_share: p.fingerprint.pole_wick_share,
    pole_prominence: p.fingerprint.pole_prominence, adx7_pole_end: p.fingerprint.adx7_pole_end, speed_third: cell(p.fingerprint.pole_speed, qs), size_third: cell(p.fingerprint.pole_atr, qa) });
});
fs.mkdirSync(path.join(OUT, 'pole_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'pole_gallery', 'key.json'), JSON.stringify({ seed, snapshot_id: manifest.snapshot_id, thirds: { speed: qs, atr: qa }, poles: poles.length, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < shots.length; k += 12){
  const part = shots.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const items = key.map((k, i) => ({ id: k.id, dir: k.dir === 1 ? 'Tiang naik' : 'Tiang turun', img: imgs[i] }));
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri tiang</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}
button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}
.done{background:#eefaf3;border-color:#9ad3b0}kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri tiang</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga). Garis biru putus-putus = tiang menurut mesin, dari titik awal sampai titik ujung. Chart berhenti 3 candle setelah ujung tiang.</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah garis itu sebuah tiang yang layak (gerak tajam dan jelas, titik awalnya tepat)?</div>
<div class="row"><button id="bY" class="grow">Ya<kbd>1</kbd></button><button id="bN" class="grow">Bukan<kbd>2</kbd></button><button id="bS" class="grow">Tiangnya ada, tapi titik awalnya salah<kbd>3</kbd></button><button id="bU" class="grow">Ragu<kbd>4</kbd></button></div>
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items)},KEY='cp-pole-1';let A={},i=0;const $=id=>document.getElementById(id);
try{A=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
function text(){return 'P1 '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
 for(const [b,v] of [['bY','Y'],['bN','N'],['bS','S'],['bU','R']])$(b).classList.toggle('on',A[it.id]===v);$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show()}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
$('bY').onclick=()=>ans('Y');$('bN').onclick=()=>ans('N');$('bS').onclick=()=>ans('S');$('bU').onclick=()=>ans('R');$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
document.addEventListener('keydown',e=>{const m={'1':'Y','2':'N','3':'S','4':'R'}[e.key];if(m)ans(m)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ items: items.length, poles: poles.length, thirds: { speed: qs, atr: qa }, kb: Math.round(html.length / 1024), file: target }));
