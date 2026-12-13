/* EXEC-SELECT-HOVER W4 (the user 2026-12-05, UD113 A; handoff v2 1A + 1C, its acceptance tests §6): the Market Overview's
   "% Above EMA" chart. Inside the plot two dashed lines (3 3) follow the pointer; the Y chip's text ends on the y tick
   labels' right edge, its 16 px box centred on the pointer; the X chip on the x labels' row, centred on the pointer unless
   held inside the plot; a y label under the chip is hidden; nothing stays once the pointer leaves. The wheel in the plot
   zooms the dates only (the y labels stay, the page does not scroll, Reset zoom shows); Shift + wheel moves along the
   dates; a drag pans; Reset zoom brings the first labels back; the wheel outside the chart scrolls the page. Sector
   Performance (the same engine) has the same hover since EXEC-UI-CONSISTENCY decision 5 (the user 2026-12-12: dashed
   crosshair, axis chips, the canonical .ctip read-out) and no zoom. Widths 1440 (the shell's frame: 56 px
   narrower) and 390, light and dark; no console error, no sideways scroll; screenshots to SHOTS.

   Usage: npm run build:fixture && node tests/look/select_hover.mjs   (the fixture's data: tests/fixture/save.py, not in git;
   SHOTS=<folder>). Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** C15: a chart's zoom and throw glide; wait until its host says the glide stopped (data-glide, shared/chart-zoom.ts) */
