/* EXEC-BROKER-PNL P6, the look check of the Broker P&L page: the interactions of the prototype's audit
   (verification/broker_pnl/AUDIT.md section 2) the page keeps, the chart handoff's acceptance tests it applies (zoom and
   hover of the scatter and the inventory chart as the Sector page's W4, sector/tests/look/zoom_hover.mjs; the price charts'
   Track 2) and the fixes of the audit's defects D-01..D-18, as browser steps on the fixture build (small made-up files,
   tests/fixture), at 1440 and 1000 px (the desktop widths less the shell's 56 px rail) and 390 px, light and dark: no
   sideways page scroll, no console error. Since 2026-12-06: the Stocks table's price returns, Depth and Nearest cost
   (UD129, steps U), and Depth vs size's Top 30 / Top 100 / All with the selected stock outside the top N (UD130, SN).

   Usage: npm run build:fixture && node tests/look/check.mjs   (CHECK_ONLY=<regex> runs the matching steps; SHOTS=<dir>
   saves screenshots). Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR, else /opt/node-tools/node_modules) and
   Chromium (/opt/pw-browsers when present). */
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
  throw new Error('check: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#888"/></svg>';
const logoAsks = [];
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('check: run `npm run build:fixture` first');
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      // the Terminal's logo images: AAAA has one, the others are refused (the page falls back to its monogram)
      if (p.startsWith('/api/terminal/v1/logo/')) { const t = decodeURIComponent(p.slice(22)); logoAsks.push(t); return t === 'AAAA' ? send(200, 'image/svg+xml', LOGO_SVG) : send(404, 'text/plain', '') }
      if (p.startsWith('/broker_pnl-app/')) { let f = join(dist, p.slice(16) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}/broker_pnl-app/` }));
  });
}
const local = await serve(), BASE = local.base;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const OWN = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const browser = await playwright.chromium.launch(existsSync(OWN) && !process.env.PW_OWN_CHROME ? { executablePath: OWN } : {});
const fails = [], done = [];
let ctx, page, errs = [];
async function open(w = 1440, theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  // a refused logo image (404: the stock falls back to its monogram) is the page's case, not an error of it
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  const q = [theme === 'dark' ? 'theme=dark' : '', o.query || ''].filter(Boolean).join('&');
  await page.goto(BASE + (q ? '?' + q : '') + (o.hash || ''), { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready || document.querySelector('.es-card'), null, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await settle(o.wait ?? 500);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const settle = (ms = 250) => page.waitForTimeout(ms);
const sp = t => String(t || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const shot = async name => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }) };
const text = async sel => sp(await page.locator(sel).first().textContent());
const rows = () => page.evaluate(() => [...document.querySelectorAll('#mt tbody tr[data-t]')].map(r => r.dataset.t));
const sel = () => page.evaluate(() => document.querySelector('#mt tbody tr.on')?.dataset.t ?? null);
const calls = () => page.evaluate(() => ({ ...window.__calls }));
const seg = async (f, v) => { await page.click(`.tb .seg[data-f="${f}"] button[data-v="${v}"]`); await settle(350) };
const box = sel => page.locator(sel).first().boundingBox();
/** the page does not scroll sideways, and nothing of the chrome is past the window's edge */
const layout = () => page.evaluate(() => {
  const out = [], W = innerWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push(`the page is ${document.documentElement.scrollWidth - W} px wider than the window`);
  const pg = document.querySelector('.page'); if (pg && pg.scrollWidth > pg.clientWidth + 1) out.push(`.page scrolls sideways by ${pg.scrollWidth - pg.clientWidth} px`);
  for (const s of ['.head h1', '.pill', '.tb .g', '.card-h h3', '.crl', '#mt', '.tc .ft', '.lgd2']) for (const el of document.querySelectorAll(s)) {
    if (!el.getClientRects().length) continue; const r = el.getBoundingClientRect();
    if (r.width && (r.right > W + 1 || r.left < -1) && !el.closest('.tbl-wrap')) out.push(`"${el.textContent.trim().slice(0, 30)}" (${s}) is past the window's edge`);
  }
  for (const r of document.querySelectorAll('svg rect')) if (+(r.getAttribute('width') ?? 0) < 0 || +(r.getAttribute('height') ?? 0) < 0) out.push('an svg rect with a negative size (D-17)');
  return out;
});

/* ---------- L: every width and theme ---------- */
for (const w of [1440, 1000, 390]) for (const theme of ['light', 'dark']) await step(`L1 the page fits ${w} px (${theme}): no sideways scroll, no console error, no rail or theme button of its own`, async () => {
  await open(w, theme);
  const issues = await layout(); must(!issues.length, issues.slice(0, 6).join('; '));
  must(!(await page.locator('nav, .rail, #thm').count()), 'the page draws a rail or a theme button of its own (D-07, D-08)');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  must(theme === 'dark' ? bg === 'rgb(10, 10, 10)' : bg === 'rgb(250, 250, 250)', `the ${theme} background is ${bg}`);
  must((await rows()).length > 0, 'no stock row');
  await shot(`${w}-${theme}`);
  for (const y of [700, 1400, 2400]) { await page.evaluate(y => { document.querySelector('.page').scrollTop = y }, y); await settle(120); const more = await layout(); must(!more.length, more.slice(0, 6).join('; ')); await shot(`${w}-${theme}-${y}`) }
});

