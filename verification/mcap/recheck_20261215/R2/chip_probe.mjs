import { createRequire } from 'node:module';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs'); process.chdir(base);
const srv = await serve(process.argv[2]); const browser = await chromium.launch();
for (const [w,h] of [[1440,950],[390,844]]) {
const page = await (await browser.newContext({ viewport:{ width:w, height:h } })).newPage();
await page.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]'); const sec = page.locator('.drawer .dsec[data-k="cap"]');
for (const [mn, mx] of [['0.0005',''],['1.234','5.678'],['199.9999999',''],['9.996','']]) {
  await sec.locator('[data-u="capmax"]').fill(mx); await page.keyboard.press('Tab'); await page.waitForTimeout(250); await sec.locator('[data-u="capmin"]').fill(mn); await page.keyboard.press('Tab'); await page.waitForTimeout(350);
  const nav = await page.locator('.drawer .fnav [data-fk="cap"]').innerText(); const chips = await page.locator('#uChips').evaluate(e => e.innerHTML.match(/(title|aria-label)="[^"]*(Market cap|Cap)[^"]*"/g));
  console.log(w, mn, mx, '| nav:', nav.replace(/\s+/g,' '), '| chip attrs:', JSON.stringify(chips)); }
await page.close(); }
await browser.close(); await srv.close();
