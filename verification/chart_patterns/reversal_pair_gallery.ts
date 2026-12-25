/* EXEC-CHART-PATTERNS CP105 (the user 2026-12-19: "Ya boleh langsung aja lanjut galeri kalau memang perlu"): gallery R5.
   One structure read two ways by the engine: a triple top or bottom and the double inside it (or drawn over its middle),
   ending on the same neckline high (one group, core.ts; the one confirmed first is reported, the other names it). R4 r10
   ("ini double top") and r23 showed triples the user reads as doubles, while r04, r11, r13 and r16 were triples the user
   took. The picture shows both readings, one above the other, in a random order (A and B; the key says which); the user
   picks the right one. Training set of CP_DATASET, Strict profile (the pages' default), Loose when Strict has too few;
   24 pairs at random, half tops, half bottoms where there are; each picture cut at its own breakout bar, both from the
   same bar on the left. The answers enter verification/chart_patterns/labels (the chosen reading Y, the other O).

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/reversal_pair_gallery.ts --tag R5 --out verification/chart_patterns/out/gallery_R5.html [--seed 5] */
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
const TAG = opt('--tag', 'R5'), target = opt('--out'), seed = Number(opt('--seed', '5')), N = 24;
if(!target) throw new Error('reversal_pair_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const NAME: Record<string, string> = { double_bottom: 'Double Bottom', double_top: 'Double Top', triple_bottom: 'Triple Bottom', triple_top: 'Triple Top' };
type Pair = { ticker: string; profile: string; dir: number; triple: Pattern; double: Pattern };
const neckX = (p: Pattern) => p.anchors.filter(a => a.role.startsWith('neckline')).pop()!.index;
const pools: Record<string, Pair[]> = { top: [], bottom: [] }, stocks = new Map<string, Stock>(), seen = new Set<string>();
const tally: Record<string, number> = {};
for(const [profile, P] of [['strict', FLAG_V0], ['loose', FLAG_V0_LOOSE]] as const){
  if(profile === 'loose' && pools.top.length + pools.bottom.length >= 3 * N) break;
  const cfg = { ...P, families: ['reversal'] };
  for(const { ticker } of manifest.tickers){
    const st = stocks.get(ticker) ?? load(ticker); if(st.dropped) continue; stocks.set(ticker, st);
    const ps = (scanPatterns(st, cfg).patterns as Pattern[]).filter(p => p.times.confirmed !== null && /^(double|triple)_/.test(p.type) && setOf(p, st.T, manifest.split.test_from, cfg.maxOutcomeBars).set === 'train');
    for(const t of ps) if(t.type.startsWith('triple')) for(const d of ps){
      if(!d.type.startsWith('double') || d.dir !== t.dir || neckX(d) !== neckX(t) || (d.duplicateOf !== t.id && t.duplicateOf !== d.id)) continue;
      const k = ticker + ' ' + t.id + ' ' + d.id; if(seen.has(k)) continue; seen.add(k);
      tally[profile] = (tally[profile] ?? 0) + 1;
      pools[t.dir === 1 ? 'bottom' : 'top'].push({ ticker, profile, dir: t.dir, triple: t, double: d });
    }
  }
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', pairs: tally, pool: { top: pools.top.length, bottom: pools.bottom.length } }));
const r = rng(seed), picked: Pair[] = [], used = new Set<string>();
const take = (cell: Pair[], n: number) => { for(let i = 0; i < n && cell.length; i++){
  const fresh = cell.filter(p => !used.has(p.ticker)), from = fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } };
take(pools.top, N / 2); take(pools.bottom, N - picked.length); take(pools.top, N - picked.length);
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }

const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [];
picked.forEach((x, i) => {
  const id = 'r' + String(i + 1).padStart(2, '0'), st = stocks.get(x.ticker)!, tripleFirst = r() < 0.5, both = tripleFirst ? [x.triple, x.double] : [x.double, x.triple];
  const i0 = Math.min(...both.map(p => p.anchors[0].index)) - 45, end = Math.max(...both.map(p => p.times.confirmed as number));
  for(const p of both) svgs.push(renderSvg(st, p, { lines: true, hideAfter: p.times.confirmed as number, before: p.anchors[0].index - i0, after: 8 + end - (p.times.confirmed as number), width: 640, height: 340 }));
  items.push({ id, dir: x.dir === 1 ? 'dasar (bottom)' : 'puncak (top)' });
  key.push({ id, ticker: x.ticker, profile: x.profile, A: tripleFirst ? x.triple.type : x.double.type, B: tripleFirst ? x.double.type : x.triple.type,
    A_id: both[0].id, B_id: both[1].id, reported: x.triple.duplicateOf ? x.double.type : x.triple.type, triple: { patternId: x.triple.id, fingerprint: x.triple.fingerprint }, double: { patternId: x.double.id, fingerprint: x.double.fingerprint } });
});
fs.mkdirSync(path.join(OUT, 'reversal_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'reversal_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, snapshot_id: manifest.snapshot_id, kind: 'pair', items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['A', 'A yang benar'], ['B', 'B yang benar'], ['D', 'Dua-duanya benar'], ['N', 'Dua-duanya bukan'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri triple atau double (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.lbl{font-weight:600;margin:10px 0 4px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Galeri triple atau double? (${TAG})</h1><p>${items.length} pasang gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Tiap pasang adalah SATU struktur yang bisa dibaca mesin dua cara: sebagai triple (tiga puncak/lembah) dan sebagai double (dua puncak/lembah) yang berakhir di titik dan neckline yang sama. Nama tiap bacaan tertulis di atas gambarnya; urutan A dan B diacak. Titik biru = titik pembentuk; garis hitam = neckline; segitiga ungu = candle breakout; tiap gambar berhenti di candle breakout-nya sendiri. Pilih bacaan yang sesuai mata Anda. Nilai dari bentuknya.</p>
<div class="card"><div id="hd" style="font-weight:600"></div><div class="lbl" id="la">A</div><img id="ia" alt="gambar A"><div class="lbl" id="lb">B</div><img id="ib" alt="gambar B">
<div style="margin-top:10px;font-weight:600">Bacaan mana yang benar?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk pasangan ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, a: imgs[2 * i], b: imgs[2 * i + 1], na: NAME[(key[i] as { A: string }).A], nb: NAME[(key[i] as { B: string }).B] })))},KEY='cp-rev-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.dir;$('ia').src='data:image/jpeg;base64,'+it.a;$('la').textContent='A · '+it.na;$('lb').textContent='B · '+it.nb;$('ib').src='data:image/jpeg;base64,'+it.b;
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
