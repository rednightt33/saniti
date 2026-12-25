/* EXEC-CHART-PATTERNS CP218: gallery SW1, the sideways breaks the engine reports now (Strict, first of their group), picked by
   what may be wrong with the box (sideways_figures.ts), so that an answer names the rule to change:
     clean  closes fill the box, level, no bowl, not started in a move     wick   the lines stand on a few wicks
     bowl   the closes are a bowl or a dome                                lean   the closes lean
     head   only the first bars hold a line (started in the move before)   cont   inside a continuation's pause, same side
   Four of each (two of 30 bars or more, two shorter; both directions), half daily, half 4 hours, one a stock. Cut at the
   breakout bar; no name, date or price; the group is not shown to the user (it is in the key).

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_gallery.ts --out verification/chart_patterns/out/gallery_SW1.html [--tag SW1] [--seed 4] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { loadFrom, type Stock } from './replay.ts';
import { boxFigures, type BoxFigures } from './sideways_figures.ts';
const opt = (n: string, d = '') => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : d }, TAG = opt('--tag', 'SW1'), target = opt('--out'), r = rng(Number(opt('--seed', '4')));
if(!target) throw new Error('sideways_gallery: --out <file.html>');
type Item = { set: string; ticker: string; s: Stock; p: Pattern; f: BoxFigures; cont: boolean };
const ok = (f: BoxFigures, not: string) => (not === 'wick' || f.body >= 0.5) && (not === 'bowl' || Math.abs(f.bow) < 0.1) && (not === 'lean' || Math.abs(f.slope) < 0.18) && (not === 'head' || f.head < 0.06);
const GROUP: Record<string, (x: Item) => boolean> = {
  clean: x => !x.cont && ok(x.f, '') && x.f.body >= 0.56, wick: x => !x.cont && ok(x.f, 'wick') && x.f.body <= 0.42, bowl: x => !x.cont && ok(x.f, 'bowl') && Math.abs(x.f.bow) >= 0.19,
  lean: x => !x.cont && ok(x.f, 'lean') && Math.abs(x.f.slope) >= 0.27, head: x => !x.cont && ok(x.f, 'head') && x.f.head >= 0.12, cont: x => x.cont && ok(x.f, '') };
const cells = Object.keys(GROUP).flatMap(g => [0, 1].flatMap(long => [1, -1].map(dir => ({ g, long, dir, set: '', got: null as Item | null }))));
cells.forEach((c, i) => { c.set = (i + Math.floor(i / 4)) % 2 ? 'idx_4h_300' : 'idx_1d_300' });
const used = new Set<string>(), names: Record<string, string[]> = {}, seen: Record<string, number> = {};
for(const set of ['idx_1d_300', 'idx_4h_300']){ const all = fs.readdirSync(`verification/chart_patterns/datasets/${set}`).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)); for(let i = all.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] } names[set] = all }
for(const set of ['idx_1d_300', 'idx_4h_300']) for(const ticker of names[set]){
  const open = cells.filter(c => c.set === set && !c.got); if(!open.length) break; if(used.has(ticker)) continue;
  const w = loadFrom(`verification/chart_patterns/datasets/${set}`, ticker) as Stock, a = Math.max(0, w.C.length - 1500), s = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(k => [k, w[k].slice(a)])) as unknown as Stock;
  const shown = (scanPatterns(s, { ...FLAG_V0, families: ['wave', 'sideways'] }).patterns as Pattern[]).filter(p => !p.duplicateOf), conts = shown.filter(p => p.type.startsWith('continuation'));
  const items = shown.filter(p => (p.type === 'resistance_breakout' || p.type === 'support_breakdown') && p.times.confirmed !== null).map(p => { const x0 = p.anchors[0].index, t = p.times.confirmed as number;
    return { set, ticker, s, p, f: boxFigures(s, p), cont: conts.some(c => c.dir === p.dir && c.times.firstSeen <= t && c.anchors[1].index <= x0 + 5 && (c.times.confirmed ?? c.times.outcome ?? Infinity) >= t) } });
  for(const x of items) for(const g of Object.keys(GROUP)) if(GROUP[g](x)) seen[g] = (seen[g] ?? 0) + 1;
  for(let i = items.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [items[i], items[j]] = [items[j], items[i]] }
  for(const c of open){ const x = items.find(q => q.p.dir === c.dir && Number(q.f.bars >= FLAG_V0.sideways.lowerTfBelowBars) === c.long && GROUP[c.g](q)); if(x){ c.got = x; used.add(ticker); break } }
}
const picked = cells.filter(c => c.got); for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const key = picked.map((c, i) => ({ id: 'k' + String(i + 1).padStart(2, '0'), group: c.g, set: c.set, ticker: c.got!.ticker, patternId: c.got!.p.id, dir: c.dir, start: c.got!.s.T[c.got!.p.anchors[0].index], breakout: c.got!.s.T[c.got!.p.times.confirmed as number], figures: c.got!.f, fingerprint: c.got!.p.fingerprint }));
/* the first point alone: the engine's two points joined say nothing about a box */
const svgs = picked.map(c => renderSvg(c.got!.s, { ...c.got!.p, anchors: c.got!.p.anchors.slice(0, 1) }, { lines: true, hideAfter: c.got!.p.times.confirmed as number, before: Math.max(40, Math.round(1.2 * c.got!.f.bars)), after: 8, width: 640, height: 380 }));
fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(path.join(path.dirname(target), `key-${TAG}.json`), JSON.stringify({ tag: TAG, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 }), imgs: string[] = [];
for(const x of svgs){ await page.setContent(`<body style="margin:0"><div id="g" style="display:inline-block;line-height:0">${x}</div></body>`); imgs.push((await page.locator('#g').screenshot({ type: 'jpeg', quality: 82 })).toString('base64')) }
await browser.close();
const BTN = [['Y', 'Benar, kotaknya pas'], ['A', 'Sideways, tapi kotak mulai terlalu awal'], ['L', 'Sideways, tapi garisnya terlalu lebar'], ['M', 'Bukan sideways: miring atau melengkung'], ['C', 'Ini Continuation'], ['N', 'Bukan sideways, alasan lain'], ['R', 'Ragu']];
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri Sideways (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#5f5f5f;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px;margin-top:8px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.ans{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px;text-align:left}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Sideways channel (${TAG})</h1><p>${key.length} kotak yang dilaporkan mesin sekarang, dari harga saham asli tanpa nama dan tanggal. Dua garis hitam = batas atas dan bawah kotak menurut mesin; titik biru = awal kotak; segitiga ungu = candle breakout. Nilai bentuk kotaknya, bukan hasilnya.</p>
<div class="card"><div id="hd" style="font-weight:600"></div><img id="im" alt="gambar kotak sideways"><div style="margin-top:10px;font-weight:600">Apakah ini sideways channel yang benar?</div>
<div class="ans">${BTN.map(([v, t], n) => `<button data-v="${v}" class="b">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" aria-label="Catatan" placeholder="Catatan (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft"></b><textarea id="ta" readonly aria-label="Jawaban"></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#5f5f5f"></span></div></div>
<script>const ITEMS=${JSON.stringify(key.map((k, i) => ({ id: k.id, tf: k.set.includes('1d') ? 'harian' : '4 jam', n: k.figures.bars, d: k.dir, a: imgs[i] })))},KEY='cp-sw-${TAG}',TAG='${TAG}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.b')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.tf+' · '+it.n+' candle · tembus ke '+(it.d===1?'atas':'bawah');$('im').src='data:image/jpeg;base64,'+it.a;for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);
 $('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1;$('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show();scrollTo(0,0)}else{show();$('fin').scrollIntoView({behavior:'smooth'})}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)b.click()});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html); console.log(JSON.stringify({ tag: TAG, items: key.length, groups: Object.fromEntries(Object.keys(GROUP).map(g => [g, key.filter(k => k.group === g).length])), seen, missing: cells.filter(c => !c.got).map(c => `${c.g} ${c.long ? 'long' : 'short'} ${c.dir}`), kb: Math.round(html.length / 1024) }));
