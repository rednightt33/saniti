/* Playwright smoke run of the page on the stub BacktestApi (stub.ts, built by `vite build --mode smoke` into
   dist-smoke/): boot, every builder step, the condition window, a run with every results tab, a sensitivity grid with a
   refused cell, the condition limit, the portfolio mode with its stock picker (PF7: the search box from the keyboard,
   the groupings' filters, add all, the chips), its signal table and a second run, the keyboard shortcuts and the
   theme that follows EDGE; then the market with markup in its strings (?hostile=1: no element is made from them and none of their
   scripts runs, in every view and tooltip), the market with stocks every preview and run leaves out (?wide=1, on a
   phone's width: the limit of 12 stocks, the preview's one-line toast, the view bar's title, a left-out row asks no
   events, a stock without price data picked first, every picked stock left out) and the market with flow (?flow=1:
   the default end and the server's FLOW_DATA_THROUGH in the toast, the run note and a phone's width) and the market with
   1h and 4h bars (?intraday=1, EXEC-MULTI-TIMEFRAME F4c: the Timeframe field, a card's own timeframe and the plan's cap,
   the units, a run on 1h bars with every results tab, Daily again). Fails on any console error or page error.
   Usage: npm run smoke (builds dist-smoke first); SMOKE_DEBUG=1 prints each failure's whole message (Playwright's call
   log); SMOKE_ONLY=<prefix> runs the steps whose name starts with it ("wide:", "hostile:", "flow:", "intraday:"). Uses the
   preinstalled Playwright; installs no browser. */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');   // the preinstalled Playwright (global NODE_PATH)

const BUILD = fileURLToPath(new URL('../../dist-smoke/', import.meta.url));
const STATIC = fileURLToPath(new URL('../../../static/', import.meta.url));     // edge-bff's own files: the EDGE icons
const ICONS = ['/favicon.svg', '/favicon-32.png'];
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rel = path.startsWith('/backtest-app/') ? normalize(path.slice('/backtest-app/'.length) || 'index.html') : null;
  try {
    if (ICONS.includes(path)) { const file = join(STATIC, path.slice(1)); res.writeHead(200, { 'Content-Type':TYPES[extname(file)] }); res.end(await readFile(file)); return }
    if (!rel || rel.startsWith('..')) throw new Error('not found');
    const file = join(BUILD, rel), body = await readFile(file);
    res.writeHead(200, { 'Content-Type':TYPES[extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end('not found') }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const errors = [], steps = [];
let step = 'boot', page;
async function openPage(viewport = { width:1440, height:900 }) {
  page = await browser.newPage({ viewport });
  if (process.env.SMOKE_SLOW) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate:+process.env.SMOKE_SLOW });      // a slow machine: every script takes so many times as long
  page.setDefaultTimeout(10000);              // a missing control fails its step in 10 s, not Playwright's 30 s
  // the web font is not needed here (and the sandbox may have no network): an empty style sheet, for Google Fonts (an
  // older page) and EDGE's own /fonts/ sheet alike (R2-28: the pages link /fonts/inter-*.css)
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, route => route.fulfill({ status:200, contentType:'text/css', body:'' }));
  page.on('console', m => { if (m.type() === 'error') errors.push(`[${step}] console: ${m.text()}`) });
  page.on('pageerror', e => errors.push(`[${step}] page: ${e.message}`));
}
await openPage();
const at = async (name, fn) => {
  if (process.env.SMOKE_ONLY && !name.startsWith(process.env.SMOKE_ONLY)) return;   // one section (its steps share a prefix)
  step = name; const before = errors.length;
  try { await fn() } catch (e) { errors.push(`[${name}] ${process.env.SMOKE_DEBUG ? e.message.slice(0, 2500) : e.message.split('\n')[0]}`) }
  await page.waitForTimeout(150);
  steps.push(`${errors.length === before ? 'ok  ' : 'FAIL'} ${name}`); console.log(steps.at(-1));
};
const text = sel => page.locator(sel).first().innerText();
const expect = (ok, what) => { if (!ok) throw new Error(what) };

/* every toast the page shows is kept in window.__toasts (a step can check that none was shown) */
const boot = async (query = '') => {
  await page.goto(`${origin}/backtest-app/${query}`);
  await page.evaluate(() => { const t = document.getElementById('toast'); window.__toasts = [];
    new MutationObserver(() => { if (!t.hidden) window.__toasts.push(t.textContent) }).observe(t, { attributes:true, childList:true, characterData:true, subtree:true }) });
  await page.waitForSelector('#builder .bs.on', { timeout:15000 });
  // the lanes, or a phone's open builder over the main column (the design: the chart is shown once the builder is closed)
  await page.waitForFunction(() => document.querySelectorAll('#xsig [data-xh], #xsig .xs-wait').length > 0 || !document.getElementById('main').getBoundingClientRect().width, null, { timeout:15000 });
};
/* the toast's text once it shows one that matches `re` */
const toastText = async re => {
  await page.waitForFunction(r => { const t = document.getElementById('toast'); return !t.hidden && new RegExp(r).test(t.textContent) }, re.source, { timeout:5000 });
  return text('#toast');
};
const probe = () => page.evaluate(() => ({ toasts:window.__toasts.length, asks:window.__previewAsks || 0, events:[...(window.__events || [])] }));
const toastsSince = n => page.evaluate(k => window.__toasts.slice(k), n);
/* the picker (picker.ts): the picked stocks as the chips show them, the count, a grouping's select by its label */
const chips = () => page.locator('#pkChips .chip b').allInnerTexts();
const group = async (label, value) => { await showBuilder(); return page.locator(`#pk label.fld:has(span:text-is("${label}")) select`).selectOption({ label:value }) };
const options = () => page.locator('#pkList [role="option"] b').allInnerTexts();
const tableRows = () => page.locator('#portSig [data-t]').evaluateAll(rs => rs.map(r => r.dataset.t));
/* a phone (the design): the open builder covers the main column; the chart and its table are shown once it is closed */
const showChart = async () => { if (!(await page.evaluate(() => document.getElementById('main').getBoundingClientRect().width))) { await page.click('#panelTg'); await page.waitForTimeout(200) } };
const showBuilder = async () => { if (await page.evaluate(() => document.body.classList.contains('bcol'))) { await page.click('#bRail'); await page.waitForTimeout(200) } };
/* Run as the user finds it: the header's button in the Signals view, the builder's in its foot (the Results view has
   no header Run); the one shown */
const clickRun = () => page.locator('.js-run:visible').first().click();
await at('boot', async () => {
  await boot();
  expect((await text('#lastRun')).includes('Not run yet'), 'the page does not open in "Not run yet"');
  expect((await text('#resCard')).includes('No results yet.'), 'the results card is not empty at boot');
  // review finding (b): the EDGE icons are linked and answered
  // (the path: the query is EDGE's cache stamp, `?v=` as edge-bff's own index.html)
  const icons = await page.evaluate(async () => Promise.all([...document.querySelectorAll('link[rel="icon"]')].map(async l => [new URL(l.href).pathname, (await fetch(l.href)).status])));
  expect(JSON.stringify(icons) === '[["/favicon.svg",200],["/favicon-32.png",200]]', `icons ${JSON.stringify(icons)}`);
});
for (const n of [1, 3, 4, 5, 2]) await at(`builder step ${n}`, async () => {
  await page.click(`#rail [data-st="${n}"]`);
  await page.waitForSelector(`#builder .bs.on[data-step="${n}"]`, { timeout:3000 });
});
/* the condition window (Tahap D, condwin.ts): it opens on the search box, a search narrows its rows, a row is added to
   the entry list and removed again from its own button, the sides switch, Escape closes it and gives the focus back */
