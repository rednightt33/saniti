/* EXEC-MULTI-TIMEFRAME F4 (the user's go 2026-12-07, "A - jalankan"; UD172 B; UD179, UD180 A; the decision of 2026-12-09
   on the wake-up pause): the Screener page's timeframe controls in Chromium, on the smoke build (the fixture
   ScreenerApi; tests/smoke/main.ts ?timeframes, ?maxtf, ?fail).
   1. no intraday timeframe in the catalog (every plan today, the live site): the static "Daily" label, no choice on a
      card, as before;
   2. timeframes served (the admin on the beta, a lab one named so): the base choice lists them shortest first and Daily
      last; a card offers the base and above; a Flow card reads Daily, fixed; a new base moves the cards' choices;
   3. the plan's cap (?maxtf=2, Daily counting as one): with a card on 1h over a 15m base, another card's Daily is
      disabled with the reason; no sideways scroll at 390 px with the controls;
   4. a run answered 503 SCREENER_NOT_READY: the results say the Screener is being prepared (a status, no alert, no
      Retry), seen above the rows (not drawn under the table), and the screen runs by itself after Retry-After;
   5. a refused run while the universe's rows stay: its error note is seen above the rows (the same box, results.ts
      resNote; on a wide screen every child of #resPane shares one grid cell).
   The fixture has no intraday bars, so a screen on one is refused METRIC_UNAVAILABLE as a publication without the file
   is; only the controls are checked here (the worker's answers: screener-worker tests/frames.test.ts).
   Run (from apps/edge-bff/screener): npx vite build --mode smoke && node tests/smoke/f4_timeframes.mjs [shots-dir] */
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const SHOTS = process.argv[2] || '';
if (SHOTS) await mkdir(SHOTS, { recursive:true });
const srv = await serve('dist-smoke');
const browser = await chromium.launch();
const failures = [];
const expect = (ok, what) => { if (!ok) failures.push(what) };
const TF = '?timeframes=1h,5m:lab,15m:lab';
try {
  const ctx = await browser.newContext({ viewport:{ width:1440, height:950 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  const go = async q => { await page.goto(`${srv.origin}/screener-app/${q || ''}`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/${q || ''}`) };
  const ready = () => page.waitForSelector('#app[data-boot="results"]', { timeout:15000 });
  const options = sel => page.$$eval(`${sel} option`, os => os.map(o => ({ v:o.value, t:o.textContent, sel:o.selected, dis:o.disabled })));
  // the element is seen: the box drawn at its middle is itself or inside it (not another box drawn over it)
  const seen = sel => page.evaluate(q => { const el = document.querySelector(q); if (!el) return false; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const at = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(r.height / 2, 12)); return !!at && el.contains(at) }, sel);
  const shot = async name => { if (SHOTS) await page.screenshot({ path:`${SHOTS}/${name}.png`, fullPage:false }) };
  const addFrom = async query => {
    await page.click('#pageActs [data-hd="add"]');
    await page.fill('#acq', query); await page.waitForTimeout(150);
    await page.click('#acl .qrow:not(.na) .qact:not(.on)');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  };

  // 1. no timeframe in the catalog: the static label, nothing on the cards
  await go(); await ready();
  expect(await page.locator('#cardU .qf.qf-static').count() === 1, '1: the static Daily label is missing without a served timeframe');
  expect(await page.locator('[data-tfbase]').count() === 0, '1: a base choice is drawn without a served timeframe');
  await page.click('[data-open="p:golden"]'); await page.waitForTimeout(200);
  expect(await page.locator('#cardC .ctf').count() === 0, '1: a card shows a timeframe without a served timeframe');

  // 2. timeframes served: the base choice and the cards' choices
  await go(TF); await ready();
  const base = await options('[data-tfbase]');
  expect(JSON.stringify(base.map(o => o.t)) === JSON.stringify(['5m (lab)', '15m (lab)', '1h', 'Daily']), `2: the base choices are ${JSON.stringify(base.map(o => o.t))}`);
  expect(base.find(o => o.sel)?.v === 'daily', '2: the base does not start on Daily');
  await page.click('[data-open="p:golden"]'); await page.waitForTimeout(200);
  const cards = await page.locator('#cardC [data-ctf]').count();
  expect(cards > 0, '2: no card offers a timeframe');
  await page.selectOption('[data-tfbase]', '15m'); await page.waitForTimeout(200);
  const first = await page.locator('#cardC [data-ctf]').first().getAttribute('data-ctf');
  const c1 = await options(`#cardC [data-ctf="${first}"]`);
  expect(JSON.stringify(c1.map(o => o.v)) === JSON.stringify(['15m', '1h', 'daily']), `2: a card on a 15m base offers ${JSON.stringify(c1.map(o => o.v))}`);
  await shot('f4-1-base-15m');

  // 3. the plan's cap: two timeframes, Daily counting as one
  await go(`${TF}&maxtf=2`); await ready();
  await page.click('[data-open="p:golden"]'); await page.waitForTimeout(200);
  await addFrom('RSI');                                          // a second card on the base
  await page.selectOption('[data-tfbase]', '15m'); await page.waitForTimeout(200);
  const ids = await page.$$eval('#cardC [data-ctf]', els => els.map(e => e.getAttribute('data-ctf')));
  if (ids.length < 2) failures.push(`3: the golden preset gave ${ids.length} card(s) with a timeframe choice; two are needed`);
  else {
    await page.selectOption(`#cardC [data-ctf="${ids[0]}"]`, '1h'); await page.waitForTimeout(200);
    const c2 = await options(`#cardC [data-ctf="${ids[1]}"]`);
    const daily = c2.find(o => o.v === 'daily');
    expect(daily?.dis === true && /over your plan's 2 timeframes/.test(daily?.t || ''), `3: Daily on the second card is ${JSON.stringify(daily)}`);
    expect(c2.find(o => o.v === '1h')?.dis === false, '3: 1h (already on the screen) is disabled on the second card');
  }
  await shot('f4-2-cap');
  await page.setViewportSize({ width:390, height:844 }); await page.waitForTimeout(300);
  const side = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(side <= 1, `3: the page scrolls sideways by ${side}px at 390 px`);
  await shot('f4-3-phone');
  await page.setViewportSize({ width:1440, height:950 });

  // 4. 503 SCREENER_NOT_READY on the run: "being prepared", then the screen runs by itself
  await go('?fail=run:SCREENER_NOT_READY:503:1:3'); await ready();
  await page.click('[data-open="p:golden"]'); await page.waitForTimeout(100);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.click('#pageActs .top-screen');
  await page.waitForSelector('#resPane .empty.prep, #resPane .note[role="status"]', { timeout:5000 }).catch(() => failures.push('4: no "being prepared" state after 503 SCREENER_NOT_READY'));
  const prep = await page.locator('#resPane').innerText();
  expect(/being prepared/.test(prep), `4: the results say ${JSON.stringify(prep.slice(0, 160))}`);
  expect(await page.locator('#resPane [role="alert"]').count() === 0, '4: the preparing state is shown as an alert');
  expect(!/could not run/.test(prep), '4: the preparing state says the screen could not run');
  // the note is seen: no other box (the table) is drawn over its middle (every child of #resPane shares one grid cell on a
  // wide screen; the note and the table share a box, results.ts resNote)
  expect(await seen('#resPane .note[role="status"], #resPane .empty.prep'), '4: the "being prepared" note is covered by another box');
  await shot('f4-4-preparing');
  // the table may show the universe's rows meanwhile (a status above them); the screen's own answer ends the state
  await page.waitForFunction(() => !/being prepared/.test(document.getElementById('resPane')?.innerText || '') && !!document.querySelector('#resPane table.res tbody tr'), null, { timeout:9000 })
    .catch(() => failures.push('4: the screen did not run by itself after Retry-After ("being prepared" stays)'));

  // 5. the same box for a run that failed while the universe's rows stay: its note is seen above the rows
  await go('?fail=run:BAD_DEFINITION:400:1'); await ready();
  await page.click('[data-open="p:golden"]'); await page.waitForTimeout(100);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.click('#pageActs .top-screen');
  await page.waitForSelector('#resPane .note.down[role="alert"]', { timeout:5000 }).catch(() => failures.push('5: no error note above the rows after a refused run'));
  expect(await page.locator('#resPane table.res tbody tr').count() > 0, '5: the rows are gone after a refused run');
  expect(await seen('#resPane .note.down[role="alert"]'), '5: the error note above the rows is covered by another box');
  await shot('f4-5-error-note');
  expect(!errors.length, `page errors: ${errors.join(' | ')}`);
} finally {
  await browser.close(); await srv.close();
}
if (failures.length) { console.log('FAIL\n' + failures.join('\n')); process.exit(1) }
console.log('ok: the Screener timeframe controls, the plan cap and the preparing state');
