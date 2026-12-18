/* R2: Min/Max sequences of the Screener market-cap fields. usage: node fields_probe.mjs <build dir name> <out.json> */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const base = '/home/user/saniti/apps/edge-bff/screener/';
const { chromium } = createRequire(base + 'x.js')('playwright');
const { serve } = await import(base + 'tests/smoke/serve.mjs');
process.chdir(base);
const build = process.argv[2] || 'dist-smoke-r2', OUT = process.argv[3];
const srv = await serve(build);
const browser = await chromium.launch();
const results = [], viol = [];
const VPS = [[1440,950],[900,900],[390,844]];
const rtext = (min, max) => min == null && max == null ? 'all sizes' : null;
try {
 for (const [w,h] of VPS) for (const where of (w >= 1200 ? ['drawer'] : ['drawer','pop'])) {
  const ctx = await browser.newContext({ viewport:{ width:w, height:h } });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/|\/fonts\/[A-Za-z0-9-]+\.css$/, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  const go = async () => { await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await page.goto(`${srv.origin}/screener-app/?mcap=1`); await page.waitForSelector('#app[data-boot="results"]') };
  const count = async () => Number((await page.locator('#uCount b').innerText().catch(()=>'x')).replace(/[^0-9]/g, ''));
  let sec;
  const open = async () => {
    if (where === 'drawer') { await page.click('[data-act="drawer"]'); await page.waitForSelector('.drawer .dsec[data-k="cap"]'); sec = page.locator('.drawer .dsec[data-k="cap"]') }
    else { await page.click('#cardU [data-qf="cap"]'); await page.waitForSelector('#pop:not([hidden]) [data-u="capmin"]'); sec = page.locator('#pop') }
  };
  const snap = async tag => {
    const mf = sec.locator('[data-u="capmin"]'), xf = sec.locator('[data-u="capmax"]');
    const s = { tag, min: await mf.inputValue(), max: await xf.inputValue(), minBad: await mf.evaluate(e => !e.validity.valid), maxBad: await xf.evaluate(e => !e.validity.valid),
      head: (await sec.locator('[data-capsum]').innerText()).trim(), count: await count(), qf: (await page.locator('#cardU [data-qf="cap"]').innerText()).replace(/\s+/g,' ').trim(),
      buckets: await sec.locator('[data-capb][aria-pressed="true"]').allInnerTexts() };
    return s;
  };
  // reference: a fresh page typed Max then Min
  const refCache = {};
  const ref = async (min, max) => { const k = min+'|'+max; if (refCache[k]) return refCache[k];
    const p2 = await ctx.newPage(); p2.setDefaultTimeout(8000);
    await p2.route(/^https:\/\/fonts\./, r => r.fulfill({ status:200, contentType:'text/css', body:'' }));
    await p2.goto(`${srv.origin}/screener-app/?mcap=1`); await p2.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('scr.')) localStorage.removeItem(k) }); await p2.goto(`${srv.origin}/screener-app/?mcap=1`); await p2.waitForSelector('#app[data-boot="results"]');
    await p2.click('[data-act="drawer"]'); await p2.waitForSelector('.drawer .dsec[data-k="cap"]'); const s2 = p2.locator('.drawer .dsec[data-k="cap"]');
    if (max !== '') { await s2.locator('[data-u="capmax"]').fill(max); await p2.keyboard.press('Tab'); await p2.waitForTimeout(350) }
    if (min !== '') { await s2.locator('[data-u="capmin"]').fill(min); await p2.keyboard.press('Tab'); await p2.waitForTimeout(350) }
    const r = { head:(await s2.locator('[data-capsum]').innerText()).trim(), count:Number((await p2.locator('#uCount b').innerText()).replace(/[^0-9]/g,'')) };
    await p2.close(); return refCache[k] = r };
  const check = async (seq, s) => {
    const mn = s.min === '' ? null : Number(s.min), mx = s.max === '' ? null : Number(s.max);
    const pairBad = mn != null && mx != null && mn > mx;
    const why = [];
    if (!pairBad && (s.minBad || s.maxBad)) why.push('stale invalid mark on a valid pair');
    if (pairBad && !(s.minBad || s.maxBad)) why.push('invalid pair without mark');
    if (!pairBad) { const r = await ref(s.min, s.max); if (r.head !== s.head || r.count !== s.count) why.push(`filter differs from a clean typing of ${s.min||'any'}..${s.max||'any'}: ref ${JSON.stringify(r)}`) }
    if (why.length) viol.push({ vp:`${w}x${h}`, where, seq, state:s, why });
  };
  const seqs = {
   'S1 Small, min=300 then max=400': [['bucket','Small'],['min','300'],['max','400']],
   'S2 Small, max=0.5 then min=0.1': [['bucket','Small'],['max','0.5'],['min','0.1']],
   'S3 Small, min=300, clear min, max=400': [['bucket','Small'],['min','300'],['min',''],['max','400']],
   'S4 Small, min=300, max=250 (still bad), max=350': [['bucket','Small'],['min','300'],['max','250'],['max','350']],
   'S5 Small, min=300 (refused) then click Mid bucket': [['bucket','Small'],['min','300'],['bucket','Mid']],
   'S6 Small, min=300 (refused) then clear max': [['bucket','Small'],['min','300'],['max','']],
   'S7 Small, min=300 (refused) then min=5': [['bucket','Small'],['min','300'],['min','5']],
   'S8 Small, min=300, max=-5, max=400': [['bucket','Small'],['min','300'],['max','-5'],['max','400']],
   'S9 Small, max=0.5, max=0.8 (still < min 1), min=0.2': [['bucket','Small'],['max','0.5'],['max','0.8'],['min','0.2']],
   'S10 Big, min=300 (refused), max=300 (equal)': [['bucket','Big'],['min','300'],['max','300']],
   'S11 Big, max=40 (refused), min=10, then min=45': [['bucket','Big'],['max','40'],['min','10'],['min','45']],
   'S12 empty: max=5 then min=6 (refused) then min=2': [['max','5'],['min','6'],['min','2']],
   'S13 empty: min=6 then max=5 (refused) then max=7': [['min','6'],['max','5'],['max','7']],
   'S14 Small, min=300 (refused), max=abc?': [['bucket','Small'],['min','300'],['max','1e1']],
   'S15 Small, both refused alternately: min=300, max=0.5 (min 300 > 0.5), then min=0.2, then max=900': [['bucket','Small'],['min','300'],['max','0.5'],['min','0.2'],['max','900']],
  };
  for (const [name, steps] of Object.entries(seqs)) {
    await go(); await open(); const log = [];
    for (const [k, v] of steps) {
      if (k === 'bucket') { await sec.locator(`[data-capb="${v}"]`).click(); await page.waitForTimeout(350) }
      else { const f = sec.locator(`[data-u="cap${k}"]`); await f.fill(v); await page.keyboard.press('Tab'); await page.waitForTimeout(400) }
      const s = await snap(`${k}=${v}`); log.push(s); await check(name, s);
    }
    results.push({ vp:`${w}x${h}`, where, seq:name, log });
  }
  // keyboard-typed (debounced typing, char by char, no blur): min 300 then max 400, from Small
  { await go(); await open(); await sec.locator(`[data-capb="Small"]`).click(); await page.waitForTimeout(300);
    const log = [];
    await sec.locator('[data-u="capmin"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('300', { delay:120 }); await page.waitForTimeout(500); log.push(await snap('typed min 300 (no blur)'));
    await sec.locator('[data-u="capmax"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('400', { delay:120 }); await page.waitForTimeout(500); const s = await snap('typed max 400 (focus still in max)'); log.push(s); await check('KB1 char-by-char min300 then max400 (focus kept in max)', s);
    await page.keyboard.press('Tab'); await page.waitForTimeout(400); const s2 = await snap('after Tab'); log.push(s2); await check('KB1 after Tab', s2);
    results.push({ vp:`${w}x${h}`, where, seq:'KB1 typed', log });
    // refused min, focus stays in min, then re-render of drawer? close and reopen
    await sec.locator('[data-u="capmin"]').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('900', { delay:100 }); await page.waitForTimeout(500);
    const s3 = await snap('typed min 900 over 300-400 (refused)'); log.push(s3);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await open(); const s4 = await snap('reopened after refused min'); log.push(s4); await check('KB2 reopen after refusal', s4);
  }
  if (errors.length) viol.push({ vp:`${w}x${h}`, where, errors });
  await ctx.close();
 }
} finally { await browser.close(); await srv.close() }
writeFileSync(OUT, JSON.stringify({ build, violations:viol, results }, null, 1));
console.log('violations', viol.length); for (const v of viol.slice(0, 40)) console.log(JSON.stringify(v).slice(0, 400));
