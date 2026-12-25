/* EXEC-CHART-PATTERNS CP118 (the user 2026-12-20: "Buat galeri C5"): gallery C5. A box of continuation type A broke out,
   then the price came back into it: the engine can read what follows two ways. Opsi A (CP117, wave.box.closeTop 1): the
   box goes on from its start, one pole, its top at the closes inside it, and it breaks out later. The engine now
   (closeTop 0, the profiles): a new pole up to the failed breakout's peak and a box after it. C4 c04 (HEAL 2020) the user
   read as the first, C1 c02 (WOOD 2024) as the second. Each picture shows both readings, one above the other, in a
   random order (A and B; the key says which), from the same bar on the left, each cut at its own breakout; the user picks
   the right one. Training set of CP_DATASET, Strict, 24 at random, half up and half down where there are; where the engine
   now reads no pattern on that peak, B shows the bars with no lines. The key keeps, for the answers, how big the failed
   breakout was, how long it held, how deep the price came back and how long the box was before it.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/wave_continue_gallery.ts --tag C5 --out verification/chart_patterns/out/gallery_C5.html [--seed 5] */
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
const TAG = opt('--tag', 'C5'), target = opt('--out'), seed = Number(opt('--seed', '5')), N = 24;
if(!target) throw new Error('wave_continue_gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8'));
const cfgOf = (closeTop: number) => ({ ...FLAG_V0, families: ['wave'], wave: { ...FLAG_V0.wave, box: { ...FLAG_V0.wave.box, closeTop } } });
const CONT = cfgOf(1), NOW = cfgOf(0);
const NAME = { cont: 'Kotak berlanjut dari awalnya (Opsi A)', now: 'Pole baru sampai puncak breakout (mesin sekarang)', none: 'Mesin sekarang: tidak ada pola di sini' };
type Pair = { ticker: string; dir: number; cont: Pattern; now: Pattern | null; facts: Record<string, number | null> };
const at = (p: Pattern, role: string) => p.anchors.find(a => a.role === role);
const pools: Record<string, Pair[]> = { up: [], down: [] }, stocks = new Map<string, Stock>();
let withNow = 0;
for(const { ticker } of manifest.tickers){
  const st = load(ticker); if(st.dropped) continue; stocks.set(ticker, st);
  const now = (scanPatterns(st, NOW).patterns as Pattern[]).filter(p => p.type.startsWith('continuation') && p.times.confirmed !== null && !p.duplicateOf);
  for(const c of scanPatterns(st, CONT).patterns as Pattern[]){
    const fb = at(c, 'failed_breakout');
    if(!fb || c.times.confirmed === null || c.duplicateOf || setOf(c, st.T, manifest.split.test_from, CONT.maxOutcomeBars).set !== 'train') continue;
    const h0 = at(c, 'pole_end')!, s = c.dir, P = Math.abs(h0.price - at(c, 'pole_start')!.price), u = c.times.confirmed;
    /* the engine now: its pattern whose pole ends nearest the failed breakout's peak, after the box's start */
    const near = now.filter(p => p.dir === s && at(p, 'pole_end')!.index > h0.index && at(p, 'pole_end')!.index <= u)
      .sort((a, b) => Math.abs(at(a, 'pole_end')!.index - fb.index) - Math.abs(at(b, 'pole_end')!.index - fb.index))[0] ?? null;
    if(near) withNow++;
    /* the failed breakout, read as the engine read it (view prices: s x price): the first close above the box's top */
    const V = (x: number) => s * st.C[x];
    let top = s * h0.price, b = -1, B = NaN;
    for(let x = h0.index + 1; x < u; x++){ if(V(x) > top){ b = x; B = top; break } top = Math.max(top, V(x)) }
    let peak = -Infinity, back = -1, low = Infinity;
    if(b >= 0) for(let x = b; x < u; x++){ if(back < 0){ peak = Math.max(peak, V(x)); if(V(x) <= B) back = x } else low = Math.min(low, V(x)) }
    let boxLow = Infinity; for(let x = h0.index + 1; x < (b < 0 ? u : b); x++) boxLow = Math.min(boxLow, s === 1 ? st.L[x] : -st.H[x]);
    const facts = { first_box_bars: b < 0 ? null : b - 1 - h0.index, pole_bars: h0.index - at(c, 'pole_start')!.index,
      poke_height: b < 0 ? null : (peak - B) / P, poke_bars: back < 0 ? null : back - b,
      fall_depth: b < 0 || !Number.isFinite(low) ? null : (B - low) / Math.max(1e-9, B - boxLow), box_after_bars: back < 0 ? null : u - 1 - back };
    pools[s === 1 ? 'up' : 'down'].push({ ticker, dir: s, cont: c, now: near, facts });
  }
}
console.log(JSON.stringify({ snapshot: manifest.snapshot_id, set: 'train', pool: { up: pools.up.length, down: pools.down.length }, with_engine_now: withNow }));
const r = rng(seed), picked: Pair[] = [], used = new Set<string>();
/* the pairs where the engine now reads a pattern first (a choice between two readings), then the rest */
const take = (cell: Pair[], n: number) => { for(let i = 0; i < n && cell.length; i++){
  const pref = cell.filter(p => p.now && !used.has(p.ticker)), fresh = cell.filter(p => !used.has(p.ticker)), from = pref.length ? pref : fresh.length ? fresh : cell, p = from[Math.floor(r() * from.length)];
  cell.splice(cell.indexOf(p), 1); used.add(p.ticker); picked.push(p) } };
