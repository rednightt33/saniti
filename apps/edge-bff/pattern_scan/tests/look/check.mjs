/* EXEC-CHART-PATTERNS F3, the look and interaction check of the Pattern Scan page, as the Leaderboard's
   (leaderboard/tests/look/check.mjs): browser steps on the production build (`npm run build`) served by tests/look/serve.mjs
   with edge-bff's routes on a made-up market of the production's size (PAGE_PERFORMANCE rule 5: 900 stocks; the publication
   lists about 912), at 1440, 1152, 390 and 360 px and dark: no sideways scroll, no console error, Inter loaded; the table's
   equal gaps (T1, the median row's gaps within 1 px) and whole rows (T2, the table and the heatmap), its sort (T9) and its one
   Tab stop (T11); the chart's crosshair and chips (C1), zoom (C2), the open right edge (at least 3 bars kept), Reset and the
   axes' double-click (C5), the first view the user set (C0, D5: about a quarter of the width, at least 60 candles of history),
   the badges never over each other or a point's label (C10); the
   heatmap's families, counts and sort; the Screen button's progress, Alt+S, the settings dialog; the PAGE_PERFORMANCE
   guards (a view change ≤ 100 ms, a filter the page holds ≤ 250 ms, node identity on a selection).
   Mockup v9 (the user's go 2026-12-18: "Go bangun semuanya"), measured: the default view on every candle of its dates and
   every point with 10 % of room (R1, PS-R1/PS-R7); the pole's start dragged, snapped, its chip and target at 0.8 of the
   pole's change, kept, [ and ] (P2, PS-R2, CP69 B); the chart's menu by right-click, Shift+F10 and a held touch, its keys,
   Reset chart view and Reset to EDGE target, no Reset zoom button (M1, PS-R4); the Candles switch mapping the points to the
   candle holding their low or high, its note, a locked timeframe (CS1, LK1, PS-R5, CP70 B); a row clicked or Enter
   bringing the chart into view while the arrow keys keep the page (RV1, PS-R6); the heatmap's counts and names filtering
   the table (H2, PS-R9); "In play" (ST1, PS-R10); no default-order line (SO1, PS-R11); a row's own texts while its bars
   load or are refused (TX1).
   The user 2026-12-18 ("Ok semua. Jalankan"): every timeframe, 15m with them, on when the page opens and asked of the stored
   results and the first screen (S1, PS-R14); a heatmap count or a filter keeps the page and the control where they were on
   the screen, the held height given back as the page scrolls up (B1, PS-B1); the chart's glides frame by frame: several
   frames, the same svg, nothing measured while the view moves, each frame within one 60 Hz frame at a 4x slower processor,
   the crosshair's chips back at rest, reduced motion at once, nothing running at rest (G1, PS-B2, CHART_INTERACTIONS C15).
   The user 2026-12-18: a timeframe the publication does not serve is left out and the others screened, the heatmap's note,
   the toast and its toggle saying so (S3, CP76: "Diubah: halaman tetap memindai timeframe yang tersedia"); every head of the
   table on one line and whole, sorted too, the columns fitting the box at 1440 and 1152 (HD1, T1), and each control row
   breaking only between whole groups with its lines on one left edge at every laptop width, as a screen and as a page, and
   on the phones (KR1; CP77: "Diperbaiki sekarang"; KNOWN SLOP KS-01, KS-36, UI_TABLES_LAYOUT L9).
   EXEC-REFINE-23DEC (the user 2026-12-23): the first view on every timeframe, a short pattern's too, and the resets giving it
   back (C0, C0b, D5), a level's badge clear of the candles where a free place is (C10b), the same glide budget on a daily
   pattern drawn on 15m candles, thousands of them (G2); Select all and Only one over the Pattern menu's list, in view
   while it scrolls, first by the keyboard (PM2, D6).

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
/** the Stage menu opened and one choice taken (CP245) */
const pickStage = async v => { await page.click('#fStB'); await page.click(`#fSt [data-st="${v}"]`) };
const set = q => fetch(`${ORIGIN}/__set?${q}`).then(r => r.json());
const asks = () => fetch(`${ORIGIN}/__asks`).then(r => r.json());
/* the shell's rail takes 56 px of a desktop window (the page is its frame) */
async function open(w = 1440, theme = 'light', o = {}) {
  await ctx?.close();
  await set('fail=0&polls=2&unavailable=&lost=0&barsfail=0&barsdelay=0&stored=1&stale=&packs=1&packdelay=0&locked=' + (o.keep ? '' : '&reset=1'));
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
/* the list beside the chart shows the columns its width holds; every column is in "All columns", EDGE's one window */
const allCols = async () => { await page.locator('#bAll').click(); await page.waitForSelector('.allc table tbody tr[data-k]', { timeout: 4000 }); await page.waitForTimeout(150) };
/* the timeframe filter: buttons where the list's head has the room, else a list */
const pickTf = async k => { if (await page.locator('#fTfS').isVisible()) await page.selectOption('#fTfS', k); else await page.locator(`#fTf button[data-v="${k}"]`).click(); await page.waitForTimeout(150) };
const tfOff = k => page.evaluate(v => document.querySelector(`#fTf button[data-v="${v}"]`).disabled && document.querySelector(`#fTfS option[value="${v}"]`).disabled, k);
const headKeys = (sel = '#t') => page.evaluate(q => [...document.querySelectorAll(q + ' thead th')].map(h => h.dataset.k), sel);
const view = () => page.evaluate(() => { const h = document.getElementById('cvw'); const [x0, x1, y0, y1] = (h.dataset.view || '').split(',').map(Number); return { x0, x1, y0, y1, last: +h.dataset.last, auto: h.dataset.auto === '1' } });
/* the same with the newest bar as 0: the dates drawn, whatever candles stand before them (CP241: the whole history comes once the pointer is on the chart) */
const viewR = async () => { const v = await view(); return { ...v, x0: v.x0 - v.last, x1: v.x1 - v.last, last: 0 } };
const plot = () => page.evaluate(() => { const h = document.getElementById('cvw'), s = h.querySelector(':scope > svg'), r = s.getBoundingClientRect(), b = (h.dataset.plot || '').split(',').map(Number); return { left: r.left, top: r.top, L: b[0], R: b[1], T: b[2], B: b[3] } });
const timed = (fn) => page.evaluate(async src => { const t0 = performance.now(); (0, eval)(src); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0 }, `(${fn})()`);

/* T1 and T2 measured from the rendered page: the ink of each cell (its text and small graphics), the median row's gaps */
const tableFit = () => page.evaluate(() => {
  const tw = document.getElementById('tw'), t = document.getElementById('t'), rows = [...t.tBodies[0].rows].filter(r => !r.classList.contains('vsp'));
  // a text cut with "…" is measured as shown, by its box (UI_TABLES_LAYOUT T1)
  const rg = document.createRange(), cut = e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis';
  const ink = el => { let lo = Infinity, hi = -Infinity; const add = q => { if (q.width > 0) { lo = Math.min(lo, q.left); hi = Math.max(hi, q.right) } };
    const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) { if (c.textContent.trim()) { rg.selectNodeContents(c); add(rg.getBoundingClientRect()) } } else if (c.nodeType === 1) { if (c.matches('svg,.slg,.tag,.pb>i,.qd') || cut(c)) add(c.getBoundingClientRect()); else walk(c) } } };
    walk(el);
    // a text the cell cuts by its own box (a pattern's name at a narrow width, CP77) is measured as shown
    const b = el.getBoundingClientRect(), s = getComputedStyle(el); if (s.overflowX !== 'visible') { lo = Math.max(lo, b.left + parseFloat(s.paddingLeft)); hi = Math.min(hi, b.right - parseFloat(s.paddingRight)) }
    return hi > lo ? [lo, hi] : null };
  const head = [...t.tHead.rows[0].cells], left = head.map(h => h.classList.contains('l')), n = head.length;
  const widths = [...Array(n)].map((_, c) => rows.slice(0, 200).map(r => { const k = ink(r.cells[c]); return k ? k[1] - k[0] : 0 }).sort((a, b) => a - b));
  const med = widths.map(v => (v.length % 2 ? v[v.length >> 1] : (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2));
  const cells = [...rows[0].cells].map(c => { const b = c.getBoundingClientRect(), s = getComputedStyle(c); return [b.left + parseFloat(s.paddingLeft), b.right - parseFloat(s.paddingRight)] });
  const box = cells.map(([a, b], c) => (left[c] ? [a, a + med[c]] : [b - med[c], b]));
  const owner = c => (!left[c + 1] ? c + 1 : left[c] ? c : -1);
  const gaps = [...Array(n - 1)].map((_, c) => box[c + 1][0] - box[c][1]).filter((_, c) => owner(c) >= 0);
  /* a column whose head (on one line in a sorted head's weight, with the room of the widest sort mark " ▼3" as drawn, T9,
     CP77) is wider than its figures: the gap it owns is set by its head and cannot be narrower */
  const cx = document.createElement('canvas').getContext('2d'), pr = document.createElement('span'); pr.className = 'ar'; pr.style.fontWeight = '600'; pr.textContent = '▼3'; head[0].appendChild(pr);
  const mark = pr.getBoundingClientRect().width + parseFloat(getComputedStyle(pr).marginLeft); pr.remove();
  const headSet = [...Array(n - 1)].map((_, c) => { const o = owner(c); if (o < 0) return null; const h = head[o], f = getComputedStyle(h);
    cx.font = `${f.fontStyle} 600 ${f.fontSize} ${f.fontFamily}`;
    return cx.measureText(h.firstChild.textContent).width + mark > Math.max(...widths[o]) + 0.5 }).filter(x => x !== null);
  // T2: the last row in view ends on the list's foot (the list scrolled to its top)
  const foot = tw.getBoundingClientRect().top + tw.clientTop + tw.clientHeight, bottoms = rows.map(r => r.getBoundingClientRect().bottom).filter(b => b <= foot + 0.5);
  const lvl = Math.min(...gaps), wide = gaps.map((g, i) => (g > lvl + 1 ? i : -1)).filter(i => i >= 0);
  /* a wider gap took none of the free width (the fit's extras): its column's head, or its widest figure against its median
     (T1: every column at least as wide as its widest cell), sets it */
  const ex = (tw.dataset.ex || '').split(',').map(Number), owners = [...Array(n - 1)].map((_, c) => owner(c)).filter(o => o >= 0);
  return { eq: tw.dataset.eq, fits: tw.dataset.fits, sw: tw.scrollWidth, cw: tw.clientWidth, gaps, spread: Math.max(...gaps) - lvl, wideByHead: wide.every(i => headSet[i] || !(ex[owners[i]] > 0.5)), wide, cut: foot - Math.max(...bottoms), n: rows.length, scrolls: tw.scrollHeight > tw.clientHeight };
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
    /* CP239 (the user 2026-12-26: "user itu harus scroll down enough ke table ... bolak-balik"): the list beside the chart, the
       heatmap under it, all of them in the window without a scroll; on a phone the chart, the list, then the heatmap */
    const q = await page.evaluate(() => { const b = s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }; const tw = b('#tw');
      return { c: b('.chartc'), h: b('.heatc'), t: b('.tabc'), rows: [...document.querySelectorAll('#t tbody tr[data-k]')].filter(x => { const k = x.getBoundingClientRect(); return k.top >= tw.t - 1 && k.bottom <= Math.min(tw.b, innerHeight) + 1 }).length, over: document.documentElement.scrollHeight - innerHeight } });
    if (w >= 1000) must(q.t.l >= q.c.r && Math.abs(q.t.t - q.c.t) < 1 && q.h.t >= q.c.b && q.h.r <= q.t.l && Math.abs(q.h.b - q.t.b) < 1.5 && q.rows >= 11 && q.over <= 1, `the parts are not side by side in the window: ${JSON.stringify(q)}`);
    else must(q.t.t >= q.c.b && q.h.t >= q.t.b, `on a phone the order is not chart, list, heatmap: ${JSON.stringify(q)}`);
  });
  await step(`T1 ${w} ${theme}: the table's median row has equal gaps; T2 whole rows (table and heatmap)`, async () => {
    const f = await tableFit();
    // equal within 1 px where the width holds them; narrower, every gap the free width reached is equal and a wider one is
    // set by its column's head or its widest figure (heads wider than their figures with the sort mark's room: Close, Breakout,
    // Fails at, Age at 1440; Value's widest figure), CP77
    // CP77 (the user 2026-12-18: "Diperbaiki sekarang"): at 1440 and 1152 the columns fit the box, no sideways scroll (T1, T2)
    if (w >= 1000) must(f.fits === '1' && f.sw <= f.cw + 1, `${w}: the columns are wider than the box (${f.sw} > ${f.cw} px): the table scrolls sideways`);
    if (f.eq === '1') must(f.spread <= 1, `gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')}`);
    else if (f.fits === '0') note.push(`T1 ${w}: the columns are wider than the box (the table scrolls sideways inside it); gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')}`);
    else { must(f.wideByHead, `gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')}: a wider gap that took free width`); note.push(`T1 ${w}: gaps ${f.gaps.map(g => g.toFixed(1)).join(' ')} (the wider ones set by their heads or widest figures)`) }
    must(f.scrolls && Math.abs(f.cut) <= 0.5, `the table's last row is cut by ${f.cut.toFixed(2)} px`);
    const h = await heatFit(); if (h.scrolls) must(Math.abs(h.cut) <= 0.5, `the heatmap's last row is cut by ${h.cut.toFixed(2)} px`);
  });
}

/* ---------- CP77 (the user 2026-12-18: "Diperbaiki sekarang"; KNOWN SLOP KS-01, KS-36; UI_TABLES_LAYOUT L9, T1) ---------- */
/* the laptop widths of L5 (1152 to 1536 px in 32 px steps, 1280 and 1366), as screens (the shell's 56 px rail taken off, as
   every step here opens the page) and as the page's own width (the probe's), and the phones */
const LAPTOP = [...new Set([...Array.from({ length: 13 }, (_, k) => 1152 + 32 * k), 1280, 1366])].sort((a, b) => a - b);
const PAGE_WIDTHS = [...LAPTOP.map(w => w - 56), ...LAPTOP, 390, 360];
/** each head's text on one line and whole (not cut), and its line count */
const headLines = () => page.evaluate(() => [...document.querySelectorAll('#t thead th')].map(h => {
  const rg = document.createRange(); rg.selectNodeContents(h.firstChild);
  // the head whole inside its cell; its sort mark in the room after it (T9; UD540 A), clear of the next head, over no ground but
  // the row's, inside the table
  const q = rg.getBoundingClientRect(), b = h.getBoundingClientRect(), m = h.querySelector('.ar'), k = m?.textContent ? m.getBoundingClientRect() : null, nx = h.nextElementSibling;
  let end = document.querySelector('#t').getBoundingClientRect().right; if (nx) { const r2 = document.createRange(); r2.selectNodeContents(nx.firstChild); end = r2.getBoundingClientRect().left }
  const over = k && document.elementsFromPoint(k.right - 1.5, k.top + k.height / 2)[0], lid = over && over !== m && over !== h && !['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(over).backgroundColor);
  return { t: h.firstChild.textContent, lines: new Set([...rg.getClientRects()].filter(x => x.width).map(x => Math.round(x.top))).size, cut: Math.max(q.right - b.right, b.left - q.left, k ? k.right + 1 - end : 0, k ? q.right - k.left : 0, lid ? 99 : 0), h: b.height };
}));
await step('HD1 every head of the table on one line and whole (KS-01, CP77): 1440, 1152 and the laptop widths, 390, 360, dark; three columns sorted, each mark beside its head with the head whole', async () => {
  await open(1440); await chartReady();
  for (const w of PAGE_WIDTHS) {
    await page.setViewportSize({ width: w, height: w > 500 ? 900 : 844 }); await page.waitForTimeout(120);
    const hs = await headLines(), bad = hs.filter(x => x.lines !== 1 || x.cut > 0.5);
    must(!bad.length, `page ${w} px: heads not on one line or cut: ${JSON.stringify(bad)}`);
  }
  for (const [w, theme] of [[1440, 'light'], [1152, 'light'], [390, 'light'], [1152, 'dark']]) {
    await open(w, theme); await chartReady();
    const ks = ['stage', 'tob', 'tot'];
    for (const k of ks) { await page.locator(`#t th[data-k="${k}"]`).click(); await page.waitForTimeout(80) }
    const hs = await headLines(), bad = hs.filter(x => x.lines !== 1 || x.cut > 0.5);
    must(!bad.length, `${w} ${theme}, sorted by three columns: heads not on one line or cut: ${JSON.stringify(bad)}`);
    must(/[▼▲]1/.test(await page.locator(`#t th[data-k="${ks[0]}"]`).innerText()) && /[▼▲]3/.test(await page.locator(`#t th[data-k="${ks[2]}"]`).innerText()), 'no ranked marks');
  }
  /* every column, in the window: whole heads where they fit, else the shorter ones, whose whole names their titles say; in the list
     the columns come with its width (CP239), the brief heads told apart ("To break", "To target") */
  const WHOLE = [['tob', 'To breakout', 'To go'], ['tot', 'To target', 'To go'], ['i', 'Invalidation', 'Fails at'], ['age', 'Age bars', 'Age'], ['val', 'Value 20D', 'Value'], ['rvol', 'Volume ÷ 20 bars', 'Vol']];
  const heads = q => page.evaluate(sel => Object.fromEntries([...document.querySelectorAll(sel + ' thead th')].map(h => [h.dataset.k, [h.firstChild.textContent, h.title]])), q);
  for (const w of [1864, 1384, 1096]) {
    await open(1440); await chartReady(); await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200);
    const list = await headKeys(); must(list.slice(0, 4).join() === 'tk,tf,pat,stage' && list.includes('tob') && list.includes('tot'), `page ${w}: the list's columns ${list}`);
    if (w === 1864) must(list.length >= 9, `page ${w}: a wide list shows ${list.length} columns`); if (w === 1096) must(list.length === 6, `page ${w}: the narrow list shows ${list.length} columns`);
    const lh = await heads('#t'); must(lh.tob[0] !== lh.tot[0], `page ${w}: two heads read "${lh.tob[0]}"`);
    await allCols(); const hs = await heads('.allc table'), fit = await page.evaluate(() => { const b = document.querySelector('.allc .tw'); return b.scrollWidth - b.clientWidth });
    must(Object.keys(hs).length === 14 && fit <= 1, `page ${w}: the window shows ${Object.keys(hs).length} columns, ${fit} px too wide`);
    for (const [k, whole, brief] of WHOLE) must((hs[k][0] === whole || hs[k][0] === brief) && hs[k][1].startsWith(whole + ': '), `page ${w}: the window's ${k} head: ${JSON.stringify(hs[k])}`);
    // every cell whole but the longest pattern name, whose title says it ("15m" read "1…": the window measured its columns while it opened at 99 % of its size, ERRORS M1423), and the list to the window's foot
    const cutIn = q => page.evaluate(sel => [...document.querySelectorAll(sel + ' tbody tr[data-k]:not(.vsp) td')].filter(td => td.scrollWidth > td.clientWidth + 0.5 && !(td.cellIndex === 2 && (td.title || td.closest('tr').title || td.querySelector('[title]')?.title || '').includes(td.innerText.trim().split('\n')[0]))).map(td => `${td.closest('tr').dataset.k.split('|')[0]} ${td.innerText.trim().slice(0, 14)}`).slice(0, 5), q);
    must(!(await cutIn('.allc')).length && !(await cutIn('#t')).length, `page ${w}: cells cut: in the window ${await cutIn('.allc')}; in the list ${await cutIn('#t')}`);
    const under = await page.evaluate(() => document.querySelector('.allc .xw-b').getBoundingClientRect().bottom - document.querySelector('.allc .ft').getBoundingClientRect().bottom); must(Math.abs(under) <= 2, `page ${w}: ${under.toFixed(0)} px blank under the window's notes`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150); must(!(await page.locator('.allc').count()) && await page.evaluate(() => document.activeElement?.id === 'bAll'), `page ${w}: Esc did not close the window and give the focus back`);
  }
});
/* KS-36 as the probe measures it (docs/known-slop/probe/measure.mjs): a control row's lines of its children (a child shown
   with display:contents counts as its own children), each line's left edge, the controls on it */
