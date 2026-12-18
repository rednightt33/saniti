/* Agent E: does the typing order of Min and Max matter? (a Min typed above the old Max, then the Max raised) Real keyboard typing. */
import { chromium, SHOTS } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
const out = [];
for (const [w, h, tag] of [[1440, 950, '1440'], [900, 900, '900'], [390, 844, '390']]) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('#cardU [data-qf="cap"]'); await page.waitForTimeout(300);
  const drawer = !!(await page.locator('.drawer').count());
  const root = drawer ? page.locator('.drawer .dsec[data-k="cap"]') : page.locator('#pop');
  const snap = async label => out.push({ tag, label, min: await root.locator('[data-u="capmin"]').inputValue(), max: await root.locator('[data-u="capmax"]').inputValue(),
    minValid: await root.locator('[data-u="capmin"]').evaluate(e => e.validity.valid), maxValid: await root.locator('[data-u="capmax"]').evaluate(e => e.validity.valid),
    qf: (await page.locator('#cardU .qf:has-text("Market Cap")').innerText()).replace(/\s+/g, ' '), count: await page.locator('#uCount b').innerText().catch(() => null),
    pressed: await root.locator('[data-capb][aria-pressed="true"]').allInnerTexts() });
  const type = async (sel, v) => { const f = root.locator(sel); await f.click(); await page.keyboard.press('Control+A'); await page.keyboard.type(v); await page.keyboard.press('Tab'); await page.waitForTimeout(450) };
  await root.locator('[data-capb="Small"]').click(); await page.waitForTimeout(300); await snap('start: Small (1-10)');
  await type('[data-u="capmin"]', '100'); await snap('typed Min=100 (old Max 10)');
  await page.screenshot({ path:`${SHOTS}/E-screener-order-1-min100-${tag}.png` });
  await type('[data-u="capmax"]', '300'); await snap('then typed Max=300');
  await page.screenshot({ path:`${SHOTS}/E-screener-order-2-max300-${tag}.png` });
  // the other order from a clean state
  await root.locator('[data-capb="Small"]').click(); await page.waitForTimeout(300); await snap('reset: Small (1-10)');
  await type('[data-u="capmax"]', '300'); await snap('typed Max=300 first');
  await type('[data-u="capmin"]', '100'); await snap('then Min=100');
  // lower Max below the old Min
  await type('[data-u="capmax"]', '0.5'); await snap('typed Max=0.5 (below Min 100)');
  await type('[data-u="capmin"]', '0.1'); await snap('then Min=0.1');
  await ctx.close();
}
await b.close(); await srv.close();
for (const e of out) console.log(JSON.stringify(e));