/* ---------- H, F: the header and the filter bar ---------- */
await step('H1 the data dates: prices and the broker date the figures end on (UD121)', async () => {
  await open();
  const pills = sp(await page.locator('.head .rt').textContent());
  must(/Prices to Fri 20 Nov/.test(pills) && /Broker data to Mon 9 Nov/.test(pills), pills);
  must(/Close 9 Nov/.test(await text('#mt thead')), 'the close column is not the broker date');
  must(!(await page.locator('.tb').getByText('Client').count()), 'the Client filter is still there (UD118)');
});
await step('F1 Period: 20D recomputes from its own file, the headers name it', async () => {
  await open();
  await seg('per', '20D');
  must(/Price 20D/.test(await text('#mt thead')), await text('#mt thead'));
  must(await page.locator('.seg[data-f="per"] button[data-v="20D"].on').count() === 1, '20D not on');
  must((await rows()).length > 0, 'no rows');
});
await step('F2 Show In profit: the gain view (D-05); no side panel (removed 2026-12-05), the table fills the row', async () => {
  await open();
  await seg('st', 'pf');
  must(/Gain vs size/.test(await text('#depth h3')), 'the scatter is not Gain vs size');
  must(await page.locator('#pv').count() === 0, 'the side panel is still drawn');
  const [row, card] = await page.evaluate(() => [document.querySelector('.dg1').getBoundingClientRect().width, document.querySelector('#stk').getBoundingClientRect().width]);
  must(Math.abs(row - card) <= 1, `the table card is ${card} px of a ${row} px row`);
});
await step('F3 Behaviour: the per-side file and the aggregate (debounced) bring Corr. back', async () => {
  await open();
  const c0 = await calls();
  await page.click('.tb .seg[data-f="beh"] button[data-v="dipadd"]'); await page.click('.tb .seg[data-f="beh"] button[data-v="dipsell"]'); await page.click('.tb .seg[data-f="beh"] button[data-v="dipadd"]');
  await settle(1200);
  const c1 = await calls();
  must(c1.sides > c0.sides, 'the sides file was not read');
  must(c1.aggregate - c0.aggregate === 1, `the aggregate was asked ${c1.aggregate - c0.aggregate} times for three quick changes (debounce)`);
  const corr = await page.evaluate(() => [...document.querySelectorAll('#mt tbody tr[data-t] td:nth-child(7)')].map(td => td.textContent));
  must(corr.some(x => x !== '—'), 'Corr. stayed unknown after the aggregate answered');
  must(!(await page.locator('.tb .nt').count()), 'the waiting note stayed');
});
await step('F4 Investor Foreign and Accumulation narrow the rows; Reset filters keeps the period', async () => {
  await open();
  const all = (await rows()).length;
  await seg('per', '6M'); await seg('typ', 'F'); await seg('acc', 'net');
  const n = (await rows()).length; must(n <= all, `${n} rows of ${all}`);
  await page.click('#rst'); await settle(300);
  must(await page.locator('.seg[data-f="per"] button[data-v="6M"].on').count() === 1, 'Reset filters changed the period');
  must(await page.locator('.seg[data-f="typ"] button[data-v="all"].on').count() === 1, 'Reset filters kept the investor');
});
await step('F4b the Accumulation buttons are the criteria edge-bff serves, numbers written in; a failed read leaves Any', async () => {
  const file = JSON.parse(readFileSync(join(app, '..', 'catalog', 'broker_pnl_criteria.json'), 'utf8'));
  await open(1440, 'light', { query: 'critlab=weak' });
  const btns = await page.$$eval('.seg[data-f="acc"] button', b => b.map(x => [x.dataset.v, x.textContent, x.title]));
  must(JSON.stringify(btns.map(b => b[0])) === JSON.stringify(['all', ...file.criteria.map(c => c.id)]), JSON.stringify(btns));
  must(btns[1][1] === 'Net buy ≥ 6%' && /at least 6% of the value/.test(btns[1][2]), JSON.stringify(btns[1]));
  must(/Beta only/.test(btns[2][2]) && !/Beta only/.test(btns[3][2]), 'the lab criterion does not say so: ' + JSON.stringify(btns));
  await seg('acc', 'steady'); must(await page.locator('.seg[data-f="acc"] button[data-v="steady"].on').count() === 1, 'steady not chosen');
  await open(1440, 'light', { query: 'crit=0' });
  const only = await page.$$eval('.seg[data-f="acc"] button', b => b.map(x => x.dataset.v));
  must(JSON.stringify(only) === '["all"]', JSON.stringify(only));
  must(await rows().then(r => r.length) > 0, 'no rows without the criteria');
});
await step('F5 Broker picker: search, pick, Apply names the broker; Escape closes and gives the focus back', async () => {
  await open();
  await page.click('.tb .pkb[data-pk="brk"]'); await settle(150);
  must(await page.locator('.pk').count() === 1, 'no picker');
  await page.keyboard.type('XA'); await settle(100);
  await page.locator('.pk .pk-l input[value="XA-D"]').check(); await settle(100);
  must(/Apply · 1/.test(await text('.pk .pk-ok')), await text('.pk .pk-ok'));
  await page.click('.pk .pk-ok'); await settle(1200);
  must(/XA-D/.test(await text('.tb .pkb[data-pk="brk"]')), await text('.tb .pkb[data-pk="brk"]'));
  await page.click('#stk .pkb[data-pk="tk"]'); await settle(150);
  await page.click('.pk .pk-sec button[data-s="Energy"]'); await settle(100);
  must((await page.locator('.pk .pk-l .pk-r').count()) === 2, 'the sector chip does not narrow the tickers');
  await page.keyboard.press('Escape'); await settle(100);
  must(!(await page.locator('.pk').count()), 'Escape left the picker open');
  must(await page.evaluate(() => document.activeElement?.dataset.pk === 'tk'), 'the focus did not return to the picker button');
});
await step('F6 Custom (the beta\'s lab): an empty date says so (D-13), Apply computes every stock for the dates', async () => {
  await open();
  await page.click('.seg[data-f="per"] button[data-v="CUS"]'); await settle(150);
  must(await page.locator('.cusp').count() === 1, 'no popover');
  const [a, b] = await page.locator('.cusp input').all();
  // the design system's popover (the user 2026-12-06: "ugly pop up window"): fields, the period's count and the bounds in grey,
  // no error before Apply, Alt B as keys
  must(await page.locator('.cusp-e').isHidden() && await page.locator('.cusp kbd').count() === 2 && await page.locator('.cusp .field .inp').count() === 2, 'the popover is not the design system\'s, or shows an error before Apply');
  must(/^\d+ sessions$/.test(await text('.cusp-len')), 'no session count: ' + await text('.cusp-len'));
  await a.fill(''); await page.click('.cusp [data-a="ok"]'); await settle(100);
  must(/Pick both dates/.test(await text('.cusp-e')), 'no message for an empty date');
  // UD127: the main page's Custom holds at most the 3M preset's sessions; a longer range is refused here, not asked
  must(/3 to \d+ sessions \(3 months\)/.test(await text('.cusp-cap')), 'the hint does not name the longest period: ' + await text('.cusp-cap'));
  await a.fill('2025-03-03'); await b.fill('2026-10-15'); await page.click('.cusp [data-a="ok"]'); await settle(200);
  must(/at most \d+ sessions \(3 months\)/.test(await text('.cusp-e')), 'no message for a range over 3 months: ' + await text('.cusp-e'));
  must((await calls()).custom === 0 && await page.locator('.cusp').count() === 1, 'a range over 3 months was asked or closed the popover');
  await a.fill('2026-09-01'); await b.fill('2026-10-15'); await page.click('.cusp [data-a="ok"]'); await settle(900);
  must((await calls()).custom === 1, 'the custom answer was not asked');
  must(/1 Sep – 15 Oct/.test(await text('#mt thead')), await text('#mt thead'));
  must((await rows()).length > 0, 'no rows for the custom period');
  // back to a preset: the popover opens on the dates shown, not the stale custom range (D-13)
  await seg('per', '20D');
  await page.click('.seg[data-f="per"] button[data-v="CUS"]'); await settle(150);
  const v = await page.locator('.cusp input').first().inputValue();
  must(v === '2026-10-13', `the popover opened on ${v}, not the 20D period's first day`);
  await page.keyboard.press('Escape'); await settle(100);
  must(!(await page.locator('.cusp').count()), 'Escape left the popover');
});
await step('F7 without broker_pnl_lab.custom (the live site): no Custom on the main page, Alt+B does nothing there', async () => {
  await open(1440, 'light', { query: 'lab=0' });
  must(!(await page.locator('.seg[data-f="per"] button[data-v="CUS"]').count()), 'the Custom button shows');
  const b = await box('#trap .tr-c'); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.keyboard.press('Alt+KeyB'); await settle(200);
  must(!(await page.locator('.rs-ov').count()), 'Alt+B started on the main page');
});

/* ---------- R, T: the ribbons and the table ---------- */
await step('R1 the ribbons hide and show the Charts and the Stocks', async () => {
  await open();
  await page.click('.crl[data-c="charts"]'); await settle(200);
  // a collapse is a class (the user 2026-12-06): the row's body stays, hidden, and is not drawn again
  must(!(await page.locator('#trap').isVisible()) && /3 cards hidden/.test(await text('.crl[data-c="charts"]')), 'charts not hidden');
  await page.click('.crl[data-c="stocks"]'); await settle(200);
  must(!(await page.locator('#mt').isVisible()), 'stocks not hidden');
  await page.click('.crl[data-c="charts"]'); await page.click('.crl[data-c="stocks"]'); await settle(300);
  must(await page.locator('#trap').isVisible() && await page.locator('#mt').isVisible(), 'not shown again');
});
await step('T1 the table sorts by a header, with the mouse and the keyboard (D-11)', async () => {
  await open();
  await page.click('#mt th[data-k="t"]'); await settle(200);
  const r1 = await rows(); must(JSON.stringify(r1) === JSON.stringify([...r1].sort()), 'not sorted by ticker');
  await page.focus('#mt th[data-k="t"]'); await page.keyboard.press('Enter'); await settle(200);
  const r2 = await rows(); must(JSON.stringify(r2) === JSON.stringify([...r1].reverse()), 'Enter did not reverse');
  must(await page.locator('#mt th[data-k="t"][aria-sort="descending"]').count() === 1, 'aria-sort not set');
});
await step('T2 rows: a click selects (the cards follow), arrows move, Enter opens the stock window (D-11)', async () => {
  await open();
  const r = await rows(), t = r[2];
  await page.click(`#mt tr[data-t="${t}"] td:nth-child(3)`); await settle(400);
  must(await sel() === t, `selected ${await sel()}`);
  must((await text('#trap h3')).startsWith(t), 'the cost card did not follow');
  await page.focus(`#mt tr[data-t="${t}"]`); await page.keyboard.press('ArrowDown'); await settle(300);
  must(await sel() === r[3], 'ArrowDown did not select the next row');
  must(await page.evaluate(t => document.activeElement?.dataset.t === t, r[3]), 'the focus did not follow');
  await page.keyboard.press('Enter'); await settle(700);
  must(await page.locator('.fw.fw-full').count() === 1, 'Enter did not open the stock window');
});
await step('T3 the chevron opens the stock window and selects its stock (D-15)', async () => {
  await open();
  const t = (await rows())[4];
  await page.click(`#mt tr[data-t="${t}"] .chvb`); await settle(700);
  must(await page.locator('.fw.fw-full').count() === 1, 'no stock window');
  must(await page.evaluate(() => document.querySelector('.fw .fw-tt')?.textContent), 'no title');
  must(await sel() === t, 'the chevron did not select its stock');
});
await step('T4 no stock matches: one empty state everywhere, its Reset filters resets the period too (D-12)', async () => {
  await open();
  await seg('per', '20D'); await seg('st', 'pf'); await seg('typ', 'F'); await seg('acc', 'net');
  await page.click('#stk .pkb[data-pk="tk"]'); await page.locator('.pk .pk-l input[value="HHHH"]').check(); await page.click('.pk .pk-ok'); await settle(400);
  if ((await rows()).length) { await seg('acc', 'steady'); await seg('beh', 'rallysell'); await settle(1200) }
  must((await rows()).length === 0, 'rows still match');
  must(/No stocks match these filters/.test(await text('#mt tbody')), 'no empty row');
  must(/loosen the filters/i.test(await text('#trap')) && /loosen the filters/i.test(await text('#invc')), 'the cards have no empty message (D-12)');
  await page.click('#rst2'); await settle(500);
  must(await page.locator('.seg[data-f="per"] button[data-v="3M"].on').count() === 1, 'the empty state\'s reset kept the period');
});

