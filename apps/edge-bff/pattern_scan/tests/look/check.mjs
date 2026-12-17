/* EXEC-CHART-PATTERNS F3, the look and interaction check of the Pattern Scan page, as the Leaderboard's
   (leaderboard/tests/look/check.mjs): browser steps on the production build (`npm run build`) served by tests/look/serve.mjs
   with edge-bff's routes on a made-up market of the production's size (PAGE_PERFORMANCE rule 5: 900 stocks; the publication
   lists about 912), at 1440, 1152, 390 and 360 px and dark: no sideways scroll, no console error, Inter loaded; the table's
   equal gaps (T1, the median row's gaps within 1 px) and whole rows (T2, the table and the heatmap), its sort (T9) and its one
   Tab stop (T11); the chart's crosshair and chips (C1), zoom (C2), the open right edge (at least 3 bars kept), Reset and the
   axes' double-click (C5), the default view the user set, the badges never over each other or a point's label (C10); the
   heatmap's families, counts and sort; the Screen button's progress, Alt+S, the settings dialog; the PAGE_PERFORMANCE
   guards (a view change ≤ 100 ms, a filter the page holds ≤ 250 ms, node identity on a selection).

   Usage: npm run build && node tests/look/check.mjs   (CHECK_ONLY=<regex> runs the matching steps; SHOTS=<dir> saves
   screenshots). Uses the preinstalled Playwright (PLAYWRIGHT_MODULE_DIR, else /opt/node-tools/node_modules) and Chromium
   (/opt/pw-browsers when present). */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('check: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const local = await serve({ stocks: 900 }), BASE = local.base, ORIGIN = local.origin;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const OWN = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const browser = await playwright.chromium.launch(existsSync(OWN) && !process.env.PW_OWN_CHROME ? { executablePath: OWN } : {});
const fails = [], done = [], note = [];
let ctx, page, errs = [], expected = [];
const set = q => fetch(`${ORIGIN}/__set?${q}`).then(r => r.json());
const asks = () => fetch(`${ORIGIN}/__asks`).then(r => r.json());
/* the shell's rail takes 56 px of a desktop window (the page is its frame) */
async function open(w = 1440, theme = 'light', o = {}) {
  await ctx?.close();
  await set('fail=0&polls=2&unavailable=&lost=0&barsfail=0' + (o.keep ? '' : '&reset=1'));
  if (o.set) await set(o.set);
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? 900 : 844 }, deviceScaleFactor: 1, hasTouch: !!o.touch });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = []; expected = o.expect || [];
  // the made-up server holds no logo list (the page then shows monograms): that 404 is expected
  page.on('console', m => { const u = m.location()?.url || ''; if (m.type() === 'error' && !/reference\/logos/.test(u) && !expected.some(x => x.test(m.text() + ' ' + u))) errs.push(m.text() + ' ' + u) });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await settle(o.wait ?? 400);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
  if (SHOTS && page) await page.screenshot({ path: join(SHOTS, name.split(' ')[0] + '.png'), fullPage: true }).catch(() => {});
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
/* C15: a zoom, a reset and a throw glide; after the wait, also until no chart says it still glides */
const settle = async (ms = 250) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[data-glide]'), null, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(120) };
const chartReady = () => page.waitForFunction(() => !!document.querySelector('#cvw > svg') && document.getElementById('cMsg').hidden, null, { timeout: 8000 });
const noSideways = async () => { const o = await page.evaluate(() => ({ bw: document.documentElement.scrollWidth, ww: innerWidth })); must(o.bw <= o.ww + 1, `sideways scroll ${JSON.stringify(o)}`) };
const view = () => page.evaluate(() => { const h = document.getElementById('cvw'); const [x0, x1, y0, y1] = (h.dataset.view || '').split(',').map(Number); return { x0, x1, y0, y1, last: +h.dataset.last, auto: h.dataset.auto === '1' } });
const plot = () => page.evaluate(() => { const h = document.getElementById('cvw'), s = h.querySelector(':scope > svg'), r = s.getBoundingClientRect(), b = (h.dataset.plot || '').split(',').map(Number); return { left: r.left, top: r.top, L: b[0], R: b[1], T: b[2], B: b[3] } });
const timed = (fn) => page.evaluate(async src => { const t0 = performance.now(); (0, eval)(src); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0 }, `(${fn})()`);