await at('condition window', async () => {
  await page.click('#wsOpen');
  await page.waitForSelector('#cw:not([hidden])', { timeout:3000 });
  await page.waitForFunction(() => document.activeElement?.id === 'cwQ', null, { timeout:3000 });
  const all = await page.locator('#cwList .qrow').count();
  await page.fill('#cwQ', 'rsi');
  const found = await page.locator('#cwList .qrow').count();
  expect(found > 0 && found < all, `the search "rsi" lists ${found} of ${all} rows`);
  const entries = async () => +(await text('#cwSide [data-cwside="entry"] .n'));
  const n0 = await entries();
  await page.locator('#cwList .qrow:not(.na) [data-cwadd]:not(.on)').first().click();
  expect(await entries() === n0 + 1, `entry conditions after an add: ${await entries()}, before ${n0}`);
  await page.locator('#cwList .qrow [data-cwadd].on').first().click();
  expect(await entries() === n0, `entry conditions after the remove: ${await entries()}, before ${n0}`);
  await page.fill('#cwQ', '');
  await page.click('#cwSide [data-cwside="exit"]');
  expect((await page.getAttribute('#cwSide [data-cwside="exit"]', 'class')).includes('on'), 'the exit side is not shown');
  await page.click('#cwSide [data-cwside="entry"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#cw[hidden]', { state:'attached', timeout:3000 });
  expect(await page.evaluate(() => document.activeElement?.id) === 'wsOpen', 'the focus did not go back to the search box of the builder');
});
const runAndWait = async () => {
  await clickRun();
  await page.waitForFunction(() => /^Done in /.test(document.getElementById('runNote').textContent), null, { timeout:30000 });
};
await at('run (single)', async () => {
  await runAndWait();
  expect(/variants tried for this strategy$/.test(await text('#runNote')), 'unexpected run note');
});
for (const tab of ['overview', 'returns', 'trades', 'risk', 'robust', 'list']) await at(`results tab ${tab}`, async () => {
  await page.click(`#rtabs [data-tab="${tab}"]`);
  await page.waitForSelector(`#rtabs [data-tab="${tab}"].on`, { timeout:3000 });
  if (tab === 'overview') { const add = page.locator('#cmpAdd'); if (await add.count()) { await add.selectOption('IHSG'); await page.waitForTimeout(300) } }
  if (tab === 'robust') { const m = page.locator('#hm [data-m="cagr"]'); if (await m.count()) await m.click() }
  if (tab === 'list') await page.click('.trtbl [data-s="ret"]');
});
await at('signals view after the run', async () => {
  await page.click('#viewSeg [data-v="signals"]');
  await page.waitForTimeout(300);
});
await at('settings change marks the result stale', async () => {
  await page.click('#rail [data-st="3"]');
  const sl = page.locator('#builder [data-k="exit.sl"]');
  await sl.fill('8');
  await sl.evaluate(el => el.blur());            // the change event, as when the user leaves the field
  await page.waitForSelector('#lastRun.is-stale', { timeout:3000 });
  expect(await page.evaluate(() => !document.getElementById('staleTag').hidden), 'the stale tag is hidden');
});
/* a builder step is opened with its tab (design "Builder v2"); the strategy summary rows are hidden in the design ("tabs
   already show each step"), their text is still the strategy's summary in the markup, which the checks below read */
/* a volspike threshold of 1 makes the grid step to -1, a value the condition refuses: that column was not run */
await at('sensitivity grid with a refused value', async () => {
  await page.click('#rail [data-st=\"2\"]');
  await page.click('#builder [data-tpl="Breakout + volume"]');
  const card = page.locator('#builder .cond:has(b:text-is("Volume spike"))');
  if (await card.getAttribute('aria-expanded') !== 'true') await card.locator('.msum').click();   // a card opens for editing (design "Builder v2")
  const val = card.locator('[data-p="val"]');
  await val.fill('1'); await val.evaluate(el => el.blur());
  await runAndWait();
  await page.click('#rtabs [data-tab="robust"]');
  const g = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('#rbody table.heat tr')].slice(1).flatMap(r => [...r.querySelectorAll('td:not(.y)')]);
    return { all:cells.length, empty:cells.filter(c => !c.hasAttribute('data-tt') && !c.textContent && !c.getAttribute('style')).length,
             bad:cells.filter(c => /NaN|undefined/.test((c.getAttribute('style') || '') + c.textContent)).length, zeroTrades:cells.filter(c => /Trades<\/span><b class="">0</.test(c.dataset.tt || '') && !c.textContent).length };
  });
  expect(g.all === 25 && g.empty === 5 && !g.bad && !g.zeroTrades, `heat cells ${JSON.stringify(g)}: expected 25 with 5 empty and no NaN`);
});
/* EXEC-SENSITIVITY-FLAGS (user choice C, 2026-11-24): a yes/no condition first (Supertrend's direction, -1/1) varies
   its first setting, ATR length 10 -> 6-14, and the column title names it (the template's flow card is not ready
   without broker data and its MA card has no value, so Supertrend is the first condition with a value) */
await at('sensitivity grid of a yes/no condition varies its setting', async () => {
  await page.click('#rail [data-st=\"2\"]');
  await page.click('#builder [data-tpl="Bandar accumulation"]');
  await page.click('#wsOpen');
  await page.waitForSelector('#cw:not([hidden])', { timeout:3000 });
  await page.fill('#cwQ', 'supertrend');
  const row = page.locator('#cwList .qrow:not(.na)').filter({ hasText:'Supertrend' }).first();
  await row.locator('[data-cwcs]').selectOption('event_value|direction|crosses_above');
  await row.locator('[data-cwadd]').click();
  await page.fill('#cwQ', '');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#cw[hidden]', { state:'attached', timeout:3000 });
  await runAndWait();
  await page.click('#rtabs [data-tab="robust"]');
  const g = await page.evaluate(() => {
    const t = document.querySelector('#rbody table.heat'), head = [...t.querySelectorAll('tr:first-child th')].map(h => h.textContent);
    return { head:head[0], cols:head.slice(1), cells:[...t.querySelectorAll('tr')].slice(1).flatMap(r => [...r.querySelectorAll('td:not(.y)')]).length,
             sub:[...document.querySelectorAll('#rbody .panel')].find(p => /Parameter sensitivity/.test(p.textContent))?.querySelector('.sub')?.textContent };
  });
  expect(/· Supertrend Atr Length →$/.test(g.head) && g.cols.join(',') === '6,8,10,12,14' && g.cells === 25 && /^25 extra backtests: Supertrend Atr Length/.test(g.sub || ''),
    `the grid of the yes/no condition: ${JSON.stringify(g)}`);
  // the steps after this one start from the previous step's strategy: Breakout + volume with a volume ratio of 1
  await page.click('#rail [data-st=\"2\"]');
  await page.click('#builder [data-tpl="Breakout + volume"]');
  const card = page.locator('#builder .cond:has(b:text-is("Volume spike"))');
  if (await card.getAttribute('aria-expanded') !== 'true') await card.locator('.msum').click();
  const val = card.locator('[data-p="val"]');
  await val.fill('1'); await val.evaluate(el => el.blur());
});
/* the stub's limit is 4 active conditions per list: the template has 3, one more is added, the next is refused */
await at('condition limit', async () => {
  await page.click('#rail [data-st=\"2\"]');
  const active = () => page.evaluate(() => document.querySelectorAll('#builder [data-step="2"] .cond:not(.off)').length);
  const before = await active();
  await page.click('#addCond'); await page.click('#menu [data-add="rsi"]');
  expect(await active() === before + 1, 'the fourth condition was not added');
  await page.click('#addCond'); await page.click('#menu [data-add="adx"]');
  expect(/^Limit reached: at most 4 active conditions per list\.$/.test(await toastText(/^Limit reached/)), 'no limit toast');
  expect(await active() === before + 1, 'a fifth active condition was added');
});
/* the live default portfolio is empty (PF7): the picker, the table and the summary say so, and nothing is previewed */
await at('portfolio mode: no stock picked', async () => {
  const p0 = await probe();
  await page.click('#rail [data-st="1"]');
  await page.click('#modeSeg [data-m="portfolio"]');
  await page.waitForSelector('#pkQ[role="combobox"][aria-controls="pkList"]', { timeout:3000 });
  expect(await text('#pkN') === '0 / 12' && !(await chips()).length, `the picker does not start empty: ${await text('#pkN')}`);
  expect((await text('#portSig')).includes('No stock picked yet.'), 'the signal table does not say that no stock is picked');
  expect((await text('#sumbox .sumrow.on em')).startsWith('No stock picked · max 5'), `step summary: ${await text('#sumbox .sumrow.on em')}`);
  await page.waitForTimeout(300);
  expect((await probe()).asks === p0.asks, 'a preview was asked for no stock');
});
/* review PG-4: outside the picker, step 1 keeps the reference's rows: its first row's Max positions (the Universe
   select it held is the picker's card), then its second row as it is, "Rank candidates by" beside "Min. avg value" */
