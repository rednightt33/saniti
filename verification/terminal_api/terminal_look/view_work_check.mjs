/* EXEC-REFINE-17DEC RF44 (ERRORS M1006; the user 2026-12-19: "15M layoutnya lag / tidak smooth ... perhatikan page performance
   when carry out these fixes"): what the Terminal does while a chart's view moves, on the built page with BBRI's exported rows
   (PAGE_PERFORMANCE.md rule 3: a view change moves the picture; what follows the view is made once when it rests, and a node is
   written only when its value changes). Counted with the page's performance marks and a mutation observer, so the check holds
   whatever the size of the data (the budget's frame times are measured on the beta's data, EXEC-REFINE-17DEC RF44):
     W1  a drag of the price chart sets the Flow Timeline's cumulative points no time while it moves and once when it rests;
     W2  the Flow Timeline's totals are written no time while it moves and at most once when it rests;
     W3  with the Flow Timeline folded, a drag and its rest set no cumulative point; opening it sets them once;
     W4  two charts (chart 2 on 15M): a drag of chart 2 makes the grid read chart 2's pop-ups only for the gesture's start (it read
         them every 250 ms), and changes nothing in chart 2's page outside its chart and toolbar, while it moves or at rest;
     W5  chart 2's page (a chart frame, no Flow Timeline) sets no cumulative point and writes no total while it is dragged;
     W6  EXEC-REFINE-17DEC RF49 (ERRORS M1012): with I68 (Chart Patterns) on a 5M chart and its cost measured as a frame or more
         (app/offCompute.ts, the stored ml.calc.cost), a timeframe switch and a live change compute it in the Web Worker (marks
         terminal:calc-off, set once its answer is drawn; none terminal:calc-main) and the live change runs no task of 50 ms or
         more on the page while it waits;
     W7  in a browser that never measured it, its first computation runs on the page and stores its cost, and the next one (a
         live change) goes to the worker;
     plus the frame times of chart 2's drag at a 4x slower processor, reported (the fixture is smaller than production).
   Fails (exit 1) on any of them or a page error.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/view_work_check.mjs [DATA]
   DATA  BBRI's and IHSG's exported rows with their 15m bars (multichart_check.mjs): the argument, else $LOOK_DATA. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { cpSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('view_work_check: playwright not found');
})();
const DATA = process.argv[2] || process.env.LOOK_DATA;
if (!DATA) { console.error('usage: view_work_check.mjs DATA'); process.exit(2) }
const { origin, close } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(), errs = [], R = {}, bad = [];
const check = (name, ok, got) => { R[name] = got; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const marks = (pg, name) => pg.evaluate(n => performance.getEntriesByName('terminal:' + n).length, name);

async function page(seed, at = origin) {
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.addInitScript(s => { if (window.parent !== window || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) }, seed);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('page ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console ' + m.text()) });
  await p.goto(at + '/terminal-app/');
  await p.waitForFunction(() => window.__mcChart?.ctx?.chart && window.__flowAll, null, { timeout:60000 });
  await p.waitForTimeout(800);
  return p;
}
/** a drag of the chart at (x, y): 40 moves a frame apart; the counts while it moves (40 frames, under the rest time between
    two moves) and after it rests (let go after a stop) */
async function drag(p, x, y, count) {
  const at0 = await count();
  await p.mouse.move(x, y); await p.mouse.down();
  for (let i = 1; i <= 40; i++) { await p.mouse.move(x - i * 8, y); await p.waitForTimeout(16) }
  const mid = await count();
  await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(800);     // let go after a stop: no throw (smoothNav N2), so it rests
  const end = await count(), d = (a, z) => typeof a === 'number' ? a - z : Object.fromEntries(Object.keys(a).map(k => [k, a[k] - z[k]]));
  return { moving:d(mid, at0), rest:d(end, mid) };
}
const chartMid = p => p.evaluate(() => { const r = document.getElementById('chart').getBoundingClientRect(); return { x:r.left + r.width * .6, y:r.top + r.height * .45 } });

