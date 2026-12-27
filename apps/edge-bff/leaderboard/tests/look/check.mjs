/* EXEC-LEADERBOARD, the look and interaction check of the Leaderboard page, as the Broker P&L page's
   (broker_pnl/tests/look/check.mjs): browser steps on the production build (`npm run build`) served by tests/look/serve.mjs
   with the edge-bff routes it reads, at the production size (PAGE_PERFORMANCE rule 5: 860 made-up stocks, or the data
   agent's real samples with LB_FILES=<folder>, kept outside Git), at 1440, 1280 and 390 px, light and dark: every panel
   drawn or waiting with its reason, the tabs (click and arrow keys), the expand windows (open, Escape, ×, the backdrop, the
   focus back), sort, search, selection marked in place, Open in Terminal, the pickers, the worker's group and its
   absence, the approved windows of sp-net and sp-cons, no sideways scroll, no console error, and the PAGE_PERFORMANCE
   guards (a view change ≤ 100 ms, a filter the page holds ≤ 250 ms, a worker filter ≤ 1 s; node identity on a selection);
   check C1207's tables (K1-K3 the keyboard in the windows and the filter bar, L1 every table's widths, marks and fades at
   1440, 1280 and 390, R1 every window's rows at 390 and 800 px).

   Usage: npm run build && node tests/look/check.mjs   (CHECK_ONLY=<regex> runs the matching steps; SHOTS=<dir> saves
   screenshots; LB_FILES=<dir> the real leaderboard files). Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR, else
   /opt/node-tools/node_modules) and Chromium (/opt/pw-browsers when present). */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('check: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const local = await serve({ stocks: 860 }), BASE = local.base, ORIGIN = local.origin;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const OWN = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const LAUNCH = existsSync(OWN) && !process.env.PW_OWN_CHROME ? { executablePath: OWN } : {};
const browser = await playwright.chromium.launch(LAUNCH);
/* round4-u: headless Chromium hides scrollbars (Playwright's --hide-scrollbars); a desktop browser draws the page's 4 px ones.
   `open(.., { bars: true })` shows them, so a step measures where a list's scrollbar sits (as Broker P&L's check, UD441) */
let barsB = null;
const withBars = async () => (barsB ??= await playwright.chromium.launch({ ...LAUNCH, ignoreDefaultArgs: ['--hide-scrollbars'] }));
const fails = [], done = [];
let ctx, page, errs = [], expected = [];
const set = q => fetch(`${ORIGIN}/__set?${q}`).then(r => r.json());
async function open(w = 1440, theme = 'light', o = {}) {
  await ctx?.close();
  await set('fail=0&worker=1&slow=0&nonreg=1&daily=1&investor=1&few=0&reason=0');
  if (o.set) await set(o.set);
  ctx = await (o.bars ? await withBars() : browser).newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: o.h ?? (w >= 1000 ? 900 : 844) }, deviceScaleFactor: 1 });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = []; expected = [...(o.expect503 ? [/status of 503/] : []), ...(o.expect400 ? [/status of 400/] : [])];
  page.on('console', m => { if (m.type() === 'error' && !expected.some(x => x.test(m.text()))) errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await settle(o.wait ?? 500);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
  if (SHOTS && page) await page.screenshot({ path: join(SHOTS, name.split(' ')[0] + '.png') }).catch(() => {});
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
/* C15: a zoom, a reset and a throw glide; after the wait, also until no chart says it still glides (data-glide) and no axis
   still fades its numbers (data-fade, EXEC-SMOOTH-SCATTER) */
const settle = async (ms = 250) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[data-glide],[data-fade]'), null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(150) };   // a card drawn again at its new height after the last frame
const text = s => page.locator(s).first().innerText().catch(() => '');
const count = s => page.locator(s).count();
const noSideways = async () => { const o = await page.evaluate(() => { const v = document.getElementById('view'); return { sw: v.scrollWidth, cw: v.clientWidth, bw: document.documentElement.scrollWidth, ww: innerWidth } }); must(o.sw <= o.cw + 1 && o.bw <= o.ww + 1, `sideways scroll ${JSON.stringify(o)}`) };
/** the time from an action to the second painted frame after it (ms) */
const timed = (fn) => page.evaluate(async src => { const t0 = performance.now(); (0, eval)(src); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0 }, `(${fn})()`);
const tab = t => page.click(`#tab-${t}`).then(() => settle(900));
const cards = () => page.locator('#tp .lbcard').evaluateAll(cs => cs.map(c => ({ id: c.dataset.p, body: c.querySelector('[data-body]').innerText.trim().length + c.querySelectorAll('[data-body] svg, [data-body] table').length, wait: !!c.querySelector('.wait'), text: c.querySelector('[data-body]').innerText })));
const WAIT = /Waiting for data/;
/** b3 compares a window with the stock's own year: with a non-regular file shorter than a year and a window (the data
    agent's sample holds 60 broker dates; production 312) it waits, naming the history (D-20), and that is its right state */
const shortHistory = (id, t) => id === 'b3' && /compares a window with the stock's previous 252 windows/.test(t);

/* ---------- P: the panels ---------- */
for (const [w, theme] of [[1440, 'light'], [1280, 'dark']]) {
  await step(`P1 every panel of every tab is drawn at ${w} ${theme}, no sideways scroll`, async () => {
    await open(w, theme);
    for (const [t, n] of [['flow', 6], ['who', 8], ['blk', 6]]) {
      if (t !== 'flow') await tab(t);
      await settle(600);
      const c = await cards();
      must(c.length === n, `${t}: ${c.length} cards`);
      must(c.every(x => x.body > 0 && (!x.wait || shortHistory(x.id, x.text))), `${t}: empty or waiting ${JSON.stringify(c.filter(x => !x.body || (x.wait && !shortHistory(x.id, x.text))).map(x => ({ id: x.id, text: x.text.slice(0, 120) })))}`);
      await noSideways();
    }
  });
}
await step('P2 the header: two data dates, the lag, Open in Terminal off until a stock is picked, no date picker', async () => {
  await open();
  const h = await text('.head');
  must(/Prices to \w{3} \d+ \w{3}/.test(h) && /Broker data to \w{3} \d+ \w{3}/.test(h), h);
  must(/sessions behind prices/.test(h), 'no lag pill');
  must(await page.locator('#openT').isDisabled(), 'Open in Terminal on with no stock');
  must(!/Open in Screener|Close ▾/.test(h) && await count('#datebtn') === 0, 'a dead control remains (D-14)');
});

/* ---------- T: the tabs ---------- */
await step('T1 tabs switch by click and by the arrow keys, with tabpanel roles (D-21)', async () => {
  await open();
  await tab('who'); must(await page.getAttribute('#tab-who', 'aria-selected') === 'true' && (await cards()).some(c => c.id === 'spcons'), 'Participants not shown');
  await page.focus('#tab-who'); await page.keyboard.press('ArrowRight'); await settle(700);
  must(await page.getAttribute('#tab-blk', 'aria-selected') === 'true', 'ArrowRight did not move to Nego');
  must(await page.evaluate(() => document.activeElement?.id) === 'tab-blk', 'the focus did not follow');
  must(await page.getAttribute('#tp', 'role') === 'tabpanel' && await page.getAttribute('#tab-blk', 'aria-controls') === 'tp', 'no tabpanel wiring');
  await page.keyboard.press('ArrowLeft'); await settle(700);
  must(await page.getAttribute('#tab-who', 'aria-selected') === 'true', 'ArrowLeft did not move back');
});

/* ---------- W: the expand windows ---------- */
const IDS = { flow: ['f1', 'f2', 'f4', 'f3', 'f5', 'f6'], who: ['p1', 'p2', 'p4', 'p5', 'p3', 'p6', 'spnet', 'spcons'], blk: ['b1', 'b2', 'b4', 'b6', 'b3', 'b5'] };
await step('W1 every panel opens its window with a table or a chart, and Escape, × and the backdrop close it, the focus back', async () => {
  await open();
  let k = 0;
  for (const t of ['flow', 'who', 'blk']) {
    if (t !== 'flow') await tab(t);
    for (const id of IDS[t]) {
      await page.click(`#card-${id} .fwx`); await settle(700);
      must(await count('.fw[role=dialog][aria-modal=true]') === 1, `${id}: no window`);
      const has = await page.evaluate(() => document.querySelectorAll('.fw svg, .fw table, .fw .wgr, .fw .b6').length);
      const lt = await text('.fw-l');
      must((has > 0 && !WAIT.test(lt)) || shortHistory(id, lt), `${id}: window empty or waiting: ${lt.slice(0, 80)}`);
      const how = k++ % 3;
      if (how === 0) await page.keyboard.press('Escape'); else if (how === 1) await page.click('.xw-x'); else await page.mouse.click(5, 5);
      await settle(200);
      must(await count('.fw') === 0, `${id}: the window stayed open (${['Escape', '×', 'backdrop'][how]})`);
      must(await page.evaluate(i => document.activeElement === document.querySelector(`#card-${i} .fwx`), id), `${id}: the focus did not return`);
    }
  }
  await noSideways();
});
await step('W2 a window keeps the focus inside on Tab', async () => {
  await open(); await page.click('#card-f1 .fwx'); await settle(600);
  for (let i = 0; i < 60; i++) await page.keyboard.press('Tab');
  must(await page.evaluate(() => !!document.activeElement?.closest('.fw')), 'the focus left the window');
});
await step('W3 the approved sp-cons window: its columns, its sort toggle, its tiles, no Last 20 sessions column, its own filters', async () => {
  await open(); await tab('who'); await page.click('#card-spcons .fwx'); await settle(900);
  const heads = await page.locator('.fw-r thead th').evaluateAll(t => t.map(x => x.childNodes[0].textContent.trim()));
  must(JSON.stringify(heads) === JSON.stringify(['Ticker · name', 'Sector', 'Buy days 20', 'Buy days 5', 'Buy days 60', 'Streak', 'Net buy 20D', 'Net ÷ value 20D']), JSON.stringify(heads));
  must(!/Last 20 sessions|Acc\. days/.test(await text('.fw')), 'a dropped column is back');
  const tiles = await page.locator('.fw .kpis4 .kpi span').allInnerTexts();
  must(JSON.stringify(tiles) === JSON.stringify(['Buy days 20', 'Streak', 'Net buy 20D', 'Accumulation rank']), JSON.stringify(tiles));
  must(/#\d+ of \d+/.test(await text('.fw .kpis4')), 'no accumulation rank');
  const first = () => page.locator('.fw-r tbody tr[data-t]').first().getAttribute('data-t');
  const a = await first();
  await page.click('.fw-k [data-ws=sort] [data-v=d20]'); await settle(500);
  const vals = await page.locator('.fw-r tbody tr[data-t] td:nth-child(7)').evaluateAll(t => t.slice(0, 8).map(x => x.textContent));
  const num = s => { const m = s.replace('−', '-').match(/(-?)Rp ([\d.]+)([TBMK]?)/); return m ? (m[1] ? -1 : 1) * +m[2] * { T: 1e12, B: 1e9, M: 1e6, K: 1e3, '': 1 }[m[3]] : NaN };
  must(vals.map(num).every((v, i, x) => !i || x[i - 1] >= v), `not sorted by Net buy 20D: ${vals}`);
  // the window's Investor and Sector change the window, never the page's filter bar
  await page.click('.fw-k [data-ws=inv] [data-v=D]'); await settle(600);
  must(/Domestic investors/.test(await text('.xw-s')), 'the window\'s Investor did not apply');
  const sector = await page.locator('.fw-k select[data-ws=sec] option').nth(1).textContent();
  await page.selectOption('.fw-k select[data-ws=sec]', { label: sector }); await settle(500);
  const secs = await page.locator('.fw-r tbody tr[data-t] td:nth-child(2)').allInnerTexts();
  must(secs.length > 0 && secs.every(s => s.trim() === sector.trim()), `sector filter: ${secs.slice(0, 3)}`);
  await page.keyboard.press('Escape'); await settle(300);
  must(await page.getAttribute('.tb [data-f=inv] [data-v=F]', 'aria-pressed') === 'true', 'the page\'s Investor changed');
  void a;
});
await step('W4 the approved sp-net window: its columns, a row shows its stock on the left with four tiles', async () => {
  await open(); await tab('who'); await page.click('#card-spnet .fwx'); await settle(900);
  const heads = await page.locator('.fw-r thead th').evaluateAll(t => t.map(x => x.childNodes[0].textContent.trim()));
  must(JSON.stringify(heads) === JSON.stringify(['Ticker · name', 'Sector', 'Net 1D', 'Net 5D', 'Net 1M', 'Net ÷ value 5D', 'Buy days 20']), JSON.stringify(heads));
  const t = await page.locator('.fw-r tbody tr[data-t]').nth(3).getAttribute('data-t');
  await page.click(`.fw-r tbody tr[data-t="${t}"]`); await settle(500);
  must((await text('.fw .cht')).startsWith(t), `the left side does not show ${t}`);
  must(await count('.fw .kpis4 .kpi') === 4 && await count('.fw .sess svg') === 1, 'no tiles or chart');
  must(await page.evaluate(() => !document.querySelector('#tp tr.on, #tp .lbr.on')), 'the window\'s pick changed the page');
});
await step('W5 b4 and b5 windows: every column, one row per stock, day and board', async () => {
  await open(); await tab('blk'); await page.click('#card-b4 .fwx'); await settle(800);
  const h4 = await page.locator('.fw-r thead th').evaluateAll(t => t.map(x => x.childNodes[0].textContent.trim()));
  must(JSON.stringify(h4) === JSON.stringify(['Date', 'Ticker', 'Board', 'Value', 'Price', 'vs close', 'Buyers', 'Sellers', 'Foreign']), JSON.stringify(h4));
  must(/one row per stock per day per board/i.test(await text('.xw-s')), 'the title does not say one row per stock per day per board');
  await page.keyboard.press('Escape'); await settle(200);
  await page.click('#card-b5 .fwx'); await settle(800);
  const h5 = await page.locator('.fw-r thead th').evaluateAll(t => t.map(x => x.childNodes[0].textContent.trim()));
  must(JSON.stringify(h5) === JSON.stringify(['Ticker', 'Premium / discount', 'Avg price', 'Close 9 Nov', 'Value', 'Daily value', 'Value ÷ daily']), JSON.stringify(h5));
});

/* ---------- S: sort, search, selection ---------- */
await step('S1 a window table sorts by its header (and Enter), with aria-sort and the two-key note', async () => {
  await open(); await page.click('#card-f1 .fwx'); await settle(800);
  const th = '.fw-r th[data-k="close"]';
  await page.click(th); await settle(200);
  must(await page.getAttribute(th, 'aria-sort') === 'descending', 'no descending sort');
  const v = await page.locator('.fw-r tbody tr[data-t] td:nth-child(3)').evaluateAll(t => t.map(x => +x.textContent.replace(/,/g, '')));
  must(v.every((x, i) => !i || v[i - 1] >= x), `close not sorted ${v.slice(0, 5)}`);
  await page.focus('.fw-r th[data-k="ss"]'); await page.keyboard.press('Enter'); await settle(200);
  must(/Ranked by .* \+ /.test(await text('.fw-r .tnote')), 'no two-key note');
});
await step('S2 a window search filters, and no match names the query (D-18)', async () => {
  await open(); await page.click('#card-f1 .fwx'); await settle(800);
  const t = await page.locator('.fw-r tbody tr[data-t]').first().getAttribute('data-t');
  await page.fill('.fw-r input[type=search]', t); await settle(200);
  must(await count('.fw-r tbody tr[data-t]') >= 1 && (await page.locator('.fw-r tbody tr[data-t]').first().getAttribute('data-t')) === t, 'search did not keep the stock');
  await page.fill('.fw-r input[type=search]', 'ZZZZQ'); await settle(200);
  must(/No stock matches “ZZZZQ”/.test(await text('.fw-r .tempty')), await text('.fw-r .tempty'));
});
await step('S3 a selection marks the stock in every card that lists it, keeps the focus, and Open in Terminal opens it', async () => {
  await open();
  const t = await page.locator('#card-f2 .lbr[data-t]').first().getAttribute('data-t');
  await page.focus(`#card-f2 .lbr[data-t="${t}"]`); await page.keyboard.press('Enter'); await settle(200);
  must(await page.evaluate(x => document.activeElement?.dataset.t === x, t), 'the focus fell (D-21)');
  must(await count(`#card-f2 .lbr.on[data-t="${t}"]`) === 1, 'the row is not marked');
  must(!(await page.locator('#openT').isDisabled()), 'Open in Terminal is off with a stock');
  await page.evaluate(() => { window.__nav = []; addEventListener('message', e => { if (e.data?.type === 'edge-nav') window.__nav.push(e.data.route) }) });
  await page.click('#openT'); await settle(200);
  must(await page.evaluate(() => localStorage.getItem('ml.symbol')) === t, 'ml.symbol not set');
  must(JSON.stringify(await page.evaluate(() => window.__nav)) === '["terminal"]', 'no edge-nav to the Terminal');
});
await step('S4 a selection keeps the charts and tables as the same nodes (PAGE_PERFORMANCE rule 3) within 100 ms', async () => {
  await open(); await tab('who');
  const t = await page.locator('#card-p4 .lbr[data-t]').first().getAttribute('data-t');
  await page.evaluate(() => { window.__n = [...document.querySelectorAll('#card-p5 svg, #card-spnet table, #card-p1 svg, #card-p2 svg')] });
  const ms = await timed(`() => document.querySelector('#card-p4 .lbr[data-t="${t}"]').click()`);
  console.log(`  select ms: ${ms.toFixed(0)}`);
  must(ms <= 100, `select ${ms.toFixed(0)} ms > 100`);
  must(await page.evaluate(() => window.__n.length >= 4 && window.__n.every(n => n.isConnected)), 'a chart or table was rebuilt by a selection');
  must(await count(`#card-spnet tr.on[data-t="${t}"], #card-p4 .lbr.on[data-t="${t}"]`) >= 1, 'not marked');
  await tab('flow');
  const t2 = await page.locator('#card-f1 .tl[data-t]').first().getAttribute('data-t');
  await page.evaluate(() => { window.__n = [...document.querySelectorAll('#card-f4 svg, #card-f1 svg')] });
  const ms2 = await timed(`() => document.querySelector('#card-f1 .tl[data-t="${t2}"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  must(ms2 <= 100 && await page.evaluate(() => window.__n.every(n => n.isConnected)), `Flow selection ${ms2.toFixed(0)} ms or rebuilt`);
});

/* ---------- F: filters and timing ---------- */
await step('F1 filters the page holds redraw within 250 ms (Liquidity, Investor, Board)', async () => {
  await open();
  const ms = [];
  ms.push(await timed(`() => document.querySelector('.tb [data-f=gate] [data-v="5000000000"]').click()`));
  ms.push(await timed(`() => document.querySelector('.tb [data-f=inv] [data-v=D]').click()`));
  must(/domestic/i.test(await text('#card-f1 .tt')), 'f1 did not follow Domestic');
  await tab('who');
  ms.push(await timed(`() => document.querySelector('.tb [data-f=inv] [data-v=F]').click()`));
  await tab('blk');
  ms.push(await timed(`() => document.querySelector('.tb [data-f=board] [data-v=nego]').click()`));
  console.log(`  filter ms: ${ms.map(x => x.toFixed(0)).join(', ')}`);
  must(ms.every(x => x <= 250), `filters ${ms.map(x => x.toFixed(0)).join(', ')} ms`);
});
await step('F2 a broker class is a worker group: pending at once, figures within 1 s; Investor type is Foreign | Domestic (UD162: no All)', async () => {
  await open(); await tab('who');
  must(!(await count('.tb [data-f=inv] [data-v=all]')) && await count('.tb [data-f=inv] [data-v=F].on') === 1, 'Investor type offers All, or Foreign is not pressed');
  const before = (await set('')).asks.group;
  const ms = await page.evaluate(async () => {
    const t0 = performance.now(); document.querySelector('.tb [data-f=cls] [data-v=inst]').click();
    for (;;) { await new Promise(r => requestAnimationFrame(r)); const w = document.querySelector('#card-p4 [data-body]').innerText; if (!/Asking the worker|Loading/.test(w)) return performance.now() - t0; if (performance.now() - t0 > 3000) return 9999 }
  });
  console.log(`  worker group ms: ${ms.toFixed(0)}`);
  must(ms <= 1000, `group ${ms.toFixed(0)} ms`);
  must((await set('')).asks.group === before + 1, 'the worker was not asked once');
  must(/institutional-heavy brokers only/i.test(await text('#card-p1 .ttl-s')), await text('#card-p1 .ttl-s'));
  must(await count('.tb [data-f=inv] [data-v=F].on') === 1 && !(await count('.tb [data-f=inv] button[disabled]')), 'a class changed or greyed the Investor type');
});
await step('F3 without the worker, the group and Custom panels wait with the reason; the others keep drawing', async () => {
  await open(1440, 'light', { set: 'worker=0', expect503: true });
  await page.click('#card-f2 [data-w] [data-v=c]'); await settle(600);
  must(WAIT.test(await text('#card-f2 [data-body]')) && /not available on this server/.test(await text('#card-f2 [data-body]')), await text('#card-f2 [data-body]'));
  must(!WAIT.test(await text('#card-f1 [data-body]')), 'f1 waits though its files are in');
  await page.click('.tb [data-f=cls] [data-v=ret]'); await settle(800);
  must(WAIT.test(await text('#card-f1 [data-body]')), 'f1 for a class did not wait');
  must(!WAIT.test(await text('#card-f3 [data-body]')) && /all investors, all brokers/.test(await text('#card-f3 .ttl-s')), 'f3 counts every investor and broker, and waits or does not say so');
  await page.click('#card-f3 [data-scope] [data-v=bar]'); await settle(400);
  must(WAIT.test(await text('#card-f3 [data-body]')) && /not available on this server/.test(await text('#card-f3 [data-body]')), 'f3 following the toolbar without the worker: ' + await text('#card-f3 [data-body]'));
});
await step('F4 a Custom range: broker dates only, an emptied date keeps the range, a start after the end is moved and said', async () => {
  await open();
  await page.click('#card-f1 [data-w] [data-v=c]'); await settle(500);
  const max = await page.getAttribute('#card-f1 input[data-cust=to]', 'max');
  must(max === '2026-11-09', `the range runs past the broker date: ${max}`);
  const n0 = await text('#card-f1 .cust .cn');
  await page.fill('#card-f1 input[data-cust=from]', ''); await settle(300);
  must(await text('#card-f1 .cust .cn') === n0, 'an emptied date changed the range (D-19)');
  await page.fill('#card-f1 input[data-cust=from]', '2026-11-09');
  await page.fill('#card-f1 input[data-cust=to]', '2026-11-04'); await settle(400);
  must(/moved/.test(await text('#card-f1 .cust .cn')), 'no word on the moved start');
});
await step('ERRORS M1088 (UD607): the pointer resting on a tab reads its file before the press, once; one that only crosses the tabs reads nothing', async () => {
  await open(); await settle(400);
  const files = async () => (await set('')).asks.files, f0 = await files(), d = (f, k) => (f[k] ?? 0) - (f0[k] ?? 0);
  const at = async t => { const b = await page.locator(`#tab-${t}`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] };
  const who = await at('who'), blk = await at('blk');
  await page.mouse.move(who[0], who[1]); await page.mouse.move(blk[0], blk[1]); await page.mouse.move(blk[0], blk[1] + 300); await settle(200);
  let f = await files();
  must(!d(f, 'overview-stocks') && !d(f, 'leaderboard-nonreg-recent'), `a pointer crossing the tabs read a file: ${JSON.stringify(f)}`);
  await page.mouse.move(blk[0], blk[1]); await settle(400);
  f = await files(); must(d(f, 'leaderboard-nonreg-recent') === 1, 'the tab under the pointer was not read ahead');
  // the press draws at once: no waiting text in the frame after it
  const waits = await page.evaluate(() => new Promise(ok => { const b = document.querySelector('#tab-blk'); let seen = 0; b.click(); const t0 = performance.now(), look = () => { if (/Loading/.test(document.querySelector('#tp').innerText)) seen++; if (performance.now() - t0 < 250) requestAnimationFrame(look); else ok(seen) }; requestAnimationFrame(() => setTimeout(look, 0)) }));
  await settle(200); f = await files();
  must(d(f, 'leaderboard-nonreg-recent') === 1, 'the press read the file again');
  must(waits === 0, `the tab showed Loading in ${waits} frames though its file was read`);
});
await step('N1 Nego + Cash opens on the recent file; a broker filter or an old Custom range loads the year, pending first', async () => {
  await open(); await set('fullslow=1500');
  const files0 = (await set('')).asks.files;
  await tab('blk');
  let f = (await set('')).asks.files;
  must((f['leaderboard-nonreg-recent'] ?? 0) === (files0['leaderboard-nonreg-recent'] ?? 0) + 1, `the recent file was not read once: ${JSON.stringify(f)}`);
  must(!f['leaderboard-nonreg'], `the year's file was read on open: ${JSON.stringify(f)}`);
  const c = await cards();
  must(c.every(x => x.body > 0 && !x.wait), `a Nego panel waits on the recent file: ${JSON.stringify(c.filter(x => x.wait).map(x => x.id))}`);
  const b1 = await text('#card-b1 [data-body]');
  await page.click('.tb [data-f=bcls] [data-v=inst]'); await settle(300);
  must(/Loading the year/.test(await text('#card-b1 [data-body]')) && /Loading the year/.test(await text('#card-b3 [data-body]')), 'b1 and b3 are not pending on the year');
  must(!/Loading the year/.test(await text('#card-b2 [data-body]')), 'b2 (1M within the recent rows) waits on the year');
  await settle(2200);
  must(!/Loading the year/.test(await text('#card-b1 [data-body]')) && await text('#card-b1 [data-body]') !== b1, 'b1 did not draw the class from the year');
  f = (await set('')).asks.files; must(f['leaderboard-nonreg'] === 1, `the year's file read ${f['leaderboard-nonreg']} times`);
  await open(); await set('fullslow=1500'); await tab('blk');
  await page.click('#card-b2 [data-w] [data-v=c]'); await settle(300);
  await page.fill('#card-b2 input[data-cust=from]', '2026-01-05'); await settle(300);
  must(/Loading the year/.test(await text('#card-b2 [data-body]')), 'b2 with a Custom range before the recent rows is not pending');
  await settle(2200);
  must(!/Loading the year/.test(await text('#card-b2 [data-body]')), 'b2 did not draw the old Custom range');
  await set('fullslow=0');
});
await step('F5 the Universe picker: a sector applies everywhere, Apply is off when nothing matches', async () => {
  await open();
  await page.click('#unib'); await settle(300);
  must(await count('.pk[role=dialog][aria-modal=true]') === 1, 'no Universe dialog');
  const lab = await page.locator('.pk .ugp-s').first().locator('.ugp-r .ugp-l').first().textContent();
  await page.locator('.pk .ugp-s').first().locator('.ugp-r input').first().check(); await settle(150);
  must(/\d+ of \d+ stocks match/.test(await text('.pk .ugf-m')), await text('.pk .ugf-m'));
  must(await text('.pk [data-ugf="apply"]') === 'Apply · 1', 'Apply does not count the pick: ' + await text('.pk [data-ugf="apply"]'));
  await page.click('.pk [data-ugf="apply"]'); await settle(700);
  must((await text('#unib')).includes(lab.trim()), `the button does not name ${lab}`);
  must(await count('.pk') === 0, 'the dialog stayed');
});
await step('F6 Broker: Chosen opens the shared picker (UD162): one broker Foreign, another Domestic, asks the worker for that mixed group', async () => {
  await open(); await tab('who');
  must(/Investor type/.test(await text('.tb')) && await count('.tb [data-f=inv] button') === 2 && !(await count('.tb [data-f=inv] [data-v=all]')), 'Investor type is not Foreign | Domestic');
  await page.click('.tb [data-f=brk] [data-v=sel]'); await settle(300);
  must(await count('.bpk') === 1 && await count('.bpk .bpk-c') === 5, 'no shared picker, or not None plus the four class chips (UD165 a)');
  const codes = await page.locator('.bpk .bpk-r').evaluateAll(r => r.slice(0, 2).map(x => x.dataset.code));
  await page.click(`.bpk .bpk-sd[data-code="${codes[0]}"][data-s="F"]`); await page.click(`.bpk .bpk-sd[data-code="${codes[1]}"][data-s="D"]`); await settle(100);
  must(/2 brokers chosen/.test(await text('.bpk .bpk-sel')), await text('.bpk .bpk-sel'));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'F6-picker.png') });
  const before = (await set('')).asks.group;
  await page.click('.bpk [data-apply]'); await settle(1200);
  // UD188 (the user 2026-12-10: "chosen +1"): the first code and how many more; the whole pick on its hover
  const pill = page.locator('.tb [data-f=brk] [data-v=sel]'), sorted = [...codes].sort();
  must(await pill.textContent() === `Chosen · ${sorted[0]} +1`, 'the pill: ' + await pill.textContent());
  must(await pill.getAttribute('title') === sorted.map(c => `${c} · ${c === codes[0] ? 'Foreign' : 'Domestic'}`).join(', '), 'the hover: ' + await pill.getAttribute('title'));
  must(await count('.tb [data-f=inv] button[disabled]') === 2, 'Investor type is not greyed while Broker is Chosen');
  must((await set('')).asks.group === before + 1, 'no worker ask');
  must(!WAIT.test(await text('#card-p4 [data-body]')), 'the group did not draw');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'F6-chosen.png') });
  await page.click('.tb [data-f=brk] [data-v=all]'); await settle(800);
  must(await count('.tb [data-f=inv] button[disabled]') === 0 && await count('.tb [data-f=inv] .on') === 1, 'All did not give Investor type back');
});