await step('T5 Open in Terminal goes through the shell with the stock (D-07); the page holds as many charts as it shows (D-16)', async () => {
  await open();
  const t = await sel();
  await page.click('#openT'); await settle(150);
  const nav = await page.evaluate(() => window.__nav ?? []);
  must(nav.length === 1 && nav[0].route === 'terminal' && nav[0].ticker === t, JSON.stringify(nav));
  for (const k of ['20D', '1M', '3M']) await seg('per', k);
  await page.click('#trap .fwx'); await settle(600); await page.keyboard.press('Escape'); await settle(300);
  const [held, shown] = await page.evaluate(() => [window.__charts(), document.querySelectorAll('.lw-c').length]);
  must(held === shown, `the page holds ${held} charts for ${shown} shown (D-16)`);
});

/* ---------- U: UD129, the Stocks table's new columns (the user 2026-12-06) ---------- */
/** a column's cell texts by its key (the heads in document order are the body's columns: the group's sub-heads last) */
const colVals = k => page.evaluate(k => { const ks = [...document.querySelectorAll('#mt thead th[data-k]')].map(t => t.dataset.k), i = ks.indexOf(k); return i < 0 ? null : [...document.querySelectorAll('#mt tbody tr[data-t]')].map(tr => tr.children[i].textContent.replace(/\s+/g, ' ').trim()) }, k);
const num = x => (x == null || x === '—' ? NaN : parseFloat(x.replace(/[−]/g, '-').replace(/[,+%]/g, '')));
await step('U1 Price 1W, 1M, 3M, YTD: one head names the newest price date, the horizons are the file\'s, tooltips name both dates (UD129)', async () => {
  await open();
  const grp = sp(await page.locator('#mt thead th.grp').textContent());
  must(grp === 'Price to 20 Nov', `the group head says "${grp}"`);
  const subs = await page.$$eval('#mt thead tr.r2 th[data-k]', t => t.map(x => x.dataset.k));
  must(JSON.stringify(subs) === JSON.stringify(['ret:1W', 'ret:1M', 'ret:3M', 'ret:YTD']), JSON.stringify(subs));
  const tip = await page.locator('#mt th[data-k="ret:1W"]').getAttribute('title');
  must(/Fri 20 Nov/.test(tip) && /5 sessions before/.test(tip) && /Mon 9 Nov/.test(tip), tip);
  must(/year before/.test(await page.locator('#mt th[data-k="ret:YTD"]').getAttribute('title')), 'the YTD tooltip does not say where it starts');
  must(/Mon 9 Nov/.test(await page.locator('#mt thead th.grp').getAttribute('title')), 'the group tooltip does not name the broker date');
  const w1 = await colVals('ret:1W');
  must(w1.length > 0 && w1.every(x => /^[−+]?\d+\.\d%$/.test(x)), 'a 1W cell is not a percentage: ' + w1.join(' '));
  // the price returns end on the newest price date, the close column on the broker date
  must(/Close 9 Nov/.test(await text('#mt thead')), 'the close column is not the broker date');
  await page.click('#mt th[data-k="ret:1W"]'); await settle(200);
  const s1 = (await colVals('ret:1W')).map(num);
  must(s1.every((v, i) => !i || s1[i - 1] >= v), 'Price 1W does not sort: ' + s1.join(' '));
});
await step('U2 Depth and Nearest cost: columns with tooltips; Nearest cost a price with its distance; sorts by key (UD129)', async () => {
  await open();
  must(/underwater broker-sides over their cost/.test(await page.locator('#mt th[data-k="depth"]').getAttribute('title')), 'no Depth tooltip');
  must(/lowest average cost among the underwater/.test(await page.locator('#mt th[data-k="nearest"]').getAttribute('title')), 'no Nearest cost tooltip');
  // the default sort is still Unrealized P&L (found by its key, not its place)
  must(await page.locator('#mt th[data-k="unr"].on').count() === 1, 'the default sort is not Unrealized P&L');
  const cell = page.locator('#mt tbody td.nrc').first();
  must(/^[\d,]+$/.test(sp(await cell.evaluate(td => td.firstChild.textContent))) && /^\+\d+\.\d%$/.test(sp(await cell.locator('.nd').textContent())), 'Nearest cost is not a price over its distance');
  must(/above the close of 9 Nov/.test(await cell.getAttribute('title')), 'the Nearest cost cell has no tooltip');
  await page.click('#mt th[data-k="nearest"]'); await settle(200);
  const nv = (await colVals('nearest')).map(x => num(x.split(/[+−]/)[0])), known = nv.filter(Number.isFinite);
  must(known.length > 1 && known.every((v, i) => !i || known[i - 1] >= v) && nv.slice(known.length).every(v => !Number.isFinite(v)), 'Nearest cost does not sort by price: ' + nv.join(' '));
  await page.click('#mt th[data-k="depth"]'); await settle(200);
  const dv = (await colVals('depth')).map(num), kd = dv.filter(Number.isFinite);
  must(kd.length > 1 && kd.every((v, i) => !i || kd[i - 1] <= v), 'Depth does not sort the deepest first: ' + dv.join(' '));
});
await step('U3 a new listing: no close at the start gives "—"; a publication without the returns file shows no price columns (UD129)', async () => {
  await open(1440, 'light', { query: 'many=12', wait: 900 });
  await seg('per', '1M');
  const ks = await page.$$eval('#mt thead th[data-k]', t => t.map(x => x.dataset.k)), row = await page.$$eval('#mt tbody tr[data-t="Z000"] td', t => t.map(x => x.textContent.trim()));
  must(row.length > 0, 'Z000 is not listed in 1M');
  const at = k => row[ks.indexOf(k)];
  must(/%$/.test(at('ret:1W')) && /%$/.test(at('ret:1M')) && at('ret:3M') === '—' && at('ret:YTD') === '—', `Z000: 1W ${at('ret:1W')}, 1M ${at('ret:1M')}, 3M ${at('ret:3M')}, YTD ${at('ret:YTD')}`);
  await open(1440, 'light', { query: 'noret=1' });
  must(!(await page.locator('#mt thead th.grp, #mt th[data-k^="ret:"]').count()), 'price columns without a returns file');
  must(/Prices to Fri 20 Nov/.test(sp(await page.locator('.head .rt').textContent())), 'the older meta\'s price date is not shown');
  must(await page.locator('#mt th[data-k="depth"]').count() === 1, 'Depth needs no returns file');
});
await step('U4 the returns file cannot be read: the table says so, Try again brings the columns (UD129)', async () => {
  await open(1440, 'light', { query: 'retfail=1' });
  must((await rows()).length > 0 && !(await page.locator('#mt thead th.grp').count()), 'the page did not show without the returns');
  must(/price returns could not be read/.test(await text('#stk .tbl-foot')), 'no note under the table');
  await page.evaluate(() => window.__healRet()); await page.click('#retryRet'); await settle(500);
  must(await page.locator('#mt thead th.grp').count() === 1 && !(await page.locator('#retryRet').count()), 'Try again did not bring the price columns');
  must(/Prices to Fri 20 Nov/.test(sp(await page.locator('.head .rt').textContent())), 'no price pill after Try again');
});
for (const w of [1440, 1000, 390]) await step(`U5 the table at ${w} px: ${w === 1440 ? 'every column in its box' : 'it scrolls inside its box, the ticker column stays'}; the page never scrolls sideways`, async () => {
  await open(w);
  const m = await page.evaluate(() => { const tw = document.querySelector('#stk .tbl-wrap'); return { box: tw.clientWidth, table: tw.scrollWidth, page: document.documentElement.scrollWidth, win: innerWidth } });
  must(m.page <= m.win + 1, `the page is ${m.page - m.win} px wider than the window`);
  if (w === 1440) { must(m.table <= m.box + 1, `the table is ${m.table - m.box} px wider than its box at 1440`); return }
  must(m.table > m.box, 'the table fits; nothing to check');
  await page.evaluate(() => { const tw = document.querySelector('#stk .tbl-wrap'); tw.scrollLeft = tw.scrollWidth }); await settle(150);
  const s = await page.evaluate(() => { const tw = document.querySelector('#stk .tbl-wrap'), td = document.querySelector('#mt tbody tr[data-t] td'), th = document.querySelector('#mt thead th[data-k="t"]');
    return { box: tw.getBoundingClientRect().left, td: td.getBoundingClientRect().left, th: th.getBoundingClientRect().left, sx: tw.classList.contains('sx'), sym: td.querySelector('.sym')?.getBoundingClientRect().width ?? 0 } });
  must(Math.abs(s.td - s.box) <= 1 && Math.abs(s.th - s.box) <= 1 && s.sx && s.sym > 20, `the ticker column moved with the scroll: ${JSON.stringify(s)}`);
  // a row click redraws the table: its sideways scroll stays
  const t = (await rows())[1]; await page.click(`#mt tr[data-t="${t}"] td:first-child`); await settle(300);
  must(await page.evaluate(() => document.querySelector('#stk .tbl-wrap').scrollLeft) > 0, 'a row click scrolled the table back to its left');
  await shot(`u5-${w}`);
});

