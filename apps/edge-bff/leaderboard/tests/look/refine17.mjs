/* EXEC-REFINE-17DEC (the user 2026-12-17), the Leaderboard's items as browser steps on the production build served by
   tests/look/serve.mjs (made-up files): RF15 (UD407 "A2 + B1": the p1 and b1 tiles, on the cards and in the windows, are
   design-system KPI tiles with a percentile line; every window's table head is the standard one, its top on the left
   column's), RF16 (the sort note of a window whose search row has no title stands in that row), RF4 (the selected segment in
   dark) and the laptop widths of L9.

   Usage: npm run build && node tests/look/refine17.mjs */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules'].filter(Boolean)) { try { return createRequire(join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('refine17: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const local = await serve({}), BASE = local.base;
const browser = await playwright.chromium.launch();
const fails = [], done = [];
let ctx, page, errs = [];
async function open(w, theme = 'light') {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w - 56, height: 860 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errs.push(m.text()) }); page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(1500);
}
const step = async (name, fn) => { try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) } };
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const openWin = async (tab, id) => { await page.click(`#tab-${tab}`); await page.waitForTimeout(700); await page.click(`#card-${id} .fwx`); await page.waitForTimeout(1200); await page.mouse.move(3, 3) };
const tilesOf = sel => page.evaluate(sel => [...document.querySelectorAll(`${sel} .kt3 .kt`)].map(t => ({ lb: t.querySelector('.lb').textContent, v: getComputedStyle(t.querySelector('.v')).fontSize, dot: !!t.querySelector('.pb u'), ticks: t.querySelectorAll('.pb i').length,
  pl: t.querySelector('.pl').textContent, cut: [...t.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').length,
  out: [...t.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(), b = t.getBoundingClientRect(); return r.width && (r.right > b.right + 0.5 || r.left < b.left - 0.5) }).length })), sel);

