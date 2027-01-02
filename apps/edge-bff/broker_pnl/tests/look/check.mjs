/* EXEC-BROKER-PNL P6, the look check of the Broker P&L page: the interactions of the prototype's audit
   (verification/broker_pnl/AUDIT.md section 2) the page keeps, the chart handoff's acceptance tests it applies (zoom and
   hover of the scatter and the inventory chart as the Sector page's W4, sector/tests/look/zoom_hover.mjs; the price charts'
   Track 2) and the fixes of the audit's defects D-01..D-18, as browser steps on the fixture build (small made-up files,
   tests/fixture), at 1440 and 1000 px (the desktop widths less the shell's 56 px rail) and 390 px, light and dark: no
   sideways page scroll, no console error. Since 2026-12-06: the Stocks table's price returns, Depth and Nearest cost
   (UD129, steps U), and Depth vs size's Top 30 / Top 100 / All with the selected stock outside the top N (UD130, SN).
   Since the user's beta report of 2026-12-06: the light updates keep the nodes they do not show (LU), the box zoom (Z),
   the logos (LG), the ticker search (K), the lots pane of a group that nets out (NL), Top N of the stocks in view when
   zoomed (ZT), the Stocks table at the beta's 849 stocks with timing guards for a sort, a row pick, a rail, Top N and the
   Show and Behaviour filters (V), and the ticker filter's search box and floating picker (TQ). Since the third report of
   2026-12-06: the stock window's lots pane following the rows clicked, its strip's page filters and stock search, and
   type-to-search over a window (SW), the floating pickers placed by their control at every scroll position (PP), the
   Universe filter of sector, industry and index (UF), and a stock's cards drawn soon after its answer (ST).
   UD142 (2026-12-06): the inventory's ten layers, its legend's place and the Corr. column (IV), a filter strip in every
   window, the cost window's broker search and group pills, the depth window's ticker mark (WF), a window's working set
   of brokers (WS); the floating pickers centred at every open (PP, TQ2).
   EXEC-UI-CONSISTENCY (the user 2026-12-12): the shared sort (multiple, ranked marks, Clear sort), the shared expand window,
   the shared legend above the inventory chart, the search boxes' focus (UC).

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
const LAUNCH = existsSync(OWN) && !process.env.PW_OWN_CHROME ? { executablePath: OWN } : {};
const browser = await playwright.chromium.launch(LAUNCH);
/* UD441: headless Chromium hides scrollbars (Playwright's --hide-scrollbars); a desktop browser draws the page's 4 px ones
   (edge-canonical.css), which take height from a box that scrolls sideways. `open(.., { bars: true })` shows them */
let barsB = null;
const withBars = async () => (barsB ??= await playwright.chromium.launch({ ...LAUNCH, ignoreDefaultArgs: ['--hide-scrollbars'] }));
const fails = [], done = [];
let ctx, page, errs = [];
async function open(w = 1440, theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await (o.bars ? await withBars() : browser).newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: o.h ?? (w >= 1000 ? 900 : 844) }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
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
/* C15: a zoom, a reset and a throw glide; after the wait, also until no chart says it still glides (data-glide) and no axis
   still fades its numbers (data-fade, EXEC-SMOOTH-SCATTER) */
const settle = async (ms = 250) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[data-glide],[data-fade]'), null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(150) };   // a card drawn again at its new height after the last frame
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
  for (const s of ['.head h1', '.pill', '.tb .g', '.card-h h3', '.crl', '#mt', '.tc .ft', '.xlg']) for (const el of document.querySelectorAll(s)) {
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
  must(theme === 'dark' ? bg === 'rgb(20, 20, 20)' : bg === 'rgb(250, 250, 250)', `the ${theme} background is ${bg}`);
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
  await seg('typ', 'D');   // UD152: at the whole group the criteria are greyed with the note (F4c); a side shows their own words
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
await step('F4c UD152: at the whole group (Investor All, every broker) the criteria over the group\'s net are greyed with the note; a side picked brings them back, the choice kept', async () => {
  // the user 2026-12-07: "tombol Accumulation dinonaktifkan dengan catatan 'pilih tipe investor atau broker dulu'"
  // (check C1207-G01, H10); which criteria is the file's (reads_group_net)
  const file = JSON.parse(readFileSync(join(app, '..', 'catalog', 'broker_pnl_criteria.json'), 'utf8'));
  const marked = new Set(file.figures.filter(f => f.reads_group_net).map(f => f.id)), off = file.criteria.filter(c => c.when.some(w => marked.has(w.figure))).map(c => c.id);
  await open(1440, 'light');
  const state = () => page.$$eval('.tb .seg[data-f="acc"] button', b => b.map(x => [x.dataset.v, x.disabled, x.getAttribute('aria-checked')]));
  const at0 = await state(), note = await page.locator('.tb .acc-note').count() ? await text('.tb .acc-note') : '';
  must(off.length && at0.filter(b => b[1]).map(b => b[0]).join() === off.join() && /Pick an Investor type or a broker first/.test(note), JSON.stringify({ at0, note }));
  await shot('f4c-acc-greyed');
  await seg('typ', 'D'); await seg('acc', 'net');
  must((await state()).every(b => !b[1]) && !(await page.locator('.tb .acc-note').count()), 'a side picked left the criteria greyed');
  const nD = (await rows()).length;
  await seg('typ', 'all');
  const back = await state();
  must(back.find(b => b[0] === 'all')[2] === 'true' && back.find(b => b[0] === 'net')[1] === true, 'at the whole group Any is not pressed or Net buy is not greyed: ' + JSON.stringify(back));
  must((await rows()).length >= nD, 'the greyed criterion still narrows the rows');
  await seg('typ', 'F');
  must((await state()).find(b => b[0] === 'net')[2] === 'true', 'the kept choice did not apply again with a side picked');
});
await step('F5 Broker: Chosen opens the shared picker (UD162): search, a Domestic switch, Apply names the broker; Escape closes and gives the focus back', async () => {
  await open();
  must(/Investor type/.test(await text('.tb')) && await page.locator('.tb .seg[data-f="brk"] button').count() === 2, 'no Investor type label, or Broker is not All | Chosen');
  await page.click('.tb .seg[data-f="brk"] button[data-v="sel"]'); await settle(150);
  must(await page.locator('.bpk').count() === 1, 'no picker');
  await page.keyboard.type('XA'); await settle(100);
  await page.click('.bpk .bpk-sd[data-code="XA"][data-s="D"]'); await settle(100);
  must(/XA· Domestic|XA ?· Domestic/.test(await text('.bpk .bpk-chips')), await text('.bpk .bpk-sel'));
  await page.click('.bpk [data-apply]'); await settle(1200);
  must(/Chosen · XA · Domestic/.test(await text('.tb .seg[data-f="brk"] button[data-v="sel"]')), await text('.tb .seg[data-f="brk"]'));
  must(await page.locator('.tb .seg[data-f="typ"] button[data-v="D"][disabled]').count() === 1, 'Investor type is not greyed while Broker is Chosen');
  await page.click('#stk .tkq-i'); await settle(150);
  await page.click('.pk .pk-sec button[data-s="Energy"]'); await settle(100);
  must((await page.locator('.pk .pk-l .pk-r').count()) === 2, 'the sector chip does not narrow the tickers');
  await page.keyboard.press('Escape'); await settle(100);
  must(!(await page.locator('.pk').count()), 'Escape left the picker open');
  must(await page.evaluate(() => document.activeElement?.classList.contains('tkq-i')), 'the focus did not return to the ticker box');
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

/* EXEC-REFINE-17DEC RF3 (UD400 "1B"): a period picked with Alt+B leaves a chart of the whole history where the reader had it
   (W5, the stock window). UD423 "B" (the user 2026-12-17): the page's Close and avg cost card draws only its period's candles,
   so after an Alt+B pick it frames the new period (its default view: the period's first and last candle in view, nothing
   before the first, Reset zoom hidden), whatever view it had; a period button still opens its own period's view. */
const viewOf = sel => page.evaluate(s => document.querySelector(s)?._view?.() ?? null, sel);
const frameOf = sel => page.evaluate(s => document.querySelector(s)?._frame?.() ?? null, sel);
const sameView = (a, b) => !!a && !!b && a.a === b.a && a.b === b.b && Math.abs(a.fa - b.fa) < 0.2 && Math.abs(a.fb - b.fb) < 0.2;
/** the card frames its period: the first candle (0) and the last (n - 1) in view, at most the half-bar margin before the first */
const framed = f => !!f && f.from <= 0 && f.from >= -1 && f.to >= f.n - 1;
const altB = async (b, dx) => {
  const x = b.x + b.width * 0.5, y = b.y + b.height * 0.4;
  await page.mouse.move(x, y); await settle(150); await page.keyboard.press('Alt+KeyB'); await settle(200);
  must(await page.locator('.rs-ov').count() === 1, 'Alt+B did not start on the page');
  await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 6 }); await page.mouse.up(); await settle(900);
};
await step('F8 Alt+B on the page\'s Close and avg cost card frames the new period (UD423 B), from its default view and from a view the reader moved; a period button frames its period', async () => {
  await open();
  const b = await box('#trap .tr-c .lw-c');
  if (SHOTS) await page.locator('#trap').screenshot({ path: join(SHOTS, 'ud423_page_before.png') });
  await altB(b, 200);
  must(await page.locator('.seg[data-f="per"] button[data-v="CUS"].on').count() === 1, 'the page is not on its Custom period');
  const f1 = await frameOf('#trap .tr-c');
  must(framed(f1), `the card does not frame the new period: ${JSON.stringify(f1)}`);
  if (SHOTS) { await page.mouse.move(2, 2); await page.locator('#trap').screenshot({ path: join(SHOTS, 'ud423_page_after.png') }) }
  must(await page.locator('#trap .lw-rs[hidden]').count() === 1, 'Reset zoom is shown after the Alt+B pick (the card should be on its default view)');
  // the reader zooms the card in (wheel over the chart, then rests), so its view is no longer the default; a second pick still frames
  const b2 = await box('#trap .tr-c .lw-c'); await page.mouse.move(b2.x + b2.width * 0.7, b2.y + b2.height * 0.4);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -240); await settle(120) }
  await settle(600);
  const z = await frameOf('#trap .tr-c');
  must(!framed(z) && await page.locator('#trap .lw-rs:not([hidden])').count() === 1, `the wheel did not zoom the card in: ${JSON.stringify(z)}`);
  // a second pick, inside the zoomed view, makes a shorter period (a pick of the same period redraws nothing)
  const per = async () => sp(await page.locator('.seg[data-f="per"] button[data-v="CUS"]').getAttribute('title') || ''), per1 = await per();
  await altB(await box('#trap .tr-c .lw-c'), -70);
  const f2 = await frameOf('#trap .tr-c'), per2 = await per();
  must(per2 !== per1, `the second pick did not change the period: ${per2}`);
  must(framed(f2) && f2.n !== f1.n && await page.locator('#trap .lw-rs[hidden]').count() === 1, `after a zoom, the Alt+B pick kept the view: ${JSON.stringify(f2)} (zoomed ${JSON.stringify(z)})`);
  await seg('per', '20D'); await settle(600);
  must(await page.locator('#trap .lw-rs[hidden]').count() === 1, 'a period button left a kept view (Reset zoom shown)');
  must(framed(await frameOf('#trap .tr-c')), 'a period button did not frame its period');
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
  must(await page.evaluate(() => document.querySelector('.fw .xw-t')?.textContent), 'no title');
  must(await sel() === t, 'the chevron did not select its stock');
});
await step('T4 no stock matches: one empty state everywhere, its Reset filters resets the period too (D-12)', async () => {
  await open();
  await seg('per', '20D'); await seg('st', 'pf'); await seg('typ', 'F'); await seg('acc', 'net');
  await page.click('#stk .tkq-i'); await page.locator('.pk .pk-l input[value="HHHH"]').check(); await page.click('.pk .pk-ok'); await settle(400);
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
  // T9 (EXEC-UI-CONSISTENCY 1A): multiple mode: Nearest cost taken out again (a second click turns it round, a third takes it
  // out); a first click on Depth sorts the highest first (the shallowest), the second turns it round (the deepest first)
  await page.click('#mt th[data-k="nearest"]'); await settle(150); await page.click('#mt th[data-k="nearest"]'); await settle(150);
  await page.click('#mt th[data-k="depth"]'); await settle(200); await page.click('#mt th[data-k="depth"]'); await settle(200);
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
/* C6a on the card (the user 2027-01-02, UD1047: "selected state untuk 1 bisa kasih remark spt SS, berlaku live dan beta"): while the pointer is away the chosen stock stands on both axes, a dashed line from each to its dot and none past it; a row of the
   table moves it, a zoom keeps it at the dot */
for (const [w, theme] of [[1440, 'light'], [1000, 'dark'], [390, 'light']]) await step(`SC9 the card marks the chosen stock on both axes while the pointer is away (${w} ${theme})`, async () => {
  await open(w, theme); await page.evaluate(() => document.querySelector('#sc').scrollIntoView({ block: 'center' })); await page.mouse.move(5, 5); await settle(200);
  const mark = () => page.evaluate(() => { const on = e => e.getClientRects().length > 0, b = document.querySelector('#sc').dataset.plot.split(',').map(Number); return { b, ls: [...document.querySelectorAll('#sc .axh line')].filter(on).map(l => ['x1', 'y1', 'x2', 'y2'].map(k => +l.getAttribute(k))), chips: [...document.querySelectorAll('#sc .axh text')].filter(on).map(t => t.textContent) } });
  const ok = (m, w) => { must(m.ls.length === 2 && m.chips.length === 2, `${w}: ${JSON.stringify(m)}`); const v = m.ls.find(l => Math.abs(l[0] - l[2]) < 0.1), h = m.ls.find(l => Math.abs(l[1] - l[3]) < 0.1); must(v && h && Math.abs(Math.max(h[0], h[2]) - v[0]) < 0.6 && Math.abs(Math.min(v[1], v[3]) - h[1]) < 0.6, `${w}: the lines do not meet at the dot: ${JSON.stringify(m)}`) };
  const m0 = await mark(); ok(m0, 'at the start');
  // the value's chip stands beside the axis title, not on it (an 11 px title set on its side, its middle at x 11)
  const left = await page.evaluate(() => Math.min(...[...document.querySelectorAll('#sc .axh .axb')].map(e => e.getBoundingClientRect().left)) - document.querySelector('#sc > svg').getBoundingClientRect().left); must(left >= 18, 'the chip covers the axis title, it starts at ' + left);
  const other = await page.evaluate(() => [...document.querySelectorAll('#view tbody tr[data-t]')].filter(r => !r.classList.contains('on') && r.getClientRects().length)[1].dataset.t);
  await page.click(`#view tbody tr[data-t="${other}"] td:nth-child(3)`); await page.mouse.move(5, 5); await settle(300);
  const m1 = await mark(); ok(m1, 'another stock'); must(m1.chips.join() !== m0.chips.join(), 'the mark stays at the stock before: ' + m1.chips);
  await page.evaluate(() => document.querySelector('#sc').scrollIntoView({ block: 'center' })); await settle(200); const s = await plotOf('#sc'); await page.mouse.move(s.b.x + m1.ls[0][0], s.b.y + Math.min(...m1.ls.map(l => l[1]))); await page.mouse.wheel(0, -200); await settle(300); await page.mouse.move(5, 5); await settle(200);
  must(await page.locator('#sc .zrs:not([hidden])').count() === 1, 'the wheel did not zoom'); const m2 = await mark(); ok(m2, 'zoomed'); must(m2.chips.join() === m1.chips.join(), 'zoomed, the figures differ: ' + m2.chips); await shot(`sc9-${w}-${theme}`);
});
/* UD188 (CHART_INTERACTIONS.md C4, the user 2026-12-10: "kalau seandainya kita klik di y-axis kemudian kita klik hold kiri,
   kita naik turunin ... Kemana fitur ini?"): from the default view a drag down the y axis widens it past the data (Reset
   shows), a drag up narrows it, a double-click gives the default back (Reset hides) */
const widenY = async sel => {
  const p = await plotOf(sel), ax = p.b.x + p.L - 14, ay = p.b.y + (p.T + p.B) / 2;
  // a scatter on a canvas (EXEC-SMOOTH-SCATTER) gives its y labels in host.__drawn (fully shown, top to bottom); a date chart in its svg
  const ys = () => page.evaluate(sel => { const h = document.querySelector(sel); if (h.__drawn) return JSON.stringify(h.__drawn.ticks.y.filter(k => k[2] > 0.98).map(k => [k[1], Math.round(k[3])]).sort((a, b) => a[1] - b[1]));
    const sv = h.querySelector(':scope > svg'), o = sv.getBoundingClientRect(); return JSON.stringify([...sv.querySelectorAll('text[data-ax="yl"]')].map(t => [t.textContent, Math.round(t.getBoundingClientRect().top - o.top)])) }, sel);
  const rs = () => page.evaluate(sel => { const b = document.querySelector(sel + ' > .zrs'); return !!b && !b.hidden }, sel);
  const d = await ys(), r0 = await rs();
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax, ay + 70, { steps: 8 }); await page.mouse.up(); await settle(300);
  const w = await ys(), rw = await rs();
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax, ay - 160, { steps: 8 }); await page.mouse.up(); await settle(300);
  const n = await ys();
  await page.mouse.dblclick(ax, ay); await settle(300);
  return { first: !r0, widened: w !== d && rw, narrowed: n !== w, back: (await ys()) === d && !(await rs()) };
};
await step('ZA1 UD188: the depth scatter and the inventory chart widen their y axis from the default view, narrow it, and a double-click gives it back', async () => {
  await open();
  for (const sel of ['#sc', '#invc .icv']) {
    await page.locator(sel).scrollIntoViewIfNeeded(); await settle(200);
    const r = await widenY(sel);
    must(r.first && r.widened && r.narrowed && r.back, `${sel}: ${JSON.stringify(r)}`);
  }
});
await step('SC2 a drag at full view selects nothing (D-04); a click on a dot selects its stock', async () => {
  await open();
  const s = await plotOf('#sc'), dots = await page.evaluate(() => document.querySelector('#sc').__drawn.dots.filter(d => d.tag === 'dt').map(d => [d.x, d.y]));
  must(dots.length > 1, 'no dots');
  const before = await sel(), [dx, dy] = dots[0];
  await page.mouse.move(s.b.x + dx - 40, s.b.y + dy); await page.mouse.down(); await page.mouse.move(s.b.x + dx, s.b.y + dy, { steps: 6 }); await page.mouse.up(); await settle(300);
  must(await sel() === before, `a drag ending on a dot selected ${await sel()} (D-04)`);
  await page.mouse.click(s.b.x + dx, s.b.y + dy); await settle(400);
  must(await sel() !== before || (await rows()).length === 1, 'a dot click selected nothing');
});

/* ---------- SN: UD130, Depth vs size shows the largest stocks (the user 2026-12-06: "Top 30 / 100 / Semua") ---------- */
/* EXEC-SMOOTH-SCATTER: the scatter is a canvas; what it drew is read from host.__drawn (shared/smooth-scatter.ts), its marks
   named as the svg's classes were (dt, bgd, selm, lbl, lbl faint, lbl sell) */
const dots = sel0 => page.evaluate(s => { const d = document.querySelector(s).__drawn; return { full: d.dots.filter(x => x.tag === 'dt').map(x => x.n), faint: d.dots.filter(x => x.tag === 'bgd').map(x => x.n),
  labels: d.texts.filter(x => /^lbl/.test(x.tag || '')).map(x => x.t), sel: d.dots.find(x => x.tag === 'selm')?.n ?? null, pressed: [...document.querySelectorAll('[data-top] button[aria-pressed="true"]')].map(b => b.dataset.v) } }, sel0);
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
  must(await page.evaluate(out => document.querySelector('#sc').__drawn.dots.filter(d => d.n === out && d.tag === 'selm').length, out) === 1, 'the selected stock is not marked');
  await shot('sn2-selected-outside');
  // a faint dot is a stock: a click selects it
  // (one with no full dot within the 14 px a click reaches: a full dot near it is picked first; the page back at its top,
  // the row click having scrolled the chart under the frozen filter bar)
  // (EXEC-REFINE-17DEC RF21: from 1381 px the cost card may span its row, the scatter below it; the scatter is brought to
  // the middle of the screen rather than the page to its top)
  await page.evaluate(() => { document.querySelector('.page').scrollTop = 0; document.querySelector('#sc').scrollIntoView({ block: 'center' }) }); await settle(150);
  const s = await plotOf('#sc'), f = await page.evaluate(() => {
    const D = document.querySelector('#sc').__drawn, at = c => [c.x, c.y], full = D.dots.filter(d => d.tag !== 'bgd').map(at);
    const c = D.dots.filter(d => d.tag === 'bgd').find(x => { const [a, b] = at(x); return full.every(([p, q]) => (p - a) ** 2 + (q - b) ** 2 > 196) });
    return c ? [c.n, ...at(c)] : null;
  });
  if (f) { await page.mouse.click(s.b.x + f[1], s.b.y + f[2]); await settle(500); must(await sel() === f[0], `a click on the faint ${f[0]} selected ${await sel()}`) }
  await page.click('#depth .fwx'); await settle(800);
  must(JSON.stringify(await page.$$eval('.fw [data-top] button[aria-pressed="true"]', b => b.map(x => x.dataset.v))) === '["30"]', 'the window does not show the card\'s choice');
  const w = await dots('#scW');
  must(w.faint.length > 0 && w.full.length <= 31, `the window draws ${w.full.length} full and ${w.faint.length} faint`);
  await page.click('.fw [data-top] button[data-v="100"]'); await settle(600);
  must((await dots('#scW')).faint.length === 0, 'the window did not take Top 100');
  // UD154 (the user 2026-12-07: "'milik jendela sendiri' berlaku juga untuk pilihan tampilan ini"; check C1207-H06): the
  // window's Top N goes with it; the card is back at its own, the next visit too
  await page.keyboard.press('Escape'); await settle(400);
  must((await dots('#sc')).faint.length > 0 && JSON.stringify(await page.$$eval('#depth [data-top] button[aria-pressed="true"]', b => b.map(x => x.dataset.v))) === '["30"]',
    'the window\'s Top 100 stayed on the card after it closed');
  must(await page.evaluate(() => localStorage.getItem('edge.broker_pnl.scatter')) !== '100', 'the window\'s Top 100 was kept for the next visit');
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
  must(await page.evaluate(() => document.querySelector('#sc').__drawn.dots.find(d => d.tag === 'selm')?.n) === t, 'the scatter marker did not move to the row\'s stock');
  must((await text('#trap h3')).startsWith(t), 'the cost card did not follow');
  // a dot of the scatter: the same light update
  await page.evaluate(() => { document.querySelector('.page').scrollTop = 0 }); await settle(100);
  const s = await plotOf('#sc'), d = await page.evaluate(t0 => { const c = document.querySelector('#sc').__drawn.dots.find(x => x.tag === 'dt' && x.n !== t0); return c ? [c.n, c.x, c.y] : null }, t);
  await page.mouse.click(s.b.x + d[1], s.b.y + d[2]); await settle(400);
  await mustKeep(keep, 'a dot click');
  must(await sel() === d[0] && await page.evaluate(() => document.querySelector('#sc').__drawn.dots.find(d => d.tag === 'selm')?.n) === d[0], `the dot click selected ${await sel()}, not ${d[0]}`);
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
  // the strip of the page's filters (UD142) takes two rows above it
  must(geo.full && geo.w >= geo.W * 0.45 && geo.h >= geo.H - 330 && geo.list > 300, `the scatter does not fill the window: ${JSON.stringify(geo)}`);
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

