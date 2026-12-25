/* EXEC-CHART-PATTERNS CP97 (the user 2026-12-19: "Keduanya, S2 dulu"): gallery S2. With consolidation.wedge.maxSkip on
   (--skip, 2 by default) a line may pass over swing points; in some groups (one direction, one last high) the engine then
   reports its wedge on other points than with maxSkip 0, because the earlier confirmation wins a group (core.ts). S2 shows
   such a wedge both ways, one above the other, in a random order (A and B; the key says which is which): the drawing of
   maxSkip 0 (the engine the user accepted with gallery G1) and the drawing with maxSkip on. Training set of CP_DATASET,
   Loose profile, 12 falling and 12 rising at random, no ticker, date or price; each picture cut at its own breakout bar
   (the first close beyond the last high), both on the same bars from the left.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wedge_swap_gallery.ts --tag S2 --out verification/chart_patterns/out/gallery_S2.html [--skip 2] [--seed 5] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0_LOOSE, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { DATA_DIR, load, setOf, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const TAG = opt('--tag', 'S2'), target = opt('--out'), seed = Number(opt('--seed', '5')), SKIP = Number(opt('--skip', '2'));
if(!target) throw new Error('wedge_swap_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const WEDGES = new Set(['falling_wedge', 'rising_wedge']), WAIT = 60, tail = (id: string) => id.slice(id.indexOf(':') + 1);
const K = FLAG_V0_LOOSE.consolidation, plainCfg = { ...FLAG_V0_LOOSE, families: ['consolidation'] };
const skipCfg = { ...plainCfg, consolidation: { ...K, wedge: { ...K.wedge, maxSkip: SKIP } } };
type Shot = { p: Pattern; cut: number; lt: number; level: { from: number; price: number } };
type Pair = { ticker: string; type: string; old: Shot; now: Shot };
const lastHigh = (p: Pattern) => p.anchors.filter(a => a.kind === (p.dir === 1 ? 'H' : 'L')).pop()!;
/* the user's breakout (the first close beyond the last high) and the bar the close left the sloping line, as G1 drew them */
function shot(st: Stock, p: Pattern): Shot | null {
  const hi2 = lastHigh(p), at = p.times.confirmed as number;
  let cut = -1;
  for(let u = at; u <= Math.min(st.C.length - 1, at + WAIT) && st.T[u] < manifest.split.test_from; u++){
    if(p.dir * (st.C[u] - hi2.price) > 0) { cut = u; break }
    if(p.dir * (st.C[u] - p.levels.invalidation) < 0) break;
  }
  if(cut < 0) return null;
  const bl = p.lines.find(l => l.role === (p.dir === 1 ? 'upper' : 'lower'))!; let lt = cut;
  for(let u = hi2.index + 1; u <= cut; u++) if(p.dir * (st.C[u] - (bl.a.price + bl.slope * (u - bl.a.index))) > 0) { lt = u; break }
  return { p, cut, lt, level: { from: hi2.index, price: hi2.price } };
}
const pools: Record<string, Pair[]> = { falling_wedge: [], rising_wedge: [] }, stocks = new Map<string, Stock>();
const tally = { stocks: 0, groups_plain: 0, swapped: 0, lost: 0 };
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st); tally.stocks++;
  const ok = (p: Pattern) => WEDGES.has(p.type) && p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, plainCfg.maxOutcomeBars).set === 'train';
  const grp = (p: Pattern) => p.dir + ' ' + lastHigh(p).index;
  const now = new Map((scanPatterns(st, skipCfg).patterns as Pattern[]).filter(ok).map(p => [grp(p), p]));
  for(const p of (scanPatterns(st, plainCfg).patterns as Pattern[]).filter(ok)){
    tally.groups_plain++;
    const q = now.get(grp(p));
    if(!q) { tally.lost++; continue }
    if(tail(q.id) === tail(p.id)) continue;
    tally.swapped++;
    const a = shot(st, p), b = shot(st, q);
    if(a && b) pools[p.type].push({ ticker, type: p.type, old: a, now: b });
  }
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', profile: 'loose', maxSkip: SKIP, ...tally, pool: { falling_wedge: pools.falling_wedge.length, rising_wedge: pools.rising_wedge.length } }));