for (const w of [1440, 1280]) await step(`RF15 A2 (${w}): the p1 and b1 tiles, card and window: the period with its words, 20 px figure, a 0-100 line with ticks at 10 and 90 and a dot, "Percentile N of the past year"; no text cut or out of its tile`, async () => {
  await open(w); const bad = [];
  for (const [tab, id] of [['who', 'p1'], ['blk', 'b1']]) {
    await page.click(`#tab-${tab}`); await page.waitForTimeout(700);
    for (const [where, sel] of [['card', `#card-${id}`], ['window', '.fw']]) {
      if (where === 'window') await openWin(tab, id);
      const t = await tilesOf(sel);
      if (t.length !== 3) { bad.push(`${id} ${where}: ${t.length} tiles`); continue }
      t.forEach((x, i) => {
        if (!/^(1D|5D|1M)/.test(x.lb) || (where === 'window' && x.v !== '20px') || x.ticks !== 2 || !/^Percentile (\d+|—) of the past year$/.test(x.pl) || (/\d/.test(x.pl) && !x.dot) || x.cut || x.out) bad.push(`${id} ${where} tile ${i}: ${JSON.stringify(x)}`) });
      if (where === 'window') { await page.keyboard.press('Escape'); await page.waitForTimeout(300) }
    }
  }
  must(!bad.length, bad.slice(0, 4).join(' | '));
});
await step('RF15 B1: every window\'s table head is the standard one: its top on the left column\'s first block, no line above it, one under it, 10 px padding, grey label (ink while sorted), a 9 px mark', async () => {
  await open(1440); const bad = [];
  for (const [tab, id] of [['who', 'p1'], ['blk', 'b1']]) {
    await openWin(tab, id);
    const m = await page.evaluate(() => { const L = document.querySelector('.fw-l').firstElementChild.getBoundingClientRect(), th = [...document.querySelectorAll('.fw-r thead th:not(.hid)')], tw = document.querySelector('.fw-r .tw');
      const cs = th.map(x => getComputedStyle(x)), sorted = th.find(x => x.getAttribute('aria-sort') !== 'none'), plain = th.find(x => x.getAttribute('aria-sort') === 'none');
      return { dy: Math.round(th[0].getBoundingClientRect().top - L.top), twTop: getComputedStyle(tw).borderTopWidth, bottom: cs[0].borderBottomWidth, pad: [cs[0].paddingLeft, cs[0].paddingRight],
        ink: sorted && getComputedStyle(sorted).color, grey: plain && getComputedStyle(plain).color, mark: sorted && getComputedStyle(sorted.querySelector('.ar')).fontSize } });
    if (Math.abs(m.dy) > 1 || m.twTop !== '0px' || m.bottom !== '1px' || m.pad.join() !== '10px,10px' || m.ink !== 'rgb(23, 23, 23)' || m.grey !== 'rgb(107, 107, 107)' || m.mark !== '9px') bad.push(`${id}: ${JSON.stringify(m)}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }
  must(!bad.length, bad.join(' | '));
});
await step('RF16 Foreign: non-regular vs Regular board (b6) and its Participants twin (p6): the sort note stands in the search row\'s left slot, centred on the search box; no note line above the table; its Clear sort works there', async () => {
  await open(1440); const bad = [];
  for (const [tab, id] of [['blk', 'b6'], ['who', 'p6']]) {
    await openWin(tab, id);
    const m = await page.evaluate(() => { const tt = document.querySelector('.fw-r .fw-tt'), n = tt?.querySelector('.tnote'), q = tt?.querySelector('input')?.closest('label, .q, div');
      const a = n?.getBoundingClientRect(), b = q?.getBoundingClientRect();
      return { has: !!n, text: n?.textContent || '', hidden: n?.hidden, dy: a && b ? Math.round((a.top + a.height / 2) - (b.top + b.height / 2)) : null, above: !!document.querySelector('.fw-r .fw-tab > .tnote:not([hidden])'), left: a && Math.round(a.left - tt.getBoundingClientRect().left) } });
    // b6's own order is by a column it does not show, so its note names it from the start; p6's is by its shown columns (no note)
    if (!m.has || m.above || (id === 'b6' && (m.hidden || !m.text || Math.abs(m.dy) > 1))) bad.push(`${id}: ${JSON.stringify(m)}`);
    // a header click names the order there, centred on the search; Clear sort there gives the table's own order back
    await page.locator('.fw-r thead th.sort').nth(2).click(); await page.waitForTimeout(250);
    const m1 = await page.evaluate(() => { const tt = document.querySelector('.fw-r .fw-tt'), n = tt.querySelector('.tnote'), q = tt.querySelector('input').closest('label, .q, div'), a = n.getBoundingClientRect(), b = q.getBoundingClientRect(); return { t: n.hidden ? '' : n.textContent, dy: Math.round((a.top + a.height / 2) - (b.top + b.height / 2)) } });
    if (!/Ranked by|Clear sort/.test(m1.t) || Math.abs(m1.dy) > 1) bad.push(`${id}: after a header click ${JSON.stringify(m1)}`);
    await page.click('.fw-r .fw-tt .tnote [data-clr]'); await page.waitForTimeout(250);
    if (await page.evaluate(() => { const n = document.querySelector('.fw-r .fw-tt .tnote'); return !n.hidden && /Clear sort/.test(n.textContent) })) bad.push(`${id}: Clear sort did nothing`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }
  must(!bad.length, bad.join(' | '));
});
for (const theme of ['dark', 'light']) await step(`RF4 (${theme}): every selected segment on the page and in the p1, b1 and b6 windows reads 4.5:1 or more; in dark a card's and a window's selected segment is filled with the ink`, async () => {
  await open(1440, theme); const bad = [];
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]) };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
  const read = () => page.$$eval('.seg button:is(.on,[aria-pressed="true"],[aria-checked="true"])', b => b.filter(x => x.getClientRects().length).map(x => [x.textContent.trim(), getComputedStyle(x).backgroundColor, getComputedStyle(x).color]));
  const check = (where, list) => list.forEach(([t, bg, fg]) => { if (bg !== 'rgba(0, 0, 0, 0)' && ratio(bg, fg) < 4.5) bad.push(`${where} "${t}" ${fg} on ${bg}`); if (theme === 'dark' && bg !== 'rgb(240, 240, 240)')   /* the dark ink --text #f0f0f0 since UD507 C (#ededed before) */ bad.push(`${where} "${t}" fill ${bg}`) });
  check('page', await read());
  for (const [tab, id] of [['who', 'p1'], ['blk', 'b1'], ['blk', 'b6']]) { await openWin(tab, id); check(id, await read()); await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
  must(!bad.length, bad.slice(0, 5).join(' | '));
});
/* ERRORS M924 (2026-12-18): the p1 card's 1D figure "−Rp 385.9B" (114 px) cut to "−Rp 385…" in its 106 px tile at 1440 px; every
   tile figure, on each card and window, is whole at each listed width (cards.ts fitTiles) */
for (const w of [1152, 1280, 1366, 1440, 1536, 1920]) await step(`M924 at ${w} px: every tile figure of the p1 and b1 cards and windows whole (none cut by its tile)`, async () => {
  await open(w); const bad = [];
  const cutOf = sel => page.evaluate(sel => [...document.querySelectorAll(`${sel} .kt3 .v`)].filter(v => v.scrollWidth > v.clientWidth + 0.5).map(v => `${v.textContent} ${v.scrollWidth}/${v.clientWidth}`), sel);
  for (const [tab, id] of [['who', 'p1'], ['blk', 'b1']]) {
    await page.click(`#tab-${tab}`); await page.waitForTimeout(900);
    bad.push(...(await cutOf(`#card-${id}`)).map(x => `${id} card: ${x}`));
    await openWin(tab, id); bad.push(...(await cutOf('.fw')).map(x => `${id} window: ${x}`)); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }
  must(!bad.length, bad.slice(0, 4).join(' | '));
});
for (const w of [1152, 1280, 1366, 1440, 1536]) await step(`L9 at ${w} px (the shell's frame 56 px narrower): no sideways scroll; a card's head controls inside it, no segmented control broken inside; the windows' filter rows the same`, async () => {
  await open(w); const bad = [];
  const scan = where => page.evaluate(where => { const out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`${where}: the page scrolls sideways`);
    for (const s of document.querySelectorAll('.seg')) { if (!s.getClientRects().length) continue; const tops = new Set([...s.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))); if (tops.size > 1) out.push(`${where}: a segmented control broke inside (${s.textContent.trim().slice(0, 24)})`) }
    for (const c of document.querySelectorAll('.lbcard, .fw')) { const b = c.getBoundingClientRect(); if (!b.width) continue; for (const e of c.querySelectorAll('.seg, h3, .fwx, select')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`${where}: "${e.textContent.trim().slice(0, 20)}" leaves its card`) } }
    return out }, where);
  for (const tab of ['who', 'blk']) { await page.click(`#tab-${tab}`); await page.waitForTimeout(600); bad.push(...await scan(tab)) }
  for (const [tab, id] of [['who', 'p1'], ['blk', 'b1'], ['blk', 'b6']]) { await openWin(tab, id); bad.push(...await scan(id)); await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
  must(!bad.length, bad.slice(0, 5).join(' | '));
});
await ctx?.close(); await browser.close(); local.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\nrefine17: ${done.length} steps passed`);
process.exit(0);
