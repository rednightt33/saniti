/* Agent E: does a bucket click / typing move the More filters scroll position or the group mark? (900x900, 1440x950 and a 1100x700 drawer, 390x844) */
import { chromium, SHOTS } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
for (const [w, h, tag] of [[1440, 950, '1440'], [1440, 650, '1440x650'], [1100, 800, '1100'], [900, 900, '900'], [900, 600, '900x600'], [390, 844, '390']]) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer'); await page.waitForTimeout(300);
  await page.locator('.drawer .fnav [data-fk="cap"]').click(); await page.waitForTimeout(500);
  const st = () => page.evaluate(() => {
    const sec = document.querySelector('.drawer .dsec[data-k="cap"]'), dr = document.querySelector('.drawer').getBoundingClientRect(), r = sec.getBoundingClientRect();
    let p = sec.parentElement; while (p && p.scrollHeight <= p.clientHeight + 1) p = p.parentElement;
    return { secTop: Math.round(r.top - dr.top), scrollTop: p ? Math.round(p.scrollTop) : null, scroller: p && (p.className || p.tagName), on: [...document.querySelectorAll('.drawer .fnav [data-fk]')].filter(e => e.classList.contains('on')).map(e => e.dataset.fk) };
  });
  const s0 = await st();
  await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Big"]').click(); await page.waitForTimeout(400);
  const s1 = await st();
  await page.locator('.drawer .dsec[data-k="cap"] [data-u="capmin"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('60'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  const s2 = await st();
  await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Mid"]').click(); await page.waitForTimeout(400);
  const s3 = await st();
  console.log(tag, JSON.stringify({ afterNav: s0, afterBucket: s1, afterTypeMin: s2, afterMid: s3 }));
  if (tag === '900') await page.screenshot({ path:`${SHOTS}/E-screener-nav-after-bucket-900.png` });
  await ctx.close();
}
await b.close(); await srv.close();