const r = rng(seed), picked: Pair[] = [], used = new Set<string>();
const take = (cell: Pair[], n: number) => { for(let i = 0; i < n && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } };
take(pools.falling_wedge, 12); take(pools.rising_wedge, 12);
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }

const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((x, i) => {
  const id = 'w' + String(i + 1).padStart(2, '0'), st = stocks.get(x.ticker)!, oldFirst = r() < 0.5;
  const shots = oldFirst ? [x.old, x.now] : [x.now, x.old];
  const i0 = Math.min(...shots.map(s => s.p.anchors[0].index)) - 45, end = Math.max(...shots.map(s => s.cut));
  for(const s of shots) svgs.push(renderSvg(st, { ...s.p, times: { ...s.p.times, confirmed: s.cut } }, { lines: true, hideAfter: s.cut,
    before: s.p.anchors[0].index - i0, after: 8 + end - s.cut, width: 640, height: 340, level: s.level, linesTo: s.lt }));
  items.push({ id, dir: x.type === 'falling_wedge' ? 'Falling Wedge' : 'Rising Wedge' });
  key.push({ id, ticker: x.ticker, type: x.type, A: oldFirst ? 'maxSkip 0' : `maxSkip ${SKIP}`, B: oldFirst ? `maxSkip ${SKIP}` : 'maxSkip 0',
    old: { patternId: x.old.p.id, cut: x.old.cut, fingerprint: x.old.p.fingerprint }, now: { patternId: x.now.p.id, cut: x.now.cut, fingerprint: x.now.p.fingerprint } });
});
fs.mkdirSync(path.join(OUT, 'wedge_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'wedge_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, snapshot_id: manifest.snapshot_id, maxSkip: SKIP, tally, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['A', 'A yang benar'], ['B', 'B yang benar'], ['D', 'Dua-duanya wedge'], ['N', 'Dua-duanya bukan'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri wedge (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.lbl{font-weight:600;margin:10px 0 4px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri wedge: gambar lama atau gambar baru? (${TAG})</h1><p>${items.length} pasang gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Loose. Tiap pasang adalah SATU wedge yang sekarang sudah dilaporkan mesin, digambar dua cara: cara mesin sekarang (garis lewat titik bersebelahan) dan cara aturan baru (garis boleh melompati titik di tengah). Urutan A dan B diacak, jadi tidak ketahuan mana yang lama. Kedua gambar mulai dari candle yang sama di kiri; masing-masing berhenti di candle breakout-nya sendiri. Dua garis hitam = garis pola; titik biru = titik pembentuk; garis merah = level breakout (puncak terakhir untuk falling, low terakhir untuk rising); segitiga ungu = candle breakout. Pilih gambar yang garisnya sesuai cara mata Anda menarik wedge.</p>
<div class="card"><div id="hd" style="font-weight:600"></div><div class="lbl">A</div><img id="ia" alt="gambar A"><div class="lbl">B</div><img id="ib" alt="gambar B">
<div style="margin-top:10px;font-weight:600">Gambar mana yang wedge-nya benar?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk pasangan ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, a: imgs[2 * i], b: imgs[2 * i + 1] })))},KEY='cp-wedge-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.dir;$('ia').src='data:image/jpeg;base64,'+it.a;$('ib').src='data:image/jpeg;base64,'+it.b;
 for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);$('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1||!A[it.id];
 $('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show();scrollTo(0,0)}else{show();$('fin').scrollIntoView({behavior:'smooth'});$('ta').focus();$('ta').select()}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)ans(b.dataset.v)});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html);
console.log(JSON.stringify({ tag: TAG, items: items.length, kb: Math.round(html.length / 1024), file: target }));