await at('portfolio mode: the reference\'s rows', async () => {
  const rows = await page.locator('#builder [data-step="1"] .row:not(.pk)').evaluateAll(rs => rs.map(r => [...r.querySelectorAll(':scope > .fld > span')].map(e => e.textContent)));
  expect(JSON.stringify(rows) === JSON.stringify([['Max positions'], ['Rank candidates by', 'Min. avg value'], ['From', 'To', 'Out-of-sample']]), `step 1 rows ${JSON.stringify(rows)}`);
  const tops = await page.locator('#builder [data-step="1"] .row:not(.pk) > .fld').evaluateAll(fs => Object.fromEntries(fs.map(f => [f.firstElementChild.textContent, Math.round(f.getBoundingClientRect().top)])));
  expect(tops['Rank candidates by'] === tops['Min. avg value'] && tops['Max positions'] < tops['Rank candidates by'], `field tops ${JSON.stringify(tops)}`);
});
await at('run with no stock picked', async () => {
  const note = await text('#runNote');
  await clickRun();
  await toastText(/^Add at least one stock$/);
  expect(await text('#runNote') === note && !(await text('#lastRun')).includes('Running'), 'a run started without a stock');
});
/* the search from the keyboard: ticker prefix matches first, then names; the active option skips the picked ones */
await at('picker: search', async () => {
  await page.click('#pkQ'); await page.keyboard.type('a');
  await page.waitForSelector('#pkQ[aria-expanded="true"]', { timeout:3000 });
  const got = await options();
  expect(JSON.stringify(got) === '["ACES","ASII","MAPI","BBCA","BBRI","TLKM"]', `options ${got}`);
  expect(await page.getAttribute('#pkQ', 'aria-activedescendant') === 'pkO0', 'the first option is not active');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');                  // ASII
  expect(await page.getAttribute('#pkO1', 'aria-disabled') === 'true', 'the picked option can still be added');
  expect(await page.getAttribute('#pkQ', 'aria-activedescendant') === 'pkO2', 'the next stock is not active after an add');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');                    // ACES (ASII is skipped)
  expect(JSON.stringify(await chips()) === '["ASII","ACES"]', `chips ${await chips()}`);
  await page.keyboard.press('Escape');
  expect(await page.getAttribute('#pkQ', 'aria-expanded') === 'false', 'Escape did not close the list');
  await page.keyboard.press('Escape');
  expect(await page.inputValue('#pkQ') === '', 'the second Escape did not clear the search');
  expect(await text('#pkN') === '2 / 12', `count ${await text('#pkN')}`);
});
/* the groupings' filters: values with their counts, unclassified apart, AND across groupings, add all */
await at('picker: groups', async () => {
  const sector = await page.locator('#pk label.fld:has(span:text-is("Sector")) option').allInnerTexts();
  expect(JSON.stringify(sector) === '["Any Sector","Consumer (2)","Finance (2)","Industrials (1)","Infrastructure (1)"]', `sector options ${sector}`);
  const industry = await page.locator('#pk label.fld:has(span:text-is("Industry")) option').allInnerTexts();
  expect(industry.at(-1) === 'Unclassified (1)', `industry options ${industry}`);
  await group('Sector', 'Finance (2)');
  expect((await text('#pkG .pk-gh')).startsWith('2 stocks in this group'), 'the group list does not count its stocks');
  await page.click('#pkAll');
  expect(JSON.stringify(await chips()) === '["ASII","ACES","BBCA","BBRI"]', `chips ${await chips()}`);
  expect(await page.locator('#pkAll').isDisabled(), 'add all stays enabled with every stock of the group picked');
  await group('Industry', 'Unclassified (1)');
  expect((await text('#pkG')).includes('No stock in this group.'), 'Finance AND unclassified industry is not empty');
  await group('Sector', 'Any Sector');
  expect((await page.locator('#pkG .pk-row b').allInnerTexts()).join() === 'ASII' && (await text('#pkG .pk-row')).includes('Picked'), 'the unclassified industry does not list ASII as picked');
  await group('Industry', 'Any Industry');
});
/* a chip removed from the keyboard; the chart's ticker is always a picked stock (review finding (a): the single run's
   MAPI is not picked) */
await at('picker: chips and the chart\'s ticker', async () => {
  await page.focus('#pkChips [data-pk-del="ACES"]'); await page.keyboard.press('Enter');
  expect(JSON.stringify(await chips()) === '["ASII","BBCA","BBRI"]', `chips ${await chips()}`);
  expect(await page.evaluate(() => document.activeElement?.dataset.pkDel) === 'BBCA', 'the focus did not move to the next chip');
  expect(await text('#pkN') === '3 / 12', `count ${await text('#pkN')}`);
  await page.click('#viewSeg [data-v="signals"]');
  await page.waitForFunction(() => { const n = [...document.querySelectorAll('#portSig tbody td:nth-child(2)')]; return n.length === 3 && n.every(td => td.textContent !== '—') }, null, { timeout:10000 });
  expect(JSON.stringify(await tableRows()) === '["ASII","BBCA","BBRI"]', `table rows ${await tableRows()}`);
  const tk = await page.inputValue('#sigTicker');
  expect(['ASII', 'BBCA', 'BBRI'].includes(tk), `the chart shows ${tk}, which is not picked`);
  // the design's title: the picked stocks by up to three tickers, the count, the positions (M460 item 5)
  expect((await text('#ctxTitle')) === 'ASII, BBCA, BBRI · 3 stocks · max 5 positions', `ctx title ${await text('#ctxTitle')}`);
});
/* two settings changes before the first preview answers: that preview is aborted and only the second one answers */
await at('preview replaced by newer settings', async () => {
  const count = () => page.evaluate(() => ({ aborted:window.__aborted || 0, answered:window.__previewAnswers || 0 }));
  const before = await count();
  await page.evaluate(() => { const el = document.querySelector('#builder [data-k="from"]'); for (const v of ['2019-03-01', '2019-04-01']) { el.value = v; el.dispatchEvent(new Event('change')) } });
  await page.waitForFunction(n => (window.__previewAnswers || 0) > n, before.answered, { timeout:5000 });
  await page.waitForTimeout(200);
  const after = await count();
  expect(after.aborted === before.aborted + 1 && after.answered === before.answered + 1, `previews: ${JSON.stringify(before)} -> ${JSON.stringify(after)}, expected one aborted and one answered`);
});
/* review PAGE-V3: a preview another tab replaced (409 PREVIEW_REPLACED) shows no toast and is not asked again until the
   user acts on the page */
