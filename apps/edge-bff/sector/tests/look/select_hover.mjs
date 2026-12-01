/* EXEC-SELECT-HOVER (the user 2026-11-30; EXEC.md, register UD109, UD110 A, UD111): the browser check of W2 and W3 on the
   fixture build (made-up files) or another server (CHECK_BASE).

   W2 one selected-row ribbon: with a sector locked, every panel's selected row label (Sector × horizon, Relative return,
      Weekly excess return, the Sector drill-down, Sector pair matrix, % of stocks above, the Breadth table) has its
      ribbon at the card's inner left edge, 3 px wide, the row's full height, and the same gap from the ribbon to the
      label's first content as the drill-down (each within 1 px).
   W3 the axis chips on hover: Cumulative return, Momentum (horizon vs horizon), <sector> · stocks, the stock momentum
      quadrant, the pair ratio, Breadth vs price: the dashed crosshair (4 3) through the point; the Y chip's right edge on
      the left tick labels' right edge (or its left edge on the right labels' left edge), centred on the point's y; the X
      chip centred on the point's x (unless held inside the chart at its edge) and on the x tick labels' row; the chips
      drawn over everything.
   Every step: no console error, no sideways page scroll; widths 1440 (the shell's frame: 56 px narrower) and 390, light
   and dark; screenshots to SHOTS.

   Usage: npm run build:fixture && node tests/look/select_hover.mjs   (CHECK_BASE=<url of /sector-app/>, CHECK_ONLY=<regex>,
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
  throw new Error('select_hover: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('select_hover: run `npm run build:fixture` first');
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
async function open(w, theme = 'light') {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1 });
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
const settle = (ms = 400) => page.waitForTimeout(ms);
const noSideways = async () => must(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'the page scrolls sideways');
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }) };

/* ---------------------------------------------------------------- W2: the ribbon ---------------------------------------- */
/** the ribbon of a row label: its box (from ::before, or from an inset box-shadow on a table cell), relative to the card's
    inner left edge, the row's height, and the first painted content (text or icon) of the label */
