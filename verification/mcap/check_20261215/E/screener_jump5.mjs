/* Agent E: timeline of the More filters scroll position after the first bucket press (cold page), and the same press on the Liquidity field. */
import { chromium } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
for (const group of ['cap', 'liq']) for (const [w, h] of [[1440, 950], [900, 900]]) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage();
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer'); await page.waitForTimeout(300);
  await page.locator(`.drawer .fnav [data-fk="${group}"]`).click(); await page.waitForTimeout(600);
  await page.evaluate(() => { const db = document.querySelector('.drawer-b'); window.__tl = []; const t0 = performance.now(); const tick = () => { window.__tl.push([Math.round(performance.now() - t0), Math.round(db.scrollTop), document.activeElement?.tagName + '.' + (document.activeElement?.className || '').slice(0, 20)]); if (performance.now() - t0 < 800) requestAnimationFrame(tick) }; window.__start = tick; });
  const before = await page.evaluate(() => Math.round(document.querySelector('.drawer-b').scrollTop));
  await page.evaluate(() => window.__start());
  if (group === 'cap') await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Big"]').click(); else { const f = page.locator('.drawer .dsec[data-k="liq"] input.inp').first(); await f.click(); await page.keyboard.type('1'); await page.keyboard.press('Tab') }
  await page.waitForTimeout(1000);
  const tl = await page.evaluate(() => window.__tl);
  const distinct = []; for (const r of tl) if (!distinct.length || distinct[distinct.length - 1][1] !== r[1] || distinct[distinct.length - 1][2] !== r[2]) distinct.push(r);
  console.log(group, w + 'x' + h, 'before', before, 'timeline [ms, scrollTop, active]:', JSON.stringify(distinct.slice(0, 8)));
  await ctx.close();
}
await b.close(); await srv.close();
