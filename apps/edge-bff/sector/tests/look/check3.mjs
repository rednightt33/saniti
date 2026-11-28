/* Check 3 of EXEC-SECTOR-ANALYSIS V11-V13 (2026-11-28, the user's "assign 5 sonnet 5.5 medium untuk cek, fix temuan";
   ERRORS M580): the Sector page's findings as browser steps, each for its class, on the fixture build or CHECK_BASE.
   SB-1 a column head of the Breadth heatmap table is never cut and the "Up <range>" head is no taller than the others,
        for a range inside one year and across a year end; SC-2 a segment of the Advancers bar prints its count only where
        the digits fit; SC-1 a stock file that failed is read again by itself (the clock run 31 s on); RB-2 (the Radar's,
        the same mechanism) a sort head the keyboard reaches in a table under its scroll cue stands clear of the fade.

   Usage: npm run build:fixture && node tests/look/check3.mjs   (CHECK_BASE, CHECK_ONLY as tests/look/v11.mjs). */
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
  throw new Error('check3: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('check3: run `npm run build:fixture` first');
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
const sp = t => String(t || '').replace(/ /g, ' ').trim();
const shot = async name => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }) };
const iso = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) };
/** opens the Custom popover from `btn`, types a range ending `end` days before its last date and `len` days long, applies
    it; returns what the popover printed for it ("3 Sep – 26 Nov · 60 sessions") */
async function pickRange(btn, end = 9, len = 60) {
  await page.locator(btn).first().click(); await settle(250);
  must(await page.locator('.sx-rpop').isVisible(), `${btn}: no Custom popover`);
  const max = await page.locator('.sx-rpop [data-r=b]').getAttribute('max'), b = iso(max, -end), a = iso(b, -len);
  await page.fill('.sx-rpop [data-r=a]', a); await page.locator('.sx-rpop [data-r=a]').dispatchEvent('input');
  await page.fill('.sx-rpop [data-r=b]', b); await page.locator('.sx-rpop [data-r=b]').dispatchEvent('input');
  const msg = sp(await page.locator('.sx-rpop .rp-n').textContent());
  must(!(await page.locator('.sx-rpop [data-r=apply]').isDisabled()), `${btn}: the range ${a} – ${b} is refused: ${msg}`);
  await page.click('.sx-rpop [data-r=apply]'); await settle(600);
  return msg;
}
/** the card has nothing past its edges and the page does not scroll sideways */
const frame = sel => page.evaluate(sel => {
  const out = [], el = document.querySelector(sel), b = el.getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page scrolls sideways');
  if (el.scrollWidth > el.clientWidth + 1) out.push(`${sel} is ${el.scrollWidth - el.clientWidth} px wider than its box`);
  // a card of the grid has a fixed height and clips: its legend must end inside it (the Period switch's fourth choice
  // wrapped the Advancers card's header to one more line and cut its legend by 22 px at 1440)
  if (el.scrollHeight > el.clientHeight + 1) out.push(`${sel}: ${el.scrollHeight - el.clientHeight} px cut at its bottom`);
  for (const x of el.querySelectorAll('.card-h *, .lgd > *, .pmbar *')) { const r = x.getBoundingClientRect(); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`"${x.textContent.trim().slice(0, 24)}" past the card's edge`) }
  return out;
}, sel);
const legendEnd = card => page.evaluate(c => { const s = [...document.querySelectorAll(`${c} > .lgd > span`)]; return (s[s.length - 1]?.textContent || '').replace(/ /g, ' ').trim() }, card);
const segOn = (card, seg) => page.evaluate(([c, s]) => document.querySelector(`${c} [data-seg="${s}"] button.on`)?.dataset.v, [card, seg]);

/* ---------- SB-1 ---------- */
for (const w of WIDTHS) for (const [name, end, len] of [['inside a year', 9, 60], ['across a year end', 0, 364]]) await step(`SB-1 the Breadth table's heads are whole, "Up <range>" no taller than the rest (${w}, ${name})`, async () => {
  await open(w); await tab('br');
  const heads = () => page.evaluate(() => [...document.querySelectorAll('[data-slot=brT] thead th')].map(h => [h.textContent.replace(/[↑↓]\d?$/, '').trim(), Math.round(h.getBoundingClientRect().height), h.scrollWidth - h.clientWidth]));
  const before = Math.max(...(await heads()).map(x => x[1]));
  await pickRange('[data-slot=brT] [data-ur]', end, len);
  const h = await heads(), up = h.find(x => /^Up /.test(x[0]) && x[0].includes('–'));
  must(up, `no "Up <range>" head: ${h.map(x => x[0])}`);
  const cut = h.filter(x => x[2] > 1); must(!cut.length, `cut heads: ${JSON.stringify(cut)}`);
  must(up[1] <= before + 1, `"${up[0]}" makes the heads ${up[1]} px tall, ${before} px without it`);
  const alone = await page.evaluate(() => [...document.querySelectorAll('[data-slot=brT] thead th')].filter(t => { const r = document.createRange(); r.selectNodeContents(t); const lines = new Map(); for (const x of r.getClientRects()) lines.set(Math.round(x.top), (lines.get(Math.round(x.top)) || 0) + x.width); return [...lines.values()].some(v => v < 9) && /EMA/.test(t.textContent) }).map(t => t.textContent));
  must(!alone.length, `a ">" or "Δ" alone on a line: ${alone}`);
});