const ROWS = { 'chart title': '#cH', 'legend and Candles': '.lgrow', 'heatmap title': '.heatc > .ph',
  'table title': '.ph.tbh', 'filters': '#tfl', 'Direction group': '#fDir', 'Profile group': '#fProf', 'Screen toggles': '.scope', 'header actions': '.head .actions' };
const rowLines = () => page.evaluate(rows => Object.fromEntries(Object.entries(rows).map(([name, sel]) => {
  const el = document.querySelector(sel); if (!el || !el.offsetWidth) return [name, null];
  const s = getComputedStyle(el), flat = k => (getComputedStyle(k).display === 'contents' ? [...k.children].flatMap(flat) : [k]);
  const kids = [...el.children].flatMap(flat).filter(k => { const r = k.getBoundingClientRect(), t = getComputedStyle(k); return r.width > 0 && r.height > 0 && !/^(absolute|fixed)$/.test(t.position) && t.visibility !== 'hidden' });
  const q = kids.map(k => ({ k, r: k.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top), lines = [];
  for (const x of q) { const l = lines.find(l => x.r.top < l.bottom - 1 && l.top < x.r.bottom - 1);
    if (l) { l.items.push(x); l.left = Math.min(l.left, x.r.left); l.right = Math.max(l.right, x.r.right); l.top = Math.min(l.top, x.r.top); l.bottom = Math.max(l.bottom, x.r.bottom) }
    else lines.push({ items: [x], top: x.r.top, bottom: x.r.bottom, left: x.r.left, right: x.r.right }) }
  const ctl = k => (k.matches('button,select,input') ? [k] : [...k.querySelectorAll('button,select,input')]).filter(c => c.offsetWidth);
  return [name, { column: s.flexDirection.startsWith('column'), lines: lines.map(l => ({ left: +l.left.toFixed(1), right: +l.right.toFixed(1), what: l.items.map(x => x.k.id || (typeof x.k.className === 'string' && x.k.className.split(' ')[0]) || x.k.tagName.toLowerCase()).join('+'), ctl: l.items.reduce((a, x) => a + ctl(x.k).length, 0), reset: l.items.some(x => x.k.id === 'fReset' || !!x.k.querySelector('#fReset')) })) }];
})), ROWS);
await step('KR1 each control row breaks only between whole groups and its lines share one left edge (KS-36, L9, CP77): the chart\'s title row, the legend and Candles, the heatmap\'s title and filters, the table\'s title, the filters over it and their groups, the header; every laptop width as a screen and as the page, 390, 360, dark', async () => {
  const fails = [];
  const check = (w, theme) => rowLines().then(R => { for (const [name, r] of Object.entries(R)) {
    if (!r) { fails.push(`${theme} ${w}: ${name}: not on the page`); continue }
    const off = Math.max(...r.lines.map(l => Math.abs(l.left - r.lines[0].left)));
    if (off > 1.5) fails.push(`${theme} ${w}: ${name}: lines from different edges (${off.toFixed(1)} px): ${r.lines.map(l => `${l.what}@${l.left}`).join(' / ')}`);
    // a group of controls (a label and its control, a segmented control) is never split across lines
    if (/group|Screen toggles/.test(name) && !r.column && r.lines.length > 1) fails.push(`${theme} ${w}: ${name} split over ${r.lines.length} lines`);
    // Reset never alone on a line of its own (it went to a second line by itself at a 1152 px screen)
    const rl = r.lines.find(l => l.reset); if (name === 'filters' && rl && rl.ctl < 2) fails.push(`${theme} ${w}: Reset alone on a line: ${r.lines.map(l => l.what).join(' / ')}`);
  } });
  await open(1440); await chartReady();
  for (const w of PAGE_WIDTHS) { await page.setViewportSize({ width: w, height: w > 500 ? 900 : 844 }); await page.waitForTimeout(150); await check(w, 'light') }
  await open(1440, 'dark'); await chartReady();
  for (const w of [1096, 1152, 1384, 1440, 390, 360]) { await page.setViewportSize({ width: w, height: w > 500 ? 900 : 844 }); await page.waitForTimeout(150); await check(w, 'dark') }
  // E4-7 (check round 2026-12-26): the filters that leave Reset the only one without room
  await page.setViewportSize({ width: 1384, height: 900 }); await pickStage('reached'); await page.locator('#fTgt').selectOption({ index: 1 }).catch(() => {});
  for (const w of [1384, 1320, 1256, 1192, 1128, 1096, 390]) { await page.setViewportSize({ width: w, height: w > 500 ? 900 : 844 }); await page.waitForTimeout(150); await check(`${w} reached, to target`, 'dark') }
  await page.locator('#fReset').click(); await page.waitForTimeout(100);
  // every row of the table chosen in turn at the narrowest laptop screen: the chart's title row keeps its rule with each title
  await page.setViewportSize({ width: 1096, height: 900 }); await page.waitForTimeout(150);
  for (let i = 0; i < 8; i++) { await page.locator('#t tbody tr[data-k]').nth(i).click(); await page.waitForTimeout(120); await check(`1096 row ${i}`, 'dark') }
  must(!fails.length, `${fails.length} rows: ${fails.slice(0, 6).join(' | ')}`);
  // the legend and the Candles switch: on one line on a laptop (the switch at the right of the legend's first line)
  await page.setViewportSize({ width: 1096, height: 900 }); await page.waitForTimeout(150);
  const lg = await page.evaluate(() => { const a = document.getElementById('lg').getBoundingClientRect(), b = document.querySelector('.ctfw').getBoundingClientRect(); return { lgTop: a.top, lgBottom: a.bottom, swTop: b.top, swLeft: b.left, lgRight: a.right } });
  must(lg.swTop < lg.lgBottom && lg.swLeft >= lg.lgRight - 1, `the Candles switch is not beside the legend at 1096: ${JSON.stringify(lg)}`);
});

/* ---------- the patterns of the fixture the steps pick ---------- */
const M = local.M;
const num = t => +String(t).replace(/[^\d.]/g, '');
// a 1D bullish tight flag of the strict screen, active, whose stock has no 15m pattern (its 15m candles are made from its daily)
// the page's stored results when it opens: every timeframe, 15m with them (PS-R14)
const SCREEN = M.result(['15m', '1h', '4h', '1D']).patterns;
const TFL = SCREEN.find(r => r.tf === '1D' && r.type === 'bullish_tight_flag' && ['awaiting', 'confirmed'].includes(r.stage) && !M.rows.some(x => x.ticker === r.ticker && x.tf === '15m')
  && M.bars(r.ticker, '15m').t[0] > r.anchors[0].t);
const keyOf = r => `${r.ticker}|${r.tf}|${r.id}`;
/** Liquidity on Any (the page opens on 1B, CP245): a step that names a pattern of the fixture finds it whatever its stock trades */
const anyLiq = () => page.evaluate(() => { const l = document.getElementById('fLiq'); if (l.value !== 'all') { l.value = 'all'; l.dispatchEvent(new Event('change', { bubbles: true })) } });
async function pick(r) {
  await anyLiq();
  await page.locator('#q').fill(r.ticker); await page.waitForTimeout(150);
  await page.locator(`#t tbody tr[data-k="${keyOf(r)}"]`).click(); await chartReady(); await settle(150);
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(100);
}
/* D5 (EXEC-REFINE-23DEC, UD516; the user 2026-12-23: "B: Pola mengisi sekitar seperempat lebar chart, minimal 60 candle
   sejarah"; "struktur jelas dan user tidak perlu zoom out lagi") */
/** a pattern on its bars: its first bar counted back from the newest one, and its length, its start to its last point */
const lengthOf = (r, tf = r.tf, m = M) => { const t = m.bars(r.ticker, tf).t, pts = [r.t_start, ...r.anchors.filter(a => a.role !== 'lead_in').map(a => a.t)].map(k => t.indexOf(k)), n = t.length - 1; return { first: n - Math.min(...pts), len: Math.max(...pts) - Math.min(...pts) } };
/** the short pattern of the fixture (the user's example: AADI on 1D, a tight flag of 4 bars) */
const SHORT = M.rows.find(r => r.tf === '1D' && r.type === 'bearish_tight_flag' && r.stage === 'awaiting' && lengthOf(r).len <= 5);

/* ---------- C: the chart ---------- */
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
/* D5: the badges over the candles of the view as drawn (each candle's high to its low) */
const badgeOver = () => page.evaluate(() => {
  const s = document.querySelector('#cvw > svg'), wicks = [...s.querySelectorAll(':scope > g[clip-path] > path')].slice(0, 4).filter((_, i) => i % 2 === 0)
    .flatMap(p => [...(p.getAttribute('d') || '').matchAll(/M([\d.-]+) ([\d.-]+)V([\d.-]+)/g)].map(m => [+m[1], Math.min(+m[2], +m[3]), Math.max(+m[2], +m[3])]));
  return [...s.querySelectorAll('g.bdg')].filter(g => { const q = g.querySelector('rect'), x = +q.getAttribute('x'), y = +q.getAttribute('y'), w = +q.getAttribute('width'); return wicks.some(([cx, a, b]) => cx > x && cx < x + w && a < y + 18 && b > y) }).map(g => g.textContent);
});
await step('C10b in the first view no badge lies over the candles (D5: "struktur jelas"; the first 25 patterns, every type and the short one at 1440), again after a zoom and Alt+R', async () => {
  await open(1440); await chartReady();
  const bad = []; let n = 0;
  for (let i = 0; i < 25; i++) { await page.locator('#t tbody tr[data-k]').nth(i).click(); await chartReady(); await page.waitForTimeout(40); n++; const b = await badgeOver(); if (b.length) bad.push(`row ${i}: ${b.join(', ')}`) }
  // every type the made-up screen holds, the cups' invalidation among them (ERRORS M1426)
  for (const t of new Set(SCREEN.map(r => r.type))) for (const q of SCREEN.filter(r => r.type === t && ['awaiting', 'confirmed'].includes(r.stage)).slice(0, /cup/.test(t) ? 8 : 2)) { await page.locator('#q').fill(q.ticker); await anyLiq(); const e = page.locator(`#t tbody tr[data-k="${keyOf(q)}"]`); if (!await e.count()) continue; await e.click(); await chartReady(); await page.waitForTimeout(40); n++; const b = await badgeOver(); if (b.length) bad.push(`${keyOf(q)}: ${b.join(', ')}`) }
  await pick(SHORT); { const b = await badgeOver(); if (b.length) bad.push(`the short pattern: ${b.join(', ')}`) }
  const p = await plot(); await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2); await page.mouse.wheel(0, -400); await settle(500); await page.keyboard.press('Alt+r'); await settle(700);
  { const b = await badgeOver(); if (b.length) bad.push(`the short pattern after Alt+R: ${b.join(', ')}`) }
  must(!bad.length, `${bad.length} of ${n + 2} views: ${bad.slice(0, 5).join(' | ')}`);
});
await step('C10c on a narrow chart too a badge lies over candles only when no place of the plot is free of them (1096 and 390 px, every type; check round 2026-12-26, E4-4)', async () => {
  // the badges over candles for which a place clear of the candles and of the other badges stands empty, scanned every 6 px
  const roomFor = () => page.evaluate(() => {
    const s = document.querySelector('#cvw > svg'), wicks = [...s.querySelectorAll(':scope > g[clip-path] > path')].slice(0, 4).filter((_, i) => i % 2 === 0)
      .flatMap(p => [...(p.getAttribute('d') || '').matchAll(/M([\d.-]+) ([\d.-]+)V([\d.-]+)/g)].map(m => [+m[1], Math.min(+m[2], +m[3]), Math.max(+m[2], +m[3])]));
    const clip = s.querySelector('clipPath rect'), [L, T, W, H] = ['x', 'y', 'width', 'height'].map(k => +clip.getAttribute(k)), B = [...s.querySelectorAll('g.bdg')].map(g => { const q = g.querySelector('rect'); return { t: g.textContent, b: ['x', 'y', 'width'].map(k => +q.getAttribute(k)) } });
    const names = [...s.querySelectorAll('text')].filter(t => !t.closest('g.bdg')).map(t => t.getBBox()).map(b => [b.x, b.y, b.x + b.width, b.y + b.height]);
    const on = (x, y, w) => wicks.some(([cx, a, b]) => cx > x - 1 && cx < x + w + 1 && a < y + 19 && b > y - 1);
    return B.filter(({ b: [x, y, w] }) => on(x, y, w)).map(({ t, b: [, , w] }) => { const occ = [...B.filter(o => o.t !== t).map(o => [o.b[0], o.b[1], o.b[0] + o.b[2], o.b[1] + 18]), ...names];
      for (let y = T + 6; y < T + H - 24; y += 6) for (let x = L + 10; x < L + W - w - 8; x += 6) if (!on(x, y, w) && !occ.some(o => o[0] < x + w + 4 && o[2] > x - 4 && o[1] < y + 21 && o[3] > y - 3)) return `${t} (free at ${x}, ${y})`; return null }).filter(Boolean) });
  const bad = []; let n = 0;
  for (const w of [1096, 390]) { await open(w); await chartReady();
    for (const t of new Set(SCREEN.map(r => r.type))) { const q = SCREEN.find(r => r.type === t && ['awaiting', 'confirmed'].includes(r.stage)); if (!q) continue;
      await page.locator('#q').fill(q.ticker); await anyLiq(); const e = page.locator(`#t tbody tr[data-k="${keyOf(q)}"]`); if (!await e.count()) continue; await e.first().click(); await chartReady(); await page.waitForTimeout(40); n++;
      const b = await roomFor(); if (b.length) bad.push(`${w} ${t}: ${b.join(', ')}`) } }
  must(n > 40 && !bad.length, `${bad.length} of ${n} charts: ${bad.slice(0, 5).join(' | ')}`);
});
await step('CB1 a continuation box draws its breakout line and no other solid line: the low the engine sends (box_low) is left out (CP204 (3), M1333); the invalidation keeps its dashed line, light and dark', async () => {
  const cw = SCREEN.filter(r => /^continuation_/.test(r.type) && r.lines.some(l => l.role === 'box_low') && ['awaiting', 'confirmed'].includes(r.stage)).slice(0, 4);
  must(cw.length >= 2, `the fixture holds ${cw.length} continuation boxes with a low`);
  const bad = [];
  for (const theme of ['light', 'dark']) { await open(1440, theme); await chartReady();
    for (const r of cw) { await pick(r);
      const g = await page.evaluate(() => { const q = s => [...document.querySelectorAll(`#cvw g[data-s=${s}] line`)]; return { solid: q('bound').filter(l => !l.getAttribute('stroke-dasharray')).length, inval: q('inval').length } });
      if (g.solid !== 1 || g.inval < 1) bad.push(`${theme} ${r.ticker} ${r.type}: ${JSON.stringify(g)}`) } }
  must(!bad.length, bad.join(' | '));
});
await step('CB2 a continuation\'s blue area covers its whole pause, from the pole\'s end to the breakout or the newest bar, between the breakout line and the far point; the head counts the same bars (CP209 (1), the user 2026-12-25)', async () => {
  const of = st => SCREEN.filter(r => /^continuation_/.test(r.type) && r.stage === st).slice(0, 2), rows = ['awaiting', 'confirmed', 'expired', 'failed'].flatMap(of), bad = [];
  must(of('awaiting').length === 2 && of('confirmed').length === 2, 'the fixture holds too few continuations');
  await open(1440); await chartReady();
  let n = 0;
  for (const r of rows) {
    if (!await pick(r).then(() => true, () => false)) continue; n++;
    const g = await page.evaluate(() => { const q = s => document.querySelector(`#cvw ${s}`), pt = (q('g[data-s=struct] polygon').getAttribute('points') || '').split(' ').map(x => x.split(',').map(Number)), b = [...document.querySelectorAll('#cvw g[data-s=bound] line')].map(l => ['x1', 'y1', 'x2', 'y2'].map(k => +l.getAttribute(k)));
      const c = [...document.querySelectorAll('#cvw g[data-s=struct] circle')].map(e => [+e.getAttribute('cx'), +e.getAttribute('cy')]);
      return { x: [Math.min(...pt.map(p => p[0])), Math.max(...pt.map(p => p[0]))], y: [Math.min(...pt.map(p => p[1])), Math.max(...pt.map(p => p[1]))], bx: Math.max(...b.map(l => l[2])), by: b[0][1], c, sub: document.querySelector('#cS')?.textContent || '' } });
    const near = (a, b) => Math.abs(a - b) <= 1, end = g.c.at(-1), top = g.c[0];
    // the breakout line runs to the breakout or the newest bar: the area ends there too (a pattern that ended unbroken: at its end)
    if (!near(g.x[0], top[0]) || (['awaiting', 'confirmed'].includes(r.stage) && !near(g.x[1], g.bx)) || g.x[1] < end[0] - 1) bad.push(`${r.ticker} ${r.stage} across ${JSON.stringify(g)}`);
    if (![g.by, end[1]].every(v => g.y.some(w => near(v, w)))) bad.push(`${r.ticker} ${r.stage} down ${JSON.stringify(g)}`);
    if (!/^\d+ bars, \w+ \d+ \w+.* to /.test(g.sub)) bad.push(`${r.ticker} head "${g.sub}"`);
  }
  must(n >= 4 && !bad.length, `${n} drawn; ${bad.slice(0, 3).join(' | ')}`);
});
await step('CB3 no boundary line runs through a point\'s label (P1, B2 ...): the first 25 patterns and 6 continuations, 1440 and 390 (ERRORS M1336)', async () => {
  const struck = () => page.evaluate(() => { const L = [...document.querySelectorAll('#cvw g[data-s=bound] line')].map(l => ['x1', 'y1', 'x2', 'y2'].map(k => +l.getAttribute(k)));
    return [...document.querySelectorAll('#cvw text.lbl')].filter(t => { const b = t.getBBox(); return L.some(([a, c, d, e]) => { const s = Math.max(b.x, Math.min(a, d)), z = Math.min(b.x + b.width, Math.max(a, d)); if (s > z) return false; const y = x => (a === d ? c : c + (e - c) * (x - a) / (d - a)); return Math.max(y(s), y(z)) > b.y + 3 && Math.min(y(s), y(z)) < b.y + b.height - 3 }) }).map(t => t.textContent) });
  const bad = []; let n = 0;
  for (const w of [1440, 390]) { await open(w); await chartReady();
    for (let i = 0; i < 25; i++) { await page.locator('#t tbody tr[data-k]').nth(i).click(); await chartReady(); await page.waitForTimeout(40); n++; const b = await struck(); if (b.length) bad.push(`${w} row ${i}: ${b.join(', ')}`) }
    for (const r of SCREEN.filter(r => /^continuation_/.test(r.type) && ['awaiting', 'confirmed'].includes(r.stage)).slice(0, 6)) { await pick(r); n++; const b = await struck(); if (b.length) bad.push(`${w} ${r.ticker} ${r.type}: ${b.join(', ')}`) } }
  must(!bad.length, `${bad.length} of ${n}: ${bad.slice(0, 6).join(' | ')}`);
});
await step('C1 hover: two dashed lines and the two axis chips; nothing stays when the pointer leaves', async () => {
  await open(1440); await chartReady();
  const p = await plot(); await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2); await page.waitForTimeout(80);
  const n = await page.evaluate(() => ({ lines: document.querySelectorAll('#cvw .axh line').length, chips: document.querySelectorAll('#cvw .axh .axb').length }));
  must(n.lines === 2 && n.chips === 2, `crosshair ${JSON.stringify(n)}`);
  await page.mouse.move(p.left + 5, p.top - 60); await page.waitForTimeout(80);
  must(await page.evaluate(() => document.querySelectorAll('#cvw .axh line').length) === 0, 'the crosshair stayed');
});
await step('C1b neither the pointer nor the zoom moves the chart: the readings over it keep the height of their longest line, two dates and a count with them (ERRORS M1570; an intraday and a daily pattern, 9 widths)', async () => {
  const moved = [], cut = [], joined = []; await open(1440); await page.emulateMedia({ reducedMotion: 'reduce' });
  const read = () => page.evaluate(() => { const c = document.querySelector('#cvw').getBoundingClientRect(), k = document.querySelector('#cvw').closest('.chartc').getBoundingClientRect(), o = document.querySelector('#ohlc'), r = o.parentElement.getBoundingClientRect(); return { top: Math.round((c.top - k.top) * 10) / 10, h: Math.round(c.height), cut: o.getBoundingClientRect().bottom > r.bottom + .5 || o.scrollWidth > o.clientWidth + 1, text: o.innerText.replace(/\s+/g, ' ') } });
  for (const tf of ['15m', '1D']) {
    await page.setViewportSize({ width: tf === '1D' ? 390 : 1384, height: 900 });   // chosen on a phone's width too, then wider await page.locator('#t tbody tr[data-k]').filter({ hasText: tf }).first().click(); await chartReady();
    for (const w of [360, 390, 768, 1096, 1224, 1288, 1310, 1384, 1664]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.locator('#cvw').scrollIntoViewIfNeeded(); await page.waitForTimeout(120); await page.keyboard.press('Alt+r'); await page.waitForTimeout(60);
      const seen = new Map(), p = await plot(), y = p.top + (p.T + p.B) / 2, look = async () => { const s = await read(); seen.set(`${s.top}/${s.h}`, s.text); if (s.cut) cut.push([w, tf, s.text]); if (/as one/.test(s.text)) joined.push(w) };
      for (const zoomed of [false, true]) { if (zoomed) for (let k = 0; k < 14; k++) await page.mouse.wheel(0, 400); await page.waitForTimeout(80); for (let k = 1; k < 7; k++) { await page.mouse.move(p.left + p.L + (p.R - p.L) * k / 7, y); await page.waitForTimeout(20); await look() } }
      await page.mouse.move(2, 2); await page.waitForTimeout(40); await look(); if (seen.size > 1) moved.push([w, tf, [...seen]]);
    }
  }
  must(!moved.length, `the chart moved: ${JSON.stringify(moved).slice(0, 600)}`); must(!cut.length, `readings cut: ${JSON.stringify(cut).slice(0, 400)}`); must(new Set(joined).size >= 7, `joined candles were read at ${new Set(joined).size} widths only: the step proves little`);
});
await step('C2 the wheel zooms the dates at the pointer; Alt+R glides back to the default view (C5, PS-R4)', async () => {
  await open(1440); await chartReady();
  const p = await plot(), v0 = await viewR(); await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2);
  await page.mouse.wheel(0, -300); await settle();
  const v1 = await viewR(); must(v1.x1 - v1.x0 < (v0.x1 - v0.x0) * 0.8, `no zoom in: ${v0.x1 - v0.x0} -> ${v1.x1 - v1.x0}`);
  must(await page.locator('#cvw > .zrs').count() === 0, 'a Reset zoom button after a zoom');
  await page.locator('#q').focus(); await page.keyboard.press('Alt+r'); await settle(500);   // anywhere on the page
  const v2 = await viewR(); must(Math.abs(v2.x0 - v0.x0) < 0.01 && Math.abs(v2.x1 - v0.x1) < 0.01 && Math.abs(v2.y0 - v0.y0) < 0.5, `Alt+R did not give the default back ${JSON.stringify([v0, v2])}`);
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
  await page.keyboard.press('Alt+r'); await settle(500);
  await page.mouse.move(p.left + p.R - 20, p.top + (p.T + p.B) / 2); await page.mouse.down();
  await page.mouse.move(p.left + p.L + 10, p.top + (p.T + p.B) / 2, { steps: 8 }); await page.mouse.move(p.left + p.L + 5, p.top + (p.T + p.B) / 2, { steps: 2 }); await page.waitForTimeout(200); await page.mouse.up(); await settle(800);
  const v2 = await view(); must(v2.x0 > (await view()).last - 3 - 60 && v2.x1 > v2.last + 3, `the drag did not move into the future: ${JSON.stringify(v2)}`);
});
await step('C5 a double-click on the price axis fits every candle in view and follows them; on the dates gives the pattern\'s dates back', async () => {
  await open(1440); await chartReady();
  const p = await plot(), v0 = await viewR();
  await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2); await page.mouse.wheel(0, 400); await settle();
  await page.mouse.dblclick(p.left + p.L - 20, p.top + (p.T + p.B) / 2); await settle(500);
  const v1 = await viewR(); must(v1.auto, 'the price axis does not follow the candles');
  const ink = await page.evaluate(() => { const ps = [...document.querySelectorAll('#cvw > svg path')].slice(0, 4).map(e => e.getBBox()); return { top: Math.min(...ps.filter(b => b.height).map(b => b.y)), bottom: Math.max(...ps.filter(b => b.height).map(b => b.y + b.height)) } });
  must(ink.top >= p.T - 0.5 && ink.bottom <= p.B + 0.5, `a candle is outside the fitted axis ${JSON.stringify(ink)}`);
  await page.mouse.dblclick(p.left + (p.L + p.R) / 2, p.top + p.B + 12); await settle(500);
  const v2 = await viewR(); must(Math.abs(v2.x0 - v0.x0) < 0.01 && Math.abs(v2.x1 - v0.x1) < 0.01, `the dates are not the pattern's again ${JSON.stringify([v0, v2])}`);
  // a drag on the price axis stretches it and stops the following
  await page.mouse.move(p.left + p.L - 20, p.top + (p.T + p.B) / 2); await page.mouse.down(); await page.mouse.move(p.left + p.L - 20, p.top + (p.T + p.B) / 2 + 60, { steps: 6 }); await page.mouse.up(); await settle();
  must(!(await viewR()).auto, 'a stretched price axis still follows the candles');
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

/* ---------- mockup v9 (PS-R1 to PS-R11) ---------- */
const poles = () => page.evaluate(() => JSON.parse(localStorage.getItem('edge.pattern_poles') || '{}'));
const handle = () => page.evaluate(() => { const c = document.querySelector('#cvw .ph0 circle'); if (!c) return null; const b = c.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } });
const badges = () => page.evaluate(() => [...document.querySelectorAll('#cvw g.bdg text')].map(t => t.textContent));
/* the bar index under an svg x (the view as drawn) */
const indexAt = x => page.evaluate(x => { const h = document.getElementById('cvw'), [x0, x1] = h.dataset.view.split(',').map(Number), [L, R] = h.dataset.plot.split(',').map(Number); return x0 + (x - L) / (R - L) * (x1 - x0) }, x);
const labelX = lab => page.evaluate(lab => { const t = [...document.querySelectorAll('#cvw text.lbl')].find(e => e.textContent === lab); return t ? +t.getAttribute('x') : null }, lab);