await step('F6b UD165 a: a class from the Chosen box with Domestic + Foreign asks that class for every investor; Broker class stays All; a toolbar class leaves it', async () => {
  await open(); await tab('who');
  await page.click('.tb [data-f=brk] [data-v=sel]'); await settle(300);
  await page.click('.bpk .bpk-c[data-cls="niche"]'); await settle(100);
  must(/Niche brokers/.test(await text('.bpk .bpk-sel')) && await count('.bpk .bpk-card [data-cs][aria-pressed="true"]') === 2, 'the class card does not hold both investor types');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'F6b-class.png') });
  const before = (await set('')).asks.group;
  await page.click('.bpk [data-apply]'); await settle(1200);
  must(/Chosen · Niche · Domestic \+ Foreign/.test(await text('.tb [data-f=brk]')), await text('.tb [data-f=brk]'));
  must(await count('.tb [data-f=cls] [data-v=all].on') === 1, 'the toolbar\'s Broker class is not All while the box holds a class');
  must((await set('')).asks.group === before + 1, 'no worker ask');
  must(/All investors · niche brokers only/i.test(await text('#card-p1 .ttl-s')), await text('#card-p1 .ttl-s'));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'F6b-chosen.png') });
  await page.click('.tb [data-f=cls] [data-v=inst]'); await settle(1000);
  must(await count('.tb [data-f=brk] [data-v=all].on') === 1 && /^Chosen$/.test((await text('.tb [data-f=brk] [data-v=sel]')).trim()), 'a toolbar class did not leave the box\'s class');
});