take(pools.up, N / 2); take(pools.down, N - picked.length); take(pools.up, N - picked.length);
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }

const svgs: string[] = [], key: unknown[] = [], items: { id: string; dir: string }[] = [], names: [string, string][] = [];
picked.forEach((x, i) => {
  const id = 'c' + String(i + 1).padStart(2, '0'), st = stocks.get(x.ticker)!, contFirst = r() < 0.5;
  const both = [x.cont, x.now ?? x.cont], i0 = Math.min(...both.map(p => p.anchors[0].index)) - 45, end = Math.max(...both.map(p => p.times.confirmed as number));
  const draw = (p: Pattern, lines: boolean) => renderSvg(st, p, { lines, hideAfter: lines ? p.times.confirmed as number : end, before: p.anchors[0].index - i0, after: 8 + end - (lines ? p.times.confirmed as number : end), width: 640, height: 340 });
  const a = draw(x.cont, true), b = x.now ? draw(x.now, true) : draw(x.cont, false);
  svgs.push(...(contFirst ? [a, b] : [b, a]));
  const nb = x.now ? NAME.now : NAME.none;
  names.push(contFirst ? [NAME.cont, nb] : [nb, NAME.cont]);
  items.push({ id, dir: x.dir === 1 ? 'Continuation naik' : 'Continuation turun' });
  key.push({ id, ticker: x.ticker, A: contFirst ? 'continued' : (x.now ? 'engine_now' : 'none'), B: contFirst ? (x.now ? 'engine_now' : 'none') : 'continued',
    continued: { patternId: x.cont.id, cut: x.cont.times.confirmed, fingerprint: x.cont.fingerprint }, engine_now: x.now ? { patternId: x.now.id, cut: x.now.times.confirmed, fingerprint: x.now.fingerprint } : null, facts: x.facts });
});
fs.mkdirSync(path.join(OUT, 'wave_gallery'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'wave_gallery', `key-${TAG}.json`), JSON.stringify({ tag: TAG, seed, profile: 'strict', kind: 'pair', snapshot_id: manifest.snapshot_id, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const imgs: string[] = [];
for(let k = 0; k < svgs.length; k += 12){
  const part = svgs.slice(k, k + 12);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) imgs.push((await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
}
await browser.close();
const BTN = [['A', 'A yang benar'], ['B', 'B yang benar'], ['N', 'Dua-duanya bukan'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri continuation: kotak berlanjut atau pole baru (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#6b6b6b;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.lbl{font-weight:600;margin:10px 0 4px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Kotak berlanjut atau pole baru? (${TAG})</h1><p>${items.length} pasang gambar dari data harga nyata (tanpa nama saham, tanggal atau harga), harian, sebelum 2025. Di tiap pasang, kotak continuation tipe A sempat breakout, lalu harga kembali masuk ke kotak. Mesin bisa membaca kelanjutannya dua cara: <b>kotak berlanjut dari awalnya</b> (satu pole, atap kotak dari harga penutupan, breakout belakangan; Opsi A, seperti c04 di C4) atau <b>pole baru sampai puncak breakout</b> dengan kotak sesudahnya (mesin sekarang, seperti koreksi c02 di C1). Garis putus-putus = pole, garis atas = level breakout, garis bawah = dasar kotak; tiap gambar dipotong 8 bar sesudah breakout-nya. Kalau mesin sekarang tidak melihat pola, gambar itu tanpa garis. Pilih bacaan yang benar.</p>
<div class="card"><div id="hd" style="font-weight:600"></div><div class="lbl" id="la">A</div><img id="ia" alt="gambar A"><div class="lbl" id="lb">B</div><img id="ib" alt="gambar B">
<div style="margin-top:10px;font-weight:600">Bacaan mana yang benar?</div>
<div class="row">${BTN.map(([v, t], n) => `<button data-v="${v}" class="grow ans">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" placeholder="Catatan untuk pasangan ini (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft">Jawaban Anda (terisi sendiri)</b><textarea id="ta" readonly></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#6b6b6b"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ id: x.id, dir: x.dir, a: imgs[2 * i], b: imgs[2 * i + 1], na: names[i][0], nb: names[i][1] })))},KEY='cp-wave-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.ans')];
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