/* ---------- UD188 (the user 2026-12-10): Depth vs size's labels, its window's selection, the big-day arrows ---------- */
await step('DS1 UD188: the card labels its top N only (as before UD169); the window labels the faint dots too; a row picked in the window carries a crosshair with its figures on both axes; a dot pressed there scrolls its row into view', async () => {
  await open(1440, 'light', { query: 'many=400', wait: 1500 });
  const lab = s => page.evaluate(s => { const T = document.querySelector(s).__drawn.texts; return { top: T.filter(x => /^lbl/.test(x.tag || '') && !/faint/.test(x.tag)).length, faint: T.filter(x => x.tag === 'lbl faint').length } }, s);
  const card = await lab('#sc');
  must(card.top > 0 && card.faint === 0, 'the card labels faint dots: ' + JSON.stringify(card));
  await page.click('#depth .fwx'); await settle(1200);
  const win = await lab('#scW');
  must(win.faint > 0, 'the window labels no faint dot: ' + JSON.stringify(win));
  // a row of the list: the crosshair and both chips at its dot, with its figures, while the pointer is away
  const t = await page.evaluate(() => [...document.querySelectorAll('.fw table[data-tb="depth"] tbody tr[data-id]')][5].dataset.id);
  await page.click(`.fw table[data-tb="depth"] tbody tr[data-id="${t}"] td:nth-child(3)`); await settle(300);
  await page.mouse.move(5, 5); await settle(150);
  const cr = await page.evaluate(t => { const sv = document.querySelector('#scW > svg'), d = document.querySelector('#scW').__drawn.dots.find(x => x.tag === 'selm' && x.n === t), g = sv.querySelector('g.axh');
    const ls = [...g.querySelectorAll('line')].map(l => [+l.getAttribute('x1'), +l.getAttribute('y1'), +l.getAttribute('x2'), +l.getAttribute('y2')]), ch = [...g.querySelectorAll('text.axc')].map(x => x.textContent);
    return { cx: d ? d.x : null, cy: d ? d.y : null, ls, ch } }, t);
  const row = await page.evaluate(t => [...document.querySelectorAll(`.fw table[data-tb="depth"] tbody tr[data-id="${t}"] td`)].map(x => x.textContent.trim()), t);
  must(cr.cx != null && cr.ls.length === 2 && cr.ls.some(l => Math.abs(l[0] - cr.cx) < 0.6 && Math.abs(l[2] - cr.cx) < 0.6) && cr.ls.some(l => Math.abs(l[1] - cr.cy) < 0.6 && Math.abs(l[3] - cr.cy) < 0.6), 'no crosshair through the row\'s dot: ' + JSON.stringify(cr));
  must(cr.ch.length === 2 && row.some(c => c.replace(/\s/g, '') && cr.ch[1] && c.includes(cr.ch[1].replace('+', '').replace('−', ''))), 'the X chip is not the row\'s depth: ' + JSON.stringify({ ch: cr.ch, row }));
  // UI-ENHANCE-BATCH item 7 ("Option A — Garis berhenti di titik"): each guide runs from its axis to the dot, none past it
  must(cr.ls.every(l => Math.abs(l[0] - l[2]) < 0.6 ? Math.abs(Math.min(l[1], l[3]) - cr.cy) < 0.6 : Math.abs(Math.max(l[0], l[2]) - cr.cx) < 0.6), 'a guide runs past the selected dot: ' + JSON.stringify(cr));
  await shot('ds1-row-cross');
  // a dot pressed: its row in view, marked
  const far = await page.evaluate(() => { const trs = [...document.querySelectorAll('.fw table[data-tb="depth"] tbody tr[data-id]')]; return trs[trs.length - 3].dataset.id });
  const at = await page.evaluate(t => { const d = document.querySelector('#scW').__drawn.dots.find(x => x.n === t), b = document.querySelector('#scW > svg').getBoundingClientRect(); return d ? [b.left + d.x, b.top + d.y] : null }, far);
  must(!!at, 'the last row\'s dot is not drawn: ' + far);
  await page.mouse.click(at[0], at[1]); await settle(700);
  const vis = await page.evaluate(() => { const tr = document.querySelector('.fw table[data-tb="depth"] tbody tr.on'), sc = tr?.closest('.fw-tw'); if (!tr || !sc) return null;
    const r = tr.getBoundingClientRect(), q = sc.getBoundingClientRect(), h = sc.querySelector('thead').offsetHeight; return { t: tr.dataset.id, top: sc.scrollTop, r: [r.top, r.bottom], q: [q.top, q.top + sc.clientHeight, h], inView: r.top >= q.top + h - 1 && r.bottom <= q.top + sc.clientHeight + 1 } });
  must(vis && vis.inView && vis.top > 0, 'the pressed dot\'s row is not in view: ' + JSON.stringify({ far, vis }));
  must(!errs.length, errs.join(' | '));
});
await step('DS2 UD188 (ERRORS M641): the big-day arrows follow the lots pane: none for a group of a board that clears, a broker clicked gets its own', async () => {
  await open(1440, 'light', { query: 'cleared=AAAA', hash: '#/stock/AAAA', wait: 1500 });
  await page.click('.fw .lwt[data-k="runs"]'); await settle(500);
  const runs = () => page.evaluate(() => document.querySelector('.fw .lwh')?.dataset.runs ?? null);
  must(await runs() === '0', 'arrows on a group that nets out: ' + await runs());
  const k = await page.evaluate(() => document.querySelector('.fw table[data-tb="stockL"] tr[data-id]')?.dataset.id);
  await page.click(`.fw table[data-tb="stockL"] tr[data-id="${k}"] td:nth-child(2)`); await settle(500);
  must(+(await runs()) > 0, `no arrows for ${k} clicked: ` + await runs());
  await shot('ds2-arrows');
  await page.keyboard.press('Escape'); await settle(300);
  must(await runs() === '0', 'the group\'s arrows did not come back: ' + await runs());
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
  must(await page.locator('.fw .xw-t img.slg').count() === 1, 'the stock window\'s head shows no logo');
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
  await page.click('#stk .tkq-i'); await settle(150);
  await page.keyboard.type('aa'); await settle(100);
  must(!(await palette().count()) && await page.locator('.pk .pk-q input').inputValue() === 'aa', 'the ticker picker\'s search opened it');
  await page.keyboard.press('Escape'); await settle(100);
  await page.click('#depth .fwx'); await settle(700);
  await page.fill('.fw .fw-q input', ''); await page.focus('.fw .fw-q input'); await page.keyboard.type('a'); await settle(100);
  must(!(await palette().count()), 'the window\'s search opened it');
  // (a key on the window's table, outside its fields, opens it since the user's 2026-12-06 report: step K7)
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
  const T = await page.evaluate(() => document.querySelector('#sc').__drawn.dots.filter(d => d.tag === 'bgd').map(d => d.n).sort().pop());
  await page.keyboard.press(T[0].toLowerCase()); await page.keyboard.type(T.slice(1).toLowerCase()); await settle(150);
  const first = await text('.sp-row.on .sp-t');
  await page.keyboard.press('ArrowDown'); await settle(80); await page.keyboard.press('ArrowUp'); await settle(80);
  must(await text('.sp-row.on .sp-t') === first && first.startsWith(T), 'the arrows did not move the highlight back: ' + first);
  must(await page.evaluate(() => document.querySelector('.sp-in').getAttribute('aria-activedescendant') === document.querySelector('.sp-row.on')?.id), 'the combobox does not point at the highlight');
  await page.keyboard.press('Enter'); await settle(500);
  must(!(await palette().count()), 'Enter left the search open');
  must(await sel() === T && await page.evaluate(() => document.activeElement?.dataset.t) === T, `the table selected ${await sel()} with the focus on ${await page.evaluate(() => document.activeElement?.dataset.t)}`);
  must(await page.evaluate(t => { const r = document.querySelector(`#mt tr[data-t="${t}"]`).getBoundingClientRect(), w = document.querySelector('#stk .tbl-wrap').getBoundingClientRect(); return r.top >= w.top && r.bottom <= w.bottom + 1 }, T), 'the row is not in view');
  must(await page.evaluate(() => document.querySelector('#sc').__drawn.dots.find(d => d.tag === 'selm')?.n) === T && (await text('#trap h3')).startsWith(T), 'the scatter marker or the cards did not follow');
  await mustKeep(['#sc > svg', '#mt'], 'a pick from the search');
  // the mouse: a row clicked
  await page.keyboard.press('Control+KeyK'); await settle(150);
  await page.fill('.sp-in', 'cccc'); await settle(100);
  await page.click('.sp-row >> nth=0'); await settle(400);
  must(await sel() === 'CCCC', 'a click on a result did not select it');
});
await step('K5 a stock the filters leave out of the table: Enter opens its stock window; Group by sector is kept for the next search', async () => {
  await open(1440);
  await page.click('#stk .tkq-i'); await page.locator('.pk .pk-l input[value="HHHH"]').check(); await page.click('.pk .pk-ok'); await settle(400);
  must(JSON.stringify(await rows()) === '["HHHH"]', 'the ticker filter did not leave HHHH alone');
  await page.focus('#mt th[data-k="t"]'); await page.keyboard.press('a'); await page.keyboard.type('aaa'); await settle(150);
  must(/Not in the table/.test(await text('.sp-row.on')), 'the result does not say it is not in the table');
  await page.keyboard.press('Enter'); await settle(900);
  must(await page.locator('.fw.fw-full').count() === 1 && (await text('.fw .xw-t')).startsWith('AAAA'), 'Enter did not open AAAA\'s window');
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

/* ---------- NL: the stock window's lots pane (the user 2026-12-06: "net lotsnya kok kosong yah") ---------- */
await step('NL1 the lots pane: a group of every broker-side of a board that clears says it nets out; a narrower group draws its net', async () => {
  // ?cleared=AAAA: AAAA's broker rows clear as one board does (every lot one side bought, another sold)
  await open(1440, 'light', { query: 'cleared=AAAA', hash: '#/stock/AAAA', wait: 1500 });
  must(await page.locator('.fw .lw-flat:not([hidden])').count() === 1 && /nets to 0 lots each session/.test(await text('.fw .lw-flat')), 'no note in a pane that nets out');
  must(!(await page.locator('.fw .lw-cum').count()), 'a cumulative line is offered for a group that nets out');
  await shot('nl1-nets-out');
  await page.keyboard.press('Escape'); await settle(200);
  await seg('typ', 'F');
  await page.evaluate(() => { location.hash = '#/stock/AAAA' }); await settle(1500);
  must(!(await page.locator('.fw .lw-flat:not([hidden])').count()) && /Cumulative/.test(await text('.fw .lw-lg')), 'the foreign group does not draw its net');
  await shot('nl1-foreign');
  // the made-up data of every other check does not clear: no note there
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  must(!(await page.locator('.fw .lw-flat:not([hidden])').count()), 'a note where the group does not net out');
});

/* ---------- ZT: zoomed in, the top N are those in view (the user 2026-12-06: "kalau zoom in, in enough, keluarin saja nama
   tickernya") ---------- */
await step('ZT1 zoomed in, Top 30 is the 30 largest of the stocks in view, drawn in full and labelled where they fit; the full view is as before', async () => {
  await open(1440, 'light', { query: 'many=300', wait: 2500 });
  const d0 = await dots('#sc');
  must(d0.full.length === 30 && d0.faint.length > 200, `the full view draws ${d0.full.length} full, ${d0.faint.length} faint`);
  // a box over the crowd of faint dots: the shallow and small corner
  await boxDrag('#sc', [0.7, 0.55], [1, 1]);
  const d = await dots('#sc'), note = await text('#scn'), m = /^(\d+) of (\d+) stocks in view/.exec(note);
  must(m, 'no in-view note: ' + note);
  const inView = +m[1];
  must(d.full.length === Math.min(30, inView), `${d.full.length} full dots of ${inView} in view`);
  must(d.full.filter(t => d0.faint.includes(t)).length >= 10, 'the stocks faint at the full view stay faint when zoomed in');
  must(d.labels.length >= 8 && d.labels.every(t => d.full.includes(t) || t === d.sel), 'too few labels, or a label on a faint dot: ' + d.labels.length);
  must(inView <= 30 || /the 30 largest in full/.test(note), 'the note does not say the largest in view are in full: ' + note);
  await shot('zt1-zoomed');
  await page.click('#sc .zrs'); await settle(300);
  const d1 = await dots('#sc');
  must(JSON.stringify([...d1.full].sort()) === JSON.stringify([...d0.full].sort()), 'the full view does not draw the same top 30 again');
});

/* ---------- V: the Stocks table at the beta's size (849 stocks; the user 2026-12-06: "untuk sort table juga rada lama, kayak
   ada delay", "pas ngefilter disini juga kayaknya rada berat, ada delay") ---------- */
/** the time from a click to the frame after it, ms, the median of `n` (a click on `a`, then on `b` when given) */
const clickMs = async (a, b = null, n = 5, gap = 250) => {
  const one = s => page.evaluate(async s => {
    const el = document.querySelector(s); if (!el) return null;
    const t0 = performance.now(); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0;
  }, s);
  const xs = [];
  for (let i = 0; i < n; i++) { xs.push(await one(a)); await settle(gap); if (b) { xs.push(await one(b)); await settle(gap) } }
  must(xs.every(x => x != null), 'nothing to click: ' + a);
  return xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)];
};
/** a filter clicked: whether its button shows pressed in the frame after the click, and the time until the page shows its
    figures (no waiting note, the rows drawn), ms */
const filterMs = (s) => page.evaluate(async s => {
  const el = document.querySelector(s), t0 = performance.now();
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  const pressed = await new Promise(r => requestAnimationFrame(() => r(!!document.querySelector(s + '.on'))));
  const note = !!document.querySelector('.tb .nt');
  const pend = await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(!!document.querySelector('.tb .nt')))));
  while (document.querySelector('.tb .nt') || !document.querySelector('#mt tbody tr[data-t]')) { await new Promise(r => setTimeout(r, 5)); if (performance.now() - t0 > 10000) break }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { pressed, note, pend, done: performance.now() - t0 };
}, s);
const BIG = { query: 'many=837', wait: 3000 };
await step('V1 849 stocks: the body holds a window of rows, the columns as wide as the whole table\'s, scrolling draws the rows in view', async () => {
  await open(1440, 'light', BIG);
  const st = () => page.evaluate(() => ({ drawn: document.querySelectorAll('#mt tbody tr[data-t]').length, count: +document.querySelector('#mt').getAttribute('aria-rowcount'),
    w: [...document.querySelectorAll('#mt thead tr:first-child th')].map(t => Math.round(t.getBoundingClientRect().width)).join(',') }));
  const a = await st();
  must(a.count === 851 && a.drawn >= 30 && a.drawn < 120, `rows drawn ${a.drawn}, rowcount ${a.count}`);
  // the table on the screen (EXEC-REFINE-17DEC RF21: from 1381 px the cards above it may take two rows)
  await page.evaluate(() => document.querySelector('#stk').scrollIntoView({ block: 'start' })); await settle(200);
  for (const f of [0.5, 1]) {
    await page.evaluate(f => { const w = document.querySelector('#stk .tbl-wrap'); w.scrollTop = (w.scrollHeight - w.clientHeight) * f }, f); await settle(300);
    const b = await st();
    must(b.w === a.w, `the columns changed width at ${f * 100}%: ${a.w} → ${b.w}`);
    const hit = await page.evaluate(() => { const w = document.querySelector('#stk .tbl-wrap').getBoundingClientRect(), y = Math.min(innerHeight - 8, w.bottom - 30); return document.elementFromPoint(w.left + 120, y)?.closest('tr')?.dataset.t ?? null });
    must(hit, `no row drawn under the view at ${f * 100}%`);
  }
  must(await page.evaluate(() => document.querySelector('#mt tbody tr[data-t]:last-of-type')?.getAttribute('aria-rowindex')) === '851', 'the last row is not drawn at the end');
  await shot('v1-849-end');
});
await step('V2 849 stocks: the arrow keys walk past the drawn rows; the search reveals a row far down with the focus', async () => {
  await open(1440, 'light', BIG);
  const t0 = (await rows())[0];
  await page.click(`#mt tr[data-t="${t0}"] td:nth-child(3)`); await settle(300);
  for (let i = 0; i < 100; i++) await page.keyboard.press('ArrowDown');
  await settle(300);
  const at = await page.evaluate(() => [document.activeElement?.getAttribute('aria-rowindex'), document.querySelector('#mt tr.on')?.getAttribute('aria-rowindex'), document.querySelector('#mt thead.two') ? 2 : 1]);
  must(at[0] === String(at[2] + 101) && at[1] === at[0], 'the 101st row is not selected with the focus: ' + at.join(' '));
  // the last stock of the table's order, far below the drawn rows once the table is back at its top
  await page.evaluate(() => { const w = document.querySelector('#stk .tbl-wrap'); w.scrollTop = w.scrollHeight }); await settle(300);
  const tEnd = await page.evaluate(() => [...document.querySelectorAll('#mt tbody tr[data-t]')].at(-1).dataset.t);
  await page.evaluate(() => { document.querySelector('#stk .tbl-wrap').scrollTop = 0 }); await settle(300);
  await page.focus('#mt th[data-k="t"]'); await page.keyboard.press('Control+KeyK'); await settle(150);
  await page.fill('.sp-in', tEnd); await settle(150); await page.keyboard.press('Enter'); await settle(500);
  must(await sel() === tEnd && await page.evaluate(() => document.activeElement?.dataset.t) === tEnd, `the search did not select ${tEnd} with the focus`);
  must(await page.evaluate(t => { const r = document.querySelector(`#mt tr[data-t="${t}"]`).getBoundingClientRect(), w = document.querySelector('#stk .tbl-wrap').getBoundingClientRect(); return r.top >= w.top && r.bottom <= w.bottom + 1 }, tEnd), 'the row is not in view');
});
await step('V3 849 stocks, timing guards: a sort, a row pick, a rail, Top N under 100 ms from the click to the next frame', async () => {
  await open(1440, 'light', BIG);
  const r = await rows();
  await page.click(`#mt tr[data-t="${r[2]}"] td:nth-child(3)`); await settle(500); await page.click(`#mt tr[data-t="${r[3]}"] td:nth-child(3)`); await settle(500);
  const ms = {
    pick: await clickMs(`#mt tr[data-t="${r[2]}"] td:nth-child(3)`, `#mt tr[data-t="${r[3]}"] td:nth-child(3)`, 3, 400),
    sort: await clickMs('#mt th.sort[data-k="netL"]', '#mt th.sort[data-k="corr"]'),
    rail: await clickMs('.crl[data-c="stocks"]', '.crl[data-c="stocks"]'),
    top: await clickMs('#depth [data-top] button[data-v="100"]', '#depth [data-top] button[data-v="30"]'),
  };
  console.log('     V3 ms', JSON.stringify(Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, Math.round(v)]))));
  for (const [k, v] of Object.entries(ms)) must(v < 100, `${k} took ${Math.round(v)} ms`);
});
await step('V4 849 stocks, filter guards: Show (no request) pressed in the next frame and done under 250 ms; Behaviour (the worker) pressed and pending at once, done when it answers', async () => {
  await open(1440, 'light', BIG);
  const show = [];
  for (const v of ['uw', 'all', 'uw', 'all', 'uw']) { show.push(await filterMs(`.seg[data-f="st"] button[data-v="${v}"]`)); await settle(300) }
  must(show.every(x => x.pressed), 'the Show button did not show pressed in the next frame');
  const sd = show.map(x => x.done).sort((a, b) => a - b)[2];
  const b = await filterMs('.seg[data-f="beh"] button[data-v="dipadd"]');
  console.log('     V4 ms', JSON.stringify({ show: Math.round(sd), behaviour: Math.round(b.done), pending: b.pend }));
  must(sd < 250, `Show took ${Math.round(sd)} ms`);
  must(b.pressed && b.pend, `Behaviour: pressed ${b.pressed}, its pending note shown ${b.pend}`);
  must(b.done < 1500 && (await calls()).aggregate === 1, `Behaviour took ${Math.round(b.done)} ms, ${(await calls()).aggregate} asks`);
});

/* ---------- TQ: the ticker filter box and its floating picker (the user 2026-12-06: "dibuat saja kayak semacam search box",
   "panel ini dibuat floating aja ... bisa drag kiri kanan atas bawah") ---------- */
