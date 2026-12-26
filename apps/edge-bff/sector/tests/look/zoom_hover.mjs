/* EXEC-SELECT-HOVER W4 (the user 2026-12-05, UD113 A, UD114 A; EXEC.md): the browser check of the handoff v2
   ("chart-hover-crosshair-zoom-handoff.md", its acceptance tests §6) on the Sector Analysis page's seven charts, on the
   fixture build (made-up files) or another server (CHECK_BASE).

   For every chart (Cumulative return, Momentum: horizon vs horizon, <sector> · stocks, Rotation map, stock momentum
   quadrant, pair ratio, Breadth vs price):
   A1 (SC-01, TZ-01) inside the plot: two dashed lines (3 3); the Y chip's text ends on the y tick labels' right edge and its
      16 px box is centred on the pointer; the X chip sits on the x tick labels' row, centred on the pointer unless held
      inside the plot at its edge; the chips are drawn over the chart.
   A2 (SC-02) a y tick label under the Y chip is hidden; once the pointer leaves the plot nothing is hidden or drawn.
   A3 (SC-03) the cursor reads ns-resize over the y axis, ew-resize under the plot.
   A4 (SC-04, TZ-02) wheel up in the plot: a scatter zooms both axes, a date chart its dates only (the y labels stay); the
      page does not scroll; Reset zoom shows.
   A5 (SC-05) a drag in the zoomed plot pans; the release selects nothing.
   A6 (SC-07, TZ-05) a double-click on the y axis resets it only (scatters).
   A7 (SC-08, TZ-06) Reset zoom brings the first labels back and hides itself.
   A8 (TZ-07) a date chart: the wheel over the card's title scrolls the page.
   A9 (TZ-03) a date chart: Shift + wheel moves along the dates and keeps the span.
   A10 (UD188, CHART_INTERACTIONS.md C4) from the default view a drag on the y axis widens it past the data and back, a
      double-click gives the default back; a scatter's x axis alike.
   Widths 1440 (the shell's frame: 56 px narrower) light and dark, 390 (hover, no sideways scroll); a tap on a phone shows
   the crosshair where it taps; no console error; screenshots to SHOTS.

   Usage: npm run build:fixture && node tests/look/zoom_hover.mjs   (CHECK_BASE=<url of /sector-app/>, CHECK_ONLY=<regex>,
   SHOTS=<folder>). Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('zoom_hover: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('zoom_hover: run `npm run build:fixture` first');
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (p.startsWith('/sector-app/')) { let f = join(dist, p.slice(12) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}/sector-app/` }));
  });
}
const local = process.env.CHECK_BASE ? null : await serve(), BASE = process.env.CHECK_BASE || local.base;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await playwright.chromium.launch();
const fails = [], done = [];
let ctx, page, errs = [];
async function open(w, theme = 'light', touch = false) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + (theme === 'dark' ? '?theme=dark' : ''), { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const tab = async t => { await page.click(`#tabs [data-t="${t}"]`); await page.waitForTimeout(500) };
/* C15: a zoom, a reset and a throw glide; after the wait, also until no chart says it still glides (data-glide) and no axis
   still fades its numbers (data-fade, EXEC-SMOOTH-SCATTER) */
const settle = async (ms = 200) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[data-glide],[data-fade]'), null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(150) };   // a card drawn again at its new height after the last frame
const noSideways = async () => must(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'the page scrolls sideways');

const CHARTS = [
  ['ov', 'Cumulative return', '[data-card=rcCard] .ovx-cv', 'date'],
  ['ov', 'Momentum', '[data-card=mmCard] .ovx-cv', 'scatter'],
  ['rs', 'sector stocks', '[data-card=rsL] .rlc', 'date'],
  ['rot', 'Rotation map', '[data-card=rotA] .rrg', 'scatter'],
  ['rot', 'stock momentum quadrant', '[data-card=rotC] .qdp', 'scatter'],
  ['pm', 'pair ratio', '[data-card=pmR] [data-chart]', 'date'],
  ['br', 'Breadth vs price', '[data-card=brH] [data-chart]', 'date'],
];
/** the chart's plot box in page px (from the host's data-plot, in the svg's px) */
const plotOf = box => page.evaluate(box => {
  const h = document.querySelector(box), s = h?.querySelector(':scope > svg'); if (!h?.dataset.plot || !s) return null;
  const [L, R, T, B] = h.dataset.plot.split(',').map(Number), r = s.getBoundingClientRect();
  return { L: r.left + L, R: r.left + R, T: r.top + T, B: r.top + B, sx: r.left, sy: r.top };
}, box);
/** the tick labels of an axis as a canvas drew them (EXEC-SMOOTH-SCATTER: a scatter's picture is a canvas; host.__drawn,
    shared/smooth-scatter.ts): the label's text, its box measured with the canvas' font, its baseline; a label a chip's box
    covers counts as hidden (the chip's opaque box sits over it). In the page (passed as source). */
