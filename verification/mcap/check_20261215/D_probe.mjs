/* Agent D: Chromium probes of the market-cap fields on the smoke build (cd apps/edge-bff/screener; node <this file>) */
import { createRequire } from 'node:module';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs');
process.chdir(base);
const srv = await serve('dist-smoke');
const browser = await chromium.launch();
const out = [];
const log = (...a) => { out.push(a.join(' ')); console.log(...a) };
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const go = async q => { await page.goto(`${srv.origin}/screener-app/${q || ''}`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/${q || ''}`); await page.waitForSelector('#app[data-boot="results"]') };
  const count = async () => Number((await page.locator('#uCount b').innerText()).replace(/[^0-9]/g, ''));
  await go('?mcap=1');
  const all = await count(); log('universe', all);
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]');
  const sec = page.locator('.drawer .dsec[data-k="cap"]');
  const st = async tag => log(tag, JSON.stringify({ min: await sec.locator('[data-u="capmin"]').inputValue(), max: await sec.locator('[data-u="capmax"]').inputValue(),
    minInvalid: await sec.locator('[data-u="capmin"]').evaluate(e => !e.validity.valid), maxInvalid: await sec.locator('[data-u="capmax"]').evaluate(e => !e.validity.valid),
    count: await count(), head: (await sec.locator('[data-capsum]').innerText()).trim(), on: await sec.locator('[data-capb][aria-pressed="true"]').allInnerTexts() }));
  // A: Big, then Min above Max, then raise Max
  await sec.locator('[data-capb="Big"]').click(); await page.waitForTimeout(200); await st('A0 Big');
  await sec.locator('[data-u="capmin"]').fill('300'); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('A1 min=300 (>max 200)');
  await sec.locator('[data-u="capmax"]').fill('400'); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('A2 max=400 afterwards');
  // B: only Max / only Min
  await sec.locator('[data-u="capmin"]').fill(''); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('B1 min cleared');
  await sec.locator('[data-u="capmax"]').fill(''); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('B2 both cleared');
  await sec.locator('[data-u="capmax"]').fill('1'); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('B3 max=1 only');
  await sec.locator('[data-capb="Micro"]').click(); await page.waitForTimeout(300); await st('B4 Micro clicked while it is set (clears)');
  await sec.locator('[data-capb="Mega"]').click(); await page.waitForTimeout(300); await st('B5 Mega');
  // C: min = max
  await sec.locator('[data-u="capmax"]').fill('200'); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('C1 min200 max200');
  // D: negative, text, huge
  await sec.locator('[data-u="capmin"]').fill('-5'); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('D1 min=-5');
  await sec.locator('[data-u="capmin"]').fill('1e3'); await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('D2 min=1e3 (1000T)');
  log('errors', JSON.stringify(errors));
} finally { await browser.close(); await srv.close() }
