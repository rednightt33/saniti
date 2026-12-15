/* Agent E: the Screener's EXEC-MCAP surfaces at 1440x950, 900x900, 390x844, without and with ?mcap=1.
   Run from anywhere: node screener_check.mjs   (needs apps/edge-bff/screener/dist-smoke-e built with --mode smoke) */
import { chromium, SIZES, SHOTS, overflow, clipped, overlaps } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync(SHOTS, { recursive: true });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
const report = {};
const log = (k, v) => { (report[k] ||= []).push(v) };
for (const [w, h, tag] of SIZES) {
  for (const mc of [0, 1]) {
    if (ONLY && !ONLY.test(`${tag}-${mc}`)) continue;
    const ctx = await b.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor:1, acceptDownloads:true });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type()==='error') errs.push(m.text()) });
    await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
    const q = mc ? '?mcap=1' : '';
    const go = async () => { await page.goto(`${srv.origin}/screener-app/${q}`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/${q}`); await page.waitForSelector('#app[data-boot="results"]') };
    const name = s => `E-screener-${mc ? 'mcap' : 'nomcap'}-${s}-${tag}`;
    const shot = async s => { await page.screenshot({ path:`${SHOTS}/${name(s)}.png` }) };
    const meas = async (state, root = 'body') => { const o = await overflow(page), c = await clipped(page, root), ov = await overlaps(page, root); log(`${tag}/${mc}`, { state, ...o, clipped: c.slice(0, 8), overlaps: ov.slice(0, 6) }) };
    const key = k => page.keyboard.press(k);
    await go(); await page.waitForTimeout(300);
    await shot('01-load'); await meas('load');
    // quick filter
    const qf = page.locator('#cardU .qf:has-text("Market Cap")');
    log(`${tag}/${mc}`, { state:'qf', count: await qf.count(), disabled: await qf.isDisabled().catch(()=>null), title: await qf.getAttribute('title').catch(()=>null), box: await qf.boundingBox().catch(()=>null), text: (await qf.innerText().catch(()=>'')).replace(/\s+/g,' ') });
    if (mc) {
      await page.click('#cardU [data-qf="cap"]'); await page.waitForTimeout(400);
      const popOpen = await page.locator('#pop:not([hidden])').count(), drawerOpen = await page.locator('.drawer').count();
      log(`${tag}/${mc}`, { state:'qf-click-opens', pop: popOpen, drawer: drawerOpen, wide: await page.evaluate(() => innerWidth) });
      await shot('02-qf-click'); await meas('qf-click', popOpen ? '#pop' : '.drawer');
      if (popOpen) { const pb = await page.locator('#pop').boundingBox(); log(`${tag}/${mc}`, { state:'qf-popover-box', pb, vw:w, vh:h, popText: (await page.locator('#pop').innerText()).replace(/\s+/g,' ').slice(0,300) }) }
      if (drawerOpen) { log(`${tag}/${mc}`, { state:'qf-drawer-nav', active: await page.locator('.drawer .fnav .on, .drawer .fnav [aria-current]').allInnerTexts().catch(()=>null) }) }
      await key('Escape');
    }
    // More filters drawer
    if (!(await page.locator('.drawer').count())) await page.click('[data-act="drawer"]');
    await page.waitForSelector('.drawer'); await page.waitForTimeout(250);
    await shot('03-more-filters'); await meas('drawer', '.drawer');
    const sec = page.locator('.drawer .dsec[data-k="cap"]');
    log(`${tag}/${mc}`, { state:'drawer-cap-group', has: await sec.count() });
    if (mc && await sec.count()) {
      // at a narrow size the group may need its nav entry
      await page.locator('.drawer .fnav [data-fk="cap"]').click().catch(()=>{}); await page.waitForTimeout(250);
      await sec.scrollIntoViewIfNeeded(); await shot('04-cap-group'); await meas('cap-group', '.drawer');
      await sec.locator('[data-capb="Big"]').click(); await page.waitForTimeout(250);
      await shot('05-cap-big'); await meas('cap-big', '.drawer');
      await sec.locator('[data-u="capmin"]').fill('1'); await sec.locator('[data-u="capmax"]').fill('10'); await key('Tab'); await page.waitForTimeout(500);
      await shot('06-cap-1-10'); await meas('cap-1-10', '.drawer');
      await sec.locator('[data-u="capmin"]').fill('50'); await key('Tab'); await page.waitForTimeout(500);
      await shot('07-cap-min-above-max'); await meas('cap-min>max', '.drawer');
      log(`${tag}/${mc}`, { state:'min>max', invalid: await sec.locator('[data-u="capmin"]').evaluate(e => !e.validity.valid), msg: await sec.locator('[data-u="capmin"]').evaluate(e => e.validationMessage) });
      await sec.locator('[data-u="capmin"]').fill('1'); await key('Tab'); await page.waitForTimeout(300);
    }
    await key('Escape'); await page.waitForTimeout(300);
    if (mc) { await shot('08-chip'); await meas('chip');
      log(`${tag}/${mc}`, { state:'chip', icons: await page.locator('#uChips').innerText().then(t=>t.replace(/\s+/g,' ')), cap: await page.locator('#uChips .ficon:has-text("Cap")').count() }); }
    // Not available yet
    const nay = page.locator('text=Not available yet').first();
    if (await nay.count()) { await nay.click().catch(()=>{}); await page.waitForTimeout(300); await shot('09-not-available'); await meas('not-available');
      const txt = await page.evaluate(() => { const p = document.querySelector('#pop:not([hidden])') || document.querySelector('.nay,.na-list,[role=dialog]'); return p ? p.innerText.replace(/\s+/g,' ').slice(0,600) : null });
      log(`${tag}/${mc}`, { state:'not-available-text', txt }); await key('Escape'); await page.waitForTimeout(200); }
    // run
    await page.click('#pageActs .top-screen').catch(()=>{}); await page.waitForTimeout(700);
    // Add column picker
    await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])'); await page.waitForTimeout(200);
    const capIn = page.locator('#colPop input[data-col="local:cap"]');
    log(`${tag}/${mc}`, { state:'colpicker', cap: await capIn.count(), disabled: await capIn.isDisabled().catch(()=>null), label: (await page.locator('#colPop label:has(input[data-col="local:cap"])').innerText().catch(()=>'')).replace(/\s+/g,' '), title: await page.locator('#colPop label:has(input[data-col="local:cap"])').getAttribute('title').catch(()=>null) });
    await capIn.scrollIntoViewIfNeeded().catch(()=>{});
    await shot('10-add-column'); await meas('add-column', '#colPop');
    if (mc) {
      await capIn.check(); await key('Escape'); await page.waitForTimeout(300);
      await shot('11-mkt-cap-column'); await meas('mkt-cap-column', '#resPane');
      const heads = await page.locator('#resPane thead th').evaluateAll(t => t.map(x => x.textContent.trim()));
      log(`${tag}/${mc}`, { state:'heads', heads });
      const th = page.locator('#resPane thead th', { hasText:'Mkt cap' });
      await th.locator('button, span').first().click(); await page.waitForTimeout(250);
      await shot('12-sorted-1'); 
      const cells = async () => { const ci = (await page.locator('#resPane thead th').evaluateAll(t => t.map(x => x.textContent.trim()))).findIndex(h => /^Mkt cap/.test(h)); return page.locator(`#resPane tbody tr td:nth-child(${ci+1})`).evaluateAll(t => t.map(x => x.textContent.trim())); };
      log(`${tag}/${mc}`, { state:'sort1', cells: (await cells()).slice(0,8), aria: await th.getAttribute('aria-sort') });
      await th.locator('button, span').first().click(); await page.waitForTimeout(250);
      await shot('13-sorted-2');
      log(`${tag}/${mc}`, { state:'sort2', cells: (await cells()).slice(0,8), aria: await th.getAttribute('aria-sort') });
      // preview
      const first = page.locator('#resPane tbody tr').first(); await first.locator('td.co').click().catch(()=>first.click()); await page.waitForTimeout(400);
      await shot('14-preview'); await meas('preview', '#preview');
      log(`${tag}/${mc}`, { state:'preview-facts', facts: await page.locator('#preview .facts').last().innerText().then(t=>t.replace(/\s+/g,' ')).catch(()=>null) });
    }
    log(`${tag}/${mc}`, { state:'errors', errs });
    await ctx.close();
  }
}
await b.close(); await srv.close();
writeFileSync(`${process.env.OUT || '/tmp/claude-0/s/724314823624/scratchpad'}/screener_report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
