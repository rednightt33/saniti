/* UD548 (the user 2026-12-24: "ideally kondisi awalnya adalah price", "Seharusnya hanya VWAP rolling saja, karena kita add alertnya
   dari indikator VWAP rolling", "tidak bisa kita buat default / atau ambil dari parameter yang VWAP rolling indicator yang user
   currently applied?", "Go, bangun sesuai gambar"): the alert box opened from an indicator, in the Terminal's real build, on
   made-up bars and broker rows (no market data). For each indicator, opened by its own menu ("Add alert on"):
     - it opens on the condition OPENS says (the price, or the volume, against its line; its own signal or value otherwise);
     - its lists hold the price and that indicator only; from the toolbar, every indicator's on the chart;
     - no name is cut, in a box or in a list, and no list scrolls sideways (ERRORS M1034);
     - Create sends a condition the alert-worker takes (its own checkConditions), named by the indicator.
   And for a Flow line with its Deviation bands: the bands as lines, Above or Below By filled from them with its note, the
   person's own number kept, Outside Channel with both bands, an alert that follows the bands when they change.
   Usage (build the Terminal first), from the repository root:
     node --experimental-strip-types --import ./apps/backtest-worker/loader/register.mjs verification/terminal_api/alerts/from_indicator_check.mjs OUT
   (about a minute; exit 1 on a difference; the pictures a, b, c are the user's mockup's three boxes, d to h the others) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
import { checkConditions } from '../../../apps/alert-worker/src/conditions.ts';

const playwright = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'))('playwright');
const OUT = process.argv[2] || 'from-indicator', DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });

/* what an alert opened from each indicator asks first: its name in the menu, then the first box, the operator and the line it is
   read against; null for one that stays on its own output (a pane's own scale, a signal). The bounds an Outside Channel is
   filled with, for an indicator of three lines. */
const on = (name, field, op = 'Crossing', pair) => ({ name, field, op, pair });
const OPENS = {
  sma: on('SMA', 'Close'), ema: on('EMA', 'Close'), wma: on('WMA', 'Close'), hma: on('HMA', 'Close'), kama: on('KAMA', 'Close'), supertrend: on('Supertrend', 'Close'), psar: on('SAR', 'Close'), vwma: on('VWMA', 'Close'),
  donchian: on('DC', 'Close', 'Crossing Up', true), keltner: on('KC', 'Close', 'Crossing', true), bollinger: on('BB', 'Close', 'Crossing', true), vwap: on('VWAP', 'Close', 'Crossing', true),
  FL17: on('Buy VWAP · Rolling', 'Close'), FL18: on('Buy VWAP · Anchored', 'Close'), FL19: on('Implied Cost · Anchored', 'Close'),
  FL42: on('Buy VWAP · Rolling · Daily Top-N', 'Close'), FL43: on('Sell VWAP · Rolling', 'Close'), FL44: on('Sell VWAP · Anchored', 'Close'),
  volume_sma: on('Vol SMA', 'Volume'), volume_ema: on('Vol EMA', 'Volume'),
  rsi: on('RSI', null), macd: on('MACD', null), atr: on('ATR', null), obv: on('OBV', null), FL14: on('Concentration HHI · Buy − Sell', null), FL04: on('Share · Transactions', null),
  price_action_buy: on('EDGE Price Action BUY', null), alpha_divergence: on('EDGE Divergence', null), alpha_kama: on('EDGE KAMA', null),
};
const GROUPS = [['sma', 'ema', 'wma', 'hma'], ['kama', 'supertrend', 'psar', 'vwma'], ['donchian', 'keltner'], ['bollinger', 'vwap'], ['FL17', 'FL18', 'FL19'], ['FL42', 'FL43', 'FL44'],
  ['volume_sma', 'volume_ema', 'rsi', 'macd'], ['price_action_buy', 'alpha_divergence', 'alpha_kama', 'atr'], ['FL14', 'FL04', 'obv']];

const bad = [], sent = [];
const check = (what, ok, got) => { if (!ok) { bad.push(what); console.log('DIFFERENT', what, got === undefined ? '' : JSON.stringify(got).slice(0, 400)) } };
const browser = await playwright.chromium.launch();

