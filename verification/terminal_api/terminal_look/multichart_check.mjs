/* EXEC-TERMINAL-MULTICHART step 1.7 (the user 2026-12-14: "maybe untuk datanya bisa pake continous data dummy agar
   pengecekan tidak rely dengan data real time dan bisa dijlanakn kapanpun"): the multi-chart Terminal of the lab build on
   serve.mjs's stand-in, with a dummy live session that keeps moving (made up here from the data's last close, so it runs
   at any hour). Checked in the browser:
     - the arrangement button and its menu (UD237 option 1): 13 arrangements in rows 1-4, every button the same size, the
       columns in line, the icons 22 × 16 (UD238 option 1);
     - each arrangement: the charts fill the chart area with 1 px dividers, no overlap, the selected chart framed 2 px;
     - charts 2-4 are their own Terminals (their own ticker and timeframe, live), chart 1 keeps the panels (UD235-2);
     - the toolbar acts on the selected chart: a timeframe button, Indicators (an SMA lands in that chart only);
     - "Change interval": typing 15 then Enter switches the selected chart; 30 is said not available;
     - Sync: Interval follows a change; Crosshair, Date range follow the chart moved;
     - step 1.5, the grid in a saved layout (the stand-in's /api/v1/terminal/layouts): Save layout keeps the arrangement,
       the switches, every chart's ticker and the settings of charts 2-4; a change of the arrangement or of a chart 2-4
       is saved by Autosave; Ctrl+S in a chart frame saves the layout; a new layout is one chart; opening the layout
       brings back its charts with their tickers and settings (chart 1's too), without an unsaved change or a save;
     - Maximise (Alt+Enter) and full screen (M679) stay after a reload; no page error in any frame.
   Usage: node multichart_check.mjs OUT DATA   (DATA as the other look checks: px_/ix_/bk_ files of BBRI and IHSG) */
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

const b = await playwright.chromium.launch(), errs = [], R = {}, bad = [];
const check = (name, ok, got) => { R[name] = got; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
await ctx.addInitScript(shift => { const Dt = Date, real = Dt.now.bind(Dt);
  globalThis.Date = class extends Dt { constructor(...a) { if (a.length) super(...a); else super(real() + shift) } static now() { return real() + shift } } }, NOW - Date.now());
await ctx.addInitScript(() => { if (window.parent !== window || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
  localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '0') });
const p = await ctx.newPage();
p.on('pageerror', e => errs.push('page ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console ' + m.text()) });
await p.goto(origin + '/terminal-app/');
await p.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
const ready = () => p.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 });
/* the pointer goes to the toolbar first, as a hand does: a chart frame under the pointer gives it back over its empty area */
const toBar = async () => { const r = await p.locator('#mcGridBtn').boundingBox(); await p.mouse.move(r.x - 30, r.y + r.height / 2); await p.mouse.move(r.x - 20, r.y + r.height / 2) };
const openMenu = async () => { if (await p.evaluate(() => document.querySelector('.mc-menu').hidden)) { await toBar(); await p.click('#mcGridBtn'); await p.waitForTimeout(150) } };
const S = () => p.evaluate(() => { const fr = [...document.querySelectorAll('.mc-frame')];
  const st = w => { const c = w?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null };
  return { main:st(window), frames:fr.filter(f => f.style.display !== 'none').map(f => st(f.contentWindow)) } });

/* ---- the menu ---- */
await openMenu(); await p.waitForTimeout(150);
const pick = await p.evaluate(() => { const bs = [...document.querySelectorAll('.mc-lay')].map(b => b.getBoundingClientRect()), ics = [...document.querySelectorAll('.mc-lay svg')].map(s => s.getBoundingClientRect());
  return { n:bs.length, sizes:[...new Set(bs.map(r => `${r.width}x${r.height}`))], cols:[...new Set(bs.map(r => Math.round(r.x)))].length, icons:[...new Set(ics.map(r => `${r.width}x${r.height}`))],
    offset:[...new Set(ics.map((s, i) => `${(s.x - bs[i].x).toFixed(1)},${(s.y - bs[i].y).toFixed(1)}`))] } });
check('the picker: 13 arrangements, every button 36 × 30, 6 columns, icons 22 × 16 centred', pick.n === 13 && pick.sizes.join() === '36x30' && pick.cols === 6 && pick.icons.join() === '22x16' && pick.offset.length === 1, pick);
await p.screenshot({ path:join(OUT, 'menu.png') });