/* ---------- SC: the scatter (handoff 1A + 1B) ---------- */
const plotOf = async sel => { const b = await box(sel), p = (await page.locator(sel).getAttribute('data-plot')).split(',').map(Number); return { b, L: p[0], R: p[1], T: p[2], B: p[3] } };
await step('SC1 the scatter: crosshair, chips, wheel zoom, pan, reset (SC-01..SC-08)', async () => {
  await open();
  const s = await plotOf('#sc'), mx = s.b.x + (s.L + s.R) / 2, my = s.b.y + (s.T + s.B) / 2;
  await page.mouse.move(mx, my); await settle(100);
  must(await page.locator('#sc .axh line[stroke-dasharray="3 3"]').count() === 2, 'no crosshair');
  must(await page.locator('#sc .axh .axb').count() === 2, 'no axis chips');
  const y0 = await page.evaluate(() => document.querySelector('.page').scrollTop);
  await page.mouse.wheel(0, -300); await settle(200);
  must(await page.evaluate(() => document.querySelector('.page').scrollTop) === y0, 'the page scrolled');
  must(await page.locator('#sc .zrs:not([hidden])').count() === 1, 'Reset zoom not shown');
  must(/stocks in view/.test(await text('#scn')), 'no in-view note');
  const s0 = await sel();
  await page.mouse.move(mx, my); await page.mouse.down(); await page.mouse.move(mx + 40, my + 20, { steps: 5 }); await page.mouse.up(); await settle(200);
  must(await sel() === s0, 'a pan selected a stock');
  await page.mouse.move(s.b.x + s.L - 20, my); await settle(50);
  must(await page.evaluate(() => document.querySelector('#sc').style.cursor) === 'ns-resize', 'no ns-resize on the y axis');
  await page.mouse.dblclick(s.b.x + s.L - 20, my); await settle(150);
  await page.click('#sc .zrs'); await settle(200);
  must(await page.locator('#sc .zrs[hidden]').count() === 1, 'Reset zoom still shown');
});
await step('SC2 a drag at full view selects nothing (D-04); a click on a dot selects its stock', async () => {
  await open();
  const s = await plotOf('#sc'), dots = await page.evaluate(() => [...document.querySelectorAll('#sc svg circle[r="3.6"]')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]));
  must(dots.length > 1, 'no dots');
  const before = await sel(), [dx, dy] = dots[0];
  await page.mouse.move(s.b.x + dx - 40, s.b.y + dy); await page.mouse.down(); await page.mouse.move(s.b.x + dx, s.b.y + dy, { steps: 6 }); await page.mouse.up(); await settle(300);
  must(await sel() === before, `a drag ending on a dot selected ${await sel()} (D-04)`);
  await page.mouse.click(s.b.x + dx, s.b.y + dy); await settle(400);
  must(await sel() !== before || (await rows()).length === 1, 'a dot click selected nothing');
});

/* ---------- SN: UD130, Depth vs size shows the largest stocks (the user 2026-12-06: "Top 30 / 100 / Semua") ---------- */
const dots = sel0 => page.evaluate(s => ({ full: [...document.querySelectorAll(`${s} circle[data-t]:not(.bgd):not(.selm)`)].map(c => c.dataset.t), faint: [...document.querySelectorAll(`${s} circle.bgd`)].map(c => c.dataset.t),
  labels: [...document.querySelectorAll(`${s} text.lbl`)].map(t => t.textContent), sel: document.querySelector(`${s} circle.selm`)?.dataset.t ?? null, pressed: [...document.querySelectorAll('[data-top] button[aria-pressed="true"]')].map(b => b.dataset.v) }), sel0);
await step('SN1 Top 30 by default: the 30 largest losses in full and labelled where they fit, the rest faint; the choice is kept for the next visit', async () => {
  await open(1440, 'light', { query: 'many=60', wait: 1200 });
  const d = await dots('#sc');
  must(JSON.stringify(d.pressed) === '["30"]', 'Top 30 is not the default: ' + d.pressed);
  must(d.full.length === 30 && d.faint.length > 0, `${d.full.length} full dots, ${d.faint.length} faint`);
  // the full ones are the largest by the chart's size (the underwater loss of each listed stock)
  const loss = await page.evaluate(() => [...document.querySelectorAll('#mt tbody tr[data-t]')].map(r => r.dataset.t));
  must(d.labels.length >= 8 && d.labels.every(t => d.full.includes(t)), 'a label on a faint dot, or too few labels: ' + d.labels.join(' '));
  must(/Top 30 of \d+ stocks/.test(await text('#scn')), 'the note does not say Top 30 of the stocks: ' + await text('#scn'));
  must(loss.length > 30, 'the fixture lists too few stocks');
  await page.click('#depth [data-top] button[data-v="100"]'); await settle(300);
  const e = await dots('#sc');
  must(e.faint.length === 0 && e.full.length === d.full.length + d.faint.length && JSON.stringify(e.pressed) === '["100"]', `Top 100: ${e.full.length} full, ${e.faint.length} faint`);
  await page.reload(); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 15000 }); await settle(900);
  must(JSON.stringify((await dots('#sc')).pressed) === '["100"]', 'the choice was not kept for the next visit');
  must(await page.evaluate(() => localStorage.getItem('edge.broker_pnl.scatter')) === '100', 'not in the registered key');
  await page.click('#depth [data-top] button[data-v="all"]'); await settle(300);
  must((await dots('#sc')).faint.length === 0, 'All left faint dots');
  await shot('sn1-all');
});
await step('SN2 the selected stock outside the top N is drawn, marked and labelled; a faint dot selects its stock; the window follows the choice', async () => {
  await open(1440, 'light', { query: 'many=60', wait: 1200 });
  const out = (await dots('#sc')).faint[0];
  await page.click(`#mt tr[data-t="${out}"] td:nth-child(3)`); await settle(500);
  const d = await dots('#sc');
  must(d.sel === out && d.full.length === 30 && d.labels.includes(out), `the selected ${out} is not drawn and labelled: ${JSON.stringify(d.labels.slice(0, 3))}`);
  must(await page.locator(`#sc circle[data-t="${out}"][r="5"]`).count() === 1, 'the selected stock is not marked');
  await shot('sn2-selected-outside');
  // a faint dot is a stock: a click selects it
  // (one with no full dot within the 14 px a click reaches: a full dot near it is picked first; the page back at its top,
  // the row click having scrolled the chart under the frozen filter bar)
  await page.evaluate(() => { document.querySelector('.page').scrollTop = 0 }); await settle(150);
  const s = await plotOf('#sc'), f = await page.evaluate(() => {
    const at = c => [+c.getAttribute('cx'), +c.getAttribute('cy')], full = [...document.querySelectorAll('#sc circle[data-t]:not(.bgd)')].map(at);
    const c = [...document.querySelectorAll('#sc circle.bgd')].find(x => { const [a, b] = at(x); return full.every(([p, q]) => (p - a) ** 2 + (q - b) ** 2 > 196) });
    return c ? [c.dataset.t, ...at(c)] : null;
  });
  if (f) { await page.mouse.click(s.b.x + f[1], s.b.y + f[2]); await settle(500); must(await sel() === f[0], `a click on the faint ${f[0]} selected ${await sel()}`) }
  await page.click('#depth .fwx'); await settle(800);
  must(JSON.stringify(await page.$$eval('.fw [data-top] button[aria-pressed="true"]', b => b.map(x => x.dataset.v))) === '["30"]', 'the window does not show the card\'s choice');
  const w = await dots('#scW');
  must(w.faint.length > 0 && w.full.length <= 31, `the window draws ${w.full.length} full and ${w.faint.length} faint`);
  await page.click('.fw [data-top] button[data-v="100"]'); await settle(600);
  must((await dots('#scW')).faint.length === 0 && (await dots('#sc')).faint.length === 0, 'the window\'s choice did not reach the card');
  await page.keyboard.press('Escape'); await settle(200);
});

