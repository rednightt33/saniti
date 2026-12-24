/* Check round agents_20261215-flupdate-r1 (the user 2026-12-15: "assign 10 sonnet ... Setiap temuan kamu validasi ulang dan
   kamu akan memperbaikinya"): the Terminal's fixes of that round, measured in the browser on serve.mjs's stand-in (the
   public build, BBRI's exported rows):
     - ERRORS M760: the Flow Timeline's "By type" pop with eight brokers and its "+ Add broker" list open is whole inside
       the window at 1440 x 900, 1152 x 720 and a phone (390 x 844, touch), its Done answers a click where it is drawn,
       and the page is not scrolled by its focus (A10-01, A4-02, A5-02, A6-02, A9-01);
     - ERRORS M761: on the phone the Flow Timeline's By type and Reset are within the screen's width and answer a tap (Reset
       once its panel, which scrolls inside itself since R20, is scrolled to it: ERRORS M978) (A4-04, A9-02), and FL52's
       settings dialog fits a 360 x 740 phone with Ok in view (A9-03);
     - A6-01: a broker code typed in box A's search and Enter adds that broker, for every code the list offers;
     - ERRORS M763 (A3-01): FL23's list keeps every change made in the open dialog after its first pick;
     - ERRORS M758 (A7-03): removing the indicator whose pane is maximised gives the panes and the Flow Timeline back.
   Usage: node flupdate_check.mjs [OUT] [DATA]   (DATA as the other look checks: px_/bk_ files of BBRI) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('flupdate_check: playwright not found');
})();
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'flu-')), DATA = process.argv[3] || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
const { serve } = await import('./serve.mjs');
const { origin, close } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(), R = {}, bad = [], errs = [];
const check = (name, ok, got) => { R[name] = got; if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };

async function page(view, seed) {
  const ctx = await b.newContext(view);
  await ctx.addInitScript(s => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.flow.collapsed', '0');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) }, seed);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(origin + '/terminal-app/'); await p.waitForSelector('#flByType .fl-btn', { timeout:60000 }); await p.waitForTimeout(2500);
  return { p, ctx };
}
const hit = (p, sel) => p.evaluate(s => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  return { in:r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, hits:el.contains(document.elementFromPoint(x, y)) } }, sel);

/* ---- M760, M761: the By type pop, and the phone's filter row ---- */
for (const [nm, view] of [['d1440', { viewport:{ width:1440, height:900 } }], ['d1152', { viewport:{ width:1152, height:720 } }], ['phone', { ...playwright.devices['iPhone 13'] }]]) {
  const { p, ctx } = await page(view, {});
  const byBtn = nm === 'phone' ? await hit(p, '#flByType .fl-btn') : null;
  await p.click('#flByType .fl-btn'); await p.waitForTimeout(300);
  for (let k = 0; k < 8; k++) { await p.click('#flByType .btp-add'); await p.waitForTimeout(150); await p.click('.btp-pop .btp-o:not(.grp)'); await p.waitForTimeout(150) }
  await p.click('#flByType .btp-add'); await p.waitForTimeout(300);
  const g = await p.evaluate(() => { const w = r => r && { top:Math.round(r.top), bottom:Math.round(r.bottom), left:Math.round(r.left), right:Math.round(r.right) };
    const pop = document.querySelector('.fl-bytype-pop')?.getBoundingClientRect(), list = document.querySelector('.btp-pop')?.getBoundingClientRect();
    const inside = r => !!r && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
    const shell = document.querySelector('.shell'), sc = document.scrollingElement;
    return { pop:w(pop), list:w(list), popIn:inside(pop), listIn:inside(list), rows:document.querySelectorAll('#flByType .btp-row').length, scrolled:(shell?.scrollTop || 0) + (sc?.scrollTop || 0) } });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const done = await hit(p, '.fl-bytype-pop [data-act="done"]');
  check(`M760 (${nm}): By type with 8 brokers and its add list open, both whole in the window, the page not scrolled, Done answers a click`,
    g.rows === 8 && g.popIn && g.listIn && g.scrolled === 0 && done?.in && done.hits, { ...g, done });
  if (nm === 'd1440') await p.screenshot({ path:join(OUT, 'bytype_1440.png') });
  if (nm === 'phone') {                      // Reset shows once a filter is changed (By type holds 8 brokers now)
    await p.click('.fl-bytype-pop [data-act="done"]'); await p.waitForTimeout(300);
    /* ERRORS M978 (M965): since R20 (6d1ed6e05, after this fix) the Flow Timeline scrolls inside itself on a phone and its head
       scrolls away above its chart; since RF21 (595b73b80) the head is stacked, so Reset, on a third row of choices, starts in
       the panel's last 13 px and ends under the screen's foot. M761's finding was a control past the screen's side in a head
       nothing could scroll: what holds is that Reset is within the screen's width and, its panel scrolled to it (a swipe on the
       head), whole on the screen and tapped, the page itself not scrolled */
    const reach = { byType:byBtn, reset:await hit(p, '#flReset:not([hidden])') };
    reach.scrolled = await p.evaluate(() => { const r = document.getElementById('flReset'), panel = document.getElementById('flowPanel'), b = r.getBoundingClientRect();
      const side = b.left >= 0 && b.right <= innerWidth; r.scrollIntoView({ block:'nearest', inline:'nearest' });
      return { side, panelTop:panel.scrollTop, panelScrolls:getComputedStyle(panel).overflowY, page:document.scrollingElement.scrollTop } });
    reach.resetInView = await hit(p, '#flReset:not([hidden])');
    check(`M761 (${nm}): the Flow Timeline's By type and Reset are within the screen's width and answer a tap (Reset once its panel is scrolled to it, R20)`,
      reach.byType?.in && reach.byType.hits && reach.scrolled.side && reach.scrolled.panelScrolls === 'auto' && reach.scrolled.page === 0 && reach.resetInView?.in && reach.resetInView.hits, reach);
    await p.screenshot({ path:join(OUT, 'bytype_phone_head.png') });
  }
  await ctx.close();
}