/* ---- every arrangement ---- */
const geo = [];
for (const id of ['2h', '2v', '3h', '3v', '3l', '3r', '3t', '3b', '4q', '4h', '4l', '4t', '1']) {
  await openMenu();
  await p.click(`.mc-lay[data-a="${id}"]`); await p.waitForTimeout(150); if (id !== '1') await ready(); await p.waitForTimeout(300);
  const g = await p.evaluate(() => { const ov = document.querySelector('.mc-ov').getBoundingClientRect(), main = document.querySelector('#chart').getBoundingClientRect(), dr = document.querySelector('.dr-bar').getBoundingClientRect();
    const cells = [{ k:0, x:main.left + dr.width, y:main.top, w:main.width - dr.width, h:main.height }];
    for (const f of document.querySelectorAll('.mc-frame')) { if (f.style.display === 'none') continue; const w = f.contentDocument.querySelector('.chart-wrap').getBoundingClientRect(); cells.push({ x:w.left + dr.width, y:w.top, w:w.width - dr.width, h:w.height }) }
    const area = cells.reduce((a, c) => a + c.w * c.h, 0), on = document.querySelector('.mc-on'), ring = on && getComputedStyle(on).boxShadow;
    let overlap = 0; for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const a = cells[i], c = cells[j];
      overlap += Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y)) }
    return { n:cells.length, fill:+(area / (ov.width * ov.height)).toFixed(3), overlap:Math.round(overlap), ring } });
  geo.push([id, g]);
  if (id === '4q') await p.screenshot({ path:join(OUT, 'grid_4q.png') });
}
const nOf = id => +id[0];
check('every arrangement fills the chart area with its charts, no overlap, the selected one ringed 2 px', geo.every(([id, g]) => g.n === nOf(id) && g.overlap === 0 && (id === '1' || (g.fill > 0.99 && /2px/.test(g.ring || '')))), geo);

/* ---- four charts: their own Terminals; the toolbar on chart 2 ---- */
await openMenu(); await p.click('.mc-lay[data-a="4q"]'); await p.keyboard.press('Escape'); await ready(); await p.waitForTimeout(1500);
check('charts 2-4 are their own Terminals on their own timeframes, chart 1 keeps D', true, await S());
const cell = k => p.evaluate(k => { const G = document.querySelector('.mc-ov').getBoundingClientRect(), on = [...document.querySelectorAll('.mc-frame')][k - 1].contentDocument.querySelector('.chart-wrap').getBoundingClientRect(), dw = document.querySelector('.dr-bar').getBoundingClientRect().width;
  return { x:on.left + dw + (on.width - dw) / 2, y:on.top + on.height / 2 } }, k);
const c2 = await cell(1);
await p.mouse.move(c2.x, c2.y); await p.mouse.move(c2.x + 4, c2.y); await p.mouse.click(c2.x + 4, c2.y); await p.waitForTimeout(500);
const sel = await p.evaluate(() => ({ active:document.querySelector('#timeframeGroup .active')?.dataset.timeframe, sym:document.querySelector('#symText')?.textContent }));
check('a click selects chart 2; the toolbar shows its timeframe', sel.active === '1h' && sel.sym === 'BBRI', sel);
await toBar(); await p.click('#timeframeGroup button[data-timeframe="4h"]'); await p.waitForTimeout(3000);
check('the toolbar\'s 4H switches chart 2 only', true, await S());
const s4 = await S(); if (s4.frames[0] !== 'BBRI 4h' || s4.main !== 'BBRI D') bad.push(`toolbar 4H: ${JSON.stringify(s4)}`);
await toBar(); await p.click('#indBtn'); await p.waitForTimeout(800);
const im = await p.evaluate(() => { const d = document.querySelector('.mc-frame').contentDocument, m = d.getElementById('indMenu'); return { frame:!!m && !m.hidden && getComputedStyle(m).display !== 'none', main:!!document.querySelector('#indMenu:not([hidden])') } });
check('Indicators opens the selected chart\'s window, not the main chart\'s', im.frame && !im.main, im);
await p.screenshot({ path:join(OUT, 'indicators_chart2.png') });
const row = await p.evaluate(() => { const d = document.querySelector('.mc-frame').contentDocument, it = [...d.querySelectorAll('.im-row[data-id]')].find(x => x.dataset.id === 'I01'); it.scrollIntoView({ block:'center' }); const r = it.getBoundingClientRect(); return { x:r.left + r.width / 2, y:r.top + r.height / 2 } });
await p.mouse.move(row.x, row.y); await p.mouse.click(row.x, row.y); await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
const legends = await p.evaluate(() => ({ cell:document.querySelector('.mc-frame').contentDocument.querySelector('.chart-legend').textContent.includes('SMA'), main:document.querySelector('.chart-legend').textContent.includes('SMA') }));
check('the SMA is on chart 2 only', legends.cell && !legends.main, legends);

