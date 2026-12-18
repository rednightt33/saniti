/* Agent E: variants of the Screener's market cap filter (every bucket, Min only, Max only, decimals), the Cap icon, the column with
   empty caps and its sort, the 390 sideways scroll of the table pane. Output JSON to stdout. */
import { chromium, SIZES, SHOTS, overflow, clipped } from './lib.mjs';
import { serve } from '/home/user/saniti/apps/edge-bff/screener/tests/smoke/serve.mjs';
const srv = await serve('dist-smoke-e');
const b = await chromium.launch();
const out = [];
for (const [w, h, tag] of SIZES) {
  const ctx = await b.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor:1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type()==='error') errs.push(m.text()) });
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  const go = async () => { await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]') };
  await go();
  const wide = await page.evaluate(() => innerWidth) >= 1000;
  const openCap = async () => {
    await page.click('#cardU [data-qf="cap"]'); await page.waitForTimeout(250);
    if (await page.locator('.drawer').count()) return { kind:'drawer', root: page.locator('.drawer .dsec[data-k="cap"]') };
    await page.waitForSelector('#pop:not([hidden])'); return { kind:'pop', root: page.locator('#pop') };
  };
  const qfText = () => page.locator('#cardU .qf:has-text("Market Cap")').innerText().then(t => t.replace(/\s+/g, ' '));
  const qfBox = () => page.locator('#cardU .qf:has-text("Market Cap")').evaluate(e => { const b = e.querySelector('b'), r = e.getBoundingClientRect(), br = b.getBoundingClientRect(); return { w:+r.width.toFixed(1), bClipped: b.scrollWidth > b.clientWidth + 1, bRight: +br.right.toFixed(1), btnRight: +r.right.toFixed(1), whiteSpace: getComputedStyle(b).whiteSpace } });
  const closeAll = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(200); if (await page.locator('.drawer').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(200) } };
  for (const bk of ['Mega', 'Big', 'Mid', 'Small', 'Micro']) {
    const { kind, root } = await openCap(); await root.locator(`[data-capb="${bk}"]`).click(); await page.waitForTimeout(250);
    const pressed = await root.locator('[data-capb][aria-pressed="true"]').allInnerTexts();
    const cnt = await page.locator('#uCount b').innerText().catch(() => null);
    const mm = await root.locator('[data-u="capmin"]').inputValue() + '|' + await root.locator('[data-u="capmax"]').inputValue();
    if (kind === 'pop') await page.screenshot({ path:`${SHOTS}/E-screener-bucket-${bk}-${tag}.png` });
    await closeAll();
    out.push({ tag, step:'bucket', bk, kind, pressed, minmax: mm, qf: await qfText(), qfBox: await qfBox(), count: cnt, chips: await page.locator('#uChips').innerText().then(t => t.replace(/\s+/g, ' ')) });
  }
  // Min only, Max only, decimals
  for (const [mn, mx] of [['5', ''], ['', '5'], ['0.5', '2.5'], ['100', '300'], ['1000', '']]) {
    const { kind, root } = await openCap();
    await root.locator('[data-u="capmin"]').fill(mn); await root.locator('[data-u="capmax"]').fill(mx); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
    const pressed = await root.locator('[data-capb][aria-pressed="true"]').allInnerTexts();
    const head = kind === 'drawer' ? await page.locator('.drawer .dsec[data-k="cap"] h3, .drawer .dsec[data-k="cap"] .dh').first().innerText().catch(() => null) : await page.locator('#pop').innerText().then(t => t.split('\n')[0]);
    const cnt = await page.locator('#uCount b').innerText().catch(() => null);
    const nav = kind === 'drawer' ? await page.locator('.drawer .fnav [data-fk="cap"]').innerText().then(t => t.replace(/\s+/g, ' ')) : null;
    await page.screenshot({ path:`${SHOTS}/E-screener-range-${mn || 'x'}-${mx || 'x'}-${tag}.png` });
    await closeAll();
    out.push({ tag, step:'range', mn, mx, kind, pressed, head, nav, qf: await qfText(), qfBox: await qfBox(), count: cnt });
  }
  // Cap icon attributes
  out.push({ tag, step:'icon', html: await page.locator('#uChips .ficon:has-text("Cap")').evaluate(e => e.outerHTML.slice(0, 300)).catch(() => null), title: await page.locator('#uChips .ficon:has-text("Cap")').getAttribute('title').catch(() => null) });
  // clear via popover/drawer
  { const { kind } = await openCap(); if (kind === 'pop') { await page.click('#pop [data-uqclear="cap"]'); await page.waitForTimeout(250) } else { /* the drawer's group has no Clear: Reset universe */ await closeAll() } }
  // column without a cap filter: nulls
  await go();
  await page.click('#pageActs .top-screen').catch(() => {}); await page.waitForTimeout(700);
  await page.click('#resTools [data-act="cols"]'); await page.waitForSelector('#colPop:not([hidden])');
  await page.locator('#colPop input[data-col="local:cap"]').check(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const heads = await page.locator('#resPane thead th').evaluateAll(t => t.map(x => x.textContent.trim()));
  const ci = heads.findIndex(x => /^Mkt cap/.test(x));
  const cells = () => page.locator(`#resPane tbody tr td:nth-child(${ci + 1})`).evaluateAll(t => t.map(x => x.textContent.trim()));
  const th = page.locator('#resPane thead th', { hasText:'Mkt cap' });
  const rowsInfo = await page.locator('#resMeta').innerText().catch(() => null);
  out.push({ tag, step:'col-default', heads, rowsInfo, cells: (await cells()).slice(0, 25) });
  for (let i = 0; i < 2; i++) { await th.locator('button, span').first().click(); await page.waitForTimeout(250); const c = await cells(); out.push({ tag, step:`col-sort-${i + 1}`, aria: await th.getAttribute('aria-sort'), first: c.slice(0, 5), last: c.slice(-5), dash: c.filter(x => x === '—' || x === '').length }) }
  await page.screenshot({ path:`${SHOTS}/E-screener-mcap-column-all-rows-${tag}.png` });
  // 390: scroll the table pane sideways and show the column
  const pane = await page.evaluate(() => { const t = document.querySelector('#resPane table'); let p = t.parentElement; while (p && p.scrollWidth <= p.clientWidth + 1 && p !== document.body) p = p.parentElement; return p ? { cls: p.className || p.id, sw: p.scrollWidth, cw: p.clientWidth } : null });
  out.push({ tag, step:'table-pane', pane, doc: await overflow(page) });
  if (pane && pane.sw > pane.cw + 1) {
    await page.evaluate(() => { const t = document.querySelector('#resPane table'); let p = t.parentElement; while (p && p.scrollWidth <= p.clientWidth + 1 && p !== document.body) p = p.parentElement; p.scrollLeft = p.scrollWidth; p.scrollIntoView?.({ block:'center' }) });
    await page.waitForTimeout(300);
    await page.screenshot({ path:`${SHOTS}/E-screener-mcap-column-scrolled-${tag}.png` });
    out.push({ tag, step:'table-pane-scrolled', doc: await overflow(page), headRight: await th.evaluate(e => { const r = e.getBoundingClientRect(); return { l:+r.left.toFixed(1), r:+r.right.toFixed(1) } }), vw: w });
  }
  out.push({ tag, step:'errors', errs });
  await ctx.close();
}
await b.close(); await srv.close();
console.log(JSON.stringify(out, null, 1));
