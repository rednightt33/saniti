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
const settle = (ms = 200) => page.waitForTimeout(ms);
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
/** the hover layer: its lines, its chips (text box and rect box) and the tick labels by axis */
const layer = box => page.evaluate(box => {
  const s = document.querySelector(box)?.querySelector(':scope > svg'); if (!s) return { none: 'no svg' };
  const g = s.querySelector(':scope > g.axh'), b = e => e.getBoundingClientRect();
  const ticks = a => [...s.querySelectorAll(`text[data-ax="${a}"]`)].map(t => ({ t: t.textContent, r: b(t), y: +t.getAttribute('y'), hidden: t.style.visibility === 'hidden' }));
  if (!g) return { none: 'no hover layer' };
  const chips = [...g.querySelectorAll('text')].map(t => ({ a: t.getAttribute('text-anchor'), t: t.textContent, r: b(t), y: +t.getAttribute('y'), rect: b(t.previousElementSibling), rh: +t.previousElementSibling.getAttribute('height') }));
  return { last: s.lastElementChild === g, n: g.childElementCount, lines: [...g.querySelectorAll('line')].map(l => l.getAttribute('stroke-dasharray')), chips, yl: ticks('yl'), yr: ticks('yr'), x: ticks('x') };
}, box);
const texts = async (box, ax) => (await layer(box))[ax]?.map(t => t.t) || [];
/** the labels of an axis with where they stand (a pan moves them even when their texts stay) */
const marks = async (box, ax) => JSON.stringify((await layer(box))[ax]?.map(t => [t.t, Math.round(t.r.left), Math.round(t.r.top)]) || []);
/** what is selected in the card: a pinned or pressed element (a hover's own highlight is not one) */
/** an axis's labels with where they stand in the chart's own px (a scroll of the page does not move them) */
const rel = (box, ax) => page.evaluate(([box, ax]) => { const s = document.querySelector(box)?.querySelector(':scope > svg'); if (!s) return '[]'; const o = s.getBoundingClientRect();
  return JSON.stringify([...s.querySelectorAll(`text[data-ax="${ax}"]`)].map(t => { const r = t.getBoundingClientRect(); return [t.textContent, Math.round(r.left - o.left), Math.round(r.top - o.top)] })) }, [box, ax]);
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
        const st = await page.evaluate(box => ({ fade: document.querySelector(box).classList.contains('hv') && !document.querySelector(box + ' :is(.ovx-dot,g.pt,g.dt):hover'), tip: (() => { const t = document.querySelector('body > .ctip'); return !!t && !t.hidden })(), over: !!document.querySelector(box + ' :is(.ovx-dot,g.pt,g.dt):hover') }), box);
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
    const dots = [...document.querySelectorAll(box + ' circle.dot')].map(c => c.getBoundingClientRect()).map(r => [r.left + r.width / 2, r.top + r.height / 2]);
    for (let fy = 0.1; fy < 0.9; fy += 0.05) for (let fx = 0.1; fx < 0.9; fx += 0.05) { const x = p.L + (p.R - p.L) * fx, y = p.T + (p.B - p.T) * fy; if (dots.every(([a, b]) => Math.hypot(a - x, b - y) > 30)) return [x, y] }
    return null;
  }, [box, p]);
  must(spot, 'no empty place in the plot');
  await page.touchscreen.tap(spot[0], spot[1]); await settle(200);
  const c = await layer(box);
  must(!c.none && c.n > 0 && c.chips.length === 2, `after a tap: ${c.none || c.n + ' parts'}`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'w4-tap-mm-390.png') });
});

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\nFAILED:\n' + fails.join('\n')); process.exit(1) }
console.log(`\n${done.length} steps passed`);
