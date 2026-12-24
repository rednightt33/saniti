/* The Terminal's smooth navigation (apps/edge-bff/terminal/src/app/smoothNav.ts; the user 2026-12-12, the smooth navigation
   guide: "Yang di-copy dari sini adalah interaksinya saja. Smoothness"). On the built page with BBRI's exported rows, in
   Chromium, it measures every gesture of the guide's table (CHART_INTERACTIONS.md C2-C5 on the Terminal):
   N1  the wheel zooms in steps that glide (the span shrinks over several frames) and the bar under the pointer stays put;
   N2  a drag follows the pointer and, thrown, glides on after the release; released after a stop, it does not glide;
   N3  Shift + wheel and a sideways scroll move the dates and keep the span;
   N4  the auto-fitted price axis glides while the view moves: no frame changes its range by more than a quarter;
   N5  a drag down the price axis widens it by hand; a double-click gives it back to the auto-fit in a glide (no jump);
   N6  a drag right on the date axis zooms in with its right end fixed; a double-click goes back to the first view;
   N7  Shift + drag draws a box and fills the view with its dates and prices; Alt+R gives the first view back;
   N8  a double-click in the plot still maximises the chart (the pane maximise, unchanged);
   N9  a drag on the Flow Timeline moves the price chart with it;
   N10 a trend line drawn by a drag, and a drawing dragged, never move the chart (the stand-in keeps the drawings);
   N11 while Alt+B picks a range the wheel does nothing;
   N12 an indicator pane's price axis zooms by hand and returns, the wheel there zooms the dates.
   Fails (exit 1) on any of them or a page error.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/smooth_nav.mjs [DATA]
   DATA  BBRI's exported rows (px_BBRI.json, bk_BBRI.json; look_check.mjs): the argument, else $LOOK_DATA.
   Playwright is taken from beside this file, else from the global npm folder ($PLAYWRIGHT_MODULE_DIR to name another). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('smooth_nav: playwright not found (npm i -g playwright, or set PLAYWRIGHT_MODULE_DIR)');
})();
const DATA = process.argv[2] || process.env.LOOK_DATA;
if (!DATA) { console.error('smooth_nav: give the folder of px_BBRI.json and bk_BBRI.json (argument or $LOOK_DATA)'); process.exit(2) }
const { origin, close } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(); const errs = [], bad = [], R = {};
const check = (name, ok, got) => { R[name] = got; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const p = await (await b.newContext({ viewport:{ width:1440, height:1000 }, deviceScaleFactor:1 })).newPage();
p.on('pageerror', e => errs.push(e.message));
const S = ms => p.waitForTimeout(ms);
await p.goto(origin + '/terminal-app/');
await p.waitForFunction(() => !document.querySelector('.ml-boot') && document.getElementById('chart')?.__smoothNav, null, { timeout:60000 });
/* the whole broker history in (main.ts __flowAll): a range set by the page while it loads is taken as the view and would
   cut a glide short */
await p.waitForFunction(() => window.__flowAll, null, { timeout:90000 }).catch(() => {}); await S(1500);

const view = (sel = '#chart') => p.evaluate(sel => { const n = document.querySelector(sel).__smoothNav, r = n.chart.timeScale().getVisibleLogicalRange();
  let y = null; try { const v = n.chart.priceScale('left').getVisibleRange(); y = v && [v.from, v.to] } catch { /* empty */ }
  return { from:r.from, to:r.to, span:r.to - r.from, y, auto:n.chart.priceScale('left').options().autoScale, ...n.view() } }, sel);
const geo = await p.evaluate(() => { const n = document.getElementById('chart').__smoothNav, c = n.chart, box = document.getElementById('chart').getBoundingClientRect();
  return { x:box.x, w:box.width, lw:c.priceScale('left').width(), rw:c.priceScale('right').width(), plotW:c.timeScale().width(),
    panes:c.panes().map(pn => { const r = pn.getHTMLElement().getBoundingClientRect(); return [r.top, r.bottom] }) } });
