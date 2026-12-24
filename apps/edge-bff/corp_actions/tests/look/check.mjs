/* EXEC-CORP-ACTION F5, the look check of the Corporate Actions page: every interaction of the prototype's audit
   (verification/corp_action/AUDIT.md section 3) that the page keeps, and the decisions and defects D2-D16 it answers, as
   browser steps on the fixture build (a small made-up document, tests/fixture/make.mjs; "today" fixed at 2026-11-30 WIB),
   at 1440, 1152, 390 and 360 px (the desktop widths less the shell's 56 px rail), light and dark: no sideways page scroll,
   no text cut, no console error.

   EXEC-UI-CONSISTENCY (the user 2026-12-12): the sort is T9 in single mode (UD92), the shared mark after the label and its
   "Clear sort" line while another order is set (C3); every typeable field follows rule 8 (F8): its line goes, the soft shadow comes.

   Usage: npm run build:fixture && node tests/look/check.mjs   (CHECK_ONLY=<regex> runs the matching steps; SHOTS=<dir>
   saves a screenshot per width and theme). */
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
  throw new Error('check: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#888"/></svg>';
const logoAsks = [];
function serve() {
  const dist = join(app, 'dist-fixture'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('check: run `npm run build:fixture` first');
  return new Promise(ok => {
    const srv = createServer((req, res) => {
      const p = new URL(req.url, 'http://x').pathname, send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) };
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      // the Terminal's logo images: AAAA has one, the others are refused (the page falls back to its monogram)
      if (p.startsWith('/api/terminal/v1/logo/')) { const t = decodeURIComponent(p.slice(22)); logoAsks.push(t); return t === 'AAAA' ? send(200, 'image/svg+xml', LOGO_SVG) : send(404, 'text/plain', '') }
      if (p.startsWith('/corp_actions-app/')) { let f = join(dist, p.slice(18) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(0, () => ok({ srv, base: `http://localhost:${srv.address().port}/corp_actions-app/` }));
  });
}
const local = await serve(), BASE = local.base;
const ONLY = process.env.CHECK_ONLY ? new RegExp(process.env.CHECK_ONLY) : null, SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const LAUNCH = existsSync('/opt/pw-browsers/chromium-1243/chrome-linux64/chrome') && !process.env.PW_OWN_CHROME
  ? { executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' } : {};
const browser = await playwright.chromium.launch(LAUNCH);
/* UD426: headless Chromium hides scrollbars (Playwright's --hide-scrollbars); a desktop browser draws the page's 4 px ones
   (edge-canonical.css), which take height from a box that scrolls sideways. `open(.., { bars: true })` shows them */
let barsB = null;
const withBars = async () => (barsB ??= await playwright.chromium.launch({ ...LAUNCH, ignoreDefaultArgs: ['--hide-scrollbars'] }));
const fails = [], done = [];
let ctx, page, errs = [];
const WIDTHS = [1440, 1152, 390, 360];
const T = '2026-11-30';
async function open(w, theme = 'light', o = {}) {
  await ctx?.close();
  ctx = await (o.bars ? await withBars() : browser).newContext({ viewport: { width: w >= 1000 ? w - 56 : w, height: w >= 1000 ? (w === 1440 ? 900 : 800) : w === 390 ? 844 : 740 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch {} }, theme);
  page = await ctx.newPage(); errs = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) errs.push(m.text()) });
  page.on('pageerror', e => errs.push(e.message));
  const q = [`today=${T}`, theme === 'dark' ? 'theme=dark' : '', o.query || ''].filter(Boolean).join('&');
  await page.goto(BASE + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 15000 });
  // ERRORS M653 item 5: the older part of the file joins after the first paint; the steps read the page once it has (a
  // step that holds it back or refuses it says so in its query)
  if (!/older=(hold|fail)/.test(q)) await page.waitForFunction(() => document.body.dataset.ready !== '1' || document.body.dataset.rows === 'all', null, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await settle(150);
}
const step = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); if (errs.length) throw new Error('console: ' + errs.join(' | ')); done.push(`ok   ${name}`) } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); done.push(`FAIL ${name}`) }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg) };
const settle = (ms = 250) => page.waitForTimeout(ms);
const sp = t => String(t || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const shot = async name => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false }) };
const count = () => page.evaluate(() => document.querySelectorAll('#tbody tr[data-tk]').length);
const cnt = async () => sp(await page.locator('#cnt').textContent());
const events = async () => +(await cnt()).split(' ')[0].replace(/,/g, '');
const firstTickers = (n = 5) => page.evaluate(n => [...document.querySelectorAll('#tbody tr[data-tk]')].slice(0, n).map(r => r.dataset.tk), n);
const bg = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null }, sel);
const search = async (id, text) => { await page.fill(`#${id}`, text); await settle(350) };
const iso = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) };

/** the page does not scroll sideways, and no text of the chrome is cut */
const layout = () => page.evaluate(() => {
  const out = [], W = innerWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push(`the page is ${document.documentElement.scrollWidth - W} px wider than the window`);
  const pg = document.querySelector('.page'); if (pg && pg.scrollWidth > pg.clientWidth + 1) out.push(`.page scrolls sideways by ${pg.scrollWidth - pg.clientWidth} px`);
  const phone = W <= 760;
  const sel = ['.head h1', '.head p', '.pill', '.cbar .ttl h3', '.stchk button', '#range button', '.btn', '.tag', '.newm', '.facet .fh > span', '.pv .ttlx', '.tfoot span', '.scope span', '.pv .nm b', '.cbar .lbl', '.foot',
    ...(phone ? ['#tbody tr[data-tk] td[data-c="val"] b', '#tbody tr[data-tk] td[data-c="rmk"] b', '#tbody tr[data-tk] td[data-c="key"] b', '#tbody tr[data-tk] .stk .tk b', '#tbody tr[data-tk] td::before'] : ['#tb thead th .hl > span:first-child'])];
  for (const s of sel) for (const el of document.querySelectorAll(s)) {
    if (!el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') out.push(`"${el.textContent.trim().slice(0, 30)}" (${s}) is cut by ${el.scrollWidth - el.clientWidth} px`);
    if (r.width && (r.right > W + 1 || r.left < -1) && !el.closest('.tbl-wrap')) out.push(`"${el.textContent.trim().slice(0, 30)}" (${s}) is past the window's edge`);
  }
  // a phone's cards: every cell inside its card
  if (phone) for (const tr of [...document.querySelectorAll('#tbody tr[data-tk]')].slice(0, 30)) {
    const b = tr.getBoundingClientRect();
    for (const td of tr.children) { const r = td.getBoundingClientRect(); if (r.width && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`a ${td.dataset.c} cell of ${tr.dataset.tk} is past its card`) }
  }
  return out;
});

for (const w of WIDTHS) for (const theme of ['light', 'dark']) await step(`L1 the page fits ${w} px (${theme}): no sideways scroll, no cut text, no console error, no rail of its own`, async () => {
  await open(w, theme);
  const issues = await layout(); must(!issues.length, issues.slice(0, 6).join('; '));
  must(!(await page.locator('.apprail, nav').count()), 'the page draws a rail of its own (D8)');
  const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  must(theme === 'dark' ? dark === 'rgb(20, 20, 20)' : dark === 'rgb(250, 250, 250)', `the ${theme} background is ${dark}`);
  await shot(`${w}-${theme}`);
  // the History panel and the Status and Period controls stay inside the window too (stacked under 1180 px)
  await page.locator('#pv').scrollIntoViewIfNeeded(); await settle(100);
  const more = await layout(); must(!more.length, more.slice(0, 6).join('; '));
  await shot(`${w}-${theme}-panel`);
});

await step('H1 the header names the data dates from the file and today (D3): Events to, Prices to, Status as of today', async () => {
  await open(1440);
  const pills = (await page.locator('#meta .pill').allTextContents()).map(sp);
  must(pills.length === 3, `pills: ${pills}`);
  // ca-check1 B-1: the latest committed round (loaded_round, 2026-11-23, which added nothing), not the latest that added events
  must(pills[0] === 'Events to Mon 23 Nov', `events pill: ${pills[0]} (loaded_round.finished 2026-11-23 03:05 UTC)`);
  must(pills[1] === 'Prices to Fri 27 Nov', `prices pill: ${pills[1]}`);
  must(pills[2] === 'Status as of today, Mon 30 Nov', `today pill: ${pills[2]}`);
  must(await page.locator('#meta .pill.warn').count() === 1 && await page.locator('#meta .pill.pos').count() === 1, 'the pills are not the design system\'s data-date pills');
  const foot = sp(await page.locator('#foot').textContent());
  must(/outside EDGE's stock list/.test(foot) && !/Snapshot|monthly/i.test(foot), `footnote: ${foot}`);
});

await step('S1 statuses from today (WIB): an event dated today is Running, a later one Upcoming, an ended one Past', async () => {
  await open(1440, 'light', { query: '' });
  await page.click('#range [data-period="all"]'); await settle();
  await search('q', 'CCCC');
  const tags = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].map(r => [r.querySelector('[data-c="ev"] .evt b').textContent, r.querySelector('[data-c="key"] b').getAttribute('title') || r.querySelector('[data-c="key"]').getAttribute('title'), r.querySelector('.tag').textContent]));
  const split = tags.find(t => t[0] === 'Stock split'); must(split && split[2] === 'Running', `the split dated today: ${JSON.stringify(split)}`);
  const rev = tags.find(t => t[0] === 'Reverse split'); must(rev && rev[2] === 'Upcoming', `the reverse split in 20 days: ${JSON.stringify(rev)}`);
  must(tags.filter(t => t[0] === 'Dividend').every(t => t[2] === 'Past'), `dividends: ${JSON.stringify(tags)}`);
  const tip = await page.locator('#tbody .tag').first().getAttribute('title'); must(/today/.test(tip || ''), `status tooltip: ${tip}`);
  // the next day (a page reopened tomorrow): the split is past its key date and its own dates, so Past
  await open(1440, 'light', { query: '' });
  await page.goto(BASE + `?today=${T}&clock=${iso(T, 1)}`); await page.waitForFunction(() => document.body.dataset.ready);
  await page.click('#range [data-period="all"]'); await settle(); await search('q', 'CCCC');
  const s2 = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].find(r => r.querySelector('.evt b').textContent === 'Stock split')?.querySelector('.tag').textContent);
  must(s2 === 'Past', `the split the day after: ${s2}`);
});

