/* EXEC-SECTOR-WINDOWS (go user 2026-12-13): the expand windows of the final mockups (src/xv*.ts) as browser steps, on the
   fixture build or CHECK_BASE: every card opens its window centred and inside the screen (XW-1); headers of at most two
   lines and rows of at most two lines (XW-2, XW-3; PLAN.md SECTOR-SUBPANEL-WINDOWS 8); equal gaps (XW-4, UI_TABLES_LAYOUT
   T1, L3); a view change keeps the elements within its budget (XW-5, PAGE_PERFORMANCE rule 3 and section 1); Enlarge table
   (XW-6, item 4); a phone stacks the panels (XW-7, L1); a long list draws what is in view (XW-8, rule 4); cues, the legend
   spotlight (C16) and Esc (XW-9 to XW-11); the Rotation map of the sectors only (XW-12); a card on a Custom range opens its window on it (XW-13, SW7 A); the budgets at the production's size, the Breadth cards' too (XW-14); one Tab stop per table (XW-15, UD245 A); a long press compares (XW-16, UD244 A). The timings run on the fixture's size here; on the beta's data with CHECK_BASE.

   Usage: npm run build:fixture && node tests/look/windows.mjs   (CHECK_BASE, CHECK_ONLY as tests/look/v11.mjs). */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const playwright = (() => {
  for (const f of [process.env.PLAYWRIGHT_MODULE_DIR, '/opt/node-tools/node_modules', import.meta.url].filter(Boolean)) {
    try { return createRequire(f.startsWith('file:') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ }
  }
  throw new Error('windows: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('windows: run `npm run build:fixture` first');
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (p.startsWith('/sector-app/')) { let f = join(dist, p.slice(12) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}/sector-app/` }));
  });
}
const local = process.env.CHECK_BASE ? null : await serve(), BASE = process.env.CHECK_BASE || local.base, FIXTURE = !process.env.CHECK_BASE;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await playwright.chromium.launch();
const fails = [], done = [];
let ctx, page, errs = [];
const WIDTHS = [1440, 1152, 390, 360];
async function open(w, theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? (w === 1440 ? 900 : 800) : w === 390 ? 844 : 740 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  const q = [theme === 'dark' ? 'theme=dark' : '', o.query || ''].filter(Boolean).join('&');
  await page.goto(BASE + (q ? '?' + q : ''), { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 }); await page.evaluate(() => document.fonts.ready);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const tab = async t => { await page.click(`#tabs [data-t="${t}"]`); await page.waitForTimeout(450) };
const settle = (ms = 400) => page.waitForTimeout(ms);
const TABS = ['ov', 'rs', 'rot', 'pm', 'br'];
const cardsOf = t => page.$$eval(`.tabp[data-tab="${t}"] [data-card] .fwx`, b => b.map(x => x.dataset.fw));
const win = async card => { await page.locator(`[data-card=${card}] .fwx`).first().click(); await settle(900); await page.mouse.move(2, 2); await settle(150) };
const closeWin = async () => { await page.mouse.move(2, 2); const x = page.locator('.xvw .xw-x').first(); if (await x.count()) await x.click(); else await page.keyboard.press('Escape'); await settle(350) };
const geo = () => page.evaluate(() => { const w = document.querySelector('.xvw'); if (!w) return null; const r = w.getBoundingClientRect(), wb = w.querySelector('.xv-wb').getBoundingClientRect();
  return { l: r.left, t: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, wbB: wb.bottom, side: document.documentElement.scrollWidth > innerWidth + 1, narrow: w.querySelector('.xv-wb').classList.contains('narrow') } });
/* the median-row gaps of a table narrower than its box (UI_TABLES_LAYOUT T1): text columns read from the left, figures from the
   right; a gap no column can widen (a figure, then a text) is left out, as the helper leaves it */
const gapsOf = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(t => {
  const box = t.parentElement, cols = [...t.querySelectorAll(':scope > colgroup > col')].map(c => parseFloat(c.style.width));
  const ths = [...t.tHead.rows[0].cells], vis = ths.map((h, i) => [h, i]).filter(([h]) => !h.classList.contains('hid'));
  const rows = [...t.tBodies[0].rows].filter(r => r.cells.length === ths.length && !r.querySelector('.xv-empty')); if (rows.length < 2 || t.offsetWidth > box.clientWidth + 1 || t.classList.contains('hm') || t.dataset.eq !== '1') return null;
  const g = document.createRange(), tw = el => { const lines = [];   // the text line by line, a badge or a swatch as its box: as the page's helper (src/xv.ts textWidth)
    const add = (l, t, r, b) => { if (r - l < 0.5) return; const q = lines.find(L => t < L.b - 1 && b > L.t + 1); if (q) { q.t = Math.min(q.t, t); q.b = Math.max(q.b, b); q.l = Math.min(q.l, l); q.r = Math.max(q.r, r) } else lines.push({ t, b, l, r }) };
    const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) { if (!c.textContent.trim()) continue; g.selectNodeContents(c); for (const r of g.getClientRects()) add(r.left, r.top, r.right, r.bottom); continue }
      if (c.nodeType !== 1) continue; const d = getComputedStyle(c).display; if (d === 'none') continue; if (['inline', 'block', 'flex', 'grid', 'table', 'contents'].includes(d)) { walk(c); continue }
      const r = c.getBoundingClientRect(), q = getComputedStyle(c); add(r.left - (parseFloat(q.marginLeft) || 0), r.top, r.right + (parseFloat(q.marginRight) || 0), r.bottom) } };
    walk(el); return lines.reduce((w, L) => Math.max(w, L.r - L.l), 0) };
  const med = vis.map(([, i]) => { const v = rows.map(r => tw(r.cells[i])).sort((a, b) => a - b); return v.length % 2 ? v[v.length >> 1] : (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2 });
  const left = vis.map(([h]) => h.classList.contains('l')), r0 = rows[0], pad = c => { const s = getComputedStyle(c); return [parseFloat(s.paddingLeft), parseFloat(s.paddingRight)] };
  const ends = vis.map(([, i], j) => { const c = r0.cells[i].getBoundingClientRect(), [pl, pr] = pad(r0.cells[i]); return left[j] ? [c.left + pl, c.left + pl + med[j]] : [c.right - pr - med[j], c.right - pr] });
  const gaps = []; for (let j = 0; j < vis.length - 1; j++) if (left[j] || !left[j + 1]) gaps.push(+(ends[j + 1][0] - ends[j][1]).toFixed(1));
  return { id: box.className + ' ' + (t.closest('.xv-l') ? 'left' : 'right'), gaps, spread: gaps.length > 1 ? Math.max(...gaps) - Math.min(...gaps) : 0, cols };
}).filter(Boolean), sel);

/* ---------- XW-1: every card opens its window of the final mockups, in the middle, inside the screen ---------- */
for (const w of [1440, 1152]) await step(`XW-1 every card opens its new window, centred and inside the screen, nothing past its foot (${w})`, async () => {
  await open(w); const bad = [];
  for (const t of TABS) { await tab(t);
    for (const c of await cardsOf(t)) { await win(c); const g = await geo();
      if (!g) { bad.push(`${c}: no new window`); await closeWin(); continue }
      if (g.l < -0.5 || g.t < -0.5 || g.l + g.w > g.vw + 0.5 || g.t + g.h > g.vh + 0.5) bad.push(`${c}: outside the screen ${JSON.stringify(g)}`);
      if (Math.abs(g.l - (g.vw - g.w) / 2) > 1.5 || Math.abs(g.t - (g.vh - g.h) / 2) > 1.5) bad.push(`${c}: not centred (${g.l},${g.t})`);
      if (g.wbB > g.t + g.h + 0.5) bad.push(`${c}: body past the window's foot`);
      if (g.side) bad.push(`${c}: the page scrolls sideways`);
      await closeWin() } }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/* ---------- XW-2/3: headers of at most two lines, never cut; rows of at most two lines; whole rows (T2) ---------- */
await step('XW-2 XW-3 every window table: headers of at most two lines and never cut, rows of at most two lines, whole rows (T2)', async () => {
  await open(1440); const bad = [];
  for (const t of TABS) { await tab(t);
    for (const c of await cardsOf(t)) { await win(c);
      const m = await page.evaluate(() => { const out = [];
        for (const th of document.querySelectorAll('.xvw .xv-t thead th:not(.hid)')) { const g = document.createRange(); g.selectNodeContents(th); const tops = new Set([...g.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top)));
          if (tops.size > 2) out.push(`header "${th.textContent.trim()}" on ${tops.size} lines`); if (th.scrollWidth > th.clientWidth + 1) out.push(`header "${th.textContent.trim()}" cut`) }
        /* a row's lines are its cells' text lines (SECTOR-QA-20261214 K9: a row may grow to make whole rows, T2, without a
           second line) */
        rows: for (const tr of document.querySelectorAll('.xvw .xv-t tbody tr:not(.xv-vsp)')) for (const td of tr.cells) {
          // boxes that overlap in height are one line (a ticker in bold and its name in a smaller font stand on one line)
          const g = document.createRange(); g.selectNodeContents(td); let lines = 0, bot = -1e9;
          for (const r of [...g.getClientRects()].filter(r => r.width > 1).sort((p, q) => p.top - q.top)) { if (r.top >= bot - 1) { lines++; bot = r.bottom } else bot = Math.max(bot, r.bottom) }
          if (lines > 2) { out.push(`a row on ${lines} lines "${tr.textContent.trim().slice(0, 20)}"`); break rows } }
        /* T2 (UI_TABLES_LAYOUT; SECTOR-QA-20261214 A-06, D-05): a list that scrolls shows whole rows: the last row in view ends
           at the list's bottom (above a sticky foot) within 0.5 px */
        for (const box of document.querySelectorAll('.xvw .xv-lb, .xvw .xv-tw')) {
          if (box.scrollHeight <= box.clientHeight + 1 || box.scrollTop > 0.5) continue;
          const b = box.getBoundingClientRect(), ft = box.querySelector('tfoot'), bottom = b.top + box.clientTop + box.clientHeight - (ft ? ft.getBoundingClientRect().height : 0);
          const rs = [...box.querySelectorAll('tbody tr:not(.xv-vsp)')].map(r => r.getBoundingClientRect()).filter(r => r.top < bottom - 0.5);
          const last = rs[rs.length - 1]; if (last && Math.abs(last.bottom - bottom) > 0.5) out.push(`T2: the last row in view cut by ${(last.bottom - bottom).toFixed(1)} px`) }
        return out });
      bad.push(...m.map(x => `${c}: ${x}`)); await closeWin() } }
  must(!bad.length, [...new Set(bad)].slice(0, 6).join(' | '));
});

/* ---------- XW-4: equal gaps (T1), at the first size and after a resize and a splitter drag (L3) ---------- */
await step('XW-4 T1 equal gaps in the window tables narrower than their box, after a resize and a splitter drag too', async () => {
  await open(1440); const bad = [];
  const look = async (c, when) => { for (const g of await gapsOf('.xvw .xv-t')) if (g.spread > 1.5) bad.push(`${c} ${g.id} ${when}: gaps ${g.gaps}`) };
  for (const [t, c] of [['ov', 'rcCard'], ['ov', 'hxCard'], ['rs', 'rsD'], ['rot', 'rotB'], ['pm', 'pmT'], ['br', 'brD']]) {
    await tab(t); await win(c); await look(c, 'opened');
    const gb = await page.locator('.xvw .xv-g.v').boundingBox(); await page.mouse.move(gb.x + 3, gb.y + 120); await page.mouse.down(); await page.mouse.move(gb.x - 60, gb.y + 120, { steps: 4 }); await page.mouse.up(); await settle(300);
    await look(c, 'after a splitter drag'); await closeWin() }
  await page.setViewportSize({ width: 1240, height: 820 }); await settle(300); await tab('rs'); await win('rsD'); await look('rsD', 'at 1240'); await closeWin();
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/* ---------- XW-5: a view change keeps the elements and answers within its budget (PAGE_PERFORMANCE rule 3, section 1) ---------- */
await step('XW-5 a row pick, a hover and a legend hover keep the tables and their rows; a pick paints within 100 ms', async () => {
  await open(1440); await tab('ov'); await win('rcCard'); const bad = [];
  await page.evaluate(() => { const q = s => document.querySelector(s); window.__n = { tb: q('.xvw .xv-tw table'), lb: q('.xvw .xv-lb table'), r2: q('.xvw .xv-tw tbody tr:nth-child(2)'), l2: q('.xvw .xv-lb tbody tr:nth-child(2)') } });
  const ms = await page.evaluate(() => new Promise(ok => { const r = document.querySelector('.xvw .xv-tw tbody tr:nth-child(1)'), t0 = performance.now(); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); requestAnimationFrame(() => ok(performance.now() - t0)) }));
  if (ms > 100) bad.push(`a pick took ${ms.toFixed(0)} ms`);
  await page.locator('.xvw .xv-lb tbody tr').nth(3).hover(); await settle(200); await page.locator('.xvw .xv-lg .lgc').nth(1).hover(); await settle(200); await page.mouse.move(2, 2); await settle(200);
  const same = await page.evaluate(() => { const q = s => document.querySelector(s), n = window.__n; return { tb: n.tb === q('.xvw .xv-tw table'), lb: n.lb === q('.xvw .xv-lb table'), r2: n.r2 === q('.xvw .xv-tw tbody tr:nth-child(2)'), l2: n.l2 === q('.xvw .xv-lb tbody tr:nth-child(2)') } });
  for (const [k, v] of Object.entries(same)) if (!v) bad.push(`${k} was rebuilt`);
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-6: Enlarge table; a window without a chart has none ---------- */
await step('XW-6 Enlarge table gives the table the whole right panel and comes back; a table-only window has no such button', async () => {
  await open(1440); const bad = [];
  await tab('ov'); await win('rcCard');
  await page.click('.xvw .xv-big'); await settle(250);
  let m = await page.evaluate(() => ({ ch: getComputedStyle(document.querySelector('.xvw .xv-ch')).display, b: document.querySelector('.xvw .xv-big').textContent, tw: document.querySelector('.xvw .xv-tb').getBoundingClientRect().height, r: document.querySelector('.xvw .xv-r').getBoundingClientRect().height }));
  if (m.ch !== 'none' || !/Show chart/.test(m.b) || m.tw < m.r - 2) bad.push(`enlarged: ${JSON.stringify(m)}`);
  await page.click('.xvw .xv-big'); await settle(250);
  m = await page.evaluate(() => ({ ch: getComputedStyle(document.querySelector('.xvw .xv-ch')).display, b: document.querySelector('.xvw .xv-big').textContent }));
  if (m.ch === 'none' || !/Enlarge/.test(m.b)) bad.push(`back: ${JSON.stringify(m)}`);
  await closeWin(); await win('hxCard');
  if (await page.locator('.xvw .xv-big:visible').count()) bad.push('Sector × horizon shows Enlarge table');
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-7: a phone stacks the panels (L1) ---------- */
for (const w of [390, 360]) await step(`XW-7 on a phone every window stacks its panels, the chart first, a table window's chooser first, no sideways scroll (${w})`, async () => {
  await open(w); const bad = [];
  for (const t of TABS) { await tab(t);
    for (const c of await cardsOf(t)) { await win(c); const g = await geo();
      if (!g || !g.narrow) bad.push(`${c}: not stacked`); else if (g.side) bad.push(`${c}: sideways scroll`);
      const o = await page.evaluate(() => { const ch = document.querySelector('.xvw .xv-ch'), l = document.querySelector('.xvw .xv-l'), shown = ch && getComputedStyle(ch).display !== 'none';
        // UD243 A: a window of tables only shows its chooser first, then the stocks it chooses
        const tw = document.querySelector('.xvw .xv-tw'), chooser = shown || !tw || l.getBoundingClientRect().top < tw.getBoundingClientRect().top;
        return { first: !shown || ch.getBoundingClientRect().top < l.getBoundingClientRect().top, chooser, cap: [...document.querySelectorAll('.xvw .xv-lb, .xvw .xv-tw')].every(b => b.clientHeight <= 331) } });
      if (!o.first) bad.push(`${c}: the chart is not first`); if (!o.chooser) bad.push(`${c}: the stocks come before the chooser`); if (!o.cap) bad.push(`${c}: a list is not capped`);
      await closeWin() } }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/* ---------- XW-8: a long list draws the rows in view (PAGE_PERFORMANCE rule 4), keyboard and reveal past them ---------- */
await step('XW-8 a long list draws only the rows in view and its margin; scrolling and the keyboard reach the last row', async () => {
  await ctx?.close(); ctx = await browser.newContext({ viewport: { width: 1384, height: 900 }, deviceScaleFactor: 1 }); await ctx.addInitScript(() => { window.__XV_VIRT = 12 });
  page = await ctx.newPage(); errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  await tab('br'); await win('brH');
  for (const k of [1, 2, 3, 4]) { await page.locator('.xvw .xv-lb tbody tr').nth(k).click({ modifiers: ['Control'] }); await settle(350) }
  await settle(600); const bad = [];
  let m = await page.evaluate(() => { const tw = document.querySelector('.xvw .xv-tw'); return { drawn: tw.querySelectorAll('tbody tr[data-k]').length, sp: tw.querySelectorAll('tbody tr.xv-vsp').length, all: +(document.querySelector('.xvw .xv-tbs').textContent.match(/of (\d+)/) || [])[1] } });
  if (!(m.sp >= 1 && m.drawn < m.all)) bad.push(`not windowed: ${JSON.stringify(m)}`);
  await page.evaluate(() => { const tw = document.querySelector('.xvw .xv-tw'); tw.scrollTop = tw.scrollHeight }); await settle(300);
  m = await page.evaluate(() => { const tw = document.querySelector('.xvw .xv-tw'), rows = [...tw.querySelectorAll('tbody tr[data-k]')], last = rows.at(-1).getBoundingClientRect(), b = tw.getBoundingClientRect(); return { lastIn: last.bottom <= b.bottom + 1 && last.bottom > b.top, sp: tw.querySelector('tbody tr.xv-vsp:last-child') !== null } });
  if (!m.lastIn || m.sp) bad.push(`the end is not drawn: ${JSON.stringify(m)}`);
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-9/10/11: cues, spotlight, Esc ---------- */
await step('XW-9 XW-10 XW-11 a list wider than its box shows its cue; the legend spotlights; Esc clears the search, then the highlight (RF13), then closes', async () => {
  await open(1152); const bad = [];
  await tab('ov'); await win('hxCard');
  const cue = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-lb, .xvw .xv-tw')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.classList.contains('xs-r')));
  if (cue.some(x => !x)) bad.push('a sideways list without its cue');
  await closeWin(); await win('rcCard');
  await page.locator('.xvw .xv-lg .lgc').nth(1).hover(); await settle(200);
  const sp = await page.evaluate(() => ({ dim: document.querySelectorAll('.xvw .xv-lg .lgc.dim').length, faded: [...document.querySelectorAll('.xvw .xv-cv path')].filter(p => +(p.getAttribute('stroke-opacity') || 1) < 0.3).length }));
  if (!sp.dim || !sp.faded) bad.push(`no spotlight ${JSON.stringify(sp)}`);
  await page.locator('.xvw .xv-lb tbody tr[data-k]').nth(2).click(); await settle(250);        // RF13: a sector highlighted
  await page.mouse.move(2, 2); await page.fill('.xvw .xv-q input', 'X'); await settle(200); await page.focus('.xvw .xv-q input'); await page.keyboard.press('Escape'); await settle(250);
  if (!(await page.locator('.xvw').count())) bad.push('Esc with a search closed the window');
  // RF13 (UD402 "3A"): Esc then clears the highlighted sector (the window stays, its line stays), then closes the window
  await page.focus('.xvw .xv-q input'); await page.keyboard.press('Escape'); await settle(300);
  if (!(await page.locator('.xvw').count())) bad.push('Esc closed the window while a sector was highlighted');
  else if (await page.locator('.xvw .xv-lb tbody tr.on').count()) bad.push('Esc did not clear the highlighted sector');
  await page.focus('.xvw .xv-q input'); await page.keyboard.press('Escape'); await settle(400);
  if (await page.locator('.xvw').count()) bad.push('Esc in an empty search with nothing highlighted did not close the window');
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-12: the Rotation map window plots the sectors only, in the card's own selected state ---------- */
await step('XW-12 the Rotation map window plots the sectors only; a stock clicked in its table is marked there only', async () => {
  await open(1440); await tab('rot'); await win('rotA'); const bad = [];
  const n = await page.evaluate(() => ({ dots: (document.querySelector('.xvw .xv-cv')?.__drawn?.dots || []).filter(d => d.tag === 'pt' || d.tag === 'selo').length, sectors: document.querySelectorAll('.xvw .xv-lb tbody tr[data-k]').length }));
  if (n.dots !== n.sectors) bad.push(`${n.dots} dots for ${n.sectors} sectors`);
  await page.locator('.xvw .xv-tw tbody tr[data-k]').first().click(); await settle(300);
  const m = await page.evaluate(() => ({ on: document.querySelectorAll('.xvw .xv-tw tbody tr.on').length, selo: (document.querySelector('.xvw .xv-cv')?.__drawn?.dots || []).filter(d => d.tag === 'selo').length }));
  if (m.on !== 1 || m.selo) bad.push(`after a stock pick: ${JSON.stringify(m)}`);
  must(!bad.length, bad.join(' | '));
});

/* ---------- M1461 (2026-12-26): the Beta and correlation window named every sector and every company "120", the count of daily
   returns a spread had written over the name, and a click on a sector emptied its chart ---------- */
await step('M1461 the Beta and correlation window names its sectors and its companies, and a sector clicked shows its stocks', async () => {
  await open(1440); await tab('pm'); await win('pmT'); const bad = [];
  const read = () => page.evaluate(() => { const w = document.querySelector('.xvw'), T = s => [...w.querySelectorAll(s)].map(e => e.textContent.trim());
    return { keys: [...w.querySelectorAll('.xv-lb tbody tr[data-k]')].map(r => r.dataset.k), left: T('.xv-lb tbody tr[data-k] td:first-child'), firms: T('.xv-tw tbody .tkc small'), title: w.querySelector('.xv-tbt').textContent, dots: (w.querySelector('.xv-cv').__drawn?.dots || []).filter(d => d.n).length } });
  let m = await read();
  if (new Set(m.keys).size !== m.keys.length || m.keys.length < 3) bad.push(`the sectors' rows are not one each: ${m.keys.slice(0, 4).join(', ')}`);
  if (m.left.some(n => !/[A-Za-z]{3}/.test(n))) bad.push(`a sector without its name: ${m.left.slice(0, 4).join(', ')}`);
  if (!m.firms.length || m.firms.some(n => !/[A-Za-z]{2}/.test(n))) bad.push(`a company without its name: ${m.firms.slice(0, 4).join(', ')}`);
  for (const k of [0, 2]) { const row = page.locator('.xvw .xv-lb tbody tr[data-k]').nth(k); if (await row.evaluate(r => r.classList.contains('on'))) continue; const nm = m.left[k]; await row.click(); await settle(500); m = await read();
    if (!m.dots || !m.title.includes(nm)) bad.push(`after a click on ${nm}: "${m.title}", ${m.dots} dots`) }
  must(!bad.length, bad.join(' | '));
});

/* ---------- M1462 (2026-12-26): a dot that is seen (no dot drawn after it covers its middle) is the one the pointer on its middle
   picks: the hint names it, and a click selects what the hint named. On production's size (the made-up files at about 950
   stocks): the three cards at 1440 px and on a phone, the three windows with stocks. Before the fix one seen dot in eight
   named its neighbour on the market's files, one in five in the windows Momentum and stock momentum quadrant ---------- */
const seenDots = async (box, rmin) => { await page.evaluate(b => document.querySelector(b).scrollIntoView({ block: 'center', behavior: 'instant' }), box); await settle(250);
  return page.evaluate(([box, rmin]) => { const h = document.querySelector(box), c = h.querySelector('canvas').getBoundingClientRect(), D = h.__drawn.dots.filter(d => d.n && d.r >= rmin);
    return D.filter(d => !D.some(o => o.seq > d.seq && Math.hypot(o.x - d.x, o.y - d.y) <= o.r)).map(d => ({ n: d.n, x: Math.round(c.left + d.x), y: Math.round(c.top + d.y) })) }, [box, rmin]) };
const named = () => page.evaluate(() => { const t = document.querySelector('body > .ctip'); return t && !t.hidden ? t.querySelector('b')?.textContent ?? null : null });
for (const [w, o] of [[1440, {}], [390, { touch: true }]]) await step(`M1462 the middle of every dot that is seen names that dot, a click selects it (${w})`, async () => {
  await open(w, 'light', { ...o, query: 'perIndustry=35' }); const bad = []; let n = 0;
  const go = async (what, box, rmin, sel) => { const D = await seenDots(box, rmin), wrong = []; n += D.length; if (D.length < 5) bad.push(`${what}: ${D.length} dots`);
    for (const d of D) { await page.mouse.move(d.x, d.y); await page.waitForTimeout(8); const g = await named(); if (g !== d.n) wrong.push(`${d.n} -> ${g}`) }
    if (wrong.length) bad.push(`${what}: ${wrong.length} of ${D.length} name another: ${wrong.slice(0, 3).join(', ')}`);
    if (sel) for (const d of D.filter((_, i) => i % Math.ceil(D.length / 6) === 0)) { await page.mouse.click(d.x, d.y); await settle(120); const g = await page.evaluate(sel, box); if (g !== d.n) bad.push(`${what}: a click on ${d.n} selected ${g}`);
      await page.mouse.click(d.x, d.y); await settle(120); if (await page.evaluate(sel, box)) bad.push(`${what}: a second click on ${d.n} did not clear it`) } };
  await tab('ov'); await go('Momentum', '[data-card=mmCard] .ovx-cv', 3, b => document.querySelector(b + ' .ovx-dot[aria-pressed=true]')?.dataset.n || null);
  await tab('rot'); await go('Rotation map', '[data-card=rotA] .rrg', 4, b => document.querySelector(b + ' g.pt[aria-pressed=true]')?.dataset.n || null);
  await go('stock momentum quadrant', '[data-card=rotC] .qdp', 1, b => document.querySelector(b + ' g.dt.on')?.dataset.t || null);
  if (w === 1440) for (const [t, card, what] of [['ov', 'mmCard', 'Momentum window'], ['rot', 'rotC', 'quadrant window'], ['pm', 'pmT', 'Beta window']]) { await tab(t); await win(card); await go(what, '.xvw .xv-cv', 3); await closeWin() }
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-13: a card on a Custom range opens its window on it (SW7 A, the user 2026-12-13: "A - jalankan") ---------- */
await step('XW-13 every card on a Custom range opens its window on it: the rail\'s Custom choice chosen, named by the range', async () => {
  const R = { a: '2026-08-03', b: '2026-10-30' };
  const S = { rcW: 'C', rcR: R, rsAc: true, rsAr: R, rbK: 'C', rbD: '2026-10-20', rsWn: 'C', rsWr: R, rsLw: 'C', rsLr: R, pqP: 'C', pqR: R, prP: 'C', prR: R, btW: 'C', btR: R, stH: 'C', stR: R, bhP: 'C', bhR: R, adH: 'C', adR: R, btU: R };
  await ctx?.close(); ctx = await browser.newContext({ viewport: { width: 1384, height: 900 }, deviceScaleFactor: 1 });
  page = await ctx.newPage(); errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  await page.goto(BASE + '#' + encodeURIComponent(JSON.stringify(S)), { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  const bad = [];
  for (const [t, card, rail] of [['ov', 'rcCard', 'per'], ['rs', 'rsA', 'n'], ['rs', 'rsB', 'k'], ['rs', 'rsW', 'w'], ['rs', 'rsL', 'p'], ['pm', 'pmM', 'hz'], ['pm', 'pmR', 'p'], ['pm', 'pmT', 'w'], ['pm', 'pmS', 'hz'], ['br', 'brH', 'p'], ['br', 'brN', 'h']]) {
    await tab(t); await win(card);
    const b = await page.evaluate(r => { const x = document.querySelector(`.xvw [data-rail=${r}] button.on[data-v=C]`); return x ? x.getAttribute('title') : null }, rail);
    if (!b) bad.push(`${card}: Custom not chosen`);
    await closeWin();
  }
  await tab('br'); await win('brT'); await settle(1200);
  const h = await page.$$eval('.xvw .xv-lb thead th', t => t.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  if (!h.some(x => /^Up ?\d/.test(x))) bad.push(`brT: no "Up <range>" column (${h.join(' | ')})`);
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-14: the budgets at the production's size (PAGE_PERFORMANCE section 1, rule 5) ---------- */
// ?perIndustry=35: about 950 made-up stocks, the largest sector about 105 (the production: 862 stocks); a view change (a pick,
// a hover) within 100 ms, a choice whose data the page holds (a period, a compared sector) within 250 ms, click to the next frame
/* ---------- XW-15 (UD245 A, G-11): a table is one Tab stop, the arrow keys move between its rows ---------- */
await step('XW-15 a window table is one Tab stop; the arrow keys move between its rows; Shift+Tab comes back to the row', async () => {
  await open(1440); await tab('br'); await win('brH'); const bad = [];
  const rows = '.xvw .xv-tw tbody tr[data-k]', at = () => page.evaluate(sel => { const a = document.activeElement; const all = [...document.querySelectorAll(sel)]; return { i: all.indexOf(a), row: a?.tagName === 'TR', k: a?.getAttribute?.('data-k') || null } }, rows);
  await page.locator(rows).first().focus(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await settle(120);
  const a = await at(); if (a.i !== 2) bad.push(`two ↓ from the first row reached row ${a.i}`);
  await page.keyboard.press('Tab'); await settle(80); const b = await at(); if (b.i >= 0) bad.push(`Tab stayed in the table (row ${b.i})`);
  await page.keyboard.press('Shift+Tab'); await settle(80); const c = await at(); if (c.k !== a.k) bad.push(`Shift+Tab came back to ${c.k || 'no row'}, not ${a.k}`);
  await page.keyboard.press('End'); await settle(300); const d = await at(); if (!d.row) bad.push('End left the table');
  await closeWin(); must(!bad.length, bad.join(' | '));
});

/* ---------- XW-16 (UD244 A, D-14): on a touch screen a long press on a sector row compares it ---------- */
await step('XW-16 a long press on a window row compares the sector, a tap chooses it', async () => {
  await open(390, 'light', { touch: true }); await tab('ov'); await win('rcCard'); const bad = [];
  // the window starts with the card's coloured sectors compared (UD242 A); a long press on one more adds it (RF13: no limit)
  await page.evaluate(() => { const b = [...document.querySelectorAll('.xvw .xv-lg [data-lg^="x:"]')]; b.slice(2).forEach(x => x.click()) }); await settle(300);
  const n0 = await page.evaluate(() => document.querySelectorAll('.xvw .xv-lg [data-lg^="x:"]').length);
  const r = await page.evaluate(() => { const cmp = new Set([...document.querySelectorAll('.xvw .xv-lg [data-lg^="x:"]')].map(b => b.dataset.lg.slice(2)));
    // a sector not drawn yet (RF13: the table's sector and the compared ones carry their colour's swatch)
    const rows = [...document.querySelectorAll('.xvw .xv-lb tbody tr[data-k]')].filter(t => !t.classList.contains('on') && !cmp.has(t.dataset.k) && /--sx-dim/.test(t.querySelector('.xv-sw')?.getAttribute('style') || '')); const t = rows[rows.length - 1]; t.scrollIntoView({ block: 'center' }); const b = t.getBoundingClientRect(); return { x: b.left + 30, y: b.top + b.height / 2, k: t.dataset.k } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y }] }); await settle(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(400);
  const n1 = await page.evaluate(k => ({ n: document.querySelectorAll('.xvw .xv-lg [data-lg^="x:"]').length, has: !!document.querySelector(`.xvw .xv-lg [data-lg="x:${CSS.escape(k)}"]`) }), r.k);
  if (!n1.has || n1.n !== n0 + 1) bad.push(`a long press did not compare ${r.k} (compared ${n0} → ${n1.n})`);
  await closeWin(); must(!bad.length, bad.join(' | '));
});

if (FIXTURE) await step('XW-14 at the production\'s size a pick or a hover answers within 100 ms, a period or a compared sector within 250 ms', async () => {
  await ctx?.close(); ctx = await browser.newContext({ viewport: { width: 1384, height: 900 }, deviceScaleFactor: 1 });
  page = await ctx.newPage(); errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
  await page.goto(BASE + '?perIndustry=35', { waitUntil: 'load' }); await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  const bad = [], seen = [];
  const time = (sel, opt = {}) => page.evaluate(([s, o]) => new Promise(ok => { const el = document.querySelector(s); if (!el) return ok(-1); const t0 = performance.now();
    el.dispatchEvent(new MouseEvent(o.ev || 'click', { bubbles: true, ctrlKey: !!o.ctrl })); requestAnimationFrame(() => ok(performance.now() - t0)) }), [sel, opt]);
  const meas = async (what, sel, budget, opt) => { await settle(250); const ms = await time(sel, opt); seen.push(`${what} ${ms < 0 ? 'missing' : ms.toFixed(0) + ' ms'}`); if (ms < 0 || ms > budget) bad.push(`${what}: ${ms < 0 ? 'no control' : ms.toFixed(0) + ' ms > ' + budget}`) };
  await tab('ov'); await win('mmCard'); await settle(800);
  for (const k of [2, 3, 4, 5]) await meas(`Momentum: compare sector ${k}`, `.xvw .xv-lb tbody tr:nth-child(${k})`, 250, { ctrl: true });
  await settle(800);
  await meas('Momentum: a stock picked in the table', '.xvw .xv-tw tbody tr[data-k]', 100);
  await meas('Momentum: a horizon', '.xvw [data-rail=X] button[data-v="1M"]', 250);
  await closeWin(); await tab('rs'); await win('rsA'); await settle(1200);
  await meas('Relative return: a window', '.xvw [data-rail=n] button[data-v="10"]', 250);
  await meas('Relative return: a hover on a sector', '.xvw .xv-lb tbody tr:nth-child(3)', 100, { ev: 'mouseover' });
  await closeWin(); await tab('rot'); await win('rotA'); await settle(800);
  for (const k of [2, 3]) await meas(`Rotation map: compare sector ${k}`, `.xvw .xv-lb tbody tr:nth-child(${k})`, 250, { ctrl: true });
  await closeWin(); await tab('br'); await win('brH'); await settle(800);
  await meas('Breadth vs price: compare sector', '.xvw .xv-lb tbody tr:nth-child(2)', 250, { ctrl: true });
  await meas('Breadth vs price: a period', '.xvw [data-rail=p] button[data-v="1Y"]', 250);
  /* SECTOR-QA-20261214 J-01, J-02 (ERRORS M696): the Breadth tab's cards redraw together; a chip within 250 ms, a view toggle
     within 100 ms, and the Distance to EMA card makes only the rows in view (rule 4) */
  await closeWin(); await settle(800);
  await meas('Breadth vs price card: EMA200', '[data-card=brH] [data-seg=m] button[data-v="200"]', 250);
  await meas('Breadth vs price card: 1Y', '[data-card=brH] [data-seg=p] button[data-v="1Y"]', 250);
  await meas('Breadth table card: stock count', '[data-card=brT] [data-seg=c] button[data-v="cnt"]', 100);
  const drawn = await page.evaluate(() => document.querySelectorAll('[data-card=brD] tbody tr[data-t]').length);
  seen.push(`Distance to EMA rows drawn ${drawn}`); if (!drawn || drawn > 120) bad.push(`Distance to EMA draws ${drawn} rows (rule 4: the rows in view only)`);
  console.log('   XW-14 timings: ' + seen.join(' · '));
  must(!bad.length, bad.join(' | '));
});

/* ---------- XW-17 (EXEC-MCAP M5-3, SW4): the Market map's "Value traded" sizes the tiles by the traded value, not the weight ---------- */
await step('XW-17 the Market map\'s Tile size "Value traded" draws the map by the traded value and names it; "Weight" by the weight', async () => {
  await open(1440); await tab('ov'); await win('mkCard'); const bad = [];
  const state = () => page.evaluate(() => { const w = document.querySelector('.xvw'), b = w.querySelector('[data-rail=size] button[data-v=val]');
    return { sub: w.querySelector('.xv-chs').textContent, dis: b ? b.disabled : null, on: b ? b.getAttribute('aria-pressed') : null,
             n: w.querySelectorAll('.xv-cv svg rect, .xv-cv [data-n]').length } });
  const w0 = await state();
  if (w0.dis !== false) bad.push(`the Value traded choice is disabled or missing (${w0.dis})`);
  if (!/size = weight \(/.test(w0.sub)) bad.push(`weight subtitle: ${w0.sub}`);
  await page.click('.xvw [data-rail=size] button[data-v=val]'); await settle(500);
  const w1 = await state();
  if (w1.on !== 'true' || !/size = value traded \(20-day average\)/.test(w1.sub)) bad.push(`value traded: ${JSON.stringify(w1)}`);
  if (!w1.n) bad.push('no tile drawn by the traded value');
  await closeWin(); must(!bad.length, bad.join(' | '));
});

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\nwindows: ${done.length} steps passed`);
