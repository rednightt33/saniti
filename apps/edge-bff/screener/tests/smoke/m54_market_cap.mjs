/* EXEC-MCAP M5-4 (the user 2026-12-14: MC1 "1A", MC7 "pakai batas prototipe", "Bangun sektor dan screener dulu"): the
   Screener page's market cap in Chromium, on the smoke build (the fixture ScreenerApi; tests/smoke/main.ts ?mcap=1).
   1. a publication without market caps (today's, until the publisher writes the mcap file): the Market Cap quick filter
      is disabled with the catalog's reason, More filters has no Market cap group, the Add column picker lists Market
      cap greyed with "not available";
   2. a publication with them: the quick filter is on; More filters' Market cap group sets the range by a bucket (the
      prototype's bounds) and by Min / Max in Rp T, a chip names it, the universe count follows it at once, Clear
      removes it; the run's rows are those inside the range;
   3. the Market cap column of Add column: its header sorts, its cells are the rows' market caps (T or B, — for none);
      the preview's Fundamentals show the picked stock's market cap;
   4. the CSV carries Market cap (Rp B) after the average value.
   The worker's side (the file read, the rows' cap, a run's filter): screener-worker tests/availability.test.ts.
   Run (from apps/edge-bff/screener): npx vite build --mode smoke && node tests/smoke/m54_market_cap.mjs [shots-dir] */
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const SHOTS = process.argv[2] || '';
if (SHOTS) await mkdir(SHOTS, { recursive:true });
const srv = await serve('dist-smoke');
const browser = await chromium.launch();
const failures = [];
const expect = (ok, what) => { if (!ok) failures.push(what) };
try {
  const ctx = await browser.newContext({ viewport:{ width:1440, height:950 }, acceptDownloads:true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) });
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  const go = async q => { await page.goto(`${srv.origin}/screener-app/${q || ''}`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/${q || ''}`) };
  const ready = () => page.waitForSelector('#app[data-boot="results"]', { timeout:15000 });
  const shot = async name => { if (SHOTS) await page.screenshot({ path:`${SHOTS}/${name}.png`, fullPage:false }) };
  const count = async () => Number((await page.locator('#uCount b').innerText()).replace(/[^0-9]/g, ''));
  const colPicker = async () => { await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])') };

  // 1. without market caps
  await go(); await ready();
  const qf = page.locator('#cardU .qf:has-text("Market Cap")');
  expect(await qf.count() === 1, '1: no Market Cap quick filter');
  expect(await qf.isDisabled(), '1: the Market Cap quick filter is enabled without market caps');
  expect(/does not carry/.test(await qf.getAttribute('title') || ''), `1: the disabled quick filter's reason is ${await qf.getAttribute('title')}`);
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer');
  expect(await page.locator('.drawer .dsec[data-k="cap"]').count() === 0, '1: More filters shows a Market cap group without market caps');
  await page.keyboard.press('Escape');
  await colPicker();
  const capCol = page.locator('#colPop input[data-col="local:cap"]');
  expect(await capCol.count() === 1 && await capCol.isDisabled(), '1: the Market cap column is offered without market caps');
  await page.keyboard.press('Escape');

  // 2. with market caps: the quick filter and its group
  await go('?mcap=1'); await ready();
  expect(!(await page.locator('#cardU .qf:has-text("Market Cap")').isDisabled()), '2: the Market Cap quick filter is disabled with market caps');
  const all = await count();
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]');
  const sec = page.locator('.drawer .dsec[data-k="cap"]');
  const buckets = await sec.locator('[data-capb]').evaluateAll(b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  expect(JSON.stringify(buckets) === JSON.stringify(['Mega > 200T', 'Big 50–200T', 'Mid 10–50T', 'Small 1–10T', 'Micro < 1T']), `2: the buckets are ${JSON.stringify(buckets)}`);
  await sec.locator('[data-capb="Big"]').click(); await page.waitForTimeout(150);
  const big = await count();
  expect(big < all && big > 0, `2: the count after Big is ${big} of ${all}`);
  expect(await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Big"][aria-pressed="true"]').count() === 1, '2: the Big bucket is not marked on');
  expect(/50–200T/.test(await page.locator('.drawer .fnav [data-fk="cap"]').innerText()), '2: the group list does not name the range');
  await shot('m54-2-bucket');
  // Min and Max typed: the same filter, the bucket follows
  await sec.locator('[data-u="capmin"]').fill('1'); await sec.locator('[data-u="capmax"]').fill('10'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  expect(await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Small"][aria-pressed="true"]').count() === 1, '2: typing 1 and 10 does not mark Small');
  expect(await page.locator('.drawer .dsec[data-k="cap"] [data-capb][aria-pressed="true"]').count() === 1, '2: more than one bucket marked');
  const small = await count();
  expect(small !== big, '2: the count did not follow the typed range');
  // EXEC-MCAP check D-03/E-01: the range is the pair as typed. From 1-10T a Min of 300 is refused, then a Max of 400
  // makes the pair valid: 300-400T applies and the Min field is no longer refused
  const minF = sec.locator('[data-u="capmin"]'), maxF = sec.locator('[data-u="capmax"]');
  const typed = async (f, v) => { await f.fill(v); await page.keyboard.press('Tab'); await page.waitForTimeout(400) };
  const capsum = () => sec.locator('[data-capsum]').innerText();
  await typed(minF, '300');
  expect(await minF.evaluate(el => !el.validity.valid) && /1–10T/.test(await capsum()), '2: a Min of 300 above the Max of 10 is not refused');
  await typed(maxF, '400');
  expect(await minF.inputValue() === '300' && await minF.evaluate(el => el.validity.valid), `2: after a refused Min and a new Max the Min field reads ${await minF.inputValue()}`);
  expect(/300–400T/.test(await capsum()), `2: the heading names ${await capsum()}, not the pair typed (300-400T)`);
  // R2-N1: a Min refused when the user tabs on keeps the focus on the next field, so what is typed next lands there
  await typed(minF, '1'); await typed(maxF, '10');
  await minF.fill('300'); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  expect(await maxF.evaluate(el => el === document.activeElement), '2: the refused Min took the focus back from the Max');
  await page.keyboard.press('Control+A'); await page.keyboard.type('400'); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
  expect(await maxF.inputValue() === '400' && await minF.inputValue() === '300' && /300–400T/.test(await capsum()), `2: typed after Tab: Min ${await minF.inputValue()}, Max ${await maxF.inputValue()}, ${await capsum()}`);
  // the other direction: a Max below the Min is refused, then a smaller Min makes the pair valid
  await typed(maxF, '0.5');
  expect(await maxF.evaluate(el => !el.validity.valid) && /300–400T/.test(await capsum()), '2: a Max of 0.5 below the Min of 300 is not refused');
  await typed(minF, '0.1');
  expect(await maxF.evaluate(el => el.validity.valid) && /0.1–0.5T/.test(await capsum()), `2: after a refused Max and a new Min the heading names ${await capsum()}`);
  await typed(minF, '1'); await typed(maxF, '10');
  expect(/1–10T/.test(await capsum()) && await count() === small, '2: the range 1-10T does not come back');
  // a Min above the Max is refused at the field
  await sec.locator('[data-u="capmin"]').fill('50'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  expect(await sec.locator('[data-u="capmin"]').evaluate(el => !el.validity.valid), '2: a Min above the Max is not refused at the field');
  expect(await count() === small, '2: a refused Min changed the count');
  await sec.locator('[data-u="capmin"]').fill('1'); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  expect(await page.locator('#uChips .ficon:has-text("Cap")').count() === 1, '2: no Cap icon among the active filters');
  // the run: every row inside the range (the fixture's worker core)
  await page.click('#pageActs .top-screen'); await page.waitForTimeout(800);
  const runCount = await page.locator('#resMeta strong').innerText();
  expect(Number(runCount.replace(/[^0-9]/g, '')) === small, `2: the run lists ${runCount}, the count said ${small}`);

  // 3. the column
  await colPicker();
  // EXEC-MCAP check E-04: the search reads the header the table shows ("Mkt cap") as well as the name
  await page.locator('#colPop [data-colq]').fill('mkt'); await page.waitForTimeout(150);
  expect(await page.locator('#colPop input[data-col="local:cap"]').count() === 1, '3: searching "mkt" does not find Market cap');
  await page.locator('#colPop [data-colq]').fill(''); await page.waitForTimeout(150);
  await page.locator('#colPop input[data-col="local:cap"]').check(); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const heads = await page.locator('#resPane thead th').evaluateAll(t => t.map(x => x.textContent.trim()));
  const ci = heads.findIndex(h => /^Mkt cap/.test(h)), ai = heads.findIndex(h => /^Avg value/.test(h));
  expect(ci > 0 && ci === ai + 1, `3: the Mkt cap column is not after Avg value (${JSON.stringify(heads)})`);
  const cells = () => page.locator(`#resPane tbody tr td:nth-child(${ci + 1})`).evaluateAll(t => t.map(x => x.textContent.trim()));
  const vals = await cells();
  expect(vals.length > 0 && vals.every(v => /^Rp [0-9.,]+[TBM]$/.test(v)), `3: the cells are ${JSON.stringify(vals.slice(0, 6))} (MC22 c: Rp 317.00T)`);
  const toNum = v => parseFloat(v.replace(/^Rp /, '').replace(/,/g, '')) * (v.endsWith('T') ? 1e12 : v.endsWith('B') ? 1e9 : 1e6);
  await page.locator('#resPane thead th', { hasText:'Mkt cap' }).locator('button, span').first().click(); await page.waitForTimeout(200);
  const s1 = (await cells()).map(toNum);
  const desc = s1.every((v, i) => !i || s1[i - 1] >= v), asc = s1.every((v, i) => !i || s1[i - 1] <= v);
  expect(desc || asc, `3: the Mkt cap sort does not order the cells (${JSON.stringify(s1.slice(0, 6))})`);
  await shot('m54-3-column');
  // the preview's Fundamentals: the picked stock's market cap, as its row shows it
  const first = await page.locator('#resPane tbody tr').first();
  const want = (await first.locator(`td:nth-child(${ci + 1})`).innerText()).trim();
  await first.locator('td.co').click(); await page.waitForTimeout(300);
  const facts = await page.locator('#preview .facts').last().innerText().catch(() => '');
  expect(new RegExp(`Market cap\\s*${want.replace('.', '\\.')}`).test(facts), `3: the preview's Market cap is not the row's ${want} (${facts.replace(/\s+/g, ' ')})`);

  // 4. the CSV
  const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('[data-hd="export"]'); await page.click('#menu button:has-text("Export results (CSV)")') })()]);
  const csv = await readFile(await dl.path(), 'utf8'), lines = csv.trim().split('\n'), head = lines.find(l => l.startsWith('Symbol')).split(',');
  const k = head.indexOf('Market cap (Rp B)');
  expect(k === head.indexOf('Avg value 20D (Rp B)') + 1, `4: the CSV header is ${head.slice(0, 10).join(',')}`);
  const body = lines.slice(lines.indexOf(lines.find(l => l.startsWith('Symbol'))) + 1);
  expect(body.length === small && body.every(l => Number(l.split(',')[k]) >= 1000 && Number(l.split(',')[k]) <= 10000), `4: the CSV's market caps are not inside 1-10T (${body.slice(0, 3).join(' | ')})`);

  // Clear in the quick filter's popover (a narrow screen opens the popover, not More filters)
  await page.setViewportSize({ width:900, height:900 }); await page.waitForTimeout(200);
  await page.click('#cardU [data-qf="cap"]'); await page.waitForSelector('#pop:not([hidden]) [data-uqclear="cap"]');
  await page.click('#pop [data-uqclear="cap"]'); await page.waitForTimeout(200);
  expect(await count() === all, '5: Clear did not give back the whole universe');
  expect(await page.locator('#uChips .ficon:has-text("Cap")').count() === 0, '5: the Cap icon stays after Clear');
  expect(!errors.length, `page errors: ${errors.join(' | ')}`);
} finally {
  await browser.close(); await srv.close();
}
if (failures.length) { console.log('FAIL\n' + failures.join('\n')); process.exit(1) }
console.log('ok: the Screener market cap filter, buckets, column, sort and CSV');