/* ---- M761: FL52's dialog on a small phone ---- */
{
  const { p, ctx } = await page({ ...playwright.devices['iPhone SE'], viewport:{ width:360, height:740 } }, { 'ml.ind.v1':JSON.stringify([{ def:'FL52', params:{} }]) });
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL52"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg', { timeout:5000 }); await p.waitForTimeout(400);
  const d = await p.evaluate(() => { const r = document.querySelector('.idlg').getBoundingClientRect(); return { top:Math.round(r.top), bottom:Math.round(r.bottom), vh:innerHeight } });
  const ok = await hit(p, '.idlg-foot [data-act="ok"], .idlg-foot .idlg-btn.primary, .idlg-foot button:last-child');
  check('M761 (360 x 740): FL52\'s settings dialog inside the window, its last button in view', d.top >= 0 && d.bottom <= d.vh && ok?.in && ok.hits, { ...d, ok });
  await ctx.close();
}

/* ---- A6-01, M763, M758 on a desktop page with FL23 and two panes ---- */
{
  const { p, ctx } = await page({ viewport:{ width:1440, height:900 } }, { 'ml.ind.v1':JSON.stringify([{ def:'FL23', params:{} }, { def:'FL03', params:{} }, { def:'FL13', params:{} }]) });
  // A6-01: every offered code typed and Enter adds that broker (the Flow Timeline's box A)
  await p.click('#flByType .fl-btn'); await p.waitForTimeout(250);
  await p.click('#flByType .btp-add'); await p.waitForTimeout(200);
  const codes = await p.evaluate(() => [...document.querySelectorAll('.btp-pop .btp-o:not(.grp)')].map(o => o.dataset.add));
  const wrong = [];
  for (const c of codes) {
    if (!await p.$('.btp-pop')) { await p.click('#flByType .btp-add'); await p.waitForTimeout(120) }
    await p.fill('.btp-pop .btp-q', c); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
    const last = await p.evaluate(() => [...document.querySelectorAll('#flByType .btp-row .btp-code')].map(x => x.textContent).at(-1));
    if (last !== c) wrong.push([c, last]);
    await p.evaluate(() => [...document.querySelectorAll('#flByType .btp-row')].at(-1)?.querySelector('.btp-x')?.click()); await p.waitForTimeout(60);
  }
  check('A6-01: a code typed in box A and Enter adds that broker, every code offered', codes.length > 20 && !wrong.length, { codes:codes.length, wrong:wrong.slice(0, 10) });
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  // M763: FL23 keeps every change after its first pick
  await p.evaluate(() => document.querySelector('.ind-row[data-def="FL23"] [data-act="cfg"]').click()); await p.waitForSelector('.idlg', { timeout:5000 }); await p.waitForTimeout(300);
  const brk = () => p.evaluate(() => (window.marketLabIndicators.list().find(i => i.def === 'FL23') || {}).params?.brokers);
  const first = await p.evaluate(() => [...document.querySelectorAll('.idlg .btp-row .btp-code')].map(x => x.textContent));
  await p.click('.idlg .btp-add'); await p.waitForTimeout(200); await p.click('.btp-pop .btp-o:not(.grp)'); await p.waitForTimeout(400);
  const afterAdd = await brk();
  await p.evaluate(() => document.querySelector('.idlg .btp-row .btp-seg button[data-t="F"]').click()); await p.waitForTimeout(400);
  const afterType = await brk();
  await p.evaluate(() => [...document.querySelectorAll('.idlg .btp-row')].at(-1).querySelector('.btp-x').click()); await p.waitForTimeout(400);
  const afterRm = await brk();
  const firstCode = first[0];
  check('M763: FL23\'s list follows every change in the open dialog after the first pick (a type, a removal)',
    Array.isArray(afterType) && afterType.some(x => x === `${firstCode}:F`) && Array.isArray(afterRm) && afterRm.length === afterType.length - 1, { first, afterAdd, afterType, afterRm });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // M758: the maximised pane's indicator removed gives everything back
  const pane2 = await p.evaluate(() => { const r = [...document.querySelectorAll('#chart table tr')].map(t => t.getBoundingClientRect()).filter(q => q.height > 30); const q = r[r.length - 1]; return { x:q.left + q.width / 2, y:q.top + q.height / 2 } });
  await p.mouse.dblclick(pane2.x, pane2.y); await p.waitForTimeout(400);
  const on = await p.evaluate(() => ({ max:document.getElementById('workspace').classList.contains('chart-max'), key:localStorage.getItem('ml.chart.max') }));
  const owner = on.key && on.key.startsWith('ind:') ? await p.evaluate(k => window.marketLabIndicators.list()[+k.slice(4)]?.def, on.key) : null;
  if (owner) await p.evaluate(d => document.querySelector(`.ind-row[data-def="${d}"] [data-act="del"]`)?.click(), owner);
  await p.waitForTimeout(500);
  const off = await p.evaluate(() => ({ max:document.getElementById('workspace').classList.contains('chart-max'), key:localStorage.getItem('ml.chart.max'), flow:getComputedStyle(document.getElementById('flowPanel')).display }));
  check('M758: removing the maximised pane\'s indicator gives the panes and the Flow Timeline back', on.max && !!owner && !off.max && off.key === null && off.flow !== 'none', { on, owner, off });
  await ctx.close();
}

check('no page error', errs.length === 0, errs.slice(0, 5));
writeFileSync(join(OUT, 'flupdate_check.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
await b.close(); close();
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('PASS');