const ribbon = sel => page.evaluate(sel => {
  const e = document.querySelector(sel); if (!e) return null;
  const card = e.closest('[data-card]'), cr = card.getBoundingClientRect(), edge = cr.left + parseFloat(getComputedStyle(card).borderLeftWidth);
  const r = e.getBoundingClientRect(), be = getComputedStyle(e, '::before');
  let x, w, h;
  if (be.content && be.content !== 'none' && be.position === 'absolute') { x = r.left + parseFloat(be.left); w = parseFloat(be.width); h = parseFloat(be.height) || r.height }
  else { const m = getComputedStyle(e).boxShadow.match(/inset/) ? getComputedStyle(e).boxShadow.match(/(-?[\d.]+)px (-?[\d.]+)px 0px 0px inset/) : null; if (!m) return { none: 'no ribbon' }; x = r.left; w = parseFloat(m[1]); h = r.height }
  const row = e.closest('tr') || e, rh = row.getBoundingClientRect().height;
  let first = Infinity;
  const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  for (let t; (t = tw.nextNode());) if (t.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(t); first = Math.min(first, g.getBoundingClientRect().left); break }
  for (const s of e.querySelectorAll('svg')) { const b = s.getBoundingClientRect(); if (b.width) first = Math.min(first, b.left) }
  return { x: +(x - edge).toFixed(1), w, h: +h.toFixed(1), rh: +rh.toFixed(1), gap: +(first - (x + w)).toFixed(1) };
}, sel);
const PANELS = [
  ['ov', 'Sector × horizon', '[data-card=hxCard] .ovx-hm .nm.hl'],
  ['rs', 'Sector drill-down', '[data-card=rsD] .tbl tr.g.pk td:first-child'],
  ['rs', 'Relative return', '[data-card=rsA] .dvb>.r.pk'],
  ['rs', 'Weekly excess return', '[data-card=rsW] .rsw .nm.pk'],
  ['pm', 'Sector pair matrix', '[data-card=pmM] .pmg .nm.on'],
  ['br', '% of stocks above', '[data-card=brA] .dots>.r.pk'],
  ['br', 'Breadth table', '[data-card=brT] tbody tr.cur:not(.all)>td:first-child'],
];
for (const w of [1440, 390]) for (const theme of ['light', 'dark']) await step(`W2 one ribbon on every selected row label (${w}, ${theme})`, async () => {
  await open(w, theme);
  await page.locator('[data-card=hxCard] .nm[data-n]').nth(1).click(); await settle();
  const got = {};
  for (const [t, name, sel] of PANELS) {
    await tab(t);
    if (t === 'pm' && !(await page.$(sel))) { await page.locator('[data-card=pmM] .pmg .nm').nth(1).click(); await settle() }
    if (t === 'br' && name === '% of stocks above' && !(await page.$(sel))) { await page.locator('[data-card=brA] .dots>.r[data-n]').nth(1).click(); await settle() }
    if (t === 'br' && name === 'Breadth table' && !(await page.$(sel))) { await page.locator('[data-card=brT] tbody tr[data-n]').nth(2).click(); await settle() }
    await page.locator(sel).first().scrollIntoViewIfNeeded(); await settle(150);
    const r = await ribbon(sel);
    must(r && !r.none, `${name}: no ribbon (${sel})`);
    got[name] = r;
    if (SHOTS) { const card = page.locator(sel).first().locator('xpath=ancestor::*[@data-card][1]'); await card.screenshot({ path: join(SHOTS, `w2-${name.replace(/[^a-z]+/gi, '-')}-${w}-${theme}.png`) }) }
  }
  const ref = got['Sector drill-down'], bad = [];
  for (const [name, r] of Object.entries(got)) {
    if (Math.abs(r.x - ref.x) > 1) bad.push(`${name} at ${r.x} px from the card edge (drill-down ${ref.x})`);
    if (Math.abs(r.w - 3) > 0.01) bad.push(`${name} ${r.w} px wide`);
    if (Math.abs(r.h - r.rh) > 1) bad.push(`${name} ${r.h} px high in a ${r.rh} px row`);
    if (Math.abs(r.gap - ref.gap) > 1) bad.push(`${name} gap ${r.gap} px to its label (drill-down ${ref.gap})`);
  }
  console.log(`  W2 ${w} ${theme}: ` + Object.entries(got).map(([n, r]) => `${n} x${r.x} w${r.w} h${r.h}/${r.rh} gap${r.gap}`).join(' | '));
  must(!bad.length, bad.join('; '));
  await noSideways();
});

