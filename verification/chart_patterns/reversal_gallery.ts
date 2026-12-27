/* EXEC-CHART-PATTERNS: galleries of the reversal family's double and triple tops and bottoms for the user's eye (the user
   2026-12-19: "kalau sudah, we'll go with double top/ bottom an dtripple top/ bottom"; the process of REFINE_HANDOFF.md, as
   the wedges' galleries G1, S1 and S2). Gallery R1 (--tag R1): what the engine reports now, Loose profile (it finds the
   most), training set of CP_DATASET, 6 pictures of each type at random (double bottom, double top, triple bottom, triple
   top), none twice from one stock while another is left; each cut at its breakout bar, the neckline drawn to it, the
   points joined. No ticker, date or price in the picture; the key (out/reversal_gallery/key-<tag>.json, ignored by Git)
   holds them and the fingerprint (never shown in the HTML, the user 2026-12-19).

   Gallery R2 (--tag R2; CP100, the user 2026-12-19: "Buat galeri R2"): the three readings of R1 and the user's ANTM 1H
   double top, one at a time. A, the distance between the last two tops or bottoms (6-9, 10-12, 13-16 bars; 4 each, the
   last one passing the first by at most a tenth of the height); B, the last one passing the first (by 0.11-0.18 and
   0.18-0.35 of the height; 3 each; 13 bars apart or more); C, a double or triple the engine finds only when a leg may pass
   over smaller swings (reversal.maxSkip 2; 6; 13 bars apart or more, passing the first by at most a tenth). Loose.
   R3 (the user 2026-12-19: "sample lagi"): the same groups, a fresh sample (none of R1 or R2).

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/reversal_gallery.ts --tag R1 --out verification/chart_patterns/out/gallery_R1.html [--seed 5] [--profile loose|strict] */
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
const TAG = opt('--tag', 'R1'), target = opt('--out'), seed = Number(opt('--seed', '5')), PROFILE = opt('--profile', 'loose');
if(!/^R[1-9]$/.test(TAG)) throw new Error('reversal_gallery: --tag R1 to R9');
if(!target) throw new Error('reversal_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const cfg = { ...(PROFILE === 'strict' ? FLAG_V0 : FLAG_V0_LOOSE), families: ['reversal'] };
const BEFORE = opt('--before'), DIFF = BEFORE !== '';
const TYPES = ['double_bottom', 'double_top', 'triple_bottom', 'triple_top'] as const, PER = 6, R2 = TAG !== 'R1' && !DIFF;   // R3: a fresh sample of R2's groups
/* R4 (--before <the engine's doubles and triples before the build, per profile>): what the build adds and removes */
const old: (Pattern & { ticker: string })[] = DIFF ? JSON.parse(fs.readFileSync(BEFORE, 'utf8'))[PROFILE] : [];
const skipCfg = { ...cfg, reversal: { ...cfg.reversal, maxSkip: 2 } };
const CELLS: [string, (f: Record<string, number>) => boolean, number][] = [
  ['A_06_09', f => f.last_two_bottoms_apart >= 6 && f.last_two_bottoms_apart <= 9 && f.last_vs_first_bottom >= -0.1, 4],
  ['A_10_12', f => f.last_two_bottoms_apart >= 10 && f.last_two_bottoms_apart <= 12 && f.last_vs_first_bottom >= -0.1, 4],
  ['A_13_16', f => f.last_two_bottoms_apart >= 13 && f.last_two_bottoms_apart <= 16 && f.last_vs_first_bottom >= -0.1, 4],
  ['B_11_18', f => f.last_two_bottoms_apart >= 13 && f.last_vs_first_bottom <= -0.11 && f.last_vs_first_bottom > -0.18, 3],
  ['B_18_35', f => f.last_two_bottoms_apart >= 13 && f.last_vs_first_bottom <= -0.18 && f.last_vs_first_bottom >= -0.35, 3],
  ['C_skip', f => f.last_two_bottoms_apart >= 13 && f.last_vs_first_bottom >= -0.1, 6]];
const NAME: Record<string, string> = { double_bottom: 'Double Bottom', double_top: 'Double Top', triple_bottom: 'Triple Bottom', triple_top: 'Triple Top' };
/* the patterns already shown in an earlier gallery of this kind are not shown again */
const seen = new Set<string>();
for(let n = 1; n <= 9; n++){ const f = path.join(OUT, 'reversal_gallery', `key-R${n}.json`); if(`R${n}` !== TAG && fs.existsSync(f)) for(const x of JSON.parse(fs.readFileSync(f, 'utf8')).items) seen.add(x.ticker + ' ' + x.patternId) }
type Item = Pattern & { ticker: string; cls?: string };
const pools: Record<string, Item[]> = Object.fromEntries((R2 ? CELLS.map(c => c[0]) : DIFF ? TYPES.flatMap(t => ['add_' + t, 'gone_' + t]) : TYPES).map(t => [t, []])), stocks = new Map<string, Stock>();
const tally: Record<string, number> = Object.fromEntries(TYPES.map(t => [t, 0]));
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st);
  const ok = (p: Pattern) => (TYPES as readonly string[]).includes(p.type) && p.times.confirmed !== null && !p.duplicateOf && setOf(p, st.T, manifest.split.test_from, cfg.maxOutcomeBars).set === 'train' && !seen.has(ticker + ' ' + p.id);
  const plain = (scanPatterns(st, cfg).patterns as Pattern[]).filter(ok);
  if(DIFF){
    const was = new Set(old.filter(q => q.ticker === ticker).map(q => q.id)), now = new Set((scanPatterns(st, cfg).patterns as Pattern[]).filter(q => q.times.confirmed !== null && !q.duplicateOf).map(q => q.id));
    for(const p of plain) if(!was.has(p.id)) pools['add_' + p.type].push({ ...p, ticker, cls: 'add' });
    for(const q of old) if(q.ticker === ticker && !now.has(q.id) && !seen.has(ticker + ' ' + q.id)) pools['gone_' + q.type].push({ ...q, cls: 'gone' });
  }
  for(const p of plain){
    tally[p.type]++;
    if(DIFF) continue;
    if(!R2) { pools[p.type].push({ ...p, ticker }); continue }
    const f = p.fingerprint as Record<string, number>, cell = CELLS.find(([k, test]) => k[0] !== 'C' && test(f));
    if(cell) pools[cell[0]].push({ ...p, ticker, cls: cell[0] });
  }
  if(R2){
    const ids = new Set(plain.map(p => p.id));
    for(const p of (scanPatterns(st, skipCfg).patterns as Pattern[]).filter(ok))
      if(!ids.has(p.id) && (p.fingerprint as Record<string, number>).skipped_points > 0 && CELLS[5][1](p.fingerprint as Record<string, number>)) pools.C_skip.push({ ...p, ticker, cls: 'C_skip' });
  }
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', profile: PROFILE, confirmed: tally, ...(R2 ? { pools: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])) } : {}) }));