const cx = geo.x + geo.lw + geo.plotW * .55, cy = geo.panes[0][0] + 160;
/* the logical position under a page x, from the range (coordinateToLogical rounds to a whole bar: with the point 0.2 of a bar past
   a bar's middle a zoom that moves it 0.08, half a pixel, read as a whole bar) */
const logicalAt = async x => { const v = await view(); return v.from + (x - geo.x - geo.lw) / geo.plotW * v.span };

/* N1 */
{ await p.mouse.move(cx, cy); const at0 = await logicalAt(cx), s0 = (await view()).span;
  await p.mouse.wheel(0, -300); const spans = []; for (let k = 0; k < 6; k++) { await S(20); spans.push((await view()).span) }
  await S(600); const end = await view(), at1 = await logicalAt(cx);
  const steps = new Set(spans.map(s => s.toFixed(2))).size;
  check('N1 wheel zoom glides, the bar under the pointer stays', end.span < s0 * .7 && steps >= 3 && Math.abs(at1 - at0) < .5, { s0, spans, end:end.span, at0, at1 }) }

/* N2 */
{ const a = await view(); await p.mouse.move(cx, cy); await p.mouse.down();
  for (let k = 1; k <= 8; k++) { await p.mouse.move(cx + k * 30, cy); await S(12) }
  const atRelease = await view(); await p.mouse.up(); await S(300); const after = await view();
  const follow = Math.abs((a.from - atRelease.from) - 240 * a.span / geo.plotW) < a.span * .02;
  await S(1500);
  const b0 = await view(); await p.mouse.move(cx, cy); await p.mouse.down(); for (let k = 1; k <= 5; k++) { await p.mouse.move(cx - k * 30, cy); await S(12) }
  await S(250); const held = await view(); await p.mouse.up(); await S(300); const still = await view();
  check('N2 a drag follows the pointer, a throw glides on, a release after a stop does not', follow && after.from < atRelease.from - .3 && Math.abs(still.from - held.from) < 1e-6,
    { start:a.from, atRelease:atRelease.from, after:after.from, held:held.from, still:still.from, b0:b0.from }) }

/* N3 */
{ await S(800); const a = await view(); await p.mouse.move(cx, cy); await p.keyboard.down('Shift'); await p.mouse.wheel(0, 300); await p.keyboard.up('Shift'); await S(600);
  const m = await view(); await p.mouse.wheel(-300, 0); await S(600); const c = await view();
  check('N3 Shift + wheel and a sideways scroll move the dates, the span kept', m.from > a.from + 1 && Math.abs(m.span - a.span) < 1e-6 && c.from < m.from - 1 && Math.abs(c.span - a.span) < 1e-6,
    { a:a.from, shift:m.from, sideways:c.from, span:[a.span, m.span, c.span] }) }

/* N4: a long drag across prices of another level; the auto-fitted axis is read every frame */
{ await p.evaluate(() => { const n = document.getElementById('chart').__smoothNav, ps = n.chart.priceScale('left'); window.__ys = [];
    const tick = () => { try { const v = ps.getVisibleRange(); window.__ys.push([v.from, v.to]) } catch {} if (window.__ys.length < 240) requestAnimationFrame(tick) }; requestAnimationFrame(tick) });
  await p.mouse.move(cx, cy); await p.mouse.down(); for (let k = 1; k <= 30; k++) { await p.mouse.move(cx + k * 25, cy); await S(16) } await p.mouse.up(); await S(1500);
  const ys = await p.evaluate(() => window.__ys);
  let worst = 0; for (let k = 1; k < ys.length; k++) { const h = ys[k - 1][1] - ys[k - 1][0]; worst = Math.max(worst, Math.abs(ys[k][0] - ys[k - 1][0]) / h, Math.abs(ys[k][1] - ys[k - 1][1]) / h) }
  const moved = Math.abs(ys.at(-1)[0] - ys[0][0]) + Math.abs(ys.at(-1)[1] - ys[0][1]);
  check('N4 the auto-fitted price axis glides: no frame moves it by more than a quarter of its range', worst <= .25 && moved > 0, { frames:ys.length, worst:+worst.toFixed(3), moved:+moved.toFixed(1) }) }