await at('preview replaced by another tab', async () => {
  const p0 = await probe();
  await page.evaluate(() => { window.__replaceNextPreview = true; const el = document.querySelector('#builder [data-k="from"]'); el.value = '2019-05-01'; el.dispatchEvent(new Event('change')) });
  await page.waitForFunction(n => (window.__previewAsks || 0) > n && !window.__replaceNextPreview, p0.asks, { timeout:5000 });
  await page.waitForTimeout(800);
  const p1 = await probe();
  expect(p1.asks === p0.asks + 1, `previews asked by themselves: ${p1.asks - p0.asks}`);
  expect(p1.toasts === p0.toasts, `toasts: ${await toastsSince(p0.toasts)}`);
  expect((await page.locator('#portSig tbody td:nth-child(2)').allInnerTexts()).every(t => t === '—'), 'the rows of the replaced preview are not the dashes');
  await page.locator('#portSig [data-t="BBCA"]').click();
  await page.waitForFunction(n => (window.__previewAsks || 0) > n, p1.asks, { timeout:5000 });
  await page.waitForFunction(() => !/^—/.test(document.querySelector('#portSig tbody td:nth-child(2)').textContent), null, { timeout:5000 });
});
/* review finding (a) and PAGE-V2: the run asks the events of its own tickers only, and no toast says one is missing */
await at('run (portfolio)', async () => {
  const p0 = await probe();
  await runAndWait();
  await page.click('#viewSeg [data-v="signals"]');
  await page.locator('#portSig [data-t]').nth(1).click();
  await page.waitForTimeout(500);
  const p1 = await probe(), asked = p1.events.slice(p0.events.length);
  expect(asked.length && asked.every(t => ['ASII', 'BBCA', 'BBRI'].includes(t)), `events asked for ${asked}`);
  expect(p1.toasts === p0.toasts, `toasts: ${await toastsSince(p0.toasts)}`);
  const sub = await page.evaluate(() => document.querySelector('#resCard .card-h .sub').textContent);
  expect(sub.startsWith('Portfolio · 3 stocks · max 5 positions · '), `results header ${sub}`);
});
for (const tab of ['overview', 'returns', 'trades', 'risk', 'robust', 'list']) await at(`portfolio results tab ${tab}`, async () => {
  await page.click('#viewSeg [data-v="results"]');
  await page.click(`#rtabs [data-tab="${tab}"]`);
  await page.waitForSelector(`#rtabs [data-tab="${tab}"].on`, { timeout:3000 });
});
/* the theme follows EDGE (decision 2a): the shell's key, changed in another frame (a storage event); the page has no
   theme button of its own */
await at('keyboard shortcuts and theme', async () => {
  await page.locator('body').click({ position:{ x:5, y:5 } }).catch(() => {});
  await page.keyboard.press('f'); expect(await page.evaluate(() => document.body.classList.contains('mainfs')), 'f did not open full screen');
  await page.keyboard.press('Escape'); expect(!(await page.evaluate(() => document.body.classList.contains('mainfs'))), 'Escape did not leave full screen');
  await page.keyboard.press('['); expect(await page.evaluate(() => document.body.classList.contains('bcol')), '[ did not hide the panel');
  await page.keyboard.press('[');
  expect(!(await page.locator('#themeBtn').count()), 'the page has a theme button of its own');
  for (const t of ['dark', 'light']) {
    await page.evaluate(v => { localStorage.setItem('edge-auth-monitor-theme', v); dispatchEvent(new StorageEvent('storage', { key:'edge-auth-monitor-theme', newValue:v })) }, t);
    expect(await page.evaluate(() => document.documentElement.dataset.theme) === t, `the theme did not follow EDGE to ${t}`);
  }
  // (the theme key is EDGE's; fixture.* is the Screener test fixture's own cache, which the stub borrows)
  const keys = (await page.evaluate(() => Object.keys(localStorage).sort())).filter(k => k !== 'edge-auth-monitor-theme' && !k.startsWith('fixture.'));
  expect(keys.every(k => k.startsWith('ml.')), `unexpected localStorage keys ${keys}`);
});

/* ---- the market with markup in every string of the server, the catalog and the errors (stub.ts XSS) ---- */
/* no element came from those strings and none of their scripts ran; every tooltip is drawn the way the page draws it
   on hover (#tip from data-tt), so markup inside one is found too */
const markupOption = sel => page.locator(`${sel} option`).evaluateAll(os => os.findIndex(o => o.textContent.includes('onerror=')));
const noMarkup = async () => {
  const found = await page.evaluate(() => {
    const tip = document.getElementById('tip'), keep = tip.innerHTML; let inTips = 0;
    for (const el of document.querySelectorAll('[data-tt]')) { tip.innerHTML = el.dataset.tt; inTips += tip.querySelectorAll('img,[onerror]').length }
    tip.innerHTML = keep;
    return { elements:document.querySelectorAll('img,[onerror]').length, inTips };
  });
  await page.waitForTimeout(100);
  const ran = await page.evaluate(() => window.__xss || []);
  expect(!found.elements && !found.inTips && !ran.length, `${found.elements} element(s) from markup, ${found.inTips} in tooltips, scripts ran: ${ran.join(', ')}`);
};
await page.close(); await openPage();
await at('hostile: boot', async () => {
  await boot('?hostile=1');
  expect((await page.locator('#builder [data-k="ticker"] option').allInnerTexts()).some(t => t.includes('onerror=')), 'the markup ticker is not listed as text');
  await noMarkup();
});
/* every stock picked from the search box, the markup one by the start of its ticker; the preview leaves it out (its
   row's tooltip has the markup reason) */