const pkAt = () => page.evaluate(() => { const r = document.querySelector('.pk.pkf')?.getBoundingClientRect(); return r ? { x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom), W: innerWidth, H: innerHeight } : null });
for (const w of [1440, 1000]) await step(`TQ1 the ticker box at ${w} px: a search box in the Stocks card's head; a click opens the floating picker, typing searches it`, async () => {
  await open(w);
  const hd = await page.evaluate(() => { const h = document.querySelector('#stk .card-h').getBoundingClientRect(), b = document.querySelector('#stk .tkq').getBoundingClientRect(); return { inside: b.right <= h.right + 1 && b.top >= h.top - 1 && b.bottom <= h.bottom + 1, w: b.width, ph: document.querySelector('#stk .tkq-i').placeholder } });
  must(hd.inside && hd.w >= 200 && /ticker or company/.test(hd.ph), 'the box does not sit in the head: ' + JSON.stringify(hd));
  const issues = await layout(); must(!issues.length, issues.join('; '));
  await page.click('#stk .tkq-i'); await settle(200);
  const p = await pkAt();
  must(p && p.x >= 8 && p.r <= p.W - 8 && p.y >= 8, 'the floating picker is not inside the window: ' + JSON.stringify(p));
  must(await page.evaluate(() => document.activeElement === document.querySelector('.pk .pk-q input')), 'the focus is not in the picker\'s search');
  await page.keyboard.type('cc'); await settle(150);
  must(JSON.stringify(await page.$$eval('.pk .pk-l .pk-r input', x => x.map(i => i.value))) === '["CCCC"]', 'typing did not search');
  if (w === 1440) await shot('tq1-open');
  await page.keyboard.press('Escape'); await settle(150);
  must(!(await page.locator('.pk').count()) && await page.evaluate(() => document.activeElement?.classList.contains('tkq-i')), 'Escape did not close and give the focus back to the box');
  // typing straight into the box opens the picker with the letters typed
  await page.focus('#stk .tkq-i'); await page.keyboard.type('gg'); await settle(200);
  must(await page.locator('.pk.pkf').count() === 1 && await page.locator('.pk .pk-q input').inputValue() === 'gg', 'typing in the box did not open the picker with the letters');
  must(!(await palette().count()), 'typing in the box opened the page search');
});
await step('TQ2 the floating picker: dragged by its head anywhere inside the window while open, centred again at the next opening; a press in its field selects text, not the panel; Tab stays inside', async () => {
  await open(1440);
  await page.click('#stk .tkq-i'); await settle(200);
  const p0 = await pkAt(), hd = await page.locator('.pk-hd').boundingBox();
  await page.mouse.move(hd.x + 80, hd.y + 18); await page.mouse.down();
  await page.mouse.move(hd.x - 150, hd.y - 80, { steps: 5 }); await page.mouse.move(hd.x - 400, hd.y - 200, { steps: 5 });
  await shot('tq2-drag');
  await page.mouse.up(); await settle(100);
  const p1 = await pkAt();
  must(p1.x === Math.max(8, p0.x - 480) && p1.y === Math.max(8, p0.y - 218), `the panel moved from ${JSON.stringify(p0)} to ${JSON.stringify(p1)}`);
  // past the window's edge: kept inside
  const hd2 = await page.locator('.pk-hd').boundingBox();
  await page.mouse.move(hd2.x + 80, hd2.y + 18); await page.mouse.down(); await page.mouse.move(5000, 5000, { steps: 4 }); await page.mouse.up(); await settle(100);
  const p2 = await pkAt();
  must(p2.r <= p2.W - 8 + 1 && p2.b <= p2.H - 8 + 1, 'dragged out of the window: ' + JSON.stringify(p2));
  // a press and drag in the search field selects its text and leaves the panel where it is
  await page.fill('.pk .pk-q input', 'contoh'); const q = await page.locator('.pk .pk-q input').boundingBox();
  await page.mouse.move(q.x + 4, q.y + q.height / 2); await page.mouse.down(); await page.mouse.move(q.x + 120, q.y + q.height / 2, { steps: 4 }); await page.mouse.up();
  const p3 = await pkAt(), selLen = await page.evaluate(() => { const i = document.querySelector('.pk .pk-q input'); return i.selectionEnd - i.selectionStart });
  must(p3.x === p2.x && p3.y === p2.y && selLen > 0, `the field press moved the panel or selected nothing (${selLen})`);
  // Tab goes round inside
  for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
  must(await page.evaluate(() => !!document.activeElement?.closest('.pk')), 'Tab left the panel');
  // an outside click closes it; it opens again where it was left
  await page.mouse.click(30, 30); await settle(150);
  must(!(await page.locator('.pk').count()), 'an outside click left it open');
  await page.click('#stk .tkq-i'); await settle(200);
  const p4 = await pkAt();
  // the drag is not kept: every open is centred (the user 2026-12-06: "selalu appear di tengah layar")
  must(Math.abs(p4.x - (p4.W - (p4.r - p4.x)) / 2) <= 1 && Math.abs(p4.y - (p4.H - (p4.b - p4.y)) / 2) <= 1, `it opened at ${JSON.stringify(p4)}, not centred`);
});
await step('TQ3 a pick applied: the box shows it as a chip with its clear button; the clear button lists every stock again', async () => {
  await open(1440);
  const all = (await rows()).length;
  await page.click('#stk .tkq-i'); await settle(150);
  for (const t of ['AAAA', 'CCCC', 'EEEE']) await page.locator(`.pk .pk-l input[value="${t}"]`).check();
  await page.click('.pk .pk-ok'); await settle(500);
  must(await text('#stk .tkq-c') === '3 tickers×' || /^3 tickers/.test(await text('#stk .tkq-c')), 'no chip: ' + await text('#stk .tkq'));
  must((await rows()).length === 3 && /Add or change/.test(await page.locator('#stk .tkq-i').getAttribute('placeholder')), 'the table or the box did not follow the pick');
  await shot('tq3-chip');
  await page.click('#stk .tkq-x'); await settle(500);
  must(!(await page.locator('#stk .tkq-c').count()) && (await rows()).length === all, 'the clear button did not list every stock again');
});
await step('TQ4 the phone: the box is an icon button in the head; it opens the same picker inside the window; a pick shows its chip', async () => {
  await open(390);
  must(await page.locator('#stk .tkq-b').isVisible() && !(await page.locator('#stk .tkq-i').isVisible()), 'no icon button on a phone');
  const issues = await layout(); must(!issues.length, issues.join('; '));
  await page.click('#stk .tkq-b'); await settle(200);
  const p = await pkAt();
  must(p && p.x >= 8 && p.r <= p.W - 8 && p.y >= 8 && p.b <= p.H - 8 + 1, 'the picker is not inside a phone\'s window: ' + JSON.stringify(p));
  await shot('tq4-phone-open');
  await page.locator('.pk .pk-l input[value="BBBB"]').check(); await page.click('.pk .pk-ok'); await settle(500);
  must(/BBBB/.test(await text('#stk .tkq-c')) && (await rows()).length === 1, 'no chip on a phone');
  const more = await layout(); must(!more.length, more.join('; '));
  await page.evaluate(() => { const v = document.querySelector('.page'), s = document.querySelector('#stk'); v.scrollTop += s.getBoundingClientRect().top - v.getBoundingClientRect().top - 8 }); await settle(200);
  await shot('tq4-phone-chip');
});

/* ---------- SW: the stock window (the user 2026-12-06: net lots of what is clicked, filters and a stock search in its strip,
   type-to-search) ---------- */
const paneT = () => page.evaluate(() => (document.querySelector('.fw .lw-pt')?.textContent ?? '').replace(/\s+/g, ' ').trim());
await step('SW1 the lots pane follows the rows clicked: a group, a broker, both; again or Escape: the group\'s again; the price chart stays', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  must(/^Group net lots per session/.test(await paneT()), 'the pane does not start on the group: ' + await paneT());
  await tagNodes(['.fw .lw-c canvas']);
  const g = page.locator('.fw table[data-tb="stockL"] tr.fw-gr[data-gid="uw"] td:nth-child(3)');
  const n = await page.evaluate(() => document.querySelectorAll('.fw table[data-tb="stockL"] tr[data-id][data-gid="uw"]').length);
  await g.click(); await settle(300);
  must(await paneT() === `Net lots per session · Underwater (${n}) — cumulative (own scale)`, 'the pane does not name the group: ' + await paneT());
  must(/^\d+ \w+ · Net /.test(await text('.fw .lw-lg')), 'the legend does not read the selection\'s net: ' + await text('.fw .lw-lg'));
  await shot('sw1-group');
  const k = await page.evaluate(() => document.querySelector('.fw table[data-tb="stockL"] tr[data-id][data-gid="pf"], .fw table[data-tb="stockL"] tr[data-id]:not([data-gid="uw"])')?.dataset.id);
  if (k) { await page.click(`.fw table[data-tb="stockL"] tr[data-id="${k}"] td:nth-child(2)`); await settle(300); must((await paneT()).includes(`Underwater (${n}), ${k}`), 'a broker added to the pane: ' + await paneT()) }
  await g.click(); await settle(300);
  if (k) must((await paneT()).startsWith(`Net lots per session · ${k}`), 'the group\'s second click did not take it out: ' + await paneT());
  await page.keyboard.press('Escape'); await settle(300);
  must(await page.locator('.fw').count() === 1 && /^Group net lots per session/.test(await paneT()), 'Escape did not bring the group back: ' + await paneT());
  await mustKeep(['.fw .lw-c canvas'], 'a pane change');
});
const pageSel = () => page.evaluate(() => document.querySelector('#mt tbody tr.on')?.dataset.t ?? null);
for (const w of [1440, 1000, 390]) await step(`SW2 the stock window at ${w} px: Stock, its period, Investor and Universe on the strip; the broker search and Brokers beside the table's title; no note; no sideways scroll`, async () => {
  await open(w, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  must(await page.locator('.fw .fw-tf .seg[data-f="typ"]').count() === 1 && await page.locator('.fw .fw-tf .unq').count() === 1, 'no Investor or Universe on the strip');
  must(!(await page.locator('.fw .fw-k .pkb[data-pk="brk"], .fw .fw-k .fw-wsx, .fw .fw-k .seg[data-f="st"], .fw .fw-k .seg[data-f="beh"]').count()), 'the strip still holds Broker, Remove all brokers, Show or Behaviour');
  must(await page.locator('.fw table[data-tb="stockL"]').count() === 1 && await page.locator('.fw .fw-dtools .pkb[data-pl="ws"]').count() === 1, 'no Brokers beside the Broker P&L table\'s title');
  must(!/page filters|page's/.test(await text('.fw .fw-k')), 'the strip still says its filters are the page\'s');
  const over = await page.evaluate(() => { const W = innerWidth; return [...document.querySelectorAll('.fw .fw-k .g, .fw .fw-k .seg')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1) }).map(e => e.textContent.trim().slice(0, 20)) });
  must(!over.length && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'past the window\'s edge: ' + over.join(' | '));
  await shot(`sw2-strip-${w}`);
  if (w !== 1440) return;
  // a filter of the window: the window takes it, the page does not
  const before = await pageSel();
  await page.click('.fw .fw-tf .seg[data-f="typ"] button[data-v="F"]'); await settle(600);
  must(await page.locator('.fw .fw-tf .seg[data-f="typ"] button[data-v="F"].on').count() === 1 && await page.locator('.tb .seg[data-f="typ"] button[data-v="all"].on').count() === 1, 'the window did not take Investor Foreign, or the page did');
  // the stock: a search box (by ticker or company); Enter switches the window, not the page
  await page.click('.fw .fw-sq'); await settle(150);
  await page.keyboard.type('gamma'); await settle(150);
  must(await page.locator('.fw .pk.pk1 .pk-o').count() === 1, 'the company name did not find its stock');
  await page.keyboard.press('Enter'); await settle(900);
  must((await text('.fw .xw-t')).startsWith('CCCC') && await page.evaluate(() => location.hash) === '#/stock/CCCC' && await pageSel() === before, 'the window did not switch to CCCC alone');
});
await step('SW3 type-to-search over a window switches the window alone; the page\'s own search selects on the page; never in a field or on Alt+B', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  const before = await pageSel();
  await page.focus('.fw table[data-tb="stockL"] th[data-k="key"]'); await page.keyboard.press('d'); await page.keyboard.type('ddd'); await settle(200);
  must(await palette().count() === 1 && await page.locator('.sp-in').inputValue() === 'dddd', 'a letter in the stock window did not open the search');
  await page.keyboard.press('Enter'); await settle(900);
  must((await text('.fw .xw-t')).startsWith('DDDD') && await pageSel() === before, 'the pick did not switch the window alone');
  await shot('sw3-switched');
  await page.focus('.fw table[data-tb="stockL"] th[data-k="key"]'); await page.keyboard.press('Alt+KeyB'); await settle(100);
  must(!(await palette().count()), 'Alt+B opened it');
  await page.keyboard.press('Escape'); await settle(100);
  await page.click('.fw .xw-x'); await settle(300);
  await page.click('#depth .fwx'); await settle(900);
  await page.focus('.fw .fw-q input'); await page.keyboard.type('e'); await settle(150);
  must(!(await palette().count()), 'the window\'s search field opened it');
  await page.focus('.fw table[data-tb="depth"] th[data-k="t"]'); await page.keyboard.press('Control+KeyK'); await settle(150);
  await page.fill('.sp-in', 'eeee'); await settle(100); await page.keyboard.press('Enter'); await settle(500);
  must(await page.locator('.fw table[data-tb="depth"] tr.on[data-id="EEEE"]').count() === 1 && await pageSel() === before, 'a pick over the depth window did not mark EEEE there alone');
  // closed: the page's own search selects on the page, and the next window follows it
  await page.click('.fw .xw-x'); await settle(300);
  await page.keyboard.press('Control+KeyK'); await settle(150); await page.fill('.sp-in', 'cccc'); await settle(100); await page.keyboard.press('Enter'); await settle(700);
  must(await pageSel() === 'CCCC', 'the page\'s search did not select CCCC');
  await page.click('#trap .fwx[data-fw="trap"]'); await settle(900);
  must(/CCCC/.test(await text('.fw .xw-t')), 'the next window did not follow the page\'s stock');
});

/* ---------- PP: the floating pickers open in the centre of the window, at every scroll position and width, after a drag too
   (the user 2026-12-06: "setiap kali kita klik itu, pop-up box-nya selalu appear di tengah layar") ---------- */
const centred = () => page.evaluate(() => {
  const p = document.querySelector('.pk.pkf,.ugf')?.getBoundingClientRect(), W = innerWidth, H = innerHeight;   // the Universe dialog: the shared frame (UD497 B)
  if (!p) return { ok: false, why: 'no panel' };
  const inView = p.left >= 7 && p.top >= 7 && p.right <= W - 7 && p.bottom <= H - 7;
  const mid = Math.abs(p.left - (W - p.width) / 2) <= 1 && (Math.abs(p.top - (H - p.height) / 2) <= 1 || (p.height > H - 16 && Math.abs(p.top - 8) <= 1));
  return { ok: inView && mid, why: JSON.stringify({ p: [p.left, p.top, p.right, p.bottom].map(Math.round), W, H }) };
});
for (const [w, name, q] of [[1440, 'both rows', ''], [1440, 'the Charts row shut', 'shut'], [1000, 'many stocks', 'many=60'], [390, 'a phone', '']]) await step(`PP1 the ticker and Universe pickers open centred in the window at ${w} px (${name}), at the page's top, middle and bottom, after a drag too`, async () => {
  await open(w, 'light', { query: q === 'shut' ? '' : q, wait: 1000 });
  if (q === 'shut') { await page.click('.crl[data-c="charts"]'); await settle(300) }
  let dragged = false;
  for (const f of [0, 0.5, 1]) {
    await page.evaluate(f => { const v = document.querySelector('.page'); v.scrollTop = (v.scrollHeight - v.clientHeight) * f }, f); await settle(200);
    for (const [ctrl, open_] of [['#stk .tkq', w < 600 ? '#stk .tkq-b' : '#stk .tkq-i'], ['.tb .unq', '.tb .unb']]) {
      const vis = await page.evaluate(c => { const r = document.querySelector(c).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }, ctrl);
      if (!vis) continue;
      await page.click(open_); await settle(200);
      const r = await centred();
      must(r.ok, `${ctrl} at ${f * 100}%${dragged ? ' after a drag' : ''}: ${r.why}`);
      if (f === 0.5 && ctrl === '#stk .tkq' && !q && w === 1440) await shot('pp1-ticker-centred');
      // drag it away once: the next open is centred again
      if (!dragged) { const hd = await page.locator('.pk-hd,.ugf-hd').first().boundingBox(); await page.mouse.move(hd.x + 40, hd.y + 15); await page.mouse.down(); await page.mouse.move(hd.x - 300, hd.y + 200, { steps: 4 }); await page.mouse.up(); dragged = true }
      await page.keyboard.press('Escape'); await settle(100);
    }
  }
});

/* ---------- UF: the Universe filter: sector, industry, index (the user 2026-12-06: "filter by sektor, by industry, ataupun by
   index") ---------- */
await step('UF1 the Universe filter: three groups from the data with counts and the index date; OR within, AND across; applied as a chip with a clear button; no request', async () => {
  await open(1440);
  const all = (await rows()).length, c0 = await calls();
  await page.click('.tb .unb'); await settle(200);
  must(await page.locator('.pku .ugp-s').count() === 3 && /Members as of 28 Nov 2026/.test(await text('.pku .ugp-s[data-g="index"]')), 'no three groups or no index date');
  must(await page.locator('.pku .ugp-s[data-g="sector"] .ugp-r').count() === 9 && /Financials\s*2/.test(await text('.pku .ugp-s[data-g="sector"]')), 'the sectors or their counts: ' + await text('.pku .ugp-s[data-g="sector"]'));
  await page.fill('.pku .ugf-q input', 'ener'); await settle(100);
  must(await page.locator('.pku .ugp-s[data-g="sector"] .ugp-r').count() === 1, 'the search does not narrow the choices');
  await page.fill('.pku .ugf-q input', '');  await settle(100);
  await page.locator('.pku input[value="sector:Financials"]').check(); await page.locator('.pku input[value="sector:Healthcare"]').check(); await settle(100);
  must(/^3 of 12 stocks match/.test(await text('.pku .ugf-m')), 'two sectors are not either: ' + await text('.pku .ugf-m'));
  await page.locator('.pku input[value="index:IDX30"]').check(); await settle(100);
  must(/^2 of 12 stocks match/.test(await text('.pku .ugf-m')), 'a sector and an index are not both: ' + await text('.pku .ugf-m'));
  await shot('uf1-picker');
  await page.click('.pku [data-ugf="apply"]'); await settle(600);
  const r = await rows();
  must(JSON.stringify([...r].sort()) === '["AAAA","BBBB"]', 'the table: ' + r.join(' '));
  must(/^2 sectors · IDX30/.test(await text('.tb .unc')), 'no chip: ' + await text('.tb .unq'));
  must(JSON.stringify(await calls()) === JSON.stringify(c0), 'the filter asked the server');
  must(await page.evaluate(() => document.querySelector('#sc').__drawn.dots.filter(d => d.n && d.tag !== 'selm').length) <= 2, 'the scatter did not follow');
  await shot('uf1-chip');
  await page.click('.tb .unx'); await settle(600);
  must((await rows()).length === all && !(await page.locator('.tb .unc').count()), 'the clear button did not list every stock again');
});
await step('UF2 the Universe filter on a phone, in the stock window\'s strip, and with a publication without index lists', async () => {
  await open(390);
  const issues = await layout(); must(!issues.length, issues.join('; '));
  await page.click('.tb .unb'); await settle(200);
  const p = await page.evaluate(() => { const r = document.querySelector('.pk.pku').getBoundingClientRect(); return r.left >= 7 && r.right <= innerWidth - 7 && r.top >= 7 && r.bottom <= innerHeight - 7 });
  must(p, 'the picker is not inside a phone\'s window');
  await shot('uf2-phone');
  await page.locator('.pku input[value="index:LQ45"]').check(); await page.click('.pku [data-ugf="apply"]'); await settle(600);
  must(/LQ45/.test(await text('.tb .unc')) && (await rows()).length > 0, 'no chip on a phone');
  const more = await layout(); must(!more.length, more.join('; '));
  // the stock window's strip holds the same filter, as a page filter
  await page.evaluate(() => { location.hash = '#/stock/AAAA' }); await settle(1500);
  must(/LQ45/.test(await text('.fw .fw-tf .unc')), 'the window\'s strip does not show the page\'s Universe filter');
  await open(1440, 'light', { query: 'nolists=1' });
  await page.click('.tb .unb'); await settle(200);
  must(/not in this publication yet/.test(await text('.pku .ugp-s[data-g="index"]')) && await page.locator('.pku .ugp-s[data-g="sector"] .ugp-r').count() === 9, 'without lists: no note, or no sector');
});

/* ---------- UNI: the Universe picker (round4-u; the user 2026-12-18 on the Leaderboard's, drawn there another way: "kamu liat
   scrollbar sampingnya ada 3", "terlalu dempet"; this page's cut its long names and its phone lists 12 px into a row). The same
   picker as the Leaderboard's (shared/uni-picker.ts; its check has the same steps and the same rule, UNI_RULE), measured on the
   meta at the published size (?uni=big: 12 sectors, 58 industries, 33 index lists of long made-up names), scrollbars shown
   ---------- */