await step('R1 Remarks: a past dividend on the cum date\'s close, an upcoming or running one on the last close, a dash with its reason otherwise', async () => {
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle();
  await search('q', 'AAAA');
  const rmk = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].map(r => [r.querySelector('.tag').textContent, r.querySelector('.evt b').textContent, [...r.querySelector('[data-c="rmk"]').children].filter(x => !x.classList.contains('tipx')).map(x => x.textContent).join('').trim(), r.querySelector('[data-c="rmk"]').getAttribute('title') || '']));
  const past = rmk.find(r => r[0] === 'Past' && r[1] === 'Dividend'), up = rmk.find(r => r[0] === 'Upcoming' && r[1] === 'Dividend'), run = rmk.find(r => r[0] === 'Running' && r[1] === 'Dividend');
  must(past && /^Yield 1\.25%vs close \d+ Oct 26$/.test(past[2]) && /cum date/.test(past[3]), `past: ${JSON.stringify(past)}`);
  must(up && /^Yield 1\.40%vs last close 27 Nov 26$/.test(up[2]), `upcoming: ${JSON.stringify(up)}`);
  must(run && /^Yield 0\.47%vs last close 27 Nov 26$/.test(run[2]), `running: ${JSON.stringify(run)}`);
  const bonus = rmk.find(r => r[1] === 'Bonus share'); must(bonus && /^\+3\.3% shares1 new per 30 held$/.test(bonus[2]), `bonus: ${JSON.stringify(bonus)}`);
  // the hidden figures: a dash, a short reason under it and the whole reason in the tooltip
  await search('q', 'BBBB');
  const hid = await page.evaluate(() => [...document.querySelectorAll('#tbody td.hid')].map(td => [[...td.children].filter(x => !x.classList.contains('tipx')).map(x => x.textContent).join('').trim(), td.getAttribute('title')]));
  must(hid.some(h => h[0] === '—price not certain' && /could not be confirmed/.test(h[1])), `basis_uncertain: ${JSON.stringify(hid)}`);
  must(hid.some(h => h[0] === '—price check failed' && /price step/.test(h[1])), `off_grid: ${JSON.stringify(hid)}`);
  // a past dividend shown on its cum-date close although its last close is on another scale (action_between is the last close's)
  const old = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].map(r => [...r.querySelector('[data-c="rmk"]').children].filter(x => !x.classList.contains('tipx')).map(x => x.textContent).join('').trim()).find(t => t.startsWith('Yield 2.39%')));
  must(old, 'the 2019 dividend on its cum-date close is missing');
  await search('q', 'DDDD');
  const dd = await page.evaluate(() => [...document.querySelectorAll('#tbody td.hid')].map(td => [[...td.children].filter(x => !x.classList.contains('tipx')).map(x => x.textContent).join('').trim(), td.getAttribute('title')]));
  must(dd.some(h => h[0] === '—split in between' && /different scales/.test(h[1])), `action_between: ${JSON.stringify(dd)}`);
  must(dd.some(h => h[0] === '—not in rupiah'), `not_idr: ${JSON.stringify(dd)}`);
  // a tender offer: running on the last close (a discount, red), past on the offer period end's close (a premium, green)
  await search('q', 'FFFF'); await page.click('[data-act="types-all"]').catch(() => {}); await settle();
  const to = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].filter(r => r.querySelector('.evt b').textContent === 'Tender offer').map(r => [[...r.querySelector('[data-c="rmk"]').children].filter(x => !x.classList.contains('tipx')).map(x => x.textContent).join('').trim(), r.querySelector('[data-c="rmk"] b').className]));
  must(to.some(t => t[0] === '−35.6% discountvs last close 27 Nov 26' && t[1] === 'down'), `tender (running): ${JSON.stringify(to)}`);
  // ca-check1 D-2: a past tender whose offer period ended on a day without a session: a premium on the last close before it
  must(to.some(t => /^\+25\.0% premiumvs close /.test(t[0]) && t[1] === 'up'), `tender (past): ${JSON.stringify(to)}`);
});

await step('R2 every hidden status of CORP_ACTION_FORMULAS.md section 6 shows its own reason; an unknown one shows its code', async () => {
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle();
  while (await page.locator('#more [data-act="more"]').count()) { await page.click('#more [data-act="more"]'); await settle(150) }
  const all = await page.evaluate(() => [...document.querySelectorAll('#tbody td.hid')].map(td => [td.querySelector('small').textContent, td.getAttribute('title')]));
  const shorts = new Set(all.map(a => a[0]));
  for (const s of ['price not certain', 'price check failed', 'before 2018', 'no price', 'split in between', 'not in rupiah', 'no amount', 'stale price'])
    must(shorts.has(s), `no "${s}" among ${[...shorts]}`);
  must(all.every(a => /not shown: /.test(a[1])), 'a hidden figure without its reason');
  must(all.find(a => a[0] === 'stale price')[1].includes('(stale_price)'), 'the unknown status does not name its code');
});

await step('O1 a ticker outside EDGE\'s list: its note, a monogram (no logo asked), no price figure, no Terminal button', async () => {
  logoAsks.length = 0;
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle(); await search('q', 'ZZZZ'); await settle(600);
  const r = await page.evaluate(() => { const tr = document.querySelector('#tbody tr[data-tk="ZZZZ"]'); return tr && { note: tr.querySelector('.tk small').textContent, tip: tr.querySelector('.tk small').getAttribute('title'), img: !!tr.querySelector('img'), rmk: [...tr.querySelector('[data-c="rmk"]').children].filter(x => !x.classList.contains('tipx')).map(x => x.textContent).join('').trim(), rtip: tr.querySelector('[data-c="rmk"]').getAttribute('title') } });
  must(r && r.note === 'Not in EDGE\'s list' && /possibly newly listed, suspended or delisted/.test(r.tip), `note: ${JSON.stringify(r)}`);
  must(!r.img && r.rmk === '—no price' && /not in EDGE's stock list/.test(r.rtip), `row: ${JSON.stringify(r)}`);
  await page.click('#tbody tr[data-tk="ZZZZ"]'); await settle();
  must(!(await page.locator('#pv [data-act="terminal"]').count()), 'the panel offers Open in Terminal for ZZZZ');
  must(/possibly newly listed, suspended or delisted/.test(await page.locator('#pv .out').textContent()), 'the panel has no note');
  must(!(await page.locator('#pv .px').count()), 'the panel shows a price for ZZZZ');
  await shot('outside');
  must(!logoAsks.includes('ZZZZ'), `a logo was asked for ZZZZ: ${logoAsks}`);
});

await step('O2 logos: EDGE\'s logo reference (D7), a monogram where the image fails; no outside host', async () => {
  logoAsks.length = 0; const hosts = new Set();
  await open(1440);
  page.on('request', q => { const u = new URL(q.url()); if (u.hostname !== 'localhost') hosts.add(u.hostname) });
  await page.click('#range [data-period="all"]'); await settle(); await search('q', 'AAAA'); await settle(500);
  must(await page.locator('#tbody tr[data-tk="AAAA"] img.slg').count() > 0, 'AAAA shows no logo image');
  must(logoAsks.includes('AAAA'), `logo asks: ${logoAsks}`);
  await search('q', 'BBBB'); await settle(600);
  must(await page.locator('#tbody tr[data-tk="BBBB"] span.slg').count() > 0 && !(await page.locator('#tbody tr[data-tk="BBBB"] img.slg').count()), 'BBBB has no monogram after its image failed');
  must(!hosts.size, `outside hosts asked: ${[...hosts]}`);
});

await step('N1 the "New" mark: on rows first seen in the latest round, with a tooltip that explains it', async () => {
  await open(1440);
  const n = await page.locator('#tbody .newm').count(); must(n >= 3, `${n} New marks`);
  const tip = await page.locator('#tbody .newm').first().getAttribute('title');
  must(/First seen in the latest Stockbit round that added corporate actions \(Mon 9 Nov\)/.test(tip || ''), `tooltip: ${tip}`);
});

await step('T1 the types come from the file: an unknown type shows under its own name (D9); a structured warrant is its own type, off at first (D16)', async () => {
  await open(1440);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#types .frow')].map(b => [b.querySelector('.nm').textContent, b.getAttribute('aria-checked')]));
  const sb = rows.find(r => r[0] === 'Stock buyback'); must(sb && sb[1] === 'true', `Stock buyback: ${JSON.stringify(rows)}`);
  // the panel's labels (ca-check1 V-7): a long name wraps (never cut); meetings are the prototype's "AGM / EGM", the full name in the tooltip
  const sw = rows.find(r => r[0] === 'Structured warrant'); must(sw && sw[1] === 'false', `Structured warrant: ${JSON.stringify(sw)}`);
  must(rows.some(r => r[0] === 'AGM / EGM'), `no AGM / EGM row: ${JSON.stringify(rows)}`);
  must(await page.locator('#types .frow[data-kind="RUPS"]').getAttribute('title') === 'Shareholder meeting', 'the AGM / EGM row\'s tooltip');
  must(!rows.some(r => r[0] === 'Stock dividend'), 'a type the file does not hold is listed');
  must((await page.locator('#types .fh').allTextContents()).map(sp).some(t => t.startsWith('Other')), 'no Other group');
  must(await page.locator('#tbody tr[data-tk="HHHH"] .evt b', { hasText: 'Stock buyback' }).count() === 1, 'the Stock buyback row is not shown');
});

await step('T2 type panel: toggle, Select all, Clear (empty state, Reset filters), hover', async () => {
  await open(1440);
  const before = await events();
  await page.hover('#types [data-kind="DIVIDEND"]'); await settle(150);
  must(await bg('#types [data-kind="DIVIDEND"]') !== 'rgba(0, 0, 0, 0)', 'no hover look on a type');
  await page.click('#types [data-kind="DIVIDEND"]'); await settle();
  const without = await events(); must(without < before, `${before} -> ${without}`);
  must(await page.evaluate(() => document.activeElement?.dataset.kind) === 'DIVIDEND', 'the focus left the type');
  await page.click('[data-act="types-all"]'); await settle();
  must(await page.locator('#types .frow[aria-checked="false"]').count() === 0, 'Select all left a type off');
  await page.click('[data-act="types-none"]'); await settle();
  must(/No corporate action type is selected/.test(await page.locator('#tbody').textContent()), 'no empty state');
  must(/No stock selected/.test(await page.locator('#pv').textContent()), 'the panel kept a stock');
  await page.click('#tbody [data-act="reset"]'); await settle();
  must(await events() === before, `Reset filters: ${await events()} of ${before}`);
});

await step('T3 status: toggle, the last one stays on (toast), counts on each', async () => {
  await open(1440);
  const labels = (await page.locator('#stseg button').allTextContents()).map(sp);
  must(labels.every(l => /^(Upcoming|Running|Past) ?\d+$/.test(l)), `status labels: ${labels}`);
  await page.hover('#stseg [data-status="past"]'); await settle(120);
  must(await bg('#stseg [data-status="past"]') !== 'rgba(0, 0, 0, 0)', 'no hover look on a status');
  await page.click('#stseg [data-status="past"]'); await page.click('#stseg [data-status="run"]'); await settle();
  must((await page.evaluate(() => [...new Set([...document.querySelectorAll('#tbody .tag')].map(t => t.textContent))])).join() === 'Upcoming', 'other statuses shown');
  await page.click('#stseg [data-status="up"]'); await settle(150);
  must(!(await page.locator('#toast').isHidden()) && /Keep at least one status selected/.test(await page.locator('#toast').textContent()), 'no toast');
  must(await page.locator('#stseg [data-status="up"]').getAttribute('aria-checked') === 'true', 'the last status went off');
});

await step('P1 Period: 1M ⊂ 3M ⊂ 1Y ⊂ All; upcoming kept in every window; Custom (focus, Enter, Esc, outside click, resize, error)', async () => {
  await open(1440);
  const n = {};
  for (const k of ['1m', '3m', '1y', 'all']) { await page.click(`#range [data-period="${k}"]`); await settle(); n[k] = await events() }
  must(n['1m'] < n['3m'] && n['3m'] < n['1y'] && n['1y'] < n.all, JSON.stringify(n));
  must(await page.locator('#range [data-period="all"]').getAttribute('aria-checked') === 'true', 'All not marked');
  await page.click('#range [data-period="1m"]'); await settle();
  must(await page.locator('#tbody .tag', { hasText: 'Upcoming' }).count() > 0, 'upcoming events left the 1M window');
  must(/key date ≥ 30 Oct 26/.test(await page.locator('#pdNote').textContent()), `note: ${await page.locator('#pdNote').textContent()}`);
  // Custom
  await page.click('#range [data-period="custom"]'); await settle(150);
  must(await page.locator('#cpop').isVisible(), 'no popover');
  must(await page.evaluate(() => document.activeElement?.id) === 'dFrom', 'the focus is not in the first date');
  await shot('custom');
  await page.keyboard.press('Escape'); await settle(100); must(await page.locator('#cpop').isHidden(), 'Esc did not close');
  must(await page.evaluate(() => document.activeElement?.dataset.period) === 'custom', 'Esc did not give the focus back');
  await page.click('#range [data-period="custom"]'); await settle(100);
  await page.mouse.click(5, 5); await settle(100); must(await page.locator('#cpop').isHidden(), 'an outside click did not close');
  await page.click('#range [data-period="custom"]'); await settle(100);
  await page.setViewportSize({ width: 1300, height: 900 }); await settle(150); must(await page.locator('#cpop').isHidden(), 'a resize did not close');
  await page.click('#range [data-period="custom"]'); await settle(100);
  await page.fill('#dFrom', '2026-11-20'); await page.fill('#dTo', '2026-11-01'); await page.click('#dApply'); await settle(100);
  must(/The start date is after the end date/.test(await page.locator('#dErr').textContent()), 'no order error');
  await page.fill('#dFrom', iso(T, -45)); await page.fill('#dTo', iso(T, -10));
  await page.locator('#dTo').press('Enter'); await settle();
  must(await page.locator('#cpop').isHidden(), 'Enter did not apply');
  const keys = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk] [data-c="key"]')].map(td => td.getAttribute('title')));
  must(keys.length > 0 && keys.every(k => /(Oct|Nov) 2026/.test(k)), `custom range rows: ${keys.slice(0, 4)}`);
  must(await page.locator('#tbody .tag', { hasText: 'Upcoming' }).count() === 0, 'an upcoming event inside a closed custom range');
});

