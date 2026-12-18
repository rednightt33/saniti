import { createRequire } from 'node:module';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs'); process.chdir(base);
const srv = await serve(process.argv[2]); const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport:{ width:1440, height:950 } })).newPage();
await page.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
await page.waitForSelector('#resPane thead th'); await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])');
for (const q of ['mkt','Mkt cap','cap','market']) { await page.locator('#colPop [data-colq]').fill(q); await page.waitForTimeout(150); console.log(process.argv[2], JSON.stringify(q), 'finds local:cap =', await page.locator('#colPop input[data-col="local:cap"]').count()) }
await page.locator('#colPop [data-colq]').fill(''); await page.locator('#colPop input[data-col="local:cap"]').check(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
await page.locator('#resPane thead th', { hasText:'Mkt cap' }).locator('button, span').first().click(); await page.waitForTimeout(300);
console.log('ranked-by:', (await page.locator('#resMeta').innerText()).replace(/\s+/g,' ').slice(0,200));
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
await browser.close(); await srv.close();