/* T1 and T2 measured from the rendered page: the ink of each cell (its text and small graphics), the median row's gaps */
const tableFit = () => page.evaluate(() => {
  const tw = document.getElementById('tw'), t = document.getElementById('t'), rows = [...t.tBodies[0].rows].filter(r => !r.classList.contains('vsp'));
  // a text cut with "…" is measured as shown, by its box (UI_TABLES_LAYOUT T1)
  const rg = document.createRange(), cut = e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis';
  const ink = el => { let lo = Infinity, hi = -Infinity; const add = q => { if (q.width > 0) { lo = Math.min(lo, q.left); hi = Math.max(hi, q.right) } };
    const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) { if (c.textContent.trim()) { rg.selectNodeContents(c); add(rg.getBoundingClientRect()) } } else if (c.nodeType === 1) { if (c.matches('svg,.slg,.tag,.pb>i,.qd') || cut(c)) add(c.getBoundingClientRect()); else walk(c) } } };
    walk(el); return hi > lo ? [lo, hi] : null };
  const head = [...t.tHead.rows[0].cells], left = head.map(h => h.classList.contains('l')), n = head.length;
  const widths = [...Array(n)].map((_, c) => rows.slice(0, 200).map(r => { const k = ink(r.cells[c]); return k ? k[1] - k[0] : 0 }).sort((a, b) => a - b));
  const med = widths.map(v => (v.length % 2 ? v[v.length >> 1] : (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2));
  const cells = [...rows[0].cells].map(c => { const b = c.getBoundingClientRect(), s = getComputedStyle(c); return [b.left + parseFloat(s.paddingLeft), b.right - parseFloat(s.paddingRight)] });
  const box = cells.map(([a, b], c) => (left[c] ? [a, a + med[c]] : [b - med[c], b]));
  const owner = c => (!left[c + 1] ? c + 1 : left[c] ? c : -1);
  const gaps = [...Array(n - 1)].map((_, c) => box[c + 1][0] - box[c][1]).filter((_, c) => owner(c) >= 0);
  /* a column whose head (its lines and the room of the widest sort mark, T9) is wider than its figures: the gap it owns is set
     by its head and cannot be narrower */
  const headSet = [...Array(n - 1)].map((_, c) => { const o = owner(c); if (o < 0) return null; const h = head[o], txt = [...h.childNodes].filter(x => x.nodeType === 3);
    let w = 0; for (const x of txt) { rg.selectNodeContents(x); for (const r of rg.getClientRects()) w = Math.max(w, r.width) }
    return w + 16 > Math.max(...widths[o]) + 0.5 }).filter(x => x !== null);
  // T2: the last row in view ends on the list's foot (the list scrolled to its top)
  const foot = tw.getBoundingClientRect().top + tw.clientTop + tw.clientHeight, bottoms = rows.map(r => r.getBoundingClientRect().bottom).filter(b => b <= foot + 0.5);
  const lvl = Math.min(...gaps), wide = gaps.map((g, i) => (g > lvl + 1 ? i : -1)).filter(i => i >= 0);
  return { eq: tw.dataset.eq, fits: tw.dataset.fits, gaps, spread: Math.max(...gaps) - lvl, wideByHead: wide.every(i => headSet[i]), wide, cut: foot - Math.max(...bottoms), n: rows.length, scrolls: tw.scrollHeight > tw.clientHeight };
});
const heatFit = () => page.evaluate(() => {
  const box = document.getElementById('mxw'), rows = [...box.querySelectorAll('tbody tr')];
  const foot = box.getBoundingClientRect().top + box.clientTop + box.clientHeight, bottoms = rows.map(r => r.getBoundingClientRect().bottom).filter(b => b <= foot + 0.5);
  return { cut: foot - Math.max(...bottoms), scrolls: box.scrollHeight > box.clientHeight + 1, rows: rows.length };
});
/* C10: the badges (the pattern's name, Target, Invalidation) never over each other or over a point's label */
const badgeClash = () => page.evaluate(() => {
  const s = document.querySelector('#cvw > svg'); if (!s) return 'no chart';
  const B = [...s.querySelectorAll('g.bdg rect')].map(e => e.getBoundingClientRect()), Lb = [...s.querySelectorAll('text.lbl')].map(e => e.getBoundingClientRect()), P = [...s.querySelectorAll('g[data-s="struct"] circle')].map(e => e.getBoundingClientRect());
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  for (let i = 0; i < B.length; i++) { for (let j = i + 1; j < B.length; j++) if (hit(B[i], B[j])) return `badge ${i} over badge ${j}`; for (const l of [...Lb, ...P]) if (hit(B[i], l)) return `badge ${i} over a point or its label` }
  return '';
});