/* ---------------------------------------------------------------- W3: the axis chips ----------------------------------- */
/** the hover layer's geometry in the chart's svg: crosshair, chips, the tick labels they sit on */
const chips = box => page.evaluate(box => {
  const el = document.querySelector(box), svg = el?.querySelector('svg'); if (!svg) return { none: 'no svg' };
  const g = svg.querySelector(':scope > g.axh'); if (!g || g.getAttribute('display') === 'none') return { none: 'no hover layer shown' };
  const b = e => e.getBoundingClientRect(), [v, h] = g.querySelectorAll('line.axl'), xc = g.querySelector('g.axc.x'), yc = g.querySelector('g.axc.y');
  const xs = [...svg.querySelectorAll('text.ax')].filter(t => !t.classList.contains('t')).map(t => ({ a: t.getAttribute('text-anchor') || 'start', r: b(t), x: +t.getAttribute('x') }));
  const sr = b(svg), lastIsLayer = svg.lastElementChild === g;
  const bottom = Math.max(...xs.map(t => t.r.bottom)), row = xs.filter(t => t.r.bottom > bottom - 3);
  const yv = yc && yc.getAttribute('display') !== 'none' ? b(yc.querySelector('rect')) : null, xr = b(xc.querySelector('rect'));
  const ends = xs.filter(t => t.a === 'end' && !row.includes(t)), starts = xs.filter(t => t.a === 'start' && !row.includes(t) && t.r.left > sr.left + sr.width / 2);
  return {
    lastIsLayer, dash: getComputedStyle(v).strokeDasharray, vx: b(v).left, hy: h.getAttribute('display') === 'none' ? null : b(h).top,
    xChip: { cx: xr.left + xr.width / 2, cy: xr.top + xr.height / 2, l: xr.left, r: xr.right, h: xr.height, text: xc.textContent },
    yChip: yv && { l: yv.left, r: yv.right, cy: yv.top + yv.height / 2, h: yv.height, text: yc.textContent },
    rowCy: row.length ? row.reduce((s, t) => s + t.r.top + t.r.height / 2, 0) / row.length : null,
    leftEdge: ends.length ? Math.max(...ends.map(t => t.r.right)) : null, rightEdge: starts.length ? Math.min(...starts.map(t => t.r.left)) : null,
    svgL: sr.left, svgR: sr.right, bg: getComputedStyle(xc.querySelector('rect')).fill, fg: getComputedStyle(xc.querySelector('text')).fill,
  };
}, box);
/** moves the mouse over the plot until the hover layer shows (a line chart needs the pointer near a line) */
async function hoverPlot(box, fx = [0.55, 0.7, 0.4, 0.85, 0.25]) {
  const r = await page.locator(box).first().boundingBox(); must(r, `${box}: not on the page`);
  for (const f of fx) for (let y = r.y + 8; y < r.y + r.height - 20; y += 4) {
    await page.mouse.move(r.x + r.width * f, y);
    const c = await chips(box); if (!c.none && c.yChip) return c;
  }
  return chips(box);
}
function judge(name, c) {
  const bad = [];
  if (c.none) return [`${name}: ${c.none}`];
  if (!c.lastIsLayer) bad.push(`${name}: the chips are not drawn over the chart`);
  if (!/4(px)?,? 3/.test(c.dash)) bad.push(`${name}: crosshair dash "${c.dash}"`);
  if (!c.yChip) bad.push(`${name}: no Y chip`);
  else {
    const onLeft = c.leftEdge != null && Math.abs(c.yChip.r - c.leftEdge) <= 1.5, onRight = c.rightEdge != null && Math.abs(c.yChip.l - c.rightEdge) <= 1.5;
    if (!onLeft && !onRight) bad.push(`${name}: Y chip ${c.yChip.l.toFixed(1)}-${c.yChip.r.toFixed(1)} not on the tick labels' edge (left labels end ${c.leftEdge?.toFixed(1)}, right labels start ${c.rightEdge?.toFixed(1)})`);
    if (c.hy != null && Math.abs(c.yChip.cy - c.hy) > 1.5 && c.yChip.cy > 15) bad.push(`${name}: Y chip centre ${c.yChip.cy.toFixed(1)} off the crosshair ${c.hy.toFixed(1)}`);
    if (Math.abs(c.yChip.h - 20) > 0.5) bad.push(`${name}: Y chip ${c.yChip.h} px high`);
  }
  const held = c.xChip.l <= c.svgL + 0.5 || c.xChip.r >= c.svgR - 0.5;
  if (!held && Math.abs(c.xChip.cx - c.vx) > 1.5) bad.push(`${name}: X chip centre ${c.xChip.cx.toFixed(1)} off the crosshair ${c.vx.toFixed(1)}`);
  if (c.rowCy != null && Math.abs(c.xChip.cy - c.rowCy) > 2.5) bad.push(`${name}: X chip centre ${c.xChip.cy.toFixed(1)} off the x labels' row ${c.rowCy.toFixed(1)}`);
  if (c.bg === c.fg) bad.push(`${name}: chip text the colour of its box`);
  return bad;
}
const CHARTS = [
  ['ov', 'Cumulative return', '[data-card=rcCard] .ovx-cv', 'line'],
  ['ov', 'Momentum: horizon vs horizon', '[data-card=mmCard] .ovx-cv', 'dot:.ovx-dot'],
  ['rs', '<sector> · stocks', '[data-card=rsL] .rlc', 'line'],
  ['rot', 'stock momentum quadrant', '[data-card=rotC] .qdp', 'dot:g.dt'],
  ['pm', 'pair ratio', '[data-card=pmR] [data-chart]', 'line'],
  ['br', 'Breadth vs price', '[data-card=brH] [data-chart]', 'line'],
];
for (const w of [1440, 390]) for (const theme of ['light', 'dark']) await step(`W3 axis chips on hover (${w}, ${theme})`, async () => {
  await open(w, theme);
  const bad = [];
  for (const [t, name, box, kind] of CHARTS) {
    await tab(t);
    const loc = page.locator(box).first();
    if (!(await loc.count())) { bad.push(`${name}: no chart ${box}`); continue }
    await loc.scrollIntoViewIfNeeded(); await settle(250);
    let c;
    if (kind.startsWith('dot:')) {
      const dot = page.locator(`${box} ${kind.slice(4)}`).nth(2);
      await dot.hover({ force: true }); await settle(150); c = await chips(box);
    } else c = await hoverPlot(box);
    bad.push(...judge(name, c));
    console.log(`  W3 ${w} ${theme} ${name}: ${c.none || `X "${c.xChip.text}" Y "${c.yChip?.text}"`}`);
    if (SHOTS) await loc.locator('xpath=ancestor::*[@data-card][1]').screenshot({ path: join(SHOTS, `w3-${name.replace(/[^a-z]+/gi, '-')}-${w}-${theme}.png`) });
    // the Y chip is seen whole: nothing between it and the card clips it
    const clip = await page.evaluate(box => { const g = document.querySelector(box + ' svg > g.axh g.axc.y rect'); if (!g || g.closest('[display=none]')) return null;
      const r = g.getBoundingClientRect(); let e = g.closest('svg').parentElement; const card = g.closest('[data-card]');
      for (; e && e !== card.parentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.overflowX !== 'visible' || cs.overflow === 'hidden') { const b = e.getBoundingClientRect(); if (r.left < b.left - 0.5 || r.right > b.right + 0.5) return `${e.className || e.tagName} clips it (${r.left.toFixed(1)} < ${b.left.toFixed(1)})` } }
      return null }, box);
    if (clip) bad.push(`${name}: the Y chip is cut: ${clip}`);
    await page.mouse.move(2, 2); await settle(100);
    const gone = await chips(box);
    if (!kind.startsWith('dot:') && !gone.none) bad.push(`${name}: the chips stay after the pointer left`);
  }
  must(!bad.length, bad.join('; '));
  await noSideways();
});
/* W3b (the user 2026-12-01, on the scatter mockup: "That's right."): the chips show as soon as the mouse is inside the plot,
   with no search for a line or a dot: one move to the plot's middle shows them on every chart; they go when the mouse leaves */