let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const px = [], ix = [], bk = [], B = ['AK', 'BK', 'CC', 'DX', 'KZ', 'RX', 'YP', 'ZP'];
for (let t = Date.UTC(2023, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 17); t += 86400000) {
  const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
  const day = d.toISOString().slice(0, 10), o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.04) / 10) * 10);
  px.push([day, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]);
  const ko = k; k = Math.round(ko * (1 + (rnd() - 0.5) * 0.02)); ix.push([day, ko, Math.max(ko, k) + 5, Math.min(ko, k) - 5, k, null]);
}
for (const r of px.slice(-400)) for (const b of B) for (const inv of ['Foreign', 'Domestic']) {
  if (rnd() < 0.6) continue; const bl = Math.round(1000 + rnd() * 9e4), sl = Math.round(1000 + rnd() * 9e4);
  bk.push([r[0], b, inv, 'Regular', bl * 100 * r[4], sl * 100 * r[4], bl, sl, false, 50, 50]);
}
for (const [n, rows] of [['px_BBRI', px], ['px_IHSG', ix], ['bk_BBRI', bk]]) writeFileSync(join(DATA, n + '.json'), JSON.stringify({ rows }));
writeFileSync(join(DATA, 'brokers.json'), JSON.stringify(B.map((b, i) => [b, `${b} Sekuritas`, i % 2 ? 'Retail-heavy' : 'Institutional-heavy'])));
const site = await serve(DATA, 'BBRI');

/* a Terminal with these indicators; its alerts live in this page (what Create and a followed setting send) */
async function terminal(inds, scale = 1, width = 1440) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: scale })).newPage(); page.setDefaultTimeout(7000);
  const net = { posts: [], patches: [], alerts: [] };
  page.on('pageerror', e => check(`page error: ${e}`, false));
  await page.addInitScript(l => { if (sessionStorage.getItem('v')) return; sessionStorage.setItem('v', '1'); localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify(l)) },
    inds.map(d => typeof d === 'string' ? { def: d, params: {} } : d));
  await page.route('**/api/v1/alerts**', r => { const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname.endsWith('/settings')) return r.fulfill({ json: { settings: { notify: { toast: true, browser: true, email: false, sound: 'chime' }, schedule: { mode: '24/7' } } } });
    if (u.pathname.endsWith('/log')) return r.fulfill({ json: { events: [], unread: 0 } });
    if (m === 'POST') { const b = JSON.parse(r.request().postData()); net.posts.push(b); const a = { ...b, alert_id: `a_${net.posts.length}`, revision: 1, status: 'active', created_at: '2026-12-17T03:00:00Z', line_alert: /"kind":"flow"/.test(JSON.stringify(b.conditions)) }; net.alerts.push(a); return r.fulfill({ status: 201, json: a }) }
    if (m === 'PATCH') { const b = JSON.parse(r.request().postData()), a = net.alerts.find(x => u.pathname.endsWith(x.alert_id)); net.patches.push(b); Object.assign(a, b, { revision: a.revision + 1 }); return r.fulfill({ json: a }) }
    return r.fulfill({ json: { alerts: net.alerts, held: net.alerts.length, line_held: 0, unread: 0, limits: { alerts: 25, line_alerts: 25, emails_day: 20, conditions: 5, plan_limited: true } } }) });
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  await page.route('**/api/v1/watchlist/**', r => r.fulfill({ json: { lists: [], limits: [] } }));
  await page.goto(site.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 40000 }); await page.waitForTimeout(2500);
  return { page, net };
}
const openFrom = async (page, i = 0) => { await page.keyboard.press('Escape'); await page.locator('.ind-more[data-act="more"]').nth(i).evaluate(b => b.click()); await page.waitForTimeout(200);
  const it = page.locator('button, [role="menuitem"]', { hasText: /^Add alert on/ }).first(), name = (await it.textContent()).trim().replace(/^Add alert on\s*/, ''); await it.click(); await page.locator('.al-dlg').waitFor(); await page.waitForTimeout(250); return name };