/* ---------- L: every width, light and dark ---------- */
for (const [w, theme] of [[1440, 'light'], [1152, 'light'], [390, 'light'], [360, 'light'], [1440, 'dark']]) {
  await step(`L1 ${w} ${theme}: drawn, no sideways scroll, no console error, Inter`, async () => {
    await open(w, theme); await chartReady();
    await noSideways();
    must(await page.evaluate(() => document.fonts.check('12px Inter')), 'Inter not loaded');
    must(await page.locator('#t tbody tr[data-k]').count() > 5, 'the table has no rows');
    must(await page.locator('#mx tbody tr').count() >= 7, 'the heatmap has no families');
    must(!(await page.locator('text=Example data').count()), 'the mockup\'s Example data pill is on the page');
    must(!(await page.locator('text=/Last screen /').isVisible().catch(() => false)), 'a "Last screen" line is shown (the user removed it)');
    must(/^Prices to /.test(await page.locator('#pPriceT').innerText()), 'no price pill');
    must(/Last screen/.test(await page.locator('#pPrice').getAttribute('title')), 'the price pill holds no screen facts');
    if (w >= 1000) { const top = await page.evaluate(() => { const t = document.querySelector('.top').getBoundingClientRect(), tb = document.getElementById('tw').getBoundingClientRect(); return { h: t.height, tableTop: tb.top } });
      must(Math.abs(top.h - 476) < 1, `the top row is ${top.h} px, not 476`); }
  });
  await step(`T1 ${w} ${theme}: the table's median row has equal gaps; T2 whole rows (table and heatmap)`, async () => {
    const f = await tableFit();
    // equal within 1 px where the width holds them; narrower, every gap the free width reached is equal and a wider one is
    // set by its column's head (heads wider than their figures: Breakout, Age bars, Volume ÷ 20 bars at 1440)
    if (f.eq === '1') must(f.spread <= 1, `gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')}`);
    else if (f.fits === '0') note.push(`T1 ${w}: the columns are wider than the box (the table scrolls sideways inside it); gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')}`);
    else { must(f.wideByHead, `gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')}: a wider gap not set by its head`); note.push(`T1 ${w}: gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')} (the wider ones set by their heads)`) }
    must(f.scrolls && Math.abs(f.cut) <= 0.5, `the table's last row is cut by ${f.cut.toFixed(2)} px`);
    const h = await heatFit(); if (h.scrolls) must(Math.abs(h.cut) <= 0.5, `the heatmap's last row is cut by ${h.cut.toFixed(2)} px`);
  });
}

