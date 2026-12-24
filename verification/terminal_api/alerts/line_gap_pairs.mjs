/* EXEC-ALERT-LINE-GAP (KS-38; the user 2026-12-18 approved ALERT_LINE_GAP_MOCKUP.html v1: "aight G thats good"): boxes 1-3 of
   the mockup beside the build in the same state, one picture per box, for the user before the deploy (as mockup_pairs.mjs).
   - the mockup's frames are shot from ALERT_LINE_GAP_MOCKUP.html;
   - the Terminal on its built page against the look checks' stand-in (terminal_look/serve.mjs), made-up bars and broker rows
     (no market data), with SMA (20), RSI (14) and the Flow price line FL43 on the chart: box 1 (Above By on FL43 in Std dev,
     the condition list, the list on RSI), box 2 (Low Below By 3% SMA, the unit list), box 3 (the sixth line alert refused);
   - the Alerts page's foot on its built page with made-up rows and the plan's line alerts (5 of 5).
   Box 4 (the Screener and the Backtest) is checked with their own pages once built.
   Usage (build the Terminal and the Alerts page first):
     node verification/terminal_api/alerts/line_gap_pairs.mjs OUT
   OUT gets mock_*.png, build_*.png and sbs_NN.png. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
import { compose } from '../../../docs/known-slop/probe/side_by_side.mjs';

const playwright = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'))('playwright');
const OUT = process.argv[2] || 'line-gap-pairs', HERE = new URL('.', import.meta.url).pathname, DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive: true });
const P = n => join(OUT, n + '.png');
const browser = await playwright.chromium.launch(), log = [];
const step = async (what, fn) => { try { await fn() } catch (e) { log.push(`${what}: ${String(e.message).split('\n')[0]}`); console.log('NOT REACHED', what, String(e.message).split('\n')[0]) } };
const clipOf = async (page, sels, pad = 10) => page.evaluate(([sels, pad]) => { const r = sels.flatMap(s => [...document.querySelectorAll(s)]).filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
  if (!r.length) return null; const x = Math.max(0, Math.min(...r.map(a => a.x)) - pad), y = Math.max(0, Math.min(...r.map(a => a.y)) - pad);
  return { x, y, width: Math.min(innerWidth - x, Math.max(...r.map(a => a.right)) + pad - x), height: Math.min(innerHeight - y, Math.max(...r.map(a => a.bottom)) + pad - y) } }, [sels, pad]);
const region = async (page, sels, name, pad) => { const c = await clipOf(page, sels, pad); if (!c) throw new Error(`nothing of ${sels.join(', ')}`); await page.screenshot({ path: P(name), clip: c }) };
const el = async (page, sel, name) => { const e = page.locator(sel).first(); await e.waitFor({ timeout: 4000 }); await e.screenshot({ path: P(name) }) };

try {
  /* ---------- 1. the mockup's frames ---------- */
  { const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.goto('file://' + join(HERE, 'ALERT_LINE_GAP_MOCKUP.html')); await page.waitForTimeout(500);
    for (const s of ['s1', 's2', 's3']) await step(`mockup ${s}`, async () => {
      const kids = page.locator(`#${s} .frame > *`);
      for (let i = 0; i < await kids.count(); i++) await kids.nth(i).screenshot({ path: P(`mock_${s}_${i}`) });
    });
    await page.close(); }

  /* ---------- 2. the Terminal (made-up bars and broker rows) ---------- */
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
  writeFileSync(join(DATA, 'px_BBRI.json'), JSON.stringify({ rows: px })); writeFileSync(join(DATA, 'px_IHSG.json'), JSON.stringify({ rows: ix }));
  writeFileSync(join(DATA, 'bk_BBRI.json'), JSON.stringify({ rows: bk }));
  writeFileSync(join(DATA, 'brokers.json'), JSON.stringify(B.map((b, i) => [b, `${b} Sekuritas`, i % 2 ? 'Retail-heavy' : 'Institutional-heavy'])));
  const s = await serve(DATA, 'BBRI');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => log.push(`terminal page error: ${e}`));
  await page.addInitScript(() => { if (!sessionStorage.getItem('v')) { sessionStorage.setItem('v', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    localStorage.setItem('ml.ind.v1', JSON.stringify([{ def: 'sma', params: {} }, { def: 'rsi', params: {} }, { def: 'FL43', params: {} }])) } });
  let refuse = false;
  await page.route('**/api/v1/alerts**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify: { toast: true, browser: true, email: false, sound: 'chime' }, schedule: { mode: '24/7' } } } });
    if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [], unread: 0 } });
    // box 3: the server's refusal of a sixth line alert, its words as app/errors.py writes them (tests/test_alerts.py)
    if (u.pathname === '/api/v1/alerts' && m === 'POST' && refuse) return r.fulfill({ status: 403, json: { error: { code: 'LIMIT_REACHED',
      message: "You have reached your plan's limit for Line alerts held (5). Remove one you no longer need, or upgrade the plan.", details: { limit: 'terminal.line_alerts_max', allowed: 5, needed: 6 } } } });
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: [], held: 9, line_held: 5, unread: 0, limits: { alerts: 25, line_alerts: 5, emails_day: 20, conditions: 5, plan_limited: true } } });
    return r.fulfill({ json: {} });
  });
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  await page.route('**/api/v1/watchlist/**', r => r.fulfill({ json: { lists: [], limits: [] } }));
  await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(3000);
  const esc = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150) } };
  const pickOpt = async (btnSel, text) => { await page.locator(btnSel).first().click(); await page.waitForTimeout(250); await page.locator('.al-pop .al-pop-opt', { hasText: text }).first().click(); await page.waitForTimeout(250) };
  const fresh = async () => { await esc(2); await page.click('#alertBtn'); await page.waitForTimeout(500) };

  await step('box 1: Above By 2 Std dev on FL43, the condition list, the list on RSI', async () => {
    await fresh();
    await pickOpt('.al-dlg .al-op', 'Above By');
    await pickOpt('.al-dlg .al-line', 'Rolling');                                    // UD548: a line's row is its output, under its indicator's heading; 2 Std dev filled in
    await page.locator('.al-dlg .al-pair.al-pn input').first().fill('2');
    await page.mouse.move(2, 895); await el(page, '.al-dlg', 'build_s1_0');
    await page.locator('.al-dlg .al-op').first().click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'build_s1_1'); await esc();
    await pickOpt('.al-dlg .al-src', 'RSI');
    await page.locator('.al-dlg .al-op').first().click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'build_s1_2'); await esc(2);
  });
  await step('box 2: Low Below By 3% SMA, the unit list', async () => {
    await fresh();
    await pickOpt('.al-dlg .al-src', 'Low');
    await pickOpt('.al-dlg .al-op', 'Below By');
    await pickOpt('.al-dlg .al-line', 'SMA');
    await page.locator('.al-dlg .al-pair.al-pn input').first().fill('3');
    await page.mouse.move(2, 895); await el(page, '.al-dlg', 'build_s2_0');
    await page.locator('.al-dlg .al-gapunit').first().click(); await page.waitForTimeout(250); await el(page, '.al-pop', 'build_s2_1'); await esc(2);
  });
  await step('box 3: the sixth line alert refused', async () => {
    await fresh(); refuse = true;
    await pickOpt('.al-dlg .al-op', 'Above By');
    await pickOpt('.al-dlg .al-line', 'SMA');
    await page.locator('.al-dlg .al-pair.al-pn input').first().fill('150');
    await pickOpt('.al-dlg .al-gapunit', 'Price');
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(700);
    await page.mouse.move(2, 895); await el(page, '.al-dlg', 'build_s3_0'); await esc(2);
  });
  await page.close(); await s.close?.();

  /* ---------- 3. the Alerts page's foot ---------- */
  const DIST = new URL('../../../apps/edge-bff/alerts/dist/', import.meta.url).pathname;
  const iso = ms => new Date(ms).toISOString(), now = Date.now(), notify = { toast: true, browser: true, email: false, sound: 'chime' };
  const gap = (unit, op, value) => ({ kind: 'test', test: { kind: 'value', op, value, metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I01', output: 'sma' }, args: { unit, base: 'close', length: 20 } } } });
  const rows = Array.from({ length: 9 }, (_, i) => ({ alert_id: `a_${String(i + 1).padStart(20, '0')}`, name: i < 5 ? `Close Above By ${i + 2}% SMA (20, close)` : `Close Crossing ${4100 + i * 10}`,
    message: '{{ticker}}, {{interval}} {{name}}', ticker: ['AAAQ', 'BBBQ', 'CCCQ'][i % 3], timeframe: '1D', trigger: 'bar', expires_at: null, notify, status: 'active', revision: 1,
    conditions: [i < 5 ? gap('pct', 'ge', i + 2) : { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 4100 + i * 10 } } } }],
    created_at: iso(now - 864e5), updated_at: iso(now - 864e5), last_fired_at: null, line_alert: i < 5 }));
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  await step('box 3: the Alerts page foot', async () => {
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await pg.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.pathname.startsWith('/alerts-app/')) { const f = join(DIST, u.pathname.slice('/alerts-app/'.length) || 'index.html'); return r.fulfill({ status: 200, contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(existsSync(f) ? f : join(DIST, 'index.html')) }) }
      if (u.pathname === '/api/v1/auth/session') return r.fulfill({ json: { csrf_token: 'c'.repeat(32), login: 'paid', access: { capabilities: ['alerts.view', 'terminal.alerts'] } } });
      if (u.pathname === '/api/v1/alerts/log') return r.fulfill({ json: { events: [], unread: 0, total: 0 } });
      if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: { notify, schedule: { mode: '24/7' } } } });
      if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: rows, held: 9, line_held: 5, unread: 0, limits: { alerts: 25, line_alerts: 5, emails_day: 20, conditions: 5, plan_limited: true } } });
      if (u.pathname === '/api/terminal/v1/state') return r.fulfill({ json: { price_through: '2026-12-17', broker_through: '2026-12-16' } });
      return r.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await pg.goto('http://edge.test/alerts-app/'); await pg.waitForTimeout(1200); await pg.mouse.move(5, 890);
    await region(pg, ['.tcard .lgd'], 'build_s3_1', 6);
    await pg.screenshot({ path: P('build_page') });
    await pg.close();
  });
} finally { await browser.close() }

const pairs = [
  { title: 'Box 1 · Above By 2 Std dev on the Flow line FL43', mock: P('mock_s1_0'), build: P('build_s1_0') },
  { title: 'Box 1 · the condition list: Above By and Below By close Cross & compare', mock: P('mock_s1_1'), build: P('build_s1_1') },
  { title: 'Box 1 · on RSI: Above By and Below By n/a, the reason under the list', mock: P('mock_s1_2'), build: P('build_s1_2') },
  { title: 'Box 2 · Low Below By 3% SMA (20)', mock: P('mock_s2_0'), build: P('build_s2_0') },
  { title: 'Box 2 · the unit list', mock: P('mock_s2_1'), build: P('build_s2_1') },
  { title: 'Box 3 · the sixth line alert refused', mock: P('mock_s3_0'), build: P('build_s3_0') },
  { title: 'Box 3 · the Alerts page foot', mock: P('mock_s3_1'), build: P('build_s3_1') },
];
await compose(pairs, OUT);
if (log.length) console.log('NOT REACHED:\n' + log.join('\n'));
console.log(`pairs: ${pairs.length}, in ${OUT}`);
