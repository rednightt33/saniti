/* EXEC-REFINE-23DEC D27-D30 (the user 2026-12-24, four screenshots and "1-3 = A"; ERRORS M1094, M1095): the chart opens as it was
   left, and a click on the chart keeps a badge or highlights a broker's line. On serve.mjs's stand-in and the lab build, with
   made-up bars (BBRI, IHSG; no market data). Fails (exit 1) when:
     1. a ticker never zoomed does not open on the default view, or a panel opened beside it counts as a zoom;
     2. a zoom (dates and a price axis set by hand) is not there after a reload, a tab closed at once and opened again, another
        ticker and back, another timeframe and back; or the other ticker or timeframe shows it;
     3. a view at the newest candles does not follow three new sessions, or one in the past does not stay on its dates; or an axis
        no candle stands in is given back;
     4. Alt+R does not give the default view and the auto-fit back, for the next opening too;
     5. two saved layouts share a view; or chart 2 of a grid does not open as it was left, or takes chart 1's view;
     6. (D28) a click on a candle that left the band does not keep its label, Ctrl+click not another, the same click or Esc not let
        go; the kept label leaves its candle in a drag or a zoom; a drag or a double click keeps one;
     7. (D29) a click on a broker's line or on its code does not highlight it as its row does, Ctrl+click not another, the same
        click or Esc not clear; a click away from every line changes it;
     8. (D30) the picked period's days are not two blue pills with white text and the year, side by side when they are close;
     9. a drag or a wheel writes the legend's line or the Broker inventory's while the candle under the pointer is the same, or
        asks the legend for its width (M1095).
   10. A price axis that takes another width keeps the dates in view (ERRORS M1198).
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build): node kept_view_check.mjs [OUT] */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('kept_view_check: playwright not found');
})();
const STATIC = fileURLToPath(new URL('../../../apps/edge-bff/static/', import.meta.url));
if (!existsSync(join(STATIC, 'terminal-app-lab', 'index.html'))) throw new Error('kept_view_check: no lab build (npm run build in apps/edge-bff/terminal)');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'kv-')), DATA = join(OUT, 'data'), BUILD = join(OUT, 'build');
mkdirSync(DATA, { recursive:true }); mkdirSync(join(BUILD, 'lab'), { recursive:true });
cpSync(join(STATIC, 'terminal-app-lab', 'index.html'), join(BUILD, 'index.html'));
cpSync(join(STATIC, 'terminal-app-lab', 'assets'), join(BUILD, 'lab', 'assets'), { recursive:true });
process.env.TERMINAL_BUILD = BUILD;

// made-up bars: a fixed-seed walk on weekdays, broker rows on the last 200 sessions; `days` sessions served
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const px = [], ix = [], bk = [];
for (let t = Date.UTC(2024, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 16); t += 86400000) {
  const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
  const day = d.toISOString().slice(0, 10), o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.05) / 10) * 10);
  px.push([day, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]);
  const ko = k; k = Math.round(ko * (1 + (rnd() - 0.5) * 0.02)); ix.push([day, ko, Math.max(ko, k) + 5, Math.min(ko, k) - 5, k, null]);
}
for (const r of px.slice(-200)) for (const [n, b] of ['AK', 'BK', 'CC', 'YP', 'ZP'].entries()) { const bl = Math.round(1000 + rnd() * 9e4 + n * 9e3), sl = Math.round(1000 + rnd() * 9e4 + (4 - n) * 9e3);
  bk.push([r[0], b, 'Domestic', 'Regular', bl * 100 * r[4], sl * 100 * r[4], bl, sl, false, 50, 50]) }
const give = less => { for (const [n, rows] of [['px_BBRI', px.slice(0, px.length - less)], ['px_IHSG', ix.slice(0, ix.length - less)], ['bk_BBRI', bk]]) writeFileSync(join(DATA, `${n}.json`), JSON.stringify({ rows })) };
give(3);

