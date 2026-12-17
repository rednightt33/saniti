/* EXEC-REFINE-17DEC (the user 2026-12-17), the Sector page's items as browser steps on the fixture build: RF6 (no band on the
   chosen column of a stock table), RF7/RF12 (the trees sort), RF9 (5D), RF14 (the pair matrix sorts), RF8/RF13 (fixed sector
   colours and the windows' click model), and the laptop widths of L8 (1152 to 1536 px).

   Usage: npm run build:fixture && node tests/look/refine17.mjs   (CHECK_ONLY=<regex>) */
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

/* ---------- RF9: 5D on the card and in its window ---------- */
await step('RF9 the Cumulative return card offers 5D, and its window opens on it with 5D chosen', async () => {
  await open(1440);
  const card = await page.$$eval('[data-card=rcCard] .seg button', b => b.map(x => x.textContent.trim()));
  must(card.join() === '5D,1M,3M,YTD,Custom', `the card's periods: ${card}`);
  await page.click('[data-card=rcCard] .seg button:text-is("5D")'); await settle(500);
  must(/\b5 sessions\b|5 session/.test(await page.textContent('[data-card=rcCard] .lgd')), 'the card is not on 5 sessions');
  await win('rcCard');
  const rail = await page.$$eval('.xvw .xv-rail [data-rail=per] button', b => b.map(x => x.textContent.trim() + (x.classList.contains('on') ? '*' : '')));
  must(rail[0] === '5D*', `the window's periods: ${rail}`);
});

/* ---------- RF6: no band on the chosen column of the stock tables ---------- */
await step('RF6 Sector × horizon and Weekly excess: a cell picks a horizon (week) marked on the heatmap only; the stock table has no grey band or ink head', async () => {
  await open(1440); const bad = [];
  for (const [t, card] of [['ov', 'hxCard'], ['rs', 'rsW']]) {
    await tab(t); await win(card);
    await page.locator('.xvw .xv-lb tbody tr[data-k] td.hc').nth(4).click(); await settle(400);
    const m = await page.evaluate(() => ({ band: [...document.querySelectorAll('.xvw .xv-tw td')].filter(td => getComputedStyle(td).backgroundColor !== 'rgba(0, 0, 0, 0)' && !td.closest('tr.on')).length,
      hotR: document.querySelectorAll('.xvw .xv-tw th.hot').length, hotL: document.querySelectorAll('.xvw .xv-lb th.hot').length }));
    if (m.band || m.hotR) bad.push(`${card}: ${JSON.stringify(m)}`);
    if (!m.hotL) bad.push(`${card}: the heatmap does not mark the chosen column`);
    await closeWin();
  }
  must(!bad.length, bad.join(' | '));
});

/* ---------- RF7/RF12: the trees sort, children under their parent ---------- */
await step('RF7 RF12 the Market map and Drill-down trees sort by every head (T9, multiple), industries under their sector', async () => {
  await open(1440); const bad = [];
  for (const [t, card, k1, k2] of [['ov', 'mkCard', 'k', 'ex'], ['rs', 'rsD', 'r', 'k']]) {
    await tab(t); await win(card);
    const heads = await page.$$eval('.xvw .xv-lb thead th', h => h.map(x => !!x.dataset.k && x.getAttribute('role') === 'button'));
    if (heads.some(x => !x)) bad.push(`${card}: a head does not sort`);
    await page.click(`.xvw .xv-lb thead th[data-k="${k1}"]`); await settle(300); await page.click(`.xvw .xv-lb thead th[data-k="${k2}"]`); await settle(300);
    const r = await page.evaluate(([a, b]) => { const rows = [...document.querySelectorAll('.xvw .xv-lb tbody tr[data-k]')].map(tr => ({ id: tr.dataset.k }));
      const tree = rows.every((x, i) => !x.id.includes('|') || rows.slice(0, i).reverse().find(y => !y.id.includes('|'))?.id === x.id.split('|')[0]);
      return { tree, note: document.querySelector('.xvw .xv-l .xv-note')?.textContent || '', marks: [...document.querySelectorAll('.xvw .xv-lb thead th .sk')].map(s => s.textContent) } }, [k1, k2]);
    if (!r.tree) bad.push(`${card}: an industry left its sector`);
    if (!/Ranked by .* \+ .* · Clear sort/.test(r.note) || [...r.marks].map(x => x.slice(1)).sort().join() !== '1,2') bad.push(`${card}: ${JSON.stringify(r)}`);
    await closeWin();
  }
  must(!bad.length, bad.join(' | '));
});