for (const theme of ['light', 'dark']) await step(`W3b the chips show at once inside the plot (1440, ${theme})`, async () => {
  await open(1440, theme);
  const bad = [];
  for (const [t, name, box] of CHARTS) {
    await tab(t);
    const loc = page.locator(box).first();
    if (!(await loc.count())) { bad.push(`${name}: no chart ${box}`); continue }
    await loc.scrollIntoViewIfNeeded(); await settle(250);
    // the svg's middle: inside every chart's plot, and (on purpose) on no line and no dot as a rule
    const plot = await page.evaluate(box => { const r = document.querySelector(box + ' svg').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.45 } }, box);
    await page.mouse.move(plot.x, plot.y); await settle(120);
    const c = await chips(box);
    if (c.none || !c.yChip) bad.push(`${name}: ${c.none || 'no Y chip'} with the mouse in the plot's middle (${plot.x.toFixed(0)},${plot.y.toFixed(0)} in ${JSON.stringify(await page.evaluate(b => { const r = document.querySelector(b + ' svg').getBoundingClientRect(), q = document.querySelector(b).getBoundingClientRect(); return [r.left, r.top, r.width, r.height, q.left, q.top, q.width, q.height].map(Math.round) }, box))}, top element ${await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + (e.getAttribute('class') || '') : null }, [plot.x, plot.y])})`);
    else console.log(`  W3b ${theme} ${name}: X "${c.xChip.text}" Y "${c.yChip.text}"`);
    await page.mouse.move(2, 2); await settle(100);
    if (!(await chips(box)).none) bad.push(`${name}: the chips stay after the mouse left`);
  }
  must(!bad.length, bad.join('; '));
});

await step('W3 a tap on a dot shows its chips after the chart is drawn again (390, touch)', async () => {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  const box = '[data-card=mmCard] .ovx-cv';
  await page.locator(box).scrollIntoViewIfNeeded(); await settle(200);
  await page.locator(`${box} .ovx-dot`).nth(1).tap({ force: true }); await settle(700);
  const c = await chips(box);
  must(!c.none && c.yChip, `after a tap: ${c.none || 'no Y chip'}`);
  await shot('w3-tap-mm-390');
});

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\nFAILED:\n' + fails.join('\n')); process.exit(1) }
console.log(`\n${done.length} steps passed`);