const srv = await serve(DATA, 'BBRI'), { origin, close } = srv;
const b = await playwright.chromium.launch(), bad = [], R = {}, errs = [];
const check = (what, ok, seen) => { R[what] = ok ? 'pass' : { fail:seen }; if (!ok) bad.push(what) };
async function open(store = {}, ctx = null) {
  const p = await (ctx || await b.newContext({ viewport:{ width:1440, height:900 } })).newPage();
  p.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/api/v1/alerts**', r => r.fulfill({ json:r.request().url().includes('/settings') ? { settings:{} } : { alerts:[], unread:0, limit:20 } }));
  await p.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) } }, { 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.vol.on':'0', ...store });
  await p.goto(`${origin}/terminal-app/?s=BBRI`); await settled(p, 'BBRI');
  return p;
}
const settled = async (p, t, tf = null) => { await p.waitForFunction(([t, tf]) => window.__mcChart?.ctx?.SYMBOL === t && (!tf || window.__mcChart.ctx.M.tf === tf) && window.__flowAll === true && !document.querySelector('.ml-switch') && !document.documentElement.classList.contains('view-pending'), [t, tf]); await p.waitForTimeout(750) };
const view = p => p.evaluate(() => { const c = window.__mcChart.ctx, r = c.chart.timeScale().getVisibleLogicalRange(), s = c.chart.priceScale('left'), v = s.getVisibleRange(), D = c.dates;
  return { n:+(r.to - r.from).toFixed(1), end:+(r.to - D.length).toFixed(1), day:D[Math.min(D.length - 1, Math.floor(r.to))], auto:s.options().autoScale, low:+v.from.toFixed(1), high:+v.to.toFixed(1), kept:Object.keys(JSON.parse(localStorage.getItem('ml.view') || '{}')) } });
const like = (a, c) => Math.abs(a.n - c.n) < .2 && Math.abs(a.end - c.end) < .2 && a.auto === c.auto && (a.auto || Math.abs(a.low - c.low) < 1 && Math.abs(a.high - c.high) < 1);
const box = p => p.locator('#chart').boundingBox();
/* a zoom in at the right, then the price axis pulled down by hand */
const zoom = async p => { const q = await box(p), last = await p.evaluate(() => { const c = window.__mcChart.ctx; return c.chart.priceScale('left').width() + c.chart.timeScale().logicalToCoordinate(c.dates.length - 1) }); await p.mouse.move(q.x + last, q.y + q.height / 2); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(40) } await p.waitForTimeout(500);
  await p.mouse.move(q.x + 90, q.y + 200); await p.mouse.down(); await p.mouse.move(q.x + 90, q.y + 290, { steps:6 }); await p.mouse.up() };
const back = async (p, px) => { const q = await box(p); await p.mouse.move(q.x + 400, q.y + 300); await p.mouse.down(); await p.mouse.move(q.x + 400 + px, q.y + 300, { steps:8 }); await p.waitForTimeout(150); await p.mouse.up() };
const pick = async (p, t) => { await p.keyboard.press('Control+k'); await p.keyboard.type(t); await p.keyboard.press('Enter'); await settled(p, t) };
const tf = async (p, t) => { await p.click(`#timeframeGroup button[data-timeframe="${t}"]`); await settled(p, 'BBRI', t) };