const pickBySearch = async q => { await showBuilder(); await page.fill('#pkQ', q); await page.waitForSelector('#pkQ[aria-expanded="true"]', { timeout:3000 }); await page.keyboard.press('Enter') };
await at('hostile: portfolio preview', async () => {
  await page.click('#rail [data-st=\"1\"]');
  await page.click('#modeSeg [data-m="portfolio"]');
  for (const q of ['MAPI', 'ACES', 'BBCA', 'BBRI', 'TLKM', '"\'><img']) await pickBySearch(q);
  expect((await chips()).length === 6 && (await chips()).at(-1).includes('onerror='), 'the markup ticker is not a chip with its text');
  await page.fill('#pkQ', '"\'><img'); await page.waitForSelector('#pkQ[aria-expanded="true"]');
  expect((await text('#pkList')).includes('onerror='), 'the search list does not show the markup ticker as text');
  await noMarkup();
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelectorAll('#portSig [data-t]').length === 6 && document.querySelector('#portSig td[data-tt]'), null, { timeout:10000 });
  for (const label of ['Sector', 'Industry'])
    expect((await page.locator(`#pk label.fld:has(span:text-is("${label}")) option`).allInnerTexts()).some(t => t.includes('onerror=')), `the markup ${label} is not listed as text`);
  await toastText(/^2 stocks left out \(see the — rows\)$/);
  await noMarkup();
});
await at('hostile: the markup group', async () => {
  const sel = page.locator('#pk label.fld:has(span:text-is("Sector")) select');
  await sel.selectOption({ index:await markupOption('#pk label.fld:has(span:text-is("Sector")) select') });
  expect((await text('#pkG')).includes('onerror='), 'the markup group does not list its stock as text');
  await noMarkup();
  await sel.selectOption({ index:0 });
});
await at('hostile: portfolio run and results', async () => {
  await runAndWait();
  for (const tab of ['overview', 'returns', 'trades', 'risk', 'robust', 'list']) {
    await page.click(`#rtabs [data-tab="${tab}"]`);
    if (tab === 'overview') await page.locator('#cmpAdd').selectOption({ index:await markupOption('#cmpAdd') });
    await page.waitForTimeout(200);
    if (tab === 'robust') expect((await text('#rbody .warnbox')).includes('onerror='), 'the warning box does not show the markup warning as text');
    await noMarkup();
  }
});
await at('hostile: an error message', async () => {
  await page.click('#viewSeg [data-v="signals"]');
  await page.click('#portSig [data-t="ACES"]');
  await toastText(/error message/);
  await noMarkup();
});
/* a portfolio of the markup ticker alone, which the preview leaves out: UNIVERSE_EMPTY, the one short line in the
   toast and its message, which names the stock, in the row's tooltip (review PG-2); the strategy summary names the
   picked stock, the view bar's title where it costs no line (review PG-3) */
await at('hostile: the markup stock alone', async () => {
  await page.click('#rail [data-st=\"1\"]');
  for (const t of ['MAPI', 'ACES', 'BBCA', 'BBRI', 'TLKM']) await page.click(`#pkChips [data-pk-del="${t}"]`);
  await toastText(/^1 stock left out \(see the — row\)$/);
  const tip = await page.getAttribute('#portSig td[data-tt]', 'data-tt');
  expect(tip.includes('UNIVERSE_EMPTY') && tip.includes('The picked stock was left out because its own data cannot serve the strategy'), `the row's tooltip ${tip}`);
  expect((await text('#sumbox [data-st="1"] em')).includes('onerror='), 'the step summary does not name the markup stock as text');
  const title = await text('#ctxTitle');
  expect(title.includes('onerror=') || title === '1 stock · max 5 positions', `the view bar's title ${title}`);
  await noMarkup();
});
await at('hostile: single run on the markup ticker', async () => {
  await page.click('#rail [data-st=\"1\"]');
  await page.click('#modeSeg [data-m="single"]');
  await page.locator('#builder [data-k="ticker"]').selectOption({ index:await markupOption('#builder [data-k="ticker"]') });
  await runAndWait();
  await page.click('#rtabs [data-tab="overview"]');
  await page.waitForTimeout(200);
  await noMarkup();
});

/* ---- the market with eight stocks every preview and run leaves out, on a phone's width (390 px) ---- */
await page.close(); await openPage({ width:390, height:844 });
const noSideScroll = async what => { const w = await page.evaluate(() => [...document.querySelectorAll('#pk, #pk *, #pkList, #pkList *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + .5).map(e => e.id || e.className));
  expect(!w.length, `${what}: the picker reaches past the window's width: ${w.slice(0, 5)}`) };
await at('wide: the picker on a phone', async () => {
  await boot('?wide=1');
  await page.click('#rail [data-st=\"1\"]');
  await page.click('#modeSeg [data-m="portfolio"]');
  await pickBySearch('BBCA');
  await page.click('#pkQ'); await page.fill('#pkQ', 'w');
  await page.waitForSelector('#pkQ[aria-expanded="true"]');
  const box = await page.evaluate(() => { const q = document.getElementById('pkQ').getBoundingClientRect(), l = document.getElementById('pkList').getBoundingClientRect(); return { below:l.top >= q.bottom, left:l.left, right:l.right, n:document.querySelectorAll('#pkList [role="option"]').length } });
  expect(box.below && box.left >= 0 && box.right <= 390 && box.n > 1, `the search list on a phone: ${JSON.stringify(box)}`);
  await noSideScroll('search list');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // the filters and the group list stack in the panel's width
  const f = await page.locator('#pk .pk-f .fld').evaluateAll(fs => fs.map(e => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(f).size === 1, `the filters do not stack: lefts ${f}`);
});
/* review PAGE-V1: the preview's warning is one short line even with many stocks left out */
await at('wide: the preview toast is one line', async () => {
  const p0 = await probe();
  await group('Sector', 'Wide (8)');
  await page.click('#pkAll');
  expect(await text('#pkN') === '9 / 12', `count ${await text('#pkN')}`);
  const msg = await toastText(/left out/);
  expect(msg === '8 stocks left out (see the — rows)', `toast ${msg}`);
  const lines = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('toast')); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size });
  const t = await page.evaluate(() => { const b = document.getElementById('toast').getBoundingClientRect(); return [b.left, b.right] });
  expect(lines === 1 && t[0] >= 0 && t[1] <= 390, `the toast takes ${lines} lines, from ${t[0]} to ${t[1]}`);
  expect((await toastsSince(p0.toasts)).length === 1, `toasts: ${await toastsSince(p0.toasts)}`);
  await noSideScroll('group list');
});
/* the title on a phone (the builder closed: the chart's header shown) and wide (a resize): the design's form at both */
await at('wide: the view bar title on a phone', async () => {
  await showChart();
  const title = 'BBCA, WID1, WID2 +6 · 9 stocks · max 5 positions';
  expect(await text('#ctxTitle') === title, `the title on a phone "${await text('#ctxTitle')}"`);
  await page.setViewportSize({ width:1440, height:900 }); await page.waitForTimeout(300);
  expect(await text('#ctxTitle') === title, `the title wide "${await text('#ctxTitle')}"`);
  await page.setViewportSize({ width:390, height:844 }); await page.waitForTimeout(300);
  await showBuilder();
  expect((await text('#sumbox [data-st="1"] em')).startsWith('BBCA, WID1, WID2 +6 · max 5'), `step summary ${await text('#sumbox [data-st="1"] em')}`);
});
/* PF2: at most 12 stocks; add all stops at the limit and the next add is the limit toast */
await at('wide: the limit of 12 stocks', async () => {
  await group('Sector', 'Consumer (2)'); await page.click('#pkAll');
  await group('Sector', 'Finance (2)'); await page.click('#pkAll');
  expect(await text('#pkN') === '12 / 12', `count ${await text('#pkN')}`);
  await group('Sector', 'Infrastructure (1)');
  expect(await page.locator('#pkAll').isDisabled(), 'add all is enabled with no room left');
  await pickBySearch('TLKM');
  expect(await toastText(/^Limit reached/) === 'Limit reached: at most 12 stocks per portfolio.', 'no limit toast');
  expect((await chips()).length === 12 && !(await chips()).includes('TLKM'), 'a 13th stock was picked');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await group('Sector', 'Any Sector');
});
/* review PAGE-V2: a left-out stock's row shows its chart without asking its events (edge-bff has none: 404) */
await at('wide: a left-out row after the run', async () => {
  await page.evaluate(() => document.getElementById('runTop').click());
  await page.waitForFunction(() => /^Done in /.test(document.getElementById('runNote').textContent), null, { timeout:30000 });
  await page.evaluate(() => document.querySelector('#viewSeg [data-v="signals"]').click());
  const p0 = await probe();
  await showChart();
  await page.locator('#portSig [data-t="WID3"]').click();
  await page.waitForFunction(() => document.getElementById('sigTicker').value === 'WID3', null, { timeout:5000 });
  await page.waitForTimeout(500);
  const p1 = await probe();
  expect(!p1.events.slice(p0.events.length).length, `events asked for ${p1.events.slice(p0.events.length)}`);
  expect(p1.toasts === p0.toasts, `toasts: ${await toastsSince(p0.toasts)}`);
  await page.locator('#portSig [data-t="BBRI"]').click();
  await page.waitForFunction(n => (window.__events || []).length > n && window.__events.at(-1) === 'BBRI', p1.events.length, { timeout:5000 });
});
const unpickAll = async () => {
  await page.evaluate(() => { for (const b of [...document.querySelectorAll('#pkChips [data-pk-del]')]) b.click() });
  expect(await text('#pkN') === '0 / 12', `count ${await text('#pkN')}`);
};
const redraw = async () => {
  await showChart();
  for (const z of await page.locator('#zoomSeg [data-z]').all()) await z.click();
  await page.locator('#xsig [data-xh]').first().click(); await page.locator('#xsig [data-xh]').first().click();   // a lane hidden and shown
  await page.waitForTimeout(400);
};
/* review PG-1: a published stock without price files picked first: the chart cannot draw it (its toast once) and shows
   the next picked stock; the ticker select and the table, which asks the preview, are drawn all the same; a redraw
   loads nothing again and its row does not take the chart to it */
await at('wide: a stock without price data picked first', async () => {
  await unpickAll();
  const p0 = await probe();
  for (const q of ['WID0', 'BBCA', 'BBRI']) await pickBySearch(q);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelectorAll('#portSig [data-t]').length === 3 && document.querySelector('#portSig [data-t="WID0"] td[data-tt]'), null, { timeout:10000 });
  expect(JSON.stringify(await chips()) === '["WID0","BBCA","BBRI"]', `chips ${await chips()}`);
  const opts = await page.locator('#sigTicker option').allInnerTexts();
  expect(JSON.stringify(opts) === '["BBCA","BBRI"]' && await page.inputValue('#sigTicker') === 'BBCA', `ticker select ${opts}, on ${await page.inputValue('#sigTicker')}`);
  expect((await page.getAttribute('#portSig [data-t="WID0"] td[data-tt]', 'data-tt')).includes('DATA_MISSING'), 'the row of WID0 does not give its DATA_MISSING');
  await redraw();
  await page.evaluate(() => document.querySelector('#portSig [data-t="WID0"]').click());
  await page.waitForTimeout(300);
  const p1 = await probe(), missing = (await toastsSince(p0.toasts)).filter(t => t === 'No price data is published for WID0.');
  expect(missing.length === 1, `the toast of the missing price data was shown ${missing.length} times`);
  expect(p1.asks > p0.asks, 'no preview was asked');
  expect(await page.inputValue('#sigTicker') === 'BBCA', `the chart left BBCA for ${await page.inputValue('#sigTicker')}`);
});
/* review PG-2: every picked stock left out (UNIVERSE_EMPTY): the toast is the one short line on a phone, every row "—"
   with that error in its tooltip, and a redraw (the zoom buttons, a legend chip) asks no preview and toasts nothing */
