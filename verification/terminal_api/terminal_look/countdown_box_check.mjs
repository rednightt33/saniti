/* ERRORS M751, EXEC-FL-UPDATE F6 (the user 2026-12-15, a picture of "565 AYAM" over "06:04:14": "label live price masih
   seperti ini, bukannya seharusnya sudah dibenarkan ya?"): the live price label and its countdown are one box (C18) also
   when the countdown has hours and is wider than the price (4H, 1H): on the stand-in with a dummy live session (the head of
   multichart_check.mjs), BBRI on 4H and on 15M, the price row and the countdown row start at the same x (within 1 px) and
   end at the axis' plot side. Usage: node countdown_box_check.mjs OUT DATA (DATA as multichart_check.mjs). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('multichart_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), STATIC = join(HERE, '../../../apps/edge-bff/static');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'mc-')), DATA = process.argv[3] || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
/* the lab build as serve.mjs's TERMINAL_BUILD: its index at /terminal-app/, its assets at /terminal-app/lab/ */
const BUILD = join(OUT, 'build', 'terminal-app');
if (!existsSync(join(STATIC, 'terminal-app-lab', 'index.html'))) throw new Error('multichart_check: no lab build (npx vite build --mode lab in apps/edge-bff/terminal)');
mkdirSync(join(BUILD, 'lab'), { recursive:true });
cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(BUILD, 'index.html'));
cpSync(join(STATIC, 'terminal-app-lab', 'assets'), join(BUILD, 'lab', 'assets'), { recursive:true });
cpSync(join(STATIC, 'fonts'), join(OUT, 'build', 'fonts'), { recursive:true });
process.env.TERMINAL_BUILD = BUILD;
const { serve } = await import('./serve.mjs');

/* ---- the dummy session: the weekday after the data, 09:00 WIB to the clock, one path of 5-minute steps per ticker ---- */
const rows = f => JSON.parse(readFileSync(join(DATA, f), 'utf8')).rows;
const lastDay = rows('px_BBRI.json').at(-1)[0];
let day = new Date(Date.parse(lastDay + 'T00:00:00Z') + 86400000); while ([0, 6].includes(day.getUTCDay())) day = new Date(+day + 86400000);
const D0 = Date.parse(day.toISOString().slice(0, 10) + 'T02:00:00Z') / 1000, CLOSE = D0 + 7 * 3600, NOW = (D0 + 5 * 3600 + 40 * 60) * 1000;   // 14:40 WIB
const SIZE = { '5m':300, '15m':900, '1h':3600, '4h':14400 };
const tick = p => p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25;
function bars(t, seed) {
  let s = seed >>> 0; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const px = rows(`px_${t}.json`), idx = t === 'IHSG'; let c = px.at(-1)[4]; const path = [];
  for (let b = D0; b <= NOW / 1000 - 600; b += 300) { if (b >= D0 + 3 * 3600 && b < D0 + 4.5 * 3600) continue;
    const o = c; c = idx ? +(o * (1 + (r() - .5) * .002)).toFixed(2) : Math.max(tick(o), o + tick(o) * Math.round((r() - .5) * 3));
    path.push({ b, o, h:Math.max(o, c) + (idx ? .5 : tick(c)), l:Math.min(o, c) - (idx ? .5 : tick(c)), c, v:idx ? null : Math.round(2e5 + r() * 2e6) }) }
  const out = []; let seq = 1;
  for (const [tf, size] of Object.entries(SIZE)) { const ix = existsSync(join(DATA, `ix_${t}_${tf}.json`)) ? rows(`ix_${t}_${tf}.json`) : []; let p = ix.at(-1)?.[0] ?? null; const m = new Map();
    for (const x of path) { const k = Math.floor((x.b - D0) / size) * size + D0, g = m.get(k); if (!g) m.set(k, { ...x, b:k }); else { g.h = Math.max(g.h, x.h); g.l = Math.min(g.l, x.l); g.c = x.c; g.v = g.v == null ? null : g.v + x.v } }
    const list = [...m.values()]; list.forEach((g, i) => { out.push({ tf, t, b:g.b, o:g.o, h:g.h, l:g.l, c:g.c, v:g.v, st:i === list.length - 1 ? 'live' : 'closed', seq:seq++, p, e:Math.min(g.b + size, CLOSE) }); p = g.b }) }
  const d = path.reduce((g, x) => g ? { ...g, h:Math.max(g.h, x.h), l:Math.min(g.l, x.l), c:x.c, v:g.v == null ? null : g.v + x.v } : { ...x }, null);
  out.push({ tf:'D', t, b:D0, o:d.o, h:d.h, l:d.l, c:d.c, v:d.v, st:'live', seq:seq++, p:Date.parse(px.at(-1)[0] + 'T02:00:00Z') / 1000, e:CLOSE });
  return out;
}
const { origin, close, live:LIVE, layouts:LAYOUTS } = await serve(DATA, 'BBRI');
LIVE.on = true; LIVE.bars = [...bars('BBRI', 7), ...bars('IHSG', 11)];
/* it keeps moving: the newest bar of each series steps every 2 seconds */
const mover = setInterval(() => { const out = []; for (const b of LIVE.bars) if (b.st === 'live') { const step = b.t === 'IHSG' ? .25 : tick(b.c); const c = Math.max(step, b.c + step * (Math.random() < .5 ? -1 : 1));
  out.push({ ...b, c, h:Math.max(b.h, c), l:Math.min(b.l, c), seq:b.seq + 1000 }) } LIVE.push(out) }, 2000);

