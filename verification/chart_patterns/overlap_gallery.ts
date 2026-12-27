/* EXEC-CHART-PATTERNS CP217: gallery B1, the pictures of overlap_study.ts. Four groups, each picture cut at the breakout
   bar of the base or the sideways box: (1) a base that goes on (rally-base-rally, drop-base-drop) beside the continuation
   of the same structure; (2) a sideways break inside a continuation's pause that does not break out with it, beside that
   continuation as the engine shows it at that bar; (3) a sideways break no continuation shows; (4) a base that reverses
   (drop-base-rally, rally-base-drop) no continuation shows. At random, one picture a stock. No outcome is shown.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/overlap_gallery.ts --rows <folder of overlap_study's files> --out verification/chart_patterns/out/gallery_B1.html [--seed 3] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { loadFrom, type Stock } from './replay.ts';
const opt = (n: string, d = '') => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : d }, TAG = opt('--tag', 'B1'), target = opt('--out'), r = rng(Number(opt('--seed', '3'))), BARS = 1500;
interface Row { s: string; id: string; type: string; dir: number; t: string; bars: number; ltf: boolean; cont: string | null; gap: number | null; other: string[]; set: string }
const rows: Row[] = fs.readdirSync(opt('--rows')).filter(f => /^(1d|4h)_\d\.json$/.test(f)).flatMap(f => { const d = JSON.parse(fs.readFileSync(path.join(opt('--rows'), f), 'utf8')); return d.rows.map((x: Row) => ({ ...x, set: d.set })) });
const goes = (t: string) => t === 'rally_base_rally' || t === 'drop_base_drop', turns = (t: string) => t === 'drop_base_rally' || t === 'rally_base_drop', side = (t: string) => t === 'resistance_breakout' || t === 'support_breakdown';
const GROUPS: { n: number; pair: boolean; title: string; f: (x: Row) => boolean }[] = [
  { n: 4, pair: true, title: 'Base yang melanjutkan, dan Continuation untuk struktur yang sama', f: x => goes(x.type) && x.cont !== null && x.gap !== null && Math.abs(x.gap) <= 5 },
  { n: 4, pair: true, title: 'Sideways di dalam Continuation, breakout-nya tidak bersamaan', f: x => side(x.type) && !x.ltf && x.cont !== null && (x.gap === null || x.gap > 5) },
  { n: 6, pair: false, title: 'Sideways yang tidak ditangkap Continuation', f: x => side(x.type) && !x.ltf && x.cont === null },
  { n: 4, pair: false, title: 'Base yang berbalik (tidak ditangkap Continuation)', f: x => turns(x.type) && x.cont === null },
];
const NAME: Record<string, string> = { rally_base_rally: 'Base lanjut naik (Rally-Base-Rally)', drop_base_drop: 'Base lanjut turun (Drop-Base-Drop)', drop_base_rally: 'Base berbalik naik (Drop-Base-Rally)', rally_base_drop: 'Base berbalik turun (Rally-Base-Drop)', resistance_breakout: 'Sideways, tembus ke atas', support_breakdown: 'Sideways, tembus ke bawah', continuation_up: 'Continuation naik', continuation_down: 'Continuation turun' };
const used = new Set<string>(), items: { id: string; group: string; pair: boolean; tf: string; na: string; nb: string }[] = [], svgs: string[] = [], key: unknown[] = [];
GROUPS.forEach((g, gi) => {
  for(const want of [1, -1]) for(let got = 0, tries = 0, pool = rows.filter(x => g.f(x) && x.dir === want); got < g.n / 2 && tries < 60 && pool.length; tries++){
    const x = pool[Math.floor(r() * pool.length)]; if(used.has(x.s)) continue;
    const s = loadFrom(`verification/chart_patterns/datasets/${x.set}`, x.s) as Stock, a = Math.max(0, s.C.length - BARS), t = s.T.indexOf(x.t), w = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(k => [k, s[k].slice(a, t + 1)])) as unknown as Stock, end = w.C.length - 1;
    const now = scanPatterns(w, FLAG_V0).patterns.filter(p => p.duplicateOf === null) as Pattern[], p = now.find(q => q.id === x.id); if(!p) continue;
    const c = g.pair ? now.filter(q => q.type.startsWith('continuation') && q.dir === x.dir && q.id === x.cont && (q.times.confirmed === null ? q.stage === 'awaiting' || q.stage === 'forming' : end - q.times.confirmed <= 5))[0] : undefined;
    if(g.pair && !c) continue;
    const both = c ? [p, c] : [p], i0 = Math.max(0, Math.min(...both.map(q => q.anchors[0].index)) - 40), wide = { ...{ lines: true, hideAfter: end, after: 8, width: 640, height: 330 } };
    if(end - i0 > 330) continue;
    for(const q of both) svgs.push(renderSvg(w, q, { ...wide, before: q.anchors[0].index - i0 }));
    if(!c) svgs.push('');
    used.add(x.s); got++;
    const id = 'b' + String(items.length + 1).padStart(2, '0');
    items.push({ id, group: g.title, pair: g.pair, tf: x.set.includes('1d') ? 'harian' : '4 jam', na: NAME[x.type], nb: c ? NAME[c.type] + (c.times.confirmed === end ? ' (breakout di candle yang sama)' : c.times.confirmed === null ? ' (masih menunggu breakout)' : ` (sudah breakout ${end - c.times.confirmed} candle sebelumnya)`) : '' });
    key.push({ id, group: gi + 1, ...x });
  }
});
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 }), imgs: string[] = [];
for(const x of svgs){ if(!x) { imgs.push(''); continue } await page.setContent(`<body style="margin:0"><div id="g" style="display:inline-block;line-height:0">${x}</div></body>`); imgs.push((await page.locator('#g').screenshot({ type: 'jpeg', quality: 82 })).toString('base64')) }
await browser.close();
fs.writeFileSync(path.join(path.dirname(target), `key-${TAG}.json`), JSON.stringify({ tag: TAG, items: key }, null, 1));
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri Base dan Sideways (${TAG})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#5f5f5f;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px}.lbl{font-weight:600;margin:10px 0 4px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>Perlukah Base dan Sideways? (${TAG})</h1><p>${items.length} gambar dari harga saham asli, tanpa nama saham dan tanggal. Setiap gambar berhenti di candle breakout pola Base atau Sideways. Garis biru putus-putus = tiang; garis hitam = garis breakout dan batas kotak; segitiga ungu = candle breakout.</p>
<div class="card"><div id="hd" style="font-weight:600"></div><div id="gr" style="color:#5f5f5f"></div><div class="lbl" id="la"></div><img id="ia" alt="gambar pola"><div id="two"><div class="lbl" id="lb"></div><img id="ib" alt="gambar continuation"></div>
<div id="q" style="margin-top:10px;font-weight:600"></div><div class="row" id="bs"></div>
<input id="nt" aria-label="Catatan" placeholder="Catatan (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft"></b><textarea id="ta" readonly aria-label="Jawaban"></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#5f5f5f"></span></div></div>
<script>const ITEMS=${JSON.stringify(items.map((x, i) => ({ ...x, a: imgs[2 * i], b: imgs[2 * i + 1] })))},KEY='cp-ov-${TAG}',TAG='${TAG}',P=[['C','Continuation saja cukup'],['D','Perlu dua-duanya'],['R','Ragu']],O=[['P','Perlu, tetap tampilkan'],['H','Tidak perlu, hapus'],['R','Ragu']];let A={},N={},i=0;const $=id=>document.getElementById(id);
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.tf;$('gr').textContent=it.group;$('ia').src='data:image/jpeg;base64,'+it.a;$('la').textContent=it.na;$('two').hidden=!it.pair;if(it.pair){$('lb').textContent=it.nb;$('ib').src='data:image/jpeg;base64,'+it.b}
 $('q').textContent=it.pair?'Apakah gambar bawah (Continuation) saja sudah cukup?':'Perlukah pola ini tetap ditampilkan?';$('bs').innerHTML='';(it.pair?P:O).forEach(([v,t],n)=>{const b=document.createElement('button');b.className='grow'+(A[it.id]===v?' on':'');b.dataset.v=v;b.innerHTML=t+'<kbd>'+(n+1)+'</kbd>';b.onclick=()=>ans(v);$('bs').append(b)});
 $('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1;$('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show();scrollTo(0,0)}else{show();$('fin').scrollIntoView({behavior:'smooth'})}}
$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=$('bs').children[Number(e.key)-1];if(b)b.click()});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
fs.writeFileSync(target, html); console.log(JSON.stringify({ tag: TAG, items: items.length, groups: GROUPS.map(g => items.filter(x => x.group === g.title).length), kb: Math.round(html.length / 1024) }));