await at('wide: every picked stock left out', async () => {
  await unpickAll();
  for (const q of ['WID1', 'WID2']) await pickBySearch(q);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  const msg = await toastText(/^2 stocks left out/);
  expect(msg === '2 stocks left out (see the — rows)', `toast ${msg}`);
  const box = await page.evaluate(() => { const t = document.getElementById('toast'), b = t.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(t);
    return { lines:new Set([...r.getClientRects()].map(x => Math.round(x.top))).size, left:b.left, right:b.right } });
  expect(box.lines === 1 && box.left >= 0 && box.right <= 390, `the toast ${JSON.stringify(box)}`);
  const tips = await page.locator('#portSig [data-t] td[data-tt]').evaluateAll(ts => ts.map(t => t.dataset.tt.includes('UNIVERSE_EMPTY')));
  expect(tips.length === 2 && tips.every(Boolean), `row tooltips ${tips}`);
  const p0 = await probe();
  await redraw();
  const p1 = await probe();
  expect(p1.asks === p0.asks && p1.toasts === p0.toasts, `a redraw asked ${p1.asks - p0.asks} preview(s) and showed ${await toastsSince(p0.toasts)}`);
});

/* ---- the market with flow: the default end is the broker data's day, a later end is the server's refusal ---- */
await page.close(); await openPage();
await at('flow: default end and FLOW_DATA_THROUGH', async () => {
  await boot('?flow=1');
  await page.click('#rail [data-st=\"1\"]');
  const to = page.locator('#builder [data-k="to"]'), [value, max] = await to.evaluate(el => [el.value, el.max]);
  expect(value < max, `the default end ${value} is not before the last price day ${max}`);
  await to.fill(max); await to.evaluate(el => el.blur());
  await clickRun();
  const msg = await toastText(/^The broker data is published through/);
  expect(msg.startsWith(`The broker data is published through ${value}:`), `the toast does not name the default end ${value}: ${msg}`);
  expect(!/^Done in /.test(await text('#runNote')), 'the refused run finished');
  // review PG-6: the error stays in the run note after its 2.2 s toast
  await page.waitForFunction(() => document.getElementById('toast').hidden, null, { timeout:5000 });
  expect(await text('#runNote') === msg, `the run note after the toast: ${await text('#runNote')}`);
});
/* review PG-6: the server's message takes the phone's width (the reference's pill alone wraps at half the window) */
await at('flow: FLOW_DATA_THROUGH on a phone', async () => {
  await page.setViewportSize({ width:390, height:844 });
  await showBuilder();
  await page.click('#runBtn');                 // a phone: the open builder's own Run (the header's is under the builder)
  const msg = await toastText(/^The broker data is published through/);
  const box = await page.evaluate(() => { const b = document.getElementById('toast').getBoundingClientRect(); return { left:b.left, right:b.right, w:b.width } });
  expect(box.left >= 0 && box.right <= 390 && box.w > 195, `the toast ${JSON.stringify(box)} (${msg.length} characters)`);
  await noSideScroll('error toast');
});

/* ---- EXEC-MULTI-TIMEFRAME F4c: the market with 1h and 4h bars (?intraday=1: edge-bff lists them to the admin on the
   beta at the lab stage; a plan of at most 2 timeframes). The Timeframe field and its published span, the chart and
   its lanes on 1h bars, a card's own timeframe and the plan's cap on another, the units in the labels, a run on 1h
   bars with every results tab, and Daily again ---- */
