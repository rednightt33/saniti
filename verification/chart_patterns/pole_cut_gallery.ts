/* EXEC-CHART-PATTERNS CP185 to CP187: gallery T3, the continuation's own pole reader shown on the user's own pictures.
   The user on P5, T1 and T2: poles "kurang oke karna zig zag", "salah di awal tiangnya", and on two pictures of T2 an
   arrow at the high of the move against the pole inside it. Read: the pole should start after that move (option B of
   CP185). This tool takes the poles of the galleries P5, T1 and T2 (their keys, outside Git: out/pullback_gallery/),
   moves each pole's start by ONE candidate rule, and draws the old pole (grey, dashed) and the new one (red) where the
   rule moves it, for the user to say which is right.

   The candidate rule (--share, --bars, --size; the sample's design, no limit of the engine: the engine's limits are
   derived from the answers): inside the pole, an episode against it is the bars from a close to the next close beyond
   it. An episode counts when it lasts at least `share` of the pole's bars and at least `bars` bars, and its closes move
   at least `size` of the pole's height against the pole. The pole then starts at the extreme of the LAST such episode
   (its lowest low in a pole up), and the rule is read again on the shorter pole until no episode counts.

   node ... verification/chart_patterns/pole_cut_gallery.ts --out verification/chart_patterns/out/gallery_T3.html */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng } from './items.ts';
