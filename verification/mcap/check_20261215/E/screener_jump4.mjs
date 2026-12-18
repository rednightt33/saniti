/* Agent E: is the scroll shift after a click in More filters specific to the Market cap bucket? Same measurement on the Sector and Liquidity groups. */
import { chromium } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
for (const [w, h] of [[900, 900], [1440, 650]]) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage();
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  const st = () => page.evaluate(() => { const db = document.querySelector('.drawer-b'); return { scrollTop: Math.round(db.scrollTop), on: [...document.querySelectorAll('.drawer .fnav [data-fk]')].filter(e => e.classList.contains('on')).map(e => e.dataset.fk) } });
  const fresh = async () => { await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]'); await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer'); await page.waitForTimeout(300) };
  for (const [k, act] of [['sector', async () => { await page.locator('.drawer .dsec[data-k="sector"] input[type=checkbox]').first().check() }], ['liq', async () => { const f = page.locator('.drawer .dsec[data-k="liq"] input.inp').first(); await f.click(); await page.keyboard.press('Control+A'); await page.keyboard.type('2'); await page.keyboard.press('Tab') }], ['cap', async () => { await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Big"]').click() }], ['metric', async () => { await page.locator('.drawer .dsec[data-k="metric"] button').first().click() }]]) {
    await fresh(); await page.locator(`.drawer .fnav [data-fk="${k}"]`).click(); await page.waitForTimeout(500); const a = await st();
    await act(); await page.waitForTimeout(500); const c = await st();
    console.log(w + 'x' + h, k, 'before', JSON.stringify(a), 'after', JSON.stringify(c), 'delta', c.scrollTop - a.scrollTop);
  }
  await ctx.close();
}
await b.close(); await srv.close();