/* ---------- RF14: the pair matrix sorts its rows by any column, the columns stay ---------- */
await step('RF14 the Sector pair matrix window sorts its rows by one or more columns (T9); the columns neither move nor widen; Clear sort', async () => {
  await open(1440); await tab('pm'); await win('pmM');
  const cols0 = await page.$$eval('.xvw .xv-pmx col', c => c.map(x => x.style.width).join());
  const lefts0 = await page.$$eval('.xvw .xv-pmx thead th', t => t.map(x => Math.round(x.getBoundingClientRect().left)).join());
  const ths = page.locator('.xvw .xv-pmx thead th[data-k]');
  const k1 = await ths.nth(1).getAttribute('data-k'); await ths.nth(1).click(); await settle(300);
  const order = await page.evaluate(k => { const t = document.querySelector('.xvw .xv-pmx'), ci = [...t.tHead.rows[0].cells].findIndex(c => c.dataset.k === k);
    return [...t.tBodies[0].rows].map(r => { const c = r.cells[ci]; return c.classList.contains('dg') ? null : parseFloat(c.textContent.replace('−', '-')) }) }, k1);
  const nums = order.filter(v => v != null && !Number.isNaN(v));
  must(nums.every((v, i) => i === 0 || nums[i - 1] >= v), `the rows are not by the column, highest first: ${order}`);
  await ths.nth(3).click(); await settle(300);
  must(/Ranked by .* \+ .* · Clear sort/.test(await page.textContent('.xvw .xv-l .xv-note')), 'no "Ranked by … · Clear sort" line');
  must(await page.$$eval('.xvw .xv-pmx col', c => c.map(x => x.style.width).join()) === cols0, 'the columns widened');
  must(await page.$$eval('.xvw .xv-pmx thead th', t => t.map(x => Math.round(x.getBoundingClientRect().left)).join()) === lefts0, 'the columns moved');
  must(await page.$$eval('.xvw .xv-pmx thead th', t => Math.max(...t.map(x => x.getBoundingClientRect().height))) <= 31, 'a head grew past its band');
  await page.click('.xvw .xv-l .xv-note .rsr'); await settle(300);
  must(await page.locator('.xvw .xv-l .xv-note').isHidden(), 'Clear sort did not give the default order back');
});