/* ---------- LU: the light updates (the user 2026-12-06: "wrong in terms of interaction, bahkan yang tidak memerlukan
   perhitungan"): a view-state change keeps the nodes it does not show; a property set on a node survives only if the node
   is not drawn again ---------- */
const tagNodes = sels => page.evaluate(ss => ss.map(s => { const e = document.querySelector(s); if (e) e.__kept = 1; return !!e }), sels);
const kept = sels => page.evaluate(ss => ss.map(s => document.querySelector(s)?.__kept === 1), sels);
const mustKeep = async (sels, what) => { const k = await kept(sels); const lost = sels.filter((s, i) => !k[i]); must(!lost.length, `${what} drew again: ${lost.join(', ')}`) };
await step('LU1 a row pick and a dot click move the selection only: the table and the scatter are not drawn again, the marker and the cards follow', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const keep = ['#sc > svg', '#mt', '#mt tbody', '#depth .card-h'];
  must((await tagNodes(keep)).every(Boolean), 'a node to watch is missing');
  const r = await rows(), t = r[5];
  await page.click(`#mt tr[data-t="${t}"] td:nth-child(3)`); await settle(400);
  await mustKeep(keep, 'a row pick');
  must(await sel() === t && await page.locator('#mt tbody tr.on').count() === 1, 'the row is not the one marked');
  must(await page.evaluate(() => document.querySelector('#sc circle.selm')?.dataset.t) === t, 'the scatter marker did not move to the row\'s stock');
  must((await text('#trap h3')).startsWith(t), 'the cost card did not follow');
  // a dot of the scatter: the same light update
  await page.evaluate(() => { document.querySelector('.page').scrollTop = 0 }); await settle(100);
  const s = await plotOf('#sc'), d = await page.evaluate(t0 => { const c = [...document.querySelectorAll('#sc circle[r="3.6"]')].find(x => x.dataset.t !== t0); return c ? [c.dataset.t, +c.getAttribute('cx'), +c.getAttribute('cy')] : null }, t);
  await page.mouse.click(s.b.x + d[1], s.b.y + d[2]); await settle(400);
  await mustKeep(keep, 'a dot click');
  must(await sel() === d[0] && await page.evaluate(() => document.querySelector('#sc circle.selm')?.dataset.t) === d[0], `the dot click selected ${await sel()}, not ${d[0]}`);
});
await step('LU2 the rails: a collapse and an expand draw nothing again (the charts, the scatter and the table are the same nodes)', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const keep = ['#sc > svg', '#mt', '#trap .lw-c', '#invc .icv svg'];
  must((await tagNodes(keep)).every(Boolean), 'a node to watch is missing');
  for (const c of ['charts', 'stocks']) {
    await page.click(`.crl[data-c="${c}"]`); await settle(150);
    must(await page.locator(`.crl[data-c="${c}"][aria-expanded="false"]`).count() === 1, `${c} did not collapse`);
    await page.click(`.crl[data-c="${c}"]`); await settle(200);
    must(await page.locator(`.crl[data-c="${c}"][aria-expanded="true"]`).count() === 1, `${c} did not expand`);
  }
  await mustKeep(keep, 'a collapse');
  // the charts drawn while their row was shut: a selection while shut draws them once the row opens
  await page.click('.crl[data-c="charts"]'); await settle(150);
  const t = (await rows())[7]; await page.click(`#mt tr[data-t="${t}"] td:nth-child(3)`); await settle(300);
  await page.click('.crl[data-c="charts"]'); await settle(500);
  must((await text('#trap h3')).startsWith(t), 'the cards opened on the stock selected before the selection');
});
await step('LU3 a group opened or closed in a window\'s broker-sides table: its rows only (the chart and the table stay)', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  await page.click('#trap .fwx'); await settle(800);
  const keep = ['.fw .lw-c', '.fw table[data-tb="trap"]', '#sc > svg', '#mt'];
  must((await tagNodes(keep)).every(Boolean), 'a node to watch is missing');
  const g = await page.evaluate(() => document.querySelector('.fw table[data-tb="trap"] tr.fw-gr')?.dataset.gid);
  const shown = () => page.evaluate(id => [...document.querySelectorAll(`.fw table[data-tb="trap"] tbody tr[data-id][data-gid="${id}"]`)].filter(r => !r.hidden).length, g);
  const n0 = await shown();
  await page.click(`.fw table[data-tb="trap"] tr.fw-gr[data-gid="${g}"] .tw`); await settle(200);
  const n1 = await shown();
  await page.click(`.fw table[data-tb="trap"] tr.fw-gr[data-gid="${g}"] .tw`); await settle(200);
  must(n0 > 0 && n1 === 0 && await shown() === n0, `the group's rows: ${n0}, then ${n1}, then ${await shown()}`);
  await mustKeep(keep, 'a group toggle');
});
await step('LU4 Top N draws the scatter alone; a sort draws the table alone', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const keep = ['#mt', '#trap .lw-c', '#invc .icv svg'];
  must((await tagNodes(keep)).every(Boolean), 'a node to watch is missing');
  await page.click('#depth [data-top] button[data-v="100"]'); await settle(300);
  await mustKeep(keep, 'Top 100');
  const keep2 = ['#sc > svg', '#trap .lw-c', '#invc .icv svg', '#stk .tbl-wrap'];
  await tagNodes(keep2);
  await page.click('#mt th[data-k="t"]'); await settle(300);
  await mustKeep(keep2, 'a sort');
  must(await page.locator('#mt th[data-k="t"][aria-sort="ascending"]').count() === 1, 'the sort did not apply');
});

/* ---------- Z: the box zoom (the user 2026-12-06: "ctrl + klik kiri hold akan buat kotak semi transparan"; B: the chart
   and the window's list, never the page's Stocks table) ---------- */