await step('F7 a tab switch draws its cards within 250 ms once its data is in (the prototype: 119 ms the first time)', async () => {
  await open(); await tab('who'); await tab('blk'); await tab('flow');            // the parts are in
  const ms = [];
  for (const t of ['who', 'blk', 'flow']) ms.push(await timed(`() => document.querySelector('#tab-${t}').click()`));
  console.log(`  tab switch ms: ${ms.map(x => x.toFixed(0)).join(', ')}`);
  must(ms.every(x => x <= 250), `tab switch ${ms.map(x => x.toFixed(0)).join(', ')} ms`);
});

/* ---------- C: check C1207 (the fixes of FX-B, proved in the browser) ---------- */
const hoverAt = async (sel, fx = 0.5, fy = 0.45) => { const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy); await settle(150) };
/* UD188 (CHART_INTERACTIONS.md C4, the user 2026-12-10: "kalau seandainya kita klik di y-axis kemudian kita klik hold kiri,
   kita naik turunin ... Kemana fitur ini?"): from the default view a drag down the y axis widens it past the data (Reset
   shows), a drag up narrows it, a double-click gives the default back (Reset hides) */
await step('ZA1 UD188: a scatter (f4) and a per-session chart (p1) widen their y axis from the default view, narrow it, and a double-click gives it back', async () => {
  await open();
  for (const [t, sel] of [['flow', '#sc-f4'], ['who', '#ss-p1']]) {
    await tab(t); await page.locator(sel).scrollIntoViewIfNeeded(); await settle(300);
    const host = await page.evaluate(sel => { const e = document.querySelector(sel); const h = e?.dataset.plot ? e : e?.querySelector('[data-plot]'); if (!h) return null; h.setAttribute('data-za1', '1'); return true }, sel);
    must(host, `${sel}: no zoom host`);
    const H = '[data-za1]', pl = (await page.locator(H).getAttribute('data-plot')).split(',').map(Number), sv = await page.locator(H + ' > svg').boundingBox();
    const ax = sv.x + pl[0] - 14, ay = sv.y + (pl[2] + pl[3]) / 2;
    // a scatter on a canvas (EXEC-SMOOTH-SCATTER) gives its y labels in host.__drawn; a date chart in its svg
    const ys = () => page.evaluate(() => { const h = document.querySelector('[data-za1]'); if (h.__drawn) return JSON.stringify(h.__drawn.ticks.y.filter(k => k[2] > 0.98).map(k => [k[1], Math.round(k[3])]).sort((a, b) => a[1] - b[1]));
      const sv = h.querySelector(':scope > svg'), o = sv.getBoundingClientRect(); return JSON.stringify([...sv.querySelectorAll('text[data-ax="yl"]')].map(t => [t.textContent, Math.round(t.getBoundingClientRect().top - o.top)])) });
    const rs = () => page.evaluate(() => { const b = document.querySelector('[data-za1] > .zrs'); return !!b && !b.hidden });
    const d = await ys(), r0 = await rs();
    await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax, ay + 70, { steps: 8 }); await page.mouse.up(); await settle(300);
    const w = await ys(), rw = await rs();
    await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax, ay - 160, { steps: 8 }); await page.mouse.up(); await settle(300);
    const n = await ys();
    await page.mouse.dblclick(ax, ay); await settle(300);
    const back = (await ys()) === d && !(await rs());
    await page.evaluate(() => document.querySelector('[data-za1]')?.removeAttribute('data-za1'));
    must(!r0 && w !== d && rw && n !== w && back, `${sel}: ${JSON.stringify({ first: !r0, widened: w !== d && rw, narrowed: n !== w, back })}`);
  }
});
await step('C1 the per-session charts hover and zoom (E02): p1, b1, the sp-net and b4 windows', async () => {
  await open(); await tab('who');
  await hoverAt('#ss-p1 svg');
  must(!(await page.locator('#ss-p1 .ctip').isHidden()) && /\w{3} \d+ \w{3}/.test(await text('#ss-p1 .ctip')), 'p1: no tooltip on hover');
  // UD167 (the user 2026-12-09): a horizontal line and the value chips on the Y axes join the date's line and chip
  must(await count('#ss-p1 svg .axh line') === 2 && await count('#ss-p1 svg .axh .axc') >= 2, 'p1: no crosshair, date chip or Y value chip');
  must(await page.evaluate(() => [...document.querySelectorAll('#ss-p1 svg .axh .axc')].some(t => t.getAttribute('text-anchor') === 'end' && /Rp|T|B|M|0/.test(t.textContent))), 'p1: no value chip on the left axis');
  const x0 = await page.locator('#ss-p1 text[data-ax=x]').allTextContents();
  await page.mouse.wheel(0, -400); await settle(300);
  must(!(await page.locator('#ss-p1 .zrs').isHidden()), 'p1: the wheel did not zoom (no Reset zoom)');
  must(JSON.stringify(await page.locator('#ss-p1 text[data-ax=x]').allTextContents()) !== JSON.stringify(x0), 'p1: the dates did not change');
  await page.click('#ss-p1 .zrs'); await settle(200);
  must(JSON.stringify(await page.locator('#ss-p1 text[data-ax=x]').allTextContents()) === JSON.stringify(x0), 'p1: Reset zoom did not return');
  await page.click('#card-spnet .fwx'); await settle(900);
  await hoverAt('#wsp svg'); must(!(await page.locator('#wsp .ctip').isHidden()), 'sp-net window: no tooltip');
  await page.keyboard.press('Escape'); await tab('blk');
  await hoverAt('#ss-b1 svg', 0.7); must(/Nego/.test(await text('#ss-b1 .ctip')), 'b1: no tooltip');
  await page.click('#card-b4 .fwx'); await settle(900);
  await hoverAt('#wnr svg'); must(/Close/.test(await text('#wnr .ctip')), 'b4 window: no tooltip');
});
await step('C2 a window on another broker group draws that group\'s dates (E01): 60 bars inside the plot', async () => {
  await open(); await tab('who'); await page.click('#card-spnet .fwx'); await settle(900);
  const ax0 = await page.locator('#wsp text[data-ax=x]').allTextContents();
  await page.click('.fw-k [data-ws=brk] [data-v=sel]'); await settle(300);
  const codes = await page.locator('.bpk .bpk-r').evaluateAll(r => r.slice(0, 2).map(x => x.dataset.code));
  for (const c of codes) await page.click(`.bpk .bpk-nm[data-both="${c}"]`);
  await page.click('.bpk [data-apply]'); await settle(1200);
  must(/Chosen brokers/.test(await text('.xw-s')), 'the window did not take the Chosen group');
  const ax1 = await page.locator('#wsp text[data-ax=x]').allTextContents();
  must(JSON.stringify(ax1) === JSON.stringify(ax0), `the dates moved: ${ax0} -> ${ax1}`);
  const g = await page.evaluate(() => { const [L, R] = document.querySelector('#wsp').dataset.plot.split(',').map(Number); const xs = [...document.querySelectorAll('#wsp svg rect.bup, #wsp svg rect.bdn')].map(r => +r.getAttribute('x') + +r.getAttribute('width')); return { L, R, max: Math.max(...xs), min: Math.min(...xs) } });
  must(g.max <= g.R + 0.5 && g.max > g.L + (g.R - g.L) * 0.9, `bars do not fill the plot: ${JSON.stringify(g)}`);
});
await step('C3 sp-cons: the band label above the bars (E06), the order marked on the headers, a class window (E08)', async () => {
  await open(); await tab('who'); await page.click('#card-spcons .fwx'); await settle(900);
  const b = await page.evaluate(() => ({ t: +document.querySelector('#wsp text.bandl')?.getAttribute('y'), r: +document.querySelector('#wsp rect.band')?.getAttribute('y') }));
  must(b.t > 0 && b.t < b.r, `the band label is not above the plot ${JSON.stringify(b)}`);
  must((await page.locator('.fw-r th.on').evaluateAll(t => t.map(x => x.dataset.k))).join() === 'b20,n20', 'Most buy days is not marked on the headers');
  await page.click('.fw-k [data-ws=sort] [data-v=d20]'); await settle(400);
  must((await page.locator('.fw-r th.on').evaluateAll(t => t.map(x => x.dataset.k))).join() === 'n20', 'Most accumulation is not marked');
  await page.keyboard.press('Escape'); await settle(200);
  await page.click('.tb [data-f=cls] [data-v=inst]'); await settle(1200);
  await page.click('#card-spcons .fwx'); await settle(900);
  must(await page.getAttribute('.fw-k [data-ws=cls] [data-v=inst]', 'aria-pressed') === 'true', 'the window does not show its class');
  await page.click('.fw-k [data-ws=cls] [data-v=all]'); await settle(900);
  must(/all brokers/.test(await text('.xw-s')), 'the window did not leave the class');
  await page.keyboard.press('Escape'); await settle(200);
  must(await page.getAttribute('.tb [data-f=cls] [data-v=inst]', 'aria-pressed') === 'true', 'the page\'s class changed');
});
await step('C4 a window search finds any stock of its chart, not only the listed (D11)', async () => {
  await open(); await page.click('#card-f1 .fwx'); await settle(900);
  const listed = await page.locator('.fw-r tbody tr[data-t]').evaluateAll(t => t.map(x => x.dataset.t));
  const t = (await page.locator('#card-f2 .lbr[data-t]').evaluateAll(r => r.map(x => x.dataset.t))).find(x => !listed.includes(x));
  await page.fill('.fw-r input[type=search]', t); await settle(300);
  must((await page.locator('.fw-r tbody tr[data-t]').evaluateAll(r => r.map(x => x.dataset.t))).includes(t), `${t} not found`);
  must(/whole universe/.test(await text('.fw-tn')), await text('.fw-tn'));
});
await step('C5 Nego ranges the panels cannot answer say why with the range they can (F03, F04) and a worker refusal its reason (C02)', async () => {
  await open(1440, 'light', { expect400: true }); await tab('blk');
  const yr = (await set('')).asks.files['leaderboard-nonreg'] ?? 0;
  await page.click('#card-b3 [data-w] [data-v=c]'); await settle(300);
  const min = await page.getAttribute('#card-b3 input[data-cust=from]', 'min');
  await page.fill('#card-b3 input[data-cust=from]', min); await settle(1500);
  const b3 = await text('#card-b3 [data-body]');
  must(/^Not available/.test(b3) && /at the earliest/.test(b3) && await count('#card-b3 [data-retry]') === 0, `b3: ${b3}`);
  must(((await set('')).asks.files['leaderboard-nonreg'] ?? 0) === yr, 'b3 loaded the year for a range it cannot answer');
  await page.click('#card-b2 [data-w] [data-v=c]'); await settle(2000);
  must(/^No share of value for this range/.test(await text('#card-b2 .fnf')) && !/Some fields are not valid/.test(await text('#card-b2')), `b2: ${await text('#card-b2 .fnf')}`);
  await page.click('#card-b6 [data-w] [data-v=c]'); await settle(1500);
  must(/Regular foreign net starts/.test(await text('#card-b6 .fnf')), `b6: ${await text('#card-b6 .fnf')}`);
  await open(1440, 'light', { set: 'reason=1', expect400: true }); await tab('blk');
  await page.click('#card-b2 [data-w] [data-v=c]'); await settle(300);
  await page.fill('#card-b2 input[data-cust=from]', min); await settle(2000);
  must(/Start date: on or after/.test(await text('#card-b2 .fnf')), `b2 with the worker's reason: ${await text('#card-b2 .fnf')}`);
});
await step('C6 the b4 and b5 windows draw without overview-stocks (F06)', async () => {
  await open(); const n0 = (await set('')).asks.files['overview-stocks'] ?? 0;
  await tab('blk');
  for (const id of ['b4', 'b5']) { await page.click(`#card-${id} .fwx`); await settle(800); must(await count('#wnr svg path.ln') === 1, `${id}: no close line`); await page.keyboard.press('Escape'); await settle(200) }
  must(((await set('')).asks.files['overview-stocks'] ?? 0) === n0, 'a Nego window read overview-stocks');
});
for (const [w, theme] of [[1280, 'dark'], [390, 'light']]) {
  await step(`C7 Flow at ${w} ${theme}: axis labels apart (D08), treemap labels inside their tiles (D07), muted dots dim in dark (D06)`, async () => {
    await open(w, theme);
    // EXEC-SMOOTH-SCATTER: the scatter is a canvas; its x labels are read from what it drew (host.__drawn), measured by the
    // canvas' own font
    const o = await page.evaluate(() => { const h = document.querySelector('#sc-f4'), d = h.__drawn, c = document.createElement('canvas').getContext('2d'); c.font = `10.5px ${getComputedStyle(h).fontFamily}`;
      const t = d.texts.filter(x => d.ticks.x.some(k => k[1] === x.t && k[2] > 0.98)).map(x => { const w = c.measureText(x.t).width; return { left: x.x - w / 2, right: x.x + w / 2 } }).sort((a, b) => a.left - b.left);
      let k = 0; for (let i = 1; i < t.length; i++) if (t[i].left < t[i - 1].right) k++; return k });
    must(o === 0, `${o} x labels of f4 overlap`);
    const c = await page.evaluate(() => { let k = 0; document.querySelectorAll('svg.tm g.tl').forEach(g => { const r = g.querySelector('rect').getBoundingClientRect(); g.querySelectorAll('text').forEach(t => { const b = t.getBoundingClientRect(); if (b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5) k++ }) }); return k });
    must(c === 0, `${c} treemap labels pass their tile`);
    const lum = await page.evaluate(() => { const f = document.querySelector('#sc-f4').__drawn.dots.find(d => d.fill === 'var(--lb-dim)').fill, i = document.createElement('i'); i.style.color = f; document.body.appendChild(i); const m = getComputedStyle(i).color.match(/[\d.]+/g).map(Number); i.remove(); const v = m.slice(-3).map(x => (x > 1 ? x / 255 : x)); return (v[0] + v[1] + v[2]) / 3 });
    must(theme === 'dark' ? lum < 0.3 : lum > 0.7, `muted dot lightness ${lum.toFixed(2)} in ${theme}`);
  });
}