const boxes = page => page.locator('.al-dlg .al-body').evaluate(b => [...b.querySelectorAll('.al-pick,.al-fixedbox,input')].filter(e => e.offsetWidth).map(e => e.tagName === 'INPUT' ? `[${e.value}]`
  : [e.querySelector('.al-pick-pre')?.textContent, [...(e.querySelector('.al-pick-t,.al-v') ?? e).childNodes].map(n => n.textContent).join(' | '), e.querySelector('.al-pick-k:not(.al-pick-pre)')?.textContent].filter(Boolean).join(' ')));
/* a name cut in a box, or a list wider than itself */
const cut = page => page.evaluate(() => { const out = [];
  for (const t of document.querySelectorAll('.al-dlg .al-body .al-pick-t,.al-dlg .al-body .al-fixedbox .al-v')) { if (!t.offsetWidth) continue; if (t.scrollWidth > t.clientWidth) out.push(`box: ${t.textContent}`);
    const b = t.closest('.al-sel,.al-pick,.al-fixedbox').getBoundingClientRect(), r = t.getBoundingClientRect(); if (r.bottom > b.bottom || r.top < b.top) out.push(`higher than its box: ${t.textContent}`) }
  const p = document.querySelector('.al-pop'); if (p) { if (p.scrollWidth > p.clientWidth) out.push(`the list scrolls sideways ${p.scrollWidth} > ${p.clientWidth}`);
    const r = p.getBoundingClientRect(); for (const e of p.querySelectorAll('.al-pop-t,.al-pop-head,.al-pop-side')) if (e.scrollWidth > e.clientWidth || e.getBoundingClientRect().right > r.right) out.push(`list: ${e.textContent}`) }
  return out });
const listOf = async (page, sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(120); const c = await cut(page);
  const l = await page.evaluate(() => [...document.querySelectorAll('.al-pop > *')].map(e => e.classList.contains('al-pop-head') ? `# ${e.textContent}` : e.textContent.trim())); await page.keyboard.press('Escape'); await page.waitForTimeout(60); return { l, c } };
const choose = async (page, sel, text) => { await page.locator(sel).first().click(); await page.waitForTimeout(120); const o = page.locator('.al-pop .al-pop-opt').filter({ hasText: text }).first();
  if (!(await o.count())) { await page.keyboard.press('Escape'); throw new Error(`no choice ${text}`) } await o.click(); await page.waitForTimeout(150) };
const SRC = '.al-dlg .al-body .al-pick', OP = '.al-dlg .al-op', VS = '.al-dlg [aria-label="Compared with"]', LINE = '.al-dlg .al-line';
const create = async (page, net, what) => { const n = net.posts.length; await page.locator('.al-dlg button', { hasText: /^Create$/ }).click(); await page.waitForTimeout(350);
  const b = net.posts[n]; if (!b) { check(`${what}: Create sends the alert`, false, await page.locator('.al-dlg').textContent().catch(() => '')); await page.keyboard.press('Escape'); return null }
  const err = (() => { try { return (checkConditions(b.conditions), null) } catch (e) { return String(e.message) } })();
  check(`${what}: the alert-worker takes its condition`, !err || typeof err !== 'string', err); sent.push([what, b.name]); return b };
const shot = async (page, name, extra = []) => { const c = await page.evaluate(sels => { const r = sels.flatMap(s => [...document.querySelectorAll(s)]).filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
  const x = Math.min(...r.map(a => a.x)), y = Math.min(...r.map(a => a.y)); return { x, y, width: Math.max(...r.map(a => a.right)) - x, height: Math.max(...r.map(a => a.bottom)) - y } }, ['.al-dlg', ...extra]);
  await page.screenshot({ path: join(OUT, name + '.png'), clip: c }) };

