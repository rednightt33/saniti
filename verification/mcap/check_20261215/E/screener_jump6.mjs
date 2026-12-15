/* Agent E: the More filters scroll position after the first bucket press, new browser context each time versus a reloaded page. */
import { chromium } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
const run = async (page, label, w, h) => {
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' })).catch(() => {});
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer'); await page.waitForTimeout(300);
  await page.locator('.drawer .fnav [data-fk="cap"]').click(); await page.waitForTimeout(600);
  const q = () => page.evaluate(() => { const db = document.querySelector('.drawer-b'), s = document.querySelector('.drawer .dsec[data-k="cap"]'); return { scrollTop: Math.round(db.scrollTop), scrollH: db.scrollHeight, bucketTopInDrawer: Math.round(s.querySelector('[data-capb="Big"]').getBoundingClientRect().top - document.querySelector('.drawer').getBoundingClientRect().top) } });
  const a = await q(); await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Big"]').click(); await page.waitForTimeout(700); const c = await q();
  console.log(label, w + 'x' + h, 'before', JSON.stringify(a), 'after', JSON.stringify(c));
};
for (const [w, h] of [[1440, 950], [900, 900]]) {
  for (let i = 0; i < 2; i++) { const ctx = await b.newContext({ viewport:{ width:w, height:h } }); await run(await ctx.newPage(), 'new-context', w, h); await ctx.close() }
  const ctx = await b.newContext({ viewport:{ width:w, height:h } }); const p = await ctx.newPage(); for (let i = 0; i < 2; i++) await run(p, 'same-page#' + i, w, h); await ctx.close();
}
await b.close(); await srv.close();