const CANVAS_TICKS = `(h, s, a, covers) => { const D = h.__drawn; if (!D) return null; const o = s.getBoundingClientRect(), c = document.createElement('canvas').getContext('2d');
  c.font = '10.5px ' + getComputedStyle(h).fontFamily;
  return (D.ticks[a === 'x' ? 'x' : a === 'yl' ? 'y' : 'none'] || []).filter(k => k[2] > 0.98).sort((p, q) => p[0] - q[0]).map(k => {
    // a label a hover chip covers is not painted (SECTOR-QA K6); __drawn.covered lists it, and the chip's box marks it hidden
    const near = x => x.t === k[1] && (a === 'x' ? Math.abs(x.x - k[3]) < 0.6 : Math.abs(x.y - k[3]) < 6);
    const t = D.texts.find(x => near(x) && x.op > 0.98) || (D.covered || []).find(x => x.ax === (a === 'x' ? 'x' : 'y') && near(x)), w = c.measureText(k[1]).width;
    if (!t) return null; const l = o.left + (t.a === 'end' ? t.x - w : t.a === 'middle' ? t.x - w / 2 : t.x), r = { left: l, right: l + w, top: o.top + t.y - 8, bottom: o.top + t.y + 2, width: w, height: 10 };
    return { t: k[1], r, y: t.y, hidden: covers(r) } }).filter(Boolean) }`;
/** the hover layer: its lines, its chips (text box and rect box) and the tick labels by axis */
const layer = box => page.evaluate(([box, CT]) => {
  const h = document.querySelector(box), s = h?.querySelector(':scope > svg'); if (!s) return { none: 'no svg' };
  const g = s.querySelector(':scope > g.axh'), b = e => e.getBoundingClientRect();
  const rects = g ? [...g.querySelectorAll('rect')].map(b) : [], covers = r => rects.some(q => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top);
  const fromCanvas = (0, eval)(CT);
  const ticks = a => fromCanvas(h, s, a, covers) ?? [...s.querySelectorAll(`text[data-ax="${a}"]`)].map(t => ({ t: t.textContent, r: b(t), y: +t.getAttribute('y'), hidden: t.style.visibility === 'hidden' }));
  if (!g) return { none: 'no hover layer' };
  const chips = [...g.querySelectorAll('text')].map(t => ({ a: t.getAttribute('text-anchor'), t: t.textContent, r: b(t), y: +t.getAttribute('y'), rect: b(t.previousElementSibling), rh: +t.previousElementSibling.getAttribute('height') }));
  return { last: s.lastElementChild === g, n: g.childElementCount, lines: [...g.querySelectorAll('line')].map(l => l.getAttribute('stroke-dasharray')), chips, yl: ticks('yl'), yr: ticks('yr'), x: ticks('x') };
}, [box, CANVAS_TICKS]);
const texts = async (box, ax) => (await layer(box))[ax]?.map(t => t.t) || [];
/** the labels of an axis with where they stand (a pan moves them even when their texts stay) */
const marks = async (box, ax) => JSON.stringify(((await layer(box))[ax]?.map(t => [t.t, Math.round(t.r.left), Math.round(t.r.top)]) || []).sort((p, q) => p[1] - q[1] || p[2] - q[2]));
/** what is selected in the card: a pinned or pressed element (a hover's own highlight is not one) */
/** an axis's labels with where they stand in the chart's own px (a scroll of the page does not move them) */
const rel = (box, ax) => page.evaluate(([box, ax, CT]) => { const h = document.querySelector(box), s = h?.querySelector(':scope > svg'); if (!s) return '[]'; const o = s.getBoundingClientRect();
  const c = (0, eval)(CT)(h, s, ax, () => false);
  if (c) return JSON.stringify(c.map(t => [t.t, Math.round(t.r.left - o.left), Math.round(t.r.top - o.top)]).sort((p, q) => p[1] - q[1] || p[2] - q[2]));
  return JSON.stringify([...s.querySelectorAll(`text[data-ax="${ax}"]`)].map(t => { const r = t.getBoundingClientRect(); return [t.textContent, Math.round(r.left - o.left), Math.round(r.top - o.top)] })) }, [box, ax, CANVAS_TICKS]);
const picked = box => page.evaluate(box => document.querySelector(box).closest('[data-card]').querySelectorAll('.pk,[aria-pressed="true"]').length, box);
const cursor = box => page.evaluate(box => document.querySelector(box).style.cursor, box);
const resetShown = box => page.evaluate(box => { const b = document.querySelector(box)?.querySelector(':scope > .zrs'); return !!b && !b.hidden }, box);

async function inPlot(box, fx = 0.5, fy = 0.45) { const p = await plotOf(box); must(p, `${box}: no plot box`); const x = p.L + (p.R - p.L) * fx, y = p.T + (p.B - p.T) * fy; await page.mouse.move(x, y); await settle(80); return { x, y, p } }

function judge(name, c, at) {
  const bad = [];
  if (c.none) return [`${name}: ${c.none}`];
  if (!c.last) bad.push('the layer is not drawn last');
  if (c.lines.length !== 2 || c.lines.some(d => d !== '3 3')) bad.push(`lines ${JSON.stringify(c.lines)}`);
  const onRow = k => Math.abs(k.y - (c.x[0]?.y ?? -1)) < 0.6, xc = c.chips.find(onRow), yc = c.chips.find(k => !onRow(k) && k.a === 'end');     // the X chip is the one on the x labels' row
  if (!yc) bad.push('no Y chip');
  else {
    const edge = Math.max(...c.yl.map(t => t.r.right));
    if (Math.abs(yc.r.right - edge) > 1.5) bad.push(`Y chip text ends at ${yc.r.right.toFixed(1)}, the y labels at ${edge.toFixed(1)}`);
    if (Math.abs(yc.rect.top + yc.rect.height / 2 - at.y) > 1.5) bad.push(`Y chip centre ${(yc.rect.top + yc.rect.height / 2).toFixed(1)} off the pointer ${at.y.toFixed(1)}`);
    if (yc.rh !== 16) bad.push(`Y chip ${yc.rh} px high`);
  }
  if (!xc) bad.push(`no X chip on the x labels' row (row y ${c.x[0]?.y})`);
  else {
    const held = Math.abs(xc.r.left - at.p.L) < 1 || Math.abs(xc.r.right - at.p.R) < 1;
    if (!held && Math.abs(xc.rect.left + xc.rect.width / 2 - at.x) > 1.5) bad.push(`X chip centre ${(xc.rect.left + xc.rect.width / 2).toFixed(1)} off the pointer ${at.x.toFixed(1)}`);
  }
  return bad.map(b => `${name}: ${b}`);
}