/* ---------- C: the chart ---------- */
await step('C0 the default view: the pattern from its first point, 0.8 of its length before, 0.5 of empty future after', async () => {
  await open(1440); await chartReady();
  const v = await view(), sp = (v.x1 - v.x0 - 0.5) / 2.3;
  must(v.x1 > v.last + 0.4 * sp, `no empty future after the newest bar: ${JSON.stringify(v)}`);
  must(v.x0 < v.last - 1.6 * sp, `too little history before the pattern: ${JSON.stringify(v)}`);
  must(await page.locator('#cvw > .zrs').isHidden(), 'Reset shows at the default view');
  must(/^Potential /.test(await page.locator('#cvw g[data-badge="name"] text').first().textContent()), 'no "Potential …" name badge');
  must(/^Potential /.test(await page.locator('#cT').innerText().then(t => t.split('·')[1]?.trim() || '')), 'the title does not name a Potential pattern');
});
await step('C10 the badges never cover each other or a point\'s label (the first 12 patterns, 1440 and 390)', async () => {
  for (const w of [1440, 390]) {
    await open(w); await chartReady();
    const n = Math.min(12, await page.locator('#t tbody tr[data-k]').count());
    for (let i = 0; i < n; i++) {
      await page.locator('#t tbody tr[data-k]').nth(i).click(); await chartReady(); await settle(80);
      const c = await badgeClash(); must(!c, `${w} row ${i}: ${c}`);
    }
  }
});
await step('C1 hover: two dashed lines and the two axis chips; nothing stays when the pointer leaves', async () => {
  await open(1440); await chartReady();
  const p = await plot(); await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2); await page.waitForTimeout(80);
  const n = await page.evaluate(() => ({ lines: document.querySelectorAll('#cvw .axh line').length, chips: document.querySelectorAll('#cvw .axh .axb').length }));
  must(n.lines === 2 && n.chips === 2, `crosshair ${JSON.stringify(n)}`);
  await page.mouse.move(p.left + 5, p.top - 60); await page.waitForTimeout(80);
  must(await page.evaluate(() => document.querySelectorAll('#cvw .axh line').length) === 0, 'the crosshair stayed');
});
await step('C2 the wheel zooms the dates at the pointer; Reset shows and glides back (C5)', async () => {
  await open(1440); await chartReady();
  const p = await plot(), v0 = await view(); await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2);
  await page.mouse.wheel(0, -300); await settle();
  const v1 = await view(); must(v1.x1 - v1.x0 < (v0.x1 - v0.x0) * 0.8, `no zoom in: ${v0.x1 - v0.x0} -> ${v1.x1 - v1.x0}`);
  must(await page.locator('#cvw > .zrs').isVisible(), 'no Reset after a zoom');
  await page.locator('#cvw > .zrs').click(); await settle(500);
  const v2 = await view(); must(Math.abs(v2.x0 - v0.x0) < 0.01 && Math.abs(v2.x1 - v0.x1) < 0.01 && Math.abs(v2.y0 - v0.y0) < 0.5, `Reset did not give the default back ${JSON.stringify([v0, v2])}`);
  must(await page.locator('#cvw > .zrs').isHidden(), 'Reset still shows at the default view');
});
await step('Z1 the open right edge: a pan right goes into the empty future without limit and keeps 3 bars in view', async () => {
  await open(1440); await chartReady();
  const p = await plot(); await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2);
  for (let i = 0; i < 40; i++) await page.mouse.wheel(600, 0);
  await settle(600);
  const v = await view();
  must(v.x0 <= v.last - 3 + 1e-6 && v.x0 >= v.last - 3 - 0.5, `the view did not stop with 3 bars in view: ${JSON.stringify(v)}`);
  const bars = await page.evaluate(() => [...document.querySelectorAll('#cvw > svg path')].slice(0, 4).filter((_, i) => i % 2 === 0).reduce((a, e) => a + ((e.getAttribute('d') || '').match(/V/g) || []).length, 0));
  must(bars >= 3, `${bars} bars in view`);
  // dragged right with the mouse: the same stop
  await page.locator('#cvw > .zrs').click(); await settle(500);
  await page.mouse.move(p.left + p.R - 20, p.top + (p.T + p.B) / 2); await page.mouse.down();
  await page.mouse.move(p.left + p.L + 10, p.top + (p.T + p.B) / 2, { steps: 8 }); await page.mouse.move(p.left + p.L + 5, p.top + (p.T + p.B) / 2, { steps: 2 }); await page.waitForTimeout(200); await page.mouse.up(); await settle(800);
  const v2 = await view(); must(v2.x0 > (await view()).last - 3 - 60 && v2.x1 > v2.last + 3, `the drag did not move into the future: ${JSON.stringify(v2)}`);
});
await step('C5 a double-click on the price axis fits every candle in view and follows them; on the dates gives the pattern\'s dates back', async () => {
  await open(1440); await chartReady();
  const p = await plot(), v0 = await view();
  await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2); await page.mouse.wheel(0, 400); await settle();
  await page.mouse.dblclick(p.left + p.L - 20, p.top + (p.T + p.B) / 2); await settle(500);
  const v1 = await view(); must(v1.auto, 'the price axis does not follow the candles');
  const ink = await page.evaluate(() => { const ps = [...document.querySelectorAll('#cvw > svg path')].slice(0, 4).map(e => e.getBBox()); return { top: Math.min(...ps.filter(b => b.height).map(b => b.y)), bottom: Math.max(...ps.filter(b => b.height).map(b => b.y + b.height)) } });
  must(ink.top >= p.T - 0.5 && ink.bottom <= p.B + 0.5, `a candle is outside the fitted axis ${JSON.stringify(ink)}`);
  await page.mouse.dblclick(p.left + (p.L + p.R) / 2, p.top + p.B + 12); await settle(500);
  const v2 = await view(); must(Math.abs(v2.x0 - v0.x0) < 0.01 && Math.abs(v2.x1 - v0.x1) < 0.01, `the dates are not the pattern's again ${JSON.stringify([v0, v2])}`);
  // a drag on the price axis stretches it and stops the following
  await page.mouse.move(p.left + p.L - 20, p.top + (p.T + p.B) / 2); await page.mouse.down(); await page.mouse.move(p.left + p.L - 20, p.top + (p.T + p.B) / 2 + 60, { steps: 6 }); await page.mouse.up(); await settle();
  must(!(await view()).auto, 'a stretched price axis still follows the candles');
});
await step('C6 a click on a day marks it (dotted line on a yellow band), a second click clears it', async () => {
  await open(1440); await chartReady();
  const p = await plot(), x = p.left + (p.L + p.R) / 2 - 40, y = p.top + (p.T + p.B) / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(120);
  must(await page.locator('#cvw > svg rect[fill="rgba(250,204,21,.3)"]').count() === 1, 'no marked day');
  await page.mouse.click(x, y); await page.waitForTimeout(120);
  must(await page.locator('#cvw > svg rect[fill="rgba(250,204,21,.3)"]').count() === 0, 'the day stayed marked');
});
await step('C16 the legend: a pointed item spotlights its series; a click hides it, the last shown stays', async () => {
  await open(1440); await chartReady();
  await page.locator('#lg .xlg-i[data-k="target"]').hover(); await page.waitForTimeout(80);
  must(await page.evaluate(() => document.querySelector('#cvw > svg').classList.contains('spot') && !!document.querySelector('#cvw > svg g.ser.hot[data-s="target"]')), 'no spotlight');
  await page.locator('#lg .xlg-i[data-k="target"]').click(); await page.waitForTimeout(80);
  must(await page.evaluate(() => document.querySelector('#cvw > svg g.ser[data-s="target"]').classList.contains('hid')), 'the hidden series still shows');
});

