import { createRequire } from 'node:module';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs'); process.chdir(base);
const srv = await serve(process.argv[2]); const browser = await chromium.launch();
for (const [w,h] of [[1440,950],[390,844]]) {
  const page = await (await browser.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor:1 })).newPage();
  await page.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]'); const sec = page.locator('.drawer .dsec[data-k="cap"]');
  await sec.locator('[data-capb="Small"]').click(); await page.waitForTimeout(300);
  await sec.locator('[data-u="capmin"]').fill('300'); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  await sec.locator('[data-u="capmax"]').fill('400'); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
  await sec.scrollIntoViewIfNeeded(); await page.screenshot({ path:`${process.argv[3]}/after_min300_max400_${w}.png` });
  await page.close();
}
await browser.close(); await srv.close();