const settle = (page, sel) => page.waitForFunction(s => !document.querySelector(s)?.dataset.glide, sel, { timeout: 4000 }).then(() => page.waitForTimeout(40), () => {});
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
const CV = '.brp .cv';
const layer = page => page.evaluate(cv => {
  const h = document.querySelector(cv), sv = h?.querySelector(':scope > svg'); if (!sv) return { none: 'no svg' };
  const g = sv.querySelector(':scope > g.axh'), b = e => e.getBoundingClientRect(), r = sv.getBoundingClientRect();
  const ticks = a => [...sv.querySelectorAll(`text[data-ax="${a}"]`)].map(t => ({ t: t.textContent, r: b(t), y: +t.getAttribute('y'), hidden: t.style.visibility === 'hidden' }));
  const [L, R, T, B] = (h.dataset.plot || '0,0,0,0').split(',').map(Number);
  return { p: { L: r.left + L, R: r.left + R, T: r.top + T, B: r.top + B }, n: g ? g.childElementCount : 0, last: sv.lastElementChild === g,
    lines: g ? [...g.querySelectorAll('line')].map(l => l.getAttribute('stroke-dasharray')) : [],
    chips: g ? [...g.querySelectorAll('text')].map(t => ({ a: t.getAttribute('text-anchor'), t: t.textContent, r: b(t), y: +t.getAttribute('y'), rect: b(t.previousElementSibling), rh: +t.previousElementSibling.getAttribute('height') })) : [],
    yl: ticks('yl'), x: ticks('x'), rs: (() => { const z = h.querySelector(':scope > .zrs'); return !!z && !z.hidden })() };
}, CV);
const marks = (c, ax) => JSON.stringify(c[ax].map(t => [t.t, Math.round(t.r.left)]));
for (const w of [1440, 390]) for (const theme of ['light', 'dark']) {
  const name = `% Above EMA hover and zoom (${w}, ${theme})`;
  const ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto(BASE + (theme === 'dark' ? '?theme=dark' : ''), { waitUntil: 'load' });
    await page.waitForSelector('.brp .cv svg', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready);
    await page.locator(CV).evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
    const bad = [], c0 = await layer(page), p = c0.p;
    for (const f of [0.5, 0.97, 0.06]) {
      const x = p.L + (p.R - p.L) * f, y = p.T + (p.B - p.T) * 0.4;
      await page.mouse.move(x, y); await page.waitForTimeout(80);
      const c = await layer(page), onRow = k => c.x.length && Math.abs(k.y - c.x[0].y) < 0.6, xc = c.chips.find(onRow), yc = c.chips.find(k => !onRow(k));     // the X chip is the one on the dates' row
      if (!c.last || c.lines.length !== 2 || c.lines.some(d => d !== '3 3')) { bad.push(`at ${f}: lines ${JSON.stringify(c.lines)}`); continue }
      if (!yc || !xc) { bad.push(`at ${f}: chips ${c.chips.length}`); continue }
      const edge = Math.max(...c.yl.map(t => t.r.right));
      if (Math.abs(yc.r.right - edge) > 1.5) bad.push(`at ${f}: Y chip text ends ${yc.r.right.toFixed(1)}, labels ${edge.toFixed(1)}`);
      if (Math.abs(yc.rect.top + yc.rect.height / 2 - y) > 1.5) bad.push(`at ${f}: Y chip centre off the pointer`);
      if (yc.rh !== 16 || xc.rh !== 16) bad.push(`at ${f}: chips ${yc.rh}/${xc.rh} px high`);
      if (Math.abs(xc.y - c.x[0].y) > 0.6) bad.push(`at ${f}: X chip off the dates' row`);
      const held = Math.abs(xc.r.left - p.L) < 1 || Math.abs(xc.r.right - p.R) < 1;
      if (!held && Math.abs(xc.rect.left + xc.rect.width / 2 - x) > 1.5) bad.push(`at ${f}: X chip centre off the pointer`);
      if (await page.evaluate(cv => { const t = document.querySelector(cv + ' .ctip'); if (!t || t.hidden) return false; const a = t.getBoundingClientRect();
        return [...document.querySelectorAll(cv + ' > svg > g.axh rect')].map(r => r.getBoundingClientRect()).some(r => a.left < r.right && r.left < a.right && a.top < r.bottom && r.top < a.bottom) }, CV)) bad.push(`at ${f}: the read-out covers a chip`);
      if (f === 0.5) { console.log(`  ${name}: X "${xc.t}" Y "${yc.t}"`); if (SHOTS) await page.locator('.brp').screenshot({ path: join(SHOTS, `w4-above-ema-${w}-${theme}.png`) }) }
    }
    const mid = c0.yl[Math.floor(c0.yl.length / 2)];
    await page.mouse.move((p.L + p.R) / 2, mid.r.top + mid.r.height / 2); await page.waitForTimeout(60);
    if (!(await layer(page)).yl.some(k => k.hidden)) bad.push('the y label under the chip stays');
    await page.mouse.move(2, 2); await page.waitForTimeout(80);
    const gone = await layer(page);
    if (gone.n || gone.yl.some(k => k.hidden)) bad.push('the layer stays after the pointer left');
    if (w === 1440) {
      const s0 = await page.evaluate(() => scrollY), x0 = marks(c0, 'x'), y0 = JSON.stringify(c0.yl.map(t => t.t));
      await page.mouse.move((p.L + p.R) * 0.5, (p.T + p.B) / 2);
      for (let k = 0; k < 4; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60) }
      await settle(page, CV);                       // C15: the zoom glides; read once it has stopped (data-glide)
      let c = await layer(page);
      if (marks(c, 'x') === x0) bad.push('the wheel did not zoom the dates');
      if (JSON.stringify(c.yl.map(t => t.t)) !== y0) bad.push('the wheel changed the value axis');
      if ((await page.evaluate(() => scrollY)) !== s0) bad.push('the page scrolled under the wheel');
      if (!c.rs) bad.push('no Reset zoom after zooming');
      if (SHOTS) await page.locator('.brp').screenshot({ path: join(SHOTS, `w4-above-ema-zoomed-${theme}.png`) });
      const xs = marks(c, 'x');
      await page.keyboard.down('Shift'); await page.mouse.wheel(0, -120); await page.keyboard.up('Shift'); await settle(page, CV);
      if (marks(await layer(page), 'x') === xs) bad.push('Shift + wheel did not move the dates');
      const xd = marks(await layer(page), 'x'), cx = (p.L + p.R) / 2, cy = (p.T + p.B) / 2;
      await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 120, cy, { steps: 8 }); await page.mouse.up(); await settle(page, CV);   // a throw glides on
      if (marks(await layer(page), 'x') === xd) bad.push('the drag did not pan');
      await page.locator(`${CV} > .zrs`).click(); await settle(page, CV);
      c = await layer(page);
      if (c.rs) bad.push('Reset zoom stays after a reset');
      if (marks(c, 'x') !== x0) bad.push('the dates after the reset differ');
      const hb = await page.locator('.brp').boundingBox();
      await page.mouse.move(hb.x + 8, hb.y + 8); const s1 = await page.evaluate(() => scrollY); await page.mouse.wheel(0, 200); await page.waitForTimeout(300);
      if ((await page.evaluate(() => scrollY)) === s1 && (await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 210))) bad.push('the wheel outside the chart did not scroll the page');
    }
    const sr = await page.locator('.secp .cv').boundingBox();
    if (sr) { await page.mouse.move(sr.x + sr.width * 0.5, sr.y + sr.height * 0.4); await page.waitForTimeout(80); const sl = await page.evaluate(() => { const g = document.querySelector('.secp .cv svg g.axh'), t = document.querySelector('.secp .cv .ctip');
        return { dash: g ? [...g.querySelectorAll('line')].map(l => l.getAttribute('stroke-dasharray')) : [], chips: g ? g.querySelectorAll('text').length : 0, tip: !!t && !t.hidden, zrs: !!document.querySelector('.secp .cv .zrs') } });
      if (sl.dash.length !== 2 || sl.dash.some(d => d !== '3 3') || sl.chips !== 2 || !sl.tip) bad.push(`Sector Performance hover is not C1: ${JSON.stringify(sl)}`);
      /* the user 2026-12-13 ("setor performance --> tambah smooth dan page interaction zoom"): the wheel zooms its dates in a
         glide and Reset zoom shows; Reset gives the whole period back */
      if (w === 1440) {
        const xs0 = await page.evaluate(() => [...document.querySelectorAll('.secp .cv svg text[data-ax="x"]')].map(t => t.textContent).join('|'));
        for (let k = 0; k < 3; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60) } await settle(page, '.secp .cv');
        const z1 = await page.evaluate(() => ({ x: [...document.querySelectorAll('.secp .cv svg text[data-ax="x"]')].map(t => t.textContent).join('|'), rs: !!document.querySelector('.secp .cv > .zrs:not([hidden])') }));
        if (z1.x === xs0 || !z1.rs) bad.push(`Sector Performance: the wheel did not zoom its dates with Reset zoom shown: ${JSON.stringify(z1)}`);
        if (z1.rs) { await page.locator('.secp .cv > .zrs').click(); await settle(page, '.secp .cv');
          if ((await page.evaluate(() => [...document.querySelectorAll('.secp .cv svg text[data-ax="x"]')].map(t => t.textContent).join('|'))) !== xs0) bad.push('Sector Performance: the dates after Reset zoom differ') }
      } }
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