/* ---------- T: the table ---------- */
await step('T9 a header sorts (several keys, marks with their rank), the columns stay; the third click gives the default back', async () => {
  await open(1440); await chartReady();
  const edges = () => page.evaluate(() => [...document.querySelectorAll('#t thead th')].map(h => Math.round(h.getBoundingClientRect().left)));
  const e0 = await edges(), first = () => page.locator('#t tbody tr[data-k]').first().getAttribute('data-k');
  const f0 = await first();
  await page.locator('#t th[data-k="val"]').click(); await page.waitForTimeout(150);
  const vals = await page.evaluate(() => [...document.querySelectorAll('#t tbody tr[data-k]')].slice(0, 5).map(r => r.cells[12].innerText));
  must(/▼/.test(await page.locator('#t th[data-k="val"]').innerText()), 'no ▼ on the sorted column');
  await page.locator('#t th[data-k="tk"]').click(); await page.waitForTimeout(150);
  must(/▼1/.test(await page.locator('#t th[data-k="val"]').innerText()) && /▲2/.test(await page.locator('#t th[data-k="tk"]').innerText()), 'no ranked marks with two keys');
  must(/Ranked by/.test(await page.locator('#tSort').innerText()), 'no "Ranked by" line');
  must(JSON.stringify(await edges()) === JSON.stringify(e0), 'a sort moved the columns');
  await page.locator('#t th[data-k="tk"]').click(); await page.locator('#t th[data-k="tk"]').click(); await page.locator('#t th[data-k="val"]').click(); await page.locator('#t th[data-k="val"]').click(); await page.waitForTimeout(150);
  must(await first() === f0, 'the default order did not come back');
  must(vals.length === 5, 'no rows');
});
await step('T11 the table is one Tab stop; ↓ moves to the next row and draws it', async () => {
  await open(1440); await chartReady();
  await page.locator('#q').focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  const isRow = () => page.evaluate(() => document.activeElement?.tagName === 'TR');
  for (let i = 0; i < 20 && !(await isRow()); i++) await page.keyboard.press('Tab');
  must(await isRow(), 'Tab never reached the table');
  const t0 = await page.locator('#cT').innerText();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await chartReady(); await page.waitForTimeout(200);
  must(await page.evaluate(() => document.activeElement?.closest('tbody') && [...document.querySelectorAll('#t tbody tr[data-k]')].indexOf(document.activeElement) === 2), 'two ↓ did not reach the third row');
  must(await page.locator('#cT').innerText() !== t0 && await page.locator('#t tbody tr.on').count() === 1, 'the row reached is not drawn and marked');
  await page.keyboard.press('Tab');
  must(!(await isRow()), 'the next Tab stayed in the table');
});
await step('P1 a row selected redraws two rows\' marks only (node identity) and draws within 100 ms; a filter within 250 ms', async () => {
  await open(1440); await chartReady();
  await page.evaluate(() => { const t = document.getElementById('t'); t.__mark = 1; document.querySelectorAll('#t tbody tr[data-k]').forEach((r, i) => (r.__i = i)) });
  const ms = await timed(() => (document.querySelectorAll('#t tbody tr[data-k]')[4]).click());
  must(ms <= 100, `a row selected took ${ms.toFixed(0)} ms`);
  must(await page.evaluate(() => [...document.querySelectorAll('#t tbody tr[data-k]')].every((r, i) => r.__i === i)), 'the selection rebuilt the rows');
  await chartReady();
  const f = await timed(() => document.querySelector('#fDir button[data-v="bull"]').click());
  must(f <= 250, `the Direction filter took ${f.toFixed(0)} ms`);
  const s = await timed(() => document.querySelector('#t th[data-k="c"]').click());
  must(s <= 100, `a sort took ${s.toFixed(0)} ms`);
  must(await page.evaluate(() => document.querySelectorAll('#t tbody tr[data-k]').length) <= 120, 'over 160 rows and every row drawn (PAGE_PERFORMANCE rule 4)');
  note.push(`P1: a row selected ${ms.toFixed(0)} ms, the Direction filter ${f.toFixed(0)} ms, a sort ${s.toFixed(0)} ms (to the second frame)`);
});