const nameOf = title => title.replace(/…$/, '').replace(/\s*\(.*/, '');
const headsOf = l => l.filter(x => x.startsWith('# ')).map(x => x.slice(2));
const sourcesOf = l => { const h = headsOf(l); return h.length ? h : l };      // a signal's box lists the indicators themselves, its signals in the next box
const closeBox = async page => { for (let i = 0; i < 3 && await page.locator('.al-dlg').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(80) } };
/* the scoped first list: Price's fields, then this indicator's outputs, and nothing else */
const scoped = (heads, name) => heads.length === 2 && heads[0] === 'Price' && nameOf(heads[1]) === name;

async function group(g) {
  const { page, net } = await terminal(g), left = new Set(g);
  const n = await page.locator('.ind-more[data-act="more"]').count(); check(`${g}: every indicator has its menu`, n === g.length, n);
  for (let i = 0; i < n; i++) {
    const title = await openFrom(page, i), key = g.find(k => OPENS[k].name === nameOf(title)), want = OPENS[key], got = await boxes(page);
    if (!want) { check(`${title}: known to this check`, false); await closeBox(page); continue } left.delete(key); out.push([title, got.slice(0, 4)]);
    const cutNow = await cut(page); check(`${title}: no name is cut when it opens`, !cutNow.length, cutNow);
    const src = await listOf(page, SRC); check(`${title}: no name is cut in the first list`, !src.c.length, src.c);
    check(`${title}: the first list holds Price and this indicator`, scoped(sourcesOf(src.l), want.name), src.l);
    if (await page.locator(VS).count()) { const vs = await listOf(page, VS), h = headsOf(vs.l); check(`${title}: no name is cut in the compare list`, !vs.c.length, vs.c);
      check(`${title}: the compare list holds this indicator${want.field ? '' : ', and the price,'} only`, h.every(x => nameOf(x) === want.name || (!want.field && x === 'Price')) && (!want.field || h.length === 1), h) }
    if (!want.field) { check(`${title}: opens on its own output`, nameOf(got[0]).startsWith(want.name.split(' · ')[0]) && !/^Price/.test(got[0]), got.slice(0, 3)); await closeBox(page); continue }
    check(`${title}: opens as Price ${want.field} ${want.op} its line`, got[0] === `Price ${want.field}` && got[1] === want.op && got[2].startsWith(want.name.split(' (')[0]), got.slice(0, 3));
    if (key === 'donchian') { await page.locator(OP).first().click(); await page.waitForTimeout(120);
      const off = await page.locator('.al-pop .al-pop-opt:has(.al-pop-t:text-is("Crossing"))').evaluate(b => [b.disabled || b.getAttribute('aria-disabled') === 'true', b.title || b.getAttribute('data-tip') || b.textContent]);
      check(`${title}: Crossing either way is off, with why`, off[0] && /Crossing Up or Crossing Down/.test(off[1]), off); await page.keyboard.press('Escape'); await page.waitForTimeout(60);
      await choose(page, VS, /^Lower/); check(`${title}: its Lower keeps an operator the worker takes`, (await boxes(page))[1] === 'Crossing Down', await boxes(page)) }
    const b = await create(page, net, title); if (b) check(`${title}: its alert names it, whole`, b.name === `${want.field} ${want.op} ${title.replace(/…$/, '')}${{ donchian: ' · Lower', keltner: ' · Upper', bollinger: ' · Upper' }[key] ?? ''}`.replace(/Crossing Up (DC.*Lower)/, 'Crossing Down $1'), b.name);
    await closeBox(page);
    if (want.pair) { await openFrom(page, i); await choose(page, OP, 'Outside Channel'); const c = await boxes(page), k = await cut(page);
      check(`${title}: Outside Channel is filled with its upper and lower line`, c[2] === `Upper ${title.replace(/…$/, '')}` && c[3] === `Lower ${title.replace(/…$/, '')}`, c.slice(0, 4)); check(`${title}: no name is cut in the channel`, !k.length, k);
      if (key === 'bollinger') await shot(page, 'f'); await create(page, net, `${title} Outside Channel`).then(b => check(`${title}: the channel reads its upper and lower line`, /upper/.test(JSON.stringify(b?.conditions[0].test.upper)) && /lower/.test(JSON.stringify(b?.conditions[0].test.lower)), b?.conditions)); await closeBox(page) }
  }
  check(`${g}: each opened`, !left.size, [...left]); await page.close();
}

/* a Flow line with its Deviation bands: the user's three boxes, and the alert that follows the bands */
async function bands() {
  const { page, net } = await terminal([{ def: 'FL17', params: { bands: true } }, 'sma'], 2), W = 'Buy VWAP · Rolling with its bands';
  const i = nameOf(await openFrom(page, 0)) === 'Buy VWAP · Rolling' ? 0 : 1; await closeBox(page);
  await openFrom(page, i); await page.mouse.move(5, 5); await shot(page, 'a');
  await page.locator(VS).click(); await page.waitForTimeout(200); await page.mouse.move(5, 5); await shot(page, 'b', ['.al-pop']);
  await page.keyboard.press('Escape'); const vs = await listOf(page, VS);
  check(`${W}: the list is Value, its heading, the line and the two bands`, JSON.stringify(vs.l) === JSON.stringify(['Value', '# Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D)', 'Rolling (the line)', 'Upper band+2 std dev, 20 sessions', 'Lower band−2 std dev, 20 sessions']) && !vs.c.length, vs);
  await choose(page, VS, /^Upper band/); const u = await boxes(page), uc = await cut(page); check(`${W}: the upper band is chosen, whole`, u[2] === 'Buy VWAP · Rolling | Top 3 net buyers, Regular, 20D Upper band' && !uc.length, [u.slice(0, 3), uc]); await page.mouse.move(5, 5); await shot(page, 'd');
  const up = await create(page, net, `${W}: Crossing the upper band`);
  check(`${W}: its name says the band and its numbers`, up?.name === 'Close Crossing Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D) Upper band (2 std dev)', up?.name);
  check(`${W}: it follows the bands`, up?.conditions[0].src?.[0]?.bands === true, up?.conditions[0].src);
  await openFrom(page, i); await choose(page, OP, 'Above or Below By'); await page.mouse.move(5, 5); await page.evaluate(() => document.activeElement?.blur()); await shot(page, 'c');
  const g = await boxes(page), note = page.locator('.al-dlg .al-bandnote'); check(`${W}: Above or Below By is filled from the bands, with its note`, g[3] === '[2]' && g[4] === 'Std dev' && g[5] === '[20]' && await note.isVisible(), g);
  const amount = page.locator('.al-dlg input[aria-label^="Amount"]'); await amount.fill('3'); await page.waitForTimeout(80); check(`${W}: another number is the person's own (no note)`, !(await note.isVisible()));
  await choose(page, OP, 'Above By'); check(`${W}: their number stays when the operator changes`, (await boxes(page))[3] === '[3]', await boxes(page));
  const own = await create(page, net, `${W}: the person's own number`); check(`${W}: it does not follow the bands`, own?.conditions[0].src?.[0] && !('bands' in own.conditions[0].src[0]), own?.conditions[0].src);
  await openFrom(page, i); await choose(page, OP, 'Above or Below By'); await create(page, net, `${W}: Above or Below By`);
  await openFrom(page, i); await choose(page, OP, 'Outside Channel'); const c = await boxes(page), cc = await cut(page); await page.mouse.move(5, 5); await shot(page, 'e');
  check(`${W}: Outside Channel is filled with both bands`, /^Upper Buy VWAP · Rolling .* band$/.test(c[2]) && /^Lower Buy VWAP · Rolling .* band$/.test(c[3]) && !cc.length, [c.slice(0, 4), cc]);
  const ch = await create(page, net, `${W}: Outside Channel`); check(`${W}: the channel's name`, ch?.name === 'Close Outside Channel Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D) bands (2 std dev)', ch?.name);
  /* from the toolbar: every indicator on the chart, to compare two of them */
  await page.click('#alertBtn'); await page.waitForTimeout(400); const all = await listOf(page, SRC), av = await listOf(page, VS);
  check('the toolbar lists every indicator on the chart', ['Price', 'SMA', 'Buy VWAP · Rolling'].every(x => headsOf(all.l).some(y => nameOf(y) === x)) && ['SMA', 'Buy VWAP · Rolling'].every(x => headsOf(av.l).some(y => nameOf(y) === x)) && !all.c.length && !av.c.length, [headsOf(all.l), headsOf(av.l), all.c, av.c]);
  await page.locator(VS).click(); await page.waitForTimeout(200); await page.mouse.move(5, 5); await shot(page, 'g', ['.al-pop']); await page.keyboard.press('Escape'); await closeBox(page);
  /* edited: its condition whole in the fixed box, the same sentence as when it was made */
  await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(500); await page.locator('.side.right button[title="Edit"],.side.right button[aria-label="Edit"]').first().evaluate(b => b.click()); await page.waitForTimeout(400);
  const ec = await cut(page), et = await page.locator('.al-dlg .al-body').textContent(); await page.mouse.move(5, 5); await shot(page, 'i');
  check(`${W}: an edited alert's condition reads whole, and is checked through the day as when it was made`, !ec.length && /Checked through the day against the Flow line/.test(et), [ec, et.slice(0, 200)]); await closeBox(page);
  await page.click('#rpRail [data-view="alerts"]'); await page.waitForTimeout(300);
  /* the bands changed on the chart: Std dev 2 to 2.5, the length 20 to 60; the alerts on the bands follow, the person's own stays */
  const setBands = async set => { await page.locator('.ind-row', { hasText: 'Buy VWAP · Rolling' }).locator('[data-act="cfg"]').first().evaluate(b => b.click()); await page.waitForTimeout(500);
    for (const [label, v] of Object.entries(set)) { const ok = await page.evaluate(([label, v]) => { const d = [...document.querySelectorAll('.idlg:not(.al-dlg)')].at(-1), row = [...d.querySelectorAll('label,.idlg-l,.idlg-row,div')].filter(e => e.textContent.trim().startsWith(label)).at(-1);
      let el = row; while (el && !el.querySelector('input') && el !== d) el = el.nextElementSibling ?? el.parentElement; const inp = el?.matches?.('input') ? el : el?.querySelector('input'); if (!inp) return false;
      inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true }, [label, v]); check(`${W}: the setting ${label}`, ok) }
    await page.waitForTimeout(150); if (set.shot) await shot(page, 'x'); const okb = page.locator('.idlg:not(.al-dlg) [data-act="ok"]').first(); if (await okb.count()) await okb.click(); await page.waitForTimeout(2000) };
  await setBands({ 'Std dev': '2.5', 'Band length': '60' });
  const names = net.alerts.map(a => a.name);
  check(`${W}: the alerts follow the bands, the person's own number stays`, JSON.stringify(names) === JSON.stringify([
    'Close Crossing Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D) Upper band (2.5 std dev over 60 bars)', 'Close Above By 3 std dev Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D)',
    'Close Above or Below By 2.5 std dev over 60 bars Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D)', 'Close Outside Channel Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D) bands (2.5 std dev over 60 bars)']), names);
  for (const a of net.alerts) { try { checkConditions(a.conditions) } catch (e) { check(`${W}: the alert-worker takes what follows`, false, [a.name, String(e.message)]) } }
  await page.close();
}
/* the longest name in the edited alert's fixed box, and the box on a phone */
async function narrow() {
  const { page } = await terminal([{ def: 'FL17', params: { bands: true } }, 'FL42'], 2, 390);
  const m = page.locator('.ind-more[data-act="more"]'); if (!(await m.count())) { check('390 px: the legend has its menus', false); return page.close() }
  await openFrom(page, 0); const c = await cut(page), wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth); check('390 px: no name is cut, no sideways scroll', !c.length && !wide, [c, wide]);
  if (await page.locator(VS).count()) { const vs = await listOf(page, VS); check('390 px: no name is cut in the list', !vs.c.length, vs.c); await page.locator(VS).click(); await page.waitForTimeout(200) }
  await page.screenshot({ path: join(OUT, 'h.png') }); await page.close();
}
const out = [], run = (what, p) => p.catch(e => check(`${what}: ${String(e.message).split('\n')[0]}`, false));
await Promise.all([...GROUPS.map(g => run(g, group(g))), run('bands', bands()), run('390 px', narrow())]);
writeFileSync(join(OUT, 'out.json'), JSON.stringify({ out, sent }, null, 1));
if (process.argv.includes('-v')) { for (const [t, g] of out) console.log(t.padEnd(74), '|', g.join('  /  ')); for (const x of sent) console.log(x[1]) }
await browser.close(); console.log(bad.length ? `${bad.length} differences` : `${out.length} indicators, ${sent.length} alerts: all as agreed`); process.exit(bad.length ? 1 : 0);