await step('Q1 a ticker search shows every date of the stock (D4), says so, and counts what the types hide', async () => {
  await open(1440);
  await search('q', 'aaaa');
  must(await page.locator('#tbody tr[data-tk="AAAA"]').count() === await count() && await count() === 4, `AAAA rows: ${await count()}`);
  const scope = sp(await page.locator('#scope').textContent());
  must(/every date shown, Period paused/.test(scope) && /1 more in types not selected/.test(scope), `scope: ${scope}`);
  await shot('q-search');
  must(await page.locator('#pdG.paused').count() === 1, 'the Period does not look paused');
  await page.click('#scope [data-act="types-all"]'); await settle();
  must(await count() === 5, `with every type: ${await count()}`);
  // a company name finds it too
  await search('q', 'contoh alfa'); must(await count() === 5, `by name: ${await count()}`);
  // the clear button empties the field, keeps the focus there and the Period back in force
  await page.click('[data-clear="q"]'); await settle(200);
  must(await page.evaluate(() => document.activeElement?.id) === 'q' && await page.inputValue('#q') === '', 'clear did not refocus');
  must(await page.locator('#scope').isHidden(), 'the scope note stayed');
});

await step('Q2 a keyword search covers every type and date (D4): "jakarta" finds the meetings though they start off', async () => {
  await open(1440);
  must(await page.locator('#types [data-kind="RUPS"]').getAttribute('aria-checked') === 'false', 'meetings on at first');
  await search('kw', 'jakarta');
  const tk = await firstTickers(10);
  must(tk.length === 4 && tk.includes('YYYY') && tk.includes('GGGG') && tk.includes('AAAA'), `jakarta: ${tk}`);
  await shot('kw-search');
  // the history of a stock found by a meeting's venue holds that meeting under Selected types too
  await page.click('#tbody tr[data-tk="YYYY"]'); await settle();
  must(sp(await page.locator('#pv .ttlx').textContent()) === 'History · 1 event' && /Shareholder meeting/.test(await page.locator('#pv .tl-list').textContent()), 'the meeting is not in its stock\'s history');
  must(await page.locator('#types.paused').count() === 1 && /Type and Period paused/.test(await page.locator('#scope').textContent()), 'the scope is not said');
  const title = await page.getAttribute('#kw', 'title'); must(/every type and every date/.test(title || ''), `keyword tooltip: ${title}`);
});

await step('D11 two meetings of one day differ by their time and venue; no fiscal year (D12)', async () => {
  await open(1440);
  await search('q', 'GGGG');
  await page.click('#scope [data-act="types-all"]'); await settle();
  const d = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk="GGGG"]')].filter(r => r.querySelector('.evt b').textContent === 'Shareholder meeting').map(r => r.querySelector('.evt small').textContent.replace(/\u00a0/g, ' ')));
  must(d.length === 2 && d[0] !== d[1] && d.some(x => x.startsWith('10:00 WIB · Hotel Contoh')) && d.some(x => x.startsWith('14:00 WIB · Gedung Contoh')), `meetings: ${JSON.stringify(d)}`);
  must(!/fiscal|FY ?\d/i.test(await page.locator('#tb').textContent()), 'a fiscal year is shown');
});

await step('C1 a column head adds its column (T9 multiple, UI-ENHANCE-BATCH 8): again reverses; blanks last both ways; hover and tooltip; another head adds a second key, Clear sort gives the default back', async () => {
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle();
  const th = '#tb th[data-sort="rmk"]';
  must(/Sorted within each figure/.test(await page.getAttribute(th, 'title') || ''), 'Remarks head tooltip');
  const c0 = await page.evaluate(s => getComputedStyle(document.querySelector(s)).color, th);
  await page.hover(th); await settle(120);
  must(await page.evaluate(s => getComputedStyle(document.querySelector(s)).color, th) !== c0, 'no hover look on a head');
  await page.click(th); await settle();
  const sorted = await page.evaluate(() => [...document.querySelectorAll('#tb th')].filter(t => t.getAttribute('aria-sort') !== 'none').map(t => t.dataset.sort + ':' + t.getAttribute('aria-sort')));
  must(sorted.join() === 'rmk:descending', `sorted heads: ${sorted}`);
  const vals = () => page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk] [data-c="rmk"] b')].map(b => b.textContent));
  let v = await vals();
  must(v[0].startsWith('Yield ') && v[0] !== v[1] || v[0].startsWith('Yield '), `first after the click: ${v.slice(0, 3)}`);
  const yields = v.filter(x => x.startsWith('Yield ')).map(x => parseFloat(x.slice(6)));
  must(yields.every((y, i) => !i || y <= yields[i - 1]), 'yields not descending');
  // the figures stay in their groups: every yield before every premium, every premium before the bonus shares
  const g = v.map(x => (x.startsWith('Yield') ? 1 : /premium|discount/.test(x) ? 2 : x.includes('shares') ? 3 : 4));
  must(g.every((x, i) => !i || x >= g[i - 1]), `groups out of order: ${g.slice(0, 50).join('')}`);
  await page.click('#range [data-period="1m"]'); await settle();
  await page.click(th); await settle();
  must(await page.getAttribute(th, 'aria-sort') === 'ascending', 'a second click did not reverse');
  v = await vals();
  const g2 = v.map(x => (x === '—' ? 9 : x.startsWith('Yield') ? 1 : /premium|discount/.test(x) ? 2 : 3));
  must(g2.every((x, i) => !i || x >= g2[i - 1]), `blanks not last when reversed: ${g2.join('')}`);
  // another head adds a second key (the keyboard too): both marked with their rank, the order named, Clear sort shown; both
  // columns count by their ranks (UD250), so the rows move
  const before2 = await firstTickers(40);
  await page.focus('#tb th[data-sort="tk"]'); await page.keyboard.press('Enter'); await settle();
  must(await page.getAttribute('#tb th[data-sort="tk"]', 'aria-sort') === 'ascending' && await page.getAttribute(th, 'aria-sort') === 'ascending', 'the keyboard sort did not add a second key');
  const marks = await page.evaluate(() => ['rmk', 'tk'].map(k => document.querySelector(`#tb th[data-sort="${k}"] .arr`)?.textContent));
  must(marks[0] === ' ▲1' && marks[1] === ' ▲2', 'the two keys are not ranked: ' + JSON.stringify(marks));
  must((await firstTickers(40)).join() !== before2.join(), 'the second key did not move the rows (UD250)');
  must(/^Ranked by Remarks ↑ \+ Stock ↑ · Clear sort$/.test(sp(await page.locator('#snote').textContent())), 'the order is not named: ' + await page.locator('#snote').textContent());
  await page.click('#snote [data-act="clear-sort"]'); await settle();
  await page.click('#tb th[data-sort="tk"]'); await settle();
  const tks = await firstTickers(40); must(tks.every((t, i) => !i || t >= tks[i - 1]), `not by ticker: ${tks}`);
});

await step('C2 the Value column ranks within each type; Status sorts Upcoming, Running, Past', async () => {
  await open(1440);
  await page.click('#tb th[data-sort="stat"]'); await settle();
  const st = await page.evaluate(() => [...document.querySelectorAll('#tbody .tag')].map(t => t.textContent));
  const o = st.map(s => ({ Upcoming: 0, Running: 1, Past: 2 }[s])); must(o.every((x, i) => !i || x >= o[i - 1]), `status order: ${st.slice(0, 12)}`);
  await page.click('#snote [data-act="clear-sort"]'); await settle();   // multiple (T9): Value alone, not after Status
  await page.click('#tb th[data-sort="val"]'); await settle();
  // the rows with a value, in their order (the blanks stand last, after every type)
  const ev = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].filter(r => r.querySelector('[data-c="val"]').textContent.trim() !== '—').map(r => r.querySelector('.evt b').textContent));
  const blanks = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].map(r => r.querySelector('[data-c="val"]').textContent.trim() === '—'));
  must(blanks.every((b, i) => !i || b >= blanks[i - 1]), 'a row without a value stands before one with a value');
  const seen = []; for (const e of ev) if (seen[seen.length - 1] !== e) seen.push(e);
  must(new Set(seen).size === seen.length, `a type is split by another: ${seen}`);
});