const r = rng(seed), picked: Item[] = [], used = new Set<string>();
for(const [t, per] of (R2 ? CELLS.map(c => [c[0], c[2]] as const) : DIFF ? TYPES.flatMap(t => [['add_' + t, 4], ['gone_' + t, 2]] as const) : TYPES.map(t => [t, PER] as const))){ const cell = pools[t]; for(let i = 0; i < per && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } }
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }

const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((p, i) => {
  const id = 'r' + String(i + 1).padStart(2, '0'), cut = p.times.confirmed as number;
  svgs.push(renderSvg(stocks.get(p.ticker)!, p, { lines: true, hideAfter: cut, after: 8, width: 640, height: 380 }));
  items.push({ id, dir: NAME[p.type] + (p.cls === 'add' ? ' · BARU dilaporkan' : p.cls === 'gone' ? ' · TIDAK LAGI dilaporkan' : '') });
  key.push({ id, ticker: p.ticker, type: p.type, class: p.cls ?? null, patternId: p.id, stage: p.stage, cut, anchors: p.anchors.map(a => ({ role: a.role, index: a.index, price: a.price })), fingerprint: p.fingerprint, checks: p.checks });
});
fs.mkdirSync(path.join(OUT, 'reversal_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'reversal_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, profile: PROFILE, snapshot_id: manifest.snapshot_id, confirmed: tally, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, j) => `<div id="g${j}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let j = 0; j < part.length; j++) imgs.push((await page.locator(`#g${j}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['Y', 'Ya, layak'], ['P', 'Bukan: titik salah'], ['L', 'Bukan: neckline salah'], ['O', 'Bukan: pola lain'], ['N', 'Bukan pola'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri double/triple (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri double dan triple top/bottom (${TAG})</h1><p>${DIFF ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil ${PROFILE === 'strict' ? 'Strict (bawaan halaman)' : 'Loose'}. Ini yang berubah karena perbaikan double/triple (batas dihitung dari jawaban Anda, titik pertama boleh melompati ayunan kecil, turunan menuju pola dihitung dari gerak terakhirnya). Judul tiap gambar menyebut: BARU dilaporkan (dulu tidak, sekarang ya) atau TIDAK LAGI dilaporkan (dulu ya, sekarang tidak). Untuk SEMUA gambar pertanyaannya sama: menurut mata Anda, apakah ini pola yang layak dilaporkan? Jadi di gambar TIDAK LAGI, jawaban "Ya" berarti mesin salah membuangnya. Cara membaca sama seperti R1. Nilai dari bentuknya.` : ''}${!DIFF && R2 ? `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025, profil Loose, acak dan tidak ada yang pernah Anda lihat. Gambar-gambar ini dipilih untuk menguji tiga hal dari jawaban R1: seberapa dekat dua puncak/lembah terakhir boleh berada; seberapa jauh puncak/lembah terakhir boleh MELEWATI yang pertama; dan pola yang titik pertamanya melompati ayunan kecil (seperti ANTM 1 jam). Cara membaca sama seperti R1: titik biru = titik pembentuk; garis hitam = neckline; segitiga ungu = candle breakout; chart berhenti di candle itu. Nilai dari bentuknya.` : ''}${R2 || DIFF ? '' : `${items.length} gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Ini HASIL MESIN SEKARANG (profil ${PROFILE === 'strict' ? 'Strict' : 'Loose'}), acak: ${PER} double bottom, ${PER} double top, ${PER} triple bottom, ${PER} triple top. Judul tiap gambar menyebut nama dari mesin. Titik biru = titik pembentuk, disambung garis putus-putus (titik pertama = awal turunan/naikan menuju pola); garis hitam = neckline (level breakout); segitiga ungu = candle breakout (tutup melewati neckline). Chart berhenti di candle itu. Kalau bukan, pilih alasannya: titik salah (puncak/lembah yang dipilih mesin tidak pas), neckline salah, pola lain (mis. head and shoulders, triangle), atau bukan pola. Catatan boleh ditulis per gambar. Nilai dari bentuknya.`}</p>
<div class="card"><div id="hd" style="font-weight:600;margin-bottom:6px"></div><img id="im" alt="chart"><div style="margin-top:10px;font-weight:600">Apakah ini pola yang disebut mesin, dan layak dilaporkan?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk gambar ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, img: imgs[i] })))},KEY='cp-rev-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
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
