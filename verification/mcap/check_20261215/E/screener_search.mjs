/* Agent E: the Add column picker's search finds Market cap by "cap", "market", "mkt", "size"? (mcap=1) and the picker is not clipped at 390 when filtered */
import { chromium, SHOTS } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{ width:1440, height:950 } });
const page = await ctx.newPage(); page.setDefaultTimeout(8000);
await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])');
for (const q of ['cap', 'market', 'mkt', 'size', 'capitalisation', 'free float']) {
  await page.fill('#colPop input[type=search], #colPop input:not([type=checkbox])', q); await page.waitForTimeout(250);
  console.log(JSON.stringify({ q, rows: await page.locator('#colPop label').allInnerTexts().then(a => a.map(t => t.replace(/\s+/g, ' ')).slice(0, 6)) }));
}
await b.close(); await srv.close();