for (const theme of ['light', 'dark']) await step(`W4 hover, zoom, pan and reset on every chart (1440, ${theme})`, async () => {
  await open(1440, theme);
  const bad = [];
  for (const [t, name, box, kind] of CHARTS) {
    await tab(t);
    const loc = page.locator(box).first();
    if (!(await loc.count())) { bad.push(`${name}: no chart ${box}`); continue }
    await loc.evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(300);
    // A1
    const at = await inPlot(box, 0.5, 0.45), c = await layer(box);
    bad.push(...judge(name, c, at));
    for (const [fx, fy] of [[0.04, 0.9], [0.96, 0.9], [0.5, 0.97], [0.04, 0.05]]) {          // 1D: the read-out never covers a chip
      await inPlot(box, fx, fy);
      const cov = await page.evaluate(box => { const t = document.querySelector('body > .ctip'); if (!t || t.hidden) return null; const a = t.getBoundingClientRect();
        return [...document.querySelector(box).querySelectorAll(':scope > svg > g.axh rect')].map(r => r.getBoundingClientRect()).some(r => a.left < r.right && r.left < a.right && a.top < r.bottom && r.top < a.bottom) }, box);
      if (cov) bad.push(`${name}: the read-out covers a chip at ${fx},${fy}`);
    }
    if (SHOTS) await loc.locator('xpath=ancestor::*[@data-card][1]').screenshot({ path: join(SHOTS, `w4-${name.replace(/[^a-z]+/gi, '-')}-hover-${theme}.png`) });
    // A2: a y tick under the chip hides; leaving clears everything
    const ty = c.yl?.[Math.floor((c.yl.length - 1) / 2)];
    if (ty) { await page.mouse.move(at.x, ty.r.top + ty.r.height / 2); await settle(60); if (!(await layer(box)).yl.some(k => k.hidden)) bad.push(`${name}: the y label under the chip stays`) }
    await page.mouse.move(at.p.L + 4, at.p.B + 60 > 890 ? 2 : at.p.B + 60); await page.mouse.move(2, 2); await settle(80);
    const gone = await layer(box);
    if (!gone.none && (gone.n || gone.yl.some(k => k.hidden) || gone.x.some(k => k.hidden))) bad.push(`${name}: the layer stays after the pointer left (${gone.n} parts)`);
    // A3
    await page.mouse.move(at.p.L - 14, (at.p.T + at.p.B) / 2); await settle(40); const cy = await cursor(box);
    await page.mouse.move((at.p.L + at.p.R) / 2, at.p.B + 8); await settle(40); const cx = await cursor(box);
    if (cy !== 'ns-resize' || cx !== 'ew-resize') bad.push(`${name}: axis cursors ${cy} / ${cx}`);
    // A4
    const x0 = await texts(box, 'x'), y0 = await texts(box, 'yl'), s0 = await page.evaluate(() => scrollY);
    await inPlot(box, 0.55, 0.45);
    for (let k = 0; k < 4; k++) { await page.mouse.wheel(0, -120); await settle(60) }
    await settle(150);
    const x1 = await texts(box, 'x'), y1 = await texts(box, 'yl');
    if (JSON.stringify(x1) === JSON.stringify(x0)) bad.push(`${name}: the wheel did not zoom the x axis`);
    if (kind === 'scatter' && JSON.stringify(y1) === JSON.stringify(y0)) bad.push(`${name}: the wheel did not zoom the y axis`);
    if (kind === 'date' && JSON.stringify(y1) !== JSON.stringify(y0)) bad.push(`${name}: the wheel changed the value axis (${y0} -> ${y1})`);
    if ((await page.evaluate(() => scrollY)) !== s0) bad.push(`${name}: the page scrolled under the wheel`);
    if (!(await resetShown(box))) bad.push(`${name}: no Reset zoom after zooming`);
    if (kind === 'scatter') {          // a zoom that moves a hovered dot away from the pointer leaves no fade and no stale hint
      const d = await page.evaluate(box => { const g = document.querySelector(box + ' :is(.ovx-dot,g.pt,g.dt) circle'); if (!g) return null; const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, box);
      if (d) {
        await page.mouse.move(d[0] + 7, d[1] + 7); await settle(120);
        for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, -120); await settle(60) }
        await settle(250);
        // a dot under the pointer now (ERRORS M1462: read by distance, no element of the dot takes the pointer)
        const st = await page.evaluate(([box, x, y]) => { const h = document.querySelector(box), c = h.querySelector('canvas').getBoundingClientRect(), t = document.querySelector('body > .ctip');
          const over = h.__drawn.dots.some(k => (k.n || k.tag === 'selo') && Math.hypot(c.left + k.x - x, c.top + k.y - y) <= Math.max(10, k.r + 1));
          return { fade: !!(h.classList.contains('hv') || h.dataset.hot) && !over, tip: !!t && !t.hidden, over } }, [box, d[0] + 7, d[1] + 7]);
        if (st.fade) bad.push(`${name}: every dot faded after a zoom moved the hovered dot away`);
        if (st.tip && !st.over) bad.push(`${name}: a dot's hint stays after the zoom moved the dot away`);
        for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, 120); await settle(60) }
      }
    }
    if (SHOTS) await loc.locator('xpath=ancestor::*[@data-card][1]').screenshot({ path: join(SHOTS, `w4-${name.replace(/[^a-z]+/gi, '-')}-zoomed-${theme}.png`) });
    // A9 (date charts): Shift + wheel moves along the dates with the same number of them
    if (kind === 'date') {
      const before = await texts(box, 'x');
      await page.keyboard.down('Shift'); await page.mouse.wheel(0, -120); await page.keyboard.up('Shift'); await settle(150);
      if (JSON.stringify(await texts(box, 'x')) === JSON.stringify(before)) bad.push(`${name}: Shift + wheel did not move the dates`);
    }
    // A5: a drag pans and selects nothing
    const pk0 = await picked(box), xb = await marks(box, 'x');
    const p2 = await plotOf(box), mx = p2.L + (p2.R - p2.L) * 0.5, my = p2.T + (p2.B - p2.T) * 0.5;
    await page.mouse.move(mx, my); await page.mouse.down(); await page.mouse.move(mx - 120, my + 30, { steps: 8 });
    const grab = await cursor(box); await page.mouse.up(); await settle(200);
    if (grab !== 'grabbing') bad.push(`${name}: cursor ${grab} while dragging`);
    if ((await marks(box, 'x')) === xb) bad.push(`${name}: the drag did not pan`);
    if ((await picked(box)) !== pk0) bad.push(`${name}: the drag's release selected something`);
    // A6 (scatters): a double-click on the y axis resets y only
    if (kind === 'scatter') {
      const xs = await marks(box, 'x'), ys = await marks(box, 'yl');
      await page.mouse.dblclick(p2.L - 14, (p2.T + p2.B) / 2); await settle(150);
      if ((await marks(box, 'yl')) === ys) bad.push(`${name}: a double-click on the y axis did not reset it`);
      if ((await marks(box, 'x')) !== xs) bad.push(`${name}: a double-click on the y axis moved x`);
    }
    // A7
    await page.locator(`${box} > .zrs`).click(); await settle(200);
    if (await resetShown(box)) bad.push(`${name}: Reset zoom stays after a reset`);
    if (JSON.stringify(await texts(box, 'x')) !== JSON.stringify(x0)) bad.push(`${name}: x labels after the reset ${await texts(box, 'x')} vs ${x0}`);
    if (JSON.stringify(await texts(box, 'yl')) !== JSON.stringify(y0)) bad.push(`${name}: y labels after the reset differ`);
    // A10 (UD188, CHART_INTERACTIONS.md C4: "kalau seandainya kita klik di y-axis kemudian kita klik hold kiri, kita naik
    // turunin ... Kemana fitur ini?"): from the default view a drag down the y axis widens it past the data (Reset shows), a
    // drag up narrows it, a double-click gives the default back (Reset hides); a scatter's x axis widens the same way
    {
      const p3 = await plotOf(box), ax = p3.L - 14, ay = (p3.T + p3.B) / 2, dflt = await rel(box, 'yl');
      await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax, ay + 70, { steps: 8 }); await page.mouse.up(); await settle(450);
      const wide = await rel(box, 'yl'), wideReset = await resetShown(box);
      await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax, ay - 160, { steps: 8 }); await page.mouse.up(); await settle(450);
      const narrow = await rel(box, 'yl');
      await page.mouse.dblclick(ax, ay); await settle(450);
      if (wide === dflt || !wideReset) bad.push(`${name}: a drag down the y axis did not widen it from the default view (${dflt} -> ${wide}, Reset ${wideReset})`);
      if (narrow === wide) bad.push(`${name}: a drag up the y axis did not narrow it`);
      if ((await rel(box, 'yl')) !== dflt || await resetShown(box)) bad.push(`${name}: a double-click on the y axis did not give the default view back`);
      if (kind === 'scatter') {
        const xd = await rel(box, 'x'), bx = (p3.L + p3.R) / 2, by = p3.B + 8;
        await page.mouse.move(bx, by); await page.mouse.down(); await page.mouse.move(bx - 90, by, { steps: 8 }); await page.mouse.up(); await settle(450);
        if ((await rel(box, 'x')) === xd) bad.push(`${name}: a drag left on the x axis did not widen it from the default view`);
        await page.mouse.dblclick(bx, by); await settle(450);          // the card may draw again at its new height (its legend's lines)
        if ((await rel(box, 'x')) !== xd) bad.push(`${name}: a double-click on the x axis did not give it back (${xd} -> ${await rel(box, 'x')}, Reset ${await resetShown(box)})`);
      }
    }
    // A8 (date charts): outside the chart's zones the wheel scrolls the page
    if (kind === 'date') {
      const h = await loc.locator('xpath=ancestor::*[@data-card][1]').locator('h3').first().boundingBox();
      if (h) { await page.mouse.move(h.x + 10, h.y + h.height / 2); const s1 = await page.evaluate(() => scrollY); await page.mouse.wheel(0, 200); await settle(300); if ((await page.evaluate(() => scrollY)) === s1 && (await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 210))) bad.push(`${name}: the wheel over the title did not scroll the page`) }
    }
    await page.mouse.move(2, 2);
    console.log(`  W4 ${theme} ${name}: hover ${c.chips?.map(k => `"${k.t}"`).join(' ')} · zoomed x ${x1.join(' ')}`);
  }
  must(!bad.length, bad.join('; '));
  await noSideways();
});