/* ---------- SC-2 ---------- */
for (const w of WIDTHS) await step(`SC-2 the Advancers bar prints a count only where its digits fit (${w})`, async () => {
  await open(w); await tab('br');
  for (const v of ['r1d', 'r1m']) {
    await page.click(`[data-slot=brN] [data-seg=h] [data-v=${v}]`); await settle(300);
    const r = await page.evaluate(() => { let shown = 0, cut = 0; for (const s of document.querySelectorAll('[data-slot=brN] .adr .stk span')) { const b = s.querySelector('b'); if (!b || getComputedStyle(b).visibility === 'hidden') continue; shown++; const r = document.createRange(); r.selectNodeContents(b); if (r.getBoundingClientRect().width > s.clientWidth + 0.5) cut++ } return { shown, cut } });
    must(r.shown > 0 && !r.cut, `${v}: ${JSON.stringify(r)}`);
  }
});

/* ---------- SC-1 ---------- */
await step('SC-1 a stock file that could not be read is read again by itself (no reload)', async () => {
  // the fixture refuses each stock file's first read (?failStocksOnce=1); another server, through the network
  let fail = true, hits = 0;
  await open(1440, 'light', FIXTURE ? { query: 'failStocksOnce=1' } : {});
  await page.clock.install();
  if (!FIXTURE) await page.route(/sector-stocks-/, r => { hits++; return fail ? r.fulfill({ status: 500, body: 'x' }) : r.continue() });
  await tab('br'); await page.click('[data-slot=brN] [data-seg=h] [data-v=C]'); await settle(250);
  const max = await page.locator('.sx-rpop [data-r=b]').getAttribute('max');
  await page.fill('.sx-rpop [data-r=a]', iso(max, -40)); await page.locator('.sx-rpop [data-r=a]').dispatchEvent('input'); await page.click('.sx-rpop [data-r=apply]'); await settle(800);
  must(await page.evaluate(() => !!document.querySelector('[data-slot=brN] .adw')), 'the failure is not shown');
  const first = hits; fail = false;
  await page.clock.fastForward(31000); await page.clock.resume(); await settle(1500);
  must(FIXTURE || hits > first, `no second read after 31 s (${hits} reads)`);
  must(await page.evaluate(() => !document.querySelector('[data-slot=brN] .adw') && document.querySelectorAll('[data-slot=brN] .adr .stk').length > 0), 'the card did not recover');
  errs.splice(0, errs.length, ...errs.filter(e => !/status of 500/.test(e)));   // the 500s this step answers itself
});

/* ---------- RB-2 on the Sector page: the keyboard clear of a table's fade ---------- */
await step('RB-2 a sort head the keyboard reaches under a table\'s scroll cue stands clear of the fade (390)', async () => {
  await open(390); await tab('br');
  await page.focus('[data-slot=brT] thead th[data-k]');
  let n = 0; const bad = [];
  for (let i = 0; i < 12; i++) {
    const r = await page.evaluate(() => { const a = document.activeElement; if (!a?.matches('th[data-k]')) return null; const w = a.closest('.tbl-wrap'), wr = w.getBoundingClientRect(), ar = a.getBoundingClientRect(); const stick = w.dataset.sticky ? w.querySelector('tr > :first-child').getBoundingClientRect().width : 0;
      return { k: a.dataset.k, ok: a === w.querySelector('tr > :first-child') || (ar.left >= wr.left + stick - 0.5 && ar.right <= wr.left + w.clientWidth - (w.classList.contains('xs-r') ? 32 : 0) + 0.5) } });
    if (r) { n++; if (!r.ok) bad.push(r.k) }
    await page.keyboard.press('Tab'); await settle(80);
  }
  must(n > 5 && !bad.length, `${n} heads, under the fade or the first column: ${bad}`);
});

/* the same helper must leave a mouse or a finger alone: a press focuses its control, and moving the scroller then carried
   the tab away before the click landed (the tab bar on a phone stopped switching tabs; found by tests/look/v11.mjs) */
for (const touch of [false, true]) await step(`RB-2 a ${touch ? 'tap' : 'click'} on a tab of the phone's sideways tab bar switches to it (390)`, async () => {
  await open(390, 'light', { touch });
  for (const t of ['rs', 'rot', 'pm', 'br', 'ov']) {
    const tb = page.locator(`#tabs [data-t="${t}"]`);
    if (touch) await tb.tap(); else await tb.click();
    await settle(500);
    must(await page.evaluate(t => document.querySelector(`#tabs [data-t="${t}"]`)?.getAttribute('aria-selected') === 'true' || document.querySelector(`#tabs [data-t="${t}"]`)?.classList.contains('on'), t), `the tab ${t} is not on after a ${touch ? 'tap' : 'click'}`);
  }
});

await browser.close(); local?.srv.close();
console.log(done.join('\n'));
if (fails.length) { console.log('\n' + fails.join('\n')); process.exit(1) }
console.log(`\ncheck3: ${done.length} steps passed`);
