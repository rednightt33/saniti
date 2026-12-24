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

   node ... verification/chart_patterns/pole_cut_gallery.ts --out verification/chart_patterns/out/gallery_T3.html

   --table <answers of T3 as pasted> [--notes '{"p06":"..."}'] writes verification/chart_patterns/labels/pole_cut.json and draws nothing: for
   every judged pole its bars under each form of the rule (FORMS: the search space, no limit), and T3's answers with
   the old and the new pole's bars. Figures and answers only: no stock, date or price. scripts/chart_pattern_limits.py
   derives the engine's form and floor from it (calibration.ts WAVE_POLE_CUT). */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAG_V0 } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { boxPole, poleCuts } from '../../apps/edge-bff/chartpatterns/src/wave.ts';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { rng } from './items.ts';
import { loadFrom, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const TAG = opt('--tag', 'T3'), target = opt('--out'), SHARE = Number(opt('--share', '0.2')), BARS = Number(opt('--bars', '8')), SIZE = Number(opt('--size', '0.25')), seed = Number(opt('--seed', '3'));
const TABLE = opt('--table');
if(!target && !TABLE) throw new Error('pole_cut_gallery: --out <file.html> or --table "<answers>"');
const FORMS = [0.1, 0.14, 0.2, 0.25, 0.3].flatMap(sh => [5, 8, 12, 15].flatMap(b => [0, 0.15, 0.25, 0.35].map(z => [sh, b, z] as const)));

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
interface Item { rd: string; g: string; id: string; set: string; tf: string; ticker: string; cls: string; dir: 1 | -1; l0: number; h1: number; t: number; start: number; said: string; s: Stock }
const all: Item[] = [], stocks = new Map<string, Stock>();
for(const g of ['P5', 'T1', 'T2']) for(const it of JSON.parse(fs.readFileSync(path.join(OUT, 'pullback_gallery', `key-${g}.json`), 'utf8')).items){
  const k = it.set + '|' + it.ticker, s = stocks.get(k) ?? stocks.set(k, loadFrom(path.join(HERE, 'datasets', it.set), it.ticker)).get(k)!;
  all.push({ rd: String(it.engine_id).includes(':ltf') ? 'main' : 'box', g, id: it.id, set: it.set, tf: it.timeframe, ticker: it.ticker, cls: it.class, dir: it.dir, l0: it.pole_start, h1: it.pole_end, t: it.cut, start: recut(s, it.dir, it.pole_start, it.pole_end, SHARE, BARS, SIZE), said: said(g, it.id), s });
}
const moved = all.filter(q => q.start !== q.l0 && q.said && q.said !== 'R'), r = rng(seed);
for(let k = moved.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [moved[k], moved[j]] = [moved[j], moved[k]] }

if(TABLE){
  /* the pole the ENGINE reads on each judged top, per form: wave.ts boxPole itself (its checks decide whether a cut
     pole still is a pole), on the engine's own average range */
  const ans = Object.fromEntries(TABLE.trim().split(/\s+/).slice(1).map(x => x.split('=')));
  const neg = (a: number[]) => Float64Array.from(a, x => -x), envs = new Map<Stock, { atr: (number | null)[]; up: unknown; down: unknown }>();
  const envOf = (s: Stock) => envs.get(s) ?? envs.set(s, { atr: F.atr({ T: s.T, O: s.O, H: s.H, L: s.L, C: s.C, V: s.V }, { length: FLAG_V0.atrLength }).atr as (number | null)[],
    up: { d: 1, hi: Float64Array.from(s.H), lo: Float64Array.from(s.L), cl: Float64Array.from(s.C), op: Float64Array.from(s.O) }, down: { d: -1, hi: neg(s.L), lo: neg(s.H), cl: neg(s.C), op: neg(s.O) } }).get(s)!;
  const r2 = (x: number) => Math.round(x * 1e4) / 1e4;
  /* with the cut off, the pole the engine's boxPole reads on the top (the cross-check of the reader, ERRORS M1029) */
  const wholeBars = (q: Item) => {
    const e = envOf(q.s), v = (q.dir === 1 ? e.up : e.down) as { hi: Float64Array }, box = { ...FLAG_V0.wave.box, cut: 0 };
    const p = boxPole({ n: q.s.C.length, config: { ...FLAG_V0, wave: { ...FLAG_V0.wave, box } }, atr: e.atr, key: () => null } as never, v as never, { index: q.h1, price: v.hi[q.h1] });
    return 'refused' in p ? null : q.h1 - p.l0.index;
  };
  /* the starts the engine's poleCuts reads under a form, each as [the pole's bars, its size in the engine's average range at its start] */
  const chain = (q: Item, f: readonly [number, number, number]) => {
    const e = envOf(q.s), v = (q.dir === 1 ? e.up : e.down) as { hi: Float64Array; lo: Float64Array };
    return poleCuts(v as never, q.l0, q.h1, { cut: 1, cutShare: f[0], cutBars: f[1], cutSize: f[2] }).map(x => [q.h1 - x, r2((v.hi[q.h1] - v.lo[x]) / (e.atr[x] as number))]);
  };
  /* the user's named continuation cases (labels/wave_cases.json, CP110 to CP113): poles the user drew or called exact,
     each an accepted pole of the box reader (answer Y) */
  const cases: Item[] = (JSON.parse(fs.readFileSync(path.join(HERE, 'labels/wave_cases.json'), 'utf8')).cases as { case: string; dataset: string; ticker: string; id: string }[]).map(c => {
    const k = c.dataset + '|' + c.ticker, st = stocks.get(k) ?? stocks.set(k, loadFrom(path.join(HERE, 'datasets', c.dataset), c.ticker)).get(k)!;
    const [type, a, b] = c.id.split(':'), l0 = st.T.indexOf(a), h1 = st.T.indexOf(b);
    if(l0 < 0 || h1 <= l0) throw new Error('pole_cut_gallery: the case ' + c.case + ' is not found in its dataset');
    return { rd: 'box', g: 'case', id: c.case, set: c.dataset, tf: '1D', ticker: c.ticker, cls: 'stock', dir: type === 'continuation_up' ? 1 : -1, l0, h1, t: h1, start: l0, said: 'Y', s: st };
  });
  const judged = [...all.filter(q => q.said && q.said !== 'R'), ...cases];
  const doc = {
    about: "The continuation's own pole reader (EXEC-CHART-PATTERNS CP185 to CP188): the poles the user judged in the galleries P5, T1 and T2 and the user's named continuation cases (from 'case': poles the user drew or called exact) (answer: Y fine, V very fine, Z zigzag, S start or end misplaced, N no pole; reader: box, the whole move since the price was last above the pole's top, or main, the flags' pole of pole.ts, which the cut does not touch). For each form of the rule cutShare|cutBars|cutSize (wave.ts poleCuts: an episode against the pole counts when it lasts at least cutShare of the pole's bars and at least cutBars bars and its closes fall at least cutSize of the pole's height; the pole starts at the lowest low of the last such episode, read again on the shorter pole), chains holds the starts the engine's own poleCuts reads on that top, each as [the pole's bars, its size in average ranges]; engine_whole_bars is the pole the engine's boxPole reads with the cut off. t3: the answers to gallery T3, which showed the whole move (grey) and the pole of the form t3_form cut to the end (red, new_bars, new_atr): B the new pole is right, L the old one, K both fine, S both wrong, R unsure. Figures and answers only: no stock, date or price. Written by verification/chart_patterns/pole_cut_gallery.ts --table; scripts/chart_pattern_limits.py derives calibration.ts WAVE_POLE_CUT from it and from nothing else.",
    forms: FORMS.map(f => f.join('|')), t3_form: [SHARE, BARS, SIZE].join('|'), t3_notes: JSON.parse(opt('--notes', '{}')), t3_as_pasted: TABLE.trim(),
    poles: judged.map(q => ({ from: q.g, id: q.id, reader: q.rd, answer: q.said, pole_bars: q.h1 - q.l0, ...(q.rd === 'box' ? { engine_whole_bars: wholeBars(q), chains: FORMS.map(f => chain(q, f)) } : {}) })),
    t3: moved.map((q, i) => { const c = q.rd === 'box' ? chain(q, [SHARE, BARS, SIZE]) : [], last = c[c.length - 1];
      if(q.rd === 'box' && (!last || last[0] !== q.h1 - q.start)) throw new Error(`pole_cut_gallery: the engine's poleCuts ends elsewhere than the pole gallery T3 showed on ${q.g} ${q.id}`);
      return { id: 'p' + String(i + 1).padStart(2, '0'), from: q.g, from_id: q.id, reader: q.rd, earlier_answer: q.said, answer: ans['p' + String(i + 1).padStart(2, '0')], pole_bars: q.h1 - q.l0, new_bars: q.h1 - q.start, ...(last ? { new_atr: last[1] } : {}) } }),
  };
  if(doc.t3.some(x => !x.answer)) throw new Error('pole_cut_gallery: an answer of T3 is missing');
  const off = doc.poles.filter(p => p.reader === 'box' && p.engine_whole_bars !== p.pole_bars);
  if(off.length) throw new Error('pole_cut_gallery: with the cut off the engine reads another pole than the gallery showed on ' + off.map(p => p.from + ' ' + p.id).join(', '));
  fs.writeFileSync(path.join(HERE, 'labels/pole_cut.json'), JSON.stringify(doc).replace(/\{"from"/g, '\n {"from"').replace(/\{"id"/g, '\n {"id"') + '\n');
  console.log(JSON.stringify({ table: 'labels/pole_cut.json', poles: doc.poles.length, box: doc.poles.filter(p => p.reader === 'box').length, forms: FORMS.length, t3: doc.t3.length }));
  process.exit(0);
}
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