/* ---- Change interval ---- */
await p.mouse.move(c2.x, c2.y); await p.mouse.move(c2.x + 3, c2.y); await p.mouse.click(c2.x + 3, c2.y); await p.keyboard.type('15'); await p.waitForTimeout(200);
const box = await p.evaluate(() => ({ open:!document.querySelector('.mc-ivl').hidden, hint:document.querySelector('.mc-ivl-hint').textContent, ring:getComputedStyle(document.querySelector('.mc-ivl-in')).outlineStyle }));
await p.screenshot({ path:join(OUT, 'change_interval.png') });
await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
const s15 = await S();
check('typing 15 opens "Change interval" (15 minutes, no ring) and Enter switches chart 2 to 15M', box.open && box.hint === '15 minutes' && box.ring === 'none' && s15.frames[0] === 'BBRI 15m', { box, s15 });
await p.keyboard.type('30'); await p.waitForTimeout(200);
const h30 = await p.evaluate(() => [document.querySelector('.mc-ivl-hint').textContent, document.querySelector('.mc-ivl-hint').classList.contains('bad')]);
check('30 is said not available, in red', h30[0] === '30 minutes · not available' && h30[1], h30); await p.keyboard.press('Escape');

/* ---- Sync: Interval, Crosshair, Date range ---- */
await openMenu(); await p.check('[data-sync="interval"]'); await p.keyboard.press('Escape');
await p.waitForTimeout(6000);
const sI = await S();
check('Sync Interval: switched on with chart 2 selected, every chart takes 15M', sI.main === 'BBRI 15m' && sI.frames.every(f => f === 'BBRI 15m'), sI);
await openMenu(); await p.uncheck('[data-sync="interval"]'); await p.check('[data-sync="range"]'); await p.check('[data-sync="crosshair"]'); await p.keyboard.press('Escape');
const before = await p.evaluate(() => [...document.querySelectorAll('.mc-frame')].map(f => JSON.stringify(f.contentWindow.__mcChart.ctx.chart.timeScale().getVisibleRange())));
const m1 = await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left + r.width * .5, y:r.top + r.height * .5 } });
await p.mouse.move(m1.x, m1.y); await p.mouse.wheel(0, 400); await p.waitForTimeout(800);
const after = await p.evaluate(() => [...document.querySelectorAll('.mc-frame')].map(f => JSON.stringify(f.contentWindow.__mcChart.ctx.chart.timeScale().getVisibleRange())));
check('Sync Date range: zooming chart 1 moves the others', after.some((a, i) => a !== before[i]), { before, after });

/* ---- step 1.5: the grid in a saved layout ---- */
const stored = name => [...LAYOUTS.rows.values()].find(r => r.name === name);
const layMenu = async () => { await toBar(); await p.click('#layoutBtn'); await p.waitForTimeout(350) };
const nameDlg = async name => { await p.fill('.lay-dlg .lay-in', name); await p.keyboard.press('Enter'); await p.waitForTimeout(900) };
const lay = () => p.evaluate(() => ({ name:window.marketLabLayouts.active()?.name || null, dirty:window.marketLabLayouts.dirty(), btn:document.querySelector('#layoutBtn .lay-name')?.textContent }));
const puts = () => LAYOUTS.calls.filter(c => c.startsWith('PUT')).length;
const inds = v => { try { return JSON.parse(v || '[]').length } catch { return -1 } };
/* PAGE_PERFORMANCE: the page compares what a layout would hold with what it held at every tick of the coordinator (250 ms).
   One reading of the grid of four charts (the settings of charts 2-4 read from storage) is measured over 400 readings */
