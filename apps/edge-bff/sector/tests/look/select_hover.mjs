/* EXEC-SELECT-HOVER (the user 2026-11-30; EXEC.md, register UD109, UD110 A, UD111): the browser check of W2 and W3 on the
   fixture build (made-up files) or another server (CHECK_BASE).

   W2 one selected-row ribbon: with a sector locked, every panel's selected row label (Sector × horizon, Relative return,
      Weekly excess return, the Sector drill-down, Sector pair matrix, % of stocks above, the Breadth table) has its
      ribbon at the card's inner left edge, 3 px wide, the row's full height, and the same gap from the ribbon to the
      label's first content as the drill-down (each within 1 px).
   W3 (the axis chips) moved to tests/look/zoom_hover.mjs with W4 (handoff v2: free crosshair, zoom).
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

/* W3 and W3b (the axis chips of 2026-11-30 and 2026-12-01) were replaced by W4 (the user 2026-12-05, UD113 A, UD114 A):
   tests/look/zoom_hover.mjs checks the crosshair, the chips and the zoom of every chart. */

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\nFAILED:\n' + fails.join('\n')); process.exit(1) }
console.log(`\n${done.length} steps passed`);
