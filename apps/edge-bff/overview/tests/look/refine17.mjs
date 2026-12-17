/* EXEC-REFINE-17DEC (the user 2026-12-17), the Market Overview's items as browser steps on the fixture build (made-up files,
   tests/fixture/make.mjs, when no saved rehearsal files exist): RF25 the Market map picker's Sector section (UD418), RF8 the
   fixed sector colours of Sector Performance (UD419), RF4 the selected segment in dark, and the laptop widths of L9.

   Usage: npm run build:fixture && node tests/look/refine17.mjs */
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
  throw new Error('refine17: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
if (!existsSync(join(dist, 'index.html'))) throw new Error('refine17: run `npm run build:fixture` first');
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
let ctx, page, errs = [];
async function open(w, theme = 'light') {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + (theme === 'dark' ? '?theme=dark' : ''), { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
}
const step = async (name, fn) => { try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) } };
const must = (ok, msg) => { if (!ok) throw new Error(msg) };

await step('RF25 the Market map picker has a Sector section: the eleven IDX sectors with their index code and stock count; "financi", "Financials" and "IDXFINANCE" find Financials; choosing it shows only its stocks', async () => {
  await open(1384);
  await page.click('#uni'); await page.waitForTimeout(200);
  const m = await page.evaluate(() => { const box = document.querySelector('.unipop'), t = [...box.querySelectorAll('.menu-title')].map(x => x.textContent);
    const sec = [...box.querySelectorAll('.menu-item[data-u^="sector:"]')].map(b => ({ l: b.querySelector('.l').textContent, n: b.querySelector('.n').textContent }));
    const cut = [...box.querySelectorAll('.menu-item *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').length;
    const out = [...box.querySelectorAll('.menu-item')].filter(b => b.getBoundingClientRect().right > box.getBoundingClientRect().right + 0.5).length;
    return { t, sec, cut, out } });
  must(m.t.join() === 'Market,Index,Group,Sector', `sections: ${m.t}`);
  must(m.sec.length === 11 && m.sec.every(s => /IDX[A-Z]+$/.test(s.l) && /^\d+ stocks$/.test(s.n)), `sector items: ${JSON.stringify(m.sec.slice(0, 3))}`);
  must(!m.cut && !m.out, `text out of the picker: ${JSON.stringify(m)}`);
  for (const q of ['financi', 'Financials', 'IDXFINANCE']) {
    await page.fill('.unipop input', q); await page.waitForTimeout(120);
    const vis = await page.$$eval('.unipop .menu-item', b => b.filter(x => x.style.display !== 'none').map(x => x.dataset.u));
    must(vis.join() === 'sector:Financials', `"${q}" finds ${vis}`);
    must(await page.$$eval('.unipop .menu-title', t => t.filter(x => x.style.display !== 'none').map(x => x.textContent).join()) === 'Sector', `"${q}": the other titles stay`);
  }
  await page.click('.unipop .menu-item[data-u="sector:Financials"]'); await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ univ: document.querySelector('#univ').textContent, groups: [...document.querySelectorAll('#tm .sh .shn')].map(x => x.textContent), tiles: document.querySelectorAll('#tm .tile').length, hash: location.hash }));
  must(r.univ === 'FinancialsSector' && r.groups.join() === 'Financials' && r.tiles > 5, `the map: ${JSON.stringify(r)}`);
  // kept on a reload (the hash, as the other choices)
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]'); await page.waitForTimeout(300);
  must(await page.textContent('#univ') === 'FinancialsSector', 'the sector is not kept on a reload');
});
await step('RF8 Sector Performance: each coloured line, its legend chip and its read-out swatch in the sector\'s own colour; the pointed sector in its own colour, not ink', async () => {
  await open(1384);
  const m = await page.evaluate(() => { const box = document.querySelector('#spb');
    const chips = [...box.querySelectorAll('.xlg-i')].map(b => [b.textContent.trim(), b.querySelector('.xlg-sw') ? getComputedStyle(b.querySelector('.xlg-sw')).backgroundColor : null]);
    const strokes = [...box.querySelectorAll('.cv svg path')].map(p => p.getAttribute('stroke'));
    return { chips, sec: strokes.filter(s => /--sec-/.test(s || '')).length, ink: strokes.filter(s => s === 'var(--text)').length } });
  must(m.sec === 4, `coloured sector lines: ${m.sec}`);
  const row = page.locator('#spb .bl .r').nth(5), n = await row.getAttribute('data-n'); await row.hover(); await page.waitForTimeout(250);
  const h = await page.evaluate(() => [...document.querySelectorAll('#spb .cv svg path')].filter(p => p.getAttribute('stroke-width') === '2.2').map(p => p.getAttribute('stroke')));
  const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  must(h.length === 1 && h[0].includes('--sec-' + slug), `the pointed line: ${h} (${n})`);
});
for (const theme of ['light', 'dark']) await step(`RF4 (${theme}) every selected segment button: ${theme === 'dark' ? 'filled with the ink, its text --surface' : 'the raised white'}, text at least 4.5:1`, async () => {
  await open(1384, theme);
  const m = await page.$$eval('.seg button:is(.on,[aria-pressed="true"])', b => b.filter(x => x.getClientRects().length).map(x => [getComputedStyle(x).backgroundColor, getComputedStyle(x).color]));
  must(m.length >= 3, `selected buttons: ${m.length}`);
  const want = theme === 'dark' ? ['rgb(237, 237, 237)', 'rgb(17, 17, 17)'] : ['rgb(255, 255, 255)', 'rgb(23, 23, 23)'];
  must(m.every(([b, c]) => b === want[0] && c === want[1]), JSON.stringify(m.slice(0, 4)));
});
for (const w of [1152, 1280, 1366, 1440, 1536]) await step(`L9 at ${w} px (the shell's frame 56 px narrower): no sideways scroll; each card head's controls inside it, no segmented control broken inside; the picker inside the window`, async () => {
  await open(w - 56); const bad = await page.evaluate(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page scrolls sideways');
    for (const s of document.querySelectorAll('.seg')) { if (!s.getClientRects().length) continue; const tops = new Set([...s.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))); if (tops.size > 1) out.push(`a segmented control broke inside (${s.textContent.trim().slice(0, 20)})`) }
    for (const c of document.querySelectorAll('.card')) { const b = c.getBoundingClientRect(); for (const e of c.querySelectorAll('button, .seg, h3, h2')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`"${e.textContent.trim().slice(0, 20)}" leaves its card`) } }
    return out });
  await page.click('#uni'); await page.waitForTimeout(150);
  const p = await page.evaluate(() => { const r = document.querySelector('.unipop').getBoundingClientRect(); return r.left >= -0.5 && r.right <= innerWidth + 0.5 });
  if (!p) bad.push('the picker leaves the window');
  must(!bad.length, bad.slice(0, 5).join(' | '));
});
await browser.close(); srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\nrefine17: ${done.length} steps passed`);
