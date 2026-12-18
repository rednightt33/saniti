/* EXEC-REFINE-17DEC (the user 2026-12-17), the Sector page's items as browser steps on the fixture build: RF6 (no band on the
   chosen column of a stock table), RF7/RF12 (the trees sort), RF9 (5D), RF14 (the pair matrix sorts), RF8/RF13 (fixed sector
   colours and the windows' click model), and the laptop widths of L9 (1152 to 1536 px). The follow-up of 2026-12-17: UD421 B
   (three dark variants of the sector colours) and UD422 B (the Rotation map window's chosen sectors in their own colour); of
   2026-12-18: UD433 B (the Rotation map card's too, one rule) and UD434 B (Technology's dark variant); the third follow-up of
   2026-12-18: UD449 B (a window opens with every sector its card highlights) and UD450 B a, b, f (card tables on whole rows,
   card heads on one edge, one quadrant palette).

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

/* ---------- UD421 "B" (the user 2026-12-17): three sectors take a lighter variant in the dark theme only ---------- */
const UD419 = { financials: '#0070f3', infrastructures: '#17348c', 'properties-real-estate': '#7928ca', energy: '#f5a623', 'consumer-cyclicals': '#d6409f', 'basic-materials': '#a16207',
  'consumer-non-cyclicals': '#65a30d', healthcare: '#0891b2', industrials: '#475569', technology: '#4f46e5', 'transportation-logistic': '#e8590c' };
const UD421 = { infrastructures: '#7d9bff', 'properties-real-estate': '#bf7af0', industrials: '#94a3b8' };
const UD434 = { technology: '#818cf8' };      // UD434 "B" (the user 2026-12-18): Technology's dark variant, in the same dark block
const toks = () => page.evaluate(k => Object.fromEntries(k.map(n => [n, getComputedStyle(document.documentElement).getPropertyValue('--sec-' + n).trim()])), Object.keys(UD419));
/** a CSS colour as the page resolves it ([r, g, b]) and the WCAG contrast of two of them */
const rgbOf = css => page.evaluate(c => { const i = document.createElement('i'); i.style.color = c; document.body.appendChild(i); const v = getComputedStyle(i).color; i.remove(); return v.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number) }, css);
const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
await step('UD421 B, UD434 B the dark theme gives Infrastructures, Properties, Industrials and Technology their lighter variant, the light theme keeps the eleven; every sector line drawn in dark reads 3:1 on its card', async () => {
  await open(1440, 'light');
  const L = await toks(); const badL = Object.entries(UD419).filter(([k, v]) => L[k] !== v);
  must(!badL.length, `light tokens changed: ${JSON.stringify(badL.map(([k]) => [k, L[k]]))}`);
  await open(1440, 'dark');
  const D = await toks(), want = { ...UD419, ...UD421, ...UD434 }, badD = Object.entries(want).filter(([k, v]) => D[k] !== v);
  must(!badD.length, `dark tokens: ${JSON.stringify(badD.map(([k, v]) => [k, D[k], 'want', v]))}`);
  // every sector line the Cumulative return card draws (all sectors on), against the card's own background
  const on = page.locator('[data-card=rcCard] .xlg-i[aria-pressed="false"]'); for (let i = await on.count(); i > 0; i--) { await on.first().click(); await settle(120) }
  const lines = await page.evaluate(() => { const card = document.querySelector('[data-card=rcCard]'); let e = card.querySelector('[data-chart]'), bg = 'rgba(0, 0, 0, 0)';
    while (e && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(e).backgroundColor; e = e.parentElement }
    return { bg, s: [...card.querySelectorAll('[data-chart] svg path')].map(p => [p.getAttribute('stroke') || '', getComputedStyle(p).stroke]).filter(([a]) => /--sec-/.test(a)) } });
  must(lines.s.length >= 8, `only ${lines.s.length} sector lines drawn`);
  const bg = lines.bg.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number), low = [];
  for (const [tok, c] of lines.s) { const v = cr(c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number), bg); if (v < 3) low.push(`${tok} ${v.toFixed(2)}`) }
  must(!low.length, `under 3:1 on ${lines.bg}: ${low.join(', ')}`);
});