import { loadFrom, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const TAG = opt('--tag', 'T3'), target = opt('--out'), SHARE = Number(opt('--share', '0.2')), BARS = Number(opt('--bars', '8')), SIZE = Number(opt('--size', '0.25')), seed = Number(opt('--seed', '3'));
if(!target) throw new Error('pole_cut_gallery: --out <file.html>');

export function episodes(s: Stock, d: number, a0: number, i1: number) {
  const cl = (x: number) => d * s.C[x], lo = (x: number) => d === 1 ? s.L[x] : -s.H[x], out: { a: number; end: number; size: number; lowAt: number }[] = [];
  let x = a0;
  while(x < i1){
    let e = x + 1, b = x; while(e <= i1 && cl(e) <= cl(x)){ if(cl(e) < cl(b)) b = e; e++ }
    if(e > x + 1){ let lowAt = x; for(let y = x; y < Math.min(e, i1 + 1); y++) if(lo(y) < lo(lowAt)) lowAt = y; out.push({ a: x, end: Math.min(e, i1), size: cl(x) - cl(b), lowAt }) }
    x = e > x + 1 ? Math.min(e, i1) : x + 1;
  }
  return out;
}
export function recut(s: Stock, d: number, i0: number, i1: number, share: number, bars: number, size: number): number {
  const hi = (x: number) => d === 1 ? s.H[x] : -s.L[x], lo = (x: number) => d === 1 ? s.L[x] : -s.H[x];
  let start = i0;
  for(let it = 0; it < 50; it++){
    const n = i1 - start, P = hi(i1) - lo(start), q = episodes(s, d, start, i1).filter(e => e.end - e.a >= Math.max(bars, share * n) && e.size >= size * P && e.lowAt > start && i1 - e.lowAt >= 2);
    if(!q.length) break; start = q[q.length - 1].lowAt;
  }
  return start;
}

const labels = JSON.parse(fs.readFileSync(path.join(HERE, 'labels/pullback.json'), 'utf8'));
const said = (g: string, id: string): string => { const it = labels.galleries.find((x: { tag: string }) => x.tag === g)?.items.find((x: { id: string }) => x.id === id); return g === 'P5' ? ({ ok: 'Y', very_ok: 'V', zigzag: 'Z' } as Record<string, string>)[it?.pole] ?? '' : it?.answer ?? '' };
interface Item { g: string; id: string; set: string; tf: string; ticker: string; cls: string; dir: 1 | -1; l0: number; h1: number; t: number; start: number; said: string; s: Stock }
const all: Item[] = [], stocks = new Map<string, Stock>();
for(const g of ['P5', 'T1', 'T2']) for(const it of JSON.parse(fs.readFileSync(path.join(OUT, 'pullback_gallery', `key-${g}.json`), 'utf8')).items){
  const k = it.set + '|' + it.ticker, s = stocks.get(k) ?? stocks.set(k, loadFrom(path.join(HERE, 'datasets', it.set), it.ticker)).get(k)!;
  all.push({ g, id: it.id, set: it.set, tf: it.timeframe, ticker: it.ticker, cls: it.class, dir: it.dir, l0: it.pole_start, h1: it.pole_end, t: it.cut, start: recut(s, it.dir, it.pole_start, it.pole_end, SHARE, BARS, SIZE), said: said(g, it.id), s });
}
const moved = all.filter(q => q.start !== q.l0 && q.said && q.said !== 'R'), r = rng(seed);
for(let k = moved.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [moved[k], moved[j]] = [moved[j], moved[k]] }

function draw(q: Item): string {
  const s = q.s, W = 680, H = 400, padL = 8, padR = 30, padT = 30, padB = 10, last = q.t, i0 = Math.max(0, q.l0 - Math.max(12, Math.round((q.t - q.l0) * 0.12))), slots = last - i0 + 1;
  let lo = Infinity, hi = -Infinity; for(let i = i0; i <= last; i++){ lo = Math.min(lo, s.L[i]); hi = Math.max(hi, s.H[i]) }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const pw = W - padL - padR, ph = H - padT - padB, X = (i: number) => padL + (i - i0 + 0.5) / slots * pw, Y = (v: number) => padT + (hi - v) / (hi - lo) * ph, f = (v: number) => v.toFixed(1);
  const cw = Math.max(1, Math.min(9, pw / slots * 0.62)), up = q.dir === 1, ext = (i: number) => up ? s.L[i] : s.H[i], top = up ? s.H[q.h1] : s.L[q.h1];
  let g = `<rect width="${W}" height="${H}" fill="#fff"/>`;
  for(let k = 1; k < 5; k++) g += `<line x1="${padL}" x2="${W - padR}" y1="${f(padT + ph * k / 5)}" y2="${f(padT + ph * k / 5)}" stroke="#f2f2f2"/>`;
  for(let i = i0; i <= last; i++){
    const c = s.C[i] >= s.O[i] ? '#089981' : '#f23645', x = X(i);
    g += `<line x1="${f(x)}" x2="${f(x)}" y1="${f(Y(s.H[i]))}" y2="${f(Y(s.L[i]))}" stroke="${c}"/><rect x="${f(x - cw / 2)}" y="${f(Y(Math.max(s.O[i], s.C[i])))}" width="${f(cw)}" height="${f(Math.max(1, Math.abs(Y(s.O[i]) - Y(s.C[i]))))}" fill="${c}"/>`;
  }
  g += `<line x1="${f(X(q.l0))}" y1="${f(Y(ext(q.l0)))}" x2="${f(X(q.h1))}" y2="${f(Y(top))}" stroke="#6b6b6b" stroke-width="2.2" stroke-dasharray="7 5"/>`
    + `<line x1="${f(X(q.start))}" y1="${f(Y(ext(q.start)))}" x2="${f(X(q.h1))}" y2="${f(Y(top))}" stroke="#e5484d" stroke-width="2.8"/>`
    + `<circle cx="${f(X(q.start))}" cy="${f(Y(ext(q.start)))}" r="5" fill="none" stroke="#e5484d" stroke-width="2"/>`
    + `<text x="${padL + 4}" y="16" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="600" fill="#6b6b6b">abu-abu putus-putus = tiang LAMA (${q.h1 - q.l0} candle)</text>`
    + `<text x="${padL + 300}" y="16" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="600" fill="#e5484d">merah = tiang BARU (${q.h1 - q.start} candle)</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
const TF: Record<string, string> = { '1h': '1 jam', '4h': '4 jam', '1D': 'harian', '15m': '15 menit', '30m': '30 menit' };
const SAID: Record<string, string> = { Y: 'oke', V: 'sangat oke', Z: 'zigzag', S: 'awal/ujung salah', N: 'bukan tiang' };
const items = moved.map((q, i) => ({ id: 'p' + String(i + 1).padStart(2, '0'), dir: `${q.cls === 'crypto' ? 'kripto' : 'saham'}, tiang ${q.dir === 1 ? 'naik' : 'turun'}, candle ${TF[q.tf] ?? q.tf} · dulu di ${q.g} ${q.id} Anda jawab: ${SAID[q.said]}` }));
fs.mkdirSync(path.join(OUT, 'pole_cut_gallery'), { recursive: true });
const hiOf = (q: Item, x: number) => q.dir === 1 ? q.s.H[x] : -q.s.L[x], loOf = (q: Item, x: number) => q.dir === 1 ? q.s.L[x] : -q.s.H[x];
fs.writeFileSync(path.join(OUT, 'pole_cut_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, rule: { share: SHARE, bars: BARS, size: SIZE }, judged: all.filter(q => q.said && q.said !== 'R').length,
  moved_by_earlier_answer: Object.fromEntries(['Y', 'V', 'Z', 'S', 'N'].map(a => [a, [moved.filter(q => q.said === a).length, all.filter(q => q.said === a).length]])),
  items: moved.map((q, i) => ({ id: items[i].id, from: q.g, from_id: q.id, earlier_answer: q.said, set: q.set, timeframe: q.tf, ticker: q.ticker, class: q.cls, dir: q.dir, pole_start: q.l0, pole_end: q.h1, new_start: q.start, cut: q.t,
    kept_bars: (q.h1 - q.start) / (q.h1 - q.l0), kept_height: (hiOf(q, q.h1) - loOf(q, q.start)) / (hiOf(q, q.h1) - loOf(q, q.l0)) })) }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 }), imgs: string[] = [], svgs = moved.map(draw);
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['B', 'Tiang MERAH (baru) yang benar'], ['L', 'Tiang ABU-ABU (lama) yang benar'], ['K', 'Dua-duanya oke'], ['S', 'Dua-duanya salah'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri tiang baru (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri tiang baru (${TAG})</h1><p>${items.length} gambar yang SUDAH PERNAH Anda nilai di P5, T1 dan T2 (tanpa nama, tanggal atau harga). Kali ini tiap gambar punya DUA tiang: <b>abu-abu putus-putus = tiang lama</b> (yang dibaca mesin sekarang) dan <b>merah = tiang baru</b>, yang mulai sesudah gerakan balik panjang terakhir di dalam tiang lama (lingkaran merah = awal tiang baru). Ujung tiang sama. Tolong pilih tiang mana yang benar untuk Continuation. Judul tiap gambar menyebut jawaban Anda dulu untuk tiang lamanya.</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Tiang mana yang benar untuk Continuation?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-polecut-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.dir;$('im').src='data:image/jpeg;base64,'+it.img;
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
