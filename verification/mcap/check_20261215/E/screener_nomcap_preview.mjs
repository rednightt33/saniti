/* Agent E: the preview's Fundamentals on a publication without market caps, and the Market cap column's state in a saved/older screen */
import { chromium, SIZES, SHOTS, overflow } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
for (const [w, h, tag] of SIZES) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/`); await page.waitForSelector('#app[data-boot="results"]');
  await page.click('#pageActs .top-screen').catch(() => {}); await page.waitForTimeout(600);
  const first = page.locator('#resPane tbody tr').first(); await first.locator('td.co').click().catch(() => first.click()); await page.waitForTimeout(400);
  const facts = await page.locator('#preview').innerText().then(t => t.replace(/\s+/g, ' ')).catch(() => null);
  const hasFund = await page.locator('#preview', { hasText: 'FUNDAMENTALS' }).count() + await page.locator('#preview', { hasText: 'Fundamentals' }).count();
  console.log(tag, JSON.stringify({ hasFund, mc: /Market cap/.test(facts || ''), facts: (facts || '').slice(0, 400), doc: await overflow(page) }));
  await page.screenshot({ path:`${SHOTS}/E-screener-nomcap-preview-${tag}.png` });
  await ctx.close();
}
await b.close(); await srv.close();