/* ---------- U: EXEC-UI-CONSISTENCY (the user 2026-12-12: "1A 3A 4 OK 5 OK 7 OK 8 OK 10 OK") ---------- */
const focusLook = sel => page.evaluate(s => { const i = document.querySelector(s), w = i.closest('.q') ?? i, c = getComputedStyle(i), d = getComputedStyle(w);
  return { focused: document.activeElement === i, outline: c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0, ring: /0px 0px 0px [1-9]/.test(c.boxShadow + d.boxShadow), wb: d.borderTopColor, ws: d.boxShadow, ib: i === w ? '' : c.borderTopWidth + c.boxShadow } }, sel);
const noDarkLine = (f, what) => { must(f.focused && !f.outline && !f.ring, `${what}: an outline or a ring ${JSON.stringify(f)}`); must(/transparent/.test(f.wb) || +((f.wb.match(/rgba\([^)]*,\s*([\d.]+)\)/) ?? [])[1] ?? 1) <= 0.02, `${what}: the border shows ${JSON.stringify(f)}`); must(f.ws !== 'none', `${what}: no soft shadow ${JSON.stringify(f)}`); if (f.ib) must(/^0px/.test(f.ib) && /none/.test(f.ib), `${what}: the inner field draws a line ${f.ib}`) };
await step('U1 the treemap: a selected tile has no border, only a shadow, drawn on top; its window row follows and comes into view; Esc clears', async () => {
  await open();
  const t = await page.locator('#card-f1 .tl[data-t]').nth(2).getAttribute('data-t');
  await page.click(`#card-f1 .tl[data-t="${t}"]`); await settle(150);
  const m = await page.evaluate(t => { const g = document.querySelector(`#card-f1 .tl[data-t="${t}"]`), cs = getComputedStyle(g.querySelector('rect')); return { on: g.classList.contains('on'), last: g.parentNode.lastElementChild === g, stroke: cs.stroke, sw: parseFloat(cs.strokeWidth) || 0, filter: cs.filter } }, t);
  must(m.on && m.last && (m.stroke === 'none' || m.sw === 0) && /drop-shadow/.test(m.filter), `selected tile ${JSON.stringify(m)}`);
  await page.keyboard.press('Escape'); await settle(100);
  must(await count('#card-f1 .tl.on') === 0, 'Esc did not clear the selection');
  await page.click('#card-f1 .fwx'); await settle(800);
  const rows = await page.locator('.fw .fw-r tbody tr[data-t]').evaluateAll(r => r.map(x => x.dataset.t)), tiles = await page.locator('.fw .tl[data-t]').evaluateAll(g => g.map(x => x.dataset.t));
  const far = tiles.find(x => rows.indexOf(x) > 12) ?? tiles[tiles.length - 1];
  await page.click(`.fw .tl[data-t="${far}"]`); await settle(900);
  const r = await page.evaluate(t => { const tr = document.querySelector(`.fw .fw-r tbody tr[data-t="${t}"]`), tw = document.querySelector('.fw .fw-r .tw'); if (!tr) return null; const a = tr.getBoundingClientRect(), b = tw.getBoundingClientRect(), c = getComputedStyle(tr.cells[0]); return { on: tr.classList.contains('on'), inView: a.top >= b.top && a.bottom <= b.bottom + 1, ribbon: c.boxShadow, h: a.height } }, far);
  // the row is 36 px (T5), grown at most 1.5x so the window's table shows whole rows (T2, EXEC-TERMINAL-REFINE R24)
  must(r && r.on && r.inView && /inset/.test(r.ribbon) && r.h >= 35.5 && r.h <= 54, `the row of a clicked tile ${JSON.stringify(r)}`);
});
await step('U2 the scatters (UI-ENHANCE-BATCH 2, 7): f4 marks its selected dot as opsi 2 on the card (filled, guides from the axes stopping at the dot, chips held); p5 and b3 mark none on the card, opsi 2 in their window', async () => {
  await open();
  // EXEC-SMOOTH-SCATTER: the dots are on a canvas: their places are read from what it drew (host.__drawn, canvas px)
  const dot = s => page.evaluate(s => { const h = document.querySelector(s), ds = h.__drawn.dots.filter(d => d.fill !== 'var(--lb-dim)' && d.fill !== 'var(--text)'), c = ds[2] ?? h.__drawn.dots[0]; h.closest('.card')?.scrollIntoView({ block: 'center' }); const b = h.querySelector('canvas.ssc').getBoundingClientRect(); return { x: b.x + c.x, y: b.y + c.y, t: c.n } }, s);
  const opt2 = s => page.evaluate(s => { const h = document.querySelector(s), c = h.__drawn.dots.find(d => d.fill === 'var(--text)'); if (!c) return null;
    const cx = c.x, cy = c.y, ls = [...h.querySelectorAll(':scope > svg g.axh line')].map(l => [+l.getAttribute('x1'), +l.getAttribute('y1'), +l.getAttribute('x2'), +l.getAttribute('y2')]);
    const chips = [...h.querySelectorAll(':scope > svg g.axh text.axc')].map(t => t.textContent);
    const stops = ls.length === 2 && ls.every(l => Math.abs(l[0] - l[2]) < 0.6 ? Math.abs(Math.min(l[1], l[3]) - cy) < 0.6 : Math.abs(Math.max(l[0], l[2]) - cx) < 0.6);
    return { ring: h.__drawn.dots.some(d => d.fill === 'none'), stops, chips: chips.length } }, s);
  let d = await dot('#sc-f4'); await page.mouse.click(d.x, d.y); await page.mouse.move(5, 5); await settle(200);
  let m = await opt2('#sc-f4');
  must(m && !m.ring && m.stops && m.chips >= 2, 'f4 card: not opsi 2 (filled dot, guides stopping at it, two chips): ' + JSON.stringify(m));
  for (const [tb, id] of [['who', 'p5'], ['blk', 'b3']]) {
    await tab(tb); d = await dot(`#sc-${id}`); await page.mouse.click(d.x, d.y); await settle(150);
    must(await page.evaluate(() => document.querySelector('#openT').disabled === false), `${id}: the click did not select`);
    must(await page.evaluate(id => !document.querySelector(`#sc-${id}`).__drawn.dots.some(d => d.fill === 'var(--text)'), id), `${id}: a selected mark is drawn on the card`);
    await page.click(`#card-${id} .fwx`); await settle(500);
    if (await count('.xw') === 1) {
      await page.mouse.move(5, 5); await settle(150);
      m = await opt2(`#wsc-${id}`);
      const dbg = await page.evaluate(id => ({ sel: document.querySelector('#openT')?.title, dots: document.querySelector(`#wsc-${id}`)?.__drawn?.dots.length, picked: document.querySelector('.xw .fw-tab tr.on')?.dataset.t }), id);
      must(m && m.stops && m.chips >= 2, `${id} window: not opsi 2: ` + JSON.stringify({ m, dbg, d }));
      // UI-ENHANCE-BATCH 4: a zoom of the window's scatter lists only the stocks in its view, Reset zoom lists them all
      const before = await count('.xw .fw-tab tbody tr');
      const sb = await page.locator(`#wsc-${id} > svg`).boundingBox();
      await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, -200); await settle(60) }
      await settle(300);
      const sub = await page.evaluate(() => document.querySelector('.xw .fw-ts')?.textContent || ''), mm = sub.match(/^(\d+) of (\d+) stocks in the chart's view/);
      must(mm && +mm[1] < +mm[2], `${id} window: the table did not follow the zoom ("${sub}"; the table draws its rows in view, ${before} drawn)`);
      await page.click('.xw .zrs').catch(() => {}); await settle(300);
      const back = await page.evaluate(() => document.querySelector('.xw .fw-ts')?.textContent || '');
      must(/^\d+$/.test(back.trim()), `${id} window: Reset zoom did not list every stock again ("${back}")`);
      await page.keyboard.press('Escape'); await settle(300);
    }
  }
});
await step('U5 UI-ENHANCE-BATCH 1, 3, 5, 6, 10: the rank chart zooms with the wheel and shows the ticker on its rank axis; the tab underline shows; the tabs stay with the filter bar; a clicked sector draws no outline; the chart+table windows split as one; the cards are one width', async () => {
  await open();
  // 5: the selected tab's underline is painted (inside the tab, not cut by the tab bar)
  const ul = await page.evaluate(() => { const b = document.querySelector('.tabs [aria-selected="true"]'), a = getComputedStyle(b, '::after'); return { bg: a.backgroundColor, bottom: a.bottom } });
  must(ul.bottom === '0px' && !/rgba\(0, 0, 0, 0\)/.test(ul.bg), 'the selected tab has no visible underline: ' + JSON.stringify(ul));
  // 10: every card of the three tabs is one width
  const widths = new Set();
  for (const t of ['flow', 'who', 'blk']) { await tab(t); (await page.evaluate(() => [...document.querySelectorAll('.lbcard')].filter(c => c.offsetParent).map(c => Math.round(c.getBoundingClientRect().width)))).forEach(w => widths.add(w)) }
  must(widths.size === 1, 'the cards are not one width: ' + [...widths].join(', '));
  // 6: scrolled down, the tabs and the filter bar stay at the top together
  await page.evaluate(() => document.querySelector('.page').scrollTo(0, 900)); await settle(200);
  const st = await page.evaluate(() => { const t = document.querySelector('.tabs').getBoundingClientRect(), b = document.querySelector('.tb').getBoundingClientRect(); return { t: Math.round(t.top), tb: Math.round(b.top), tbBottom: Math.round(b.bottom) } });
  must(st.t >= -1 && st.t < 40 && st.tb > st.t && st.tbBottom < 160, 'the tabs did not stay with the filter bar: ' + JSON.stringify(st));
  await page.evaluate(() => document.querySelector('.page').scrollTo(0, 0)); await settle(200);
  // 1: the rank chart of a rank window: the wheel zooms, the hover chips read the value and "TICK · #n", nothing above the plot
  await tab('flow'); await page.click('#card-f2 .fwx'); await settle(700);
  const sv = await page.locator('.xw .dist svg').boundingBox();
  await page.mouse.move(sv.x + sv.width * 0.5, sv.y + 40); await settle(100);
  let ch = await page.evaluate(() => [...document.querySelectorAll('.xw .dist g.axh text.axc')].map(t => t.textContent));
  must(ch.length >= 2 && ch.some(t => /^\S+ · #\d+$/.test(t)) && !(await count('.xw .dist .dmt')), 'the rank chart hover is not on the axes: ' + JSON.stringify(ch));
  const ticks0 = await page.evaluate(() => [...document.querySelectorAll('.xw .dist .dax text[data-ax="x"]')].map(t => t.textContent));
  for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, -200); await settle(50) }
  const ticks1 = await page.evaluate(() => [...document.querySelectorAll('.xw .dist .dax text[data-ax="x"]')].map(t => t.textContent));
  must(JSON.stringify(ticks0) !== JSON.stringify(ticks1) && await page.evaluate(() => !document.querySelector('.xw .dist .zrs').hidden), 'the wheel did not zoom the ranks: ' + JSON.stringify([ticks0, ticks1]));
  await page.click('.xw .dist .zrs'); await settle(200);
  must(await page.evaluate(() => document.querySelector('.xw .dist .zrs').hidden), 'Reset zoom did not give the whole universe back');
  must(!(await count('.xw .xw-b input[type=range], .xw .dist + .xbar')), 'a horizontal bar under the rank chart (the user: none)');
  await page.keyboard.press('Escape'); await settle(300);
  // 10: the chart+table windows split as Non-regular value per session (the chart column is one width)
  const cw = [];
  for (const [t, id] of [['blk', 'b1'], ['blk', 'b4'], ['blk', 'b5'], ['who', 'p1']]) { await tab(t); await page.click(`#card-${id} .fwx`); await settle(700); cw.push(await page.evaluate(() => Math.round(document.querySelector('.xw .fw-l').getBoundingClientRect().width))); await page.keyboard.press('Escape'); await settle(300) }
  must(new Set(cw).size === 1, 'the chart column of the chart+table windows differs: ' + cw.join(', '));
  // 3: a sector clicked in the Foreign sector rotation window draws no outline (a mouse click; the keyboard ring stays)
  await tab('who'); await page.click('#card-p2 .fwx'); await settle(700);
  const sr = await page.locator('.xw .sr').first().boundingBox(); await page.mouse.click(sr.x + 30, sr.y + sr.height / 2); await settle(300);
  const ol = await page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { tag: e.tagName, style: s.outlineStyle, w: s.outlineWidth, c: s.outlineColor } });
  must(ol.style === 'none' || /rgba\(0, 0, 0, 0\)|transparent/.test(ol.c) || ol.w === '0px', 'a clicked sector draws an outline: ' + JSON.stringify(ol));
  await page.keyboard.press('Escape'); await settle(300);
});
/* the user 2026-12-26 ("B, bangun keduanya"): "Follow toolbar" on f3 and f6, and the picked range that stays on the rank chart */
await step('SC1 Follow toolbar: the switch on the card and in its window, Foreign and Domestic without the worker, a class with the answer the page asks for anyway', async () => {
  await open();
  const asks0 = (await set('')).asks, sub = id => text(`#card-${id} .ttl-s`), first = id => text(`#card-${id} .lbr`);
  must(await count('#card-f3 [data-scope] [data-v=all].on') && await count('#card-f5 [data-scope] [data-v=all].on') && await count('#card-f6 [data-scope] [data-v=all].on') && await count('.lbcard [data-scope]') === 3, 'the switches are not f3, f5 and f6 on All investors');
  const all = await first('f3');
  await page.click('.tb [data-f=inv] [data-v=D]'); await settle(200); must(await first('f3') === all, 'All investors followed the toolbar');
  await page.click('.tb [data-f=inv] [data-v=F]'); await page.click('#card-f3 [data-scope] [data-v=bar]'); await page.click('#card-f6 [data-scope] [data-v=bar]'); await settle(400);
  const f = await first('f3'); must(f !== all && /Foreign investors, all brokers/.test(await sub('f3')), 'f3 did not follow Foreign: ' + await sub('f3'));
  must(await page.evaluate(() => document.activeElement?.closest('[data-scope]')?.dataset.scope) === 'f6', 'the focus left the pressed switch');
  const ms = await timed(`() => document.querySelector('.tb [data-f=inv] [data-v=D]').click()`); must(ms <= 250 && await first('f3') !== f, `Domestic took ${ms.toFixed(0)} ms or changed nothing`);
  let a = (await set('')).asks; must(a.group === asks0.group && a.custom === asks0.custom, 'Foreign or Domestic asked the worker');
  await page.click('.tb [data-f=cls] [data-v=inst]'); await settle(800);
  a = (await set('')).asks; must(a.group === asks0.group + 1 && a.custom === asks0.custom, `a class asked the worker ${a.group - asks0.group} times for a group, ${a.custom - asks0.custom} for a range`);
  must(/institutional-heavy brokers only/.test(await sub('f3')) && /Broker class not used/.test(await sub('f6')), 'the subtitles do not say whose trades: ' + await sub('f6'));
  await page.click('#card-f3 .fwx'); await settle(700);
  must(await count('.xw [data-scope=f3] [data-v=bar].on') === 1 && /institutional-heavy/.test(await text('.xw .xw-s')) && /no tag shows here/.test(await text('.xw .fw-f')), 'the window does not follow its card');
  await page.click('.xw [data-scope=f3] [data-v=all]'); await settle(400);
  must(await count('#card-f3 [data-scope] [data-v=all].on') === 1 && await first('f3') === all && /Big Acc, ≥ \+6 Acc/.test(await text('.xw .fw-f')), 'the window\'s switch did not move its card');
  await page.keyboard.press('Escape');
});
await step('SC3 f5 following a group: chosen brokers too few say so, a group with few stocks counts them on the card and in its window (UD950)', async () => {
  await open(1440, 'light', { set: 'few=1' }); await page.click('#card-f5 [data-scope] [data-v=bar]'); await settle(400);
  const n = await count('#card-f5 .lbr'), note = await text('#card-f5 .fnf');
  must(n > 0 && n <= 3 && new RegExp(`^Only ${n} of \\d+ stocks ha(s|ve) 10 net buyers here$`).test(note), `f5 under Foreign: ${n} rows, note "${note}"`);
  must(/No more stocks\.$/.test((await text('#card-f5 [data-body]')).trim()), 'the empty second column of f5: ' + await text('#card-f5 [data-body]'));
  await page.click('#card-f5 .fwx'); await settle(500); must((await text('.xw .tnote')) === note && !/Pctl \d/.test(await text('.xw .fw-l')), 'the window of f5: ' + await text('.xw .tnote')); await page.keyboard.press('Escape'); await settle(200);
  await page.click('#card-f5 [data-w] [data-v="5"]'); await settle(300);
  must(/Not available/.test(await text('#card-f5 [data-body]')) && /No stock has 10 net buyers among the toolbar's investors and brokers over 5D/.test(await text('#card-f5 [data-body]')) && !(await text('#card-f5 .fnf')), 'f5 without a stock: ' + await text('#card-f5 [data-body]'));
  await page.click('#card-f5 [data-scope] [data-v=all]'); await settle(300); must(await count('#card-f5 .lbr') === 20 && !(await text('#card-f5 .fnf')), 'All investors did not give the 20 back'); await page.click('#card-f5 [data-scope] [data-v=bar]');
  await page.click('.tb [data-f=brk] [data-v=sel]'); await settle(300); await page.getByRole('button', { name: 'Domestic' }).nth(1).click(); await page.getByRole('button', { name: /^Apply/ }).click(); await settle(700);
  must(/Not available/.test(await text('#card-f5 [data-body]')) && /at least 10 net buyers in a stock, and 1 broker is chosen/.test(await text('#card-f5 [data-body]')), 'one chosen broker on f5: ' + await text('#card-f5 [data-body]'));
  await page.click('#card-f5 .fwx'); await settle(500); must(/at least 10 net buyers/.test(await text('.xw .fw-l')), 'the window of f5 does not say why'); await page.keyboard.press('Escape');
});
await step('SC4 the daily nets of a group are asked for by Participants and f1 Custom only, once (UD951)', async () => {
  await open(); const a0 = (await set('')).asks;
  await page.click('.tb [data-f=cls] [data-v=ret]'); await settle(800);
  let a = (await set('')).asks; must(a.group === a0.group + 1 && a.whole === a0.whole, `Flow asked ${a.group - a0.group} groups, ${a.whole - a0.whole} whole`);
  await page.hover('#tab-who'); await settle(300); await tab('who'); a = (await set('')).asks;
  must(a.group === a0.group + 2 && a.whole === a0.whole + 1 && !WAIT.test(await text('#card-p5 [data-body]')), `Participants: ${a.group - a0.group} asks, ${a.whole - a0.whole} whole`);
  await tab('flow'); await page.click('#card-f1 [data-w] [data-v=c]'); await settle(600); a = (await set('')).asks;
  must(a.whole === a0.whole + 1 && !WAIT.test(await text('#card-f1 [data-body]')), 'f1 Custom asked again for what the page holds');
  // the other way round: a group picked on Participants is asked once, whole, and Flow reads it
  await tab('who'); const b0 = (await set('')).asks; await page.click('.tb [data-f=cls] [data-v=mixed]'); await settle(800); await tab('flow');
  a = (await set('')).asks; must(a.group === b0.group + 1 && a.whole === b0.whole + 1 && !WAIT.test(await text('#card-f2 [data-body]')), `from Participants: ${a.group - b0.group} asks`);
});
await step('SC2 the three switch cards at every laptop width and a phone: one line or two, alike on every card, on one left edge, nothing past the card', async () => {
  await open();                                                       // its own page: it leaned on the step before it
  const bad = [];
  for (const w of [390, 800, 1152, 1184, 1216, 1248, 1280, 1312, 1344, 1366, 1376, 1408, 1440, 1472, 1504, 1536, 1920]) {
    await page.setViewportSize({ width: w >= 1000 ? w - 56 : w, height: 900 }); await settle(260);
    const g = await page.evaluate(() => ['f3', 'f5', 'f6'].map(id => { const c = document.querySelector(`#card-${id} .ctls`), b = c.getBoundingClientRect(), k = [...c.children].map(e => e.getBoundingClientRect()); return { lines: new Set(k.map(x => Math.round(x.top + x.height / 2))).size, left: k.map(x => Math.round(x.left - b.left)), over: Math.max(...k.map(x => x.right)) - b.right, sw: document.getElementById('view').scrollWidth - document.getElementById('view').clientWidth } }));
    if (new Set(g.map(x => x.lines)).size > 1 || g.some(x => x.over > 0.5 || x.sw > 1 || (x.lines === 2 ? x.left.some(v => v) : x.left[0]))) bad.push(`${w}: ${JSON.stringify(g)}`);
  }
  must(!bad.length, bad.join(' | '));
  // every row of cards starts its figures at one height and ends at one, whatever the lines of the heads (Flow and Nego + Cash)
  const rows = [];
  for (const w of [780, 1100, 1160, 1248, 1366, 1440, 1536, 1920]) for (const t of ['flow', 'blk']) {
    await page.setViewportSize({ width: w >= 1000 ? w - 56 : w, height: 900 }); await page.click(`#tab-${t}`); await settle(300);
    const r = await page.evaluate(() => { const by = new Map(); for (const c of document.querySelectorAll('.lb-g.g3>.lbcard')) { const b = c.getBoundingClientRect(), k = Math.round(b.top); by.set(k, [...(by.get(k) ?? []), [Math.round(c.querySelector('.card-b').getBoundingClientRect().top), Math.round(b.bottom)]]) } return [...by.values()].filter(x => new Set(x.map(String)).size > 1) });
    if (r.length) rows.push(`${w} ${t}: ${JSON.stringify(r)}`);
  }
  must(!rows.length, 'cards of a row stand at different heights: ' + rows.join(' | '));
});
await step('RG1 a range picked on the rank chart stays marked after the release, through a zoom, a redraw and Show chart, until it is cleared (C14)', async () => {
  await open(); await page.click('#card-f5 .fwx'); await settle(700);
  const st = () => page.evaluate(() => { const q = s => [...document.querySelectorAll('.xw ' + s)], b = document.querySelector('.xw .dist .rb')?.getBBox(); return { band: b && [Math.round(b.x), Math.round(b.width)], edges: q('.dist .re').length, pills: q('.dist .rpt').map(t => t.textContent), px: q('.dist .rp').map(r => { const x = r.getBBox(); return [x.x, x.x + x.width] }), ticks: q('.dist .dax text[data-ax="x"]').map(t => { const x = t.getBBox(); return [x.x, x.x + x.width] }), head: document.querySelector('.xw .fw-tn')?.textContent, rows: +(document.querySelector('.xw .fw-tab tbody')?.dataset.n ?? 0), svg: document.querySelector('.xw .dist svg')?.clientWidth } });
  const sv = await page.locator('.xw .dist svg').boundingBox(), X = f => sv.x + 62 + (sv.width - 70) * f, Y = sv.y + sv.height * 0.4;
  const drag = async (a, b, up = true) => { await page.mouse.move(X(a), Y); await page.mouse.down(); await page.mouse.move(X((a + b) / 2), Y, { steps: 3 }); await page.mouse.move(X(b), Y, { steps: 3 }); if (up) { await page.mouse.up(); await page.mouse.move(sv.x + 5, sv.y - 30) } await settle(150) };
  const apart = s => { const p = s.px; return p.every(([a, b]) => a >= 0 && b <= s.svg) && (p.length < 2 || p[1][0] - p[0][1] >= 3) && s.ticks.every(([a, b]) => p.every(([c, d]) => b <= c || a >= d)) };
  must((await st()).band === undefined, 'a range is marked before any was picked');
  await drag(0.3, 0.5, false); let s = await st();
  must(s.band && /in the selected range · \d+ stocks/.test(s.head), 'the band and the table do not follow the drag: ' + JSON.stringify(s));
  await page.mouse.up(); await page.mouse.move(sv.x + 5, sv.y - 30); await settle(150); s = await st();
  const n = +s.head.match(/· (\d+) stocks/)[1], [r0, r1] = s.pills.map(t => +t.split('#')[1]), names = s.head.split('· ').pop().split(' → ');
  must(s.band && s.edges === 2 && s.pills.length === 2 && r1 - r0 + 1 === n && s.pills[0].startsWith(names[0] + ' ·') && s.pills[1].startsWith(names[1] + ' ·') && apart(s), 'the mark after the release: ' + JSON.stringify(s));
  // the ends of the chart and a few stocks: the pills stay apart and inside, no tick label under them
  for (const [a, b] of [[0, 0.015], [0.985, 0.999], [0.5, 0.512]]) { await drag(a, b); const q = await st(); must(q.pills.length === 2 && apart(q), `the pills of ${a}-${b}: ` + JSON.stringify(q)) }
  await drag(0.3, 0.5); s = await st();
  // Escape while dragging gives the range before it back, and the window stays
  await drag(0.7, 0.9, false); must((await st()).head !== s.head, 'the second drag changed nothing'); await page.keyboard.press('Escape'); await page.mouse.up(); await settle(200);
  must(await count('.xw') === 1 && (await st()).head === s.head && JSON.stringify((await st()).pills) === JSON.stringify(s.pills), 'Escape did not give the range back, or closed the window');
  // a zoom moves the mark with its bars; Reset zoom gives it back; a click still picks a stock beside it
  await page.mouse.move(X(0.4), Y); for (let k = 0; k < 4; k++) { await page.mouse.wheel(0, -200); await settle(60) } await settle(300);
  const z = await st(); must(z.band[1] > s.band[1] * 1.3 && z.head === s.head, 'the band did not zoom with the bars: ' + JSON.stringify([s.band, z.band]));
  await page.click('.xw .dist .zrs'); await settle(400); must(JSON.stringify((await st()).band) === JSON.stringify(s.band), 'Reset zoom did not give the mark back');
  await page.mouse.click(X(0.4), Y); await settle(200); must((await st()).head === s.head && (await st()).band && await count('.xw .fw-tab tr.on') === 1, 'a click on a stock lost the range or picked nothing');
  await page.click('.xw [data-big]'); await settle(400); await page.click('.xw [data-big]'); await settle(500); must(JSON.stringify((await st()).pills) === JSON.stringify(s.pills), 'Show chart lost the mark');
  await page.click('.xw [data-clrr]'); await settle(200); let c = await st(); must(!c.band && !c.pills.length && !/selected range/.test(c.head) && c.ticks.length >= 6, 'Clear range left the mark: ' + JSON.stringify(c));
  // another window ranks other stocks there: the range is let go, never moved onto stocks nobody picked
  await drag(0.3, 0.5); await page.click('.xw [data-w] [data-v="20"]'); await settle(500); c = await st(); must(!c.band && !/selected range/.test(c.head), 'the range outlived the window it was picked in: ' + c.head);
});
/* EXEC-TERMINAL-REFINE R13 (the user 2026-12-15: "shift + scroll = horizontal scroll"; CHART_INTERACTIONS C2, C3): on the
   rank chart Shift + wheel, and a sideways swipe, move along the ranks and keep the span; zoomed out to the whole universe it
   stays; the plain wheel still zooms */
await step('R13 the rank chart: Shift + wheel and a sideways swipe move along the ranks with the span kept; the wheel still zooms', async () => {
  await open(); await tab('flow'); await page.click('#card-f2 .fwx'); await settle(700);
  const span = () => page.evaluate(() => { const n = [...document.querySelectorAll('.xw .dist .dax text[data-ax="x"]')].map(t => +t.textContent.slice(1)); return [n[0], n[n.length - 1], n.length] });
  const sv = await page.locator('.xw .dist svg').boundingBox(); await page.mouse.move(sv.x + sv.width * 0.3, sv.y + sv.height * 0.4);
  const full = await span();
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, 300); await page.keyboard.up('Shift'); await settle(300);
  must(JSON.stringify(await span()) === JSON.stringify(full) && await page.evaluate(() => document.querySelector('.xw .dist .zrs').hidden), 'Shift + wheel moved the whole universe');
  for (let k = 0; k < 6; k++) { await page.mouse.wheel(0, -200); await settle(40) } await settle(300);
  const z = await span(); must(z[1] - z[0] < full[1] - full[0], `the wheel did not zoom: ${JSON.stringify([full, z])}`);
  await page.keyboard.down('Shift'); for (let k = 0; k < 3; k++) { await page.mouse.wheel(0, 200); await settle(40) } await page.keyboard.up('Shift'); await settle(300);
  const m = await span(); must(m[0] > z[0] && Math.abs((m[1] - m[0]) - (z[1] - z[0])) <= 10, `Shift + wheel did not move along the ranks with the span kept: ${JSON.stringify([z, m])}`);
  await page.mouse.wheel(-200, 0); await settle(300);
  const b = await span(); must(b[0] < m[0] && Math.abs((b[1] - b[0]) - (m[1] - m[0])) <= 10, `a sideways swipe did not move back along the ranks: ${JSON.stringify([m, b])}`);
  await page.keyboard.press('Escape'); await settle(300);
});
/* EXEC-TERMINAL-REFINE R17 (the user 2026-12-15: "module leader board yang ada table di dalamnya tapi diatasnya ada chart ...
   tambahkan fitur enlarge table seperti yang ada di sector analysis"): every window whose right panel holds a chart above its
   table (the seven rank windows) has "Enlarge table" by the table's search: the table takes the whole right panel and the
   button reads "Show chart"; the left panel stays; kept across the window's redraws, not after it closes */