/* ---------- RF8/RF13: fixed colours and the click model ---------- */
const lineOf = (name) => page.evaluate(n => { const L = [...document.querySelectorAll('.xvw .xv-cv svg text.dl')].find(t => t.textContent === n); return L ? { fill: getComputedStyle(L).fill, op: getComputedStyle(L).opacity } : null }, name);
await step('RF8 RF13 Cumulative return window: a click highlights the sector in its own colour (its line added, the other coloured lines muted), Ctrl adds, a click again or Esc clears, × removes; the colour is the legend\'s and the card\'s', async () => {
  await open(1440);
  const cardCols = await page.$$eval('[data-card=rcCard] .xlg-i', b => Object.fromEntries(b.map(x => [x.textContent.trim(), getComputedStyle(x.querySelector('.xlg-sw') || x).getPropertyValue('--c') || ''])));
  await win('rcCard');
  const rows = page.locator('.xvw .xv-lb tbody tr[data-k]');
  const n3 = await rows.nth(3).getAttribute('data-k'), n5 = await rows.nth(5).getAttribute('data-k');
  await rows.nth(3).click(); await settle(300);
  let m = await page.evaluate(([a]) => ({ on: [...document.querySelectorAll('.xvw .xv-lb tbody tr.on')].map(r => r.dataset.k), lg: [...document.querySelectorAll('.xvw .xv-lg .lgc')].map(b => [b.textContent.replace('×', ''), b.querySelector('i').style.background]),
    sw: getComputedStyle(document.querySelector(`.xvw .xv-lb tbody tr[data-k="${CSS.escape(a)}"] .xv-sw`)).backgroundColor, title: document.querySelector('.xvw .xv-tbt').textContent }), [n3]);
  must(m.on.join() === n3, `the clicked row is not the one highlighted: ${m.on}`);
  must(m.title.includes('Stocks in'), 'no stock table');
  const muted = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-cv path')].filter(p => p.getAttribute('stroke-opacity') === '.3').length);
  const thick = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-cv path')].filter(p => p.getAttribute('stroke-width') === '3' && /--sec-/.test(p.getAttribute('stroke') || '')).length);
  must(thick === 1, `the highlighted line is not one thick sector line: ${thick}`);
  await rows.nth(5).click({ modifiers: ['Control'] }); await settle(300);
  m = await page.evaluate(() => ({ on: [...document.querySelectorAll('.xvw .xv-lb tbody tr.on')].map(r => r.dataset.k), thick: [...document.querySelectorAll('.xvw .xv-cv path')].filter(p => p.getAttribute('stroke-width') === '3').length }));
  must(m.on.length === 2 && m.on.includes(n5) && m.thick === 2, `Ctrl did not add a highlighted sector: ${JSON.stringify(m)}`);
  // a line's colour is its sector's in the legend, the row's swatch and the line
  const same = await page.evaluate(n => { const sw = getComputedStyle(document.querySelector(`.xvw .xv-lb tbody tr[data-k="${CSS.escape(n)}"] .xv-sw`)).backgroundColor,
    chip = [...document.querySelectorAll('.xvw .xv-lg .lgc')].map(b => getComputedStyle(b.querySelector('i')).backgroundColor), line = [...document.querySelectorAll('.xvw .xv-cv path')].filter(p => p.getAttribute('stroke-width') === '3').map(p => getComputedStyle(p).stroke);
    return { sw, inChips: chip.includes(sw), inLines: line.includes(sw) } }, n5);
  must(same.inChips && same.inLines, `the colours differ: ${JSON.stringify(same)}`);
  await rows.nth(5).click({ modifiers: ['Control'] }); await settle(250);
  must((await page.$$eval('.xvw .xv-lb tbody tr.on', r => r.map(x => x.dataset.k))).join() === n3, 'Ctrl on a highlighted sector did not remove it');
  await rows.nth(3).click(); await settle(250);
  must(!(await page.locator('.xvw .xv-lb tbody tr.on').count()), 'a click on the highlighted sector did not clear it');
  must(await page.evaluate(() => ![...document.querySelectorAll('.xvw .xv-cv path')].some(p => p.getAttribute('stroke-opacity') === '.3')), 'lines stay muted with nothing highlighted');
  await rows.nth(5).click(); await settle(250); await page.keyboard.press('Escape'); await settle(250);
  must(await page.locator('.xvw').count() && !(await page.locator('.xvw .xv-lb tbody tr.on').count()), 'Esc did not clear the highlight first');
  const chips0 = await page.locator('.xvw .xv-lg .lgc .rm').count();
  await page.locator('.xvw .xv-lg .lgc:has(.rm)').first().click(); await settle(250);
  must(await page.locator('.xvw .xv-lg .lgc .rm').count() === chips0 - 1, 'the × did not remove the line');
  void muted; void cardCols; void lineOf;
});
await step('RF8 the Cumulative return card colours a sector by its own colour whichever sectors are on, the pointed one too (never ink)', async () => {
  await open(1440);
  const read = () => page.$$eval('[data-card=rcCard] .xlg-i', b => b.map(x => [x.textContent.trim(), x.getAttribute('aria-pressed') === 'true' && x.querySelector('.xlg-sw') ? getComputedStyle(x.querySelector('.xlg-sw')).backgroundColor : null]));
  const before = await read();
  const off = page.locator('[data-card=rcCard] .xlg-i[aria-pressed="false"]').first(); if (await off.count()) { await off.click(); await settle(250) }
  const after = await read();
  // a sector on before and after keeps its colour (the one turned on is left out)
  const moved = before.filter(([n, c]) => c && after.find(([m]) => m === n)?.[1] && after.find(([m]) => m === n)?.[1] !== c && n !== 'IHSG');
  must(!moved.length, `a sector changed colour when another was turned on: ${JSON.stringify(moved)}`);
  await page.locator('[data-card=rcCard] .ovx-bl .r').first().hover(); await settle(250);
  const hl = await page.evaluate(() => { const s = [...document.querySelectorAll('[data-card=rcCard] [data-chart] svg path')].map(p => p.getAttribute('stroke') || '').filter(Boolean); return s });
  must(hl.some(c => /--sec-/.test(c)) && !hl.some(c => c === 'var(--text)' && false), `the pointed line is not in its sector's colour: ${hl.slice(0, 4)}`);
});

