/* EXEC-UI-CONSISTENCY (the user 2026-12-12, decisions 3A, 5 and 8): the Market Overview's Market map, IHSG chart and
   fields. A click on a tile selects it: a shadow only (no ring, no inset line), no popover, and the map's title row shows
   "Open TICK in Terminal" without the map moving; hover draws no dark line; Esc and a second click clear it. The IHSG
   hover is C1 (two dashed lines, the price chip, the .ctip read-out). A focused field (the universe search, the Custom
   date) has no line, no outline and no ring, only the soft shadow. 1440 (the shell's frame: 56 px narrower) and 390,
   light and dark; no console error.

   Usage: npm run build:fixture && node tests/look/map_select.mjs   (the fixture's data: tests/fixture/save.py, not in
   git; SHOTS=<folder>). Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR). */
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
  throw new Error('map_select: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
if (!existsSync(join(dist, 'index.html'))) throw new Error('map_select: run `npm run build:fixture` first');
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
for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
  const name = `Market map selection, IHSG hover, field focus (${w}, ${theme})`;
  const ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errs = [], bad = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto(BASE + (theme === 'dark' ? '?theme=dark' : ''), { waitUntil: 'load' });
    await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready);
    // the map draws again once its box settles (the theme, the fonts): wait until its tiles stop being replaced
    await page.waitForFunction(() => new Promise(ok => { const m = document.querySelector('#tm'); let n = 0; const o = new MutationObserver(() => n++); o.observe(m, { childList: true, subtree: true }); setTimeout(() => { o.disconnect(); ok(n === 0) }, 400) }), null, { timeout: 15000, polling: 100 });
    const tile = page.locator('.tile').first(); await tile.scrollIntoViewIfNeeded();
    const m0 = await page.locator('#tm').boundingBox();
    await tile.click(); await page.waitForTimeout(150);
    const m1 = await page.locator('#tm').boundingBox();
    const s = await page.evaluate(() => { const t = document.querySelector('.tile.on'), b = document.querySelector('#mapterm'), c = t && getComputedStyle(t);
      return { t: t?.dataset.t, shadow: c?.boxShadow || '', outline: c?.outlineStyle, pop: !!document.querySelector('#tm .pop'), btn: b.hidden ? null : b.textContent.trim() } });
    if (!s.t) bad.push('a click selects no tile');
    if (/inset/.test(s.shadow) || !/0px 3px 10px/.test(s.shadow)) bad.push(`the selected tile is not shadow only: ${s.shadow}`);
    if (s.pop) bad.push('a popover opened on the map');
    if (s.btn !== `Open ${s.t} in Terminal`) bad.push(`the title row button reads ${JSON.stringify(s.btn)}`);
    if (Math.abs(m0.y - m1.y) > 0.5 || Math.abs(m0.height - m1.height) > 0.5) bad.push(`the map moved when the button showed: ${m0.y},${m0.height} -> ${m1.y},${m1.height}`);
    const t2 = page.locator('.tile:not(.on)').nth(2), bb = await t2.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(120);
    const hv = await t2.evaluate(e => getComputedStyle(e).boxShadow);
    if (/rgb\((\d{1,2}), \1, \1\) 0px 0px 0px 2px inset/.test(hv)) bad.push(`the hover draws a dark line: ${hv}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    if (await page.evaluate(() => !!document.querySelector('.tile.on') || !document.querySelector('#mapterm').hidden)) bad.push('Esc does not clear the selection');
    await tile.click(); await page.waitForTimeout(100); await tile.click(); await page.waitForTimeout(100);
    if (await page.evaluate(() => !!document.querySelector('.tile.on'))) bad.push('a second click does not clear the selection');
    // IHSG: C1, two dashed lines, the price chip, the canonical read-out
    await page.locator('#ihc').scrollIntoViewIfNeeded(); const ih = await page.locator('#ihc').boundingBox();
    await page.mouse.move(ih.x + ih.width * 0.5, ih.y + ih.height * 0.5); await page.waitForTimeout(120);
    const ihs = await page.evaluate(() => { const g = document.querySelector('#ihc svg g.axh'), t = document.querySelector('#ihc .ctip');
      return { dash: g ? [...g.querySelectorAll('line')].map(l => l.getAttribute('stroke-dasharray')) : [], chips: g ? g.querySelectorAll('text').length : 0, tip: !!t && !t.hidden } });
    if (ihs.dash.join() !== '3 3,3 3' || ihs.chips !== 1 || !ihs.tip) bad.push(`IHSG hover is not C1: ${JSON.stringify(ihs)}`);
    await page.mouse.move(2, 2);
    // decision 8: a typeable field focused shows no line, no outline, no ring, the soft shadow
    const field = async sel => page.evaluate(q => { const i = document.querySelector(q), c = getComputedStyle(i);
      return { f: document.activeElement === i, b: c.borderTopColor, o: c.outlineStyle, s: c.boxShadow } }, sel);
    const check = (what, r) => { if (!r.f || !/rgba\(0, 0, 0, 0\)/.test(r.b) || r.o !== 'none' || !/0px 1px 2px/.test(r.s) || /0px 0px 0px \dpx/.test(r.s)) bad.push(`${what} focus: ${JSON.stringify(r)}`) };
    await page.locator('#uni').scrollIntoViewIfNeeded(); await page.locator('#uni').click(); await page.locator('.unipop input').click(); await page.waitForTimeout(200);
    check('universe search', await field('.unipop input')); await page.keyboard.press('Escape');
    await page.locator('#spp button[data-p="C"]').scrollIntoViewIfNeeded(); await page.locator('#spp button[data-p="C"]').click(); await page.locator('#cpa').click(); await page.waitForTimeout(200);
    check('Custom date', await field('#cpa'));
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `map_select_${w}_${theme}.png`) });
  } catch (e) { bad.push(String(e)) }
  if (errs.length) bad.push('console: ' + errs.join(' | '));
  (bad.length ? fails : done).push(name + (bad.length ? ': ' + bad.join('; ') : ''));
  await ctx.close();
}
await browser.close(); srv.close();
for (const d of done) console.log('ok  ', d);
for (const f of fails) console.log('FAIL', f);
console.log(`\n${done.length} steps passed${fails.length ? `, ${fails.length} failed` : ''}`);
process.exit(fails.length ? 1 : 0);