const RANKW = [['flow', 'f1'], ['flow', 'f2'], ['flow', 'f3'], ['flow', 'f5'], ['flow', 'f6'], ['who', 'p4'], ['blk', 'b2']];
for (const w of [1440, 1152, 390]) await step(`R17 the rank windows: Enlarge table gives the table the right panel, Show chart gives the chart back (${w})`, async () => {
  await open(w); const bad = [];
  const geo = () => page.evaluate(() => { const r = q => document.querySelector(q)?.getBoundingClientRect(), R = r('.xw .fw-r'), T = r('.xw .fw-tab'), H = r('.xw .fw-tt'), L = r('.xw .fw-l'), b = document.querySelector('.xw #fw-big');
    return { R: R && [R.top, R.bottom], T: T && [T.top, T.bottom], H: H && H.top, L: L && [L.width, L.height], chart: !!document.querySelector('.xw .fw-dist'), btn: b?.textContent, pressed: b?.getAttribute('aria-pressed'), bIn: !!b && b.getBoundingClientRect().right <= R.right + 0.5, side: document.documentElement.scrollWidth > innerWidth + 1 } });
  for (const [t, id] of RANKW) {
    await tab(t); await page.click(`#card-${id} .fwx`); await settle(700);
    const a = await geo();
    if (!a.chart || a.btn !== 'Enlarge table' || a.pressed !== 'false' || !a.bIn) { bad.push(`${id}: before ${JSON.stringify(a)}`); await page.keyboard.press('Escape'); await settle(300); continue }
    await page.click('.xw #fw-big'); await settle(300);
    const b = await geo();
    if (b.chart || b.btn !== 'Show chart' || b.pressed !== 'true') bad.push(`${id}: enlarged ${JSON.stringify(b)}`);
    if (w >= 1000 && (b.H - b.R[0] > 16 || Math.abs(b.T[1] - a.T[1]) > 1)) bad.push(`${id}: the table does not fill the right panel (${JSON.stringify([a, b])})`);
    if (Math.abs(b.L[0] - a.L[0]) > 1 || (w >= 1000 && Math.abs(b.L[1] - a.L[1]) > 1)) bad.push(`${id}: the left panel changed (${JSON.stringify([a.L, b.L])})`);
    if (b.side) bad.push(`${id}: sideways scroll`);
    if (await page.evaluate(() => document.activeElement?.id) !== 'fw-big') bad.push(`${id}: the focus left the button`);
    if (id === 'f2') { await page.locator('.xw .fw-k .seg button').nth(1).click(); await settle(400); const c = await geo(); if (c.chart || c.btn !== 'Show chart') bad.push(`${id}: a window control redrew the chart back ${JSON.stringify(c)}`) }
    await page.click('.xw #fw-big'); await settle(400);
    const d = await geo(); if (!d.chart || d.btn !== 'Enlarge table' || !(await count('.xw .dist svg'))) bad.push(`${id}: Show chart ${JSON.stringify(d)}`);
    await page.click('.xw #fw-big'); await settle(200); await page.keyboard.press('Escape'); await settle(300);
    await page.click(`#card-${id} .fwx`); await settle(600);
    const e = await geo(); if (!e.chart || e.btn !== 'Enlarge table') bad.push(`${id}: kept after the window closed ${JSON.stringify(e)}`);
    await page.keyboard.press('Escape'); await settle(300);
  }
  // a window with its chart beside the table (not above it) has no such button
  await tab('flow'); await page.click('#card-f4 .fwx'); await settle(600);
  if (await count('.xw #fw-big')) bad.push('f4: an Enlarge table in a window without a chart above its table');
  await page.keyboard.press('Escape'); await settle(300);
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await step('U3 the per-session charts: the legend above, a click hides a series; a clicked day is marked and its window row follows both ways', async () => {
  await open(); await tab('who');
  const lg = await page.evaluate(() => { const s = document.querySelector('#ss-p1'), l = s.previousElementSibling; return { ok: l.classList.contains('xlg'), n: l.querySelectorAll('.xlg-i').length, above: l.getBoundingClientRect().bottom <= s.getBoundingClientRect().top + 1 } });
  must(lg.ok && lg.n === 4 && lg.above, `p1 legend ${JSON.stringify(lg)}`);
  await page.click('#card-p1 .xlg-i[data-k="e"]'); await settle(150);
  must(await count('#ss-p1 .ln2') === 0 && await count('#card-p1 .xlg-i.off[data-k="e"]') === 1, 'IHSG did not hide');
  await page.click('#card-p1 .fwx'); await settle(900);
  const b = await page.locator('#wss-p1 svg').boundingBox();
  await page.mouse.click(b.x + b.width * 0.2, b.y + b.height * 0.5); await settle(800);
  const r = await page.evaluate(() => { const tr = document.querySelector('.fw .fw-r tbody tr.on'), tw = document.querySelector('.fw .fw-r .tw'); if (!tr) return null; const a = tr.getBoundingClientRect(), c = tw.getBoundingClientRect(); return { inView: a.top >= c.top && a.bottom <= c.bottom + 1, band: document.querySelectorAll('#wss-p1 .dsb').length } });
  must(r && r.inView && r.band === 1, `day -> row ${JSON.stringify(r)}`);
  const x0 = await page.getAttribute('#wss-p1 .dsl', 'x1');
  await page.locator('.fw .fw-r tbody tr[data-t]').nth(1).click(); await settle(150);
  must((await page.getAttribute('#wss-p1 .dsl', 'x1')) !== x0, 'a row did not mark its day');
});
await step('U4 sort, sectors, windows and fields: the shared mark and note, a sector click selects (no window), the window resizes, every field focuses without a line', async () => {
  await open(); await tab('who');
  await page.click('#card-spnet th[data-k="n5"]'); await settle(150);
  must(/^\s*Clear sort\s*$/.test(await text('#card-spnet .tnote')) && /▼$/.test((await text('#card-spnet th[data-k="n5"]')).trim()), 'one key: no Clear sort or no ▼');
  await page.click('#card-spnet th[data-k="nv5"]'); await settle(150);
  must(/Ranked by .*↓ \+ .*↓ · Clear sort/.test(await text('#card-spnet .tnote')) && /▼2$/.test((await text('#card-spnet th[data-k="nv5"]')).trim()), 'two keys: no note or no rank');
  await page.click('#card-spnet .tnote [data-clr]'); await settle(150);
  const sec = await page.locator('#card-p2 g.sr[data-sec]').nth(1).getAttribute('data-sec');
  await page.click(`#card-p2 g.sr[data-sec="${sec}"] text.sl`); await settle(200);
  must(await count('.fw') === 0 && await count(`#card-p2 g.sr.on[data-sec="${sec}"]`) === 1, 'a sector click opened a window or marked nothing');
  await page.click('#card-p2 .fwx'); await settle(900);
  must((await text('.fw .fw-tn')).includes(sec), 'the window did not open on the selected sector');
  const w0 = await page.locator('.fw').boundingBox();
  await page.mouse.move(w0.x + w0.width - 3, w0.y + w0.height - 3); await page.mouse.down(); await page.mouse.move(w0.x + w0.width - 303, w0.y + w0.height - 103, { steps: 6 }); await page.mouse.up(); await settle(700);
  const w1 = await page.evaluate(() => { const b = document.querySelector('.fw').getBoundingClientRect(), s = document.querySelector('.fw .dblw svg').getBoundingClientRect(), l = document.querySelector('.fw .fw-l').getBoundingClientRect(); return { w: b.width, svg: s.width, l: l.width } });
  must(w1.w < w0.width - 200 && w1.svg <= w1.l, `the window did not resize or its chart did not follow ${JSON.stringify(w1)}`);
  await page.keyboard.press('Escape'); await settle(200);
  await page.click('#card-spnet .spq input'); await settle(400); noDarkLine(await focusLook('#card-spnet .spq input'), 'card search');
  await page.click('#card-spnet .fwx'); await settle(800);
  await page.click('.fw .fw-k input[data-ws="q"]'); await settle(400); noDarkLine(await focusLook('.fw .fw-k input[data-ws="q"]'), 'window search');
  await page.focus('.fw .fw-k select[data-ws="sec"]'); await settle(400); noDarkLine(await focusLook('.fw .fw-k select[data-ws="sec"]'), 'window select');
  await page.keyboard.press('Escape'); await settle(200); await tab('flow');
  await page.click('#card-f1 .seg[data-w] button[data-v="c"]'); await settle(1200);
  await page.click('#card-f1 input[data-cust="from"]'); await settle(400); noDarkLine(await focusLook('#card-f1 input[data-cust="from"]'), 'Custom date');
});

/* ---------- M: a phone ---------- */
/* EXEC-REFINE-23DEC D15, D16, D18 (the user 2026-12-23): UI_TABLES_LAYOUT T1 on every table of the page (the widths left over
   in equal gaps of the typical row, read from the text), the Foreign table, the ⓘ and the bar's sentence */
const gapsAll = () => page.evaluate(() => {
  const med = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }, R = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() };
  return [...document.querySelectorAll('table.lbt')].filter(t => t.offsetParent && !t.closest('.tfit')).map(t => {
    const tw = t.parentElement, rows = [...t.querySelectorAll('tbody tr[data-t]')], th = [...t.querySelectorAll('thead th')].filter(h => !h.classList.contains('hid')), ix = th.map(h => h.cellIndex);
    if (rows.length < 3 || tw.scrollWidth > tw.clientWidth + 1) return null;
    const at = ix.map((c, k) => { const cells = rows.map(r => r.cells[c]), w = med(cells.map(x => (x.querySelector('.sym:not(.inl), .sub') ? Math.max(...[...x.children].map(e => R(e.firstChild || e).width)) : R(x).width))), b = cells[0].getBoundingClientRect(), s = getComputedStyle(cells[0]); return th[k].classList.contains('l') ? [b.left + parseFloat(s.paddingLeft), b.left + parseFloat(s.paddingLeft) + w] : [b.right - parseFloat(s.paddingRight) - w, b.right - parseFloat(s.paddingRight)] });
    const g = at.slice(1).map((x, k) => +(x[0] - at[k][1]).toFixed(1)), cut = [...t.querySelectorAll('thead th .lb')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent);
    const own = x => th[x + 1].classList.contains('l') && !th[x].classList.contains('l') && !th[x + 1].classList.contains('gpl');       // a figure then a text: its padding
    return { id: t.closest('.lbcard')?.dataset.p || 'window', tight: t.hasAttribute('data-tight'), mark: [...t.querySelectorAll('th.on .ar')].every(m => R(m.firstChild).right <= m.closest('th').getBoundingClientRect().right + 0.5), at: [...t.querySelectorAll('th.on .ar')].map(m => [m.textContent, +(R(m.firstChild).right - m.closest('th').getBoundingClientRect().right).toFixed(1), +(R(m.firstChild).width).toFixed(1)]), g, free: +(tw.clientWidth - [...t.querySelectorAll('thead th')].reduce((q, h) => q + h.getBoundingClientRect().width, 0)).toFixed(1), spread: +(Math.max(...g.filter((_, x) => !own(x))) - Math.min(...g.filter((_, x) => !own(x)))).toFixed(1), cut };
  }).filter(Boolean);
});
await step('G1 D18, T1: every table has equal gaps between its columns, no cut head; the Foreign table is plain with its Total', async () => {
  await open(1440); await page.click('[role=tab][data-tab="blk"]'); await settle(600);
  must(await count('#card-b6 .dv, #card-b6 .b6r') === 0, 'the Foreign card still draws bars');
  const heads = await page.$$eval('#card-b6 thead th:not(.hid) .lb', e => e.map(x => x.textContent.replace('\u2011', '-')));
  must(JSON.stringify(heads) === JSON.stringify(['Stock', 'Foreign net (Off-board)', 'Foreign net (Regular)', 'Total', 'Direction']), `the Foreign heads: ${heads}`);
  must((await page.$eval('#card-b6 th[data-k="nr"] .ar', e => e.textContent)).trim() === '▼', 'the starting order is not marked');
  await page.click('#card-b6 th[data-k="nr"] .lb'); await settle(250); must((await page.$eval('#card-b6 th[data-k="nr"] .ar', e => e.textContent)).trim() === '▲', 'the first click on the marked column left its mark'); await page.click('#card-b6 [data-clr]').catch(() => {}); await page.click('#card-b6 th[data-k="nr"] .lb'); await settle(250);
  // the check of 2026-12-23: the Foreign table is whole, its gaps equal, at every laptop width
  for (const w of [1440, 1536, 1366, 1280, 1152]) { if (w !== 1440) { await page.setViewportSize({ width: w - 56, height: 900 }); await settle(700) }
    const cutBy = await page.$eval('#card-b6 .tw', e => e.scrollWidth - e.clientWidth); must(cutBy <= 1, `${w}: the Foreign table is ${cutBy} px wider than its card`);
    const g = await gapsAll(), bad = g.filter(x => x.spread > 1.5 && !x.tight || x.cut.length || !x.mark || x.tight && x.id !== 'b4'); console.log(`     ${w}: ${g.map(x => `${x.id} ${x.g.join('/')}`).join(' · ')}`); must(!bad.length, `${w}: ${JSON.stringify(bad)}`) }
  await page.setViewportSize({ width: 1864, height: 900 }); await settle(700); const wide = await gapsAll(); must(wide.length === 3 && wide.every(x => !x.tight && x.spread <= 1.5), `1920: ${JSON.stringify(wide)}`);
  for (const id of ['b6', 'b4', 'b5', 'b2']) { await page.click(`#card-${id} .fwx`); await settle(500); if (id === 'b2') must(JSON.stringify(await page.$$eval('.fw .lbh b', e => e.map(x => x.textContent))) === JSON.stringify(['Rank 1–20', 'Rank 21–40']) && (await text('.fw .fw-tn')) === 'Rank 1–20 and rank 21–40', 'the window names the card\'s ranks'); const g = (await gapsAll()).filter(x => x.id === 'window'), bad = g.filter(x => (x.tight ? x.free > 1 || Math.min(...x.g) < 12 : x.spread > 2) || x.cut.length || !x.mark); must(!bad.length, `window ${id}: ${JSON.stringify(bad)}`); await page.keyboard.press('Escape'); await settle(200) }
});
await step('G2 D16, D15: no formula paragraph on Nego + Cash; every ⓘ reads on hover, focus and tap without sorting; a bar says what it is', async () => {
  await open(1440); await page.click('[role=tab][data-tab="blk"]'); await settle(500);
  for (const id of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']) must(await page.$eval(`#card-${id} .card-f`, e => e.offsetHeight === 0), `${id} keeps a paragraph`);
  const tip = () => page.$eval('.lbtip', e => (e.hidden ? '' : e.innerText));
  await page.hover('#card-b1 h3 .inf'); must(/Share of value/.test(await tip()) && /Percentile/.test(await tip()), 'b1: no terms on hover');
  await page.mouse.move(5, 5); await page.focus('#card-b2 h3 .inf'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); must(/% of value/.test(await tip()), 'b2: no terms on focus');
  const before = await page.$eval('#card-b6 tbody tr[data-t]', e => e.dataset.t); await page.setViewportSize({ width: 2000, height: 900 }); await settle(700); await page.click('#card-b6 th[data-k="tot"] .inf'); await settle(300); await page.mouse.move(3, 3); await page.hover('#card-b6 th[data-k="tot"] .inf'); must(await page.$eval('#card-b6 th[data-k="tot"]', e => e.getAttribute('aria-sort')) === 'none' && before === await page.$eval('#card-b6 tbody tr[data-t]', e => e.dataset.t), 'a tap on ⓘ sorted the table');
  must(/added together/.test(await tip()), `the Total head has no sentence: ${await tip()}`);
  await page.setViewportSize({ width: 1384, height: 900 }); await settle(700); must(await page.$eval('#card-b6', e => !e.querySelector('table').classList.contains('noinf') || !e.querySelector('h3 .inf').hidden), 'b6: no ⓘ at 1440, neither on its heads nor beside its title');
  await page.hover('#card-b2 .lbr[data-t]'); await settle(200); await page.mouse.move(3, 3); await page.hover('#card-b2 .lbr[data-t]'); must(/Bar: .* in this list\./.test(await tip()), 'the bar has no sentence');
  const c = await page.$eval('.lbtip .tipb', e => { const s = getComputedStyle(e); return [s.color, s.backgroundColor] }); must(c[1] !== 'rgba(0, 0, 0, 0)', 'the sentence has no tint');
  const off = await page.$$eval('.inf', els => els.filter(e => e.offsetParent).map(e => { const b = e.getBoundingClientRect(), s = e.querySelector('svg').getBoundingClientRect(); return Math.abs((b.left + b.right - s.left - s.right) / 2) + Math.abs((b.top + b.bottom - s.top - s.bottom) / 2) }).filter(x => x > 1)); must(!off.length, `${off.length} ⓘ off centre`);
});
await step('M1 390 px: every tab without sideways scroll, a window fits', async () => {
  await open(390);
  for (const t of ['flow', 'who', 'blk']) { if (t !== 'flow') await tab(t); await noSideways() }
  await page.click('#card-b4 .fwx'); await settle(600);
  const fw = await page.evaluate(() => { const b = document.querySelector('.fw').getBoundingClientRect(); return { r: b.right, w: innerWidth } });
  must(fw.r <= fw.w, `the window passes the screen ${JSON.stringify(fw)}`);
});

/* ---------- K, L, R: check C1207 (2026-12-07): the tables, the windows' keyboard, the filter bar ---------- */
const tabOf = id => Object.keys(IDS).find(t => IDS[t].includes(id));
const LONG = ['f4', 'p5', 'p6', 'spnet', 'spcons', 'b3', 'b4', 'b5', 'b6'];
/** where the focus is: inside the window or not, and a table row's index (its place under the spacer of the rows above; the
    row's height as laid out: a row grown to whole rows, R24, is 37.55 px, and offsetHeight's 38 put row 42 at 41.5) */
const inWin = () => page.evaluate(() => { const e = document.activeElement, tr = e?.matches?.('tbody tr[data-t]') ? e : null; return { inside: !!e?.closest('.fw'), i: tr ? Math.round((tr.getBoundingClientRect().top - tr.parentElement.getBoundingClientRect().top) / tr.getBoundingClientRect().height) : null, tag: `${e?.tagName}.${e?.className}` } });
/* UD245 A (the user 2026-12-14: "4A", one Tab stop per table on every EDGE page; UI_TABLES_LAYOUT T11): the arrow keys walk a
   table's rows, a Tab leaves the table and the focus stays inside the window (it walked the rows by Tab before) */
await step('K1 the arrow keys walk the rows of every long window table and never leave the window; Tab leaves the table, not the window; a far scroll keeps the focus inside (C1207-D04, E03, F05; UD245 A)', async () => {
  for (const w of [1440, 390]) {
    await open(w); let cur = 'flow';
    for (const id of LONG) {
      const t = tabOf(id); if (t !== cur) { await tab(t); cur = t }
      await page.click(`#card-${id} .fwx`); await settle(700);
      await page.focus('.fw .fw-r tbody tr[data-t]');
      const total = await page.evaluate(() => { const tw = document.querySelector('.fw .fw-r .tw'), sp = [...tw.querySelectorAll('tbody tr.sp')].map(x => x.getBoundingClientRect().height), rows = tw.querySelectorAll('tbody tr[data-t]'); return Math.round((sp[0] + sp[1]) / rows[0].getBoundingClientRect().height) + rows.length });
      let last = 0;
      for (let k = 1; k <= Math.min(60, total - 1); k++) {
        await page.keyboard.press('ArrowDown'); await settle(40);
        const a = await inWin();
        must(a.inside, `${w} ${id}: ↓ ${k} left the window for ${a.tag}`);
        must(a.i !== null && +a.i === last + 1, `${w} ${id}: ↓ ${k} went to ${a.tag} (row ${a.i}) after row ${last}`);
        last = +a.i;
      }
      await page.keyboard.press('Tab'); await settle(40);
      const out = await inWin();
      must(out.inside && out.i === null, `${w} ${id}: Tab from a row went to ${out.tag} (row ${out.i}), not out of the table inside the window`);
      await page.keyboard.press('Shift+Tab'); await settle(40);
      await page.evaluate(() => { const tw = document.querySelector('.fw .fw-r .tw'); tw.scrollTop = tw.scrollHeight });
      await settle(150);
      must((await inWin()).inside, `${w} ${id}: a far scroll dropped the focus out of the window`);
      await page.keyboard.press('Escape'); await settle(200);
    }
  }
});
await step('K2 a press on the filter bar, a card control, a window control or a picker tick keeps the focus on it (C1207-D05)', async () => {
  await open();
  const keep = async (sel, key = 'Enter') => {
    await page.focus(sel); await page.keyboard.press(key); await settle(400);
    must(await page.evaluate(s => document.activeElement === document.querySelector(s), sel), `${sel} (${key}): the focus went to ${(await inWin()).tag}`);
  };
  await keep('.tb [data-f=inv] [data-v=D]'); await keep('.tb [data-f=gate] [data-v="5000000000"]'); await keep('#card-f2 [data-w] [data-v="5"]');
  await page.click('#card-f1 .fwx'); await settle(700);
  await keep('.fw-k [data-w] [data-v="5"]', ' ');
  await page.keyboard.press('Escape'); await settle(200);
  await tab('who'); await page.click('#card-spnet .fwx'); await settle(800);
  await keep('.fw-k [data-ws=inv] [data-v=F]');
  await page.keyboard.press('Escape'); await settle(200);
  await page.click('.tb [data-f=brk] [data-v=sel]'); await settle(300);
  const code = await page.locator('.bpk .bpk-r').nth(1).getAttribute('data-code');
  await keep(`.bpk .bpk-sd[data-code="${code}"][data-s="F"]`, ' ');             // the shared picker (UD162): a switch keeps the focus
  await page.keyboard.press('Escape'); await settle(200);
  await tab('blk'); await keep('.tb [data-f=board] [data-v=nego]'); await keep('.tb [data-f=floor] [data-v="0"]');
});
await step('K3 with a window open, Tab from the page body enters the window, and a focus on the page behind comes back into it (C1207-D04)', async () => {
  await open(); await page.click('#card-f4 .fwx'); await settle(700);
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.evaluate(() => (document.activeElement)?.blur());
    await page.keyboard.press(key);
    must((await inWin()).inside, `${key} from the body went to ${(await inWin()).tag}`);
  }
  await page.evaluate(() => (document.querySelector('#tab-who'))?.focus());          // a focus that lands on the page behind
  must((await inWin()).inside, `a focus on the page behind stayed there: ${(await inWin()).tag}`);
});
/** every table drawn now: cells and headers cut (a name or a sector may be), its mark, its fade, its order marked */
const tablesLook = () => page.evaluate(() => [...document.querySelectorAll('.tw')].map(tw => tw.parentElement).filter(h => h.offsetParent !== null).map(h => {
  const tw = h.querySelector('.tw'), ths = [...h.querySelectorAll('thead th')], bad = [];
  h.querySelectorAll('tbody tr[data-t]').forEach(tr => [...tr.children].forEach((td, i) => { if (!['t', 'ss'].includes(ths[i]?.dataset.k) && td.scrollWidth > td.clientWidth + 1) bad.push(td.textContent.trim()) }));
  for (const th of ths) {
    const lb = th.querySelector('.lb') ?? th, ar = th.querySelector('.ar'); if (th.classList.contains('hid')) continue;
    if (lb.scrollWidth > lb.clientWidth + 1) bad.push(`header ${lb.textContent}`);
    if (ar?.textContent && ar.getBoundingClientRect().right > th.getBoundingClientRect().right - parseFloat(getComputedStyle(th).paddingRight) + 0.5) bad.push(`mark of ${lb.textContent}`);
  }
  const over = tw.scrollWidth > tw.clientWidth + 1, faded = h.classList.contains('xr') || h.classList.contains('xl');
  // RF16: a window whose search row has no title holds the table's note in that row (b6, p6)
  const nt = h.closest('.fw-r')?.querySelector('.fw-tt .tnote') ?? h.querySelector('.tnote');
  const marked = ths.some(th => (th.getAttribute('aria-sort') ?? 'none') !== 'none') || !nt.hidden;
  return { id: h.closest('[data-p]')?.dataset.p ?? h.closest('.fw')?.dataset.p, bad: bad.slice(0, 4), over, faded, marked };
}));
const searchCut = () => page.evaluate(() => [...document.querySelectorAll('input[type=search]')].filter(i => i.offsetParent !== null && i.placeholder).filter(i => { const v = i.value; i.value = i.placeholder; const cut = i.scrollWidth > i.clientWidth + 1; i.value = v; return cut }).map(i => i.placeholder));
for (const w of [1440, 1280, 390]) {
  await step(`L1 every table at ${w}: no figure or header cut, a wider table fades on its side, its own order marked, a search placeholder whole (C1207-D01, D02, E04, E07, E08, F09)`, async () => {
    await open(w);
    const fails = []; let seen = 0;
    const look = async where => {
      for (const x of await tablesLook()) {
        seen++;
        if (x.bad.length) fails.push(`${where} ${x.id}: cut ${x.bad.join(' | ')}`);
        if (x.over && !x.faded) fails.push(`${where} ${x.id}: wider than its box without a fade`);
        if (!x.marked) fails.push(`${where} ${x.id}: its order is not marked`);
      }
      const ph = await searchCut(); if (ph.length) fails.push(`${where}: placeholder cut ${ph.join(', ')}`);
    };
    for (const t of ['flow', 'who', 'blk']) {
      if (t !== 'flow') await tab(t);
      await look(`${t} cards`);
      for (const id of IDS[t]) {
        await page.click(`#card-${id} .fwx`); await settle(700);
        if (id === 'p2' || id === 'p3') { await page.locator('.fw-l [data-sec]').first().click(); await settle(500) }
        await look(`window ${id}`);
        // sorted by two keys: both headers carry a numbered mark, neither cut
        const hs = page.locator('.fw .fw-r th.sort:not(.l)');
        if (await hs.count() >= 2) { await hs.nth(0).click(); await hs.nth(1).click(); await settle(150); await look(`window ${id} sorted`) }
        await page.keyboard.press('Escape'); await settle(150);
      }
    }
    must(seen >= 20 && !fails.length, `${seen} tables; ${fails.slice(0, 6).join('; ')}`);
  });
}
/* EXEC-TERMINAL-REFINE R24 (UI_TABLES_LAYOUT T2, the user 2026-12-10: whole rows; found by sub-agent S3 2026-12-15): every
   window's table shows whole rows only: the lowest row in view ends on its box's foot (±0.5 px, the foot read from the box's
   own edges: clientHeight rounds to a whole pixel), at its top, after a sort and after the screen is resized. The boxes took
   a flex share of the window and cut their last row by 2-34 px (measured 2026-12-16 at 1440, 1152, 390 before the fix) */
