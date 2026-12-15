import { createRequire } from 'node:module';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs');
process.chdir(base);
const srv = await serve(process.argv[2]); const browser = await chromium.launch();
for (const [w,h] of [[1440,950],[390,844]]) for (const via of ['click','tab']) {
  const ctx = await browser.newContext({ viewport:{ width:w, height:h } }); const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]'); const sec = page.locator('.drawer .dsec[data-k="cap"]');
  await sec.locator('[data-capb="Small"]').click(); await page.waitForTimeout(300);
  const act = () => page.evaluate(() => document.activeElement?.dataset?.u || document.activeElement?.tagName);
  await sec.locator('[data-u="capmin"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('300', { delay:60 });
  if (via === 'click') await sec.locator('[data-u="capmax"]').click(); else await page.keyboard.press('Tab');
  await page.waitForTimeout(500); const a1 = await act();
  await page.keyboard.press('Control+A'); await page.keyboard.type('400', { delay:60 }); await page.waitForTimeout(600);
  const st = { min: await sec.locator('[data-u="capmin"]').inputValue(), max: await sec.locator('[data-u="capmax"]').inputValue(), head: (await sec.locator('[data-capsum]').innerText()).trim(), focusAfterLeaving: a1 };
  console.log(process.argv[2], w, via, JSON.stringify(st));
  await ctx.close();
}
await browser.close(); await srv.close();
