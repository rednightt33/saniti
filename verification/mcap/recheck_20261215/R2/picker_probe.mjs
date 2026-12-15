import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs');
process.chdir(base);
const srv = await serve(process.argv[2] || 'dist-smoke-r2'); const browser = await chromium.launch();
const out = { cols: [], miss: [] };
try {
 for (const [w,h] of [[1440,950],[900,900],[390,844]]) {
  const ctx = await browser.newContext({ viewport:{ width:w, height:h } }); const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  await page.waitForSelector('#resPane thead th'); await page.waitForTimeout(500);
  const open = async () => { if (!await page.locator('#colPop:not([hidden])').count()) { await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])') } };
  await open();
  const ids = await page.locator('#colPop input[data-col]').evaluateAll(a => a.map(x => ({ id:x.dataset.col, dis:x.disabled, label:(x.closest('label')||x.parentElement).textContent.replace(/\s+/g,' ').trim() })));
  const heads0 = async () => page.locator('#resPane thead th').evaluateAll(t => t.map(x => x.textContent.trim().replace(/\s+/g,' ').replace(/×$/,'').trim()));
  await page.keyboard.press('Escape'); const base0 = await heads0();
  for (const c of ids) {
    if (c.dis) continue;
    await open(); await page.locator('#colPop [data-colq]').fill('');
    await page.locator(`#colPop input[data-col="${c.id}"]`).check(); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const h1 = await heads0(); const added = h1.filter(x => !base0.includes(x) || h1.filter(y => y === x).length > base0.filter(y => y === x).length);
    // search by each header text it added (whole text, and each word)
    for (const hd of (added.length ? added : [])) {
      const terms = [hd, ...hd.split(/\s+/).filter(x => x.length > 1)];
      for (const t of terms) { await open(); await page.locator('#colPop [data-colq]').fill(t); await page.waitForTimeout(120);
        const found = await page.locator(`#colPop input[data-col="${c.id}"]`).count(); if (!found) out.miss.push({ vp:`${w}x${h}`, id:c.id, label:c.label, header:hd, term:t }) }
    }
    out.cols.push({ vp:`${w}x${h}`, id:c.id, label:c.label, added });
    await open(); await page.locator('#colPop [data-colq]').fill(''); await page.locator(`#colPop input[data-col="${c.id}"]`).uncheck(); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  // also every base header
  for (const hd of base0) { /* fixed columns are not in the picker */ }
  out.base = base0;
  await ctx.close();
 }
} finally { await browser.close(); await srv.close() }
writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
console.log('columns', out.cols.length, 'missing', out.miss.length); console.log(JSON.stringify(out.miss.slice(0, 20)));
console.log(JSON.stringify(out.cols.slice(0, 8)));