const UNI_RULE = { w: 760, cols: 3, divider: 1, gap: 4, countGap: 8, gutter: 'stable' };
const UNI_Q = 'many=60&uni=big';
const uniBad = sel => page.evaluate(([sel, R]) => {
  const out = [], d = document.querySelector(sel); if (!d) return ['no Universe dialog'];
  const dr = d.getBoundingClientRect(), want = Math.min(R.w, innerWidth - 16), phone = innerWidth <= 600;
  if (Math.abs(dr.width - want) > 0.5) out.push(`the dialog is ${dr.width.toFixed(1)} px wide, not ${want}`);
  if (dr.left < 7.5 || dr.top < 7.5 || dr.right > innerWidth - 7.5 || dr.bottom > innerHeight - 7.5) out.push(`the dialog is not inside the window: ${[dr.left, dr.top, dr.right, dr.bottom].map(Math.round)} in ${innerWidth} x ${innerHeight}`);
  const g = d.querySelector('.ugp'), secs = [...g.querySelectorAll(':scope > .ugp-s')];
  const cols = getComputedStyle(g).gridTemplateColumns.trim().split(/\s+/).length;
  if (secs.length !== 3 || cols !== (phone ? 1 : R.cols)) out.push(`${secs.length} groups in ${cols} columns`);
  if (!phone) { const ws = secs.map(x => x.getBoundingClientRect().width); if (Math.max(...ws) - Math.min(...ws) > 1) out.push(`columns of ${ws.map(Math.round)} px`) }
  secs.forEach((x, i) => {
    const k = x.dataset.g, xr = x.getBoundingClientRect(), div = parseFloat(getComputedStyle(x).borderRightWidth) || 0;
    if (!phone && i < secs.length - 1 && div !== R.divider) out.push(`${k}: no ${R.divider} px divider (${div})`);
    const l = x.querySelector('.ugp-list'), lr = l.getBoundingClientRect(), lc = getComputedStyle(l);
    if (lc.scrollbarGutter !== R.gutter) out.push(`${k}: scrollbar-gutter ${lc.scrollbarGutter}`);
    // the scrollbar inside its own column: its room kept (the gutter) and the list's right edge (the bar's) clear of the divider
    const bar = l.offsetWidth - l.clientWidth - l.clientLeft * 2, room = xr.right - div - lr.right;
    if (bar < 2) out.push(`${k}: no room for the scrollbar (${bar} px)`);
    if (room < R.gap - 0.5) out.push(`${k}: the scrollbar ${room.toFixed(1)} px from the divider (at least ${R.gap})`);
    for (const r of l.querySelectorAll('.ugp-r')) {
      const n = r.querySelector('.ugp-l'), c = r.querySelector('.ugp-c'), rg = document.createRange(); rg.selectNodeContents(n);
      const tr = rg.getBoundingClientRect(), nr = n.getBoundingClientRect(), cr = c.getBoundingClientRect(), nc = getComputedStyle(n);
      if (nc.textOverflow === 'ellipsis' || n.scrollWidth > n.clientWidth + 0.5 || tr.right > nr.right + 0.5 || tr.left < nr.left - 0.5 || nr.right > cr.left + 0.5) out.push(`${k}: "${n.textContent}" cut`);
      if (cr.right > lr.left + l.clientLeft + l.clientWidth - R.countGap + 0.5) out.push(`${k}: the count of "${n.textContent}" ${(lr.left + l.clientWidth - cr.right).toFixed(1)} px from the scrollbar`);
    }
    // at rest the list ends on its last whole row (UI_TABLES_LAYOUT T2)
    if (l.scrollHeight > l.clientHeight + 1 && l.scrollTop === 0) {
      const foot = lr.top + l.clientTop + l.clientHeight, rows = [...l.querySelectorAll('.ugp-r')].map(y => y.getBoundingClientRect()).filter(y => y.top < foot - 0.5);
      const end = rows[rows.length - 1].bottom; if (Math.abs(end - foot) > 0.5) out.push(`${k}: the list ends ${(end - foot).toFixed(1)} px off its last row's foot`);
    }
  });
  // side by side the three lists end on one line (no blank band above the foot line)
  if (!phone) { const ends = secs.map(x => x.querySelector('.ugp-list').getBoundingClientRect().bottom); if (Math.max(...ends) - Math.min(...ends) > 1) out.push(`the lists end at ${ends.map(v => v.toFixed(1))}`) }
  // nothing between the dialog and the groups scrolls (every group in view)
  for (let e = g.parentElement; e && e !== d.parentElement; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) out.push(`${e.className} scrolls ${e.scrollHeight - e.clientHeight} px`);
  return out;
}, [sel, UNI_RULE]);
for (const [w, theme, h] of [[1440, 'light', 900], [1440, 'dark', 900], [1152, 'light', 650], [1152, 'dark', 650], [390, 'light', 844], [360, 'dark', 740]]) await step(`UNI1 the Universe picker at ${w} x ${h} ${theme}: 760 px (the window's width on a phone), three equal columns with dividers (one on a phone), every name whole, every list on a whole row, its scrollbar ${UNI_RULE.gap} px or more from the divider, the lists ending on one line, the dialog inside the window`, async () => {
  await open(w, theme, { bars: true, h, query: UNI_Q, wait: 900 });
  await page.click('.tb .unb'); await settle(400);
  const bad = await uniBad('.pk.pku.ugp-dlg'); must(!bad.length, bad.slice(0, 6).join(' | '));
  must(/Members as of 28 Nov 2026/.test(await text('.pku .ugp-s[data-g="index"]')), 'the Index group does not say the date of its members');
  must(await page.locator('.pku .ugp-s[data-g="sector"] .ugp-r').count() === 12 && await page.locator('.pku .ugp-s[data-g="industry"] .ugp-r').count() === 58 && await page.locator('.pku .ugp-s[data-g="index"] .ugp-r').count() === 33, 'not 12 sectors, 58 industries and 33 indexes');
  if (w === 1440 && theme === 'light') await shot('uni1-picker');
});
await step('UNI2 the Universe picker keeps a list where it is: a tick scrolled down the Industry list keeps its scroll, its node and the focus; a search draws the rows anew without moving the dialog; "No match"; a resize and a short window fit it again; a press on a list\'s scrollbar does not drag it', async () => {
  await open(1440, 'light', { bars: true, query: UNI_Q, wait: 900 });
  await page.click('.tb .unb'); await settle(400);
  const box0 = await page.evaluate(() => { const r = document.querySelector('.pku').getBoundingClientRect(); return { h: r.height, x: r.left, y: r.top } });
  await page.evaluate(() => { const l = document.querySelector('.pku .ugp-s[data-g="industry"] .ugp-list'); l.scrollTop = Math.round((l.scrollHeight - l.clientHeight) * 0.4) }); await settle(100);
  const at = await page.evaluate(() => { const l = document.querySelector('.pku .ugp-s[data-g="industry"] .ugp-list'), r = l.getBoundingClientRect(), row = [...l.querySelectorAll('.ugp-r')].find(x => x.getBoundingClientRect().top > r.top + 40); window.__row = row; return { top: l.scrollTop, v: row.querySelector('input').value } });
  await page.locator(`.pku input[value="${at.v}"]`).click(); await settle(150);
  const after = await page.evaluate(v => { const l = document.querySelector('.pku .ugp-s[data-g="industry"] .ugp-list'), c = l.querySelector(`input[value="${v}"]`); return { top: l.scrollTop, same: window.__row.isConnected && window.__row.contains(c), focus: document.activeElement === c, on: c.checked, head: document.querySelector('.pku .ugp-s[data-g="industry"] .ugp-on').textContent } }, at.v);
  must(after.top === at.top && after.same && after.focus && after.on && after.head === '1 picked', `after a tick: ${JSON.stringify({ ...after, before: at.top })}`);
  must(/Apply · 1/.test(await text('.pku [data-ugf="apply"]')), 'Apply does not count the tick');
  // a press on a list's scrollbar (its right 4 px) or on its free room under its rows scrolls or does nothing: it never drags
  // the picker (the old .pk-list was kept out of the drag; the shared list is too, view.ts PK_NO_DRAG)
  const press = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 60, { steps: 4 }); await page.mouse.up(); await settle(100);
    return page.evaluate(b => { const r = document.querySelector('.pku').getBoundingClientRect(); return Math.abs(r.left - b.x) + Math.abs(r.top - b.y) }, box0) };
  const lb = await page.locator('.pku .ugp-s[data-g="sector"] .ugp-list').boundingBox();
  let moved = await press(lb.x + lb.width - 2, lb.y + 30); must(moved < 1, `a press on the scrollbar dragged the picker by ${moved.toFixed(0)} px`);
  await page.fill('.pku .ugf-q input', 'energy'); await settle(150);
  const li = await page.locator('.pku .ugp-s[data-g="sector"] .ugp-list').boundingBox();
  moved = await press(li.x + li.width / 2, li.y + li.height - 20); must(moved < 1, `a press under a list's rows dragged the picker by ${moved.toFixed(0)} px`);
  await page.fill('.pku .ugf-q input', 'zzzz'); await settle(150);
  must(JSON.stringify(await page.locator('.pku .ugp-e').allInnerTexts()) === JSON.stringify(['No match', 'No match', 'No match']), 'a search that hides every choice does not say "No match" in each group: ' + await page.locator('.pku .ugp-e').allInnerTexts());
  await page.fill('.pku .ugf-q input', 'agricultural'); await settle(150);
  const q = await page.evaluate(() => ({ h: document.querySelector('.pku').getBoundingClientRect().height, n: document.querySelectorAll('.pku .ugp-s[data-g="industry"] .ugp-r').length, top: document.querySelector('.pku .ugp-s[data-g="industry"] .ugp-list').scrollTop }));
  must(Math.abs(q.h - box0.h) <= 1 && q.n === 3 && q.top === 0, `a search moved the dialog or kept the old scroll: ${JSON.stringify({ ...q, h0: box0.h })}`);
  await page.fill('.pku .ugf-q input', ''); await settle(150);
  must(await page.locator(`.pku input[value="${at.v}"]`).isChecked() && await page.locator('.pku .ugp-s[data-g="industry"] .ugp-r').count() === 58, 'the search lost the tick or the rows');
  let bad = await uniBad('.pk.pku.ugp-dlg'); must(!bad.length, 'after the search: ' + bad.slice(0, 4).join(' | '));
  const secH = () => page.evaluate(() => document.querySelector('.pku .ugp-s[data-g="sector"] .ugp-list').getBoundingClientRect().height);
  for (const [vw, vh] of [[1096, 650], [390, 844], [1384, 440], [1384, 900]]) {
    await page.setViewportSize({ width: vw, height: vh }); await settle(300);
    bad = await uniBad('.pk.pku.ugp-dlg'); must(!bad.length, `resized to ${vw} x ${vh}: ` + bad.slice(0, 4).join(' | '));
    const lh = await secH();
    if (vh === 440) must(lh < 255, `a 440 px window: the lists keep ${lh.toFixed(0)} px (the dialog must give way)`);
    if (vh === 900) must(lh > 255, `back at 900 px the lists do not take their room back (${lh.toFixed(0)} px)`);
  }
});

/* ---------- UNI3: the Universe dialog's one frame (UD497 B, the user 2026-12-19: "B satu bingkai untuk keduanya"), the same as
   the Leaderboard's (shared/uni-frame.ts; its check has the same steps and the same rule, FRAME_RULE): the head (a grip, the title
   "Universe", "Drag to move" on a desktop, a close button at its right, 40 px) moves the dialog and keeps it inside the window;
   the search at the input height (32 px) on the body's 12 px edges; the rule sentence under the groups, whole; the match line,
   then Clear, Cancel and Apply as one set on one line at the right; Escape, × and Cancel close it and give the focus back to
   the opener ---------- */