/** the first view as drawn, against the rule: the history candles before the first point, the pattern's share of the width */
async function firstView(first, len) {
  const v = await viewR(), x0 = v.last - first;
  return { hist: x0 - Math.ceil(v.x0 - 1e-6), share: len / (v.x1 - v.x0), future: v.x1 - v.last, all: Math.ceil(v.x0) <= 0, v };
}
await step('C0 the first view (D5): a pattern of 20 bars or more fills about a quarter of the width after three lengths of history, a short one shows 60 candles of history; the empty future after the newest bar; on 15m, 1h, 4h and 1D, at 1440 and 390; the resets give it back', async () => {
  for (const w of [1440, 390]) {
    await open(w); await chartReady();
    must(await page.locator('#cvw > .zrs').count() === 0, 'a Reset zoom button on the chart (PS-R4: the chart\'s menu instead)');
    must(/^Potential /.test(await page.locator('#cvw g[data-badge="name"] text').first().textContent()), 'no "Potential …" name badge');
    must(/^Potential /.test(await page.locator('#cT').innerText().then(t => t.split('·')[1]?.trim() || '')), 'the title does not name a Potential pattern');
    const said = [];
    for (const tf of ['15m', '1h', '4h', '1D']) {
      const own = SCREEN.filter(r => r.tf === tf && ['forming', 'awaiting', 'confirmed'].includes(r.stage)).map(r => ({ r, ...lengthOf(r) })).sort((a, b) => a.len - b.len);
      for (const { r, first, len } of [own[0], own[own.length >> 1], own[own.length - 1]]) {
        await pick(r); const f = await firstView(first, len), what = `${w} ${r.ticker} ${tf}, ${len} bars`, want = Math.max(60, 3 * len);
        must(f.hist === want, `${what}: ${f.hist} candles of history, not ${want}`);
        must(Math.abs(f.future - (0.5 + 0.5 * Math.max(20, first))) < 0.01, `${what}: the empty future is ${f.future.toFixed(1)} bars`);
        if (len >= 20) must(f.share > 0.17 && f.share < 0.25, `${what}: the pattern fills ${(100 * f.share).toFixed(0)} % of the width`);
        said.push(`${tf} ${len} bars ${(100 * f.share).toFixed(0)}%`);
      }
    }
    note.push(`C0 ${w}: the pattern's share of the width: ${said.join(', ')}`);
    // a pattern of a few bars, as the user's: 60 candles before it, and every way back gives this view again
    const few = lengthOf(SHORT); must(few.len <= 5, `the fixture's short pattern has ${few.len} bars`);
    await pick(SHORT); const f = await firstView(few.first, few.len); must(f.hist === 60, `${w}: the short pattern shows ${f.hist} candles of history`);
    const p = await plot(), same = async how => { const v = await viewR(); must(['x0', 'x1', 'y0', 'y1'].every(k => Math.abs(v[k] - f.v[k]) < 0.01 * Math.max(1, Math.abs(f.v[k]) / 100)), `${w}: ${how} did not give the first view back ${JSON.stringify([f.v, v])}`) };
    for (const [how, back] of [['Alt+R', () => page.keyboard.press('Alt+r')], ['Reset chart view', async () => { await page.mouse.click(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2, { button: 'right' }); await page.waitForTimeout(80); await page.locator('#ctx .dr-mi[data-mi="view"]').click() }]]) {
      await page.mouse.move(p.left + (p.L + p.R) / 2, p.top + (p.T + p.B) / 2); await page.mouse.wheel(0, -300); await settle(400); must((await viewR()).x1 - (await viewR()).x0 < f.v.x1 - f.v.x0 - 1, 'no zoom'); await back(); await settle(500); await same(how);
    }
  }
});
await step('C0b a pattern on another timeframe\'s candles takes the same first view (D5, PS-R5); a stock with less history shows what it has', async () => {
  await open(1440); await chartReady(); await pick(TFL);
  for (const tf of ['4h', '1h', '15m']) {
    await page.locator(`#cTf button[data-ctf="${tf}"]`).click(); await page.waitForFunction(tf => document.getElementById('cvw').dataset.tf === tf, tf, { timeout: 8000 }); await settle(150);
    const v = await view(), n = v.last + 1, a = await page.evaluate(() => { const c = [...document.querySelectorAll('#cvw g[data-s="struct"] circle')].map(e => +e.getAttribute('cx')), h = document.querySelector('#cvw .ph0 circle'); return { l: h ? +h.getAttribute('cx') : null, r: Math.max(...c) } });
    if (tf === '15m') { must(v.x0 === -0.5 && n === 1500, `15m: the view does not start at the first bar held ${JSON.stringify(v)}`); continue }        // 1,500 bars held, the pattern's start before them
    const x0 = await indexAt(a.l), len = await indexAt(a.r) - x0, hist = Math.round(x0) - Math.ceil(v.x0 - 1e-6), room = Math.round(x0);
    must(hist === Math.min(room, Math.round(3 * len)), `${tf}: ${hist} candles of history before a pattern of ${len.toFixed(1)} bars (${room} held before it)`);
  }
});
await step('R1 the default view (PS-R1, PS-R7): every candle of its dates, every point and the levels inside the price axis, 10 % of room (the first 10 rows, 1440 and 390)', async () => {
  for (const w of [1440, 390]) {
    await open(w); await chartReady();
    const n = Math.min(10, await page.locator('#t tbody tr[data-k]').count());
    for (let i = 0; i < n; i++) {
      await page.locator('#t tbody tr[data-k]').nth(i).click(); await chartReady(); await settle(80);
      const m = await page.evaluate(() => {
        const h = document.getElementById('cvw'), s = h.querySelector(':scope > svg'), [, , T, B] = h.dataset.plot.split(',').map(Number), ys = [];
        const add = (a, b) => { ys.push(a, b) };
        [...s.querySelectorAll(':scope > g[clip-path] > path')].slice(0, 4).forEach(e => { const b = e.getBBox(); if (b.height) add(b.y, b.y + b.height) });
        s.querySelectorAll('g[data-s="struct"] circle').forEach(e => { const c = +e.getAttribute('cy'); add(c, c) });
        s.querySelectorAll('.ph0 circle:not(.ring)').forEach(e => { const c = +e.getAttribute('cy'); add(c, c) });
        s.querySelectorAll('g[data-s="bound"] line:not([stroke-dasharray]), g[data-s="target"] line, g[data-s="inval"] line').forEach(e => add(+e.getAttribute('y1'), +e.getAttribute('y2')));
        return { T, B, top: Math.min(...ys), bot: Math.max(...ys), row: document.getElementById('cT').innerText.replace(/\s+/g, ' ') };
      });
      const ph = m.B - m.T, room = ph / 12, gt = m.top - m.T, gb = m.B - m.bot;
      must(gt >= room - 1.5 && gb >= room - 1.5, `${w} row ${i} (${m.row}): ${gt.toFixed(1)} px above and ${gb.toFixed(1)} px below, less than the 10 % room (${room.toFixed(1)} px)`);
      must(Math.min(gt, gb) <= room + 1.5, `${w} row ${i} (${m.row}): the axis is not on the view's candles and points (${gt.toFixed(1)} / ${gb.toFixed(1)} px, the room is ${room.toFixed(1)} px)`);
    }
  }
});
await step('P2 the pole\'s start (PS-R2, CP62 1A 2B 3B, CP69 B): a handle; the drag snaps to a candle\'s low, the chip and "Your target" at 0.8 of the pole\'s change, the figures stay EDGE\'s; kept; [ and ] step', async () => {
  must(TFL, 'no 1D bullish tight flag in the fixture');
  await open(1440); await chartReady(); await pick(TFL);
  const h = await handle(); must(h, 'no handle at the pole\'s start');
  await page.mouse.move(h.x, h.y); await page.waitForTimeout(150);
  must(await page.evaluate(() => { const g = document.querySelector('#cvw .ph0'); return g.classList.contains('on') && getComputedStyle(g).cursor === 'grab' && getComputedStyle(g.querySelector('.ring')).opacity === '1' }), 'no ring and grab cursor over the handle');
  const lv0 = await page.locator('#lv').innerText();
  await page.mouse.down(); await page.mouse.move(h.x - 50, h.y + 8, { steps: 8 }); await page.waitForTimeout(150);
  const chip = await page.evaluate(() => document.querySelector('#cvw .chip[data-chip="pole"] text')?.textContent || '');
  const m = /^Pole start ([\d,]+) · target ([\d,]+) → ([\d,]+)$/.exec(chip); must(m, `no chip while dragged: "${chip}"`);
  must(await page.evaluate(() => document.querySelectorAll('#cvw .axh line').length) === 0, 'the crosshair shows while the handle is dragged');
  const top = TFL.anchors.find(a => a.role === 'pole_end').price, start = TFL.anchors[0].price, p = num(m[1]);
  const want = TFL.target + 0.8 * (Math.abs(top - p) - Math.abs(top - start));
  must(num(m[2]) === Math.round(TFL.target) && Math.abs(num(m[3]) - Math.round(want)) <= 1, `the chip's target ${m[3]}, not EDGE's ${TFL.target} + 0.8 × the change (${want.toFixed(1)})`);
  const lows = M.bars(TFL.ticker, '1D').l; must(lows.includes(p) && p < top, `the start ${p} is not a candle's low below the top ${top}`);
  await page.mouse.up(); await settle(150);
  must((await badges()).some(b => b === `Your target ${m[3]}` || b === `Your target ${m[3]} ↑`), `no "Your target ${m[3]}" badge: ${await badges()}`);
  must(await page.locator('#lv').innerText() === lv0, 'the figures under the chart changed');
  const kept = (await poles())[keyOf(TFL)]; must(kept && kept.p === p && kept.tf === '1D' && /^\d{4}-\d\d-\d\d$/.test(kept.t), `not kept for the account: ${JSON.stringify(kept)}`);
  // [ : one valid candle earlier, the kept start follows
  await page.locator('#cvw').focus(); await page.keyboard.press('['); await page.waitForTimeout(150);
  const k2 = (await poles())[keyOf(TFL)]; must(k2 && k2.t < kept.t && lows.includes(k2.p) && k2.p < top, `[ did not move the start one candle earlier: ${JSON.stringify([kept, k2])}`);
  await page.keyboard.press(']'); await page.waitForTimeout(150);
  must((await poles())[keyOf(TFL)].t === kept.t, '] did not move it back');
  // a new visit: the target is the person's again
  await page.reload(); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 20000 }); await chartReady(); await pick(TFL);
  must((await badges()).some(b => b.startsWith('Your target ')), 'the kept start was not drawn on the next visit');
  note.push(`P2: dragged to ${m[1]}: target ${m[2]} → ${m[3]}`);
});
await step('M1 the chart\'s menu (PS-R4, CP64): right-click, its two items as the Terminal\'s, its keys and Esc; Reset to EDGE target; Shift+F10, Alt+R, 0 and a held touch; no Reset zoom button', async () => {
  await open(1440); await chartReady(); await pick(TFL);
  const p0 = await plot(), cx = p0.left + (p0.L + p0.R) / 2, cy = p0.top + (p0.T + p0.B) / 2, v0 = await viewR();
  must(await page.locator('#cvw > .zrs').count() === 0, 'a Reset zoom button on the chart');
  await page.mouse.click(cx, cy, { button: 'right' }); await page.waitForTimeout(120);
  const mm = await page.evaluate(() => { const m = document.getElementById('ctx'), b = m.getBoundingClientRect(), c = document.getElementById('cvw').getBoundingClientRect(), its = [...m.querySelectorAll('.dr-mi')];
    return { shown: !m.hidden, w: b.width, inside: b.left >= c.left && b.right <= c.right && b.top >= c.top && b.bottom <= c.bottom, items: its.map(i => ({ t: i.innerText.replace(/\s+/g, ' ').trim(), off: i.disabled, h: i.getBoundingClientRect().height })), focus: document.activeElement?.id } });
  must(mm.shown && mm.w === 256 && mm.inside, `the menu is not open inside the chart, 256 px wide: ${JSON.stringify(mm)}`);
  must(mm.items.length === 2 && mm.items[0].t === 'Reset chart view Alt + R' && mm.items[1].t === `Reset to EDGE target ${TFL.target.toLocaleString('en-US')}` && mm.items[1].off && mm.items.every(i => i.h === 40), `the menu's items: ${JSON.stringify(mm.items)}`);
  await page.keyboard.press('ArrowDown'); must(await page.evaluate(() => document.activeElement?.dataset.mi) === 'view', 'ArrowDown did not reach Reset chart view');
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  must(await page.evaluate(() => document.getElementById('ctx').hidden && document.activeElement?.id === 'cvw'), 'Esc did not close the menu and give the focus back to the chart');
  // a start of the person's: the menu gives EDGE's target back
  const h = await handle(); await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x - 40, h.y, { steps: 6 }); await page.mouse.up(); await settle(150);
  must((await badges()).some(b => b.startsWith('Your target ')), 'no target of the person\'s');
  await page.mouse.click(cx, cy, { button: 'right' }); await page.waitForTimeout(100);
  must(!(await page.locator('#ctx .dr-mi[data-mi="target"]').isDisabled()), 'Reset to EDGE target is off with a start of the person\'s');
  await page.locator('#ctx .dr-mi[data-mi="target"]').click(); await settle(500);
  must(!(await badges()).some(b => b.startsWith('Your target ')) && !(await poles())[keyOf(TFL)], 'Reset to EDGE target kept the person\'s start');
  // Reset chart view after a zoom; Shift+F10 opens it with its first item focused; 0 and Alt+R reset too
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400); await settle();
  must((await viewR()).x1 - (await viewR()).x0 < (v0.x1 - v0.x0) * 0.8, 'no zoom');
  await page.locator('#cvw').focus(); await page.keyboard.press('Shift+F10'); await page.waitForTimeout(100);
  must(await page.evaluate(() => !document.getElementById('ctx').hidden && document.activeElement?.dataset.mi === 'view'), 'Shift+F10 did not open the menu on its first item');
  await page.keyboard.press('ArrowUp'); must(await page.evaluate(() => document.activeElement?.dataset.mi) === 'view', 'ArrowUp left the only item open (the other is off)');
  await page.keyboard.press('Enter'); await settle(500);
  const v1 = await viewR(); must(Math.abs(v1.x0 - v0.x0) < 0.01 && Math.abs(v1.x1 - v0.x1) < 0.01 && Math.abs(v1.y0 - v0.y0) < 0.5, `Reset chart view did not give the default back ${JSON.stringify([v0, v1])}`);
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400); await settle(); await page.locator('#cvw').focus(); await page.keyboard.press('0'); await settle(500);
  must(Math.abs((await viewR()).x1 - v0.x1) < 0.01, '0 did not reset the view');
  // a press held 550 ms on a touch screen
  await open(390, 'light', { touch: true }); await chartReady();
  const p1 = await plot(), cdp = await ctx.newCDPSession(page), tx = p1.left + (p1.L + p1.R) / 2, ty = p1.top + (p1.T + p1.B) / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty }] }); await page.waitForTimeout(700);
  must(!(await page.locator('#ctx').isHidden()), 'a held touch did not open the menu');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(150);
  must(!(await page.locator('#ctx').isHidden()) && await page.locator('#cvw > svg rect[fill="rgba(250,204,21,.3)"]').count() === 0, 'the held touch ended as a click (the menu closed or a day was marked)');
});
await step('CS1 the Candles switch (PS-R5, CP65; CP70 B): 15m, 1h, 4h and 1D read the published files; each point on the candle of its day that holds its low or high; the note; back on the own timeframe', async () => {
  await open(1440); await chartReady(); await pick(TFL);
  const seg = await page.evaluate(() => [...document.querySelectorAll('#cTf button')].map(b => `${b.textContent}${b.querySelector('.own') ? '•' : ''}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`).join(' '));
  must(seg === '15m 1h 4h 1D•*', `the Candles switch: ${seg}`);
  const lv0 = await page.locator('#lv').innerText(), P1 = TFL.anchors.find(a => a.role === 'pole_end'), LOW = TFL.anchors.find(a => a.role === 'pullback_low');
  for (const tf of ['15m', '1h', '4h']) {
    await page.locator(`#cTf button[data-ctf="${tf}"]`).click();
    await page.waitForFunction(tf => document.getElementById('cvw').dataset.tf === tf, tf, { timeout: 8000 }); await settle(150);
    const a = (await asks()).bundles.slice(-1)[0];
    must(JSON.stringify(a) === JSON.stringify({ ticker: TFL.ticker, datasets: [], packs: true, timeframe: tf }), `the ${tf} candles were not asked of the published files: ${JSON.stringify(a)}`);
    const b = M.bars(TFL.ticker, tf), day = k => b.t.map((t, i) => [t, i]).filter(([t]) => t.startsWith(k));
    const hiAt = day(P1.t).reduce((x, y) => (b.h[y[1]] > b.h[x[1]] ? y : x))[1], loAt = day(LOW.t).reduce((x, y) => (b.l[y[1]] < b.l[x[1]] ? y : x))[1];
    // the chart holds the newest bars of the file (api.ts windowRows): the newest bar of both is the same one
    const off = b.t.length - 1 - (await view()).last, iP1 = await indexAt(await labelX('P1')) + off, iL = await indexAt(await labelX('L')) + off;
    // a label's x is written to 0.1 px: half of that in bars (a bar of a longer view has under 1 px)
    const vw = await view(), pl = await plot(), tol = Math.max(0.01, 0.06 * (vw.x1 - vw.x0) / (pl.R - pl.L)); must(tol < 0.4, `${tf}: ${tol} bars to a label's rounding: the step proves little`);
    must(Math.abs(iP1 - hiAt) < tol && Math.abs(iL - loAt) < tol, `${tf}: P1 on ${iP1.toFixed(2)} (its day's high is bar ${hiAt}), L on ${iL.toFixed(2)} (its day's low, bar ${loAt})`);
    must(await page.locator('#cvw').getAttribute('data-target') === String(TFL.target) && await page.locator('#lv').innerText() === lv0, `${tf}: the levels or the figures changed`);
    const nt = await page.locator('#cnote').innerText();
    if (tf === '15m') must(/^Drawn on 15m candles; the pattern was found on 1D\. 15m bars reach back to \w{3} \d+ \w{3} \d\d:\d\d \(the newest 1,500 the data holds\): the points before that are off the chart\.$/.test(nt), `the 15m note: "${nt}"`);
    else must(nt === `Drawn on ${tf} candles; the pattern was found on 1D.`, `the ${tf} note: "${nt}"`);
  }
  await page.locator('#cTf button[data-ctf="1D"]').click(); await page.waitForFunction(() => document.getElementById('cvw').dataset.tf === '1D', null, { timeout: 8000 });
  must(await page.locator('#cnote').isHidden(), 'the note stayed on the own timeframe');
  await page.locator('#cTf button[data-ctf="15m"]').click(); await page.waitForFunction(() => document.getElementById('cvw').dataset.tf === '15m', null, { timeout: 8000 });
  await page.locator('#q').fill(''); await page.waitForTimeout(150);
  const other = await page.locator('#t tbody tr[data-k]').first(); const ok = await other.getAttribute('data-k'); await other.click(); await chartReady();
  must(await page.locator('#cvw').getAttribute('data-tf') === ok.split('|')[1], 'another row did not go back to its own timeframe');
});
await step('LK1 a timeframe the plan does not hold (CP70 B): the plan\'s message in the plot area; 1D still draws', async () => {
  await open(1440, 'light', { set: 'locked=intraday' }); await anyLiq(); await page.locator('#q').fill(TFL.ticker); await page.waitForTimeout(150);
  await page.locator(`#t tbody tr[data-k="${keyOf(TFL)}"]`).click(); await chartReady(); await page.evaluate(() => scrollTo(0, 0));
  await page.locator('#cTf button[data-ctf="15m"]').click(); await page.waitForTimeout(400);
  const msg = await page.locator('#cMsg').innerText();
  must(msg === 'Intraday charts is not in your plan. The 15m candles need it; choose 1D in Candles to see the pattern on daily candles.', `the locked message: "${msg}"`);
  must(/Potential Bullish Tight Flag/.test(await page.locator('#cT').innerText()), 'the row\'s title went with the lock');
  await page.locator('#cTf button[data-ctf="1D"]').click(); await chartReady();
});
await step('RV1 a row clicked or Enter on it brings the chart into view (12 px under the top); the arrow keys move in the list, never the page (PS-R6; 390, and a laptop window too low for the page; reduced motion). In a laptop window of the usual height nothing scrolls', async () => {
  await open(1440); await chartReady(); { const c0 = await page.evaluate(() => document.querySelector('.chartc').getBoundingClientRect().top); await page.locator('#t tbody tr[data-k]').nth(3).click(); await page.waitForTimeout(400);
    must(await page.evaluate(() => scrollY) === 0 && await page.evaluate(() => document.querySelector('.chartc').getBoundingClientRect().top) === c0, 'a row clicked beside the chart moved the page') }
  for (const [w, low] of [[1440, 520], [390, 0]]) {
    await open(w); await chartReady(); if (low) { await page.setViewportSize({ width: w - 56, height: low }); await page.waitForTimeout(250) }
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150);
    await page.locator('#t tbody tr[data-k]').nth(3).click(); await page.waitForTimeout(1200);
    const top = await page.evaluate(() => document.getElementById('cvw').closest('.pn').getBoundingClientRect().top);
    must(Math.abs(top - 12) <= 2, `${w}: the chart's card is ${top.toFixed(1)} px from the top after a row's click`);
    // the arrow keys: the page stays where it is, the list's own box scrolls
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150);
    await page.evaluate(() => document.querySelectorAll('#t tbody tr[data-k]')[4].focus({ preventScroll: true }));
    const k0 = await page.locator('#t tbody tr.on').getAttribute('data-k');
    /* the table stays where it is on the screen; only where the page ends under it and the chart's card above grows shorter
       (a row's figures on fewer lines, the stacked layout) does the end of the page pull it down */
    const at = () => page.evaluate(() => ({ top: document.getElementById('tw').getBoundingClientRect().top, y: scrollY, max: document.documentElement.scrollHeight - innerHeight }));
    for (let i = 0; i < 14; i++) {
      const a = await at(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120); const b = await at();
      // (the browser's scroll anchoring keeps the table in place to the whole pixel: a card grown by 67.5 px leaves 0.5 px)
      must(Math.abs(b.top - a.top) <= 0.5 || (b.y >= b.max - 0.5 && b.top > a.top), `${w}: the arrow key moved the page (${JSON.stringify([a, b])})`);
    }
    must(await page.locator('#t tbody tr.on').getAttribute('data-k') !== k0 && await page.evaluate(() => document.activeElement?.classList.contains('on')), `${w}: the arrow keys did not choose the row reached`);
    must(await page.evaluate(() => { const tw = document.getElementById('tw'), r = document.activeElement.getBoundingClientRect(), b = tw.getBoundingClientRect(); return r.top >= b.top + 39 && r.bottom <= b.bottom + 0.5 }), `${w}: the row reached is not in the list's box`);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    must(Math.abs(await page.evaluate(() => document.getElementById('cvw').closest('.pn').getBoundingClientRect().top) - 12) <= 2, `${w}: Enter did not bring the chart into view`);
  }
  // reduced motion: at once
  ctx = null; await page.context().close();
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await set('reset=1'); await page.goto(BASE); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 20000 }); await chartReady(); await settle(300);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(100);
  await page.locator('#t tbody tr[data-k]').nth(2).click(); await page.waitForTimeout(60);
  must(Math.abs(await page.evaluate(() => document.getElementById('cvw').closest('.pn').getBoundingClientRect().top) - 12) <= 2, 'with reduced motion the chart did not come into view at once');
});
await step('H2 a count of the heatmap filters the table: a family\'s (its shapes that way and timeframe), a shape\'s name (both ways), again gives every pattern back (PS-R9)', async () => {
  await open(1440); await chartReady();
  const rowsNow = () => page.evaluate(() => [...document.querySelectorAll('#t tbody tr[data-k]')].map(r => ({ tf: r.cells[1].innerText.trim(), pat: r.cells[2].innerText })));
  const fam = page.locator('#mx td[data-fcell="0|4h|-1"]'); must(await fam.count() === 1, 'no family count of Flag and pennant ▼ on 4h');
  const n = +(await fam.innerText()); await fam.click(); await page.waitForTimeout(200);
  const r1 = await rowsNow();
  must(r1.length > 0 && r1.every(r => r.tf === '4h' && /Bearish (Flag|Pennant|Tight Flag)/.test(r.pat)), `the family count did not filter the table: ${JSON.stringify(r1.slice(0, 3))}`);
  must((await page.locator('#tS').innerText()).startsWith(n.toLocaleString('en-US') + ' on '), `the table count is not the family tile's: ${n}, ${await page.locator('#tS').innerText()}`);
  await fam.click(); await page.waitForTimeout(200);
  await page.locator('#mx th[data-fam="0"]').click().catch(() => {}); await page.waitForTimeout(100);
  if (!(await page.locator('#mx th[data-sh="tfl"]').count())) { await page.locator('#mx th[data-fam="0"]').click(); await page.waitForTimeout(100) }
  await page.locator('#mx th[data-sh="tfl"]').click(); await page.waitForTimeout(200);
  const r2 = await rowsNow();
  must(r2.length > 0 && r2.every(r => /Tight Flag/.test(r.pat)) && r2.some(r => /Bullish/.test(r.pat)) && r2.some(r => /Bearish/.test(r.pat)), 'a shape\'s name did not filter both ways');
  await page.locator('#mx th[data-sh="tfl"]').click(); await page.waitForTimeout(200);
  must((await rowsNow()).some(r => !/Tight Flag/.test(r.pat)), 'a second click did not give every pattern back');
});
/* ---------- PS-B1: a filter keeps the page where it is ---------- */
const placeOf = sel => page.evaluate(s => ({ y: scrollY, top: document.querySelector(s)?.getBoundingClientRect().top ?? null, H: document.documentElement.scrollHeight, tw: document.getElementById('tw').offsetHeight }), sel);
const samePlace = (a, b, what) => must(Math.abs(a.y - b.y) <= 1 && a.top !== null && b.top !== null && Math.abs(a.top - b.top) <= 1,
  `${what}: scrollY ${a.y} → ${b.y}, its top ${a.top?.toFixed(1)} → ${b.top?.toFixed(1)} px (page ${a.H} → ${b.H}, table ${a.tw} → ${b.tw})`);