await step('C4 UI-ENHANCE-BATCH 9, UD248: a column border dragged anywhere over the table\'s height (here among the rows) widens its column (the table scrolls sideways), never sorts; under the pointer a plain 1 px ink line without a shadow (UD404, RF17: #171717 light, #ededed dark); a double-click gives its width back', async () => {
  await open(1440);
  const w = k => page.evaluate(k => Math.round(document.querySelector(`#cols col.c-${k}`).getBoundingClientRect().width), k);
  const before = await w('ev'), sort0 = await page.getAttribute('#tb th[data-sort="ev"]', 'aria-sort');
  const geo = await page.evaluate(() => { const th = document.querySelector('#tb th[data-sort="ev"]').getBoundingClientRect(), wr = document.querySelector('#wrap').getBoundingClientRect(),
    hs = [...document.querySelectorAll('#wrap .colb-h')].map(e => e.getBoundingClientRect()), mine = hs.find(r => Math.abs(r.left + 4 - th.right) <= 1);
    return { edge:th.right, wrapTop:wr.top, wrapBottom:wr.top + document.querySelector('#wrap').clientHeight, n:hs.length, h:mine && { top:mine.top, bottom:mine.bottom, x:mine.left + 4 } } });
  must(!!geo.h && Math.abs(geo.h.top - geo.wrapTop) <= 1 && Math.abs(geo.h.bottom - geo.wrapBottom) <= 1, `the border of Event does not run over the table's height: ${JSON.stringify(geo)}`);
  const y = geo.wrapTop + (geo.wrapBottom - geo.wrapTop) * 0.6;           // among the rows, far below the header
  await page.mouse.move(geo.h.x - 20, y); await page.mouse.move(geo.h.x, y); await settle(150);
  const look = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y), cs = el && getComputedStyle(el, '::after');
    return { cls:el?.className, cursor:el && getComputedStyle(el).cursor, bg:cs?.backgroundColor, shadow:cs?.boxShadow, w:cs?.width } }, [geo.h.x, y]);
  must(look.cls === 'colb-h' && look.cursor === 'col-resize' && look.bg === 'rgb(23, 23, 23)' && look.shadow === 'none' && look.w === '1px', `the border under the pointer: ${JSON.stringify(look)}`);
  { // RF17 in dark: the dark theme's ink, 1 px, no shadow
    const dk = await page.evaluate(([x, y]) => { const d = document.documentElement, was = [d.className, d.dataset.theme]; d.classList.add('dark'); d.dataset.theme = 'dark';
      const el = document.elementFromPoint(x, y), cs = el && getComputedStyle(el, '::after'), r = { bg:cs?.backgroundColor, shadow:cs?.boxShadow };
      d.className = was[0]; if (was[1] == null) delete d.dataset.theme; else d.dataset.theme = was[1]; return r }, [geo.h.x, y]);
    must(dk.bg === 'rgb(240, 240, 240)' && dk.shadow === 'none', `the border under the pointer in dark: ${JSON.stringify(dk)}`);
  }
  await page.mouse.down(); await page.mouse.move(geo.h.x + 90, y, { steps: 6 }); await page.mouse.up(); await settle(200);
  const after = await w('ev');
  must(Math.abs(after - before - 90) <= 3, `the column did not follow the drag: ${before} → ${after}`);
  must(await page.getAttribute('#tb th[data-sort="ev"]', 'aria-sort') === sort0, 'the drag sorted the column');
  must(await page.evaluate(() => { const t = document.querySelector('#tb'), wr = document.querySelector('#wrap'); return t.scrollWidth >= t.getBoundingClientRect().width - 1 && wr.scrollWidth >= wr.clientWidth }), 'the table did not grow');
  { const x = await page.evaluate(() => document.querySelector('#tb th[data-sort="ev"]').getBoundingClientRect().right); await page.mouse.dblclick(x, y) } await settle(200);
  must(Math.abs(await w('ev') - before) <= 1, 'a double-click did not give the width back');
  must(await page.getAttribute('#tb th[data-sort="ev"]', 'aria-sort') === sort0, 'the double-click sorted the column');
});

await step('C3 T9 (was single, UD92; multiple since UI-ENHANCE-BATCH 8): the default order shows its mark (Key date ▼); a third click gives it back; "Clear sort" while another order is set (T9: one key, its mark names it)', async () => {
  await open(1440);
  const heads = () => page.evaluate(() => [...document.querySelectorAll('#tb th')].filter(t => t.getAttribute('aria-sort') !== 'none').map(t => sp0(t.textContent) + '|' + t.getAttribute('aria-sort')).join());
  await page.evaluate(() => { window.sp0 = t => t.replace(/\s+/g, ' ').trim() });
  must(await heads() === 'Key date ▼|descending', `default: ${await heads()}`);
  must(await page.locator('#snote').isHidden(), 'a sort line under the default order');
  must(!(await page.evaluate(() => [...document.querySelectorAll('#tb th[aria-sort="none"] .arr')].length)), 'an unsorted head shows a mark');
  must(await page.evaluate(() => getComputedStyle(document.querySelector('#tb th[data-sort="val"]')).cursor) === 'pointer', 'no pointer on a head');
  const th = '#tb th[data-sort="val"]';
  await page.click(th); await settle();
  must(await heads() === 'Value ▼|descending' && sp(await page.locator('#snote').textContent()) === 'Clear sort', `first click: ${await heads()} / ${await page.locator('#snote').textContent()}`);
  await page.click(th); await settle();
  must(await heads() === 'Value ▲|ascending' && sp(await page.locator('#snote').textContent()) === 'Clear sort', `second click: ${await heads()}`);
  await page.click(th); await settle();
  must(await heads() === 'Key date ▼|descending' && await page.locator('#snote').isHidden(), `third click: ${await heads()}`);
  const d = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk] td[data-c="key"] .kd')].map(b => b.closest('td').title.slice(0, 11)));
  must(d.length > 3, 'no rows');
  await page.click('#tb th[data-sort="tk"]'); await settle();
  await page.click('#snote [data-act="clear-sort"]'); await settle();
  must(await heads() === 'Key date ▼|descending' && await page.locator('#snote').isHidden(), `Clear sort: ${await heads()}`);
  // the columns never move: their left edges stay through the clicks (T1; the sticky Stock column aside)
  const edges = () => page.evaluate(() => { const x0 = document.querySelector('#tb').getBoundingClientRect().left; return [...document.querySelectorAll('#tb thead th:not(:first-child)')].map(t => Math.round(t.getBoundingClientRect().left - x0)).join() });
  const e0 = await edges(); await page.click('#tb th[data-sort="rec"]'); await settle(); const e1 = await edges(); must(e1 === e0, `a click moved the columns: ${e0} -> ${e1}`);
});
for (const theme of ['light', 'dark']) await step(`F8 rule 8 (${theme}): every typeable field, clicked or reached with Tab, loses its line and takes the soft shadow; no ring; the field inside a search box draws nothing`, async () => {
  await open(1440, theme);
  const probe = id => page.evaluate(id => { const i = document.getElementById(id), w = i.closest('.srch') || i, c = x => getComputedStyle(x);
    return { on: document.activeElement === i, wb: c(w).borderTopColor, ws: c(w).boxShadow, wo: c(w).outlineStyle, inner: w === i ? null : [c(i).borderTopWidth, c(i).boxShadow, c(i).outlineStyle].join('|') } }, id);
  const ok = f => f.on && /rgba\([^)]*,\s*0\)|transparent/.test(f.wb) && f.ws !== 'none' && !/0px 0px 0px [1-9]/.test(f.ws) && f.wo === 'none' && (f.inner === null || f.inner === '0px|none|none');
  for (const id of ['q', 'kw']) {
    await page.click(`#${id}`); await settle(120); let f = await probe(id); must(ok(f), `${id} clicked: ${JSON.stringify(f)}`);
    // reached with the keyboard: Shift+Tab from the next control (the field may be the page's first)
    await page.evaluate(id => { const all = [...document.querySelectorAll('button,input,select,[tabindex="0"]')].filter(e => e.offsetParent !== null && e.tabIndex >= 0); all[all.indexOf(document.getElementById(id)) + 1].focus() }, id);
    await page.keyboard.press('Shift+Tab'); await settle(200); f = await probe(id); must(ok(f), `${id} by Tab: ${JSON.stringify(f)}`);
  }
  await page.click('#range [data-period="custom"]'); await settle(150);
  for (const id of ['dFrom', 'dTo']) { await page.focus(`#${id}`); await settle(100); const f = await probe(id); must(ok(f), `${id}: ${JSON.stringify(f)}`) }
  await page.keyboard.press('Escape'); await settle(100);
  await open(390, theme);
  await page.click('#sortSel'); await settle(120); await page.keyboard.press('Escape');
  const f = await probe('sortSel'); must(ok(f), `the phone's Sort select: ${JSON.stringify(f)}`);
});

await step('K1 rows: hover, click and Enter/Space select the stock, ↑ ↓ move; one Tab stop', async () => {
  await open(1440);
  const first = (await firstTickers(1))[0];
  must(await page.locator('#pv .nm b').textContent() === first, `the panel does not show the first row's stock (D6): ${await page.locator('#pv .nm b').textContent()} vs ${first}`);
  const r2 = '#tbody tr[data-tk]:nth-child(4)';
  const b0 = await bg(`${r2} td:nth-child(3)`);
  await page.hover(`${r2} td:nth-child(3)`); await settle(120);
  must(await bg(`${r2} td:nth-child(3)`) !== b0, 'no hover look on a row');
  const tk = await page.getAttribute(r2, 'data-tk');
  await page.click(`${r2} td:nth-child(3)`); await settle(120);
  must(sp(await page.locator('#pv .nm b').textContent()) === tk && await page.getAttribute(r2, 'aria-selected') === 'true', 'the click did not select');
  must(await page.locator('#tbody tr[tabindex="0"]').count() === 1, 'more than one Tab stop');
  await page.focus(r2); await page.keyboard.press('ArrowDown'); await settle(60);
  const next = await page.evaluate(() => document.activeElement?.dataset.tk);
  await page.keyboard.press('Enter'); await settle(120);
  must(sp(await page.locator('#pv .nm b').textContent()) === next, 'Enter did not select');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press(' '); await settle(120);
  must(sp(await page.locator('#pv .nm b').textContent()) === tk, 'Space did not select');
});

await step('K2 UD108 A: a click selects that event only; the History timeline marks the same event, in its view', async () => {
  await open(1440);
  await search('q', 'FFFF');
  const rowsOf = await page.locator('#tbody tr[data-tk="FFFF"]').count();
  must(rowsOf >= 2, `the fixture stock has ${rowsOf} rows`);
  const second = '#tbody tr[data-tk="FFFF"]:nth-child(2)';
  const i = await page.getAttribute(second, 'data-i');
  await page.click(`${second} td:nth-child(3)`); await settle(150);
  const on = await page.evaluate(() => [...document.querySelectorAll('#tbody tr.on')].map(r => r.dataset.i));
  must(on.length === 1 && on[0] === i, `selected rows ${JSON.stringify(on)}, expected only ${i}`);
  const mark = await page.evaluate(() => { const l = document.querySelector('#pv .tl-list'), m = [...document.querySelectorAll('#pv .tl-i.mark')];
    if (m.length !== 1) return { n: m.length };
    const a = l.getBoundingClientRect(), b = m[0].getBoundingClientRect();
    return { n: 1, i: m[0].dataset.i, inView: b.top >= a.top - 1 && b.bottom <= a.bottom + 1, ribbon: getComputedStyle(m[0]).boxShadow,
      fits: m[0].scrollHeight <= m[0].clientHeight + 1 };   // its box holds both lines (a design-system class of the same name once fixed its height)
  });
  must(mark.n === 1 && mark.i === i && mark.inView && mark.fits, `timeline mark ${JSON.stringify(mark)}`);
  must(/inset/.test(mark.ribbon || ''), `the mark has no ribbon: ${mark.ribbon}`);
  await shot('k2-1440');
  await search('q', '');
});

await step('M1 Show more appends rows and keeps the scroll', async () => {
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle();
  must(await count() === 200, `${await count()} rows at first`);
  await page.evaluate(() => { document.querySelector('#wrap').scrollTop = 1500 });
  await page.click('#more [data-act="more"]'); await settle();
  const total = await events();
  must(await count() === Math.min(400, total), `${await count()} rows after Show more`);
  must(await page.evaluate(() => document.querySelector('#wrap').scrollTop) >= 1400, 'the scroll moved');
  must(/Showing all/.test(await page.locator('#more').textContent()) || total > 400, 'the footer did not follow');
});