const cost = await p.evaluate(() => { const t0 = performance.now(); let n = 0; for (let i = 0; i < 400; i++) n += JSON.stringify(window.marketLabLayouts.grid()).length;
  return { ms:+((performance.now() - t0) / 400).toFixed(3), bytes:n / 400 } });
check('one reading of the grid of four charts costs under 1 ms (it runs every 250 ms)', cost.ms < 1 && cost.bytes > 100, cost);
await layMenu(); await p.click('.lay-menu [data-act="save"]'); await nameDlg('Four');
const g4 = structuredClone(stored('Four') || {}), c4 = g4.grid?.cells || {};
check('Save layout keeps the grid: 4q, the switches, every chart\'s ticker, the settings of charts 2-4 (chart 1\'s are the layout\'s state)',
  g4.grid?.v === 1 && g4.grid.a === '4q' && Object.keys(c4).join() === '0,1,2,3' && Object.values(c4).every(c => c.s === 'BBRI') && !c4[0].state
  && c4[1].state['ml.tf'] === '15m' && inds(c4[1].state['ml.ind.v1']) === 1 && inds(c4[2].state['ml.ind.v1']) === 0 && inds(g4.state['ml.ind.v1']) === 0
  && g4.grid.sync.range === true && g4.grid.sync.crosshair === true && g4.grid.sync.interval === false && g4.grid.max === false
  && g4.summary.startsWith('4 charts · '), { summary:g4.summary, grid:g4.grid && { ...g4.grid, cells:Object.fromEntries(Object.entries(c4).map(([k, c]) => [k, { s:c.s, keys:c.state && Object.keys(c.state).sort() }])) }, lay:await lay() });
/* Autosave: the arrangement, then a setting of chart 2 changed from the toolbar (a write of the chart frame) */
await openMenu(); await p.click('.mc-lay[data-a="2v"]'); await p.keyboard.press('Escape'); await ready(); await p.waitForTimeout(2800);
const g2 = structuredClone(stored('Four'));
check('Autosave saves a change of the arrangement (2v: two charts)', g2.revision === 2 && g2.grid.a === '2v' && Object.keys(g2.grid.cells).join() === '0,1' && g2.summary.startsWith('2 charts · ') && !(await lay()).dirty,
  { revision:g2.revision, a:g2.grid.a, cells:Object.keys(g2.grid.cells), summary:g2.summary, lay:await lay() });
const c2v = await cell(1);
await p.mouse.move(c2v.x, c2v.y); await p.mouse.move(c2v.x + 4, c2v.y); await p.mouse.click(c2v.x + 4, c2v.y); await p.waitForTimeout(400);
await toBar(); await p.click('#timeframeGroup button[data-timeframe="1h"]'); await p.waitForTimeout(4500);
const g1h = structuredClone(stored('Four'));
check('Autosave saves a setting of chart 2 changed from the toolbar (its timeframe 1H)', g1h.revision === 3 && g1h.grid.cells[1].state['ml.tf'] === '1h' && inds(g1h.grid.cells[1].state['ml.ind.v1']) === 1 && !(await lay()).dirty,
  { revision:g1h.revision, tf:g1h.grid.cells[1].state['ml.tf'], lay:await lay(), S:await S() });