/* N5 */
{ const ax = geo.x + geo.lw / 2 + 20, ay = cy, a = await view();
  await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax, ay + 80, { steps:8 }); await p.mouse.up(); await S(200); const m = await view();
  await p.mouse.dblclick(ax, ay); const ys = []; for (let k = 0; k < 5; k++) { await S(40); ys.push((await view()).y) } await S(900); const e = await view();
  const wider = (m.y[1] - m.y[0]) > (a.y[1] - a.y[0]) * 1.2;
  const glide = ys.length > 2 && Math.abs(ys[0][1] - e.y[1]) > Math.abs(ys.at(-1)[1] - e.y[1]) && Math.abs(ys[0][1] - e.y[1]) > 1;
  check('N5 the price axis widens by hand and glides back to the auto-fit on a double-click', wider && m.auto === false && e.auto === true && glide, { a:a.y, manual:m.y, glide:ys, end:e.y }) }

/* N6 */
{ const tY = geo.panes.at(-1)[1] + 12, a = await view();
  await p.mouse.move(cx, tY); await p.mouse.down(); await p.mouse.move(cx + 120, tY, { steps:8 }); await p.mouse.up(); await S(300); const m = await view();
  await p.mouse.dblclick(cx, tY); await S(900); const h = await view(); const home = await p.evaluate(() => document.getElementById('chart').__smoothNav && null);
  check('N6 the date axis zooms with its right end fixed and goes back to the first view on a double-click', m.span < a.span * .8 && Math.abs(m.to - a.to) < 1e-6 && h.span > m.span,
    { a:[a.from, a.to], drag:[m.from, m.to], back:[h.from, h.to], home }) }

/* N7 */
{ const a = await view(); await p.mouse.move(cx - 200, cy - 40); await p.keyboard.down('Shift'); await p.mouse.down(); await p.mouse.move(cx, cy + 80, { steps:8 });
  const shown = await p.evaluate(() => { const b = document.querySelector('#chart .nav-box'); return !!b && !b.hidden && Math.round(b.getBoundingClientRect().width) });
  await p.mouse.up(); await p.keyboard.up('Shift'); await S(900); const z = await view();
  await p.keyboard.press('Alt+KeyR'); await S(1000); const r = await view();
  check('N7 Shift + drag zooms to the box (dates and prices), Alt+R gives the first view back', shown >= 190 && z.span < a.span * .5 && z.auto === false && (z.y[1] - z.y[0]) < (a.y[1] - a.y[0]) * .5
    && r.auto === true && Math.abs(r.span - a.span) < 2, { box:shown, before:[a.span, a.y], zoomed:[z.span, z.y], reset:[r.span, r.y] }) }

/* N8 */
{ await p.mouse.dblclick(cx, cy); await S(400); const on = await p.evaluate(() => document.getElementById('workspace')?.classList.contains('chart-max'));
  await p.mouse.dblclick(cx, cy); await S(400); const off = await p.evaluate(() => document.getElementById('workspace')?.classList.contains('chart-max'));
  check('N8 a double-click in the plot still maximises the chart', on === true && off === false, { on, off }) }

/* N9 */
{ const fb = await p.locator('#flowChart').boundingBox(), a = await view(); const fx = fb.x + fb.width * .5, fy = fb.y + fb.height * .5;
  await p.mouse.move(fx, fy); await p.mouse.down(); await p.mouse.move(fx + 200, fy, { steps:10 }); await S(150); await p.mouse.up(); await S(600);
  const c = await view(), f = await view('#flowChart');
  check('N9 a drag on the Flow Timeline moves the price chart with it', c.from < a.from - 1 && Math.abs(f.from - c.from) < 1e-3, { before:a.from, after:c.from, flow:f.from }) }