/* ---------- H: Patterns × timeframe ---------- */
await step('H1 the families open on a click and with Expand all; a count filters the table; a head sorts', async () => {
  await open(1440); await chartReady();
  const subs = () => page.locator('#mx tr.sub').count();
  must(await page.locator('#mx tr.fr.open').count() >= 1, 'no family opened at first');
  await page.locator('#mxAll').click(); await page.waitForTimeout(100);
  must(await page.locator('#mx tr.fr.open').count() === 7 && await subs() === 18 && /Collapse all/.test(await page.locator('#mxAll').innerText()), 'Expand all did not open every family');
  await page.locator('#mxAll').click(); await page.waitForTimeout(100);
  must(await subs() === 0, 'Collapse all left a family open');
  await page.locator('#mx th[data-fam="0"]').click(); await page.waitForTimeout(100);
  must(await subs() === 3, 'a click did not open Flag and pennant');
  const cell = page.locator('#mx td[data-cell^="bullish_tight_flag|1D"]');
  if (await cell.count()) {
    const n = +(await cell.innerText()); await cell.click(); await page.waitForTimeout(200);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#t tbody tr[data-k]')].map(r => r.cells[1].innerText + '|' + r.cells[2].innerText));
    must(rows.length > 0 && rows.every(r => r.startsWith('1D|') && /Bullish Tight Flag/.test(r)), `the count did not filter the table ${rows.slice(0, 3)}`);
    must(/^\d/.test(await page.locator('#tS').innerText()) && (await page.locator('#tS').innerText()).startsWith(String(n)), 'the table count is not the tile\'s');
    await cell.click(); await page.waitForTimeout(200);
  }
  await page.locator('#mx th[data-sk="1D|1"]').click(); await page.waitForTimeout(100);
  must(/▼/.test(await page.locator('#mx th[data-sk="1D|1"]').innerText()) && !(await page.locator('#mSort').isHidden()), 'the heatmap head did not sort');
  const heads = await page.evaluate(() => { const t = document.querySelector('#mx thead tr.tf th'); return getComputedStyle(t).boxShadow });
  must(/inset/.test(heads), 'the heatmap head has no line on top');
});

