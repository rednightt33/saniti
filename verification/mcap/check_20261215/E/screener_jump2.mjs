/* Agent E: which section of More filters changes height when a bucket is pressed (the 27 px jump found by screener_scrolljump.mjs)? */
import { chromium, SHOTS } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{ width:1440, height:950 } });
const page = await ctx.newPage();
await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer'); await page.waitForTimeout(300);
const heights = label => page.evaluate(label => { const o = { label }; const db = document.querySelector('.drawer-b'); o.scrollH = db.scrollHeight; o.clientH = db.clientHeight; o.scrollTop = Math.round(db.scrollTop);
  for (const s of document.querySelectorAll('.drawer .dsec')) o[s.dataset.k] = Math.round(s.getBoundingClientRect().height); const pad = [...db.children].map(c => c.className + ':' + Math.round(c.getBoundingClientRect().height)); o.children = pad.slice(0, 14); return o }, label);
await page.locator('.drawer .fnav [data-fk="cap"]').click(); await page.waitForTimeout(500);
console.log(JSON.stringify(await heights('start (nav to cap)')));
await page.locator('.drawer .dsec[data-k="cap"] [data-capb="Big"]').click(); await page.waitForTimeout(400);
console.log(JSON.stringify(await heights('Big pressed')));
await page.locator('.drawer .dsec[data-k="cap"] [data-u="capmin"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('60'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
console.log(JSON.stringify(await heights('Min 60 typed')));
await b.close(); await srv.close();