const views = async () => {
  /* 1 */
  let p = await open(); const d0 = await view(p);
  const wide = p => p.evaluate(() => window.__mcChart.ctx.chart.timeScale().width()), panel = async p => { const was = await wide(p); await p.evaluate(() => document.getElementById(document.getElementById('workspace').classList.contains('right-collapsed') ? 'rpExpand' : 'rpCollapse').click()); await p.waitForTimeout(900); return Math.abs(await wide(p) - was) > 60 };
  const mv = await panel(p), d1 = await view(p);
  check('1 the first opening is the default view', d0.n === 255 && d0.end === 3 && d0.auto, d0);
  check('1 a panel opened beside the chart keeps no view', mv && d1.end === 3 && d1.auto && !d1.kept.length, { mv, before:d0, after:d1 });
  await panel(p);
  /* 2 */
  await zoom(p); await p.waitForTimeout(900); const z = await view(p);
  check('2 the zoom is kept, dates and axis', z.n < 180 && !z.auto && z.kept.length === 1 && z.kept[0] === '|0|BBRI|d', z);
  const entry = () => p.evaluate(() => localStorage.getItem('ml.view')), en = await entry(), mv2 = await panel(p);
  await p.waitForTimeout(900); const en2 = await entry(), [k1, k2] = [en, en2].map(x => JSON.parse(x)['|0|BBRI|d']), candle = () => p.evaluate(() => window.__mcChart.ctx.chart.timeScale().options().barSpacing), w1 = await candle();
  // ERRORS M1108: the kept view is a count of candles, so it follows the chart's width; the rest of it stays
  check('2 a panel opened beside a kept zoom changes only how many candles it holds', mv2 && k2.n < k1.n && JSON.stringify({ ...k1, n:0 }) === JSON.stringify({ ...k2, n:0 }), { mv2, en, en2 });
  await p.reload(); await settled(p, 'BBRI'); const w2 = await candle(); check('2 and after a reload the candles are as wide as before it', Math.abs(w2 - w1) < .15, { w1, w2 }); if ((await panel(p))) await p.waitForTimeout(900);
  await p.reload(); await settled(p, 'BBRI'); const z1 = await view(p); check('2 after a reload', like(z1, z), { z, z1 });
  if (process.argv[2]) await p.screenshot({ path:join(OUT, 'kept.png') });
  await pick(p, 'IHSG'); const i0 = await view(p); check('2 another ticker opens on its own default', i0.n === 255 && i0.end === 3 && i0.auto, i0);
  await pick(p, 'BBRI'); const z2 = await view(p); check('2 back on the ticker', like(z2, z), { z, z2 });
  await tf(p, 'W'); const w = await view(p); check('2 another timeframe opens on its own default', w.n > 100 && w.auto && w.end === 3, w);
  await tf(p, 'D'); const z3 = await view(p); check('2 back on the timeframe', like(z3, z), { z, z3 });
  /* a second of rest is not needed: the ticker, the tab closed right after the last move */
  await back(p, 160); await p.waitForTimeout(60); const c = await view(p);
  const ctx = p.context(), q0 = await open({}, ctx); await q0.evaluate(() => localStorage.setItem('x', '1')); await q0.close();
  const moved = await view(p); await p.close({ runBeforeUnload:true }); await new Promise(r => setTimeout(r, 300));
  p = await open({}, ctx); const c1 = await view(p); check('2 a tab closed at once and opened again', Math.abs(moved.n - c1.n) < .2 && Math.abs(moved.end - c1.end) < .3, { left:c, moved, again:c1 });
  await back(p, 120); await pick(p, 'IHSG'); await pick(p, 'BBRI'); const c2 = await view(p); check('2 a ticker picked at once after a move', c2.end < c1.end + .1 && c2.n < 180, { c1, c2 });
  /* 3 */
  await p.keyboard.press('Alt+r'); await p.waitForTimeout(1600); await zoom(p); await p.waitForTimeout(900); const e = await view(p);
  await pick(p, 'IHSG'); await back(p, 700); await back(p, 700); await p.waitForTimeout(1700); const past = await view(p);
  give(0); await p.goto(`${origin}/terminal-app/?s=BBRI`); await p.evaluate(() => localStorage.setItem('ml.symbol', 'BBRI')); await p.goto(`${origin}/terminal-app/?s=BBRI`); await settled(p, 'BBRI'); const e1 = await view(p);
  check('3 at the newest candles the view follows three new sessions', e.end > 0 && like(e1, e) && e1.day > e.day, { e, e1 });
  await pick(p, 'IHSG'); const past1 = await view(p); check('3 in the past it stays on its dates', past.end < -20 && past1.day === past.day && Math.abs(past1.n - past.n) < .2 && Math.abs(past1.end - past.end + 3) < .2, { past, past1 });
  await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('ml.view')); o['|0|BBRI|d'].p = [1, 5]; localStorage.setItem('ml.view', JSON.stringify(o)) }); await pick(p, 'BBRI'); const far = await view(p);
  check('3 an axis no candle stands in is left to the auto-fit', far.auto && Math.abs(far.n - e.n) < .2, far);
  /* 4 */
  await zoom(p); await p.keyboard.press('Alt+r'); await p.waitForTimeout(1900); const r0 = await view(p); await p.reload(); await settled(p, 'BBRI'); const r1 = await view(p);
  check('4 Alt+R gives the default back, for the next opening too', r0.n === 255 && r0.end === 3 && r0.auto && like(r1, r0) && !r1.kept.includes('|0|BBRI|d'), { r0, r1 });
  await p.context().close();
  /* 5 */
  const L = k => `lay_${String(k).repeat(32)}`, now = new Date().toISOString();
  for (const k of [1, 2]) srv.layouts.rows.set(L(k), { layout_id:L(k), name:`L${k}`, state:{ 'ml.tf':'D' }, revision:1, favorite:false, created_at:now, updated_at:now, opened_at:now });
  const mark = k => JSON.stringify({ id:L(k), name:`L${k}`, revision:1 });
  p = await open({ 'ml.layout.active':mark(1), 'ml.layout.base':JSON.stringify({ 'ml.tf':'D' }) }); await zoom(p); await p.waitForTimeout(900); const l1 = await view(p);
  await p.evaluate(m => localStorage.setItem('ml.layout.active', m), mark(2)); await p.reload(); await settled(p, 'BBRI'); const l2 = await view(p);
  await p.evaluate(m => localStorage.setItem('ml.layout.active', m), mark(1)); await p.reload(); await settled(p, 'BBRI'); const l3 = await view(p);
  check('5 each saved layout has its own view', l1.kept.some(k => k.startsWith('111111111111|')) && l2.n === 255 && like(l3, l1), { l1, l2, l3 });
  await p.context().close();
  /* chart 2 of a grid is a Terminal in a frame of its own */
  p = await open({ 'ml.grid':JSON.stringify({ a:'2v', active:0, cells:{ 1:{ s:'IHSG' } }, sync:{} }) });
  const two = async () => { await p.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].some(f => f.style.display !== 'none' && f.contentWindow?.__mcChart?.ctx?.SYMBOL === 'IHSG')); await p.waitForTimeout(1200); return p.frames().find(f => f !== p.mainFrame() && /cell=1/.test(f.url())) };
  let f2 = await two(); const g0 = await view(p), h0 = await view(f2), q = await f2.evaluate(() => { const o = window.frameElement.getBoundingClientRect(), c = window.__mcChart.ctx, r = c.container.getBoundingClientRect(); return { x:o.left + r.left + r.width * .6, y:o.top + r.top + r.height / 2 } });
  await p.mouse.move(q.x, q.y); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(40) } await p.waitForTimeout(1500); const h1 = await view(f2);
  await p.reload(); await settled(p, 'BBRI'); f2 = await two(); const g2 = await view(p), h2 = await view(f2);
  check('5 chart 2 of a grid opens as it was left, chart 1 on its own view', h1.n < h0.n - 20 && like(h2, h1) && like(g2, g0) && h2.kept.join() === '|1|IHSG|d', { g0, h0, h1, g2, h2 });
  await p.context().close();
};