/* ---- one chart ---- */
const p1 = await page({ 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.flow.collapsed':'0', 'ml.flow.cum':'1', 'ml.stats.collapsed':'1' });
let m = await chartMid(p1);
const both = async () => ({ cum:await marks(p1, 'flow-cum'), sum:await marks(p1, 'flow-summary') });
const range = () => p1.evaluate(() => { const r = window.__mcChart.ctx.chart.timeScale().getVisibleLogicalRange(); return r ? +r.from.toFixed(1) : null });
const r0 = await range();
const w = await drag(p1, m.x, m.y, both);
w.moved = { from:r0, to:await range() };
check('W1 the cumulative points: none while the chart moves, once when it rests', w.moved.from !== w.moved.to && w.moving.cum === 0 && w.rest.cum === 1, w);
check('W2 the Flow totals: not written while the chart moves, at most once when it rests', w.moving.sum === 0 && w.rest.sum <= 1, w);
await p1.click('#flowCollapse'); await p1.waitForTimeout(400);
m = await chartMid(p1);
const folded = await drag(p1, m.x, m.y, () => marks(p1, 'flow-cum'));
const c0 = await marks(p1, 'flow-cum'); await p1.click('#flowCollapse'); await p1.waitForTimeout(400);
const opened = (await marks(p1, 'flow-cum')) - c0;
check('W3 folded: no cumulative point set by a drag and its rest; opening the Flow Timeline sets them (again once its view settles)', folded.moving === 0 && folded.rest === 0 && opened >= 1 && opened <= 2, { folded, opened });

/* ---- two charts, chart 2 on 15M ---- */
const grid = JSON.stringify({ a:'2h', active:1, max:false, sync:{ symbol:false, interval:false, crosshair:true, time:false, range:false }, cells:{ 1:{ s:'BBRI' } } });
const p2 = await page({ 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.grid':grid, 'mc.1.ml.symbol':'BBRI', 'mc.1.ml.tf':'15m', 'ml.stats.collapsed':'1' });
await p2.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 });
await p2.waitForTimeout(1500);
const fr = p2.frames().find(f => /[?&]cell=1/.test(f.url()));
const c2 = await p2.evaluate(() => { const f = document.querySelector('.mc-frame'), r = f.contentDocument.querySelector('#chart').getBoundingClientRect(); return { x:r.left + r.width * .6, y:r.top + r.height * .45 } });
await p2.mouse.move(c2.x, c2.y); await p2.mouse.move(c2.x + 4, c2.y); await p2.waitForTimeout(1200);     // the frame takes the pointer; its first reads
await fr.evaluate(() => { window.__out = []; const inside = t => document.querySelector('.chart-wrap')?.contains(t) || document.querySelector('header.tvbar')?.contains(t);
  const name = t => t.nodeType === 1 ? t.tagName.toLowerCase() + (t.id ? '#' + t.id : '') + (typeof t.className === 'string' && t.className ? '.' + t.className.split(' ')[0] : '') : '#text';
  new MutationObserver(rs => { for (const r of rs) if (!inside(r.target)) window.__out.push(`${r.type} ${r.attributeName || ''} ${name(r.target)} ${[...r.addedNodes, ...r.removedNodes].map(name).join(',')}`) })
    .observe(document, { subtree:true, childList:true, attributes:true, characterData:true }) });
// the root's own marks of a gesture (the pointer's kind, a class at its start and end) are not a part of the page changing
const outside = async () => (await fr.evaluate(() => window.__out)).filter(x => !/^attributes \S+ html[.#\s]/.test(x)).length;
const scan = await drag(p2, c2.x + 4, c2.y, async () => ({ scans:await marks(p2, 'grid-popup-scan'), outside:await outside() }));
/* the grid reads a frame's pop-ups again when something outside its chart changed: the root's marks at the gesture's start (at most
   twice, with the read after a transition), never every 250 ms as it did (five times or more in this drag) */
check('W4 the grid reads chart 2\'s pop-ups at most twice while chart 2 is dragged (its start), and nothing outside its chart changes while it moves or at rest',
  scan.moving.scans <= 2 && scan.moving.outside === 0 && scan.rest.outside === 0, { scan, outside:(await fr.evaluate(() => window.__out)).slice(0, 8) });
const cellWork = await drag(p2, c2.x + 4, c2.y, async () => (await marks(fr, 'flow-cum')) + (await marks(fr, 'flow-summary')));
check('W5 chart 2 (no Flow Timeline) sets no cumulative point and writes no total while dragged or at rest', cellWork.moving === 0 && cellWork.rest === 0, cellWork);
/* the frame times at a 4x slower processor (reported) */
const cdp = await p2.context().newCDPSession(p2); await cdp.send('Emulation.setCPUThrottlingRate', { rate:4 });
await p2.evaluate(() => { window.__ft = []; let l = performance.now(); window.__ftOn = true; const f = t => { window.__ft.push(t - l); l = t; if (window.__ftOn) requestAnimationFrame(f) }; requestAnimationFrame(f) });
await p2.mouse.move(c2.x, c2.y); await p2.mouse.down(); for (let i = 1; i <= 40; i++) { await p2.mouse.move(c2.x - i * 8, c2.y); await p2.waitForTimeout(16) } await p2.mouse.up();
const ft = (await p2.evaluate(() => { window.__ftOn = false; return window.__ft })).slice(2).sort((a, z) => a - z);
await cdp.send('Emulation.setCPUThrottlingRate', { rate:1 });
R['chart 2 drag at 4x CPU (reported)'] = { frames:ft.length, p50:+ft[ft.length >> 1]?.toFixed(1), p90:+ft[Math.floor(ft.length * .9)]?.toFixed(1), max:+ft.at(-1)?.toFixed(1) };

/* ---- W6, W7: a heavy indicator's computation leaves the page (RF49) ---- */
/* I68 is a lab item: the lab build, laid out as serve.mjs's TERMINAL_BUILD (its index at /terminal-app/, its assets at
   /terminal-app/lab/), on a second stand-in */
const STATIC = join(dirname(fileURLToPath(import.meta.url)), '../../../apps/edge-bff/static');
if (!existsSync(join(STATIC, 'terminal-app-lab', 'index.html'))) throw new Error('view_work_check: no lab build (npm run build in apps/edge-bff/terminal)');
const LAB = join(mkdtempSync(join(tmpdir(), 'vwc-')), 'build', 'terminal-app');
mkdirSync(join(LAB, 'lab'), { recursive:true });
cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(LAB, 'index.html'));
cpSync(join(STATIC, 'terminal-app-lab', 'assets'), join(LAB, 'lab', 'assets'), { recursive:true });
cpSync(join(STATIC, 'fonts'), join(LAB, '..', 'fonts'), { recursive:true });
const prevBuild = process.env.TERMINAL_BUILD; process.env.TERMINAL_BUILD = LAB;
const lab = await serve(DATA, 'BBRI');
if (prevBuild === undefined) delete process.env.TERMINAL_BUILD; else process.env.TERMINAL_BUILD = prevBuild;
const I68 = JSON.stringify([{ def:'chart_patterns', on:true }]);
const calcMarks = pg => pg.evaluate(() => ({ off:performance.getEntriesByName('terminal:calc-off').length, main:performance.getEntriesByName('terminal:calc-main').length }));
const longTasks = pg => pg.evaluate(() => { window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)) }).observe({ type:'longtask' }) } catch {} });
const liveChange = pg => pg.evaluate(() => { const c = window.__mcChart.ctx, n = c.ohlc.length, b = c.ohlc[n - 1]; b.close = b.close + 7; b.high = Math.max(b.high, b.close); c.liveIndicators(n - 1) });
/* the cost a 5M scan has on the beta (550 ms on 6,065 candles, 2026-12-19), stored as this browser's measure */
const p6 = await page({ 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.ind.v1':I68, 'ml.stats.collapsed':'1', 'ml.calc.cost':JSON.stringify({ chart_patterns:550 / 6065 }) }, lab.origin);
await longTasks(p6);
const m6a = await calcMarks(p6);
await p6.click('#timeframeGroup button[data-timeframe="5m"]');
await p6.waitForFunction(() => document.querySelector('#timeframeGroup .active')?.dataset.timeframe === '5m' && performance.getEntriesByName('terminal:calc-off').length > 0, null, { timeout:30000 }).catch(() => {});
await p6.waitForTimeout(1500);
const m6b = await calcMarks(p6), lt6b = await p6.evaluate(() => window.__lt.slice());
await longTasks(p6); await liveChange(p6); await p6.waitForTimeout(2500);
const m6c = await calcMarks(p6), lt6c = await p6.evaluate(() => window.__lt.slice());
const W6 = { open:m6a, afterSwitch:m6b, afterLive:m6c, bars5m:await p6.evaluate(() => window.__mcChart.ctx.ohlc.length), longSwitch:lt6b, longLive:lt6c };
/* the switch builds the page again: its marks are counted from the new page's start (a switch in place keeps the page) */
check('W6 I68 measured heavy: the 5M switch and a live change compute it in the worker (calc-off, no calc-main), no task of 50 ms or more while the live change waits',
  m6a.off >= 1 && m6a.main === 0 && m6b.off > m6a.off && m6b.main === 0 && m6c.off > m6b.off && m6c.main === 0 && lt6c.every(d => d < 50), W6);
const p7 = await page({ 'ml.symbol':'BBRI', 'ml.tf':'5m', 'ml.ind.v1':I68, 'ml.stats.collapsed':'1' }, lab.origin);
const m7a = await calcMarks(p7), cost7 = await p7.evaluate(() => JSON.parse(localStorage.getItem('ml.calc.cost') || '{}').chart_patterns);
const ms7 = await p7.evaluate(() => (JSON.parse(localStorage.getItem('ml.calc.cost') || '{}').chart_patterns || 0) * window.__mcChart.ctx.ohlc.length);
await liveChange(p7); await p7.waitForTimeout(2500);
const m7b = await calcMarks(p7);
/* the fixture's 5M scan is shorter than production's: the next computation goes to the worker when it measured a frame or more */
check('W7 never measured: the first computation runs on the page and stores its cost; the next goes to the worker when that cost is a frame or more',
  m7a.main === 1 && m7a.off === 0 && cost7 > 0 && (ms7 >= 1000 / 60 ? m7b.off === 1 && m7b.main === 1 : m7b.main === 2), { m7a, m7b, cost:cost7, expectedMs:+ms7.toFixed(1) });
check('no page error', errs.length === 0, errs.slice(0, 5));
await b.close(); close(); lab.close();
console.log(JSON.stringify(R, null, 1));
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('PASS');