await step('W4 hover on a phone width (390)', async () => {
  await open(390);
  const bad = [];
  for (const [t, name, box] of CHARTS) {
    await tab(t);
    const loc = page.locator(box).first(); if (!(await loc.count())) { bad.push(`${name}: no chart`); continue }
    await loc.scrollIntoViewIfNeeded(); await settle(250);
    const at = await inPlot(box, 0.5, 0.45);
    bad.push(...judge(name, await layer(box), at));
    await page.mouse.move(2, 2);
  }
  must(!bad.length, bad.join('; '));
  await noSideways();
});

await step('W4 a tap in a plot shows the crosshair there (390, touch)', async () => {
  await open(390, 'light', true);
  const box = '[data-card=mmCard] .ovx-cv';
  await page.locator(box).scrollIntoViewIfNeeded(); await settle(200);
  const p = await plotOf(box);
  // a place on no dot: the plot's corner area
  const spot = await page.evaluate(([box, p]) => {
    const h = document.querySelector(box), o = h.querySelector(':scope > canvas.ssc').getBoundingClientRect(), dots = h.__drawn.dots.map(d => [o.left + d.x, o.top + d.y]);
    for (let fy = 0.1; fy < 0.9; fy += 0.05) for (let fx = 0.1; fx < 0.9; fx += 0.05) { const x = p.L + (p.R - p.L) * fx, y = p.T + (p.B - p.T) * fy; if (dots.every(([a, b]) => Math.hypot(a - x, b - y) > 30)) return [x, y] }
    return null;
  }, [box, p]);
  must(spot, 'no empty place in the plot');
  await page.touchscreen.tap(spot[0], spot[1]); await settle(200);
  const c = await layer(box);
  must(!c.none && c.n > 0 && c.chips.length === 2, `after a tap: ${c.none || c.n + ' parts'}`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'w4-tap-mm-390.png') });
});