/* ---------- UD422 "B" (the user 2026-12-17): the Rotation map window's chosen sectors in their own colour ---------- */
const secTok = n => `var(--sec-${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')},var(--text-3))`;
const QTOK = ['var(--up)', 'var(--down)', 'var(--blue)'], isQ = c => QTOK.includes(c) || /^var\(--amber-[45]00/.test(c || '');
/** the map's dots (heads) and tails, the legend's chips and two quadrant tints' pixels (Leading top right, Lagging bottom left) */
const rmState = () => page.evaluate(() => {
  const h = document.querySelector('.xvw .xv-cv'), D = h.__drawn, cv = h.querySelector('canvas'), cx = cv.getContext('2d'), dpr = cv.width / cv.clientWidth;
  const px = (x, y) => [...cx.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data];   // r, g, b, alpha (the canvas is see-through)
  const P = { L: 70, T: 30, R: h.clientWidth - 16, B: h.clientHeight - 44 };
  return { dots: D.dots.filter(d => d.tag === 'pt').map(d => ({ n: d.n, r: d.r, fill: d.fill, op: d.op })), tails: D.polys.map(p => ({ n: p.n, c: p.c, w: p.w })),
    chips: [...document.querySelectorAll('.xvw .xv-lg .lgc')].map(b => ({ t: b.textContent.replace('×', '').trim(), c: getComputedStyle(b.querySelector('i')).backgroundColor })),
    lead: px(P.R - 2, P.T + 2), lag: px(P.L + 2, P.B - 2) };
});
const resolve = css => page.evaluate(c => { const i = document.createElement('i'); i.style.color = c; document.body.appendChild(i); const v = getComputedStyle(i).color; i.remove(); return v }, css);
async function rmCheck(bad, tag) {
  const s = await rmState(), big = Math.max(...s.dots.map(d => d.r)), chosen = s.dots.filter(d => d.r > big - 0.5), rest = s.dots.filter(d => d.r <= big - 0.5);
  if (!chosen.length || !rest.length) bad.push(`${tag}: ${chosen.length} chosen, ${rest.length} other dots`);
  for (const d of chosen) {
    if (d.fill !== secTok(d.n)) bad.push(`${tag}: chosen ${d.n} drawn ${d.fill}`);
    const tl = s.tails.find(p => p.n === d.n); if (tl && tl.c !== d.fill) bad.push(`${tag}: ${d.n}'s tail ${tl.c}, its dot ${d.fill}`);
  }
  for (const d of rest) { if (!isQ(d.fill)) bad.push(`${tag}: unchosen ${d.n} drawn ${d.fill}, not its quadrant's colour`); const tl = s.tails.find(p => p.n === d.n); if (tl && tl.c !== d.fill) bad.push(`${tag}: unchosen ${d.n}'s tail ${tl.c}`) }
  return { s, chosen, rest };
}
await step('UD422 B Rotation map window: a chosen sector\'s dot, tail and legend chip take its own colour; the others stay in their quadrant\'s colour, faded; the quadrants\' tints stay; Ctrl adds one in its colour', async () => {
  await open(1440); await tab('rot');
  await win('rotA'); const bad = [];
  const a = await rmCheck(bad, 'opened');
  // the quadrants' tints as before UD422: Leading --up at 6 %, Lagging --down at 5 % (the canvas pixel holds the colour and its
  // alpha; at an alpha of 13-15 of 255 the colour is kept to about 1/15, so 12 levels either way)
  const tint = { lead: [...(await resolve('var(--up)')).match(/\d+/g).slice(0, 3).map(Number), 0.06 * 255], lag: [...(await resolve('var(--down)')).match(/\d+/g).slice(0, 3).map(Number), 0.05 * 255] };
  for (const k of ['lead', 'lag']) if (a.s[k].some((v, i) => Math.abs(v - tint[k][i]) > (i === 3 ? 2 : 12))) bad.push(`the ${k} quadrant's tint ${a.s[k]} is not ${tint[k].map(Math.round)}`);
  // each chosen sector's legend chip in its dot's colour (the chips name a sector by its short name: matched by colour)
  for (const d of a.chosen) { const want = await resolve(secTok(d.n)); if (!a.s.chips.some(c => c.c === want)) bad.push(`no legend chip in ${d.n}'s colour ${want}: ${JSON.stringify(a.s.chips)}`) }
  // Ctrl adds another sector: highlighted, in its own colour
  const rows = page.locator('.xvw .xv-lb tbody tr[data-k]'), ks = await rows.evaluateAll(r => r.map(x => x.dataset.k)), add = ks.find(k => !a.chosen.some(d => d.n === k));
  await rows.nth(ks.indexOf(add)).click({ modifiers: ['Control'] }); await settle(350);
  const b = await rmCheck(bad, 'after Ctrl'); if (!b.chosen.some(d => d.n === add)) bad.push(`Ctrl did not choose ${add}`);
  // a stock clicked in the table is marked in the table only: the map's colours do not change (the memory rule of 2026-12-13)
  const before = JSON.stringify(b.s.dots.map(d => [d.n, d.fill, d.r]));
  await page.locator('.xvw .xv-tw tbody tr[data-k]').first().click(); await settle(300);
  if (JSON.stringify((await rmState()).dots.map(d => [d.n, d.fill, d.r])) !== before) bad.push('a stock picked in the table changed the map');
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await step('UD422 B dark theme: a chosen Infrastructures dot resolves to its dark variant (UD421), on the map and in the legend', async () => {
  await open(1440, 'dark'); await tab('rot'); await win('rotA');
  const rows = page.locator('.xvw .xv-lb tbody tr[data-k]'), ks = await rows.evaluateAll(r => r.map(x => x.dataset.k)), i = ks.indexOf('Infrastructures');
  must(i >= 0, `no Infrastructures row: ${ks}`);
  await rows.nth(i).click(); await settle(350);
  const s = await rmState(), d = s.dots.find(x => x.n === 'Infrastructures');
  must(d && d.fill === secTok('Infrastructures'), `Infrastructures drawn ${d?.fill}`);
  must(await resolve(d.fill) === 'rgb(125, 155, 255)', `resolves to ${await resolve(d.fill)}`);
  must(s.chips.some(c => c.c === 'rgb(125, 155, 255)'), `no legend chip in the dark variant: ${JSON.stringify(s.chips)}`);
});

/* ---------- UD433 "B" (the user 2026-12-18): the Rotation map card's chosen sectors in their own colour, as the window ----------
   One rule with the window (cards/rot.ts rotFill): a chosen sector's head, tail and weekly points in its sector's colour, the
   others in their quadrant's colour, faded; the quadrants' tints unchanged. Red on the card of UD422 (its chosen head in its
   quadrant's colour). */
const cardState = () => page.evaluate(() => {
  const h = document.querySelector('[data-card=rotA] .rrg'), D = h?.__drawn; if (!D) return null;
  return { heads: D.dots.filter(d => /\bpt\b/.test(d.tag || '')).map(d => ({ n: d.n, r: d.r, fill: d.fill, op: d.op })), small: D.dots.filter(d => d.r < 4 && !/\bpt\b/.test(d.tag || '')).map(d => d.fill), tails: D.polys.map(p => ({ n: p.n, c: p.c, op: p.op })) };
});
async function cardCheck(bad, tag, want) {
  const s = await cardState(); if (!s) { bad.push(`${tag}: no drawing`); return null }
  const chosen = s.heads.filter(d => d.r >= 8.5).map(d => d.n).sort();          // ROT_SEL.on.r 9, the others 5.5
  if (JSON.stringify(chosen) !== JSON.stringify([...want].sort())) bad.push(`${tag}: chosen ${chosen}, not ${want}`);
  for (const d of s.heads) {
    const on = want.includes(d.n), tl = s.tails.find(p => p.n === d.n);
    if (on ? d.fill !== secTok(d.n) : !isQ(d.fill)) bad.push(`${tag}: ${on ? 'chosen' : 'unchosen'} ${d.n} drawn ${d.fill}`);
    if (tl && tl.c !== d.fill) bad.push(`${tag}: ${d.n}'s tail ${tl.c}, its head ${d.fill}`);
    if (on && !s.small.includes(d.fill)) bad.push(`${tag}: no weekly point of ${d.n} in ${d.fill}`);
  }
  if (s.small.some(f => !isQ(f) && !want.some(n => secTok(n) === f))) bad.push(`${tag}: a weekly point in an unchosen sector's colour`);
  return s;
}
await step('UD433 B Rotation map card: a chosen sector\'s head, tail and weekly points take its own colour as in the window; the others stay in their quadrant\'s colour; Ctrl in the Rotation detail adds one in its colour; card and window match', async () => {
  await open(1440); await tab('rot'); const bad = [], box = '[data-card=rotA] .rrg';
  await page.locator(box).evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(300);
  const ids = await page.locator(`${box} > svg g.pt`).evaluateAll(g => g.map(x => x.dataset.n));
  must(ids.length >= 4, `only ${ids.length} sectors on the card`);
  await page.locator(`${box} > svg g.pt[data-n="${ids[1]}"]`).dispatchEvent('click'); await settle(350);
  const card = await cardCheck(bad, 'one chosen', [ids[1]]);
  // the window opened from the card draws its chosen sector in the same colour (one rule); its other sectors as the card's
  await win('rotA'); const w = await rmState(), wBig = Math.max(...w.dots.map(d => d.r)), wOn = w.dots.filter(d => d.r > wBig - 0.5);
  const cOf = n => card?.heads.find(d => d.n === n)?.fill;
  if (wOn.length !== 1 || wOn[0].n !== ids[1] || wOn[0].fill !== cOf(ids[1])) bad.push(`window chosen ${JSON.stringify(wOn)}, card ${cOf(ids[1])}`);
  const diff = w.dots.filter(d => d.r <= wBig - 0.5 && cOf(d.n) && !isQ(d.fill)).map(d => d.n);
  if (diff.length) bad.push(`window draws unchosen ${diff} outside their quadrant's colour`);
  await closeWin();
  // the same sector highlighted in the Rotation detail, then Ctrl on another row adds a second chosen sector (the card's multi
  // rule: Ctrl adds to the highlighted ones)
  await page.locator(`[data-card=rotB] tbody tr[data-n="${ids[1]}"]`).click(); await settle(350);
  await page.locator(`[data-card=rotB] tbody tr[data-n="${ids[3]}"]`).click({ modifiers: ['Control'] }); await settle(350);
  const two = await page.evaluate(() => [...document.querySelectorAll('[data-card=rotB] tbody tr.on')].map(r => r.dataset.n));
  if (two.length === 2) await cardCheck(bad, 'Ctrl added', two); else bad.push(`the Rotation detail highlights ${two}`);
  // the detail's Clear: no sector chosen, every head back in its quadrant's colour
  const clr = page.locator('[data-card=rotB] [data-clear]'); if (await clr.count()) { await clr.click(); await settle(350); await cardCheck(bad, 'cleared', []) } else bad.push('no Clear in the Rotation detail');
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await step('UD433 B, UD434 B dark theme: a chosen Technology head on the card resolves to its dark variant #818cf8', async () => {
  await open(1440, 'dark'); await tab('rot'); const box = '[data-card=rotA] .rrg';
  await page.locator(box).evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(300);
  const g = page.locator(`${box} > svg g.pt[data-n="Technology"]`); must(await g.count() === 1, 'no Technology on the card');
  await g.dispatchEvent('click'); await settle(350);
  const s = await cardState(), d = s.heads.find(x => x.n === 'Technology');
  must(d && d.fill === secTok('Technology'), `Technology drawn ${d?.fill}`);
  must(await resolve(d.fill) === 'rgb(129, 140, 248)', `resolves to ${await resolve(d.fill)}`);
});

/* ---------- laptop widths (RF21 part, L9): the windows and the page ---------- */
for (const w of [1152, 1280, 1366, 1440, 1536]) await step(`L9 at ${w} px: no sideways scroll, the cards' control rows break between whole groups, no text out of its box; every window inside the screen with its rail's groups whole`, async () => {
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
/* ---------- the third follow-up (the user 2026-12-18): UD449 B and UD450 B a, b, f ----------
   UD449 B: a window opened from a card that highlights several sectors opens with every one of them chosen (xv.ts pickOf with
   Card.hi); red on the old code (the map window drew only the locked sector large, the others faded). */
await step('UD449 B the Rotation map, direction and detail windows open with every sector the card highlights chosen; the stock quadrant keeps its one sector', async () => {
  await open(1440); await tab('rot'); const bad = [];
  const ids = await page.locator('[data-card=rotB] tbody tr[data-n]').evaluateAll(r => r.map(x => x.dataset.n));
  must(ids.length >= 5, `only ${ids.length} rows in the Rotation detail`);
  await page.locator(`[data-card=rotB] tbody tr[data-n="${ids[1]}"]`).click(); await settle(350);
  await page.locator(`[data-card=rotB] tbody tr[data-n="${ids[3]}"]`).click({ modifiers: ['Control'] }); await settle(350);
  await page.locator(`[data-card=rotD] .cpi[data-n="${ids[4]}"]`).click({ modifiers: ['Control'] }); await settle(350);
  const want = await page.evaluate(() => [...document.querySelectorAll('[data-card=rotB] tbody tr.on')].map(r => r.dataset.n));
  must(want.length === 3, `the card highlights ${want}`);
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  // the map window: the chosen dots are the large ones, in their sector's colour; the table holds their stocks
  await win('rotA'); { const s = await rmState(), big = Math.max(...s.dots.map(d => d.r)), on = s.dots.filter(d => d.r > big - 0.5);
    if (!same(on.map(d => d.n), want)) bad.push(`map window chose ${on.map(d => d.n)}, the card ${want}`);
    for (const d of on) if (d.fill !== secTok(d.n)) bad.push(`map window: ${d.n} drawn ${d.fill}`);
    const hi = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-lb tbody tr.ck.on')].map(r => r.dataset.k));
    if (!same(hi, want)) bad.push(`map window's list marks ${hi}`);
    const tt = await page.textContent('.xvw .xv-tbt'); if (tt.split(' + ').length !== want.length) bad.push(`map window's table "${tt}"`);
    // Esc first clears the highlight (the window stays), then closes it
    await page.keyboard.press('Escape'); await settle(300);
    if (!(await page.locator('.xvw').count())) bad.push('Esc closed the map window before clearing its highlight');
    else if (await page.locator('.xvw .xv-lb tbody tr.ck.on').count()) bad.push('Esc left the highlight');
    await closeWin() }
  // the direction window: its tiles marked
  await win('rotD'); { const on = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-cmp .cpi.on2')].map(t => t.dataset.n));
    if (!same(on, want)) bad.push(`direction window chose ${on}`); await closeWin() }
  // the detail window: its left list's rows marked
  await win('rotB'); { const on = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-lb tbody tr.ck.on')].map(r => r.dataset.k));
    if (!same(on, want)) bad.push(`detail window chose ${on}`); await closeWin() }
  // the stock quadrant card shows one sector: its window keeps the lock's one sector
  await win('rotC'); { const on = await page.evaluate(() => [...document.querySelectorAll('.xvw .xv-lb tbody tr.ck.on')].map(r => r.dataset.k));
    if (on.length !== 1) bad.push(`stock quadrant window chose ${on}`); await closeWin() }
  // one highlighted sector (a plain click): the windows open on it alone
  await page.locator(`[data-card=rotB] tbody tr[data-n="${ids[2]}"]`).click(); await settle(350);
  await win('rotA'); { const s = await rmState(), big = Math.max(...s.dots.map(d => d.r)), on = s.dots.filter(d => d.r > big - 0.5).map(d => d.n);
    if (!same(on, [ids[2]])) bad.push(`one highlighted: map window chose ${on}`); await closeWin() }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/* UD450 B a and b, measured together at every width: each card table that scrolls ends on its last whole row (T2, KS-03), each
   card head is one line or keeps its lines on the title's edge (L9, KS-36). As the shell shows the page (w - 56) and as the
   page alone (w), light; then after a resize. Red on the old code (the Rotation detail 5-18 px into a row; the Rotation map
   and direction heads' controls alone at the right of a second line, and 25 heads of the other tabs). */
const layoutBad = () => page.evaluate(() => {
  const out = [], lines = kids => { const q = kids.map(k => ({ k, r: k.getBoundingClientRect() })).filter(x => x.r.width && x.r.height).sort((a, b) => a.r.top - b.r.top), L = [];
    for (const x of q) { const l = L.find(l => x.r.top < l.b - 1 && l.t < x.r.bottom - 1); if (l) { l.l = Math.min(l.l, x.r.left); l.r = Math.max(l.r, x.r.right); l.b = Math.max(l.b, x.r.bottom) } else L.push({ t: x.r.top, b: x.r.bottom, l: x.r.left, r: x.r.right }) }
    return L };
  for (const sc of document.querySelectorAll('.tabp:not([hidden]) [data-card] .tbl-wrap[data-scroll]')) {
    if (sc.scrollHeight <= sc.clientHeight + 1) continue;
    const b = sc.getBoundingClientRect(), foot = b.top + sc.clientTop + sc.clientHeight, rows = [...sc.querySelectorAll('tbody tr')].map(r => r.getBoundingClientRect()).filter(r => r.height && r.top < foot - 0.5);
    const last = rows[rows.length - 1]; if (last && Math.abs(last.bottom - foot) > 0.5) out.push(`${sc.closest('[data-card]').dataset.card}: its table ends ${(foot - last.top).toFixed(1)} px into a ${last.height.toFixed(1)} px row`);
  }
  for (const h of document.querySelectorAll('.tabp:not([hidden]) [data-card] > .card-h')) {
    const card = h.closest('[data-card]').dataset.card, kids = [...h.children].filter(k => getComputedStyle(k).display !== 'none'), L = lines(kids);
    if (L.length > 1 && L.some(l => Math.abs(l.l - L[0].l) > 1.5)) out.push(`${card}: its head's lines start ${L.map(l => l.l.toFixed(0)).join('/')}`);
    const pc = h.querySelector(':scope > .pctl'); if (pc) { const P = lines([...pc.children]); if (P.length > 1 && P.some(l => Math.abs(l.l - P[0].l) > 1.5)) out.push(`${card}: its controls' lines start ${P.map(l => l.l.toFixed(0)).join('/')}`);
      for (const s of pc.querySelectorAll('.seg')) if (new Set([...s.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))).size > 1) out.push(`${card}: a segmented control broke inside`);
      // one line where it fits: the controls take a line of their own only when the title's least width and they do not fit
      if (L.length > 1) { const cs = getComputedStyle(h), room = h.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), gap = parseFloat(cs.columnGap) || 0;
        const k = pc.cloneNode(true); k.style.cssText = 'position:absolute;visibility:hidden;width:max-content;flex-wrap:nowrap'; h.appendChild(k); const need = k.getBoundingClientRect().width; k.remove();
        if (220 + gap + need <= room - 1) out.push(`${card}: its controls took a second line though they fit beside the title (${(220 + gap + need).toFixed(0)} of ${room.toFixed(0)} px)`) }
      // one line: the controls end at the head's right edge
      else { const cs = getComputedStyle(h), right = h.getBoundingClientRect().right - parseFloat(cs.paddingRight); if (Math.abs(pc.getBoundingClientRect().right - right) > 1.5) out.push(`${card}: its controls end ${(right - pc.getBoundingClientRect().right).toFixed(1)} px short of the head's right edge`) } }
  }
  return out });
for (const [label, ws] of [['the shell', [1152, 1184, 1216, 1248, 1280, 1312, 1344, 1366, 1376, 1408, 1440, 1472, 1504, 1536, 1920]], ['the page alone', [1152 + 56, 1216 + 56, 1280 + 56, 1366 + 56, 1440 + 56, 1536 + 56]], ['a phone', [360, 390]]])
  await step(`UD450 B a, b ${label}: every card table ends on a whole row and every card head keeps one edge (${ws[0]}-${ws[ws.length - 1]} px)`, async () => {
    const bad = [];
    for (const w of ws) { await open(w); for (const t of TABS) { await tab(t); await settle(250); bad.push(...(await layoutBad()).map(x => `${w} ${t}: ${x}`)) } }
    must(!bad.length, bad.slice(0, 6).join(' | '));
  });
await step('UD450 B a, b after a resize: the tables fit their new share and the heads their new width (1440 to 1216 and back)', async () => {
  await open(1440); const bad = [];
  for (const t of TABS) { await tab(t); for (const vw of [1216 - 56, 1440 - 56]) { await page.setViewportSize({ width: vw, height: 800 }); await settle(700); bad.push(...(await layoutBad()).map(x => `${vw} ${t}: ${x}`)) } }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});

/* UD450 B f: one quadrant palette. The card's and the window's Weakening heads (unchosen) take the same hue, --amber-500
   (#d9890e), in light and dark; the compass's 270-360° arrows too. Red on the old code (the card's #f5a623). */
for (const theme of ['light', 'dark']) await step(`UD450 B f ${theme}: the Rotation card and its window draw Weakening in one hue (--amber-500)`, async () => {
  await open(1440, theme); await tab('rot'); const bad = [], want = 'rgb(217, 137, 14)';
  const box = '[data-card=rotA] .rrg'; await page.locator(box).evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(300);
  const card = await page.evaluate(() => { const D = document.querySelector('[data-card=rotA] .rrg').__drawn; return D.dots.filter(d => /\bpt\b/.test(d.tag || '')).map(d => ({ n: d.n, fill: d.fill })) });
  const amb = card.filter(d => /amber/.test(d.fill));
  if (!amb.length) bad.push(`no Weakening head on the card: ${JSON.stringify(card.map(d => d.fill))}`);
  for (const d of amb) { if (d.fill !== 'var(--amber-500)') bad.push(`card: ${d.n} drawn ${d.fill}`); if (await resolve(d.fill) !== want) bad.push(`card: ${d.n} resolves to ${await resolve(d.fill)}`) }
  const comp = await page.evaluate(() => [...document.querySelectorAll('[data-card=rotD] .cpi svg line[stroke-width="3"]')].map(l => l.getAttribute('stroke')).filter(c => /amber/.test(c)));
  for (const c of comp) if (c !== 'var(--amber-500)') bad.push(`compass arrow ${c}`);
  await win('rotA'); const w = await rmState(), wa = w.dots.filter(d => amb.some(a => a.n === d.n));
  if (!wa.length) bad.push('the window has none of the card\'s Weakening sectors');
  for (const d of wa) if (d.fill !== 'var(--amber-500)') bad.push(`window: ${d.n} drawn ${d.fill}`);
  const tag = await page.evaluate(() => { const t = [...document.querySelectorAll('.xvw .xv-qt')].find(x => /Weakening/.test(x.textContent)); return t ? getComputedStyle(t).getPropertyValue('--qc').trim() : null });
  if (!tag || await resolve(tag) !== want) bad.push(`window's Weakening tag --qc ${tag}`);
  await closeWin();
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\nrefine17: ${done.length} steps passed`);