const T2 = () => page.evaluate(() => [...document.querySelectorAll('.fw .tw')].filter(tw => tw.querySelector('tbody tr[data-t]') && tw.scrollHeight > tw.clientHeight + 1).map(tw => {
  const r = tw.getBoundingClientRect(), foot = r.bottom - (tw.offsetHeight - tw.clientHeight - tw.clientTop), th = tw.querySelector('thead').getBoundingClientRect();
  const seen = [...tw.querySelectorAll('tbody tr[data-t]')].map(x => x.getBoundingClientRect()).filter(x => x.top < foot - 0.5 && x.bottom > th.bottom + 0.5);
  return seen.length ? +(Math.max(...seen.map(x => x.bottom)) - foot).toFixed(2) : null }));
for (const w of [1440, 1152, 390]) await step(`R24 every window table shows whole rows: its last row in view ends on the box's foot, after a sort and a resize too (${w})`, async () => {
  const bad = [];
  await open(w);
  for (const t of ['flow', 'who', 'blk']) {
    if (t !== 'flow') await tab(t);
    for (const id of IDS[t]) {
      await page.click(`#card-${id} .fwx`); await settle(700);
      if (id === 'p2' || id === 'p3') { await page.locator('.fw-l [data-sec]').first().click(); await settle(500) }
      const a = await T2();
      if (a.some(c => c === null || Math.abs(c) > 0.5)) bad.push(`${id}: ${a.join(' ')} px`);
      if (a.length && w !== 390) {
        await page.locator('.fw .fw-r th.sort:not(.l)').first().click(); await settle(200);
        const b = await T2(); if (b.some(c => c === null || Math.abs(c) > 0.5)) bad.push(`${id} after a sort: ${b.join(' ')} px`);
      }
      if (a.length && (id === 'f1' || id === 'p1' || id === 'b4')) {
        const vp = page.viewportSize(); await page.setViewportSize({ width: vp.width, height: vp.height - 77 }); await settle(500);
        const c = await T2(); if (c.some(x => x === null || Math.abs(x) > 0.5)) bad.push(`${id} after a resize: ${c.join(' ')} px`);
        await page.setViewportSize(vp); await settle(400);
      }
      await page.keyboard.press('Escape'); await settle(200);
    }
  }
  must(!bad.length, bad.slice(0, 8).join('; '));
});