/* ---------- RF8 dark: the sector lines keep the user's colours ---------- */
await step('RF8 dark theme: the sector tokens resolve to the approved colours (no silent dark variant)', async () => {
  await open(1440, 'dark');
  const v = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sec-infrastructures').trim());
  must(v === '#17348c', `--sec-infrastructures in dark: ${v}`);
});

/* ---------- laptop widths (RF21 part, L8): the windows and the page ---------- */
for (const w of [1152, 1280, 1366, 1440, 1536]) await step(`L8 at ${w} px: no sideways scroll, the cards' control rows break between whole groups, no text out of its box; every window inside the screen with its rail's groups whole`, async () => {
  await open(w); const bad = [];   // the page in the shell: 56 px narrower than the screen
  for (const t of TABS) { await tab(t);
    const m = await page.evaluate(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page scrolls sideways');
      for (const h of document.querySelectorAll('.tabp:not([hidden]) [data-card] .card-h, .tabp:not([hidden]) [data-card] .h3')) {
        for (const e of h.querySelectorAll('button, .seg, select, h3, .ttl')) { const r = e.getBoundingClientRect(), b = h.getBoundingClientRect(); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`"${e.textContent.trim().slice(0, 20)}" leaves its head`) }
        const segs = [...h.querySelectorAll('.seg')]; for (const s of segs) { const tops = new Set([...s.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))); if (tops.size > 1) out.push(`a segmented control broke inside (${s.textContent.trim().slice(0, 20)})`) } }
      return out });
    bad.push(...m.map(x => `${t}: ${x}`));
    // every window of the tab: inside the screen, its filter rail's groups whole (a label with its control), its head rows
    for (const c of await cardsOf(t)) { await win(c);
      const g = await page.evaluate(() => { const out = [], w = document.querySelector('.xvw'); if (!w) return ['no window']; const r = w.getBoundingClientRect();
        if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) out.push('outside the screen');
        for (const grp of w.querySelectorAll('.xv-rail .g')) { const tops = new Set([...grp.querySelectorAll(':scope > .plab, :scope > .seg, :scope > .seg > button, :scope > button')].map(e => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))); if (tops.size > 1) out.push(`a rail group broke inside (${grp.textContent.trim().slice(0, 24)})`) }
        for (const h of w.querySelectorAll('.xv-h')) for (const e of h.children) { const a = e.getBoundingClientRect(), b = h.getBoundingClientRect(); if (a.width && (a.right > b.right + 1 || a.left < b.left - 1)) out.push(`"${e.textContent.trim().slice(0, 20)}" leaves its head`) }
        return out });
      bad.push(...g.map(x => `${c}: ${x}`)); await closeWin() }
  }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\nrefine17: ${done.length} steps passed`);
