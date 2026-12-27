/* EXEC-CHART-PATTERNS CP109 (the user 2026-12-20: "Ok, wedge dulu.. galeri"): gallery K1. The wedges' limits are still
   typed by hand; the Strict profile (the pages' default) refuses wedges the user's screenshots expect (BBRI 1H Apr-Jul
   2024 and Feb 2026: longer than its 120 bars). K1 shows wedges the Loose profile confirms and Strict does not, grouped
   by the Strict limit that refuses each (read from the Loose pattern's own checks): longer than consolidation.maxBars
   (120), smaller than minHeightAtr (3 ATR), narrower where the price leaves than minOpenWidth (0.25), the price on one
   side longer than maxOneSide (0.5), the last low further under the lower line than containTol (0.1). Training set of
   CP_DATASET, none shown before (keys of earlier wedge galleries), falling and rising mixed, each cut at its breakout bar
   with the lines to the bar the close left the wedge and the red level, as G1. The answers decide those limits (labels).

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wedge_strict_gallery.ts --tag K1 --out verification/chart_patterns/out/gallery_K1.html [--seed 5] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, setOf, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const TAG = opt('--tag', 'K1'), target = opt('--out'), seed = Number(opt('--seed', '5'));
if(!target) throw new Error('wedge_strict_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const S = FLAG_V0.consolidation, strict = { ...FLAG_V0, families: ['consolidation'] }, loose = { ...FLAG_V0_LOOSE, families: ['consolidation'] };
const WEDGES = new Set(['falling_wedge', 'rising_wedge']), tail = (id: string) => id.slice(id.indexOf(':') + 1);
const seen = new Set<string>();
for(const f of fs.existsSync(path.join(OUT, 'wedge_gallery')) ? fs.readdirSync(path.join(OUT, 'wedge_gallery')) : []) if(/^key-.*\.json$/.test(f) && f !== `key-${TAG}.json`)
  for(const x of JSON.parse(fs.readFileSync(path.join(OUT, 'wedge_gallery', f), 'utf8')).items ?? []) if(x.ticker && x.patternId) seen.add(x.ticker + ' ' + x.patternId);
/* the Strict limit that refuses a Loose wedge, from the Loose pattern's own checks */
const val = (p: Pattern, rule: string) => { const c = p.checks.find(x => x.rule === rule); return c ? Number(c.value) : NaN };
function why(p: Pattern): string {
  const first = p.anchors[0].index, end = p.times.confirmed as number;
  if(end - first > S.maxBars) return 'long';
  if(val(p, 'size_atr') < S.minHeightAtr) return 'small';
  if(val(p, 'open_where_price_leaves') < S.minOpenWidth) return 'narrow';
  if(val(p, 'price_fills_the_pattern') > S.maxOneSide) return 'oneside';
  if(val(p, 'last_low_above_lower_line') > S.containTol) return 'below';
  return 'other';
}
const CELLS: [string, number, string][] = [['long', 6, 'lebih panjang dari 120 candle'], ['small', 6, 'lebih kecil dari 3 ATR'], ['narrow', 4, 'terlalu sempit saat harga keluar'], ['oneside', 4, 'harga terlalu lama di satu sisi'], ['below', 2, 'titik terakhir di bawah garis'], ['other', 2, 'aturan lain']];
type Item = Pattern & { ticker: string; cls: string; lt: number };
const pools: Record<string, Item[]> = Object.fromEntries(CELLS.map(c => [c[0], []])), stocks = new Map<string, Stock>();
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st);
  const inSet = (p: Pattern, c: typeof strict) => p.times.confirmed !== null && !p.duplicateOf && WEDGES.has(p.type) && setOf(p, st.T, manifest.split.test_from, c.maxOutcomeBars).set === 'train';
  const sIds = new Set((scanPatterns(st, strict).patterns as Pattern[]).filter(p => inSet(p, strict)).map(p => tail(p.id)));
  for(const p of (scanPatterns(st, loose).patterns as Pattern[]).filter(p => inSet(p, loose))){
    if(sIds.has(tail(p.id)) || seen.has(ticker + ' ' + p.id)) continue;
    const hs = p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')), hi2 = hs[hs.length - 1], cut = p.times.confirmed as number;
    const bl = p.lines.find(l => l.role === (p.dir === 1 ? 'upper' : 'lower'))!; let lt = cut;
    for(let u = hi2.index + 1; u <= cut; u++) if(p.dir * (st.C[u] - (bl.a.price + bl.slope * (u - bl.a.index))) > 0) { lt = u; break }
    pools[why(p)].push({ ...p, ticker, cls: why(p), lt });
  }
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', pools: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])) }));
const r = rng(seed), picked: Item[] = [], used = new Set<string>();
for(const [k, n] of CELLS){ const cell = pools[k]; for(let i = 0; i < n && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } }
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const NAME: Record<string, string> = { falling_wedge: 'Falling Wedge', rising_wedge: 'Rising Wedge' };
const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((p, i) => {
  const id = 'k' + String(i + 1).padStart(2, '0'), cut = p.times.confirmed as number, hs = p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')), hi2 = hs[hs.length - 1];
  svgs.push(renderSvg(stocks.get(p.ticker)!, p, { lines: true, hideAfter: cut, after: 8, width: 640, height: 380, level: { from: hi2.index, price: hi2.price }, linesTo: p.lt }));
  items.push({ id, dir: NAME[p.type] });
  key.push({ id, ticker: p.ticker, type: p.type, class: p.cls, patternId: p.id, cut, fingerprint: p.fingerprint, checks: p.checks });
});
fs.mkdirSync(path.join(OUT, 'wedge_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'wedge_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, profile: 'loose', snapshot_id: manifest.snapshot_id, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['Y', 'Ya, wedge'], ['G', 'Bukan: garis tidak pas'], ['S', 'Bukan: tidak menyempit'], ['O', 'Bukan: pola lain'], ['N', 'Bukan pola'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri wedge (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri wedge yang ditolak Strict (${TAG})</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, tidak ada yang pernah Anda lihat. Semua ini wedge yang ditemukan profil Loose tapi DITOLAK profil Strict (bawaan halaman) oleh salah satu batasnya (panjang, ukuran, lebar saat harga keluar, harga di satu sisi, titik terakhir). Dua garis hitam = garis pola, digambar sampai candle saat harga keluar dari wedge; titik biru = titik pembentuk; garis merah = level breakout (puncak terakhir untuk falling, low terakhir untuk rising); segitiga ungu = candle breakout. Chart berhenti di candle itu. Pertanyaannya: apakah ini wedge yang layak dilaporkan? Jawaban Ya berarti batas Strict salah menolaknya. Nilai dari bentuknya.</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah ini wedge yang layak dilaporkan?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-wedge-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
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