const boxDrag = async (sel0, a, b, name) => {
  const s = await plotOf(sel0), x0 = s.b.x + s.L + (s.R - s.L) * a[0], y0 = s.b.y + s.T + (s.B - s.T) * a[1], x1 = s.b.x + s.L + (s.R - s.L) * b[0], y1 = s.b.y + s.T + (s.B - s.T) * b[1];
  await page.mouse.move(x0, y0); await page.keyboard.down('Control'); await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 4 }); await settle(80);
  const mid = await page.locator(`${sel0} .zbox`).boundingBox();
  if (name) await shot(name);
  await page.mouse.up(); await page.keyboard.up('Control'); await settle(300);
  return mid;
};
await step('Z1 Ctrl + drag on the scatter draws a box and zooms to it; the selection and the Stocks table stay; Reset returns', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const before = await sel(), n = (await rows()).length;
  const mid = await boxDrag('#sc', [0.3, 0.1], [0.95, 0.6], 'z1-box-card');
  must(mid && mid.width > 50 && mid.height > 40, 'no box while dragging: ' + JSON.stringify(mid));
  must(!(await page.locator('#sc .zbox').count()), 'the box stayed after the release');
  must(await page.locator('#sc .zrs:not([hidden])').count() === 1 && /stocks in view/.test(await text('#scn')), 'the chart did not zoom');
  must(await sel() === before && (await rows()).length === n, 'the box changed the selection or the Stocks table');
  // a Ctrl-click without a drag is no box
  await page.click('#sc .zrs'); await settle(200);
  must(await page.locator('#sc .zrs[hidden]').count() === 1, 'Reset zoom kept the view');
});
await step('Z2 the depth window fills the page; a box there zooms the chart and its list follows, the page\'s Stocks table does not', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const n = (await rows()).length;
  await page.click('#depth .fwx'); await settle(900);
  const geo = await page.evaluate(() => { const c = document.querySelector('#scW').getBoundingClientRect(), l = document.querySelector('.fw .fw-r').getBoundingClientRect(); return { full: document.querySelector('.fw').classList.contains('fw-full'), w: c.width, h: c.height, W: innerWidth, H: innerHeight, list: l.width } });
  must(geo.full && geo.w >= geo.W * 0.45 && geo.h >= geo.H - 260 && geo.list > 300, `the scatter does not fill the window: ${JSON.stringify(geo)}`);
  await shot('z2-window');
  const listed = () => page.$$eval('.fw table[data-tb="depth"] tbody tr[data-id]', r => r.filter(x => getComputedStyle(x).display !== 'none').length);
  const all = await listed();
  await boxDrag('#scW', [0.55, 0.05], [1, 0.5], 'z2-box-window');
  const inView = await listed(), note = await text('#scWn'), sub = await text('.fw .fw-dt span');
  must(inView > 0 && inView < all && new RegExp(`^${inView} of ${all} stocks in view`).test(note) && new RegExp(`^${inView} of ${all} stocks in the chart's view`).test(sub), `the list did not follow: ${inView} of ${all}; "${note}"; "${sub}"`);
  await page.keyboard.press('Escape'); await settle(200);
  must((await rows()).length === n, 'the page\'s Stocks table changed with the box');
  await page.click('#depth .fwx'); await settle(900);
  await page.click('#scW .zrs'); await settle(300);
  must(await listed() === all, 'Reset zoom did not list every stock again');
});

/* ---------- LG: the issuer logos (the user 2026-12-06: "tambahkan company logo") ---------- */
await step('LG1 logos beside the ticker: the table, the cost card, the depth window\'s list, the stock window; a monogram where the image fails; no outside host', async () => {
  logoAsks.length = 0; const hosts = new Set();
  await open(1440, 'light', { wait: 900 });
  page.on('request', q => { const u = new URL(q.url()); if (u.hostname !== 'localhost') hosts.add(u.hostname) });
  await settle(400);
  must(await page.locator('#mt tr[data-t="AAAA"] td.sk img.slg').count() === 1, 'AAAA shows no logo in the table');
  must(await page.locator('#mt tr[data-t="BBBB"] td.sk span.slg').count() === 1 && !(await page.locator('#mt tr[data-t="BBBB"] img.slg').count()), 'BBBB has no monogram after its image failed');
  must(logoAsks.includes('AAAA'), 'no logo asked: ' + logoAsks.join(' '));
  await page.click('#mt tr[data-t="AAAA"] td:nth-child(3)'); await settle(500);
  must(await page.locator('#trap h3 img.slg').count() === 1, 'the cost card shows no logo');
  await shot('lg1-table');
  await page.click('#depth .fwx'); await settle(800);
  must(await page.locator('.fw table[data-tb="depth"] tr[data-id="AAAA"] img.slg').count() === 1, 'the depth list shows no logo');
  await page.keyboard.press('Escape'); await settle(200);
  await page.click('#mt tr[data-t="AAAA"] .chvb'); await settle(800);
  must(await page.locator('.fw .fw-tt img.slg').count() === 1, 'the stock window\'s head shows no logo');
  must(!hosts.size, 'outside hosts asked: ' + [...hosts]);
});

/* ---------- K: the ticker search (the user 2026-12-06: the Terminal's search box on this page) ---------- */
const palette = () => page.locator('.sp-back');
await step('K1 a letter typed anywhere opens the search seeded with it; Escape closes it and gives the focus back', async () => {
  await open(1440);
  await page.focus('#mt th[data-k="t"]');
  await page.keyboard.press('b'); await settle(150);
  must(await palette().count() === 1 && await page.locator('.sp-in').inputValue() === 'b', 'typing did not open the search with the letter');
  must(await page.evaluate(() => document.activeElement?.classList.contains('sp-in')), 'the search field has no focus');
  must(await page.locator('.sp-dlg[role="dialog"][aria-modal="true"] .sp-in[role="combobox"]').count() === 1 && await page.locator('.sp-list[role="listbox"] [role="option"]').count() > 0, 'not a dialog with a combobox and a listbox');
  must(/^Results$/.test(await text('.sp-lab')) && (await text('.sp-row .sp-t')).startsWith('B'), 'the ranking does not start with a ticker of the letter: ' + await text('.sp-row .sp-t'));
  must(/Navigate · Enter Select · Esc Close/.test(await text('.sp-foot')) && /Search by ticker, company or sector/.test(await text('.sp-foot')), 'no footer hints');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await settle(50);
  must(await page.evaluate(() => !!document.activeElement?.closest('.sp-dlg')), 'Tab left the search');
  await page.keyboard.press('Escape'); await settle(150);
  must(!(await palette().count()), 'Escape left it open');
  must(await page.evaluate(() => document.activeElement?.dataset.k === 't'), 'the focus did not return to where it was');
});
await step('K2 Ctrl K and ⌘ K open it empty, listing every stock', async () => {
  await open(1440);
  await page.keyboard.press('Control+KeyK'); await settle(150);
  must(await palette().count() === 1 && await page.locator('.sp-in').inputValue() === '' && /^All stocks$/.test(await text('.sp-lab')), 'Ctrl K did not open an empty search');
  must(await page.locator('.sp-row').count() === 12, 'the empty search does not list every stock');
  await shot('k2-search-1440');
  await page.keyboard.press('Escape'); await settle(100);
  await page.keyboard.press('Meta+KeyK'); await settle(150);
  must(await palette().count() === 1, '⌘ K did not open it');
});
await step('K3 typing in a field never opens it (the Custom dates, the ticker picker, the window\'s search), nor Alt+B or another modifier', async () => {
  await open(1440);
  await page.click('.seg[data-f="per"] button[data-v="CUS"]'); await settle(150);
  await page.locator('.cusp input').first().focus(); await page.keyboard.press('1'); await settle(100);
  must(!(await palette().count()), 'a Custom date opened it');
  await page.keyboard.press('Escape'); await settle(100);
  await page.click('#stk .pkb[data-pk="tk"]'); await settle(150);
  await page.keyboard.type('aa'); await settle(100);
  must(!(await palette().count()) && await page.locator('.pk .pk-q input').inputValue() === 'aa', 'the ticker picker\'s search opened it');
  await page.keyboard.press('Escape'); await settle(100);
  await page.click('#depth .fwx'); await settle(700);
  await page.fill('.fw .fw-q input', ''); await page.focus('.fw .fw-q input'); await page.keyboard.type('a'); await settle(100);
  must(!(await palette().count()), 'the window\'s search opened it');
  await page.focus('.fw table[data-tb="depth"] th[data-k="t"]'); await page.keyboard.press('a'); await settle(100);
  must(!(await palette().count()), 'a key in an open window opened it');
  await page.keyboard.press('Escape'); await settle(200);
  await page.focus('#mt th[data-k="t"]');
  for (const k of ['Alt+KeyB', 'Control+KeyA', 'Shift+Space', 'F2']) { await page.keyboard.press(k); await settle(60) }
  await page.keyboard.press('Escape'); await settle(60);
  must(!(await palette().count()), 'Alt+B or another modifier opened it');
});
await step('K4 arrows and Enter select a stock of the table: its row in view with the focus, the cards and the scatter marker follow', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  await tagNodes(['#sc > svg', '#mt']);
  await page.focus('#mt th[data-k="t"]');
  // a stock of the scatter's faint dots (outside the top 30): the search brings its marker
  const T = await page.evaluate(() => [...document.querySelectorAll('#sc circle.bgd')].map(c => c.dataset.t).sort().pop());
  await page.keyboard.press(T[0].toLowerCase()); await page.keyboard.type(T.slice(1).toLowerCase()); await settle(150);
  const first = await text('.sp-row.on .sp-t');
  await page.keyboard.press('ArrowDown'); await settle(80); await page.keyboard.press('ArrowUp'); await settle(80);
  must(await text('.sp-row.on .sp-t') === first && first.startsWith(T), 'the arrows did not move the highlight back: ' + first);
  must(await page.evaluate(() => document.querySelector('.sp-in').getAttribute('aria-activedescendant') === document.querySelector('.sp-row.on')?.id), 'the combobox does not point at the highlight');
  await page.keyboard.press('Enter'); await settle(500);
  must(!(await palette().count()), 'Enter left the search open');
  must(await sel() === T && await page.evaluate(() => document.activeElement?.dataset.t) === T, `the table selected ${await sel()} with the focus on ${await page.evaluate(() => document.activeElement?.dataset.t)}`);
  must(await page.evaluate(t => { const r = document.querySelector(`#mt tr[data-t="${t}"]`).getBoundingClientRect(), w = document.querySelector('#stk .tbl-wrap').getBoundingClientRect(); return r.top >= w.top && r.bottom <= w.bottom + 1 }, T), 'the row is not in view');
  must(await page.evaluate(() => document.querySelector('#sc circle.selm')?.dataset.t) === T && (await text('#trap h3')).startsWith(T), 'the scatter marker or the cards did not follow');
  await mustKeep(['#sc > svg', '#mt'], 'a pick from the search');
  // the mouse: a row clicked
  await page.keyboard.press('Control+KeyK'); await settle(150);
  await page.fill('.sp-in', 'cccc'); await settle(100);
  await page.click('.sp-row >> nth=0'); await settle(400);
  must(await sel() === 'CCCC', 'a click on a result did not select it');
});
await step('K5 a stock the filters leave out of the table: Enter opens its stock window; Group by sector is kept for the next search', async () => {
  await open(1440);
  await page.click('#stk .pkb[data-pk="tk"]'); await page.locator('.pk .pk-l input[value="HHHH"]').check(); await page.click('.pk .pk-ok'); await settle(400);
  must(JSON.stringify(await rows()) === '["HHHH"]', 'the ticker filter did not leave HHHH alone');
  await page.focus('#mt th[data-k="t"]'); await page.keyboard.press('a'); await page.keyboard.type('aaa'); await settle(150);
  must(/Not in the table/.test(await text('.sp-row.on')), 'the result does not say it is not in the table');
  await page.keyboard.press('Enter'); await settle(900);
  must(await page.locator('.fw.fw-full').count() === 1 && (await text('.fw .fw-tt')).startsWith('AAAA'), 'Enter did not open AAAA\'s window');
  await page.keyboard.press('Escape'); await settle(200);
  await page.keyboard.press('Control+KeyK'); await settle(150);
  await page.click('.sp-tog'); await settle(150);
  must(await page.locator('.sp-grp').count() > 1 && await page.locator('.sp-tog[aria-pressed="true"]').count() === 1, 'Group by sector did not group');
  must(await page.evaluate(() => localStorage.getItem('edge.broker_pnl.search_group')) === '1', 'not kept in its registered key');
  await page.keyboard.press('Escape'); await settle(100);
  await page.keyboard.press('Control+KeyK'); await settle(150);
  must(await page.locator('.sp-tog[aria-pressed="true"]').count() === 1, 'the grouping was not kept');
});
for (const w of [390]) await step(`K6 the search at ${w} px: inside the window, no sideways scroll`, async () => {
  await open(w);
  await page.keyboard.press('Control+KeyK'); await page.keyboard.type('b'); await settle(200);
  const r = await page.evaluate(() => { const d = document.querySelector('.sp-dlg').getBoundingClientRect(); return { l: d.left, r: d.right, W: innerWidth, sw: document.documentElement.scrollWidth } });
  must(r.l >= 0 && r.r <= r.W + 1 && r.sw <= r.W + 1, JSON.stringify(r));
  await shot(`k6-search-${w}`);
});