/* ---------- S: the screen, the settings ---------- */
await step('S1 the Screen toggles, Alt+S and the progress in the Screen button; the screen asks the timeframes chosen', async () => {
  await open(1440, 'light', { set: 'polls=3' }); await chartReady();
  await page.locator('[data-sc="1h"]').click();
  must(await page.locator('#bScr').evaluate(b => b.classList.contains('ready')), 'the Screen button is not ready after a change');
  await page.keyboard.press('Alt+s');
  await page.waitForFunction(() => /Screening \d+%/.test(document.getElementById('bScrT').textContent), null, { timeout: 3000 });
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen', null, { timeout: 8000 });
  const a = await asks(), last = a.bodies[a.bodies.length - 1];
  must(JSON.stringify(last.timeframes) === JSON.stringify(['1h', '4h', '1D']) && last.profile === 'strict', `asked ${JSON.stringify(last)}`);
  must(!(await page.locator('#fTf button[data-v="1h"]').isDisabled()), '1h is still off in the heatmap after its screen');
  await noSideways();
});
await step('S2 the settings dialog: Strict or Loose, the fixed facts, Esc, the focus back; Loose asks the loose profile', async () => {
  await open(1440); await chartReady();
  await page.locator('#bSet').click(); must(await page.locator('#dlg').isVisible(), 'no dialog');
  const facts = await page.locator('#dlg').innerText();
  for (const f of ['2 · 3 · 5 · 8', '1 close', '60 bars', 'Bollinger']) must(facts.includes(f), `the dialog does not state ${f}`);
  await page.keyboard.press('Escape'); must(await page.locator('#dlg').isHidden(), 'Esc did not close it');
  must(await page.evaluate(() => document.activeElement?.id === 'bSet'), 'the focus did not come back');
  await page.locator('#bSet').click(); await page.locator('#pProf button[data-v="loose"]').click(); await page.locator('#dlgS').click();
  must(await page.locator('#bScr').evaluate(b => b.classList.contains('ready')), 'Save did not ask for a new screen');
  await page.locator('#bScr').click(); await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen', null, { timeout: 8000 });
  const a = await asks(); must(a.bodies[a.bodies.length - 1].profile === 'loose', 'the screen did not ask the loose profile');
});
await step('S3 a timeframe the publication does not serve: the refusal names it, the last screen stays', async () => {
  await open(1440, 'light', { set: 'unavailable=1h', expect: [/status of 400/] }); await chartReady();
  const n0 = await page.locator('#tS').innerText();
  await page.locator('[data-sc="1h"]').click(); await page.locator('#bScr').click(); await page.waitForTimeout(600);
  must(/1h bars are not in the latest publication/.test(await page.locator('#toast').innerText()), 'no refusal shown');
  must(await page.locator('#tS').innerText() === n0, 'the last screen was dropped');
});
await step('S4 the service down at the first screen: the page says so and how to go on', async () => {
  await open(1440, 'light', { set: 'fail=1', expect: [/status of 503/] });
  must(/did not answer/.test(await page.locator('#tF').innerText()) && /Press Screen to try again/.test(await page.locator('#tF').innerText()), 'no message in the table');
  must(/did not answer/.test(await page.locator('#cMsg').innerText()), 'no message in the chart');
});

for (const s of done) console.log(s);
for (const s of note) console.log('note ' + s);
console.log(fails.length ? `\n${fails.length} FAILED:\n${fails.join('\n')}` : `\nall ${done.length} steps passed`);
await ctx?.close(); await browser.close(); local.srv.close();
process.exit(fails.length ? 1 : 0);
