/* EXEC-SELECT-HOVER W3 (the user 2026-11-30, UD110 A): the Market Overview's "% Above EMA" chart on hover: the dashed
   crosshair through the line's point; the Y chip's right edge on the y tick labels' right edge, centred on the value; the X
   chip centred on the session's x (unless held inside the chart at its edge) and on the x labels' row; the chips gone when
   the pointer leaves; Sector Performance (the same engine, not asked) keeps its plain hover. Widths 1440 (the shell's frame:
   56 px narrower) and 390, light and dark; no console error, no sideways scroll; screenshots to SHOTS.

   Usage: npm run build:fixture && node tests/look/select_hover.mjs   (the fixture's data: tests/fixture/save.py, not in git;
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
const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
if (!existsSync(join(dist, 'index.html'))) throw new Error('select_hover: run `npm run build:fixture` first');
const srv = await new Promise(ok => {
  const s = createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
    if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
    if (p.startsWith('/overview-app/')) { let f = join(dist, p.slice(14) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
    send(404, 'text/plain', '');
  }).listen(0, () => ok(s));
});
const BASE = `http://localhost:${srv.address().port}/overview-app/`, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await playwright.chromium.launch();
const fails = [], done = [];
const geo = page => page.evaluate(() => {
  const cv = document.querySelector('.brp .cv'), b = e => e.getBoundingClientRect();
  const x = cv.querySelector('.axc.x'), y = cv.querySelector('.axc.y'), xh = cv.querySelector('.xh'), yh = cv.querySelector('.yh');
  if (!x || x.hidden) return { none: 'no chips shown' };
  const ts = [...cv.querySelectorAll('svg text.ax')].map(t => ({ a: t.getAttribute('text-anchor'), r: b(t) }));
  const bottom = Math.max(...ts.map(t => t.r.bottom)), row = ts.filter(t => t.r.bottom > bottom - 3), ends = ts.filter(t => t.a === 'end' && !row.includes(t));
  const xr = b(x), yr = y.hidden ? null : b(y), cr = b(cv);
  return {
    x: { cx: xr.left + xr.width / 2, cy: xr.top + xr.height / 2, l: xr.left, r: xr.right, h: xr.height, t: x.textContent },
    y: yr && { r: yr.right, cy: yr.top + yr.height / 2, h: yr.height, t: y.textContent },
    vx: b(xh).left, hy: yh.hidden ? null : b(yh).top, dash: getComputedStyle(xh).backgroundImage,
    rowCy: row.reduce((s, t) => s + t.r.top + t.r.height / 2, 0) / row.length, edge: Math.max(...ends.map(t => t.r.right)), cl: cr.left, cR: cr.right,
    bg: getComputedStyle(x).backgroundColor, fg: getComputedStyle(x).color,
  };
});
for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
  const name = `% Above EMA axis chips (${w}, ${theme})`;
  const ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto(BASE + (theme === 'dark' ? '?theme=dark' : ''), { waitUntil: 'load' });
    await page.waitForSelector('.brp .cv svg', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready);
    const cv = page.locator('.brp .cv'); await cv.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const r = await cv.boundingBox(), bad = [];
    for (const f of [0.5, 0.97, 0.15]) {
      await page.mouse.move(r.x + r.width * f, r.y + r.height * 0.4); await page.waitForTimeout(80);
      const g = await geo(page);
      if (g.none) { bad.push(`at ${f}: ${g.none}`); continue }
      if (!g.y) { bad.push(`at ${f}: no Y chip`); continue }
      if (Math.abs(g.y.r - g.edge) > 1.5) bad.push(`at ${f}: Y chip right ${g.y.r.toFixed(1)} vs the labels' edge ${g.edge.toFixed(1)}`);
      if (g.hy != null && Math.abs(g.y.cy - g.hy) > 1.5 && g.y.cy > r.y + 12) bad.push(`at ${f}: Y chip centre ${g.y.cy.toFixed(1)} vs the crosshair ${g.hy.toFixed(1)}`);
      const held = g.x.l <= g.cl + 0.5 || g.x.r >= g.cR - 0.5;
      if (!held && Math.abs(g.x.cx - g.vx) > 1.5) bad.push(`at ${f}: X chip centre ${g.x.cx.toFixed(1)} vs the crosshair ${g.vx.toFixed(1)}`);
      if (Math.abs(g.x.cy - g.rowCy) > 2.5) bad.push(`at ${f}: X chip centre ${g.x.cy.toFixed(1)} vs the x labels' row ${g.rowCy.toFixed(1)}`);
      if (Math.abs(g.x.h - 20) > 0.5 || Math.abs(g.y.h - 20) > 0.5) bad.push(`at ${f}: chips ${g.x.h}/${g.y.h} px high`);
      if (!/repeating-linear-gradient/.test(g.dash)) bad.push(`at ${f}: the crosshair is not dashed`);
      if (g.bg === g.fg) bad.push(`at ${f}: chip text the colour of its box`);
      if (f === 0.5) { console.log(`  ${name}: X "${g.x.t}" Y "${g.y.t}"`); if (SHOTS) await page.locator('.brp').screenshot({ path: join(SHOTS, `w3-above-ema-${w}-${theme}.png`) }) }
    }
    await page.mouse.move(2, 2); await page.waitForTimeout(80);
    if (!(await geo(page)).none) bad.push('the chips stay after the pointer left');
    const sr = await page.locator('.secp .cv').boundingBox();
    if (sr) { await page.mouse.move(sr.x + sr.width * 0.5, sr.y + sr.height * 0.4); await page.waitForTimeout(80); if (await page.locator('.secp .cv .axc').count()) bad.push('Sector Performance shows chips (not asked)') }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bad.push('the page scrolls sideways');
    if (errs.length) bad.push('console: ' + errs.join(' | '));
    if (bad.length) throw new Error(bad.join('; '));
    done.push(`ok   ${name}`);
  } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
  await ctx.close();
}
await browser.close(); srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\nFAILED:\n' + fails.join('\n')); process.exit(1) }
console.log(`\n${done.length} steps passed`);