await step('R1 at 390 and 800 px every window table scrolls in its own box: the rows in view are drawn at its top, middle and end, and a sort takes <= 100 ms (C1207-F01)', async () => {
  const fails = [];
  for (const w of [390, 800]) {
    await open(w);
    for (const t of ['flow', 'who', 'blk']) {
      if (t !== 'flow') await tab(t);
      for (const id of IDS[t]) {
        if (await count(`#card-${id} [data-w] [data-v="20"]`)) { await page.click(`#card-${id} [data-w] [data-v="20"]`); await settle(300) }   // the longest window
        await page.click(`#card-${id} .fwx`); await settle(700);
        if (id === 'p2' || id === 'p3') { await page.locator('.fw-l [data-sec]').first().click(); await settle(500) }
        await page.evaluate(() => document.querySelector('.fw .fw-r .tw').scrollIntoView({ block: 'start' })); await settle(200);
        for (const where of ['top', 'mid', 'end']) {
          await page.evaluate(wh => { const tw = document.querySelector('.fw .fw-r .tw'); tw.scrollTop = wh === 'top' ? 0 : wh === 'mid' ? (tw.scrollHeight - tw.clientHeight) / 2 : tw.scrollHeight }, where);
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await settle(60);
          const v = await page.evaluate(() => {
            const tw = document.querySelector('.fw .fw-r .tw'), r = tw.getBoundingClientRect(), top = Math.max(r.top + 40, 0), bot = Math.min(r.bottom, innerHeight);
            const rows = [...tw.querySelectorAll('tbody tr[data-t]')], sp = [...tw.querySelectorAll('tbody tr.sp')].map(x => x.getBoundingClientRect().height), rh = rows[0]?.getBoundingClientRect().height || 40;
            const total = Math.round((sp[0] + sp[1]) / rh) + rows.length;
            return { total, own: tw.scrollHeight > tw.clientHeight + 1, vis: rows.filter(x => { const b = x.getBoundingClientRect(); return b.bottom > top && b.top < bot }).length, need: Math.max(0, Math.min(total, Math.floor((bot - top) / rh))), last: Math.max(-1, ...rows.map(x => Math.round((x.getBoundingClientRect().top - x.parentElement.getBoundingClientRect().top) / rh))) };
          });
          if (v.vis < v.need) fails.push(`${w} ${id} ${where}: ${v.vis} rows in view of ${v.need}`);
          if (where === 'end' && v.last !== v.total - 1) fails.push(`${w} ${id}: the last row drawn is ${v.last} of ${v.total}`);
          if (where === 'top' && v.total * 40 > 600 && !v.own) fails.push(`${w} ${id}: the table's box grows with its rows`);
        }
        const ms = await timed(`() => document.querySelector('.fw .fw-r th.sort:not(.l)').click()`);
        if (ms > 100) fails.push(`${w} ${id}: sort ${ms.toFixed(0)} ms`);
        await page.keyboard.press('Escape'); await settle(150);
      }
    }
  }
  must(!fails.length, fails.slice(0, 6).join('; '));
});