const clickAt = async sel => { const b = await page.locator(sel).boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2) };
await step('B1 a heatmap count clicked keeps the page and the count where they were while the list over it grows shorter (PS-B1; a phone); the list\'s filters, its search and the held height too; beside the chart the card of the list keeps its height, so nothing moves, in a low laptop window too', async () => {
  // the count of the fewest patterns
  const few = () => page.evaluate(() => { const c = [...document.querySelectorAll('#mx td[data-cell],#mx td[data-fcell]')].filter(td => +td.textContent > 0).sort((a, b) => a.textContent - b.textContent)[0]; return c && +c.textContent < 10 ? `#mx td[${c.dataset.cell ? `data-cell="${c.dataset.cell}"` : `data-fcell="${c.dataset.fcell}"`}]` : null });
  const toTop = async (sel, px = 60) => { await page.evaluate(([s, y]) => { const b = document.querySelector(s).getBoundingClientRect(); scrollTo(0, Math.max(0, scrollY + b.top - y)) }, [sel, px]); await page.waitForTimeout(150) };
  // beside the chart: the list's height is the window's, whatever it holds
  await open(1440); await chartReady(); await page.setViewportSize({ width: 1384, height: 520 }); await page.waitForTimeout(250);
  { const sel = await few(); must(sel, 'no count under 10 in the heatmap'); await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'nearest' }), sel); await toTop('.heatc', 80); const a = await placeOf(sel); must(a.y > 0, 'the low window does not scroll: the step proves nothing');
    await clickAt(sel); await page.waitForTimeout(300); const b = await placeOf(sel); samePlace(a, b, 'a low window: a heatmap count clicked'); must(b.tw < a.tw && a.H === b.H, `the page's height followed the list's rows (list ${a.tw} → ${b.tw}, page ${a.H} → ${b.H})`) }
  // a phone: the heatmap under the list
  await open(390); await chartReady();
  const sel = await few(); must(sel, 'no count under 10 in the heatmap'); await toTop(sel, 300);
  const a0 = await placeOf(sel); await clickAt(sel); await page.waitForTimeout(300); const a1 = await placeOf(sel);
  must(a1.tw < a0.tw - 40, `the list did not get shorter (${a0.tw} → ${a1.tw} px): the step proves nothing`);
  must(Math.abs(a1.top - a0.top) <= 1, `a heatmap count clicked moved on the screen ${a0.top.toFixed(1)} → ${a1.top.toFixed(1)} px (scrollY ${a0.y} → ${a1.y})`);
  await clickAt(sel); await page.waitForTimeout(300); const a2 = await placeOf(sel); must(Math.abs(a2.top - a0.top) <= 1, `the count clicked again moved on the screen ${a0.top.toFixed(1)} → ${a2.top.toFixed(1)} px`);
  // the filters in the list's head, each choice leaving more or fewer rows under it
  let changed = 0; const kept = async (g, what, act) => { await toTop(g); const a = await placeOf(g); await act(); await page.waitForTimeout(250); const b = await placeOf(g); if (b.tw !== a.tw) changed++; must(Math.abs(a.top - b.top) <= 1, `${what} moved on the screen ${a.top.toFixed(1)} → ${b.top.toFixed(1)} px`) };
  await pickStage('no_breakout'); await page.waitForTimeout(150); await pickTf('4h');
  for (const [v, what] of [['forming', 'Stage Forming'], ['reached', 'Stage Reached'], ['no_breakout', 'Stage Not broken out'], ['act', 'Stage Active']]) await kept('#fStB', what, () => pickStage(v));
  for (const v of ['bear', 'all', 'bull', 'all']) await kept('#fDir', `Direction ${v}`, () => clickAt(`#fDir button[data-v="${v}"]`));
  await kept('#fPatB', 'Pattern: Only one', async () => { await clickAt('#fPatB'); await page.waitForTimeout(100); await clickAt('#fPat button[data-all="0"]') }); await page.keyboard.press('Escape');
  await kept('#fMoreB', 'More: Distance to breakout', async () => { await clickAt('#fMoreB'); await page.waitForTimeout(80); await page.selectOption('#fNear', { index: 1 }) }); await page.keyboard.press('Escape');
  for (const id of ['fTgt', 'fVol']) await kept('#fMoreB', `More: ${id}, its last choice`, async () => { await clickAt('#fMoreB'); await page.waitForTimeout(80); await page.evaluate(id => { const s = document.getElementById(id); s.selectedIndex = s.options.length - 1; s.dispatchEvent(new Event('change', { bubbles: true })) }, id) }); await page.keyboard.press('Escape');
  await page.locator('#fReset').click(); await page.waitForTimeout(250);
  const tk = await page.evaluate(() => document.querySelector('#t tbody tr[data-k]').dataset.k.split('|')[0]); await kept('#q', `the search "${tk}"`, async () => { await page.locator('#q').focus(); await page.keyboard.type(tk) });
  must(changed >= 3, `only ${changed} of the filters changed the list's height: the step proves little`);
  // the held height given back: scrolled up, the page is no taller than the scroll needs; at the top it has its own height
  const held = await page.evaluate(() => ({ H: document.documentElement.scrollHeight, y: scrollY, ih: innerHeight, mh: document.getElementById('view').style.minHeight }));
  if (held.mh !== '') { await page.evaluate(() => scrollBy(0, -150)); await page.waitForTimeout(250);
    const up = await page.evaluate(() => ({ H: document.documentElement.scrollHeight, y: scrollY, ih: innerHeight, mh: document.getElementById('view').style.minHeight }));
    must(up.y < held.y && (up.mh === '' || Math.abs(up.H - (up.y + up.ih)) <= 1), `scrolled up, the page kept more height than the scroll needs: ${JSON.stringify([held, up])}`) } else note.push('B1: no height was held on the phone (the heatmap under the list is tall enough)');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
  must(await page.evaluate(() => document.getElementById('view').style.minHeight) === '', 'at the top the page still holds a height');
});

