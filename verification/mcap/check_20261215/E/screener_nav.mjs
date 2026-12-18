/* Agent E: the More filters group list at 900x900 (and 1440x700, 390): after a click on a group in the list, which entry is marked and is its section in view? */
import { chromium, SHOTS } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
for (const [w, h, tag] of [[1440, 950, '1440'], [1440, 700, '1440x700'], [900, 900, '900'], [1100, 800, '1100']]) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer'); await page.waitForTimeout(300);
  const keys = await page.locator('.drawer .fnav [data-fk]').evaluateAll(e => e.map(x => x.dataset.fk));
  for (const k of keys) {
    await page.locator(`.drawer .fnav [data-fk="${k}"]`).click(); await page.waitForTimeout(500);
    const info = await page.evaluate(k => {
      const on = [...document.querySelectorAll('.drawer .fnav [data-fk]')].filter(e => e.classList.contains('on') || e.getAttribute('aria-current') || e.getAttribute('aria-selected') === 'true').map(e => e.dataset.fk);
      const sec = document.querySelector(`.drawer .dsec[data-k="${k}"]`); const sc = sec && sec.closest('.dbody, .dmain, [class*=body]');
      const r = sec ? sec.getBoundingClientRect() : null, dr = document.querySelector('.drawer').getBoundingClientRect();
      return { on, secTop: r && Math.round(r.top - dr.top), secBottom: r && Math.round(r.bottom - dr.top), drawerH: Math.round(dr.height) };
    }, k);
    console.log(tag, k, JSON.stringify(info));
    if (k === 'cap') await page.screenshot({ path:`${SHOTS}/E-screener-nav-click-cap-${tag}.png` });
  }
  await ctx.close();
}
await b.close(); await srv.close();