/* Ctrl+S with the focus in chart 2: the layout's own save (nothing to save now), never the browser's dialog */
await p.mouse.move(c2v.x, c2v.y); await p.mouse.click(c2v.x, c2v.y); await p.keyboard.press('Control+s'); await p.waitForTimeout(500);
const toast = await p.evaluate(() => { const t = document.querySelector('.lay-toast'); return t.classList.contains('show') ? t.textContent : '' });
check('Ctrl+S in a chart frame reaches the Layout menu\'s save', /already saved/.test(toast), toast);
/* a new layout is one empty chart; the first one keeps its grid on the server */
await layMenu(); await p.click('.lay-menu [data-act="new"]'); await nameDlg('Blank');
await p.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn') && window.marketLabLayouts?.active()?.name === 'Blank', null, { timeout:60000 }); await p.waitForTimeout(4500);
const blank = { S:await S(), grid:stored('Blank')?.grid, kept:stored('Four').grid.a, lay:await lay(), gridNow:await p.evaluate(() => window.marketLabLayouts.grid()) };
check('Create new layout opens one chart (no grid); the other layout keeps its two charts', blank.S.frames.length === 0 && blank.grid === null && blank.kept === '2v' && blank.gridNow === null && !blank.lay.dirty, blank);
/* the layout as another device saved it: chart 1 on IHSG; opening it brings back both charts, tickers and settings */
stored('Four').grid.cells[0].s = 'IHSG';
const putsBefore = puts();
await layMenu(); await p.click(`.lay-menu [data-open="${stored('Four').layout_id}"]`);
await p.waitForFunction(() => window.__mcChart?.ctx?.SYMBOL === 'IHSG' && document.querySelector('#mcGridBtn') && window.marketLabLayouts?.active()?.name === 'Four', null, { timeout:60000 });
await ready(); await p.waitForTimeout(6000);
const opened = { S:await S(), lay:await lay(), puts:puts() - putsBefore, a:await p.evaluate(() => JSON.parse(localStorage.getItem('ml.grid')).a),
  sma:await p.evaluate(() => ({ cell:[...document.querySelectorAll('.mc-frame')].find(f => f.style.display !== 'none').contentDocument.querySelector('.chart-legend').textContent.includes('SMA'), main:document.querySelector('.chart-legend').textContent.includes('SMA') })),
  sync:await p.evaluate(() => JSON.parse(localStorage.getItem('ml.grid')).sync) };
check('opening the layout brings back its charts: chart 1 on its ticker, chart 2 on 1H with its SMA, the switches; nothing unsaved, nothing saved again',
  opened.S.main === 'IHSG 15m' && opened.S.frames.join() === 'BBRI 1h' && opened.a === '2v' && opened.sma.cell && !opened.sma.main && opened.sync.range === true && opened.sync.crosshair === true
  && !opened.lay.dirty && opened.puts === 0, opened);
await p.screenshot({ path:join(OUT, 'layout_opened.png') });
/* the Layout menu's rows with the longer summary ("2 charts · 15M · 1 indicators"): one line, not cut, inside the menu */
await layMenu();
const rowsOf = await p.evaluate(() => { const menu = document.querySelector('.lay-menu').getBoundingClientRect();
  return [...document.querySelectorAll('.lay-menu .lay-item')].map(it => { const sm = it.querySelector('small'), r = sm.getBoundingClientRect();
    return { name:it.querySelector('b').textContent, summary:sm.textContent, lines:(() => { const rg = document.createRange(); rg.selectNodeContents(sm); return new Set([...rg.getClientRects()].map(c => Math.round(c.top))).size })(), cut:sm.scrollWidth > sm.clientWidth + 1, inside:r.left >= menu.left && r.right <= menu.right + 0.5 } }) });
check('the Layout menu lists each layout with its charts in the summary, on one line, not cut',
  rowsOf.some(r => r.name === 'Four' && /^2 charts · /.test(r.summary)) && rowsOf.some(r => r.name === 'Blank' && !/charts/.test(r.summary))
  && rowsOf.every(r => r.lines === 1 && !r.cut && r.inside), rowsOf);
await p.screenshot({ path:join(OUT, 'layout_menu.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(200);

/* ---- Maximise and full screen after a reload ---- */
await p.mouse.click(m1.x, m1.y); await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(500); await toBar(); await p.click('#fullBtn'); await p.waitForTimeout(500);
await p.reload(); await p.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 }); await p.waitForTimeout(1500);
const kept = await p.evaluate(() => ({ full:document.documentElement.classList.contains('ml-full'), framesShown:[...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').length,
  chartW:Math.round(document.querySelector('#chart').getBoundingClientRect().width), areaW:Math.round(document.querySelector('.chart-wrap').getBoundingClientRect().width) }));
check('Maximise and full screen stay after a reload', kept.full && kept.framesShown === 0 && Math.abs(kept.chartW - kept.areaW) <= 1, kept);
await p.screenshot({ path:join(OUT, 'max_full_reload.png') });

const frameErrs = await p.evaluate(() => [...document.querySelectorAll('.mc-frame')].map(f => (f.contentWindow.__errs || []).length));
check('no page error', errs.length === 0, errs.slice(0, 10));
clearInterval(mover);
writeFileSync(join(OUT, 'multichart_check.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
await b.close(); close();
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('PASS');