/* ---------- SH: screenshots of the user's items (fixture data) ---------- */
for (const w of [1440, 390]) await step(`SH the Custom popover, the table with logos and the depth window at ${w} px`, async () => {
  await open(w, 'light', { query: 'many=40', wait: 1200 });
  await page.click('.seg[data-f="per"] button[data-v="CUS"]'); await settle(200);
  await shot(`sh-custom-${w}`);
  const [a] = await page.locator('.cusp input').all(); await a.fill('2025-03-03'); await page.click('.cusp [data-a="ok"]'); await settle(200);
  must(await page.locator('.cusp .ferr:not([hidden])').count() === 1, 'no inline error for a period too long');
  await shot(`sh-custom-error-${w}`);
  await page.keyboard.press('Escape'); await settle(100);
  await page.evaluate(() => { const v = document.querySelector('.page'), s = document.querySelector('#stk'); v.scrollTop += s.getBoundingClientRect().top - v.getBoundingClientRect().top - 8 }); await settle(300);
  await shot(`sh-table-${w}`);
  await page.evaluate(() => { document.querySelector('.page').scrollTop = 0 }); await settle(100);
  await page.click('#depth .fwx'); await settle(900);
  await shot(`sh-window-${w}`);
});

/* ---------- TZ: the inventory chart (handoff 1A + 1C) ---------- */
await step('TZ1 the inventory chart: three chips, the wheel zooms the dates, a layer click selects, the legend hides', async () => {
  await open();
  const s = await plotOf('#invc .icv'), mx = s.b.x + (s.L + s.R) / 2, my = s.b.y + s.B - 6;
  await page.mouse.move(mx, my); await settle(100);
  must(await page.locator('#invc .icv .axh .axb').count() === 3, `chips: ${await page.locator('#invc .icv .axh .axb').count()}`);
  must(await page.locator('#invc .icv .tip').evaluate(t => t.style.display) === 'block', 'no tooltip');
  await page.mouse.wheel(0, -300); await settle(200);
  must(await page.locator('#invc .icv .zrs:not([hidden])').count() === 1, 'Reset zoom not shown after the wheel');
  await page.click('#invc .icv .zrs'); await settle(200);
  await page.mouse.click(mx, my); await settle(400);
  must(await page.locator('#invc .ilr.on').count() === 1, 'a layer click selected no broker');
  await page.click('#invc .lgt[data-lk="CLOSE"]'); await settle(300);
  must(await page.locator('#invc .lgt[data-lk="CLOSE"][aria-pressed="false"]').count() === 1 && !(await page.locator('#invc .icv text[data-ax="yr"]').count()), 'hiding Close kept its axis');
});

/* ---------- LW: the cost card's price chart (Track 2) ---------- */
await step('LW1 the cost card: a row hover tags its line, a click pins it, Shift + wheel pans, Reset returns', async () => {
  await open();
  await page.hover('#trap .lr >> nth=0'); await settle(250);
  must(await page.locator('#trap .lw-bk:not([hidden])').count() === 1, 'no tag on hover (LW-05)');
  const k = await page.locator('#trap .lr').first().getAttribute('data-k');
  await page.click('#trap .lr >> nth=0'); await settle(250);
  must(await page.locator(`#trap .lr.pin[data-k="${k}"]`).count() === 1, 'the click did not pin');
  const b = await box('#trap .tr-c'); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 3);
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, 200); await page.keyboard.up('Shift'); await settle(400);
  must(await page.locator('#trap .lw-rs:not([hidden])').count() === 1, 'Shift + wheel did not move the view (LW-02)');
  await page.click('#trap .lw-rs'); await settle(300);
  must(await page.locator('#trap .lw-rs[hidden]').count() === 1, 'Reset kept the view (LW-03)');
  await page.click(`#trap .lr[data-k="${k}"]`); await settle(200);
  must(!(await page.locator('#trap .lr.pin').count()), 'a second click did not unpin');
});