await page.close(); await openPage();
const builderText = () => page.evaluate(() => document.getElementById('builder').textContent);
// the conditions' names as the filter chips give them (lanes.ts condName: a card on an intraday timeframe names its bars)
const chipNames = () => page.locator('[data-fc]').evaluateAll(bs => bs.map(b => b.getAttribute('title')));
await at('intraday: the Timeframe field, its span, the chart and its lanes on 1h bars', async () => {
  await boot('?intraday=1');
  await page.click('#rail [data-st="1"]');
  const base = page.locator('#builder [data-tfbase]');
  const opts = await base.locator('option').allInnerTexts();
  expect(JSON.stringify(opts) === '["1h (lab)","4h (lab)","Daily"]', `the Timeframe options ${JSON.stringify(opts)}`);
  expect(await base.inputValue() === 'daily', `the run starts on ${await base.inputValue()}, not Daily`);
  expect(!(await builderText()).includes('bars are published from'), 'the published span is shown on Daily');
  await base.selectOption('1h');
  await page.waitForFunction(() => /1h bars are published from \d\d \w+ \d{4} to \d\d \w+ \d{4}/.test(document.getElementById('builder').textContent), null, { timeout:3000 });
  await showChart();
  // the lanes are drawn from the preview's tracks (on an intraday timeframe a card's series is the worker's only)
  await page.waitForFunction(() => document.querySelectorAll('#xsig [data-xh]').length >= 3 && !document.querySelector('#xsig .xs-wait'), null, { timeout:10000 });
  const names = await chipNames();
  expect(names.length >= 3 && names.filter(n => !/Flow|flow|Broker/.test(n)).every(n => /on 1h bars/.test(n)), `the conditions' names on 1h: ${JSON.stringify(names)}`);
});
/* the template's flow cards read the broker data, published per session: Daily, fixed (a pill, no choice). With them the
   run combines 1h and Daily, the plan's 2 (UD180 A: Daily counts, the worker's own count, validate.ts): 4h is held back
   with the reason until they are removed */
await at('intraday: a card on 4h, the plan\'s cap on another, the units', async () => {
  await page.click('#rail [data-st="2"]');
  const fixed = page.locator('#builder .cond .ctf-fixed');
  expect(await fixed.count() === 2 && (await fixed.allInnerTexts()).every(t => t === 'Daily'), `the flow cards' timeframe: ${JSON.stringify(await fixed.allInnerTexts())}`);
  const sels = page.locator('#builder .cond select.ctf');
  const held = await sels.nth(0).locator('option').allInnerTexts();
  expect(JSON.stringify(held) === `["1h (lab)","4h (lab) · over your plan's 2 timeframes","Daily"]` && await sels.nth(0).locator('option[value="4h"]').isDisabled(), `a card's choices with the flow cards: ${JSON.stringify(held)}`);
  for (let k = 0; k < 2; k++) { await page.locator('#builder .cond:has(.ctf-fixed) [data-del]').first().click(); await page.waitForTimeout(100) }
  expect(await fixed.count() === 0, 'a flow card is left');
  expect(await sels.count() >= 2, `${await sels.count()} card timeframe choices (the template has at least two price cards)`);
  const first = sels.nth(0);
  expect(JSON.stringify(await first.locator('option').allInnerTexts()) === '["1h (lab)","4h (lab)","Daily"]', `a card's choices ${JSON.stringify(await first.locator('option').allInnerTexts())}`);
  await first.selectOption('4h');
  // 1h and 4h are the plan's 2: Daily on another card would be a third
  const daily = page.locator('#builder .cond select.ctf').nth(1).locator('option[value="daily"]');
  expect(await daily.isDisabled(), 'Daily is not disabled on a second card at the plan\'s cap');
  expect((await daily.innerText()).includes("over your plan's 2 timeframes"), `the disabled choice says ${await daily.innerText()}`);
  expect(!(await page.locator('#builder .cond select.ctf').nth(1).locator('option[value="4h"]').isDisabled()), '4h is disabled on a second card (no new timeframe)');
  const names = await chipNames();
  expect(names.filter(n => /on 4h bars/.test(n)).length === 1 && names.filter(n => /on 1h bars/.test(n)).length === names.length - 1, `the conditions' names: ${JSON.stringify(names)}`);
  await showChart();
  await page.waitForFunction(() => document.querySelectorAll('#xsig [data-xh]').length >= 3 && !document.querySelector('#xsig .xs-wait'), null, { timeout:10000 });
  await page.click('#rail [data-st="3"]');
  expect((await builderText()).includes('Max holding (1h bars)'), 'the holding limit is not in 1h bars');
});
await at('intraday: a run on 1h bars and every results tab', async () => {
  await runAndWait();
  const sub = await text('#resCard .card-h .sub');
  expect(/1h bars/.test(sub), `the results header: ${sub}`);
  const kpis = await page.locator('#resCard .kpis').innerText();
  expect(/Avg hold [\d,.]+ bars/.test(kpis), `the holding period is not in bars: ${kpis.replace(/\n/g, ' | ')}`);
  for (const tab of ['overview', 'returns', 'trades', 'risk', 'robust', 'list']) {
    await page.click(`#rtabs [data-tab="${tab}"]`);
    await page.waitForSelector(`#rtabs [data-tab="${tab}"].on`, { timeout:3000 });
    const body = await text('#resCard');
    expect(!/NaN|undefined|Infinity/.test(body), `the ${tab} tab shows NaN, undefined or Infinity`);
    if (tab === 'overview') { const add = page.locator('#cmpAdd'); if (await add.count()) { await add.selectOption('IHSG'); await page.waitForTimeout(300) } }
    if (tab === 'risk') expect(/Best bar/.test(body) && /1h series, annualised with 1512 bars a year/.test(body), 'the risk tab does not count 1h bars');
    if (tab === 'list') {
      const heads = await page.locator('.trtbl th').allInnerTexts();
      expect(heads.some(h => /^Bars/.test(h)) && !heads.some(h => /^Days/.test(h)) && heads.some(h => /^Entry time/.test(h)), `the trade list's columns ${JSON.stringify(heads)}`);
      const cell = await page.locator('.trtbl tbody tr').first().locator('td').nth(1).innerText();
      expect(/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(cell), `the entry time of a trade: ${cell}`);
    }
  }
});
await at('intraday: Daily again drops the card\'s own timeframe and the bars', async () => {
  await page.click('#rail [data-st="1"]');
  await page.locator('#builder [data-tfbase]').selectOption('daily');
  expect(!(await builderText()).includes('bars are published from'), 'the published span stays on Daily');
  await page.click('#rail [data-st="2"]');
  const own = await page.locator('#builder .cond select.ctf').evaluateAll(ss => ss.map(s => s.value));
  expect(own.every(v => v === 'daily'), `the cards' timeframes on Daily: ${JSON.stringify(own)}`);
  await page.click('#rail [data-st="3"]');
  expect((await builderText()).includes('Max holding (days)'), 'the holding limit is not in days');
  expect((await chipNames()).every(n => !/ on \w+ bars/.test(n)), `the conditions' names on Daily: ${JSON.stringify(await chipNames())}`);
  await showChart();
  await page.click('#viewSeg [data-v="signals"]');   // the run opened the results view; the lanes are the signals view's
  await page.waitForFunction(() => document.querySelectorAll('#xsig [data-xh]').length >= 3 && !document.querySelector('#xsig .xs-wait'), null, { timeout:10000 });
  await runAndWait();
  expect(!/bars/.test(await text('#resCard .card-h .sub')), `the results header on Daily: ${await text('#resCard .card-h .sub')}`);
  await page.click('#rtabs [data-tab="list"]');
  const heads = await page.locator('.trtbl th').allInnerTexts();
  expect(heads.some(h => /^Days/.test(h)) && heads.some(h => /^Entry date/.test(h)), `the trade list on Daily: ${JSON.stringify(heads)}`);
  expect(/Avg hold [\d,.]+ d/.test(await page.locator('#resCard .kpis').innerText()), 'the holding period on Daily is not in days');
});