const FRAME_RULE = { title: 'Universe', head: 40, search: 32, edge: 12, hint: 'Drag to move', rule: 'Picks in one group: any of them. Picks in two groups: both.', buttons: ['Clear', 'Cancel', 'Apply'] };
const frameBad = sel => page.evaluate(([sel, R]) => {
  const out = [], d = document.querySelector(sel); if (!d) return ['no Universe dialog'];
  const q = s => d.querySelector(s), r = e => e.getBoundingClientRect(), dr = r(d), phone = innerWidth <= 640;
  if (d.getAttribute('aria-label') !== R.title || d.getAttribute('role') !== 'dialog' || d.getAttribute('aria-modal') !== 'true') out.push('the dialog is not labelled ' + R.title);
  const hd = q('.ugf-hd'), hr = r(hd), title = q('.ugf-hd b'), x = q('.ugf-hd .ugf-x'), grip = q('.ugf-hd .ugf-grip'), hint = q('.ugf-hd .ugf-hint');
  if (Math.abs(hr.height - R.head) > 0.5) out.push(`the head is ${hr.height} px`);
  if (title?.textContent !== R.title) out.push(`the title "${title?.textContent}"`);
  if (!grip || r(grip).width < 4) out.push('no grip');
  if (!x || x.getAttribute('aria-label') !== 'Close' || Math.abs(r(x).right - (hr.right - 6)) > 1.5) out.push('no close button at the head\'s right');
  const hv = hint && getComputedStyle(hint).display !== 'none';
  if (phone ? hv : !(hv && hint.textContent === R.hint)) out.push(`the hint ${hv ? 'shows' : 'is hidden'} at ${innerWidth} px`);
  if (getComputedStyle(hd).cursor !== 'move') out.push('the head does not show it moves');
  const sb = q('.ugf-q'), sr = r(sb), inp = q('.ugf-q input');
  if (Math.abs(sr.height - R.search) > 0.5) out.push(`the search is ${sr.height} px tall, not ${R.search}`);
  if (Math.abs(sr.left - dr.left - 1 - R.edge) > 0.6 || Math.abs(dr.right - 1 - sr.right - R.edge) > 0.6) out.push(`the search is not on the ${R.edge} px edges`);
  if (!inp.placeholder || inp.getAttribute('aria-label') !== inp.placeholder) out.push('the search has no words');
  const g = r(q('.ugp')), rule = q('.ugf-rule'), rr = r(rule);
  if (rule?.textContent !== R.rule) out.push(`the rule sentence "${rule?.textContent}"`);
  if (!(rr.top >= g.bottom - 0.5) || getComputedStyle(rule).display === 'none') out.push('the rule sentence is not under the groups');
  if (rule.scrollWidth > rule.clientWidth + 0.5 || rr.right > dr.right - R.edge + 0.5) out.push('the rule sentence is cut');
  const m = q('.ugf-m'), set = q('.ugf-b'), bs = [...set.querySelectorAll('button')], mr = r(m), br = r(set);
  if (bs.map(b => b.textContent.replace(/ · .*$/, '')).join() !== R.buttons.join()) out.push(`the buttons ${bs.map(b => b.textContent)}`);
  if (new Set(bs.map(b => Math.round(r(b).top))).size !== 1) out.push('the buttons are not on one line');
  if (!bs.every(b => b.classList.contains('btn') && b.classList.contains('sm'))) out.push('a button of the set is not a small button (Clear a link?)');
  if (Math.abs(dr.right - 1 - br.right - R.edge) > 0.6) out.push('the set does not end on the right edge');
  if (!(br.top >= rr.bottom - 0.5)) out.push('the foot is not under the rule sentence');
  if (mr.right > br.left + 0.5 && Math.abs(mr.top - br.top) < 4) out.push('the match line runs into the buttons');
  // KS-36: a foot on two lines starts both at the dialog's edge (a phone: the buttons edge to edge on the second)
  if (br.top > mr.bottom - 0.5 && (Math.abs(br.left - mr.left) > 0.6 || Math.abs(dr.left + 1 + R.edge - br.left) > 0.6)) out.push(`the foot's second line starts ${(br.left - mr.left).toFixed(1)} px from its first`);
  if (m.scrollWidth > m.clientWidth + 0.5) out.push('the match line is cut');
  if (dr.left < 7.5 || dr.top < 7.5 || dr.right > innerWidth - 7.5 || dr.bottom > innerHeight - 7.5) out.push('the dialog is not inside the window');
  if (getComputedStyle(d).fontFamily.split(',')[0].replace(/"/g, '').trim() !== 'Inter') out.push('not in Inter');
  return out;
}, [sel, FRAME_RULE]);
for (const [w, theme, h] of [[1440, 'light', 900], [1440, 'dark', 900], [1152, 'light', 650], [1152, 'dark', 650], [390, 'light', 844], [360, 'dark', 740]]) await step(`UNI3 the Universe dialog's frame at ${w} x ${h} ${theme}: the head (grip, Universe, ${FRAME_RULE.hint} on a desktop, × at its right, ${FRAME_RULE.head} px), the ${FRAME_RULE.search} px search, the rule sentence under the groups, the match line then Clear, Cancel and Apply on one line`, async () => {
  await open(w, theme, { bars: true, h, query: UNI_Q, wait: 900 });
  await page.click('.tb .unb'); await settle(400);
  let bad = await frameBad('.pk.pku.ugf'); must(!bad.length, bad.slice(0, 6).join(' | '));
  if (SHOTS && w >= 1000) { await page.mouse.move(2, 2); await page.locator('.ugf .ugf-q input').evaluate(e => e.blur()); await settle(100); await page.locator('.ugf').screenshot({ path: join(SHOTS, `uni3-broker_pnl-${w}-${theme}.png`) }) }
  // a tick: Apply counts it, the match line follows
  await page.locator('.ugf .ugp-s[data-g="sector"] .ugp-r input').first().check(); await settle(150);
  must(await text('.ugf [data-ugf="apply"]') === 'Apply · 1' && /\d+ of \d+ stocks match/.test(await text('.ugf .ugf-m')), 'after a tick: ' + await text('.ugf .ugf-f'));
  bad = await frameBad('.pk.pku.ugf'); must(!bad.length, 'after a tick: ' + bad.slice(0, 4).join(' | '));
  await page.click('.ugf [data-ugf="clear"]'); await settle(150);
  must(await text('.ugf [data-ugf="apply"]') === 'Apply · all' && !(await page.locator('.ugf .ugp-r input:checked').count()), 'Clear did not clear the picks');
});
await step('UNI3 the Universe dialog moves by its head only, inside the window; Escape, × and Cancel close it and give the focus back to the Universe button; a press outside closes it (this page\'s floating pickers); the button toggles it', async () => {
  await open(1440, 'light', { query: UNI_Q, wait: 900 });
  const box = () => page.evaluate(() => { const r = document.querySelector('.ugf').getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight } });
  await page.click('.tb .unb'); await settle(400);
  const b0 = await box(), hd = await page.locator('.ugf .ugf-hd').boundingBox();
  must(Math.abs(b0.x - (b0.W - (b0.r - b0.x)) / 2) <= 1 && Math.abs(b0.y - (b0.H - (b0.b - b0.y)) / 2) <= 1, 'not centred: ' + JSON.stringify(b0));
  await page.mouse.move(hd.x + 160, hd.y + 20); await page.mouse.down(); await page.mouse.move(hd.x - 40, hd.y - 60, { steps: 5 }); await page.mouse.up(); await settle(100);
  const b1 = await box(); must(Math.abs(b1.x - (b0.x - 200)) <= 1 && Math.abs(b1.y - Math.max(8, b0.y - 80)) <= 1, `the head did not move it: ${JSON.stringify([b0, b1])}`);
  const hd2 = await page.locator('.ugf .ugf-hd').boundingBox();
  await page.mouse.move(hd2.x + 160, hd2.y + 20); await page.mouse.down(); await page.mouse.move(5000, 5000, { steps: 4 }); await page.mouse.up(); await settle(100);
  const b2 = await box(); must(b2.r <= b2.W - 8 + 1 && b2.b <= b2.H - 8 + 1, 'dragged out of the window: ' + JSON.stringify(b2));
  // a press in the search, on the rule sentence or on a list never moves it (the floating pickers' free-area drag is not this dialog's)
  for (const sel of ['.ugf .ugf-q input', '.ugf .ugf-rule', '.ugf .ugp-s[data-g="industry"] .ugp-list']) {
    const a = await box(), e = await page.locator(sel).boundingBox();
    await page.mouse.move(e.x + 20, e.y + 8); await page.mouse.down(); await page.mouse.move(e.x + 140, e.y + 20, { steps: 4 }); await page.mouse.up(); await settle(80);   // inside the dialog (a release outside is a click outside)
    const z = await box(); must(Math.abs(z.x - a.x) + Math.abs(z.y - a.y) < 1, `a press on ${sel} moved the dialog`);
  }
  for (const how of ['Escape', '×', 'Cancel']) {
    if (how !== 'Escape') { await page.click('.tb .unb'); await settle(300) }
    if (how === 'Escape') await page.keyboard.press('Escape'); else await page.click(how === '×' ? '.ugf [data-ugf="close"]' : '.ugf [data-ugf="cancel"]');
    await settle(150);
    must(!(await page.locator('.ugf').count()) && await page.evaluate(() => !!document.activeElement?.classList.contains('unb')) && await page.locator('.tb .unb[aria-expanded="false"]').count() === 1, `${how} did not close and give the focus back`);
  }
  // a press outside closes it; the button opens and closes it
  await page.click('.tb .unb'); await settle(300); await page.mouse.click(5, 300); await settle(150);
  must(!(await page.locator('.ugf').count()), 'a press outside did not close it');
  await page.click('.tb .unb'); await settle(300); must(await page.locator('.ugf').count() === 1 && await page.locator('.tb .unb[aria-expanded="true"]').count() === 1, 'the button did not open it');
  await page.click('.tb .unb'); await settle(200); must(!(await page.locator('.ugf').count()), 'the button did not close it');
  // Tab goes round inside the dialog
  await page.click('.tb .unb'); await settle(300);
  for (let i = 0; i < 80; i++) await page.keyboard.press('Tab');
  must(await page.evaluate(() => !!document.activeElement?.closest('.ugf')), 'Tab left the dialog');
  await page.keyboard.press('Escape'); await settle(100);
});

/* ---------- ST: a stock opened (the user 2026-12-06: "klik ticker ... lama munculnya chart") ---------- */
await step('ST1 a stock opened: its cards are drawn within 200 ms of its answer (the answer held back 400 ms here); the read starts on the press', async () => {
  await open(1440, 'light', { query: 'many=60&slow=400', wait: 1500 });
  const t = (await rows())[7];
  const ms = await page.evaluate(async t => {
    const td = document.querySelector(`#mt tr[data-t="${t}"] td:nth-child(3)`), t0 = performance.now();
    td.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await new Promise(r => setTimeout(r, 120));                       // the press held 120 ms
    td.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    while (!document.querySelector('#trap .lw-c canvas') || !(document.querySelector('#trap h3')?.textContent ?? '').startsWith(t)) { await new Promise(r => setTimeout(r, 5)); if (performance.now() - t0 > 5000) break }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  }, t);
  console.log('     ST1 ms', Math.round(ms));
  must(ms < 400 + 200, `the cards took ${Math.round(ms)} ms of which 400 the answer`);
  must((await calls()).stock >= 1, 'no read');
});

/* ---------- RF34 (round 5 U3; the user 2026-12-19 on the Terminal's Broker inventory window, UD487 C: "mulai dari 2018 saja agar
   tidak ada blank space merah spt terlampir"): the inventory card opens where its stock's close starts when its period starts
   before it, never on a stretch with no close; the sessions before stay reachable by a zoom out; Reset comes back to the first
   close; lots held before the first close are named on the date axis while out of view. Red on the base build (the close
   began right of the plot's left edge). ---------- */
const invState = host => page.evaluate(h => {
  const c = document.querySelector(h), sv = c?.querySelector(':scope > svg'); if (!sv) return null;
  const close = [...sv.querySelectorAll('path')].find(p => p.getAttribute('stroke') === 'var(--text)' && p.getAttribute('stroke-width') === '1.6');
  const m = close?.getAttribute('d')?.match(/^M([\d.]+),/), t = sv.querySelector('[data-inv-x]'), tb = t?.getBoundingClientRect(), b = sv.getBoundingClientRect();
  const rs = c.querySelector(':scope > .zrs');
  const lw = document.querySelector('#trap .tr-c')?._frame?.();
  return { closeX: m ? +m[1] : null, title: t?.textContent ?? '', titleIn: !!tb && tb.left >= b.left + 60 - 0.5 && tb.right <= b.right - 60 + 0.5, x0: sv.querySelector('[data-ax="x"]')?.textContent ?? '', reset: !!rs && !rs.hidden, home: +(c.dataset.home ?? -1), lwFrom: lw ? lw.from : null, n: lw ? lw.n : null };
}, host);
/** the Close and avg cost card opens at the same session (lw.ts closeStart): its view's first bar is the inventory chart's home */
const lwSame = (t, s) => { const want = s ? Math.max(0, s.n - 63, s.home) - 0.5 : NaN;   // the library keeps a view from the first bar at 0
  return s && s.lwFrom != null && (Math.abs(s.lwFrom - want) < 0.01 || (want < 0 && s.lwFrom >= want && s.lwFrom <= 0.01)) ? null : `${t}: the Close and avg cost card opens at ${s?.lwFrom}, its home ${s?.home} of ${s?.n}` };
const pickStock = async t => { await page.locator(`#mt tbody tr[data-t="${t}"] td:nth-child(3)`).click(); await settle(700); await page.evaluate(() => document.querySelector('#invc').scrollIntoView({ block: 'center' })); await settle(300) };
await step('RF34 the inventory card and the Close and avg cost card open where the close starts (a close later than the broker data, a stock listed inside the period), the older sessions a zoom out away, Reset back to the first close; a stock with its close from the start unchanged', async () => {
  await open(1440, 'light', { query: 'latep=AAAA:20&ipo=BBBB:15', wait: 1200 });
  const bad = [];
  // AAAA: closes from 20 sessions before its last, its broker rows from the period's start
  await pickStock('AAAA'); let s = await invState('#invc .icv');
  if (!s || Math.abs(s.closeX - 60) > 1) bad.push(`AAAA: the close starts at x ${s?.closeX}, not the plot's left edge (60)`);
  if (!/^Lots held before the first close \(/.test(s?.title) || !s.titleIn) bad.push(`AAAA: the date axis says "${s?.title}" (in its plot: ${s?.titleIn})`);
  if (s?.reset) bad.push('AAAA: Reset shows at the default view');
  if (!(s?.home > 0)) bad.push(`AAAA: no later home (${s?.home})`);
  const l1 = lwSame('AAAA', s); if (l1) bad.push(l1);
  await shot('rf34-latep-home');
  const p = await plotOf('#invc .icv');
  for (let i = 0; i < 12; i++) { await page.mouse.move(p.b.x + (p.L + p.R) / 2, p.b.y + (p.T + p.B) / 2); await page.mouse.wheel(0, 600); await page.waitForTimeout(60) }
  await settle(600); s = await invState('#invc .icv');
  if (!(s.closeX > 61)) bad.push(`AAAA zoomed out: the sessions before the first close did not come into view (close at x ${s.closeX})`);
  if (s.title !== 'Session date') bad.push(`AAAA zoomed out: the date axis says "${s.title}"`);
  if (!s.reset) bad.push('AAAA zoomed out: no Reset');
  if (s.reset) { await page.locator('#invc .icv > .zrs').click(); await settle(700); s = await invState('#invc .icv');
    if (Math.abs(s.closeX - 60) > 1 || s.reset) bad.push(`AAAA after Reset: the close at x ${s.closeX}, Reset ${s.reset ? 'shown' : 'hidden'}`) }
  // BBBB: listed 15 sessions before its last (no close and no lots before): from the first close, nothing to name
  await pickStock('BBBB'); s = await invState('#invc .icv');
  if (!s || Math.abs(s.closeX - 60) > 1 || s.title !== 'Session date' || s.reset || !(s.home > 0)) bad.push(`BBBB: ${JSON.stringify(s)}`);
  { const l = lwSame('BBBB', s); if (l) bad.push(l) }
  await shot('rf34-ipo-home');
  // CCCC: its close from the period's first session: the whole period as before
  await pickStock('CCCC'); s = await invState('#invc .icv');
  if (!s || Math.abs(s.closeX - 60) > 1 || s.title !== 'Session date' || s.reset || s.home !== 0) bad.push(`CCCC: ${JSON.stringify(s)}`);
  { const l = lwSame('CCCC', s); if (l) bad.push(l) }
  // the window opened from the card follows the same rule
  await pickStock('AAAA'); await page.click('#invc .fwx[data-fw="inv"]'); await settle(1000);
  s = await invState('.fw .icv');
  if (!s || Math.abs(s.closeX - 60) > 1 || !/^Lots held before the first close/.test(s.title)) bad.push(`the window: ${JSON.stringify(s)}`);
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/* ---------- IV: who holds the inventory (UD142, the user 2026-12-06): ten layers, the Corr. column, the legend's place ---------- */
/** the legend's box and the "Session date" axis title's box of the inventory chart in `host`; the plot's left edge */
const invGeo = host => page.evaluate(h => {
  const el = document.querySelector(h); if (!el) return null;
  const sv = el.querySelector('.icv > svg') ?? el.querySelector('svg'), t = [...(sv?.querySelectorAll('text') ?? [])].find(x => x.textContent === 'Session date');
  const lg = el.querySelector('.xlg'), r = x => { const b = x.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom } };
  const first = lg?.querySelector('.xlg-i .xlg-sw');
  return t && lg ? { lg: r(lg), first: first ? r(first) : null, ax: r(t), plot: r(sv), plotL: sv.getBoundingClientRect().left + 60, items: lg.querySelectorAll('.xlg-i').length } : null;
}, host);
const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
// EXEC-UI-CONSISTENCY decision 10 (the user 2026-12-12: "10 OK"): the legend above the chart (shared/legend.ts), its first
// swatch at the plot's left edge
for (const w of [1440, 1000, 390]) await step(`IV1 the inventory card and window at ${w} px: ten layers and Other, the legend above the chart from the plot's left edge`, async () => {
  await open(w, 'light', { query: 'many=40', wait: 1200 });
  await page.evaluate(() => document.querySelector('#invc').scrollIntoView()); await settle(200);
  const c = await invGeo('#invc');
  must(c && c.items === 12, `the card's legend holds ${c?.items} items (10 layers, Other, Close)`);
  must(apart(c.lg, c.ax) && c.lg.b <= c.plot.t + 1, `the card's legend is not above the chart: ${JSON.stringify(c)}`);
  must(Math.abs(c.first.l - c.plotL) <= 2, `the card's legend does not start at the plot's left edge: ${c.first.l} vs ${c.plotL}`);
  if (w === 1440) await shot('iv1-card');
  await page.click('#invc .fwx[data-fw="inv"]'); await settle(1000);
  const g = await invGeo('.fw .fw-l');
  must(g && apart(g.lg, g.ax) && g.lg.b <= g.plot.t + 1, `the window's legend is not above the chart: ${JSON.stringify(g)}`);
  must(Math.abs(g.first.l - g.plotL) <= 2, `the window's legend does not start at the plot's left edge: ${g.first.l} vs ${g.plotL}`);
  const over = await page.evaluate(() => [...document.querySelectorAll('.fw .fw-k .g')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 }).length + (document.documentElement.scrollWidth > innerWidth + 1 ? 1 : 0));
  must(!over, 'the window\'s strip is past the window\'s edge');
  await shot(`iv1-window-${w}`);
});
await step('IV2 the Corr. column: from −1 to +1 or —, sorted by a click; the window\'s holders the same; a tooltip in words', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const vals = () => page.$$eval('#invc .ilr .crc b', b => b.map(x => x.textContent === '—' ? null : +x.textContent.replace('−', '-')));
  const v0 = await vals();
  must(v0.length > 5 && v0.every(v => v === null || (v >= -1 && v <= 1)), 'the Corr. values: ' + v0.join(' '));
  must(/bought on the days the price rose/.test(await page.getAttribute('#invc .ilh [data-s="corr"]', 'title')), 'no tooltip in words');
  await page.click('#invc .ilh [data-s="corr"]'); await settle(300);
  const v1 = (await vals()).filter(v => v !== null);
  must(v1.every((v, i) => !i || v1[i - 1] >= v), 'not sorted by Corr. (highest first): ' + v1.join(' '));
  await shot('iv2-corr-sorted');
  await page.click('#invc .fwx[data-fw="inv"]'); await settle(1000);
  await page.click('.fw table[data-tb="invH"] th[data-k="corr"]'); await settle(300);
  const h = (await page.$$eval('.fw table[data-tb="invH"] tbody tr[data-id] .crc b', b => b.map(x => x.textContent === '—' ? null : +x.textContent.replace('−', '-')))).filter(v => v !== null);
  must(h.length > 5 && (h.every((v, i) => !i || h[i - 1] >= v) || h.every((v, i) => !i || h[i - 1] <= v)), 'the window\'s holders are not sorted by Corr.: ' + h.join(' '));
});
await step('IV3 the inventory window (revision 2026-12-06): Stock, Period, Investor, Add to the layers, Remove all brokers; ten layers; no sessions table; the Corr. a number without a bar', async () => {
  await open(1440, 'light', { query: 'many=40', hash: '', wait: 1200 });
  await page.click('#invc .fwx[data-fw="inv"]'); await settle(1000);
  const layers = () => page.evaluate(() => document.querySelectorAll('.fw .icv path[data-lk]:not([data-lk="OTHER"])').length);
  must(await layers() === 10, `${await layers()} layers`);
  must(!(await page.locator('.fw [data-w]').count()), 'the window still offers its own count, least share or ranking');
  must(!(await page.locator('.fw table[data-tb="inv"]').count()), 'the window still holds the sessions table');
  must(!(await page.locator('.fw .fw-k .seg[data-f="st"], .fw .fw-k .seg[data-f="beh"], .fw .fw-k .pkb[data-pk="brk"]').count()), 'the strip shows Show, Behaviour or Broker');
  for (const f of ['per', 'typ']) must(await page.locator(`.fw .fw-k .seg[data-f="${f}"]`).count() === 1, `no ${f} on the strip`);
  must(await page.locator('.fw .fw-k .fw-sq').count() === 1 && await page.locator('.fw .fw-dtools .fw-wsx').count() === 1 && await page.locator('.fw .fw-dtools .pkb[data-pl="inv"]').count() === 1, 'no Stock on the strip, or no Add to the layers and Remove all brokers beside the holders\' title');
  // the title and its buttons on one row (the user 2026-12-06), the room shared evenly between the columns
  const row1 = await page.evaluate(() => { const t = document.querySelector('.fw .fw-dt').getBoundingClientRect(), b = document.querySelector('.fw .fw-dtools').getBoundingClientRect(); return b.top < t.bottom });
  must(row1, 'the holders\' buttons are not on the title\'s row');
  const gaps = await page.evaluate(() => [...document.querySelectorAll('.fw table[data-tb="invH"] thead th')].map(th => th.getBoundingClientRect().width));
  must(Math.max(...gaps) - Math.min(...gaps) < 60, `the holders' columns are not evenly spaced: ${gaps.map(Math.round).join(' ')}`);
  must(!(await page.locator('.crb').count()), 'a Corr. bar is drawn (dropped 2026-12-06)');
  // a broker added: a layer while the window is open
  const small = await page.evaluate(() => [...document.querySelectorAll('.fw table[data-tb="invH"] tbody tr[data-id]')].map(r => r.dataset.id).pop());
  await page.click('.fw .pkb[data-pl="inv"]'); await settle(200);
  await page.locator(`.pk.pkf .pk-l input[value="${small}"]`).check(); await page.click('.pk.pkf .pk-ok'); await settle(500);
  must(new RegExp(`Layers \\+ ${small}`).test(await text('.fw .pkb[data-pl="inv"]')) && !(await page.locator('.fw .tkq-c').count()), 'the broker added is not named on the button, or a chip is drawn');
  must(await page.locator(`.fw .icv path[data-lk="${small}"]`).count() === 1, `${small} added is not a layer`);
  await shot('iv3-window');
});

/* ---------- WF: a filter strip in every expanded window (UD142) ---------- */
await step('WF1 each window\'s filters are its own: the window takes them, the page does not; the next window starts from the page\'s', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  const KEEP = { trap: ['per', 'typ'], inv: ['per', 'typ'], depth: ['per', 'typ'] }, DROP = ['st', 'beh', 'acc'];
  for (const [fw, f, v] of [['trap', 'typ', 'F'], ['inv', 'per', '1M'], ['depth', 'typ', 'D']]) {
    await page.click(`.fwx[data-fw="${fw}"]`); await settle(1000);
    for (const x of KEEP[fw]) must(await page.locator(`.fw .fw-k .seg[data-f="${x}"]`).count() === 1, `${fw}: no ${x} on the strip`);
    for (const x of DROP) must(!(await page.locator(`.fw .fw-k .seg[data-f="${x}"]`).count()), `${fw}: ${x} is on the strip`);
    must(!(await page.locator('.fw .fw-k .pkb[data-pk="brk"], .fw .fw-k .unq').count()), `${fw}: Broker or Universe still on the strip`);
    must(!/page/.test(await text('.fw .fw-k')), `${fw}: the strip still names the page`);
    await page.click(`.fw .fw-k .seg[data-f="${f}"] button[data-v="${v}"]`); await settle(800);
    must(await page.locator(`.fw .fw-k .seg[data-f="${f}"] button[data-v="${v}"].on`).count() === 1, `${fw}: the window did not take ${f}=${v}`);
    must(!(await page.locator(`.tb .seg[data-f="${f}"] button[data-v="${v}"].on`).count()), `${fw}: the page took ${f}=${v}`);
    if (fw === 'trap') { must(/Foreign/.test(await text('.fw .xw-s')), 'the cost window did not follow Investor Foreign'); await shot('wf1-trap-strip') }
    await page.click('.fw .xw-x'); await settle(300);
  }
});
await step('WF2 the cost window: the broker search and Brokers beside the table\'s title; Brokers picks the list and Clear empties it', async () => {
  await open(1440, 'light', { wait: 1200 });
  await page.click('#trap .fwx[data-fw="trap"]'); await settle(1000);
  must(await page.locator('.fw .fw-dtools .fw-q input').count() === 1 && await page.locator('.fw .fw-dtools .pkb[data-pl="ws"]').count() === 1, 'no search or Brokers beside the title');
  must(!(await page.locator('.fw .fw-k .fw-bq, .fw .fw-k .fw-wsx, .fw .fw-grp').count()), 'the strip still holds the broker list, Remove all brokers or the group pills');
  const n0 = await page.$$eval('.fw table[data-tb="trap"] tbody tr[data-id]:not(.hid)', r => r.length);
  const k = await page.$eval('.fw table[data-tb="trap"] tbody tr[data-id]', r => r.dataset.id);
  await page.fill('.fw .fw-dtools .fw-q input', k); await settle(200);
  const n1 = await page.$$eval('.fw table[data-tb="trap"] tbody tr[data-id]:not(.hid)', r => r.map(x => x.dataset.id));
  must(n1.length >= 1 && n1.length < n0 && n1.every(x => x.includes(k)), `the broker search: ${n1.join(' ')} of ${n0}`);
  await page.fill('.fw .fw-dtools .fw-q input', ''); await settle(200);
  await page.click('.fw .pkb[data-pl="ws"]'); await settle(200);
  await page.click('.pk.pkf .pk-clr'); await page.click('.pk.pkf .pk-ok'); await settle(500);
  must(/No broker chosen/.test(await text('.fw .fw-wse')) && /None/.test(await text('.fw .pkb[data-pl="ws"]')), 'Clear did not empty the list');
  await page.click('.fw .pkb[data-pl="ws"]'); await settle(200);
  await page.locator('.pk.pkf .pk-all').check(); await page.click('.pk.pkf .pk-ok'); await settle(500);
  must(/All/.test(await text('.fw .pkb[data-pl="ws"]')) && await page.locator('.fw table[data-tb="trap"] tbody tr[data-id]').count() === n0, 'Select all did not bring every broker back');
});
await step('BP1 the shared broker picker (UD162): a press on a broker picks both investor types, a class replaces the picks, Broker All clears', async () => {
  await open(1440);
  await page.click('.tb .seg[data-f="brk"] button[data-v="sel"]'); await settle(200);
  must(await page.locator('.bpk .bpk-c').count() === 5, 'not None plus the four classes: ' + await page.locator('.bpk .bpk-c').count());
  must(/Institutional-heavy 3/.test(await text('.bpk .bpk-cls')), 'the class count is not shown: ' + await text('.bpk .bpk-cls'));
  // UD188 (UD165 b undone, the user 2026-12-10: "tidak ada logic yang membuat dia di grayed out"): every switch on offer
  must(!(await page.locator('.bpk .bpk-sd[disabled], .bpk .bpk-nm[disabled]').count()) && !/Greyed/.test(await text('.bpk .bpk-sel')), 'a switch is greyed, or the greyed note is back');
  await page.click('.bpk .bpk-nm[data-both="XB"]'); await page.click('.bpk .bpk-sd[data-code="XC"][data-s="F"]'); await settle(100);
  const pressed = await page.evaluate(() => [...document.querySelectorAll('.bpk .bpk-sd[aria-pressed="true"]')].map(b => b.dataset.code + b.dataset.s).join(','));
  must(pressed === 'XBD,XBF,XCF', 'a press on the broker did not switch both types: ' + pressed);
  await shot('bp1-picks');
  await page.click('.bpk .bpk-c[data-cls="niche"]'); await settle(100);
  must(/replaced by the class/.test(await text('.bpk .bpk-sel')) && !(await page.locator('.bpk .bpk-chips').count()), 'the class did not replace the picks');
  must(!/XD|XH/.test(await text('.bpk .bpk-sel')), 'the class reveals its brokers');
  await page.click('.bpk .bpk-card .bpk-sd[data-cs="D"]'); await settle(100);
  await shot('bp1-class');
  await page.click('.bpk [data-apply]'); await settle(1200);
  must(/Chosen · Niche · Foreign/.test(await text('.tb .seg[data-f="brk"] button[data-v="sel"]')), await text('.tb .seg[data-f="brk"]'));
  await page.click('.tb .seg[data-f="brk"] button[data-v="all"]'); await settle(1000);
  must(await page.locator('.tb .seg[data-f="brk"] button[data-v="all"][aria-checked="true"]').count() === 1 && !(await page.locator('.tb .seg[data-f="typ"] button[disabled]').count()), 'All did not clear the brokers, or Investor type stayed greyed');
  // a phone: the picker fits the screen
  await open(390);
  await page.click('.tb .seg[data-f="brk"] button[data-v="sel"]'); await settle(250);
  const fit = await page.evaluate(() => { const r = document.querySelector('.bpk')?.getBoundingClientRect(); return !!r && r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5 });
  must(fit, 'the picker runs past a phone screen');
  await shot('bp1-phone');
  await page.keyboard.press('Escape'); await settle(100);
  must(!(await page.locator('.bpk').count()), 'Escape left the picker open');
});
await step('BP3 UD188: the Chosen pill short whatever is chosen (the whole list on its hover); a broker chosen without a trade or a position in the period named on the toolbar once read', async () => {
  await open(1440, 'light', { query: 'quiet=XJ' });
  await page.click('.tb .seg[data-f="brk"] button[data-v="sel"]'); await settle(200);
  must(!(await page.locator('.bpk .bpk-nm[data-both="XJ"][disabled]').count()), 'XJ is greyed');
  for (const b of ['XB', 'XC', 'XJ']) await page.click(`.bpk .bpk-nm[data-both="${b}"]`);
  await page.click('.bpk .bpk-sd[data-code="XC"][data-s="D"]'); await settle(100);
  await page.click('.bpk [data-apply]'); await settle(1500);
  const pill = page.locator('.tb .seg[data-f="brk"] button[data-v="sel"]');
  must(await pill.textContent() === 'Chosen · XB +2', 'the pill: ' + await pill.textContent());
  must(await pill.getAttribute('title') === 'XB · Domestic + Foreign, XC · Foreign, XJ · Domestic + Foreign', 'the hover: ' + await pill.getAttribute('title'));
  must(/No trade or position in this period: XJ · Domestic \+ Foreign\./.test(await text('.tb .nt')), 'no note for XJ: ' + await text('.tb'));
  await shot('bp3-quiet');
  await page.click('.tb .seg[data-f="brk"] button[data-v="all"]'); await settle(800);
  must(!(await page.locator('.tb .nt').count()) || !/No trade or position/.test(await text('.tb .nt')), 'the note stayed after All');
});
await step('WF3 the depth window at 1600 px (the user\'s screen): Period, Investor and Top N on the strip; Broker and Universe beside the list\'s title on its row', async () => {
  await open(1600, 'light', { query: 'many=40', wait: 1200 });
  await page.click('#depth .fwx'); await settle(1000);
  must(await page.locator('.fw .fw-k .seg[data-f="per"]').count() === 1 && await page.locator('.fw .fw-k .seg[data-f="typ"]').count() === 1 && /Top 30/.test(await text('.fw .fw-k')), 'Period, Investor or Top N missing on the strip');
  must(await page.locator('.fw .fw-dtools .seg[data-f="brk"]').count() === 1 && await page.locator('.fw .fw-dtools .unq').count() === 1, 'Broker or Universe not beside the list\'s title');
  const row1 = await page.evaluate(() => { const t = document.querySelector('.fw .fw-r .fw-dt').getBoundingClientRect(), b = document.querySelector('.fw .fw-r .fw-dtools').getBoundingClientRect(); return { ok: b.top < t.bottom, t: [t.top, t.bottom], b: b.top, w: innerWidth } });
  must(row1.ok, 'the list\'s filters are not on the title\'s row: ' + JSON.stringify(row1));
  await shot('wf3-depth-head');
});