/* ---------- PS-B2: the chart's glides frame by frame (CHART_INTERACTIONS C15, PAGE_PERFORMANCE rule 3) ---------- */
/* each animation frame that moved the view: its time (the glide's step and the drawing, every forced layout in it) and the svg
   it left; getBBox counted while the view glides; every animation frame counted at rest */
const glideRec = () => page.evaluate(() => {
  if (window.__gl) return;
  const raf0 = window.requestAnimationFrame.bind(window), h = document.getElementById('cvw'), gb = SVGGraphicsElement.prototype.getBBox;
  const R = window.__gl = { on: false, ms: [], svgs: new Set(), bb: 0, views: [], all: 0 };
  window.requestAnimationFrame = cb => raf0(t => { const a = performance.now(), v0 = h.dataset.view; cb(t); R.all++; if (R.on && h.dataset.view !== v0) { R.ms.push(performance.now() - a); R.svgs.add(h.querySelector(':scope > svg')); R.views.push(h.dataset.view) } });
  SVGGraphicsElement.prototype.getBBox = function () { if (R.on && h.dataset.glide) R.bb++; return gb.call(this) };
});
const glide = async (fn, ms) => {
  await page.evaluate(() => { const R = window.__gl; R.on = true; R.ms = []; R.svgs = new Set(); R.bb = 0; R.views = [] });
  const v0 = await viewR(); await fn(); await page.waitForTimeout(ms); await settle(100);
  const r = await page.evaluate(() => { const R = window.__gl; R.on = false; const ms = R.ms.slice().sort((a, b) => a - b); return { frames: new Set(R.views).size, max: ms[ms.length - 1] || 0, med: ms[ms.length >> 1] || 0, over: ms.filter(x => x > 16.7).length, svgs: R.svgs.size, bb: R.bb } });
  return { ...r, v0, v1: await viewR() };
};
const said = r => `${r.frames} frames, ${r.svgs} svg, ${r.bb} getBBox, frame ms median ${r.med.toFixed(1)} max ${r.max.toFixed(1)}, ${r.over} over 16.7`;
await step('G1 smooth (PS-B2, C15): a wheel notch, a throw, Reset chart view, Alt+R and a double-click on the dates glide over several frames, each drawing the picture only (the same svg, nothing measured); at a 4x slower processor nine frames in ten within 16.7 ms and none over 33.4 ms (the best of three glides); the chips back at rest; reduced motion at once; nothing runs at rest', async () => {
  await open(1440); await chartReady(); await pick(TFL); await glideRec();
  const p = await plot(), cx = p.left + (p.L + p.R) / 2, cy = p.top + (p.T + p.B) / 2, home = await viewR(), R = {};
  const one = (k, r) => { R[k] = r; must(r.frames >= 8, `${k}: ${said(r)}: no glide`); must(r.svgs === 1, `${k}: ${said(r)}: a new svg in a frame (the whole chart made again)`); must(r.bb === 0, `${k}: ${said(r)}: measured while the view moves (a forced layout per frame)`) };
  await page.mouse.move(cx, cy);
  const wheel = await glide(() => page.mouse.wheel(0, -100), 900); one('wheel notch', wheel);
  must(wheel.v1.x1 - wheel.v1.x0 < (wheel.v0.x1 - wheel.v0.x0) * 0.9, `the wheel did not zoom ${JSON.stringify([wheel.v0, wheel.v1])}`);
  // at rest: the crosshair at the pointer with both chips, the date chip on the bar under it, no tick label under a chip
  const rest = await page.evaluate(([mx]) => { const h = document.getElementById('cvw'), s = h.querySelector(':scope > svg'), [x0, x1] = h.dataset.view.split(',').map(Number), [L, R2] = h.dataset.plot.split(',').map(Number);
    const chips = [...s.querySelectorAll('.axh .axb')].map(e => e.getBoundingClientRect()), texts = [...s.querySelectorAll('.axh text')].map(e => e.textContent);
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const under = [...s.querySelectorAll('text[data-ax]')].filter(t => getComputedStyle(t).visibility !== 'hidden').filter(t => chips.some(c => hit(c, t.getBoundingClientRect()))).map(t => t.textContent);
    return { lines: s.querySelectorAll('.axh line').length, chips: chips.length, texts, under, i: Math.round(x0 + (mx - s.getBoundingClientRect().left - L) / (R2 - L) * (x1 - x0)) } }, [cx]);
  must(rest.lines === 2 && rest.chips === 2, `after the glide the crosshair is not back ${JSON.stringify(rest)}`);
  must(!rest.under.length, `a tick label under a chip after the glide: ${rest.under}`);
  const r3 = await glide(() => page.mouse.wheel(0, -300), 900); one('three notches', r3);
  // the throw: dragged and let go while moving (the crosshair hidden while dragged)
  const thr = await glide(async () => { await page.mouse.move(cx + 140, cy); await page.mouse.down(); for (let k = 1; k <= 8; k++) { await page.mouse.move(cx + 140 - k * 30, cy); await page.waitForTimeout(12) } await page.mouse.up() }, 1500);
  one('throw', thr); must(thr.v1.x0 > thr.v0.x0 + 1, `the throw did not move the dates on ${JSON.stringify([thr.v0, thr.v1])}`);
  const menu = await glide(async () => { await page.mouse.click(cx, cy, { button: 'right' }); await page.waitForTimeout(80); await page.locator('#ctx .dr-mi[data-mi="view"]').click() }, 900);
  one('Reset chart view', menu); must(Math.abs(menu.v1.x0 - home.x0) < 0.01 && Math.abs(menu.v1.x1 - home.x1) < 0.01, `Reset chart view did not end on the default view ${JSON.stringify([home, menu.v1])}`);
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400); await settle(600);
  const alt = await glide(() => page.keyboard.press('Alt+r'), 900); one('Alt+R', alt);
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400); await settle(600);
  const dbl = await glide(() => page.mouse.dblclick(cx, p.top + p.B + 12), 900); one('double-click on the dates', dbl);
  must(Math.abs(dbl.v1.x1 - home.x1) < 0.01, `the double-click on the dates did not give the pattern's dates back ${JSON.stringify([home, dbl.v1])}`);
  // nothing runs at rest
  await page.mouse.move(cx, p.top - 60); await settle(200);
  const n0 = await page.evaluate(() => window.__gl.all); await page.waitForTimeout(600);
  must(await page.evaluate(() => window.__gl.all) === n0, 'animation frames run while nothing moves');
  // at a 4x slower processor (a laptop on battery): every frame of a wheel's glide and of Alt+R within one 60 Hz frame
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.mouse.move(cx, cy); await page.waitForTimeout(200);
  /* a frame may hold a garbage collection or the machine's other work: the best of three glides (as a timing benchmark
     takes), none of its frames over two 60 Hz frames (33.4 ms, a dropped frame), nine in ten within one */
  const fits = r => r.frames >= 8 && r.max <= 33.4 && r.over <= r.frames / 10, best = async (fn, back) => {
    let r = null; for (let k = 0; k < 3 && !(r && fits(r)); k++) { r = await glide(fn, 2400); await back() } return r };
  const slow = await best(() => page.mouse.wheel(0, -300), async () => { await page.keyboard.press('Alt+r'); await settle(2400) });
  const slowR = await best(() => page.keyboard.press('Alt+r'), async () => { await page.mouse.wheel(0, -300); await settle(2400) });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  for (const [k, r] of [['4x wheel', slow], ['4x Alt+R', slowR]]) { must(r.frames >= 8, `${k}: ${said(r)}: no glide`); must(fits(r), `${k}: ${said(r)}: frames over the budget in each of three glides`) }
  note.push(`G1: ${Object.entries(R).map(([k, r]) => `${k} ${said(r)}`).join('; ')}; 4x wheel ${said(slow)}; 4x Alt+R ${said(slowR)}`);
  // reduced motion: a zoom and the reset are there at once (C15)
  await ctx.close(); ctx = await browser.newContext({ viewport: { width: 1384, height: 900 }, reducedMotion: 'reduce' }); page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await set('reset=1'); await page.goto(BASE); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 20000 }); await chartReady(); await glideRec();
  const p2 = await plot(); await page.mouse.move(p2.left + (p2.L + p2.R) / 2, p2.top + (p2.T + p2.B) / 2);
  const rz = await glide(() => page.mouse.wheel(0, -300), 400), rr = await glide(() => page.keyboard.press('Alt+r'), 400);
  must(rz.frames === 0 && rz.v1.x1 - rz.v1.x0 < (rz.v0.x1 - rz.v0.x0) * 0.8, `reduced motion: the wheel glided or did not zoom (${said(rz)})`);
  must(rr.frames === 0 && Math.abs(rr.v1.x1 - rz.v0.x1) < 0.01, `reduced motion: Alt+R glided or did not reset (${said(rr)})`);
});
await step('G2 the first view with the most candles (D5): a daily pattern on 15m candles, thousands of them in view, glides within the budget of G1 at a 4x slower processor (the best of three glides)', async () => {
  const big = await serve({ stocks: 120, held: 5600 }), r = big.M.result(['1D']).patterns.filter(x => ['awaiting', 'confirmed'].includes(x.stage) && big.M.bars(x.ticker, '15m').t.length === 5600).sort((a, b) => lengthOf(b, '1D', big.M).len - lengthOf(a, '1D', big.M).len)[0];
  try {
    await ctx?.close(); ctx = await browser.newContext({ viewport: { width: 1384, height: 900 } }); page = await ctx.newPage(); errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(big.base); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 20000 }); await chartReady(); await pick(r);
    await page.locator('#cTf button[data-ctf="15m"]').click(); await page.waitForFunction(() => document.getElementById('cvw').dataset.tf === '15m', null, { timeout: 8000 }); await settle(200); await glideRec();
    const v = await view(), n = Math.round(Math.min(v.last, v.x1) - Math.max(0, v.x0)); must(n >= 4000, `only ${n} candles in view: the step proves little`);
    const p = await plot(), cx = p.left + (p.L + p.R) / 2, cy = p.top + (p.T + p.B) / 2, R = {};
    const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await page.mouse.move(cx, cy); await page.waitForTimeout(200);
    const fits = r => r.frames >= 8 && r.max <= 33.4 && r.over <= r.frames / 10, best = async (fn, back) => { let r = null; for (let k = 0; k < 3 && !(r && fits(r)); k++) { r = await glide(fn, 1800); await back() } return r };
    const reset = async () => { await page.keyboard.press('Alt+r'); await settle(1800) };
    R.wheel = await best(() => page.mouse.wheel(0, -300), reset); R['wheel out'] = await best(() => page.mouse.wheel(0, 300), reset);
    R['Alt+R'] = await best(() => page.keyboard.press('Alt+r'), async () => { await page.mouse.wheel(0, -300); await settle(1800) });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    for (const [k, q] of Object.entries(R)) { must(q.svgs === 1 && q.bb === 0, `${k}: ${said(q)}`); must(fits(q), `${n} candles, ${k}: ${said(q)}: frames over the budget in each of three glides`) }
    note.push(`G2: ${n} candles in view, 4x slower: ${Object.entries(R).map(([k, q]) => `${k} ${said(q)}`).join('; ')}`);
  } finally { big.srv.close() }
});
await step('FB1 CP245: the filters open on Liquidity from 1B without a Reset; one border, height, weight and room for every filter, chosen or not; the Stage menu in the window, by the mouse and the arrows', async () => {
  const bar = () => page.evaluate(() => [...document.querySelectorAll('#tfl :is(select,.sel-b)')].filter(e => e.offsetWidth).map(e => { const c = getComputedStyle(e), svg = e.querySelector('svg'); return { id: e.id, l: [c.borderTopColor, c.borderTopWidth, c.fontWeight, c.fontSize, c.color, e.offsetHeight, c.paddingLeft, c.paddingRight, c.backgroundImage].join(' '), svg: svg ? 1 : 0 } }));
  for (const w of [1440, 1152, 390]) {
    await open(w); await chartReady();
    must(await page.locator('#fLiq').inputValue() === '1b', `${w}: Liquidity opens on ${await page.locator('#fLiq').inputValue()}`); must(await page.locator('#fReset').isHidden(), `${w}: Reset shows before any change`);
    await pickStage('all'); must(await page.locator('#fStT').innerText() === 'Stage: All' && await page.locator('#fSt').isHidden(), `${w}: Stage All not taken, or its menu still open`); must(await page.locator('#fReset').isVisible(), `${w}: no Reset after a change`);
    await page.click('#fPatB'); await page.click('#fPat button[data-all="0"]'); await page.keyboard.press('Escape'); await page.evaluate(() => { const l = document.getElementById('fLiq'); l.value = '10b'; l.dispatchEvent(new Event('change', { bubbles: true })) }); await page.mouse.move(2, 2); await page.evaluate(() => document.activeElement?.blur()); await settle(250);
    const q = await bar(); must(q.length >= 3 && new Set(q.map(x => x.l)).size === 1, `${w}: the filters differ: ${JSON.stringify(q)}`);
    await page.click('#fStB'); const m = await page.evaluate(() => { const e = document.getElementById('fSt'), b = e.getBoundingClientRect(); return { l: b.left, r: innerWidth - b.right, cut: e.scrollWidth - e.clientWidth, on: [...e.querySelectorAll('.on')].map(x => x.dataset.st).join(), h: new Set([...e.querySelectorAll('.si')].map(x => x.offsetHeight)).size, w: new Set([...e.querySelectorAll('.sg .si')].map(x => Math.round(x.getBoundingClientRect().width))).size, ends: [...e.querySelectorAll('.si')].filter(x => x.scrollWidth > x.clientWidth).length, dots: [...e.querySelectorAll('.qd')].map(x => Math.round(x.getBoundingClientRect().left - x.parentElement.getBoundingClientRect().left)).join() } });
    // every line one height and one width, its words whole, the marks on one edge
    must(m.l >= 7 && m.r >= 7 && m.cut <= 0 && m.on === 'all' && m.h === 1 && m.w === 1 && !m.ends && new Set(m.dots.split(',')).size === 1, `${w}: the Stage menu ${JSON.stringify(m)}`);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await settle(150);
    must(await page.locator('#fStT').innerText() === 'Stage: Forming' && await page.evaluate(() => document.activeElement?.id) === 'fStB', `${w}: the arrows took ${await page.locator('#fStT').innerText()}`);
    await page.click('#fReset'); await settle(150); must(await page.locator('#fStT').innerText() === 'Stage: Active' && await page.locator('#fLiq').inputValue() === '1b', `${w}: Reset does not return to the page's own`);
  }
});
await step('HM2 the heatmap lights the tiles the list shows and no other (CP248): by timeframe, direction and pattern, alone and together; a row and a head without a lit tile fade; the lit tiles count the list\'s rows', async () => {
  await open(1440); await chartReady(); await page.click('#mAll').catch(() => {}); await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Expand all'); b?.click() }); await settle(200);
  const dirOf = Object.fromEntries(SCREEN.map(r => [r.type, r.dir]));
  const read = () => page.evaluate(() => { const n = e => +(e.querySelector('.nf') || e).textContent || 0; return { sub: [...document.querySelectorAll('#mx td[data-cell]')].map(e => [...e.dataset.cell.split('|'), !e.classList.contains('far'), n(e)]), fam: [...document.querySelectorAll('#mx td[data-fcell]')].map(e => [...e.dataset.fcell.split('|'), !e.classList.contains('far'), n(e)]),
    rows: [...document.querySelectorAll('#mx tbody tr')].map(t => [t.classList.contains('faded'), [...t.querySelectorAll('td:not(.ex):not(.ns)')].some(x => !x.classList.contains('far'))]), list: +document.getElementById('tS').textContent.replace(/,/g, '').match(/^\d+/)[0], op: +getComputedStyle(document.querySelector('#mx td.far') || document.body).opacity } });
  const only = async k => { await page.click('#fPatB'); await page.click('#fPat button[data-all="1"]'); await page.click('#fPat button[data-all="0"]'); if (!await page.locator(`#fPat input[data-pk="${k}"]`).isChecked()) { const first = await page.evaluate(() => document.querySelector('#fPat input:checked').dataset.pk); await page.click(`#fPat input[data-pk="${k}"]`); await page.click(`#fPat input[data-pk="${first}"]`) } await page.keyboard.press('Escape') };
  const see = async (what, tf, dir, pat) => { await settle(150); const h = await read(), ok = (k, t) => (tf === 'all' || t === tf) && (dir === 0 || dirOf[k] === dir) && (!pat || k === pat);
    const bad = h.sub.filter(([k, t, on]) => on !== ok(k, t)); must(!bad.length, `${what}: ${bad.length} tiles, first ${bad[0]}`); must(h.rows.every(([faded, lit]) => faded === !lit), `${what}: a row fades otherwise than its tiles`);
    const sum = h.sub.filter(x => x[2]).reduce((a, x) => a + x[3], 0); must(sum === h.list, `${what}: the lit tiles count ${sum}, the list ${h.list}`);
    const fam = h.fam.filter(x => x[3]).reduce((a, x) => a + x[4], 0); must(fam === h.list, `${what}: the families' lit tiles count ${fam}, the list ${h.list}`); return h };
  await see('all', 'all', 0, null);
  await page.click('th[data-tfh="4h"]'); await see('4h', '4h', 0, null);
  await only('continuation_up'); const h = await see('4h, Continuation Up', '4h', 0, 'continuation_up'); must(h.sub.filter(x => x[2]).length === 1 && h.fam.filter(x => x[3]).length === 1 && h.op < 0.4, `one tile and its family's: ${JSON.stringify(h.fam.filter(x => x[3]))}`);
  await page.click('th[data-tfh="4h"]'); await see('Continuation Up', 'all', 0, 'continuation_up');
  await page.click('#fReset'); await page.click('#fDir button[data-v="bear"]'); await see('down', 'all', -1, null);
  /* CP253 (1): the families closed, one pattern of a family of several chosen: its row counts that one, its bar too, and a press on its
     count keeps to it (before: 35 lit in the Cup row beside a list of 8) */
  await page.click('#fReset'); await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Collapse all'); b?.click() }); await settle(150);
  await only('cup_short_handle'); await settle(150); const k = await read(); must(!k.sub.length, 'the families are not closed'); const lit = k.fam.filter(x => x[3]);
  must(lit.length > 1 && lit.reduce((a, x) => a + x[4], 0) === k.list, `closed: the lit counts ${lit.map(x => x[4])}, the list ${k.list}`);
  must(+await page.evaluate(() => [...document.querySelectorAll('#mx tr.fr')].find(t => t.querySelector('th').innerText.includes('Cup')).querySelector('td.ex b').textContent.replace(/\D/g, '')) === k.list, 'the bar of the Cup row counts more than the list');
  await page.click(`#mx td[data-fcell="${lit[0].slice(0, 3).join('|')}"]`); await settle(150); const q = await read(); must(q.list === lit[0][4], `the count ${lit[0][4]} pressed gives a list of ${q.list}`);
});
await step('HM3 the heatmap by the keyboard (check round 2026-12-26, E4-8): from a row\'s name the arrows reach its counts and the bar of all timeframes, Enter presses, the focus stays on the cell', async () => {
  await open(1440); await chartReady(); const at = () => page.evaluate(() => { const e = document.activeElement; return e?.dataset?.fcell ?? e?.dataset?.cell ?? (e?.dataset?.every ? 'every' : e?.dataset?.fam !== undefined ? 'fam' + e.dataset.fam : e?.tagName) }), list = () => page.locator('#tS').innerText();
  await page.evaluate(() => document.querySelector('#mx th[data-fam]').focus()); const all = await list();
  await page.keyboard.press('ArrowRight'); must(await at() === 'every', `the first step right: ${await at()}`); await page.keyboard.press('ArrowRight'); const a = await at(); must(/^\d\|/.test(a), `the second: ${a}`);
  await page.keyboard.press('Enter'); await settle(150); must(await at() === a && await list() !== all, `after Enter: the focus on ${await at()}, the list ${await list()}`);
  await page.keyboard.press(' '); await settle(150); must(await at() === a && await list() === all, `pressed again: ${await at()}, ${await list()}`);
  await page.keyboard.press('ArrowDown'); must(await at() !== a && /\|/.test(await at()), `down: ${await at()}`); await page.keyboard.press('ArrowUp'); must(await at() === a, `up again: ${await at()}`);
});
await step('T6 a sorted list keeps the line under it whole (check round 2026-12-26, E4-3): the words "Sorted by" take their room from the list, at 1096, 1384 and 1864 px and in All columns', async () => {
  const foot = q => page.evaluate(q => { const f = document.querySelector(q), c = f.parentElement, a = f.getBoundingClientRect(), b = c.getBoundingClientRect(); return [Math.round(a.height), Math.round(b.bottom - a.bottom), f.scrollHeight - f.clientHeight] }, q);
  for (const w of [1096, 1384, 1864]) { await open(w); await chartReady(); const a = await foot('#tF'); await page.locator('#t th[data-k]').nth(3).click(); await settle(150); const b = await foot('#tF');
    must(Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1 && b[2] <= 1, `${w}: the line ${a} before, ${b} sorted`);
    await allCols(); const all = '.allc .ft', c = await foot(all); await page.locator('.allc th[data-k]').nth(4).click(); await settle(150); const d = await foot(all);
    must(d[1] >= -1 && Math.abs(c[0] - d[0]) <= 1 && d[2] <= 1, `${w}, All columns: the line ${c} before, ${d} sorted`) }
});
await step('FB2 the words of every filter are whole at every width of the list, with the longest pattern and stage (ERRORS M1429)', async () => {
  await open(1990); await chartReady(); await page.evaluate(() => { const c = document.getElementById('fPat'); }); const longest = await page.evaluate(() => { document.getElementById('fPatB').click(); const e = [...document.querySelectorAll('#fPat label.ck')].sort((a, b) => b.textContent.length - a.textContent.length)[0]; return e.querySelector('input').dataset.pk }); await page.keyboard.press('Escape');
  const cut = () => page.evaluate(() => { const row = document.getElementById('tfl'), cv = document.createElement('canvas').getContext('2d'); const bad = [...row.querySelectorAll(':scope > select, :scope > .dd > .sel-b')].filter(e => e.offsetWidth).filter(e => { const c = getComputedStyle(e); if (e.tagName !== 'SELECT') return e.scrollWidth > e.clientWidth + 1; cv.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; return cv.measureText(e.selectedOptions[0].text).width + parseFloat(c.paddingLeft) + parseFloat(c.paddingRight) > e.offsetWidth + 1 }).map(e => e.id); return { bad, over: row.scrollWidth - row.clientWidth, shape: row.className, w: row.offsetWidth } });
  const shapes = new Set();
  for (const pats of ['all', longest, 'continuation_up']) {
    await page.click('#fPatB'); await page.click('#fPat button[data-all="1"]'); if (pats !== 'all') { await page.click('#fPat button[data-all="0"]'); const f = await page.evaluate(() => document.querySelector('#fPat input:checked').dataset.pk); if (f !== pats) { await page.click(`#fPat input[data-pk="${pats}"]`); await page.click(`#fPat input[data-pk="${f}"]`) } } await page.keyboard.press('Escape'); await pickStage('no_breakout');
    for (let w = 1990; w >= 1060; w -= 62) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(60); const q = await cut(); shapes.add(q.shape); must(!q.bad.length && q.over <= 0, `${pats} at ${w}: ${JSON.stringify(q)}`) }
    await page.setViewportSize({ width: 1990, height: 900 }); await page.waitForTimeout(60);
  }
  must(shapes.size >= 3, `the widths showed ${[...shapes]}`);
});
await step('ST1 the stage the engine calls confirmed reads "In play" (PS-R10): the Stage choices, the table, the chart\'s line', async () => {
  await open(1440); await chartReady();
  await page.click('#fStB');
  const choices = await page.evaluate(() => [...document.querySelectorAll('#fSt > .si, #fSt .sg')].map(e => (e.matches('.sg') ? [...e.querySelectorAll('[data-st]')] : [e]).map(b => b.textContent).join(' ')));
  must(choices.join('|') === 'All stages|All active Forming Awaiting In play|All closed Reached Failed Expired Not broken out', `the Stage choices: ${choices}`); await page.keyboard.press('Escape');
  await pickStage('confirmed'); await page.waitForTimeout(200);
  const st = await page.evaluate(() => [...new Set([...document.querySelectorAll('#t tbody tr[data-k]')].map(r => r.cells[3].innerText.trim()))]);
  must(st.length === 1 && st[0] === 'In play', `the table's stages: ${st}`);
  must(/Stage\s+In play/.test(await page.locator('#lv').innerText()), 'the chart\'s line does not say In play');
  must(!(await page.locator('#t').innerText()).includes('Confirmed'), '"Confirmed" in the table');
});
await step('PM1 the Pattern menu shows whole, past the list\'s edge, at every width (ERRORS M961: the panel clipped it)', async () => {
  for (const w of [1440, 1152, 390]) {
    await open(w);
    await page.evaluate(() => { const r = document.querySelector('#tfl').getBoundingClientRect(); scrollBy(0, r.top - 10) }); await page.waitForTimeout(150);
    await page.locator('#fPatB').click(); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const e = document.getElementById('fPat'), q = e.getBoundingClientRect();
      const pts = [[q.left + 6, q.top + 6], [q.right - 6, q.top + 6], [q.left + 6, Math.min(q.bottom, innerHeight) - 6], [q.right - 6, Math.min(q.bottom, innerHeight) - 6]];
      return { box: [q.left, q.top, q.right, q.bottom].map(Math.round), seen: pts.map(([x, y]) => { const h = document.elementFromPoint(x, y); return !!h && e.contains(h) }) } });
    must(r.seen.every(Boolean), `${w}: the Pattern menu is cut ${JSON.stringify(r)}`);
    await page.keyboard.press('Escape');
    await noSideways();
  }
});
await step('PM2 the Pattern menu (D6, the user 2026-12-23: "pindah ke atas tulisan select all dan only one"): Select all and Only one over the list and in view while it scrolls, first in the Tab order; the list ends on a whole row (T2); a choice keeps the focus and the list\'s scroll (KS-10)', async () => {
  for (const [w, theme] of [[1440, 'light'], [1152, 'dark'], [390, 'light']]) {
    await open(w, theme); await chartReady();
    await page.evaluate(() => { const r = document.querySelector('#tfl').getBoundingClientRect(); scrollBy(0, r.top - 10) }); await page.waitForTimeout(150);
    await page.locator('#fPatB').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    const at = () => page.evaluate(() => { const pop = document.getElementById('fPat'), l = pop.querySelector('.pl'), q = l.getBoundingClientRect(), bs = [...pop.querySelectorAll('button[data-all]')].map(b => { const r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: b.textContent, top: r.top, bottom: r.bottom, seen: h === b } });
      const rows = [...l.children].map(e => e.getBoundingClientRect().bottom).filter(b => b <= q.top + l.clientHeight + 0.5);
      return { bs, listTop: q.top, cut: q.top + l.clientHeight - Math.max(...rows), scrolls: l.scrollHeight > l.clientHeight + 1, y: l.scrollTop, popScrolls: pop.scrollHeight > pop.clientHeight + 1 } });
    const a = await at();
    must(a.bs.map(b => b.t).join('|') === 'Select all|Only one' && a.bs.every(b => b.seen && b.bottom <= a.listTop + 0.5), `${w}: the controls are not over the list ${JSON.stringify(a)}`);
    must(a.scrolls && !a.popScrolls && Math.abs(a.cut) <= 0.5, `${w}: the list's last row is cut by ${a.cut.toFixed(2)} px, or the menu itself scrolls ${JSON.stringify(a)}`);
    const focus = () => page.evaluate(() => { const e = document.activeElement; return e.dataset.all ? (e.dataset.all === '1' ? 'all' : 'one') : e.dataset.pk || e.id });
    const order = []; for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); order.push(await focus()) }
    const firstPk = await page.evaluate(() => document.querySelector('#fPat input[data-pk]').dataset.pk);
    must(order.join() === `all,one,${firstPk}`, `${w}: the Tab order is ${order}`);
    await page.evaluate(() => { const l = document.querySelector('#fPat .pl'); l.scrollTop = l.scrollHeight }); await page.waitForTimeout(80);
    const b = await at(); must(b.y > 0 && b.bs.every((x, i) => x.seen && Math.abs(x.top - a.bs[i].top) < 0.5), `${w}: the controls moved as the list scrolled ${JSON.stringify([a.bs, b.bs])}`);
    // the choice by the keyboard: the focus on its control, the list where it was, the marks (and what is read aloud) as chosen
    const marks = () => page.evaluate(() => [...document.querySelectorAll('#fPat label.ck')].map(l => [l.querySelector('input').checked, l.getAttribute('aria-checked') === 'true']));
    await page.locator('#fPat button[data-all="0"]').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    let m = await marks(); must(m.filter(x => x[0]).length === 1 && m.every(x => x[0] === x[1]), `${w}: Only one left ${m.filter(x => x[0]).length} patterns chosen`);
    must(await focus() === 'one' && (await at()).y === b.y, `${w}: after Only one the focus is on "${await focus()}", the list at ${(await at()).y} (was ${b.y})`);
    await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    m = await marks(); must(m.every(x => x[0] && x[1]) && await focus() === 'all' && await page.locator('#fPatT').innerText() === 'All patterns', `${w}: Select all: ${m.filter(x => x[0]).length} of ${m.length}, the focus on "${await focus()}"`);
    await page.locator('#fPat label.ck').last().click(); await page.waitForTimeout(150);
    m = await marks(); must(!m[m.length - 1][0] && !m[m.length - 1][1], `${w}: a pattern taken off still reads as chosen`);
    await page.keyboard.press('Escape'); must(await focus() === 'fPatB', `${w}: Esc did not give the focus back`);
  }
});
await step('ST2 CP83: a pattern that ended before its breakout reads "Not broken out", with no target, no invalidation and its reason; each way of closing is a choice of its own', async () => {
  await open(1440); await chartReady();
  await pickStage('no_breakout'); await page.waitForTimeout(250); await allCols();
  const t = await page.evaluate(() => {
    const heads = [...document.querySelectorAll('.allc thead th')].map(th => th.innerText.trim()), col = (re) => heads.findIndex(h => re.test(h));
    const rows = [...document.querySelectorAll('.allc tbody tr[data-k]')];
    return { n: rows.length, st: [...new Set(rows.map(r => r.cells[3].innerText.trim()))], tg: [...new Set(rows.map(r => r.cells[col(/^Target/)].innerText.trim()))],
      inv: [...new Set(rows.map(r => r.cells[col(/^(Invalidation|Fails at)/)].innerText.trim()))], tob: [...new Set(rows.map(r => r.cells[col(/^(To breakout|To go)/)].innerText.trim()))],
      title: rows[0]?.cells[3].querySelector('.qt')?.getAttribute('title') ?? '' };
  });
  must(t.n > 0, 'the fixture has no pattern that ended before its breakout');
  must(t.st.length === 1 && t.st[0] === 'Not broken out', `the stages: ${t.st}`);
  must(t.tg.join() === '—' && t.inv.join() === '—' && t.tob.join() === '—', `target ${t.tg}, invalidation ${t.inv}, to breakout ${t.tob}`);
  must(/^Not broken out: (broke the other way|ran out of time): /.test(t.title), `the tag's reason: "${t.title}"`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const steps = await page.locator('#steps').innerText(), lv = await page.locator('#lv').innerText();
  must(/Not broken out .*(broke the other way|ran out of time)/.test(steps.replace(/\s+/g, ' ')), `the chart's steps: ${steps}`);
  must(!/Target|Invalidation/.test(lv), `the chart's figures name a target or an invalidation: ${lv}`);
  for (const [v, w] of [['reached', 'Reached'], ['closed', null]]) {
    await pickStage(v); await page.waitForTimeout(200);
    const st = await page.evaluate(() => [...new Set([...document.querySelectorAll('#t tbody tr[data-k]')].map(r => r.cells[3].innerText.trim()))]);
    must(w ? st.length === 1 && st[0] === w : st.every(x => ['Reached', 'Failed', 'Expired', 'Not broken out'].includes(x)), `${v}: ${st}`);
  }
  must(!(await page.locator('#t').innerText()).includes('Failed early'), '"Failed early" in the table');
  await pickStage('act'); await page.waitForTimeout(200);
});
await step('SO1 no default-order line under the table\'s title (PS-R11); "Sorted by … · Clear sort" while sorted (T9)', async () => {
  await open(1440); await chartReady();
  must(await page.locator('#tSort').isHidden() && !(await page.locator('text=/Default order/').count()), 'a line in the default order');
  await page.locator('#t th[data-k="val"]').click(); await page.waitForTimeout(150);
  must(/^Sorted by Value 20D/.test(await page.locator('#tSort').innerText()), 'no sort line while sorted');
  await page.locator('#tSort [data-clr]').click(); await page.waitForTimeout(150);
  must(await page.locator('#tSort').isHidden(), 'the line stayed after Clear sort');
});
await step('TX1 a row chosen while its bars load or are refused: its own title, dates, legend, figures, marks and steps, none of the former row\'s (the coordinator 2026-12-18)', async () => {
  await open(1440, 'light', { set: 'packs=0' }); await chartReady();
  const A = await page.locator('#t tbody tr.on').getAttribute('data-k'), rowOf = k => SCREEN.find(r => keyOf(r) === k), ra = rowOf(A);
  const texts = () => page.evaluate(() => ({ t: document.getElementById('cT').innerText, s: document.getElementById('cS').innerText, lg: document.getElementById('lg').innerHTML, lv: document.getElementById('lv').innerText, mk: document.getElementById('mk').innerText, st: document.getElementById('steps').innerText, msg: document.getElementById('cMsg').hidden ? '' : document.getElementById('cMsg').innerText }));
  const a = await texts();
  const ks = await page.evaluate(() => [...document.querySelectorAll('#t tbody tr[data-k]')].map(r => r.dataset.k));
  const B = ks.map(rowOf).find(r => r && r.ticker !== ra.ticker && r.dir !== ra.dir && r.breakout !== ra.breakout);
  must(B, 'no row of the other direction');
  await set('barsdelay=2500');
  await page.locator(`#t tbody tr[data-k="${keyOf(B)}"]`).click(); await page.waitForTimeout(150);
  const b = await texts(), brk = `Breakout ${Math.round(B.breakout).toLocaleString('en-US')}`;
  must(b.t.includes(B.ticker) && b.lv.includes(brk) && !b.lv.includes(`Breakout ${Math.round(ra.breakout).toLocaleString('en-US')}`), `while loading the figures are not the new row's: ${JSON.stringify(b)}`);
  must(b.s !== a.s && b.lg.includes(B.dir === 1 ? 'var(--up)' : 'var(--down)') && b.st !== a.st && /^Loading /.test(b.msg), `while loading the dates, legend or steps are the former row's: ${JSON.stringify([a, b])}`);
  await chartReady(); expected = [/status of 503/];
  await set('barsdelay=0&barsfail=1');
  const C = ks.map(rowOf).find(r => r && r.ticker !== ra.ticker && r.ticker !== B.ticker && r.dir === ra.dir);
  await page.locator(`#t tbody tr[data-k="${keyOf(C)}"]`).click(); await page.waitForTimeout(600);
  const c = await texts();
  must(c.t.includes(C.ticker) && c.lv.includes(`Breakout ${Math.round(C.breakout).toLocaleString('en-US')}`) && /did not answer/.test(c.msg) && c.s !== b.s, `a refused read left the former row's texts: ${JSON.stringify(c)}`);
});

/* ---------- T: the table ---------- */
await step('T9 a header sorts (several keys, marks with their rank), the columns stay; the third click gives the default back', async () => {
  await open(1440); await chartReady();
  const edges = () => page.evaluate(() => [...document.querySelectorAll('#t thead th')].map(h => Math.round(h.getBoundingClientRect().left)));
  const e0 = await edges(), first = () => page.locator('#t tbody tr[data-k]').first().getAttribute('data-k');
  const f0 = await first();
  await page.locator('#t th[data-k="val"]').click(); await page.waitForTimeout(150);
  const vals = await page.evaluate(() => [...document.querySelectorAll('#t tbody tr[data-k]')].slice(0, 5).map(r => r.cells[[...document.querySelectorAll('#t thead th')].findIndex(h => h.dataset.k === 'val')].innerText));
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
  const s = await timed(() => document.querySelector('#t th[data-k="tot"]').click());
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
  must(await page.locator('#mx tr.fr.open').count() === 6 && await subs() === 16 && /Collapse all/.test(await page.locator('#mxAll').innerText()), 'Expand all did not open every family');
  await page.locator('#mxAll').click(); await page.waitForTimeout(100);
  must(await subs() === 0, 'Collapse all left a family open');
  await page.locator('#mx th[data-fam="0"]').click(); await page.waitForTimeout(100);
  must(await subs() === 3, 'a click did not open Flag and pennant');
  /* CP91 A: the tree: one vertical line from the family's glyph down to the last sub-pattern's middle, a branch to each name,
     every branch at the line's x and ending before the sub-pattern's glyph */
  const tree = await page.evaluate(() => {
    const fam = document.querySelector('#mx tr.fr.open th.l'), fb = fam.getBoundingClientRect(), fa = getComputedStyle(fam, '::after');
    const subs = [...document.querySelectorAll('#mx tr.sub')].map(tr => { const th = tr.querySelector('th.l'), tg = th.querySelector('.tg'), b = th.getBoundingClientRect();
      const v = getComputedStyle(tg, '::before'), hz = getComputedStyle(tg, '::after'), gl = th.querySelector('svg').getBoundingClientRect(), t = tg.getBoundingClientRect();
      return { last: tr.classList.contains('last'), x: t.left - b.left, vBottom: v.bottom, hTop: hz.top, hEnd: t.left + parseFloat(hz.width), glyph: gl.left, line: v.borderLeftStyle, col: v.borderLeftColor } });
    return { famLine: fa.content !== 'none' && fa.borderLeftStyle === 'solid', famX: parseFloat(fa.left), subs };
  });
  must(tree.famLine && tree.subs.length === 3 && tree.subs.filter(q => q.last).length === 1 && tree.subs[2].last, `the tree's family line or its last mark ${JSON.stringify(tree)}`);
  must(tree.subs.every(q => q.line === 'solid' && Math.abs(q.x - tree.famX) < 0.6 && q.hEnd < q.glyph), `a branch off the family's line or over the glyph ${JSON.stringify(tree.subs)}`);
  must(tree.subs.slice(0, 2).every(q => q.vBottom === '0px') && tree.subs[2].vBottom !== '0px', `the line does not stop at the last sub-pattern (└) ${JSON.stringify(tree.subs)}`);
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

/* ---------- CP239, CP240, CP241 (the user 2026-12-26): the borders, the heatmap's bar and hover, the instant chart ---------- */
await step('SP1 the borders between the panels (CP239, C19, T12): dragged beside and under the chart, each panel at its least size at most, no text selected; the columns come with the width; kept after a reload; the arrow keys; a double-click gives the default back; one column on a phone has none', async () => {
  await open(1440); await chartReady();
  const box = () => page.evaluate(() => { const w = s => document.querySelector(s).getBoundingClientRect(), k = document.querySelectorAll('#t thead th').length; return { chart: w('.chartc').width, table: w('.tabc').width, chartH: w('.chartc').height, heat: w('.heatc').height, cols: k, svg: document.querySelector('#cvw > svg').getBoundingClientRect().width, cvw: document.getElementById('cvw').clientWidth, over: document.documentElement.scrollWidth - innerWidth } });
  const drag = async (sel, dx, dy) => { const b = await page.locator(sel).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(x + dx * i / 8, y + dy * i / 8); const on = await page.evaluate(() => [document.documentElement.classList.contains('spl-drag'), getSelection().toString().length]); await page.mouse.up(); await page.waitForTimeout(300); must(on[0] && on[1] === 0, `while dragged: ${JSON.stringify(on)}`) };
  const a = await box(); await drag('#splV', -150, 0); const b = await box();
  must(Math.abs(b.table - a.table - 150) <= 2 && b.cols > a.cols && Math.abs(b.svg - b.cvw) <= 1, `the border moved 150 px to the left: ${JSON.stringify([a, b])}`);
  await drag('#splH', 0, -70); const c = await box(); must(Math.abs(c.heat - b.heat - 70) <= 2 && Math.abs(c.chartH + c.heat - b.chartH - b.heat) <= 1.5, `the border moved 70 px up: ${JSON.stringify([b, c])}`);
  await page.reload(); await page.waitForFunction(() => document.body.dataset.ready); await chartReady(); await settle(300); const d = await box(); must(Math.abs(d.table - c.table) <= 1.5 && Math.abs(d.heat - c.heat) <= 1.5, `after a reload: ${JSON.stringify([c, d])}`);
  await drag('#splV', -900, 0); await drag('#splH', 0, -900); const e = await box(); must(e.chart >= 439 && e.chartH >= 359, `the chart went under its least size: ${JSON.stringify(e)}`);
  await drag('#splV', 1200, 0); await drag('#splH', 0, 900); const f = await box(); must(f.table >= 539 && f.heat >= 151 && f.over <= 1, `the list or the heatmap went under its least size: ${JSON.stringify(f)}`);
  await page.locator('#splV').focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200); must(Math.abs((await box()).table - f.table - 24) <= 1.5, 'the arrow key did not move the border');
  await page.locator('#splV').dblclick(); await page.locator('#splH').dblclick(); await page.waitForTimeout(300); const g = await box(); must(Math.abs(g.table - a.table) <= 1 && Math.abs(g.heat - a.heat) <= 1 && await page.evaluate(() => localStorage.getItem('edge.pattern_split')) === null, `a double-click did not give the default back: ${JSON.stringify([a, g])}`);
  await open(390); must(!(await page.locator('#splV').isVisible()) && !(await page.locator('#splH').isVisible()), 'a border to drag on a phone');
});
await step('SP2 a border dragged over 60 moves on a CPU slowed 4 times: at most one long task in two moves and at most 25 ms of layout and style work per move (PAGE_PERFORMANCE rule 3, ERRORS M972), beside and under the chart', async () => {
  const said = [];
  for (const [sel, dx, dy] of [['#splV', -2, 0], ['#splH', 0, -1.5]]) {
    await open(1440); await chartReady(); await settle(300); const b = await page.locator(sel).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Performance.enable');
    const met = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(q => [q.name, q.value]));
    await page.evaluate(() => { window.__lt = 0; new PerformanceObserver(l => { window.__lt += l.getEntries().length }).observe({ type: 'longtask' }) });
    await page.mouse.move(x, y); await settle(100); const m0 = await met(); await page.mouse.down(); const N = 60; for (let i = 1; i <= N; i++) await page.mouse.move(x + i * dx, y + i * dy); await page.mouse.up(); await settle(400);
    const m1 = await met(), lt = await page.evaluate(() => window.__lt), per = ((m1.LayoutDuration - m0.LayoutDuration) + (m1.RecalcStyleDuration - m0.RecalcStyleDuration)) * 1000 / N; await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    said.push(`${sel} ${lt} long tasks, ${per.toFixed(1)} ms a move`); must(lt <= N / 2 && per <= 25, `${sel}: long tasks ${lt} of ${N} moves, ${per.toFixed(1)} ms of layout and style per move`);
  }
  note.push(`SP2: ${said.join('; ')}`);
});
await step('HM1 the heatmap (CP240): the bar over every timeframe counts and filters; a timeframe\'s head filters and fades the others; the tile under the pointer turns full colour with its names bold and its count light on it, both themes', async () => {
  for (const theme of ['light', 'dark']) {
    await open(1440, theme); await chartReady();
    const bars = await page.evaluate(() => [...document.querySelectorAll('#mx tr.fr')].map(tr => { const n = +tr.querySelector('td.ex b').textContent.replace(/\D/g, ''), t = [...tr.querySelectorAll('td[data-fcell]')].reduce((a, td) => a + (+td.textContent || 0), 0); return [n, t] }));
    must(bars.length >= 6 && bars.every(([n, t]) => n === t), `a bar's count is not its row's sum: ${JSON.stringify(bars)}`);
    const all = page.locator('#mx tr.fr td.ex').first(), types = (await all.getAttribute('data-every')).split(','), n0 = await page.locator('#tS').innerText();
    await all.click(); await page.waitForTimeout(250); must((await page.locator('#tS').innerText()).startsWith(String(bars[0][0].toLocaleString('en-US')) + ' on ') && types.length >= 2, `the bar did not filter the list to its ${bars[0][0]}: ${await page.locator('#tS').innerText()}`);
    await page.locator('#mx tr.fr td.ex').first().click(); await page.waitForTimeout(250); must(await page.locator('#tS').innerText() === n0, 'the bar clicked again did not give every pattern back');
    await page.locator('#mx th[data-tfh="4h"]').click(); await page.waitForTimeout(250);
    const h = await page.evaluate(() => ({ tf: [...new Set([...document.querySelectorAll('#t tbody tr[data-k]')].map(r => r.cells[1].innerText.trim()))], far: [...document.querySelectorAll('#mx td.far')].length, near: [...document.querySelectorAll('#mx td[data-fcell*="|4h|"]')].some(t => t.classList.contains('far')), sel: document.getElementById('fTfS').value, focus: document.activeElement?.dataset?.tfh }));
    must(h.tf.join() === '4h' && h.far > 0 && !h.near && h.sel === '4h' && h.focus === '4h', `the 4h head: ${JSON.stringify(h)}`);
    await page.keyboard.press('Enter'); await page.waitForTimeout(250); must(await page.locator('#tS').innerText() === n0 && !(await page.locator('#mx td.far').count()), 'the head again did not give every timeframe back');
    // hover: the tile's own colour whole, its count readable on it, and the names it stands under in bold
    const sel = await page.evaluate(() => { const c = [...document.querySelectorAll('#mx td[data-fcell]')].filter(t => +t.textContent > 0); return c.slice(0, 6).map(t => `#mx td[data-fcell="${t.dataset.fcell}"]`) });
    for (const q of sel) { const b = await page.locator(q).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(260);
      const m = await page.evaluate(x => { const td = document.querySelector(x), cs = getComputedStyle(td), cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3) }, lum = c => { const v = rgb(c).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] };
        const a = lum(cs.backgroundColor), b = lum(cs.color), pr = document.createElement('i'); pr.style.color = td.classList.contains('u') ? 'var(--up)' : 'var(--down)'; document.body.appendChild(pr); const full = rgb(getComputedStyle(pr).color).join() === rgb(cs.backgroundColor).join(); pr.remove();
        return { full, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), names: [...document.querySelectorAll('#mx .nmd')].map(e => e.textContent.trim()) } }, q);
      must(m.full && m.ratio >= 3 && m.names.length === 3, `${theme} ${q}: ${JSON.stringify(m)}`) }
    await page.mouse.move(5, 5); await page.waitForTimeout(80); must(!(await page.locator('#mx .nmd').count()), 'a name stayed bold after the pointer left');
  }
});
await step('MF1 More and the filters in the list\'s head (CP239): More opens in the window with its own filters, counts those chosen, Esc closes it; a filter changed is marked and Reset comes and goes; at 1440, 1152 and 390', async () => {
  for (const w of [1440, 1152, 390]) {
    await open(w); await chartReady(); if (w < 1000) await page.evaluate(() => scrollTo(0, scrollY + document.getElementById('tfl').getBoundingClientRect().top - 60)); await page.waitForTimeout(100);
    must(await page.locator('#fReset').isHidden(), `${w}: Reset with nothing to reset`);
    await page.locator('#fMoreB').click(); await page.waitForTimeout(100); const q = await page.evaluate(() => { const b = document.getElementById('fMore').getBoundingClientRect(), pts = [[b.left + 4, b.top + 4], [b.right - 4, b.top + 4], [b.left + 4, b.bottom - 4], [b.right - 4, b.bottom - 4]]; return { l: b.left, r: innerWidth - b.right, b: innerHeight - b.bottom, seen: pts.every(([x, y]) => document.getElementById('fMore').contains(document.elementFromPoint(x, y))) } });
    must(q.l >= 0 && q.r >= 0 && q.b >= 0 && q.seen, `${w}: More is cut by the window: ${JSON.stringify(q)}`);
    await page.selectOption('#fTgt', { index: 1 }); await page.waitForTimeout(150); must(/1/.test(await page.locator('#fMoreT').innerText()) && await page.locator('#fReset').isVisible(), `${w}: a filter in More is not told: "${await page.locator('#fMoreT').innerText()}"`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100); must(await page.locator('#fMore').isHidden() && await page.evaluate(() => document.activeElement?.id === 'fMoreB'), `${w}: Esc did not close More and give the focus back`);
    await page.locator('#fReset').click(); await page.waitForTimeout(150); must(await page.locator('#fReset').isHidden() && !/\d/.test(await page.locator('#fMoreT').innerText()), `${w}: Reset left a filter`); await noSideways();
  }
});
await step('IN1 the instant chart (CP241): the candles of the rows in view are read together before a click; a row clicked draws within 50 ms with no file read, though a file takes 400 ms; the whole history comes when the pointer is on the chart, the view unmoved; without kept candles the chart reads the files as before', async () => {
  const packs0 = (await asks()).packs.length; await open(1440, 'light', { set: 'barsdelay=400' }); await chartReady(); await page.waitForTimeout(300);
  const a0 = await asks(), clicks = () => page.evaluate(async () => { const out = []; for (const k of [...document.querySelectorAll('#t tbody tr[data-k]')].slice(1, 11).map(r => r.dataset.k)) { const t0 = performance.now(); document.querySelector(`#t tbody tr[data-k="${CSS.escape(k)}"]`).click(); while (!document.querySelector('#cvw > svg') || !document.getElementById('cMsg').hidden) await new Promise(r => setTimeout(r, 1)); out.push(performance.now() - t0) } return out.sort((x, y) => x - y) });
  const ms = await clicks(), a1 = await asks(); must(ms[5] <= 50 && ms[9] <= 100 && a1.bars === a0.bars, `a click took ${ms.map(x => x.toFixed(0)).join(' ')} ms and read ${a1.bars - a0.bars} files`);
  must(a1.packs.length - packs0 <= 12 && a1.packs.every(x => x.tickers.length <= 60), `${a1.packs.length - packs0} requests of kept candles`);
  // rows further down come with their candles too: the list scrolled, then a click
  await page.evaluate(() => { document.getElementById('tw').scrollTop = 3000 }); await page.waitForTimeout(400);
  const far = await page.evaluate(async () => { const tw = document.getElementById('tw').getBoundingClientRect(), r = [...document.querySelectorAll('#t tbody tr[data-k]')].find(x => x.getBoundingClientRect().top > tw.top + 100), t0 = performance.now(); r.click(); while (!document.querySelector('#cvw > svg') || !document.getElementById('cMsg').hidden) await new Promise(q => setTimeout(q, 1)); return performance.now() - t0 }); must(far <= 50 && (await asks()).bars === a1.bars, `a row further down took ${far.toFixed(0)} ms`);
  const v0 = await viewR(), p = await plot(), n0 = (await view()).last; await page.mouse.move(p.left + 200, p.top + 100); await page.waitForTimeout(1000); const v1 = await viewR(), n1 = (await view()).last;
  must((await asks()).bars === a1.bars + 1 && n1 >= n0 && ['x0', 'x1', 'y0', 'y1'].every(k => Math.abs(v0[k] - v1[k]) < 0.01), `the whole history: ${JSON.stringify([n0, n1, v0, v1])}`);
  must(await page.locator('#cvw g.axh line').count() === 2, 'the crosshair went as the history came'); await page.mouse.move(5, 5); await page.waitForTimeout(100); must(!(await page.locator('#cvw g.axh line').count()), 'the crosshair stayed after the pointer left');
  await set('packs=0&barsdelay=0'); await page.reload(); await page.waitForFunction(() => document.body.dataset.ready); await chartReady(); const b0 = (await asks()).bars; await page.locator('#t tbody tr[data-k]').nth(4).click(); await chartReady(); must((await asks()).bars > b0, 'without kept candles no file was read');
  note.push(`IN1: a click to the chart ${ms[5].toFixed(1)} ms (the slowest ${ms[9].toFixed(1)}), a row further down ${far.toFixed(1)}`);
});