/* ---- EXEC-BACKTEST-LOAD (user 2026-10-27: "menu-menu itu ... bisa ready langsung ketika user buka"): a catalog that
   answers late. The builder and the chart are drawn before it; the ticker list says it is loading; a Run clicked before
   it waits for it and finishes; once it answers the list holds the stocks ---- */
await page.close(); await openPage();
await at('slow catalog: the page is ready before it, the lists say they are loading', async () => {
  // read in the page, the moment the builder stands: the catalog is still out. No clock: a slow machine takes seconds to load the page (ERRORS M1952)
  await page.goto(`${origin}/backtest-app/?slowcat=6000`, { waitUntil:'commit' });
  const opts = await (await page.waitForFunction(() => document.querySelector('#builder .bs.on') && document.querySelector('#xsig [data-xh], #xsig .xs-wait') && [...document.querySelectorAll('#builder [data-k="ticker"] option')].map(o => o.innerText))).jsonValue();
  expect(opts.length === 2 && opts[1] === 'Loading tickers…', `the ticker list before the catalog: ${JSON.stringify(opts)}`);
  expect(!(await page.locator('#runTop').isDisabled()), 'Run is disabled before the catalog');
  await clickRun();
  await page.waitForFunction(() => /^Done in /.test(document.getElementById('runNote').textContent), null, { timeout:15000 });
  const after = await page.locator('#builder [data-k="ticker"] option').allInnerTexts();
  expect(after.length > 2 && !after.some(x => /Loading/.test(x)), `the ticker list after the catalog: ${after.length} options`);
});

/* EXEC-BACKTEST-LOAD: broker data that arrives late. The chart draws the prices, the flow lanes and the entry lane say
   they are loading, the page keeps answering (a redraw loop froze it once: ERRORS, EXEC-BACKTEST-LOAD), and the lanes
   fill when the broker data is there */
await page.close(); await openPage();
await at('slow broker data: prices first, the page answers, the flow lanes fill later', async () => {
  await page.goto(`${origin}/backtest-app/?flow=1&flowms=1500`);
  await page.waitForFunction(() => document.querySelectorAll('#xsig .xs-wait').length > 0, null, { timeout:1400 });
  expect(await page.locator('#xsig .xs-wait.ml-spin').count() >= 2, 'no loading ring on the waiting lanes (a flow lane and Entry)');
  const cut = await page.evaluate(() => [...document.querySelectorAll('#xsig svg text')].map(t => t.textContent).filter(t => /·…$|· l…$/.test(t)));
  expect(!cut.length, `a waiting lane's name is cut in its "· loading": ${cut}`);
  const t0 = Date.now(); await page.evaluate(() => 1);
  expect(Date.now() - t0 < 500, `the page took ${Date.now() - t0} ms to answer while the broker data loads`);
  await page.waitForFunction(() => document.querySelectorAll('#xsig [data-xh]').length > 1 && !document.querySelector('#xsig .xs-wait'), null, { timeout:5000 });
});

/* EXEC-BACKTEST-SPIN (user 2026-10-27: S1 "yes", S2 "yes", S3 "OK"): prices that arrive late. The chart is empty and
   shows the shared loading ring with the ticker, one turn in 0.15 s on every device (M420); a ticker switch empties
   the chart (no candles of the other stock) and names the new ticker; the run note shows the ring while it waits */
const ring = async () => page.evaluate(() => {
  const el = document.getElementById('chartLoading'), r = el && el.querySelector('.ml-spin');
  return el ? { shown: !el.hidden, text: el.textContent, turn: r ? getComputedStyle(r).animationDuration : null } : null;
});
/** the chart waits for its prices: caught as soon as it does, however late the page itself comes */
const ringShown = () => page.waitForFunction(() => { const e = document.getElementById('chartLoading'); return e && !e.hidden && e.querySelector('.ml-spin') });
await page.close(); await openPage();
await at('slow prices: the chart shows the loading ring with the ticker, one turn in 0.15 s', async () => {
  await page.goto(`${origin}/backtest-app/?barsms=1500`, { waitUntil:'commit' });
  await ringShown(); const r = await ring();
  expect(r && r.shown && r.text === 'Loading MAPI' && r.turn === '0.15s', `the ring while the prices load: ${JSON.stringify(r)}`);
  await page.waitForFunction(() => document.getElementById('chartLoading').hidden && document.querySelectorAll('#xsig [data-xh]').length > 1, null, { timeout:5000 });
});
await at('slow prices: a ticker switch empties the chart and names the new ticker', async () => {
  const other = await page.locator('#builder [data-k="ticker"] option').evaluateAll(os => os.map(o => o.textContent).find(t => t !== 'MAPI'));
  await page.click('#rail [data-st=\"1\"]');                         // step 1 holds the Ticker field
  await page.selectOption('#builder [data-k="ticker"]', other);
  await page.waitForFunction(() => !document.getElementById('chartLoading').hidden, null, { timeout:1000 });
  // the lanes hold no bar of the other stock (the signal chart's rows: label boxes at x 8, bars right of them)
  const r = await ring(), bars = await page.evaluate(() => [...document.querySelectorAll('#xsig svg rect')].filter(e => e.getAttribute('x') !== '8').map(e => e.getAttribute('fill')));
  expect(r.text === `Loading ${other}` && !bars.length, `after the switch: ${JSON.stringify(r)}, lane bars ${JSON.stringify(bars.slice(0, 6))}`);
  await page.waitForFunction(() => document.getElementById('chartLoading').hidden, null, { timeout:5000 });
});
/* the same speed on every device (user 2026-11-09, ERRORS M420): reduced motion keeps the 0.15 s turn */
await at('reduced motion: the ring keeps its one speed (0.15 s), it does not stop', async () => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto(`${origin}/backtest-app/?barsms=1500`, { waitUntil:'commit' });
  await ringShown(); const r = await ring();
  expect(r && r.shown && r.turn === '0.15s', `the ring with reduced motion: ${JSON.stringify(r)}`);
  await page.emulateMedia({ reducedMotion:'no-preference' });
});
await at('a run shows the loading ring in its note while it waits', async () => {
  await page.goto(`${origin}/backtest-app/?slowcat=1500`);
  await page.waitForSelector('#builder .bs.on', { timeout:2000 });
  await clickRun();
  expect(await page.locator('#runNote .ml-spin').count() === 1, `the run note while the run waits: "${await text('#runNote')}"`);
  await page.waitForFunction(() => /^Done in /.test(document.getElementById('runNote').textContent), null, { timeout:15000 });
  expect(await page.locator('#runNote .ml-spin').count() === 0, 'the ring stays after the run');
});

await browser.close(); server.close();
if (errors.length) { console.error(`\n${errors.length} error(s):\n` + errors.join('\n')); process.exit(1) }
console.log('\nsmoke: no console errors');