/* ---------- WP: one selected pill (the user 2026-12-06: the window strips' pressed pill was white, the page bar's black) ---------- */
await step('WP1 a pressed pill looks the same on the page bar, the cards and every window strip', async () => {
  await open(1440, 'light', { wait: 1200 });
  const bg = q => page.evaluate(s => { const b = document.querySelector(s); return b ? getComputedStyle(b).backgroundColor : null }, q);
  const bar = await bg('.tb .seg button.on');
  must(bar && bar === await bg('#depth .pctl .seg button.on'), `the card's Top N pill differs from the bar's: ${bar}`);
  for (const fw of ['trap', 'inv', 'depth']) {
    await page.click(`.fwx[data-fw="${fw}"]`); await settle(900);
    const w = await bg('.fw .fw-k .seg button.on');
    must(w === bar, `${fw}: the strip's pressed pill is ${w}, the bar's ${bar}`);
    await page.click('.fw .xw-x'); await settle(300);
  }
  await page.evaluate(() => { location.hash = '#/stock/AAAA' }); await settle(1500);
  must(await bg('.fw .fw-k .wper button.on') === bar && await bg('.fw .fw-tf .seg button.on') === bar, 'the stock window\'s pressed pills differ from the bar\'s');
});

/* ---------- TH: the theme changed while the page is open (ERRORS M607) ---------- */
await step('TH1 light, dark, light: the cost card\'s chart and an open window\'s chart follow the theme each time', async () => {
  await open(1440, 'light', { wait: 1200 });
  const px = q => page.evaluate(s => { const c = document.querySelector(s); if (!c) return null; const d = c.getContext('2d').getImageData(4, 4, 1, 1).data; return d[0] + d[1] + d[2] }, q);
  const flip = async t => { await page.evaluate(t => { localStorage.setItem('edge-auth-monitor-theme', t); dispatchEvent(new StorageEvent('storage', { key: 'edge-auth-monitor-theme' })) }, t); await settle(900) };
  must(await px('#trap .lw-c canvas') > 600, 'the light card is not light');
  await flip('dark'); must(await px('#trap .lw-c canvas') < 150, `dark: the cost card's chart stayed light (${await px('#trap .lw-c canvas')})`);
  await flip('light'); must(await px('#trap .lw-c canvas') > 600, `light again: the cost card's chart stayed dark (${await px('#trap .lw-c canvas')})`);
  await page.click('#trap .fwx[data-fw="trap"]'); await settle(1000);
  await flip('dark'); must(await px('.fw .lw-c canvas') < 150, 'dark: the window\'s chart stayed light');
  await flip('light'); must(await px('.fw .lw-c canvas') > 600 && await px('#trap .lw-c canvas') > 600, 'light again: a chart stayed dark');
  await shot('th1-light-again');
});

/* ---------- WK: a picker opened in a window (the user 2026-12-06, image 120: it ran past the window's edge and the window
   moved; image 119: no border for a set Broker) ---------- */
for (const w of [1440, 1000, 390]) await step(`WK1 at ${w} px every picker of a window opens centred and whole, the window unmoved; a set Broker keeps the plain border`, async () => {
  await open(w, 'light', { query: 'many=40', wait: 1200 });
  const inView = () => page.evaluate(() => { const r = document.querySelector('.pk.pkf, .bpk')?.getBoundingClientRect(); return !!r && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 });
  const fwScroll = () => page.evaluate(() => { const f = document.querySelector('.fw'); return f ? f.scrollLeft + f.scrollTop + [...f.querySelectorAll('*')].reduce((s, e) => s + (getComputedStyle(e).overflow === 'hidden' ? e.scrollLeft : 0), 0) : 0 });
  for (const [fw, btn] of [['trap', '.pkb[data-pl="ws"]'], ['depth', '.seg[data-f="brk"] button[data-v="sel"]'], ['inv', '.pkb[data-pl="inv"]']]) {
    await page.click(`.fwx[data-fw="${fw}"]`); await settle(900);
    await page.click(`.fw ${btn}`); await settle(250);
    must(await inView(), `${fw}: the picker is not whole in view`);
    must(await fwScroll() === 0, `${fw}: the window moved under the picker`);
    if (fw === 'depth') {
      await page.locator('.bpk .bpk-nm').first().click(); await page.click('.bpk [data-apply]'); await settle(700);
      must(await page.locator('.fw .seg[data-f="brk"] button[data-v="sel"][aria-checked="true"]').count() === 1 && await page.locator('.tb .seg[data-f="brk"] button[data-v="all"][aria-checked="true"]').count() === 1, 'the window\'s Broker is not Chosen, or the page\'s changed with it');
      if (w === 1440) await shot('wk1-depth-set');
      await page.click('.fw .seg[data-f="brk"] button[data-v="all"]'); await settle(600);
    } else { await page.keyboard.press('Escape'); await settle(200) }
    await page.click('.fw .xw-x'); await settle(300);
  }
});

/* ---------- WS: a window's working set of brokers (the user 2026-12-06: "opsi untuk remove all broker ... start from
   scratch"): the stock window, the cost window, the inventory window; not the depth window ---------- */
/** two broker-sides picked in a window's working-set picker (centred, Apply) */
const addTwo = async () => {
  await page.click('.fw .pkb[data-pl="ws"]'); await settle(200);
  must(await page.locator('.pk.pkf').count() === 1, 'the working set\'s picker did not open');
  for (let i = 0; i < 2; i++) await page.locator('.pk.pkf .pk-l .pk-list input').nth(i).check();
  await page.click('.pk.pkf .pk-ok'); await settle(500);
};
const wsRun = async (name, rowsSel) => {
  await page.click('.fw .fw-wsx'); await settle(400);
  must(/No broker chosen/.test(await text('.fw .fw-wse')) && /None/.test(await text('.fw .pkb[data-pl="ws"]')), `${name}: no empty state`);
  await shot(`ws-${name}-empty`);
  await addTwo();
  must(/,/.test(await text('.fw .pkb[data-pl="ws"]')) && await page.locator(rowsSel).count() === 2, `${name}: two brokers added show ${await page.locator(rowsSel).count()}`);
  await shot(`ws-${name}-two`);
  await page.click('.fw .fw-wsa'); await settle(500);
  must(await page.locator('.fw .fw-wsx').count() === 1 && await page.locator(rowsSel).count() > 2, `${name}: All brokers did not come back`);
};
/** a window's Brokers emptied with Clear (the cost and stock windows, decision A) */
const clearBrokers = async () => { await page.click('.fw .pkb[data-pl="ws"]'); await settle(200); await page.click('.pk.pkf .pk-clr'); await page.click('.pk.pkf .pk-ok'); await settle(500) };
await step('WS1 the stock window: Brokers emptied, the empty state, two brokers picked (its rows and its lots pane), Select all', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  await clearBrokers();
  must(/No broker chosen/.test(await text('.fw .fw-wse')), 'no empty state');
  await addTwo();
  const keys = await page.$$eval('.fw table[data-tb="stockL"] tbody tr[data-id]', r => r.map(x => x.dataset.id));
  const pt = await text('.fw .lw-pt');
  must(keys.length === 2 && keys.every(k => pt.includes(k)) && /^Net lots per session/.test(pt), 'the rows or the lots pane do not hold the two brokers: ' + keys.join(' ') + ' / ' + pt);
  await page.click('.fw .pkb[data-pl="ws"]'); await settle(200); await page.locator('.pk.pkf .pk-all').check(); await page.click('.pk.pkf .pk-ok'); await settle(500);
  must(/All/.test(await text('.fw .pkb[data-pl="ws"]')) && await page.locator('.fw table[data-tb="stockL"] tbody tr[data-id]').count() > 2, 'Select all did not bring every broker back');
});
await step('WS2 the inventory window: Remove all brokers, the empty state, two brokers added, All brokers; the depth window has none', async () => {
  await open(1440, 'light', { query: 'many=40', wait: 1200 });
  await page.click('#invc .fwx[data-fw="inv"]'); await settle(1000);
  await wsRun('inv', '.fw table[data-tb="invH"] tbody tr[data-id]');
  must(await page.locator('.fw .icv path[data-lk]:not([data-lk="OTHER"])').count() > 2, 'the inventory window lost its layers after All brokers');
  await page.click('.fw .xw-x'); await settle(300);
  await page.click('#depth .fwx'); await settle(900);
  must(!(await page.locator('.fw .fw-wsx').count()), 'the depth window offers Remove all brokers');
});

/* ---------- TZ: the inventory chart (handoff 1A + 1C) ---------- */
await step('TZ1 the inventory chart: three chips, the wheel zooms the dates, a layer click selects, the legend hides', async () => {
  await open();
  const s = await plotOf('#invc .icv'), mx = s.b.x + (s.L + s.R) / 2, my = s.b.y + s.B - 6;
  await page.mouse.move(mx, my); await settle(100);
  must(await page.locator('#invc .icv .axh .axb').count() === 3, `chips: ${await page.locator('#invc .icv .axh .axb').count()}`);
  must(await page.locator('#invc .icv .ctip').evaluate(t => t.style.display) === 'block', 'no tooltip');
  await page.mouse.wheel(0, -300); await settle(200);
  must(await page.locator('#invc .icv .zrs:not([hidden])').count() === 1, 'Reset zoom not shown after the wheel');
  await page.click('#invc .icv .zrs'); await settle(200);
  await page.mouse.click(mx, my); await settle(400);
  must(await page.locator('#invc .ilr.on').count() === 1, 'a layer click selected no broker');
  await page.click('#invc .xlg-i[data-k="CLOSE"]'); await settle(300);
  must(await page.locator('#invc .xlg-i[data-k="CLOSE"][aria-pressed="false"]').count() === 1 && !(await page.locator('#invc .icv text[data-ax="yr"]').count()), 'hiding Close kept its axis');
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
  // EXEC-UI-CONSISTENCY 3A (C6): the first Escape clears the pinned row, the second closes the window
  await page.keyboard.press('Escape'); await settle(300);
  must(await page.locator('.fw').count() === 1 && !(await page.locator('.fw table[data-tb="trap"] tbody tr.on').count()), 'the first Escape did not clear the pin, or closed the window');
  await page.keyboard.press('Escape'); await settle(300);
  must(!(await page.locator('.fw').count()), 'Escape left the window');
  must(await page.evaluate(() => document.activeElement?.classList.contains('fwx')), 'the focus did not return to the expand button');
});
await step('W2 the inventory window applies the card\'s hidden layers and its legend toggles them (D-15)', async () => {
  await open();
  await page.click('#invc .xlg-i[data-k="CLOSE"]'); await settle(300);
  await page.click('#invc .fwx'); await settle(700);
  must(await page.locator('.fw .xlg-i[data-k="CLOSE"][aria-pressed="false"]').count() === 1, 'the window shows the hidden Close');
  await page.click('.fw .xlg-i[data-k="CLOSE"]'); await settle(400);
  must(await page.locator('.fw .xlg-i[data-k="CLOSE"][aria-pressed="true"]').count() === 1, 'the window legend does not toggle');
  await page.click('.fw table[data-tb="invH"] tbody tr[data-id] >> nth=1'); await settle(400);
  must(await page.locator('.fw table[data-tb="invH"] tbody tr.on').count() === 1, 'a holder\'s row did not select its layer');
  // UD154: the window's layers (Close shown again, a layer selected) go with it; the card keeps its own (Close hidden,
  // no layer selected). EXEC-UI-CONSISTENCY 3A: the first Escape clears the selected layer, the second closes the window
  await page.keyboard.press('Escape'); await settle(400);
  must(await page.locator('.fw').count() === 1 && !(await page.locator('.fw table[data-tb="invH"] tbody tr.on').count()), 'the first Escape did not clear the layer, or closed the window');
  await page.keyboard.press('Escape'); await settle(400);
  must(await page.locator('#invc .xlg-i[data-k="CLOSE"][aria-pressed="false"]').count() === 1, 'the window\'s Close shown again reached the card');
  must(!(await page.locator('#invc .ilr.on').count()), 'the window\'s selected layer reached the card');
  await shot('w2-card-after-window');
});
await step('W3 the depth window: search, a row marks its stock in the window (the page unchanged), the window stays', async () => {
  await open();
  await page.click('#depth .fwx'); await settle(700);
  await page.fill('.fw .fw-q input', 'zzzz'); await settle(150);
  must(/No stock matches/.test(await text('.fw .fw-qn')), 'no no-match row');
  await page.fill('.fw .fw-q input', ''); await settle(150);
  const t = await page.locator('.fw table[data-tb="depth"] tbody tr[data-id] >> nth=1').getAttribute('data-id');
  const before = await pageSel();
  await page.click(`.fw table[data-tb="depth"] tbody tr[data-id="${t}"]`); await settle(500);
  must(await page.locator(`.fw table[data-tb="depth"] tr.on[data-id="${t}"]`).count() === 1 && await pageSel() === before && await page.locator('.fw').count() === 1, 'the row did not mark its stock in the window alone');
});
await step('W4 the stock window: #/stock/<ticker> in any case (D-09), the address while open, its own period, bars and the day detail', async () => {
  await open(1440, 'light', { hash: '#/stock/cccc', wait: 1200 });
  must(await page.locator('.fw.fw-full').count() === 1, 'the address did not open the window');
  must((await text('.fw .xw-t')).startsWith('CCCC'), await text('.fw .xw-t'));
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
  // Escape with a pin: the pins go, the window stays (the lots pane back to the group, the user 2026-12-06); again: it closes
  await page.keyboard.press('Escape'); await settle(300);
  must(await page.locator('.fw').count() === 1 && !(await page.locator('.fw table[data-tb="stockL"] tbody tr.on').count()), 'Escape did not clear the pins first');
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
  const v0 = await viewOf('.fw .fw-c1');
  await page.mouse.down(); await page.mouse.move(x + 120, y, { steps: 6 }); await page.mouse.up(); await settle(700);
  must(!(await page.locator('.rs-ov').count()), 'the picker stayed');
  must(await page.locator('.fw .wper button[data-v="CUS"].on').count() === 1, 'the window is not on its Custom period');
  must(new RegExp('^' + crossDate).test(await text('.fw .fw-pv')), `the period starts ${await text('.fw .fw-pv')}, not on ${crossDate}`);
  // RF3 (UD400 "1B"): the window's chart stays where the reader had it; Reset zoom shows and frames the new period
  const v1 = await viewOf('.fw .fw-c1');
  must(sameView(v0, v1), `the window's chart moved: ${JSON.stringify(v0)} -> ${JSON.stringify(v1)} (RF3)`);
  if (SHOTS) await page.locator('.fw .fw-c1').screenshot({ path: join(SHOTS, 'rf3_window_after.png') });
  must(await page.locator('.fw .fw-c1 .lw-rs:not([hidden])').count() === 1, 'Reset zoom is not shown after the Alt+B pick (RF3)');
  await page.click('.fw .fw-c1 .lw-rs'); await settle(900);
  must(!sameView(v1, await viewOf('.fw .fw-c1')) && await page.locator('.fw .fw-c1 .lw-rs[hidden]').count() === 1, 'Reset zoom did not frame the new period (RF3)');
  // a period button frames its period as before (UD400 B): no kept view, Reset zoom hidden
  await page.click('.fw .wper button[data-v="6M"]'); await settle(700);
  must(await page.locator('.fw .fw-c1 .lw-rs[hidden]').count() === 1, 'the 6M button left a kept view (RF3, UD400 B)');
  await page.keyboard.press('Alt+KeyB'); await settle(150); await page.keyboard.press('Escape'); await settle(150);
  must(!(await page.locator('.rs-ov').count()) && await page.locator('.fw').count() === 1, 'Escape closed the window behind the picker');
});
await step('W6 the live site: the stock window says it shows one year', async () => {
  await open(1440, 'light', { query: 'site=live&lab=0', hash: '#/stock/BBBB', wait: 1200 });
  must(/one year/.test(await text('.fw .fw-tbn')), await text('.fw .fw-tbn'));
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

/* ---------- CK: the fix round of check C1207 (2026-12-07) ---------- */
const view = () => page.evaluate(() => ({ rows: document.querySelectorAll('#mt tbody tr[data-t]').length, pend: !!document.querySelector('#mt.pend'),
  head: document.querySelector('#stk .ttl-s')?.textContent ?? '', rail: document.querySelector('.crl[data-c="stocks"] .rc')?.textContent ?? '',
  dots: document.querySelector('#sc')?.__drawn?.dots.length ?? 0, trap: document.querySelector('#trap .card-h h3')?.textContent ?? '', nt: document.querySelector('.tb .nt')?.textContent ?? '',
  sel: document.querySelector('#mt tbody tr.on')?.dataset.t ?? null }));
await step('CK1 C1207-H02, H04: while a period is read the table, the scatter and the cards keep their figures, marked pending, with the selection; then the new ones, the selection kept', async () => {
  await open(1440, 'light', { query: 'fileslow=700', wait: 1800 });
  const r = await rows(); await page.click(`#mt tr[data-t="${r[2]}"] td:nth-child(3)`); await settle(300);
  const t = await sel();
  await page.click('.tb .seg[data-f="per"] button[data-v="1M"]'); await settle(200);
  const mid = await view();
  must(mid.rows > 0 && mid.pend && /^Showing 3M \(\d+ stocks\) while 1M is read/.test(mid.head) && mid.rail !== '0' && mid.dots > 0 && !/No stock selected/.test(mid.trap) && mid.sel === t,
    'while 1M was read: ' + JSON.stringify(mid));
  must(/while 1M is read/.test(mid.nt), 'no status line while 1M is read: ' + mid.nt);
  await shot('ck1-pending');
  await settle(1200);
  const end = await view();
  must(!end.pend && /in 1M/.test(end.head) && end.sel === t && !end.nt, `after 1M: ${JSON.stringify(end)} (selected ${t} before)`);
});
await step('CK2 C1207-H02: a filter that leaves no row keeps the selection, which comes back with the rows', async () => {
  await open(1440);
  const r = await rows(); await page.click(`#mt tr[data-t="${r[3]}"] td:nth-child(3)`); await settle(300);
  const t = await sel();
  // the Universe filter: a sector AND an industry of another sector leave no stock (the beta's case: Accumulation "Net buy"
  // at the default filters)
  await page.click('.tb .unb'); await settle(200);
  await page.locator('.pku input[value="sector:Financials"]').check(); await page.locator('.pku input[value="industry:Coal"]').check(); await settle(100);
  await page.click('.pku [data-ugf="apply"]'); await settle(600);
  must(!(await rows()).length, 'the filter left rows');
  await page.click('.tb .unx'); await settle(600);
  must((await rows()).length > 0 && (await sel()) === t, `after a filter with no row and its clear the selection is ${await sel()}, not ${t}`);
});
await step('CK3 C1207-H03: a Custom period being computed never says 0 stocks; the figures shown are kept, marked pending', async () => {
  await open(1440, 'light', { query: 'fileslow=1200', wait: 2200 });
  await page.click('.seg[data-f="per"] button[data-v="CUS"]'); await settle(150);
  const [a, b] = await page.locator('.cusp input').all();
  await a.fill('2026-09-01'); await b.fill('2026-10-15'); await page.click('.cusp [data-a="ok"]'); await settle(300);
  const mid = await view();
  must(mid.rows > 0 && mid.pend && /^Showing 3M \(\d+ stocks\) while 1 Sep – 15 Oct is read/.test(mid.head) && mid.rail !== '0' && !/^0 stocks/.test(mid.head), 'while the Custom period was computed: ' + JSON.stringify(mid));
  await settle(1800);
  const end = await view();
  must(!end.pend && end.rows > 0 && /in 1 Sep – 15 Oct/.test(end.head), 'after the Custom period: ' + JSON.stringify(end));
});
await step('CK4 C1207-H04: the depth window keeps its list and scatter, marked pending, while its own period is read', async () => {
  await open(1440, 'light', { query: 'fileslow=700', wait: 1800 });
  await page.click('#depth .fwx[data-fw="depth"]'); await settle(600);
  const n0 = await page.locator('.fw table[data-tb="depth"] tbody tr[data-id]').count();
  await page.click('.fw .fw-k .seg[data-f="per"] button[data-v="1M"]'); await settle(200);
  const mid = await page.evaluate(() => ({ rows: document.querySelectorAll('.fw table[data-tb="depth"] tbody tr[data-id]').length, pend: !!document.querySelector('.fw .fw-c.pend'), dots: document.querySelector('#scW')?.__drawn?.dots.length ?? 0, sub: document.querySelector('.fw .fw-dt span')?.textContent ?? '' }));
  must(n0 > 0 && mid.rows > 0 && mid.pend && mid.dots > 0 && /while 1M is read/.test(mid.sub), 'the depth window while 1M was read: ' + JSON.stringify(mid));
  await settle(1200);
  must(!(await page.locator('.fw .fw-c.pend').count()) && /1M/.test(await text('.fw .fw-dt span')), 'the depth window after 1M: ' + await text('.fw .fw-dt span'));
});
await step('CK5 C1207-H07: after a period, an Investor or a stock picked in a window, the focus stays in the window on that control', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  const act = () => page.evaluate(() => { const a = document.activeElement; return { inWin: !!a?.closest('.fw'), tag: a?.tagName, v: a?.dataset?.v ?? null, f: a?.closest('[data-f]')?.dataset.f ?? null, wper: !!a?.closest('.wper'), box: !!a?.closest('.fw-sq') } });
  await page.click('.fw .wper button[data-v="1M"]'); await settle(400);
  let a = await act(); must(a.inWin && a.wper && a.v === '1M', 'after the window\'s 1M: ' + JSON.stringify(a));
  await page.click('.fw .fw-k .seg[data-f="typ"] button[data-v="D"]'); await settle(400);
  a = await act(); must(a.inWin && a.f === 'typ' && a.v === 'D', 'after the window\'s Domestic: ' + JSON.stringify(a));
  await page.click('.fw .fw-sq'); await settle(150); await page.keyboard.type('BBBB'); await settle(150); await page.keyboard.press('Enter'); await settle(800);
  a = await act(); must(/^BBBB/.test(await text('.fw .xw-t')) && a.inWin && a.box, 'after the stock pick: ' + JSON.stringify(a));
});
await step('CK6 C1207-H01: at 390 px the note of a group that nets out sits in its pane, under its title and over the dates', async () => {
  for (const w of [390, 1440]) {
    await open(w, 'light', { query: 'cleared=AAAA', hash: '#/stock/AAAA', wait: 1500 });
    const g = await page.evaluate(() => {
      const fl = document.querySelector('.fw .lw-flat:not([hidden])'), sp = fl?.firstElementChild, pt = document.querySelector('.fw .lw-pt'), xt = [...document.querySelectorAll('.fw .lw-c table tr:last-child')].map(x => x.getBoundingClientRect())[0];
      if (!fl || !sp || !pt) return null;
      const f = fl.getBoundingClientRect(), s = sp.getBoundingClientRect(), p = pt.getBoundingClientRect();
      return { text: sp.textContent, fTop: f.top, fBot: f.bottom, sTop: s.top, sBot: s.bottom, sH: s.height, ptBot: p.bottom, axis: xt ? xt.top : null };
    });
    must(g && g.sTop >= g.ptBot - 0.5 && g.sBot <= g.fBot + 0.5 && (g.axis == null || g.sBot <= g.axis + 0.5), `${w} px: the note runs out of its pane: ${JSON.stringify(g)}`);
    must(w === 390 ? /^Nets to 0 lots/.test(g.text) : /^Every broker-side together/.test(g.text), `${w} px: the note ${g.text}`);
    await shot(`ck6-${w}`);
  }
});
await step('CK7 C1207-H09: a matrix cell\'s card names the day\'s change and the lots held that day', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  const cell = page.locator('.fw table[data-tb="stockM"] tbody tr[data-id] td.fw-dc').last();
  await cell.hover(); await settle(200);
  const tip = await text('.fw .mxc');
  must(/Change in lots held/.test(tip) && /Lots held that day/.test(tip) && !/^Lots held -/.test(tip), 'the card: ' + tip);
});
await step('CK11 UD164 (ERRORS M623): a matrix cell is the net lots traded that session, as its card\'s "Net traded"; the table says so', async () => {
  await open(1440, 'light', { hash: '#/stock/AAAA', wait: 1500 });
  must(/^Net lots traded per session/.test(await text('.fw table[data-tb="stockM"] ~ * , .fw .fw-mx .fw-tsub, .fw .fw-mx')) || /Net lots traded per session/.test(await text('.fw .fw-mx')), 'the table does not say it shows net lots traded');
  const cells = page.locator('.fw table[data-tb="stockM"] tbody tr[data-id] td.fw-dc');
  let n = 0;
  for (let k = 0; k < Math.min(await cells.count(), 60) && n < 3; k++) {
    const c = cells.nth(k), v = (await c.textContent()).trim(); if (!v || v === '·') continue;
    await c.hover(); await settle(150);
    const tip = await text('.fw .mxc'), m = /Net traded\s*([−+-]?[\d.,]+[KMB]?)/.exec(tip);
    must(m && m[1].replace(/[−+-]/g, '') === v.replace(/[−+-]/g, ''), `cell ${v} against the card: ${tip}`); n++;
  }
  must(n > 0, 'no traded cell to compare');
  await shot('ck11-matrix');
});
await step('CK8 C1207-H11: on a phone a window\'s "How to read" is one line that opens on a tap; wider, the note as before', async () => {
  await open(390);
  await page.click('#depth .fwx[data-fw="depth"]'); await settle(800);
  const f = await page.evaluate(() => { const f = document.querySelector('.fw .fw-f'); return { h: f.getBoundingClientRect().height, closed: !!f.querySelector('details.fw-rd:not([open])') } });
  must(f.closed && f.h < 50, 'the phone\'s note: ' + JSON.stringify(f));
  await page.click('.fw .fw-rd summary'); await settle(200);
  must(await page.locator('.fw .fw-rd[open]').count() === 1, 'a tap did not open the note');
  await shot('ck8-390-open');
  await open(1440);
  await page.click('#depth .fwx[data-fw="depth"]'); await settle(800);
  must(!(await page.locator('.fw .fw-rd').count()) && /^How to read\./.test(await text('.fw .fw-f')), 'the wide note: ' + await text('.fw .fw-f'));
});
await step('CK9 C1207-H12: the sizer rows of the 849-stock table ask for no logo image', async () => {
  logoAsks.length = 0;
  await open(1440, 'light', BIG);
  const z = await page.evaluate(() => ({ img: document.querySelectorAll('#mt tr.vsz img').length, named: document.querySelectorAll('#mt tr.vsz [data-t]').length, sizer: document.querySelectorAll('#mt tr.vsz').length }));
  must(z.sizer === 2 && !z.img && !z.named, 'the sizer rows: ' + JSON.stringify(z));
  const drawn = new Set(await rows()), asked = new Set(logoAsks);
  must([...asked].every(t => drawn.has(t) || /^[A-L]{4}$/.test(t)), 'logos asked for rows not drawn: ' + [...asked].filter(t => !drawn.has(t)).slice(0, 8).join(','));
});
await step('CK10 C1207-G04: a stock whose broker basis is open in the period is marked beside its ticker, named in the notes and in its window', async () => {
  await open(1440);
  // the fixture's meta: DDDD's bonus share pending (ex inside 3M, not 20D); HHHH's rights issue unresolved (6M and YTD)
  const tag = t => page.locator(`#mt tr[data-t="${t}"] .bso`).count();
  must(await tag('DDDD') === 1 && !(await tag('HHHH')) && !(await tag('AAAA')), `3M: DDDD ${await tag('DDDD')}, HHHH ${await tag('HHHH')}`);
  must(/bonus share ex .* \(pending\)/.test(await page.locator('#mt tr[data-t="DDDD"] .bso').getAttribute('title')), 'the mark\'s tooltip');
  await page.locator('#mt tr[data-t="DDDD"]').scrollIntoViewIfNeeded(); await shot('ck10-table');
  const notes = await page.locator('.pill.dnote').getAttribute('title');
  must(/Broker basis open .*DDDD bonus share ex .*pending.*HHHH rights issue ex .*unresolved/.test(notes), 'the notes: ' + notes);
  await seg('per', '20D');
  must(!(await tag('DDDD')), 'DDDD is marked in 20D, after its ex date');
  await seg('per', '6M');
  must(await tag('DDDD') === 1 && await tag('HHHH') === 1, '6M: both open actions inside');
  await page.evaluate(() => { location.hash = '#/stock/DDDD' }); await settle(1500);
  must(/Broker basis open in this period: bonus share ex/.test(await text('.fw .fw-tbn.bsn')), 'the stock window does not say it');
  await shot('ck10-window');
});