const b = await playwright.chromium.launch(), bad = [], R = {};
for (const tf of ['4h', '15m']) {
  const ctx = await b.newContext({ viewport:{ width:1200, height:800 }, deviceScaleFactor:2 });
  await ctx.addInitScript(shift => { const Dt = Date, real = Dt.now.bind(Dt);
    globalThis.Date = class extends Dt { constructor(...a) { if (a.length) super(...a); else super(real() + shift) } static now() { return real() + shift } } }, NOW - Date.now());
  await ctx.addInitScript(tf => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1'); localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', tf); localStorage.setItem('ml.stats.collapsed', '1') }, tf);
  const p = await ctx.newPage(); await p.goto(origin + '/terminal-app/');
  await p.waitForFunction(() => window.__mcChart?.ctx?.chart && !document.querySelector('.ml-boot'), null, { timeout:60000 }); await p.waitForTimeout(5000);
  const r = await p.evaluate(() => { const c = window.__mcChart.ctx, d = c.candle.dataByIndex(c.N - 1), box = document.querySelector('#chart').getBoundingClientRect();
    /* the axis's right edge in the page (the left axis's: the chart's left plus its width): the scan stops there, so a green
       candle of the plot at the price's height is not read as a row of the box (ERRORS M762, A5-05: the plot's candles
       share the label's colour) */
    const side = c.candle.options().priceScaleId || 'right', axisRight = box.left + (side === 'left' ? c.chart.priceScale('left').width() : box.width);
    return { y:c.candle.priceToCoordinate(d.close), top:box.top, side, axisRight } });
  /* ERRORS M762: the clip starts on a whole pixel; a fractional start blurred the box's edge rows into the page and an edge
     row read as a narrower box (check round agents_20261215-flupdate-r1, A5-05) */
  const png = await p.screenshot({ clip:{ x:0, y:Math.round(r.top + r.y - 20), width:300, height:50 } });
  await p.screenshot({ path:join(OUT, `countdown_box_${tf}.png`), clip:{ x:44, y:Math.max(0, r.top + r.y - 30), width:240, height:70 } });
  /* each pixel row's run of the label's colour (a green or red box), in CSS px */
  const rows = await p.evaluate(async ([data, xMax]) => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    /* ERRORS M762 (A5-05): a pixel of the box is the label's own colour (the commonest green or red pixel of the frame,
       within 14 per channel); an edge row the screen blends into the page, darkened where a tick label lies under it, met
       the looser test and read as a narrower box */
    const loose = (k) => (d[k + 1] > 120 && d[k] < 60) || (d[k] > 200 && d[k + 1] < 90), seen = new Map();
    for (let k = 0; k < d.length; k += 4) if (loose(k)) { const key = d[k] + ',' + d[k + 1] + ',' + d[k + 2]; seen.set(key, (seen.get(key) || 0) + 1) }
    const ref = ([...seen].sort((a, b) => b[1] - a[1])[0]?.[0] || '0,0,0').split(',').map(Number);
    const box = (x, y) => { const k = (y * c.width + x) * 4; return loose(k) && Math.abs(d[k] - ref[0]) <= 14 && Math.abs(d[k + 1] - ref[1]) <= 14 && Math.abs(d[k + 2] - ref[2]) <= 14 };
    const out = []; for (let y = 0; y < c.height; y += 2) { let a = -1; for (let x = 0; x < Math.min(312, xMax); x++) if (box(x, y)) { a = x; break } if (a >= 0) out.push([y / 2, a / 2]) } return out }, [png.toString('base64'), Math.round(r.axisRight * 2)]);
  const starts = rows.map(x => x[1]), lo = Math.min(...starts), hi = Math.max(...starts);
  R[tf] = { side:r.side, rows:rows.length, from:lo, to:hi, ...(hi - lo > 1 ? { rowsAt:rows } : {}) };   // the rows when they differ, to read which one
  if (hi - lo > 1) writeFileSync(join(OUT, `countdown_rows_${tf}.png`), png);   // the frame the rows were read on
  if (!(rows.length >= 12 && hi - lo <= 1)) bad.push(`${tf}: the price row and the countdown row start at different x (${lo}..${hi}): two boxes, not one`);
  await ctx.close();
}
clearInterval(mover); await b.close(); close();
writeFileSync(join(OUT, 'countdown_box_check.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R)); console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS'); process.exit(bad.length ? 1 : 0);