await step('Z1 the type panel resizes by a drag and by the keyboard (← →, Shift, Home, End)', async () => {
  await open(1440);
  const w0 = await page.evaluate(() => document.querySelector('#types').getBoundingClientRect().width);
  const h = await page.locator('#rsz').boundingBox();
  await page.mouse.move(h.x + 4, h.y + 100); await page.mouse.down(); await page.mouse.move(h.x + 64, h.y + 100, { steps: 4 }); await page.mouse.up(); await settle(100);
  const w1 = await page.evaluate(() => document.querySelector('#types').getBoundingClientRect().width);
  must(Math.abs(w1 - w0 - 60) <= 2, `drag: ${w0} -> ${w1}`);
  await page.focus('#rsz'); await page.keyboard.press('Home'); await settle(60);
  must(await page.getAttribute('#rsz', 'aria-valuenow') === '140', 'Home');
  await page.keyboard.press('Shift+ArrowRight'); await settle(60);
  must(await page.getAttribute('#rsz', 'aria-valuenow') === '180', 'Shift+→');
  await page.keyboard.press('End'); await settle(60);
  must(await page.getAttribute('#rsz', 'aria-valuenow') === '360', 'End');
  const issues = await layout(); must(!issues.length, issues.join('; '));
});

await step('V1 history: all dates, Selected types or All types, read-only lines with every date in a tooltip (D14)', async () => {
  await open(1440);
  await search('q', 'AAAA'); await page.click('#tbody tr[data-tk="AAAA"]'); await settle();
  const head = sp(await page.locator('#pv .ttlx').textContent());
  must(head === 'History · 4 events', `selected types: ${head}`);
  must(/All dates · not limited by Period, Status or search/.test(await page.locator('#pv .pscope').textContent()), 'no scope line');
  await page.click('#pv [data-hist="all"]'); await settle();
  must(sp(await page.locator('#pv .ttlx').textContent()) === 'History · 5 events', 'All types');
  must(await page.evaluate(() => document.activeElement?.dataset.hist) === 'all', 'the focus left the switch');
  const years = (await page.locator('#pv .tl-y').allTextContents()).map(sp);
  must(years[0] === 'Upcoming' && years.includes('2025'), `groups: ${years}`);
  const line = page.locator('#pv .tl-i').nth(1);
  const b0 = await line.evaluate(e => getComputedStyle(e).backgroundColor);
  await line.hover(); await settle(120);
  must(await line.evaluate(e => getComputedStyle(e).backgroundColor) === b0, 'a history line still looks clickable (D14)');
  must(/Cum|Ex|Pay/.test(await line.getAttribute('title') || ''), 'no tooltip on a history line');
  must(sp(await page.locator('#pv .px small').textContent()) === 'Close 27 Nov 26', 'no last close');
});

await step('RF18 EXEC-REFINE-17DEC: the History panel folds to a 40 px rail (its name upright, the ticker) and the Events card takes the room; the rail opens it again; the fold is kept in this browser; at one column neither control shows', async () => {
  await open(1440);
  await search('q', 'AAAA'); await page.click('#tbody tr[data-tk="AAAA"]'); await settle();
  const w0 = await page.evaluate(() => document.querySelector('#wrap').getBoundingClientRect().width), pv0 = await page.evaluate(() => document.querySelector('#pv').getBoundingClientRect().width);
  must(await page.locator('#pvRail').isHidden(), 'the rail shows while the panel is open');
  await page.click('#pv [data-act="pvfold"]'); await settle(200);
  const g = await page.evaluate(() => { const r = document.querySelector('#pvRail'), b = r.getBoundingClientRect(), pv = document.querySelector('#pv'), ct = document.querySelector('.ca-grid>.ct').getBoundingClientRect();
    return { pv: getComputedStyle(pv).display, rw: Math.round(b.width), rh: Math.round(b.height), ch: Math.round(ct.height), top: Math.round(b.top - ct.top), txt: [...r.querySelectorAll('span')].map(s => s.textContent), wm: getComputedStyle(r.querySelector('span')).writingMode,
      focus: document.activeElement === r, store: localStorage.getItem('edge.corp_actions.history'), w: document.querySelector('#wrap').getBoundingClientRect().width } });
  must(g.pv === 'none' && g.rw === 40 && g.top === 0 && Math.abs(g.rh - g.ch) <= 1, `the folded panel: ${JSON.stringify(g)}`);
  must(g.txt[0] === 'History' && g.txt[1] === 'AAAA' && g.wm === 'vertical-rl', `the rail's text: ${JSON.stringify(g.txt)} ${g.wm}`);
  must(g.focus && g.store === 'folded', `the focus or the stored fold: ${JSON.stringify(g)}`);
  must(g.w - w0 >= pv0 - 40 - 2, `the Events table did not take the room: ${w0} → ${g.w} (panel ${pv0})`);
  const issues = await layout(); must(!issues.length, issues.slice(0, 4).join('; '));
  await shot('rf18-folded');
  // kept on a new visit (the same browser)
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => document.body.dataset.ready); await settle(200);
  must(await page.locator('#pvRail').isVisible() && await page.locator('#pv').isHidden(), 'the fold was not kept');
  await page.click('#pvRail'); await settle(200);
  must(await page.locator('#pv').isVisible() && await page.locator('#pvRail').isHidden(), 'the rail did not open the panel');
  must(await page.evaluate(() => document.activeElement?.dataset.act === 'pvfold' && localStorage.getItem('edge.corp_actions.history') === null), 'the focus is not on the fold button or the fold is still stored');
  // one column: the panel stands under the table, open, with neither control, even when the fold is stored
  await page.click('#pv [data-act="pvfold"]'); await settle(100);
  await page.setViewportSize({ width: 1100, height: 800 }); await settle(250);
  must(await page.locator('#pv').isVisible() && await page.locator('#pvRail').isHidden() && await page.locator('#pv [data-act="pvfold"]').isHidden(), 'at one column the panel is folded or a control shows');
  for (const theme of ['dark']) { await open(1440, theme); await page.click('#pv [data-act="pvfold"]'); await settle(150); must(await page.locator('#pvRail').isVisible(), 'no rail in the dark theme'); const c = await page.evaluate(() => getComputedStyle(document.querySelector('#pvRail .rail-t')).color); must(c === 'rgb(160, 160, 160)', `the rail's label colour in dark: ${c}`); await shot('rf18-folded-dark') }
  await page.evaluate(() => localStorage.removeItem('edge.corp_actions.history'));
});

await step('V2 Open in Terminal: the Terminal\'s symbol is set and the shell asked (outside a frame: a toast)', async () => {
  await open(1440);
  const tk = await page.locator('#pv .nm b').textContent();
  must(sp(await page.locator('#pv [data-act="terminal"]').textContent()) === `Open ${tk} in Terminal`, 'no button');
  await page.click('#pv [data-act="terminal"]'); await settle(150);
  must(await page.evaluate(() => localStorage.getItem('ml.symbol')) === tk, 'ml.symbol not set');
  must(new RegExp(`${tk} is set for the Terminal`).test(await page.locator('#toast').textContent()), 'no toast');
  // framed as in the shell: the page posts {type:'edge-nav', route:'terminal'} to its parent
  const got = await page.evaluate(async (src) => {
    document.body.innerHTML = ''; const f = document.createElement('iframe'); f.src = src; f.style.width = '1200px'; f.style.height = '800px'; document.body.append(f);
    const msg = new Promise(ok => addEventListener('message', e => ok(e.data), { once: true }));
    await new Promise(ok => f.onload = ok);
    for (let i = 0; i < 100 && !f.contentDocument.body.dataset.ready; i++) await new Promise(r => setTimeout(r, 50));
    f.contentDocument.querySelector('#pv [data-act="terminal"]').click();
    return await Promise.race([msg, new Promise(ok => setTimeout(() => ok(null), 2000))]);
  }, BASE + `?today=${T}`);
  must(got && got.type === 'edge-nav' && got.route === 'terminal', `message: ${JSON.stringify(got)}`);
});

await step('TT1 the cells explain themselves: full dates, the event and its detail, the role of the key date, the period, a missing name', async () => {
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle(); await search('q', 'EEEE');
  const w = await page.evaluate(() => { const r = [...document.querySelectorAll('#tbody tr[data-tk]')].find(x => x.querySelector('.evt b').textContent === 'Warrant');
    return { ev: r.querySelector('.ev5').getAttribute('title'), key: r.querySelector('[data-c="key"]').getAttribute('title'), per: r.querySelector('[data-c="per"]').getAttribute('title') } });
  must(/^Warrant · Rp 500 · exercise price$/.test(w.ev), `event tooltip: ${w.ev}`);
  must(/^\d+ \w{3} 2026 · Trading from$/.test(w.key), `key date tooltip: ${w.key}`);
  must(/rights|trading|exercise/.test(w.per), `period tooltip: ${w.per}`);
  await search('q', 'AAAA');
  const d = await page.locator('#tbody tr[data-tk="AAAA"] [data-c="cum"] span').first().getAttribute('title');
  must(/^\d+ \w{3} 20\d\d$/.test(d || ''), `a date cell tooltip: ${d}`);
  await search('q', 'HHHH');
  must(await page.locator('#tbody tr[data-tk="HHHH"] .tk small').first().getAttribute('title') === "Company name not in EDGE's stock list", 'no tooltip for a missing name');
  // the clear button of a search has a hover look
  await page.hover('[data-clear="q"]'); await settle(120);
  must(await bg('[data-clear="q"]') !== 'rgba(0, 0, 0, 0)', 'no hover look on the clear button');
});

await step('D15 a file the size of the real one (about 20,000 rows): the first rows show quickly and a filter answers at once', async () => {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: 1384, height: 900 } }); page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(BASE + `?today=${T}&filler=19000`); await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
  const first = Date.now() - t0;
  must(first < 3000, `first rows after ${first} ms`);
  const t1 = Date.now(); await page.click('#range [data-period="all"]'); await page.waitForFunction(() => /Showing 200 of/.test(document.querySelector('#more').textContent));
  const all = Date.now() - t1; must(all < 1000, `All after ${all} ms`);
  const t2 = Date.now(); await page.fill('#q', 'QA07'); await page.waitForFunction(() => [...document.querySelectorAll('#tbody tr[data-tk]')].every(r => r.dataset.tk === 'QA07'));
  const q = Date.now() - t2; must(q < 1000, `search after ${q} ms`);
  console.log(`     (D15: first rows ${first} ms, All ${all} ms, a search ${q} ms incl. its 120 ms pause)`);
});

await step('E1 the file cannot be read: a plain message and Try again; a replaced file is read again', async () => {
  await open(1440, 'light', { query: 'fail=1' });
  must(/could not be read/.test(await page.locator('#boot').textContent()), 'no message');
  must(sp(await page.locator('#meta').textContent()) === '' && await page.locator('#grid').isHidden(), 'the page shows figures');
  await page.evaluate(() => window.__heal()); await page.click('#boot [data-act="retry"]');
  await page.waitForFunction(() => document.body.dataset.ready === '1');
  must(await count() > 0, 'Try again did not load');
  await open(1440, 'light', { query: 'replaced=1' });
  must(await page.evaluate(() => document.body.dataset.ready) === '1' && await count() > 0, 'a replaced file was not read again');
});