/* ---------- W: the windows ---------- */
await step('W1 the cost window: opens centred, its table pins, Escape closes and gives the focus back (D-10)', async () => {
  await open();
  await page.click('#trap .fwx'); await settle(700);
  must(await page.locator('.fw:not(.fw-full)').count() === 1, 'no window');
  for (let k = 0; k < 40; k++) await page.keyboard.press('Tab');
  must(await page.evaluate(() => !!document.activeElement?.closest('.fw')), 'Tab left the window (the dialog keeps the keyboard inside)');
  const sub = await text('.fw .fw-dt span'), listed = await page.locator('.fw table[data-tb="trap"] tbody tr[data-id]:not([hidden])').count();
  must(new RegExp(`^${listed} holding`).test(sub), `the subtitle says "${sub}" for ${listed} rows (D-10)`);
  await page.click('.fw table[data-tb="trap"] tbody tr[data-id] >> nth=0'); await settle(250);
  must(await page.locator('.fw table[data-tb="trap"] tbody tr.on').count() === 1, 'the row did not pin');
  await page.keyboard.press('Escape'); await settle(300);
  must(!(await page.locator('.fw').count()), 'Escape left the window');
  must(await page.evaluate(() => document.activeElement?.classList.contains('fwx')), 'the focus did not return to the expand button');
});
await step('W2 the inventory window applies the card\'s hidden layers and its legend toggles them (D-15)', async () => {
  await open();
  await page.click('#invc .lgt[data-lk="CLOSE"]'); await settle(300);
  await page.click('#invc .fwx'); await settle(700);
  must(await page.locator('.fw .lgt[data-lk="CLOSE"][aria-pressed="false"]').count() === 1, 'the window shows the hidden Close');
  await page.click('.fw .lgt[data-lk="CLOSE"]'); await settle(400);
  must(await page.locator('.fw .lgt[data-lk="CLOSE"][aria-pressed="true"]').count() === 1, 'the window legend does not toggle');
  await page.hover('.fw table[data-tb="inv"] tbody tr >> nth=3'); await settle(200);
  must(await page.locator('.fw .icv .mk[visibility="visible"]').count() === 1, 'a row hover did not mark its session');
});
await step('W3 the depth window: search, a row selects the stock, the window stays', async () => {
  await open();
  await page.click('#depth .fwx'); await settle(700);
  await page.fill('.fw .fw-q input', 'zzzz'); await settle(150);
  must(/No stock matches/.test(await text('.fw .fw-qn')), 'no no-match row');
  await page.fill('.fw .fw-q input', ''); await settle(150);
  const t = await page.locator('.fw table[data-tb="depth"] tbody tr[data-id] >> nth=1').getAttribute('data-id');
  await page.click(`.fw table[data-tb="depth"] tbody tr[data-id="${t}"]`); await settle(500);
  must(await sel() === t && await page.locator('.fw').count() === 1, 'the row did not select its stock');
});
await step('W4 the stock window: #/stock/<ticker> in any case (D-09), the address while open, its own period, bars and the day detail', async () => {
  await open(1440, 'light', { hash: '#/stock/cccc', wait: 1200 });
  must(await page.locator('.fw.fw-full').count() === 1, 'the address did not open the window');
  must((await text('.fw .fw-tt')).startsWith('CCCC'), await text('.fw .fw-tt'));
  must(await page.evaluate(() => location.hash) === '#/stock/CCCC', 'the address is not kept while open');
  // the lots pane: a bar click opens the day detail beside its bar (D-02); a quick Ctrl-click adds a second day (D-03)
  const c = await box('.fw .fw-c1 .lw-c'), y = c.y + c.height - 50, x1 = c.x + c.width - 90, x2 = c.x + c.width - 140;
  await page.mouse.click(x1, y); await settle(300);
  must(await page.locator('.fw .bdet:not([hidden])').count() === 1, 'no day detail');
  const d = await box('.fw .bdet'); must(d.x + d.width < x1 + 4 || d.x > x1 - 4, `the day detail covers its bar (${d.x}-${d.x + d.width} vs ${x1}) (D-02)`);
  await page.keyboard.down('Control'); await page.mouse.click(x2, y); await page.waitForTimeout(150); await page.mouse.click(x2 - 25, y); await page.keyboard.up('Control'); await settle(300);
  must(/3 days/.test(await text('.fw .bdet .bd-h b')), `quick Ctrl-clicks: ${await text('.fw .bdet .bd-h b')} (D-03)`);
  await page.click('.fw .bd-x'); await settle(200);
  must(await page.locator('.fw .bdet[hidden]').count() === 1, '× did not close the day detail');
  // the window's period: 6M from its own segments
  await page.click('.fw .wper button[data-v="6M"]'); await settle(500);
  must(/126 sessions/.test(await text('.fw .fw-pv')), await text('.fw .fw-pv'));
  // the matrix: a row click pins as a Broker P&L row does (D-15)
  await page.click('.fw table[data-tb="stockM"] tbody tr[data-id] td:first-child >> nth=0'); await settle(300);
  must(await page.locator('.fw table[data-tb="stockL"] tbody tr.on').count() >= 1, 'a matrix row click did not pin');
  await page.keyboard.press('Escape'); await settle(300);
  must(!(await page.locator('.fw').count()) && !/stock/.test(await page.evaluate(() => location.hash)), 'the address stayed after closing');
});
await step('W5 Alt+B in the stock window reads the date under the pointer (D-01) and sets the period', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1200 });
  const c = await box('.fw .fw-c1 .lw-c'), x = c.x + c.width * 0.55, y = c.y + c.height * 0.3;
  await page.mouse.move(x, y); await settle(200);
  const crossDate = sp(await page.locator('.fw .lw-lg b').first().textContent());
  await page.keyboard.press('Alt+KeyB'); await settle(200);
  must(await page.locator('.rs-ov').count() === 1, 'Alt+B did not start');
  await page.mouse.move(x + 1, y); await page.mouse.move(x, y); await settle(150);
  const tag = sp(await page.locator('.rs-t span').textContent());
  must(tag.startsWith(crossDate), `Alt+B reads "${tag}", the crosshair "${crossDate}" (D-01)`);
  await page.mouse.down(); await page.mouse.move(x + 120, y, { steps: 6 }); await page.mouse.up(); await settle(700);
  must(!(await page.locator('.rs-ov').count()), 'the picker stayed');
  must(await page.locator('.fw .wper button[data-v="CUS"].on').count() === 1, 'the window is not on its Custom period');
  must(new RegExp('^' + crossDate).test(await text('.fw .fw-pv')), `the period starts ${await text('.fw .fw-pv')}, not on ${crossDate}`);
  await page.keyboard.press('Alt+KeyB'); await settle(150); await page.keyboard.press('Escape'); await settle(150);
  must(!(await page.locator('.rs-ov').count()) && await page.locator('.fw').count() === 1, 'Escape closed the window behind the picker');
});
await step('W6 the live site: the stock window says it shows one year', async () => {
  await open(1440, 'light', { query: 'site=live&lab=0', hash: '#/stock/BBBB', wait: 1200 });
  must(/one year/.test(await text('.fw .fw-tbn')), await text('.fw .fw-tbn'));
  must(/window's own/.test(await text('.fw .fw-tbn')), 'the window does not say its period is its own');
  await page.click('.fw .wper button[data-v="CUS"]'); await settle(200);
  const min = await page.locator('.cusp input').first().getAttribute('min');
  must(min >= '2025-11-09', `the live custom range starts at ${min}`);
});

/* ---------- G: groups ---------- */
await step('G1 groups: Ctrl-click two brokers, Group, rename; a right-click on another broker keeps the selection (D-14)', async () => {
  await open();
  const k = await page.locator('#trap .lr').evaluateAll(r => r.map(x => x.dataset.k));
  await page.click(`#trap .lr[data-k="${k[0]}"]`, { modifiers: ['Control'] }); await page.click(`#trap .lr[data-k="${k[1]}"]`, { modifiers: ['Control'] }); await settle(150);
  must(/2 brokers selected/.test(await text('#bgbar')), 'no group bar');
  await page.click(`#trap .lr[data-k="${k[2]}"]`, { button: 'right' }); await settle(150);
  must(/2 brokers selected/.test(await text('#bgbar')), 'the right-click changed the selection (D-14)');
  must(/Group 3 brokers/.test(await text('.bgm')), await text('.bgm'));
  await page.keyboard.press('Escape'); await settle(100);
  await page.click('#bgbar [data-a="group"]'); await settle(300);
  must(await page.locator('.bgm input').inputValue() === 'Group 1', 'the rename box does not hold the group\'s name');
  await page.keyboard.type('Banks'); await page.keyboard.press('Enter'); await settle(400);
  must(await page.locator('#trap .lgh').count() === 1 && /Banks/.test(await text('#trap .lgh')), 'no group row named as typed');
});

/* ---------- E: states ---------- */
await step('E1 a read that fails: one card with Try again, which reads again', async () => {
  await open(1440, 'light', { query: 'fail=1' });
  must(/could not be loaded/.test(await text('.es-card')), await text('.es-card'));
  await page.evaluate(() => window.__heal()); await page.click('.es-retry'); await settle(800);
  must((await rows()).length > 0, 'Try again did not load');
});
await step('E2 a stock that cannot be read: its cards say so with Try again (D-12)', async () => {
  await open(1440, 'light', { query: 'stockfail=1' });
  must(/could not be read/.test(await text('#trap')) && await page.locator('#trap [data-retry-stock]').count() === 1, await text('#trap'));
});

await ctx?.close(); await browser.close(); local.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log(`\n${fails.length} failed:\n` + fails.join('\n')); process.exit(1) }
console.log(`\nall ${done.length} steps passed`);