/* C15 smooth (the user 2026-12-13 "2A"): a wheel turn glides (several frames, data-glide while it moves), a throw glides on
   past the release, Ctrl + drag zooms a date chart to its box; C6a opsi 2 ("1A"): a scatter's selected dot filled in ink, its
   guides stopping at it, its chips held; T10: the Breadth heatmap's cells are tiles 2 px apart, the first column on the edge */
await step('C15 smooth glide, throw and Ctrl box; C6a opsi 2 on the Sector scatters; T10 heat tiles', async () => {
  await open(1440); const bad = [];
  // a glide: the dates change over several frames after one turn
  await tab('ov'); const box = '[data-card=rcCard] .ovx-cv'; await page.locator(box).evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
  const at = await inPlot(box, 0.5, 0.45), p = at.p, mx = at.x, my = at.y;
  const x0 = await rel(box, 'x'); for (let k = 0; k < 3; k++) await page.mouse.wheel(0, -120);
  const seen = new Set(); let flag = false;
  for (let k = 0; k < 8; k++) { await page.waitForTimeout(25); seen.add(await rel(box, 'x')); flag = flag || await page.evaluate(b => !!document.querySelector(b).dataset.glide, box) }
  await settle(100);
  if (seen.size < 2 || !flag) bad.push(`the wheel did not glide (${seen.size} views, data-glide ${flag})`);
  if ((await rel(box, 'x')) === x0) bad.push('the wheel did not zoom');
  // a throw: the view keeps moving after the release
  await page.mouse.move(mx, my); await page.mouse.down(); for (let k = 1; k <= 4; k++) { await page.mouse.move(mx - k * 12, my); await page.waitForTimeout(10) }     // short of the data's end
  const atUp = await rel(box, 'x'); await page.mouse.up(); await page.waitForTimeout(120);
  const after = await rel(box, 'x'); await settle(100);
  if (after === atUp) bad.push('a throw did not glide on after the release');
  await page.evaluate(b => document.querySelector(b + ' > .zrs')?.click(), box); await settle(100);     // the read-out may stand over it
  // Ctrl + drag: a box, then the dates and values of the box fill the view
  const y0 = await rel(box, 'yl'), xs = await rel(box, 'x');
  await page.mouse.move(p.L + (p.R - p.L) * 0.3, p.T + (p.B - p.T) * 0.3); await page.keyboard.down('Control'); await page.mouse.down();
  await page.mouse.move(p.L + (p.R - p.L) * 0.6, p.T + (p.B - p.T) * 0.7, { steps: 6 });
  const shown = await page.evaluate(b => { const z = document.querySelector(b).querySelector(':scope > .zbox'); return !!z && z.getBoundingClientRect().width > 50 }, box);
  await page.mouse.up(); await page.keyboard.up('Control'); await settle(100);
  if (!shown) bad.push('Ctrl + drag drew no box');
  if ((await rel(box, 'x')) === xs || (await rel(box, 'yl')) === y0 || !(await resetShown(box))) bad.push('Ctrl + drag did not zoom the dates and the values to the box');
  await page.evaluate(b => document.querySelector(b + ' > .zrs')?.click(), box); await settle(100);     // the read-out may stand over it
  // opsi 2 on the Momentum scatter: click a dot, move away
  const mm = '[data-card=mmCard] .ovx-cv'; await page.locator(mm).evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  const dot = await page.evaluate(b => { const c = document.querySelector(b + ' .ovx-dot circle:not(.hal)'); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, mm);
  await page.mouse.click(dot.x, dot.y); await page.waitForTimeout(250); await page.mouse.move(5, 5); await page.waitForTimeout(250);
  // the selected dot is on the canvas (EXEC-SMOOTH-SCATTER): read from host.__drawn (tag selo); its guides and chips in the svg
  const o2 = await page.evaluate(b => { const s = document.querySelector(b + ' > svg'), c = document.querySelector(b).__drawn?.dots.find(d => d.tag === 'selo'), g = s?.querySelector(':scope > g.axh');
    if (!c || !g) return null; const cx = c.x, cy = c.y, ls = [...g.querySelectorAll('line')].map(l => ['x1', 'y1', 'x2', 'y2'].map(k => +l.getAttribute(k)));
    return { fill: c.fill, stop: ls.length === 2 && ls.every(l => (Math.abs(l[2] - cx) < 0.6 && Math.abs(l[3] - cy) < 0.6) || (Math.abs(l[0] - cx) < 0.6 && Math.abs(l[1] - cy) < 0.6)), chips: g.querySelectorAll('text').length, last: s.lastElementChild === g } }, mm);
  if (!o2 || o2.fill !== 'var(--text)' || !o2.stop || o2.chips !== 2 || !o2.last) bad.push(`Momentum's selected dot is not opsi 2: ${JSON.stringify(o2)}`);
  await page.mouse.click(dot.x, dot.y); await page.waitForTimeout(200);       // clear the pick
  // T10: the heat tiles
  await tab('br');
  const t = await page.evaluate(() => { const r = [...document.querySelectorAll('[data-card=brT] tbody tr')][1]; if (!r) return null; const c = [...r.querySelectorAll('td.hc')].slice(0, 2).map(x => x.getBoundingClientRect()), cs = getComputedStyle(r.querySelector('td.hc'));
    const first = r.querySelector('td').getBoundingClientRect().left - document.querySelector('[data-card=brT] .tbl-wrap').getBoundingClientRect().left, w = document.querySelector('[data-card=brT] .tbl-wrap');
    return { radius: cs.borderTopLeftRadius, border: cs.borderTopWidth, clip: cs.backgroundClip, first: Math.round(first), side: w.scrollWidth - w.clientWidth } });
  if (!t || t.radius !== '4px' || t.border !== '1px' || t.clip !== 'padding-box' || Math.abs(t.first) > 1 || t.side > 1) bad.push(`the heat cells are not tiles on the card edge: ${JSON.stringify(t)}`);
  if (bad.length) throw new Error(bad.join('; '));
});

/* EXEC-TERMINAL-REFINE R14 (the user 2026-12-15: "sector analysis tidak boleh ada kotak merahnya Ketika selected state - harus
   sama seperti modul broker PNL Net foreign vs price", the Leaderboard's chart of that name): the selected dot of each card
   scatter is drawn once, in ink at its own size, on its item's place, with nothing larger, no halo and no ring under or around
   it; the dashed guides stop at it and the two chips hold its values; its name is no bolder than the others' */
const SCAT = [['ov', 'Momentum', '[data-card=mmCard] .ovx-cv', '.ovx-dot'], ['rot', 'stock momentum quadrant', '[data-card=rotC] .qdp', 'g.dt']];
for (const w of [1440, 1152, 390, 360]) await step(`R14 the card scatters' selected dot is ink at its own size, nothing around it, guides and chips on it (${w})`, async () => {
  await open(w); const bad = [];
  for (const [t, name, box, tg] of SCAT) {
    await tab(t); await page.locator(box).evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(150);
    const tgts = await page.locator(`${box} > svg ${tg}`).count(); if (tgts < 3) { bad.push(`${name}: ${tgts} dots`); continue }
    const c = page.locator(`${box} > svg ${tg}`).nth(2), id = await c.evaluate(g => g.dataset.n || g.dataset.t), b = await c.locator('circle').last().boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await settle(250); await page.mouse.move(2, 2); await settle(150);
    const m = await page.evaluate(([box, tg, id]) => {
      const h = document.querySelector(box), D = h.__drawn, s = h.querySelector(':scope > svg'); if (!D || !s) return { err: 'no drawing' };
      const sel = D.dots.filter(d => d.tag === 'selo'); if (sel.length !== 1) return { err: `${sel.length} ink dots` };
      const o = sel[0], ov = s.getBoundingClientRect(), cv = h.querySelector('canvas').getBoundingClientRect();
      const g = [...s.querySelectorAll(tg)].find(x => (x.dataset.n || x.dataset.t) === id), cr = g?.querySelector('circle')?.getBoundingClientRect();
      const ox = cv.left + o.x, oy = cv.top + o.y, off = cr ? Math.hypot(cr.left + cr.width / 2 - ox, cr.top + cr.height / 2 - oy) : 99;
      const around = D.dots.filter(d => d !== o && Math.hypot(d.x - o.x, d.y - o.y) < 1.5 && d.r >= 2.6).map(d => `${d.tag || 'dot'} r${d.r.toFixed(1)}`);
      const lab = (D.texts || []).filter(x => /\b(dl|lb)\b/.test(x.tag || '')).map(x => x.font || ''), bold = lab.filter(f => /^(7\d\d|bold)\b/.test(f)).length;
      const ax = s.querySelector(':scope > g.axh'), ls = ax ? [...ax.querySelectorAll('line')].filter(l => l.style.display !== 'none' && l.getAttribute('visibility') !== 'hidden').map(l => ['x1', 'y1', 'x2', 'y2'].map(k => +l.getAttribute(k))) : [];
      const px = ox - ov.left, py = oy - ov.top, stop = ls.length === 2 && ls.every(l => (Math.abs(l[2] - px) < 0.8 && Math.abs(l[3] - py) < 0.8) || (Math.abs(l[0] - px) < 0.8 && Math.abs(l[1] - py) < 0.8));
      return { fill: o.fill, r: o.r, off, around, bold, stop, chips: ax ? ax.querySelectorAll('text').length : 0 };
    }, [box, tg, id]);
    if (m.err) { bad.push(`${name}: ${m.err}`); continue }
    if (m.fill !== 'var(--text)') bad.push(`${name}: the selected dot is ${m.fill}, not ink`);
    if (m.off > 1.5) bad.push(`${name}: the ink dot is ${m.off.toFixed(1)} px off its item's place`);
    if (m.around.length) bad.push(`${name}: drawn under or around the selected dot: ${m.around.join(', ')}`);
    if (m.bold) bad.push(`${name}: ${m.bold} bold names (the selected name as the others')`);
    if (!m.stop || m.chips !== 2) bad.push(`${name}: guides ${m.stop ? 'stop' : 'do not stop'} at the dot, ${m.chips} chips`);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await settle(200);     // clear the pick
  }
  must(!bad.length, bad.join('; '));
});

/* UD288 B (the owner 2026-12-16: "288 = B"): the Rotation map card shows its chosen sector as the Rotation map window does
   (the owner's rule for that window, 2026-12-13: "its card's own selected state (quadrant colours, chosen sector large and
   bold with a strong tail, others faded), no opsi 2"): the chosen head large in its quadrant's colour, its name bold, its
   tail strong in that colour, the other sectors faded; no ink dot, no dashed guides and no axis chips while the pointer is
   away. The card and the window draw it by one rule (cards/rot.ts ROT_SEL): their chosen head, name and tail measure the
   same. Fails on the card of R14 (an ink dot of opsi 2 inside the coloured head, its guides and chips, an ink tail).
   UD422 "B" (the user 2026-12-17): the window's chosen head and tail take the sector's own colour (its token --sec-<name>);
   UD433 "B" (the user 2026-12-18): the card's too, "as the window" (cards/rot.ts rotFill, one rule): the chosen head, its
   tail and its weekly points in the sector's colour on both, the unchosen heads in their quadrant's colour; size, weight,
   opacity and colour one rule. */
const QCOL = ['var(--up)', 'var(--down)', 'var(--blue)'], isQ = c => QCOL.includes(c) || /^var\(--amber-[45]00/.test(c || '');
const secTok = n => `var(--sec-${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')},var(--text-3))`;
const chosenOf = (box, id) => page.evaluate(([box, id]) => {
  const h = document.querySelector(box), D = h?.__drawn, s = h?.querySelector(':scope > svg'); if (!D || !s) return { err: 'no drawing' };
  const head = D.dots.filter(d => d.n === id && d.r >= 4), others = D.dots.filter(d => d.n && d.n !== id && /\bpt\b/.test(d.tag || '')), ax = s.querySelector(':scope > g.axh');
  const tail = (D.polys || []).filter(p => p.n === id), oTails = (D.polys || []).filter(p => p.n && p.n !== id);
  return { selo: D.dots.filter(d => d.tag === 'selo').length, guides: ax ? ax.querySelectorAll('line').length : 0, chips: ax ? ax.querySelectorAll('text').length : 0,
    head: head.map(d => ({ r: +d.r.toFixed(2), fill: d.fill, op: d.op })), others: others.map(d => d.op), oR: others.map(d => d.r), oFill: others.map(d => d.fill),
    tail: tail.map(p => ({ c: p.c, w: p.w, op: p.op })), oTails: oTails.map(p => p.op),
    // the tails' weekly points (the small dots that are no head): the chosen tail's in its head's colour, the others' in a
    // quadrant's colour
    tDots: D.dots.filter(d => d.r < 4 && !/\bpt\b/.test(d.tag || '')).map(d => d.fill),
    // each name with its weight, its opacity and whether the head nearest to it is the chosen one (its box measured in the
    // canvas' font: a name stands beside its own head)
    lab: (D.texts || []).filter(t => /\b(lb|xv-lbl)\b/.test(t.tag || '')).map(t => { const c = document.createElement('canvas').getContext('2d'); c.font = t.font;
      const wd = c.measureText(t.t).width, mx = t.a === 'end' ? t.x - wd / 2 : t.a === 'middle' ? t.x : t.x + wd / 2, my = t.y - 4;
      const near = [...D.dots].filter(d => d.n && d.r >= 4).sort((p, q) => Math.hypot(p.x - mx, p.y - my) - Math.hypot(q.x - mx, q.y - my))[0];
      const wt = /^(\d00|bold)/.exec(t.font)?.[1] ?? '400'; return { t: t.t, w: wt === 'bold' ? '700' : wt, op: t.op, mine: near?.n === id } }) };
}, [box, id]);
for (const w of [1440, 1152, 390, 360]) await step(`UD288 B, UD433 B the Rotation map card's chosen sector as its window: large head in its sector's colour, bold name, strong tail, others faded in their quadrant's colour, no ink dot, guides or chips (${w})`, async () => {
  await open(w); const bad = [], box = '[data-card=rotA] .rrg';
  await tab('rot'); await page.locator(box).evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(150);
  const tg = page.locator(`${box} > svg g.pt`); must(await tg.count() >= 3, 'fewer than 3 sectors on the map');
  const g = tg.nth(2), id = await g.evaluate(x => x.dataset.n), b = await g.locator('circle').boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await settle(250); await page.mouse.move(2, 2); await settle(200);
  const m = await chosenOf(box, id); if (m.err) throw new Error(m.err);
  if (m.selo) bad.push(`${m.selo} ink dot(s) of opsi 2 on the card`);
  if (m.guides || m.chips) bad.push(`${m.guides} guides and ${m.chips} chips held while the pointer is away`);
  if (m.head.length !== 1) bad.push(`the chosen sector's head drawn ${m.head.length} times: ${JSON.stringify(m.head)}`);
  const hd = m.head[0];
  if (hd && (hd.r < 8.5 || hd.fill !== secTok(id) || hd.op < 0.99)) bad.push(`the chosen head is not large in its sector's colour (UD433 B): ${JSON.stringify(hd)}, not ${secTok(id)}`);
  if (m.others.length < 2 || m.others.some(o => o > 0.3)) bad.push(`the other heads are not faded: ${JSON.stringify(m.others)}`);
  if (m.oFill.some(f => !isQ(f))) bad.push(`an unchosen head is not in its quadrant's colour: ${JSON.stringify(m.oFill.filter(f => !isQ(f)))}`);
  if (hd && (!m.tDots.includes(hd.fill) || m.tDots.some(f => f !== hd.fill && !isQ(f)))) bad.push(`the chosen tail's weekly points are not in its head's colour: ${JSON.stringify([...new Set(m.tDots)])}`);
  if (hd && m.oR.some(r => r >= hd.r)) bad.push('another head as large as the chosen one');
  if (m.tail.length !== 1 || !hd || m.tail[0].c !== hd.fill || m.tail[0].w < 2 || m.tail[0].op < 0.9) bad.push(`the chosen tail is not strong in its head's colour: ${JSON.stringify(m.tail)} head ${hd?.fill}`);
  if (m.oTails.some(o => o > 0.12)) bad.push(`the other tails are not faded: ${JSON.stringify(m.oTails.filter(o => o > 0.12))}`);
  const bold = m.lab.filter(l => l.w === '700');
  if (bold.length !== 1 || !bold[0].mine) bad.push(`the chosen name is not the one bold name: ${JSON.stringify(bold)}`);
  if (m.lab.filter(l => l.w !== '700').some(l => l.op > 0.31)) bad.push('the other names are not faded');
  // the window draws the same chosen sector by the same rule (desktop: the window's map beside its lists)
  if (w >= 1000) {
    await page.locator('[data-card=rotA] .fwx').first().click(); await settle(900); await page.mouse.move(2, 2); await settle(200);
    const v = await chosenOf('.xvw .xv-cv', id); if (v.err) bad.push(`window: ${v.err}`);
    else {
      const vh = v.head[0];
      if (v.selo || !vh || Math.abs(vh.r - (hd?.r ?? 0)) > 0.01 || vh.op !== hd?.op || vh.fill !== hd?.fill) bad.push(`the window's chosen head differs from the card's: ${JSON.stringify(vh)} against ${JSON.stringify(hd)}`);
      if (vh && vh.fill !== secTok(id)) bad.push(`the window's chosen head is not in its sector's colour (UD422 B): ${vh.fill}, not ${secTok(id)}`);
      const vt = v.tail[0], ct = m.tail[0];
      if (!vt || !ct || vt.w !== ct.w || vt.op !== ct.op || vt.c !== vh?.fill) bad.push(`the window's chosen tail differs from the card's: ${JSON.stringify(vt)} against ${JSON.stringify(ct)}`);
      if (!v.lab.some(l => l.w === '700' && l.mine)) bad.push('the window does not name its chosen sector in bold');
    }
    await page.keyboard.press('Escape'); await settle(400);
  }
  await page.locator(`${box} > svg g.pt[data-n="${id}"]`).first().dispatchEvent('click'); await settle(250);      // clear the pick
  const c = await chosenOf(box, id); if (!c.err && (c.head[0]?.r ?? 0) >= 8.5) bad.push('a second click did not clear the chosen sector');
  must(!bad.length, bad.join('; '));
});

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\nFAILED:\n' + fails.join('\n')); process.exit(1) }
console.log(`\n${done.length} steps passed`);
