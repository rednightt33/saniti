/* EXEC-CHART-PATTERNS CP112 (the user 2026-12-20: "Bangun tipe A"): gallery C2. Type A of the user's continuation (a
   pole from the start of the whole move, a sideways box after it, a close above the box's highest high), as wave.ts
   reads it with config.wave.box.on = 1 (off in the profiles until the answers set its limits). Strict, training set, 24
   at random: 16 sideways boxes over four spans X (8-12, 13-20, 21-40, 41 or more bars) and 8 leaning boxes (the slope of
   their closes 0.3 to 0.6 of the pole, where type A meets type B). Drawn: the pole (dashed), the box's top (the breakout
   level) and its low, cut at the breakout bar. The answers set the box limits and what separates A from B.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wave_box_gallery.ts --tag C2 --out verification/chart_patterns/out/gallery_C2.html [--seed 5] */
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
const TAG = opt('--tag', 'C2'), target = opt('--out'), seed = Number(opt('--seed', '5')), BY = opt('--by');
if(!target) throw new Error('wave_box_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const cfg = { ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: { ...FLAG_V0.wave.box, on: 1 } } };
type Item = Pattern & { ticker: string; cls?: string };
/* C3 and later: the engine's own type A output with the derived limits (WAVE_BOX_LIMITS), 12 up and 12 down at random,
   none shown before (as G1 for the wedges) */
const FRESH = TAG !== 'C2';
const seen = new Set<string>();
for(const f of fs.existsSync(path.join(OUT, 'wave_gallery')) ? fs.readdirSync(path.join(OUT, 'wave_gallery')) : []) if(/^key-C\d\.json$/.test(f) && f !== `key-${TAG}.json`)
  for(const x of JSON.parse(fs.readFileSync(path.join(OUT, 'wave_gallery', f), 'utf8')).items) seen.add(x.ticker + ' ' + x.patternId);
/* C6 and later with --by touches (CP120, the user's zigzag): 6 boxes per count of touches of the more touched line (2 or
   fewer, 3, 4, 5 or more), up and down mixed */
/* C7 with --by dots (CP122): the touches the engine counts drawn on each box (orange rings), 6 boxes per pair of counts
   (the breakout line touched 2 times or fewer or 3 or more, the far line once or 2 times or more) */
const DOTS = BY === 'dots', SHAPE = BY === 'shape';
/* C8 with --by shape (CP124): the double or triple the engine reads in each box drawn (orange), 6 boxes with none, 6 with a
   double at the breakout line, 6 with a double at the far line, 6 with a triple */
const CELLS: [string, (f: Record<string, number>, type?: string) => boolean, number][] = SHAPE ? [
  ['s0', f => f.box_shape === 0, 6], ['s2t', f => f.box_shape === 2 && f.box_shape_side === 1, 6], ['s2b', f => f.box_shape === 2 && f.box_shape_side === -1, 6], ['s3', f => f.box_shape === 3, 6]] : DOTS ? [
  ['t2b1', f => f.box_touches_top <= 2 && f.box_touches_bottom <= 1, 6], ['t3b1', f => f.box_touches_top >= 3 && f.box_touches_bottom <= 1, 6],
  ['t2b2', f => f.box_touches_top <= 2 && f.box_touches_bottom >= 2, 6], ['t3b2', f => f.box_touches_top >= 3 && f.box_touches_bottom >= 2, 6]] : BY === 'touches' ? [['t2', f => f.box_touches <= 2, 6], ['t3', f => f.box_touches === 3, 6], ['t4', f => f.box_touches === 4, 6], ['t5', f => f.box_touches >= 5, 6]] : FRESH ? [['up', (_f, t) => t === 'continuation_up', 12], ['down', (_f, t) => t === 'continuation_down', 12]] : [
  ['x08_12', f => f.box_bars <= 12 && Math.abs(f.box_slope) < 0.3, 4], ['x13_20', f => f.box_bars >= 13 && f.box_bars <= 20 && Math.abs(f.box_slope) < 0.3, 4],
  ['x21_40', f => f.box_bars >= 21 && f.box_bars <= 40 && Math.abs(f.box_slope) < 0.3, 4], ['x41', f => f.box_bars >= 41 && Math.abs(f.box_slope) < 0.3, 4],
  ['lean', f => Math.abs(f.box_slope) >= 0.3, 8]];
const pools: Record<string, Item[]> = Object.fromEntries(CELLS.map(c => [c[0], []])), stocks = new Map<string, Stock>();
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st);
  for(const p of scanPatterns(st, cfg).patterns as Pattern[])
    if(p.type.startsWith('continuation') && p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, cfg.maxOutcomeBars).set === 'train'){
      if(seen.has(ticker + ' ' + p.id)) continue;
      const cell = CELLS.find(c => c[1](p.fingerprint as Record<string, number>, p.type)); if(cell) pools[cell[0]].push({ ...p, ticker, cls: cell[0] } as Item);
    }
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', profile: 'strict+box', pools: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])) }));
const r = rng(seed), picked: Item[] = [], used = new Set<string>();
for(const [t, , per] of CELLS){ const cell = pools[t]; for(let i = 0; i < per && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } }
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((p, i) => {
  const id = 'c' + String(i + 1).padStart(2, '0'), cut = p.times.confirmed as number, st = stocks.get(p.ticker)!;
  /* the touches as wave.ts counts them (CP120): the bars after the pole's top and before the breakout whose high (view)
     comes within wave.box.touchZone of the box's height of its top, or whose low of its low; a touch more than
     wave.box.touchGap bars after the last counts apart. The ring stands on the touch's first bar */
  const marks: { index: number; price: number; line: string }[] = [];
  if(DOTS){
    const s = p.dir, vh = (x: number) => s === 1 ? st.H[x] : -st.L[x], vl = (x: number) => s === 1 ? st.L[x] : -st.H[x], a0 = p.anchors.find(q => q.role === 'pole_end')!;
    let top = s * a0.price; for(let x = a0.index + 1; x < cut; x++) top = Math.max(top, vh(x));
    const low = s * p.anchors.find(q => q.role === 'correction_low')!.price, zone = cfg.wave.box.touchZone * (top - low), gap = cfg.wave.box.touchGap;
    let lu = -Infinity, ld = -Infinity;
    for(let x = a0.index + 1; x < cut; x++){
      if(vh(x) >= top - zone){ if(x - lu > gap) marks.push({ index: x, price: s === 1 ? st.H[x] : st.L[x], line: 'breakout' }); lu = x }
      if(vl(x) <= low + zone){ if(x - ld > gap) marks.push({ index: x, price: s === 1 ? st.L[x] : st.H[x], line: 'far' }); ld = x }
    }
    const f = p.fingerprint as Record<string, number>, nt = marks.filter(m => m.line === 'breakout').length, nb = marks.length - nt;
    if(nt !== f.box_touches_top || nb !== f.box_touches_bottom) throw new Error(`wave_box_gallery: the rings (${nt}, ${nb}) differ from the engine's touches (${f.box_touches_top}, ${f.box_touches_bottom}) on ${p.ticker} ${p.id}`);
  }
  /* the double or triple of the box (the fingerprint's points; view side 1 = the breakout line: a top for a move up, a
     bottom for a move down) */
  const zigzag: { index: number; price: number; alike: boolean }[] = [];
  if(SHAPE){
    const f = p.fingerprint as Record<string, number | null>, side = f.box_shape_side as number, at = (x: number, top: boolean) => (top === (p.dir === 1) ? st.H[x] : st.L[x]);
    const xs = [f.box_shape_x1, f.box_shape_x2, f.box_shape_x3].filter((x): x is number => x !== null), ms = [f.box_shape_m1, f.box_shape_m2].filter((x): x is number => x !== null);
    xs.forEach((x, k) => { zigzag.push({ index: x, price: at(x, side === 1), alike: true }); if(ms[k] !== undefined) zigzag.push({ index: ms[k], price: at(ms[k], side !== 1), alike: false }) });
  }
  svgs.push(renderSvg(st, p, { lines: true, hideAfter: cut, after: 8, width: 640, height: 380, marks, zigzag }));
  items.push({ id, dir: p.type === 'continuation_up' ? 'Continuation naik' : 'Continuation turun' });
  const x = p.anchors.find(a => a.role === 'correction_low')!, endPole = p.anchors.find(a => a.role === 'pole_end')!;
  /* what X is: a bar's wick, a swing (lowest of 3 bars each side), how far under the correction's closes */
  let swing = true; for(let k = Math.max(0, x.index - 3); k <= Math.min(st.C.length - 1, x.index + 3); k++) if(k !== x.index && (p.dir === 1 ? st.L[k] < x.price : st.H[k] > x.price)) swing = false;
  key.push({ id, ticker: p.ticker, type: p.type, class: p.cls, patternId: p.id, cut, ...(DOTS ? { touches: marks } : {}), x_index: x.index, x_bars_after_pole: x.index - endPole.index, x_is_swing3: swing, fingerprint: p.fingerprint });
});
fs.mkdirSync(path.join(OUT, 'wave_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'wave_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, profile: 'strict', closeTop: cfg.wave.box.closeTop, snapshot_id: manifest.snapshot_id, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = SHAPE ? [['Y', 'Ya, continuation (double/triple-nya benar)'], ['S', 'Double/triple salah gambar (tulis di catatan)'], ['Z', 'Zigzag / double kurang jelas'], ['K', 'Kotak belum terbentuk / terlalu pendek'], ['N', 'Bukan pola'], ['R', 'Ragu']]
  : DOTS ? [['Y', 'Titik benar, zigzag cukup: continuation'], ['Z', 'Titik benar, zigzag kurang'], ['T', 'Titik sentuhan salah (tulis di catatan)'], ['K', 'Kotak belum terbentuk / terlalu pendek'], ['N', 'Bukan pola'], ['R', 'Ragu']]
  : [['Y', 'Ya, continuation A'], ['B', 'Tipe B (condong: flag/pennant)'], ['P', 'Tiang salah'], ['K', 'Kotak belum terbentuk / terlalu pendek'], ...(BY === 'touches' ? [['Z', 'Zigzag kurang jelas']] : []), ['N', 'Bukan pola'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri continuation (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri continuation (${TAG})</h1><p>${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Strict, dibaca dengan cara baru tipe A: tiang dari awal gerak besar, lalu kotak mendatar, lalu harga tutup di atas atap kotak. ${SHAPE ? 'Ini HASIL MESIN dengan batas yang sudah dihitung dari jawaban Anda. Yang diuji kali ini DOUBLE/TRIPLE DI DALAM KOTAK, dibaca dengan aturan double/triple top-bottom yang sama (jarak antar titik minimal 12 candle, titik sejajar, kaki): garis oranye tipis = zigzag-nya, lingkaran oranye = puncak atau dasar yang sejajar, lingkaran abu-abu = lembah atau puncak di antaranya. Isinya 6 kotak tanpa double/triple menurut mesin (tanpa garis oranye), 6 double di garis breakout, 6 double di garis seberang, 6 triple; naik dan turun, acak, belum pernah Anda lihat. Kalau double/triple-nya salah gambar, pilih Double/triple salah gambar dan tulis singkat di catatan.' : DOTS ? 'Ini HASIL MESIN dengan batas yang sudah dihitung dari jawaban Anda. Yang diuji kali ini TITIK SENTUHAN: lingkaran oranye = candle yang dihitung mesin sebagai sentuhan garis atas atau garis bawah kotak (ujung candle masuk 15% tinggi kotak dari garis; sentuhan yang berdekatan, 2 candle atau kurang, dihitung satu). Isinya 6 kotak per kombinasi jumlah sentuhan (garis breakout 2 atau kurang / 3 atau lebih; garis seberang 1 / 2 atau lebih), naik dan turun, acak, belum pernah Anda lihat. Kalau titiknya salah (ada sentuhan yang tidak terhitung, atau yang terhitung padahal bukan sentuhan), pilih Titik sentuhan salah dan tulis singkat di catatan.' : BY === 'touches' ? 'Ini HASIL MESIN dengan batas yang sudah dihitung dari jawaban Anda; yang diuji kali ini ZIGZAG di dalam kotak: berapa kali harga menyentuh garis atas atau garis bawah kotak. Isinya 6 kotak per jumlah sentuhan (2 atau kurang, 3, 4, 5 atau lebih), naik dan turun, acak, tidak ada yang pernah Anda lihat. Kalau zigzag-nya kurang jelas untuk disebut continuation, pilih Zigzag kurang jelas.' : FRESH ? 'Ini HASIL MESIN dengan batas yang sudah dihitung dari jawaban Anda: 12 naik dan 12 turun, acak, tidak ada yang pernah Anda lihat.' : 'Isinya kotak dengan panjang X yang berbeda-beda (pendek sampai panjang) dan beberapa kotak yang agak condong (perbatasan tipe A dan tipe B).'} Garis biru putus-putus = tiang; garis hitam atas = atap kotak (level breakout); garis hitam bawah = dasar kotak; segitiga ungu = candle breakout; chart berhenti di candle itu. ${DOTS || SHAPE ? 'Catatan boleh ditulis.' : 'Pilih: Ya continuation A; tipe B (condong, harusnya flag/pennant); tiang salah; kotak belum terbentuk/terlalu pendek; bukan pola. Catatan boleh ditulis.'}</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah ini continuation tipe A yang benar?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-box-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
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