await step('M653-5 the page draws from the recent part of the file and joins the older part after: nothing is shown short, the table is not redrawn', async () => {
  const snap = () => page.evaluate(() => ({ cnt: document.querySelector('#cnt').textContent, st: [...document.querySelectorAll('#stseg .n')].map(x => x.textContent),
    ty: [...document.querySelectorAll('#types .n')].map(x => x.textContent), kinds: [...document.querySelectorAll('#types [data-kind]')].map(x => x.dataset.kind + x.getAttribute('aria-checked')),
    foot: document.querySelector('#foot').textContent, rows: [...document.querySelectorAll('#tbody tr[data-tk]')].map(r => r.textContent) }));
  const hist = () => page.evaluate(() => ({ title: document.querySelector('#pv .cbar.h2 .ttlx').textContent, items: [...document.querySelectorAll('#pv .tl-i')].map(x => x.textContent) }));
  // what the whole file shows (a publication without parts): the default view, the history of its first stock, every date
  await open(1440, 'light', { query: 'whole=1' });
  const whole = await snap(), wholeHist = await hist();
  must(await page.evaluate(() => document.body.dataset.rows) === 'all' && whole.rows.length > 0, 'the whole file did not load');
  await page.click('#range [data-period="all"]'); const wholeAll = await snap();
  // the recent part alone, the older part held back
  await open(1440, 'light', { query: 'older=hold' });
  must(await page.evaluate(() => document.body.dataset.rows) === 'recent', 'the older part was not held back');
  const first = await snap();
  must(JSON.stringify(first) === JSON.stringify(whole), `the default view differs from the whole file's: ${JSON.stringify(first).slice(0, 300)}`);
  const h0 = await hist();
  must(/loading earlier events/i.test(h0.title) && await page.locator('#pv .tl-list .tl-rest .ml-spin').count() === 1, `the history does not say it is still loading: ${h0.title}`);
  must(h0.items.length <= wholeHist.items.length && h0.items.every((x, i) => x === wholeHist.items[i]), 'the history\'s recent events are not the whole file\'s first ones');
  // a view the recent rows cannot answer waits: no row and no count shown short
  await page.click('#range [data-period="all"]');
  const wait = await snap();
  must(wait.rows.length === 0 && await page.locator('#tbody .empty .ml-spin').count() === 1, 'All shows rows before the older part is held');
  must(wait.st.every(x => x === '') && wait.ty.every(x => x === '') && /Loading earlier events/.test(wait.cnt), `counts shown short: ${JSON.stringify(wait).slice(0, 300)}`);
  must(wait.foot === whole.foot, 'the footnote changed');
  await page.fill('#q', 'AAAA'); await settle(250);
  must((await snap()).rows.length === 0, 'a search shows rows before the older part is held');
  await page.fill('#q', ''); await settle(250);
  // it arrives while the waiting view is open: the view is drawn, as the whole file's
  await page.evaluate(() => window.__older()); await page.waitForFunction(() => document.body.dataset.rows === 'all');
  must(JSON.stringify(await snap()) === JSON.stringify(wholeAll), 'every date differs from the whole file\'s after the older part joined');
  // it arrives while the default view is open: the table's rows are the same nodes, its scroll stays, the history fills
  await open(1440, 'light', { query: 'older=hold' });
  const top = await page.evaluate(() => { window.__row = document.querySelector('#tbody tr[data-tk]'); const w = document.querySelector('#wrap'); w.scrollTop = 40; return w.scrollTop });
  await page.evaluate(() => window.__older()); await page.waitForFunction(() => document.body.dataset.rows === 'all');
  must(await page.evaluate(t => window.__row === document.querySelector('#tbody tr[data-tk]') && document.querySelector('#wrap').scrollTop === t, top), 'the table was redrawn or scrolled when the older part joined');
  must(JSON.stringify(await snap()) === JSON.stringify(whole), 'the default view changed when the older part joined');
  const h1 = await hist();
  must(JSON.stringify(h1) === JSON.stringify(wholeHist) && await page.locator('#pv .tl-rest').count() === 0, `the history is not the whole file's: ${h1.title} / ${wholeHist.title}`);
  // the older part cannot be read: the recent view stays, the rest says so with Try again
  await open(1440, 'light', { query: 'older=fail' });
  await page.waitForFunction(() => /could not be read/.test(document.querySelector('#pv .tl-rest')?.textContent || ''));
  must(JSON.stringify(await snap()) === JSON.stringify(whole), 'the default view is not complete without the older part');
  await page.click('#range [data-period="all"]');
  must(/earlier events could not be read/i.test(await page.locator('#tbody .empty').textContent()) && await count() === 0, 'no message in the table');
  await page.evaluate(() => window.__heal()); await page.click('#tbody [data-act="older"]');
  await page.waitForFunction(() => document.body.dataset.rows === 'all');
  must(JSON.stringify(await snap()) === JSON.stringify(wholeAll), 'Try again did not load the earlier events');
  // a part of another publication: both parts are read again
  await open(1440, 'light', { query: 'older=other' });
  must(JSON.stringify(await snap()) === JSON.stringify(whole) && JSON.stringify(await hist()) === JSON.stringify(wholeHist), 'a part of another publication was joined, or the page did not read again');
});

for (const w of [390, 360]) await step(`PH1 a phone (${w} px): cards with their labels, a Sort control, the history under the list`, async () => {
  await open(w, 'light', { touch: true });
  const card = await page.evaluate(() => { const tr = document.querySelector('#tbody tr[data-tk]'); return { display: getComputedStyle(tr).display, w: tr.getBoundingClientRect().width, labels: [...tr.querySelectorAll('td[data-l]')].map(td => getComputedStyle(td, '::before').content) } });
  must(card.display === 'grid' && card.w <= w, `card: ${JSON.stringify(card)}`);
  must(card.labels.includes('"Remarks"') && card.labels.includes('"Value"'), `labels: ${card.labels}`);
  must(await page.locator('#tb thead').isHidden(), 'the table head shows');
  must(await count() === Math.min(50, await events()), `${await count()} cards at first`);
  await page.selectOption('#sortSel', 'tk'); await settle();
  let tks = await firstTickers(20); must(tks.every((t, i) => !i || t >= tks[i - 1]), `Sort by Stock: ${tks}`);
  await page.click('#sortDir'); await settle();
  tks = await firstTickers(20); must(tks.every((t, i) => !i || t <= tks[i - 1]), `reversed: ${tks}`);
  await page.tap('#tbody tr[data-tk]:nth-child(3)'); await settle(150);
  must(sp(await page.locator('#pv .nm b').textContent()) === (await firstTickers(3))[2], 'a tap did not select');
  const pv = await page.evaluate(() => { const a = document.querySelector('.ct').getBoundingClientRect(), b = document.querySelector('#pv').getBoundingClientRect(); return b.top >= a.bottom - 1 });
  must(pv, 'the history is not under the list');
  await page.click('#range [data-period="all"]'); await settle();
  await page.click('#more [data-act="more"]'); await settle();
  must(await count() === 100, `Show more on a phone: ${await count()}`);
  const issues = await layout(); must(!issues.length, issues.slice(0, 6).join('; '));
  await shot(`${w}-cards`);
});

/* ---------- ca-check1 (the check of 2026-11-30): the fixes of the page's findings ---------- */
const inView = (sel, boxSel) => page.evaluate(([s, b]) => { const e = document.querySelector(s), x = document.querySelector(b); if (!e || !x) return null; const r = e.getBoundingClientRect(), q = x.getBoundingClientRect(); return { right: Math.round(r.right), box: Math.round(q.right), left: Math.round(r.left) } }, [sel, boxSel]);
for (const iw of [1181, 1224, 1384]) await step(`CA-V1 at a ${iw} px page (the shell's frame) Remarks and Status stand inside the table's box, and a cue says more columns follow`, async () => {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: iw, height: 820 }, deviceScaleFactor: 1 });
  page = await ctx.newPage(); errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + `?today=${T}`); await page.waitForFunction(() => document.body.dataset.ready); await settle(200);
  for (const k of ['rmk', 'stat']) {
    // the column's content (UD540 A: the gap after it is the next column's room)
    const v = await inView(`#tb th[data-sort="${k}"]`, '#wrap'); v.right -= await page.evaluate(k => Math.floor(parseFloat(getComputedStyle(document.querySelector(`#tb th[data-sort="${k}"]`)).paddingRight)), k);
    must(v && v.right <= v.box - 20, `${k} head ends at ${v?.right}, the table box at ${v?.box} (the fade takes the last 24 px)`);
  }
  must(await page.locator('#wrap.xs-r').count() === 1, 'no right-edge cue while columns sit past the edge');
  // the narrower columns and panel cut nothing the viewer reads first: the status tags, the type labels, the key dates
  const clipped = await page.evaluate(() => {
    const out = [];
    // the tag inside its cell's content box (padding excluded: a tag into the padding showed an ellipsis after it)
    for (const t of document.querySelectorAll('#tbody tr[data-tk] td[data-c="stat"] .tag')) { const td = t.closest('td'), a = t.getBoundingClientRect(), b = td.getBoundingClientRect(), pr = parseFloat(getComputedStyle(td).paddingRight); if (a.right > b.right - pr + 0.5) out.push(`tag ${t.textContent} ${Math.round(a.right - (b.right - pr))}`) }
    // a history line's title is never broken letter by letter: each word keeps its width
    for (const x of document.querySelectorAll('#pv .tl-i .t > span:last-child')) { const words = x.textContent.split(/\s+/).filter(w => w.length > 3); if (words.length && x.getBoundingClientRect().width < 40) out.push(`history title ${x.textContent} ${Math.round(x.getBoundingClientRect().width)} px`) }
    for (const n of document.querySelectorAll('#types .frow .nm')) if (n.scrollWidth > n.clientWidth + 1) out.push(`type ${n.textContent}`);
    for (const b of document.querySelectorAll('#tbody tr[data-tk] td[data-c="key"] b')) if (b.scrollWidth > b.clientWidth + 1) out.push(`key ${b.textContent}`);
    return out;
  });
  must(!clipped.length, `cut: ${clipped.slice(0, 6).join(', ')}`);
  must(await page.locator('#pv .tl-list').count() === 1 && (await page.locator('#pv').boundingBox()).width >= 240, 'the History panel is narrower than 240 px');
  await page.locator('#wrap').evaluate(x => { x.scrollLeft = x.scrollWidth }); await settle(150);
  must(await page.locator('#wrap.xs-sl').count() === 1, 'no shadow on the sticky Stock column once scrolled');
  await shot(`ca-v1-${iw}`);
});
await step('CA-V4 a right-aligned head stands over its values (Value, Remarks); Recording is not cut', async () => {
  await open(1440);
  for (const k of ['val', 'rmk']) {
    const d = await page.evaluate(k => { const h = document.querySelector(`#tb th[data-sort="${k}"] .hl > span:first-child`).getBoundingClientRect(), c = document.querySelector(`#tbody tr[data-tk] td[data-c="${k}"]`).getBoundingClientRect(); return Math.round(c.right - parseFloat(getComputedStyle(document.querySelector(`#tbody tr[data-tk] td[data-c="${k}"]`)).paddingRight) - h.right) }, k);
    must(Math.abs(d) <= 1, `${k}: its head ends ${d} px left of its values`);
  }
  const rec = await page.evaluate(() => { const s = document.querySelector('#tb th[data-sort="rec"] .hl > span:first-child'); return s.scrollWidth - s.clientWidth });
  must(rec <= 0, `Recording is cut by ${rec} px`);
});
/* EXEC-REFINE-23DEC UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"; UI_TABLES_LAYOUT T1; KNOWN SLOP KS-40): every
   gap of a typical row equal within 1 px, measured from the drawn texts (a name cut with "…" as shown); no figure, date or tag
   cut; a sort moves no column. A phone lists cards. */