/* ---------- UNI: the Universe picker (round4-u; the user 2026-12-18 on this dialog: three columns each with its own scrollbar,
   the names cut "Consumer Non-Cy…", the last row of each column cut: "table perlu diperbaiki bagian leader board, yang
   terimpact.. kamu liat scrollbar sampingnya ada 3", "terlalu dempet"). The same picker as Broker P&L's
   (shared/uni-picker.ts; its check has the same steps and the same rule, UNI_RULE), measured on the made-up files at the
   published size (12 sectors, 58 industries, 33 index lists of long names), scrollbars shown ---------- */
const UNI_RULE = { w: 760, cols: 3, divider: 1, gap: 4, countGap: 8, gutter: 'stable' };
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
  await open(w, theme, { bars: true, h });
  await page.click('#unib'); await settle(400);
  const bad = await uniBad('.pk.ugp-dlg'); must(!bad.length, bad.slice(0, 6).join(' | '));
  must(/Members as of 9 Nov 2026/.test(await text('.pk .ugp-s[data-g="idx"]')), 'the Index group does not say the date of its members');
  must(await count('.pk .ugp-s[data-g="ind"] .ugp-r') === 58 && await count('.pk .ugp-s[data-g="idx"] .ugp-r') === 33, 'not 58 industries and 33 indexes');
});
await step('UNI2 the Universe picker keeps a list where it is: a tick scrolled down the Industry list keeps its scroll, its node and the focus; a search draws the rows anew without moving the dialog; "No match"; a resize and a short window fit it again', async () => {
  await open(1440, 'light', { bars: true });
  await page.click('#unib'); await settle(400);
  const h0 = await page.evaluate(() => document.querySelector('.pk').getBoundingClientRect().height);
  await page.evaluate(() => { const l = document.querySelector('.pk .ugp-s[data-g="ind"] .ugp-list'); l.scrollTop = Math.round((l.scrollHeight - l.clientHeight) * 0.4) }); await settle(100);
  const at = await page.evaluate(() => { const l = document.querySelector('.pk .ugp-s[data-g="ind"] .ugp-list'), r = l.getBoundingClientRect(), row = [...l.querySelectorAll('.ugp-r')].find(x => x.getBoundingClientRect().top > r.top + 40); window.__row = row; return { top: l.scrollTop, v: row.querySelector('input').value } });
  await page.locator(`.pk .ugp-s[data-g="ind"] input[value="${at.v}"]`).click(); await settle(150);
  const after = await page.evaluate(v => { const l = document.querySelector('.pk .ugp-s[data-g="ind"] .ugp-list'), c = l.querySelector(`input[value="${v}"]`); return { top: l.scrollTop, same: window.__row.isConnected && window.__row.contains(c), focus: document.activeElement === c, on: c.checked, head: document.querySelector('.pk .ugp-s[data-g="ind"] .ugp-on').textContent } }, at.v);
  must(after.top === at.top && after.same && after.focus && after.on && after.head === '1 picked', `after a tick: ${JSON.stringify({ ...after, before: at.top })}`);
  await page.fill('.pk .ugf-q input', 'zzzz'); await settle(150);
  must(JSON.stringify(await page.locator('.pk .ugp-e').allInnerTexts()) === JSON.stringify(['No match', 'No match', 'No match']), 'a search that hides every choice does not say "No match" in each group: ' + await page.locator('.pk .ugp-e').allInnerTexts());
  await page.fill('.pk .ugf-q input', 'agricultural'); await settle(150);
  const q = await page.evaluate(() => ({ h: document.querySelector('.pk').getBoundingClientRect().height, n: document.querySelectorAll('.pk .ugp-s[data-g="ind"] .ugp-r').length, top: document.querySelector('.pk .ugp-s[data-g="ind"] .ugp-list').scrollTop }));
  must(Math.abs(q.h - h0) <= 1 && q.n === 3 && q.top === 0, `a search moved the dialog or kept the old scroll: ${JSON.stringify({ ...q, h0 })}`);
  await page.fill('.pk .ugf-q input', ''); await settle(150);
  must(await page.locator(`.pk .ugp-s[data-g="ind"] input[value="${at.v}"]`).isChecked() && await count('.pk .ugp-s[data-g="ind"] .ugp-r') === 58, 'the search lost the tick or the rows');
  let bad = await uniBad('.pk.ugp-dlg'); must(!bad.length, 'after the search: ' + bad.slice(0, 4).join(' | '));
  const secH = () => page.evaluate(() => document.querySelector('.pk .ugp-s[data-g="sec"] .ugp-list').getBoundingClientRect().height);
  for (const [vw, vh] of [[1096, 650], [390, 844], [1384, 440], [1384, 900]]) {
    await page.setViewportSize({ width: vw, height: vh }); await settle(300);
    bad = await uniBad('.pk.ugp-dlg'); must(!bad.length, `resized to ${vw} x ${vh}: ` + bad.slice(0, 4).join(' | '));
    const lh = await secH();
    if (vh === 440) must(lh < 255, `a 440 px window: the lists keep ${lh.toFixed(0)} px (the dialog must give way)`);
    if (vh === 900) must(lh > 255, `back at 900 px the lists do not take their room back (${lh.toFixed(0)} px)`);
  }
});

/* ---------- UNI3: the Universe dialog's one frame (UD497 B, the user 2026-12-19: "B satu bingkai untuk keduanya"), the same as
   Broker P&L's (shared/uni-frame.ts; its check has the same steps and the same rule, FRAME_RULE): the head (a grip, the title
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
  await open(w, theme, { bars: true, h });
  await page.click('#unib'); await settle(400);
  let bad = await frameBad('.pk.ugf'); must(!bad.length, bad.slice(0, 6).join(' | '));
  if (SHOTS && w >= 1000) { await page.mouse.move(2, 2); await page.locator('.ugf .ugf-q input').evaluate(e => e.blur()); await settle(100); await page.locator('.ugf').screenshot({ path: join(SHOTS, `uni3-leaderboard-${w}-${theme}.png`) }) }
  // a tick: Apply counts it, the match line follows
  await page.locator('.ugf .ugp-s[data-g="sec"] .ugp-r input').first().check(); await settle(150);
  must(await text('.ugf [data-ugf="apply"]') === 'Apply · 1' && /\d+ of \d+ stocks match/.test(await text('.ugf .ugf-m')), 'after a tick: ' + await text('.ugf .ugf-f'));
  bad = await frameBad('.pk.ugf'); must(!bad.length, 'after a tick: ' + bad.slice(0, 4).join(' | '));
  await page.click('.ugf [data-ugf="clear"]'); await settle(150);
  must(await text('.ugf [data-ugf="apply"]') === 'Apply · all' && !(await page.locator('.ugf .ugp-r input:checked').count()), 'Clear did not clear the picks');
});
await step('UNI3 the Universe dialog moves by its head only, inside the window; Escape, × and Cancel close it and give the focus back to Universe', async () => {
  await open(1440, 'light');
  const box = () => page.evaluate(() => { const r = document.querySelector('.ugf').getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight } });
  await page.click('#unib'); await settle(400);
  const b0 = await box(), hd = await page.locator('.ugf .ugf-hd').boundingBox();
  must(Math.abs(b0.x - (b0.W - (b0.r - b0.x)) / 2) <= 1 && Math.abs(b0.y - (b0.H - (b0.b - b0.y)) / 2) <= 1, 'not centred: ' + JSON.stringify(b0));
  await page.mouse.move(hd.x + 160, hd.y + 20); await page.mouse.down(); await page.mouse.move(hd.x - 40, hd.y - 60, { steps: 5 }); await page.mouse.up(); await settle(100);
  const b1 = await box(); must(Math.abs(b1.x - (b0.x - 200)) <= 1 && Math.abs(b1.y - Math.max(8, b0.y - 80)) <= 1, `the head did not move it: ${JSON.stringify([b0, b1])}`);
  const hd2 = await page.locator('.ugf .ugf-hd').boundingBox();
  await page.mouse.move(hd2.x + 160, hd2.y + 20); await page.mouse.down(); await page.mouse.move(5000, 5000, { steps: 4 }); await page.mouse.up(); await settle(100);
  const b2 = await box(); must(b2.r <= b2.W - 8 + 1 && b2.b <= b2.H - 8 + 1, 'dragged out of the window: ' + JSON.stringify(b2));
  // a press in the search, on the rule sentence or on a list never moves it
  for (const sel of ['.ugf .ugf-q input', '.ugf .ugf-rule', '.ugf .ugp-s[data-g="ind"] .ugp-list']) {
    const a = await box(), e = await page.locator(sel).boundingBox();
    await page.mouse.move(e.x + 20, e.y + 8); await page.mouse.down(); await page.mouse.move(e.x + 140, e.y + 20, { steps: 4 }); await page.mouse.up(); await settle(80);   // inside the dialog (a release outside is a click outside)
    const z = await box(); must(Math.abs(z.x - a.x) + Math.abs(z.y - a.y) < 1, `a press on ${sel} moved the dialog`);
  }
  for (const how of ['Escape', '×', 'Cancel']) {
    if (how !== 'Escape') { await page.click('#unib'); await settle(300) }
    if (how === 'Escape') await page.keyboard.press('Escape'); else await page.click(how === '×' ? '.ugf [data-ugf="close"]' : '.ugf [data-ugf="cancel"]');
    await settle(150);
    must(!(await count('.ugf')) && await page.evaluate(() => document.activeElement?.id === 'unib'), `${how} did not close and give the focus back`);
  }
  // Tab goes round inside the dialog
  await page.click('#unib'); await settle(300);
  for (let i = 0; i < 80; i++) await page.keyboard.press('Tab');
  must(await page.evaluate(() => !!document.activeElement?.closest('.ugf')), 'Tab left the dialog');
  await page.keyboard.press('Escape'); await settle(100);
});

await ctx?.close(); await browser.close(); await barsB?.close(); local.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log(`\n${fails.length} failed:\n` + fails.join('\n')); process.exit(1) }
console.log(`\nall ${done.length} steps passed`);