/* ---------- UC: EXEC-UI-CONSISTENCY (the user's decisions of 2026-12-12) ---------- */
const lefts = sel => page.$$eval(sel, t => t.map(x => Math.round(x.getBoundingClientRect().left)).join(','));
await step('UC1 1A sort (T9, multiple): ranked marks, aria-sort, the columns never move, "Ranked by … · Clear sort", the third click takes a key out', async () => {
  await open();
  must(await text('#mt th[data-k="unr"] .sar') === '▲' && !(await page.locator('#stk .snote').count()), 'the default order shows no mark, or a note');
  const l0 = await lefts('#mt thead th');
  await page.click('#mt th[data-k="chg"]'); await settle(150); await page.click('#mt th[data-k="netL"]'); await settle(150); await page.click('#mt th[data-k="t"]'); await settle(200);
  must(await text('#mt th[data-k="chg"] .sar') === '▼1' && await text('#mt th[data-k="netL"] .sar') === '▼2' && await text('#mt th[data-k="t"] .sar') === '▲3', 'the marks are not ranked');
  must(await page.getAttribute('#mt th[data-k="t"]', 'aria-sort') === 'ascending' && await page.getAttribute('#mt th[data-k="unr"]', 'aria-sort') === 'none' && !(await text('#mt th[data-k="unr"] .sar')), 'aria-sort, or an unsorted header shows a mark');
  must(await lefts('#mt thead th') === l0, 'a sort moved the columns');
  must(/^Ranked by .+ ↓ \+ .+ ↓ \+ Ticker · name ↑ · Clear sort$/.test(await text('#stk .snote')), 'the note: ' + await text('#stk .snote'));
  await page.click('#mt th[data-k="netL"]'); await settle(150); await page.click('#mt th[data-k="netL"]'); await settle(150);
  must(!(await text('#mt th[data-k="netL"] .sar')) && await text('#mt th[data-k="t"] .sar') === '▲2', 'the third click did not take the key out');
  await shot('uc1-sort');
  await page.click('#stk [data-sclr]'); await settle(200);
  must(await text('#mt th[data-k="unr"] .sar') === '▲' && !(await page.locator('#stk .snote').count()), 'Clear sort did not give the default order back');
  // the cards' lists and a window table follow the same rule
  await page.click('#trap .lh [data-s="inv"]'); await settle(250); await page.click('#trap .lh [data-s="key"]'); await settle(250);
  must(await text('#trap .lh [data-s="inv"] .sar') === '▼1' && await text('#trap .lh [data-s="key"] .sar') === '▲2' && /Clear sort/.test(await text('#trap .ft')), 'the cost card\'s list');
  await page.click('#trap .fwx'); await settle(700);
  await page.click('.fw table[data-tb="trap"] th[data-k="inv"]'); await settle(300); await page.click('.fw table[data-tb="trap"] th[data-k="avg"]'); await settle(300);
  must(await text('.fw table[data-tb="trap"] th[data-k="avg"] .sar') === '▼2' && /Clear sort/.test(await text('.fw .fw-dh .snote')), 'the window table');
});
await step('UC2 4 windows: the shared frame (dimmed page, moved by its title, resized from its corner with its body laid out again, × and a click outside close)', async () => {
  await open();
  await page.click('#trap .fwx'); await settle(700);
  must(await page.locator('.xw.fw').count() === 1 && await page.locator('.xw-bd').count() === 1 && !(await page.locator('.fw-bd').count()), 'not the shared window');
  const h = await box('.xw-h'); await page.mouse.move(h.x + 400, h.y + 20); await page.mouse.down(); await page.mouse.move(h.x + 350, h.y + 70, { steps: 4 }); await page.mouse.up(); await settle(150);
  const b = await box('.xw'); must(Math.abs(b.y - h.y - 50) <= 2, 'the title band did not move the window');
  const c0 = (await box('.fw .lw-c')).width;
  await page.mouse.move(b.x + b.width - 3, b.y + b.height - 3); await page.mouse.down(); await page.mouse.move(b.x + b.width - 220, b.y + b.height - 120, { steps: 6 }); await page.mouse.up(); await settle(600);
  must((await box('.fw .lw-c')).width < c0 - 100, 'the chart was not laid out again after a resize (L3)');
  await page.mouse.click(4, 4); await settle(300); must(!(await page.locator('.xw').count()), 'a click outside did not close');
  await page.click('#invc .fwx'); await settle(700); await page.click('.xw .xw-x'); await settle(300);
  must(!(await page.locator('.xw').count()) && await page.evaluate(() => document.activeElement?.dataset.fw === 'inv'), '× did not close or give the focus back');
});
await step('UC3 10 legends and S fields: the inventory legend above its chart toggles a layer (the chart alone drawn again); a focused search box shows the soft shadow, no line, no ring', async () => {
  await open();
  await tagNodes(['#invc .il']);
  const lg = await box('#invc .xlg'), cv = await box('#invc .icv'); must(lg.y + lg.height <= cv.y + 1, 'the legend is not above the chart');
  const n0 = await page.locator('#invc .icv path[data-lk]').count();
  await page.locator('#invc .xlg-i').first().click(); await settle(300);
  must(await page.locator('#invc .xlg-i').first().getAttribute('aria-pressed') === 'false' && await page.locator('#invc .icv path[data-lk]').count() === n0 - 1, 'the toggle did not hide the layer');
  await mustKeep(['#invc .il'], 'a legend toggle');
  for (const [open_, field] of [[null, '#stk .tkq'], ['#depth .fwx', '.fw .fw-q']]) {
    if (open_) { await page.click(open_); await settle(800) }
    await page.focus(`${field} input`); await settle(100);
    const f = await page.evaluate(s => { const w = getComputedStyle(document.querySelector(s)), i = getComputedStyle(document.querySelector(`${s} input`)); return { wb: w.borderTopColor, ws: w.boxShadow, wo: w.outlineStyle, ib: i.borderTopWidth, is: i.boxShadow, io: i.outlineStyle } }, field);
    must(/rgba\(0, 0, 0, 0\)|transparent/.test(f.wb) && f.ws !== 'none' && !/ 0px 0px 0px [1-9]/.test(f.ws) && f.wo === 'none' && f.ib === '0px' && f.is === 'none' && f.io === 'none', `${field}: ${JSON.stringify(f)}`);
  }
});

/* EXEC-TERMINAL-REFINE R15 (the user 2026-12-15: "top border grid di stocks table module broker PNL agar sama seperti table
   radar", "2 mengikuti 1 in terms of column top border"): a straight 1 px rule across the Stocks card above its column heads,
   which stays above them while the table scrolls */
for (const theme of ['light', 'dark']) for (const w of [1440, 1152, 390]) await step(`R15 the Stocks table: a 1 px rule across the card over its column heads, kept while it scrolls (${w} ${theme})`, async () => {
  await open(w, theme);
  // the rule is an inset 1 px line along the top of every cell of the heads' first row (it takes no height: a border on the
  // scroll box cut the last row of the card's fixed height by 1 px at 390 and 360, the KNOWN SLOP probe's KS-03)
  const m = () => page.evaluate(() => { const tw = document.querySelector('#stk .tbl-wrap'), card = document.querySelector('#stk'), ths = [...document.querySelectorAll('#mt thead tr:first-child th')], a = tw.getBoundingClientRect(), c = card.getBoundingClientRect();
    const line = th => { const s = getComputedStyle(th).boxShadow; return /inset/.test(s) && / 0px 1px 0px 0px inset|0px 1px 0px 0px inset/.test(s) && !/rgba\(0, 0, 0, 0\)/.test(s) };
    const l = ths[0].getBoundingClientRect(), r = ths[ths.length - 1].getBoundingClientRect();
    return { all: ths.every(line), shadow: getComputedStyle(ths[0]).boxShadow, wrapBorder: getComputedStyle(tw).borderTopWidth, edges: [Math.round(l.left - a.left), Math.round(Math.max(0, a.right - r.right - (tw.offsetWidth - tw.clientWidth)))], cardEdges: [Math.round(a.left - c.left), Math.round(c.right - a.right)], head: Math.round(l.top - a.top) } });
  const a = await m();
  must(a.all && a.wrapBorder === '0px' && a.edges.every(e => e <= 1) && a.cardEdges.every(e => e >= 0 && e <= 1) && Math.abs(a.head) <= 1, `the rule: ${JSON.stringify(a)}`);
  await page.evaluate(() => { document.querySelector('#stk .tbl-wrap').scrollTop = 300 }); await settle(150);
  const b = await m(); must(Math.abs(b.head) <= 1, `scrolled, the heads left the rule: ${JSON.stringify(b)}`);
  // scrolled sideways (a narrow screen), the sticky first column keeps its line too
  await page.evaluate(() => { document.querySelector('#stk .tbl-wrap').scrollLeft = 240; document.querySelector('#stk .tbl-wrap').dispatchEvent(new Event('scroll')) }); await settle(150);
  const c = await m(); must(c.all, `scrolled sideways, a head lost the rule: ${JSON.stringify(c)}`);
});
/* EXEC-TERMINAL-REFINE R16 (the user 2026-12-15: "tambahkan fitur untuk enlarge table on both of these table", "refer saja ke
   sub panel di sector analysis"): each table of the stock window has "Enlarge table" at the right of its tools; pressed, the
   table takes the whole right panel, the other folds to its title, the chart at the left stays, the button reads "Show both"
   (one width: nothing beside it moves); "Show both", or unfolding the other, gives both back */
for (const w of [1440, 1152, 390]) await step(`R16 the stock window: Enlarge table on each table, the other folds, the chart stays; Show both (${w})`, async () => {
  await open(w, 'light', { hash: '#/stock/AAAA', wait: 1800 });
  const g = () => page.evaluate(() => { const R = document.querySelector('.fw-r').getBoundingClientRect(), L = document.querySelector('.fw-l').getBoundingClientRect(), sp = document.querySelector('.fw-split');
    return { R: [R.top, R.bottom, R.right], L: [Math.round(L.width), Math.round(L.height)], split: !!sp && !sp.hidden, side: document.documentElement.scrollWidth > innerWidth + 1,
      t: [...document.querySelectorAll('.fw-r .fw-rs')].map(x => { const r = x.getBoundingClientRect(), b = x.querySelector('.fw-big'), bt = b && b.offsetParent ? b.getBoundingClientRect() : null, ti = x.querySelector('.fw-dt b').getBoundingClientRect();
        return { top: r.top, bot: r.bottom, folded: x.classList.contains('cx'), label: b ? [...b.children].find(c => getComputedStyle(c).visibility === 'visible')?.textContent : null, pressed: b?.getAttribute('aria-pressed'), bw: bt ? Math.round(bt.width) : 0, bIn: !!bt && bt.right <= R.right + 0.5, row: bt ? Math.abs(bt.top - ti.top) < 14 : null } }) } });
  const bad = [], a = await g();
  if (a.t.length !== 2 || a.t.some(t => t.label !== 'Enlarge table' || t.pressed !== 'false' || !t.bIn) || !a.split) bad.push(`at first ${JSON.stringify(a)}`);
  if (w >= 1152 && a.t.some(t => !t.row)) bad.push(`the tools left the title's row ${JSON.stringify(a.t)}`);
  for (const [i, k] of [[0, 'L'], [1, 'M']]) {
    await page.click(`#fw-big-${k}`); await settle(250);
    const b = await g(), me = b.t[i], other = b.t[1 - i];
    if (me.folded || !other.folded || b.split || me.label !== 'Show both' || me.pressed !== 'true') bad.push(`${k} enlarged ${JSON.stringify(b)}`);
    // the two take the panel's height together, the folded one its title only: no room left between or under them
    const [p0, p1] = b.t; if (w >= 1000 && (p0.top - b.R[0] > 20 || b.R[1] - p1.bot > 20 || Math.abs(p1.top - p0.bot) > 2 || other.bot - other.top > 64)) bad.push(`${k} does not fill the right panel ${JSON.stringify(b)}`);
    if (me.bw !== a.t[i].bw) bad.push(`${k}: the button changed width ${a.t[i].bw} -> ${me.bw}`);
    if (w >= 1152 && !me.row) bad.push(`${k}: the tools left the title's row when pressed`);
    if (b.L[0] !== a.L[0] || (w >= 1000 && b.L[1] !== a.L[1])) bad.push(`${k}: the chart at the left changed ${JSON.stringify([a.L, b.L])}`);
    if (b.side) bad.push(`${k}: sideways scroll`);
    await page.click(`#fw-big-${k}`); await settle(250);
    const c = await g(); if (c.t.some(t => t.folded || t.label !== 'Enlarge table') || !c.split) bad.push(`${k}: Show both ${JSON.stringify(c.t)}`);
  }
  // unfolding the folded table gives both back; the keyboard presses the button
  await page.click('#fw-big-L'); await settle(200); await page.locator('.fw-r .fw-rs').nth(1).locator('.fw-cx').click(); await settle(200);
  const d = await g(); if (d.t.some(t => t.folded || t.label !== 'Enlarge table')) bad.push(`unfolding the other ${JSON.stringify(d.t)}`);
  await page.focus('#fw-big-M'); await page.keyboard.press('Enter'); await settle(200);
  const e = await g(); if (!e.t[0].folded || e.t[1].label !== 'Show both' || await page.evaluate(() => document.activeElement?.id) !== 'fw-big-M') bad.push(`Enter ${JSON.stringify(e.t)}`);
  await page.keyboard.press('Enter'); await settle(200);
  must(!bad.length, bad.slice(0, 5).join(' | '));
});

/* EXEC-TERMINAL-REFINE R24 (UI_TABLES_LAYOUT T2, the user 2026-12-10: whole rows; found by sub-agent S3 2026-12-15): each
   table of a window shows whole rows only: the lowest row in view ends on its box's foot (±0.5 px, the foot read from the
   box's own edges), the stock window's two tables at first, after the split between them is dragged, with one enlarged and
   after a group is opened; the cost and depth windows too. The boxes took a flex share and cut their last row by 5-34 px
   (measured 2026-12-16 at 1440, 1152, 390 before the fix) */