/* ---------- S: the screen, the settings ---------- */
await step('S1 the Screen toggles (15m, 1h, 4h and 1D all on by default, PS-R14; CP63), Alt+S and the progress in the Screen button; the screen asks the timeframes chosen', async () => {
  const n0 = (await asks()).scan;
  await open(1440, 'light', { set: 'polls=3' }); await chartReady();
  const on = await page.evaluate(() => [...document.querySelectorAll('[data-sc]')].map(b => `${b.dataset.sc}:${b.getAttribute('aria-pressed')}`).join(' '));
  must(on === '15m:true 1h:true 4h:true 1D:true', `the Screen toggles at first: ${on}`);
  const a0 = await asks();
  // PS-R14: the stored results the page opens with hold 15m (the user: "Harus dipencet screener dulu baru nongol"); no screen (PS-R12)
  const st0 = a0.stored[a0.stored.length - 1];
  must(JSON.stringify(st0) === JSON.stringify(['15m', '1h', '4h', '1D']), `the page opened with the stored results of ${JSON.stringify(st0)}`);
  must(a0.scan === n0, `opening the page screened ${a0.scan - n0} time(s)`);
  must(await page.locator('#mx thead tr.tf th[colspan]').count() === 4, 'the heatmap has not four timeframes');
  must(!(await page.locator('#mx thead tr.tf th[colspan]').first().evaluate(t => t.classList.contains('off'))) && await page.locator('#mx td[data-fcell*="|15m|"]:not(.z)').count() > 0, 'the heatmap counts no 15m pattern when the page opens');
  must(!(await tfOff('15m')), 'the 15m filter is off when the page opens');
  await pickTf('15m');
  must(/^\d/.test(await page.locator('#tS').innerText()) && await page.locator('#t tbody tr[data-k*="|15m|"]').count() > 0, 'no 15m row in the table when the page opens');
  await pickTf('all');
  // 15m turned off beside Screen: the next screen asks the other three
  await page.locator('[data-sc="15m"]').click();
  must(await page.locator('#bScr').evaluate(b => b.classList.contains('ready')), 'the Screen button is not ready after a change');
  await page.keyboard.press('Alt+s');
  await page.waitForFunction(() => /Screening \d+%/.test(document.getElementById('bScrT').textContent), null, { timeout: 3000 });
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen', null, { timeout: 8000 });
  const a = await asks(), last = a.bodies[a.bodies.length - 1];
  must(JSON.stringify(last.timeframes) === JSON.stringify(['1h', '4h', '1D']) && last.profile === 'strict', `asked ${JSON.stringify(last)}`);
  must(await tfOff('15m'), '15m is still on in the heatmap after a screen without it');
  await noSideways();
});
await step('W1 opening the page shows the stored results and screens nothing (PS-R12): no /scan; stored results older than the newest data keep their date and mark Screen ready; none stored, the page says to press Screen, and Screen screens', async () => {
  // the newest stored results: shown, no screen, Screen not marked
  let n0 = (await asks()).scan, p0 = (await asks()).poll;
  await open(1440); await chartReady(); await page.waitForTimeout(1200);
  let a = await asks();
  must(a.scan === n0 && a.poll === p0, `opening the page sent ${a.scan - n0} screen(s) and ${a.poll - p0} poll(s): it wakes the pattern-worker`);
  must(/^\d/.test(await page.locator('#tS').innerText()), 'no stored pattern shown');
  must(!(await page.locator('#bScr').evaluate(b => b.classList.contains('ready'))) && await page.locator('#bScrT').innerText() === 'Screen', 'the Screen button marked or busy with results of the newest data');
  // 1h's stored scan is older than the newest data: shown with its date, Screen marked ready, still no screen
  n0 = a.scan;
  await open(1440, 'light', { set: 'stale=1h' }); await chartReady(); await page.waitForTimeout(800);
  must((await asks()).scan === n0, 'stored results older than the newest data were screened again on opening');
  must(await page.locator('#bScr').evaluate(b => b.classList.contains('ready')), 'the Screen button is not marked ready while 1h is older than the newest data');
  must(/^Last screen /.test(await page.locator('#pPrice').getAttribute('title')) && /^\d/.test(await page.locator('#tS').innerText()), 'the older results are not shown with their date');
  // nothing stored: the page says to press Screen; Screen screens and shows the patterns
  n0 = (await asks()).scan;
  await open(1440, 'light', { set: 'stored=0' }); await page.waitForTimeout(800);
  must((await asks()).scan === n0, 'with nothing stored, opening the page screened');
  const words = [await page.locator('#tF').innerText(), await page.locator('#cMsg').innerText()];
  must(/^No screen of 15m, 1h, 4h, 1D is stored yet\. Press Screen to find the market's chart patterns\.$/.test(words[0]) && /Press Screen/.test(words[1]), `the empty page's words: ${JSON.stringify(words)}`);
  await page.locator('#bScr').click();
  await page.waitForFunction(() => /Screening the market/.test(document.getElementById('tF').innerText), null, { timeout: 3000 });
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen' && /^\d/.test(document.getElementById('tS').innerText), null, { timeout: 8000 });
  must((await asks()).scan === n0 + 1, 'Screen did not screen once');
  await chartReady();
});
await step('S4 a running screen moves and shows (CP246): the timeframes\' buttons fill with their shares, the words before them say how long, a finished timeframe\'s patterns show while the others go on, the chosen chart stays, all marks go at the end', async () => {
  await open(1440, 'light', { set: 'polls=16' }); await chartReady();
  await pickTf('15m'); await page.locator('#t tbody tr[data-k]').nth(2).click(); await chartReady(); const k0 = await page.evaluate(() => document.querySelector('#t tr.on').dataset.k), st0 = (await asks()).stored.length;
  await page.evaluate(() => { window.__svg = document.querySelector('#cvw > svg') });
  const marks = () => page.evaluate(() => ({ w: document.getElementById('scL').textContent, p: [...document.querySelectorAll('[data-sc]')].map(b => [b.dataset.sc, b.classList.contains('scn'), b.style.getPropertyValue('--p')]), head: document.documentElement.scrollWidth <= innerWidth + 1, tops: new Set([...document.querySelectorAll('.head .actions > *')].filter(e => e.offsetWidth).map(e => Math.round((e.getBoundingClientRect().top + e.getBoundingClientRect().bottom) / 2))).size }));
  await page.keyboard.press('Alt+s'); await page.waitForFunction(() => document.querySelectorAll('[data-sc].scn').length === 3, null, { timeout: 5000 });
  const a = await marks(); must(a.p.filter(x => x[1]).map(x => x[0]).join() === '15m,1h,4h' && a.p[3][2] === '1' && a.head && a.tops === 1, `while it runs: ${JSON.stringify(a)}`);
  await page.waitForFunction(() => /ready, still screening/.test(document.getElementById('toast').textContent), null, { timeout: 4000 });
  must((await asks()).stored.length > st0, 'the finished timeframe was not read'); must(await page.evaluate(() => document.querySelector('#t tr.on')?.dataset.k) === k0 && await page.evaluate(() => document.querySelector('#cvw > svg') === window.__svg), 'the chosen pattern or its chart was drawn again for a timeframe it is not of');
  await page.waitForFunction(() => /min left/.test(document.getElementById('scL').textContent), null, { timeout: 14000 });
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen', null, { timeout: 15000 });
  const z = await marks(); must(z.w === 'Screen' && z.p.every(x => !x[1] && !x[2]), `after it: ${JSON.stringify(z)}`);
});
await step('S2 the settings dialog: its two rules and nothing else (CP246), no profile (CP95), Esc, the focus back; Strict | Loose over the matrix shows the stored screen of that profile at once', async () => {
  await open(1440); await chartReady();
  await page.locator('#bSet').click(); must(await page.locator('#dlg').isVisible(), 'no dialog');
  const facts = await page.locator('#dlg').innerText();
  for (const f of ['2 · 3 · 5 · 8', '1 close']) must(facts.includes(f), `the dialog does not state ${f}`);
  must((await page.locator('#dlg dt').allInnerTexts()).join('|') === 'Swing scales|Breakout confirmed by' && !/60 bars|Bollinger|profile/i.test(facts), `the dialog says more than its two rules: ${facts}`);
  await page.keyboard.press('Escape'); must(await page.locator('#dlg').isHidden(), 'Esc did not close it');
  must(await page.evaluate(() => document.activeElement?.id === 'bSet'), 'the focus did not come back');
  must(!(await page.locator('#dlg #pProf').count()) && !(await page.locator('#dlgS').count()), 'the dialog still holds a profile or a Save');
  /* CP95 A (the user 2026-12-20): the segment over the matrix, Strict on at first; Loose reads the stored loose screen, no Screen */
  const seg = () => page.evaluate(() => [...document.querySelectorAll('#fProf button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join('|'));
  must(await seg() === 'Strict*|Loose', `the profile segment ${await seg()}`);
  must(!(await page.locator('#fQ').count()), 'All | Textbook is still there');
  const b0 = await asks();
  await page.locator('#fProf button[data-v="loose"]').click(); await page.waitForTimeout(400);
  const b1 = await asks();
  must(b1.storedProf.slice(b0.storedProf.length).includes('loose') && b1.scan === b0.scan, `Loose did not read the stored loose screen at once: ${JSON.stringify(b1.storedProf.slice(b0.storedProf.length))}, screens ${b0.scan} -> ${b1.scan}`);
  must(await seg() === 'Strict|Loose*' && /^\d/.test(await page.locator('#tS').innerText()), `after Loose: ${await seg()}`);
  must(!(await page.locator('#bScr').evaluate(b => b.classList.contains('ready'))), 'Loose marked a new screen as needed');
  await page.locator('#bScr').click(); await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen', null, { timeout: 8000 });
  const a = await asks(); must(a.bodies[a.bodies.length - 1].profile === 'loose', 'the screen did not ask the loose profile');
});
await step('S5 Strict | Loose pressed while a screen runs, or whose stored screen cannot be read: the segment always says what the list shows (check round 2026-12-26, E4-2)', async () => {
  const seg = () => page.evaluate(() => document.querySelector('#fProf button.on').dataset.v), pill = () => page.locator('#pPrice').getAttribute('title'), n = () => page.locator('#tS').innerText();
  await open(1440, 'light', { set: 'polls=6' }); await chartReady(); const strict = await n();
  await page.locator('#bScr').click(); await page.waitForTimeout(200); await page.locator('#fProf button[data-v="loose"]').click(); await page.waitForTimeout(500);
  const loose = await n(); must(loose !== strict && await seg() === 'loose' && /loose/i.test(await pill()), `during the screen: ${await seg()}, ${loose} against ${strict}, ${await pill()}`);
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen', null, { timeout: 15000 }); await page.waitForTimeout(200);
  must(await seg() === 'loose' && await n() === loose && /loose/i.test(await pill()), `after it: ${await seg()}, ${await n()}, ${await pill()}`);
  await page.locator('#fProf button[data-v="strict"]').click(); await page.waitForTimeout(400); must(await n() === strict, `Strict again: ${await n()}`);
  await set('fail=1'); expected.push(/503/); await page.locator('#fProf button[data-v="loose"]').click(); await page.waitForTimeout(500); await set('fail=0');
  must(await seg() === 'strict' && await n() === strict, `a stored screen that cannot be read: ${await seg()}, ${await n()}`);
});
await step('S3 a timeframe the publication does not serve (CP76): the Screen screens the others; the heatmap\'s note, the toast and the 15m toggle say which is not available; the next screen asks it again and the marks go', async () => {
  // the page opens with the stored results of every timeframe (PS-R14: 15m on by default); then a publication without 15m
  await open(1440, 'light', { expect: [/status of 400/] }); await chartReady(); await set('unavailable=15m');
  const n0 = (await asks()).bodies.length;
  await page.locator('#bScr').click();
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen' && !document.getElementById('bScr').hasAttribute('aria-busy'), null, { timeout: 8000 });
  const asked = (await asks()).bodies.slice(n0).map(b => b.timeframes.join(','));
  must(JSON.stringify(asked) === JSON.stringify(['15m,1h,4h,1D', '1h,4h,1D']), `the screen did not ask the served timeframes again: ${JSON.stringify(asked)}`);
  const words = '15m data is not available right now; screened 1h, 4h and 1D.';
  must(await page.locator('#mNote').isVisible() && await page.locator('#mNote').innerText() === words, `the heatmap's note: "${await page.locator('#mNote').innerText().catch(() => '')}"`);
  must(await page.locator('#toast').innerText() === words, `the toast: "${await page.locator('#toast').innerText()}"`);
  // the toggle marked as the heatmap marks a timeframe not in the last screen (stripes, grey words), still chosen, its title saying why
  const tog = await page.evaluate(() => { const b = document.querySelector('[data-sc="15m"]'), c = getComputedStyle(b), on = getComputedStyle(document.querySelector('[data-sc="1h"]'));
    return { na: b.classList.contains('na'), pressed: b.getAttribute('aria-pressed'), title: b.title, stripes: /repeating-linear-gradient/.test(c.backgroundImage), grey: c.color !== on.color } });
  must(tog.na && tog.pressed === 'true' && tog.title === '15m data is not available right now; the last screen read 1h, 4h and 1D. The next screen asks it again.' && tog.stripes && tog.grey, `the 15m toggle: ${JSON.stringify(tog)}`);
  const f15 = page.locator('#fTf button[data-v="15m"]');
  must(await f15.isDisabled() && (await f15.getAttribute('title')) === '15m data is not available right now; the last screen read 1h, 4h and 1D', `the heatmap's 15m filter: ${await f15.getAttribute('title')}`);
  must(/not available right now/.test(await page.locator('#mx thead tr.tf th[colspan]').first().getAttribute('title')), 'the heatmap\'s 15m head does not say why');
  must(await page.locator('#t tbody tr[data-k*="|15m|"]').count() === 0 && await page.locator('#t tbody tr[data-k]').count() > 5, 'the table does not hold the screen of 1h, 4h and 1D');
  must(!(await page.locator('#bScr').evaluate(b => b.classList.contains('ready'))), 'the Screen button is marked ready for a timeframe the publication does not serve');
  await noSideways();
  // the note takes room from the heatmap's list: its last row still whole (T2)
  const hf = await heatFit(); must(!hf.scrolls || Math.abs(hf.cut) <= 0.5, `with the note the heatmap's last row is cut by ${hf.cut.toFixed(2)} px`);
  // two timeframes missing: both named (any timeframe, not only 15m)
  await set('unavailable=15m,4h'); await page.locator('#bScr').click();
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen' && !document.getElementById('bScr').hasAttribute('aria-busy'), null, { timeout: 8000 });
  must(await page.locator('#mNote').innerText() === '15m and 4h data is not available right now; screened 1h and 1D.', `two missing: "${await page.locator('#mNote').innerText()}"`);
  // served again: the next screen asks every timeframe, reads 15m, and the marks go
  // (while it runs the stored patterns of 15m may show again: the note never names a timeframe both as missing and as read, E4-5)
  await page.evaluate(() => { window.__notes = []; new MutationObserver(() => window.__notes.push(document.getElementById('mNote').textContent)).observe(document.getElementById('mNote'), { childList: true, characterData: true, subtree: true }) });
  await set('unavailable=&polls=8'); await page.locator('#bScr').click();
  await page.waitForFunction(() => document.getElementById('bScrT').textContent === 'Screen' && !document.getElementById('bScr').hasAttribute('aria-busy'), null, { timeout: 8000 });
  const a = await asks(); must(a.bodies[a.bodies.length - 1].timeframes.join(',') === '15m,1h,4h,1D', `the next screen did not ask 15m again: ${JSON.stringify(a.bodies.slice(-1))}`);
  must(await page.locator('#mNote').isHidden() && !(await page.locator('[data-sc="15m"]').evaluate(b => b.classList.contains('na') || !!b.title)) && !(await f15.isDisabled()), 'the marks stayed once 15m was served again');
  { const both = await page.evaluate(() => window.__notes.filter(t => { const [off, on] = t.split(' data is not available right now'); return on && (off.match(/15m|1h|4h|1D/g) ?? []).some(x => (on.match(/15m|1h|4h|1D/g) ?? []).includes(x)) })); must(!both.length, `the note contradicts itself: ${both[0]}`); await set('polls=2') }
  // none of the chosen served: the refusal names the ones served, the last screen stays
  await page.locator('[data-sc="1h"]').click(); await page.locator('[data-sc="4h"]').click(); await page.locator('[data-sc="1D"]').click();
  const n1 = await page.locator('#tS').innerText(); await set('unavailable=15m'); await page.locator('#bScr').click(); await page.waitForTimeout(600);
  must(/does not serve the 15m bars; choose among 1D, 4h, 1h/.test(await page.locator('#toast').innerText()) && await page.locator('#tS').innerText() === n1, 'with only 15m chosen, the refusal or the last screen is not right');
});
await step('S4 the service down at the first screen: the page says so and how to go on', async () => {
  await open(1440, 'light', { set: 'fail=1', expect: [/status of 503/] });
  must(/did not answer/.test(await page.locator('#tF').innerText()) && await page.locator('#tF [data-again]').isVisible(), 'no message in the table');
  must(/did not answer/.test(await page.locator('#cMsg').innerText()) && await page.locator('#cMsg [data-again]').isVisible(), 'no message in the chart');
});

await step('S6 Try again does again what failed: the read of the stored screens, which may find none, or the screen itself (ERRORS M1980)', async () => {
  const words = () => page.locator('#tF').innerText();
  await open(1440, 'light', { set: 'fail=1&stored=0', expect: [/status of 503/] });
  must(/did not answer/.test(await words()), 'the failure is not told');
  await set('fail=0'); await page.locator('#tF [data-again]').click();
  await page.waitForFunction(() => /Press Screen to find/.test(document.querySelector('#tF').innerText));
  must(!await page.locator('[data-again]').count(), 'the old failure stays');
  await set('fail=1'); expected.push(/503/); await page.locator('#bScr').click(); await page.locator('#tF [data-again]').waitFor();
  await set('fail=0'); await page.locator('#tF [data-again]').click();
  await page.waitForFunction(() => document.querySelector('#bScr').getAttribute('aria-busy') === 'true' || document.querySelector('#tF tbody tr, #tF [role=row]'), null, { timeout: 3000 });
});

for (const s of done) console.log(s);
for (const s of note) console.log('note ' + s);
console.log(fails.length ? `\n${fails.length} FAILED:\n${fails.join('\n')}` : `\nall ${done.length} steps passed`);
await ctx?.close(); await browser.close(); local.srv.close();
process.exit(fails.length ? 1 : 0);