const evenGapsNow = () => page.evaluate(() => {
  const t = document.querySelector('#tb'), rg = document.createRange(), rows = [...t.querySelectorAll('#tbody tr[data-tk]')], n = t.tHead.rows[0].cells.length;
  const ink = c => { let a = Infinity, z = -Infinity; const add = q => { if (q.width) { a = Math.min(a, q.left); z = Math.max(z, q.right) } };
    const walk = x => x.childNodes.forEach(y => { if (y.nodeType === 3) { if (y.textContent.trim()) { rg.selectNodeContents(y); for (const q of rg.getClientRects()) { const b = y.parentElement.getBoundingClientRect(), o = y.parentElement.closest('small,b'), k = o ? o.getBoundingClientRect() : b; if (q.top < k.bottom - 2) add({ left:Math.max(q.left, k.left), right:Math.min(q.right, k.right), width:q.width }) } } } else if (y.nodeType === 1 && getComputedStyle(y).display !== 'none') { if (y.matches('.slg,.cir,.tag')) add(y.getBoundingClientRect()); else walk(y) } });
    walk(c); return z > a ? z - a : 0 };
  const med = v => { const s = v.filter(x => x > 0).sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
  const at = [...Array(n).keys()].map(i => { const c = rows[0].cells[i], q = c.getBoundingClientRect(), s = getComputedStyle(c), l = q.left + parseFloat(s.paddingLeft), r = q.right - parseFloat(s.paddingRight), w = med(rows.map(x => ink(x.cells[i])));
    return s.textAlign === 'right' ? [r - w, r] : s.textAlign === 'center' ? [(l + r - w) / 2, (l + r + w) / 2] : [l, l + w] });
  const cut = [...t.querySelectorAll('#tbody td[data-c="val"] b,#tbody td[data-c="rmk"] b,#tbody td[data-c="rmk"] small,#tbody td[data-c="key"] b,#tbody td[data-c="cum"],#tbody td[data-c="ex"],#tbody td[data-c="rec"],#tbody td[data-c="pay"],#tbody td[data-c="per"] b')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
  return { gaps:at.slice(1).map((x, i) => x[0] - at[i][1]), cut, cols:[...t.querySelectorAll('col')].map(c => c.getBoundingClientRect().width.toFixed(1)).join(' ') };
});
for (const w of [1384, 1440, 1864]) for (const theme of ['light', 'dark']) await step(`UD540 A at ${w} px (${theme}) the gaps of a typical row are equal, no figure is cut, a sort moves no column`, async () => {
  await open(w, theme); await page.click('#range [data-period="all"]'); await settle(150);
  const g = await evenGapsNow(), d = Math.max(...g.gaps) - Math.min(...g.gaps);
  // a page of 1384 px (a 1440 px screen) is a little under the width all gaps are equal at: two of them stand at what their own
  // widest texts need, 1.7 px over the others, and took nothing (T1)
  must(d <= (w < 1440 ? 2 : 1), `gaps ${g.gaps.map(x => x.toFixed(1)).join(' ')}`);
  must(!g.cut.length, `cut: ${g.cut.slice(0, 5).join(', ')}`);
  for (const k of ['val', 'stat']) { await page.click(`#tb th[data-sort="${k}"]`); await settle(80) }
  const s = await evenGapsNow(); must(s.cols === g.cols, `a sort moved the columns: ${g.cols} -> ${s.cols}`);
});
/* UD426 "A" (the user 2026-12-17; found by REFINE-A's KNOWN SLOP probe): the Events table box took the height its card left
   it, so its foot fell inside a row (23 px at 1440, 3 px at 1152), and a Period range across two years ended in "…" in its
   128 px column. The box now ends on a whole row inside its sideways scroller (UI_TABLES_LAYOUT T2: the room less the
   sideways scrollbar, the rows grown at most 1.5 times; app.ts fitRows), again after each change of its room, and the Period
   column (180 px) holds both its lines whole. A phone lists cards in the page's scroll: nothing fitted there. */
const tableFoot = () => page.evaluate(() => {
  const x = document.querySelector('#wrap'), r = x.getBoundingClientRect(), foot = r.top + x.clientTop + x.clientHeight;
  const rs = [...x.querySelectorAll('#tbody tr')].filter(t => t.getClientRects().length).map(t => t.getBoundingClientRect());
  const cut = rs.find(q => q.top < foot - 0.5 && q.bottom > foot + 0.5), last = rs.filter(q => q.bottom <= foot + 0.5).pop();
  return { cut: cut ? +(cut.bottom - foot).toFixed(2) : 0, gap: last ? +(foot - last.bottom).toFixed(2) : null, down: x.scrollHeight > x.clientHeight + 1, side: x.scrollWidth > x.clientWidth + 1,
    bar: x.offsetHeight - x.clientHeight, rh: rs.length ? Math.max(...rs.map(q => q.height)) : 0 };
});
const wholeRows = (m, where) => {
  must(!m.cut, `${where}: the box's foot cuts a row by ${m.cut} px`);
  if (m.down) must(m.gap !== null && Math.abs(m.gap) <= 0.5, `${where}: the box ends ${m.gap} px below its last whole row`);
  must(m.rh <= 36 * 1.5 + 0.5, `${where}: rows grown to ${m.rh} px`);
};
for (const w of [1152, 1280, 1366, 1440, 1536]) for (const theme of ['light', 'dark']) for (const bars of [false, true]) await step(`UD426 ${w} px (${theme}${bars ? ', scrollbars shown' : ''}): the Events table box ends on a whole row inside its sideways scroller (T2); every line of the Period column reads whole`, async () => {
  await open(w, theme, { bars });
  const m = await tableFoot();
  must(m.down && m.side && (m.bar > 0) === bars, `the step needs a table that scrolls both ways${bars ? ' with its sideways scrollbar' : ''}: ${JSON.stringify(m)}`);
  wholeRows(m, `${w} ${theme}`);
  const cut = await page.evaluate(() => [...document.querySelectorAll('#tbody td[data-c="per"] :is(b, small)')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
  must(!cut.length, `Period lines cut: ${cut.slice(0, 4).join(', ')}`);
  must(await page.evaluate(() => document.querySelectorAll('#tbody td[data-c="per"] b').length) >= 3, 'the fixture shows fewer than 3 periods');
});
await step('UD426 the table box ends on a whole row again after each change of its room: the History panel folded and opened, a narrower window, a search note above it, a wider column; a phone fits nothing', async () => {
  await open(1440, 'light', { bars: true });
  await page.click('#pv [data-act="pvfold"]'); await settle(300); wholeRows(await tableFoot(), 'folded');
  await page.click('#pvRail'); await settle(300); wholeRows(await tableFoot(), 'opened');
  await page.setViewportSize({ width: 1280 - 56, height: 700 }); await settle(400); wholeRows(await tableFoot(), '1280 x 700');
  // a keyword search: the note above the table takes room from the card
  await search('kw', 'a'); await settle(300);
  must(await page.locator('#scope').isVisible(), 'no search note'); wholeRows(await tableFoot(), 'with the search note');
  await search('kw', ''); await settle(300); wholeRows(await tableFoot(), 'note gone');
  // a column border dragged (T12): the table widens sideways, the box still ends on a whole row
  const h = await page.evaluate(() => { const r = document.querySelector('#tb th[data-sort="ev"]').getBoundingClientRect(); return { x: r.right, y: r.top + r.height / 2 } });
  await page.mouse.move(h.x - 1, h.y + 80); await page.mouse.down(); await page.mouse.move(h.x + 60, h.y + 80, { steps: 5 }); await page.mouse.up(); await settle(300);
  wholeRows(await tableFoot(), 'a column widened');
  await page.setViewportSize({ width: 390, height: 844 }); await settle(500);
  const ph = await page.evaluate(() => ({ box: document.querySelector('#wrap').style.height, rows: [...document.querySelectorAll('#tbody tr')].filter(r => r.style.height).length }));
  must(!ph.box && !ph.rows, `a phone keeps fitted heights: ${JSON.stringify(ph)}`);
});
/* UD436 "B" (the user 2026-12-18; found by FOLLOW-P's KNOWN SLOP probe, KS-36 control-group-split): the History panel's head
   (its count and the Selected / All types switch) broke onto two lines at 1,184 to 1,248 px, and at every width with a count
   of two digits. It stays on one line at every laptop width (KS-36: 1,152 to 1,536 px), as the shell shows the page (56 px
   narrower) and as the page alone (the probe's widths), the panel's narrowest 244 px (1,181 px) included, light and dark:
   the switch's labels are short ("Selected", "All"; their full meaning in their names and titles), and a narrow panel leaves
   out the count's last words, which stay readable to a screen reader and in the count's title. The count of 1 to 4 digits
   and the loading count are measured (written into the head as the page writes them). */
const LAPTOP = [...Array.from({ length: 13 }, (_, k) => 1152 + 32 * k), 1280, 1366].filter((w, i, a) => a.indexOf(w) === i).sort((a, b) => a - b);
const PAGE_W = [...new Set([...LAPTOP.map(w => w - 56), ...LAPTOP, 1181, 1272])].filter(w => w > 1000).sort((a, b) => a - b);
const headOf = () => page.evaluate(() => {
  const h = document.querySelector('#pv .cbar.h2'); if (!h) return { err: 'no History head' };
  const r = h.getBoundingClientRect(), cs = getComputedStyle(h), inL = r.left + parseFloat(cs.paddingLeft) + h.clientLeft, inR = r.right - parseFloat(cs.paddingRight) - (r.width - h.clientWidth - h.clientLeft);
  const kids = [...h.children].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
  // its lines: the items whose boxes share a band are on one line
  const lines = []; for (const q of [...kids].sort((a, b) => a.top - b.top)) { const l = lines.find(L => q.top < L.b - 1); if (l) l.b = Math.max(l.b, q.bottom); else lines.push({ t: q.top, b: q.bottom }) }
  const t = h.querySelector('.ttlx'), opt = t?.querySelector('.opt'), seg = h.querySelector('.seg'), bs = seg ? [...seg.querySelectorAll('button')] : [];
  return { lines: lines.length, h: +r.height.toFixed(2), pv: +document.querySelector('#pv').getBoundingClientRect().width.toFixed(1),
    out: kids.filter(q => q.left < inL - 0.5 || q.right > inR + 0.5).length, cut: t ? t.scrollWidth - t.clientWidth : 0,
    shown: t ? t.firstChild.nodeValue + (opt && opt.getBoundingClientRect().width > 1 ? opt.textContent : '') : '', said: t?.textContent, title: t?.getAttribute('title'),
    labels: bs.map(b => [b.textContent, b.getAttribute('aria-label'), !!b.getAttribute('title')]) };
});
/** the head at each page width (a resize, not a new page: the container query follows the panel), with the count of 1 to 4
    digits written in */
async function headSweep(bad, tag, counts) {
  for (const pw of PAGE_W) {
    await page.setViewportSize({ width: pw, height: 800 }); await settle(120);
    for (const c of counts) {
      if (c) await page.evaluate(c => { const t = document.querySelector('#pv .ttlx'), o = t.querySelector('.opt'); if (o) { t.firstChild.nodeValue = c[0]; o.textContent = c[1] } else t.textContent = c[0] + c[1]; t.title = c[0] + c[1] }, c);
      const m = await headOf(); if (m.err) { bad.push(`${tag} ${pw}: ${m.err}`); continue }
      const narrow = m.pv < 280, full = m.said, want = narrow && pw > 1180 && !/loading/.test(full) ? full.replace(/ events?$/, '') : full;
      if (m.lines !== 1 || m.h > 44.5) bad.push(`${tag} ${pw} (panel ${m.pv}) "${m.shown}": ${m.lines} lines, ${m.h} px`);
      if (m.out || m.cut > 1) bad.push(`${tag} ${pw}: ${m.out} items out of the head, the count cut by ${m.cut} px`);
      if (!/loading/.test(full) && m.shown !== want) bad.push(`${tag} ${pw} (panel ${m.pv}): shows "${m.shown}", not "${want}"`);
      if (m.title !== full) bad.push(`${tag} ${pw}: the count's title "${m.title}" is not "${full}"`);
      if (JSON.stringify(m.labels) !== JSON.stringify([['Selected', 'Selected types', true], ['All', 'All types', true]])) bad.push(`${tag} ${pw}: the switch ${JSON.stringify(m.labels)}`);
    }
  }
}
for (const theme of ['light', 'dark']) await step(`UD436 (${theme}) the History head (its count and the Selected / All switch) on one line at every laptop width, in the shell and alone (the panel 244 to 332 px), a count of 1 to 4 digits; a narrow panel shows "History · 5", the full count read aloud and in its title`, async () => {
  await open(1440, theme); const bad = [];
  await search('q', 'AAAA'); await page.click('#tbody tr[data-tk="AAAA"]'); await settle();
  must(sp(await page.locator('#pv .ttlx').textContent()) === 'History · 4 events', 'the fixture\'s AAAA history');
  await headSweep(bad, theme, [null, ['History · 1', ' event'], ['History · 12', ' events'], ['History · 128', ' events'], ['History · 1,284', ' events']]);
  // the switch still switches (its short label, its full name)
  await page.setViewportSize({ width: 1184, height: 800 }); await settle(150);
  await page.click('#pv [data-hist="all"]'); await settle();
  must(sp(await page.locator('#pv .ttlx').textContent()) === 'History · 5 events' && await page.locator('#pv [data-hist="all"]').getAttribute('aria-checked') === 'true', 'All did not switch the history');
  bad.sort((p, q) => Number(/ lines,/.test(q)) - Number(/ lines,/.test(p)));       // a broken head first
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
await step('UD436 the loading count ("History · loading earlier events", the older part held back) beside the switch on one line at every laptop width; under a 330 px panel it shows "History · loading"', async () => {
  await open(1440, 'light', { query: 'older=hold' }); const bad = [];
  must(/loading earlier events/.test(sp(await page.locator('#pv .ttlx').textContent())), 'the history is not loading');
  await headSweep(bad, 'loading', [null]);
  for (const pw of [1181, 1272]) { await page.setViewportSize({ width: pw, height: 800 }); await settle(120);
    const m = await headOf(), want = m.pv < 330 ? 'History · loading' : 'History · loading earlier events';
    if (m.shown !== want) bad.push(`${pw} (panel ${m.pv}): "${m.shown}", not "${want}"`) }
  must(!bad.length, bad.slice(0, 6).join(' | '));
});
for (const w of [360, 390, 430]) await step(`CA-V2 a ${w} px phone: every type row of the panel is on the page, no inner scroller`, async () => {
  await open(w);
  const r = await page.evaluate(() => { const f = document.querySelector('#types'); return { inner: f.scrollHeight - f.clientHeight, rows: [...f.querySelectorAll('.frow')].filter(b => { const x = b.getBoundingClientRect(), y = f.getBoundingClientRect(); return x.bottom > y.bottom + 1 || x.top < y.top - 1 }).map(b => b.dataset.kind) } });
  must(r.inner <= 1 && !r.rows.length, `the type panel scrolls by ${r.inner} px; rows outside it: ${r.rows}`);
});
await step('CA-V12 a phone: a tap on a card shows its history, Back to the list returns to the card; an empty label is left out; the Remarks sentence is written out', async () => {
  await open(390, 'light', { touch: true });
  const card = page.locator('#tbody tr[data-tk="GGGG"]').first();
  await card.scrollIntoViewIfNeeded(); await card.tap(); await settle(700);
  const pv = await page.evaluate(() => { const r = document.querySelector('#pv').getBoundingClientRect(); return { top: Math.round(r.top), h: innerHeight, tk: document.querySelector('#pv .nm b')?.textContent } });
  must(pv.top >= -2 && pv.top < pv.h / 2 && /GGGG/.test(pv.tk || ''), `the history after the tap: ${JSON.stringify(pv)}`);
  must(await page.locator('#pv [data-act="back"]').isVisible(), 'no Back to the list on a phone');
  await page.locator('#pv [data-act="back"]').tap(); await settle(700);
  const back = await page.evaluate(() => { const tr = document.querySelector('#tbody tr.on'), r = tr.getBoundingClientRect(); return { inView: r.top >= 0 && r.bottom <= innerHeight, focus: document.activeElement === tr, tk: tr.dataset.tk } });
  must(back.inView && back.focus && back.tk === 'GGGG', `back: ${JSON.stringify(back)}`);
  const meet = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk]')].find(r => r.querySelector('.evt b').textContent === 'Shareholder meeting'));
  const hiddenNil = await page.evaluate(() => [...document.querySelectorAll('#tbody tr[data-tk] td.nil')].every(td => getComputedStyle(td).display === 'none'));
  must(hiddenNil, 'an empty cell still shows its label and dash on a phone');
  const tipx = await page.evaluate(() => { const t = document.querySelector('#tbody tr[data-tk] td[data-c="rmk"] .tipx'); return t && getComputedStyle(t).display !== 'none' && t.textContent });
  must(tipx && /÷|not shown/.test(tipx), `the Remarks sentence on a phone: ${tipx}`);
  await open(1440);
  must(await page.locator('#pv [data-act="back"]').isVisible() === false, 'Back to the list shows on a desktop');
  must(await page.evaluate(() => [...document.querySelectorAll('#tbody td .tipx')].every(t => getComputedStyle(t).display === 'none')), 'the Remarks sentence shows in the desktop table');
});
await step('CA-I8 Show more by the keyboard keeps the focus on the new button', async () => {
  await open(1440);
  await page.click('#range [data-period="all"]'); await settle();
  const more = page.locator('#more [data-act="more"]');
  if (await more.count()) { await more.focus(); await page.keyboard.press('Enter'); await settle(200);
    const f = await page.evaluate(() => document.activeElement?.closest?.('[data-act="more"]') ? 'more' : document.activeElement?.closest?.('tr[data-tk]') ? 'row' : document.activeElement?.tagName);
    must(f === 'more' || f === 'row', `focus after Show more: ${f}`) }
  else throw new Error('no Show more at All');
});
await step('CA-I10 Custom with both dates empty: an error line, the previous period kept', async () => {
  await open(1440);
  await page.click('#range [data-period="custom"]'); await settle(150);
  await page.click('#dApply'); await settle(150);
  must(/start date, an end date/.test(await page.locator('#dErr').textContent()), `error: ${await page.locator('#dErr').textContent()}`);
  await page.keyboard.press('Escape'); await settle(100);
  must(await page.locator('#range [data-period="3m"]').getAttribute('aria-checked') === 'true', 'the period changed');
});
await step('CA-I1 a search equal to a ticker shows that ticker only and its history; arrows move the Period', async () => {
  await open(1440);
  await search('q', 'gggg');
  const tks = await page.evaluate(() => [...new Set([...document.querySelectorAll('#tbody tr[data-tk]')].map(r => r.dataset.tk))]);
  must(tks.length === 1 && tks[0] === 'GGGG' && /GGGG/.test(await page.locator('#pv .nm b').textContent()), `rows: ${tks}`);
  await search('q', '');
  await page.locator('#range [data-period="3m"]').focus(); await page.keyboard.press('ArrowRight'); await settle(200);
  must(await page.locator('#range [data-period="1y"]').getAttribute('aria-checked') === 'true', 'ArrowRight did not move the Period to 1Y');
  must(await page.evaluate(() => document.activeElement?.dataset?.period) === '1y', 'the focus did not follow');
  must(await page.locator('#range button[tabindex="0"]').count() === 1, 'more than one Tab stop in the Period');
});
await step('CA-I11 a valid file with no event says so (not "no type selected")', async () => {
  await open(1440, 'light', { query: 'emptyfile=1' });
  const t = sp(await page.locator('#tbody .empty strong').textContent());
  must(t === 'No corporate actions published yet', `empty: ${t}`);
});

await step('M972 (the user 2026-12-18: "geser besarin/ kecilin kolom bit laggy"): a column border dragged over 60 moves on a CPU slowed 4 times: at most one long task in two moves and at most 25 ms of layout and style work per move (before: a long task on every move, 53 ms)', async () => {
  await open(1440);
  const th = await page.evaluate(() => { const r = document.querySelector('#tb th[data-sort="ev"]').getBoundingClientRect(), wr = document.querySelector('#wrap').getBoundingClientRect(); return { x:r.right, y:wr.top + 200 } });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate:4 }); await cdp.send('Performance.enable');
  const met = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  await page.evaluate(() => { window.__lt = 0; new PerformanceObserver(l => { window.__lt += l.getEntries().length }).observe({ type:'longtask' }) });
  await page.mouse.move(th.x, th.y); await settle(100);
  const m0 = await met(); await page.mouse.down();
  const N = 60; for (let i = 1; i <= N; i++) await page.mouse.move(th.x + i * 2, th.y);
  await page.mouse.up(); await settle(300);
  const m1 = await met(), lt = await page.evaluate(() => window.__lt);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate:1 });
  const perMove = ((m1.LayoutDuration - m0.LayoutDuration) + (m1.RecalcStyleDuration - m0.RecalcStyleDuration)) * 1000 / N;
  must(lt <= N / 2 && perMove <= 25, `long tasks ${lt} of ${N} moves, ${perMove.toFixed(1)} ms of layout and style per move`);
  const w = await page.evaluate(() => Math.round(document.querySelector('#cols col.c-ev').getBoundingClientRect().width));
  must(w > 100, `the column did not follow the drag: ${w}`);
});

/* the rows are measured by the browser, so the test counts what the browser did: PAGE_PERFORMANCE rule 3 (read first, write
   after). Before (2d0e8307f) a period laid the 200 rows out for the new head, the measuring rows, the box's width, the
   borders and the rows' heights, one after the other */
await step('ERRORS M1089 (UD607): a longer period is drawn within its budget, and the browser works on the whole table once or twice, not at every reading', async () => {
  await open(1440, 'light', { query: 'filler=19000' });
  const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable');
  const met = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  const press = async p => { const m0 = await met(); const ms = await page.evaluate(p => new Promise(ok => { const t0 = performance.now(); document.querySelector(`#range [data-period="${p}"]`).click(); requestAnimationFrame(() => setTimeout(() => ok(performance.now() - t0), 0)) }), p); await settle(300); const m1 = await met(); return { ms, n:m1.LayoutCount - m0.LayoutCount, work:(m1.LayoutDuration + m1.RecalcStyleDuration - m0.LayoutDuration - m0.RecalcStyleDuration) * 1000 } };
  await press('1y'); await press('3m');
  const ys = []; for (let k = 0; k < 3; k++) { ys.push(await press('1y')); await press('3m') }
  const best = ys.sort((a, b) => a.ms - b.ms)[0];
  console.log(`     (M1089: 3M to 1Y ${best.ms.toFixed(0)} ms, ${best.n} layouts, ${best.work.toFixed(0)} ms of layout and style)`);
  must(best.ms <= 250 && best.n <= 8, `3M to 1Y: ${best.ms.toFixed(0)} ms, ${best.n} layouts`);
});

await browser.close(); await barsB?.close(); local?.srv.close();
console.log(done.join('\n'));
console.log(`\n${done.length - fails.length} of ${done.length} steps passed`);
if (fails.length) { console.log('\nFAILED:\n' + fails.join('\n')); process.exit(1) }