const T2 = () => page.evaluate(() => [...document.querySelectorAll('.fw .fw-tw')].filter(tw => tw.offsetParent && tw.scrollHeight > tw.clientHeight + 1).map(tw => {
  const r = tw.getBoundingClientRect(), foot = r.bottom - (tw.offsetHeight - tw.clientHeight - tw.clientTop), th = tw.querySelector('thead').getBoundingClientRect();
  const seen = [...tw.querySelectorAll('tbody tr')].filter(x => x.getClientRects().length).map(x => x.getBoundingClientRect()).filter(x => x.top < foot - 0.5 && x.bottom > th.bottom + 0.5);
  return `${tw.querySelector('table').dataset.tb}:${seen.length ? +(Math.max(...seen.map(x => x.bottom)) - foot).toFixed(2) : 'none'}` }));
const cutOf = a => a.filter(x => { const v = +x.split(':')[1]; return !Number.isFinite(v) || Math.abs(v) > 0.5 });
for (const w of [1440, 1152, 390]) await step(`R24 the windows' tables show whole rows: at first, after the split is dragged, enlarged, a group opened (${w})`, async () => {
  const bad = [], at = async what => { const a = await T2(); if (cutOf(a).length) bad.push(`${what}: ${cutOf(a).join(' ')} px`); return a };
  await open(w, 'light', { hash: '#/stock/AAAA', wait: 1800 });
  const a = await at('stock'); if (w !== 390 && a.length < 2) bad.push(`stock: ${a.length} scrolling tables (${a.join(' ')})`);
  if (w !== 390) {
    const sp = await page.locator('.fw .fw-split').boundingBox();
    await page.mouse.move(sp.x + sp.width / 2, sp.y + sp.height / 2); await page.mouse.down(); await page.mouse.move(sp.x + sp.width / 2, sp.y + sp.height / 2 + 57, { steps: 4 }); await page.mouse.up(); await settle(300);
    await at('stock, the split dragged');
    await page.click('#fw-big-M'); await settle(300); await at('stock, the second enlarged'); await page.click('#fw-big-M'); await settle(300);
  }
  const g = page.locator('.fw table[data-tb="stockL"] tbody tr.fw-gr').first();
  if (await g.count()) { await g.click(); await settle(300); await at('stock, a group toggled'); await g.click(); await settle(200) }
  await page.keyboard.press('Escape'); await settle(300);
  for (const [fw, btn] of [['trap', '#trap .fwx[data-fw="trap"]'], ['depth', '.fwx[data-fw="depth"]']]) {
    await open(w, 'light', { query: 'many=40', wait: 1200 });
    await page.click(btn); await settle(1100);
    await at(fw);
  }
  must(!bad.length, bad.slice(0, 8).join('; '));
});

/* ---------- UD441 "A" (the user 2026-12-18; ERRORS M898, found by FOLLOW-P's KNOWN SLOP probe): the Stocks table's box took the
   height its card left it, so its foot fell inside a row (10 px at 1152 x 720) whenever the rows did not all fit: at every
   size with the beta's 849 stocks. It ends on a whole row (UI_TABLES_LAYOUT T2: the room less a sideways scrollbar, the rows
   grown at most 1.5 times on the layout's grid; app.ts fitTable through shared/table-fit.ts fitList, its windowed form), at
   rest and at the end of its scroll, again after a sort, a filter, a resize and the Stocks row shut and opened; laptop widths
   and phones, light and dark, scrollbars hidden and shown ---------- */
const stkFoot = () => page.evaluate(() => {
  const x = document.querySelector('#stk .tbl-wrap'), r = x.getBoundingClientRect(), foot = r.top + x.clientTop + x.clientHeight;
  const trs = [...x.querySelectorAll('#mt tbody tr[data-t]')], rs = trs.map(t => t.getBoundingClientRect());
  const cut = rs.find(q => q.top < foot - 0.5 && q.bottom > foot + 0.5), li = rs.map((q, i) => [q, i]).filter(([q]) => q.bottom <= foot + 0.5).pop();
  return { cut: cut ? +(cut.bottom - foot).toFixed(2) : 0, gap: li ? +(foot - li[0].bottom).toFixed(2) : null, last: li ? trs[li[1]].getAttribute('aria-rowindex') : null,
    count: document.querySelector('#mt').getAttribute('aria-rowcount'), down: x.scrollHeight > x.clientHeight + 1, side: x.scrollWidth > x.clientWidth + 1,
    bar: x.offsetHeight - x.clientHeight, rh: rs.length ? Math.max(...rs.map(q => q.height)) : 0, rmin: rs.length ? Math.min(...rs.map(q => q.height)) : 0 };
});
const stkWhole = (m, where) => {
  must(!m.cut, `${where}: the box's foot cuts a row by ${m.cut} px`);
  if (m.down) must(m.gap !== null && Math.abs(m.gap) <= 0.5, `${where}: the box ends ${m.gap} px below its last whole row`);
  must(m.rh <= 36 * 1.5 + 0.5 && m.rmin >= 35.5, `${where}: rows ${m.rmin} to ${m.rh} px`);
};
const stkEnd = async where => {
  await page.evaluate(() => { const w = document.querySelector('#stk .tbl-wrap'); w.scrollTop = w.scrollHeight }); await settle(300);
  const m = await stkFoot(); stkWhole(m, where + ', scrolled to the end');
  must(m.last === m.count, `${where}: the last whole row at the end is ${m.last} of ${m.count}`);
  await page.evaluate(() => { document.querySelector('#stk .tbl-wrap').scrollTop = 0 }); await settle(200);
};
for (const [w, h] of [[1152, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [390, 844], [360, 740]]) for (const theme of ['light', 'dark']) for (const bars of [false, true]) await step(`UD441 ${w} x ${h} (${theme}${bars ? ', scrollbars shown' : ''}): the Stocks table box ends on a whole row at rest and at the end of its scroll (849 stocks)`, async () => {
  await open(w, theme, { ...BIG, h, bars });
  await page.evaluate(() => document.querySelector('#stk').scrollIntoView({ block: 'start' })); await settle(200);
  const m = await stkFoot();
  must(m.down && m.count === '851', `the step needs the 849 stocks scrolling down: ${JSON.stringify(m)}`);
  if (w >= 1000 && w <= 1366) must(m.side && (m.bar > 0) === bars, `the step needs a table that scrolls sideways${bars ? ' with its scrollbar' : ''} at ${w}: ${JSON.stringify(m)}`);
  stkWhole(m, `${w} ${theme}`);
  await stkEnd(`${w} ${theme}`);
});
await step('UD441 the small table (12 stocks, every row drawn) at 1152 x 720 and the room changed: a sort, a Show filter, a resize, the Stocks row shut and opened, the 849 stocks sorted', async () => {
  await open(1152, 'light', { h: 720, bars: true });
  await page.evaluate(() => document.querySelector('#stk').scrollIntoView({ block: 'start' })); await settle(200);
  const m0 = await stkFoot(); must(m0.down && +m0.count >= 13 && +m0.count <= 14, `the small table does not scroll down here: ${JSON.stringify(m0)}`);
  stkWhole(m0, 'small');
  await page.click('#mt th.sort[data-k="netL"]'); await settle(300); stkWhole(await stkFoot(), 'small, sorted');
  await seg('st', 'uw'); stkWhole(await stkFoot(), 'small, Show underwater'); await seg('st', 'all');
  await page.setViewportSize({ width: 1280 - 56, height: 777 }); await settle(700); stkWhole(await stkFoot(), 'small, 1280 x 777');
  await page.click('.crl[data-c="stocks"]'); await settle(300); await page.click('.crl[data-c="stocks"]'); await settle(400);
  await page.evaluate(() => document.querySelector('#stk').scrollIntoView({ block: 'start' })); await settle(200);
  stkWhole(await stkFoot(), 'small, the Stocks row opened again');
  await open(1440, 'dark', { ...BIG, h: 760, bars: true });
  await page.evaluate(() => document.querySelector('#stk').scrollIntoView({ block: 'start' })); await settle(200);
  await page.click('#mt th.sort[data-k="corr"]'); await settle(400); stkWhole(await stkFoot(), '849, sorted');
  await page.setViewportSize({ width: 1152 - 56, height: 700 }); await settle(800);
  await page.evaluate(() => document.querySelector('#stk').scrollIntoView({ block: 'start' })); await settle(200);
  stkWhole(await stkFoot(), '849, 1152 x 700'); await stkEnd('849, 1152 x 700');
});

/* ---------- UD450 "B" (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"; found by FOLLOW2-P's KNOWN SLOP probe) ----------
   c: a filter strip's segmented control never breaks inside (segfit.ts): a label beside its control, or above it as a column;
      the control's padding narrowed, then (Behaviour) the page's short words, then a sideways scroll with its cue. Red on the
      old code (Behaviour and Accumulation broken inside at 390 px, 2-3 px).
   d: the cost card's and the inventory card's lists fit their card at every phone width (gaps narrowed, then columns give way:
      the cost card's Behaviour, the inventory's Share). Red on the old code (Avg 29 px past a 360 px screen; the inventory's
      "vs cost" past its card at 360-375 px).
   e: no chip of the inventory card's legend is cut, and its list stays whole in its card (849 stocks, every width). Red on
      the old code (at 1504 px "XI-F" cut, "Other" and "Close" hidden, the list pushed out of the card). */
const stripBad = () => page.evaluate(() => {
  const out = [], inner = el => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { l: r.left + parseFloat(s.paddingLeft), r: r.right - parseFloat(s.paddingRight) } };
  for (const strip of document.querySelectorAll('.tb, .fw-tbar')) {
    if (!strip.getClientRects().length) continue;
    for (const g of strip.querySelectorAll('.g')) {
      const segs = [...g.querySelectorAll(':scope > .seg')]; if (!segs.length) continue;
      const lab = g.querySelector(':scope > .plab'), name = (lab?.textContent || segs[0].getAttribute('aria-label') || '').trim(), box = inner(g.parentElement);
      for (const s of segs) {
        const bs = [...s.querySelectorAll('button')], tops = new Set(bs.map(b => Math.round(b.getBoundingClientRect().top)));
        if (tops.size > 1) out.push(`${name}: the control broke inside (${tops.size} lines)`);
        const r = s.getBoundingClientRect(); if (r.right > box.r + 0.5 || r.left < box.l - 0.5) out.push(`${name}: the control runs ${(r.right - box.r).toFixed(1)} px past its strip`);
        for (const b of bs) { if (b.scrollWidth > b.clientWidth + 1) out.push(`${name}: "${b.textContent}" cut`); if (b.dataset.l != null && b.getAttribute('aria-label') !== b.dataset.l) out.push(`${name}: "${b.textContent}" lost its full name`) }
        if (s.classList.contains('scr')) { const on = s.querySelector('button.on,button[aria-checked="true"],button[aria-pressed="true"]'); if (on) { const a = on.getBoundingClientRect(); if (a.left < r.left - 0.5 || a.right > r.right + 0.5) out.push(`${name}: its chosen "${on.textContent}" is scrolled out of view`) }
          if (!s.classList.contains('cr') && !s.classList.contains('cl')) out.push(`${name}: it scrolls without a cue`) }
        else if (s.scrollWidth > s.clientWidth + 1) out.push(`${name}: it overflows ${s.scrollWidth - s.clientWidth} px without scrolling`);
      }
      // a label and its control: on one line, or the label above as a column by design
      const col = getComputedStyle(g).flexDirection.startsWith('column');
      if (lab && !col) { const a = lab.getBoundingClientRect(), b = segs[0].getBoundingClientRect(); if (Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) > 4) out.push(`${name}: its label and its control are on two lines without the column`) }
    }
  }
  return out });
const segState = f => page.evaluate(f => { const s = document.querySelector(`.tb .seg[data-f="${f}"]`); return { scr: s.classList.contains('scr'), sp: s.style.getPropertyValue('--sp'), words: [...s.querySelectorAll('button')].map(b => b.textContent), names: [...s.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent) } }, f);
const PH = [[360, 740], [375, 812], [390, 844], [412, 915], [430, 932]];
for (const [w, h] of PH) for (const theme of ['light', 'dark']) await step(`UD450 c ${w} px (${theme}): every segmented control of the filter bar whole on one line, its label beside it or above it as a column`, async () => {
  await open(w, theme, { h, touch: true }); const bad = await stripBad();
  if (w === 390) { for (const f of ['beh', 'acc']) { const s = await segState(f); if (s.scr) bad.push(`${f} scrolls at 390 px`); if (f === 'beh' && s.words.join() !== 'All,Add on dip,Sell on dip,Add on rally,Sell on rally') bad.push(`Behaviour reads ${s.words}`) } }
  if (w === 360) { const s = await segState('beh'); if (s.scr || s.words.join() !== 'All,Dip buy,Dip sell,Rally buy,Rally sell' || s.names.join() !== 'All,Add on dip,Sell on dip,Add on rally,Sell on rally') bad.push(`Behaviour at 360 px: ${JSON.stringify(s)}`) }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await step('UD450 c a short word still filters by its behaviour; the bar keeps its fit after the choice and after a resize', async () => {
  await open(360, 'light', { h: 740, touch: true }); const bad = [];
  await page.click('.tb .seg[data-f="beh"] button[data-v="dipadd"]'); await settle(500);
  const s = await segState('beh'); if (!s.words.includes('Dip buy')) bad.push(`after the choice Behaviour reads ${s.words}`);
  const on = await page.evaluate(() => document.querySelector('.tb .seg[data-f="beh"] button[aria-checked="true"]')?.dataset.v); if (on !== 'dipadd') bad.push(`chosen ${on}`);
  bad.push(...(await stripBad()));
  await page.setViewportSize({ width: 430, height: 932 }); await settle(700); bad.push(...(await stripBad()).map(x => '430: ' + x));
  const t = await segState('beh'); if (t.words.join() !== 'All,Add on dip,Sell on dip,Add on rally,Sell on rally') bad.push(`at 430 px Behaviour reads ${t.words}`);
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
for (const w of [1152, 1440]) await step(`UD450 c ${w} px: the filter bar unchanged on a laptop (every label beside its control, every padding 9 px, no short word)`, async () => {
  await open(w); const bad = await stripBad();
  const st = await page.evaluate(() => [...document.querySelectorAll('.tb .g')].filter(g => g.classList.contains('stk') || [...g.querySelectorAll('.seg')].some(s => s.style.getPropertyValue('--sp') || s.classList.contains('scr') || s.querySelector('[data-l]'))).map(g => g.textContent.trim().slice(0, 20)));
  if (st.length) bad.push(`fitted on a laptop: ${st}`);
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
for (const w of [390, 1152]) await step(`UD450 c the stock window's strip at ${w} px: its controls whole on their lines`, async () => {
  await open(w, 'light', w < 1000 ? { h: 844, touch: true } : {});
  await page.click('#trap .fwx[data-fw="trap"]'); await settle(1000);
  must(await page.locator('.fw-tbar').count(), 'no window strip'); const bad = await stripBad();
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/** each list of the two cards: its box and every cell inside its card's content box */
const listsBad = () => page.evaluate(() => {
  const out = [];
  for (const [id, list, cells] of [['trap', '.ls', '.lh > *, .lr > *, .lgh > *'], ['invc', '.il', '.ilh > *, .ilr > *']]) {
    const c = document.querySelector('#' + id), l = c?.querySelector(list); if (!l) continue;
    const cs = getComputedStyle(c), cr = c.getBoundingClientRect(), right = cr.right - parseFloat(cs.borderRightWidth);
    const xs = [...l.querySelectorAll(cells)].map(x => x.getBoundingClientRect()).filter(r => r.width);
    const far = Math.max(...xs.map(r => r.right)); if (far > right + 0.5) out.push(`${id}: a cell ends ${(far - right).toFixed(1)} px past its card`);
    if (far > innerWidth + 0.5) out.push(`${id}: a cell ends ${(far - innerWidth).toFixed(1)} px past the screen`);
    const lb = l.getBoundingClientRect(); if (lb.right > right + 0.5) out.push(`${id}: its list ends ${(lb.right - right).toFixed(1)} px past its card`);
    const b = l.querySelector('.ilb'); if (b && b.scrollWidth > b.clientWidth + 1) out.push(`${id}: its rows scroll sideways by ${b.scrollWidth - b.clientWidth} px`);
  }
  return out });
for (const [w, h] of PH) for (const big of [false, true]) await step(`UD450 d ${w} px${big ? ' (849 stocks)' : ''}: the cost card's and the inventory card's lists fit their card; the broker, Avg and the close against it stay`, async () => {
  await open(w, 'light', { h, touch: true, ...(big ? BIG : {}) }); const bad = await listsBad();
  const heads = await page.evaluate(() => ({ trap: [...document.querySelectorAll('#trap .lh > *')].map(x => x.textContent.trim()), inv: [...document.querySelectorAll('#invc .ilh > *')].map(x => x.textContent.trim()), tl: document.querySelector('#trap .ls')?.dataset.left || '', il: document.querySelector('#invc .il')?.dataset.left || '' }));
  if (!heads.trap.some(t => /^Broker/.test(t)) || !heads.trap.some(t => /^Avg/.test(t)) || !heads.trap.some(t => /^%/.test(t))) bad.push(`the cost list's heads ${heads.trap}`);
  if (!heads.inv.some(t => /^Broker/.test(t)) || !heads.inv.some(t => /^Avg/.test(t)) || !heads.inv.some(t => /^vs cost/.test(t))) bad.push(`the inventory's heads ${heads.inv}`);
  if (w >= 430 && (heads.tl || heads.il)) bad.push(`a column gave way at ${w} px: ${heads.tl} ${heads.il}`);
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
for (const w of [1152, 1280, 1366, 1440, 1504, 1536, 1600, 1664, 1728, 1920, 2560]) await step(`UD450 e ${w} px, the page alone (849 stocks): no chip of the inventory legend cut, its list whole in its card and ending on a whole row`, async () => {
  await open(w + 56, 'light', BIG); const bad = await listsBad();
  bad.push(...await page.evaluate(() => { const out = [], c = document.querySelector('#invc'); if (!c) return ['no inventory card']; const r = c.getBoundingClientRect();
    for (const b of c.querySelectorAll('.xlg-i')) { const a = b.getBoundingClientRect(); if (a.right > r.right - 0.5 || a.left < r.left + 0.5) out.push(`chip "${b.textContent.trim()}" cut or hidden (${a.left.toFixed(0)}-${a.right.toFixed(0)} in ${r.left.toFixed(0)}-${r.right.toFixed(0)})`); if (b.scrollWidth > b.clientWidth + 1) out.push(`chip "${b.textContent.trim()}" cut`) }
    const ib = c.querySelector('.ibd').getBoundingClientRect(); if (ib.bottom > r.bottom + 0.5) out.push(`the chart and list run ${(ib.bottom - r.bottom).toFixed(0)} px past the card's foot`);
    const il = c.querySelector('.il').getBoundingClientRect(); if (il.width < 200) out.push(`the list is ${il.width.toFixed(0)} px wide`);
    const sc = c.querySelector('.ilb'), foot = sc.getBoundingClientRect().top + sc.clientTop + sc.clientHeight, rows = [...sc.querySelectorAll('.ilr')].map(x => x.getBoundingClientRect()).filter(x => x.top < foot - 0.5);
    if (sc.scrollHeight > sc.clientHeight + 1 && rows.length && Math.abs(rows[rows.length - 1].bottom - foot) > 0.5) out.push(`the list ends ${(foot - rows[rows.length - 1].top).toFixed(1)} px into a row`);
    return out }));
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

for (const cw of [1000, 1100, 1300]) await step(`UD450 e the inventory card ${cw} px wide (as wide as a style the test sets, 849 stocks): its list beside the chart at its columns' width, no chip cut, nothing past the card`, async () => {
  await open(1440, 'light', { ...BIG, h: 900 });
  await page.addStyleTag({ content: `.rowA{grid-template-columns:${cw}px!important}.rowA>.card{grid-column:auto!important}` });
  // another stock picked: the cards are drawn again at the card's new width (a resize alone keeps them: their signature)
  await page.locator('#mt tbody tr[data-t]').nth(1).click(); await settle(1200);
  const bad = await listsBad();
  bad.push(...await page.evaluate(() => { const out = [], c = document.querySelector('#invc'), r = c.getBoundingClientRect();
    if (c.querySelector('.ibd.vst')) out.push(`stacked in a ${r.width.toFixed(0)} px card`);
    for (const b of c.querySelectorAll('.xlg-i')) { const a = b.getBoundingClientRect(); if (a.right > r.right - 0.5) out.push(`chip "${b.textContent.trim()}" cut`) }
    const ic = c.querySelector('.icol')?.getBoundingClientRect(), il = c.querySelector('.il').getBoundingClientRect(), ib = c.querySelector('.ibd').getBoundingClientRect();
    if (ic && ic.right > il.left + 0.5) out.push('the chart column runs under the list');
    if (ib.bottom > r.bottom + 0.5) out.push(`the chart and list run ${(ib.bottom - r.bottom).toFixed(0)} px past the card's foot`);
    const sc = c.querySelector('.ilb'), foot = sc.getBoundingClientRect().top + sc.clientTop + sc.clientHeight, rows = [...sc.querySelectorAll('.ilr')].map(x => x.getBoundingClientRect()).filter(x => x.top < foot - 0.5);
    if (sc.scrollHeight > sc.clientHeight + 1 && rows.length && Math.abs(rows[rows.length - 1].bottom - foot) > 0.5) out.push(`the list ends ${(foot - rows[rows.length - 1].top).toFixed(1)} px into a row`);
    return out }));
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await ctx?.close(); await browser.close(); await barsB?.close(); local.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log(`\n${fails.length} failed:\n` + fails.join('\n')); process.exit(1) }
console.log(`\nall ${done.length} steps passed`);
