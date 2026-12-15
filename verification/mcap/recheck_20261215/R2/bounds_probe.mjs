import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs');
process.chdir(base);
const srv = await serve(process.argv[2] || 'dist-smoke-r2'); const browser = await chromium.launch();
const res = [];
try {
  const ctx = await browser.newContext({ viewport:{ width:1440, height:950 }, acceptDownloads:true }); const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]');
  const csv = async () => { const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('[data-hd="export"]'); await page.click('#menu button:has-text("Export results (CSV)")') })()]);
    const t = await readFile(await dl.path(), 'utf8'), L = t.trim().split('\n'), hi = L.findIndex(l => l.startsWith('Symbol')), head = L[hi].split(','), k = head.indexOf('Market cap (Rp B)'); return L.slice(hi + 1).map(l => Number(l.split(',')[k])) };
  // add column
  await page.waitForSelector('#resPane thead th');
  await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])'); await page.locator('#colPop input[data-col="local:cap"]').check(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const all = await csv(); res.push({ all: all.length, min: Math.min(...all.filter(x => x)), sorted: all.filter(x => x).sort((a, b) => a - b).slice(0, 5) });
  await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]'); const sec = page.locator('.drawer .dsec[data-k="cap"]');
  const set = async (min, max) => { for (const [k, v] of [['max', max], ['min', min]]) { const f = sec.locator(`[data-u="cap${k}"]`); await f.fill(v); await page.keyboard.press('Tab'); await page.waitForTimeout(350) } };
  const sorted = all.filter(x => x != null && x > 0).sort((a, b) => a - b);
  const cases = [['0.0005',''],['','0.0005'],['0.0049','0.0051'],['0.005',''],['','0.009'],['0.01',''],['0.0999','0.1'],['0.05','0.06'],['1.234','5.678'],['0.0001','0.0002'],['199.9999999',''],['','999.9999'], ['1e-7','']];
  for (const [mn, mx] of cases) {
    await set(mn, mx); await page.waitForTimeout(300);
    const head = (await sec.locator('[data-capsum]').innerText()).trim(), chip = (await page.locator('#uChips').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    const qf = (await page.locator('#cardU [data-qf="cap"]').innerText()).replace(/\s+/g, ' ').trim();
    const cnt = Number((await page.locator('#uCount b').innerText()).replace(/[^0-9]/g, ''));
    // expected from the rows' caps (Rp B, 2 decimals in the CSV: not exact at the bound; we use bounds away from a cap)
    const lo = mn === '' ? -Infinity : Number(mn) * 1000, hi = mx === '' ? Infinity : Number(mx) * 1000;
    const expect = all.filter(x => x != null && x >= lo && x <= hi).length;
    const fields = [await sec.locator('[data-u="capmin"]').inputValue(), await sec.locator('[data-u="capmax"]').inputValue()];
    res.push({ case:[mn, mx], head, qf, chip, cnt, expectApprox: expect, fields });
  }
  // after the last case: run, then check column/CSV
  await page.keyboard.press('Escape');
  await set0();
  async function set0() {}
} catch (e) { res.push({ error: String(e) }) } finally { await browser.close(); await srv.close() }
writeFileSync(process.argv[3], JSON.stringify(res, null, 1)); for (const r of res) console.log(JSON.stringify(r));