/* N10 (the stand-in's drawings: nothing reaches an account) */
{ const y = cy + 40, a = await view(); await p.mouse.move(geo.x + 500, y); await p.keyboard.press('Alt+KeyT'); await S(150);
  await p.mouse.down(); await p.mouse.move(geo.x + 700, y - 60, { steps:8 }); await p.mouse.up(); await S(500);
  const n = await p.evaluate(() => JSON.parse(window.marketLabDrawings.exportJSON()).length), d1 = await view();
  const j0 = await p.evaluate(() => window.marketLabDrawings.exportJSON());
  await p.mouse.move(geo.x + 600, y - 30); await S(150); await p.mouse.down(); await p.mouse.move(geo.x + 640, y + 20, { steps:6 }); await p.mouse.up(); await S(500);
  const moved = j0 !== await p.evaluate(() => window.marketLabDrawings.exportJSON()), d2 = await view();
  check('N10 drawing a trend line and dragging it never move the chart', n >= 1 && moved && Math.abs(d1.from - a.from) < 1e-6 && Math.abs(d2.from - a.from) < 1e-6, { drawings:n, lineMoved:moved, from:[a.from, d1.from, d2.from] }) }

/* N11 */
{ await p.mouse.move(cx, cy); await p.keyboard.press('Alt+KeyB'); await S(250); const a = await view(); await p.mouse.wheel(0, -300); await S(500); const c = await view();
  await p.keyboard.press('Escape'); await S(200);
  check('N11 the wheel does nothing while Alt+B picks a range', Math.abs(c.from - a.from) < 1e-6 && Math.abs(c.span - a.span) < 1e-6, { before:[a.from, a.span], after:[c.from, c.span] }) }

/* N12 */
{ const id = await p.evaluate(() => { const I = window.marketLabIndicators, d = I.defs.find(d => d.pane === 'sub' && /Relative Strength/.test(d.name)) || I.defs.find(d => d.pane === 'sub'); return d && I.add(d.id) ? d.id : null }); await S(1500);
  const panes = await p.evaluate(() => document.getElementById('chart').__smoothNav.chart.panes().map(pn => { const r = pn.getHTMLElement().getBoundingClientRect(); return [r.top, r.bottom] }));
  const sc = () => p.evaluate(() => { const c = document.getElementById('chart').__smoothNav.chart;
    for (const side of ['left', 'right']) { try { const ps = c.priceScale(side, 1), v = ps.getVisibleRange(); if (v) return { side, r:[v.from, v.to], auto:ps.options().autoScale } } catch { /* empty */ } } return null });
  const s0 = panes.length > 1 ? await sc() : null; let s1 = null, s2 = null, w = null;
  if (s0) { const py = (panes[1][0] + panes[1][1]) / 2, ax = s0.side === 'left' ? geo.x + 60 : geo.x + geo.w - 30;
    await p.mouse.move(ax, py); await p.mouse.down(); await p.mouse.move(ax, py + 40, { steps:6 }); await p.mouse.up(); await S(200); s1 = await sc();
    await p.mouse.dblclick(ax, py); await S(1000); s2 = await sc();
    const a = await view(); await p.mouse.move(cx, py); await p.mouse.wheel(0, -300); await S(600); const c = await view(); w = [a.span, c.span] }
  check('N12 an indicator pane: its axis zooms by hand and returns, the wheel there zooms the dates', !!id && !!s0 && s1.auto === false && (s1.r[1] - s1.r[0]) > (s0.r[1] - s0.r[0]) * 1.05
    && s2.auto === true && Math.abs(s2.r[0] - s0.r[0]) < 1e-6 && w && w[1] < w[0], { id, panes:panes.length, s0, s1, s2, wheel:w }) }

await b.close(); close();
console.log(JSON.stringify(R));
if (errs.length) bad.push(...errs.map(e => 'page error: ' + e));
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('smooth_nav: PASS (12 checks)');