const clicks = async () => {
  /* 6: the band candles on an SMA band */
  const at = (p, i) => p.evaluate(i => { const c = window.__mcChart.ctx, r = c.container.getBoundingClientRect(), x = c.chart.timeScale().logicalToCoordinate(i); return x === null ? null : { x:r.left + c.chart.priceScale('left').width() + x, y:r.top + c.candle.priceToCoordinate(c.ohlc[i].close) } }, i);
  const kept = p => p.evaluate(() => [...document.querySelectorAll('.bandc-tip.is-kept')].filter(e => !e.hidden).map(e => { const r = e.getBoundingClientRect(); return { t:e.textContent, x:+(r.left + r.width / 2).toFixed(1), y:+r.top.toFixed(1) } }));
  let p = await open({ 'ml.ind.v1':JSON.stringify([{ def:'alpha_sma_band', on:true }]) });
  await p.click('.ind-bandc input', { force:true }).catch(() => p.evaluate(() => document.querySelector('.ind-bandc input').click())); await p.waitForTimeout(400);
  /* the candles of the last 200 that show a label */
  const outs = []; for (let i = px.length - 60; i > px.length - 220 && outs.length < 3; i -= 1) { const a = await at(p, i); if (!a) continue; await p.mouse.move(a.x, a.y); await p.waitForTimeout(30);
    const seen = await p.evaluate(() => [...document.querySelectorAll('.bandc-tip:not(.is-kept)')].some(e => !e.hidden)); if (seen && (!outs.length || outs.at(-1) - i > 25)) outs.push(i) }
  const [a, c] = outs; let q = await at(p, a);
  await p.mouse.move(q.x, q.y); await p.waitForTimeout(50); const hov = await p.evaluate(() => { const e = document.querySelector('.bandc-tip:not(.is-kept)'), r = e.getBoundingClientRect(); return { t:e.textContent, x:+(r.left + r.width / 2).toFixed(1), y:+r.top.toFixed(1) } });
  await p.mouse.click(q.x, q.y); await p.mouse.move(q.x + 300, q.y + 200); await p.waitForTimeout(150); const k1 = await kept(p);
  check('6 a click keeps the label as the hover drew it', k1.length === 1 && JSON.stringify(k1[0]) === JSON.stringify(hov), { hov, k1 });
  q = await at(p, c); await p.keyboard.down('Control'); await p.mouse.click(q.x, q.y); await p.keyboard.up('Control'); await p.waitForTimeout(150); const k2 = await kept(p); check('6 Ctrl+click keeps another', k2.length === 2, k2);
  if (process.argv[2]) await p.screenshot({ path:join(OUT, 'badges.png') });
  await back(p, 60); await p.waitForTimeout(1500); const k3 = await kept(p), qa = await at(p, a); check('6 a drag moves both with their candles and keeps no other', k3.length === 2 && k3.some(k => Math.abs(k.x - qa.x) < 1.5), { k3, qa });
  await p.mouse.move(qa.x, qa.y); await p.mouse.wheel(0, -100); await p.waitForTimeout(700); const k4 = await kept(p), qb = await at(p, a); check('6 so does the wheel', k4.some(k => Math.abs(k.x - qb.x) < 1.5), { k4, qb });
  await p.keyboard.press('Escape'); await p.waitForTimeout(100); check('6 Esc lets both go', (await kept(p)).length === 0, await kept(p));
  await p.mouse.click(qb.x, qb.y); await p.waitForTimeout(700); const on = (await kept(p)).length; await p.mouse.click(qb.x, qb.y); await p.waitForTimeout(150); check('6 the same click again lets go', on === 1 && (await kept(p)).length === 0, { on, after:await kept(p) });
  await p.waitForTimeout(600); await p.mouse.dblclick(qb.x, qb.y); await p.waitForTimeout(300); check('6 a double click keeps none', (await kept(p)).length === 0, await kept(p));
  await p.context().close();
  /* 7: Broker Inventory's lines on the price chart, a picked period (8) */
  const D = k => px[px.length - k][0];
  p = await open({ 'ml.ind.v1':JSON.stringify([{ def:'FL52', params:{ start:D(150), end:D(20) } }]) }); await p.waitForSelector('.ind-box[data-def="FL52"] tr[data-hl]');
  const hl = () => p.evaluate(() => [...window.__mcChart.ctx.invHL].sort().join()), rows = () => p.evaluate(() => [...document.querySelectorAll('.ind-box[data-def="FL52"] tr.ldb-hl')].map(r => r.dataset.hl).sort().join());
  const lines = await p.evaluate(() => { const c = window.__mcChart.ctx, r = c.container.getBoundingClientRect(), L = c.chart.priceScale('left').width(), out = [];
    for (const s of c.chart.panes()[0].getSeries()) { const p = s.__endLabels; } return { L, left:r.left, top:r.top, series:c.chart.panes()[0].getSeries().length } });
  /* where the lines stand: read from the page's own series, each with the code its row shows */
  const spots = await p.evaluate(() => { const c = window.__mcChart.ctx, r = c.container.getBoundingClientRect(), L = c.chart.priceScale('left').width(), ts = c.chart.timeScale(), out = [];
    const all = c.chart.panes()[0].getSeries().filter(s => s.seriesType() === 'Line' && s.options().visible !== false && s.data().filter(d => d.value !== undefined).length > 20);
    const y = (s, i) => { const d = s.dataByIndex(i); return d && d.value !== undefined ? s.priceToCoordinate(d.value) : null };
    for (const s of all) { let best = null; const n = c.dates.length; for (let i = n - 140; i < n - 25; i++) { const m = y(s, i); if (m === null) continue; const gap = Math.min(...all.filter(o => o !== s).map(o => { const v = y(o, i); return v === null ? 999 : Math.abs(v - m) })); if (!best || gap > best.gap) best = { gap, i, x:r.left + L + ts.logicalToCoordinate(i), y:r.top + m, color:s.options().color } } if (best) out.push(best) }
    return out });
  const far = spots.filter(s => s.gap > 14); check('7 the check found lines standing apart', far.length >= 2, { spots, lines });
  if (far.length >= 2) {
    await p.mouse.click(far[0].x, far[0].y); await p.waitForTimeout(700); const h1 = await hl(), t1 = await rows(); check('7 a click on a line highlights its broker, its row too', !!h1 && h1 === t1 && !h1.includes(','), { h1, t1 });
    await p.keyboard.down('Control'); await p.mouse.click(far[1].x, far[1].y); await p.keyboard.up('Control'); await p.waitForTimeout(700); const h2 = await hl(); check('7 Ctrl+click adds another', h2.split(',').length === 2 && h2 === await rows(), h2);
    if (process.argv[2]) await p.screenshot({ path:join(OUT, 'lines.png') });
    const e = await p.evaluate(() => { const c = window.__mcChart.ctx, r = c.container.getBoundingClientRect(); return { x:r.left + r.width / 2, y:r.top + 30 } }); await p.mouse.click(e.x, e.y); await p.waitForTimeout(500); check('7 a click away from every line changes nothing', await hl() === h2, await hl());
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); check('7 Esc clears', await hl() === '', await hl());
    await p.mouse.click(far[0].x, far[0].y); await p.waitForTimeout(700); await p.mouse.click(far[0].x, far[0].y); await p.waitForTimeout(700); check('7 the same click again clears', await hl() === '', await hl());
  }
  /* 8: the pills, read from the date axis' pixels: runs of the blue with white on them */
  const pills = await p.evaluate(() => { const c = window.__mcChart.ctx, r = c.container.getBoundingClientRect(), cv = [...c.container.querySelectorAll('canvas')].filter(k => { const q = k.getBoundingClientRect(); return q.bottom > r.bottom - 6 && q.width > 300 && q.height < 60 });
    const out = []; for (const k of cv) { const g = k.getContext('2d'), s = k.width / k.getBoundingClientRect().width, w = k.width, h = Math.round(10 * s), d = g.getImageData(0, 0, w, k.height).data; const blue = x => { const o = (h * w + x) * 4; return d[o] === 0 && d[o + 1] === 112 && d[o + 2] === 243 }; let at = -1, last = -99, white = 0;
      for (let x = 0; x <= w; x++) { if (x < w && blue(x)) { if (at < 0) { at = x; white = 0 } last = x } else if (at >= 0) { if (x < w) { const o = (h * w + x) * 4; if (d[o] > 200 && d[o + 1] > 200) white++ } if (x - last > 8 * s) { if (last - at > 30 * s) out.push({ x:Math.round(at / s), w:Math.round((last - at) / s), white }); at = -1 } } } } return out });
  check('8 two blue pills with white text on the date axis', pills.length === 2 && pills.every(k => k.w >= 50 && k.w <= 90 && k.white > 3), pills);
  if (process.argv[2]) { const q = await box(p); await p.screenshot({ path:join(OUT, 'pills.png'), clip:{ x:q.x, y:q.y + q.height - 60, width:q.width, height:60 } }) }
  await p.context().close();
  p = await open({ 'ml.ind.v1':JSON.stringify([{ def:'FL52', params:{ start:D(60), end:D(55) } }]) });
  if (process.argv[2]) { const q = await box(p); await p.screenshot({ path:join(OUT, 'pills_near.png'), clip:{ x:q.x, y:q.y + q.height - 60, width:q.width, height:60 } }) }
  /* 9: what a drag writes beside the chart */
  await p.evaluate(() => { const w = window.__w = { writes:0, same:0, asks:0 }, t = document.getElementById('flowTip'), L = document.querySelectorAll('#flowTip, #invLegend'); w.watched = L.length;
    for (const e of L) { let was = e.innerHTML; new MutationObserver(() => { w.writes++; if (e.innerHTML === was) w.same++; was = e.innerHTML }).observe(e, { childList:true, characterData:true, subtree:true }) }
    const d = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth'); Object.defineProperty(t.parentElement, 'clientWidth', { get() { window.__w.asks++; return d.get.call(this) } }) });
  await back(p, 220); await p.waitForTimeout(900); const w = await p.evaluate(() => window.__w); check('9 a drag writes no legend line over itself and asks for no width', w.same === 0 && w.asks <= 1, w);
  /* 10: a price axis that takes another width (a filter's longer labels, a value badge) is nobody's move: the dates in view stay, with the
     pointer on the Flow Timeline as well, and the axes settle (ERRORS M1198: the first candles left the view, and with them the period's total) */
  const ax = who => p.evaluate(k => { const c = window.__mcChart.ctx, r = c.chart.timeScale().getVisibleLogicalRange(), f = c.flowChart.timeScale().getVisibleLogicalRange();
    window.__n = 0; for (const x of [c.chart, c.flowChart]) x.timeScale().subscribeSizeChange(() => { window.__n++ }); const w = c[k].priceScale('left').width(); c[k].applyOptions({ leftPriceScale:{ minimumWidth:w + 14 } }); return { from:r.from, to:r.to, f:f.from, w } }, who);
  const fl = await p.evaluate(() => { const r = document.getElementById('flowChart').getBoundingClientRect(); return { x:r.left + r.width / 2, y:r.top + r.height / 2 } });
  for (const who of ['chart', 'flowChart']) for (const on of [false, true]) {
    if (on) await p.mouse.move(fl.x, fl.y); else await p.mouse.move(700, 20); await p.waitForTimeout(500);
    const a = await ax(who); await p.waitForTimeout(700);
    const z = await p.evaluate(() => { const c = window.__mcChart.ctx, r = c.chart.timeScale().getVisibleLogicalRange(), f = c.flowChart.timeScale().getVisibleLogicalRange(); return { from:r.from, to:r.to, f:f.from, w:c.chart.priceScale('left').width(), fw:c.flowChart.priceScale('left').width(), n:window.__n } });
    check(`10 the ${who} axis 14 px wider${on ? ', the pointer on the Flow Timeline' : ''}: the same dates`, Math.abs(a.from - z.from) < .01 && Math.abs(a.to - z.to) < .01 && Math.abs(z.f - z.from) < .01 && z.w >= a.w + 14 && z.w === z.fw && z.n <= 8, { a, z });
  }
  await p.context().close();
};
try { await Promise.all([views(), clicks()]) } catch (e) { bad.push('ran to its end'); R.error = String(e.stack || e).slice(0, 600) }
check('no page error', !errs.length, errs.slice(0, 5));
await b.close(); close();
console.log(JSON.stringify(R, null, 1)); console.log(bad.length ? `FAIL ${bad.length}: ${bad.join(' | ')}` : `PASS (${Object.keys(R).length} checks)`, OUT);
process.exit(bad.length ? 1 : 0);
